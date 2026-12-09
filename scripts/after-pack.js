const fs = require('fs');
const path = require('path');

exports.default = async function (context) {
  const platform = context.electronPlatformName;
  const appOutDir = context.appOutDir;

  console.log(`[afterPack] Running hook for platform: ${platform} at ${appOutDir}`);

  if (platform === 'win32') {
    // 1. Inject true win32 PE32+ better_sqlite3.node for Server
    const targetSqlite = path.join(
      appOutDir,
      'resources/app.asar.unpacked/node_modules/better-sqlite3/build/Release/better_sqlite3.node'
    );
    const win32SqliteSource = path.resolve(__dirname, '../build-resources/win32/better_sqlite3.node');

    if (fs.existsSync(win32SqliteSource)) {
      if (fs.existsSync(targetSqlite)) {
        console.log(`[afterPack] Successfully replaced win32 better_sqlite3.node in app.asar.unpacked!`);
        fs.copyFileSync(win32SqliteSource, targetSqlite);
      }
    }

    // 2. Ensure edition.json exists in win-unpacked resources
    const editionTarget = path.join(appOutDir, 'resources/edition.json');
    if (!fs.existsSync(editionTarget)) {
      const isClient = (context.packager?.appInfo?.productFilename || '').toLowerCase().includes('client');
      const editionSource = isClient
        ? path.resolve(__dirname, '../build-resources/client/edition.json')
        : path.resolve(__dirname, '../build-resources/server/edition.json');
      if (fs.existsSync(editionSource)) {
        console.log(`[afterPack] Ensuring edition.json in resources: ${editionSource}`);
        fs.copyFileSync(editionSource, editionTarget);
      }
    }
  }
};

