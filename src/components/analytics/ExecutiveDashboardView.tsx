import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Sparkles,
  Users,
  CheckCircle2,
  Clock,
  ShieldAlert,
  FileText,
  Download,
  Printer,
  RefreshCw,
  FolderLock,
  ChevronRight,
  AlertTriangle,
  History,
  Trash2,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const ExecutiveDashboardView: React.FC = () => {
  const { token, serverUrl, user } = useAuth();
  const [metrics, setMetrics] = useState<any | null>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [activeReport, setActiveReport] = useState<any | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<'WEEKLY' | 'DAILY' | 'MONTHLY'>('WEEKLY');
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'reports'>('overview');

  const fetchMetricsAndReports = async () => {
    setIsLoading(true);
    try {
      const [mRes, rRes] = await Promise.all([
        fetch(`${serverUrl}/api/analytics/metrics`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${serverUrl}/api/analytics/reports`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (mRes.ok) {
        const mData = await mRes.json();
        setMetrics(mData.metrics);
      }
      if (rRes.ok) {
        const rData = await rRes.json();
        setReports(rData.reports || []);
        if (rData.reports?.length > 0 && !activeReport) {
          setActiveReport(rData.reports[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMetricsAndReports();
  }, [token, serverUrl]);

  const handleGenerateDigest = async () => {
    setIsGenerating(true);
    try {
      const res = await fetch(`${serverUrl}/api/analytics/generate-digest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ periodType: selectedPeriod }),
      });
      const data = await res.json();
      if (res.ok && data.report) {
        setActiveReport(data.report);
        setReports([data.report, ...reports]);
        setActiveTab('reports');
      } else {
        alert(data.error || 'Lỗi tạo báo cáo AI');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteReport = async (reportId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Bạn có chắc chắn muốn xóa bản báo cáo tổng hợp này?')) return;
    try {
      const res = await fetch(`${serverUrl}/api/analytics/reports/${reportId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const updated = reports.filter((r) => r.id !== reportId);
        setReports(updated);
        if (activeReport?.id === reportId) {
          setActiveReport(updated[0] || null);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportMarkdown = () => {
    if (!activeReport) return;
    const blob = new Blob([activeReport.ai_analysis], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeReport.report_title.replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden text-slate-100">
      {/* Top Header */}
      <div className="p-4 md:px-6 bg-slate-900/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <div className="flex items-center space-x-2.5">
            <span className="text-2xl">📊</span>
            <div>
              <h1 className="text-base md:text-lg font-bold text-slate-100 flex items-center space-x-2">
                <span>Trung Tâm Báo Cáo Điều Hành & AI Digest</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30">
                  Zero-Cost AI
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Tổng hợp năng suất làm việc, tiến độ Sprint, điểm danh và chỉ số an ninh bảo mật toàn công ty
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          {/* Tab buttons */}
          <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center space-x-1">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'overview'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              📈 Chỉ Số Tổng Quan
            </button>
            <button
              onClick={() => setActiveTab('reports')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'reports'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              📑 Báo Cáo AI ({reports.length})
            </button>
          </div>

          {/* Period selector */}
          <select
            value={selectedPeriod}
            onChange={(e: any) => setSelectedPeriod(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-purple-500"
          >
            <option value="DAILY">Hôm nay (Ngày)</option>
            <option value="WEEKLY">Tuần này (Tuần)</option>
            <option value="MONTHLY">Tháng này (Tháng)</option>
          </select>

          {/* Generate AI Digest button */}
          <button
            onClick={handleGenerateDigest}
            disabled={isGenerating}
            className="px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md shadow-purple-900/30 transition disabled:opacity-50"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            <span>{isGenerating ? 'AI Đang Tổng Hợp...' : 'Tạo Báo Cáo AI'}</span>
          </button>

          <button
            onClick={fetchMetricsAndReports}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        {activeTab === 'overview' && metrics && (
          <div className="space-y-6 max-w-6xl mx-auto">
            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Attendance Rate */}
              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-lg relative overflow-hidden group hover:border-slate-700 transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Điểm Danh Hôm Nay
                  </span>
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline space-x-2">
                  <span className="text-2xl font-black text-slate-100">
                    {metrics.attendance.todayAttendanceRate}%
                  </span>
                  <span className="text-xs text-slate-400">
                    ({metrics.attendance.todayCount}/{metrics.users.active} thành viên)
                  </span>
                </div>
                <div className="mt-3 w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, metrics.attendance.todayAttendanceRate)}%` }}
                  />
                </div>
                <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Trễ giờ: {metrics.attendance.todayLate} người</span>
                  <span>Tổng: {Math.round(metrics.attendance.todayTotalMinutes / 60)}h làm</span>
                </div>
              </div>

              {/* Card 2: Task Completion Rate */}
              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-lg relative overflow-hidden group hover:border-slate-700 transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Tiến Độ Nhiệm Vụ Sprint
                  </span>
                  <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline space-x-2">
                  <span className="text-2xl font-black text-slate-100">
                    {metrics.tasks.completionRate}%
                  </span>
                  <span className="text-xs text-slate-400">
                    ({metrics.tasks.done}/{metrics.tasks.total} hoàn tất)
                  </span>
                </div>
                <div className="mt-3 w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-purple-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, metrics.tasks.completionRate)}%` }}
                  />
                </div>
                <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Đang làm: {metrics.tasks.inProgress}</span>
                  <span>Chờ duyệt: {metrics.tasks.review}</span>
                </div>
              </div>

              {/* Card 3: Pending Approvals */}
              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-lg relative overflow-hidden group hover:border-slate-700 transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Trình Ký Cần Phê Duyệt
                  </span>
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline space-x-2">
                  <span className="text-2xl font-black text-amber-300">
                    {metrics.approvals.pending}
                  </span>
                  <span className="text-xs text-slate-400">hồ sơ tồn đọng</span>
                </div>
                <div className="mt-3 w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-amber-500 h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${
                        metrics.approvals.total > 0
                          ? (metrics.approvals.approved / metrics.approvals.total) * 100
                          : 100
                      }%`,
                    }}
                  />
                </div>
                <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
                  <span className="text-emerald-400">Đã duyệt: {metrics.approvals.approved}</span>
                  <span className="text-rose-400">Từ chối: {metrics.approvals.rejected}</span>
                </div>
              </div>

              {/* Card 4: Zero-Trust Security Score */}
              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-lg relative overflow-hidden group hover:border-slate-700 transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    An Ninh Zero-Trust
                  </span>
                  <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline space-x-2">
                  <span className="text-2xl font-black text-indigo-300">
                    {metrics.security.securityScore}/100
                  </span>
                  <span className="text-xs text-emerald-400 font-semibold">Tối Ưu</span>
                </div>
                <div className="mt-3 w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-indigo-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${metrics.security.securityScore}%` }}
                  />
                </div>
                <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Nhật ký: {metrics.security.totalAuditLogs}</span>
                  <span>Rủi ro: {metrics.security.highRiskIncidents}</span>
                </div>
              </div>
            </div>

            {/* Quick Summary Banner */}
            <div className="p-5 bg-gradient-to-r from-purple-950/40 via-indigo-950/30 to-slate-900/60 border border-purple-500/30 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center space-x-3.5">
                <div className="w-11 h-11 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-xl shrink-0">
                  ✨
                </div>
                <div>
                  <h3 className="text-sm font-bold text-purple-200">
                    ✨ Sẵn sàng tổng hợp báo cáo điều hành
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Hệ thống sẽ tự động quét điểm danh, tiến độ Sprint Kanban, đề xuất phê duyệt và nhật ký kiểm toán để đúc kết văn bản điều hành chuẩn mực.
                  </p>
                </div>
              </div>
              <button
                onClick={handleGenerateDigest}
                disabled={isGenerating}
                className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-md shrink-0 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>Tổng hợp Báo Cáo Ngay</span>
              </button>
            </div>

            {/* Recent Reports Preview */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center space-x-2">
                  <History className="w-4 h-4 text-purple-400" />
                  <span>Các Bản Báo Cáo Gần Đây</span>
                </h3>
              </div>

              {reports.length === 0 ? (
                <div className="p-8 text-center bg-slate-900/40 border border-slate-800 rounded-2xl">
                  <p className="text-xs text-slate-500">Chưa có báo cáo tổng hợp nào được tạo.</p>
                  <button
                    onClick={handleGenerateDigest}
                    className="mt-3 text-xs text-purple-400 hover:text-purple-300 font-semibold underline"
                  >
                    Bấm vào đây để tạo bản báo cáo AI đầu tiên
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {reports.slice(0, 4).map((r) => (
                    <div
                      key={r.id}
                      onClick={() => {
                        setActiveReport(r);
                        setActiveTab('reports');
                      }}
                      className="p-3.5 bg-slate-900/70 border border-slate-800 hover:border-purple-500/50 rounded-xl cursor-pointer transition group"
                    >
                      <div className="flex items-start justify-between">
                        <div className="min-w-0 pr-2">
                          <h4 className="text-xs font-bold text-slate-200 group-hover:text-purple-300 transition truncate">
                            {r.report_title}
                          </h4>
                          <p className="text-[10px] text-slate-400 mt-1">
                            Người lập: {r.author_name} • {new Date(r.created_at).toLocaleString('vi-VN')}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-purple-400 transition shrink-0" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab: Reports View */}
        {activeTab === 'reports' && (
          <div className="flex flex-col lg:flex-row gap-6 max-w-6xl mx-auto h-full">
            {/* Left list of past reports */}
            <div className="w-full lg:w-72 shrink-0 space-y-2">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Danh Sách Báo Cáo ({reports.length})
              </div>
              <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
                {reports.map((r) => {
                  const isSelected = activeReport?.id === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => setActiveReport(r)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? 'bg-purple-950/40 border-purple-500/50 text-purple-200'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-bold truncate">{r.report_title}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {new Date(r.created_at).toLocaleDateString('vi-VN')} • {r.author_name}
                        </div>
                      </div>
                      {user?.role === 'SERVER_ADMIN' && (
                        <button
                          onClick={(e) => handleDeleteReport(r.id, e)}
                          className="p-1 text-slate-500 hover:text-rose-400 rounded transition shrink-0"
                          title="Xóa báo cáo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Active Report Viewer */}
            <div className="flex-1 min-w-0 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-xl flex flex-col">
              {activeReport ? (
                <>
                  {/* Action Bar */}
                  <div className="flex flex-wrap items-center justify-between pb-4 border-b border-slate-800 gap-2 shrink-0">
                    <div>
                      <h2 className="text-sm md:text-base font-bold text-slate-100">
                        {activeReport.report_title}
                      </h2>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Lập bởi: <span className="text-purple-300 font-semibold">{activeReport.author_name}</span> • Ngày tạo: {new Date(activeReport.created_at).toLocaleString('vi-VN')}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={handleExportMarkdown}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition border border-slate-700"
                        title="Tải về tệp Markdown (.md)"
                      >
                        <Download className="w-3.5 h-3.5 text-purple-400" />
                        <span>Xuất .MD</span>
                      </button>

                      <button
                        onClick={handlePrint}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition border border-slate-700"
                        title="In hoặc lưu dạng PDF"
                      >
                        <Printer className="w-3.5 h-3.5 text-indigo-400" />
                        <span>In / PDF</span>
                      </button>
                    </div>
                  </div>

                  {/* Report Content Body */}
                  <div className="mt-4 flex-1 overflow-y-auto pr-2 text-xs md:text-sm text-slate-300 leading-relaxed font-sans space-y-4 whitespace-pre-wrap selection:bg-purple-600/30">
                    {activeReport.ai_analysis}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-500">
                  <FileText className="w-10 h-10 mb-2 opacity-50" />
                  <p className="text-xs">Chưa chọn bản báo cáo nào.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

