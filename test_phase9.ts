import http from 'http';
import { startServer } from './server/index';
import { db } from './server/db/database';

const TEST_PORT = 8094;
let server: http.Server;
let adminToken = '';
let bobToken = '';
let bobId = '';

async function runPhase9Tests() {
  console.log('=== STARTING PHASE 9 AUTOMATED TEST SUITE (CALENDAR, NOTIFICATIONS, POLLS, DRIVE) ===');
  server = await startServer(TEST_PORT);

  const baseUrl = `http://127.0.0.1:${TEST_PORT}`;

  try {
    // [1] Login as Admin & create test staff
    console.log('\n[1] Authenticating Admin & Staff...');
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'Server@123456' }),
    });
    const adminData = await adminLoginRes.json();
    adminToken = adminData.token;
    console.log('Admin login status:', adminLoginRes.status, 'OK');

    const bobUsername = `staff_p9_${Date.now()}`;
    const createBobRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: bobUsername,
        password: 'ClientPassword@123',
        full_name: 'Bob Phase 9 Staff',
        role: 'CLIENT',
        department: 'Operations',
      }),
    });
    const bobCreated = await createBobRes.json();
    bobId = bobCreated.user.id;

    const bobLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: bobUsername, password: 'ClientPassword@123' }),
    });
    const bobData = await bobLoginRes.json();
    bobToken = bobData.token;
    console.log('Staff login status:', bobLoginRes.status, 'User:', bobUsername);

    // [2] Testing Company Event Management
    console.log('\n[2] Testing Company Event & Scheduled Meeting APIs...');
    const eventDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const createEventRes = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: 'Hội Thảo Chiến Lược An Ninh Mạng Q4',
        description: 'Đánh giá các giải pháp bảo mật và quy trình vận hành hệ thống $0 chi phí.',
        event_date: eventDate,
        location_room_id: null,
        category: 'MEETING',
        is_important: 1,
      }),
    });
    const eventResult = await createEventRes.json();
    console.log('Create Event status:', createEventRes.status, 'Event ID:', eventResult.eventId);
    if (createEventRes.status !== 201) throw new Error('Create Event failed');

    // Bob tries to create event (Expect 403 Forbidden)
    const bobCreateRes = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({
        title: 'Client unauthorized event',
        event_date: eventDate,
      }),
    });
    console.log('Client create event status (Expect 403):', bobCreateRes.status);
    if (bobCreateRes.status !== 403) throw new Error('Expected 403 for Client event creation');

    // Fetch Events list
    const getEventsRes = await fetch(`${baseUrl}/api/events`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const eventsData = await getEventsRes.json();
    console.log('Events count on calendar:', eventsData.events?.length);
    const createdEventFound = eventsData.events.find((e: any) => e.id === eventResult.eventId);
    if (!createdEventFound) throw new Error('Created event not found in list');

    // [3] Testing In-App Live Notifications
    console.log('\n[3] Testing In-App Notifications & Unread Counters...');
    const getNotifsRes = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const notifsData = await getNotifsRes.json();
    console.log('Bob unread notifications count:', notifsData.unreadCount);
    if (notifsData.notifications.length === 0) throw new Error('Expected notifications for Bob');

    const firstNotif = notifsData.notifications[0];
    const markReadRes = await fetch(`${baseUrl}/api/notifications/${firstNotif.id}/read`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    console.log('Mark single notification read status:', markReadRes.status);

    const markAllRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    console.log('Mark all notifications read status:', markAllRes.status);

    const recheckNotifs = await (await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    })).json();
    console.log('Bob unread count after mark all read:', recheckNotifs.unreadCount);
    if (recheckNotifs.unreadCount !== 0) throw new Error('Unread count should be 0');

    // [4] Testing Interactive Feed Polls & Voting
    console.log('\n[4] Testing Interactive Feed Polls & Voting...');
    const createPostRes = await fetch(`${baseUrl}/api/feed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: 'Thăm dò ý kiến: Địa điểm tổ chức Year-End Party 2026',
        content: 'Mời toàn thể anh chị em bình chọn địa điểm tổ chức buổi tiệc tất niên của công ty!',
        poll: {
          question: 'Bạn muốn tổ chức Year-End Party ở đâu?',
          options: ['Đà Lạt sương mù', 'Phú Quốc biển đảo', 'Nha Trang resort'],
        },
      }),
    });
    const postData = await createPostRes.json();
    console.log('Create Post with Poll status:', createPostRes.status, 'Poll ID:', postData.post?.poll?.id);
    if (!postData.post?.poll?.id) throw new Error('Poll was not created with post');

    const pollId = postData.post.poll.id;

    // Bob votes for Option 1 ("Phú Quốc")
    const voteRes = await fetch(`${baseUrl}/api/feed/polls/${pollId}/vote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ optionIndex: 1 }),
    });
    console.log('Bob vote on poll status:', voteRes.status);
    if (voteRes.status !== 200) throw new Error('Vote poll failed');

    // Verify vote recorded in Feed query
    const feedRes = await fetch(`${baseUrl}/api/feed/global`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const feedData = await feedRes.json();
    const polledPost = feedData.posts.find((p: any) => p.id === postData.post.id);
    console.log('Poll total votes recorded:', polledPost?.poll?.totalVotes);
    console.log('Votes breakdown per option:', polledPost?.poll?.votesCount);
    console.log('Bob userVotedIndex:', polledPost?.poll?.userVotedIndex);
    if (polledPost?.poll?.totalVotes !== 1 || polledPost?.poll?.userVotedIndex !== 1) {
      throw new Error('Vote breakdown check failed');
    }

    // [5] Testing Workspace File Drive (Centralized File Asset Index)
    console.log('\n[5] Testing Workspace File Drive (Centralized Drive)...');
    // Insert a test message with file_metadata directly to verify aggregation
    db.prepare(`
      INSERT INTO messages (id, room_id, sender_id, receiver_id, content, file_metadata)
      VALUES (?, NULL, ?, NULL, 'Tài liệu thiết kế hạ tầng', ?)
    `).run(
      `msg_test_p9_${Date.now()}`,
      adminData.user.id,
      JSON.stringify({
        name: 'Architecture_Blueprint_Q4_2026.pdf',
        size: 4521980,
        path: '/uploads/blueprint_q4.pdf',
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      })
    );

    const driveRes = await fetch(`${baseUrl}/api/drive/files`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const driveData = await driveRes.json();
    console.log('Workspace Drive files count:', driveData.files?.length);
    const driveBlueprint = driveData.files?.find((f: any) => f.name === 'Architecture_Blueprint_Q4_2026.pdf');
    if (!driveBlueprint) throw new Error('Blueprint file not found in drive');
    console.log('Drive file details:', {
      name: driveBlueprint.name,
      size: driveBlueprint.size,
      source: driveBlueprint.source,
      uploader: driveBlueprint.uploader,
      sha256: driveBlueprint.sha256.substring(0, 16) + '...',
    });

    // Clean up created event
    await fetch(`${baseUrl}/api/events/${eventResult.eventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    console.log('Cleaned up test event successfully.');

    console.log('\n=== ALL PHASE 9 TESTS PASSED PERFECTLY (100%)! ===');
  } finally {
    server.close();
  }
}

runPhase9Tests().catch((err) => {
  console.error('Phase 9 Test Failure:', err);
  if (server) server.close();
  process.exit(1);
});

