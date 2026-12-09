import React, { useState, useEffect } from 'react';
import {
  Clock,
  CheckCircle,
  LogIn,
  LogOut,
  Calendar,
  Download,
  Users,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  Timer,
  UserCheck,
  ScanFace,
  Camera,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { FaceEnrollModal } from './FaceEnrollModal';
import { FaceVerifyModal } from './FaceVerifyModal';
import { useIsMobileLayout } from '../../utils/platform';

export const RemoteAttendanceView: React.FC = () => {
  const { token, serverUrl, user } = useAuth();
  const { socket } = useSocket();
  const isMobile = useIsMobileLayout();

  const [todayRecord, setTodayRecord] = useState<any | null>(null);
  const [historyRecords, setHistoryRecords] = useState<any[]>([]);
  const [viewAllStaff, setViewAllStaff] = useState<boolean>(false);
  const [checkNotes, setCheckNotes] = useState('');
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Face ID AI State
  const [faceEnrolled, setFaceEnrolled] = useState<boolean>(false);
  const [faceProfile, setFaceProfile] = useState<any | null>(null);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState<boolean>(false);
  const [verifyModalMode, setVerifyModalMode] = useState<'CHECK_IN' | 'CHECK_OUT' | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  const fetchFaceStatus = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/attendance/face/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setFaceEnrolled(Boolean(data.enrolled));
        setFaceProfile(data.profile || null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Digital clock interval
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchTodayStatus = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/attendance/today`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setTodayRecord(data.record);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchHistory = async () => {
    setIsLoading(true);
    try {
      const endpoint = viewAllStaff
        ? `${serverUrl}/api/attendance/history?viewAll=true`
        : `${serverUrl}/api/attendance/history`;
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setHistoryRecords(data.records || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTodayStatus();
    fetchHistory();
    fetchFaceStatus();

    if (socket) {
      socket.on('attendance:update', () => {
        fetchTodayStatus();
        fetchHistory();
      });
    }

    return () => {
      socket?.off('attendance:update');
    };
  }, [viewAllStaff, token, serverUrl, socket]);

  const submitCheckInApi = async (extra?: {
    faceDescriptor?: number[];
    livenessPassed?: boolean;
    snapshotBase64?: string | null;
    manualFallback?: boolean;
  }): Promise<{ ok: boolean; error?: string; confidence?: number }> => {
    setIsSubmitting(true);
    try {
      const res = await fetch(`${serverUrl}/api/attendance/check-in`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          notes: checkNotes.trim(),
          ...extra,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCheckNotes('');
        fetchTodayStatus();
        fetchHistory();
        return { ok: true, confidence: data.faceConfidence };
      } else {
        if (!extra?.faceDescriptor) {
          alert(data.error || 'Check-in thất bại');
        }
        return { ok: false, error: data.error || 'Check-in thất bại' };
      }
    } catch (err: any) {
      if (!extra?.faceDescriptor) alert(err.message);
      return { ok: false, error: err.message };
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitCheckOutApi = async (extra?: {
    faceDescriptor?: number[];
    livenessPassed?: boolean;
    snapshotBase64?: string | null;
  }): Promise<{ ok: boolean; error?: string; confidence?: number }> => {
    setIsSubmitting(true);
    try {
      const res = await fetch(`${serverUrl}/api/attendance/check-out`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          notes: checkNotes.trim(),
          ...extra,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCheckNotes('');
        fetchTodayStatus();
        fetchHistory();
        return { ok: true, confidence: data.faceConfidence };
      } else {
        if (!extra?.faceDescriptor) {
          alert(data.error || 'Check-out thất bại');
        }
        return { ok: false, error: data.error || 'Check-out thất bại' };
      }
    } catch (err: any) {
      if (!extra?.faceDescriptor) alert(err.message);
      return { ok: false, error: err.message };
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckInSubmit = async () => {
    if (isMobile) {
      if (!faceEnrolled) {
        alert('Bạn chưa đăng ký khuôn mặt! Vui lòng vào mục Cá nhân → Đăng ký khuôn mặt trước khi quét vào ca.');
        return;
      }
      setVerifyModalMode('CHECK_IN');
      return;
    }
    if (faceEnrolled) {
      setVerifyModalMode('CHECK_IN');
      return;
    }
    await submitCheckInApi({ manualFallback: true });
  };

  const handleCheckOutSubmit = async () => {
    if (isMobile) {
      if (!faceEnrolled) {
        alert('Bạn chưa đăng ký khuôn mặt! Vui lòng vào mục Cá nhân → Đăng ký khuôn mặt trước khi quét kết ca.');
        return;
      }
      setVerifyModalMode('CHECK_OUT');
      return;
    }
    if (faceEnrolled) {
      setVerifyModalMode('CHECK_OUT');
      return;
    }
    if (!confirm('Bạn có chắc chắn muốn kết ca (Check-out) cho ngày hôm nay?')) return;
    await submitCheckOutApi();
  };

  const handleExportCsv = () => {
    window.open(`${serverUrl}/api/attendance/export?token=${token}`, '_blank');
  };

  const calculateLiveDuration = () => {
    if (!todayRecord || !todayRecord.check_in_time) return '0 giờ 0 phút';
    if (todayRecord.check_out_time) {
      const hrs = Math.floor(todayRecord.work_duration_minutes / 60);
      const mins = todayRecord.work_duration_minutes % 60;
      return `${hrs} giờ ${mins} phút`;
    }
    const checkIn = new Date(todayRecord.check_in_time).getTime();
    const now = currentTime.getTime();
    const diffMins = Math.max(0, Math.floor((now - checkIn) / 60000));
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    return `${hrs} giờ ${mins} phút`;
  };

  return (
    <div className="flex-1 min-h-0 h-full bg-slate-950 overflow-y-auto scroll-touch p-3 sm:p-4 md:p-6 pb-24 md:pb-6 space-y-4 md:space-y-6">
      {/* Top Header & Toolbar (Compact on Mobile) */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="min-w-0">
          <h1 className="text-sm sm:text-lg md:text-xl font-black text-slate-100 flex items-center space-x-2 truncate">
            <span className="text-lg sm:text-2xl shrink-0">⏰</span>
            <span className="truncate">Điểm Danh & Chấm Công Số</span>
          </h1>
          <p className="hidden sm:block text-xs text-slate-400 mt-0.5">
            Ghi nhận thời gian làm việc từ xa, giám sát ca làm việc minh bạch chuẩn Zero-Trust
          </p>
        </div>

        <div className="flex items-center space-x-1.5 shrink-0">
          {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
            <button
              onClick={handleExportCsv}
              className="h-9 px-2.5 sm:px-3.5 bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-slate-800 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
              title="Tải bảng chấm công Excel (CSV UTF-8 BOM)"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Xuất CSV</span>
            </button>
          )}

          <button
            onClick={() => { fetchTodayStatus(); fetchHistory(); fetchFaceStatus(); }}
            disabled={isLoading}
            className="h-9 w-9 flex items-center justify-center text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded-xl transition"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Check-In Hero Card (Never clipped on any screen height) */}
      <div className="relative bg-gradient-to-br from-purple-950/80 via-indigo-950/70 to-slate-900 border border-purple-500/30 rounded-2xl md:rounded-3xl p-4 sm:p-5 md:p-6 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6">
          {/* Digital Clock & Date */}
          <div className="space-y-2 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start space-x-1.5 text-[11px] sm:text-xs font-bold text-purple-300 tracking-wide">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>ĐỒNG HỒ ĐIỂM DANH THỜI GIAN THỰC</span>
            </div>

            <div className="text-3xl sm:text-4xl md:text-5xl font-black text-white font-mono tracking-wider leading-none">
              {currentTime.toLocaleTimeString('vi-VN')}
            </div>

            <div className="text-[11px] sm:text-xs text-slate-300 font-medium leading-relaxed">
              Thứ {currentTime.getDay() === 0 ? 'Chủ Nhật' : currentTime.getDay() + 1},{' '}
              {currentTime.toLocaleDateString('vi-VN')} • <strong className="text-purple-300">{user?.full_name}</strong>
            </div>

            {/* Face ID Status & Enrollment Pill (Enrollment button moved to Mobile Profile on phones) */}
            <div className="pt-1 flex flex-wrap items-center justify-center md:justify-start gap-2">
              {faceEnrolled ? (
                <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                  <ScanFace className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>✅ Face ID AI sẵn sàng ({faceProfile?.sampleCount || 3} góc chuẩn)</span>
                </span>
              ) : isMobile ? (
                <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-semibold">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Chưa có mẫu Face ID — Vào mục Cá nhân để đăng ký</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEnrollModalOpen(true)}
                  className="w-full sm:w-auto min-h-[42px] px-4 py-2 bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 shadow-md shadow-sky-950 transition"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Đăng ký khuôn mặt (Face ID AI 68 điểm)</span>
                </button>
              )}
            </div>
          </div>

          {/* Action State Panel */}
          <div className="w-full md:w-auto md:min-w-[300px] bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 sm:p-4 md:p-5 flex flex-col justify-center space-y-3">
            {!todayRecord ? (
              <>
                <div className="text-xs text-slate-300 font-semibold flex items-center space-x-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                  <span>Hôm nay bạn chưa điểm danh vào ca</span>
                </div>

                <input
                  type="text"
                  value={checkNotes}
                  onChange={(e) => setCheckNotes(e.target.value)}
                  placeholder="Ghi chú vào ca (Ví dụ: Làm việc remote tại nhà)..."
                  className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />

                <button
                  onClick={handleCheckInSubmit}
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-[0.98] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 shadow-lg shadow-emerald-950 transition"
                >
                  {isMobile || faceEnrolled ? <ScanFace className="w-5 h-5" /> : <LogIn className="w-4 h-4" />}
                  <span>
                    {isSubmitting
                      ? 'Đang ghi nhận...'
                      : isMobile
                      ? '📸 Quét Gương Mặt Vào Ca'
                      : faceEnrolled
                      ? '📸 Quét Khuôn Mặt Vào Ca (Face AI)'
                      : '🟢 Điểm Danh Vào Ca (Check-In)'}
                  </span>
                </button>
              </>
            ) : !todayRecord.check_out_time ? (
              <>
                <div className="space-y-1">
                  <div className="text-xs text-emerald-400 font-bold flex items-center space-x-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span>Đang Trong Ca Làm Việc</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    Check-in lúc: {new Date(todayRecord.check_in_time).toLocaleTimeString('vi-VN')}
                  </div>
                  <div className="text-xs text-purple-300 font-bold font-mono">
                    ⏱️ Thời lượng: {calculateLiveDuration()}
                  </div>
                </div>

                <input
                  type="text"
                  value={checkNotes}
                  onChange={(e) => setCheckNotes(e.target.value)}
                  placeholder="Ghi chú kết ca (Báo cáo ngắn công việc)..."
                  className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />

                <button
                  onClick={handleCheckOutSubmit}
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] py-3 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 active:scale-[0.98] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 shadow-lg shadow-rose-950 transition"
                >
                  {isMobile || faceEnrolled ? <ScanFace className="w-5 h-5" /> : <LogOut className="w-4 h-4" />}
                  <span>
                    {isSubmitting
                      ? 'Đang kết ca...'
                      : isMobile
                      ? '📸 Quét Gương Mặt Kết Ca'
                      : faceEnrolled
                      ? '📸 Quét Khuôn Mặt Kết Ca (Face AI)'
                      : '🔴 Điểm Danh Kết Ca (Check-Out)'}
                  </span>
                </button>
              </>
            ) : (
              <div className="space-y-2 text-center py-2">
                <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto" />
                <div className="text-xs font-bold text-slate-100">
                  Đã Hoàn Thành Ca Làm Việc Hôm Nay
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  Tổng thời gian: <strong className="text-purple-300">{todayRecord.work_duration_minutes} phút</strong> ({Math.round(todayRecord.work_duration_minutes / 6) / 10} giờ)
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* History Records Section */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <Calendar className="w-4 h-4 text-purple-400" />
            <h2 className="text-sm font-bold text-slate-200">
              Lịch Sử Điểm Danh & Chấm Công
            </h2>
          </div>

          {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setViewAllStaff(false)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition ${
                  !viewAllStaff
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                Cá nhân tôi
              </button>
              <button
                onClick={() => setViewAllStaff(true)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition ${
                  viewAllStaff
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                Toàn thể nhân sự
              </button>
            </div>
          )}
        </div>

        {/* Mobile Stacked Cards (Zero horizontal overflow on any phone) */}
        <div className="md:hidden space-y-2.5">
          {historyRecords.length === 0 ? (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-500 italic">
              Chưa có dữ liệu điểm danh nào được ghi nhận.
            </div>
          ) : (
            historyRecords.map((rec) => {
              const hrs = Math.floor((rec.work_duration_minutes || 0) / 60);
              const mins = (rec.work_duration_minutes || 0) % 60;
              return (
                <div
                  key={rec.id}
                  className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5 shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-500/30 text-purple-300 flex items-center justify-center text-xs font-black shrink-0">
                        {rec.full_name?.charAt(0) || 'U'}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-100 truncate">{rec.full_name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {rec.department || 'Nội bộ'} • <span className="font-mono text-purple-300">{rec.work_date}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1 shrink-0">
                      {rec.face_verified === 1 ? (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          🤖 {Math.round(rec.face_confidence || 0)}%
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                          ✍️ Thủ công
                        </span>
                      )}
                      {(rec.check_in_photo_url || rec.check_out_photo_url) && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhotoUrl(`${serverUrl}${rec.check_in_photo_url || rec.check_out_photo_url}`)}
                          className="p-1.5 rounded-lg bg-slate-800 text-sky-300 border border-slate-700"
                          title="Xem ảnh đối chiếu"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-2 text-center">
                      <div className="text-[9px] uppercase text-slate-500 font-bold">Vào ca</div>
                      <div className="text-[11px] font-mono font-bold text-emerald-400 mt-0.5">
                        {rec.check_in_time ? new Date(rec.check_in_time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '-'}
                      </div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-2 text-center">
                      <div className="text-[9px] uppercase text-slate-500 font-bold">Kết ca</div>
                      <div className="text-[11px] font-mono font-bold text-rose-400 mt-0.5">
                        {rec.check_out_time ? new Date(rec.check_out_time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Đang ca'}
                      </div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-2 text-center">
                      <div className="text-[9px] uppercase text-slate-500 font-bold">Tổng giờ</div>
                      <div className="text-[11px] font-mono font-bold text-slate-200 mt-0.5">
                        {rec.check_out_time ? `${hrs}h ${mins}m` : 'Đang tính'}
                      </div>
                    </div>
                  </div>

                  {rec.notes && (
                    <div className="text-[11px] text-slate-400 bg-slate-950/50 rounded-lg px-2.5 py-1.5 truncate">
                      📝 {rec.notes}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Attendance Records Table */}
        <div className="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="p-3.5">Nhân viên</th>
                  <th className="p-3.5">Ngày làm việc</th>
                  <th className="p-3.5">Giờ Check-In</th>
                  <th className="p-3.5">Giờ Check-Out</th>
                  <th className="p-3.5">Tổng thời lượng</th>
                  <th className="p-3.5">Xác thực AI</th>
                  <th className="p-3.5">Trạng thái</th>
                  <th className="p-3.5">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {historyRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500 italic">
                      Chưa có dữ liệu điểm danh nào được ghi nhận.
                    </td>
                  </tr>
                ) : (
                  historyRecords.map((rec) => {
                    const hrs = Math.floor((rec.work_duration_minutes || 0) / 60);
                    const mins = (rec.work_duration_minutes || 0) % 60;

                    return (
                      <tr key={rec.id} className="hover:bg-slate-800/40 transition">
                        <td className="p-3.5 font-bold text-slate-100 flex items-center space-x-2">
                          <span className="w-6 h-6 rounded-lg bg-purple-500/20 text-purple-300 flex items-center justify-center text-[10px] shrink-0">
                            {rec.full_name?.charAt(0) || 'U'}
                          </span>
                          <div>
                            <div>{rec.full_name}</div>
                            <div className="text-[10px] text-slate-500 font-normal">{rec.department || 'Nội bộ'}</div>
                          </div>
                        </td>
                        <td className="p-3.5 font-mono text-purple-300">{rec.work_date}</td>
                        <td className="p-3.5 font-mono text-emerald-400">
                          {rec.check_in_time ? new Date(rec.check_in_time).toLocaleTimeString('vi-VN') : '-'}
                        </td>
                        <td className="p-3.5 font-mono text-rose-400">
                          {rec.check_out_time ? new Date(rec.check_out_time).toLocaleTimeString('vi-VN') : 'Đang trong ca'}
                        </td>
                        <td className="p-3.5 font-mono font-bold text-slate-200">
                          {rec.check_out_time ? `${hrs}h ${mins}m` : 'Đang tính...'}
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center space-x-1.5">
                            {rec.face_verified === 1 ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 whitespace-nowrap">
                                🤖 Face AI ({Math.round(rec.face_confidence || 0)}%)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                                ✍️ Thủ công
                              </span>
                            )}
                            {(rec.check_in_photo_url || rec.check_out_photo_url) && (
                              <button
                                type="button"
                                onClick={() => setPreviewPhotoUrl(`${serverUrl}${rec.check_in_photo_url || rec.check_out_photo_url}`)}
                                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700"
                                title="Xem ảnh chụp đối chiếu"
                              >
                                <ImageIcon className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-800/50">
                            Đúng giờ
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-400 text-[11px] max-w-xs truncate">
                          {rec.notes || '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Face Enrollment Modal */}
      <FaceEnrollModal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        serverUrl={serverUrl || ''}
        token={token || ''}
        onEnrolled={fetchFaceStatus}
      />

      {/* Face Verification Modal for Check-In / Check-Out */}
      <FaceVerifyModal
        isOpen={verifyModalMode !== null}
        mode={verifyModalMode || 'CHECK_IN'}
        hideManualFallback={isMobile}
        onClose={() => setVerifyModalMode(null)}
        onVerified={async (payload) => {
          if (verifyModalMode === 'CHECK_OUT') {
            return submitCheckOutApi(payload);
          }
          return submitCheckInApi(payload);
        }}
        onManualFallback={() => {
          if (verifyModalMode === 'CHECK_OUT') {
            submitCheckOutApi();
          } else {
            submitCheckInApi({ manualFallback: true });
          }
        }}
      />

      {/* Attendance Proof Snapshot Lightbox */}
      {previewPhotoUrl && (
        <div
          onClick={() => setPreviewPhotoUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-2.5 bg-slate-800 border-b border-slate-700 flex items-center justify-between text-xs text-slate-200 font-bold">
              <span>Ảnh chụp đối chiếu Face AI</span>
              <button onClick={() => setPreviewPhotoUrl(null)} className="p-1 hover:text-rose-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={previewPhotoUrl} alt="Attendance Face Proof" className="w-full object-contain max-h-[70vh]" />
          </div>
        </div>
      )}
    </div>
  );
};

