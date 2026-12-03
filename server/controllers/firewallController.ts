import { Request, Response } from 'express';
import {
  getFirewallRules,
  getActiveFirewallRules,
  insertFirewallRule,
  toggleFirewallRule,
  deleteFirewallRule,
  getSshCommandLogs,
} from '../db/database';
import { logActivity } from '../middleware/auditLogger';

const FALLBACK_DANGEROUS_REGEX =
  /(rm\s+-rf|format\s+[a-z]:|del\s+\/[fsq]|Remove-Item.*-Force|reg\s+delete|mkfs|dd\s+if=)/i;

export interface FirewallEvaluationResult {
  blocked: boolean;
  ruleId?: string;
  ruleName?: string;
  category?: string;
  severity?: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  matchedToken?: string;
}

/**
 * Evaluates a shell command against all enabled dynamic firewall rules in SQLite.
 * Falls back to the core baseline regex if the database is unreachable or unseeded.
 */
export function evaluateCommandAgainstFirewall(command: string): FirewallEvaluationResult {
  const trimmed = (command || '').trim();
  if (!trimmed) return { blocked: false };

  try {
    const activeRules = getActiveFirewallRules();
    for (const rule of activeRules) {
      try {
        const regex = new RegExp(rule.pattern, 'i');
        const match = trimmed.match(regex);
        if (match) {
          return {
            blocked: true,
            ruleId: rule.id,
            ruleName: rule.rule_name,
            category: rule.category,
            severity: rule.severity,
            matchedToken: match[0],
          };
        }
      } catch {
        // Ignore malformed custom regex rules so other rules keep enforcing
      }
    }
  } catch {
    // Graceful fallback if DB fails
  }

  const fallbackMatch = trimmed.match(FALLBACK_DANGEROUS_REGEX);
  if (fallbackMatch) {
    return {
      blocked: true,
      ruleId: 'fw_baseline_fallback',
      ruleName: 'Baseline System Destruction Guard',
      category: 'SYSTEM_DESTRUCTION',
      severity: 'CRITICAL',
      matchedToken: fallbackMatch[0],
    };
  }

  return { blocked: false };
}

export async function listFirewallRules(req: Request, res: Response) {
  try {
    const rules = getFirewallRules();
    const recentLogs = getSshCommandLogs(100);
    const blockedEvents = recentLogs.filter((l) => l.was_blocked === 1);

    res.json({
      success: true,
      rules,
      stats: {
        totalRules: rules.length,
        activeRules: rules.filter((r) => r.is_enabled === 1).length,
        totalBlockedHits: rules.reduce((sum, r) => sum + (r.hit_count || 0), 0),
        recentBlockedEvents: blockedEvents.slice(0, 20),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function createFirewallRule(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (user?.role !== 'SERVER_ADMIN') {
      return res.status(403).json({ error: 'Only SERVER_ADMIN can manage Command Firewall rules' });
    }

    const { ruleName, pattern, category = 'CUSTOM_POLICY', severity = 'HIGH', description = '' } = req.body;
    if (!ruleName?.trim() || !pattern?.trim()) {
      return res.status(400).json({ error: 'ruleName and pattern are required' });
    }

    // Validate RegExp syntax before persisting
    try {
      new RegExp(pattern.trim(), 'i');
    } catch (regexErr: any) {
      return res.status(400).json({ error: `Invalid Regular Expression pattern: ${regexErr.message}` });
    }

    const validSeverity = ['MEDIUM', 'HIGH', 'CRITICAL'].includes(severity) ? severity : 'HIGH';
    const id = `fw_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    insertFirewallRule({
      id,
      ruleName: ruleName.trim(),
      pattern: pattern.trim(),
      category: category.trim(),
      severity: validSeverity,
      description: description.trim(),
      createdBy: user.id,
    });

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'FIREWALL_RULE_CREATED',
      { id, ruleName, severity: validSeverity },
      req.ip,
      'MEDIUM'
    );

    res.status(201).json({
      success: true,
      id,
      message: 'Firewall rule created and enforced immediately',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function setFirewallRuleState(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (user?.role !== 'SERVER_ADMIN') {
      return res.status(403).json({ error: 'Only SERVER_ADMIN can toggle Command Firewall rules' });
    }

    const { id } = req.params;
    const { isEnabled } = req.body;

    toggleFirewallRule(id, Boolean(isEnabled));
    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'FIREWALL_RULE_TOGGLED',
      { id, isEnabled: Boolean(isEnabled) },
      req.ip,
      'MEDIUM'
    );

    res.json({ success: true, id, isEnabled: Boolean(isEnabled) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function removeFirewallRule(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    if (user?.role !== 'SERVER_ADMIN') {
      return res.status(403).json({ error: 'Only SERVER_ADMIN can delete Command Firewall rules' });
    }

    const { id } = req.params;
    deleteFirewallRule(id);

    logActivity(
      { id: user.id, username: user.username, role: user.role },
      'FIREWALL_RULE_DELETED',
      { id },
      req.ip,
      'HIGH'
    );

    res.json({ success: true, message: 'Firewall rule deleted' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export async function testFirewallCommand(req: Request, res: Response) {
  try {
    const { command } = req.body;
    if (!command || typeof command !== 'string') {
      return res.status(400).json({ error: 'command string is required' });
    }
    const result = evaluateCommandAgainstFirewall(command);
    res.json({
      success: true,
      command,
      evaluation: result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
