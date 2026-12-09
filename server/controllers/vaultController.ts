import { Request, Response } from 'express';
import {
  getSharedVaultItems,
  createSharedVaultItem,
  deleteSharedVaultItem,
  addAuditLog,
} from '../db/database';
import { getIo } from '../sockets/chatSocket';

export const listVaultItems = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { roomId } = req.query;

  try {
    const items = getSharedVaultItems(user.id, user.role, roomId as string | undefined);
    res.json({ items });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const addVaultItem = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { title, category, username_or_key, secret_value, description, room_id } = req.body;

  if (!title || !secret_value) {
    res.status(400).json({ error: 'Tiêu đề và giá trị bí mật không được để trống.' });
    return;
  }

  // Only SERVER_ADMIN or ROOM_OWNER can create shared vault secrets
  if (user.role !== 'SERVER_ADMIN' && user.role !== 'ROOM_OWNER') {
    res.status(403).json({ error: 'Chỉ Quản trị viên hoặc Trưởng phòng mới có quyền lưu trữ bí mật vào Két dùng chung.' });
    return;
  }

  try {
    const vaultId = `vlt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    createSharedVaultItem(
      vaultId,
      room_id || null,
      user.id,
      title.trim(),
      category || 'CREDENTIAL',
      username_or_key || '',
      secret_value.trim(),
      description || ''
    );

    addAuditLog(
      user.id,
      user.username,
      user.role,
      'VAULT_SECRET_STORED',
      JSON.stringify({ vaultId, title, category, room_id }),
      req.ip || '127.0.0.1',
      'MEDIUM'
    );

    const io = getIo();
    if (io) {
      io.emit('vault:item_added', { id: vaultId, title, room_id });
    }

    res.status(201).json({ message: 'Lưu trữ bí mật vào Két an toàn thành công!', vaultId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const removeVaultItem = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (user.role !== 'SERVER_ADMIN' && user.role !== 'ROOM_OWNER') {
    res.status(403).json({ error: 'Chỉ Quản trị viên hoặc Trưởng phòng mới có quyền xóa bí mật trong Két.' });
    return;
  }

  try {
    deleteSharedVaultItem(id);

    addAuditLog(
      user.id,
      user.username,
      user.role,
      'VAULT_SECRET_DELETED',
      JSON.stringify({ vaultId: id }),
      req.ip || '127.0.0.1',
      'MEDIUM'
    );

    const io = getIo();
    if (io) {
      io.emit('vault:item_deleted', { id });
    }

    res.json({ message: 'Đã xóa bí mật khỏi Két an toàn.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

