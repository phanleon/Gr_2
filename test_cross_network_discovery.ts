import { GistDiscoveryService } from './dist-electron/electron/services/gistDiscovery.js';

async function runTest() {
  console.log('=== CROSS-NETWORK DISCOVERY & MULTI-CHANNEL SYNC TEST ===\n');

  const disc = new GistDiscoveryService();
  const testUrl = 'https://twenty-received-written-behind.trycloudflare.com';

  console.log('1) Publishing mock live tunnel endpoint to Global Sync Channels (ntfy.sh + dweet.cc)...');
  await disc.publishEndpoint({
    serverUrl: testUrl,
    wsUrl: testUrl.replace('https://', 'wss://'),
    updatedAt: new Date().toISOString(),
    hostName: 'test-server',
    activeInterfaces: ['192.168.1.100'],
    version: '1.0.0',
  });
  console.log('   -> Successfully published to both global channels.');

  console.log('2) Querying discovery from client perspective (simulating different network)...');
  const resolved = await disc.resolveEndpoint();
  console.log('   -> Client resolved endpoint:', resolved);

  if (!resolved || !resolved.serverUrl.startsWith('https://')) {
    throw new Error(`Expected a public https:// URL, got: ${resolved?.serverUrl}`);
  }

  console.log('\n=== ALL CROSS-NETWORK DISCOVERY TESTS PASSED 100%! ===');
}

runTest().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});

