import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Terminal,
  Activity,
  Sparkles,
  RefreshCw,
  AlertOctagon,
  CheckCircle,
  FileText,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export const LiveAuditMonitor: React.FC = () => {
  const { token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [activeTab, setActiveTab] = useState<'audit' | 'ssh'>('audit');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [sshLogs, setSshLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // AI Security Analysis
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<any | null>(null);

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const [auditRes, sshRes] = await Promise.all([
        fetch(`${serverUrl}/api/admin/audit-logs?limit=50`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${serverUrl}/api/admin/ssh-logs?limit=50`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (auditRes.ok) {
        const a = await auditRes.json();
        setAuditLogs(a.logs || []);
      }
      if (sshRes.ok) {
        const s = await sshRes.json();
        setSshLogs(s.logs || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();

    if (socket) {
      socket.on('ssh:critical_alert', (alert: any) => {
        fetchLogs();
      });
    }

    return () => {
      socket?.off('ssh:critical_alert');
    };
  }, [token, serverUrl, socket]);

  const handleRunAiSecurityScan = async () => {
    setIsScanning(true);
    try {
      const res = await fetch(`${serverUrl}/api/ai/analyze-security-logs`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setScanResult(data);
      } else {
        alert(data?.error || 'Không thể chạy Quét bảo mật AI (kiểm tra quyền tài khoản).');
      }
    } catch (err: any) {
      console.error(err);
      alert(err?.message || 'Lỗi kết nối máy chủ khi Quét bảo mật AI.');
    } finally {
      setIsScanning(false);
    }
  };

  const getRiskBadge = (level: string) => {
    switch (level) {
      case 'CRITICAL':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-950 text-rose-400 border border-rose-800">CRITICAL</span>;
      case 'HIGH':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-950 text-orange-400 border border-orange-800">HIGH</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-yellow-950 text-yellow-400 border border-yellow-800">MEDIUM</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-950 text-emerald-400 border border-emerald-800">LOW</span>;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-slate-900 text-slate-100 scroll-touch">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-700">
        <div>
          <h1 className="text-lg md:text-2xl font-bold flex items-center space-x-2 text-slate-100">
            <Activity className="w-6 h-6 text-sky-400 shrink-0" />
            <span>Live Audit & AI Security</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Nhật ký kiểm toán bất biến & Giám sát câu lệnh Zero-Trust SSH thời gian thực
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleRunAiSecurityScan}
            disabled={isScanning}
            className="min-h-[44px] px-3.5 py-2 bg-sky-500 hover:bg-sky-400 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md shadow-sky-900/30 transition flex-1 sm:flex-none justify-center"
          >
            {isScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>Quét bảo mật AI</span>
          </button>

          <button
            onClick={fetchLogs}
            disabled={isLoading}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl transition"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* AI Security Scan Results Banner */}
      {scanResult && (
        <div className="p-5 bg-gradient-to-r from-slate-900 to-purple-950/40 border border-purple-800/60 rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-purple-400" />
              <h2 className="text-sm font-bold text-purple-200">Báo cáo đánh giá rủi ro an ninh AI</h2>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-xs text-slate-400">Điểm rủi ro:</span>
              <span className="text-lg font-black text-slate-100">{scanResult.riskScore} / 100</span>
              {getRiskBadge(scanResult.riskLevel)}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800">
              <span className="font-semibold text-slate-300 block mb-1">Phát hiện bất thường:</span>
              <ul className="list-disc list-inside space-y-1 text-slate-400">
                {scanResult.findings.map((f: string, i: number) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800">
              <span className="font-semibold text-slate-300 block mb-1">Khuyến nghị khắc phục:</span>
              <ul className="list-disc list-inside space-y-1 text-purple-300">
                {scanResult.recommendations.map((r: string, i: number) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 space-x-4">
        <button
          onClick={() => setActiveTab('audit')}
          className={`pb-2.5 text-xs font-semibold flex items-center space-x-1.5 transition border-b-2 ${
            activeTab === 'audit'
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Nhật ký hệ thống (audit_logs) [{auditLogs.length}]</span>
        </button>

        <button
          onClick={() => setActiveTab('ssh')}
          className={`pb-2.5 text-xs font-semibold flex items-center space-x-1.5 transition border-b-2 ${
            activeTab === 'ssh'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Terminal className="w-4 h-4" />
          <span>Lịch sử lệnh SSH (ssh_command_logs) [{sshLogs.length}]</span>
        </button>
      </div>

      {/* Logs Table (Desktop) & Vertical Card View (Mobile) */}
      {activeTab === 'audit' ? (
        <>
          {/* Mobile Vertical Card View */}
          <div className="block md:hidden space-y-3">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 bg-slate-800 border border-slate-700 rounded-2xl space-y-2 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-sky-400 truncate">
                    {log.action_type}
                  </span>
                  {getRiskBadge(log.risk_level)}
                </div>
                <div className="text-xs text-slate-100 break-words leading-relaxed">
                  {log.target_details}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-700/80">
                  <span className="font-medium text-slate-200">
                    {log.actor_username || 'ANONYMOUS'} ({log.actor_role})
                  </span>
                  <span className="font-mono">{log.ip_address}</span>
                </div>
                <div className="text-[10px] text-slate-400 flex items-center space-x-1">
                  <Clock className="w-3 h-3" />
                  <span>{log.created_at}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block p-4 bg-slate-800 border border-slate-700 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-400 uppercase border-b border-slate-700">
                <tr>
                  <th className="py-2.5 px-3">Thời gian</th>
                  <th className="py-2.5 px-3">Người thực hiện</th>
                  <th className="py-2.5 px-3">Hành động</th>
                  <th className="py-2.5 px-3">Chi tiết mục tiêu</th>
                  <th className="py-2.5 px-3">IP</th>
                  <th className="py-2.5 px-3">Rủi ro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-700/40">
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">{log.created_at}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-100">
                      {log.actor_username || 'ANONYMOUS'}{' '}
                      <span className="text-[10px] text-slate-400">({log.actor_role})</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-sky-400">{log.action_type}</td>
                    <td className="py-2.5 px-3 max-w-xs truncate text-slate-300" title={log.target_details}>
                      {log.target_details}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{log.ip_address}</td>
                    <td className="py-2.5 px-3">{getRiskBadge(log.risk_level)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          {/* Mobile Vertical Card View for SSH Logs */}
          <div className="block md:hidden space-y-3">
            {sshLogs.map((cmd) => (
              <div
                key={cmd.id}
                className={`p-4 border rounded-2xl space-y-2 shadow-sm ${
                  cmd.was_blocked === 1
                    ? 'bg-rose-500/10 border-rose-500/40'
                    : 'bg-slate-800 border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  {cmd.was_blocked === 1 ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">
                      ĐÃ CHẶN
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      HỢP LỆ
                    </span>
                  )}
                  {getRiskBadge(cmd.risk_level)}
                </div>
                <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-700 font-mono text-xs font-bold text-slate-100 break-all">
                  $ {cmd.command_text}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span>Operator: <strong className="text-slate-200">{cmd.operator_name}</strong></span>
                  <span>Target: <strong className="text-sky-300">{cmd.target_client_name}</strong></span>
                </div>
                <div className="text-[10px] text-slate-400 flex items-center space-x-1">
                  <Clock className="w-3 h-3" />
                  <span>{cmd.executed_at}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View for SSH Logs */}
          <div className="hidden md:block p-4 bg-slate-800 border border-slate-700 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-slate-400 uppercase border-b border-slate-700">
                <tr>
                  <th className="py-2.5 px-3">Thời gian</th>
                  <th className="py-2.5 px-3">Người gõ lệnh (Operator)</th>
                  <th className="py-2.5 px-3">Máy trạm đích (Target)</th>
                  <th className="py-2.5 px-3">Câu lệnh (Command)</th>
                  <th className="py-2.5 px-3">Tường lửa</th>
                  <th className="py-2.5 px-3">Mức rủi ro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {sshLogs.map((cmd) => (
                  <tr key={cmd.id} className="hover:bg-slate-700/40">
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">{cmd.executed_at}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-100">{cmd.operator_name}</td>
                    <td className="py-2.5 px-3 text-slate-300">{cmd.target_client_name}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-100">{cmd.command_text}</td>
                    <td className="py-2.5 px-3">
                      {cmd.was_blocked === 1 ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                          ĐÃ CHẶN
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          HỢP LỆ
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">{getRiskBadge(cmd.risk_level)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

