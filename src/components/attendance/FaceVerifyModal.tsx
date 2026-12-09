import React, { useEffect, useRef, useState } from 'react';
import {
  ScanFace,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Eye,
  ShieldCheck,
} from 'lucide-react';
import {
  loadFaceAiModels,
  detectFaceAndDescriptor,
  drawFaceLandmarksOverlay,
  captureCompressedSnapshot,
} from '../../utils/faceRecognitionService';

interface FaceVerifyModalProps {
  isOpen: boolean;
  mode: 'CHECK_IN' | 'CHECK_OUT';
  onClose: () => void;
  onVerified: (payload: {
    faceDescriptor: number[];
    livenessPassed: boolean;
    snapshotBase64: string | null;
  }) => Promise<{ ok: boolean; error?: string; confidence?: number }>;
  onManualFallback: () => void;
  hideManualFallback?: boolean;
}

export const FaceVerifyModal: React.FC<FaceVerifyModalProps> = ({
  isOpen,
  mode,
  onClose,
  onVerified,
  onManualFallback,
  hideManualFallback = false,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [stage, setStage] = useState<'loading' | 'scanning' | 'liveness' | 'verifying' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState<string>('Đang nạp mô hình AI nhận diện khuôn mặt...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);

  // Liveness tracking refs (blink EAR drop OR slight head yaw shift)
  const sawOpenEyesRef = useRef<boolean>(false);
  const initialYawRef = useRef<number | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  const stopCamera = () => {
    if (loopTimerRef.current) {
      clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startVerificationFlow = async () => {
    stopCamera();
    setStage('loading');
    setErrorMsg(null);
    setConfidence(null);
    sawOpenEyesRef.current = false;
    initialYawRef.current = null;
    isSubmittingRef.current = false;
    setMessage('Đang nạp mô hình AI 68 điểm mốc...');

    try {
      await loadFaceAiModels();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      setStage('scanning');
      setMessage('Đưa khuôn mặt vào khung oval để AI nhận diện...');

      loopTimerRef.current = setInterval(async () => {
        if (!videoRef.current || isSubmittingRef.current) return;
        try {
          const res = await detectFaceAndDescriptor(videoRef.current);
          if (!res) {
            drawFaceLandmarksOverlay(canvasRef.current, videoRef.current, null);
            setStage('scanning');
            setMessage('Đưa khuôn mặt vào chính giữa khung hình...');
            return;
          }

          // Track liveness: natural eye blink OR slight head turn
          if (initialYawRef.current === null) {
            initialYawRef.current = res.yawRatio;
          }
          if (res.ear >= 0.255) {
            sawOpenEyesRef.current = true;
          }

          const blinked = sawOpenEyesRef.current && res.ear < 0.235;
          const headTurned = Math.abs(res.yawRatio - initialYawRef.current) > 0.085;

          if (!blinked && !headTurned) {
            drawFaceLandmarksOverlay(canvasRef.current, videoRef.current, res, '#f59e0b');
            setStage('liveness');
            setMessage('Đã thấy khuôn mặt! Vui lòng CHỚP MẮT hoặc XOAY NHẸ ĐẦU để xác nhận người thật...');
            return;
          }

          // Liveness Passed! Extract descriptor & snapshot -> verify on server
          isSubmittingRef.current = true;
          drawFaceLandmarksOverlay(canvasRef.current, videoRef.current, res, '#10b981');
          setStage('verifying');
          setMessage('Đang đối chiếu sinh trắc học 128 chiều với Máy Chủ...');

          const snapshotBase64 = captureCompressedSnapshot(videoRef.current, 360);
          const result = await onVerified({
            faceDescriptor: res.descriptor,
            livenessPassed: true,
            snapshotBase64,
          });

          if (result.ok) {
            stopCamera();
            setConfidence(result.confidence || 95);
            setStage('success');
            setMessage(
              mode === 'CHECK_IN'
                ? 'Xác thực thành công! Đã ghi nhận Check-In.'
                : 'Xác thực thành công! Đã ghi nhận Check-Out.'
            );
            setTimeout(() => onClose(), 1200);
          } else {
            isSubmittingRef.current = false;
            sawOpenEyesRef.current = false;
            initialYawRef.current = null;
            setStage('error');
            setErrorMsg(result.error || 'Khuôn mặt không khớp. Vui lòng thử lại.');
          }
        } catch {}
      }, 200);
    } catch (err: any) {
      setStage('error');
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? 'Chưa được cấp quyền Camera. Bạn có thể cấp quyền hoặc dùng Chấm công thủ công.'
          : err?.message || 'Không tìm thấy Camera trên thiết bị này.'
      );
    }
  };

  useEffect(() => {
    if (isOpen) {
      startVerificationFlow();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 md:p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-800 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <ScanFace className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                {mode === 'CHECK_IN' ? 'Quét Khuôn Mặt Điểm Danh Vào Ca' : 'Quét Khuôn Mặt Kết Ca (Check-Out)'}
              </h2>
              <p className="text-[11px] text-slate-400">Chống giả mạo Liveness + Đối chiếu Zero-Trust phía Server</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 overflow-y-auto scroll-touch max-h-[80dvh]">
          <div className="relative aspect-[4/3] w-full bg-slate-950 rounded-2xl overflow-hidden border-2 border-slate-700 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none scale-x-[-1]"
            />

            {/* Oval Guide Ring */}
            <div
              className={`pointer-events-none absolute w-36 h-48 sm:w-48 sm:h-60 rounded-full border-2 border-dashed transition-all ${
                stage === 'liveness'
                  ? 'border-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.35)]'
                  : stage === 'verifying' || stage === 'success'
                  ? 'border-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.45)]'
                  : 'border-sky-400/70'
              }`}
            />

            {(stage === 'loading' || stage === 'verifying') && (
              <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center space-y-2 text-sky-300">
                <RefreshCw className="w-7 h-7 animate-spin" />
                <span className="text-xs font-semibold px-4 text-center">{message}</span>
              </div>
            )}

            {stage === 'success' && (
              <div className="absolute inset-0 bg-emerald-950/90 flex flex-col items-center justify-center space-y-2 text-emerald-300">
                <CheckCircle2 className="w-12 h-12 text-emerald-400" />
                <span className="text-sm font-bold">{message}</span>
                {confidence !== null && (
                  <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-xs font-mono font-bold text-emerald-200">
                    Độ khớp AI: {confidence}%
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Status Prompt */}
          {stage !== 'success' && stage !== 'error' && (
            <div className="p-3 bg-slate-800 border border-slate-700 rounded-2xl flex items-center space-x-2.5 text-xs">
              {stage === 'liveness' ? (
                <Eye className="w-5 h-5 text-amber-400 shrink-0 animate-pulse" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
              )}
              <span className={stage === 'liveness' ? 'text-amber-300 font-semibold' : 'text-slate-200'}>
                {message}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/40 rounded-2xl space-y-2">
              <div className="flex items-start space-x-2 text-xs text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={startVerificationFlow}
                className="w-full min-h-[44px] bg-sky-500 hover:bg-sky-400 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Quét lại khuôn mặt</span>
              </button>
            </div>
          )}

          {/* Controlled Manual Fallback (hidden on mobile Face-ID-only mode) */}
          {!hideManualFallback && (
            <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>Thiết bị không có webcam?</span>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                  onManualFallback();
                }}
                className="text-sky-400 hover:text-sky-300 font-semibold underline min-h-[36px] px-2"
              >
                Chấm công thủ công (gắn nhãn dự phòng)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
