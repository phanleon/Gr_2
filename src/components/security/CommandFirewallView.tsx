import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Plus,
  Trash2,
  Power,
  Terminal,
  Play,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export const CommandFirewallView: React.FC = () => {
  const { user, token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [rules, setRules] = useState<any[]>([]);
  const [recentBlocked, setRecentBlocked] = useState<any[]>([]);
  const [stats, setStats] = useState({ totalRules: 0, activeRules: 0, totalBlockedHits: 0 });
  const [isLoading, setIsLoading] = useState(false);

  // Live Firewall Tester state
  const [testCmd, setTestCmd] = useState('Get-Process | Select-Object -First 5');
  const [testResult, setTestResult] = useState<any | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  // New Rule Modal / Form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [pattern, setPattern] = useState('');
  const [category, setCategory] = useState('SYSTEM_DESTRUCTION');
  const [severity, setSeverity] = useState<'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
  const [description, setDescription] = useState('');
  const [formMsg, setFormMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchRules = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/firewall/rules`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules || []);
        setRecentBlocked(data.stats?.recentBlockedEvents || []);
        setStats({
          totalRules: data.stats?.totalRules || 0,
          activeRules: data.stats?.activeRules || 0,
          totalBlockedHits: data.stats?.totalBlockedHits || 0,
        });
      }
    } catch (err) {
      console.error('[CommandFirewallView] Failed to fetch rules:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
    if (socket) {
      socket.on('ssh:critical_alert', () => fetchRules());
    }
    return () => {
      socket?.off('ssh:critical_alert');
    };
  }, [token, serverUrl, socket]);

  const handleTestCommand = async (cmdOverride?: string) => {
    const cmdToTest = cmdOverride !== undefined ? cmdOverride : testCmd;
    if (cmdOverride !== undefined) setTestCmd(cmdOverride);
    if (!cmdToTest.trim()) return;

    setIsTesting(true);
    try {
      const res = await fetch(`${serverUrl}/api/firewall/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ command: cmdToTest }),
      });
      if (res.ok) {
        const data = await res.json();
        setTestResult(data.evaluation);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsTesting(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    try {
      const res = await fetch(`${serverUrl}/api/firewall/rules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ruleName, pattern, category, severity, description }),
      });
      const data = await res.json();
      if (res.ok) {
        setFormMsg({ type: 'success', text: 'Rule created and activated!' });
        setRuleName('');
        setPattern('');
        setDescription('');
        fetchRules();
        setTimeout(() => {
          setShowAddForm(false);
          setFormMsg(null);
        }, 900);
      } else {
        setFormMsg({ type: 'error', text: data.error || 'Failed to create rule' });
      }
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  const handleToggleRule = async (ruleId: string, currentEnabled: number) => {
    try {
      await fetch(`${serverUrl}/api/firewall/rules/${ruleId}/toggle`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isEnabled: currentEnabled !== 1 }),
      });
      fetchRules();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!confirm('Delete this firewall policy rule?')) return;
    try {
      await fetch(`${serverUrl}/api/firewall/rules/${ruleId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchRules();
    } catch (err) {
      console.error(err);
    }
  };

  const severityBadge = (sev: string) => {
    if (sev === 'CRITICAL') return 'bg-rose-950/80 text-rose-300 border-rose-700/60';
    if (sev === 'HIGH') return 'bg-amber-950/80 text-amber-300 border-amber-700/60';
    return 'bg-sky-950/80 text-sky-300 border-sky-700/60';
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-950 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              Dynamic SSH Command Firewall Engine
            </h2>
            <p className="text-xs text-slate-400">
              Real-time AST / RegExp deep-packet inspection blocking destructive remote commands prior to OS kernel execution
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={fetchRules}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-300 flex items-center space-x-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {user?.role === 'SERVER_ADMIN' && (
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-4 py-2 bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-rose-950/40 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Policy Rule</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-xs text-slate-400">Total Policy Signatures</div>
          <div className="text-2xl font-extrabold text-slate-100 mt-1">{stats.totalRules}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-emerald-800/40">
          <div className="text-xs text-emerald-400">Active Enforced Rules</div>
          <div className="text-2xl font-extrabold text-emerald-300 mt-1">{stats.activeRules}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-rose-800/40">
          <div className="text-xs text-rose-400">Blocked Attack Payloads</div>
          <div className="text-2xl font-extrabold text-rose-300 mt-1">{stats.totalBlockedHits}</div>
        </div>
      </div>

      {/* Live Sandbox Tester */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-100">Live Firewall Sandbox Tester</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['rm -rf /var/log', 'powershell -enc JABjAGwAaQBlAG4AdAA=', 'mimikatz sekurlsa::logonpasswords', 'Get-Service'].map((sample) => (
              <button
                key={sample}
                onClick={() => handleTestCommand(sample)}
                className="px-2 py-1 text-[10px] font-mono bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg transition"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <div className="flex space-x-2">
          <input
            type="text"
            value={testCmd}
            onChange={(e) => setTestCmd(e.target.value)}
            placeholder="Enter a PowerShell or Bash command to simulate inspection..."
            className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
          />
          <button
            onClick={() => handleTestCommand()}
            disabled={isTesting}
            className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isTesting ? 'Inspecting...' : 'Simulate'}</span>
          </button>
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center space-x-2.5 ${
              testResult.blocked
                ? 'bg-rose-950/70 border-rose-700 text-rose-200'
                : 'bg-emerald-950/70 border-emerald-700 text-emerald-200'
            }`}
          >
            {testResult.blocked ? (
              <>
                <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong>BLOCKED ({testResult.severity}):</strong> Triggered rule{' '}
                  <span className="font-mono underline">{testResult.ruleName}</span> on token{' '}
                  <code className="px-1.5 py-0.5 bg-black/40 rounded">{testResult.matchedToken}</code>
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong>ALLOWED:</strong> Command passed heuristic inspection cleanly.
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Add Rule Form */}
      {showAddForm && (
        <form onSubmit={handleCreateRule} className="p-5 rounded-2xl bg-slate-900 border border-purple-700/40 space-y-4">
          <h3 className="text-sm font-bold text-slate-100">Create Custom Firewall Rule</h3>
          {formMsg && (
            <div className={`p-2.5 rounded-xl text-xs ${formMsg.type === 'success' ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'}`}>
              {formMsg.text}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="Rule Name (e.g., Block Curl Pipe Bash)"
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
            />
            <input
              required
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="RegExp Pattern (e.g., curl.*\\|\\s*sh)"
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-amber-300"
            />
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as any)}
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
            >
              <option value="CRITICAL">CRITICAL (Instant Drop & Red Alert)</option>
              <option value="HIGH">HIGH (Drop & Log High Risk)</option>
              <option value="MEDIUM">MEDIUM (Drop & Warn)</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category (e.g., REMOTE_CODE_EXEC)"
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
            />
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description..."
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
            />
          </div>
          <div className="flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold"
            >
              Save & Enforce
            </button>
          </div>
        </form>
      )}

      {/* Active Rules List */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Active Detection Signatures
          </span>
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="divide-y divide-slate-800">
          {rules.map((r) => (
            <div key={r.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-800/40 transition">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center space-x-2">
                  <span className={`px-2 py-0.5 text-[10px] font-bold border rounded-md ${severityBadge(r.severity)}`}>
                    {r.severity}
                  </span>
                  <span className="text-xs font-bold text-slate-100">{r.rule_name}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                    {r.category}
                  </span>
                  {r.hit_count > 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-rose-950 text-rose-300 font-bold">
                      {r.hit_count} hits
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-amber-300/90 truncate">{r.pattern}</div>
                {r.description && <div className="text-[11px] text-slate-400">{r.description}</div>}
              </div>

              {user?.role === 'SERVER_ADMIN' && (
                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    onClick={() => handleToggleRule(r.id, r.is_enabled)}
                    className={`p-2 rounded-xl border transition ${
                      r.is_enabled === 1
                        ? 'bg-emerald-950/70 border-emerald-700 text-emerald-400 hover:bg-emerald-900/60'
                        : 'bg-slate-800 border-slate-700 text-slate-500 hover:text-slate-300'
                    }`}
                    title={r.is_enabled === 1 ? 'Disable rule' : 'Enable rule'}
                  >
                    <Power className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteRule(r.id)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950 border border-slate-700 hover:border-rose-700 text-slate-400 hover:text-rose-400 transition"
                    title="Delete rule"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Blocked Interceptions */}
      {recentBlocked.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-rose-900/40 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-800 flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-rose-300">
              Recent Intercepted SSH Threats
            </span>
          </div>
          <div className="divide-y divide-slate-800 max-h-60 overflow-y-auto">
            {recentBlocked.map((ev) => (
              <div key={ev.id} className="px-5 py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono text-rose-300 truncate">{ev.command_text}</span>
                <span className="text-[11px] text-slate-400 shrink-0 ml-4">{ev.executed_at}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
