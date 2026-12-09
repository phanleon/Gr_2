/**
 * Offline Zero-Dependency Zen & Buddhist Meditation Instrumental Music Engine (Web Audio API)
 * Generates serene, non-vocal pentatonic meditation music, Tibetan singing bowls, temple bell & wooden fish (Mõ).
 */

export interface ZenTrack {
  id: string;
  name: string;
  subtitle: string;
  emoji: string;
  scale: number[]; // Hz frequencies (pentatonic / 432Hz tuning)
  droneFreq: number;
  tempoMs: number;
  hasRainNoise?: boolean;
}

export const ZEN_TRACKS: ZenTrack[] = [
  {
    id: 'thien_tam',
    name: 'Thiền Tâm Không Lời',
    subtitle: 'Đàn tranh ngũ cung & chuông Bát Nhã 432Hz',
    emoji: '🪷',
    scale: [216.0, 243.0, 288.0, 324.0, 384.0, 432.0, 486.0, 576.0],
    droneFreq: 108.0,
    tempoMs: 2600,
  },
  {
    id: 'chuong_chua',
    name: 'Tiếng Chuông Chùa & Suối Rừng',
    subtitle: 'Âm vang đại hồng chung thanh tịnh',
    emoji: '🔔',
    scale: [196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0],
    droneFreq: 110.0,
    tempoMs: 3200,
    hasRainNoise: true,
  },
  {
    id: 'hoa_sen_an_lac',
    name: 'Hoa Sen An Lạc (432Hz)',
    subtitle: 'Hợp âm thiền định sâu, giảm căng thẳng',
    emoji: '☸️',
    scale: [256.0, 288.0, 324.0, 384.0, 432.0, 512.0],
    droneFreq: 128.0,
    tempoMs: 2900,
  },
  {
    id: 'mua_thien_vien',
    name: 'Mưa Nhẹ Thiền Viện',
    subtitle: 'Tiếng mưa êm dịu & đàn cầm thanh khiết',
    emoji: '🌧️',
    scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
    droneFreq: 110.0,
    tempoMs: 2400,
    hasRainNoise: true,
  },
];

class ZenMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private melodyTimer: ReturnType<typeof setInterval> | null = null;
  private isPlaying = false;
  private volume = 0.45;
  private currentTrack: ZenTrack = ZEN_TRACKS[0];
  private stepCount = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
    }
  }

  public start(trackId?: string) {
    if (trackId) {
      const found = ZEN_TRACKS.find((t) => t.id === trackId);
      if (found) this.currentTrack = found;
    }
    this.stop();

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.isPlaying = true;
    this.stepCount = 0;

    // 1. Warm Temple Drone (Harmonic Pad)
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.001, ctx.currentTime);
    droneGain.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + 2.5);
    droneGain.connect(this.masterGain);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = this.currentTrack.droneFreq;
    osc1.connect(droneGain);
    osc1.start();

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = this.currentTrack.droneFreq * 1.5; // Perfect 5th
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    osc2.connect(filter);
    filter.connect(droneGain);
    osc2.start();

    this.droneOsc1 = osc1;
    this.droneOsc2 = osc2;

    // 2. Optional Soft Rain / Brook Ambience
    if (this.currentTrack.hasRainNoise) {
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
      }
      const rain = ctx.createBufferSource();
      rain.buffer = noiseBuffer;
      rain.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 650;
      rainFilter.Q.value = 0.7;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.14;

      rain.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.masterGain);
      rain.start();
      this.rainSource = rain;
    }

    // 3. Gentle Pentatonic Plucked Notes + Periodic Singing Bowl
    const playStep = () => {
      if (!this.isPlaying || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const scale = this.currentTrack.scale;
      const freq = scale[Math.floor(Math.random() * scale.length)];

      // Plucked Guzheng / Harp-like gentle sine+triangle blend
      const noteOsc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      noteOsc.type = 'sine';
      noteOsc.frequency.setValueAtTime(freq, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(0.18, now + 0.06);
      noteGain.gain.exponentialRampToValueAtTime(0.0008, now + 3.4);

      noteOsc.connect(noteGain);
      noteGain.connect(this.masterGain);
      noteOsc.start(now);
      noteOsc.stop(now + 3.5);

      // Soft harmonic overtone
      const overOsc = this.ctx.createOscillator();
      const overGain = this.ctx.createGain();
      overOsc.type = 'sine';
      overOsc.frequency.setValueAtTime(freq * 2, now);
      overGain.gain.setValueAtTime(0.0001, now);
      overGain.gain.linearRampToValueAtTime(0.045, now + 0.04);
      overGain.gain.exponentialRampToValueAtTime(0.0005, now + 2.2);
      overOsc.connect(overGain);
      overGain.connect(this.masterGain);
      overOsc.start(now);
      overOsc.stop(now + 2.3);

      // Every 4th beat, ring a subtle Tibetan Singing Bowl
      this.stepCount++;
      if (this.stepCount % 4 === 0) {
        this.playSingingBowl(scale[0] * 1.5, 0.12);
      }
    };

    playStep();
    this.melodyTimer = setInterval(playStep, this.currentTrack.tempoMs);
  }

  public stop() {
    this.isPlaying = false;
    if (this.melodyTimer) {
      clearInterval(this.melodyTimer);
      this.melodyTimer = null;
    }
    try {
      this.droneOsc1?.stop();
      this.droneOsc1?.disconnect();
    } catch {}
    try {
      this.droneOsc2?.stop();
      this.droneOsc2?.disconnect();
    } catch {}
    try {
      this.rainSource?.stop();
      this.rainSource?.disconnect();
    } catch {}
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.rainSource = null;
  }

  /**
   * Resonant Temple Bell / Tibetan Singing Bowl (Tiếng Chuông Chùa ngân vang)
   */
  public playTempleBell() {
    this.playSingingBowl(216, 0.34);
  }

  private playSingingBowl(baseFreq: number, peakGain: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const partials = [
      { mult: 1, gain: peakGain, decay: 5.5 },
      { mult: 2.756, gain: peakGain * 0.32, decay: 3.8 },
      { mult: 5.404, gain: peakGain * 0.12, decay: 2.4 },
    ];

    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.mult, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.gain, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0005, now + p.decay);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + p.decay + 0.1);
    });
  }

  /**
   * Crisp Wooden Fish percussion (Tiếng Mõ gỗ thanh tịnh)
   */
  public playWoodenFish() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.09);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.35, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}

export const zenMusicEngine = new ZenMusicEngine();
