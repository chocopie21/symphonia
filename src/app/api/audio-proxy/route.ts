import { NextRequest, NextResponse } from "next/server";
import { isAllowedAudioHost, normalizeAudioContentType } from "@/lib/audio-hosts";

async function fetchFreshPreviewUrl(track: string, artist: string): Promise<URL | null> {
  const query = `${artist} ${track}`.trim();
  if (!query) return null;

  try {
    const deezerRes = await fetch(
      `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=3`,
      { cache: "no-store" },
    );
    if (deezerRes.ok) {
      const data = (await deezerRes.json()) as {
        data?: Array<{ preview?: string }>;
      };
      const firstPreview = data.data?.find((d) => d.preview)?.preview;
      if (firstPreview) {
        const valid = isAllowedAudioHost(firstPreview);
        if (valid) return valid;
      }
    }
  } catch {
    // Fall through to iTunes
  }

  try {
    const itunesRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=3`,
      { cache: "no-store" },
    );
    if (itunesRes.ok) {
      const data = (await itunesRes.json()) as {
        results?: Array<{ previewUrl?: string }>;
      };
      const firstPreview = data.results?.find((r) => r.previewUrl)?.previewUrl;
      if (firstPreview) {
        const valid = isAllowedAudioHost(firstPreview);
        if (valid) return valid;
      }
    }
  } catch {
    // Ignore
  }

  return null;
}

export async function GET(req: NextRequest) {
  const target = req.nextUrl.searchParams.get("url")?.trim() ?? "";
  const track = req.nextUrl.searchParams.get("track")?.trim() ?? "";
  const artist = req.nextUrl.searchParams.get("artist")?.trim() ?? "";
  let validUrl = isAllowedAudioHost(target);

  if (!validUrl) {
    return NextResponse.json({ error: "Host audio tidak diizinkan." }, { status: 400 });
  }

  try {
    const hasSignedExpiry = validUrl.search.includes("exp=");
    let upstream = await fetch(validUrl.toString(), {
      cache: hasSignedExpiry ? "no-store" : "force-cache",
    });

    // Self-heal expired Deezer signed preview links when tab has been idle > 15 min
    if (!upstream.ok && (upstream.status === 403 || upstream.status === 410) && track) {
      const freshUrl = await fetchFreshPreviewUrl(track, artist);
      if (freshUrl) {
        validUrl = freshUrl;
        upstream = await fetch(freshUrl.toString(), { cache: "no-store" });
      }
    }

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Gagal memuat audio preview." },
        { status: upstream.status },
      );
    }

    const fullBuffer = Buffer.from(await upstream.arrayBuffer());
    const totalLength = fullBuffer.byteLength;
    const contentType = normalizeAudioContentType(
      upstream.headers.get("content-type"),
      validUrl.pathname,
    );

    const commonHeaders = new Headers({
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": hasSignedExpiry ? "public, max-age=600" : "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    });

    const rangeHeader = req.headers.get("range");
    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/i);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2]
          ? Math.min(totalLength - 1, parseInt(match[2], 10))
          : totalLength - 1;

        if (start >= totalLength || start > end) {
          commonHeaders.set("Content-Range", `bytes */${totalLength}`);
          return new NextResponse(null, { status: 416, headers: commonHeaders });
        }

        const slice = fullBuffer.subarray(start, end + 1);
        commonHeaders.set("Content-Range", `bytes ${start}-${end}/${totalLength}`);
        commonHeaders.set("Content-Length", String(slice.byteLength));
        return new NextResponse(slice, { status: 206, headers: commonHeaders });
      }
    }

    commonHeaders.set("Content-Length", String(totalLength));
    return new NextResponse(fullBuffer, { status: 200, headers: commonHeaders });
  } catch {
    return NextResponse.json({ error: "Koneksi audio preview terputus." }, { status: 502 });
  }
}
