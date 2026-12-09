import { recordFailedLogin, recordSuccessfulLogin, ipShieldMiddleware } from './server/middleware/securityShield';

console.log('=== TESTING SECURITY SHIELD & ANTI-ATTACK IP JAIL ===');

const testIp = '203.0.113.199';

// 1. Test failed attempts
for (let i = 1; i <= 4; i++) {
  const res = recordFailedLogin(testIp, 'hacker');
  console.log(`[Attempt ${i}] Failed attempt recorded. Remaining: ${res.remainingAttempts}, isJailed: ${res.isJailed}`);
  if (res.isJailed) throw new Error('Should not be jailed before attempt 5');
}

// 2. 5th failed attempt should trigger IP Jail!
const jailRes = recordFailedLogin(testIp, 'hacker');
console.log(`[Attempt 5] Failed attempt recorded. Remaining: ${jailRes.remainingAttempts}, isJailed: ${jailRes.isJailed}`);
if (!jailRes.isJailed) {
  throw new Error('5th attempt MUST trigger IP jail');
}

// 3. Verify mock request gets blocked
let statusCode = 200;
let responseBody: any = null;
const req: any = {
  headers: { 'x-forwarded-for': testIp },
  path: '/api/auth/login',
  socket: {},
};
const res: any = {
  status(code: number) {
    statusCode = code;
    return this;
  },
  json(body: any) {
    responseBody = body;
    return this;
  },
};
const next = () => {
  throw new Error('Next should NOT be called for jailed IP');
};

ipShieldMiddleware(req, res, next);
console.log(`[Jail Verification] StatusCode: ${statusCode}, Code: ${responseBody?.code}`);
if (statusCode !== 429 || responseBody?.code !== 'IP_JAILED') {
  throw new Error('Jailed IP must be rejected with 429 IP_JAILED');
}

// 4. Test clean IP
recordSuccessfulLogin(testIp);
let cleanPassed = false;
ipShieldMiddleware(req, res, () => {
  cleanPassed = true;
});
if (!cleanPassed) {
  throw new Error('Cleaned IP must be allowed to proceed');
}

console.log('=== ALL SECURITY SHIELD DEFENSE TESTS PASSED 100%! ===');

