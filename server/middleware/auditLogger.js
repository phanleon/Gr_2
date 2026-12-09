"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditLoggerMiddleware = auditLoggerMiddleware;
exports.logActivity = logActivity;
const database_1 = require("../db/database");
function auditLoggerMiddleware(req, res, next) {
    // Capture request start
    const start = Date.now();
    const originalJson = res.json;
    // Intercept response to check status
    res.json = function (body) {
        res.json = originalJson;
        const duration = Date.now() - start;
        // Log significant actions or failures
        if (req.method !== 'GET' || res.statusCode >= 400) {
            const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
            const actorId = req.user ? req.user.id : null;
            const actorUsername = req.user ? req.user.username : 'ANONYMOUS';
            const actorRole = req.user ? req.user.role : 'UNKNOWN';
            let riskLevel = 'LOW';
            if (res.statusCode === 401 || res.statusCode === 403) {
                riskLevel = 'MEDIUM';
            }
            else if (res.statusCode >= 500) {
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
                (0, database_1.addAuditLog)(actorId, actorUsername, actorRole, `HTTP_${req.method}_${res.statusCode}`, targetDetails, ip, riskLevel);
            }
            catch (err) {
                console.error('[AuditLogger] Failed to write audit log:', err);
            }
        }
        return originalJson.call(this, body);
    };
    next();
}
function sanitizeLogPayload(body) {
    if (typeof body !== 'object' || body === null)
        return body;
    const clone = { ...body };
    if ('password' in clone)
        clone.password = '***REDACTED***';
    if ('room_password' in clone)
        clone.room_password = '***REDACTED***';
    if ('token' in clone)
        clone.token = '***REDACTED***';
    return clone;
}
function logActivity(actor, actionType, details, ip = '127.0.0.1', riskLevel = 'LOW') {
    try {
        (0, database_1.addAuditLog)(actor ? actor.id : null, actor ? actor.username : 'SYSTEM', actor ? actor.role : 'SYSTEM', actionType, JSON.stringify(details), ip, riskLevel);
    }
    catch (err) {
        console.error('[AuditLogger] Failed to write direct audit log:', err);
    }
}
