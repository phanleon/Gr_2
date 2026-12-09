import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authMiddleware';
import { addAuditLog } from '../db/database';

export function auditLoggerMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  // Capture request start
  const start = Date.now();
  const originalJson = res.json;

  // Intercept response to check status
  res.json = function (body: any) {
    res.json = originalJson;
    const duration = Date.now() - start;

    // Log significant actions or failures
    if (req.method !== 'GET' || res.statusCode >= 400) {
      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
      const actorId = req.user ? req.user.id : null;
      const actorUsername = req.user ? req.user.username : 'ANONYMOUS';
      const actorRole = req.user ? req.user.role : 'UNKNOWN';

      let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
      if (res.statusCode === 401 || res.statusCode === 403) {
        riskLevel = 'MEDIUM';
      } else if (res.statusCode >= 500) {
        riskLevel = 'HIGH';
      }

      const targetDetails = JSON.stringify({
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: duration,
        bodyPreview: req.body ? sanitizeLogPayload(req.body) : undefined,
      });

      try {
        addAuditLog(
          actorId,
          actorUsername,
          actorRole,
          `HTTP_${req.method}_${res.statusCode}`,
          targetDetails,
          ip,
          riskLevel
        );
      } catch (err) {
        console.error('[AuditLogger] Failed to write audit log:', err);
      }
    }

    return originalJson.call(this, body);
  };

  next();
}

function sanitizeLogPayload(body: any): any {
  if (typeof body !== 'object' || body === null) return body;
  const clone = { ...body };
  if ('password' in clone) clone.password = '***REDACTED***';
  if ('room_password' in clone) clone.room_password = '***REDACTED***';
  if ('token' in clone) clone.token = '***REDACTED***';
  return clone;
}

export function logActivity(
  actor: { id: string; username: string; role: string } | null,
  actionType: string,
  details: Record<string, any>,
  ip: string = '127.0.0.1',
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW'
) {
  try {
    addAuditLog(
      actor ? actor.id : null,
      actor ? actor.username : 'SYSTEM',
      actor ? actor.role : 'SYSTEM',
      actionType,
      JSON.stringify(details),
      ip,
      riskLevel
    );
  } catch (err) {
    console.error('[AuditLogger] Failed to write direct audit log:', err);
  }
}

