import assert from 'assert';
import { io as ioClient, Socket } from 'socket.io-client';
import { startServer } from './server/index';
import { initDatabase, db } from './server/db/database';
import http from 'http';

const TEST_PORT = 8100;
const SERVER_URL = `http://localhost:${TEST_PORT}`;

async function runPhase12Tests() {
  console.log('=== STARTING PHASE 12 AUTOMATED TEST SUITE (ANALYTICS, WHITEBOARD & DIAGNOSTICS) ===');
  initDatabase();
  const server = await startServer(TEST_PORT);

  try {
    // 1. Authenticate Admin and Staff
    console.log('\n[1] Authenticating Admin & Staff...');
    const adminLoginRes = await fetch(`${SERVER_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'Server@123456' }),
    });
    const adminLogin = await adminLoginRes.json();
    assert.strictEqual(adminLoginRes.status, 200);
    const adminToken = adminLogin.token;

    // Create staff user
    const staffUsername = `staff_p12_${Date.now()}`;
    const createStaffRes = await fetch(`${SERVER_URL}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: staffUsername,
        password: 'Password@123',
        full_name: 'Bob Staff Phase 12',
        role: 'CLIENT',
        department: 'Engineering',
      }),
    });
    assert.strictEqual(createStaffRes.status, 201);

    const staffLoginRes = await fetch(`${SERVER_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: staffUsername, password: 'Password@123' }),
    });
    const staffLogin = await staffLoginRes.json();
    assert.strictEqual(staffLoginRes.status, 200);
    const staffToken = staffLogin.token;
    console.log('Admin and Staff authenticated successfully.');

    // 2. Executive Productivity Analytics & Metrics
    console.log('\n[2] Testing Executive Productivity Analytics Metrics...');
    const metricsRes = await fetch(`${SERVER_URL}/api/analytics/metrics`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(metricsRes.status, 200);
    const metricsData = await metricsRes.json();
    assert.strictEqual(metricsData.success, true);
    assert.ok(metricsData.metrics.users.total >= 2);
    assert.ok(typeof metricsData.metrics.tasks.completionRate === 'number');
    assert.ok(typeof metricsData.metrics.security.securityScore === 'number');
    console.log('Metrics retrieved:', {
      users: metricsData.metrics.users,
      tasks: metricsData.metrics.tasks,
      security: metricsData.metrics.security,
    });

    // 3. AI Executive Digest Generation
    console.log('\n[3] Testing AI Executive Digest Generation...');
    const digestRes = await fetch(`${SERVER_URL}/api/analytics/generate-digest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ periodType: 'WEEKLY' }),
    });
    assert.strictEqual(digestRes.status, 201);
    const digestData = await digestRes.json();
    assert.strictEqual(digestData.success, true);
    assert.ok(digestData.report.id.startsWith('rep_'));
    assert.ok(digestData.report.ai_analysis.includes('BÁO CÁO TỔNG HỢP ĐIỀU HÀNH'));
    assert.ok(digestData.report.ai_analysis.includes('CÁC CHỈ SỐ VẬN HÀNH THEN CHỐT'));
    console.log('Generated AI Digest Report ID:', digestData.report.id);

    // List reports
    const listReportsRes = await fetch(`${SERVER_URL}/api/analytics/reports`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(listReportsRes.status, 200);
    const listReportsData = await listReportsRes.json();
    assert.ok(listReportsData.reports.length >= 1);
    const createdReport = listReportsData.reports.find((r: any) => r.id === digestData.report.id);
    assert.ok(createdReport);
    console.log('Verified report in SQLite archive. Author:', createdReport.author_name);

    // 4. Collaborative Whiteboard Snapshots
    console.log('\n[4] Testing Collaborative Whiteboard Snapshots...');
    const wbPayload = {
      title: 'Kiến Trúc Hạ Tầng Q4 Zero-Trust',
      canvasData: JSON.stringify({
        lines: [{ points: [10, 10, 50, 50], color: '#a855f7', width: 4 }],
        stickies: [{ id: 'sticky_1', text: 'Triển khai tường lửa SSH', x: 100, y: 100, color: 'yellow' }],
      }),
      thumbnailUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    };

    const saveWbRes = await fetch(`${SERVER_URL}/api/whiteboard/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify(wbPayload),
    });
    assert.strictEqual(saveWbRes.status, 201);
    const saveWbData = await saveWbRes.json();
    assert.strictEqual(saveWbData.success, true);
    const whiteboardId = saveWbData.snapshotId;
    console.log('Staff created Whiteboard snapshot ID:', whiteboardId);

    // List whiteboards
    const listWbRes = await fetch(`${SERVER_URL}/api/whiteboard`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(listWbRes.status, 200);
    const listWbData = await listWbRes.json();
    const foundWb = listWbData.snapshots.find((w: any) => w.id === whiteboardId);
    assert.ok(foundWb);
    assert.strictEqual(foundWb.title, 'Kiến Trúc Hạ Tầng Q4 Zero-Trust');

    // Get specific whiteboard
    const getWbRes = await fetch(`${SERVER_URL}/api/whiteboard/${whiteboardId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(getWbRes.status, 200);
    const getWbData = await getWbRes.json();
    assert.strictEqual(getWbData.snapshot.id, whiteboardId);

    // Delete whiteboard
    const delWbRes = await fetch(`${SERVER_URL}/api/whiteboard/${whiteboardId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(delWbRes.status, 200);
    console.log('Whiteboard snapshot deleted successfully.');

    // 5. System Diagnostics & Latency Ping
    console.log('\n[5] Testing System Diagnostics & Latency Ping...');
    const diagRes = await fetch(`${SERVER_URL}/api/system/diagnostics`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(diagRes.status, 200);
    const diagData = await diagRes.json();
    assert.strictEqual(diagData.success, true);
    assert.ok(diagData.diagnostics.database.journalMode === 'WAL');
    assert.ok(typeof diagData.diagnostics.database.sizeBytes === 'number');
    assert.ok(typeof diagData.diagnostics.processMemory.heapUsedMB === 'number');
    console.log('System Diagnostics retrieved:', {
      uptime: diagData.diagnostics.formattedUptime,
      heapUsedMB: diagData.diagnostics.processMemory.heapUsedMB,
      dbSize: diagData.diagnostics.database.sizeFormatted,
      dbWal: diagData.diagnostics.database.walSizeFormatted,
    });

    const pingStart = Date.now();
    const pingRes = await fetch(`${SERVER_URL}/api/system/ping`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ clientTimestamp: pingStart }),
    });
    assert.strictEqual(pingRes.status, 200);
    const pingData = await pingRes.json();
    assert.strictEqual(pingData.pong, true);
    assert.strictEqual(pingData.echo, pingStart);
    console.log('Latency ping verified. Roundtrip delay:', Date.now() - pingStart, 'ms');

    // 6. Real-Time Whiteboard Socket.io Signals
    console.log('\n[6] Testing Real-Time Whiteboard Socket.io Synchronization...');
    const adminSocket: Socket = ioClient(SERVER_URL, {
      auth: { token: adminToken },
      transports: ['websocket'],
    });
    const staffSocket: Socket = ioClient(SERVER_URL, {
      auth: { token: staffToken },
      transports: ['websocket'],
    });

    await new Promise<void>((resolve) => {
      let connectedCount = 0;
      const check = () => {
        connectedCount++;
        if (connectedCount === 2) resolve();
      };
      adminSocket.on('connect', check);
      staffSocket.on('connect', check);
    });

    const testRoomId = 'room_global_broadcast';
    adminSocket.emit('chat:join_room', { roomId: testRoomId });
    staffSocket.emit('chat:join_room', { roomId: testRoomId });
    await new Promise((r) => setTimeout(r, 200));

    // Test stroke broadcast
    const strokePromise = new Promise<any>((resolve) => {
      staffSocket.on('whiteboard:draw', (payload) => {
        resolve(payload);
      });
    });

    const testStroke = { tool: 'pen', color: '#8b5cf6', width: 3, points: [100, 100, 120, 150] };
    adminSocket.emit('whiteboard:draw', { roomId: testRoomId, stroke: testStroke });

    const receivedStrokePayload = await strokePromise;
    assert.deepStrictEqual(receivedStrokePayload.stroke, testStroke);
    assert.strictEqual(receivedStrokePayload.userName, 'Root Server Administrator');
    console.log('Staff successfully received live stroke from Admin in real-time!');

    // Test cursor broadcast
    const cursorPromise = new Promise<any>((resolve) => {
      staffSocket.on('whiteboard:cursor', (payload) => {
        resolve(payload);
      });
    });

    adminSocket.emit('whiteboard:cursor', { roomId: testRoomId, x: 250, y: 380 });
    const receivedCursorPayload = await cursorPromise;
    assert.strictEqual(receivedCursorPayload.x, 250);
    assert.strictEqual(receivedCursorPayload.y, 380);
    console.log('Staff successfully received collaborator pointer coordinates:', receivedCursorPayload);

    // Test clear broadcast
    const clearPromise = new Promise<any>((resolve) => {
      staffSocket.on('whiteboard:clear', (payload) => {
        resolve(payload);
      });
    });

    adminSocket.emit('whiteboard:clear', { roomId: testRoomId });
    const receivedClearPayload = await clearPromise;
    assert.strictEqual(receivedClearPayload.userName, 'Root Server Administrator');
    console.log('Staff successfully received whiteboard canvas clear signal!');

    // Clean up
    adminSocket.disconnect();
    staffSocket.disconnect();
    await fetch(`${SERVER_URL}/api/analytics/reports/${digestData.report.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    console.log('\n=== ALL PHASE 12 TESTS PASSED PERFECTLY (100%)! ===');
  } finally {
    server.close();
  }
}

runPhase12Tests().catch((err) => {
  console.error('Phase 12 test failed:', err);
  process.exit(1);
});

