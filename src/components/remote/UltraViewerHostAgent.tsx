import React, { useEffect, useRef, useState } from 'react';
import { Monitor, X, ShieldAlert, ArrowDownCircle } from 'lucide-react';
import { LOW_LATENCY_RTC_CONFIG } from '../../constants/webrtc';
import { isNativeMobile } from '../../utils/platform';
import { androidRemoteBridge } from '../../utils/androidRemoteBridge';

interface UltraViewerHostAgentProps {
  socket: any;
  currentUser: any;
}

export const UltraViewerHostAgent: React.FC<UltraViewerHostAgentProps> = ({ socket, currentUser }) => {
  const [activeSession, setActiveSession] = useState<{
    operatorSocketId: string;
    operator: { id: string; username: string; full_name: string };
    partnerId?: string;
  } | null>(null);

  const [receivedFile, setReceivedFile] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const frameIntervalRef = useRef<any>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const currentOperatorSocketIdRef = useRef<string | null>(null);
  const androidFrameSubRef = useRef<{ remove: () => Promise<void> } | null>(null);
  const androidDragStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  // ACK-Driven Backpressure: max 1 frame in flight so TCP queue NEVER builds up!
  const frameInFlightRef = useRef<boolean>(false);
  const frameSentAtRef = useRef<number>(0);
  const fallbackDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopActiveSession = React.useCallback(() => {
    if (fallbackDelayTimerRef.current) {
      clearTimeout(fallbackDelayTimerRef.current);
      fallbackDelayTimerRef.current = null;
    }
    frameInFlightRef.current = false;
    if (frameIntervalRef.current) {
      clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }

    if (androidFrameSubRef.current) {
      androidFrameSubRef.current.remove().catch(() => {});
      androidFrameSubRef.current = null;
    }
    if (isNativeMobile()) {
      androidRemoteBridge.stopScreenCapture().catch(() => {});
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }

    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }

    if (currentOperatorSocketIdRef.current && socket) {
      socket.emit('desktop:terminate_control', {
        targetSocketId: currentOperatorSocketIdRef.current,
      });
    }

    if (window.electronAPI?.stopRemoteSession) {
      window.electronAPI.stopRemoteSession();
    }

    currentOperatorSocketIdRef.current = null;
    setActiveSession(null);
    console.log('[UltraViewerHost] Remote control session terminated.');
  }, [socket]);

  useEffect(() => {
    if (!socket || !currentUser) return;

    // Unified remote input executor (Desktop Electron OR Native Android AccessibilityService)
    const executeIncomingInput = (event: any) => {
      if (!event) return;
      if (isNativeMobile()) {
        if (event.type === 'android_global_key' && event.key) {
          androidRemoteBridge.performGlobalAction(event.key);
        } else if (event.type === 'touch_swipe') {
          androidRemoteBridge.performTouch({
            action: 'swipe',
            xRatio: event.xRatio,
            yRatio: event.yRatio,
            x2Ratio: event.x2Ratio,
            y2Ratio: event.y2Ratio,
            durationMs: event.durationMs || 220,
          });
        } else if (event.type === 'mouse_down') {
          androidDragStartRef.current = { x: event.xRatio, y: event.yRatio, t: Date.now() };
        } else if (event.type === 'mouse_up') {
          const st = androidDragStartRef.current;
          androidDragStartRef.current = null;
          if (st) {
            const dist = Math.hypot((event.xRatio ?? st.x) - st.x, (event.yRatio ?? st.y) - st.y);
            const dur = Date.now() - st.t;
            if (dist > 0.03) {
              androidRemoteBridge.performTouch({
                action: 'swipe',
                xRatio: st.x,
                yRatio: st.y,
                x2Ratio: event.xRatio,
                y2Ratio: event.yRatio,
                durationMs: Math.max(140, Math.min(600, dur)),
              });
            } else {
              androidRemoteBridge.performTouch({
                action: dur > 480 ? 'long_press' : 'tap',
                xRatio: event.xRatio ?? st.x,
                yRatio: event.yRatio ?? st.y,
                durationMs: dur > 480 ? 600 : 60,
              });
            }
          } else {
            androidRemoteBridge.performTouch({
              action: 'tap',
              xRatio: event.xRatio,
              yRatio: event.yRatio,
              durationMs: 60,
            });
          }
        } else if (event.type === 'mouse_wheel') {
          const dir = (event.deltaY || 0) > 0 ? -0.22 : 0.22;
          androidRemoteBridge.performTouch({
            action: 'swipe',
            xRatio: 0.5,
            yRatio: 0.55,
            x2Ratio: 0.5,
            y2Ratio: Math.max(0.15, Math.min(0.85, 0.55 + dir)),
            durationMs: 220,
          });
        }
        return;
      }

      if (window.electronAPI?.sendRemoteInput) {
        window.electronAPI.sendRemoteInput(event);
      }
    };

    // Listen for Emergency F12
    if (window.electronAPI?.onEmergencyF12) {
      window.electronAPI.onEmergencyF12(() => {
        console.warn('[UltraViewerHost] F12 emergency key pressed!');
        stopActiveSession();
      });
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F12') {
        stopActiveSession();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // 1. Session start request from Operator
    const handleStartSession = async (data: {
      operatorSocketId: string;
      operator: { id: string; username: string; full_name: string };
      partnerId?: string;
    }) => {
      console.log('[UltraViewerHost] Starting remote desktop session with operator:', data.operator);
      currentOperatorSocketIdRef.current = data.operatorSocketId;
      setActiveSession(data);

      if (window.electronAPI?.startRemoteSession) {
        window.electronAPI.startRemoteSession();
      }

      // NATIVE ANDROID HOST MODE (Phone <-> Phone & PC -> Phone!)
      if (isNativeMobile()) {
        try {
          if (androidFrameSubRef.current) {
            await androidFrameSubRef.current.remove();
          }
          androidFrameSubRef.current = await androidRemoteBridge.onScreenFrame((frame) => {
            if (!currentOperatorSocketIdRef.current || !frame.frameBase64) return;
            // Strict ACK-driven backpressure (drop frame if previous frame hasn't been ACKed within 280ms)
            if (frameInFlightRef.current && Date.now() - frameSentAtRef.current < 280) {
              return;
            }
            frameInFlightRef.current = true;
            frameSentAtRef.current = Date.now();
            socket.emit('desktop:frame_data', {
              operatorSocketId: currentOperatorSocketIdRef.current,
              frameBase64: frame.frameBase64,
              timestamp: frame.timestamp || Date.now(),
            });
          });
          await androidRemoteBridge.startScreenCapture({ maxWidth: 420, fps: 25, quality: 44 });
        } catch (err) {
          console.error('[UltraViewerHost Android] Screen capture failed/denied:', err);
          stopActiveSession();
        }
        return;
      }

      // Capture local screen
      let stream: MediaStream | null = null;

      // Method A: Electron desktopCapturer (Silent automatic screen capture)
      if (window.electronAPI?.getDesktopSources) {
        try {
          const sources = await window.electronAPI.getDesktopSources();
          if (sources && sources.length > 0) {
            stream = await (navigator.mediaDevices as any).getUserMedia({
              audio: false,
              video: {
                mandatory: {
                  chromeMediaSource: 'desktop',
                  chromeMediaSourceId: sources[0].id,
                  minWidth: 1280,
                  maxWidth: 1920,
                  minHeight: 720,
                  maxHeight: 1080,
                  maxFrameRate: 30,
                },
              },
            });
            console.log('[UltraViewerHost] Screen captured automatically via Electron desktop source.');
          }
        } catch (err) {
          console.warn('[UltraViewerHost] Electron screen capture error, falling back to getDisplayMedia:', err);
        }
      }

      // Method B: Standard Web getDisplayMedia API (Browser & Electron fallback)
      if (!stream && navigator.mediaDevices?.getDisplayMedia) {
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: {
              cursor: 'always',
              frameRate: { ideal: 30, max: 60 },
            } as any,
            audio: false,
          });
          console.log('[UltraViewerHost] Screen captured via getDisplayMedia.');
        } catch (err) {
          console.error('[UltraViewerHost] Failed to capture screen:', err);
          stopActiveSession();
          return;
        }
      }

      if (!stream) {
        console.error('[UltraViewerHost] No screen capture stream available.');
        stopActiveSession();
        return;
      }

      streamRef.current = stream;

      // If user stops sharing via browser bar
      stream.getVideoTracks()[0].onended = () => {
        stopActiveSession();
      };

      // 2. Setup Hidden Video for Frame Extraction
      if (!videoElRef.current) {
        const v = document.createElement('video');
        v.autoplay = true;
        v.muted = true;
        v.playsInline = true;
        videoElRef.current = v;
      }
      videoElRef.current.srcObject = stream;
      await videoElRef.current.play().catch(() => {});

      if (!canvasElRef.current) {
        canvasElRef.current = document.createElement('canvas');
      }

      // 3. Fail-Safe ACK-Driven WebSocket Fallback (ONLY starts if WebRTC P2P hasn't connected after 1.6s!)
      const sendJpegFrame = () => {
        const v = videoElRef.current;
        const c = canvasElRef.current;
        if (!v || !c || v.readyState < 2) return;
        // Backpressure: wait for Viewer ACK (or 280ms timeout) so TCP queue NEVER builds lag!
        if (frameInFlightRef.current && Date.now() - frameSentAtRef.current < 280) return;

        const w = v.videoWidth || 1280;
        const h = v.videoHeight || 720;
        const scale = w > 1280 ? 1280 / w : 1;
        c.width = Math.round(w * scale);
        c.height = Math.round(h * scale);

        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(v, 0, 0, c.width, c.height);

        const dataUrl = c.toDataURL('image/jpeg', 0.5);
        const frameBase64 = dataUrl.split(',')[1];
        if (frameBase64 && currentOperatorSocketIdRef.current) {
          frameInFlightRef.current = true;
          frameSentAtRef.current = Date.now();
          socket.emit('desktop:frame_data', {
            operatorSocketId: currentOperatorSocketIdRef.current,
            frameBase64,
            timestamp: Date.now(),
          });
        }
      };

      if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
      if (fallbackDelayTimerRef.current) clearTimeout(fallbackDelayTimerRef.current);

      // Give WebRTC P2P hardware video 1.6s head start so it NEVER gets hijacked by JPEG fallback!
      fallbackDelayTimerRef.current = setTimeout(() => {
        if (
          currentOperatorSocketIdRef.current &&
          pcRef.current?.connectionState !== 'connected' &&
          !frameIntervalRef.current
        ) {
          frameIntervalRef.current = setInterval(sendJpegFrame, 40);
        }
      }, 1600);

      // 4. Setup Ultra-Low-Latency WebRTC P2P + UDP DataChannel for <35ms control!
      try {
        const pc = new RTCPeerConnection(LOW_LATENCY_RTC_CONFIG);
        pcRef.current = pc;

        // Optimize video track for smooth low-latency remote desktop motion
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && 'contentHint' in videoTrack) {
          try {
            (videoTrack as any).contentHint = 'motion';
          } catch {}
        }

        stream.getTracks().forEach((track) => {
          const sender = pc.addTrack(track, stream!);
          if (track.kind === 'video') {
            try {
              const params = sender.getParameters();
              if (!params.encodings || params.encodings.length === 0) {
                params.encodings = [{}];
              }
              params.encodings[0].maxBitrate = 2_400_000;
              params.encodings[0].maxFramerate = 30;
              (params as any).degradationPreference = 'maintain-framerate';
              sender.setParameters(params).catch(() => {});
            } catch {}
          }
        });

        // Create Unordered Zero-Retransmit UDP DataChannel for ultra-fast remote input
        const inputDc = pc.createDataChannel('ultraviewer_input', {
          ordered: false,
          maxRetransmits: 0,
        });
        inputDc.onmessage = (ev) => {
          try {
            const parsed = JSON.parse(String(ev.data));
            executeIncomingInput(parsed);
          } catch {}
        };

        // Pause redundant WebSocket JPEG loop once direct P2P WebRTC video is connected!
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected' && frameIntervalRef.current) {
            clearInterval(frameIntervalRef.current);
            frameIntervalRef.current = null;
          } else if (
            (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') &&
            !frameIntervalRef.current &&
            currentOperatorSocketIdRef.current
          ) {
            frameIntervalRef.current = setInterval(sendJpegFrame, 45);
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate && currentOperatorSocketIdRef.current) {
            socket.emit('webrtc:ice_candidate', {
              toSocketId: currentOperatorSocketIdRef.current,
              candidate: event.candidate,
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socket.emit('webrtc:offer', {
          toSocketId: data.operatorSocketId,
          offer,
          type: 'ultraviewer',
        });
      } catch (webrtcErr) {
        console.warn('[UltraViewerHost] WebRTC P2P init warning (WebSocket fallback continues):', webrtcErr);
      }
    };

    // 2. WebRTC Answer from Operator
    const handleAnswer = async ({ fromSocketId, answer }: any) => {
      if (pcRef.current && fromSocketId === currentOperatorSocketIdRef.current) {
        try {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        } catch (e) {
          console.warn('[UltraViewerHost] setRemoteDescription error:', e);
        }
      }
    };

    // 3. WebRTC ICE Candidate from Operator
    const handleIceCandidate = async ({ fromSocketId, candidate }: any) => {
      if (pcRef.current && fromSocketId === currentOperatorSocketIdRef.current && candidate) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (e) {
          console.warn('[UltraViewerHost] addIceCandidate error:', e);
        }
      }
    };

    // 4. Remote Input (Mouse, Touch & Keyboard — fallback when UDP DataChannel unavailable)
    const handleInputEvent = (event: any) => {
      executeIncomingInput(event);
    };

    // 5. Clipboard Sync
    const handleClipboardSync = ({ text, from }: any) => {
      if (text) {
        navigator.clipboard.writeText(text).catch(() => {});
        console.log(`[UltraViewerHost] Synced clipboard from ${from}`);
      }
    };

    // 6. File Transfer
    const handleFileTransfer = ({ fileName, fileData }: any) => {
      try {
        const byteCharacters = atob(fileData);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray]);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setReceivedFile(fileName);
        setTimeout(() => setReceivedFile(null), 5000);
      } catch (err) {
        console.error('[UltraViewerHost] File download error:', err);
      }
    };

    // 7. Terminate Control
    const handleTerminate = () => {
      console.log('[UltraViewerHost] Received terminate signal from operator.');
      stopActiveSession();
    };

    // Backpressure ACK from Viewer -> immediately allow next fresh frame
    const handleFrameAck = () => {
      frameInFlightRef.current = false;
    };

    socket.on('desktop:start_remote_session', handleStartSession);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice_candidate', handleIceCandidate);
    socket.on('desktop:input_event', handleInputEvent);
    socket.on('desktop:frame_ack', handleFrameAck);
    socket.on('desktop:clipboard_sync', handleClipboardSync);
    socket.on('desktop:file_transfer', handleFileTransfer);
    socket.on('desktop:terminate_control', handleTerminate);

    return () => {
      socket.off('desktop:start_remote_session', handleStartSession);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice_candidate', handleIceCandidate);
      socket.off('desktop:input_event', handleInputEvent);
      socket.off('desktop:frame_ack', handleFrameAck);
      socket.off('desktop:clipboard_sync', handleClipboardSync);
      socket.off('desktop:file_transfer', handleFileTransfer);
      socket.off('desktop:terminate_control', handleTerminate);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [socket, currentUser, stopActiveSession]);

  if (!activeSession) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] animate-bounce-once">
      <div className="flex items-center space-x-3 bg-rose-950/95 border border-rose-500/60 text-white px-4 py-2 rounded-2xl shadow-2xl backdrop-blur-md">
        <div className="relative flex items-center justify-center">
          <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping absolute" />
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
        </div>

        <div className="text-xs">
          <span className="font-bold text-rose-200">UltraViewer Đang Hoạt Động: </span>
          <span className="text-slate-100 font-medium">
            Đang được điều khiển bởi <strong className="text-amber-300">{activeSession.operator.full_name}</strong>
          </span>
          <span className="text-rose-300/80 text-[11px] ml-1.5">(Nhấn F12 để ngắt ngay)</span>
        </div>

        {receivedFile && (
          <div className="flex items-center space-x-1 text-xs text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded-lg border border-emerald-600/50">
            <ArrowDownCircle className="w-3.5 h-3.5" />
            <span>Đã nhận: {receivedFile}</span>
          </div>
        )}

        <button
          type="button"
          onClick={stopActiveSession}
          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition flex items-center space-x-1 shadow-md shadow-rose-950/40"
          title="Ngắt kết nối điều khiển ngay lập tức (hoặc bấm F12)"
        >
          <X className="w-3.5 h-3.5" />
          <span>Ngắt kết nối (F12)</span>
        </button>
      </div>
    </div>
  );
};

