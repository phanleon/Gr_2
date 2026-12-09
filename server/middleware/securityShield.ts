import { Request, Response, NextFunction } from 'express';
import { addAuditLog } from '../db/database';

interface IpRecord {
  failedAttempts: number;
  lastFailedAt: number;
  jailedUntil: number | null;
  requestCount: number;
  windowStart: number;
}

const ipRegistry = new Map<string, IpRecord>();

// Maximum failed login attempts before jailing
const MAX_FAILED_ATTEMPTS = 5;
// Jailed lockout duration: 15 minutes
const JAIL_DURATION_MS = 15 * 60 * 1000;
// Failed attempts tracking window: 5 minutes
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;

// Rate limit: 100 requests per 1-minute window per IP on auth routes
const AUTH_RATE_LIMIT = 100;
const AUTH_WINDOW_MS = 60 * 1000;

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded)) {
    return forwarded[0].trim();
  }
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string') {
    return cfIp.trim();
  }
  return req.socket.remoteAddress || req.ip || '127.0.0.1';
}

/**
 * Middleware that checks if the incoming IP is jailed due to suspicious/brute-force activity
 */
export function ipShieldMiddleware(req: Request, res: Response, next: NextFunction) {
  const ip = getClientIp(req);
  const now = Date.now();
  let record = ipRegistry.get(ip);

  if (record) {
    // Check if IP is currently jailed
    if (record.jailedUntil && record.jailedUntil > now) {
      const remainingSeconds = Math.ceil((record.jailedUntil - now) / 1000);
      return res.status(429).json({
        error: `Phát hiện nguy cơ tấn công dò mật khẩu (Brute-force). Địa chỉ IP của bạn tạm thời bị khóa trong ${remainingSeconds} giây nữa.`,
        code: 'IP_JAILED',
        remainingSeconds,
      });
    }

    // Reset jail status if time expired
    if (record.jailedUntil && record.jailedUntil <= now) {
      record.jailedUntil = null;
      record.failedAttempts = 0;
    }

    // Rate limiter for Auth endpoints
    if (req.path.startsWith('/api/auth/')) {
      if (now - record.windowStart > AUTH_WINDOW_MS) {
        record.windowStart = now;
        record.requestCount = 1;
      } else {
        record.requestCount++;
        if (record.requestCount > AUTH_RATE_LIMIT) {
          return res.status(429).json({
            error: 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau 1 phút.',
            code: 'RATE_LIMITED',
          });
        }
      }
    }
  }

  next();
}

/**
 * Record a failed login attempt for an IP
 */
export function recordFailedLogin(ip: string, username?: string): { isJailed: boolean; remainingAttempts: number } {
  const now = Date.now();
  let record = ipRegistry.get(ip);

  if (!record) {
    record = {
      failedAttempts: 1,
      lastFailedAt: now,
      jailedUntil: null,
      requestCount: 1,
      windowStart: now,
    };
    ipRegistry.set(ip, record);
    return { isJailed: false, remainingAttempts: MAX_FAILED_ATTEMPTS - 1 };
  }

  // Reset window if last failure was long ago
  if (now - record.lastFailedAt > ATTEMPT_WINDOW_MS) {
    record.failedAttempts = 1;
  } else {
    record.failedAttempts++;
  }
  record.lastFailedAt = now;

  // Check if threshold reached
  if (record.failedAttempts >= MAX_FAILED_ATTEMPTS) {
    record.jailedUntil = now + JAIL_DURATION_MS;

    try {
      addAuditLog(
        null,
        username || 'ANONYMOUS',
        'CLIENT',
        'SECURITY_IP_JAILED',
        JSON.stringify({
          ip,
          failedAttempts: record.failedAttempts,
          jailedDurationMinutes: 15,
          reason: 'Excessive failed login attempts - Brute Force Protection Triggered',
        }),
        ip,
        'CRITICAL'
      );
    } catch (e) {}

    console.warn(`[SecurityShield] CRITICAL: IP ${ip} has been jailed for 15 minutes due to ${record.failedAttempts} failed login attempts.`);
    return { isJailed: true, remainingAttempts: 0 };
  }

  return { isJailed: false, remainingAttempts: MAX_FAILED_ATTEMPTS - record.failedAttempts };
}

/**
 * Clear failed attempts for an IP upon successful login
 */
export function recordSuccessfulLogin(ip: string) {
  const record = ipRegistry.get(ip);
  if (record) {
    record.failedAttempts = 0;
    record.jailedUntil = null;
  }
}

