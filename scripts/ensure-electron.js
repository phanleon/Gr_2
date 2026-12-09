const { execSync } = require('child_process');

function checkElectronSqlite() {
  try {
    const electronBinary = require('electron');
    const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
    execSync(
      `"${electronBinary}" -e "const db=require('better-sqlite3'); const d=new db(':memory:'); d.close();"`,
      { env, stdio: 'pipe' }
    );
    return true;
  } catch (err) {
    return false;
  }
}

if (!checkElectronSqlite()) {
  console.log('[Native Rebuild] Rebuilding better-sqlite3 for Electron runtime...');
  execSync('npx @electron/rebuild -f -w better-sqlite3', { stdio: 'inherit' });
  console.log('[Native Rebuild] Electron rebuild complete.');
}
