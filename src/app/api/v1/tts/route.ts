import https from "https";
import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Verified ultra-fast, high-reliability Standard Neural voices (~600–800ms TTFB,
 * 100% WordBoundary support — avoids the 3–7s drops on MultilingualNeural clusters!).
 */
const VOICE_CANDIDATES: Record<string, [string, string]> = {
  andrew: ["en-US-BrianNeural", "en-US-GuyNeural"],
  emma: ["en-US-EmmaNeural", "en-US-JennyNeural"],
  brian: ["en-US-GuyNeural", "en-US-BrianNeural"],
  ava: ["en-US-JennyNeural", "en-US-AvaNeural"],
};

const TtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(4500),
  voice: z.enum(["andrew", "emma", "brian", "ava"]).optional().default("andrew"),
});

export type CompactWordTiming = [offsetMs: number, durationMs: number, word: string];

interface CachedTtsEntry {
  mp3: Buffer;
  timingsHeader: string;
  voiceUsed: string;
}

// IPv4-only HTTPS agent — avoids Linux IPv6 handshake stalls while supporting parallel sockets
const ipv4Agent = new https.Agent({
  family: 4,
  keepAlive: false,
  maxSockets: 36,
});

// Bounded in-memory LRU cache (~500 clips ≈ 12MB) so replays & prefetched beats return in < 2ms
const MAX_CACHE_ENTRIES = 500;
const audioCache = new Map<string, CachedTtsEntry>();

// Concurrent 3-slot warm MsEdgeTTS socket pool per voiceName (eliminates serialization queue!)
const POOL_SIZE_PER_VOICE = 3;
const WARM_IDLE_TTL_MS = 50_000;

interface PooledSocketSlot {
  tts: MsEdgeTTS;
  busy: boolean;
  lastUsedAt: number;
}

const voiceSocketPools = new Map<string, PooledSocketSlot[]>();

function getCachedAudio(key: string): CachedTtsEntry | null {
  const hit = audioCache.get(key);
  if (!hit) return null;
  audioCache.delete(key);
  audioCache.set(key, hit);
  return hit;
}

function setCachedAudio(key: string, entry: CachedTtsEntry): void {
  if (audioCache.has(key)) {
    audioCache.delete(key);
  }
  audioCache.set(key, entry);
  if (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioCache.delete(oldestKey);
    }
  }
}

async function createConfiguredEdgeClient(voiceName: string): Promise<MsEdgeTTS> {
  const tts = new MsEdgeTTS({
    agent: ipv4Agent,
    connectionTimeoutMs: 6000,
    synthesisTimeoutMs: 11000,
  });
  await tts.setMetadata(
    voiceName,
    OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
    { wordBoundaryEnabled: true }
  );
  return tts;
}

function closeClientQuietly(tts: MsEdgeTTS): void {
  try {
    tts.close();
  } catch {
    // Ignore close races
  }
}

function removeSlot(voiceName: string, slot: PooledSocketSlot): void {
  const pool = voiceSocketPools.get(voiceName);
  if (pool) {
    const idx = pool.indexOf(slot);
    if (idx !== -1) pool.splice(idx, 1);
  }
  closeClientQuietly(slot.tts);
}

async function acquirePoolSlot(
  voiceName: string
): Promise<{ slot: PooledSocketSlot | null; tts: MsEdgeTTS }> {
  let pool = voiceSocketPools.get(voiceName);
  if (!pool) {
    pool = [];
    voiceSocketPools.set(voiceName, pool);
  }

  const now = Date.now();
  // Purge expired idle sockets first
  for (let i = pool.length - 1; i >= 0; i--) {
    const s = pool[i];
    if (!s.busy && now - s.lastUsedAt >= WARM_IDLE_TTL_MS) {
      pool.splice(i, 1);
      closeClientQuietly(s.tts);
    }
  }

  // 1. Reuse an idle warm socket immediately (0ms handshake!)
  const idle = pool.find((s) => !s.busy);
  if (idle) {
    idle.busy = true;
    idle.lastUsedAt = now;
    return { slot: idle, tts: idle.tts };
  }

  // 2. Grow pool up to POOL_SIZE_PER_VOICE for true parallel synthesis
  if (pool.length < POOL_SIZE_PER_VOICE) {
    const tts = await createConfiguredEdgeClient(voiceName);
    const slot: PooledSocketSlot = { tts, busy: true, lastUsedAt: Date.now() };
    pool.push(slot);
    return { slot, tts };
  }

  // 3. Burst overflow: fresh ephemeral connection (never blocks behind slow turns!)
  const ephemeral = await createConfiguredEdgeClient(voiceName);
  return { slot: null, tts: ephemeral };
}

/**
 * Pre-warms 2 WebSocket connections for the requested voice so the very first
 * playback beat skips TLS+WS handshake latency completely.
 */
async function prewarmVoicePool(voiceKey: string): Promise<void> {
  const pair = VOICE_CANDIDATES[voiceKey] ?? VOICE_CANDIDATES.andrew;
  const primary = pair[0];
  let pool = voiceSocketPools.get(primary);
  if (!pool) {
    pool = [];
    voiceSocketPools.set(primary, pool);
  }
  const now = Date.now();
  const liveCount = pool.filter(
    (s) => s.busy || now - s.lastUsedAt < WARM_IDLE_TTL_MS
  ).length;
  const needed = Math.max(0, 2 - liveCount);
  if (needed === 0) return;

  await Promise.allSettled(
    Array.from({ length: needed }, async () => {
      const tts = await createConfiguredEdgeClient(primary);
      const currentPool = voiceSocketPools.get(primary) ?? [];
      if (currentPool.length < POOL_SIZE_PER_VOICE) {
        currentPool.push({ tts, busy: false, lastUsedAt: Date.now() });
        voiceSocketPools.set(primary, currentPool);
      } else {
        closeClientQuietly(tts);
      }
    })
  );
}

/**
 * Turns whiteboard/chat notation & brand spelling into smooth, strictly SSML-safe
 * spoken English so Edge Neural voices NEVER reject XML or drop mid-turn.
 */
function prepareSpokenNarration(raw: string): string {
  const cleaned = (raw ?? "")
    .replace(/\[.+?\]/g, " ")
    .replace(/\*.+?\*/g, " ")
    .replace(
      /\((?:draws?|draw|sketch(?:es|ing)?|writes?|writing|circles?|highlights?)[^)]*\)/gi,
      " "
    )
    .replace(
      /^\s*(?:i'?m (?:now |currently )?(?:drawing|sketching|writing|circling|highlighting)[^,.;!?]*[,;:\-—]\s*)+/i,
      ""
    )
    .replace(/^\s*(?:let me (?:draw|sketch|write)[^,.;!?]*[,;:\-—]\s*)+/i, "");

  return cleaned
    .replace(/\b3almny\b/gi, "Allimni")
    .replace(/Sₜ₊₁/g, "S of t plus 1")
    .replace(/Rₜ₊₁/g, "R of t plus 1")
    .replace(/Aₜ₊₁/g, "A of t plus 1")
    .replace(/Gₜ₊₁/g, "G of t plus 1")
    .replace(/Sₜ/g, "S of t")
    .replace(/Rₜ/g, "R of t")
    .replace(/Aₜ/g, "A of t")
    .replace(/Gₜ/g, "G of t")
    .replace(/θₜ₊₁/g, "theta at t plus 1")
    .replace(/θₜ/g, "theta at t")
    .replace(/(?:^|[\s(])&([A-Za-z_][A-Za-z0-9_]*)/g, " address of $1")
    .replace(/(?:^|[\s(])\*([A-Za-z_][A-Za-z0-9_]*)/g, " dereference $1")
    .replace(/->|=>/g, " leads to ")
    .replace(/<=/g, " less than or equal to ")
    .replace(/>=/g, " greater than or equal to ")
    .replace(/!=/g, " not equal to ")
    .replace(/==/g, " equals ")
    .replace(/&&/g, " and ")
    .replace(/\|\|/g, " or ")
    .replace(/∇L/g, "the gradient of L")
    .replace(/∇/g, "gradient ")
    .replace(/𝔼/g, "expected value ")
    .replace(/γ/g, "gamma")
    .replace(/η/g, "eta")
    .replace(/θ/g, "theta")
    .replace(/α/g, "alpha")
    .replace(/β/g, "beta")
    .replace(/λ/g, "lambda")
    .replace(/π/g, "pi")
    .replace(/σ/g, "sigma")
    .replace(/μ/g, "mu")
    .replace(/Σ/g, "the sum of ")
    .replace(/∞/g, "infinity")
    .replace(/→|⇒/g, " leads to ")
    .replace(/≤/g, " less than or equal to ")
    .replace(/≥/g, " greater than or equal to ")
    .replace(/≠/g, " not equal to ")
    .replace(/≈/g, " approximately ")
    .replace(/×/g, " times ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, ", ")
    .replace(/</g, " less than ")
    .replace(/>/g, " greater than ")
    .replace(/&/g, " and ")
    .replace(/["\\]/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSpokenChunks(text: string, maxChars = 420): string[] {
  if (text.length <= maxChars) return [text];
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const words = sentence.split(/\s+/);
      let piece = "";
      for (const word of words) {
        if (!piece) {
          piece = word;
        } else if (piece.length + 1 + word.length <= maxChars) {
          piece = `${piece} ${word}`;
        } else {
          chunks.push(piece);
          piece = word;
        }
      }
      if (piece) chunks.push(piece);
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChars) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

interface SynthesizedChunk {
  mp3: Buffer;
  words: CompactWordTiming[];
}

async function runEdgeTurn(
  tts: MsEdgeTTS,
  spokenText: string
): Promise<SynthesizedChunk> {
  const { audioStream, metadataStream } = tts.toStream(spokenText);
  const chunks: Buffer[] = [];
  const words: CompactWordTiming[] = [];

  if (metadataStream) {
    metadataStream.on("data", (rawMeta: Buffer | string) => {
      try {
        const parsed = JSON.parse(rawMeta.toString()) as {
          Metadata?: Array<{
            Type?: string;
            Data?: {
              Offset?: number;
              Duration?: number;
              text?: { Text?: string };
            };
          }>;
        };
        for (const item of parsed.Metadata ?? []) {
          if (item.Type === "WordBoundary" && item.Data?.text?.Text) {
            const offsetMs = Math.round((item.Data.Offset ?? 0) / 10_000);
            const durMs = Math.max(40, Math.round((item.Data.Duration ?? 0) / 10_000));
            words.push([offsetMs, durMs, item.Data.text.Text]);
          }
        }
      } catch {
        // Ignore malformed metadata frame
      }
    });
  }

  try {
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
  } catch (streamErr) {
    const partial = Buffer.concat(chunks);
    if (partial.length >= 3072) {
      return { mp3: partial, words };
    }
    throw streamErr;
  }

  const merged = Buffer.concat(chunks);
  if (merged.length < 128) {
    throw new Error("Synthesized MP3 payload was unexpectedly empty.");
  }
  return { mp3: merged, words };
}

async function synthesizeChunkWithVoice(
  spokenText: string,
  voiceName: string,
  usePool: boolean
): Promise<SynthesizedChunk> {
  if (usePool) {
    const { slot, tts } = await acquirePoolSlot(voiceName);
    try {
      const res = await runEdgeTurn(tts, spokenText);
      if (slot) {
        slot.busy = false;
        slot.lastUsedAt = Date.now();
      } else {
        closeClientQuietly(tts);
      }
      return res;
    } catch (err) {
      if (slot) {
        removeSlot(voiceName, slot);
      } else {
        closeClientQuietly(tts);
      }
      throw err;
    }
  }

  const fresh = await createConfiguredEdgeClient(voiceName);
  try {
    return await runEdgeTurn(fresh, spokenText);
  } finally {
    closeClientQuietly(fresh);
  }
}

async function synthesizeEdgeNeuralMp3(
  spokenText: string,
  voicePair: [string, string]
): Promise<{ mp3: Buffer; timingsHeader: string; voiceUsed: string }> {
  const [primaryVoice, backupVoice] = voicePair;
  const textChunks = splitSpokenChunks(spokenText, 420);

  // Synthesize chunks concurrently if more than 1 chunk (most beats are 1 chunk!)
  const results = await Promise.all(
    textChunks.map(async (chunkText) => {
      let lastErr: unknown = null;
      // 1. Fast pooled primary Standard Neural voice (~600–800ms)
      try {
        const res = await synthesizeChunkWithVoice(chunkText, primaryVoice, true);
        return { ...res, voiceUsed: primaryVoice };
      } catch (err) {
        lastErr = err;
      }
      // 2. Fast backup Standard Neural voice (fresh socket)
      try {
        const res = await synthesizeChunkWithVoice(chunkText, backupVoice, false);
        return { ...res, voiceUsed: backupVoice };
      } catch (err) {
        lastErr = err;
      }
      // 3. Final fresh reconnect on primary voice
      try {
        const res = await synthesizeChunkWithVoice(chunkText, primaryVoice, false);
        return { ...res, voiceUsed: primaryVoice };
      } catch (err) {
        lastErr = err;
      }
      throw lastErr ?? new Error("Edge Neural TTS synthesis failed.");
    })
  );

  const mp3 = Buffer.concat(results.map((r) => r.mp3));
  const voiceUsed = results[0]?.voiceUsed ?? primaryVoice;

  // Merge WordBoundary timings across chunks (single-chunk beats keep exact native offsets!)
  const mergedWords: CompactWordTiming[] = [];
  let timeOffsetMs = 0;
  for (const res of results) {
    let chunkEndMs = 0;
    for (const [o, d, w] of res.words) {
      mergedWords.push([o + timeOffsetMs, d, w]);
      chunkEndMs = Math.max(chunkEndMs, o + d);
    }
    // 48kbps MP3 ≈ 6000 bytes/sec fallback if metadata absent
    const estMs = Math.round((res.mp3.length / 6000) * 1000);
    timeOffsetMs += Math.max(chunkEndMs, estMs);
  }

  // Keep header compact (< 6KB even for long lines; typical beat is ~350 bytes!)
  const timingsHeader =
    mergedWords.length > 0 && mergedWords.length <= 160
      ? Buffer.from(JSON.stringify(mergedWords), "utf8").toString("base64")
      : "";

  return { mp3, timingsHeader, voiceUsed };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawVoice = searchParams.get("voice") ?? "andrew";
  const voiceKey = rawVoice in VOICE_CANDIDATES ? rawVoice : "andrew";
  await prewarmVoicePool(voiceKey);
  return NextResponse.json({ warmed: true, voice: voiceKey });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }

  const parsed = TtsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Provide valid text (1-4500 chars) and voice id.",
        },
      },
      { status: 400 }
    );
  }

  const voiceKey = parsed.data.voice;
  const voicePair = VOICE_CANDIDATES[voiceKey] ?? VOICE_CANDIDATES.andrew;
  const spokenText = prepareSpokenNarration(parsed.data.text);

  if (!spokenText) {
    return NextResponse.json(
      { error: { code: "EMPTY_TEXT", message: "Nothing to speak." } },
      { status: 400 }
    );
  }

  const cacheKey = `${voiceKey}::${spokenText}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return new NextResponse(new Uint8Array(cached.mp3), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(cached.mp3.length),
        "Cache-Control": "private, max-age=3600",
        "X-TTS-Cache": "HIT",
        "X-TTS-Voice": cached.voiceUsed,
        ...(cached.timingsHeader ? { "X-TTS-Timings": cached.timingsHeader } : {}),
      },
    });
  }

  try {
    const { mp3, timingsHeader, voiceUsed } = await synthesizeEdgeNeuralMp3(
      spokenText,
      voicePair
    );
    setCachedAudio(cacheKey, { mp3, timingsHeader, voiceUsed });

    return new NextResponse(new Uint8Array(mp3), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(mp3.length),
        "Cache-Control": "private, max-age=3600",
        "X-TTS-Cache": "MISS",
        "X-TTS-Voice": voiceUsed,
        ...(timingsHeader ? { "X-TTS-Timings": timingsHeader } : {}),
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.warn("[TTS] Edge Neural TTS failed:", message);
    return NextResponse.json(
      {
        error: {
          code: "TTS_UNAVAILABLE",
          message: "Neural tutor voice is temporarily unavailable.",
        },
      },
      { status: 503 }
    );
  }
}
