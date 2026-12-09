const { execSync } = require('child_process');

try {
  const Database = require('better-sqlite3');
  const db = new Database(':memory:');
  db.close();
} catch (err) {
  if (err.code === 'ERR_DLOPEN_FAILED' || (err.message && err.message.includes('NODE_MODULE_VERSION'))) {
    console.log('[Native Rebuild] Rebuilding better-sqlite3 for Node.js host runtime...');
    execSync('npm rebuild better-sqlite3', { stdio: 'inherit' });
    console.log('[Native Rebuild] Rebuild complete.');
  } else {
    throw err;
  }
}

