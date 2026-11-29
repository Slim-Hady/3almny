import https from "https";
import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_VOICES: Record<string, string> = {
  andrew: "en-US-AndrewMultilingualNeural",
  emma: "en-US-EmmaMultilingualNeural",
  brian: "en-US-BrianMultilingualNeural",
  ava: "en-US-AvaMultilingualNeural",
};

const TtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(4500),
  voice: z.enum(["andrew", "emma", "brian", "ava"]).optional().default("andrew"),
});

// Shared IPv4-only HTTPS agent avoids Linux IPv6 socket hangs (~11s -> ~0.9s)
const ipv4Agent = new https.Agent({
  family: 4,
  keepAlive: true,
  maxSockets: 16,
});

// Bounded in-memory LRU cache (~120 clips) so replays & cached lessons return in < 5ms
const MAX_CACHE_ENTRIES = 120;
const audioCache = new Map<string, Buffer>();

function getCachedAudio(key: string): Buffer | null {
  const hit = audioCache.get(key);
  if (!hit) return null;
  // Refresh LRU order
  audioCache.delete(key);
  audioCache.set(key, hit);
  return hit;
}

function setCachedAudio(key: string, buf: Buffer): void {
  if (audioCache.has(key)) {
    audioCache.delete(key);
  }
  audioCache.set(key, buf);
  if (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioCache.delete(oldestKey);
    }
  }
}

/**
 * Turns whiteboard/chat notation & brand spelling into smooth, SSML-safe spoken English
 * so Edge Neural voices NEVER choke on raw XML characters (<, >, &) or emojis.
 */
function prepareSpokenNarration(raw: string): string {
  return (
    raw
      .replace(/\b3almny\b/gi, "Allimni")
      // Common subscripted RL/CS/Math variables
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
      // C/C++ pointer expressions (before stripping `&`)
      .replace(/(?:^|[\s(])&([A-Za-z_][A-Za-z0-9_]*)/g, " address of $1")
      .replace(/(?:^|[\s(])\*([A-Za-z_][A-Za-z0-9_]*)/g, " dereference $1")
      // Multi-char ASCII operators (before single <, >, &)
      .replace(/->|=>/g, " leads to ")
      .replace(/<=/g, " less than or equal to ")
      .replace(/>=/g, " greater than or equal to ")
      .replace(/!=/g, " not equal to ")
      .replace(/==/g, " equals ")
      .replace(/&&/g, " and ")
      .replace(/\|\|/g, " or ")
      // Greek & math Unicode symbols
      .replace(/∇L/g, "the gradient of L")
      .replace(/∇/g, "gradient ")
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
      // XML / SSML safety: never leave raw <, >, &, or control chars
      .replace(/</g, " less than ")
      .replace(/>/g, " greater than ")
      .replace(/&/g, " and ")
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      // Strip decorative pictographs/emojis that can destabilize SSML synthesis
      .replace(/\p{Extended_Pictographic}/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function splitSpokenChunks(text: string, maxChars = 850): string[] {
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

async function synthesizeEdgeNeuralChunkOnce(
  spokenText: string,
  voiceName: string
): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    agent: ipv4Agent,
    connectionTimeoutMs: 9000,
    synthesisTimeoutMs: 22000,
  });

  try {
    await tts.setMetadata(
      voiceName,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );
    const { audioStream } = tts.toStream(spokenText);
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const merged = Buffer.concat(chunks);
    if (merged.length < 128) {
      throw new Error("Synthesized MP3 payload was unexpectedly empty.");
    }
    return merged;
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore close race
    }
  }
}

async function synthesizeEdgeNeuralMp3(
  spokenText: string,
  voiceName: string
): Promise<Buffer> {
  const textChunks = splitSpokenChunks(spokenText, 850);
  const audioBuffers: Buffer[] = [];

  for (const chunkText of textChunks) {
    let lastErr: unknown = null;
    let synthesized: Buffer | null = null;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        synthesized = await synthesizeEdgeNeuralChunkOnce(chunkText, voiceName);
        break;
      } catch (err) {
        lastErr = err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    }
    if (!synthesized) {
      throw lastErr ?? new Error("Edge Neural TTS synthesis failed.");
    }
    audioBuffers.push(synthesized);
  }

  return Buffer.concat(audioBuffers);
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
          message: "Provide valid text (1-1400 chars) and voice id.",
        },
      },
      { status: 400 }
    );
  }

  const voiceKey = parsed.data.voice;
  const voiceName = ALLOWED_VOICES[voiceKey] ?? ALLOWED_VOICES.andrew;
  const spokenText = prepareSpokenNarration(parsed.data.text);

  if (!spokenText) {
    return NextResponse.json(
      { error: { code: "EMPTY_TEXT", message: "Nothing to speak." } },
      { status: 400 }
    );
  }

  const cacheKey = `${voiceName}::${spokenText}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return new NextResponse(new Uint8Array(cached), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(cached.length),
        "Cache-Control": "private, max-age=3600",
        "X-TTS-Cache": "HIT",
        "X-TTS-Voice": voiceName,
      },
    });
  }

  try {
    const mp3 = await synthesizeEdgeNeuralMp3(spokenText, voiceName);
    setCachedAudio(cacheKey, mp3);

    return new NextResponse(new Uint8Array(mp3), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(mp3.length),
        "Cache-Control": "private, max-age=3600",
        "X-TTS-Cache": "MISS",
        "X-TTS-Voice": voiceName,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.warn("[TTS] Edge Neural TTS failed, client will fallback:", message);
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
