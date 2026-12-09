import assert from 'assert';
import { io as ioClient, Socket } from 'socket.io-client';
import { startServer } from './server/index';
import { initDatabase, db } from './server/db/database';
import { sweepExpiredPolls } from './server/controllers/pollController';

const TEST_PORT = 8117;
const SERVER_URL = `http://localhost:${TEST_PORT}`;
const GLOBAL_ROOM = 'room_global_broadcast';

async function api(path: string, method: string, body: any, token?: string) {
  const res = await fetch(`${SERVER_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const arrayBuffer = await res.arrayBuffer();
  const rawBuffer = Buffer.from(arrayBuffer);
  const text = rawBuffer.toString('utf-8');
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* CSV or plain text */
  }
  return { status: res.status, data, text, rawBuffer };
}

function waitForEvent<T = any>(
  socket: Socket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 4000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for socket event "${event}"`));
    }, timeoutMs);
    const handler = (payload: T) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

function connectSocket(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(SERVER_URL, { auth: { token }, transports: ['websocket'] });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

async function joinRoom(socket: Socket, roomId: string) {
  const history = waitForEvent(socket, 'chat:history', (p: any) => p.roomId === roomId);
  socket.emit('chat:join_room', { roomId });
  await history;
}

async function runPhase17Tests() {
  console.log('=== STARTING PHASE 17 AUTOMATED TEST SUITE (REAL-TIME ROOM POLLS & VOTING) ===');
  initDatabase();
  const server = await startServer(TEST_PORT);
  const sockets: Socket[] = [];

  try {
    // ------------------------------------------------------------------
    console.log('\n[1] Authenticating Admin & provisioning two staff accounts...');
    const adminLogin = await api('/api/auth/login', 'POST', { username: 'admin', password: 'Server@123456' });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;

    const suffix = Date.now();
    const mkUser = async (username: string, fullName: string) => {
      const created = await api(
        '/api/admin/users',
        'POST',
        { username, password: 'Poll@123456', full_name: fullName, role: 'CLIENT', department: 'Ops' },
        adminToken
      );
      assert.strictEqual(created.status, 201);
      const login = await api('/api/auth/login', 'POST', { username, password: 'Poll@123456' });
      assert.strictEqual(login.status, 200);
      return { token: login.data.token as string, id: login.data.user.id as string };
    };
    const alice = await mkUser(`alice_poll_${suffix}`, 'Alice Nguyen Poll');
    const bob = await mkUser(`bob_poll_${suffix}`, 'Bob Tran Poll');
    console.log('Admin, Alice and Bob authenticated.');

    const bobSocket = await connectSocket(bob.token);
    sockets.push(bobSocket);
    await joinRoom(bobSocket, GLOBAL_ROOM);

    // ------------------------------------------------------------------
    console.log('\n[2] Validating poll creation input...');
    const noQuestion = await api(`/api/rooms/${GLOBAL_ROOM}/polls`, 'POST', { question: '  ', options: ['A', 'B'] }, alice.token);
    assert.strictEqual(noQuestion.status, 400);
    const oneOption = await api(`/api/rooms/${GLOBAL_ROOM}/polls`, 'POST', { question: 'Q?', options: ['Only'] }, alice.token);
    assert.strictEqual(oneOption.status, 400);
    const dupOnly = await api(`/api/rooms/${GLOBAL_ROOM}/polls`, 'POST', { question: 'Q?', options: ['Yes', 'yes ', ''] }, alice.token);
    assert.strictEqual(dupOnly.status, 400, 'Case-insensitive duplicates must collapse to a single option');
    const badDuration = await api(`/api/rooms/${GLOBAL_ROOM}/polls`, 'POST', { question: 'Q?', options: ['A', 'B'], durationMinutes: -5 }, alice.token);
    assert.strictEqual(badDuration.status, 400);
    const unknownRoom = await api(`/api/rooms/room_does_not_exist/polls`, 'GET', null, alice.token);
    assert.strictEqual(unknownRoom.status, 404);
    console.log('Invalid inputs rejected (empty question, <2 options, duplicates, bad duration, unknown room).');

    // ------------------------------------------------------------------
    console.log('\n[3] Public single-choice poll with real-time broadcast...');
    const createdEvt = waitForEvent<any>(bobSocket, 'poll:created');
    const pub = await api(
      `/api/rooms/${GLOBAL_ROOM}/polls`,
      'POST',
      { question: 'Team building Q4 đi đâu? 🏖️', options: ['Đà Lạt', 'Phú Quốc', 'đà lạt'] },
      alice.token
    );
    assert.strictEqual(pub.status, 201);
    const pubPoll = pub.data.poll;
    assert.strictEqual(pubPoll.options.length, 2, 'Duplicate "đà lạt" should be removed');
    assert.deepStrictEqual(pubPoll.myVotes, []);
    const broadcastCreated = await createdEvt;
    assert.strictEqual(broadcastCreated.id, pubPoll.id);
    assert.strictEqual(broadcastCreated.myVotes, undefined, 'Broadcast payload must not leak per-user ballots');
    console.log('Bob received poll:created in real-time:', broadcastCreated.question);

    let updatedEvt = waitForEvent<any>(bobSocket, 'poll:updated', (p) => p.id === pubPoll.id);
    const aliceVote = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: [0] }, alice.token);
    assert.strictEqual(aliceVote.status, 200);
    assert.deepStrictEqual(aliceVote.data.poll.myVotes, [0]);
    let live = await updatedEvt;
    assert.deepStrictEqual(live.options.map((o: any) => o.votes), [1, 0]);
    console.log('Live tally pushed to Bob after Alice voted: [1, 0]');

    const multiOnSingle = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: [0, 1] }, bob.token);
    assert.strictEqual(multiOnSingle.status, 400);
    const outOfRange = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: [5] }, bob.token);
    assert.strictEqual(outOfRange.status, 400);
    const notArray = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: 1 }, bob.token);
    assert.strictEqual(notArray.status, 400);

    const bobVote = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: [1] }, bob.token);
    assert.strictEqual(bobVote.status, 200);
    assert.deepStrictEqual(bobVote.data.poll.options.map((o: any) => o.votes), [1, 1]);
    assert.strictEqual(bobVote.data.poll.options[0].percent, 50);
    assert.strictEqual(bobVote.data.poll.options[1].voters[0].fullName, 'Bob Tran Poll', 'Public poll shows voter names');

    const bobChange = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: [0] }, bob.token);
    assert.deepStrictEqual(bobChange.data.poll.options.map((o: any) => o.votes), [2, 0]);
    assert.strictEqual(bobChange.data.poll.totalVoters, 2);

    const bobRetract = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: [] }, bob.token);
    assert.deepStrictEqual(bobRetract.data.poll.options.map((o: any) => o.votes), [1, 0]);
    assert.deepStrictEqual(bobRetract.data.poll.myVotes, []);
    console.log('Vote change & retraction work; invalid ballots rejected.');

    // ------------------------------------------------------------------
    console.log('\n[4] Anonymous multi-choice poll (secret ballot)...');
    const anon = await api(
      `/api/rooms/${GLOBAL_ROOM}/polls`,
      'POST',
      { question: 'Đánh giá ẩn danh quản lý', options: ['Tốt', 'Trung bình', 'Cần cải thiện'], isAnonymous: true, allowMultiple: true },
      adminToken
    );
    assert.strictEqual(anon.status, 201);
    const anonId = anon.data.poll.id;
    await api(`/api/polls/${anonId}/vote`, 'POST', { optionIndexes: [0, 2] }, alice.token);
    const bobAnon = await api(`/api/polls/${anonId}/vote`, 'POST', { optionIndexes: [2] }, bob.token);
    assert.strictEqual(bobAnon.status, 200);
    const anonData = bobAnon.data.poll;
    assert.deepStrictEqual(anonData.options.map((o: any) => o.votes), [1, 0, 2]);
    assert.strictEqual(anonData.totalVoters, 2);
    assert.strictEqual(anonData.totalVotes, 3);
    assert.ok(anonData.options.every((o: any) => o.voters === undefined), 'Anonymous poll must not expose voters');

    const csv = await api(`/api/polls/${anonId}/export`, 'GET', null, bob.token);
    assert.strictEqual(csv.status, 200);
    assert.strictEqual(csv.rawBuffer[0], 0xef, 'BOM byte 1 must be 0xEF');
    assert.strictEqual(csv.rawBuffer[1], 0xbb, 'BOM byte 2 must be 0xBB');
    assert.strictEqual(csv.rawBuffer[2], 0xbf, 'BOM byte 3 must be 0xBF');
    assert.ok(csv.text.includes('(Ẩn danh)'));
    assert.ok(!csv.text.includes('Alice Nguyen Poll'), 'CSV of anonymous poll must not leak names');
    console.log('Secret ballot hides identities in API & CSV export. Tally [1, 0, 2].');

    // ------------------------------------------------------------------
    console.log('\n[5] Close permissions & voting after close...');
    const bobClose = await api(`/api/polls/${pubPoll.id}/close`, 'POST', null, bob.token);
    assert.strictEqual(bobClose.status, 403);
    const closedEvt = waitForEvent<any>(bobSocket, 'poll:closed', (p) => p.id === pubPoll.id);
    const aliceClose = await api(`/api/polls/${pubPoll.id}/close`, 'POST', null, alice.token);
    assert.strictEqual(aliceClose.status, 200);
    assert.strictEqual(aliceClose.data.poll.isClosed, true);
    await closedEvt;
    const lateVote = await api(`/api/polls/${pubPoll.id}/vote`, 'POST', { optionIndexes: [1] }, bob.token);
    assert.strictEqual(lateVote.status, 409);
    console.log('Only creator/admin/owner can close; Bob notified live; late votes rejected (409).');

    // ------------------------------------------------------------------
    console.log('\n[6] Timed poll auto-closes on expiry...');
    const timed = await api(
      `/api/rooms/${GLOBAL_ROOM}/polls`,
      'POST',
      { question: 'Họp lúc 3h chiều được không?', options: ['Được', 'Không'], durationMinutes: 5 },
      alice.token
    );
    assert.strictEqual(timed.status, 201);
    assert.ok(timed.data.poll.expiresAt);
    db.prepare('UPDATE room_polls SET expires_at = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), timed.data.poll.id);
    const autoClosedEvt = waitForEvent<any>(bobSocket, 'poll:closed', (p) => p.id === timed.data.poll.id);
    sweepExpiredPolls();
    const autoClosed = await autoClosedEvt;
    assert.strictEqual(autoClosed.isClosed, true);
    const expiredVote = await api(`/api/polls/${timed.data.poll.id}/vote`, 'POST', { optionIndexes: [0] }, bob.token);
    assert.strictEqual(expiredVote.status, 409);
    console.log('Expired poll closed by sweeper and broadcast to room.');

    // ------------------------------------------------------------------
    console.log('\n[7] Private room isolation (Zero-Trust) & mute enforcement...');
    const room = await api(
      '/api/rooms',
      'POST',
      { room_name: 'Phong Bao Mat Poll', room_code: `POLL_${suffix}`, room_password: 'PollRoom@123' },
      adminToken
    );
    assert.strictEqual(room.status, 201);
    const privateRoomId = room.data.room.id;

    assert.strictEqual((await api(`/api/rooms/${privateRoomId}/polls`, 'GET', null, alice.token)).status, 403);
    assert.strictEqual(
      (await api(`/api/rooms/${privateRoomId}/polls`, 'POST', { question: 'Q', options: ['A', 'B'] }, alice.token)).status,
      403
    );
    const privPoll = await api(`/api/rooms/${privateRoomId}/polls`, 'POST', { question: 'Nâng cấp firewall?', options: ['Có', 'Chưa'] }, adminToken);
    assert.strictEqual(privPoll.status, 201);
    assert.strictEqual((await api(`/api/polls/${privPoll.data.poll.id}/vote`, 'POST', { optionIndexes: [0] }, alice.token)).status, 403);
    assert.strictEqual((await api(`/api/polls/${privPoll.data.poll.id}/export`, 'GET', null, alice.token)).status, 403);

    await api(`/api/rooms/${privateRoomId}/request-access`, 'POST', null, alice.token);
    const allow = await api(`/api/rooms/${privateRoomId}/moderate`, 'POST', { target_user_id: alice.id, action: 'ALLOW' }, adminToken);
    assert.strictEqual(allow.status, 200);
    const aliceList = await api(`/api/rooms/${privateRoomId}/polls`, 'GET', null, alice.token);
    assert.strictEqual(aliceList.status, 200);
    assert.strictEqual(aliceList.data.polls.length, 1);
    assert.strictEqual((await api(`/api/polls/${privPoll.data.poll.id}/vote`, 'POST', { optionIndexes: [0] }, alice.token)).status, 200);

    const mute = await api(`/api/rooms/${privateRoomId}/moderate`, 'POST', { target_user_id: alice.id, action: 'MUTE' }, adminToken);
    assert.strictEqual(mute.status, 200);
    const mutedCreate = await api(`/api/rooms/${privateRoomId}/polls`, 'POST', { question: 'Q', options: ['A', 'B'] }, alice.token);
    assert.strictEqual(mutedCreate.status, 403);
    console.log('Non-whitelisted users blocked (403); access granted after ALLOW; muted users cannot create polls.');

    // ------------------------------------------------------------------
    console.log('\n[8] Delete permissions & real-time removal...');
    assert.strictEqual((await api(`/api/polls/${anonId}/delete-me`, 'GET', null, bob.token)).status !== 500, true);
    assert.strictEqual((await api(`/api/polls/${pubPoll.id}`, 'DELETE', null, bob.token)).status, 403);
    const deletedEvt = waitForEvent<any>(bobSocket, 'poll:deleted', (p) => p.id === pubPoll.id);
    const adminDelete = await api(`/api/polls/${pubPoll.id}`, 'DELETE', null, adminToken);
    assert.strictEqual(adminDelete.status, 200);
    await deletedEvt;
    const afterDelete = await api(`/api/rooms/${GLOBAL_ROOM}/polls`, 'GET', null, bob.token);
    assert.ok(!afterDelete.data.polls.some((p: any) => p.id === pubPoll.id));
    const orphanVotes = db.prepare('SELECT COUNT(*) AS c FROM room_poll_votes WHERE poll_id = ?').get(pubPoll.id) as any;
    assert.strictEqual(orphanVotes.c, 0);
    console.log('Bob cannot delete; admin deletion broadcast and votes purged.');

    // ------------------------------------------------------------------
    console.log('\n[9] myVotes is per-viewer in list endpoint...');
    const aliceGlobal = await api(`/api/rooms/${GLOBAL_ROOM}/polls`, 'GET', null, alice.token);
    const aliceAnon = aliceGlobal.data.polls.find((p: any) => p.id === anonId);
    assert.deepStrictEqual(aliceAnon.myVotes.sort(), [0, 2]);
    const bobGlobal = await api(`/api/rooms/${GLOBAL_ROOM}/polls`, 'GET', null, bob.token);
    assert.deepStrictEqual(bobGlobal.data.polls.find((p: any) => p.id === anonId).myVotes, [2]);
    console.log('Each viewer sees only their own ballot.');

    // Cleanup test polls
    for (const id of [anonId, timed.data.poll.id, privPoll.data.poll.id]) {
      await api(`/api/polls/${id}`, 'DELETE', null, adminToken);
    }

    console.log('\n=== ALL PHASE 17 TESTS PASSED PERFECTLY (100%)! ===');
  } catch (err) {
    console.error('Phase 17 test failed:', err);
    process.exitCode = 1;
  } finally {
    sockets.forEach((s) => s.disconnect());
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.exit(process.exitCode ?? 0);
  }
}

runPhase17Tests();

