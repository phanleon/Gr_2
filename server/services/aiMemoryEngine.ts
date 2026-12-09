/**
 * Multi-Turn Episodic Context Memory + Multi-Provider LLM Cascade (Gemini / OpenAI-Compatible / Local Ollama)
 * Gives Bé Mochi AI genuine conversational continuity, emotional memory, and fast intelligent replies.
 */

export interface MemoryTurn {
  role: 'user' | 'assistant';
  content: string;
  intent?: string;
  emotion?: string;
  timestamp: number;
}

export interface UserMemoryProfile {
  turns: MemoryTurn[];
  lastTopic: string;
  lastEmotion: string;
  recentReplies: string[];
  updatedAt: number;
}

const userMemories = new Map<string, UserMemoryProfile>();

export function getUserMemory(userId: string): UserMemoryProfile {
  const existing = userMemories.get(userId);
  if (existing && Date.now() - existing.updatedAt < 45 * 60 * 1000) {
    return existing;
  }
  const fresh: UserMemoryProfile = {
    turns: [],
    lastTopic: '',
    lastEmotion: 'neutral',
    recentReplies: [],
    updatedAt: Date.now(),
  };
  userMemories.set(userId, fresh);
  return fresh;
}

export function recordMemoryTurn(
  userId: string,
  userText: string,
  aiReply: string,
  intent: string,
  emotion: string
) {
  const mem = getUserMemory(userId);
  const now = Date.now();
  mem.turns.push({ role: 'user', content: userText.slice(0, 300), intent, emotion, timestamp: now });
  mem.turns.push({ role: 'assistant', content: aiReply.slice(0, 400), intent, emotion, timestamp: now });
  if (mem.turns.length > 16) {
    mem.turns = mem.turns.slice(-16);
  }
  mem.lastTopic = intent;
  mem.lastEmotion = emotion;
  mem.recentReplies.push(aiReply);
  if (mem.recentReplies.length > 8) {
    mem.recentReplies = mem.recentReplies.slice(-8);
  }
  mem.updatedAt = now;
}

/**
 * Pick a non-repeating natural response so Bé Mochi never sounds robotic in 1-on-1 voice conversations
 */
export function pickFreshReply(userId: string, candidates: string[]): string {
  const mem = getUserMemory(userId);
  const unseen = candidates.filter((c) => !mem.recentReplies.includes(c));
  const pool = unseen.length > 0 ? unseen : candidates;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Optional High-Speed Cloud LLM (Gemini Flash / OpenAI-compatible Groq) if user configured env keys
 */
export async function querySmartCloudLlm(
  systemPrompt: string,
  userPrompt: string,
  history: { role: 'user' | 'assistant'; content: string }[]
): Promise<{ text: string; provider: string } | null> {
  // 1. Gemini API (if GEMINI_API_KEY is set)
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const contents = [
        ...history.slice(-6).map((h) => ({
          role: h.role === 'user' ? 'user' : 'model',
          parts: [{ text: h.content }],
        })),
        { role: 'user', parts: [{ text: userPrompt }] },
      ];
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: { temperature: 0.75, maxOutputTokens: 600 },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as any;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { text, provider: 'gemini_flash_ai' };
      }
    } catch {}
  }

  // 2. OpenAI / Groq compatible API (if AI_API_KEY is set)
  const apiKey = process.env.AI_API_KEY || process.env.GROQ_API_KEY;
  if (apiKey) {
    try {
      const baseUrl = process.env.AI_API_BASE_URL || 'https://api.groq.com/openai/v1';
      const model = process.env.AI_API_MODEL || 'llama-3.3-70b-versatile';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.75,
          max_tokens: 600,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as any;
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) return { text, provider: 'cloud_llm_ai' };
      }
    } catch {}
  }

  // 3. Free Zero-Key Open-Domain LLM (Pollinations OpenAI-compatible) — answers ANY general question!
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const res = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        temperature: 0.7,
        max_tokens: 600,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const data = (await res.json()) as any;
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (text) return { text, provider: 'universal_cloud_ai' };
    }
  } catch {}

  return null;
}
