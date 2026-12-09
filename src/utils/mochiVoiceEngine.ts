/**
 * Mochi Ultra-Fast 1-on-1 Voice Engine
 * - Smart 850ms Silence-Endpointing VAD (user finishes speaking -> AI responds IMMEDIATELY!)
 * - Never drops interim transcripts on Chrome / Android WebView / Electron
 * - Zero hardware mic contention (no duplicate getUserMedia lock during SpeechRecognition)
 * - Neural Vietnamese TTS via /api/ai/tts (MP3) with automatic Web Speech fallback + failsafe watchdog
 * - Instant Barge-In interruption support
 */

import { LANGUAGE_STORAGE_KEY, getLanguageMeta, isValidLanguageCode } from '../i18n/languages';

export type VoiceEmotion = 'happy' | 'sad' | 'tired' | 'angry' | 'focused';

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeWatchdog: ReturnType<typeof setTimeout> | null = null;

export function normalizeVietnameseVoiceTranscript(raw: string): string {
  return raw
    .replace(/\b(mô chi|mô-chi|mo chi|mô trì)\b/gi, 'Mochi')
    .replace(/\b(căn ban|can ban|cang ban)\b/gi, 'kanban')
    .replace(/\b(tạo tác|tạo tát|tạo táp)\b/gi, 'tạo task')
    .replace(/\b(pô mô đô rô|po mo do ro)\b/gi, 'pomodoro')
    .replace(/\b(mét sen gơ|mết sen gơ)\b/gi, 'messenger')
    .replace(/\b(ép ai đi|phây ai đi|face ai đi)\b/gi, 'face id')
    .trim();
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/^[•\-]\s+/gm, '')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '')
    .replace(/[~—–]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function playSiriChime(type: 'start' | 'end' | 'timer' = 'start') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      type === 'start'
        ? [587.33, 880]
        : type === 'timer'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [783.99, 523.25];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.25);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 700);
  } catch {}
}

function getActiveTtsLocale(): string {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isValidLanguageCode(saved)) return getLanguageMeta(saved).ttsLocale;
  } catch {}
  return 'vi-VN';
}

function pickVoiceForLocale(locale: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  const prefix = locale.split('-')[0].toLowerCase();
  const matching = voices.filter((v) => v.lang?.toLowerCase().startsWith(prefix));
  if (matching.length > 0) {
    const preferred = matching.find((v) =>
      /(hoaimy|linh|google|natural|female|nu|samantha|anna|xiaoxiao|nanami|sunhi)/i.test(v.name)
    );
    return preferred || matching[0];
  }
  return null;
}

export function stopMochiSpeaking() {
  if (activeWatchdog) {
    clearTimeout(activeWatchdog);
    activeWatchdog = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {}
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {}
    activeAudioUrl = null;
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {}
}

export interface SpeakCallbacks {
  serverUrl?: string;
  token?: string | null;
  onStart?: () => void;
  onEnd?: () => void;
}

/**
 * Speaks with Neural Vietnamese Audio (/api/ai/tts) for crystal-clear voice on ALL platforms (Linux, Windows, Electron, Chrome, Android),
 * with automatic fallback to browser SpeechSynthesis + guaranteed onEnd watchdog so 1-on-1 loop NEVER hangs.
 */
export async function speakAsCuteMochi(
  rawText: string,
  emotion: VoiceEmotion = 'focused',
  callbacks?: SpeakCallbacks
) {
  stopMochiSpeaking();

  const spoken = cleanTextForSpeech(rawText);
  if (!spoken) {
    callbacks?.onEnd?.();
    return;
  }

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (activeWatchdog) {
      clearTimeout(activeWatchdog);
      activeWatchdog = null;
    }
    callbacks?.onEnd?.();
  };

  // Failsafe watchdog so the 1-on-1 loop can NEVER freeze if browser audio event drops
  const estimatedMs = Math.max(4500, Math.min(24000, spoken.length * 95));
  activeWatchdog = setTimeout(finishOnce, estimatedMs);

  // 1) Try Server Neural Vietnamese TTS (MP3) with fast 1.5s timeout -> snappy lively playbackRate!
  if (callbacks?.serverUrl && callbacks?.token) {
    try {
      const controller = new AbortController();
      const fetchTimer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(`${callbacks.serverUrl}/api/ai/tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${callbacks.token}`,
        },
        body: JSON.stringify({ text: spoken }),
        signal: controller.signal,
      });
      clearTimeout(fetchTimer);

      if (res.ok && res.headers.get('content-type')?.includes('audio')) {
        const blob = await res.blob();
        if (blob.size > 200) {
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          activeAudioEl = audio;
          activeAudioUrl = url;

          // Snappy, natural, fluid conversational speed
          audio.playbackRate =
            emotion === 'happy'
              ? 1.24
              : emotion === 'sad' || emotion === 'tired'
              ? 1.12
              : 1.2;

          audio.onplay = () => callbacks?.onStart?.();
          audio.onended = () => {
            stopMochiSpeaking();
            finishOnce();
          };
          audio.onerror = () => {
            stopMochiSpeaking();
            fallbackBrowserSpeech(spoken, emotion, callbacks, finishOnce);
          };

          await audio.play();
          return;
        }
      }
    } catch {
      // Fall through cleanly to browser SpeechSynthesis
    }
  }

  // 2) Fallback: Browser SpeechSynthesis
  fallbackBrowserSpeech(spoken, emotion, callbacks, finishOnce);
}

function fallbackBrowserSpeech(
  spoken: string,
  emotion: VoiceEmotion,
  callbacks: SpeakCallbacks | undefined,
  finishOnce: () => void
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    finishOnce();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(spoken);
    const activeLocale = getActiveTtsLocale();
    utter.lang = activeLocale;

    const voice = pickVoiceForLocale(activeLocale);
    if (voice) {
      utter.voice = voice;
    }

    if (emotion === 'happy') {
      utter.pitch = 1.28;
      utter.rate = 1.22;
    } else if (emotion === 'sad' || emotion === 'tired') {
      utter.pitch = 1.14;
      utter.rate = 1.08;
    } else if (emotion === 'angry') {
      utter.pitch = 1.16;
      utter.rate = 1.14;
    } else {
      utter.pitch = 1.22;
      utter.rate = 1.18;
    }
    utter.volume = 1.0;

    utter.onstart = () => callbacks?.onStart?.();
    utter.onend = () => finishOnce();
    utter.onerror = () => finishOnce();

    window.speechSynthesis.speak(utter);
  } catch {
    finishOnce();
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export interface SiriRecognitionHandle {
  stop: () => void;
}

/**
 * Ultra-responsive 1-on-1 Speech Recognition with 850ms Silence-Endpointing VAD:
 * - Captures BOTH interim & final transcripts (never drops user speech!)
 * - Immediately submits 850ms after user stops speaking (or 250ms after isFinal) so AI responds instantly!
 */
export function startSiriVoiceRecognition(handlers: {
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onSpeechPulse?: (level: number) => void;
  onError: (msg: string) => void;
  onEnd: (hadSpeech: boolean) => void;
}): SiriRecognitionHandle | null {
  const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SpeechRec) {
    handlers.onError(
      'Trình duyệt này chưa có nhận diện giọng nói gốc — hãy mở bằng Chrome/Android hoặc nhập nhanh bên dưới!'
    );
    return null;
  }

  const rec = new SpeechRec();
  rec.lang = getActiveTtsLocale();
  rec.continuous = true; // Keep listening smoothly; our 850ms VAD endpoints cleanly!
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let finalText = '';
  let latestCombined = '';
  let delivered = false;
  let manuallyStopped = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimers = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const commitNow = () => {
    clearTimers();
    const cleaned = normalizeVietnameseVoiceTranscript((latestCombined || finalText).trim());
    if (cleaned && !delivered) {
      delivered = true;
      try {
        rec.stop();
      } catch {}
      handlers.onFinal(cleaned);
    }
  };

  rec.onsoundstart = () => handlers.onSpeechPulse?.(0.55);
  rec.onspeechstart = () => handlers.onSpeechPulse?.(0.85);
  rec.onspeechend = () => handlers.onSpeechPulse?.(0.15);

  rec.onresult = (event: any) => {
    let interim = '';
    let gotFinalChunk = false;

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (res.isFinal) {
        finalText += (finalText ? ' ' : '') + res[0].transcript;
        gotFinalChunk = true;
      } else {
        interim += res[0].transcript;
      }
    }

    latestCombined = normalizeVietnameseVoiceTranscript((finalText + ' ' + interim).trim());
    if (latestCombined) {
      handlers.onInterim(latestCombined);
      handlers.onSpeechPulse?.(0.65 + Math.random() * 0.35);

      // Ultra-Fast Endpointing:
      // - isFinal confirmed: reply in 120ms!
      // - Interim pause: commit after 480ms of silence!
      clearTimers();
      silenceTimer = setTimeout(() => {
        commitNow();
      }, gotFinalChunk ? 120 : 480);
    }
  };

  rec.onerror = (e: any) => {
    clearTimers();
    if (e.error === 'not-allowed') {
      handlers.onError('Bạn cần cấp quyền Micro để nói chuyện 1-1 với Bé Mochi nhé!');
    } else if (e.error === 'network') {
      handlers.onError(
        'Trình duyệt hiện tại chặn dịch vụ nhận diện giọng nói Google — bạn hãy mở bằng Google Chrome / app Android hoặc gõ nhanh bên dưới để Mochi trả lời bằng giọng nói nhé!'
      );
    } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
      handlers.onError(`Lỗi nhận diện giọng nói: ${e.error}`);
    }
  };

  rec.onend = () => {
    clearTimers();
    handlers.onSpeechPulse?.(0);
    const cleaned = normalizeVietnameseVoiceTranscript((latestCombined || finalText).trim());
    const hadSpeech = Boolean(cleaned);
    if (cleaned && !delivered && !manuallyStopped) {
      delivered = true;
      handlers.onFinal(cleaned);
    }
    handlers.onEnd(hadSpeech);
  };

  try {
    playSiriChime('start');
    rec.start();
  } catch {
    handlers.onError('Không thể khởi động Micro lúc này. Hãy kiểm tra quyền Micro nhé.');
    return null;
  }

  return {
    stop() {
      manuallyStopped = true;
      clearTimers();
      try {
        rec.stop();
      } catch {}
    },
  };
}
