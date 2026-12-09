import assert from 'assert';
import {
  initDatabase,
  upsertUserFaceProfile,
  getUserFaceProfile,
  deleteUserFaceProfile,
  db,
} from './server/db/database';
import {
  isValidFaceDescriptor,
  euclideanDistance,
  verifyFaceDescriptorForUser,
  recordFaceVerificationFailure,
  resetFaceVerificationFailure,
} from './server/controllers/faceAttendanceController';

console.log('🧪 Running Face AI Attendance Verification Tests...');

initDatabase();

// 1. Validate 128-D descriptor guard
const validVec = Array.from({ length: 128 }, (_, i) => Number((Math.sin(i) * 0.2).toFixed(4)));
assert.strictEqual(isValidFaceDescriptor(validVec), true, '128-D numeric vector should be valid');
assert.strictEqual(isValidFaceDescriptor([1, 2, 3]), false, 'Short vector should be rejected');
assert.strictEqual(isValidFaceDescriptor(Array(128).fill(NaN)), false, 'NaN vector should be rejected');

// 2. Create a slightly noisy version of the same face (distance ~0.12) & an impostor face (distance > 1.0)
const samePersonVec = validVec.map((v, i) => v + (i % 2 === 0 ? 0.01 : -0.01));
const impostorVec = validVec.map((v) => v + 0.25);

const distSame = euclideanDistance(validVec, samePersonVec);
const distImpostor = euclideanDistance(validVec, impostorVec);
assert.ok(distSame < 0.48, `Same person distance should be < 0.48, got ${distSame}`);
assert.ok(distImpostor > 0.48, `Impostor distance should be > 0.48, got ${distImpostor}`);

// 3. Test DB Enrollment & Verification using an existing seeded user
const adminUser = db.prepare("SELECT id FROM users WHERE username = 'admin' LIMIT 1").get() as any;
assert.ok(adminUser?.id, 'Seeded admin user should exist');

const testUserId = adminUser.id;
const existingProfile = getUserFaceProfile(testUserId);

try {
  upsertUserFaceProfile(testUserId, JSON.stringify([validVec, samePersonVec]), '/uploads/attendance/test.jpg', testUserId);

  const enrolledProfile = getUserFaceProfile(testUserId);
  assert.ok(enrolledProfile, 'Profile should be persisted in SQLite');

  const matchRes = verifyFaceDescriptorForUser(testUserId, samePersonVec);
  assert.strictEqual(matchRes.enrolled, true);
  assert.strictEqual(matchRes.matched, true, 'Same person should match');
  assert.ok(matchRes.confidence >= 85, `Expected high confidence, got ${matchRes.confidence}%`);

  const impostorRes = verifyFaceDescriptorForUser(testUserId, impostorVec);
  assert.strictEqual(impostorRes.enrolled, true);
  assert.strictEqual(impostorRes.matched, false, 'Impostor must be rejected');

  // 4. Test consecutive failure counter
  resetFaceVerificationFailure(testUserId);
  assert.strictEqual(recordFaceVerificationFailure(testUserId), 1);
  assert.strictEqual(recordFaceVerificationFailure(testUserId), 2);
  assert.strictEqual(recordFaceVerificationFailure(testUserId), 3);
  resetFaceVerificationFailure(testUserId);

  console.log(`✅ Face AI Match OK (distance=${matchRes.minDistance.toFixed(4)}, confidence=${matchRes.confidence}%)`);
  console.log(`✅ Impostor Rejected OK (distance=${impostorRes.minDistance.toFixed(4)}, confidence=${impostorRes.confidence}%)`);
} finally {
  // Restore clean state if admin didn't have a profile before test
  if (!existingProfile) {
    deleteUserFaceProfile(testUserId);
  }
}

console.log('🎉 ALL FACE AI ATTENDANCE TESTS PASSED!');
