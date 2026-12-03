import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import {
  insertEphemeralSecret,
  getEphemeralSecretsList,
  getEphemeralSecretById,
  incrementEphemeralSecretView,
  burnEphemeralSecret,
} from '../db/database';
import { JWT_SECRET } from '../middleware/authMiddleware';
import { logActivity } from '../middleware/auditLogger';

function getEncryptionKey(): Buffer {
  const secretSource = process.env.VAULT_MASTER_KEY || JWT_SECRET || 'zero-trust-secret-key-2026-production';
  return crypto.createHash('sha256').update(secretSource).digest();
}

function encryptSecretPayload(plaintext: string): { ciphertext: string; ivHex: string; authTagHex: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted,
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
  };
}

function decryptSecretPayload(ciphertext: string, ivHex: string, authTagHex: string): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export async function createSecretDrop(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { title, secretContent, roomId = null, maxViews = 1, ttlMinutes = 60, pinCode = '' } = req.body;

    if (!title?.trim() || !secretContent?.trim()) {
      return res.status(400).json({ error: 'title and secretContent are required' });
    }

    const safeMaxViews = Math.min(20, Math.max(1, Number(maxViews) || 1));
    const safeTtlMinutes = Math.min(10080, Math.max(1, Number(ttlMinutes) || 60)); // max 7 days
    const expiresAt = new Date(Date.now() + safeTtlMinutes * 60 * 1000).toISOString();

    const { ciphertext, ivHex, authTagHex } = encryptSecretPayload(secretContent);
    const pinHash = pinCode?.trim() ? bcrypt.hashSync(pinCode.trim(), 10) : null;
    const dropId = `drop_${crypto.randomBytes(6).toString('hex')}`;

    insertEphemeralSecret({
      id: dropId,
      creatorId: user.id,
      roomId: roomId || null,
      title: title.trim(),
      encryptedPayload: ciphertext,
      ivHex,
      authTagHex,
      pinHash,
      maxViews: safeMaxViews,
      expiresAt,
    });

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'EPHEMERAL_SECRET_CREATED',
      { dropId, title: title.trim(), maxViews: safeMaxViews, hasPin: !!pinHash },
      req.ip,
      'LOW'
    );

    res.status(201).json({
      success: true,
      drop: {
        id: dropId,
        title: title.trim(),
        maxViews: safeMaxViews,
        expiresAt,
        hasPin: !!pinHash,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function listSecretDrops(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const rows = getEphemeralSecretsList(user.role === 'SERVER_ADMIN' ? undefined : user.id);

    const now = Date.now();
    const formatted = rows.map((r) => {
      const expired = new Date(r.expires_at).getTime() <= now;
      return {
        ...r,
        is_expired: expired,
        status: r.is_burned === 1 ? 'BURNED' : expired ? 'EXPIRED' : 'ACTIVE',
      };
    });

    res.json({ success: true, drops: formatted });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function redeemSecretDrop(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const { pinCode = '' } = req.body || {};

    const secretRow = getEphemeralSecretById(id);
    if (!secretRow) {
      return res.status(404).json({ error: 'Secret Drop not found or already destroyed' });
    }

    if (secretRow.is_burned === 1 || secretRow.current_views >= secretRow.max_views) {
      burnEphemeralSecret(id);
      return res.status(410).json({ error: 'This Secret Drop has already been burned after reading' });
    }

    if (new Date(secretRow.expires_at).getTime() <= Date.now()) {
      burnEphemeralSecret(id);
      return res.status(410).json({ error: 'This Secret Drop has expired and been permanently destroyed' });
    }

    if (secretRow.pin_hash) {
      if (!pinCode || !bcrypt.compareSync(String(pinCode).trim(), secretRow.pin_hash)) {
        logActivity(
          { id: user.id, username: user.username, role: user.role },
          'EPHEMERAL_SECRET_PIN_FAILED',
          { dropId: id },
          req.ip,
          'HIGH'
        );
        return res.status(403).json({ error: 'Invalid secondary PIN passphrase', requiresPin: true });
      }
    }

    const plaintext = decryptSecretPayload(
      secretRow.encrypted_payload,
      secretRow.iv_hex,
      secretRow.auth_tag_hex
    );

    incrementEphemeralSecretView(id);
    const updatedViews = secretRow.current_views + 1;
    const burnedNow = updatedViews >= secretRow.max_views;
    if (burnedNow) {
      burnEphemeralSecret(id);
    }

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'EPHEMERAL_SECRET_REDEEMED',
      { dropId: id, viewsUsed: updatedViews, burnedNow },
      req.ip,
      'MEDIUM'
    );

    res.json({
      success: true,
      secret: {
        id: secretRow.id,
        title: secretRow.title,
        content: plaintext,
        viewsRemaining: Math.max(0, secretRow.max_views - updatedViews),
        burnedNow,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: `Decryption failed: ${err.message}` });
  }
}

export async function destroySecretDrop(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const secretRow = getEphemeralSecretById(id);

    if (!secretRow) {
      return res.status(404).json({ error: 'Secret Drop not found' });
    }

    if (user.role !== 'SERVER_ADMIN' && secretRow.creator_id !== user.id) {
      return res.status(403).json({ error: 'Permission denied' });
    }

    burnEphemeralSecret(id);
    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'EPHEMERAL_SECRET_MANUALLY_BURNED',
      { dropId: id },
      req.ip,
      'LOW'
    );

    res.json({ success: true, message: 'Secret Drop permanently burned' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
