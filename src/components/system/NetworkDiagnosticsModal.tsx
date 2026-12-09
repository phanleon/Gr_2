import React, { useState, useEffect } from 'react';
import {
  Activity,
  Globe,
  Database,
  Cpu,
  Server,
  Zap,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  HardDrive,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface NetworkDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  latencyMs: number | null;
  onRefreshLatency: () => void;
}

export const NetworkDiagnosticsModal: React.FC<NetworkDiagnosticsModalProps> = ({
  isOpen,
  onClose,
  latencyMs,
  onRefreshLatency,
}) => {
  const { token, serverUrl } = useAuth();
  const [diagnostics, setDiagnostics] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchDiagnostics = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/system/diagnostics`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setDiagnostics(data.diagnostics);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDiagnostics();
      onRefreshLatency();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getLatencyBadge = (ping: number | null) => {
    if (ping === null) return { color: 'text-slate-400', label: 'Đang kiểm tra...' };
    if (ping < 50) return { color: 'text-emerald-400', label: 'Tối ưu (Rất Nhanh)' };
    if (ping < 150) return { color: 'text-amber-400', label: 'Khá tốt' };
    return { color: 'text-rose-400', label: 'Độ trễ cao' };
  };

  const latencyBadge = getLatencyBadge(latencyMs);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-gradient-to-tr from-purple-600 to-indigo-600 text-white rounded-xl shadow-md">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center space-x-2">
                <span>Giám Sát Hạ Tầng & Độ Trễ Mạng</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
                  Zero-Trust HUD
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Theo dõi kết nối Cloudflare Tunnel, SQLite WAL và hiệu năng thời gian thực
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Latency & Tunnel Card */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Card 1: Ping / Latency */}
          <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Độ Trễ Roundtrip (Ping)
              </span>
              <button
                onClick={onRefreshLatency}
                className="text-xs text-purple-400 hover:text-purple-300 flex items-center space-x-1"
                title="Đo lại ping"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Đo lại</span>
              </button>
            </div>
            <div className="mt-3 flex items-baseline space-x-2">
              <span className="text-3xl font-black text-slate-100">
                {latencyMs !== null ? `${latencyMs} ms` : '...'}
              </span>
              <span className={`text-xs font-semibold ${latencyBadge.color}`}>
                {latencyBadge.label}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Đường truyền qua Cloudflare Tunnel & mã hóa TLS 1.3
            </p>
          </div>

          {/* Card 2: Cloudflare Zero-Trust Tunnel */}
          <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Cloudflare Tunnel ($0 Cost)
              </span>
              <Globe className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-2">
              <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Đang Hoạt Động (Connected)</span>
              </span>
              <div className="mt-2 text-xs font-mono text-purple-300 truncate max-w-full">
                {diagnostics?.tunnel?.publicUrl || 'https://trycloudflare.com'}
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Giao thức: HTTP/2 & QUIC WebRTC P2P
            </p>
          </div>
        </div>

        {/* Detailed Stats */}
        {diagnostics && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Database */}
            <div className="p-3.5 bg-slate-950/50 border border-slate-800/80 rounded-2xl">
              <div className="flex items-center space-x-2 text-slate-400 text-xs font-bold mb-2">
                <Database className="w-4 h-4 text-amber-400" />
                <span>Cơ Sở Dữ Liệu SQLite</span>
              </div>
              <div className="space-y-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Dung lượng DB:</span>
                  <span className="font-semibold">{diagnostics.database.sizeFormatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Buffer WAL:</span>
                  <span className="font-semibold text-amber-300">{diagnostics.database.walSizeFormatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Chế độ Journal:</span>
                  <span className="font-semibold text-emerald-400">WAL (Zero-Lock)</span>
                </div>
              </div>
            </div>

            {/* Memory & Heap */}
            <div className="p-3.5 bg-slate-950/50 border border-slate-800/80 rounded-2xl">
              <div className="flex items-center space-x-2 text-slate-400 text-xs font-bold mb-2">
                <Cpu className="w-4 h-4 text-indigo-400" />
                <span>Bộ Nhớ Tiến Trình</span>
              </div>
              <div className="space-y-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Heap Sử Dụng:</span>
                  <span className="font-semibold text-indigo-300">{diagnostics.processMemory.heapUsedMB} MB</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Heap Phân Bổ:</span>
                  <span className="font-semibold">{diagnostics.processMemory.heapTotalMB} MB</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">RAM Hệ Thống Rảnh:</span>
                  <span className="font-semibold text-emerald-400">{diagnostics.os.freeMemoryMB} MB</span>
                </div>
              </div>
            </div>

            {/* Server Uptime */}
            <div className="p-3.5 bg-slate-950/50 border border-slate-800/80 rounded-2xl">
              <div className="flex items-center space-x-2 text-slate-400 text-xs font-bold mb-2">
                <Server className="w-4 h-4 text-emerald-400" />
                <span>Thời Gian Hoạt Động</span>
              </div>
              <div className="space-y-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Uptime:</span>
                  <span className="font-semibold text-emerald-300">{diagnostics.formattedUptime}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Socket Trực Tuyến:</span>
                  <span className="font-semibold text-purple-300">{diagnostics.realtime.activeSocketUsers} người</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Nhân CPU:</span>
                  <span className="font-semibold">{diagnostics.os.cpus} Cores</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          <button
            onClick={fetchDiagnostics}
            disabled={isLoading}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition border border-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Làm Mới Trạng Thái</span>
          </button>

          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

