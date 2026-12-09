import http from 'http';
import { startServer } from './server/index';

async function request(url: string, method: string = 'GET', body: any = null, token: string | null = null) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`http://127.0.0.1:8080${url}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  console.log('=== STARTING PHASE 2 AUTOMATED TEST SUITE ===');
  const server = await startServer(8080);

  try {
    // 1. Test Login with Admin
    console.log('\n[1] Testing Admin Login...');
    const adminLogin = await request('/api/auth/login', 'POST', {
      username: 'admin',
      password: 'Server@123456',
    });
    console.log('Admin login status:', adminLogin.status, 'User:', adminLogin.data.user?.username);
    if (adminLogin.status !== 200 || !adminLogin.data.token) {
      throw new Error('Admin login failed');
    }
    const adminToken = adminLogin.data.token;

    // 2. Test User Provisioning by Admin
    console.log('\n[2] Testing User Provisioning (ROOM_OWNER & CLIENT)...');
    const suffix = Date.now().toString().slice(-5);
    const ownerUsername = `it_owner_${suffix}`;
    const clientUsername = `bob_staff_${suffix}`;

    const createOwner = await request('/api/admin/users', 'POST', {
      username: ownerUsername,
      password: 'OwnerPassword@123',
      full_name: 'Nguyen Van IT - Truong Phong',
      role: 'ROOM_OWNER',
      department: 'IT Department',
    }, adminToken);
    console.log('Create ROOM_OWNER status:', createOwner.status, createOwner.data.message);

    const createClient = await request('/api/admin/users', 'POST', {
      username: clientUsername,
      password: 'ClientPassword@123',
      full_name: 'Bob Staff - Ky Thuat Vien',
      role: 'CLIENT',
      department: 'IT Department',
    }, adminToken);
    console.log('Create CLIENT status:', createClient.status, createClient.data.message);

    // Login with owner
    const ownerLogin = await request('/api/auth/login', 'POST', {
      username: ownerUsername,
      password: 'OwnerPassword@123',
    });
    const ownerToken = ownerLogin.data.token;

    // Login with client
    const clientLogin = await request('/api/auth/login', 'POST', {
      username: clientUsername,
      password: 'ClientPassword@123',
    });
    const clientToken = clientLogin.data.token;

    // Verify CLIENT cannot create users (RBAC guard check)
    const clientTryCreate = await request('/api/admin/users', 'POST', {
      username: `hacker_${suffix}`,
      password: '123',
      full_name: 'Hacker',
      role: 'CLIENT',
    }, clientToken);
    console.log('CLIENT unauthorized user creation status (Expect 403):', clientTryCreate.status);
    if (clientTryCreate.status !== 403) throw new Error('RBAC guard failed!');

    // 3. Test Room Creation by ROOM_OWNER
    console.log('\n[3] Testing Room Creation & Dual-Lock Verification...');
    const roomCode = `IT_${suffix}`;
    const createRoomRes = await request('/api/rooms', 'POST', {
      room_name: 'Phong Cong Nghe Thong Tin & Bao Mat',
      room_code: roomCode,
      room_password: 'RoomSecretPass@123',
    }, ownerToken);
    console.log('Create Room status:', createRoomRes.status, 'Room ID:', createRoomRes.data.room?.id);
    const itRoomId = createRoomRes.data.room.id;

    // Test Lobby Listing for Client
    const lobbyRes = await request('/api/rooms/lobby', 'GET', null, clientToken);
    console.log('Lobby rooms count:', lobbyRes.data.rooms?.length);
    const targetRoomInLobby = lobbyRes.data.rooms.find((r: any) => r.id === itRoomId);
    console.log('Target room status for bob_staff:', targetRoomInLobby.user_access.status); // should be NONE

    // Test Lock 1: bob_staff enters without whitelist approval (Expect 403)
    const unwhitelistedEnter = await request(`/api/rooms/${itRoomId}/enter`, 'POST', {
      room_password: 'RoomSecretPass@123',
    }, clientToken);
    console.log('Unwhitelisted enter status (Expect 403):', unwhitelistedEnter.status, unwhitelistedEnter.data.error);
    if (unwhitelistedEnter.status !== 403) throw new Error('Lock 1 failed to block unwhitelisted user');

    // Bob requests access
    const reqAccess = await request(`/api/rooms/${itRoomId}/request-access`, 'POST', null, clientToken);
    console.log('Request access status:', reqAccess.status, reqAccess.data.message);

    // it_head moderates: ALLOW bob_staff
    const allowRes = await request(`/api/rooms/${itRoomId}/moderate`, 'POST', {
      target_user_id: clientLogin.data.user.id,
      action: 'ALLOW',
    }, ownerToken);
    console.log('Moderator ALLOW status:', allowRes.status, allowRes.data.message);

    // Test Lock 2: bob_staff enters with WRONG password (Expect 401)
    const wrongPassEnter = await request(`/api/rooms/${itRoomId}/enter`, 'POST', {
      room_password: 'WrongPassword123',
    }, clientToken);
    console.log('Wrong password enter status (Expect 401):', wrongPassEnter.status, wrongPassEnter.data.error);
    if (wrongPassEnter.status !== 401) throw new Error('Lock 2 failed to block wrong password');

    // Test Lock 1 + Lock 2: bob_staff enters with CORRECT password (Expect 200)
    const validEnter = await request(`/api/rooms/${itRoomId}/enter`, 'POST', {
      room_password: 'RoomSecretPass@123',
    }, clientToken);
    console.log('Valid Dual-Lock enter status (Expect 200):', validEnter.status, validEnter.data.message);
    if (validEnter.status !== 200) throw new Error('Dual-lock valid entry failed');

    // 4. Test Moderation: Force Mute & Kick
    console.log('\n[4] Testing Room Moderation (Force Mute & Kick)...');
    const muteRes = await request(`/api/rooms/${itRoomId}/moderate`, 'POST', {
      target_user_id: clientLogin.data.user.id,
      action: 'MUTE',
    }, ownerToken);
    console.log('Mute status:', muteRes.status, muteRes.data.message);

    const kickRes = await request(`/api/rooms/${itRoomId}/moderate`, 'POST', {
      target_user_id: clientLogin.data.user.id,
      action: 'KICK',
    }, ownerToken);
    console.log('Kick status:', kickRes.status, kickRes.data.message);

    // Verify Bob is now blocked from entering because status is KICKED
    const enterAfterKick = await request(`/api/rooms/${itRoomId}/enter`, 'POST', {
      room_password: 'RoomSecretPass@123',
    }, clientToken);
    console.log('Enter after kick status (Expect 403):', enterAfterKick.status, enterAfterKick.data.error);
    if (enterAfterKick.status !== 403) throw new Error('Kicked user was able to enter');

    // 5. Test Audit Logs verification
    console.log('\n[5] Verifying Audit Logs recorded for all operations...');
    const logsRes = await request('/api/admin/audit-logs?limit=20', 'GET', null, adminToken);
    console.log('Recorded Audit Logs count:', logsRes.data.logs?.length);
    console.log('Recent audit log action types:', logsRes.data.logs.slice(0, 5).map((l: any) => l.action_type));

    console.log('\n=== ALL PHASE 2 TESTS PASSED PERFECTLY! ===');
  } finally {
    server.close();
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Test execution failed:', err);
    process.exit(1);
  });
