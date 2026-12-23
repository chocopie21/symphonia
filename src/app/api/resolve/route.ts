import { NextRequest, NextResponse } from "next/server";
import type { PlatformSource, ResolveResponse, TrackCandidate } from "@/types/symphonia";

const SPOTIFY_URL_RE = /open\.spotify\.com\/(?:intl-[a-z]{2}\/)?track\/([a-zA-Z0-9]+)/i;
const YOUTUBE_URL_RE =
  /(?:music\.youtube\.com\/watch\?.*v=|youtube\.com\/watch\?.*v=|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/i;

function cleanMediaTitle(raw: string): string {
  return raw
    .replace(/\s*[\(\[](?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|lyrics?|audio|hd|4k|hq|remastered(?:\s*\d{4})?|explicit|clean|sped\s*up|slowed(?:\s*&\s*reverb)?)[\)\]]/gi, "")
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/\s*\|\s*Spotify$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 5000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

async function extractSpotifyMetadata(url: string): Promise<{ title?: string; artist?: string; artworkUrl?: string }> {
  const cleanUrl = url.split("?")[0];
  const [oembedRes, pageRes] = await Promise.allSettled([
    fetchWithTimeout(`https://open.spotify.com/oembed?url=${encodeURIComponent(cleanUrl)}`),
    fetchWithTimeout(cleanUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    }),
  ]);

  let title: string | undefined;
  let artist: string | undefined;
  let artworkUrl: string | undefined;

  if (oembedRes.status === "fulfilled" && oembedRes.value.ok) {
    try {
      const data = (await oembedRes.value.json()) as { title?: string; thumbnail_url?: string };
      if (data.title) title = cleanMediaTitle(data.title);
      if (data.thumbnail_url) artworkUrl = data.thumbnail_url;
    } catch {
      // Ignore malformed oEmbed
    }
  }

  if (pageRes.status === "fulfilled" && pageRes.value.ok) {
    try {
      const html = await pageRes.value.text();
      const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleTagMatch?.[1]) {
        const decoded = decodeHtmlEntities(titleTagMatch[1]);
        // Typical Spotify title: "Song Name - song and lyrics by Artist Name | Spotify"
        const byMatch = decoded.match(/^(.+?)\s*-\s*song(?:\s+and\s+lyrics)?\s+by\s+(.+?)\s*\|\s*Spotify$/i);
        if (byMatch) {
          title = cleanMediaTitle(byMatch[1]);
          artist = cleanMediaTitle(byMatch[2].split(",")[0]);
        }
      }
      if (!artist) {
        const ogDescMatch = html.match(/<meta[^>]+(?:property|name)=["']og:description["'][^>]+content=["']([^"']+)["']/i);
        if (ogDescMatch?.[1]) {
          const decodedDesc = decodeHtmlEntities(ogDescMatch[1]);
          const parts = decodedDesc.split("·").map((s) => s.trim());
          if (parts.length >= 2) {
            artist = cleanMediaTitle(parts[0]);
          }
        }
      }
    } catch {
      // Ignore HTML parse failure
    }
  }

  return { title, artist, artworkUrl };
}

async function extractYouTubeMetadata(videoId: string): Promise<{ title?: string; artist?: string; artworkUrl?: string }> {
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
    );
    if (!res.ok) return {};
    const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    const rawTitle = data.title ?? "";
    const cleanedAuthor = cleanMediaTitle(data.author_name ?? "").replace(/VEVO$/i, "").trim();

    // Common YouTube pattern: "Artist - Song Title"
    const dashParts = rawTitle.split(/\s+[-–—]\s+/);
    let title = cleanMediaTitle(rawTitle);
    let artist = cleanedAuthor || undefined;

    if (dashParts.length >= 2) {
      artist = cleanMediaTitle(dashParts[0]);
      title = cleanMediaTitle(dashParts.slice(1).join(" - "));
    }

    return {
      title: title || undefined,
      artist,
      artworkUrl: data.thumbnail_url,
    };
  } catch {
    return {};
  }
}

async function searchItunes(term: string): Promise<TrackCandidate[]> {
  try {
    const res = await fetchWithTimeout(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=6`,
      {},
      6000,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        trackTimeMillis?: number;
        artworkUrl100?: string;
        previewUrl?: string;
      }>;
    };

    return (data.results ?? [])
      .filter((item) => item.trackName && item.artistName)
      .map((item) => ({
        id: `itunes-${item.trackId ?? Math.random().toString(36).slice(2)}`,
        title: item.trackName!,
        artist: item.artistName!,
        album: item.collectionName,
        durationSec: Math.round((item.trackTimeMillis ?? 180000) / 1000),
        artworkUrl: item.artworkUrl100?.replace("100x100", "300x300"),
        previewUrl: item.previewUrl,
        source: "itunes" as const,
      }));
  } catch {
    return [];
  }
}

async function searchDeezer(term: string): Promise<TrackCandidate[]> {
  try {
    const res = await fetchWithTimeout(
      `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=6`,
      {},
      6000,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      data?: Array<{
        id?: number;
        title?: string;
        duration?: number;
        preview?: string;
        artist?: { name?: string };
        album?: { title?: string; cover_medium?: string };
      }>;
    };

    return (data.data ?? [])
      .filter((item) => item.title && item.artist?.name)
      .map((item) => ({
        id: `deezer-${item.id ?? Math.random().toString(36).slice(2)}`,
        title: item.title!,
        artist: item.artist!.name!,
        album: item.album?.title,
        durationSec: item.duration ?? 180,
        artworkUrl: item.album?.cover_medium,
        previewUrl: item.preview || undefined,
        source: "deezer" as const,
      }));
  } catch {
    return [];
  }
}

function deduplicateTracks(candidates: TrackCandidate[]): TrackCandidate[] {
  const seen = new Map<string, TrackCandidate>();
  for (const track of candidates) {
    const key = `${track.title.toLowerCase().replace(/[^a-z0-9]/g, "")}::${track.artist
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")}`;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, track);
    } else if (
      (!existing.previewUrl && track.previewUrl) ||
      (track.source === "deezer" && track.previewUrl && existing.source !== "deezer")
    ) {
      // Prefer Deezer MP3 previews for universal browser & WebAudio compatibility
      seen.set(key, {
        ...existing,
        previewUrl: track.previewUrl,
        artworkUrl: existing.artworkUrl ?? track.artworkUrl,
      });
    }
  }
  return Array.from(seen.values()).slice(0, 8);
}

export async function GET(req: NextRequest) {
  const rawQuery = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!rawQuery) {
    return NextResponse.json({ error: "Query lagu atau link Spotify / YouTube Music wajib diisi." }, { status: 400 });
  }

  let detectedPlatform: PlatformSource = "search";
  let extractedTitle: string | undefined;
  let extractedArtist: string | undefined;
  let fallbackArtwork: string | undefined;
  let directYoutubeVideoId: string | undefined;
  let resolvedQuery = rawQuery;

  const spotifyMatch = rawQuery.match(SPOTIFY_URL_RE);
  const youtubeMatch = rawQuery.match(YOUTUBE_URL_RE);

  if (spotifyMatch) {
    detectedPlatform = "spotify";
    const meta = await extractSpotifyMetadata(rawQuery);
    extractedTitle = meta.title;
    extractedArtist = meta.artist;
    fallbackArtwork = meta.artworkUrl;
    if (extractedTitle && extractedArtist) {
      resolvedQuery = `${extractedArtist} ${extractedTitle}`;
    } else if (extractedTitle) {
      resolvedQuery = extractedTitle;
    }
  } else if (youtubeMatch) {
    detectedPlatform = "youtube_music";
    directYoutubeVideoId = youtubeMatch[1];
    const meta = await extractYouTubeMetadata(youtubeMatch[1]);
    extractedTitle = meta.title;
    extractedArtist = meta.artist;
    fallbackArtwork = meta.artworkUrl;
    if (extractedTitle && extractedArtist) {
      resolvedQuery = `${extractedArtist} ${extractedTitle}`;
    } else if (extractedTitle) {
      resolvedQuery = extractedTitle;
    }
  }

  const [itunesRes, deezerRes] = await Promise.allSettled([
    searchItunes(resolvedQuery),
    searchDeezer(resolvedQuery),
  ]);

  const combined: TrackCandidate[] = [];
  if (itunesRes.status === "fulfilled") combined.push(...itunesRes.value);
  if (deezerRes.status === "fulfilled") combined.push(...deezerRes.value);

  // If link metadata was extracted but search yielded nothing, still return the extracted track so LRCLIB can fetch lyrics
  if (combined.length === 0 && extractedTitle) {
    combined.push({
      id: `${detectedPlatform}-extracted`,
      title: extractedTitle,
      artist: extractedArtist ?? "Unknown Artist",
      durationSec: 180,
      artworkUrl: fallbackArtwork,
      youtubeVideoId: directYoutubeVideoId,
      source: detectedPlatform === "spotify" ? "spotify" : "youtube_music",
    });
  }

  const deduped = deduplicateTracks(combined).map((track, idx) =>
    directYoutubeVideoId && idx === 0
      ? { ...track, youtubeVideoId: directYoutubeVideoId }
      : track,
  );

  const payload: ResolveResponse = {
    detectedPlatform,
    resolvedQuery,
    extractedTitle,
    extractedArtist,
    tracks: deduped,
  };

  return NextResponse.json(payload);
}
