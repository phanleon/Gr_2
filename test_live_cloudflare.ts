import { startServer } from './server/index';
import { tunnelWatchdog } from './electron/services/tunnelWatchdog';
import { io as ClientIO } from 'socket.io-client';

async function requestWithRetry(
  baseUrl: string,
  path: string,
  method: string = 'GET',
  body: any = null,
  token: string | null = null,
  maxRetries: number = 8,
  delayMs: number = 2000
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data };
    } catch (err: any) {
      if (i === maxRetries - 1) {
        throw err;
      }
      console.log(`[Cloudflare DNS Propagation] Waiting for Cloudflare edge routing (${i + 1}/${maxRetries})...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return { status: 500, data: { error: 'Request failed after retries' } };
}

async function runLiveCloudflareTest() {
  console.log('================================================================');
  console.log('  STARTING REAL CLOUDFLARE LIVE INTERNET TEST (0$ COST TUNNEL) ');
  console.log('================================================================\n');

  // 1. Start Local Zero-Trust Backend
  console.log('[1/5] Booting Local Zero-Trust Server on port 8080...');
  const server = await startServer(8080);

  let activeTunnelUrl: string | null = null;

  try {
    // 2. Start Cloudflare Tunnel Watchdog
    console.log('[2/5] Spawning bin/cloudflared to generate real public *.trycloudflare.com URL...');
    
    const tunnelPromise = new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => {
        const current = tunnelWatchdog.getStatus();
        if (current.activeUrl && current.activeUrl.includes('trycloudflare.com')) {
          resolve(current.activeUrl);
        } else {
          reject(new Error('Cloudflare Tunnel startup timed out after 30 seconds.'));
        }
      }, 30000);

      tunnelWatchdog.on('tunnel_ready', (url: string) => {
        clearTimeout(timeout);
        resolve(url);
      });
    });

    await tunnelWatchdog.start();
    activeTunnelUrl = await tunnelPromise;

    console.log('\n>>> REAL CLOUDFLARE PUBLIC TUNNEL ESTABLISHED! <<<');
    console.log(`>>> Public Live HTTPS Endpoint: ${activeTunnelUrl}`);
    console.log(`>>> Public Live WSS Endpoint:   ${activeTunnelUrl.replace('https://', 'wss://')}\n`);

    // 3. Test Public HTTPS REST API across the Internet with DNS retry
    console.log(`[3/5] Testing Real Authentication Request via Internet to: ${activeTunnelUrl}/api/auth/login ...`);
    const loginRes = await requestWithRetry(activeTunnelUrl, '/api/auth/login', 'POST', {
      username: 'admin',
      password: 'Server@123456',
    });

    console.log(`HTTP Login Response Status: ${loginRes.status}`);
    console.log('Logged in User:', loginRes.data.user?.full_name, `(${loginRes.data.user?.role})`);

    if (loginRes.status !== 200 || !loginRes.data.token) {
      throw new Error(`Authentication through Cloudflare Tunnel failed: ${JSON.stringify(loginRes.data)}`);
    }

    const token = loginRes.data.token;

    // 4. Fetch Lobby Rooms across Internet
    console.log(`\n[4/5] Fetching Department Rooms via Cloudflare Tunnel: ${activeTunnelUrl}/api/rooms/lobby ...`);
    const lobbyRes = await requestWithRetry(activeTunnelUrl, '/api/rooms/lobby', 'GET', null, token);
    console.log(`HTTP Lobby Status: ${lobbyRes.status}, Rooms Found: ${lobbyRes.data.rooms?.length}`);
    if (lobbyRes.status !== 200 || !Array.isArray(lobbyRes.data.rooms)) {
      throw new Error('Failed to retrieve room list through Cloudflare Tunnel');
    }
    console.log('Active Rooms from Cloudflare:', lobbyRes.data.rooms.slice(0, 5).map((r: any) => `${r.room_code} (${r.room_name})`));

    // 5. Test Public WebSocket / Socket.io across the Internet
    console.log(`\n[5/5] Connecting Socket.io Client across the Internet via ${activeTunnelUrl} ...`);
    const clientSocket = ClientIO(activeTunnelUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 25000,
    });

    const socketConnectedPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket.io connection over Cloudflare timed out')), 25000);
      clientSocket.on('connect', () => {
        clearTimeout(timeout);
        console.log(`>>> Socket.io Client successfully CONNECTED over Cloudflare Internet! Socket ID: ${clientSocket.id}`);
        resolve(true);
      });
      clientSocket.on('connect_error', (err) => {
        console.warn(`[Socket Warning] Connection attempt: ${err.message}. Retrying...`);
      });
    });

    await socketConnectedPromise;

    // Test joining room & sending message over Cloudflare WebSocket
    clientSocket.emit('chat:join_room', { roomId: 'room_global_broadcast' });
    await new Promise((res) => setTimeout(res, 600));

    const messageEchoPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Message broadcast timed out')), 15000);
      clientSocket.on('chat:room_message', (msg) => {
        clearTimeout(timeout);
        console.log(`>>> Real-time Message Received through Cloudflare Tunnel from: ${msg.sender_name}`);
        console.log(`>>> Message Payload: "${msg.content}"`);
        resolve(msg);
      });
    });

    clientSocket.emit('chat:send_room_message', {
      roomId: 'room_global_broadcast',
      content: 'Hello World from Real Internet Cloudflare Tunnel! Zero-Trust Workspace Online 100%.',
    });

    await messageEchoPromise;

    clientSocket.disconnect();

    console.log('\n================================================================');
    console.log('  CLOUDFLARE LIVE INTERNET TEST: 100% SUCCESSFUL (VERIFIED)    ');
    console.log(`  Live URL Tested: ${activeTunnelUrl}`);
    console.log('  - Public HTTPS REST API: OK');
    console.log('  - Public JWT Authentication: OK');
    console.log('  - Public Room Lobby Data Fetch: OK');
    console.log('  - Public Real-time WebSocket Stream: OK');
    console.log('================================================================\n');
  } finally {
    tunnelWatchdog.stop();
    server.close();
  }
}

runLiveCloudflareTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n[FATAL] Cloudflare Live Test Failed:', err);
    process.exit(1);
  });
