import React, { useState, useEffect } from 'react';
import {
  Database,
  Archive,
  Download,
  RotateCcw,
  Trash2,
  Plus,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  HardDrive,
  FileCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const BackupManagementView: React.FC = () => {
  const { user, token, serverUrl } = useAuth();
  const [backups, setBackups] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchBackups = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/admin/backup/list`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setBackups(data.backups || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
  }, [token, serverUrl]);

  const handleCreateBackup = async () => {
    setIsCreating(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${serverUrl}/api/admin/backup/create`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg({ type: 'success', text: 'Tạo bản sao lưu snapshot thành công!' });
        fetchBackups();
      } else {
        setStatusMsg({ type: 'error', text: data.error || 'Lỗi tạo sao lưu' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setIsCreating(false);
    }
  };

  const handleRestore = async (filename: string) => {
    if (
      !confirm(
        `CẢNH BÁO: Bạn có chắc chắn muốn phục hồi cơ sở dữ liệu về bản sao lưu '${filename}'?\nHệ thống sẽ tự động lưu một bản sao dự phòng khẩn cấp trước khi khôi phục.`
      )
    )
      return;

    try {
      const res = await fetch(`${serverUrl}/api/admin/backup/restore`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ filename }),
      });
      const data = await res.json();
      if (res.ok) {
        alert('Phục hồi dữ liệu thành công! Vui lòng làm mới trang để cập nhật trạng thái mới nhất.');
        fetchBackups();
      } else {
        alert(data.error || 'Lỗi phục hồi dữ liệu');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDelete = async (filename: string) => {
    if (!confirm(`Xóa bản sao lưu '${filename}' vĩnh viễn khỏi máy chủ?`)) return;
    try {
      const res = await fetch(`${serverUrl}/api/admin/backup/${filename}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) fetchBackups();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDownload = (filename: string) => {
    window.open(`${serverUrl}/api/admin/backup/download/${filename}?token=${token}`, '_blank');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden text-slate-100 select-none">
      {/* Header */}
      <div className="p-4 md:px-6 bg-slate-900/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center space-x-3">
          <span className="text-2xl">💾</span>
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-100 flex items-center space-x-2">
              <span>Trung Tâm Sao Lưu & Phục Hồi Dữ Liệu An Toàn</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                Disaster Recovery
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              Tạo bản sao lưu tức thì (Snapshot) toàn bộ CSDL SQLite, tài khoản, tệp tin và cơ chế phục hồi 1-click
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={handleCreateBackup}
            disabled={isCreating}
            className="px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md transition disabled:opacity-50"
          >
            <Plus className={`w-3.5 h-3.5 ${isCreating ? 'animate-spin' : ''}`} />
            <span>{isCreating ? 'Đang Sao Lưu...' : 'Tạo Bản Sao Lưu Ngay'}</span>
          </button>

          <button
            onClick={fetchBackups}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 max-w-5xl mx-auto w-full">
        {statusMsg && (
          <div
            className={`p-3 rounded-2xl text-xs flex items-center justify-between border ${
              statusMsg.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                : 'bg-rose-950/60 border-rose-800 text-rose-300'
            }`}
          >
            <span>{statusMsg.text}</span>
            <button onClick={() => setStatusMsg(null)} className="opacity-60 hover:opacity-100">
              Đóng
            </button>
          </div>
        )}

        {/* Info Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Động cơ lưu trữ</div>
              <div className="text-xs font-bold text-slate-100">SQLite WAL Atomic Snapshot</div>
            </div>
          </div>

          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Chi phí vận hành</div>
              <div className="text-xs font-bold text-emerald-400">$0 Phí Đám Mây (Local Storage)</div>
            </div>
          </div>

          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Tổng bản sao lưu</div>
              <div className="text-xs font-bold text-slate-100">{backups.length} bản lưu trữ</div>
            </div>
          </div>
        </div>

        {/* Backups Table */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center space-x-2">
              <FileCheck className="w-4 h-4 text-purple-400" />
              <span>Danh Sách Bản Sao Lưu Hiện Có</span>
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 font-semibold border-b border-slate-800">
                <tr>
                  <th className="p-3.5 pl-4">Tên Bản Sao Lưu</th>
                  <th className="p-3.5">Thời Điểm Tạo</th>
                  <th className="p-3.5">Dung Lượng</th>
                  <th className="p-3.5 text-right pr-4">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {backups.map((b) => (
                  <tr key={b.fileName} className="hover:bg-slate-800/40 transition">
                    <td className="p-3.5 pl-4 font-mono font-medium text-slate-200 flex items-center space-x-2">
                      <Database className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      <span className="truncate max-w-xs">{b.fileName}</span>
                    </td>
                    <td className="p-3.5 text-slate-400">
                      {new Date(b.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="p-3.5 font-semibold text-slate-300">
                      {b.sizeFormatted}
                    </td>
                    <td className="p-3.5 text-right pr-4 space-x-2">
                      <button
                        onClick={() => handleDownload(b.fileName)}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition"
                        title="Tải về máy tính"
                      >
                        <Download className="w-3.5 h-3.5 text-purple-400" />
                      </button>

                      <button
                        onClick={() => handleRestore(b.fileName)}
                        className="p-1.5 bg-slate-800 hover:bg-amber-950 text-amber-400 rounded-lg transition"
                        title="Khôi phục hệ thống về bản này"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleDelete(b.fileName)}
                        className="p-1.5 bg-slate-800 hover:bg-rose-950 text-rose-400 rounded-lg transition"
                        title="Xóa bản sao lưu"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}

                {backups.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      Chưa có bản sao lưu nào. Hãy bấm "Tạo Bản Sao Lưu Ngay" ở góc trên.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

