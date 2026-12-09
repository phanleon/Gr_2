import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  Plus,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  Building,
  User,
  Filter,
  Check,
  X,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export const ApprovalWorkflowView: React.FC = () => {
  const { token, serverUrl, user } = useAuth();
  const { socket } = useSocket();

  const [approvals, setApprovals] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Submit Modal State
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'EQUIPMENT' | 'ACCESS_GRANT' | 'LEAVE' | 'BUDGET' | 'OTHER'>('EQUIPMENT');
  const [newContent, setNewContent] = useState('');
  const [newPriority, setNewPriority] = useState<'LOW' | 'NORMAL' | 'URGENT'>('NORMAL');
  const [newRoomId, setNewRoomId] = useState('');
  const [availableRooms, setAvailableRooms] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Decision Modal State
  const [selectedApproval, setSelectedApproval] = useState<any | null>(null);
  const [decisionFeedback, setDecisionFeedback] = useState('');
  const [isProcessingDecision, setIsProcessingDecision] = useState(false);

  const fetchApprovals = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/approvals`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setApprovals(data.approvals || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchRooms = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/rooms/lobby`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAvailableRooms(data.rooms || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchApprovals();
    fetchRooms();

    if (socket) {
      socket.on('approval:new', () => fetchApprovals());
      socket.on('approval:decided', () => fetchApprovals());
    }

    return () => {
      socket?.off('approval:new');
      socket?.off('approval:decided');
    };
  }, [token, serverUrl, socket]);

  const handleSubmitApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      setSubmitError('Vui lòng nhập đầy đủ tiêu đề và nội dung đề xuất.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch(`${serverUrl}/api/approvals`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          content: newContent.trim(),
          priority: newPriority,
          room_id: newRoomId || null,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setIsSubmitModalOpen(false);
        setNewTitle('');
        setNewContent('');
        setNewRoomId('');
        fetchApprovals();
      } else {
        setSubmitError(data.error || 'Lỗi gửi phiếu đề xuất');
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecision = async (status: 'APPROVED' | 'REJECTED') => {
    if (!selectedApproval) return;
    setIsProcessingDecision(true);

    try {
      const res = await fetch(`${serverUrl}/api/approvals/${selectedApproval.id}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          feedback: decisionFeedback.trim(),
        }),
      });

      if (res.ok) {
        setSelectedApproval(null);
        setDecisionFeedback('');
        fetchApprovals();
      } else {
        const data = await res.json();
        alert(data.error || 'Lỗi xử lý phê duyệt');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsProcessingDecision(false);
    }
  };

  const filteredApprovals = approvals.filter((a) => {
    if (statusFilter === 'ALL') return true;
    return a.status === statusFilter;
  });

  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case 'EQUIPMENT':
        return { label: '🖥️ Cấp phát thiết bị', color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' };
      case 'ACCESS_GRANT':
        return { label: '🛡️ Quyền truy cập SSH', color: 'bg-purple-500/20 text-purple-300 border-purple-500/30' };
      case 'LEAVE':
        return { label: '🏖️ Đơn nghỉ phép', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
      case 'BUDGET':
        return { label: '💰 Ngân sách dự án', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
      default:
        return { label: '📋 Đề xuất khác', color: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'APPROVED':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-800/60 flex items-center space-x-1">
            <CheckCircle className="w-3 h-3 text-emerald-400" />
            <span>Đã Phê Duyệt</span>
          </span>
        );
      case 'REJECTED':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-950/80 text-rose-300 border border-rose-800/60 flex items-center space-x-1">
            <XCircle className="w-3 h-3 text-rose-400" />
            <span>Đã Từ Chối</span>
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-950/80 text-amber-300 border border-amber-800/60 flex items-center space-x-1 animate-pulse">
            <Clock className="w-3 h-3 text-amber-400" />
            <span>Chờ Phê Duyệt</span>
          </span>
        );
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-y-auto p-4 md:p-6 space-y-5">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h1 className="text-lg md:text-xl font-black text-slate-100 flex items-center space-x-2.5">
            <span className="text-2xl">📋</span>
            <span>Trình Ký & Luồng Phê Duyệt Đề Xuất Nội Bộ</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Quy trình đề xuất mua sắm, cấp quyền bảo mật, nghỉ phép và ký duyệt trực tuyến chuẩn Zero-Trust
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={fetchApprovals}
            disabled={isLoading}
            className="p-2 text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded-xl transition"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => setIsSubmitModalOpen(true)}
            className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-purple-900/30 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo Phiếu Đề Xuất Mới</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'ALL', label: 'Tất cả' },
          { key: 'PENDING', label: '⏳ Chờ phê duyệt' },
          { key: 'APPROVED', label: '✅ Đã duyệt' },
          { key: 'REJECTED', label: '❌ Đã từ chối' },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => setStatusFilter(f.key as any)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              statusFilter === f.key
                ? 'bg-purple-600 text-white shadow-md shadow-purple-950/60'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Approvals List */}
      <div className="space-y-3">
        {filteredApprovals.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 bg-slate-900/40 rounded-3xl border border-slate-800">
            <FileCheck className="w-10 h-10 mx-auto text-slate-700 stroke-1 mb-2" />
            <p className="font-semibold text-slate-400">Không có phiếu đề xuất nào trong danh mục này</p>
            <p className="text-[11px] text-slate-600 mt-1">
              Nhân viên có thể tạo đề xuất mới bằng cách bấm nút "Tạo Phiếu Đề Xuất Mới" ở góc trên.
            </p>
          </div>
        ) : (
          filteredApprovals.map((appr) => {
            const catBadge = getCategoryBadge(appr.category);
            const canModerate =
              (user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') &&
              appr.status === 'PENDING';

            return (
              <div
                key={appr.id}
                className="bg-slate-900/90 border border-slate-800/80 rounded-2xl p-4 md:p-5 transition hover:border-purple-500/40 flex flex-col md:flex-row md:items-center justify-between gap-4 group"
              >
                {/* Left Info */}
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${catBadge.color}`}>
                      {catBadge.label}
                    </span>

                    {appr.priority === 'URGENT' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                        ⚡ Khẩn cấp
                      </span>
                    )}

                    {getStatusBadge(appr.status)}
                  </div>

                  <h3 className="text-sm md:text-base font-bold text-slate-100">
                    {appr.title}
                  </h3>

                  <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed max-w-2xl bg-slate-950/50 p-3 rounded-xl border border-slate-800/60">
                    {appr.content}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span>Người làm đơn: <strong className="text-slate-200">{appr.requester_name}</strong></span>
                    <span>•</span>
                    <span>Phòng ban: <strong className="text-purple-300">{appr.room_name || 'Toàn công ty'}</strong></span>
                    <span>•</span>
                    <span>{new Date(appr.created_at).toLocaleString('vi-VN')}</span>
                  </div>

                  {appr.feedback && (
                    <div className="p-2.5 bg-purple-950/30 border border-purple-800/40 rounded-xl text-xs text-purple-200 space-y-1 mt-2">
                      <span className="font-bold flex items-center space-x-1 text-purple-300">
                        <span>💬 Ý kiến người duyệt ({appr.approver_name}):</span>
                      </span>
                      <p className="italic text-slate-300">"{appr.feedback}"</p>
                    </div>
                  )}
                </div>

                {/* Right Action Buttons */}
                {canModerate && (
                  <div className="flex sm:flex-col gap-2 shrink-0 self-end md:self-center">
                    <button
                      onClick={() => setSelectedApproval(appr)}
                      className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition shadow-md shadow-emerald-950 flex items-center space-x-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Xét Duyệt</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Decision Modal */}
      {selectedApproval && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <span className="text-xl">⚖️</span>
                <h3 className="text-sm font-bold text-slate-100">Xử Lý Phê Duyệt Phiếu Đề Xuất</h3>
              </div>
              <button
                onClick={() => setSelectedApproval(null)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1 text-xs">
              <span className="text-slate-400">Đang xét duyệt cho:</span>
              <p className="font-bold text-slate-200">{selectedApproval.title}</p>
              <p className="text-slate-400">Người đề xuất: {selectedApproval.requester_name}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Ghi chú / Ý kiến phản hồi của người duyệt
              </label>
              <textarea
                rows={3}
                value={decisionFeedback}
                onChange={(e) => setDecisionFeedback(e.target.value)}
                placeholder="Nhập lý do chấp thuận hoặc điều kiện bổ sung nếu từ chối..."
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500 resize-none"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedApproval(null)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Đóng
              </button>

              <button
                type="button"
                disabled={isProcessingDecision}
                onClick={() => handleDecision('REJECTED')}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-md shadow-rose-950"
              >
                <X className="w-3.5 h-3.5" />
                <span>Từ Chối</span>
              </button>

              <button
                type="button"
                disabled={isProcessingDecision}
                onClick={() => handleDecision('APPROVED')}
                className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-md shadow-emerald-950"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Phê Duyệt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Approval Modal */}
      {isSubmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <span className="text-xl">✍️</span>
                <h3 className="text-sm font-bold text-slate-100">Lập Phiếu Đề Xuất / Trình Ký</h3>
              </div>
              <button
                onClick={() => setIsSubmitModalOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submitError && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300">
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmitApproval} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Tiêu đề đề xuất *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ví dụ: Xin cấp màn hình phụ cho phòng IT, Đề nghị cấp quyền SSH..."
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Danh mục đề xuất
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e: any) => setNewCategory(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    <option value="EQUIPMENT">🖥️ Cấp phát thiết bị</option>
                    <option value="ACCESS_GRANT">🛡️ Quyền truy cập SSH</option>
                    <option value="LEAVE">🏖️ Đơn nghỉ phép</option>
                    <option value="BUDGET">💰 Ngân sách dự án</option>
                    <option value="OTHER">📋 Đề xuất khác</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Mức độ ưu tiên
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e: any) => setNewPriority(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    <option value="NORMAL">Bình thường</option>
                    <option value="URGENT">⚡ Khẩn cấp</option>
                    <option value="LOW">Thấp</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Phòng ban liên quan
                </label>
                <select
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  <option value="">Toàn Công Ty / Ban Giám Đốc</option>
                  {availableRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.room_name} ({r.room_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nội dung giải trình chi tiết *
                </label>
                <textarea
                  rows={4}
                  required
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Ghi rõ lý do, danh mục cần duyệt, mục đích sử dụng và các thông tin liên quan..."
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500 resize-none"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsSubmitModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-900/30"
                >
                  {isSubmitting ? 'Đang gửi...' : 'Gửi Phiếu Trình Ký'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

