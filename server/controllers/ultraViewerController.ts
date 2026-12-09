import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { db, getUserById } from '../db/database';
import { connectedUserSockets } from '../sockets/chatSocket';
import { logActivity } from '../middleware/auditLogger';

/**
 * GET /api/ultraviewer/me
 * Retrieves current user's UltraViewer ID and PIN
 */
export function getMyUltraCredentials(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ error: 'Chưa đăng nhập' });
  }

  const user = db.prepare('SELECT id, username, full_name, ultra_id, ultra_pass FROM users WHERE id = ?').get(req.user.id) as any;
  if (!user) {
    return res.status(404).json({ error: 'Người dùng không tồn tại' });
  }

  // Auto-generate if missing
  let ultraId = user.ultra_id;
  let ultraPass = user.ultra_pass;
  if (!ultraId || !ultraPass) {
    if (!ultraId) {
      ultraId = `${Math.floor(50 + Math.random() * 49)} ${Math.floor(100 + Math.random() * 900)} ${Math.floor(100 + Math.random() * 900)}`;
    }
    if (!ultraPass) {
      ultraPass = Math.floor(1000 + Math.random() * 9000).toString();
    }
    db.prepare('UPDATE users SET ultra_id = ?, ultra_pass = ? WHERE id = ?').run(ultraId, ultraPass, user.id);
  }

  return res.json({
    ultra_id: ultraId,
    ultra_pass: ultraPass,
    username: user.username,
    full_name: user.full_name,
  });
}

/**
 * POST /api/ultraviewer/refresh-pass
 * Generates a new 4-digit PIN for current user
 */
export function refreshUltraPassword(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ error: 'Chưa đăng nhập' });
  }

  const newPin = Math.floor(1000 + Math.random() * 9000).toString();
  db.prepare('UPDATE users SET ultra_pass = ? WHERE id = ?').run(newPin, req.user.id);

  logActivity(
    req.user,
    'ULTRAVIEWER_PIN_REFRESHED',
    { message: 'Người dùng đã làm mới mã PIN UltraViewer' },
    req.ip,
    'LOW'
  );

  return res.json({
    success: true,
    ultra_pass: newPin,
  });
}

/**
 * POST /api/ultraviewer/verify
 * Validates partner UltraViewer ID & Password before initiating remote desktop session
 */
export function verifyPartnerCredentials(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ error: 'Chưa đăng nhập' });
  }

  const { partner_id, partner_password, caller_device_type } = req.body;
  const callerType: 'mobile' | 'desktop' = caller_device_type === 'mobile' ? 'mobile' : 'desktop';

  if (!partner_id || !partner_password) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ ID và Mật khẩu của đối tác' });
  }

  const cleanPartnerId = partner_id.toString().replace(/\s+/g, '');
  const cleanInputPass = partner_password.toString().trim();

  // Search by normalized ID
  const partnerUser = db.prepare(`
    SELECT id, username, full_name, role, department, is_active, ultra_id, ultra_pass
    FROM users
    WHERE REPLACE(ultra_id, ' ', '') = ?
  `).get(cleanPartnerId) as any;

  if (!partnerUser) {
    return res.status(404).json({ error: 'Không tìm thấy ID đối tác trong hệ thống' });
  }

  if (partnerUser.is_active === 0) {
    return res.status(400).json({ error: 'Tài khoản đối tác hiện đang bị tạm khóa' });
  }

  if (partnerUser.id === req.user.id) {
    return res.status(400).json({ error: 'Không thể tự kết nối điều khiển tới chính ID của bạn' });
  }

  // Validate Password / PIN
  const cleanDbPass = (partnerUser.ultra_pass || '').toString().trim();
  if (cleanInputPass !== cleanDbPass) {
    return res.status(401).json({ error: 'Mật khẩu đối tác không chính xác' });
  }

  // Check online status in connectedUserSockets & enforce same-device pairing (PC <-> PC, Phone <-> Phone)
  const activeSockets = connectedUserSockets.get(partnerUser.id);
  if (!activeSockets || activeSockets.size === 0) {
    return res.status(400).json({
      error: `${callerType === 'mobile' ? 'Điện thoại' : 'Máy tính'} đối tác hiện đang ngoại tuyến (Offline). Vui lòng yêu cầu đối tác mở ứng dụng.`,
    });
  }

  const socketList = Array.from(activeSockets);
  const matchedSocket = socketList.find((s: any) => {
    const dev = s?.handshake?.auth?.deviceType === 'mobile' ? 'mobile' : 'desktop';
    return dev === callerType;
  });

  if (!matchedSocket) {
    return res.status(400).json({
      error:
        callerType === 'mobile'
          ? 'Đối tác hiện đang online trên Máy tính. Chế độ Điện thoại chỉ kết nối với Điện thoại!'
          : 'Đối tác hiện đang online trên Điện thoại. Chế độ Máy tính chỉ kết nối với Máy tính!',
    });
  }

  const targetSocket = matchedSocket;

  logActivity(
    req.user,
    'ULTRAVIEWER_CONNECT_AUTHORIZED',
    { partner_id: partnerUser.ultra_id, targetUserId: partnerUser.id, targetUsername: partnerUser.username },
    req.ip,
    'LOW'
  );

  return res.json({
    success: true,
    targetClient: {
      id: partnerUser.id,
      username: partnerUser.username,
      full_name: partnerUser.full_name,
      role: partnerUser.role,
      department: partnerUser.department,
    },
    targetSocketId: targetSocket.id,
    partner_id: partnerUser.ultra_id,
  });
}

