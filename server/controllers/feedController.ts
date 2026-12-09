import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  db,
  getFeedPosts,
  getRoomById,
  getUserRoomPermission,
  createPostPoll,
  getPollByPostId,
  votePoll,
  getAllWorkspaceFiles,
  broadcastNotification,
  createPostComment as dbCreatePostComment,
  getPostComments as dbGetPostComments,
} from '../db/database';
import { logActivity } from '../middleware/auditLogger';

let ioInstance: any = null;
export function setFeedSocketIO(io: any) {
  ioInstance = io;
}

// 1. Create Feed Post (Global or Scoped Room) with optional Poll
export function createFeedPost(req: AuthenticatedRequest, res: Response) {
  const { title, content, room_id, media_files, poll } = req.body;
  const user = req.user!;

  if (!title || !content) {
    return res.status(400).json({ error: 'Tiêu đề và nội dung bài viết không được để trống' });
  }

  // Scoped Department Verification
  if (room_id) {
    const room = getRoomById(room_id);
    if (!room) {
      return res.status(404).json({ error: 'Phòng ban không tồn tại' });
    }

    const isAdmin = user.role === 'SERVER_ADMIN';
    const isOwner = room.owner_id === user.id;

    if (!isAdmin && !isOwner) {
      const permission = getUserRoomPermission(room_id, user.id);
      if (!permission || permission.status !== 'ALLOWED') {
        logActivity(user, 'FEED_POST_UNAUTHORIZED', { room_id, title }, req.ip, 'MEDIUM');
        return res.status(403).json({
          error: 'Truy cập bị từ chối: Bạn không phải thành viên được cấp phép (ALLOWED) của phòng ban này.',
        });
      }
    }
  }

  const postId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const mediaJson = JSON.stringify(media_files || []);

  db.prepare(`
    INSERT INTO feed_posts (id, room_id, author_id, title, content, media_files, ai_summary)
    VALUES (?, ?, ?, ?, ?, ?, NULL)
  `).run(postId, room_id || null, user.id, title, content, mediaJson);

  let createdPoll: any = null;
  if (poll && poll.question && Array.isArray(poll.options) && poll.options.length >= 2) {
    const pollId = `poll_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    createPostPoll(pollId, postId, poll.question, poll.options);
    createdPoll = {
      id: pollId,
      post_id: postId,
      question: poll.question,
      options: poll.options,
      votesCount: poll.options.map(() => 0),
      totalVotes: 0,
      hasVoted: false,
      userVotedIndex: null,
    };
  }

  const createdPost = {
    id: postId,
    room_id: room_id || null,
    author_id: user.id,
    author_name: user.full_name,
    author_role: user.role,
    title,
    content,
    media_files: media_files || [],
    ai_summary: null,
    poll: createdPoll,
    created_at: new Date().toISOString(),
  };

  logActivity(
    user,
    'FEED_POST_CREATED',
    { postId, room_id: room_id || 'GLOBAL', title, hasPoll: !!createdPoll },
    req.ip,
    'LOW'
  );

  // If Global channel post, broadcast notification
  if (!room_id) {
    broadcastNotification(
      `📢 Bài viết mới từ ${user.full_name}`,
      title,
      'POST',
      'feed',
      postId
    );
  }

  if (ioInstance) {
    if (room_id) {
      ioInstance.to(`room_${room_id}`).emit('feed:new_post', createdPost);
    } else {
      ioInstance.emit('feed:new_post', createdPost);
      ioInstance.emit('notification:refresh', { type: 'POST' });
    }
  }

  return res.status(201).json({
    message: 'Bài đăng kế hoạch/báo cáo đã được xuất bản',
    post: createdPost,
  });
}

// 2. Get Global Feed Posts (Broadcast Channel)
export function getGlobalFeed(req: AuthenticatedRequest, res: Response) {
  const user = req.user!;
  const posts = getFeedPosts(null);
  const formatted = posts.map((p) => ({
    ...p,
    media_files: typeof p.media_files === 'string' ? JSON.parse(p.media_files || '[]') : p.media_files,
    poll: getPollByPostId(p.id, user?.id),
  }));
  return res.json({ posts: formatted });
}

// 3. Get Scoped Department Feed Posts (Strictly Isolated)
export function getDepartmentFeed(req: AuthenticatedRequest, res: Response) {
  const { roomId } = req.params;
  const user = req.user!;

  if (roomId === 'global') {
    return getGlobalFeed(req, res);
  }

  const room = getRoomById(roomId);
  if (!room) {
    return res.status(404).json({ error: 'Phòng ban không tồn tại' });
  }

  const isAdmin = user.role === 'SERVER_ADMIN';
  const isOwner = room.owner_id === user.id;

  if (!isAdmin && !isOwner) {
    const permission = getUserRoomPermission(roomId, user.id);
    if (!permission || permission.status !== 'ALLOWED') {
      logActivity(user, 'FEED_ACCESS_DENIED', { roomId, room_name: room.room_name }, req.ip, 'MEDIUM');
      return res.status(403).json({
        error: 'Cách ly bảo mật: Bạn không có quyền xem bảng tin hoặc kế hoạch nội bộ của phòng ban này.',
      });
    }
  }

  const posts = getFeedPosts(roomId);
  const formatted = posts.map((p) => ({
    ...p,
    media_files: typeof p.media_files === 'string' ? JSON.parse(p.media_files || '[]') : p.media_files,
    poll: getPollByPostId(p.id, user.id),
  }));

  return res.json({ room_name: room.room_name, posts: formatted });
}

// 4. Vote on Poll
export function voteOnPoll(req: AuthenticatedRequest, res: Response) {
  const { pollId } = req.params;
  const { optionIndex } = req.body;
  const user = req.user!;

  if (optionIndex === undefined || typeof optionIndex !== 'number') {
    return res.status(400).json({ error: 'Chỉ số bình chọn optionIndex không hợp lệ.' });
  }

  try {
    votePoll(pollId, user.id, optionIndex);

    // Retrieve updated poll status
    const pollRow = db.prepare('SELECT post_id FROM post_polls WHERE id = ?').get(pollId) as any;
    if (pollRow) {
      const updatedPoll = getPollByPostId(pollRow.post_id, user.id);
      if (ioInstance) {
        ioInstance.emit('feed:poll_voted', { pollId, updatedPoll });
      }
    }

    logActivity(user, 'POLL_VOTED', { pollId, optionIndex }, req.ip, 'LOW');
    return res.json({ message: 'Bình chọn thành công!', pollId, optionIndex });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

// 5. Get Workspace Drive Files
export function getWorkspaceDriveFiles(req: AuthenticatedRequest, res: Response) {
  try {
    const files = getAllWorkspaceFiles();
    return res.json({ files });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

// 6. Create Post Comment
export function createPostComment(req: AuthenticatedRequest, res: Response) {
  const { postId } = req.params;
  const { content } = req.body;
  const user = req.user!;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Nội dung bình luận không được để trống' });
  }

  // Check post existence
  const post = db.prepare('SELECT * FROM feed_posts WHERE id = ?').get(postId) as any;
  if (!post) {
    return res.status(404).json({ error: 'Bài viết không tồn tại' });
  }

  // If scoped room, verify membership
  if (post.room_id) {
    const room = getRoomById(post.room_id);
    if (room && room.is_global !== 1 && user.role !== 'SERVER_ADMIN' && room.owner_id !== user.id) {
      const perm = getUserRoomPermission(post.room_id, user.id);
      if (!perm || perm.status !== 'ALLOWED') {
        return res.status(403).json({ error: 'Bạn không có quyền bình luận trong bài viết của phòng này' });
      }
    }
  }

  const commentId = `cmt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  dbCreatePostComment(commentId, postId, user.id, user.full_name, user.role, content.trim());

  const commentPayload = {
    id: commentId,
    post_id: postId,
    author_id: user.id,
    author_name: user.full_name,
    author_username: user.username,
    author_role: user.role,
    content: content.trim(),
    created_at: new Date().toISOString(),
  };

  // Broadcast comment to real-time clients
  if (ioInstance) {
    if (post.room_id) {
      ioInstance.to(`room_${post.room_id}`).emit('feed:new_comment', { postId, comment: commentPayload });
    } else {
      ioInstance.emit('feed:new_comment', { postId, comment: commentPayload });
    }
  }

  logActivity(user, 'POST_COMMENT_CREATED', { postId, commentId }, req.ip, 'LOW');
  return res.status(201).json({ message: 'Đã gửi bình luận thành công', comment: commentPayload });
}

// 7. Get Post Comments
export function getPostCommentsHandler(req: AuthenticatedRequest, res: Response) {
  const { postId } = req.params;
  const user = req.user!;

  const post = db.prepare('SELECT * FROM feed_posts WHERE id = ?').get(postId) as any;
  if (!post) {
    return res.status(404).json({ error: 'Bài viết không tồn tại' });
  }

  if (post.room_id) {
    const room = getRoomById(post.room_id);
    if (room && room.is_global !== 1 && user.role !== 'SERVER_ADMIN' && room.owner_id !== user.id) {
      const perm = getUserRoomPermission(post.room_id, user.id);
      if (!perm || perm.status !== 'ALLOWED') {
        return res.status(403).json({ error: 'Không có quyền truy cập bình luận bài viết này' });
      }
    }
  }

  const comments = dbGetPostComments(postId);
  return res.json({ comments });
}

// Helper: check if a ROOM_OWNER manages/belongs to a specific non-global department room
function isDepartmentHeadOfRoom(user: any, room: any): boolean {
  if (!user || !room || room.is_global === 1) return false;
  if (room.owner_id === user.id) return true;
  if (user.role !== 'ROOM_OWNER') return false;
  const dept = (user.department || '').trim().toLowerCase();
  const rName = (room.room_name || '').trim().toLowerCase();
  if (dept && rName && (rName.includes(dept) || dept.includes(rName))) {
    const perm = getUserRoomPermission(room.id, user.id);
    if (perm && perm.status === 'ALLOWED') return true;
  }
  return false;
}

// 8. Get All Feed Posts across System (Server Admin: all rooms; Room Owner: ONLY their own department rooms + own posts)
export function getAllFeedPostsAdmin(req: AuthenticatedRequest, res: Response) {
  const user = req.user!;
  try {
    let posts: any[] = [];
    if (user.role === 'SERVER_ADMIN') {
      posts = db.prepare(`
        SELECT p.*,
               u.full_name AS author_name,
               u.username AS author_username,
               u.role AS author_role,
               u.department AS author_department,
               r.room_name AS room_name
        FROM feed_posts p
        JOIN users u ON p.author_id = u.id
        LEFT JOIN rooms r ON p.room_id = r.id
        ORDER BY p.created_at DESC
        LIMIT 200
      `).all();
    } else {
      // ROOM_OWNER (Trưởng ban): ONLY posts in department rooms they manage (or their own posts), NEVER other departments or other users' Global posts
      const allNonGlobalAndOwn = db.prepare(`
        SELECT p.*,
               u.full_name AS author_name,
               u.username AS author_username,
               u.role AS author_role,
               u.department AS author_department,
               r.room_name AS room_name,
               r.owner_id AS room_owner_id,
               r.is_global AS room_is_global
        FROM feed_posts p
        JOIN users u ON p.author_id = u.id
        LEFT JOIN rooms r ON p.room_id = r.id
        WHERE p.author_id = ? OR (p.room_id IS NOT NULL AND (r.is_global IS NULL OR r.is_global != 1))
        ORDER BY p.created_at DESC
        LIMIT 200
      `).all(user.id) as any[];

      posts = allNonGlobalAndOwn.filter((p) => {
        if (p.author_id === user.id) return true;
        if (!p.room_id) return false;
        return isDepartmentHeadOfRoom(user, {
          id: p.room_id,
          owner_id: p.room_owner_id,
          room_name: p.room_name,
          is_global: p.room_is_global,
        });
      });
    }

    const formatted = posts.map((p) => ({
      ...p,
      media_files: typeof p.media_files === 'string' ? JSON.parse(p.media_files || '[]') : p.media_files || [],
    }));
    return res.json({ posts: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

// 9. Delete Feed Post:
//    - SERVER_ADMIN: can delete ANY post in ANY room or Global Channel
//    - ROOM_OWNER (Trưởng ban): can ONLY delete posts in their managed/affiliated department room(s) (plus their own posts)
//    - Author: can delete their own mistaken post
export function deleteFeedPost(req: AuthenticatedRequest, res: Response) {
  const { postId } = req.params;
  const user = req.user!;

  try {
    const post = db.prepare('SELECT * FROM feed_posts WHERE id = ?').get(postId) as any;
    if (!post) {
      return res.status(404).json({ error: 'Bài viết không tồn tại hoặc đã bị xóa.' });
    }

    const isAdmin = user.role === 'SERVER_ADMIN';
    const isAuthor = post.author_id === user.id;
    let isManagedDepartmentHead = false;
    if (post.room_id) {
      const room = getRoomById(post.room_id);
      if (room && isDepartmentHeadOfRoom(user, room)) {
        isManagedDepartmentHead = true;
      }
    }

    if (!isAdmin && !isAuthor && !isManagedDepartmentHead) {
      logActivity(user, 'FEED_POST_DELETE_DENIED', { postId, roomId: post.room_id || 'GLOBAL' }, req.ip, 'MEDIUM');
      return res.status(403).json({
        error:
          user.role === 'ROOM_OWNER'
            ? 'Trưởng ban chỉ có quyền xóa bài viết thuộc phòng/ban trực thuộc mình quản lý (hoặc bài do chính mình đăng).'
            : 'Bạn chỉ có thể xóa bài viết do chính mình đăng.',
      });
    }

    try {
      db.prepare('DELETE FROM post_comments WHERE post_id = ?').run(postId);
    } catch {}
    try {
      const poll = db.prepare('SELECT id FROM post_polls WHERE post_id = ?').get(postId) as any;
      if (poll) {
        db.prepare('DELETE FROM poll_votes WHERE poll_id = ?').run(poll.id);
        db.prepare('DELETE FROM post_polls WHERE id = ?').run(poll.id);
      }
    } catch {}

    db.prepare('DELETE FROM feed_posts WHERE id = ?').run(postId);

    logActivity(
      user,
      'FEED_POST_DELETED',
      { postId, title: post.title, authorId: post.author_id, roomId: post.room_id || 'GLOBAL' },
      req.ip,
      'LOW'
    );

    if (ioInstance) {
      ioInstance.emit('feed:post_deleted', { postId, roomId: post.room_id || null });
    }

    return res.json({ message: 'Đã xóa bài viết thành công.', postId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
