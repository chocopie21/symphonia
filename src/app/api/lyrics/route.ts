import { NextRequest, NextResponse } from "next/server";
import type { LyricLine, LyricsResponse } from "@/types/symphonia";

interface LrcLibRecord {
  id: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const LRC_TIME_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

function parseSyncedLrc(lrc: string, fallbackDuration = 180): LyricLine[] {
  const rawLines: Array<{ startSec: number; text: string }> = [];
  const rows = lrc.split(/\r?\n/);

  for (const row of rows) {
    const matches = [...row.matchAll(LRC_TIME_RE)];
    if (matches.length === 0) continue;
    const text = row.replace(LRC_TIME_RE, "").trim();
    if (!text) continue;

    for (const m of matches) {
      const minutes = Number(m[1]);
      const seconds = Number(m[2]);
      const fractionRaw = m[3] ?? "0";
      const fraction =
        fractionRaw.length === 3
          ? Number(fractionRaw) / 1000
          : fractionRaw.length === 2
            ? Number(fractionRaw) / 100
            : Number(fractionRaw) / 10;
      rawLines.push({
        startSec: minutes * 60 + seconds + fraction,
        text,
      });
    }
  }

  rawLines.sort((a, b) => a.startSec - b.startSec);

  return rawLines.map((line, index) => {
    const next = rawLines[index + 1];
    const naturalEnd = next ? Math.min(next.startSec, line.startSec + 6.5) : Math.min(fallbackDuration, line.startSec + 4.5);
    const endSec = Math.max(line.startSec + 0.6, naturalEnd);
    return {
      id: `line-${index}`,
      startSec: Number(line.startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      text: line.text,
    };
  });
}

function parsePlainLyrics(plain: string): LyricLine[] {
  const rows = plain
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let cursor = 0;
  return rows.map((text, index) => {
    const words = text.split(/\s+/).length;
    const dur = Math.max(1.8, Math.min(4.8, words * 0.45));
    const line: LyricLine = {
      id: `plain-${index}`,
      startSec: Number(cursor.toFixed(2)),
      endSec: Number((cursor + dur).toFixed(2)),
      text,
    };
    cursor += dur;
    return line;
  });
}

async function fetchLrcLib(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Symphonia/1.0 (https://symphonia.app)",
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const track = req.nextUrl.searchParams.get("track")?.trim() ?? "";
  const artist = req.nextUrl.searchParams.get("artist")?.trim() ?? "";
  const durationParam = req.nextUrl.searchParams.get("duration");
  const duration = durationParam ? Number(durationParam) : undefined;

  if (!track) {
    return NextResponse.json({ error: "Judul lagu wajib diisi." }, { status: 400 });
  }

  let best: LrcLibRecord | null = null;

  // 1. Try exact lookup first if artist & duration exist
  if (artist) {
    try {
      const params = new URLSearchParams({
        track_name: track,
        artist_name: artist,
      });
      if (duration && Number.isFinite(duration) && duration > 0) {
        params.set("duration", String(Math.round(duration)));
      }
      const exactRes = await fetchLrcLib(`https://lrclib.net/api/get?${params.toString()}`);
      if (exactRes.ok) {
        const record = (await exactRes.json()) as LrcLibRecord;
        if (record.syncedLyrics || record.plainLyrics) {
          best = record;
        }
      }
    } catch {
      // Fall back to search
    }
  }

  // 2. Fallback to fuzzy search (prefers records with syncedLyrics)
  if (!best || !best.syncedLyrics) {
    try {
      const searchParams = new URLSearchParams({
        q: artist ? `${artist} ${track}` : track,
      });
      const searchRes = await fetchLrcLib(`https://lrclib.net/api/search?${searchParams.toString()}`);
      if (searchRes.ok) {
        const records = (await searchRes.json()) as LrcLibRecord[];
        const syncedMatch = records.find((r) => Boolean(r.syncedLyrics));
        const plainMatch = records.find((r) => Boolean(r.plainLyrics));
        if (syncedMatch) {
          best = syncedMatch;
        } else if (!best && plainMatch) {
          best = plainMatch;
        }
      }
    } catch {
      // Ignore search error
    }
  }

  if (!best) {
    const empty: LyricsResponse = { found: false, synced: false, lines: [] };
    return NextResponse.json(empty);
  }

  const synced = Boolean(best.syncedLyrics);
  const lines = best.syncedLyrics
    ? parseSyncedLrc(best.syncedLyrics, best.duration ?? duration ?? 180)
    : best.plainLyrics
      ? parsePlainLyrics(best.plainLyrics)
      : [];

  const response: LyricsResponse = {
    found: lines.length > 0,
    synced,
    trackName: best.trackName,
    artistName: best.artistName,
    durationSec: best.duration,
    syncedLyrics: best.syncedLyrics ?? undefined,
    plainLyrics: best.plainLyrics ?? undefined,
    lines,
  };

  return NextResponse.json(response);
}
