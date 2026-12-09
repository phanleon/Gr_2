/**
 * Real-Time 4-Stage Web Audio DSP Noise Suppression Engine for WebRTC Calls
 * Stage 1: High-Pass Filter (110 Hz) -> removes 50/60Hz electrical hum, fan rumble, wind
 * Stage 2: Low-Pass Filter (7200 Hz) -> removes high-frequency mic static/hiss
 * Stage 3: Voice Dynamics Compressor -> stabilizes voice loudness without AGC silence pumping
 * Stage 4: Adaptive Voice-Band Noise Gate -> smoothly mutes background noise when not speaking
 */

export interface NoiseReducerHandle {
  processedStream: MediaStream;
  setEnabled: (enabled: boolean) => void;
  destroy: () => void;
}

export function createNoiseReducedAudioStream(
  rawStream: MediaStream,
  initialEnabled = true
): NoiseReducerHandle {
  const rawAudioTracks = rawStream.getAudioTracks();
  if (rawAudioTracks.length === 0) {
    return {
      processedStream: rawStream,
      setEnabled: () => {},
      destroy: () => {},
    };
  }

  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) {
    return {
      processedStream: rawStream,
      setEnabled: () => {},
      destroy: () => {},
    };
  }

  const ctx = new AudioCtx({ sampleRate: 48000 });
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const source = ctx.createMediaStreamSource(new MediaStream([rawAudioTracks[0]]));
  const destination = ctx.createMediaStreamDestination();

  // Stage 1: High-Pass Filter (cuts 50/60Hz hum & low rumble)
  const highPass = ctx.createBiquadFilter();
  highPass.type = 'highpass';
  highPass.frequency.value = 115;
  highPass.Q.value = 0.75;

  // Stage 2: Low-Pass Filter (cuts high-freq static hiss)
  const lowPass = ctx.createBiquadFilter();
  lowPass.type = 'lowpass';
  lowPass.frequency.value = 7200;
  lowPass.Q.value = 0.7;

  // Gentle notch at 50Hz (Vietnam AC power hum)
  const humNotch = ctx.createBiquadFilter();
  humNotch.type = 'notch';
  humNotch.frequency.value = 50;
  humNotch.Q.value = 8;

  // Stage 3: Voice Compressor (smooths peaks & keeps speech clear)
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.5;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.15;

  // Stage 4: Adaptive Voice-Band Noise Gate
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.55;

  const gateGain = ctx.createGain();
  gateGain.gain.value = 1.0;

  // Dry bypass gain (used when user toggles noise reduction OFF)
  const bypassGain = ctx.createGain();
  bypassGain.gain.value = initialEnabled ? 0.0 : 1.0;

  // Wet DSP gain
  const wetMixGain = ctx.createGain();
  wetMixGain.gain.value = initialEnabled ? 1.0 : 0.0;

  // Connect Wet DSP Chain: source -> humNotch -> highPass -> lowPass -> analyser -> gateGain -> compressor -> wetMixGain -> destination
  source.connect(humNotch);
  humNotch.connect(highPass);
  highPass.connect(lowPass);
  lowPass.connect(analyser);
  analyser.connect(gateGain);
  gateGain.connect(compressor);
  compressor.connect(wetMixGain);
  wetMixGain.connect(destination);

  // Connect Dry Bypass Chain: source -> bypassGain -> destination
  source.connect(bypassGain);
  bypassGain.connect(destination);

  let enabled = initialEnabled;
  let destroyed = false;
  const freqData = new Uint8Array(analyser.frequencyBinCount);

  // Adaptive noise floor tracking
  let noiseFloor = 10;
  let lastVoiceTime = performance.now();
  const HOLD_MS = 260;

  // Voice band bins (~180Hz to 3800Hz at 48kHz / 512 FFT -> ~93.75Hz per bin -> bins 2..40)
  const VOICE_BIN_START = 2;
  const VOICE_BIN_END = Math.min(42, freqData.length - 1);

  const gateInterval = window.setInterval(() => {
    if (destroyed || !enabled) return;

    analyser.getByteFrequencyData(freqData);
    let sum = 0;
    let count = 0;
    for (let i = VOICE_BIN_START; i <= VOICE_BIN_END; i++) {
      sum += freqData[i];
      count++;
    }
    const avgVoiceEnergy = count > 0 ? sum / count : 0;

    // Slowly adapt background noise floor upward when quiet, quickly downward
    if (avgVoiceEnergy < noiseFloor + 6) {
      noiseFloor = noiseFloor * 0.95 + avgVoiceEnergy * 0.05;
    }
    noiseFloor = Math.max(4, Math.min(28, noiseFloor));

    const openThreshold = Math.max(13, noiseFloor + 7.5);
    const now = performance.now();

    if (avgVoiceEnergy >= openThreshold) {
      lastVoiceTime = now;
      gateGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.015); // 15ms fast attack
    } else if (now - lastVoiceTime > HOLD_MS) {
      // Smoothly attenuate background hiss/fan noise when silent
      gateGain.gain.setTargetAtTime(0.03, ctx.currentTime, 0.08);
    }
  }, 30);

  // Combine original video tracks + processed audio track
  const processedAudioTrack = destination.stream.getAudioTracks()[0];
  try {
    (processedAudioTrack as any).contentHint = 'speech';
  } catch {}

  const processedStream = new MediaStream([
    ...rawStream.getVideoTracks(),
    processedAudioTrack,
  ]);

  return {
    processedStream,
    setEnabled(next: boolean) {
      enabled = next;
      const t = ctx.currentTime;
      if (next) {
        wetMixGain.gain.setTargetAtTime(1.0, t, 0.03);
        bypassGain.gain.setTargetAtTime(0.0, t, 0.03);
      } else {
        gateGain.gain.setTargetAtTime(1.0, t, 0.02);
        wetMixGain.gain.setTargetAtTime(0.0, t, 0.03);
        bypassGain.gain.setTargetAtTime(1.0, t, 0.03);
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.clearInterval(gateInterval);
      try {
        processedAudioTrack.stop();
        rawAudioTracks.forEach((t) => t.stop());
        source.disconnect();
        destination.disconnect();
        ctx.close().catch(() => {});
      } catch {}
    },
  };
}
