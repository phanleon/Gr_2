import {
  initDatabase,
  db,
  toggleMessageReaction,
  getMessageReactions,
  createPostComment,
  getPostComments,
  getFeedPosts,
  getMessages,
  getUserPermittedRooms,
  getRooms,
  getRoomById
} from './server/db/database';

async function runTests() {
  console.log('--- STARTING COMPREHENSIVE FEATURES TEST ---');
  initDatabase();

  const userA = 'user_admin_root';
  const userB = 'user_1793363895562_eqkhs';
  const userC = 'user_1793363895681_2mb0z';
  const globalRoom = 'room_global_broadcast';

  // 1. Test Message Reactions
  console.log('\n[1] Testing Chat Message Reactions...');
  const testMsgId = 'msg_test_' + Date.now();
  db.prepare(`
    INSERT INTO messages (id, room_id, sender_id, receiver_id, content, file_metadata)
    VALUES (?, ?, ?, NULL, 'Xin chào mọi người!', NULL)
  `).run(testMsgId, globalRoom, userA);

  // Toggle reaction: add 👍
  const r1 = toggleMessageReaction(testMsgId, userB, 'Nguyen Van IT', '👍');
  console.log('Toggled 👍 on:', r1);
  if (r1.action !== 'added') throw new Error('Expected reaction to be added');

  // Toggle reaction: add ❤️
  toggleMessageReaction(testMsgId, userC, 'Bob Staff', '❤️');
  // User B also adds ❤️
  toggleMessageReaction(testMsgId, userB, 'Nguyen Van IT', '❤️');

  const reactions = getMessageReactions(testMsgId);
  console.log('Reactions on message:', JSON.stringify(reactions, null, 2));
  if (reactions['❤️'].count !== 2 || reactions['👍'].count !== 1) throw new Error('Expected 2 ❤️ and 1 👍');

  // Verify getMessages attaches aggregated reactions
  const messages = getMessages(globalRoom);
  const foundMsg = messages.find((m: any) => m.id === testMsgId);
  console.log('Aggregated reactions in message:', JSON.stringify(foundMsg?.reactions, null, 2));
  if (!foundMsg?.reactions || Object.keys(foundMsg.reactions).length !== 2) {
    throw new Error('Expected 2 distinct emoji groupings (👍, ❤️)');
  }

  // Toggle off 👍 by userB
  const r2 = toggleMessageReaction(testMsgId, userB, 'Nguyen Van IT', '👍');
  console.log('Toggled 👍 off:', r2);
  if (r2.action !== 'removed') throw new Error('Expected reaction to be removed');

  const messagesAfterRemove = getMessages(globalRoom);
  const foundMsgAfter = messagesAfterRemove.find((m: any) => m.id === testMsgId);
  console.log('Reactions after toggle off:', JSON.stringify(foundMsgAfter?.reactions, null, 2));
  if (foundMsgAfter?.reactions?.['👍']) {
    throw new Error('Expected 👍 to be gone');
  }
  console.log('✓ Chat Message Reactions test passed!');

  // 2. Test Feed Post with Media (Images & Videos)
  console.log('\n[2] Testing Feed Post with Media attachments...');
  const testPostId = 'post_test_' + Date.now();
  const mediaFiles = [
    { type: 'image', url: '/uploads/sample_pic.png', name: 'diagram.png', size: 102400 },
    { type: 'video', url: '/uploads/sample_video.mp4', name: 'demo.mp4', size: 5242880 }
  ];

  db.prepare(`
    INSERT INTO feed_posts (id, room_id, author_id, title, content, media_files, ai_summary)
    VALUES (?, NULL, ?, 'Thông báo dự án mới', 'Nội dung kèm video demo và ảnh chụp sơ đồ!', ?, NULL)
  `).run(testPostId, userA, JSON.stringify(mediaFiles));

  const globalPosts = getFeedPosts(null);
  const createdPost = globalPosts.find((p: any) => p.id === testPostId);
  if (!createdPost) throw new Error('Post not found in feed');
  console.log('Created Post media_files:', JSON.stringify(createdPost.media_files, null, 2));
  if (!createdPost.media_files || createdPost.media_files.length !== 2) {
    throw new Error('Expected 2 media files attached');
  }
  console.log('✓ Feed Post with Media test passed!');

  // 3. Test Post Comments
  console.log('\n[3] Testing Post Comments...');
  const c1 = createPostComment('comm_1_' + Date.now(), testPostId, userB, 'Nguyen Van IT', 'leader', 'Video demo rất trực quan!');
  const c2 = createPostComment('comm_2_' + Date.now(), testPostId, userC, 'Bob Staff', 'member', 'Đồng ý triển khai tuần tới.');
  console.log('Created comments:', c1, c2);

  const comments = getPostComments(testPostId);
  console.log('Fetched comments for post:', JSON.stringify(comments, null, 2));
  if (comments.length !== 2) throw new Error('Expected 2 comments');

  // Verify getFeedPosts attaches comments & comments_count
  const updatedFeed = getFeedPosts(null);
  const postWithComments = updatedFeed.find((p: any) => p.id === testPostId);
  console.log('Post comments_count:', postWithComments?.comments_count);
  console.log('Post comments embedded:', postWithComments?.comments?.length);
  if (postWithComments?.comments_count !== 2 || postWithComments?.comments?.length !== 2) {
    throw new Error('Expected 2 comments attached to feed post');
  }
  console.log('✓ Post Comments test passed!');

  // 4. Test Room Feed Scoping & Permissions
  console.log('\n[4] Testing Room Feed Scoping & Permissions...');
  const rooms = getRooms();
  console.log('Existing rooms:', rooms.map((r: any) => ({ id: r.id, name: r.room_name })));

  const privateRoom = rooms.find((r: any) => r.is_global !== 1);
  if (!privateRoom) throw new Error('Need at least one private room in database');
  const privateRoomId = privateRoom.id;

  const secretPostId = 'post_secret_' + Date.now();
  db.prepare(`
    INSERT INTO feed_posts (id, room_id, author_id, title, content, media_files, ai_summary)
    VALUES (?, ?, ?, 'Tài liệu mật phòng riêng', 'Chỉ thành viên phòng này mới được xem!', '[]', NULL)
  `).run(secretPostId, privateRoomId, userB);

  // Global feed should NOT contain the private room post
  const globalFeedCheck = getFeedPosts(null);
  const foundInGlobal = globalFeedCheck.find((p: any) => p.id === secretPostId);
  if (foundInGlobal) throw new Error('Private room post should NOT be visible in global feed!');
  console.log('Verified: Private room post is NOT visible in global feed.');

  // Room feed SHOULD contain the private room post
  const roomFeedCheck = getFeedPosts(privateRoomId);
  const foundInRoom = roomFeedCheck.find((p: any) => p.id === secretPostId);
  if (!foundInRoom) throw new Error('Private room post should be visible in room feed!');
  console.log('Verified: Private room post is correctly returned in room feed.');

  // 5. Test getUserPermittedRooms
  console.log('\n[5] Testing getUserPermittedRooms...');
  db.prepare(`
    INSERT OR REPLACE INTO room_permissions (room_id, user_id, status)
    VALUES (?, ?, 'ALLOWED')
  `).run(privateRoomId, userB);

  const permitted = getUserPermittedRooms(userB);
  console.log('Permitted room IDs for userB:', permitted);
  if (!permitted.some((r: any) => r.id === privateRoomId)) {
    throw new Error('Expected private room to be in permitted list for userB');
  }
  console.log('✓ getUserPermittedRooms test passed!');

  console.log('\n========================================');
  console.log('ALL FEATURE VERIFICATION TESTS PASSED SUCCESSFULLY!');
  console.log('========================================');
}

runTests().catch(err => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
