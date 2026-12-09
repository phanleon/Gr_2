"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setFeedSocketIO = setFeedSocketIO;
exports.createFeedPost = createFeedPost;
exports.getGlobalFeed = getGlobalFeed;
exports.getDepartmentFeed = getDepartmentFeed;
const database_1 = require("../db/database");
const auditLogger_1 = require("../middleware/auditLogger");
let ioInstance = null;
function setFeedSocketIO(io) {
    ioInstance = io;
}
// 1. Create Feed Post (Global or Scoped Room)
function createFeedPost(req, res) {
    const { title, content, room_id, media_files } = req.body;
    const user = req.user;
    if (!title || !content) {
        return res.status(400).json({ error: 'Tiêu đề và nội dung bài viết không được để trống' });
    }
    // Scoped Department Verification
    if (room_id) {
        const room = (0, database_1.getRoomById)(room_id);
        if (!room) {
            return res.status(404).json({ error: 'Phòng ban không tồn tại' });
        }
        const isAdmin = user.role === 'SERVER_ADMIN';
        const isOwner = room.owner_id === user.id;
        if (!isAdmin && !isOwner) {
            const permission = (0, database_1.getUserRoomPermission)(room_id, user.id);
            if (!permission || permission.status !== 'ALLOWED') {
                (0, auditLogger_1.logActivity)(user, 'FEED_POST_UNAUTHORIZED', { room_id, title }, req.ip, 'MEDIUM');
                return res.status(403).json({
                    error: 'Truy cập bị từ chối: Bạn không phải thành viên được cấp phép (ALLOWED) của phòng ban này.',
                });
            }
        }
    }
    const postId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const mediaJson = JSON.stringify(media_files || []);
    database_1.db.prepare(`
    INSERT INTO feed_posts (id, room_id, author_id, title, content, media_files, ai_summary)
    VALUES (?, ?, ?, ?, ?, ?, NULL)
  `).run(postId, room_id || null, user.id, title, content, mediaJson);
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
        created_at: new Date().toISOString(),
    };
    (0, auditLogger_1.logActivity)(user, 'FEED_POST_CREATED', { postId, room_id: room_id || 'GLOBAL', title }, req.ip, 'LOW');
    if (ioInstance) {
        if (room_id) {
            ioInstance.to(`room_${room_id}`).emit('feed:new_post', createdPost);
        }
        else {
            ioInstance.emit('feed:new_post', createdPost);
        }
    }
    return res.status(201).json({
        message: 'Bài đăng kế hoạch/báo cáo đã được xuất bản',
        post: createdPost,
    });
}
// 2. Get Global Feed Posts (Broadcast Channel)
function getGlobalFeed(req, res) {
    const posts = (0, database_1.getFeedPosts)(null);
    const formatted = posts.map((p) => ({
        ...p,
        media_files: typeof p.media_files === 'string' ? JSON.parse(p.media_files || '[]') : p.media_files,
    }));
    return res.json({ posts: formatted });
}
// 3. Get Scoped Department Feed Posts (Strictly Isolated)
function getDepartmentFeed(req, res) {
    const { roomId } = req.params;
    const user = req.user;
    if (roomId === 'global') {
        return getGlobalFeed(req, res);
    }
    const room = (0, database_1.getRoomById)(roomId);
    if (!room) {
        return res.status(404).json({ error: 'Phòng ban không tồn tại' });
    }
    const isAdmin = user.role === 'SERVER_ADMIN';
    const isOwner = room.owner_id === user.id;
    if (!isAdmin && !isOwner) {
        const permission = (0, database_1.getUserRoomPermission)(roomId, user.id);
        if (!permission || permission.status !== 'ALLOWED') {
            (0, auditLogger_1.logActivity)(user, 'FEED_ACCESS_DENIED', { roomId, room_name: room.room_name }, req.ip, 'MEDIUM');
            return res.status(403).json({
                error: 'Cách ly bảo mật: Bạn không có quyền xem bảng tin hoặc kế hoạch nội bộ của phòng ban này.',
            });
        }
    }
    const posts = (0, database_1.getFeedPosts)(roomId);
    const formatted = posts.map((p) => ({
        ...p,
        media_files: typeof p.media_files === 'string' ? JSON.parse(p.media_files || '[]') : p.media_files,
    }));
    return res.json({ room_name: room.room_name, posts: formatted });
}
