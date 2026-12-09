import React, { useState, useEffect } from 'react';
import {
  Monitor,
  X,
  RefreshCw,
  Copy,
  Check,
  Eye,
  EyeOff,
  Shield,
  ArrowRight,
  AlertCircle,
  Laptop,
} from 'lucide-react';
import { isNativeMobile } from '../../utils/platform';
import { androidRemoteBridge } from '../../utils/androidRemoteBridge';

interface UltraViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnect: (targetClient: any, targetSocketId: string, partnerId: string) => void;
  serverUrl: string;
  token: string;
  currentUser: any;
}

export const UltraViewerModal: React.FC<UltraViewerModalProps> = ({
  isOpen,
  onClose,
  onConnect,
  serverUrl,
  token,
  currentUser,
}) => {
  const isAndroidNative = isNativeMobile();
  const [androidAccessibilityOn, setAndroidAccessibilityOn] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<'connect' | 'host'>('connect');

  // My Credentials
  const [myId, setMyId] = useState<string>('...');
  const [myPass, setMyPass] = useState<string>('••••');
  const [isLoadingMyCreds, setIsLoadingMyCreds] = useState<boolean>(true);
  const [isRefreshingPass, setIsRefreshingPass] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Partner Form State
  const [partnerId, setPartnerId] = useState<string>('');
  const [partnerPass, setPartnerPass] = useState<string>('');
  const [showPartnerPass, setShowPartnerPass] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  // Fetch my credentials
  const fetchMyCredentials = async () => {
    setIsLoadingMyCreds(true);
    try {
      const res = await fetch(`${serverUrl}/api/ultraviewer/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMyId(data.ultra_id || 'Chưa cấp');
        setMyPass(data.ultra_pass || '----');
      }
    } catch (err) {
      console.error('Failed to fetch UltraViewer credentials', err);
    } finally {
      setIsLoadingMyCreds(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchMyCredentials();
      if (isAndroidNative) {
        androidRemoteBridge.getCapabilities().then((caps) => {
          setAndroidAccessibilityOn(caps.accessibilityEnabled);
        });
      }
      setConnectError(null);
      setPartnerId('');
      setPartnerPass('');
    }
  }, [isOpen, serverUrl, token, isAndroidNative]);

  const handleRefreshMyPass = async () => {
    setIsRefreshingPass(true);
    try {
      const res = await fetch(`${serverUrl}/api/ultraviewer/refresh-pass`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMyPass(data.ultra_pass);
      }
    } catch (err) {
      console.error('Failed to refresh UltraViewer pass', err);
    } finally {
      setIsRefreshingPass(false);
    }
  };

  const handleCopy = (text: string, key: string) => {
    if (!text || text === '...') return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handlePartnerIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/[^\d]/g, '').slice(0, 8);
    // Format as "XX XXX XXX"
    let formatted = raw;
    if (raw.length > 5) {
      formatted = `${raw.slice(0, 2)} ${raw.slice(2, 5)} ${raw.slice(5)}`;
    } else if (raw.length > 2) {
      formatted = `${raw.slice(0, 2)} ${raw.slice(2)}`;
    }
    setPartnerId(formatted);
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnectError(null);

    if (!partnerId.trim()) {
      setConnectError('Vui lòng nhập ID máy đối tác');
      return;
    }
    if (!partnerPass.trim()) {
      setConnectError('Vui lòng nhập Mật khẩu máy đối tác');
      return;
    }

    setIsConnecting(true);
    try {
      const res = await fetch(`${serverUrl}/api/ultraviewer/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          partner_id: partnerId,
          partner_password: partnerPass,
          caller_device_type: isAndroidNative ? 'mobile' : 'desktop',
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        onConnect(data.targetClient, data.targetSocketId, data.partner_id);
      } else {
        setConnectError(data.error || 'Kết nối không thành công');
      }
    } catch (err: any) {
      setConnectError(err.message || 'Lỗi kết nối tới máy chủ');
    } finally {
      setIsConnecting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-fade-in">
      <div className="w-full max-w-3xl max-h-[92vh] bg-slate-900 border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col pb-safe">
        {/* Modal Top Header (Compact on Mobile) */}
        <div className="px-4 sm:px-5 py-3 sm:py-4 bg-slate-800 border-b border-slate-700 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30 shrink-0">
              <Monitor className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-100 flex items-center gap-1.5 truncate">
                <span>UltraViewer Pro</span>
                <span className="px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  {isAndroidNative ? '📱 ĐT ↔ ĐT' : '💻 PC ↔ PC'}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {isAndroidNative
                  ? 'Điện thoại kết nối điều khiển Điện thoại bảo mật'
                  : 'Máy tính kết nối điều khiển Máy tính bảo mật'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-slate-900/80 hover:bg-slate-700 text-slate-300 hover:text-slate-100 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile 2-Tab Switcher (Clean single-pane fit on phones!) */}
        <div className="md:hidden grid grid-cols-2 gap-1.5 p-2 bg-slate-950 border-b border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setMobilePane('connect')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              mobilePane === 'connect'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow'
                : 'bg-slate-900 text-slate-400'
            }`}
          >
            🎮 Điều khiển máy khác
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('host')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              mobilePane === 'host'
                ? 'bg-gradient-to-r from-cyan-600 to-sky-600 text-white shadow'
                : 'bg-slate-900 text-slate-400'
            }`}
          >
            📱 ID máy của bạn
          </button>
        </div>

        {/* 2-Pane Responsive Body (Tabbed on Phone, Side-by-Side on Desktop) */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 md:divide-x divide-slate-800 bg-slate-900">
          {/* Left Pane: Allow Remote Control (Your Device ID & Password) */}
          <div className={`${mobilePane === 'host' ? 'flex' : 'hidden md:flex'} p-4 sm:p-6 space-y-4 bg-gradient-to-b from-slate-900/80 to-slate-950/60 flex-col justify-between`}>
            <div className="space-y-3.5">
              <div className="flex items-center space-x-2 text-cyan-400">
                <Laptop className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Cho phép điều khiển (Thiết bị này)
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Gửi ID &amp; Mật khẩu này cho điện thoại hoặc PC khác để kết nối vào thiết bị của bạn.
              </p>

              {/* Your ID */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-400 block">ID của bạn:</label>
                <div className="flex items-center space-x-2">
                  <div className="flex-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl font-mono text-xl font-black text-cyan-300 tracking-wider flex items-center justify-center">
                    {isLoadingMyCreds ? '...' : myId}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(myId, 'my_id')}
                    className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition"
                    title="Sao chép ID"
                  >
                    {copiedKey === 'my_id' ? (
                      <Check className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Copy className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Your Password / PIN */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-400 block">Mật khẩu của bạn:</label>
                <div className="flex items-center space-x-2">
                  <div className="flex-1 px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl font-mono text-xl font-black text-amber-300 tracking-widest flex items-center justify-center">
                    {isLoadingMyCreds ? '••••' : myPass}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(myPass, 'my_pass')}
                    className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition"
                    title="Sao chép Mật khẩu"
                  >
                    {copiedKey === 'my_pass' ? (
                      <Check className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Copy className="w-5 h-5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleRefreshMyPass}
                    disabled={isRefreshingPass}
                    className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition"
                    title="Đổi mật khẩu ngẫu nhiên mới"
                  >
                    <RefreshCw className={`w-5 h-5 text-purple-400 ${isRefreshingPass ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Native Android Remote Host Permission & Optional Add-on Card */}
              {isAndroidNative && (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-2 ${
                    androidAccessibilityOn
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                      : 'bg-sky-950/60 border-sky-500/40 text-sky-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold">
                      {androidAccessibilityOn
                        ? '✅ Sẵn sàng nhận điều khiển từ xa (ĐT ↔ ĐT)'
                        : '📦 Gói mở rộng Điều khiển cảm ứng (Tùy chọn)'}
                    </div>
                    <div className="text-[10px] opacity-85 mt-0.5 leading-relaxed">
                      {androidAccessibilityOn
                        ? 'Điện thoại khác có thể chạm, vuốt và điều hướng máy này từ xa.'
                        : 'Bản chính đã lược bỏ quyền Trợ năng để cài đặt mượt. Nếu cần máy khác chạm/vuốt điện thoại này, tải gói mở rộng Host bên dưới.'}
                    </div>
                  </div>
                  {!androidAccessibilityOn && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={`${serverUrl}/api/downloads/remote-host-apk`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-bold text-[11px] shrink-0"
                      >
                        ⬇ Tải gói Host mở rộng
                      </a>
                      <button
                        type="button"
                        onClick={() => androidRemoteBridge.openAccessibilitySettings()}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-200 font-semibold text-[11px] shrink-0"
                      >
                        ⚙️ Mở Trợ năng
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Connection Status Badge */}
            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-400">Trạng thái:</span>
              <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Sẵn sàng kết nối</span>
              </span>
            </div>
          </div>

          {/* Right Pane: Control Remote Computer / Phone */}
          <div className={`${mobilePane === 'connect' ? 'flex' : 'hidden md:flex'} p-4 sm:p-6 space-y-4 bg-slate-900 flex-col justify-between`}>
            <form onSubmit={handleConnectSubmit} className="space-y-4">
              <div className="flex items-center space-x-2 text-purple-400">
                <Shield className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Điều khiển máy tính khác (Đối tác)
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Nhập ID và Mật khẩu của máy tính đối tác mà bạn muốn kết nối điều khiển hỗ trợ.
              </p>

              {connectError && (
                <div className="p-3 bg-rose-950/80 border border-rose-800/80 rounded-xl text-xs text-rose-300 flex items-start space-x-2 animate-fade-in leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{connectError}</span>
                </div>
              )}

              {/* Partner ID Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-400 block">ID Đối tác:</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={partnerId}
                  onChange={handlePartnerIdChange}
                  placeholder="VD: 30 000 003"
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl font-mono text-base font-bold text-slate-100 tracking-wider placeholder:text-slate-600 focus:outline-none focus:border-purple-500"
                />
              </div>

              {/* Partner Password Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-400 block">Mật khẩu Đối tác:</label>
                <div className="relative">
                  <input
                    type={showPartnerPass ? 'text' : 'password'}
                    required
                    value={partnerPass}
                    onChange={(e) => setPartnerPass(e.target.value)}
                    placeholder="Nhập 4 số PIN..."
                    className="w-full px-4 py-2.5 pr-10 bg-slate-950 border border-slate-700 rounded-xl font-mono text-base font-bold text-slate-100 tracking-widest placeholder:text-slate-600 focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPartnerPass(!showPartnerPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition"
                    title={showPartnerPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPartnerPass ? (
                      <EyeOff className="w-4 h-4 text-purple-400" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Connect Button */}
              <button
                type="submit"
                disabled={isConnecting}
                className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-blue-900/30 flex items-center justify-center space-x-2"
              >
                {isConnecting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Đang kết nối tới đối tác...</span>
                  </>
                ) : (
                  <>
                    <span>Bắt đầu điều khiển</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
              <span>Mã hóa WebRTC E2EE + Zero-Trust</span>
              <span>UltraViewer Core v2.0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

