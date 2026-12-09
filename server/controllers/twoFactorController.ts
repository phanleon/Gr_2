import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, generateToken } from '../middleware/authMiddleware';
import {
  getUserById,
  getUserWithPassword,
  setUser2FaSecret,
  enableUser2Fa,
  disableUser2Fa,
  getUser2FaData,
  consumeRecoveryCode,
} from '../db/database';
import {
  generateBase32Secret,
  generateRecoveryCodes,
  verifyTotp,
} from '../utils/totp';
import { logActivity } from '../middleware/auditLogger';

export async function get2FaStatus(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const data = getUser2FaData(user.id);
    res.json({
      success: true,
      enabled: data?.two_factor_enabled === 1,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function setup2Fa(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const secret = generateBase32Secret(20);
    const recoveryCodes = generateRecoveryCodes(8);

    // Save pending secret
    setUser2FaSecret(user.id, secret, recoveryCodes);

    const otpauthUrl = `otpauth://totp/SecureWorkspace:${encodeURIComponent(user.username)}?secret=${secret}&issuer=SecureWorkspace`;

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      '2FA_SETUP_INITIATED',
      { username: user.username }
    );

    res.json({
      success: true,
      secret,
      otpauthUrl,
      recoveryCodes,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function verifyAndEnable2Fa(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({ error: 'Mã xác thực 6 số là bắt buộc' });
    }

    const data = getUser2FaData(user.id);
    if (!data || !data.two_factor_secret) {
      return res.status(400).json({ error: 'Chưa khởi tạo cấu hình 2FA' });
    }

    const isValid = verifyTotp(data.two_factor_secret, String(code));
    if (!isValid) {
      return res.status(400).json({ error: 'Mã xác thực 6 số không chính xác hoặc đã hết hạn' });
    }

    enableUser2Fa(user.id);

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      '2FA_ENABLED',
      { username: user.username }
    );

    res.json({
      success: true,
      message: 'Đã kích hoạt xác thực 2 bước (2FA) thành công!',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function disable2Fa(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu tài khoản để xác nhận tắt 2FA' });
    }

    const fullUser = getUserWithPassword(user.id);
    if (!fullUser || !bcrypt.compareSync(password, fullUser.password_hash)) {
      return res.status(401).json({ error: 'Mật khẩu không chính xác' });
    }

    disableUser2Fa(user.id);

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      '2FA_DISABLED',
      { username: user.username }
    );

    res.json({
      success: true,
      message: 'Đã hủy kích hoạt xác thực 2 bước',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function authenticate2Fa(req: Request, res: Response) {
  try {
    const { tempToken, code } = req.body;
    if (!tempToken || !code) {
      return res.status(400).json({ error: 'Mã tạm thời và mã xác thực 2FA là bắt buộc' });
    }

    let decoded: any;
    try {
      decoded = jwt.verify(tempToken, JWT_SECRET);
    } catch (e) {
      return res.status(401).json({ error: 'Phiên xác thực 2FA đã hết hạn, vui lòng đăng nhập lại' });
    }

    if (!decoded.is2FaTemp || !decoded.id) {
      return res.status(401).json({ error: 'Mã xác thực không hợp lệ' });
    }

    const user = getUserById(decoded.id);
    if (!user || user.is_active === 0) {
      return res.status(403).json({ error: 'Tài khoản không hợp lệ hoặc đã bị khóa' });
    }

    const requestedEdition = (req.headers['x-app-edition'] as string || '').toUpperCase();
    if (requestedEdition === 'SERVER' && user.role !== 'SERVER_ADMIN') {
      return res.status(403).json({
        error: 'BẢN MÁY CHỦ (SERVER EDITION) chỉ cho phép tài khoản Quản trị viên (SERVER_ADMIN) đăng nhập. Vui lòng sử dụng Bản Client (Client Edition) để đăng nhập.'
      });
    }
    if (requestedEdition === 'CLIENT' && user.role === 'SERVER_ADMIN') {
      return res.status(403).json({
        error: 'BẢN CLIENT chỉ dành riêng cho Trưởng phòng và Nhân viên làm việc. Tài khoản Quản trị viên (admin) vui lòng đăng nhập trên Bản Máy Chủ (Server Edition).'
      });
    }

    const twoFaData = getUser2FaData(user.id);
    if (!twoFaData || twoFaData.two_factor_enabled !== 1) {
      // If 2FA is not enabled, directly issue token
      const token = generateToken(user);
      return res.json({ token, user });
    }

    const cleanCode = String(code).trim();
    let isSuccess = false;

    // Check TOTP 6-digit code
    if (cleanCode.length === 6 && /^\d+$/.test(cleanCode)) {
      isSuccess = verifyTotp(twoFaData.two_factor_secret, cleanCode);
    }

    // If failed, check if it's a backup recovery code (format XXX-XXX or 8 chars)
    if (!isSuccess && cleanCode.includes('-')) {
      isSuccess = consumeRecoveryCode(user.id, cleanCode);
    }

    if (!isSuccess) {
      logActivity(
        { id: user.id, username: user.username, role: user.role },
        '2FA_VERIFY_FAILED',
        { codeEntered: cleanCode.slice(0, 3) + '***' },
        req.ip,
        'MEDIUM'
      );
      return res.status(401).json({ error: 'Mã xác thực 2FA hoặc mã khôi phục không chính xác' });
    }

    const token = generateToken(user);
    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'LOGIN_SUCCESS_2FA',
      { role: user.role },
      req.ip,
      'LOW'
    );

    res.json({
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
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
