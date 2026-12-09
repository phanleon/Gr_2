import { startServer } from './server/index';
import { io as ClientIO } from 'socket.io-client';
import { win32RemoteControl } from './electron/services/win32RemoteControl';
import { FREE_STUN_SERVERS } from './server/sockets/signalingSocket';

async function request(url: string, method: string = 'GET', body: any = null, token: string | null = null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`http://127.0.0.1:8080${url}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function runTests() {
  console.log('=== STARTING PHASE 5 AUTOMATED TEST SUITE ===');
  const server = await startServer(8080);

  try {
    // 1. Authenticate users
    console.log('\n[1] Authenticating Operator (it_head) and Target Client (bob_staff)...');
    let itLogin = await request('/api/auth/login', 'POST', { username: 'it_head', password: 'OwnerPassword@123' });
    if (!itLogin.data?.token) {
      itLogin = await request('/api/auth/login', 'POST', { username: 'it_head', password: 'Owner@123456' });
    }
    const itToken = itLogin.data.token;
    const itUser = itLogin.data.user;

    const bobLogin = await request('/api/auth/login', 'POST', { username: 'bob_staff', password: 'ClientPassword@123' });
    const bobToken = bobLogin.data.token;
    const bobUser = bobLogin.data.user;

    // Connect Sockets
    const itSocket = ClientIO('http://127.0.0.1:8080', { auth: { token: itToken }, transports: ['websocket'] });
    const bobSocket = ClientIO('http://127.0.0.1:8080', { auth: { token: bobToken }, transports: ['websocket'] });

    await Promise.all([
      new Promise((res) => itSocket.on('connect', res)),
      new Promise((res) => bobSocket.on('connect', res)),
    ]);
    console.log('Sockets connected for Operator and Client.');

    // 2. Test WebRTC Video Call Signaling & Mute Enforcement
    console.log('\n[2] Testing WebRTC Video Call Signaling ($0 STUN & Mute Sync)...');
    console.log('Free STUN servers configured:', FREE_STUN_SERVERS);

    const testRoomId = 'room_global_broadcast';

    const bobPeerJoinedPromise = new Promise((resolve) => {
      bobSocket.on('webrtc:peer_joined', (peer) => {
        console.log('[WebRTC Event] Bob detected peer joined:', peer.peerName, `(isMuted: ${peer.isMuted})`);
        resolve(peer);
      });
    });

    // Bob joins call first
    bobSocket.emit('webrtc:join_call', { roomId: testRoomId });
    await new Promise((res) => setTimeout(res, 100));

    // Operator joins call
    itSocket.emit('webrtc:join_call', { roomId: testRoomId });
    const peerJoined = await bobPeerJoinedPromise;
    if (!peerJoined) throw new Error('Peer joined event was not received');

    // Test SDP Offer/Answer relay
    const receivedOfferPromise = new Promise((resolve) => {
      bobSocket.on('webrtc:offer', (payload) => {
        console.log('[WebRTC Event] Bob received SDP Offer from:', payload.fromUserName, 'Type:', payload.type);
        resolve(payload);
      });
    });

    itSocket.emit('webrtc:offer', {
      toSocketId: bobSocket.id,
      offer: { type: 'offer', sdp: 'v=0\r\no=- 42 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' },
      type: 'call',
    });

    await receivedOfferPromise;

    // 3. Test UltraViewer Remote Desktop Control & win32RemoteControl
    console.log('\n[3] Testing UltraViewer Remote Desktop Control & FFI Injection...');
    const desktopControlRequestedPromise = new Promise((resolve) => {
      bobSocket.on('desktop:control_requested', (payload) => {
        console.log('[UltraViewer Event] Bob received remote control request from:', payload.operator.full_name);
        resolve(payload);
      });
    });

    itSocket.emit('desktop:request_control', { targetClientId: bobUser.id });
    const reqPayload: any = await desktopControlRequestedPromise;

    // Bob accepts and starts local Win32 control session
    win32RemoteControl.startSession();
    const resolution = win32RemoteControl.getScreenResolution();
    console.log('Target screen resolution detected by win32RemoteControl:', resolution);

    // Operator sends normalized mouse move (center of screen: 0.5, 0.5)
    console.log('Operator dispatching normalized mouse_move (xRatio: 0.5, yRatio: 0.5)...');
    let inputReceived = false;

    bobSocket.on('desktop:input_event', (event) => {
      console.log('[Client Bob] Received remote input event:', event);
      win32RemoteControl.handleRemoteInput(event);
      inputReceived = true;
    });

    itSocket.emit('desktop:input_event', {
      targetSocketId: bobSocket.id,
      event: { type: 'mouse_move', xRatio: 0.5, yRatio: 0.5 },
    });

    await new Promise((res) => setTimeout(res, 200));
    if (!inputReceived) throw new Error('Mouse event was not relayed');

    // 4. Test WebSocket JPEG Frame Fallback Relay
    console.log('\n[4] Testing WebSocket JPEG Frame Relay Fallback...');
    const framePromise = new Promise((resolve) => {
      itSocket.on('desktop:frame_data', (frame) => {
        console.log('[Operator] Received fallback JPEG frame relay (Timestamp:', frame.timestamp, 'bytes:', frame.frameBase64.length, ')');
        resolve(frame);
      });
    });

    bobSocket.emit('desktop:frame_data', {
      operatorSocketId: itSocket.id,
      frameBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      timestamp: Date.now(),
    });

    await framePromise;

    // 5. Test F12 Emergency Panic Hook
    console.log('\n[5] Testing F12 Emergency Local Disconnect Hook...');
    let panicHookTriggered = false;

    win32RemoteControl.on('panic_disconnect', (data) => {
      console.log('[Client Bob] Win32 F12 Panic Hook fired:', data.reason);
      panicHookTriggered = true;
    });

    // Simulate pressing F12
    win32RemoteControl.handleRemoteInput({
      type: 'key_down',
      key: 'F12',
      vkCode: 0x7b,
    });

    if (!panicHookTriggered) {
      throw new Error('F12 emergency panic hook did not trigger!');
    }

    win32RemoteControl.stopSession();
    itSocket.disconnect();
    bobSocket.disconnect();

    console.log('\n=== ALL PHASE 5 TESTS PASSED PERFECTLY! ===');
  } finally {
    server.close();
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 5 test failed:', err);
    process.exit(1);
  });
