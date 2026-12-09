import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  X,
  RefreshCw,
  AlertCircle,
  ScanFace,
  Sparkles,
} from 'lucide-react';
import {
  loadFaceAiModels,
  detectFaceAndDescriptor,
  drawFaceLandmarksOverlay,
  captureCompressedSnapshot,
} from '../../utils/faceRecognitionService';

interface FaceEnrollModalProps {
  isOpen: boolean;
  onClose: () => void;
  serverUrl: string;
  token: string;
  onEnrolled: () => void;
}

const ENROLL_STEPS = [
  { title: 'Góc 1/3: Nhìn thẳng vào camera', hint: 'Giữ yên khuôn mặt trong khung oval, hệ thống sẽ tự động quét và chụp.' },
  { title: 'Góc 2/3: Hơi nghiêng mặt sang trái', hint: 'Xoay nhẹ mặt sang trái ~15°, hệ thống sẽ tự động chụp.' },
  { title: 'Góc 3/3: Hơi nghiêng mặt sang phải', hint: 'Xoay nhẹ mặt sang phải ~15° để hoàn tất đăng ký.' },
];

const FRAMES_TO_LOCK = 4; // ~0.85s steady detection before auto-capture
const COOLDOWN_MS = 850; // Short pause between angles so user can adjust pose

export const FaceEnrollModal: React.FC<FaceEnrollModalProps> = ({
  isOpen,
  onClose,
  serverUrl,
  token,
  onEnrolled,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<'loading_models' | 'ready' | 'saving' | 'done' | 'error'>('loading_models');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState<boolean>(false);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [capturedCount, setCapturedCount] = useState<number>(0);
  const [stepProgress, setStepProgress] = useState<number>(0); // 0..100 for current angle
  const [flashText, setFlashText] = useState<string | null>(null);

  // Refs for real-time auto-scan loop (avoid stale closures)
  const stepIndexRef = useRef<number>(0);
  const descriptorsRef = useRef<number[][]>([]);
  const referencePhotoRef = useRef<string | null>(null);
  const steadyFramesRef = useRef<number>(0);
  const cooldownUntilRef = useRef<number>(0);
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

  const submitEnrollment = async (descriptors: number[][], photo: string | null) => {
    setStatus('saving');
    stopCamera();
    try {
      const res = await fetch(`${serverUrl}/api/attendance/face/enroll`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          descriptors,
          referencePhotoBase64: photo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        isSubmittingRef.current = false;
        setStatus('error');
        setErrorMsg(data.error || 'Đăng ký khuôn mặt thất bại. Vui lòng thử lại.');
        return;
      }

      setStatus('done');
      onEnrolled();
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err: any) {
      isSubmittingRef.current = false;
      setStatus('error');
      setErrorMsg(err.message || 'Lỗi kết nối máy chủ khi lưu hồ sơ Face ID.');
    }
  };

  const startAutoScan = () => {
    stopCamera();
    setStatus('loading_models');
    setErrorMsg(null);
    setFaceDetected(false);
    setStepIndex(0);
    setCapturedCount(0);
    setStepProgress(0);
    setFlashText(null);

    stepIndexRef.current = 0;
    descriptorsRef.current = [];
    referencePhotoRef.current = null;
    steadyFramesRef.current = 0;
    cooldownUntilRef.current = 0;
    isSubmittingRef.current = false;

    let cancelled = false;

    const init = async () => {
      try {
        await loadFaceAiModels();
        if (cancelled) return;

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus('ready');

        // Auto-scan & auto-capture loop (every 210ms)
        loopTimerRef.current = setInterval(async () => {
          if (!videoRef.current || cancelled || isSubmittingRef.current) return;
          try {
            const res = await detectFaceAndDescriptor(videoRef.current);
            if (cancelled || isSubmittingRef.current) return;

            if (!res || res.score < 0.5) {
              setFaceDetected(false);
              steadyFramesRef.current = Math.max(0, steadyFramesRef.current - 1);
              setStepProgress(Math.round((steadyFramesRef.current / FRAMES_TO_LOCK) * 100));
              drawFaceLandmarksOverlay(canvasRef.current, videoRef.current, null);
              return;
            }

            setFaceDetected(true);
            const now = Date.now();
            const inCooldown = now < cooldownUntilRef.current;

            drawFaceLandmarksOverlay(
              canvasRef.current,
              videoRef.current,
              res,
              inCooldown ? '#10b981' : '#38bdf8'
            );

            if (inCooldown) return;

            steadyFramesRef.current += 1;
            const pct = Math.min(100, Math.round((steadyFramesRef.current / FRAMES_TO_LOCK) * 100));
            setStepProgress(pct);

            // Auto-capture once face is locked steady
            if (steadyFramesRef.current >= FRAMES_TO_LOCK) {
              steadyFramesRef.current = 0;
              setStepProgress(0);

              const currentIdx = stepIndexRef.current;
              descriptorsRef.current = [...descriptorsRef.current, res.descriptor];

              if (currentIdx === 0 && videoRef.current) {
                referencePhotoRef.current = captureCompressedSnapshot(videoRef.current, 360);
              }

              const newCount = descriptorsRef.current.length;
              setCapturedCount(newCount);
              setFlashText(`✓ Đã tự động chụp góc ${newCount}/3`);
              setTimeout(() => setFlashText(null), 700);

              if (currentIdx < ENROLL_STEPS.length - 1) {
                stepIndexRef.current = currentIdx + 1;
                setStepIndex(currentIdx + 1);
                cooldownUntilRef.current = Date.now() + COOLDOWN_MS;
              } else {
                // All 3 angles auto-captured -> save immediately
                isSubmittingRef.current = true;
                await submitEnrollment(descriptorsRef.current, referencePhotoRef.current);
              }
            }
          } catch {}
        }, 210);
      } catch (err: any) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err?.name === 'NotAllowedError'
              ? 'Bạn chưa cấp quyền Camera. Vui lòng cho phép truy cập Camera để đăng ký khuôn mặt.'
              : err?.message || 'Không thể khởi động Camera hoặc tải mô hình AI.'
          );
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      stopCamera();
    };
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    const cleanup = startAutoScan();
    return cleanup;
  }, [isOpen]);

  if (!isOpen) return null;

  const currentStep = ENROLL_STEPS[stepIndex] || ENROLL_STEPS[0];
  const overallPct = Math.min(
    100,
    Math.round(((capturedCount + stepProgress / 100) / ENROLL_STEPS.length) * 100)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-2.5 sm:p-4">
      <div className="w-full max-w-lg max-h-[92dvh] bg-slate-900 border border-slate-700 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 sm:px-5 sm:py-4 bg-slate-800 border-b border-slate-700 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 shrink-0">
              <ScanFace className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                Đăng Ký Khuôn Mặt Tự Động (Face ID AI)
              </h2>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                Tự động quét 68 điểm mốc & chụp không cần bấm nút
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-700 text-slate-300 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 overflow-y-auto scroll-touch">
          {/* Progress Steps (3 segments) */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-2">
              {ENROLL_STEPS.map((_, idx) => (
                <div key={idx} className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      idx < capturedCount
                        ? 'bg-emerald-400 w-full'
                        : idx === stepIndex
                        ? 'bg-sky-400'
                        : 'w-0'
                    }`}
                    style={
                      idx === stepIndex && idx >= capturedCount
                        ? { width: `${Math.max(12, stepProgress)}%` }
                        : undefined
                    }
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
              <span>Tiến độ quét tự động</span>
              <span className="font-mono text-emerald-400">{status === 'done' ? '100%' : `${overallPct}%`}</span>
            </div>
          </div>

          {/* Camera Preview with 68-Landmark AI Overlay */}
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

            {/* Oval Guide */}
            {status !== 'done' && (
              <div
                className={`pointer-events-none absolute w-36 h-48 sm:w-48 sm:h-60 rounded-full border-[3px] border-dashed transition-all duration-200 ${
                  flashText
                    ? 'border-emerald-400 scale-105 shadow-[0_0_35px_rgba(16,185,129,0.55)]'
                    : faceDetected
                    ? 'border-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.35)]'
                    : 'border-slate-500/70'
                }`}
              />
            )}

            {/* Auto-capture flash badge */}
            {flashText && status === 'ready' && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-emerald-500 text-white text-xs font-bold shadow-xl flex items-center space-x-1.5 animate-fade-in whitespace-nowrap">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{flashText}</span>
              </div>
            )}

            {status === 'loading_models' && (
              <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center space-y-2 text-sky-400">
                <RefreshCw className="w-7 h-7 animate-spin" />
                <span className="text-xs font-semibold">Đang nạp mô hình AI 68 điểm mốc...</span>
              </div>
            )}

            {status === 'saving' && (
              <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center space-y-2 text-emerald-400">
                <RefreshCw className="w-7 h-7 animate-spin" />
                <span className="text-xs font-semibold">Đang mã hóa & lưu hồ sơ Face ID...</span>
              </div>
            )}

            {status === 'done' && (
              <div className="absolute inset-0 bg-emerald-950/95 flex flex-col items-center justify-center space-y-3 text-center px-4 animate-fade-in">
                <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center shadow-[0_0_40px_rgba(16,185,129,0.5)]">
                  <CheckCircle2 className="w-12 h-12 text-emerald-400" />
                </div>
                <div className="space-y-1">
                  <div className="text-base font-black text-emerald-300">Đăng ký thành công!</div>
                  <div className="text-xs text-emerald-200/80">
                    Đã lưu 3 góc khuôn mặt chuẩn AI — Sẵn sàng quét vào ca
                  </div>
                </div>
              </div>
            )}

            {/* Live AI detection pill */}
            {status === 'ready' && (
              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-slate-900/85 border border-slate-700 text-[11px] font-semibold flex items-center space-x-1.5">
                <span className={`w-2 h-2 rounded-full ${faceDetected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                <span className={faceDetected ? 'text-emerald-300' : 'text-amber-300'}>
                  {faceDetected
                    ? `Đang tự động quét góc ${stepIndex + 1}/3...`
                    : 'Đưa khuôn mặt vào khung oval'}
                </span>
              </div>
            )}
          </div>

          {/* Instruction Banner (Hands-free guidance) */}
          {status === 'ready' && (
            <div className="p-3 bg-slate-800 border border-slate-700 rounded-2xl text-center space-y-1">
              <div className="text-xs font-bold text-sky-300 flex items-center justify-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{currentStep.title}</span>
              </div>
              <p className="text-[11px] text-slate-400">{currentStep.hint}</p>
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
                onClick={startAutoScan}
                className="w-full min-h-[44px] bg-sky-500 hover:bg-sky-400 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Quét lại khuôn mặt</span>
              </button>
            </div>
          )}

          {status === 'done' && (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] bg-emerald-500 hover:bg-emerald-400 text-white rounded-2xl text-sm font-bold flex items-center justify-center space-x-2 shadow-lg shadow-emerald-950/40 transition"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>Hoàn tất</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
