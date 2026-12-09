import React, { useEffect, useRef, useState } from 'react';
import {
  Monitor,
  X,
  Maximize,
  Minimize,
  RefreshCw,
  Zap,
  Shield,
  Activity,
  AlertTriangle,
  Clipboard,
  Send,
  Paperclip,
  Sliders,
  Check,
  Keyboard,
} from 'lucide-react';
import { LOW_LATENCY_RTC_CONFIG } from '../../constants/webrtc';

interface UltraViewerCanvasProps {
  sessionId: string;
  targetClient: { id: string; full_name: string; username: string };
  targetSocketId: string;
  partnerId?: string;
  isOpen: boolean;
  onClose: () => void;
  socket: any;
}

export const UltraViewerCanvas: React.FC<UltraViewerCanvasProps> = ({
  sessionId,
  targetClient,
  targetSocketId,
  partnerId,
  isOpen,
  onClose,
  socket,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [latency, setLatency] = useState<number>(24);
  const [fps, setFps] = useState<number>(30);
  const [streamMode, setStreamMode] = useState<'webrtc' | 'websocket_jpeg'>('webrtc');
  const [resolution, setResolution] = useState<{ width: number; height: number }>({ width: 1920, height: 1080 });

  // UltraViewer Pro Features: Clipboard Sync, Quality Mode & File Transfer
  const [qualityMode, setQualityMode] = useState<'low' | 'medium' | 'high'>('medium');
  const [isClipboardOpen, setIsClipboardOpen] = useState(false);
  const [clipboardText, setClipboardText] = useState('');
  const [clipboardSent, setClipboardSent] = useState(false);
  const [transferStatus, setTransferStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSendClipboard = () => {
    if (!clipboardText.trim()) return;
    socket.emit('desktop:clipboard_sync', {
      targetSocketId,
      text: clipboardText,
    });
    setClipboardSent(true);
    setTimeout(() => setClipboardSent(false), 2000);
  };

  const handleChangeQuality = (mode: 'low' | 'medium' | 'high') => {
    setQualityMode(mode);
    const targetFps = mode === 'high' ? 60 : mode === 'medium' ? 30 : 15;
    socket.emit('desktop:quality_change', {
      targetSocketId,
      quality: mode,
      fps: targetFps,
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      alert('Vui lòng chọn file dưới 25MB để truyền trực tiếp trong phiên UltraViewer.');
      return;
    }

    setTransferStatus(`Đang gửi ${file.name}...`);
    const reader = new FileReader();
    reader.onload = () => {
      const base64Data = (reader.result as string).split(',')[1];
      socket.emit('desktop:file_transfer', {
        targetSocketId,
        fileData: base64Data,
        fileName: file.name,
        fileSize: file.size,
      });
      setTransferStatus(`Đã gửi ${file.name} thành công!`);
      setTimeout(() => setTransferStatus(null), 3000);
    };
    reader.readAsDataURL(file);
  };

  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const inputDcRef = useRef<RTCDataChannel | null>(null);
  const webrtcLockedRef = useRef<boolean>(false);
  const [isP2pUdp, setIsP2pUdp] = useState<boolean>(false);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const pendingMoveRef = useRef<any>(null);
  const moveRafRef = useRef<number>(0);

  // Ultra-Low-Latency Input Dispatcher: P2P WebRTC UDP DataChannel first (<35ms), Socket.IO fallback!
  const dispatchInput = (payload: any) => {
    const dc = inputDcRef.current;
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify(payload));
        return;
      } catch {}
    }
    socket.emit('desktop:input_event', {
      targetSocketId,
      event: payload,
    });
  };

  // 60Hz rAF Input Coalescing for smooth zero-drift mouse/touch movement
  const dispatchMoveCoalesced = (payload: any) => {
    pendingMoveRef.current = payload;
    if (!moveRafRef.current) {
      moveRafRef.current = requestAnimationFrame(() => {
        moveRafRef.current = 0;
        if (pendingMoveRef.current) {
          dispatchInput(pendingMoveRef.current);
          pendingMoveRef.current = null;
        }
      });
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    // 1. Establish Ultra-Low-Latency WebRTC connection for Remote Desktop stream
    webrtcLockedRef.current = false;
    const pc = new RTCPeerConnection(LOW_LATENCY_RTC_CONFIG);
    peerConnection.current = pc;

    pc.ontrack = (event) => {
      console.log('[UltraViewer] Received WebRTC hardware video track — locking low-latency P2P mode!');
      webrtcLockedRef.current = true;
      setStreamMode('webrtc');
      // Minimize WebRTC jitter buffer delay for instant interactive control
      try {
        const receiver = event.receiver as any;
        if (receiver && 'playoutDelayHint' in receiver) {
          receiver.playoutDelayHint = 0;
        }
      } catch {}
      if (videoRef.current) {
        videoRef.current.srcObject = event.streams[0];
        videoRef.current.play().catch(() => {});
      }
    };

    pc.ondatachannel = (event) => {
      const dc = event.channel;
      inputDcRef.current = dc;
      dc.onopen = () => setIsP2pUdp(true);
      dc.onclose = () => {
        setIsP2pUdp(false);
        if (inputDcRef.current === dc) inputDcRef.current = null;
      };
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('webrtc:ice_candidate', {
          toSocketId: targetSocketId,
          candidate: event.candidate,
        });
      }
    };

    const handleOffer = async ({ fromSocketId, offer }: any) => {
      if (fromSocketId !== targetSocketId) return;
      try {
        console.log('[UltraViewer] Received WebRTC offer from host machine, creating answer...');
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', {
          toSocketId: targetSocketId,
          answer,
        });
      } catch (err) {
        console.warn('[UltraViewer] WebRTC answer error (WebSocket fallback active):', err);
      }
    };

    const handleIceCandidate = async ({ fromSocketId, candidate }: any) => {
      if (fromSocketId !== targetSocketId || !candidate) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('[UltraViewer] addIceCandidate error:', err);
      }
    };

    const handleTerminate = () => {
      console.log('[UltraViewer] Remote host ended the session.');
      onClose();
    };

    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:ice_candidate', handleIceCandidate);
    socket.on('desktop:terminate_control', handleTerminate);

    // Immediately trigger target host to begin screen capture & streaming!
    socket.emit('desktop:start_remote_session', {
      targetSocketId,
      partnerId,
    });

    // 2. WebSocket JPEG frame fallback handler
    let frameCount = 0;
    const fpsTimer = setInterval(() => {
      setFps(frameCount);
      frameCount = 0;
    }, 1000);

    const handleFrameData = ({ frameBase64, timestamp }: { frameBase64: string; timestamp: number }) => {
      // NEVER downgrade back to JPEG once WebRTC hardware video is locked!
      if (webrtcLockedRef.current) return;
      setStreamMode('websocket_jpeg');
      frameCount++;
      const img = new Image();
      img.onload = () => {
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          if (ctx) {
            if (canvasRef.current.width !== img.width || canvasRef.current.height !== img.height) {
              canvasRef.current.width = img.width;
              canvasRef.current.height = img.height;
              setResolution({ width: img.width, height: img.height });
            }
            ctx.drawImage(img, 0, 0);
          }
        }
        // Immediately ACK frame so Host sends next fresh frame with ZERO queue buildup!
        socket.emit('desktop:frame_ack', { targetSocketId, timestamp });
      };
      img.onerror = () => {
        socket.emit('desktop:frame_ack', { targetSocketId, timestamp });
      };
      img.src = `data:image/jpeg;base64,${frameBase64}`;
    };

    socket.on('desktop:frame_data', handleFrameData);

    // Latency Ping
    const pingTimer = setInterval(() => {
      const start = Date.now();
      socket.emit('ping', () => {
        setLatency(Date.now() - start);
      });
    }, 3000);

    return () => {
      socket.off('desktop:frame_data', handleFrameData);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:ice_candidate', handleIceCandidate);
      socket.off('desktop:terminate_control', handleTerminate);
      socket.emit('desktop:terminate_control', { targetSocketId });
      clearInterval(fpsTimer);
      clearInterval(pingTimer);
      if (moveRafRef.current) {
        cancelAnimationFrame(moveRafRef.current);
        moveRafRef.current = 0;
      }
      if (inputDcRef.current) {
        try { inputDcRef.current.close(); } catch {}
        inputDcRef.current = null;
      }
      setIsP2pUdp(false);
      if (peerConnection.current) {
        peerConnection.current.close();
        peerConnection.current = null;
      }
    };
  }, [isOpen, targetSocketId]);

  // Dispatch Mouse Event to Target Machine via Socket
  const sendMouseEvent = (
    type: 'mouse_move' | 'mouse_down' | 'mouse_up' | 'mouse_wheel',
    e: React.MouseEvent<HTMLDivElement> | React.WheelEvent<HTMLDivElement>,
    extra?: any
  ) => {
    const el = containerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    const payload = {
      type,
      xRatio,
      yRatio,
      button: e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left',
      ...extra,
    };

    if (type === 'mouse_move') {
      dispatchMoveCoalesced(payload);
    } else {
      dispatchInput(payload);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    sendMouseEvent('mouse_wheel', e, { deltaY: e.deltaY });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    dispatchInput({
      type: 'key_down',
      vkCode: e.keyCode,
      key: e.key,
    });
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    dispatchInput({
      type: 'key_up',
      vkCode: e.keyCode,
      key: e.key,
    });
  };

  // Mobile Touch & Virtual Keyboard State
  const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState<boolean>(false);
  const [mobileKeyBuffer, setMobileKeyBuffer] = useState<string>('');
  const [touchRipple, setTouchRipple] = useState<{ x: number; y: number; label: string } | null>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const touchStartRef = useRef<{ x: number; y: number; xRatio: number; yRatio: number; time: number } | null>(null);
  const touchMovedRef = useRef<boolean>(false);
  const longPressFiredRef = useRef<boolean>(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getTouchRatios = (touch: React.Touch) => {
    const el = containerRef.current;
    if (!el) return { xRatio: 0.5, yRatio: 0.5, localX: 0, localY: 0 };
    const rect = el.getBoundingClientRect();
    const localX = touch.clientX - rect.left;
    const localY = touch.clientY - rect.top;
    return {
      xRatio: Math.max(0, Math.min(1, localX / rect.width)),
      yRatio: Math.max(0, Math.min(1, localY / rect.height)),
      localX,
      localY,
    };
  };

  const emitRemoteMouse = (
    type: 'mouse_move' | 'mouse_down' | 'mouse_up',
    xRatio: number,
    yRatio: number,
    button: 'left' | 'right' | 'middle' = 'left'
  ) => {
    const payload = { type, xRatio, yRatio, button };
    if (type === 'mouse_move') {
      dispatchMoveCoalesced(payload);
    } else {
      dispatchInput(payload);
    }
  };

  const triggerTouchRipple = (x: number, y: number, label: string) => {
    setTouchRipple({ x, y, label });
    setTimeout(() => setTouchRipple(null), 500);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const { xRatio, yRatio, localX, localY } = getTouchRatios(touch);

    touchStartRef.current = { x: touch.clientX, y: touch.clientY, xRatio, yRatio, time: Date.now() };
    touchMovedRef.current = false;
    longPressFiredRef.current = false;

    // Move remote cursor immediately to touched coordinate
    emitRemoteMouse('mouse_move', xRatio, yRatio, 'left');

    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      if (!touchMovedRef.current && touchStartRef.current) {
        longPressFiredRef.current = true;
        emitRemoteMouse('mouse_down', xRatio, yRatio, 'right');
        setTimeout(() => emitRemoteMouse('mouse_up', xRatio, yRatio, 'right'), 50);
        triggerTouchRipple(localX, localY, 'Right Click');
      }
    }, 520);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const { xRatio, yRatio } = getTouchRatios(touch);

    if (touchStartRef.current) {
      const dx = Math.abs(touch.clientX - touchStartRef.current.x);
      const dy = Math.abs(touch.clientY - touchStartRef.current.y);
      if (dx > 8 || dy > 8) {
        touchMovedRef.current = true;
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
      }
    }

    emitRemoteMouse('mouse_move', xRatio, yRatio, 'left');
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    if (!touchMovedRef.current && !longPressFiredRef.current && touchStartRef.current) {
      const { xRatio, yRatio } = touchStartRef.current;
      const changed = e.changedTouches[0];
      const { localX, localY } = changed ? getTouchRatios(changed) : { localX: 0, localY: 0 };
      emitRemoteMouse('mouse_down', xRatio, yRatio, 'left');
      setTimeout(() => emitRemoteMouse('mouse_up', xRatio, yRatio, 'left'), 40);
      triggerTouchRipple(localX, localY, 'Click');
    }

    touchStartRef.current = null;
  };

  const handleToggleMobileKeyboard = () => {
    const next = !isMobileKeyboardOpen;
    setIsMobileKeyboardOpen(next);
    if (next) {
      setTimeout(() => mobileInputRef.current?.focus(), 60);
    } else {
      mobileInputRef.current?.blur();
    }
  };

  const dispatchVirtualKey = (key: string, vkCode: number) => {
    socket.emit('desktop:input_event', {
      targetSocketId,
      event: { type: 'key_down', vkCode, key },
    });
    setTimeout(() => {
      socket.emit('desktop:input_event', {
        targetSocketId,
        event: { type: 'key_up', vkCode, key },
      });
    }, 30);
  };

  const handleMobileKeyboardInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val.length > 0) {
      for (const ch of val) {
        const code = ch.toUpperCase().charCodeAt(0);
        dispatchVirtualKey(ch, code);
      }
    }
    setMobileKeyBuffer('');
  };

  const handleMobileKeyboardSpecialKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      dispatchVirtualKey('Backspace', 8);
    } else if (e.key === 'Enter') {
      dispatchVirtualKey('Enter', 13);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      dispatchVirtualKey('Tab', 9);
    } else if (e.key === 'Escape') {
      dispatchVirtualKey('Escape', 27);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-0 sm:p-2">
      <div className="flex flex-col w-full h-full sm:max-w-7xl sm:max-h-[95vh] bg-slate-950 sm:border border-slate-800 rounded-none sm:rounded-2xl shadow-2xl overflow-hidden pt-safe pb-safe">
        {/* Top Header Control Ribbon (Ultra-Compact Mobile Fit) */}
        <div className="flex items-center justify-between px-2.5 sm:px-4 py-1.5 sm:py-2.5 bg-slate-900 border-b border-slate-800 select-none gap-2 shrink-0">
          <div className="flex items-center space-x-2 min-w-0">
            <div className="p-1.5 bg-blue-500/15 text-blue-400 rounded-lg shrink-0">
              <Monitor className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-slate-100 text-xs sm:text-sm truncate">{targetClient.full_name}</span>
                <span className="hidden sm:inline px-2 py-0.5 text-[10px] font-medium bg-blue-900/60 text-blue-300 rounded-full border border-blue-500/30 shrink-0">
                  {streamMode === 'webrtc' ? 'WebRTC P2P' : 'Stream'}
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-slate-400 truncate">
                {partnerId ? `ID: ${partnerId}` : targetClient.username}
              </p>
            </div>
          </div>

          {/* Center Info Badges */}
          <div className="hidden md:flex items-center space-x-3 text-xs text-slate-300">
            <div className="flex items-center space-x-1.5 px-2.5 py-1 bg-slate-950 rounded-md border border-slate-800">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>{latency} ms</span>
            </div>
            <div className="flex items-center space-x-1.5 px-2.5 py-1 bg-slate-950 rounded-md border border-slate-800">
              <Zap className="w-3.5 h-3.5 text-yellow-400" />
              <span>{fps} FPS</span>
            </div>
            <div className="px-2.5 py-1 bg-slate-950 rounded-md border border-slate-800 text-slate-400">
              {resolution.width} x {resolution.height}
            </div>
            <div className="flex items-center space-x-1 px-2.5 py-1 bg-amber-950/60 border border-amber-800/60 text-amber-300 rounded-md">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Máy đích nhấn F12 để ngắt ngay</span>
            </div>
          </div>

          {/* Right Action Buttons */}
          <div className="flex items-center space-x-2">
            {/* Quality Selector */}
            <div className="hidden sm:flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-[11px]">
              <button
                onClick={() => handleChangeQuality('low')}
                className={`px-2 py-0.5 rounded transition ${qualityMode === 'low' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'}`}
                title="Tiết kiệm mạng 4G"
              >
                15fps
              </button>
              <button
                onClick={() => handleChangeQuality('medium')}
                className={`px-2 py-0.5 rounded transition ${qualityMode === 'medium' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'}`}
                title="Chuẩn cân bằng"
              >
                30fps
              </button>
              <button
                onClick={() => handleChangeQuality('high')}
                className={`px-2 py-0.5 rounded transition ${qualityMode === 'high' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'}`}
                title="Mượt mà độ nét cao"
              >
                60fps
              </button>
            </div>

            {/* Virtual Keyboard Toggle (Compact on Mobile) */}
            <button
              onClick={handleToggleMobileKeyboard}
              className={`h-9 w-9 sm:min-h-[40px] sm:min-w-[40px] sm:px-2.5 rounded-xl border text-xs flex items-center justify-center space-x-1 transition ${
                isMobileKeyboardOpen
                  ? 'bg-sky-500 text-white border-sky-400'
                  : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
              }`}
              title="Bật/tắt bàn phím ảo"
            >
              <Keyboard className="w-4 h-4" />
              <span className="hidden md:inline">Bàn phím</span>
            </button>

            {/* Clipboard Sync Button */}
            <button
              onClick={() => setIsClipboardOpen(!isClipboardOpen)}
              className={`h-9 w-9 sm:min-h-[40px] sm:min-w-[40px] sm:px-2 rounded-xl border text-xs flex items-center justify-center space-x-1 transition ${
                isClipboardOpen
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
              title="Đồng bộ Clipboard"
            >
              <Clipboard className="w-4 h-4 text-sky-400" />
              <span className="hidden md:inline">Clipboard</span>
            </button>

            {/* Direct File Transfer */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="h-9 w-9 sm:min-h-[40px] sm:min-w-[40px] sm:px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs flex items-center justify-center space-x-1 transition"
              title="Gửi file"
            >
              <Paperclip className="w-4 h-4 text-emerald-400" />
              <span className="hidden md:inline">Gửi File</span>
            </button>

            <button
              onClick={toggleFullscreen}
              className="hidden sm:flex h-10 w-10 items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-xl transition"
              title={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>

            <button
              onClick={onClose}
              className="h-9 px-2.5 sm:h-10 sm:px-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1 transition shrink-0"
              title="Ngắt kết nối"
            >
              <X className="w-4 h-4" />
              <span>Ngắt</span>
            </button>
          </div>
        </div>

        {/* Quick Clipboard Bar */}
        {isClipboardOpen && (
          <div className="px-4 py-2 bg-slate-900/95 border-b border-purple-500/30 flex items-center space-x-2">
            <Clipboard className="w-4 h-4 text-purple-400 shrink-0" />
            <input
              type="text"
              value={clipboardText}
              onChange={(e) => setClipboardText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSendClipboard();
              }}
              placeholder="Nhập hoặc dán chữ vào đây rồi bấm Gửi Clipboard sang máy đích..."
              className="flex-1 px-3 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-purple-500"
            />
            <button
              onClick={handleSendClipboard}
              disabled={clipboardSent}
              className="px-3 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 transition"
            >
              {clipboardSent ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
              <span>{clipboardSent ? 'Đã gửi!' : 'Gửi Clipboard'}</span>
            </button>
          </div>
        )}

        {/* Transfer Status Banner */}
        {transferStatus && (
          <div className="px-4 py-1.5 bg-emerald-950/90 border-b border-emerald-800 text-xs text-emerald-300 flex items-center justify-between">
            <span>{transferStatus}</span>
          </div>
        )}

        {/* Mobile Virtual Keyboard Bar */}
        {isMobileKeyboardOpen && (
          <div className="px-3 py-2 bg-slate-800 border-b border-slate-700 flex items-center space-x-2">
            <Keyboard className="w-4 h-4 text-sky-400 shrink-0" />
            <input
              ref={mobileInputRef}
              type="text"
              value={mobileKeyBuffer}
              onChange={handleMobileKeyboardInput}
              onKeyDown={handleMobileKeyboardSpecialKey}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              placeholder="Gõ chữ để gửi trực tiếp sang PC..."
              className="flex-1 min-h-[44px] px-3 bg-slate-900 border border-slate-700 rounded-xl text-sm text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => dispatchVirtualKey('Enter', 13)}
              className="min-h-[44px] px-3 bg-sky-500 hover:bg-sky-400 text-white rounded-xl text-xs font-bold shrink-0"
            >
              Enter
            </button>
            <button
              type="button"
              onClick={() => dispatchVirtualKey('Escape', 27)}
              className="min-h-[44px] px-2.5 bg-slate-700 hover:bg-slate-600 text-slate-100 rounded-xl text-xs font-bold shrink-0"
            >
              ESC
            </button>
          </div>
        )}

        {/* Remote Interactive Screen Viewport */}
        <div
          ref={containerRef}
          tabIndex={0}
          onContextMenu={(e) => e.preventDefault()}
          onMouseMove={(e) => sendMouseEvent('mouse_move', e)}
          onMouseDown={(e) => sendMouseEvent('mouse_down', e)}
          onMouseUp={(e) => sendMouseEvent('mouse_up', e)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onWheel={handleWheel}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          className="flex-1 relative bg-slate-950 flex items-center justify-center overflow-hidden cursor-crosshair focus:outline-none touch-none select-none"
        >
          {streamMode === 'webrtc' ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              style={{ transform: `scale(${zoomScale})` }}
              className="w-full h-full object-contain pointer-events-none transition-transform duration-150"
            />
          ) : (
            <canvas
              ref={canvasRef}
              style={{ transform: `scale(${zoomScale})` }}
              className="w-full h-full object-contain pointer-events-none transition-transform duration-150"
            />
          )}

          {/* Touch Tap / Long-Press Visual Feedback */}
          {touchRipple && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
              style={{ left: touchRipple.x, top: touchRipple.y }}
            >
              <span className="w-8 h-8 rounded-full border-2 border-sky-400 bg-sky-400/25 animate-ping" />
              <span className="mt-1 px-2 py-0.5 rounded bg-slate-900/90 text-[10px] font-bold text-sky-300 border border-sky-500/40">
                {touchRipple.label}
              </span>
            </div>
          )}

          {/* Overlay when no feed */}
          {!videoRef.current?.srcObject && streamMode === 'webrtc' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 bg-slate-950/80">
              <Monitor className="w-12 h-12 mb-3 opacity-30 text-blue-400 animate-pulse" />
              <p className="text-sm font-medium text-slate-300">Đang khởi tạo luồng truyền màn hình độ trễ thấp...</p>
              <p className="text-xs text-slate-500 mt-1">Đường truyền bảo mật mã hóa end-to-end</p>
            </div>
          )}
        </div>

        {/* Bottom Low-Latency Mobile Quick Bar: Android Nav (Back/Home/Recents) + Zoom + P2P Telemetry */}
        <div className="px-2 sm:px-3 py-1.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-1.5 text-[11px] sm:text-xs shrink-0">
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={() => dispatchInput({ type: 'android_global_key', key: 'BACK' })}
              className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-800 active:bg-slate-700 text-slate-200 font-bold"
              title="Nút Back Android"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => dispatchInput({ type: 'android_global_key', key: 'HOME' })}
              className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-800 active:bg-slate-700 text-slate-200 font-bold"
              title="Nút Home Android"
            >
              ●
            </button>
            <button
              type="button"
              onClick={() => dispatchInput({ type: 'android_global_key', key: 'RECENTS' })}
              className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-800 active:bg-slate-700 text-slate-200 font-bold"
              title="Đa nhiệm Android"
            >
              ▢
            </button>
            <button
              type="button"
              onClick={() => setZoomScale((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
              className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-sky-500/20 border border-sky-500/40 text-sky-300 font-bold"
              title="Phóng to màn hình (1× / 1.5× / 2×)"
            >
              🔍 {zoomScale}×
            </button>
          </div>

          <div className="flex items-center space-x-1.5 text-[10px] sm:text-[11px] font-mono shrink-0">
            <span className={`px-2 py-0.5 rounded-full font-bold ${isP2pUdp ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
              {isP2pUdp ? '⚡ P2P' : '☁️ Relay'}
            </span>
            <span className="text-slate-400">{latency}ms</span>
          </div>
        </div>
      </div>
    </div>
  );
};
