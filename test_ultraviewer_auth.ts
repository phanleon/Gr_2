import { io } from 'socket.io-client';
import Database from 'better-sqlite3';
import { startServer } from './server/index';
import { initDatabase } from './server/db/database';

const BASE_URL = 'http://127.0.0.1:8080';

async function runTests() {
  console.log('=== ULTRAVIEWER ID & PASSWORD AUTHENTICATION TEST SUITE ===\n');

  initDatabase();
  let serverInstance: any = null;
  try {
    const ping = await fetch(`${BASE_URL}/api/health`).catch(() => null);
    if (!ping || !ping.ok) {
      serverInstance = await startServer(8080);
    }
  } catch (e) {
    serverInstance = await startServer(8080);
  }

  // 1. Login as admin
  console.log('1) Logging in as admin...');
  const adminRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-app-edition': 'SERVER' },
    body: JSON.stringify({ username: 'admin', password: 'Server@123456' }),
  });
  const adminData = await adminRes.json();
  if (!adminRes.ok || !adminData.token) {
    throw new Error(`Admin login failed: ${JSON.stringify(adminData)}`);
  }
  const adminToken = adminData.token;
  console.log('   -> Logged in as admin successfully.');

  // 2. Fetch admin UltraViewer credentials
  console.log('2) Fetching admin UltraViewer credentials (GET /api/ultraviewer/me)...');
  const adminMeRes = await fetch(`${BASE_URL}/api/ultraviewer/me`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const adminMeData = await adminMeRes.json();
  console.log(`   -> Admin UltraViewer ID: ${adminMeData.ultra_id}, PIN: ${adminMeData.ultra_pass}`);
  if (adminMeData.ultra_id !== '10 000 001') {
    throw new Error(`Expected admin UltraViewer ID '10 000 001', got '${adminMeData.ultra_id}'`);
  }

  // 3. Test refresh PIN
  console.log('3) Testing refresh PIN for admin (POST /api/ultraviewer/refresh-pass)...');
  const refreshRes = await fetch(`${BASE_URL}/api/ultraviewer/refresh-pass`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const refreshData = await refreshRes.json();
  console.log(`   -> Admin new refreshed PIN: ${refreshData.ultra_pass}`);
  if (!refreshData.ultra_pass || refreshData.ultra_pass.length !== 4) {
    throw new Error(`Invalid refreshed PIN: ${refreshData.ultra_pass}`);
  }

  // Restore admin PIN to 1234
  const db = new Database('./workspace.db');
  db.prepare("UPDATE users SET ultra_pass = '1234' WHERE username = 'admin'").run();
  db.close();

  // 4. Login as staff_bob
  console.log('4) Logging in as staff_bob...');
  const bobRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-app-edition': 'CLIENT' },
    body: JSON.stringify({ username: 'staff_bob', password: 'Staff@123456' }),
  });
  const bobData = await bobRes.json();
  if (!bobRes.ok || !bobData.token) {
    throw new Error(`Bob login failed: ${JSON.stringify(bobData)}`);
  }
  const bobToken = bobData.token;
  console.log('   -> Logged in as staff_bob successfully.');

  // 5. Fetch bob UltraViewer credentials
  console.log('5) Fetching staff_bob UltraViewer credentials...');
  const bobMeRes = await fetch(`${BASE_URL}/api/ultraviewer/me`, {
    headers: { Authorization: `Bearer ${bobToken}` },
  });
  const bobMeData = await bobMeRes.json();
  console.log(`   -> Bob UltraViewer ID: ${bobMeData.ultra_id}, PIN: ${bobMeData.ultra_pass}`);
  if (bobMeData.ultra_id !== '30 000 003' || bobMeData.ultra_pass !== '8888') {
    throw new Error(`Bob credentials mismatch: ID=${bobMeData.ultra_id}, PIN=${bobMeData.ultra_pass}`);
  }

  // 6. Test wrong PIN rejection
  console.log('6) Testing wrong PIN rejection on partner (Expected: 401)...');
  const wrongPassRes = await fetch(`${BASE_URL}/api/ultraviewer/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bobToken}` },
    body: JSON.stringify({ partner_id: '20 000 002', partner_password: '9999' }),
  });
  const wrongPassData = await wrongPassRes.json();
  console.log(`   -> Status: ${wrongPassRes.status}, Error: ${wrongPassData.error}`);
  if (wrongPassRes.status !== 401) {
    throw new Error(`Expected 401 for wrong PIN, got ${wrongPassRes.status}`);
  }

  // 7. Test non-existent partner ID
  console.log('7) Testing non-existent partner ID (Expected: 404)...');
  const notFoundRes = await fetch(`${BASE_URL}/api/ultraviewer/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bobToken}` },
    body: JSON.stringify({ partner_id: '99 999 999', partner_password: '1234' }),
  });
  const notFoundData = await notFoundRes.json();
  console.log(`   -> Status: ${notFoundRes.status}, Error: ${notFoundData.error}`);
  if (notFoundRes.status !== 404) {
    throw new Error(`Expected 404 for non-existent partner, got ${notFoundRes.status}`);
  }

  // 8. Test self-connection prevention
  console.log('8) Testing self-connection prevention (Expected: 400)...');
  const selfRes = await fetch(`${BASE_URL}/api/ultraviewer/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bobToken}` },
    body: JSON.stringify({ partner_id: '30 000 003', partner_password: '8888' }),
  });
  const selfData = await selfRes.json();
  console.log(`   -> Status: ${selfRes.status}, Error: ${selfData.error}`);
  if (selfRes.status !== 400) {
    throw new Error(`Expected 400 for self-connect, got ${selfRes.status}`);
  }

  // 9. Test offline partner rejection (when partner socket is not connected)
  console.log('9) Testing offline partner rejection (Expected: 400)...');
  const offlineRes = await fetch(`${BASE_URL}/api/ultraviewer/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bobToken}` },
    body: JSON.stringify({ partner_id: '20 000 002', partner_password: '5678' }),
  });
  const offlineData = await offlineRes.json();
  console.log(`   -> Status: ${offlineRes.status}, Error: ${offlineData.error}`);
  if (offlineRes.status !== 400 || !offlineData.error.includes('ngoại tuyến')) {
    throw new Error(`Expected 400 offline message, got: ${JSON.stringify(offlineData)}`);
  }

  // 10. Login and connect Socket for it_head (Partner Online)
  console.log('10) Simulating partner it_head going ONLINE via Socket.io...');
  const itHeadRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-app-edition': 'CLIENT' },
    body: JSON.stringify({ username: 'it_head', password: 'Owner@123456' }),
  });
  const itHeadData = await itHeadRes.json();
  const itHeadToken = itHeadData.token;

  const partnerSocket = io(BASE_URL, {
    auth: { token: itHeadToken },
    transports: ['websocket'],
  });

  await new Promise<void>((resolve) => {
    partnerSocket.on('connect', () => resolve());
  });
  console.log(`    -> Partner it_head connected with socket ID: ${partnerSocket.id}`);

  // 11. Test successful UltraViewer connection
  console.log('11) Testing successful partner verification when online (POST /api/ultraviewer/verify)...');
  const successRes = await fetch(`${BASE_URL}/api/ultraviewer/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bobToken}` },
    body: JSON.stringify({ partner_id: '20 000 002', partner_password: '5678' }),
  });
  const successData = await successRes.json();
  console.log('    -> Response status:', successRes.status);
  console.log('    -> Target Client:', successData.targetClient);
  console.log('    -> Target Socket ID:', successData.targetSocketId);
  if (!successRes.ok || !successData.success || successData.targetSocketId !== partnerSocket.id) {
    partnerSocket.disconnect();
    throw new Error(`Online partner verification failed: ${JSON.stringify(successData)}`);
  }
  partnerSocket.disconnect();

  // 12. Test new user provisioning with auto-assigned UltraViewer ID & PIN
  console.log('12) Testing new user creation via Admin API to verify auto-assigned Ultra credentials...');
  const testNewUser = `emp_${Date.now()}`;
  const createRes = await fetch(`${BASE_URL}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: testNewUser,
      password: 'Staff@123456',
      full_name: 'Nhân Viên Mới Tuyển',
      role: 'CLIENT',
      department: 'Phòng Phát Triển',
    }),
  });
  const createData = await createRes.json();
  console.log(`    -> New user created: ${createData.user?.username}, Ultra ID: ${createData.user?.ultra_id}, PIN: ${createData.user?.ultra_pass}`);
  if (!createData.user?.ultra_id || !createData.user?.ultra_pass) {
    throw new Error(`New user missing ultra credentials: ${JSON.stringify(createData)}`);
  }

  // 13. Verify users list includes ultra_id and ultra_pass
  console.log('13) Verifying GET /api/admin/users returns UltraViewer ID & PIN for all users...');
  const usersListRes = await fetch(`${BASE_URL}/api/admin/users`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const usersListData = await usersListRes.json();
  const sample = usersListData.users.find((u: any) => u.username === 'staff_bob');
  console.log(`    -> staff_bob in admin list: Ultra ID=${sample.ultra_id}, PIN=${sample.ultra_pass}`);
  if (!sample.ultra_id || !sample.ultra_pass) {
    throw new Error('UltraViewer fields missing from admin users list');
  }

  console.log('\n=== ALL 13 ULTRAVIEWER TESTS PASSED 100% PERFECTLY! ===');
  if (serverInstance?.close) {
    serverInstance.close();
  }
  process.exit(0);
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
