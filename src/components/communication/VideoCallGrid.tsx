import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Monitor,
  MonitorOff,
  Volume2,
  VolumeX,
  Users,
  Maximize2,
  Minimize2,
  Hand,
  Pin,
  PinOff,
  Gauge,
  ShieldCheck,
  SwitchCamera,
  Columns2,
  PictureInPicture2,
  Wifi,
  Signal,
} from 'lucide-react';
import { LOW_LATENCY_RTC_CONFIG, fetchDynamicRtcConfig } from '../../constants/webrtc';
import { useIsMobileLayout } from '../../utils/platform';
import { androidRemoteBridge } from '../../utils/androidRemoteBridge';
import { createNoiseReducedAudioStream, NoiseReducerHandle } from '../../utils/audioNoiseReducer';
import { createWssMediaRelaySender, WssRelayAudioPlayer, WssRelaySenderHandle } from '../../utils/wssMediaRelay';
import { useAuth } from '../../context/AuthContext';

interface PeerInfo {
  peerId: string;
  peerName: string;
  peerRole: string;
  socketId: string;
  isMuted?: boolean;
  isVideoOff?: boolean;
  isHandRaised?: boolean;
  stream?: MediaStream;
  relayFrame?: string;
  iceConnected?: boolean;
}

interface VideoCallGridProps {
  roomId: string;
  roomName: string;
  currentUser: { id: string; full_name: string; role: string };
  isForceMutedByModerator?: boolean;
  initialVideoOff?: boolean;
  meetingType?: 'department' | 'direct_voice' | 'direct_video';
  targetUserId?: string;
  socket: any;
  isMinimized?: boolean;
  onMinimize?: () => void;
  onExpand?: () => void;
  onLeave: () => void;
}

export const VideoCallGrid: React.FC<VideoCallGridProps> = ({
  roomId,
  roomName,
  currentUser,
  isForceMutedByModerator = false,
  initialVideoOff = false,
  meetingType = 'department',
  targetUserId,
  socket,
  isMinimized = false,
  onMinimize,
  onExpand,
  onLeave,
}) => {
  const isMobile = useIsMobileLayout();
  const { serverUrl, token } = useAuth();
  const isDirectCall =
    meetingType === 'direct_voice' ||
    meetingType === 'direct_video' ||
    roomId.startsWith('dm_call_');
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;
  const endedByRemoteRef = useRef(false);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [isNoiseCancelOn, setIsNoiseCancelOn] = useState<boolean>(false);
  const [audioBlocked, setAudioBlocked] = useState<boolean>(false);
  const [transportMode, setTransportMode] = useState<'connecting' | 'p2p' | 'turn' | 'wss_relay'>('connecting');
  const [forceRelayMode, setForceRelayMode] = useState<boolean>(false);
  const forceRelayModeRef = useRef<boolean>(false);
  forceRelayModeRef.current = forceRelayMode;
  const [networkType, setNetworkType] = useState<'wifi' | 'cellular' | 'unknown'>(() => {
    const conn: any = typeof navigator !== 'undefined' ? (navigator as any).connection : null;
    if (conn?.type === 'cellular') return 'cellular';
    if (conn?.type === 'wifi' || conn?.type === 'ethernet') return 'wifi';
    return 'unknown';
  });
  const noiseReducerRef = useRef<NoiseReducerHandle | null>(null);
  const rawMediaStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRefs = useRef<Map<string, HTMLAudioElement>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const mediaReadyPromiseRef = useRef<Promise<void>>(Promise.resolve());
  const rtcConfigRef = useRef<RTCConfiguration>(LOW_LATENCY_RTC_CONFIG);
  const wssRelaySenderRef = useRef<WssRelaySenderHandle | null>(null);
  const wssRelayPlayerRef = useRef<WssRelayAudioPlayer | null>(null);
  const [isVideoDisabled, setIsVideoDisabled] = useState<boolean>(initialVideoOff);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState<boolean>(false);
  const [mobileLayoutMode, setMobileLayoutMode] = useState<'pip' | 'split'>('pip');
  const [isSwappedPip, setIsSwappedPip] = useState<boolean>(false);
  const [callSeconds, setCallSeconds] = useState<number>(0);
  const [bubblePos, setBubblePos] = useState<{ x: number; y: number }>({ x: 14, y: 92 });
  const bubbleDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState<boolean>(false);

  // Live call duration counter
  useEffect(() => {
    const t = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const formatCallTime = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleBubblePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    bubbleDragRef.current = {
      sx: e.clientX,
      sy: e.clientY,
      ox: bubblePos.x,
      oy: bubblePos.y,
      moved: false,
    };
    const onMove = (ev: PointerEvent) => {
      const d = bubbleDragRef.current;
      if (!d) return;
      const dx = ev.clientX - d.sx;
      const dy = ev.clientY - d.sy;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) d.moved = true;
      if (d.moved) {
        const nx = Math.max(8, Math.min(window.innerWidth - 150, d.ox - dx));
        const ny = Math.max(76, Math.min(window.innerHeight - 190, d.oy - dy));
        setBubblePos({ x: nx, y: ny });
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const wasDragged = bubbleDragRef.current?.moved;
      bubbleDragRef.current = null;
      if (!wasDragged) {
        onExpand?.();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  const [isHandRaised, setIsHandRaised] = useState<boolean>(false);
  const [pinnedSocketId, setPinnedSocketId] = useState<string | null>(null);
  const [qualityPreset, setQualityPreset] = useState<'ultra_low' | 'balanced' | 'hd'>('ultra_low');
  const [rtcRttMs, setRtcRttMs] = useState<number | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const [peers, setPeers] = useState<Map<string, PeerInfo>>(new Map());
  const peerConnections = useRef<Map<string, RTCPeerConnection>>(new Map());

  const BITRATE_BY_PRESET: Record<'ultra_low' | 'balanced' | 'hd', number> = {
    ultra_low: 450_000, // 450 kbps -> fastest encode/decode, minimal bufferbloat
    balanced: 850_000,  // 850 kbps -> crisp 480p-720p low latency
    hd: 1_500_000,      // 1.5 Mbps -> sharp 720p
  };

  const applyLowLatencySenderParams = (pc: RTCPeerConnection, preset: 'ultra_low' | 'balanced' | 'hd') => {
    const maxBitrate = BITRATE_BY_PRESET[preset];
    pc.getSenders().forEach((sender) => {
      if (sender.track?.kind === 'video') {
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = maxBitrate;
          params.encodings[0].maxFramerate = preset === 'ultra_low' ? 24 : 30;
          (params as any).degradationPreference = 'maintain-framerate';
          sender.setParameters(params).catch(() => {});
        } catch {}
      }
    });
  };

  // Effective muted state
  const effectivelyMuted = isAudioMuted || isForceMutedByModerator;

  // Sync mute state to all local & DSP audio tracks + WSS Relay sender
  useEffect(() => {
    const syncMute = (s: MediaStream | null | undefined) => {
      s?.getAudioTracks().forEach((track) => {
        track.enabled = !effectivelyMuted;
      });
    };
    syncMute(localStreamRef.current);
    syncMute(rawMediaStreamRef.current);
    syncMute(noiseReducerRef.current?.processedStream);
    wssRelaySenderRef.current?.setMuted(effectivelyMuted);
  }, [effectivelyMuted]);

  // Sync video/stream state into active WSS Relay sender
  useEffect(() => {
    wssRelaySenderRef.current?.setVideoOff(isVideoDisabled);
  }, [isVideoDisabled]);

  useEffect(() => {
    if (wssRelaySenderRef.current && localStream) {
      wssRelaySenderRef.current.updateStream(localStream, !isVideoDisabled, effectivelyMuted);
    }
  }, [localStream]);

  // Helper: Start or Stop Tier-3 WSS Binary Media Relay
  const startWssRelaySender = () => {
    if (wssRelaySenderRef.current || !socket) return;
    wssRelaySenderRef.current = createWssMediaRelaySender(
      socket,
      roomId,
      localStreamRef.current,
      isVideoDisabled,
      effectivelyMuted,
      () => localVideoRef.current
    );
    setTransportMode('wss_relay');
  };

  const stopWssRelaySender = () => {
    if (wssRelaySenderRef.current) {
      wssRelaySenderRef.current.stop();
      wssRelaySenderRef.current = null;
    }
  };

  // 2-Button Network Mode Selector: Default = 'wifi' (P2P low-latency) | Tap '4g' when using 4G/5G cellular
  const selectCallNetworkMode = (mode: 'wifi' | '4g') => {
    if (mode === '4g') {
      setForceRelayMode(true);
      startWssRelaySender();
    } else {
      setForceRelayMode(false);
      stopWssRelaySender();
      setTransportMode('connecting');
      peerConnections.current.forEach((pc, peerSocketId) => {
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          setTransportMode('p2p');
        } else {
          sendOfferForPeer(peerSocketId, pc, true);
        }
      });
    }
  };

  // Automatic 3-Tier Sync based on user's Wi-Fi / 4G selection:
  // - Default 'Wi-Fi': prioritizes direct WebRTC P2P (~20-60ms).
  // - '4G' button active: immediately uses Tier-3 WSS Media Relay (100% xuyên 4G/CGNAT).
  useEffect(() => {
    if (forceRelayMode) {
      startWssRelaySender();
      return;
    }
    if (peers.size === 0 || transportMode === 'p2p' || transportMode === 'turn') {
      stopWssRelaySender();
      return;
    }
  }, [peers.size, forceRelayMode, transportMode]);

  useEffect(() => {
    let unmounted = false;
    let resolveMediaReady: (() => void) | null = null;
    mediaReadyPromiseRef.current = new Promise<void>((resolve) => {
      resolveMediaReady = resolve;
    });

    async function flushPendingIceCandidates(socketId: string, pc: RTCPeerConnection) {
      const queued = pendingIceCandidatesRef.current.get(socketId);
      if (!queued || queued.length === 0) return;
      pendingIceCandidatesRef.current.delete(socketId);
      for (const cand of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch (e) {
          console.warn('[WebRTC] Queued ICE candidate failed:', e);
        }
      }
    }

    async function initMedia() {
      try {
        // Fetch dynamic STUN/TURN config from server in parallel with getUserMedia (0ms added latency)
        const rtcConfigPromise = fetchDynamicRtcConfig(serverUrl, token).then((cfg) => {
          rtcConfigRef.current = cfg;
        });

        let stream: MediaStream | null = null;
        const audioConstraints: any = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true, // Keep AGC ON so mobile & laptop mics are clearly audible
          channelCount: 1,
        };

        try {
          // Low-latency optimized media constraints (hardware AEC + NS + AGC)
          stream = await navigator.mediaDevices.getUserMedia({
            video: initialVideoOff
              ? false
              : {
                  width: { ideal: 640, max: 1280 },
                  height: { ideal: 360, max: 720 },
                  frameRate: { ideal: 24, max: 30 },
                  facingMode: 'user',
                },
            audio: audioConstraints,
          });
        } catch (mediaErr) {
          console.warn('[VideoCallGrid] Video+Audio failed, falling back to audio-only:', mediaErr);
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: audioConstraints,
            });
          } catch (audioErr) {
            console.warn('[VideoCallGrid] No camera or mic accessible. Joining as viewer:', audioErr);
          }
        }

        if (unmounted) {
          stream?.getTracks().forEach((t) => t.stop());
          resolveMediaReady?.();
          return;
        }

        if (stream) {
          // Use hardware-processed mic track directly by default (avoids suspended AudioContext silence on Android WebView!)
          rawMediaStreamRef.current = stream;

          stream.getVideoTracks().forEach((t) => {
            try {
              (t as any).contentHint = 'motion';
            } catch {}
            if (initialVideoOff) {
              t.enabled = false;
            }
          });
          stream.getAudioTracks().forEach((t) => {
            try {
              (t as any).contentHint = 'speech';
            } catch {}
          });

          localStreamRef.current = stream;
          setLocalStream(stream);

          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
            localVideoRef.current.play().catch(() => {});
          }

          if (isForceMutedByModerator) {
            stream.getAudioTracks().forEach((t) => (t.enabled = false));
          }
        }

        await rtcConfigPromise;
        resolveMediaReady?.();

        // Join WebRTC room AFTER local media is ready so both Offer & Answer include active tracks!
        socket.emit('webrtc:join_call', { roomId });
        socket.emit('webrtc:peer_state', {
          roomId,
          isMuted: isForceMutedByModerator,
          isVideoOff: initialVideoOff,
          isHandRaised: false,
        });
      } catch (err) {
        console.error('[VideoCallGrid] Init error:', err);
        resolveMediaReady?.();
        socket.emit('webrtc:join_call', { roomId });
      }
    }

    initMedia();
    // Start Android Foreground Service so voice/video call stays alive even after exiting app to Home!
    androidRemoteBridge.startBackgroundCall(roomName);

    // Socket Event Listeners
    const handleCurrentPeers = async ({ peers: initialPeers }: { peers: any[] }) => {
      await mediaReadyPromiseRef.current;
      if (unmounted) return;
      setPeers((prev) => {
        const peerMap = new Map(prev);
        initialPeers.forEach((p) => {
          const existing = peerMap.get(p.socketId);
          peerMap.set(p.socketId, {
            ...p,
            stream: existing?.stream || remoteStreamsRef.current.get(p.socketId),
          });
        });
        return peerMap;
      });
      initialPeers.forEach((p) => {
        createPeerConnection(p.socketId, true);
      });
    };

    const handlePeerJoined = async (peer: any) => {
      await mediaReadyPromiseRef.current;
      if (unmounted) return;
      setPeers((prev) => {
        const next = new Map(prev);
        const existing = next.get(peer.socketId);
        next.set(peer.socketId, {
          ...peer,
          stream: existing?.stream || remoteStreamsRef.current.get(peer.socketId),
        });
        return next;
      });
      if (!peerConnections.current.has(peer.socketId)) {
        createPeerConnection(peer.socketId, false);
      }
    };

    const handlePeerLeft = ({ socketId }: { socketId: string }) => {
      setPeers((prev) => {
        const next = new Map(prev);
        next.delete(socketId);
        return next;
      });
      remoteStreamsRef.current.delete(socketId);
      pendingIceCandidatesRef.current.delete(socketId);
      const pc = peerConnections.current.get(socketId);
      if (pc) {
        pc.close();
        peerConnections.current.delete(socketId);
      }
      // In 1-1 direct calls, if the other person hangs up/leaves, end the call immediately
      if (isDirectCall) {
        endedByRemoteRef.current = true;
        onLeaveRef.current();
      }
    };

    const handleDirectCallEnded = ({ callRoomId }: { callRoomId: string }) => {
      if (isDirectCall && callRoomId === roomId) {
        endedByRemoteRef.current = true;
        onLeaveRef.current();
      }
    };

    const handleOffer = async ({ fromSocketId, fromUserName, fromUserId, offer }: any) => {
      await mediaReadyPromiseRef.current;
      if (unmounted) return;

      // Ensure peer entry exists even if offer arrived before peer_joined
      setPeers((prev) => {
        if (prev.has(fromSocketId)) return prev;
        const next = new Map(prev);
        next.set(fromSocketId, {
          peerId: fromUserId || fromSocketId,
          peerName: fromUserName || roomName || 'Đồng nghiệp',
          peerRole: 'STAFF',
          socketId: fromSocketId,
          stream: remoteStreamsRef.current.get(fromSocketId),
        });
        return next;
      });

      let pc = peerConnections.current.get(fromSocketId);
      if (!pc) {
        pc = createPeerConnection(fromSocketId, false);
      }
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingIceCandidates(fromSocketId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { toSocketId: fromSocketId, answer });
      } catch (e) {
        console.warn('[WebRTC] Error handling offer:', e);
      }
    };

    const handleAnswer = async ({ fromSocketId, answer }: any) => {
      const pc = peerConnections.current.get(fromSocketId);
      if (pc) {
        try {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(answer));
            await flushPendingIceCandidates(fromSocketId, pc);
          }
        } catch (e) {
          console.warn('[WebRTC] Error handling answer:', e);
        }
      }
    };

    const handleIceCandidate = async ({ fromSocketId, candidate }: any) => {
      if (!candidate) return;
      const pc = peerConnections.current.get(fromSocketId);
      // Buffer ICE candidates that arrive before remoteDescription is set!
      if (!pc || !pc.remoteDescription || !pc.remoteDescription.type) {
        const list = pendingIceCandidatesRef.current.get(fromSocketId) || [];
        list.push(candidate);
        pendingIceCandidatesRef.current.set(fromSocketId, list);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.warn('[WebRTC] addIceCandidate error:', e);
      }
    };

    socket.on('webrtc:current_peers', handleCurrentPeers);
    socket.on('webrtc:peer_joined', handlePeerJoined);
    socket.on('webrtc:peer_left', handlePeerLeft);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice_candidate', handleIceCandidate);

    const handlePeerState = ({ socketId, isMuted, isVideoOff, isHandRaised }: any) => {
      setPeers((prev) => {
        const next = new Map(prev);
        const existing = next.get(socketId);
        if (existing) {
          next.set(socketId, {
            ...existing,
            ...(isMuted !== undefined ? { isMuted } : {}),
            ...(isVideoOff !== undefined ? { isVideoOff } : {}),
            ...(isHandRaised !== undefined ? { isHandRaised } : {}),
          });
        }
        return next;
      });
    };

    // Initialize Tier-3 WSS Relay Audio Player (jitter-buffered 16kHz PCM16)
    wssRelayPlayerRef.current = new WssRelayAudioPlayer();

    const handleRelayAudio = ({ fromSocketId, sr, pcm }: { fromSocketId: string; sr?: number; pcm: any }) => {
      if (!pcm) return;
      // Only play WSS relay audio if WebRTC P2P/TURN isn't already connected for this peer (prevents double-audio echo!)
      const pc = peerConnections.current.get(fromSocketId);
      const isWebRtcLive = pc && (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed');
      if (isWebRtcLive && !forceRelayModeRef.current) return;

      wssRelayPlayerRef.current?.playPcmChunk(fromSocketId, pcm, sr || 16000);
      // If remote peer switched to 4G WSS Relay, automatically start our sender too so BOTH sides hear & see each other!
      if (!wssRelaySenderRef.current) {
        startWssRelaySender();
      }
    };

    const handleRelayVideo = ({ fromSocketId, fromUserName, frame }: { fromSocketId: string; fromUserName?: string; frame: string }) => {
      if (!frame) return;
      if (!wssRelaySenderRef.current) {
        startWssRelaySender();
      }
      setPeers((prev) => {
        const next = new Map(prev);
        const existing = next.get(fromSocketId);
        if (existing) {
          next.set(fromSocketId, { ...existing, relayFrame: frame });
        } else {
          next.set(fromSocketId, {
            peerId: fromSocketId,
            peerName: fromUserName || roomName || 'Đồng nghiệp',
            peerRole: 'STAFF',
            socketId: fromSocketId,
            relayFrame: frame,
          });
        }
        return next;
      });
    };

    socket.on('webrtc:peer_state', handlePeerState);
    socket.on('call:direct_ended', handleDirectCallEnded);
    socket.on('webrtc:relay_audio', handleRelayAudio);
    socket.on('webrtc:relay_video', handleRelayVideo);

    // Measure live WebRTC P2P Round-Trip Time (RTT) & detect P2P vs TURN every 2.5s
    const statsTimer = setInterval(async () => {
      let bestRtt: number | null = null;
      let detectedType: 'p2p' | 'turn' | null = null;
      for (const pc of peerConnections.current.values()) {
        try {
          const stats = await pc.getStats();
          let activeLocalId: string | null = null;
          stats.forEach((report: any) => {
            if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
              const ms = Math.round(report.currentRoundTripTime * 1000);
              if (bestRtt === null || ms < bestRtt) bestRtt = ms;
              activeLocalId = report.localCandidateId || null;
            }
          });
          if (activeLocalId) {
            const localCand: any = stats.get(activeLocalId);
            if (localCand?.candidateType === 'relay') {
              detectedType = 'turn';
            } else if (!detectedType) {
              detectedType = 'p2p';
            }
          }
        } catch {}
      }
      setRtcRttMs(bestRtt);
      if (detectedType && !forceRelayMode) {
        setTransportMode(detectedType);
        stopWssRelaySender();
      }
    }, 2500);

    return () => {
      unmounted = true;
      clearInterval(statsTimer);
      stopWssRelaySender();
      wssRelayPlayerRef.current?.destroy();
      wssRelayPlayerRef.current = null;
      androidRemoteBridge.stopBackgroundCall();
      socket.emit('webrtc:leave_call', { roomId });
      if (isDirectCall && !endedByRemoteRef.current) {
        socket.emit('call:direct_end', { callRoomId: roomId, targetUserId });
      }
      socket.off('webrtc:current_peers', handleCurrentPeers);
      socket.off('webrtc:peer_joined', handlePeerJoined);
      socket.off('webrtc:peer_left', handlePeerLeft);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice_candidate', handleIceCandidate);
      socket.off('webrtc:peer_state', handlePeerState);
      socket.off('call:direct_ended', handleDirectCallEnded);
      socket.off('webrtc:relay_audio', handleRelayAudio);
      socket.off('webrtc:relay_video', handleRelayVideo);

      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      if (noiseReducerRef.current) {
        noiseReducerRef.current.destroy();
        noiseReducerRef.current = null;
      }
      if (rawMediaStreamRef.current) {
        rawMediaStreamRef.current.getTracks().forEach((t) => t.stop());
        rawMediaStreamRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      peerConnections.current.forEach((pc) => pc.close());
      peerConnections.current.clear();
      remoteStreamsRef.current.clear();
      pendingIceCandidatesRef.current.clear();
    };
  }, [roomId, socket]);

  async function sendOfferForPeer(targetSocketId: string, pc: RTCPeerConnection, iceRestart = false) {
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
        iceRestart,
      });
      await pc.setLocalDescription(offer);
      socket.emit('webrtc:offer', { toSocketId: targetSocketId, offer });
    } catch (err) {
      console.error('[WebRTC] createOffer error:', err);
    }
  }

  function createPeerConnection(targetSocketId: string, isInitiator: boolean): RTCPeerConnection {
    const existingPc = peerConnections.current.get(targetSocketId);
    if (existingPc) {
      try {
        existingPc.close();
      } catch {}
    }

    const pc = new RTCPeerConnection(rtcConfigRef.current);
    peerConnections.current.set(targetSocketId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('webrtc:ice_candidate', {
          toSocketId: targetSocketId,
          candidate: event.candidate,
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const isLive = pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed';
      setPeers((prev) => {
        const existing = prev.get(targetSocketId);
        if (!existing || existing.iceConnected === isLive) return prev;
        const next = new Map(prev);
        next.set(targetSocketId, { ...existing, iceConnected: isLive });
        return next;
      });

      if (isLive) {
        if (!forceRelayModeRef.current) {
          setTransportMode('p2p');
          stopWssRelaySender();
        }
      } else if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        console.warn('[WebRTC] ICE state:', pc.iceConnectionState, '-> activating WSS Relay & ICE restart');
        startWssRelaySender();
        if (isInitiator && pc.iceConnectionState === 'failed') {
          sendOfferForPeer(targetSocketId, pc, true);
        }
      }
    };

    pc.ontrack = (event) => {
      // Minimize receiver jitter buffer delay for real-time ultra-low latency playback
      try {
        if (event.receiver && 'playoutDelayHint' in event.receiver) {
          (event.receiver as any).playoutDelayHint = 0;
        }
      } catch {}

      // Merge incoming audio + video tracks into a unified MediaStream per peer (never overwrite audio with video or vice versa!)
      const existingStream = remoteStreamsRef.current.get(targetSocketId);
      const tracksMap = new Map<string, MediaStreamTrack>();
      if (existingStream) {
        existingStream.getTracks().forEach((t) => {
          if (t.readyState !== 'ended') tracksMap.set(t.id, t);
        });
      }
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((t) => {
          if (t.readyState !== 'ended') tracksMap.set(t.id, t);
        });
      }
      if (event.track && event.track.readyState !== 'ended') {
        tracksMap.set(event.track.id, event.track);
      }

      const mergedStream = new MediaStream(Array.from(tracksMap.values()));
      remoteStreamsRef.current.set(targetSocketId, mergedStream);

      const syncPeerStream = () => {
        const freshStream = new MediaStream(
          (remoteStreamsRef.current.get(targetSocketId)?.getTracks() || []).filter((t) => t.readyState !== 'ended')
        );
        remoteStreamsRef.current.set(targetSocketId, freshStream);
        setPeers((prev) => {
          const next = new Map(prev);
          const p = next.get(targetSocketId);
          if (p) {
            next.set(targetSocketId, { ...p, stream: freshStream });
          } else {
            next.set(targetSocketId, {
              peerId: targetSocketId,
              peerName: roomName || 'Đồng nghiệp',
              peerRole: 'STAFF',
              socketId: targetSocketId,
              stream: freshStream,
            });
          }
          return next;
        });
      };

      syncPeerStream();
      event.track.onunmute = () => syncPeerStream();
    };

    // Pull tracks from active stream ref
    const activeStream = isScreenSharing && screenStreamRef.current
      ? screenStreamRef.current
      : localStreamRef.current;

    const hasAudio = Boolean(activeStream && activeStream.getAudioTracks().length > 0);
    const hasVideo = Boolean(activeStream && activeStream.getVideoTracks().length > 0);

    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        try {
          pc.addTrack(track, activeStream);
        } catch (e) {}
      });
      applyLowLatencySenderParams(pc, qualityPreset);
    }

    // Ensure peer can ALWAYS receive audio & video even if local camera/mic is off or unavailable
    if (!hasAudio) {
      try {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      } catch {}
    }
    if (!hasVideo) {
      try {
        pc.addTransceiver('video', { direction: 'recvonly' });
      } catch {}
    }

    // Explicitly initiate SDP Offer (don't rely on unreliable onnegotiationneeded timing!)
    if (isInitiator) {
      sendOfferForPeer(targetSocketId, pc, false);
    }

    return pc;
  }

  // Toggle Microphone
  const toggleMic = () => {
    if (isForceMutedByModerator) return;
    const nextState = !isAudioMuted;
    setIsAudioMuted(nextState);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextState;
      });
    }
    socket.emit('webrtc:peer_state', { roomId, isMuted: nextState });
  };

  // Keep localVideoRef synced whenever layout mode (PiP <-> Split <-> Minimized) changes
  useEffect(() => {
    const active = isScreenSharing && screenStreamRef.current ? screenStreamRef.current : localStream;
    if (localVideoRef.current && active && localVideoRef.current.srcObject !== active) {
      localVideoRef.current.srcObject = active;
      localVideoRef.current.play().catch(() => {});
    }
  }, [localStream, isScreenSharing, mobileLayoutMode, isSwappedPip, peers.size, isMinimized]);

  // Switch between Front ('user') and Back ('environment') camera live without dropping audio
  const switchCamera = async () => {
    if (isSwitchingCamera || isScreenSharing) return;
    setIsSwitchingCamera(true);
    const nextFacing: 'user' | 'environment' = cameraFacing === 'user' ? 'environment' : 'user';
    try {
      // Stop old camera track first so Android hardware releases the sensor cleanly
      const currentStream = localStreamRef.current;
      const oldVideoTracks = currentStream ? currentStream.getVideoTracks() : [];
      oldVideoTracks.forEach((t) => t.stop());

      let newCamStream: MediaStream | null = null;
      try {
        newCamStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { exact: nextFacing },
            width: { ideal: 640, max: 1280 },
            height: { ideal: 360, max: 720 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        });
      } catch {
        // Fallback without `exact` constraint (some WebViews / desktops)
        newCamStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: nextFacing,
            width: { ideal: 640, max: 1280 },
            height: { ideal: 360, max: 720 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        });
      }

      const newVideoTrack = newCamStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      try {
        (newVideoTrack as any).contentHint = 'motion';
      } catch {}
      newVideoTrack.enabled = !isVideoDisabled;

      if (currentStream) {
        oldVideoTracks.forEach((old) => currentStream.removeTrack(old));
        currentStream.addTrack(newVideoTrack);
        const updatedStream = new MediaStream(currentStream.getTracks());
        localStreamRef.current = updatedStream;
        setLocalStream(updatedStream);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = updatedStream;
          localVideoRef.current.play().catch(() => {});
        }
      } else {
        localStreamRef.current = newCamStream;
        setLocalStream(newCamStream);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = newCamStream;
          localVideoRef.current.play().catch(() => {});
        }
      }

      // Hot-swap track in all active WebRTC peer connections (zero reconnect!)
      peerConnections.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          sender.replaceTrack(newVideoTrack).catch(() => {});
        } else if (localStreamRef.current) {
          try {
            pc.addTrack(newVideoTrack, localStreamRef.current);
          } catch {}
        }
      });

      setCameraFacing(nextFacing);
    } catch (err) {
      console.warn('[VideoCallGrid] Switch camera failed:', err);
    } finally {
      setIsSwitchingCamera(false);
    }
  };

  // Toggle Camera (also acquires camera dynamically if call started as voice-only!)
  const toggleVideo = async () => {
    const nextState = !isVideoDisabled;
    setIsVideoDisabled(nextState);

    const existingVideoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (!nextState && existingVideoTracks.length === 0) {
      // Dynamically enable camera on a voice-only call
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: cameraFacing,
            width: { ideal: 640, max: 1280 },
            height: { ideal: 360, max: 720 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        });
        const newVideoTrack = camStream.getVideoTracks()[0];
        if (newVideoTrack) {
          const currentTracks = localStreamRef.current ? localStreamRef.current.getTracks() : [];
          const updated = new MediaStream([...currentTracks, newVideoTrack]);
          localStreamRef.current = updated;
          setLocalStream(updated);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = updated;
            localVideoRef.current.play().catch(() => {});
          }
          peerConnections.current.forEach((pc, peerSocketId) => {
            const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
            if (videoSender) {
              videoSender.replaceTrack(newVideoTrack).catch(() => {});
            } else {
              try {
                pc.addTrack(newVideoTrack, updated);
                sendOfferForPeer(peerSocketId, pc, false);
              } catch {}
            }
          });
        }
      } catch (err) {
        console.warn('[VideoCallGrid] Could not enable camera:', err);
        setIsVideoDisabled(true);
        return;
      }
    } else if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !nextState;
      });
    }
    socket.emit('webrtc:peer_state', { roomId, isVideoOff: nextState });
  };

  // Optional 4-stage Web Audio DSP Noise Canceller (activated inside user click gesture so AudioContext is always running)
  const toggleNoiseCancel = () => {
    const next = !isNoiseCancelOn;
    setIsNoiseCancelOn(next);
    const raw = rawMediaStreamRef.current;
    if (!raw || raw.getAudioTracks().length === 0) return;

    try {
      if (next) {
        if (!noiseReducerRef.current) {
          noiseReducerRef.current = createNoiseReducedAudioStream(raw, true);
        } else {
          noiseReducerRef.current.setEnabled(true);
        }
        const dspTrack = noiseReducerRef.current.processedStream.getAudioTracks()[0];
        if (dspTrack) {
          dspTrack.enabled = !effectivelyMuted;
          peerConnections.current.forEach((pc) => {
            const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
            audioSender?.replaceTrack(dspTrack).catch(() => {});
          });
        }
      } else {
        noiseReducerRef.current?.setEnabled(false);
        const rawAudioTrack = raw.getAudioTracks()[0];
        if (rawAudioTrack) {
          rawAudioTrack.enabled = !effectivelyMuted;
          peerConnections.current.forEach((pc) => {
            const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
            audioSender?.replaceTrack(rawAudioTrack).catch(() => {});
          });
        }
      }
    } catch (err) {
      console.warn('[VideoCallGrid] Toggle DSP error:', err);
    }
  };

  // Unlock all remote audio elements & WSS Relay AudioContext if browser autoplay policy paused them
  const unlockRemoteAudio = () => {
    setAudioBlocked(false);
    wssRelayPlayerRef.current?.unlock();
    remoteAudioRefs.current.forEach((audioEl) => {
      audioEl.muted = false;
      audioEl.volume = 1.0;
      audioEl.play().catch(() => {});
    });
  };

  // Toggle Raise Hand (Google Meet feature)
  const toggleRaiseHand = () => {
    const next = !isHandRaised;
    setIsHandRaised(next);
    socket.emit('webrtc:peer_state', { roomId, isHandRaised: next });
  };

  // Change Bandwidth / Latency Preset live during call
  const handleChangeQualityPreset = (preset: 'ultra_low' | 'balanced' | 'hd') => {
    setQualityPreset(preset);
    peerConnections.current.forEach((pc) => applyLowLatencySenderParams(pc, preset));
  };

  // Toggle Screen Sharing
  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      stopScreenShare();
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        screenStreamRef.current = screenStream;
        setIsScreenSharing(true);

        const screenTrack = screenStream.getVideoTracks()[0];

        // Replace video track in all active peer connections
        peerConnections.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
          if (sender) {
            sender.replaceTrack(screenTrack);
          } else {
            pc.addTrack(screenTrack, screenStream);
          }
        });

        // Update local preview
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
          localVideoRef.current.play().catch(() => {});
        }

        // Handle user stopping share via browser bar
        screenTrack.onended = () => {
          stopScreenShare();
        };
      } catch (err) {
        console.warn('[VideoCallGrid] Screen share error / cancelled:', err);
      }
    }
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setIsScreenSharing(false);

    // Revert to camera stream
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    peerConnections.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (sender && camTrack) {
        sender.replaceTrack(camTrack);
      }
    });

    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      localVideoRef.current.play().catch(() => {});
    }
  };

  const peerList = Array.from(peers.values());
  const primaryPeer = peerList[0] || null;
  const isMobileDualView = isMobile && peerList.length <= 1;

  const renderLocalVideoContent = (compact = false) => (
    <>
      <video
        ref={localVideoRef}
        autoPlay
        muted
        playsInline
        className={`w-full h-full object-cover ${
          cameraFacing === 'user' && !isScreenSharing ? '-scale-x-100' : ''
        } ${isVideoDisabled && !isScreenSharing ? 'hidden' : ''}`}
      />
      {isVideoDisabled && !isScreenSharing && (
        <div className="flex flex-col items-center justify-center text-sky-400 space-y-1.5">
          <div
            className={`${
              compact ? 'w-11 h-11 text-base' : 'w-16 h-16 text-xl'
            } rounded-full bg-gradient-to-tr from-sky-400 via-sky-500 to-cyan-400 flex items-center justify-center font-black text-white shadow-md`}
          >
            {currentUser.full_name?.charAt(0) || 'U'}
          </div>
          {!compact && <span className="text-xs font-bold">Đã tắt Camera</span>}
        </div>
      )}
      {isScreenSharing && !compact && (
        <div className="absolute top-2 left-2 px-2.5 py-0.5 bg-gradient-to-r from-sky-500 to-teal-400 text-white rounded-lg text-[10px] font-bold flex items-center space-x-1 shadow">
          <Monitor className="w-3 h-3" />
          <span>Đang chia sẻ màn hình</span>
        </div>
      )}
      {isHandRaised && (
        <div className="absolute top-2 right-2 px-2 py-0.5 bg-amber-400 text-amber-950 rounded-full text-[10px] font-black flex items-center space-x-1 shadow-md animate-bounce">
          <span>✋</span>
          {!compact && <span>Giơ tay</span>}
        </div>
      )}
      {/* Quick Flip Camera button right inside self-view on Mobile */}
      {isMobile && !isVideoDisabled && !isScreenSharing && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            switchCamera();
          }}
          disabled={isSwitchingCamera}
          className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/55 backdrop-blur-md text-white border border-white/25 flex items-center justify-center active:scale-90 transition z-20"
          title={cameraFacing === 'user' ? 'Chuyển sang Camera sau' : 'Chuyển sang Camera trước'}
        >
          <SwitchCamera className={`w-3.5 h-3.5 ${isSwitchingCamera ? 'animate-spin' : ''}`} />
        </button>
      )}
      <div
        className={`absolute bottom-1.5 left-1.5 px-2 py-0.5 backdrop-blur-md rounded-lg flex items-center space-x-1.5 font-bold shadow-sm ${
          compact
            ? 'bg-black/55 text-white text-[10px]'
            : isMobile
            ? 'bg-black/55 text-white text-xs border border-white/15'
            : 'bg-white/90 text-sky-950 text-xs border border-sky-200'
        }`}
      >
        <span className="truncate max-w-[90px] sm:max-w-none">
          {compact ? 'Bạn' : `${currentUser.full_name} (Bạn)`}
        </span>
        {effectivelyMuted ? (
          <MicOff className="w-3 h-3 text-rose-400 shrink-0" />
        ) : (
          <Mic className="w-3 h-3 text-emerald-400 shrink-0" />
        )}
      </div>
    </>
  );

  const renderRemotePeerContent = (peer: PeerInfo, compact = false) => {
    const hasLiveVideoTrack = Boolean(
      peer.stream && peer.stream.getVideoTracks().some((t) => t.readyState !== 'ended' && t.enabled)
    );
    // CRITICAL: Only show WebRTC <video> when ICE is ACTUALLY connected; otherwise show live WSS Relay <img> immediately!
    const showWebRtcVideo = Boolean(
      peer.stream && peer.iceConnected && !peer.isVideoOff && hasLiveVideoTrack && !forceRelayMode
    );
    const showRelayVideo = Boolean(!showWebRtcVideo && peer.relayFrame && !peer.isVideoOff);
    const showAnyVideo = showWebRtcVideo || showRelayVideo;

    return (
    <>
      {peer.stream ? (
        <video
          autoPlay
          playsInline
          muted
          ref={(el) => {
            if (el && peer.stream) {
              if (el.srcObject !== peer.stream) {
                el.srcObject = peer.stream;
              }
              el.play().catch(() => {});
            }
          }}
          className={`w-full h-full object-cover ${showWebRtcVideo ? '' : 'hidden'}`}
        />
      ) : null}

      {showRelayVideo && peer.relayFrame ? (
        <img
          src={peer.relayFrame}
          alt={peer.peerName}
          className="w-full h-full object-cover"
        />
      ) : null}

      {!showAnyVideo && (
        <div className="flex flex-col items-center justify-center text-sky-400 space-y-2 p-3 text-center">
          <div
            className={`${
              compact ? 'w-11 h-11 text-base' : 'w-16 h-16 text-xl'
            } rounded-full bg-sky-500/20 border-2 border-sky-400/40 flex items-center justify-center font-bold text-sky-300`}
          >
            {peer.peerName?.charAt(0) || 'U'}
          </div>
          <span className={`${compact ? 'text-[10px]' : 'text-xs'} font-bold truncate max-w-full`}>
            {peer.peerName}
          </span>
          {!compact && (
            <span className="text-[10px] opacity-75">
              {peer.isVideoOff || (peer.stream && !hasLiveVideoTrack && !peer.relayFrame)
                ? 'Đang tắt Camera (Chỉ thoại)'
                : transportMode === 'wss_relay'
                ? 'Đang đồng bộ hình xuyên 4G...'
                : 'Đang kết nối P2P siêu tốc...'}
            </span>
          )}
        </div>
      )}

      {peer.isHandRaised && (
        <div className="absolute top-2 right-2 px-2 py-0.5 bg-amber-400 text-amber-950 rounded-full text-[10px] font-black flex items-center space-x-1 shadow-md animate-bounce">
          <span>✋</span>
          {!compact && <span>Giơ tay</span>}
        </div>
      )}

      <div
        className={`absolute bottom-1.5 left-1.5 px-2 py-0.5 backdrop-blur-md rounded-lg flex items-center space-x-1.5 font-bold shadow-sm ${
          compact || isMobile
            ? 'bg-black/55 text-white text-[11px] border border-white/15'
            : 'bg-white/90 text-sky-950 text-xs border border-sky-200'
        }`}
      >
        <span className="truncate max-w-[120px] sm:max-w-none">{peer.peerName}</span>
        {peer.isMuted ? (
          <MicOff className="w-3 h-3 text-rose-400 shrink-0" />
        ) : (
          <Mic className="w-3 h-3 text-emerald-400 shrink-0" />
        )}
      </div>
    </>
    );
  };

  // Dedicated always-mounted remote audio elements (NEVER display:none so Chrome/Android WebView never mutes/pauses voice!)
  const renderPersistentRemoteAudio = () => (
    <div className="sr-only" aria-hidden="true">
      {peerList.map((peer) =>
        peer.stream ? (
          <audio
            key={`live_audio_${peer.socketId}`}
            autoPlay
            playsInline
            ref={(el) => {
              if (el) {
                remoteAudioRefs.current.set(peer.socketId, el);
                if (peer.stream && el.srcObject !== peer.stream) {
                  el.srcObject = peer.stream;
                }
                el.muted = false;
                el.volume = 1.0;
                el.play().catch(() => {
                  setAudioBlocked(true);
                });
              } else {
                remoteAudioRefs.current.delete(peer.socketId);
              }
            }}
          />
        ) : null
      )}
    </div>
  );

  // MINIMIZED FLOATING CALL BUBBLE MODE (Call stays 100% live while browsing other tabs!)
  if (isMinimized) {
    return (
      <>
        {renderPersistentRemoteAudio()}

        <div
          onPointerDown={handleBubblePointerDown}
          style={{ right: `${bubblePos.x}px`, bottom: `${bubblePos.y}px` }}
          className="fixed z-[65] w-32 h-44 sm:w-44 sm:h-32 rounded-2xl bg-slate-900 border-2 border-emerald-400/90 shadow-[0_12px_36px_rgba(0,0,0,0.6)] overflow-hidden flex flex-col select-none touch-none cursor-grab active:cursor-grabbing"
          title="Chạm để phóng to cuộc gọi • Kéo để di chuyển"
        >
          {/* Live Video / Avatar Preview */}
          <div className="relative flex-1 bg-slate-950 flex items-center justify-center overflow-hidden">
            {primaryPeer?.stream && !primaryPeer.isVideoOff ? (
              <video
                autoPlay
                playsInline
                muted
                ref={(el) => {
                  if (el && primaryPeer.stream && el.srcObject !== primaryPeer.stream) {
                    el.srcObject = primaryPeer.stream;
                    el.play().catch(() => {});
                  }
                }}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-2 text-center space-y-1">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-sm font-black text-emerald-300 animate-pulse">
                  {(primaryPeer?.peerName || roomName)?.charAt(0)?.toUpperCase() || 'C'}
                </div>
                <span className="text-[10px] font-bold text-slate-200 truncate max-w-[110px]">
                  {primaryPeer?.peerName || roomName}
                </span>
              </div>
            )}

            {/* Live Green Timer Badge */}
            <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-black/65 backdrop-blur-md text-[9px] font-mono font-bold text-emerald-400 flex items-center space-x-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{formatCallTime(callSeconds)}</span>
            </div>
          </div>

          {/* Mini 1-Tap Controls Bar */}
          <div className="bg-slate-900/95 border-t border-slate-800 px-1.5 py-1 flex items-center justify-around shrink-0">
            <button
              type="button"
              onClick={toggleMic}
              className={`w-7 h-7 rounded-xl flex items-center justify-center transition ${
                effectivelyMuted ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-200'
              }`}
              title={effectivelyMuted ? 'Bật Mic' : 'Tắt Mic'}
            >
              {effectivelyMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onExpand?.()}
              className="w-7 h-7 rounded-xl bg-sky-500 text-white flex items-center justify-center transition"
              title="Phóng to cuộc gọi"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="w-7 h-7 rounded-xl bg-rose-600 text-white flex items-center justify-center transition"
              title="Kết thúc cuộc gọi"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <div
      onPointerDown={() => {
        wssRelayPlayerRef.current?.unlock();
        if (audioBlocked) unlockRemoteAudio();
      }}
      className={`fixed z-[55] flex flex-col select-none overflow-hidden ${
        isMobile
          ? 'inset-0 pt-safe bg-slate-950 text-slate-100 p-2 pb-4 gap-2'
          : 'inset-0 top-14 bg-gradient-to-b from-[#f0f9ff] via-[#e8f4fc] to-[#f4fbff] text-slate-800 p-4'
      }`}
    >
      {renderPersistentRemoteAudio()}
      {audioBlocked && (
        <button
          type="button"
          onClick={unlockRemoteAudio}
          className="mb-1 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center space-x-2 shadow-lg animate-pulse shrink-0"
        >
          <Volume2 className="w-4 h-4" />
          <span>Chạm vào đây để bật loa nghe tiếng cuộc gọi</span>
        </button>
      )}
      {/* Top Bar: Ultra-compact on Mobile | Full Meet Telemetry on Desktop */}
      {isMobile ? (
        <div className="flex items-center justify-between gap-2 px-1 py-0.5 shrink-0">
          <div className="flex items-center space-x-2 min-w-0">
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                className="h-7 w-7 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center shrink-0 active:scale-95 transition"
                title="Thu nhỏ thành bong bóng"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
            )}
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-xs font-bold text-slate-100 truncate">{roomName}</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 border border-slate-700 text-emerald-400 shrink-0">
              {formatCallTime(callSeconds)}
            </span>
            {/* 2-Button Network Switcher: Wi-Fi (Default) | 4G */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-800 border border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => selectCallNetworkMode('wifi')}
                className={`h-6 px-2 rounded-lg text-[10px] font-bold flex items-center space-x-1 transition ${
                  !forceRelayMode
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Ưu tiên Wi-Fi (WebRTC P2P siêu mượt)"
              >
                <Wifi className="w-3 h-3" />
                <span>Wi-Fi</span>
              </button>
              <button
                type="button"
                onClick={() => selectCallNetworkMode('4g')}
                className={`h-6 px-2 rounded-lg text-[10px] font-bold flex items-center space-x-1 transition ${
                  forceRelayMode
                    ? 'bg-purple-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Chế độ 4G / 5G (Xuyên mạng qua WSS)"
              >
                <Signal className="w-3 h-3" />
                <span>4G</span>
              </button>
            </div>
          </div>
          <div className="flex items-center space-x-1.5 shrink-0">
            {isMobileDualView && (
              <button
                type="button"
                onClick={() => setMobileLayoutMode((m) => (m === 'pip' ? 'split' : 'pip'))}
                className="h-7 px-2 rounded-xl bg-slate-800 border border-slate-700 text-sky-300 text-[10px] font-bold flex items-center space-x-1 active:scale-95 transition"
                title={mobileLayoutMode === 'pip' ? 'Chuyển sang chia đôi 50/50' : 'Chuyển sang góc nổi PiP'}
              >
                {mobileLayoutMode === 'pip' ? (
                  <>
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>Chia đôi</span>
                  </>
                ) : (
                  <>
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                    <span>Góc nổi</span>
                  </>
                )}
              </button>
            )}
            <span className="h-7 px-2 rounded-xl bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200 flex items-center space-x-1">
              <Users className="w-3 h-3 text-sky-400" />
              <span>{peers.size + 1}</span>
            </span>
          </div>
        </div>
      ) : (
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-sky-200/80 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-2xl bg-white border-2 border-sky-200 text-sky-500 shadow-sm shadow-sky-100">
            <Video className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h2 className="text-sm font-black text-sky-950 flex items-center flex-wrap gap-2">
              <span>
                {meetingType === 'direct_voice'
                  ? 'Đàm Thoại Trực Tiếp 1-1'
                  : meetingType === 'direct_video'
                  ? 'Gọi Thấy Mặt Trực Tiếp 1-1'
                  : 'Họp Phòng Ban (Meet)'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-sky-100 text-sky-800 font-mono border border-sky-200 font-bold">
                {roomName}
              </span>
            </h2>
            <p className="text-[11px] text-sky-600/80 font-medium">
              WebRTC P2P Độ Trễ Siêu Thấp • Bật/Tắt Cam &amp; Mic linh hoạt • Chia sẻ màn hình • Giơ tay
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* 2-Button Network Switcher: Wi-Fi (Default P2P) | 4G (Xuyên mạng WSS) */}
          <div className="flex items-center bg-white border border-sky-200 rounded-xl p-0.5 text-[11px] font-bold shadow-sm">
            <button
              type="button"
              onClick={() => selectCallNetworkMode('wifi')}
              className={`px-2.5 py-1 rounded-lg flex items-center space-x-1 transition ${
                !forceRelayMode
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-sky-700 hover:bg-sky-50'
              }`}
              title="Ưu tiên Wi-Fi (WebRTC P2P độ trễ siêu thấp)"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>Wi-Fi{!forceRelayMode && rtcRttMs !== null ? ` (${rtcRttMs}ms)` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => selectCallNetworkMode('4g')}
              className={`px-2.5 py-1 rounded-lg flex items-center space-x-1 transition ${
                forceRelayMode
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-sky-700 hover:bg-sky-50'
              }`}
              title="Chế độ 4G / 5G (Xuyên mạng qua WSS Relay)"
            >
              <Signal className="w-3.5 h-3.5" />
              <span>4G</span>
            </button>
          </div>

          {/* Bandwidth / Latency Preset Switcher */}
          <div className="flex items-center bg-white border border-sky-200 rounded-xl p-0.5 text-[10px] font-bold shadow-sm">
            <button
              type="button"
              onClick={() => handleChangeQualityPreset('ultra_low')}
              className={`px-2 py-1 rounded-lg transition ${
                qualityPreset === 'ultra_low' ? 'bg-sky-500 text-white' : 'text-sky-700 hover:bg-sky-50'
              }`}
              title="Độ trễ thấp nhất (450 kbps, ưu tiên mượt tức thì)"
            >
              Siêu nhanh
            </button>
            <button
              type="button"
              onClick={() => handleChangeQualityPreset('balanced')}
              className={`px-2 py-1 rounded-lg transition ${
                qualityPreset === 'balanced' ? 'bg-sky-500 text-white' : 'text-sky-700 hover:bg-sky-50'
              }`}
              title="Cân bằng nét & mượt (850 kbps)"
            >
              Cân bằng
            </button>
            <button
              type="button"
              onClick={() => handleChangeQualityPreset('hd')}
              className={`px-2 py-1 rounded-lg transition ${
                qualityPreset === 'hd' ? 'bg-sky-500 text-white' : 'text-sky-700 hover:bg-sky-50'
              }`}
              title="Độ nét cao HD 720p (1.5 Mbps)"
            >
              HD
            </button>
          </div>

          <span className="px-3 py-1 rounded-full text-xs font-bold bg-white border border-sky-200 text-sky-800 flex items-center space-x-1.5 shadow-sm">
            <Users className="w-3.5 h-3.5 text-sky-500" />
            <span>{peers.size + 1}</span>
          </span>
          {onMinimize && (
            <button
              type="button"
              onClick={onMinimize}
              className="px-2.5 py-1 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold flex items-center space-x-1 shadow-sm transition"
              title="Thu nhỏ cuộc gọi thành bong bóng để làm việc khác"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Thu nhỏ</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* Force Mute Warning Banner */}
      {isForceMutedByModerator && (
        <div className="px-3 py-1.5 bg-rose-500/15 border border-rose-500/40 rounded-xl flex items-center space-x-2 text-rose-400 text-xs shrink-0 font-medium">
          <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Microphone của bạn đã bị Chủ phòng tắt tiếng cưỡng chế (Force Muted).</span>
        </div>
      )}

      {/* VIDEO STAGE: Mobile Dual-Face (PiP or 50/50 Split) | Mobile Multi-Peer 2-Col | Desktop Grid */}
      {isMobileDualView ? (
        mobileLayoutMode === 'split' ? (
          /* 50/50 Vertical Split — Both Faces Equal Size, Zero Scroll */
          <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
            <div className="flex-1 min-h-0 relative bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden flex items-center justify-center">
              {primaryPeer ? (
                renderRemotePeerContent(primaryPeer, false)
              ) : (
                <div className="flex flex-col items-center justify-center p-4 text-center space-y-2 text-slate-300">
                  <Users className="w-8 h-8 text-sky-400 animate-pulse" />
                  <p className="text-xs font-bold text-slate-100">
                    {meetingType === 'department' ? 'Đang chờ thành viên tham gia...' : `Đang gọi tới ${roomName}...`}
                  </p>
                </div>
              )}
            </div>
            <div className="flex-1 min-h-0 relative bg-slate-900 border-2 border-sky-500/60 rounded-2xl overflow-hidden flex items-center justify-center">
              {renderLocalVideoContent(false)}
            </div>
          </div>
        ) : (
          /* Fullscreen Remote + Floating Self-View PiP (Tap PiP to swap faces!) */
          <div className="flex-1 min-h-0 relative rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xl">
            {/* Main Fullscreen Video */}
            <div className="w-full h-full flex items-center justify-center relative">
              {isSwappedPip ? (
                renderLocalVideoContent(false)
              ) : primaryPeer ? (
                renderRemotePeerContent(primaryPeer, false)
              ) : (
                <div className="flex flex-col items-center justify-center p-6 text-center space-y-2.5 text-slate-300">
                  <div className="w-16 h-16 rounded-full bg-sky-500/15 border border-sky-500/40 flex items-center justify-center">
                    <Users className="w-8 h-8 text-sky-400 animate-pulse" />
                  </div>
                  <p className="text-sm font-bold text-slate-100">
                    {meetingType === 'department'
                      ? 'Đang chờ thành viên phòng ban...'
                      : `Đang gọi tới ${roomName}...`}
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-[240px]">
                    {meetingType === 'department'
                      ? 'Mặt bạn đang hiển thị ở góc trên phải. Chạm vào khung nhỏ để đổi góc.'
                      : 'Đang chờ đối phương nghe máy. Kết nối P2P siêu tốc sẽ bật ngay lập tức.'}
                  </p>
                </div>
              )}
            </div>

            {/* Floating PiP Window (Top-Right — Always Visible Both Faces!) */}
            <div
              onClick={() => primaryPeer && setIsSwappedPip((v) => !v)}
              className="absolute top-3 right-3 w-28 h-40 rounded-2xl overflow-hidden bg-slate-800 border-2 border-sky-400/90 shadow-2xl z-20 flex items-center justify-center cursor-pointer active:scale-95 transition"
              title="Chạm để đảo khung hình"
            >
              {isSwappedPip && primaryPeer
                ? renderRemotePeerContent(primaryPeer, true)
                : renderLocalVideoContent(true)}
            </div>
          </div>
        )
      ) : (
      <div
        className={`flex-1 min-h-0 overflow-y-auto ${
          isMobile
            ? 'grid grid-cols-2 gap-2 auto-rows-[minmax(160px,1fr)]'
            : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 my-3.5'
        }`}
      >
        {/* Local Participant Card (You) */}
        <div
          className={`relative rounded-3xl overflow-hidden flex items-center justify-center shadow-md group ${
            isMobile
              ? 'bg-slate-900 border-2 border-sky-500/70 min-h-[160px]'
              : 'aspect-video bg-white/95 border-2 border-sky-300'
          }`}
        >
          {renderLocalVideoContent(false)}
        </div>

        {/* Remote Peers Cards */}
        {peerList.map((peer) => {
          const isPinned = pinnedSocketId === peer.socketId;
          return (
          <div
            key={peer.socketId}
            className={`relative rounded-3xl overflow-hidden flex items-center justify-center shadow-sm group transition ${
              isMobile
                ? 'bg-slate-900 border border-slate-700 min-h-[160px]'
                : `aspect-video bg-white/95 border-2 ${
                    isPinned ? 'md:col-span-2 lg:col-span-2 border-sky-400 ring-2 ring-sky-300/60' : 'border-sky-200/80 hover:border-sky-300'
                  }`
            }`}
          >
            {renderRemotePeerContent(peer, false)}

            {/* Pin / Spotlight Button (Desktop) */}
            {!isMobile && (
              <button
                type="button"
                onClick={() => setPinnedSocketId(isPinned ? null : peer.socketId)}
                className="absolute top-2 left-2 p-1.5 rounded-xl bg-white/85 hover:bg-white text-sky-700 border border-sky-200 opacity-0 group-hover:opacity-100 transition shadow-sm"
                title={isPinned ? 'Bỏ ghim màn hình' : 'Ghim phóng to thành viên này'}
              >
                {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
          );
        })}

        {peers.size === 0 && !isMobile && (
          <div className="relative aspect-video border-2 border-dashed rounded-3xl flex flex-col items-center justify-center p-4 text-center space-y-2 bg-white/60 border-sky-200 text-sky-600/80">
            <Users className="w-8 h-8 text-sky-400" />
            <p className="text-xs font-bold text-sky-950">
              {meetingType === 'department'
                ? 'Đang chờ thành viên phòng ban tham gia họp... ☁️'
                : `Đang gọi tới ${roomName}...`}
            </p>
            <p className="text-[10px] max-w-xs font-medium text-sky-600/80">
              {meetingType === 'department'
                ? 'Các thành viên khác có thể bấm nút "Họp phòng ban" để tham gia ngay lập tức.'
                : 'Đang chờ đồng nghiệp bấm "Nhận cuộc gọi". Kết nối P2P siêu tốc sẽ bật ngay khi nghe máy.'}
            </p>
          </div>
        )}
      </div>
      )}

      {/* Bottom Floating Control Bar (Google Meet Style) */}
      <div
        className={`flex items-center justify-center flex-wrap gap-2.5 py-2.5 px-4 md:px-6 border-2 rounded-3xl shrink-0 backdrop-blur-md shadow-xl self-center ${
          isMobile
            ? 'bg-slate-800/95 border-slate-700 w-full'
            : 'bg-white/90 border-sky-200 shadow-sky-100/60'
        }`}
      >
        {/* Mic Toggle */}
        <button
          onClick={toggleMic}
          disabled={isForceMutedByModerator}
          className={`p-3 rounded-2xl transition shadow-md ${
            effectivelyMuted
              ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-200'
              : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200'
          } ${isForceMutedByModerator ? 'opacity-60 cursor-not-allowed' : ''}`}
          title={effectivelyMuted ? 'Bật Mic' : 'Tắt Mic'}
        >
          {effectivelyMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {/* Real-Time DSP Noise Suppression Toggle */}
        <button
          type="button"
          onClick={toggleNoiseCancel}
          className={`px-3 py-2.5 rounded-2xl font-bold text-xs transition flex items-center space-x-1.5 shadow-md ${
            isNoiseCancelOn
              ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-200'
              : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200'
          }`}
          title={isNoiseCancelOn ? 'Đang bật lọc nhiễu DSP 4 tầng (bấm để tắt)' : 'Bật khử nhiễu mic DSP 4 tầng'}
        >
          <ShieldCheck className="w-4 h-4" />
          <span className="hidden sm:inline">{isNoiseCancelOn ? 'Khử nhiễu: Bật' : 'Khử nhiễu: Tắt'}</span>
        </button>

        {/* Camera Toggle */}
        <button
          onClick={toggleVideo}
          className={`p-3 rounded-2xl transition shadow-md ${
            isVideoDisabled
              ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-200'
              : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200'
          }`}
          title={isVideoDisabled ? 'Bật Camera' : 'Tắt Camera'}
        >
          {isVideoDisabled ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>

        {/* Front / Back Camera Switcher */}
        <button
          type="button"
          onClick={switchCamera}
          disabled={isSwitchingCamera || isVideoDisabled || isScreenSharing}
          className={`p-3 rounded-2xl transition shadow-md disabled:opacity-40 ${
            cameraFacing === 'environment'
              ? 'bg-amber-400 hover:bg-amber-500 text-amber-950'
              : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200'
          }`}
          title={cameraFacing === 'user' ? 'Đổi sang Camera sau' : 'Đổi sang Camera trước'}
        >
          <SwitchCamera className={`w-5 h-5 ${isSwitchingCamera ? 'animate-spin' : ''}`} />
        </button>

        {/* Screen Share Button (Desktop only — Mobile has Front/Back Cam instead) */}
        {!isMobile && (
          <button
            onClick={toggleScreenShare}
            className={`px-4 py-2.5 rounded-2xl font-bold text-xs transition flex items-center space-x-2 shadow-md ${
              isScreenSharing
                ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-200 animate-pulse'
                : 'bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-500 hover:to-cyan-500 text-white shadow-sky-200'
            }`}
            title={isScreenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình của bạn'}
          >
            {isScreenSharing ? (
              <>
                <MonitorOff className="w-4 h-4 text-white" />
                <span>Dừng chia sẻ</span>
              </>
            ) : (
              <>
                <Monitor className="w-4 h-4 text-white" />
                <span>Chia sẻ màn hình</span>
              </>
            )}
          </button>
        )}

        {/* Raise Hand Button (Google Meet Style) */}
        <button
          type="button"
          onClick={toggleRaiseHand}
          className={`p-3 rounded-2xl transition shadow-md ${
            isHandRaised
              ? 'bg-amber-400 hover:bg-amber-500 text-amber-950 shadow-amber-200'
              : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200'
          }`}
          title={isHandRaised ? 'Hạ tay xuống' : 'Giơ tay phát biểu'}
        >
          <Hand className="w-5 h-5" />
        </button>

        {/* Leave Call Button */}
        <button
          onClick={onLeave}
          className="px-5 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs flex items-center space-x-2 transition shadow-lg shadow-rose-200"
          title="Rời cuộc gọi"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Rời khỏi</span>
        </button>
      </div>
    </div>
  );
};
