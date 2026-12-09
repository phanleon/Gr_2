/**
 * Real Multi-Layer Perceptron (MLP) Deep Learning Text & Emotion Classifier (12 Intents + 5 Emotions)
 *
 * Architecture:
 *   Input Layer:  Hashed Word + Bigram + Character Trigram Feature Vector (D = 256)
 *   Hidden Layer: Dense(256 -> 56) + ReLU activation
 *   Output Layer: Dense(56 -> K classes) + Softmax probabilities
 *   Training:     Cross-Entropy Loss + Backpropagation + Mini-batch SGD
 */

export type NeuralIntent =
  | 'casual_chat'
  | 'emotion_support'
  | 'work_tasks'
  | 'action_create_task'
  | 'action_complete_task'
  | 'action_navigate'
  | 'action_timer'
  | 'action_message_colleague'
  | 'action_set_status'
  | 'daily_briefing'
  | 'work_attendance'
  | 'tech_or_draft';

export type NeuralEmotion = 'happy' | 'sad' | 'tired' | 'angry' | 'neutral';

const INTENT_CLASSES: NeuralIntent[] = [
  'casual_chat',
  'emotion_support',
  'work_tasks',
  'action_create_task',
  'action_complete_task',
  'action_navigate',
  'action_timer',
  'action_message_colleague',
  'action_set_status',
  'daily_briefing',
  'work_attendance',
  'tech_or_draft',
];

const EMOTION_CLASSES: NeuralEmotion[] = ['happy', 'sad', 'tired', 'angry', 'neutral'];

const INPUT_DIM = 256;
const HIDDEN_DIM = 56;

export function normalizeVietnameseVoiceText(raw: string): string {
  return raw
    .replace(/\b(mô chi|mô-chi|mo chi|mô trì)\b/gi, 'Mochi')
    .replace(/\b(căn ban|can ban|cang ban)\b/gi, 'kanban')
    .replace(/\b(tạo tác|tạo tát|tạo táp)\b/gi, 'tạo task')
    .replace(/\b(pô mô đô rô|po mo do ro)\b/gi, 'pomodoro')
    .replace(/\b(mét sen gơ|mết sen gơ)\b/gi, 'messenger')
    .replace(/\b(ép ai đi|phây ai đi|face ai đi)\b/gi, 'face id')
    .trim();
}

export function stripWakePhrase(raw: string): string {
  return normalizeVietnameseVoiceText(raw)
    .replace(/^(?:ê|ơi|hey|ok|này|chào|bé|em)?\s*(?:bé\s+)?mochi\s*(?:ơi|à|nha|nhé)?[,:\s!]*/i, '')
    .trim();
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function textToVector(rawText: string): Float32Array {
  const vec = new Float32Array(INPUT_DIM);
  const clean = normalizeText(rawText);
  if (!clean) return vec;

  const words = clean.split(' ').filter(Boolean);

  for (const w of words) {
    vec[fnv1aHash(`w:${w}`) % INPUT_DIM] += 1.6;
  }
  for (let i = 0; i < words.length - 1; i++) {
    vec[fnv1aHash(`b:${words[i]}_${words[i + 1]}`) % INPUT_DIM] += 2.3;
  }
  const padded = ` ${clean} `;
  for (let i = 0; i <= padded.length - 3; i++) {
    vec[fnv1aHash(`c:${padded.slice(i, i + 3)}`) % INPUT_DIM] += 0.45;
  }

  let normSq = 0;
  for (let i = 0; i < INPUT_DIM; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < INPUT_DIM; i++) vec[i] /= norm;
  return vec;
}

class SimpleMLP<T extends string> {
  private classes: T[];
  private w1: Float32Array;
  private b1: Float32Array;
  private w2: Float32Array;
  private b2: Float32Array;

  constructor(classes: T[], seed = 42) {
    this.classes = classes;
    const K = classes.length;
    this.w1 = new Float32Array(INPUT_DIM * HIDDEN_DIM);
    this.b1 = new Float32Array(HIDDEN_DIM);
    this.w2 = new Float32Array(HIDDEN_DIM * K);
    this.b2 = new Float32Array(K);

    let s = seed;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296 - 0.5;
    };
    const scale1 = Math.sqrt(2 / INPUT_DIM);
    const scale2 = Math.sqrt(2 / HIDDEN_DIM);
    for (let i = 0; i < this.w1.length; i++) this.w1[i] = rand() * scale1;
    for (let i = 0; i < this.w2.length; i++) this.w2[i] = rand() * scale2;
  }

  private forward(x: Float32Array): { h: Float32Array; probs: Float32Array } {
    const K = this.classes.length;
    const h = new Float32Array(HIDDEN_DIM);
    for (let j = 0; j < HIDDEN_DIM; j++) {
      let sum = this.b1[j];
      const offset = j * INPUT_DIM;
      for (let i = 0; i < INPUT_DIM; i++) {
        if (x[i] !== 0) sum += this.w1[offset + i] * x[i];
      }
      h[j] = sum > 0 ? sum : 0;
    }

    const logits = new Float32Array(K);
    let maxLogit = -Infinity;
    for (let k = 0; k < K; k++) {
      let sum = this.b2[k];
      const offset = k * HIDDEN_DIM;
      for (let j = 0; j < HIDDEN_DIM; j++) {
        sum += this.w2[offset + j] * h[j];
      }
      logits[k] = sum;
      if (sum > maxLogit) maxLogit = sum;
    }

    const probs = new Float32Array(K);
    let expSum = 0;
    for (let k = 0; k < K; k++) {
      probs[k] = Math.exp(logits[k] - maxLogit);
      expSum += probs[k];
    }
    for (let k = 0; k < K; k++) probs[k] /= expSum || 1;
    return { h, probs };
  }

  public train(samples: Array<{ text: string; label: T }>, epochs = 55, lr = 0.18) {
    const K = this.classes.length;
    const prepared = samples.map((s) => ({
      x: textToVector(s.text),
      y: this.classes.indexOf(s.label),
    }));
    const dH = new Float32Array(HIDDEN_DIM);

    for (let ep = 0; ep < epochs; ep++) {
      const curLr = lr * (1 - ep / (epochs * 1.45));
      for (const sample of prepared) {
        if (sample.y < 0) continue;
        const { x, y } = sample;
        const { h, probs } = this.forward(x);

        dH.fill(0);
        for (let k = 0; k < K; k++) {
          const dLogit = probs[k] - (k === y ? 1 : 0);
          const offset2 = k * HIDDEN_DIM;
          for (let j = 0; j < HIDDEN_DIM; j++) {
            dH[j] += dLogit * this.w2[offset2 + j];
            this.w2[offset2 + j] -= curLr * dLogit * h[j];
          }
          this.b2[k] -= curLr * dLogit;
        }

        for (let j = 0; j < HIDDEN_DIM; j++) {
          if (h[j] <= 0) continue;
          const gradH = dH[j];
          const offset1 = j * INPUT_DIM;
          for (let i = 0; i < INPUT_DIM; i++) {
            if (x[i] !== 0) this.w1[offset1 + i] -= curLr * gradH * x[i];
          }
          this.b1[j] -= curLr * gradH;
        }
      }
    }
  }

  public predict(text: string): { label: T; confidence: number; scores: Record<string, number> } {
    const x = textToVector(text);
    const { probs } = this.forward(x);
    let bestIdx = 0;
    const scores: Record<string, number> = {};
    for (let k = 0; k < this.classes.length; k++) {
      scores[this.classes[k]] = Number(probs[k].toFixed(3));
      if (probs[k] > probs[bestIdx]) bestIdx = k;
    }
    return {
      label: this.classes[bestIdx],
      confidence: Number(probs[bestIdx].toFixed(3)),
      scores,
    };
  }
}

const INTENT_TRAINING_DATA: Array<{ text: string; label: NeuralIntent }> = [
  // 1. casual_chat
  { text: 'chao ban', label: 'casual_chat' },
  { text: 'hello mochi oi', label: 'casual_chat' },
  { text: 'hi ban dang lam gi the', label: 'casual_chat' },
  { text: 'an com chua ban oi', label: 'casual_chat' },
  { text: 'hom nay troi dep qua nhi', label: 'casual_chat' },
  { text: 'troi mua to qua lanh ghe', label: 'casual_chat' },
  { text: 'vua uong tra sua ngon cuc', label: 'casual_chat' },
  { text: 'chieu nay an gi ngon ta', label: 'casual_chat' },
  { text: 'ke chuyen cuoi nghe choi di', label: 'casual_chat' },
  { text: 'ke gi vui vui di mochi', label: 'casual_chat' },
  { text: 'cuoi tuan nay di choi dau nhi', label: 'casual_chat' },
  { text: 'ban ten gi vay de thuong qua', label: 'casual_chat' },
  { text: 'noi chuyen choi ti cho do chan', label: 'casual_chat' },
  { text: 'haha mac cuoi qua di mat', label: 'casual_chat' },
  { text: 'hihi vui ghe a', label: 'casual_chat' },
  { text: 'cam on ban nhieu nha', label: 'casual_chat' },
  { text: 'chuc ban ngu ngon nhe', label: 'casual_chat' },
  { text: 'xem phim gi hay cuoi tuan nay', label: 'casual_chat' },
  { text: 'nghe nhac chill qua', label: 'casual_chat' },
  { text: 'hom nay minh vui lam luon', label: 'casual_chat' },
  { text: 'doi bung qua muon an bun bo', label: 'casual_chat' },
  { text: 'uong ca phe sua da khong', label: 'casual_chat' },
  { text: 'ban thong minh qua ta', label: 'casual_chat' },

  // 2. emotion_support
  { text: 'hom nay minh buon qua', label: 'emotion_support' },
  { text: 'cam thay co don va chan nan', label: 'emotion_support' },
  { text: 'met moi qua chang muon lam gi', label: 'emotion_support' },
  { text: 'dau dau va buon ngu qua troi', label: 'emotion_support' },
  { text: 'stress nang luon ap luc qua', label: 'emotion_support' },
  { text: 'kiet suc roi muon nghi ngoi', label: 'emotion_support' },
  { text: 'buc minh that su kho chiu qua', label: 'emotion_support' },
  { text: 'tuc ghe sao moi thu khong suon se', label: 'emotion_support' },
  { text: 'that vong ve ban than qua', label: 'emotion_support' },
  { text: 'nan long mat dong luc roi', label: 'emotion_support' },
  { text: 'muon tam su mot chut cho nhe long', label: 'emotion_support' },
  { text: 'qua tai roi duoi suc qua', label: 'emotion_support' },
  { text: 'giup minh thu gian giam cang thang', label: 'emotion_support' },
  { text: 'bat bai tap tho giup minh do stress', label: 'emotion_support' },
  { text: 'bat nhac thien nghe cho thu gian', label: 'emotion_support' },

  // 3. work_tasks
  { text: 'kiem tra nhiem vu cua toi hom nay', label: 'work_tasks' },
  { text: 'toi con viec gi chua xong khong', label: 'work_tasks' },
  { text: 'deadline nao sap den han roi', label: 'work_tasks' },
  { text: 'tien do cong viec cua toi sao roi', label: 'work_tasks' },
  { text: 'liet ke cac task dang lam', label: 'work_tasks' },
  { text: 'hom nay toi phai lam nhung viec gi', label: 'work_tasks' },

  // 4. action_create_task
  { text: 'tao task hoan thien bao cao tuan vao ngay mai', label: 'action_create_task' },
  { text: 'them nhiem vu kiem tra he thong thu sau', label: 'action_create_task' },
  { text: 'nho nhac toi nop slide ngay mai', label: 'action_create_task' },
  { text: 'ghi lai viec chuan bi tai lieu hop', label: 'action_create_task' },
  { text: 'tao viec moi sua giao dien', label: 'action_create_task' },
  { text: 'them task cap nhat co so du lieu 3 ngay nua', label: 'action_create_task' },

  // 5. action_complete_task
  { text: 'toi lam xong viec kiem tra server roi', label: 'action_complete_task' },
  { text: 'hoan thanh task bao cao tuan', label: 'action_complete_task' },
  { text: 'danh dau xong nhiem vu sao luu du lieu', label: 'action_complete_task' },
  { text: 'xong viec nop slide roi nha', label: 'action_complete_task' },
  { text: 'hoan thanh nhiem vu kiem thu bao mat', label: 'action_complete_task' },

  // 6. action_navigate
  { text: 'mo bang kanban du an', label: 'action_navigate' },
  { text: 'mo lich van nien am duong', label: 'action_navigate' },
  { text: 'mo danh ba dong nghiep', label: 'action_navigate' },
  { text: 'mo muc diem danh cham cong', label: 'action_navigate' },
  { text: 'mo chanh dien lay phat 3d', label: 'action_navigate' },
  { text: 'mo giao dien theme', label: 'action_navigate' },
  { text: 'chuyen sang bao cao dieu hanh ai', label: 'action_navigate' },
  { text: 'mo bang tin cong ty', label: 'action_navigate' },

  // 7. action_timer
  { text: 'hen gio 25 phut tap trung', label: 'action_timer' },
  { text: 'dat dong ho pomodoro 25 phut', label: 'action_timer' },
  { text: 'nhac toi sau 5 phut uong nuoc', label: 'action_timer' },
  { text: 'dem nguoc 15 phut nghi giai lao', label: 'action_timer' },
  { text: 'hen gio 10 phut nua goi lai', label: 'action_timer' },

  // 8. action_message_colleague
  { text: 'nhan cho alice la 2 gio chieu hop nhe', label: 'action_message_colleague' },
  { text: 'gui tin nhan cho bob bao kiem tra server', label: 'action_message_colleague' },
  { text: 'nhan tin cho truong phong la em da nop bao cao', label: 'action_message_colleague' },
  { text: 'gui loi nhan cho alice chieu nay di an khong', label: 'action_message_colleague' },

  // 9. action_set_status
  { text: 'dat trang thai dang hop', label: 'action_set_status' },
  { text: 'doi trang thai dang tap trung lam viec', label: 'action_set_status' },
  { text: 'cap nhat trang thai dang nghi trua', label: 'action_set_status' },
  { text: 'set trang thai dang chay deadline', label: 'action_set_status' },
  { text: 'dat trang thai ban se tra loi sau', label: 'action_set_status' },

  // 10. daily_briefing
  { text: 'tom tat ngay hom nay cho minh', label: 'daily_briefing' },
  { text: 'chao buoi sang mochi ban tin hom nay', label: 'daily_briefing' },
  { text: 'bao cao tong quan tinh hinh cong ty hom nay', label: 'daily_briefing' },
  { text: 'hom nay co gi moi khong mochi', label: 'daily_briefing' },
  { text: 'doc ban tin sang nay giup toi', label: 'daily_briefing' },

  // 11. work_attendance
  { text: 'hom nay toi da cham cong chua', label: 'work_attendance' },
  { text: 'kiem tra diem danh face id', label: 'work_attendance' },
  { text: 'toi vao ca luc may gio', label: 'work_attendance' },
  { text: 'xem trang thai cham cong hom nay', label: 'work_attendance' },

  // 12. tech_or_draft
  { text: 'goi y lenh linux kiem tra ram va o dia', label: 'tech_or_draft' },
  { text: 'xem port nao dang mo tren server ssh', label: 'tech_or_draft' },
  { text: 'mic goi video bi re nhieu khac phuc sao', label: 'tech_or_draft' },
  { text: 'viet thong bao hop phong ban giup toi', label: 'tech_or_draft' },
  { text: 'soan don xin nghi phep chuan', label: 'tech_or_draft' },
  { text: 'hien tai co ai dang online khong', label: 'tech_or_draft' },
  { text: 'hom nay la ngay may am lich', label: 'tech_or_draft' },
];

const EMOTION_TRAINING_DATA: Array<{ text: string; label: NeuralEmotion }> = [
  { text: 'hom nay vui qua troi luon', label: 'happy' },
  { text: 'haha mac cuoi qua di mat', label: 'happy' },
  { text: 'tuyet voi thanh cong ruc ro roi', label: 'happy' },
  { text: 'cam on ban nhieu nha yeu qua', label: 'happy' },
  { text: 'hihi hay qua dinh noc kich tran', label: 'happy' },
  { text: 'vua uong tra sua ngon cuc ky', label: 'happy' },
  { text: 'troi hom nay dep qua phan khoi ghe', label: 'happy' },
  { text: 'xong het viec roi nhe ca nguoi', label: 'happy' },
  { text: 'hom nay minh buon qua', label: 'sad' },
  { text: 'that vong va chan nan qua di', label: 'sad' },
  { text: 'cam thay co don tui than qua', label: 'sad' },
  { text: 'nan long mat het dong luc roi', label: 'sad' },
  { text: 'khoc mat thoi sao te the nay', label: 'sad' },
  { text: 'met moi qua chang muon lam gi', label: 'tired' },
  { text: 'buon ngu va dau dau qua troi', label: 'tired' },
  { text: 'stress ap luc qua tai roi', label: 'tired' },
  { text: 'duoi suc kiet suc muon nghi ngoi', label: 'tired' },
  { text: 'nhieu viec qua chay deadline chong mat', label: 'tired' },
  { text: 'giup minh thu gian giam cang thang', label: 'tired' },
  { text: 'buc minh that su kho chiu qua', label: 'angry' },
  { text: 'tuc dien len duoc uc che ghe', label: 'angry' },
  { text: 'cay qua loi hoai loi suot chan', label: 'angry' },
  { text: 'quau roi day cham nhu rua', label: 'angry' },
  { text: 'kiem tra nhiem vu hom nay', label: 'neutral' },
  { text: 'mo bang kanban du an', label: 'neutral' },
  { text: 'hen gio 25 phut tap trung', label: 'neutral' },
  { text: 'tao task bao cao tuan', label: 'neutral' },
  { text: 'nhan cho alice hop chieu nay', label: 'neutral' },
  { text: 'dat trang thai dang hop', label: 'neutral' },
  { text: 'tom tat ngay hom nay cho minh', label: 'neutral' },
  { text: 'an com chua ban oi', label: 'neutral' },
];

class NeuralNlpEngine {
  private intentNet: SimpleMLP<NeuralIntent>;
  private emotionNet: SimpleMLP<NeuralEmotion>;
  private trained = false;

  constructor() {
    this.intentNet = new SimpleMLP<NeuralIntent>(INTENT_CLASSES, 1337);
    this.emotionNet = new SimpleMLP<NeuralEmotion>(EMOTION_CLASSES, 2026);
  }

  public ensureTrained() {
    if (this.trained) return;
    const t0 = Date.now();
    this.intentNet.train(INTENT_TRAINING_DATA, 55, 0.18);
    this.emotionNet.train(EMOTION_TRAINING_DATA, 55, 0.18);
    this.trained = true;
    console.log(`[NeuralNLP] Trained 2 MLP Networks (256->56->12 & 256->56->5) in ${Date.now() - t0}ms`);
  }

  public analyze(rawText: string) {
    this.ensureTrained();
    const cleanedVoice = stripWakePhrase(rawText) || rawText;
    const intentPred = this.intentNet.predict(cleanedVoice);
    const emotionPred = this.emotionNet.predict(cleanedVoice);

    const clean = normalizeText(cleanedVoice);
    let finalIntent = intentPred.label;
    let finalConfidence = intentPred.confidence;

    // High-precision structural guards for explicit voice commands
    if (/^(?:tao|them|ghi lai|nho nhac|nhac toi)\s+(?:task|nhiem vu|viec|cong viec)/.test(clean)) {
      finalIntent = 'action_create_task';
      finalConfidence = 0.99;
    } else if (/^(?:hoan thanh|xong|danh dau xong|toi lam xong)\s+(?:task|nhiem vu|viec)/.test(clean)) {
      finalIntent = 'action_complete_task';
      finalConfidence = 0.99;
    } else if (/^(?:mo|chuyen sang|vao muc)\s+/.test(clean) && /(kanban|lich|dong nghiep|cham cong|diem danh|chanh dien|phat|theme|giao dien|bao cao|bang tin)/.test(clean)) {
      finalIntent = 'action_navigate';
      finalConfidence = 0.99;
    } else if (/(hen gio|pomodoro|dem nguoc|nhac toi sau)\s*\d+/.test(clean)) {
      finalIntent = 'action_timer';
      finalConfidence = 0.99;
    } else if (/^(?:nhan cho|gui tin nhan cho|nhan tin cho|gui loi nhan cho)\s+/.test(clean)) {
      finalIntent = 'action_message_colleague';
      finalConfidence = 0.99;
    } else if (/^(?:dat|doi|cap nhat|set)\s+trang thai\s+/.test(clean)) {
      finalIntent = 'action_set_status';
      finalConfidence = 0.99;
    }

    return {
      cleanedText: cleanedVoice,
      intent: finalIntent,
      intentConfidence: finalConfidence,
      emotion: emotionPred.label,
      emotionConfidence: emotionPred.confidence,
    };
  }
}

export const neuralNlpEngine = new NeuralNlpEngine();
