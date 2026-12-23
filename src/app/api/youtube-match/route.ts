import { NextRequest, NextResponse } from "next/server";

export interface YouTubeMatchCandidate {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number;
  score: number;
}

function parseDurationText(lenText: string): number {
  const parts = lenText.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

async function searchYouTubeInitialData(query: string): Promise<YouTubeMatchCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      {
        signal: controller.signal,
        headers: {
          "Accept-Language": "en-US,en;q=0.9",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        },
        cache: "no-store",
      },
    );
    if (!res.ok) return [];
    const html = await res.text();
    const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
    if (!match) return [];

    const data = JSON.parse(match[1]) as {
      contents?: {
        twoColumnSearchResultsRenderer?: {
          primaryContents?: {
            sectionListRenderer?: {
              contents?: Array<{
                itemSectionRenderer?: {
                  contents?: Array<{
                    videoRenderer?: {
                      videoId?: string;
                      title?: { runs?: Array<{ text?: string }> };
                      ownerText?: { runs?: Array<{ text?: string }> };
                      lengthText?: { simpleText?: string };
                    };
                  }>;
                };
              }>;
            };
          };
        };
      };
    };

    const sections =
      data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents ?? [];

    const results: YouTubeMatchCandidate[] = [];
    for (const section of sections) {
      for (const item of section.itemSectionRenderer?.contents ?? []) {
        const v = item.videoRenderer;
        if (!v?.videoId) continue;
        const title = v.title?.runs?.map((r) => r.text ?? "").join("") ?? "";
        const channel = v.ownerText?.runs?.map((r) => r.text ?? "").join("") ?? "";
        const durationSec = parseDurationText(v.lengthText?.simpleText ?? "");
        if (durationSec <= 20) continue; // Skip shorts/teasers
        results.push({
          videoId: v.videoId,
          title,
          channel,
          durationSec,
          score: 0,
        });
      }
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function scoreCandidate(
  item: YouTubeMatchCandidate,
  track: string,
  artist: string,
  targetDurationSec: number,
): number {
  let score = 0;
  const titleLower = item.title.toLowerCase();
  const channelLower = item.channel.toLowerCase();
  const trackLower = track.toLowerCase();
  const artistLower = artist.toLowerCase();

  // Duration closeness is the #1 signal that timestamps from 00:00 match Spotify & LRCLIB!
  if (targetDurationSec > 20 && item.durationSec > 0) {
    const diff = Math.abs(item.durationSec - targetDurationSec);
    if (diff <= 2) score += 70;
    else if (diff <= 5) score += 50;
    else if (diff <= 10) score += 20;
    else if (diff > 20) score -= 60;
    else score -= 15;
  }

  // Prefer official audio / Topic / lyric videos (no intro skits!)
  if (channelLower.endsWith("- topic")) score += 35;
  if (titleLower.includes("official audio")) score += 30;
  else if (titleLower.includes("audio")) score += 16;
  if (titleLower.includes("lyric")) score += 12;

  // Title/artist text match
  if (titleLower.includes(trackLower)) score += 15;
  if (artistLower && (titleLower.includes(artistLower) || channelLower.includes(artistLower))) {
    score += 12;
  }

  // Penalize mismatched versions unless requested in original title
  const penalties: Array<[string, number]> = [
    ["live", 45],
    ["cover", 45],
    ["karaoke", 60],
    ["instrumental", 60],
    ["sped up", 55],
    ["slowed", 55],
    ["nightcore", 55],
    ["8d", 45],
    ["extended", 35],
    ["reaction", 65],
    ["remix", 30],
    ["official video", 18],
    ["music video", 18],
  ];
  for (const [kw, penalty] of penalties) {
    if (titleLower.includes(kw) && !trackLower.includes(kw)) {
      score -= penalty;
    }
  }

  return score;
}

export async function GET(req: NextRequest) {
  const track = req.nextUrl.searchParams.get("track")?.trim() ?? "";
  const artist = req.nextUrl.searchParams.get("artist")?.trim() ?? "";
  const durationParam = req.nextUrl.searchParams.get("duration");
  const targetDurationSec = durationParam ? Number(durationParam) : 0;

  if (!track) {
    return NextResponse.json({ error: "Judul lagu wajib diisi." }, { status: 400 });
  }

  // Run two parallel searches: Topic/Audio + plain Official Audio for best chance of exact album timing
  const [audioSearch, topicSearch] = await Promise.allSettled([
    searchYouTubeInitialData(`${artist} ${track} official audio`),
    searchYouTubeInitialData(`${artist} ${track} topic`),
  ]);

  const combined = new Map<string, YouTubeMatchCandidate>();
  for (const res of [audioSearch, topicSearch]) {
    if (res.status !== "fulfilled") continue;
    for (const item of res.value) {
      if (!combined.has(item.videoId)) {
        combined.set(item.videoId, {
          ...item,
          score: scoreCandidate(item, track, artist, targetDurationSec),
        });
      }
    }
  }

  const ranked = Array.from(combined.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return NextResponse.json({
    found: ranked.length > 0,
    videoId: ranked[0]?.videoId ?? null,
    candidates: ranked,
  });
}
