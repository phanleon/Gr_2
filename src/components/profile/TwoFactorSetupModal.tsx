import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Key,
  Copy,
  Check,
  Download,
  AlertTriangle,
  X,
  Lock,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface TwoFactorSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TwoFactorSetupModal: React.FC<TwoFactorSetupModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { token, serverUrl } = useAuth();
  const [isEnabled, setIsEnabled] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [step, setStep] = useState<'status' | 'setup' | 'recovery'>('status');

  // Setup state
  const [secret, setSecret] = useState<string>('');
  const [otpauthUrl, setOtpauthUrl] = useState<string>('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [verifyCode, setVerifyCode] = useState<string>('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<boolean>(false);
  const [copiedCodes, setCopiedCodes] = useState<boolean>(false);

  // Disable state
  const [disablePassword, setDisablePassword] = useState<string>('');
  const [disableError, setDisableError] = useState<string | null>(null);
  const [isDisabling, setIsDisabling] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
    }
  }, [isOpen]);

  const fetchStatus = async () => {
    setLoading(true);
    setVerifyError(null);
    setDisableError(null);
    try {
      const res = await fetch(`${serverUrl}/api/auth/2fa/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setIsEnabled(data.enabled);
      setStep('status');
    } catch (e: any) {
      setVerifyError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStartSetup = async () => {
    setLoading(true);
    setVerifyError(null);
    try {
      const res = await fetch(`${serverUrl}/api/auth/2fa/setup`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setSecret(data.secret);
        setOtpauthUrl(data.otpauthUrl);
        setRecoveryCodes(data.recoveryCodes);
        setStep('setup');
      } else {
        setVerifyError(data.error || 'Không thể tạo khóa 2FA');
      }
    } catch (e: any) {
      setVerifyError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    try {
      const res = await fetch(`${serverUrl}/api/auth/2fa/verify-and-enable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsEnabled(true);
        setStep('recovery');
      } else {
        setVerifyError(data.error || 'Mã xác thực không hợp lệ');
      }
    } catch (e: any) {
      setVerifyError(e.message);
    }
  };

  const handleDisable2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setDisableError(null);
    setIsDisabling(true);
    try {
      const res = await fetch(`${serverUrl}/api/auth/2fa/disable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password: disablePassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsEnabled(false);
        setDisablePassword('');
        setStep('status');
      } else {
        setDisableError(data.error || 'Không thể tắt 2FA');
      }
    } catch (e: any) {
      setDisableError(e.message);
    } finally {
      setIsDisabling(false);
    }
  };

  const handleCopySecret = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(secret);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    }
  };

  const handleCopyRecoveryCodes = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopiedCodes(true);
      setTimeout(() => setCopiedCodes(false), 2000);
    }
  };

  const handleDownloadRecoveryCodes = () => {
    const text = `=== SECURE WORKSPACE 2FA RECOVERY CODES ===\nCreated: ${new Date().toLocaleString()}\nLưu trữ các mã này ở nơi an toàn. Mỗi mã chỉ sử dụng được 1 lần.\n\n` +
      recoveryCodes.map((c, i) => `${i + 1}. ${c}`).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `secure_workspace_recovery_codes_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-800/60 border-b border-slate-700/60 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-purple-500/10 text-purple-400 rounded-xl border border-purple-500/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                Xác Thực 2 Bước (2FA - TOTP)
              </h2>
              <p className="text-[11px] text-slate-400">
                Chuẩn RFC 6238 an toàn tuyệt đối với Google Authenticator / Authy
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3 text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-purple-400" />
              <span className="text-xs">Đang tải trạng thái bảo mật...</span>
            </div>
          ) : step === 'status' ? (
            <div className="space-y-6">
              {isEnabled ? (
                <div className="p-4 bg-emerald-950/40 border border-emerald-800/60 rounded-2xl flex items-start space-x-3.5">
                  <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl shrink-0 mt-0.5">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-emerald-300">
                      Tài khoản được bảo vệ bởi 2FA
                    </h3>
                    <p className="text-[11px] text-emerald-200/80 leading-relaxed">
                      Mỗi khi đăng nhập từ thiết bị mới, bạn sẽ được yêu cầu nhập mã OTP 6 số từ ứng dụng xác thực trên điện thoại.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-amber-950/40 border border-amber-800/60 rounded-2xl flex items-start space-x-3.5">
                  <div className="p-2 bg-amber-500/10 text-amber-400 rounded-xl shrink-0 mt-0.5">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-amber-300">
                      Chưa kích hoạt xác thực 2 bước
                    </h3>
                    <p className="text-[11px] text-amber-200/80 leading-relaxed">
                      Khuyến nghị kích hoạt 2FA để ngăn chặn kẻ gian chiếm đoạt tài khoản ngay cả khi lộ mật khẩu chính.
                    </p>
                  </div>
                </div>
              )}

              {isEnabled ? (
                <form onSubmit={handleDisable2Fa} className="p-4 bg-slate-950/50 border border-slate-800 rounded-2xl space-y-3">
                  <h4 className="text-xs font-semibold text-slate-300 flex items-center space-x-1.5">
                    <Lock className="w-3.5 h-3.5 text-rose-400" />
                    <span>Hủy kích hoạt xác thực 2 bước</span>
                  </h4>
                  {disableError && (
                    <div className="p-2.5 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300">
                      {disableError}
                    </div>
                  )}
                  <input
                    type="password"
                    required
                    placeholder="Nhập mật khẩu tài khoản để xác nhận tắt 2FA..."
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-rose-500"
                  />
                  <button
                    type="submit"
                    disabled={isDisabling}
                    className="w-full py-2 bg-rose-600/80 hover:bg-rose-600 text-white rounded-xl text-xs font-semibold transition"
                  >
                    {isDisabling ? 'Đang xác thực...' : 'Tắt 2FA ngay'}
                  </button>
                </form>
              ) : (
                <button
                  onClick={handleStartSetup}
                  className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-2xl text-xs font-bold transition shadow-lg shadow-purple-900/30 flex items-center justify-center space-x-2"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Bắt đầu thiết lập Google Authenticator</span>
                </button>
              )}
            </div>
          ) : step === 'setup' ? (
            <div className="space-y-5">
              <div className="text-xs text-slate-300 space-y-1">
                <span className="font-bold text-slate-100">Bước 1: Nhập khóa bí mật vào App 2FA</span>
                <p className="text-[11px] text-slate-400">
                  Mở ứng dụng Google Authenticator, Authy, hoặc 1Password trên điện thoại, chọn <b>Thêm tài khoản thủ công</b>:
                </p>
              </div>

              {/* Monospace Secret Key Box */}
              <div className="p-3 bg-slate-950 border border-purple-500/40 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-purple-400 font-mono block">Secret Key (Base32):</span>
                  <span className="text-sm font-mono font-black text-purple-200 tracking-wider">
                    {secret}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopySecret}
                  className="p-2 bg-purple-950 hover:bg-purple-900 text-purple-300 border border-purple-800 rounded-xl text-xs flex items-center space-x-1 transition"
                  title="Sao chép mã"
                >
                  {copiedKey ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              {/* Verify Code Form */}
              <form onSubmit={handleVerify} className="space-y-4 pt-2 border-t border-slate-800">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-100">
                    Bước 2: Nhập mã 6 chữ số từ ứng dụng để kích hoạt
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    autoFocus
                    placeholder="VD: 123456"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full text-center tracking-widest text-lg font-mono px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-purple-300 focus:outline-none focus:border-purple-500"
                  />
                </div>

                {verifyError && (
                  <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300 flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{verifyError}</span>
                  </div>
                )}

                <div className="flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setStep('status')}
                    className="w-1/3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={verifyCode.length !== 6}
                    className="w-2/3 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-900/30"
                  >
                    Xác nhận & Bật 2FA
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* Step Recovery Codes */
            <div className="space-y-5 animate-fade-in">
              <div className="p-3 bg-emerald-950/60 border border-emerald-800 rounded-2xl flex items-center space-x-3">
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-xs font-bold text-emerald-200">
                    Kích hoạt 2FA thành công!
                  </h3>
                  <p className="text-[11px] text-emerald-300/80">
                    Vui lòng lưu lại 8 mã dự phòng khẩn cấp bên dưới nếu bạn làm mất điện thoại:
                  </p>
                </div>
              </div>

              {/* 2-column grid of recovery codes */}
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-950 border border-slate-800 rounded-2xl">
                {recoveryCodes.map((code, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-1.5 bg-slate-900 border border-slate-800/80 rounded-xl font-mono text-xs font-semibold text-purple-300 text-center tracking-wider"
                  >
                    {code}
                  </div>
                ))}
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleCopyRecoveryCodes}
                  className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition"
                >
                  {copiedCodes ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCodes ? 'Đã sao chép!' : 'Sao chép tất cả'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadRecoveryCodes}
                  className="flex-1 py-2 bg-purple-950/80 hover:bg-purple-900 text-purple-200 border border-purple-800 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition"
                >
                  <Download className="w-4 h-4 text-purple-400" />
                  <span>Tải file mã (.txt)</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStep('status');
                  onClose();
                }}
                className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-900/30"
              >
                Hoàn tất & Đóng
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

