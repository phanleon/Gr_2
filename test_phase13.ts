import assert from 'assert';
import { startServer } from './server/index';
import { initDatabase } from './server/db/database';
import http from 'http';

const TEST_PORT = 8102;
const SERVER_URL = `http://localhost:${TEST_PORT}`;

async function runPhase13Tests() {
  console.log('=== STARTING PHASE 13 AUTOMATED TEST SUITE (IT ASSETS, WIKI & BACKUP) ===');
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

    // Create a staff user
    const staffUsername = `staff_p13_${Date.now()}`;
    const createStaffRes = await fetch(`${SERVER_URL}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: staffUsername,
        password: 'Password@123',
        full_name: 'Alice Staff Phase 13',
        role: 'CLIENT',
        department: 'Operations',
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

    // 2. Test Module 1: IT Assets & Software Licenses
    console.log('\n[2] Testing Module 1: IT Assets & Software Licenses...');
    const newAssetRes = await fetch(`${SERVER_URL}/api/assets/hardware`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        assetTag: `AST-P13-${Date.now().toString().slice(-4)}`,
        assetName: 'Lenovo ThinkPad X1 Carbon Gen 12',
        category: 'LAPTOP',
        serialNumber: 'LNV-SN-892110',
        assignedToUserId: null,
        status: 'AVAILABLE',
        specsInfo: 'Intel Core Ultra 7, 32GB RAM, 1TB NVMe',
        notes: 'Thiết bị mới nhập kho kỹ thuật',
      }),
    });
    assert.strictEqual(newAssetRes.status, 201);
    const newAssetData = await newAssetRes.json();
    assert.ok(newAssetData.assetId);
    const testAssetId = newAssetData.assetId;
    console.log('Created hardware asset ID:', testAssetId);

    // List hardware assets
    const listAssetsRes = await fetch(`${SERVER_URL}/api/assets/hardware`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(listAssetsRes.status, 200);
    const listAssetsData = await listAssetsRes.json();
    assert.ok(listAssetsData.assets.length >= 2);
    const foundAsset = listAssetsData.assets.find((a: any) => a.id === testAssetId);
    assert.ok(foundAsset);
    assert.strictEqual(foundAsset.asset_name, 'Lenovo ThinkPad X1 Carbon Gen 12');

    // Update asset status
    const updateAssetRes = await fetch(`${SERVER_URL}/api/assets/hardware/${testAssetId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        assetName: 'Lenovo ThinkPad X1 Carbon Gen 12 (Đã Nâng Cấp)',
        category: 'LAPTOP',
        serialNumber: 'LNV-SN-892110',
        assignedToUserId: staffLogin.user.id,
        status: 'IN_USE',
        specsInfo: 'Intel Core Ultra 7, 64GB RAM, 2TB NVMe',
        notes: 'Đã bàn giao cho nhân sự Alice',
      }),
    });
    assert.strictEqual(updateAssetRes.status, 200);

    // Export Inventory CSV with UTF-8 BOM
    const exportCsvRes = await fetch(`${SERVER_URL}/api/assets/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(exportCsvRes.status, 200);
    const csvBuffer = Buffer.from(await exportCsvRes.arrayBuffer());
    assert.strictEqual(csvBuffer[0], 0xef);
    assert.strictEqual(csvBuffer[1], 0xbb);
    assert.strictEqual(csvBuffer[2], 0xbf);
    const csvString = csvBuffer.toString('utf-8');
    assert.ok(csvString.includes('Mã Tài Sản'));
    assert.ok(csvString.includes('Lenovo ThinkPad X1 Carbon Gen 12'));
    console.log('Hardware asset exported to CSV with UTF-8 BOM successfully.');

    // Software Licenses
    const addLicenseRes = await fetch(`${SERVER_URL}/api/assets/licenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        softwareName: 'Figma Organization Edition',
        licenseType: 'PER_SEAT',
        licenseKey: 'FIGMA-CORP-988-ABC',
        totalSeats: 10,
        assignedSeats: 2,
        expiryDate: '2027-06-30',
        notes: 'Cấp cho nhóm UI/UX Designer',
      }),
    });
    assert.strictEqual(addLicenseRes.status, 201);
    const addLicenseData = await addLicenseRes.json();
    const testLicenseId = addLicenseData.licenseId;

    const listLicensesRes = await fetch(`${SERVER_URL}/api/assets/licenses`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(listLicensesRes.status, 200);
    const listLicensesData = await listLicensesRes.json();
    assert.ok(listLicensesData.licenses.length >= 2);
    console.log('Software licenses retrieved successfully. Count:', listLicensesData.licenses.length);

    // Clean up test asset & license
    await fetch(`${SERVER_URL}/api/assets/licenses/${testLicenseId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    await fetch(`${SERVER_URL}/api/assets/hardware/${testAssetId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    // 3. Test Module 2: Internal Wiki & Knowledge Base
    console.log('\n[3] Testing Module 2: Internal Wiki & Knowledge Base...');
    const createWikiRes = await fetch(`${SERVER_URL}/api/wiki/articles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        category: 'TECH_SOP',
        title: 'Quy Trình Triển Khai Hotfix Sản Xuất Chuẩn Zero-Trust',
        content: `
# QUY TRÌNH HOTFIX KHẨN CẤP
1. Tạo branch hotfix từ main và chạy toàn bộ kiểm thử hồi quy npm test.
2. Kiểm tra tính toàn vẹn chữ ký tệp tin và xác thực SSH Dual-Lock.
3. Kích hoạt thông báo trên Kênh Truyền Chung Toàn Công Ty.
        `.trim(),
        isPinned: true,
      }),
    });
    assert.strictEqual(createWikiRes.status, 201);
    const createWikiData = await createWikiRes.json();
    const testWikiId = createWikiData.articleId;
    console.log('Created wiki article ID:', testWikiId);

    // List articles
    const listWikiRes = await fetch(`${SERVER_URL}/api/wiki/articles`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(listWikiRes.status, 200);
    const listWikiData = await listWikiRes.json();
    assert.ok(listWikiData.articles.length >= 3);

    // Get single article (increments view count)
    const getWikiRes = await fetch(`${SERVER_URL}/api/wiki/articles/${testWikiId}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(getWikiRes.status, 200);
    const getWikiData = await getWikiRes.json();
    assert.strictEqual(getWikiData.article.view_count, 1);

    // AI Summarize article
    const aiSummaryRes = await fetch(`${SERVER_URL}/api/wiki/articles/${testWikiId}/ai-summarize`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(aiSummaryRes.status, 200);
    const aiSummaryData = await aiSummaryRes.json();
    assert.ok(aiSummaryData.summary.includes('Tóm Tắt Nhanh Quy Trình'));
    console.log('AI Copilot summarized wiki article:', aiSummaryData.summary.slice(0, 80), '...');

    // Delete test wiki
    await fetch(`${SERVER_URL}/api/wiki/articles/${testWikiId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    // 4. Test Module 3: Database Backup & Recovery
    console.log('\n[4] Testing Module 3: Automated Database Backup & Recovery...');
    // Client cannot backup (Expect 403)
    const clientBackupRes = await fetch(`${SERVER_URL}/api/admin/backup/create`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.strictEqual(clientBackupRes.status, 403);

    // Admin creates backup
    const adminBackupRes = await fetch(`${SERVER_URL}/api/admin/backup/create`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(adminBackupRes.status, 201);
    const adminBackupData = await adminBackupRes.json();
    assert.strictEqual(adminBackupData.success, true);
    assert.ok(adminBackupData.backup.fileName.startsWith('backup_'));
    assert.ok(typeof adminBackupData.backup.sha256 === 'string');
    console.log('Database backup created successfully:', adminBackupData.backup);

    // List backups
    const listBackupsRes = await fetch(`${SERVER_URL}/api/admin/backup/list`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(listBackupsRes.status, 200);
    const listBackupsData = await listBackupsRes.json();
    assert.ok(listBackupsData.backups.length >= 1);
    const foundBackup = listBackupsData.backups.find((b: any) => b.fileName === adminBackupData.backup.fileName);
    assert.ok(foundBackup);

    // Download backup check
    const dlBackupRes = await fetch(`${SERVER_URL}/api/admin/backup/download/${adminBackupData.backup.fileName}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(dlBackupRes.status, 200);
    const dlBytes = Buffer.from(await dlBackupRes.arrayBuffer());
    assert.ok(dlBytes.length > 1000);
    console.log('Backup file downloaded & verified. Size:', dlBytes.length, 'bytes');

    // Restore backup
    const restoreRes = await fetch(`${SERVER_URL}/api/admin/backup/restore`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ filename: adminBackupData.backup.fileName }),
    });
    assert.strictEqual(restoreRes.status, 200);
    const restoreData = await restoreRes.json();
    assert.strictEqual(restoreData.success, true);
    console.log('Database restored from snapshot successfully:', restoreData.restoredFrom);

    // Delete test backup
    const delBackupRes = await fetch(`${SERVER_URL}/api/admin/backup/${adminBackupData.backup.fileName}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(delBackupRes.status, 200);
    console.log('Test backup cleaned up successfully.');

    console.log('\n=== ALL PHASE 13 TESTS PASSED PERFECTLY (100%)! ===');
  } finally {
    server.close();
  }
}

runPhase13Tests().catch((err) => {
  console.error('Phase 13 tests failed:', err);
  process.exit(1);
});

