import { Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { AuthenticatedRequest, generateToken, JWT_SECRET } from '../middleware/authMiddleware';
import { db, getUserById, getUserByUsername, getAllUsers, getAuditLogs, getSshCommandLogs } from '../db/database';
import { logActivity } from '../middleware/auditLogger';
import { connectedUserSockets, getIo } from '../sockets/chatSocket';
import { getClientIp, recordFailedLogin, recordSuccessfulLogin } from '../middleware/securityShield';

// 1. Authentication (Login & Profile)
export async function login(req: AuthenticatedRequest, res: Response) {
  const { username, password } = req.body;
  const clientIp = getClientIp(req);

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  const user = getUserByUsername(username);
  if (!user) {
    const { isJailed, remainingAttempts } = recordFailedLogin(clientIp, username);
    logActivity(null, 'LOGIN_FAILED', { username, reason: 'User not found', remainingAttempts }, clientIp, 'MEDIUM');
    if (isJailed) {
      return res.status(429).json({
        error: 'Phát hiện nguy cơ tấn công dò mật khẩu (Brute-force). Địa chỉ IP của bạn đã bị khóa trong 15 phút.',
        code: 'IP_JAILED',
      });
    }
    return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác' });
  }

  if (user.is_active === 0) {
    logActivity({ id: user.id, username: user.username, role: user.role }, 'LOGIN_BLOCKED', { reason: 'Account deactivated' }, clientIp, 'MEDIUM');
    return res.status(403).json({ error: 'Tài khoản đã bị vô hiệu hóa bởi Quản trị viên' });
  }

  const isMatch = bcrypt.compareSync(password, user.password_hash);
  if (!isMatch) {
    const { isJailed, remainingAttempts } = recordFailedLogin(clientIp, username);
    logActivity({ id: user.id, username: user.username, role: user.role }, 'LOGIN_FAILED', { reason: 'Bad credentials', remainingAttempts }, clientIp, 'MEDIUM');
    if (isJailed) {
      return res.status(429).json({
        error: 'Phát hiện nguy cơ tấn công dò mật khẩu (Brute-force). Địa chỉ IP của bạn đã bị khóa trong 15 phút.',
        code: 'IP_JAILED',
      });
    }
    return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác' });
  }

  // Clear any failed attempts upon success
  recordSuccessfulLogin(clientIp);

  // Enforce App Edition isolation:
  const requestedEdition = (req.headers['x-app-edition'] as string || '').toUpperCase();
  
  // 1. Only SERVER_ADMIN is permitted on Server Edition
  if (requestedEdition === 'SERVER' && user.role !== 'SERVER_ADMIN') {
    logActivity({ id: user.id, username: user.username, role: user.role }, 'LOGIN_BLOCKED', { reason: 'Non-admin login on Server Edition', role: user.role }, clientIp, 'MEDIUM');
    return res.status(403).json({
      error: 'BẢN MÁY CHỦ (SERVER EDITION) chỉ cho phép tài khoản Quản trị viên (SERVER_ADMIN) đăng nhập. Tài khoản của bạn là ' + (user.role === 'ROOM_OWNER' ? 'Trưởng phòng' : 'Nhân viên') + ', vui lòng sử dụng Bản Client (Client Edition) để đăng nhập.'
    });
  }

  // 2. Only ROOM_OWNER (Trưởng phòng) and CLIENT (Nhân viên) are permitted on Client Edition
  if (requestedEdition === 'CLIENT' && user.role === 'SERVER_ADMIN') {
    logActivity({ id: user.id, username: user.username, role: user.role }, 'LOGIN_BLOCKED', { reason: 'Admin login on Client Edition' }, clientIp, 'MEDIUM');
    return res.status(403).json({
      error: 'BẢN CLIENT chỉ dành riêng cho Trưởng phòng và Nhân viên làm việc. Tài khoản Quản trị viên (admin) vui lòng đăng nhập trên Bản Máy Chủ (Server Edition).'
    });
  }

  // 3. Optional Local-Only Server Admin Lockdown:
  const isLocal = clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'localhost';
  if (process.env.ADMIN_LOCAL_ONLY === 'true' && user.role === 'SERVER_ADMIN' && !isLocal) {
    logActivity({ id: user.id, username: user.username, role: user.role }, 'ADMIN_REMOTE_BLOCKED', { ip: clientIp }, clientIp, 'HIGH');
    return res.status(403).json({
      error: 'Cổng Quản trị viên chỉ cho phép đăng nhập trực tiếp trên Máy Chủ (Localhost Only). Mọi kết nối từ xa đều bị từ chối vì lý do an ninh phòng chống xâm nhập.'
    });
  }

  // Check Two-Factor Authentication (2FA)
  if (user.two_factor_enabled === 1) {
    const tempToken = jwt.sign({ id: user.id, is2FaTemp: true }, JWT_SECRET, { expiresIn: '5m' });
    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'LOGIN_2FA_CHALLENGE',
      { username: user.username },
      req.ip,
      'LOW'
    );
    return res.json({
      requires2Fa: true,
      tempToken,
      username: user.username,
      full_name: user.full_name,
    });
  }

  const token = generateToken(user);
  logActivity({ id: user.id, username: user.username, role: user.role }, 'LOGIN_SUCCESS', { role: user.role }, req.ip, 'LOW');

  return res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      department: user.department,
      created_at: user.created_at,
    },
  });
}

export function getCurrentUser(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const user = getUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  return res.json({ user });
}

// 2. User Management (Only SERVER_ADMIN)
export function createUser(req: AuthenticatedRequest, res: Response) {
  const { username, password, full_name, role, department } = req.body;

  if (!username || !password || !full_name || !role) {
    return res.status(400).json({ error: 'Vui lòng cung cấp đầy đủ: username, password, full_name, role' });
  }

  if (!['ROOM_OWNER', 'CLIENT'].includes(role)) {
    return res.status(400).json({ error: 'Chỉ được phép tạo tài khoản có quyền ROOM_OWNER hoặc CLIENT' });
  }

  const existing = getUserByUsername(username);
  if (existing) {
    return res.status(409).json({ error: `Tài khoản '${username}' đã tồn tại trong hệ thống` });
  }

  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(password, salt);
  const userId = `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const ultraId = `${Math.floor(50 + Math.random() * 49)} ${Math.floor(100 + Math.random() * 900)} ${Math.floor(100 + Math.random() * 900)}`;
  const ultraPass = Math.floor(1000 + Math.random() * 9000).toString();

  db.prepare(`
    INSERT INTO users (id, username, password_hash, full_name, role, department, is_active, provisioned_password, ultra_id, ultra_pass)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(userId, username, passwordHash, full_name, role, department || 'General', password, ultraId, ultraPass);

  logActivity(
    req.user!,
    'USER_PROVISIONED',
    { newUserId: userId, newUsername: username, role, department, ultraId },
    req.ip,
    'LOW'
  );

  const io = getIo();
  if (io) {
    io.emit('admin:user_created', { id: userId, username, full_name, role, department, ultra_id: ultraId, ultra_pass: ultraPass });
  }

  return res.status(201).json({
    message: 'Tài khoản người dùng đã được cấp thành công',
    user: {
      id: userId,
      username,
      full_name,
      role,
      department,
      provisioned_password: password,
      ultra_id: ultraId,
      ultra_pass: ultraPass,
      is_active: 1,
    },
  });
}

export function listUsers(req: AuthenticatedRequest, res: Response) {
  const users = getAllUsers().map((u) => ({
    ...u,
    is_online: connectedUserSockets.has(u.id),
  }));
  return res.json({ users });
}

export function toggleUserStatus(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { is_active } = req.body;

  const user = getUserById(id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (user.role === 'SERVER_ADMIN') {
    return res.status(400).json({ error: 'Không thể vô hiệu hóa tài khoản SERVER_ADMIN gốc' });
  }

  const nextStatus = is_active !== undefined ? (is_active ? 1 : 0) : (user.is_active === 1 ? 0 : 1);
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(nextStatus, id);

  logActivity(
    req.user!,
    'USER_STATUS_TOGGLED',
    { targetUserId: id, username: user.username, nextStatus },
    req.ip,
    'MEDIUM'
  );

  return res.json({ message: 'Trạng thái tài khoản đã được cập nhật', is_active: nextStatus });
}

// 3. Centralized Audit Logs & SSH Logs
export function fetchAuditLogs(req: AuthenticatedRequest, res: Response) {
  const limit = parseInt(req.query.limit as string) || 100;
  const offset = parseInt(req.query.offset as string) || 0;
  const logs = getAuditLogs(limit, offset);
  return res.json({ logs });
}

export function fetchSshCommandLogs(req: AuthenticatedRequest, res: Response) {
  const limit = parseInt(req.query.limit as string) || 100;
  const offset = parseInt(req.query.offset as string) || 0;
  const logs = getSshCommandLogs(limit, offset);
  return res.json({ logs });
}

// 4. Change Password (Self)
export function changePassword(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Vui lòng cung cấp mật khẩu hiện tại và mật khẩu mới' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
  }

  const row = db.prepare('SELECT id, username, password_hash FROM users WHERE id = ?').get(req.user.id) as any;
  if (!row) return res.status(404).json({ error: 'User not found' });

  const isMatch = bcrypt.compareSync(current_password, row.password_hash);
  if (!isMatch) {
    logActivity(req.user, 'PASSWORD_CHANGE_FAILED', { reason: 'Incorrect current password' }, req.ip, 'MEDIUM');
    return res.status(401).json({ error: 'Mật khẩu hiện tại không chính xác' });
  }

  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(new_password, salt);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, row.id);

  logActivity(req.user, 'PASSWORD_CHANGED', { username: row.username }, req.ip, 'LOW');
  return res.json({ message: 'Đổi mật khẩu thành công!' });
}

// 5. Admin Reset User Password
export function resetUserPassword(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { new_password } = req.body;
  if (!new_password || new_password.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
  }

  const user = getUserById(id);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy người dùng' });

  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(new_password, salt);
  db.prepare('UPDATE users SET password_hash = ?, provisioned_password = ? WHERE id = ?').run(passwordHash, new_password, id);

  logActivity(req.user!, 'ADMIN_RESET_PASSWORD', { targetUserId: id, targetUsername: user.username }, req.ip, 'HIGH');

  const io = getIo();
  if (io) {
    io.emit('admin:user_updated', { id, username: user.username });
  }

  return res.json({ message: `Đã đặt lại mật khẩu thành công cho tài khoản '${user.username}'` });
}

// 6. Export Audit Logs to CSV
export function exportAuditLogs(req: AuthenticatedRequest, res: Response) {
  const logs = db.prepare(`
    SELECT id, created_at, actor_username, action_type, risk_level, ip_address, target_details
    FROM audit_logs
    ORDER BY created_at DESC
    LIMIT 2000
  `).all() as any[];

  let csv = 'ID,Thoi Gian,Nguoi Dung,Hanh Dong,Muc Do Rui Ro,Dia Chi IP,Chi Tiet\n';
  for (const log of logs) {
    const detailsClean = (log.target_details || '').replace(/"/g, '""');
    csv += `"${log.id}","${log.created_at}","${log.actor_username || 'System'}","${log.action_type}","${log.risk_level}","${log.ip_address || ''}","${detailsClean}"\n`;
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="audit_logs_${Date.now()}.csv"`);
  return res.send('\uFEFF' + csv);
}
