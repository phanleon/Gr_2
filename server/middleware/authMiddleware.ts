import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getUserById } from '../db/database';

export const JWT_SECRET = process.env.JWT_SECRET || 'zero-trust-secret-key-2026-production';

export interface AuthUser {
  id: string;
  username: string;
  role: 'SERVER_ADMIN' | 'ROOM_OWNER' | 'CLIENT';
  department: string | null;
  full_name: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function generateToken(user: { id: string; username: string; role: string; department: string | null; full_name: string }): string {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      department: user.department,
      full_name: user.full_name,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : (req.query.token as string);

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded: any) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired access token' });
    }

    const user = getUserById(decoded.id);
    if (!user || user.is_active === 0) {
      return res.status(403).json({ error: 'User account is deactivated or no longer exists' });
    }

    req.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      department: user.department,
      full_name: user.full_name,
    };

    next();
  });
}

export function requireRole(...allowedRoles: Array<'SERVER_ADMIN' | 'ROOM_OWNER' | 'CLIENT'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthenticated' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Permission denied: Required role (${allowedRoles.join(', ')}), but current role is ${req.user.role}`,
      });
    }

    next();
  };
}

