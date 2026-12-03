import { Request, Response } from 'express';
import {
  getDeviceSessions,
  revokeDeviceSession,
  getIpAccessRules,
  upsertIpAccessRule,
  deleteIpAccessRule,
} from '../db/database';
import { connectedUserSockets, getIo } from '../sockets/chatSocket';
import { logActivity } from '../middleware/auditLogger';

export async function listActiveSessions(req: Request, res: Response) {
  try {
    const sessions = getDeviceSessions(100);
    const enriched = sessions.map((s) => ({
      ...s,
      is_online: connectedUserSockets.has(s.user_id) && (connectedUserSockets.get(s.user_id)?.size || 0) > 0,
      active_sockets: connectedUserSockets.get(s.user_id)?.size || 0,
    }));

    const ipRules = getIpAccessRules();

    res.json({
      success: true,
      sessions: enriched,
      ipRules,
      summary: {
        totalSessions: enriched.length,
        onlineUsers: connectedUserSockets.size,
        revokedSessions: enriched.filter((s) => s.is_revoked === 1).length,
        blockedIps: ipRules.filter((r) => r.action === 'BLOCK').length,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function killDeviceSession(req: Request, res: Response) {
  try {
    const actor = (req as any).user;
    if (actor?.role !== 'SERVER_ADMIN') {
      return res.status(403).json({ error: 'Only SERVER_ADMIN can forcibly revoke device sessions' });
    }

    const { id } = req.params;
    const { targetUserId } = req.body;

    revokeDeviceSession(id);

    // Immediately terminate all active sockets for the compromised user
    let disconnectedCount = 0;
    if (targetUserId && connectedUserSockets.has(targetUserId)) {
      const sockets = connectedUserSockets.get(targetUserId)!;
      for (const sock of sockets) {
        sock.emit('security:session_revoked', {
          reason: 'Your session was terminated by Zero-Trust Security Administrator.',
          timestamp: new Date().toISOString(),
        });
        sock.disconnect(true);
        disconnectedCount++;
      }
      connectedUserSockets.delete(targetUserId);
    }

    const io = getIo();
    if (io) {
      io.emit('security:sessions_updated', { revokedSessionId: id, targetUserId });
    }

    logActivity(
      { id: actor.id, username: actor.username, role: actor.role },
      'SESSION_FORCE_REVOKED',
      { sessionId: id, targetUserId, disconnectedSockets: disconnectedCount },
      req.ip,
      'HIGH'
    );

    res.json({
      success: true,
      message: `Session revoked. Terminated ${disconnectedCount} live socket connection(s).`,
      disconnectedCount,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function saveIpAccessRule(req: Request, res: Response) {
  try {
    const actor = (req as any).user;
    if (actor?.role !== 'SERVER_ADMIN') {
      return res.status(403).json({ error: 'Only SERVER_ADMIN can manage IP Quarantine rules' });
    }

    const { ipOrCidr, action = 'BLOCK', reason = '' } = req.body;
    if (!ipOrCidr?.trim()) {
      return res.status(400).json({ error: 'ipOrCidr is required' });
    }

    const cleanIp = ipOrCidr.trim();
    const validAction: 'ALLOW' | 'BLOCK' = action === 'ALLOW' ? 'ALLOW' : 'BLOCK';
    const id = `ip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    upsertIpAccessRule({
      id,
      ipOrCidr: cleanIp,
      action: validAction,
      reason: reason.trim() || (validAction === 'BLOCK' ? 'Quarantined by Administrator' : 'Trusted Corporate Endpoint'),
      createdBy: actor.id,
    });

    logActivity(
      { id: actor.id, username: actor.username, role: actor.role },
      `IP_RULE_${validAction}`,
      { ipOrCidr: cleanIp, reason },
      req.ip,
      validAction === 'BLOCK' ? 'HIGH' : 'LOW'
    );

    res.status(201).json({
      success: true,
      message: `IP rule (${validAction}) applied for ${cleanIp}`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function removeIpAccessRule(req: Request, res: Response) {
  try {
    const actor = (req as any).user;
    if (actor?.role !== 'SERVER_ADMIN') {
      return res.status(403).json({ error: 'Only SERVER_ADMIN can remove IP Quarantine rules' });
    }

    const { id } = req.params;
    deleteIpAccessRule(id);

    logActivity(
      { id: actor.id, username: actor.username, role: actor.role },
      'IP_RULE_DELETED',
      { id },
      req.ip,
      'MEDIUM'
    );

    res.json({ success: true, message: 'IP access rule removed' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
