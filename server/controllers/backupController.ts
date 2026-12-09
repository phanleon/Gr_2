import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { db, closeDatabase, reloadDatabase } from '../db/database';
import { logActivity } from '../middleware/auditLogger';

const BACKUP_DIR = path.resolve(process.cwd(), 'backups');
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

export async function createBackup(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFileName = `backup_${timestampStr}.db`;
    const targetBackupPath = path.join(BACKUP_DIR, backupFileName);

    // SQLite online backup via vacuum into target or db.backup()
    try {
      db.prepare(`VACUUM INTO ?`).run(targetBackupPath);
    } catch (vacuumErr) {
      // Fallback: synchronous copy
      const dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'workspace.db');
      fs.copyFileSync(dbPath, targetBackupPath);
    }

    const stat = fs.statSync(targetBackupPath);
    const hash = crypto.createHash('sha256');
    const fileBuf = fs.readFileSync(targetBackupPath);
    hash.update(fileBuf);
    const sha256 = hash.digest('hex');

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'DATABASE_BACKUP_CREATED',
      { fileName: backupFileName, sizeBytes: stat.size, sha256 }
    );

    res.status(201).json({
      success: true,
      message: 'Đã tạo bản sao lưu cơ sở dữ liệu an toàn thành công',
      backup: {
        fileName: backupFileName,
        sizeBytes: stat.size,
        sizeFormatted: `${(stat.size / 1024 / 1024).toFixed(2)} MB`,
        sha256,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function listBackups(req: Request, res: Response) {
  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }

    const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.db') || f.endsWith('.zip'));
    const backups = files.map((fileName) => {
      const fullPath = path.join(BACKUP_DIR, fileName);
      const stat = fs.statSync(fullPath);
      return {
        fileName,
        sizeBytes: stat.size,
        sizeFormatted: `${(stat.size / 1024 / 1024).toFixed(2)} MB`,
        createdAt: stat.birthtime || stat.mtime,
      };
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ success: true, backups });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function downloadBackup(req: Request, res: Response) {
  try {
    const { filename } = req.params;
    // Security check: prevent directory traversal
    const safeName = path.basename(filename);
    const filePath = path.join(BACKUP_DIR, safeName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Không tìm thấy tệp sao lưu' });
    }

    res.download(filePath, safeName);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function removeBackup(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { filename } = req.params;
    const safeName = path.basename(filename);
    const filePath = path.join(BACKUP_DIR, safeName);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      logActivity(
        { id: user.id, username: user.username, role: user.role },
        'DATABASE_BACKUP_DELETED',
        { fileName: safeName }
      );
    }

    res.json({ success: true, message: 'Đã xóa bản sao lưu' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function restoreBackup(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { filename } = req.body;

    if (!filename) {
      return res.status(400).json({ error: 'Tên file sao lưu là bắt buộc' });
    }

    const safeName = path.basename(filename);
    const backupFilePath = path.join(BACKUP_DIR, safeName);

    if (!fs.existsSync(backupFilePath)) {
      return res.status(404).json({ error: 'Tệp sao lưu không tồn tại trên hệ thống' });
    }

    const dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'workspace.db');

    // Make an emergency pre-restore snapshot
    const emergencyName = `pre_restore_backup_${Date.now()}.db`;
    try {
      db.prepare(`VACUUM INTO ?`).run(path.join(BACKUP_DIR, emergencyName));
    } catch (e) {}

    // Safely close connection before replacing files
    closeDatabase();

    // Copy backup to main database file
    fs.copyFileSync(backupFilePath, dbPath);

    // Remove WAL and SHM if present so clean state is loaded
    if (fs.existsSync(`${dbPath}-wal`)) fs.unlinkSync(`${dbPath}-wal`);
    if (fs.existsSync(`${dbPath}-shm`)) fs.unlinkSync(`${dbPath}-shm`);

    // Reopen clean database connection
    reloadDatabase();

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'DATABASE_RESTORED',
      { restoredFrom: safeName, emergencyBackup: emergencyName }
    );

    res.json({
      success: true,
      message: 'Hệ thống đã phục hồi cơ sở dữ liệu thành công từ bản sao lưu',
      restoredFrom: safeName,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
