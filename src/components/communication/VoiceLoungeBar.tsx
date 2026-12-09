import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  PhoneCall,
  PhoneOff,
  Radio,
  Users,
  Sparkles,
  Video,
} from 'lucide-react';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';

interface VoiceParticipant {
  userId: string;
  username: string;
  fullName: string;
  role: string;
  isMuted?: boolean;
  isSpeaking?: boolean;
}

interface VoiceLoungeBarProps {
  roomId: string;
  roomName: string;
  onOpenVideoCall?: () => void;
}

export const VoiceLoungeBar: React.FC<VoiceLoungeBarProps> = ({
  roomId,
  roomName,
  onOpenVideoCall,
}) => {
  const { socket } = useSocket();
  const { user } = useAuth();

  const [isInVoice, setIsInVoice] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isDeafened, setIsDeafened] = useState<boolean>(false);
  const [isPushToTalk, setIsPushToTalk] = useState<boolean>(false);
  const [isPttPressed, setIsPttPressed] = useState<boolean>(false);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastSpeakingStateRef = useRef<boolean>(false);
  const isInVoiceRef = useRef<boolean>(false);

  useEffect(() => {
    isInVoiceRef.current = isInVoice;
  }, [isInVoice]);

  // Sync with Socket.io Voice Lounge events
  useEffect(() => {
    if (!socket) return;

    // Server payload shape: { userId, userName, username, isSpeaking, isMuted, isDeafened }
    const toParticipant = (u: any): VoiceParticipant => ({
      userId: u.userId,
      username: u.username,
      fullName: u.userName || u.fullName || u.username,
      role: u.role || '',
      isMuted: !!u.isMuted,
      isSpeaking: !!u.isSpeaking,
    });

    const handleVoiceState = (data: { roomId: string; users: any[] }) => {
      if (data.roomId !== roomId) return;
      setParticipants((data.users || []).map(toParticipant));
    };

    const handleUserJoined = (data: { roomId: string; user: any }) => {
      if (data.roomId !== roomId || !data.user) return;
      const p = toParticipant(data.user);
      setParticipants((prev) => [...prev.filter((x) => x.userId !== p.userId), p]);
    };

    const handleUserLeft = (data: { roomId: string; userId: string }) => {
      if (data.roomId !== roomId) return;
      setParticipants((prev) => prev.filter((p) => p.userId !== data.userId));
    };

    const handleUserSpeaking = (data: { roomId: string; userId: string; isSpeaking: boolean }) => {
      if (data.roomId !== roomId) return;
      setParticipants((prev) =>
        prev.map((p) => (p.userId === data.userId ? { ...p, isSpeaking: data.isSpeaking } : p))
      );
    };

    const handleUserMuted = (data: { roomId: string; userId: string; isMuted: boolean }) => {
      if (data.roomId !== roomId) return;
      setParticipants((prev) =>
        prev.map((p) => (p.userId === data.userId ? { ...p, isMuted: data.isMuted } : p))
      );
    };

    socket.on('voice:state', handleVoiceState);
    socket.on('voice:user_joined', handleUserJoined);
    socket.on('voice:user_left', handleUserLeft);
    socket.on('voice:user_speaking', handleUserSpeaking);
    socket.on('voice:user_mute_status', handleUserMuted);

    return () => {
      socket.off('voice:state', handleVoiceState);
      socket.off('voice:user_joined', handleUserJoined);
      socket.off('voice:user_left', handleUserLeft);
      socket.off('voice:user_speaking', handleUserSpeaking);
      socket.off('voice:user_mute_status', handleUserMuted);
    };
  }, [socket, roomId]);

  // Leave voice automatically when switching to another room
  useEffect(() => {
    return () => {
      if (socket && isInVoiceRef.current) {
        socket.emit('voice:leave', { roomId });
        isInVoiceRef.current = false;
      }
      setIsInVoice(false);
      setParticipants([]);
    };
  }, [roomId, socket]);

  // Handle Voice Activity Detection (VAD) via Web Audio Analyser
  useEffect(() => {
    if (!isInVoice || isMuted || isDeafened) {
      if (lastSpeakingStateRef.current && socket) {
        lastSpeakingStateRef.current = false;
        socket.emit('voice:speaking', { roomId, isSpeaking: false });
      }
      return;
    }

    if (isPushToTalk) {
      const speaking = isPttPressed;
      if (speaking !== lastSpeakingStateRef.current && socket) {
        lastSpeakingStateRef.current = speaking;
        socket.emit('voice:speaking', { roomId, isSpeaking: speaking });
      }
      return;
    }

    // Standard VAD using mic level
    let isCancelled = false;

    const initAudio = async () => {
      try {
        if (!mediaStreamRef.current) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (isCancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          mediaStreamRef.current = stream;
        }

        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!audioContextRef.current) {
          audioContextRef.current = new AudioCtx();
        }

        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        const source = ctx.createMediaStreamSource(mediaStreamRef.current);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;

        const buffer = new Uint8Array(analyser.frequencyBinCount);

        const checkVolume = () => {
          if (isCancelled || !analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(buffer);

          let sum = 0;
          for (let i = 0; i < buffer.length; i++) {
            sum += buffer[i];
          }
          const average = sum / buffer.length;
          const isSpeakingNow = average > 18; // Threshold

          if (isSpeakingNow !== lastSpeakingStateRef.current) {
            lastSpeakingStateRef.current = isSpeakingNow;
            if (socket) {
              socket.emit('voice:speaking', { roomId, isSpeaking: isSpeakingNow });
            }
          }

          animationFrameRef.current = requestAnimationFrame(checkVolume);
        };

        checkVolume();
      } catch (e) {
        console.warn('Microphone access for voice lounge failed or permission denied:', e);
      }
    };

    initAudio();

    return () => {
      isCancelled = true;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isInVoice, isMuted, isDeafened, isPushToTalk, isPttPressed, roomId, socket]);

  // Clean up mic when component unmounts or leaving room
  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const handleToggleJoin = async () => {
    if (!socket) return;

    if (isInVoice) {
      // Leave voice
      socket.emit('voice:leave', { roomId });
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      setIsInVoice(false);
      setParticipants([]);
    } else {
      // Join voice
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        socket.emit('voice:join', { roomId });
        setIsInVoice(true);
      } catch (e: any) {
        // Fallback: join even if mic permission is denied (listener mode)
        socket.emit('voice:join', { roomId });
        setIsInVoice(true);
        setIsMuted(true);
      }
    }
  };

  const handleToggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !nextMute));
    }
    if (socket && isInVoice) {
      socket.emit('voice:mute_status', { roomId, isMuted: nextMute });
    }
  };

  const handleToggleDeafen = () => {
    const nextDeaf = !isDeafened;
    setIsDeafened(nextDeaf);
    if (nextDeaf && !isMuted) {
      handleToggleMute();
    }
  };

  return (
    <div className="w-full bg-white/85 border-b border-sky-200/80 px-4 py-2 flex items-center justify-between shrink-0 select-none backdrop-blur-md shadow-sm">
      {/* Left: Lounge Info & Active Speakers List */}
      <div className="flex items-center space-x-3 overflow-hidden">
        <div className="flex items-center space-x-1.5 text-xs font-bold text-sky-950">
          <Video className="w-4 h-4 text-sky-500" />
          <span className="hidden sm:inline">Họp Phòng Ban:</span>
          <span className="text-sky-700 bg-sky-100/80 px-2 py-0.5 rounded-full border border-sky-200 font-bold truncate max-w-[140px] md:max-w-xs">{roomName}</span>
        </div>

        {/* Participants Avatar Pill List */}
        <div className="flex items-center space-x-1.5 pl-2 border-l border-sky-200/80">
          {participants.length === 0 ? (
            <span className="text-[11px] text-sky-500 italic">Họp trực tuyến kiểu Meet • Bật/Tắt Cam & Mic độ trễ thấp ☁️</span>
          ) : (
            participants.map((p) => {
              const isMe = p.userId === user?.id;
              return (
                <div
                  key={p.userId}
                  className={`relative flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition border ${
                    p.isSpeaking
                      ? 'bg-teal-50 text-teal-800 border-teal-300 ring-2 ring-teal-300/50 shadow-sm'
                      : 'bg-sky-50 border border-sky-200 text-sky-800'
                  }`}
                  title={`${p.fullName} (@${p.username})${p.isMuted ? ' • Đã tắt mic' : ''}${p.isSpeaking ? ' • Đang nói' : ''}`}
                >
                  <span className="truncate max-w-[80px]">{isMe ? 'Bạn 🐾' : p.fullName}</span>
                  {p.isMuted && <MicOff className="w-3 h-3 text-rose-500 shrink-0" />}
                  {p.isSpeaking && (
                    <span className="w-2 h-2 rounded-full bg-teal-500 animate-ping shrink-0" />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Meet-Style Department Meeting Button */}
      <div className="flex items-center space-x-2 shrink-0">
        {onOpenVideoCall && (
          <button
            type="button"
            onClick={onOpenVideoCall}
            className="px-4 py-1.5 rounded-xl text-xs font-black flex items-center space-x-1.5 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 text-white shadow-md shadow-sky-200 transition transform hover:-translate-y-0.5"
            title="Mở phòng Họp Phòng Ban (kiểu Google Meet: Bật/Tắt Cam, Mic, Chia sẻ màn hình, Giơ tay)"
          >
            <Video className="w-3.5 h-3.5 text-white" />
            <span>Họp phòng ban</span>
          </button>
        )}
      </div>
    </div>
  );
};

