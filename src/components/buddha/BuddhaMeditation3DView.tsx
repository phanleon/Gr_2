import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, Pause, Music, Sparkles, Flame, Users, RotateCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { ZEN_TRACKS, zenMusicEngine } from '../../utils/zenMusicEngine';

interface LotusSeat {
  id: number;
  label: string;
  x: number;
  z: number;
}

// 20 Ordered Lotus Meditation Seats (4 rows x 5 columns, #1 -> #20)
const LOTUS_SEATS: LotusSeat[] = (() => {
  const rowsZ = [1.48, 1.9, 2.32, 2.74];
  const colsX = [-1.24, -0.62, 0.0, 0.62, 1.24];
  const list: LotusSeat[] = [];
  let id = 1;
  for (const z of rowsZ) {
    for (const x of colsX) {
      list.push({ id, label: `Đài Sen #${id}`, x, z });
      id++;
    }
  }
  return list;
})();

// Altar Incense Burner position where character walks up to offer incense
const INCENSE_OFFER_POS = { x: 0, z: 1.18 };

type CharacterPose = 'standing' | 'walking' | 'meditating' | 'bowing' | 'incense';
type CharacterFacing = 'up' | 'down' | 'left' | 'right';

interface RemotePractitioner {
  socketId: string;
  userId: string;
  fullName: string;
  x: number;
  z: number;
  facing: CharacterFacing;
  pose: CharacterPose;
  seatId: number | null;
  robeColor: string;
  bowCount?: number;
  meditateSeconds?: number;
  statusText?: string;
  joinedAt?: string;
}

const SANCTUARY_STATUS_PRESETS = [
  '🪷 Cầu bình an',
  '🧘 Tĩnh tâm an lạc',
  '🙏 Niệm Phật',
  '✨ Hồi hướng công đức',
  '🕯️ Dâng hương cầu nguyện',
];

function getPoseStatusMeta(pose: CharacterPose, seatId: number | null) {
  switch (pose) {
    case 'meditating':
      return {
        label: seatId ? `🧘 Đang Tọa Thiền (Đài Sen #${seatId})` : '🧘 Đang Tọa Thiền',
        short: '🧘 Tọa thiền',
        cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
      };
    case 'bowing':
      return {
        label: '🙏 Đang Đảnh Lễ Phật',
        short: '🙏 Lạy Phật',
        cls: 'bg-amber-500/25 text-amber-200 border-amber-400/60',
      };
    case 'incense':
      return {
        label: '🪔 Đang Thắp Hương Tam Bảo',
        short: '🪔 Thắp hương',
        cls: 'bg-orange-500/25 text-orange-200 border-orange-400/60',
      };
    case 'walking':
      return {
        label: seatId ? `🚶 Đang đi đến Đài Sen #${seatId}` : '🚶 Đang di chuyển',
        short: '🚶 Đang đi',
        cls: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
      };
    default:
      return {
        label: seatId ? `🪷 Đang đứng tại Đài Sen #${seatId}` : '🧍 Đang đứng chánh điện',
        short: '🧍 Chánh điện',
        cls: 'bg-amber-900/60 text-amber-200 border-amber-500/40',
      };
  }
}

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  r: number;
}

interface LightMote {
  x: number;
  y: number;
  vy: number;
  phase: number;
  r: number;
}

export const BuddhaMeditation3DView: React.FC = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Audio state
  const [selectedTrackId, setSelectedTrackId] = useState<string>(ZEN_TRACKS[0].id);
  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(0.45);

  // Character, Seats & Multiplayer state
  const [selectedSeatId, setSelectedSeatId] = useState<number | null>(null);
  const [pose, setPose] = useState<CharacterPose>('standing');
  const [bowCount, setBowCount] = useState<number>(0);
  const [incenseLit, setIncenseLit] = useState<boolean>(true);
  const [meditateSeconds, setMeditateSeconds] = useState<number>(0);
  const [breathText, setBreathText] = useState<string>('Hít vào nhẹ nhàng...');
  const [statusBanner, setStatusBanner] = useState<string>(
    'Chạm vào Đài Sen (#1–#20) hoặc sàn chánh điện để di chuyển • Bấm Thắp Hương để đi lên dâng hương'
  );
  const [peerCount, setPeerCount] = useState<number>(1);
  const [remotePeers, setRemotePeers] = useState<RemotePractitioner[]>([]);
  const [myStatusText, setMyStatusText] = useState<string>('🪷 Cầu bình an');

  // Mutable 3D world state for 60fps Canvas loop
  const charPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 2.62 });
  const targetPosRef = useRef<{
    x: number;
    z: number;
    onArrive?: 'meditate' | 'incense' | 'stand';
  }>({ x: 0, z: 2.62 });
  const facingRef = useRef<CharacterFacing>('up');
  const poseRef = useRef<CharacterPose>('standing');
  const bowAnimRef = useRef<number>(0);
  const incenseAnimRef = useRef<number>(0);
  const selectedSeatRef = useRef<number | null>(null);
  const incenseLitRef = useRef<boolean>(true);
  const incenseBurstRef = useRef<number>(0);
  const keysPressedRef = useRef<Set<string>>(new Set());
  const peersRef = useRef<Map<string, RemotePractitioner>>(new Map());
  const lastBroadcastRef = useRef<number>(0);
  const bowCountRef = useRef<number>(0);
  const meditateSecondsRef = useRef<number>(0);
  const myStatusTextRef = useRef<string>('🪷 Cầu bình an');

  poseRef.current = pose;
  selectedSeatRef.current = selectedSeatId;
  incenseLitRef.current = incenseLit;
  bowCountRef.current = bowCount;
  meditateSecondsRef.current = meditateSeconds;
  myStatusTextRef.current = myStatusText;

  const syncRemotePeersUI = () => {
    const arr = Array.from(peersRef.current.values());
    setRemotePeers(arr);
    setPeerCount(arr.length + 1);
  };

  const broadcastState = (force = false) => {
    if (!socket) return;
    const now = Date.now();
    if (!force && now - lastBroadcastRef.current < 90) return;
    lastBroadcastRef.current = now;
    socket.emit('sanctuary:update', {
      x: Number(charPosRef.current.x.toFixed(3)),
      z: Number(charPosRef.current.z.toFixed(3)),
      facing: facingRef.current,
      pose: poseRef.current,
      seatId: selectedSeatRef.current,
      bowCount: bowCountRef.current,
      meditateSeconds: meditateSecondsRef.current,
      statusText: myStatusTextRef.current,
    });
  };

  // Join shared Multiplayer Sanctuary Hall via Socket.io
  useEffect(() => {
    if (!socket) return;

    socket.emit('sanctuary:join', {
      x: charPosRef.current.x,
      z: charPosRef.current.z,
      facing: facingRef.current,
      pose: poseRef.current,
      seatId: selectedSeatRef.current,
      bowCount: bowCountRef.current,
      meditateSeconds: meditateSecondsRef.current,
      statusText: myStatusTextRef.current,
    });

    const handleState = ({ participants }: { participants: RemotePractitioner[] }) => {
      const next = new Map<string, RemotePractitioner>();
      (participants || []).forEach((p) => {
        if (p.socketId !== socket.id) {
          next.set(p.socketId, p);
        }
      });
      peersRef.current = next;
      syncRemotePeersUI();
    };

    const handlePeerUpdate = (peer: RemotePractitioner) => {
      if (!peer || peer.socketId === socket.id) return;
      peersRef.current.set(peer.socketId, peer);
      syncRemotePeersUI();
    };

    const handlePeerLeft = ({ socketId }: { socketId: string }) => {
      peersRef.current.delete(socketId);
      syncRemotePeersUI();
    };

    const handleRemoteIncense = ({ byName }: { byName: string }) => {
      incenseBurstRef.current = 45;
      zenMusicEngine.playWoodenFish();
      setStatusBanner(`🪔 ${byName} vừa dâng hương trầm lên Tam Bảo`);
    };

    socket.on('sanctuary:state', handleState);
    socket.on('sanctuary:peer_update', handlePeerUpdate);
    socket.on('sanctuary:peer_left', handlePeerLeft);
    socket.on('sanctuary:incense_lit', handleRemoteIncense);

    return () => {
      socket.emit('sanctuary:leave');
      socket.off('sanctuary:state', handleState);
      socket.off('sanctuary:peer_update', handlePeerUpdate);
      socket.off('sanctuary:peer_left', handlePeerLeft);
      socket.off('sanctuary:incense_lit', handleRemoteIncense);
    };
  }, [socket]);

  // Start Zen music automatically when entering sanctuary; clean stop on exit
  useEffect(() => {
    zenMusicEngine.setVolume(volume);
    zenMusicEngine.start(selectedTrackId);
    setIsMusicPlaying(true);

    return () => {
      zenMusicEngine.stop();
    };
  }, []);

  // Meditation timer & breathing guidance
  useEffect(() => {
    if (pose !== 'meditating') return;
    const t = setInterval(() => {
      setMeditateSeconds((s) => {
        const next = s + 1;
        meditateSecondsRef.current = next;
        const cycle = next % 14;
        if (cycle < 4) setBreathText('🌬️ Hít vào thật sâu (4 giây)...');
        else if (cycle < 8) setBreathText('🪷 Giữ tâm an tịnh (4 giây)...');
        else setBreathText('✨ Thở ra nhẹ nhàng, buông bỏ muộn phiền (6 giây)...');
        if (next % 5 === 0) {
          broadcastState(true);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [pose]);

  const handleChangeMyStatus = (nextStatus: string) => {
    setMyStatusText(nextStatus);
    myStatusTextRef.current = nextStatus;
    broadcastState(true);
    setStatusBanner(`✨ Đã cập nhật trạng thái tu tập: ${nextStatus}`);
  };

  // Keyboard WASD / Arrow movement support on Desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)) {
        keysPressedRef.current.add(e.key.toLowerCase());
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const handleToggleMusic = () => {
    if (isMusicPlaying) {
      zenMusicEngine.stop();
      setIsMusicPlaying(false);
    } else {
      zenMusicEngine.start(selectedTrackId);
      setIsMusicPlaying(true);
    }
  };

  const handleSelectTrack = (trackId: string) => {
    setSelectedTrackId(trackId);
    zenMusicEngine.start(trackId);
    setIsMusicPlaying(true);
  };

  const moveToSeat = (seat: LotusSeat, autoMeditate = false) => {
    setSelectedSeatId(seat.id);
    targetPosRef.current = {
      x: seat.x,
      z: seat.z,
      onArrive: autoMeditate ? 'meditate' : 'stand',
    };
    setPose('walking');
    setStatusBanner(
      autoMeditate
        ? `Đang đi đến ${seat.label} để Tọa Thiền...`
        : `Đang đi đến ${seat.label}...`
    );
  };

  const handleTurnAround = () => {
    const order: CharacterFacing[] = ['up', 'right', 'down', 'left'];
    const idx = order.indexOf(facingRef.current);
    facingRef.current = order[(idx + 1) % order.length];
    broadcastState(true);
    const labelMap: Record<CharacterFacing, string> = {
      up: 'Hướng về Phật Đài',
      down: 'Quay mặt lại phía trước',
      left: 'Quay sang trái',
      right: 'Quay sang phải',
    };
    setStatusBanner(`🔄 ${labelMap[facingRef.current]}`);
  };

  const handleBowToBuddha = () => {
    facingRef.current = 'up';
    zenMusicEngine.playTempleBell();
    bowAnimRef.current = 0.01;
    setPose('bowing');
    const nextBow = bowCountRef.current + 1;
    bowCountRef.current = nextBow;
    setBowCount(nextBow);
    setStatusBanner('🙏 Thành tâm chắp tay đảnh lễ Tây Phương Tam Thánh...');
    broadcastState(true);
  };

  const handleToggleMeditate = () => {
    if (pose === 'meditating') {
      setPose('standing');
      setStatusBanner('Đã xả thiền — Tâm an trí sáng');
      broadcastState(true);
      return;
    }
    const seat = LOTUS_SEATS.find((s) => s.id === selectedSeatId) || LOTUS_SEATS[0];
    setSelectedSeatId(seat.id);
    const dist = Math.hypot(seat.x - charPosRef.current.x, seat.z - charPosRef.current.z);
    zenMusicEngine.playTempleBell();
    if (dist > 0.12) {
      moveToSeat(seat, true);
    } else {
      facingRef.current = 'up';
      setPose('meditating');
      setStatusBanner(`🧘 Đang Tọa Thiền tại ${seat.label}`);
      broadcastState(true);
    }
  };

  // Auto-walk character up to the dragon-carved incense burner and offer incense!
  const handleAutoWalkLightIncense = () => {
    setSelectedSeatId(null);
    targetPosRef.current = {
      x: INCENSE_OFFER_POS.x,
      z: INCENSE_OFFER_POS.z,
      onArrive: 'incense',
    };
    setPose('walking');
    setStatusBanner('🪔 Đang bước lên bàn thờ Tam Bảo để thắp hương...');
  };

  // Interactive 3D Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let time = 0;

    // Load majestic 3D Tây Phương Tam Thánh seated temple sanctuary with dragon-carved incense burner
    const altarImg = new Image();
    altarImg.src = './images/tay_phuong_tam_thanh_3d.jpg?v=2';
    let altarImgReady = false;
    altarImg.onload = () => {
      altarImgReady = true;
    };

    const smoke: SmokeParticle[] = [];
    const motes: LightMote[] = Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.0005 + Math.random() * 0.0007,
      phase: Math.random() * Math.PI * 2,
      r: 1.2 + Math.random() * 2.0,
    }));

    // 3D -> 2D Perspective Projection Helper
    const project = (wx: number, wy: number, wz: number, W: number, H: number) => {
      const fov = Math.min(W, H) * 0.9;
      const camY = 1.15;
      const camZ = 4.15;
      const dz = Math.max(0.4, camZ - wz);
      const scale = fov / dz;
      const sx = W / 2 + wx * scale;
      const sy = H * 0.56 - (wy - camY) * scale * 0.44;
      return { sx, sy, scale };
    };

    const drawHalo = (cx: number, cy: number, r: number, color1: string, color2: string, rot: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      const grad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
      grad.addColorStop(0, color1);
      grad.addColorStop(0.55, color2);
      grad.addColorStop(1, 'rgba(255,215,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Draw luxurious 3D Multi-Layered Golden Lotus Meditation Throne (Đài Hoa Sen Vàng Kim 2 tầng cánh)
    const drawLotusSeat = (seat: LotusSeat, W: number, H: number, t: number) => {
      const sp = project(seat.x, 0, seat.z, W, H);
      const rx = sp.scale * 0.23;
      const ry = sp.scale * 0.095;
      const isSelected = seat.id === selectedSeatRef.current;

      ctx.save();
      ctx.translate(sp.sx, sp.sy);

      // 1. Radiant Golden Halo Aura under Lotus Throne
      const glowPulse = 1 + Math.sin(t * 2.4 + seat.id * 0.5) * 0.08;
      const glow = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx * 1.5 * glowPulse);
      glow.addColorStop(0, isSelected ? 'rgba(254, 240, 138, 0.65)' : 'rgba(250, 204, 21, 0.36)');
      glow.addColorStop(0.55, 'rgba(245, 158, 11, 0.14)');
      glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.5 * glowPulse, ry * 1.75 * glowPulse, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Gilded 3D Pedestal Shadow & Base
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.36, rx * 0.96, ry * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      const drawGoldenPetal = (ang: number, distR: number, pLen: number, pWid: number, bright: boolean) => {
        const px = Math.cos(ang) * rx * distR;
        const py = Math.sin(ang) * ry * distR;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);

        const pGrad = ctx.createLinearGradient(0, 0, pLen, 0);
        if (bright) {
          pGrad.addColorStop(0, '#d97706');
          pGrad.addColorStop(0.45, '#facc15');
          pGrad.addColorStop(0.85, '#fef08a');
          pGrad.addColorStop(1, '#ffffff');
        } else {
          pGrad.addColorStop(0, '#92400e');
          pGrad.addColorStop(0.45, '#eab308');
          pGrad.addColorStop(0.85, '#fde047');
          pGrad.addColorStop(1, '#fef9c3');
        }

        // Authentic pointed lotus petal curve
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(pLen * 0.55, -pWid, pLen, 0);
        ctx.quadraticCurveTo(pLen * 0.55, pWid, 0, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isSelected ? '#fef9c3' : 'rgba(254, 240, 138, 0.75)';
        ctx.lineWidth = isSelected ? 1.1 : 0.75;
        ctx.stroke();
        ctx.restore();
      };

      // 3. Outer Layer: 12 Pointed Golden Lotus Petals
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        drawGoldenPetal(ang, 0.42, rx * 0.74, ry * 0.48, false);
      }

      // 4. Inner Layer: 8 Brighter Upright Golden Petals (offset between outer petals)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
        drawGoldenPetal(ang, 0.28, rx * 0.56, ry * 0.4, true);
      }

      // 5. Luminous Golden Lotus Cushion Center (Đài nhụy sen vàng ròng)
      const centerGrad = ctx.createRadialGradient(0, -ry * 0.15, 1, 0, 0, rx * 0.56);
      centerGrad.addColorStop(0, '#fef9c3');
      centerGrad.addColorStop(0.45, '#fde047');
      centerGrad.addColorStop(0.8, '#f59e0b');
      centerGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = centerGrad;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.05, rx * 0.56, ry * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#ffffff' : '#fef08a';
      ctx.lineWidth = isSelected ? 1.8 : 1.1;
      ctx.stroke();

      // Delicate golden lotus stamen dots ring
      ctx.fillStyle = '#fef9c3';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rx * 0.34, -ry * 0.05 + Math.sin(a) * ry * 0.34, Math.max(1, rx * 0.038), 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Crisp Golden Number Badge (#1..#20)
      const label = `#${seat.id}`;
      ctx.font = `bold ${Math.max(9, Math.min(11, Math.round(rx * 0.38)))}px sans-serif`;
      ctx.fillStyle = isSelected ? '#ffffff' : '#fde047';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, ry * 1.15 + 10);

      ctx.restore();
    };

    // Draw Articulated Human Character with Arms, Legs, Stepping Animation & 4-Way Facing
    const drawHumanCharacter = (
      wx: number,
      wz: number,
      facing: CharacterFacing,
      curPose: CharacterPose,
      displayName: string,
      robeColor: string,
      isLocal: boolean,
      bowProg: number,
      incenseProg: number,
      W: number,
      H: number,
      t: number
    ) => {
      const p = project(wx, 0, wz, W, H);
      const s = p.scale * 0.36;

      ctx.save();
      ctx.translate(p.sx, p.sy);

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 4, s * 0.38, s * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Golden meditation breathing aura
      if (curPose === 'meditating') {
        const pulse = 1 + Math.sin(t * 2.2) * 0.12;
        const aura = ctx.createRadialGradient(0, -s * 0.45, s * 0.08, 0, -s * 0.45, s * 0.95 * pulse);
        aura.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
        aura.addColorStop(0.6, 'rgba(245, 158, 11, 0.16)');
        aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -s * 0.45, s * 0.95 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      const skin = '#fde68a';
      const hair = '#1c1917';
      const lamRobe = robeColor || '#607d94'; // Áo lam đi chùa thanh tịnh
      const pantsColor = '#4a657a'; // Quần lam đồng bộ
      const collarTrim = '#cbd5e1'; // Viền cổ áo lam truyền thống
      const shoeColor = '#334155';

      if (curPose === 'meditating') {
        // Seated Lotus Posture with crossed legs & folded hands
        // Left & Right Crossed Legs
        ctx.fillStyle = pantsColor;
        ctx.beginPath();
        ctx.ellipse(-s * 0.16, -s * 0.07, s * 0.24, s * 0.1, -0.2, 0, Math.PI * 2);
        ctx.ellipse(s * 0.16, -s * 0.07, s * 0.24, s * 0.1, 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Torso (Áo lam đi chùa)
        ctx.fillStyle = lamRobe;
        ctx.beginPath();
        ctx.roundRect(-s * 0.21, -s * 0.56, s * 0.42, s * 0.48, s * 0.1);
        ctx.fill();

        // Traditional Buddhist lam V-collar & lapel
        ctx.strokeStyle = collarTrim;
        ctx.lineWidth = Math.max(1.5, s * 0.032);
        ctx.beginPath();
        ctx.moveTo(-s * 0.11, -s * 0.55);
        ctx.lineTo(0, -s * 0.36);
        ctx.lineTo(s * 0.11, -s * 0.55);
        ctx.stroke();

        // Folded Arms & Hands in Dhyana Mudra
        ctx.strokeStyle = lamRobe;
        ctx.lineWidth = Math.max(3, s * 0.11);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-s * 0.2, -s * 0.48);
        ctx.quadraticCurveTo(-s * 0.28, -s * 0.25, -s * 0.06, -s * 0.18);
        ctx.moveTo(s * 0.2, -s * 0.48);
        ctx.quadraticCurveTo(s * 0.28, -s * 0.25, s * 0.06, -s * 0.18);
        ctx.stroke();

        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(0, -s * 0.18, s * 0.065, 0, Math.PI * 2);
        ctx.fill();

        // Head
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(0, -s * 0.74, s * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hair;
        if (facing === 'up') {
          ctx.beginPath();
          ctx.arc(0, -s * 0.75, s * 0.165, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, -s * 0.78, s * 0.16, Math.PI, Math.PI * 2);
          ctx.fill();
          // Serene closed meditating eyes
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(-s * 0.055, -s * 0.74, s * 0.03, 0.1 * Math.PI, 0.9 * Math.PI);
          ctx.moveTo(s * 0.025, -s * 0.74);
          ctx.arc(s * 0.055, -s * 0.74, s * 0.03, 0.1 * Math.PI, 0.9 * Math.PI);
          ctx.stroke();
        }
      } else {
        // Articulated Standing / Walking / Bowing / Offering Incense
        const step = curPose === 'walking' ? Math.sin(t * 11) : 0;
        const bob = curPose === 'walking' ? Math.abs(Math.sin(t * 11)) * s * 0.06 : 0;
        const bowAngle = curPose === 'bowing' ? Math.sin(bowProg * Math.PI) * 0.48 : 0;
        const dirSign = facing === 'left' ? -1 : 1;
        const isSide = facing === 'left' || facing === 'right';

        ctx.save();
        ctx.translate(0, -bob);

        // 1. TWO ANIMATED LEGS & FEET
        const leftLegSwing = step * s * 0.15;
        const rightLegSwing = -step * s * 0.15;
        ctx.lineCap = 'round';
        ctx.strokeStyle = pantsColor;
        ctx.lineWidth = Math.max(3, s * 0.11);

        // Left leg
        ctx.beginPath();
        ctx.moveTo(isSide ? 0 : -s * 0.09, -s * 0.36);
        ctx.lineTo((isSide ? 0 : -s * 0.1) + leftLegSwing, -s * 0.04);
        ctx.stroke();
        // Right leg
        ctx.beginPath();
        ctx.moveTo(isSide ? 0 : s * 0.09, -s * 0.36);
        ctx.lineTo((isSide ? 0 : s * 0.1) + rightLegSwing, -s * 0.04);
        ctx.stroke();

        // Shoes
        ctx.fillStyle = shoeColor;
        ctx.beginPath();
        ctx.ellipse((isSide ? 0 : -s * 0.1) + leftLegSwing, -s * 0.02, s * 0.07, s * 0.035, 0, 0, Math.PI * 2);
        ctx.ellipse((isSide ? 0 : s * 0.1) + rightLegSwing, -s * 0.02, s * 0.07, s * 0.035, 0, 0, Math.PI * 2);
        ctx.fill();

        // 2. UPPER BODY (tilts smoothly when bowing)
        ctx.save();
        ctx.translate(0, -s * 0.36);
        ctx.scale(1, 1 - bowAngle * 0.42);

        // Torso (Áo lam đi chùa)
        ctx.fillStyle = lamRobe;
        ctx.beginPath();
        ctx.roundRect(isSide ? -s * 0.14 : -s * 0.2, -s * 0.44, isSide ? s * 0.28 : s * 0.4, s * 0.48, s * 0.09);
        ctx.fill();

        // Traditional Vietnamese Buddhist lam collar & frog buttons (nút tàu)
        ctx.strokeStyle = collarTrim;
        ctx.lineWidth = Math.max(1.5, s * 0.03);
        ctx.beginPath();
        ctx.moveTo(-s * 0.1, -s * 0.43);
        ctx.lineTo(0, -s * 0.28);
        ctx.lineTo(s * 0.1, -s * 0.43);
        ctx.stroke();

        if (facing === 'down') {
          ctx.fillStyle = collarTrim;
          [-0.22, -0.14, -0.06].forEach((by) => {
            ctx.beginPath();
            ctx.arc(0, s * by, Math.max(1.2, s * 0.018), 0, Math.PI * 2);
            ctx.fill();
          });
        }

        // 3. TWO ARTICULATED ARMS & HANDS (Tay áo lam rộng thanh thoát)
        ctx.strokeStyle = lamRobe;
        ctx.lineWidth = Math.max(3, s * 0.095);
        if (curPose === 'incense' || curPose === 'bowing') {
          // Both arms raised with palms joined / holding 3 glowing incense sticks!
          const raiseY = curPose === 'incense' ? -s * 0.52 - Math.sin(incenseProg * Math.PI) * s * 0.08 : -s * 0.42;
          ctx.beginPath();
          ctx.moveTo(-s * 0.18, -s * 0.38);
          ctx.lineTo(-s * 0.05, raiseY);
          ctx.moveTo(s * 0.18, -s * 0.38);
          ctx.lineTo(s * 0.05, raiseY);
          ctx.stroke();

          // Hands
          ctx.fillStyle = skin;
          ctx.beginPath();
          ctx.arc(0, raiseY, s * 0.055, 0, Math.PI * 2);
          ctx.fill();

          // 3 Glowing Lit Incense Sticks in hands during 'incense' pose!
          if (curPose === 'incense') {
            [-4, 0, 4].forEach((ox) => {
              ctx.strokeStyle = '#d97706';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(ox * 0.5, raiseY);
              ctx.lineTo(ox, raiseY - s * 0.26);
              ctx.stroke();
              // Glowing red-orange incense tip
              ctx.fillStyle = '#fb923c';
              ctx.beginPath();
              ctx.arc(ox, raiseY - s * 0.27, 2.5, 0, Math.PI * 2);
              ctx.fill();
            });
          }
        } else {
          // Natural swinging arms while walking / relaxed while standing
          const armSwing = step * s * 0.16;
          // Left arm
          ctx.beginPath();
          ctx.moveTo(isSide ? 0 : -s * 0.19, -s * 0.38);
          ctx.lineTo((isSide ? 0 : -s * 0.23) - armSwing, -s * 0.12);
          ctx.stroke();
          // Right arm
          ctx.beginPath();
          ctx.moveTo(isSide ? 0 : s * 0.19, -s * 0.38);
          ctx.lineTo((isSide ? 0 : s * 0.23) + armSwing, -s * 0.12);
          ctx.stroke();

          // Hands
          ctx.fillStyle = skin;
          ctx.beginPath();
          ctx.arc((isSide ? 0 : -s * 0.23) - armSwing, -s * 0.1, s * 0.045, 0, Math.PI * 2);
          ctx.arc((isSide ? 0 : s * 0.23) + armSwing, -s * 0.1, s * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }

        // 4. HEAD & DIRECTIONAL FACE (shows eyes/smile when turned forward, back of hair when facing Buddha)
        const headY = -s * 0.6 + bowAngle * s * 0.14;
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(0, headY, s * 0.155, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hair;
        if (facing === 'up') {
          // Back of head (facing the Buddha statues)
          ctx.beginPath();
          ctx.arc(0, headY - s * 0.01, s * 0.16, 0, Math.PI * 2);
          ctx.fill();
        } else if (facing === 'down') {
          // Front of head (turned around facing camera — eyes & serene smile visible!)
          ctx.beginPath();
          ctx.arc(0, headY - s * 0.03, s * 0.155, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1c1917';
          ctx.beginPath();
          ctx.arc(-s * 0.055, headY, s * 0.022, 0, Math.PI * 2);
          ctx.arc(s * 0.055, headY, s * 0.022, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#9a3412';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(0, headY + s * 0.04, s * 0.04, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        } else {
          // Left / Right side profile
          ctx.beginPath();
          ctx.arc(-dirSign * s * 0.03, headY - s * 0.02, s * 0.155, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = skin;
          ctx.beginPath();
          ctx.arc(dirSign * s * 0.05, headY + s * 0.01, s * 0.11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1c1917';
          ctx.beginPath();
          ctx.arc(dirSign * s * 0.09, headY, s * 0.02, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        ctx.restore();
      }

      // Nameplate + Live Pose Status Pill above character
      const poseShort = getPoseStatusMeta(curPose, null).short;
      const tag = isLocal ? `${displayName} (Bạn)` : displayName;
      ctx.font = 'bold 11px sans-serif';
      const tw = ctx.measureText(tag).width + 14;
      const tagY = curPose === 'meditating' ? -s * 1.05 : -s * 1.25;
      ctx.fillStyle = isLocal ? 'rgba(28, 16, 8, 0.9)' : 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, tagY - 12, tw, 18, 9);
      ctx.fill();
      ctx.strokeStyle = isLocal ? 'rgba(250, 204, 21, 0.85)' : 'rgba(148, 163, 184, 0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = isLocal ? '#fde047' : '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText(tag, 0, tagY);

      // Live Pose Status Pill above Nameplate
      ctx.font = 'bold 9.5px sans-serif';
      const sw = ctx.measureText(poseShort).width + 12;
      const statusY = tagY - 19;
      ctx.fillStyle =
        curPose === 'meditating'
          ? 'rgba(6, 78, 59, 0.92)'
          : curPose === 'bowing' || curPose === 'incense'
          ? 'rgba(146, 64, 14, 0.92)'
          : 'rgba(30, 41, 59, 0.85)';
      ctx.beginPath();
      ctx.roundRect(-sw / 2, statusY - 10, sw, 15, 7);
      ctx.fill();
      ctx.fillStyle = curPose === 'meditating' ? '#6ee7b7' : '#fde68a';
      ctx.fillText(poseShort, 0, statusY + 1);

      ctx.restore();
    };

    const render = () => {
      time += 0.016;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(320, rect.width);
      const H = Math.max(300, rect.height);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Update Keyboard Movement (updates facing direction automatically so character turns around!)
      const keys = keysPressedRef.current;
      let moveX = 0;
      let moveZ = 0;
      if (keys.has('arrowleft') || keys.has('a')) moveX -= 0.026;
      if (keys.has('arrowright') || keys.has('d')) moveX += 0.026;
      if (keys.has('arrowup') || keys.has('w')) moveZ -= 0.026;
      if (keys.has('arrowdown') || keys.has('s')) moveZ += 0.026;

      if (moveX !== 0 || moveZ !== 0) {
        if (Math.abs(moveX) > Math.abs(moveZ)) {
          facingRef.current = moveX < 0 ? 'left' : 'right';
        } else {
          facingRef.current = moveZ < 0 ? 'up' : 'down';
        }
        charPosRef.current.x = Math.max(-1.45, Math.min(1.45, charPosRef.current.x + moveX));
        charPosRef.current.z = Math.max(1.2, Math.min(2.9, charPosRef.current.z + moveZ));
        targetPosRef.current = { x: charPosRef.current.x, z: charPosRef.current.z };
        if (poseRef.current !== 'walking') setPose('walking');
        broadcastState();
      } else if (poseRef.current === 'walking') {
        const dx = targetPosRef.current.x - charPosRef.current.x;
        const dz = targetPosRef.current.z - charPosRef.current.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.03) {
          // Set facing toward walking direction
          if (Math.abs(dx) > Math.abs(dz)) {
            facingRef.current = dx < 0 ? 'left' : 'right';
          } else {
            facingRef.current = dz < 0 ? 'up' : 'down';
          }
          const speed = 0.034;
          charPosRef.current.x += (dx / dist) * Math.min(speed, dist);
          charPosRef.current.z += (dz / dist) * Math.min(speed, dist);
          broadcastState();
        } else {
          charPosRef.current.x = targetPosRef.current.x;
          charPosRef.current.z = targetPosRef.current.z;
          const arriveAction = targetPosRef.current.onArrive;
          targetPosRef.current.onArrive = undefined;

          if (arriveAction === 'meditate') {
            facingRef.current = 'up';
            setPose('meditating');
            setStatusBanner('🧘 Đã yên vị trên Đài Sen — Bắt đầu Tọa Thiền');
            broadcastState(true);
          } else if (arriveAction === 'incense') {
            facingRef.current = 'up';
            incenseAnimRef.current = 0.01;
            setIncenseLit(true);
            incenseBurstRef.current = 55;
            zenMusicEngine.playTempleBell();
            socket?.emit('sanctuary:incense_lit');
            setPose('incense');
            setStatusBanner('🪔 Đang dâng 3 nén hương trầm lên Tam Bảo...');
            broadcastState(true);
          } else {
            facingRef.current = 'up';
            setPose('standing');
            setStatusBanner('Đã đến vị trí — Bấm "Lạy Phật", "Tọa Thiền" hoặc "Quay người"');
            broadcastState(true);
          }
        }
      }

      // Update bow animation
      if (poseRef.current === 'bowing') {
        bowAnimRef.current += 0.014;
        if (bowAnimRef.current >= 1) {
          bowAnimRef.current = 0;
          setPose('standing');
          setStatusBanner('🙏 Đảnh lễ hoàn mãn — Nguyện tâm an lạc');
          broadcastState(true);
        }
      }

      // Update auto-incense offering animation
      if (poseRef.current === 'incense') {
        incenseAnimRef.current += 0.009;
        if (incenseAnimRef.current >= 1) {
          incenseAnimRef.current = 0;
          setPose('standing');
          setStatusBanner('🪔 Đã thắp hương hoàn mãn — Hương trầm tỏa ngát chánh điện');
          broadcastState(true);
        }
      }

      // 1. Warm Sanctuary Background + 3D Tây Phương Tam Thánh Seated Temple Shrine
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#180b04');
      bgGrad.addColorStop(0.55, '#2b1407');
      bgGrad.addColorStop(1, '#120803');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const altarH = H * 0.65;
      if (altarImgReady && altarImg.naturalWidth > 0) {
        const imgAspect = altarImg.naturalWidth / altarImg.naturalHeight;
        const boxAspect = W / altarH;
        let drawW = W;
        let drawH = altarH;
        let drawX = 0;
        let drawY = 0;
        if (boxAspect > imgAspect) {
          drawH = altarH;
          drawW = drawH * imgAspect;
          drawX = (W - drawW) / 2;
        } else {
          drawW = W;
          drawH = drawW / imgAspect;
          drawY = Math.max(0, (altarH - drawH) * 0.5);
        }
        ctx.drawImage(altarImg, drawX, drawY, drawW, drawH);

        if (drawX > 0) {
          const leftVig = ctx.createLinearGradient(drawX, 0, drawX + 56, 0);
          leftVig.addColorStop(0, '#180b04');
          leftVig.addColorStop(1, 'rgba(24,11,4,0)');
          ctx.fillStyle = leftVig;
          ctx.fillRect(drawX, 0, 56, altarH);

          const rightVig = ctx.createLinearGradient(drawX + drawW - 56, 0, drawX + drawW, 0);
          rightVig.addColorStop(0, 'rgba(24,11,4,0)');
          rightVig.addColorStop(1, '#180b04');
          ctx.fillStyle = rightVig;
          ctx.fillRect(drawX + drawW - 56, 0, 56, altarH);
        }

        // Animated golden halo shimmer
        const shimmer = 0.08 + 0.06 * Math.sin(time * 1.8);
        drawHalo(drawX + drawW * 0.5, drawY + drawH * 0.25, drawH * 0.23, `rgba(253,224,71,${shimmer * 2})`, 'rgba(245,158,11,0)', time * 0.18);
        drawHalo(drawX + drawW * 0.2, drawY + drawH * 0.34, drawH * 0.16, `rgba(253,224,71,${shimmer * 1.7})`, 'rgba(245,158,11,0)', -time * 0.15);
        drawHalo(drawX + drawW * 0.8, drawY + drawH * 0.34, drawH * 0.16, `rgba(253,224,71,${shimmer * 1.7})`, 'rgba(245,158,11,0)', time * 0.15);

        // Soft bottom blend into 3D wooden floor
        const seamGrad = ctx.createLinearGradient(0, altarH - 36, 0, altarH + 14);
        seamGrad.addColorStop(0, 'rgba(28, 13, 5, 0)');
        seamGrad.addColorStop(0.75, 'rgba(38, 19, 8, 0.88)');
        seamGrad.addColorStop(1, '#261207');
        ctx.fillStyle = seamGrad;
        ctx.fillRect(0, altarH - 36, W, 50);
      }

      // 2. 3D Perspective Wooden Temple Floor
      const floorTopY = altarH - 4;
      const floorGrad = ctx.createLinearGradient(0, floorTopY, 0, H);
      floorGrad.addColorStop(0, '#33180a');
      floorGrad.addColorStop(0.5, '#241107');
      floorGrad.addColorStop(1, '#140903');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorTopY, W, H - floorTopY);

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.lineWidth = 1;
      for (let gx = -2.2; gx <= 2.21; gx += 0.55) {
        const a = project(gx, 0, 0.7, W, H);
        const b = project(gx, 0, 3.2, W, H);
        ctx.beginPath();
        ctx.moveTo(a.sx, Math.max(floorTopY, a.sy));
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
      for (let gz = 1.0; gz <= 3.0; gz += 0.45) {
        const a = project(-2.4, 0, gz, W, H);
        const b = project(2.4, 0, gz, W, H);
        if (a.sy >= floorTopY) {
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      }

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, floorTopY);
      ctx.lineTo(W, floorTopY);
      ctx.stroke();

      // 3. Live Animated Incense Smoke from the 3 lit sticks of the Dragon-Carved Burner
      const smokeOriginX = W / 2;
      const smokeOriginY = altarH * 0.63;
      const emitChance = incenseBurstRef.current > 0 ? 0.95 : 0.42;
      if (incenseBurstRef.current > 0) incenseBurstRef.current--;
      if (incenseLitRef.current && Math.random() < emitChance) {
        const stickOffset = (Math.floor(Math.random() * 3) - 1) * 10;
        smoke.push({
          x: smokeOriginX + stickOffset + (Math.random() - 0.5) * 3,
          y: smokeOriginY,
          vx: (Math.random() - 0.5) * 0.28,
          vy: -0.6 - Math.random() * 0.5,
          alpha: 0.48,
          r: 2.5 + Math.random() * 3.8,
        });
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const sp = smoke[i];
        sp.x += sp.vx + Math.sin(time * 2 + i) * 0.18;
        sp.y += sp.vy;
        sp.r += 0.065;
        sp.alpha -= 0.004;
        if (sp.alpha <= 0) {
          smoke.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(254, 243, 199, ${sp.alpha})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Draw 2 Ordered Blooming Lotus Meditation Seats (#1 & #2)
      LOTUS_SEATS.forEach((seat) => drawLotusSeat(seat, W, H, time));

      // 5. Depth-Sort & Draw ALL Characters (Local User + All Multiplayer Peers in same room!)
      const allChars: Array<{
        x: number;
        z: number;
        facing: CharacterFacing;
        pose: CharacterPose;
        name: string;
        robeColor: string;
        isLocal: boolean;
      }> = [
        {
          x: charPosRef.current.x,
          z: charPosRef.current.z,
          facing: facingRef.current,
          pose: poseRef.current,
          name: user?.full_name || 'Phật Tử',
          robeColor: '#607d94',
          isLocal: true,
        },
        ...Array.from(peersRef.current.values()).map((p) => ({
          x: p.x,
          z: p.z,
          facing: p.facing,
          pose: p.pose,
          name: p.fullName,
          robeColor: p.robeColor || '#5c7c99',
          isLocal: false,
        })),
      ];

      // Sort back-to-front by Z so closer characters cleanly overlap farther ones
      allChars.sort((a, b) => a.z - b.z);
      allChars.forEach((c) => {
        drawHumanCharacter(
          c.x,
          c.z,
          c.facing,
          c.pose,
          c.name,
          c.robeColor,
          c.isLocal,
          c.isLocal ? bowAnimRef.current : 0.5,
          c.isLocal ? incenseAnimRef.current : 0.5,
          W,
          H,
          time
        );
      });

      // 6. Floating Golden Light Motes
      motes.forEach((m) => {
        m.y -= m.vy;
        if (m.y < 0) {
          m.y = 1;
          m.x = Math.random();
        }
        const mx = m.x * W + Math.sin(time + m.phase) * 14;
        const my = m.y * H;
        ctx.fillStyle = `rgba(253, 224, 71, ${0.22 + 0.32 * Math.sin(time * 2 + m.phase)})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      });

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [user?.full_name, socket]);

  // Click / Tap on 3D Canvas: walk to Lotus Seat #1/#2 OR walk freely to any spot on floor
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const W = rect.width;
    const H = rect.height;

    const fov = Math.min(W, H) * 0.9;
    const camY = 1.15;
    const camZ = 4.15;

    // 1. Check closest clicked Lotus Seat (#1..#20)
    let closestSeat: LotusSeat | null = null;
    let closestDist = 36;
    for (const seat of LOTUS_SEATS) {
      const dz = Math.max(0.4, camZ - seat.z);
      const scale = fov / dz;
      const sx = W / 2 + seat.x * scale;
      const sy = H * 0.56 - (0 - camY) * scale * 0.44;
      const d = Math.hypot(clickX - sx, clickY - sy);
      if (d < closestDist) {
        closestDist = d;
        closestSeat = seat;
      }
    }
    if (closestSeat) {
      moveToSeat(closestSeat, false);
      return;
    }

    // 2. Otherwise walk freely to the tapped spot on the temple floor (allows turning & walking back!)
    const floorTopY = H * 0.65;
    if (clickY >= floorTopY) {
      const relY = Math.max(0.05, Math.min(1, (clickY - floorTopY) / (H - floorTopY)));
      const worldZ = 1.25 + relY * 1.65;
      const dz = Math.max(0.4, camZ - worldZ);
      const scale = fov / dz;
      const worldX = Math.max(-1.45, Math.min(1.45, (clickX - W / 2) / scale));
      setSelectedSeatId(null);
      targetPosRef.current = { x: worldX, z: worldZ, onArrive: 'stand' };
      setPose('walking');
      setStatusBanner('Đang di chuyển trong chánh điện...');
    }
  };

  const mins = Math.floor(meditateSeconds / 60);
  const secs = meditateSeconds % 60;

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto scroll-touch p-3 sm:p-4 md:p-5 pb-24 md:pb-6 space-y-4 bg-gradient-to-b from-[#1c1006] via-[#261408] to-[#120903] text-amber-50">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-500/30">
        <div className="flex items-center space-x-2.5">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-xl shadow-[0_0_16px_rgba(245,158,11,0.4)]">
            🪷
          </div>
          <div>
            <h1 className="text-sm sm:text-base md:text-lg font-black text-amber-200 flex items-center space-x-2">
              <span>Chánh Điện Lạy Phật & Tọa Thiền 3D</span>
            </h1>
            <p className="text-[11px] text-amber-300/80">{statusBanner}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-xl bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 flex items-center space-x-1">
            <Users className="w-3.5 h-3.5" />
            <span>{peerCount} người chung phòng</span>
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-amber-950/90 border border-amber-500/40 text-amber-300">
            🙏 Đảnh lễ: {bowCount}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-amber-950/90 border border-amber-500/40 text-amber-200 font-mono">
            🧘 {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* 3D Interactive Temple Sanctuary Canvas */}
      <div className="relative w-full h-[380px] sm:h-[460px] md:h-[520px] rounded-3xl overflow-hidden border-2 border-amber-500/40 shadow-[0_12px_40px_rgba(245,158,11,0.25)]">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="w-full h-full block cursor-pointer"
        />

        {/* Breathing Guide Overlay when Meditating */}
        {pose === 'meditating' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-amber-950/90 border border-amber-400/60 text-xs font-bold text-amber-200 shadow-xl backdrop-blur-md whitespace-nowrap animate-fade-in">
            {breathText}
          </div>
        )}

        {/* Hint Pill */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded-lg bg-black/60 border border-amber-500/30 text-[10px] text-amber-200/90">
          Chạm Đài Sen (#1–#20) hoặc sàn gỗ để đi lại • Phím WASD / Mũi tên • Nhiều người cùng tu tập trực tiếp
        </div>
      </div>

      {/* Quick Lotus Seat Selector & Ritual Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* 20 Ordered Lotus Seats & Ritual Controls */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-950/50 border border-amber-500/30 space-y-3">
          <div className="text-xs font-bold text-amber-300 flex items-center space-x-1.5">
            <Sparkles className="w-4 h-4" />
            <span>20 Đài Hoa Sen Tọa Thiền (#1 – #20) & Nghi Lễ</span>
          </div>

          {/* 20 Ordered Lotus Seat Buttons (5 columns x 4 rows) */}
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {LOTUS_SEATS.map((seat) => {
              const active = seat.id === selectedSeatId;
              const occupant = remotePeers.find((p) => p.seatId === seat.id);
              return (
                <button
                  key={seat.id}
                  type="button"
                  onClick={() => moveToSeat(seat, false)}
                  className={`relative min-h-[34px] px-1 rounded-xl text-[11px] font-bold border transition active:scale-95 flex items-center justify-center ${
                    active
                      ? 'bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-amber-950 border-yellow-100 shadow-[0_0_12px_rgba(250,204,21,0.55)]'
                      : occupant
                      ? 'bg-emerald-950/85 text-emerald-200 border-emerald-400/60 hover:border-yellow-300'
                      : 'bg-amber-950/80 text-amber-200 border-amber-500/40 hover:border-yellow-300'
                  }`}
                  title={occupant ? `${seat.label} — ${occupant.fullName} đang ngồi` : seat.label}
                >
                  <span>🪷{seat.id}</span>
                  {occupant && !active && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-amber-950" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Main Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              type="button"
              onClick={handleAutoWalkLightIncense}
              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-amber-950 text-xs font-black shadow-lg active:scale-95 transition flex items-center justify-center space-x-1"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Thắp Hương</span>
            </button>

            <button
              type="button"
              onClick={handleBowToBuddha}
              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-amber-950 text-xs font-black shadow-lg active:scale-95 transition flex items-center justify-center space-x-1"
            >
              <span>🙏</span>
              <span>Lạy Phật</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMeditate}
              className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-black shadow-lg active:scale-95 transition flex items-center justify-center space-x-1 border ${
                pose === 'meditating'
                  ? 'bg-emerald-600 text-white border-emerald-400'
                  : 'bg-amber-900/80 hover:bg-amber-800 text-amber-100 border-amber-500/40'
              }`}
            >
              <span>🧘</span>
              <span>{pose === 'meditating' ? 'Xả Thiền' : 'Tọa Thiền'}</span>
            </button>

            <button
              type="button"
              onClick={handleTurnAround}
              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-amber-900/70 hover:bg-amber-800 text-amber-200 border border-amber-500/35 text-xs font-bold active:scale-95 transition flex items-center justify-center space-x-1"
              title="Quay hướng nhân vật"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Quay lại</span>
            </button>

            <button
              type="button"
              onClick={() => zenMusicEngine.playWoodenFish()}
              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-amber-900/70 hover:bg-amber-800 text-amber-200 border border-amber-500/35 text-xs font-bold active:scale-95 transition flex items-center justify-center space-x-1 col-span-2 sm:col-span-1"
            >
              <span>🔔</span>
              <span>Gõ Mõ</span>
            </button>
          </div>
        </div>

        {/* Zen Instrumental Music Player */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-950/50 border border-amber-500/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-amber-300 flex items-center space-x-1.5">
              <Music className="w-4 h-4" />
              <span>Nhạc Thiền Tâm Không Lời (Offline)</span>
            </div>

            <button
              type="button"
              onClick={handleToggleMusic}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 text-xs font-black flex items-center space-x-1 shadow active:scale-95"
            >
              {isMusicPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isMusicPlaying ? 'Tạm dừng' : 'Phát nhạc'}</span>
            </button>
          </div>

          {/* Track List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {ZEN_TRACKS.map((track) => {
              const active = track.id === selectedTrackId;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => handleSelectTrack(track.id)}
                  className={`p-2 rounded-xl text-left border transition flex items-center space-x-2 ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                      : 'bg-amber-950/70 border-amber-500/20 text-amber-200/80 hover:border-amber-400/50'
                  }`}
                >
                  <span className="text-base shrink-0">{track.emoji}</span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold truncate">{track.name}</div>
                    <div className="text-[9px] text-amber-300/70 truncate">{track.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Volume Control */}
          <div className="flex items-center space-x-2.5 pt-0.5">
            {volume === 0 ? (
              <VolumeX className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                zenMusicEngine.setVolume(v);
              }}
              className="flex-1 accent-amber-400 cursor-pointer"
            />
            <span className="text-[10px] font-mono text-amber-300 w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* Live Participants & Real-Time Sanctuary Status Roster */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-950/55 border border-amber-500/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-500/25">
          <div className="flex items-center space-x-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <span className="text-xs sm:text-sm font-black text-amber-200">
              Trạng Thái Người Tham Gia Chánh Điện ({peerCount} người)
            </span>
          </div>

          {/* Quick Personal Prayer / Mindfulness Status Picker */}
          <div className="flex flex-wrap items-center gap-1">
            {SANCTUARY_STATUS_PRESETS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => handleChangeMyStatus(st)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                  myStatusText === st
                    ? 'bg-amber-400 text-amber-950 border-yellow-200 shadow'
                    : 'bg-amber-950/80 text-amber-200/85 border-amber-500/30 hover:border-amber-400'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Participant Cards Grid (Local User + All Remote Peers) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {[
            {
              socketId: 'local_self',
              userId: user?.id || 'me',
              fullName: user?.full_name || user?.username || 'Bạn',
              pose,
              seatId: selectedSeatId,
              bowCount,
              meditateSeconds,
              statusText: myStatusText,
              isLocal: true,
            },
            ...remotePeers.map((p) => ({
              ...p,
              bowCount: p.bowCount ?? 0,
              meditateSeconds: p.meditateSeconds ?? 0,
              statusText: p.statusText || '🪷 Cầu bình an',
              isLocal: false,
            })),
          ].map((member) => {
            const pm = getPoseStatusMeta(member.pose, member.seatId);
            const mMin = Math.floor((member.meditateSeconds || 0) / 60);
            const mSec = (member.meditateSeconds || 0) % 60;

            return (
              <div
                key={member.socketId}
                className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 transition ${
                  member.isLocal
                    ? 'bg-amber-900/45 border-amber-400/60 shadow-[0_0_12px_rgba(245,158,11,0.18)]'
                    : 'bg-black/35 border-amber-500/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    <div className="relative w-8 h-8 rounded-full bg-slate-600/80 border border-amber-400/50 flex items-center justify-center text-xs font-black text-amber-100 shrink-0">
                      {member.fullName.charAt(0).toUpperCase()}
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-amber-950" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-amber-100 truncate">
                        {member.fullName}{' '}
                        {member.isLocal && (
                          <span className="text-[10px] font-bold text-amber-300">(Bạn)</span>
                        )}
                      </div>
                      <div className="text-[10px] text-amber-300/85 truncate">{member.statusText}</div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-amber-500/20">
                  <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${pm.cls}`}>
                    {pm.label}
                  </span>
                  <div className="flex items-center space-x-2 text-[10px] font-mono text-amber-200/90">
                    <span>🙏 {member.bowCount}</span>
                    <span>
                      ⏱️ {String(mMin).padStart(2, '0')}:{String(mSec).padStart(2, '0')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
