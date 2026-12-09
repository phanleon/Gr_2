import { io as ClientIO } from 'socket.io-client';
import Database from 'better-sqlite3';
import { startServer } from './server/index';

async function request(path: string, method = 'GET', body?: any, token?: string, edition = 'SERVER') {
  const headers: any = { 'Content-Type': 'application/json', 'x-app-edition': edition };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`http://127.0.0.1:8080${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function runTests() {
  console.log('=== ULTRAVIEWER REMOTE STREAM & CONTROL TEST SUITE ===\n');

  try {
    await startServer(8080);
  } catch (e) {}

  // 1. Log in admin & staff_bob
  console.log('1) Authenticating Admin and Staff Bob...');
  const adminRes = await request('/api/auth/login', 'POST', { username: 'admin', password: 'Server@123456' }, undefined, 'SERVER');
  const adminToken = adminRes.data.token;

  let bobRes = await request('/api/auth/login', 'POST', { username: 'staff_bob', password: 'Staff@123456' }, undefined, 'CLIENT');
  const bobToken = bobRes.data?.token;

  // 2. Fetch Bob's UltraViewer credentials
  const bobCreds = await request('/api/ultraviewer/me', 'GET', undefined, bobToken);
  console.log(`   -> Bob's UltraViewer ID: ${bobCreds.data.ultra_id}, PIN: ${bobCreds.data.ultra_pass}`);

  // 3. Connect Sockets for both
  console.log('2) Connecting real-time Socket.io for Admin and Bob...');
  const adminSocket = ClientIO('http://127.0.0.1:8080', {
    auth: { token: adminToken },
    transports: ['websocket'],
  });
  const bobSocket = ClientIO('http://127.0.0.1:8080', {
    auth: { token: bobToken },
    transports: ['websocket'],
  });

  await Promise.all([
    new Promise<void>((r) => adminSocket.on('connect', () => r())),
    new Promise<void>((r) => bobSocket.on('connect', () => r())),
  ]);
  console.log(`   -> Admin Socket ID: ${adminSocket.id}, Bob Socket ID: ${bobSocket.id}`);

  // 4. Verify partner credentials via API
  console.log('3) Verifying Bob credentials via POST /api/ultraviewer/verify...');
  const verifyRes = await request('/api/ultraviewer/verify', 'POST', {
    partner_id: bobCreds.data.ultra_id,
    partner_password: bobCreds.data.ultra_pass,
  }, adminToken);

  if (!verifyRes.ok || !verifyRes.data.success) {
    throw new Error(`Failed to verify credentials: ${JSON.stringify(verifyRes.data)}`);
  }
  console.log('   -> Verified successfully! Target socket ID:', verifyRes.data.targetSocketId);

  // 5. Test desktop:start_remote_session
  console.log('4) Testing instant session initiation (desktop:start_remote_session)...');
  const sessionStartedPromise = new Promise<any>((resolve) => {
    bobSocket.on('desktop:start_remote_session', (data) => resolve(data));
  });

  adminSocket.emit('desktop:start_remote_session', {
    targetSocketId: bobSocket.id,
    partnerId: bobCreds.data.ultra_id,
  });

  const sessionData = await sessionStartedPromise;
  console.log(`   -> Bob received session start from: ${sessionData.operator.full_name} (${sessionData.operatorSocketId})`);

  // 6. Test WebSocket JPEG Frame Streaming
  console.log('5) Testing WebSocket JPEG frame streaming across network...');
  const frameReceivedPromise = new Promise<any>((resolve) => {
    adminSocket.on('desktop:frame_data', (data) => resolve(data));
  });

  const dummyFrameBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  bobSocket.emit('desktop:frame_data', {
    operatorSocketId: adminSocket.id,
    frameBase64: dummyFrameBase64,
    timestamp: Date.now(),
  });

  const receivedFrame = await frameReceivedPromise;
  console.log(`   -> Admin received frame data! Length: ${receivedFrame.frameBase64.length} bytes, Latency: ${Date.now() - receivedFrame.timestamp}ms`);

  // 7. Test Remote Input Event (Mouse Move / Click)
  console.log('6) Testing remote mouse/keyboard input event dispatch...');
  const inputPromise = new Promise<any>((resolve) => {
    bobSocket.on('desktop:input_event', (event) => resolve(event));
  });

  adminSocket.emit('desktop:input_event', {
    targetSocketId: bobSocket.id,
    event: {
      type: 'mouse_move',
      xRatio: 0.5,
      yRatio: 0.5,
      button: 'left',
    },
  });

  const receivedInput = await inputPromise;
  console.log(`   -> Bob received remote mouse input: ${receivedInput.type} at (${receivedInput.xRatio}, ${receivedInput.yRatio})`);

  // 8. Test Clipboard Sync
  console.log('7) Testing clipboard synchronization...');
  const clipPromise = new Promise<any>((resolve) => {
    bobSocket.on('desktop:clipboard_sync', (data) => resolve(data));
  });

  adminSocket.emit('desktop:clipboard_sync', {
    targetSocketId: bobSocket.id,
    text: 'Hello from remote operator clipboard!',
  });

  const receivedClip = await clipPromise;
  console.log(`   -> Bob received clipboard text: "${receivedClip.text}" from ${receivedClip.from}`);

  // 9. Test File Transfer
  console.log('8) Testing UltraViewer in-session file transfer...');
  const filePromise = new Promise<any>((resolve) => {
    bobSocket.on('desktop:file_transfer', (data) => resolve(data));
  });

  adminSocket.emit('desktop:file_transfer', {
    targetSocketId: bobSocket.id,
    fileName: 'test-document.pdf',
    fileSize: 1024,
    fileData: 'dGVzdCBjb250ZW50',
  });

  const receivedFile = await filePromise;
  console.log(`   -> Bob received remote file: ${receivedFile.fileName} (${receivedFile.fileSize} bytes)`);

  // 10. Test Emergency F12 / Terminate Session
  console.log('9) Testing session termination & F12 panic disconnect...');
  const terminatePromise = new Promise<any>((resolve) => {
    adminSocket.on('desktop:terminate_control', (data) => resolve(data));
  });

  bobSocket.emit('desktop:terminate_control', {
    targetSocketId: adminSocket.id,
  });

  await terminatePromise;
  console.log('   -> Admin received session termination signal.');

  adminSocket.disconnect();
  bobSocket.disconnect();

  console.log('\n=== ALL 9 ULTRAVIEWER REMOTE STREAM & CONTROL TESTS PASSED 100%! ===');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
