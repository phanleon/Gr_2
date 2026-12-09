import { Request, Response } from 'express';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { db } from '../db/database';
import { connectedUserSockets } from '../sockets/chatSocket';

export async function getSystemDiagnostics(req: Request, res: Response) {
  try {
    const memory = process.memoryUsage();
    const uptime = process.uptime();

    // SQLite file info
    const dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'workspace.db');
    let dbSize = 0;
    let walSize = 0;

    if (fs.existsSync(dbPath)) {
      dbSize = fs.statSync(dbPath).size;
    }
    const walPath = `${dbPath}-wal`;
    if (fs.existsSync(walPath)) {
      walSize = fs.statSync(walPath).size;
    }

    // SQLite Page count
    const pageCountRow = db.pragma('page_count', { simple: true }) as number;
    const pageSizeRow = db.pragma('page_size', { simple: true }) as number;

    // Check Cloudflare tunnel discovery file
    let tunnelUrl = 'Chưa xác định';
    const discoveryJson = path.resolve(process.cwd(), 'discovery.json');
    if (fs.existsSync(discoveryJson)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(discoveryJson, 'utf-8'));
        if (parsed.serverUrl) tunnelUrl = parsed.serverUrl;
      } catch (e) {}
    } else {
      const discoveryFile = path.resolve(process.cwd(), '.tunnel_url');
      if (fs.existsSync(discoveryFile)) {
        try {
          tunnelUrl = fs.readFileSync(discoveryFile, 'utf-8').trim();
        } catch (e) {}
      }
    }

    const onlineUsersCount = connectedUserSockets.size;

    // Format uptime
    const hours = Math.floor(uptime / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const seconds = Math.floor(uptime % 60);
    const formattedUptime = `${hours}h ${minutes}m ${seconds}s`;

    res.json({
      success: true,
      diagnostics: {
        serverTime: new Date().toISOString(),
        uptimeSeconds: Math.floor(uptime),
        formattedUptime,
        os: {
          platform: os.platform(),
          arch: os.arch(),
          cpus: os.cpus().length,
          totalMemoryMB: Math.round(os.totalmem() / 1024 / 1024),
          freeMemoryMB: Math.round(os.freemem() / 1024 / 1024),
          loadAverage: os.loadavg(),
        },
        processMemory: {
          heapUsedMB: Math.round(memory.heapUsed / 1024 / 1024),
          heapTotalMB: Math.round(memory.heapTotal / 1024 / 1024),
          rssMB: Math.round(memory.rss / 1024 / 1024),
        },
        database: {
          path: dbPath,
          sizeBytes: dbSize,
          sizeFormatted: `${(dbSize / 1024 / 1024).toFixed(2)} MB`,
          walSizeBytes: walSize,
          walSizeFormatted: `${(walSize / 1024 / 1024).toFixed(2)} MB`,
          pageCount: pageCountRow,
          pageSize: pageSizeRow,
          journalMode: 'WAL',
        },
        tunnel: {
          status: tunnelUrl.startsWith('https://') ? 'CONNECTED' : 'DISCONNECTED',
          publicUrl: tunnelUrl,
          protocol: 'HTTP/2 & QUIC (Cloudflare Free)',
        },
        realtime: {
          activeSocketUsers: onlineUsersCount,
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function pingServer(req: Request, res: Response) {
  res.json({
    pong: true,
    serverTimestamp: Date.now(),
    echo: req.body?.clientTimestamp || null,
  });
}

