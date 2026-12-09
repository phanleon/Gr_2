import { startServer } from './server/index';
import { io as ClientIO } from 'socket.io-client';

const TEST_PORT = 8089;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

async function request(url: string, method: string = 'GET', body: any = null, token: string | null = null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${url}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function runTests() {
  console.log('=== STARTING ROOM MANAGEMENT & REAL-TIME JOIN TEST SUITE ===');
  const server = await startServer(TEST_PORT);

  try {
    // 1. Authenticate Admin and Client (bob_staff)
    console.log('\n[1] Authenticating Admin and Client...');
    const adminLogin = await request('/api/auth/login', 'POST', {
      username: 'admin',
      password: 'Server@123456',
    });
    if (!adminLogin.data?.token) throw new Error('Admin login failed: ' + JSON.stringify(adminLogin.data));
    const adminToken = adminLogin.data.token;
    const adminUser = adminLogin.data.user;
    console.log('✓ Admin authenticated:', adminUser.username, adminUser.role);

    const bobLogin = await request('/api/auth/login', 'POST', {
      username: 'bob_staff',
      password: 'ClientPassword@123',
    });
    if (!bobLogin.data?.token) throw new Error('Bob login failed: ' + JSON.stringify(bobLogin.data));
    const bobToken = bobLogin.data.token;
    const bobUser = bobLogin.data.user;
    console.log('✓ Client Bob authenticated:', bobUser.username, bobUser.role);

    // 2. Connect Sockets for Real-time Verification
    console.log('\n[2] Connecting Real-Time Sockets for Admin and Client...');
    const adminSocket = ClientIO(BASE_URL, { auth: { token: adminToken }, transports: ['websocket'] });
    const bobSocket = ClientIO(BASE_URL, { auth: { token: bobToken }, transports: ['websocket'] });

    await Promise.all([
      new Promise((res) => adminSocket.on('connect', res)),
      new Promise((res) => bobSocket.on('connect', res)),
    ]);
    console.log('✓ Sockets connected successfully for both users');

    // 3. Test Real-time Broadcast when Server creates room
    console.log('\n[3] Testing Real-Time Room Creation Broadcast...');
    const testRoomCode = `TEST_${Date.now()}`;
    const testRoomPass = 'SecurePass@789';

    const roomCreatedPromise = new Promise((resolve) => {
      bobSocket.on('room:created', (payload) => {
        console.log('✓ Client Bob socket received instant room:created event:', payload);
        resolve(payload);
      });
    });

    const createRes = await request('/api/rooms', 'POST', {
      room_name: 'Phong Kiem Thu Truc Tiep',
      room_code: testRoomCode,
      room_password: testRoomPass,
    }, adminToken);

    if (createRes.status !== 201) throw new Error('Room creation failed: ' + JSON.stringify(createRes.data));
    const createdRoom = createRes.data.room;
    console.log('✓ Room created on server:', createdRoom.id, createdRoom.room_code);

    await roomCreatedPromise;
    console.log('✓ Verified: Client received room creation in real time without refreshing!');

    // 4. Test Client Room Status before joining (should be locked / NONE)
    console.log('\n[4] Checking Client Lobby View (Room should be locked)...');
    const lobbyRes1 = await request('/api/rooms/lobby', 'GET', null, bobToken);
    const roomInLobby1 = lobbyRes1.data.rooms.find((r: any) => r.id === createdRoom.id);
    if (!roomInLobby1) throw new Error('Created room not found in Bob lobby');
    console.log('✓ Room status for Bob before joining:', roomInLobby1.user_access.status);
    if (roomInLobby1.user_access.status !== 'NONE') throw new Error('Expected NONE status before joining');

    // 5. Test Client attempts to enter with WRONG password
    console.log('\n[5] Testing Client Join with Invalid Password (Should be rejected)...');
    const wrongPassRes = await request(`/api/rooms/${createdRoom.id}/enter`, 'POST', {
      room_password: 'WrongPassword@999',
    }, bobToken);
    console.log('✓ Wrong password response status:', wrongPassRes.status, wrongPassRes.data.error);
    if (wrongPassRes.status !== 401) throw new Error('Expected 401 for wrong password');

    // 6. Test Client enters with CORRECT password (Should unlock & save permission permanently)
    console.log('\n[6] Testing Client Join with Correct Password & Permanent Permission Save...');
    const memberJoinedPromise = new Promise((resolve) => {
      adminSocket.on('room:member_joined', (payload) => {
        console.log('✓ Admin socket received instant room:member_joined event:', payload);
        resolve(payload);
      });
    });

    const correctPassRes = await request(`/api/rooms/${createdRoom.id}/enter`, 'POST', {
      room_password: testRoomPass,
    }, bobToken);

    if (correctPassRes.status !== 200) throw new Error('Valid password join failed: ' + JSON.stringify(correctPassRes.data));
    console.log('✓ Join response:', correctPassRes.data.message);
    await memberJoinedPromise;

    // 7. Test Permanent Permission Persistence: Bob views lobby again
    console.log('\n[7] Verifying Permission is Permanently Saved (Next login simulation)...');
    const lobbyRes2 = await request('/api/rooms/lobby', 'GET', null, bobToken);
    const roomInLobby2 = lobbyRes2.data.rooms.find((r: any) => r.id === createdRoom.id);
    console.log('✓ Room status for Bob after unlocking:', roomInLobby2.user_access.status);
    if (roomInLobby2.user_access.status !== 'ALLOWED') throw new Error('Permission was not saved as ALLOWED!');

    // Bob enters directly without password
    const directEnterRes = await request(`/api/rooms/${createdRoom.id}/enter`, 'POST', {}, bobToken);
    if (directEnterRes.status !== 200) throw new Error('Direct entry failed without password');
    console.log('✓ Direct entry succeeded without re-entering password:', directEnterRes.data.message);

    // 8. Test Join Room by Code and Password (/api/rooms/join-by-code)
    console.log('\n[8] Testing Join Room by Code and Password API (/api/rooms/join-by-code)...');
    const codeRoomCode = `CODE_${Date.now()}`;
    const codeRoomPass = 'CodePass@321';
    const createCodeRoom = await request('/api/rooms', 'POST', {
      room_name: 'Phong Ket Noi Bang Ma',
      room_code: codeRoomCode,
      room_password: codeRoomPass,
    }, adminToken);
    const codeRoom = createCodeRoom.data.room;

    const joinByCodeRes = await request('/api/rooms/join-by-code', 'POST', {
      room_code: codeRoomCode,
      room_password: codeRoomPass,
    }, bobToken);
    if (joinByCodeRes.status !== 200) throw new Error('Join by code failed: ' + JSON.stringify(joinByCodeRes.data));
    console.log('✓ Join by code succeeded:', joinByCodeRes.data.message);

    // Verify Bob is now ALLOWED in codeRoom
    const lobbyRes3 = await request('/api/rooms/lobby', 'GET', null, bobToken);
    const codeRoomInLobby = lobbyRes3.data.rooms.find((r: any) => r.id === codeRoom.id);
    if (codeRoomInLobby.user_access.status !== 'ALLOWED') throw new Error('Expected ALLOWED after join-by-code');
    console.log('✓ Verified: Bob is permanently ALLOWED in code-joined room');

    // 9. Test Room Management Endpoint (/api/rooms/management)
    console.log('\n[9] Testing Room Management View Data (/api/rooms/management)...');
    const mgmtRes = await request('/api/rooms/management', 'GET', null, adminToken);
    if (mgmtRes.status !== 200) throw new Error('Management endpoint failed: ' + JSON.stringify(mgmtRes.data));
    const mgmtRooms = mgmtRes.data.rooms;
    console.log(`✓ Fetched ${mgmtRooms.length} rooms in Management View.`);

    const targetMgmt = mgmtRooms.find((r: any) => r.id === createdRoom.id);
    if (!targetMgmt) throw new Error('Target room missing from management data');
    console.log('✓ Target Room in Management View:');
    console.log(`  - Name: ${targetMgmt.room_name}`);
    console.log(`  - Code: ${targetMgmt.room_code}`);
    console.log(`  - Owner: ${targetMgmt.owner_name} (@${targetMgmt.owner_username})`);
    console.log(`  - Owner Online: ${targetMgmt.is_owner_online}`);
    console.log(`  - Provisioned Password: ${targetMgmt.provisioned_password}`);
    console.log(`  - Total Members: ${targetMgmt.members.length}`);

    // Verify Bob is in members list with real-time online status = true (since Bob socket is connected)
    const bobMember = targetMgmt.members.find((m: any) => m.user_id === bobUser.id);
    if (!bobMember) throw new Error('Bob missing from room members');
    console.log(`  - Member Bob Online Status: ${bobMember.is_online} (Real-time tracking)`);
    if (bobMember.is_online !== true) throw new Error('Expected Bob is_online to be true');

    // 10. Test Room Update and Cleanup
    console.log('\n[10] Testing Room Update & Deletion with Real-Time Events...');
    const updatePromise = new Promise((resolve) => {
      bobSocket.on('room:updated', (payload) => {
        console.log('✓ Client Bob received room:updated event:', payload);
        resolve(payload);
      });
    });
    await request(`/api/rooms/${createdRoom.id}`, 'PUT', {
      room_name: 'Phong Kiem Thu Da Doi Ten',
    }, adminToken);
    await updatePromise;

    const deletePromise = new Promise((resolve) => {
      bobSocket.on('room:deleted', (payload) => {
        console.log('✓ Client Bob received room:deleted event:', payload);
        resolve(payload);
      });
    });
    await request(`/api/rooms/${createdRoom.id}`, 'DELETE', null, adminToken);
    await request(`/api/rooms/${codeRoom.id}`, 'DELETE', null, adminToken);
    await deletePromise;
    console.log('✓ Room deletion and real-time broadcast verified');

    // Disconnect Sockets
    adminSocket.disconnect();
    bobSocket.disconnect();

    console.log('\n🎉 === ALL ROOM MANAGEMENT & REAL-TIME TESTS PASSED 100%! === 🎉');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('\n❌ Test Suite Failed:', err);
  process.exit(1);
});

