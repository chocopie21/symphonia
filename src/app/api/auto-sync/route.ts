import { NextRequest, NextResponse } from "next/server";
import { isAllowedAudioHost, normalizeAudioContentType } from "@/lib/audio-hosts";
import {
  alignSegmentsToLyrics,
  buildWhisperVocabHint,
  type AutoSyncResponse,
  type SimpleLyricLine,
  type WhisperSegment,
} from "@/lib/auto-sync";

async function runGroqWhisperSync(
  audioBuffer: Buffer,
  contentType: string,
  lines: SimpleLyricLine[],
  apiKey: string,
): Promise<AutoSyncResponse> {
  const ext = contentType.includes("mp4") ? "m4a" : "mp3";
  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBuffer)], { type: contentType });
  form.append("file", blob, `preview.${ext}`);
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");
  form.append("temperature", "0");

  const vocabHint = buildWhisperVocabHint(lines);
  if (vocabHint) {
    form.append("prompt", vocabHint);
  }

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      synced: false,
      provider: "groq",
      message: `Groq Whisper gagal (${res.status}): ${errText.slice(0, 120)}`,
    };
  }

  const data = (await res.json()) as { segments?: WhisperSegment[]; text?: string };
  const segments = data.segments ?? [];
  const aligned = alignSegmentsToLyrics(segments, lines);

  if (!aligned) {
    return {
      synced: false,
      provider: "groq",
      message: "Vokal tidak cocok otomatis (mungkin instrumental). Tap 'Pas' saat dinyanyikan.",
    };
  }

  return {
    synced: true,
    offsetSec: aligned.offsetSec,
    confidence: aligned.confidence,
    matchedText: aligned.matchedText,
    provider: "groq",
  };
}

async function runGeminiAudioSync(
  audioBuffer: Buffer,
  contentType: string,
  lines: SimpleLyricLine[],
  apiKey: string,
): Promise<AutoSyncResponse> {
  const numberedLyrics = lines
    .map((l, idx) => `${idx}: [${l.startSec.toFixed(2)}s] ${l.text}`)
    .join("\n");

  const prompt = `Listen carefully to this 30-second song preview audio.
Find the FIRST clearly sung lyric line from the list below and note the EXACT second in this 30-second audio (between 0.0 and 28.0) when that line starts being sung.

Return ONLY valid JSON with this exact shape:
{"lineIndex": <integer>, "heardAtSec": <number>, "confidence": <number 0..1>}

If the clip is purely instrumental or none of the lines match, return:
{"lineIndex": -1, "heardAtSec": 0, "confidence": 0}

Lyrics list:
${numberedLyrics}`;

  const mimeType = contentType.includes("mp4") ? "audio/mp4" : "audio/mpeg";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBuffer.toString("base64"),
                },
              },
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    },
  );

  if (!res.ok) {
    return {
      synced: false,
      provider: "gemini",
      message: `Gemini Auto-Sync gagal (${res.status}).`,
    };
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  try {
    const parsed = JSON.parse(rawJson) as {
      lineIndex?: number;
      heardAtSec?: number;
      confidence?: number;
    };
    const idx = parsed.lineIndex ?? -1;
    if (idx < 0 || idx >= lines.length) {
      return {
        synced: false,
        provider: "gemini",
        message: "Bagian vokal tidak terdeteksi otomatis. Tap 'Pas' saat dinyanyikan.",
      };
    }
    const heardAt = Math.max(0, Math.min(29, Number(parsed.heardAtSec ?? 0)));
    const offsetSec = Number(Math.max(0, lines[idx].startSec - heardAt).toFixed(2));
    return {
      synced: true,
      offsetSec,
      confidence: Number((parsed.confidence ?? 0.85).toFixed(2)),
      matchedText: lines[idx].text,
      provider: "gemini",
    };
  } catch {
    return {
      synced: false,
      provider: "gemini",
      message: "Gagal membaca hasil sinkron AI.",
    };
  }
}

interface GatewayTranscriptionSegment {
  text?: string;
  startSecond?: number;
  endSecond?: number;
  start?: number;
  end?: number;
}

async function runVercelGatewaySync(
  audioBuffer: Buffer,
  contentType: string,
  lines: SimpleLyricLine[],
  token: string,
): Promise<AutoSyncResponse> {
  const mediaType = contentType.includes("mp4") ? "audio/mp4" : "audio/mpeg";
  const res = await fetch("https://ai-gateway.vercel.sh/v4/ai/transcription-model", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "ai-gateway-protocol-version": "0.0.1",
      "ai-transcription-model-specification-version": "4",
      "ai-model-id": "openai/whisper-1",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      audio: audioBuffer.toString("base64"),
      mediaType,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    if (res.status === 403 && errText.includes("customer_verification_required")) {
      return {
        synced: false,
        provider: "vercel",
        missingApiKey: true,
        message:
          "Vercel AI Gateway butuh verifikasi kartu untuk kredit gratis, atau pasang GROQ_API_KEY gratis di Vercel.",
      };
    }
    if (res.status === 402) {
      return {
        synced: false,
        provider: "vercel",
        missingApiKey: true,
        message:
          "Kredit Vercel AI Gateway habis. Pasang GROQ_API_KEY gratis di Vercel Environment Variables.",
      };
    }
    return {
      synced: false,
      provider: "vercel",
      message: `Vercel AI Gateway gagal (${res.status}): ${errText.slice(0, 140)}`,
    };
  }

  const data = (await res.json()) as {
    text?: string;
    segments?: GatewayTranscriptionSegment[];
  };

  const normalizedSegments: WhisperSegment[] = (data.segments ?? [])
    .map((seg) => ({
      start: Number(seg.startSecond ?? seg.start ?? 0),
      end: Number(seg.endSecond ?? seg.end ?? 0),
      text: (seg.text ?? "").trim(),
    }))
    .filter((s) => s.text.length > 0);

  // Fallback if provider returned flat text without segments: treat as single segment at t=0
  const segmentsToAlign: WhisperSegment[] =
    normalizedSegments.length > 0
      ? normalizedSegments
      : data.text?.trim()
        ? [{ start: 0, end: 30, text: data.text.trim() }]
        : [];

  const aligned = alignSegmentsToLyrics(segmentsToAlign, lines);
  if (!aligned) {
    return {
      synced: false,
      provider: "vercel",
      message: "Vokal tidak cocok otomatis (mungkin instrumental). Tap 'Pas' saat dinyanyikan.",
    };
  }

  return {
    synced: true,
    offsetSec: aligned.offsetSec,
    confidence: aligned.confidence,
    matchedText: aligned.matchedText,
    provider: "vercel",
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      previewUrl?: string;
      lines?: SimpleLyricLine[];
    };

    const previewUrl = body.previewUrl?.trim() ?? "";
    const lines = Array.isArray(body.lines) ? body.lines : [];

    const validUrl = isAllowedAudioHost(previewUrl);
    if (!validUrl) {
      return NextResponse.json<AutoSyncResponse>(
        { synced: false, message: "URL audio preview tidak valid." },
        { status: 400 },
      );
    }

    if (lines.length === 0) {
      return NextResponse.json<AutoSyncResponse>(
        { synced: false, message: "Daftar lirik masih kosong." },
        { status: 400 },
      );
    }

    const groqKey = process.env.GROQ_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const vercelGatewayToken =
      process.env.AI_GATEWAY_API_KEY?.trim() ||
      req.headers.get("x-vercel-oidc-token")?.trim() ||
      process.env.VERCEL_OIDC_TOKEN?.trim();

    if (!groqKey && !geminiKey && !vercelGatewayToken) {
      return NextResponse.json<AutoSyncResponse>({
        synced: false,
        missingApiKey: true,
        message:
          "Tambahkan GROQ_API_KEY atau GEMINI_API_KEY di Vercel untuk Auto-Sync AI otomatis.",
      });
    }

    const upstream = await fetch(validUrl.toString(), { cache: "force-cache" });
    if (!upstream.ok) {
      return NextResponse.json<AutoSyncResponse>(
        { synced: false, message: "Gagal mengunduh audio preview untuk disinkronkan." },
        { status: 502 },
      );
    }

    const audioBuffer = Buffer.from(await upstream.arrayBuffer());
    const contentType = normalizeAudioContentType(
      upstream.headers.get("content-type"),
      validUrl.pathname,
    );

    // 1. Prefer Groq Whisper if configured (fast + generous free tier)
    if (groqKey) {
      const groqResult = await runGroqWhisperSync(audioBuffer, contentType, lines, groqKey);
      if (groqResult.synced || (!geminiKey && !vercelGatewayToken)) {
        return NextResponse.json(groqResult);
      }
    }

    // 2. Fallback to Gemini 2.5 Flash if configured
    if (geminiKey) {
      const geminiResult = await runGeminiAudioSync(audioBuffer, contentType, lines, geminiKey);
      if (geminiResult.synced || !vercelGatewayToken) {
        return NextResponse.json(geminiResult);
      }
    }

    // 3. Zero-config Vercel AI Gateway via automatic VERCEL_OIDC_TOKEN / AI_GATEWAY_API_KEY
    if (vercelGatewayToken) {
      const gatewayResult = await runVercelGatewaySync(
        audioBuffer,
        contentType,
        lines,
        vercelGatewayToken,
      );
      return NextResponse.json(gatewayResult);
    }

    return NextResponse.json<AutoSyncResponse>({
      synced: false,
      message: "Auto-Sync tidak tersedia.",
    });
  } catch {
    return NextResponse.json<AutoSyncResponse>(
      { synced: false, message: "Terjadi kesalahan saat menyinkronkan audio." },
      { status: 500 },
    );
  }
}
