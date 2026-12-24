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

    if (!groqKey && !geminiKey) {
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

    // Prefer Groq Whisper for fast, millisecond-accurate timestamp alignment; fallback to Gemini 2.5 Flash
    if (groqKey) {
      const groqResult = await runGroqWhisperSync(audioBuffer, contentType, lines, groqKey);
      if (groqResult.synced || !geminiKey) {
        return NextResponse.json(groqResult);
      }
    }

    if (geminiKey) {
      const geminiResult = await runGeminiAudioSync(audioBuffer, contentType, lines, geminiKey);
      return NextResponse.json(geminiResult);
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
