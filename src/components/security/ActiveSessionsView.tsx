import React, { useState, useEffect } from 'react';
import {
  MonitorSmartphone,
  ShieldBan,
  ShieldCheck,
  Wifi,
  WifiOff,
  PowerOff,
  Trash2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export const ActiveSessionsView: React.FC = () => {
  const { user, token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [sessions, setSessions] = useState<any[]>([]);
  const [ipRules, setIpRules] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalSessions: 0,
    onlineUsers: 0,
    revokedSessions: 0,
    blockedIps: 0,
  });
  const [isLoading, setIsLoading] = useState(false);

  // Add IP rule form
  const [ipInput, setIpInput] = useState('');
  const [ipAction, setIpAction] = useState<'BLOCK' | 'ALLOW'>('BLOCK');
  const [ipReason, setIpReason] = useState('');

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/security/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
        setIpRules(data.ipRules || []);
        setSummary(data.summary || summary);
      }
    } catch (err) {
      console.error('[ActiveSessionsView] Failed to fetch sessions:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    if (socket) {
      socket.on('presence:update', () => fetchData());
      socket.on('security:sessions_updated', () => fetchData());
    }
    return () => {
      socket?.off('presence:update');
      socket?.off('security:sessions_updated');
    };
  }, [token, serverUrl, socket]);

  const handleKillSession = async (sessionId: string, targetUserId: string, username: string) => {
    if (!confirm(`Force-disconnect and revoke active Zero-Trust session for '${username}'?`)) return;
    try {
      const res = await fetch(`${serverUrl}/api/security/sessions/${sessionId}/revoke`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetUserId }),
      });
      if (res.ok) {
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddIpRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipInput.trim()) return;
    try {
      const res = await fetch(`${serverUrl}/api/security/ip-rules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ipOrCidr: ipInput.trim(),
          action: ipAction,
          reason: ipReason.trim(),
        }),
      });
      if (res.ok) {
        setIpInput('');
        setIpReason('');
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteIpRule = async (ruleId: string) => {
    try {
      await fetch(`${serverUrl}/api/security/ip-rules/${ruleId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-950 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
            <MonitorSmartphone className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              Zero-Trust Device Sessions & IP Quarantine
            </h2>
            <p className="text-xs text-slate-400">
              Monitor live workstation telemetry, execute 1-click session kill-switches, and quarantine untrusted IPs
            </p>
          </div>
        </div>

        <button
          onClick={fetchData}
          className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-300 flex items-center space-x-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="text-xs text-slate-400">Registered Endpoints</div>
          <div className="text-2xl font-extrabold text-slate-100 mt-1">{summary.totalSessions}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-emerald-800/40">
          <div className="text-xs text-emerald-400">Live Online Users</div>
          <div className="text-2xl font-extrabold text-emerald-300 mt-1">{summary.onlineUsers}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-amber-800/40">
          <div className="text-xs text-amber-400">Revoked Sessions</div>
          <div className="text-2xl font-extrabold text-amber-300 mt-1">{summary.revokedSessions}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900 border border-rose-800/40">
          <div className="text-xs text-rose-400">Quarantined IPs</div>
          <div className="text-2xl font-extrabold text-rose-300 mt-1">{summary.blockedIps}</div>
        </div>
      </div>

      {/* Device Sessions Table */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-300">
          Connected Endpoint Telemetry
        </div>
        <div className="divide-y divide-slate-800">
          {sessions.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">
              No active device telemetry recorded yet. Sessions appear automatically upon socket handshake.
            </div>
          )}
          {sessions.map((s) => (
            <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-800/40 transition">
              <div className="flex items-center space-x-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                    s.is_revoked === 1
                      ? 'bg-rose-950/60 border-rose-700 text-rose-400'
                      : s.is_online
                      ? 'bg-emerald-950/60 border-emerald-700 text-emerald-400'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {s.is_online ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-slate-100">{s.full_name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                      @{s.username}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 font-semibold">
                      {s.role}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                    {s.device_name} • IP: {s.ip_address || '127.0.0.1'} • Trust: {s.trust_score}%
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {s.is_revoked === 1 ? (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-950 text-rose-300 border border-rose-800 text-[10px] font-bold">
                    REVOKED
                  </span>
                ) : (
                  user?.role === 'SERVER_ADMIN' &&
                  s.user_id !== user.id && (
                    <button
                      onClick={() => handleKillSession(s.id, s.user_id, s.username)}
                      className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600 border border-rose-600/50 text-rose-300 hover:text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition"
                    >
                      <PowerOff className="w-3.5 h-3.5" />
                      <span>Force Kill</span>
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* IP Quarantine Access Rules */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div className="flex items-center space-x-2">
          <ShieldBan className="w-4 h-4 text-rose-400" />
          <h3 className="text-sm font-bold text-slate-100">Zero-Trust IP Quarantine List</h3>
        </div>

        {user?.role === 'SERVER_ADMIN' && (
          <form onSubmit={handleAddIpRule} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              required
              value={ipInput}
              onChange={(e) => setIpInput(e.target.value)}
              placeholder="IP Address (e.g. 203.0.113.45)"
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-slate-100"
            />
            <select
              value={ipAction}
              onChange={(e) => setIpAction(e.target.value as 'BLOCK' | 'ALLOW')}
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
            >
              <option value="BLOCK">BLOCK (Quarantine IP)</option>
              <option value="ALLOW">ALLOW (Trusted Endpoint)</option>
            </select>
            <input
              value={ipReason}
              onChange={(e) => setIpReason(e.target.value)}
              placeholder="Reason / Incident Ticket..."
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Apply IP Policy</span>
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-800">
          {ipRules.map((rule) => (
            <div key={rule.id} className="py-2.5 flex items-center justify-between text-xs">
              <div className="flex items-center space-x-2.5">
                {rule.action === 'BLOCK' ? (
                  <ShieldBan className="w-4 h-4 text-rose-400" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                )}
                <span className="font-mono font-bold text-slate-100">{rule.ip_or_cidr}</span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                    rule.action === 'BLOCK' ? 'bg-rose-950 text-rose-300' : 'bg-emerald-950 text-emerald-300'
                  }`}
                >
                  {rule.action}
                </span>
                <span className="text-slate-400">{rule.reason}</span>
              </div>
              {user?.role === 'SERVER_ADMIN' && (
                <button
                  onClick={() => handleDeleteIpRule(rule.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-400 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
