import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  getUserFaceProfile,
  upsertUserFaceProfile,
  deleteUserFaceProfile,
  getAllEnrolledFaceUserIds,
  addAuditLog,
} from '../db/database';

export const FACE_MATCH_THRESHOLD = 0.48;

// Track consecutive failed face verification attempts per user for anti-spoofing audit alerts
const failedFaceAttempts = new Map<string, number>();

export function isValidFaceDescriptor(vec: any): vec is number[] {
  return (
    Array.isArray(vec) &&
    vec.length === 128 &&
    vec.every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

export function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < 128; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function verifyFaceDescriptorForUser(
  userId: string,
  candidate: number[]
): {
  enrolled: boolean;
  matched: boolean;
  minDistance: number;
  confidence: number;
} {
  const profile = getUserFaceProfile(userId);
  if (!profile) {
    return { enrolled: false, matched: false, minDistance: 999, confidence: 0 };
  }

  let storedDescriptors: number[][] = [];
  try {
    storedDescriptors = JSON.parse(profile.descriptors_json);
  } catch {
    return { enrolled: false, matched: false, minDistance: 999, confidence: 0 };
  }

  if (!Array.isArray(storedDescriptors) || storedDescriptors.length === 0) {
    return { enrolled: false, matched: false, minDistance: 999, confidence: 0 };
  }

  let minDistance = Infinity;
  for (const refVec of storedDescriptors) {
    if (isValidFaceDescriptor(refVec)) {
      const dist = euclideanDistance(refVec, candidate);
      if (dist < minDistance) {
        minDistance = dist;
      }
    }
  }

  const matched = minDistance <= FACE_MATCH_THRESHOLD;
  const confidence = Math.max(0, Math.min(100, Math.round((1 - minDistance) * 100)));

  return { enrolled: true, matched, minDistance, confidence };
}

export function recordFaceVerificationFailure(userId: string): number {
  const next = (failedFaceAttempts.get(userId) || 0) + 1;
  failedFaceAttempts.set(userId, next);
  return next;
}

export function resetFaceVerificationFailure(userId: string): void {
  failedFaceAttempts.delete(userId);
}

export function saveAttendanceSnapshot(
  base64DataUrl: string | undefined | null,
  prefix: string
): string | null {
  if (!base64DataUrl || typeof base64DataUrl !== 'string') return null;

  try {
    const match = base64DataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
    const rawBase64 = match ? match[2] : base64DataUrl;
    const buffer = Buffer.from(rawBase64, 'base64');

    // Cap snapshot at 600KB to keep SQLite/disk lean
    if (buffer.length === 0 || buffer.length > 600 * 1024) {
      return null;
    }

    const uploadsDir = path.resolve(process.cwd(), 'uploads', 'attendance');
    fs.mkdirSync(uploadsDir, { recursive: true });

    const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `${safePrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`;
    const fullPath = path.join(uploadsDir, fileName);
    fs.writeFileSync(fullPath, buffer);

    return `/uploads/attendance/${fileName}`;
  } catch (err) {
    console.warn('[FaceAttendance] Snapshot save failed:', err);
    return null;
  }
}

export const getMyFaceProfileStatus = async (req: Request, res: Response) => {
  const user = (req as any).user;
  try {
    const profile = getUserFaceProfile(user.id);
    if (!profile) {
      res.json({ enrolled: false, profile: null });
      return;
    }

    let sampleCount = 0;
    try {
      const arr = JSON.parse(profile.descriptors_json);
      sampleCount = Array.isArray(arr) ? arr.length : 0;
    } catch {}

    res.json({
      enrolled: true,
      profile: {
        user_id: profile.user_id,
        sampleCount,
        referencePhotoUrl: profile.reference_photo_url,
        isLocked: profile.is_locked === 1,
        createdAt: profile.created_at,
        updatedAt: profile.updated_at,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const enrollMyFaceProfile = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { descriptors, referencePhotoBase64 } = req.body;

  try {
    const existing = getUserFaceProfile(user.id);
    if (existing && existing.is_locked === 1 && user.role !== 'SERVER_ADMIN') {
      res.status(403).json({
        error: 'Hồ sơ khuôn mặt (Face ID) của bạn đã được khóa bảo mật. Vui lòng liên hệ Quản trị viên để Reset trước khi đăng ký lại.',
      });
      return;
    }

    if (!Array.isArray(descriptors) || descriptors.length === 0 || descriptors.length > 5) {
      res.status(400).json({ error: 'Cần cung cấp từ 1 đến 5 mẫu vector khuôn mặt (128 chiều) hợp lệ.' });
      return;
    }

    for (const vec of descriptors) {
      if (!isValidFaceDescriptor(vec)) {
        res.status(400).json({ error: 'Dữ liệu vector khuôn mặt không hợp lệ (yêu cầu đúng 128 giá trị số thực).' });
        return;
      }
    }

    const photoUrl = saveAttendanceSnapshot(referencePhotoBase64, `face_profile_${user.username}`);
    upsertUserFaceProfile(user.id, JSON.stringify(descriptors), photoUrl, user.id);

    const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
    addAuditLog(
      user.id,
      user.username,
      user.role,
      'ATTENDANCE_FACE_ENROLLED',
      JSON.stringify({ sampleCount: descriptors.length, photoUrl }),
      clientIp,
      'LOW'
    );

    res.status(201).json({
      message: 'Đăng ký khuôn mặt (Face ID) thành công!',
      enrolled: true,
      sampleCount: descriptors.length,
      referencePhotoUrl: photoUrl,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const resetUserFaceProfile = async (req: Request, res: Response) => {
  const actor = (req as any).user;
  const { userId } = req.params;

  try {
    const existing = getUserFaceProfile(userId);
    if (!existing) {
      res.status(404).json({ error: 'Nhân viên này chưa đăng ký hồ sơ khuôn mặt.' });
      return;
    }

    deleteUserFaceProfile(userId);
    resetFaceVerificationFailure(userId);

    const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
    addAuditLog(
      actor.id,
      actor.username,
      actor.role,
      'ATTENDANCE_FACE_RESET',
      JSON.stringify({ targetUserId: userId }),
      clientIp,
      'MEDIUM'
    );

    res.json({ message: 'Đã reset hồ sơ Face ID thành công. Nhân viên có thể đăng ký lại khuôn mặt mới.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const listEnrolledFaceUserIds = async (_req: Request, res: Response) => {
  try {
    const userIds = getAllEnrolledFaceUserIds();
    res.json({ userIds });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};
