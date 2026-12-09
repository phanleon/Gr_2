import { startServer } from './server/index';
import { io as ClientIO } from 'socket.io-client';
import { SshPtyBridge } from './electron/services/sshPtyBridge';
import { db, getSshCommandLogs, getAuditLogs } from './server/db/database';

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
  console.log('=== STARTING PHASE 4 AUTOMATED TEST SUITE ===');
  const server = await startServer(8080);

  try {
    // 1. Logins
    console.log('\n[1] Authenticating Admin, Operator (it_head) and Target Client (bob_staff)...');
    const adminLogin = await request('/api/auth/login', 'POST', { username: 'admin', password: 'Server@123456' });
    const adminToken = adminLogin.data.token;

    let itLogin = await request('/api/auth/login', 'POST', { username: 'it_head', password: 'OwnerPassword@123' });
    if (!itLogin.data?.token) {
      itLogin = await request('/api/auth/login', 'POST', { username: 'it_head', password: 'Owner@123456' });
    }
    const itToken = itLogin.data.token;
    const itUser = itLogin.data.user;

    const bobLogin = await request('/api/auth/login', 'POST', { username: 'bob_staff', password: 'ClientPassword@123' });
    const bobToken = bobLogin.data.token;
    const bobUser = bobLogin.data.user;

    // Create room and ensure Bob is allowed in IT room
    const itRoomRes = await request('/api/rooms', 'POST', {
      room_name: 'Phong Ky Thuat Ha Tang',
      room_code: `INFRA_${Date.now()}`,
      room_password: 'Pass@123',
    }, itToken);
    const itRoomId = itRoomRes.data.room.id;

    await request(`/api/rooms/${itRoomId}/moderate`, 'POST', {
      target_user_id: bobUser.id,
      action: 'ALLOW',
    }, itToken);

    // Connect Sockets
    const itSocket = ClientIO('http://127.0.0.1:8080', { auth: { token: itToken }, transports: ['websocket'] });
    const bobSocket = ClientIO('http://127.0.0.1:8080', { auth: { token: bobToken }, transports: ['websocket'] });

    await Promise.all([
      new Promise((res) => itSocket.on('connect', res)),
      new Promise((res) => bobSocket.on('connect', res)),
    ]);
    console.log('Sockets connected for Operator and Client.');

    // 2. Client sets up listener for ssh:spawn_shell
    let ptyBridge: SshPtyBridge | null = null;
    let activeSessionId: string = '';

    bobSocket.on('ssh:spawn_shell', ({ sessionId, operator }) => {
      console.log(`[Client Bob] Received remote shell spawn request from: ${operator.full_name} (${operator.role})`);
      activeSessionId = sessionId;

      ptyBridge = new SshPtyBridge(sessionId);
      ptyBridge.on('data', (chunk) => {
        // Forward output from local shell to server relay
        bobSocket.emit('ssh:shell_output', { sessionId, data: chunk });
      });

      ptyBridge.start();
      bobSocket.emit('ssh:shell_ready', { sessionId });
    });

    bobSocket.on('ssh:shell_input', ({ sessionId, data }) => {
      if (ptyBridge) {
        ptyBridge.write(data);
      }
    });

    bobSocket.on('ssh:kill_shell', () => {
      if (ptyBridge) {
        ptyBridge.kill();
        ptyBridge = null;
      }
    });

    // 3. Operator requests SSH session with roomId
    console.log('\n[2] Requesting Zero-Trust SSH Session without opening Port 22...');
    const sessionActivePromise = new Promise((resolve, reject) => {
      itSocket.on('ssh:session_active', (payload) => {
        console.log('[Operator] SSH Session established:', payload);
        resolve(payload);
      });
      itSocket.on('ssh:error', (err) => {
        reject(new Error(`SSH error: ${err.message}`));
      });
    });

    itSocket.emit('ssh:request_session', { targetClientId: bobUser.id, roomId: itRoomId });
    await sessionActivePromise;

    // 4. Test Safe Command Execution: echo "HELLO_ZERO_TRUST_SSH"
    console.log('\n[3] Testing Safe Shell Command Execution...');
    let terminalOutputBuffer = '';

    const safeEchoPromise = new Promise((resolve) => {
      const handler = (payload: { sessionId: string; data: string }) => {
        terminalOutputBuffer += payload.data;
        if (terminalOutputBuffer.includes('HELLO_ZERO_TRUST_SSH')) {
          console.log('[Operator] Received expected shell output:', terminalOutputBuffer.trim());
          itSocket.off('ssh:terminal_data', handler);
          resolve(true);
        }
      };
      itSocket.on('ssh:terminal_data', handler);
    });

    // Operator types command
    itSocket.emit('ssh:operator_input', { sessionId: activeSessionId, data: 'echo "HELLO_ZERO_TRUST_SSH"\r' });
    await safeEchoPromise;

    // Verify safe command is logged in ssh_command_logs with was_blocked = 0
    const sshLogs1 = getSshCommandLogs(10);
    const safeLog = sshLogs1.find((l) => l.command_text.includes('HELLO_ZERO_TRUST_SSH'));
    console.log('Safe command logged in DB:', safeLog ? `Found (was_blocked = ${safeLog.was_blocked})` : 'Not found');
    if (!safeLog || safeLog.was_blocked !== 0) throw new Error('Safe command logging failed');

    // 5. Test Dangerous Command Firewall: rm -rf / or del /f /s /q C:\
    console.log('\n[4] Testing Dangerous Command Firewall Interception & Alerting...');
    let blockedAlertReceived = false;

    const firewallPromise = new Promise((resolve) => {
      itSocket.on('ssh:terminal_data', (payload: { sessionId: string; data: string }) => {
        if (payload.data.includes('SECURITY FIREWALL BLOCKED')) {
          console.log('[Operator] Received Firewall Block Warning Banner:\n', payload.data);
          blockedAlertReceived = true;
          resolve(true);
        }
      });
    });

    // Operator attempts destructive command
    itSocket.emit('ssh:operator_input', { sessionId: activeSessionId, data: 'rm -rf /var/log/system\r' });
    await firewallPromise;

    // Verify dangerous command was recorded with was_blocked = 1 and risk_level = CRITICAL
    const sshLogs2 = getSshCommandLogs(10);
    const blockedLog = sshLogs2.find((l) => l.command_text.includes('rm -rf') && l.was_blocked === 1);
    console.log('Dangerous command logged in DB:', blockedLog ? `Found (risk = ${blockedLog.risk_level}, was_blocked = ${blockedLog.was_blocked})` : 'Not found');
    if (!blockedLog || blockedLog.was_blocked !== 1 || blockedLog.risk_level !== 'CRITICAL') {
      throw new Error('Firewall failed to flag dangerous command as CRITICAL and blocked');
    }

    // Verify audit_logs recorded CRITICAL alert
    const auditLogs = getAuditLogs(10);
    const criticalAudit = auditLogs.find((l) => l.action_type === 'SSH_COMMAND_FIREWALL_BLOCK');
    console.log('CRITICAL audit log record:', criticalAudit ? `Found (${criticalAudit.risk_level})` : 'Not found');
    if (!criticalAudit || criticalAudit.risk_level !== 'CRITICAL') {
      throw new Error('Firewall failed to record critical audit log');
    }

    // 6. Terminate session
    console.log('\n[5] Terminating SSH Session cleanly...');
    itSocket.emit('ssh:terminate_session', { sessionId: activeSessionId });
    await new Promise((res) => setTimeout(res, 300));

    itSocket.disconnect();
    bobSocket.disconnect();

    console.log('\n=== ALL PHASE 4 TESTS PASSED PERFECTLY! ===');
  } finally {
    server.close();
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 4 test failed:', err);
    process.exit(1);
  });
