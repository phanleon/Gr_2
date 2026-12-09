import http from 'http';
import { startServer } from './server/index';
import { db } from './server/db/database';

const TEST_PORT = 8098;
let server: http.Server;
let adminToken = '';
let bobToken = '';
let bobId = '';

async function runPhase11Tests() {
  console.log('=== STARTING PHASE 11 AUTOMATED TEST SUITE (ATTENDANCE & SHARED VAULT) ===');
  server = await startServer(TEST_PORT);

  const baseUrl = `http://127.0.0.1:${TEST_PORT}`;

  try {
    // [1] Login as Admin & provision test staff
    console.log('\n[1] Authenticating Admin & Staff...');
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'Server@123456' }),
    });
    const adminData = await adminLoginRes.json();
    adminToken = adminData.token;
    console.log('Admin login status:', adminLoginRes.status, 'OK');

    const bobUsername = `staff_p11_${Date.now()}`;
    const createBobRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: bobUsername,
        password: 'ClientPassword@123',
        full_name: 'Bob Phase 11 Staff',
        role: 'CLIENT',
        department: 'Engineering',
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

    // [2] Testing Remote Work Shift Attendance (Check-In & Check-Out)
    console.log('\n[2] Testing Remote Attendance (Check-in & Check-out)...');
    const initialStatus = await (await fetch(`${baseUrl}/api/attendance/today`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    })).json();
    console.log('Initial today attendance record:', initialStatus.record);
    if (initialStatus.record !== null) throw new Error('Expected initial attendance to be null');

    // Bob Check-In
    const checkInRes = await fetch(`${baseUrl}/api/attendance/check-in`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ notes: 'Bắt đầu ca làm việc remote tại nhà' }),
    });
    const checkInData = await checkInRes.json();
    console.log('Check-in status:', checkInRes.status, 'CheckIn ID:', checkInData.checkInId);
    if (checkInRes.status !== 201) throw new Error('Check-in failed');

    // Duplicate Check-In (Expect 400 Bad Request)
    const duplicateCheckInRes = await fetch(`${baseUrl}/api/attendance/check-in`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ notes: 'Check-in duplicate test' }),
    });
    console.log('Duplicate check-in status (Expect 400):', duplicateCheckInRes.status);
    if (duplicateCheckInRes.status !== 400) throw new Error('Expected 400 on duplicate check-in');

    // Bob Check-Out
    const checkOutRes = await fetch(`${baseUrl}/api/attendance/check-out`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ notes: 'Đã hoàn thành các nhiệm vụ trong ngày' }),
    });
    const checkOutData = await checkOutRes.json();
    console.log('Check-out status:', checkOutRes.status, 'Work duration minutes:', checkOutData.durationMinutes);
    if (checkOutRes.status !== 200) throw new Error('Check-out failed');

    // Duplicate Check-Out (Expect 400 Bad Request)
    const duplicateCheckOutRes = await fetch(`${baseUrl}/api/attendance/check-out`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ notes: 'Check-out duplicate test' }),
    });
    console.log('Duplicate check-out status (Expect 400):', duplicateCheckOutRes.status);
    if (duplicateCheckOutRes.status !== 400) throw new Error('Expected 400 on duplicate check-out');

    // Verify in Attendance History
    const historyRes = await fetch(`${baseUrl}/api/attendance/history?viewAll=true`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const historyData = await historyRes.json();
    const bobRecord = historyData.records.find((r: any) => r.user_id === bobId);
    console.log('Found Bob record in history:', !!bobRecord, 'Duration:', bobRecord?.work_duration_minutes, 'min');
    if (!bobRecord || !bobRecord.check_out_time) throw new Error('Attendance record check failed');

    // Test CSV Export
    const exportRes = await fetch(`${baseUrl}/api/attendance/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    console.log('Attendance CSV export status:', exportRes.status, 'Content-Type:', exportRes.headers.get('content-type'));
    const csvBuffer = Buffer.from(await exportRes.arrayBuffer());
    const hasBom = csvBuffer[0] === 0xef && csvBuffer[1] === 0xbb && csvBuffer[2] === 0xbf;
    const csvText = csvBuffer.toString('utf-8');
    console.log('CSV bytes contain UTF-8 BOM (0xEF, 0xBB, 0xBF):', hasBom);
    console.log('CSV contains Bob name:', csvText.includes('Bob Phase 11 Staff'));
    if (!hasBom || !csvText.includes('Bob Phase 11 Staff')) {
      throw new Error('CSV Export content validation failed');
    }

    // [3] Testing Enterprise Shared Secrets & Password Vault
    console.log('\n[3] Testing Enterprise Shared Password & Secret Vault...');
    // Bob tries to store secret (Expect 403 Forbidden)
    const bobVaultRes = await fetch(`${baseUrl}/api/vault`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({
        title: 'Unauthorized secret',
        secret_value: '123456',
      }),
    });
    console.log('Client add vault secret status (Expect 403):', bobVaultRes.status);
    if (bobVaultRes.status !== 403) throw new Error('Expected 403 for Client vault secret creation');

    // Admin adds a shared secret
    const adminVaultRes = await fetch(`${baseUrl}/api/vault`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: 'Mật Khẩu Máy Chủ CSDL Production',
        category: 'SERVER_ACCESS',
        username_or_key: 'db_admin_root',
        secret_value: 'P@ssw0rdDbMaster99!',
        description: 'Mật khẩu quản trị CSDL cụm chính chỉ dùng trong nội bộ.',
        room_id: null,
      }),
    });
    const vaultCreated = await adminVaultRes.json();
    console.log('Admin add vault secret status:', adminVaultRes.status, 'ID:', vaultCreated.vaultId);
    if (adminVaultRes.status !== 201) throw new Error('Admin vault creation failed');
    const vaultId = vaultCreated.vaultId;

    // Bob reads vault items
    const bobGetVaultRes = await fetch(`${baseUrl}/api/vault`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const vaultList = (await bobGetVaultRes.json()).items;
    const foundVaultItem = vaultList.find((v: any) => v.id === vaultId);
    console.log('Found vault item for Bob:', !!foundVaultItem, 'Title:', foundVaultItem?.title);
    if (!foundVaultItem || foundVaultItem.secret_value !== 'P@ssw0rdDbMaster99!') {
      throw new Error('Vault secret read verification failed');
    }

    // Admin deletes vault item
    const deleteVaultRes = await fetch(`${baseUrl}/api/vault/${vaultId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    console.log('Delete vault item status:', deleteVaultRes.status);
    if (deleteVaultRes.status !== 200) throw new Error('Delete vault item failed');

    console.log('\n=== ALL PHASE 11 TESTS PASSED PERFECTLY (100%)! ===');
  } finally {
    server.close();
  }
}

runPhase11Tests().catch((err) => {
  console.error('Phase 11 Test Failure:', err);
  if (server) server.close();
  process.exit(1);
});
