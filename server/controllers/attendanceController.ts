import { Request, Response } from 'express';
import {
  getTodayAttendance,
  recordCheckIn,
  recordCheckOut,
  getAttendanceHistory,
  addAuditLog,
} from '../db/database';
import { getIo } from '../sockets/chatSocket';
import {
  isValidFaceDescriptor,
  verifyFaceDescriptorForUser,
  recordFaceVerificationFailure,
  resetFaceVerificationFailure,
  saveAttendanceSnapshot,
} from './faceAttendanceController';

export const getMyTodayStatus = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const todayStr = new Date().toISOString().split('T')[0];

  try {
    const record = getTodayAttendance(user.id, todayStr);
    res.json({ todayDate: todayStr, record: record || null });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const handleCheckIn = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const todayStr = new Date().toISOString().split('T')[0];
  const { notes, faceDescriptor, livenessPassed, snapshotBase64, manualFallback } = req.body;

  try {
    const existing = getTodayAttendance(user.id, todayStr);
    if (existing) {
      res.status(400).json({ error: 'Bạn đã thực hiện Check-in cho ngày hôm nay rồi.' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
    let verificationMethod = manualFallback ? 'MANUAL_FALLBACK' : 'MANUAL';
    let faceVerified = false;
    let faceConfidence = 0;
    let livenessOk = Boolean(livenessPassed);
    let photoUrl: string | null = null;

    if (faceDescriptor !== undefined && faceDescriptor !== null) {
      if (!isValidFaceDescriptor(faceDescriptor)) {
        res.status(400).json({ error: 'Vector khuôn mặt không hợp lệ (cần đúng 128 chiều).' });
        return;
      }

      const verifyRes = verifyFaceDescriptorForUser(user.id, faceDescriptor);
      if (!verifyRes.enrolled) {
        res.status(400).json({
          error: 'Bạn chưa đăng ký khuôn mặt (Face ID). Vui lòng đăng ký khuôn mặt trước khi chấm công.',
          requiresEnrollment: true,
        });
        return;
      }

      if (!verifyRes.matched) {
        const attempts = recordFaceVerificationFailure(user.id);
        addAuditLog(
          user.id,
          user.username,
          user.role,
          'ATTENDANCE_FACE_MISMATCH',
          JSON.stringify({
            type: 'CHECK_IN',
            confidence: verifyRes.confidence,
            distance: Number(verifyRes.minDistance.toFixed(4)),
            consecutiveFailures: attempts,
          }),
          clientIp,
          attempts >= 3 ? 'HIGH' : 'MEDIUM'
        );

        res.status(403).json({
          error: `Khuôn mặt không khớp với hồ sơ Face ID đã đăng ký (Độ tương đồng: ${verifyRes.confidence}%). Vui lòng thử lại nơi đủ ánh sáng.`,
          confidence: verifyRes.confidence,
          distance: verifyRes.minDistance,
          consecutiveFailures: attempts,
        });
        return;
      }

      resetFaceVerificationFailure(user.id);
      verificationMethod = 'FACE_AI';
      faceVerified = true;
      faceConfidence = verifyRes.confidence;
      photoUrl = saveAttendanceSnapshot(snapshotBase64, `checkin_${user.username}`);
    }

    const checkInId = `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    recordCheckIn(checkInId, user.id, nowIso, todayStr, clientIp, notes || '', {
      verificationMethod,
      faceVerified,
      faceConfidence,
      livenessPassed: livenessOk,
      photoUrl,
    });

    addAuditLog(
      user.id,
      user.username,
      user.role,
      'ATTENDANCE_CHECK_IN',
      JSON.stringify({
        checkInId,
        workDate: todayStr,
        ip: clientIp,
        verificationMethod,
        faceConfidence,
        livenessPassed: livenessOk,
      }),
      clientIp,
      'LOW'
    );

    const io = getIo();
    if (io) {
      io.emit('attendance:update', { userId: user.id, type: 'CHECK_IN', time: nowIso, verificationMethod, faceConfidence });
    }

    res.status(201).json({
      message: faceVerified
        ? `Điểm danh vào ca bằng Face AI thành công (Độ khớp: ${faceConfidence}%)!`
        : 'Điểm danh vào ca (Check-in) thành công!',
      checkInId,
      time: nowIso,
      verificationMethod,
      faceConfidence,
      photoUrl,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const handleCheckOut = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const todayStr = new Date().toISOString().split('T')[0];
  const { notes, faceDescriptor, livenessPassed, snapshotBase64 } = req.body;

  try {
    const existing = getTodayAttendance(user.id, todayStr);
    if (!existing) {
      res.status(400).json({ error: 'Bạn chưa Check-in ngày hôm nay nên không thể Check-out.' });
      return;
    }

    if (existing.check_out_time) {
      res.status(400).json({ error: 'Bạn đã Check-out kết ca cho ngày hôm nay rồi.' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
    let checkOutPhotoUrl: string | null = null;
    let faceConfidence = 0;

    if (faceDescriptor !== undefined && faceDescriptor !== null) {
      if (!isValidFaceDescriptor(faceDescriptor)) {
        res.status(400).json({ error: 'Vector khuôn mặt không hợp lệ (cần đúng 128 chiều).' });
        return;
      }

      const verifyRes = verifyFaceDescriptorForUser(user.id, faceDescriptor);
      if (!verifyRes.enrolled) {
        res.status(400).json({
          error: 'Bạn chưa đăng ký khuôn mặt (Face ID).',
          requiresEnrollment: true,
        });
        return;
      }

      if (!verifyRes.matched) {
        const attempts = recordFaceVerificationFailure(user.id);
        addAuditLog(
          user.id,
          user.username,
          user.role,
          'ATTENDANCE_FACE_MISMATCH',
          JSON.stringify({
            type: 'CHECK_OUT',
            confidence: verifyRes.confidence,
            distance: Number(verifyRes.minDistance.toFixed(4)),
            consecutiveFailures: attempts,
          }),
          clientIp,
          attempts >= 3 ? 'HIGH' : 'MEDIUM'
        );

        res.status(403).json({
          error: `Khuôn mặt không khớp khi Check-out (Độ tương đồng: ${verifyRes.confidence}%). Vui lòng thử lại.`,
          confidence: verifyRes.confidence,
          consecutiveFailures: attempts,
        });
        return;
      }

      resetFaceVerificationFailure(user.id);
      faceConfidence = verifyRes.confidence;
      checkOutPhotoUrl = saveAttendanceSnapshot(snapshotBase64, `checkout_${user.username}`);
    }

    const nowIso = new Date().toISOString();
    const checkInTime = new Date(existing.check_in_time).getTime();
    const checkOutTime = new Date(nowIso).getTime();
    const durationMinutes = Math.max(1, Math.round((checkOutTime - checkInTime) / 60000));

    recordCheckOut(existing.id, nowIso, durationMinutes, notes || '', checkOutPhotoUrl);

    addAuditLog(
      user.id,
      user.username,
      user.role,
      'ATTENDANCE_CHECK_OUT',
      JSON.stringify({
        checkInId: existing.id,
        workDate: todayStr,
        durationMinutes,
        faceConfidence,
        livenessPassed: Boolean(livenessPassed),
      }),
      clientIp,
      'LOW'
    );

    const io = getIo();
    if (io) {
      io.emit('attendance:update', { userId: user.id, type: 'CHECK_OUT', time: nowIso, durationMinutes });
    }

    res.json({
      message: faceConfidence > 0
        ? `Điểm danh kết ca bằng Face AI thành công (Độ khớp: ${faceConfidence}%)!`
        : 'Điểm danh kết ca (Check-out) thành công!',
      time: nowIso,
      durationMinutes,
      faceConfidence,
      checkOutPhotoUrl,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const listAttendanceHistory = async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { viewAll } = req.query;

  try {
    // If SERVER_ADMIN or ROOM_OWNER asks for all, return all; otherwise return self
    const targetUserId = (user.role === 'SERVER_ADMIN' || user.role === 'ROOM_OWNER') && viewAll === 'true'
      ? undefined
      : user.id;

    const records = getAttendanceHistory(targetUserId, 200);
    res.json({ records });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const exportAttendanceCsv = async (req: Request, res: Response) => {
  try {
    const records = getAttendanceHistory(undefined, 1000);

    const headers = ['ID', 'Ho va Ten', 'Ten dang nhap', 'Phong ban', 'Ngay lam viec', 'Gio Check-in', 'Gio Check-out', 'Tong thoi gian (Phut)', 'Trang thai', 'Phuong thuc xac thuc', 'Do tin cay Face AI (%)', 'IP Check-in', 'Ghi chu'];
    const rows = records.map((r: any) => [
      `"${r.id}"`,
      `"${r.full_name || ''}"`,
      `"${r.username || ''}"`,
      `"${r.department || ''}"`,
      `"${r.work_date}"`,
      `"${r.check_in_time ? new Date(r.check_in_time).toLocaleString('vi-VN') : ''}"`,
      `"${r.check_out_time ? new Date(r.check_out_time).toLocaleString('vi-VN') : 'Dang trong ca'}"`,
      `"${r.work_duration_minutes || 0}"`,
      `"${r.status}"`,
      `"${r.verification_method || 'MANUAL'}"`,
      `"${r.face_confidence || 0}"`,
      `"${r.check_in_ip || ''}"`,
      `"${(r.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_report_${Date.now()}.csv"`);
    res.status(200).send(csvContent);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

