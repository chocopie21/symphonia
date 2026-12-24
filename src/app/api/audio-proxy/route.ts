import { NextRequest, NextResponse } from "next/server";
import { isAllowedAudioHost, normalizeAudioContentType } from "@/lib/audio-hosts";

export async function GET(req: NextRequest) {
  const target = req.nextUrl.searchParams.get("url")?.trim() ?? "";
  const validUrl = isAllowedAudioHost(target);

  if (!validUrl) {
    return NextResponse.json({ error: "Host audio tidak diizinkan." }, { status: 400 });
  }

  try {
    const upstream = await fetch(validUrl.toString(), {
      cache: "force-cache",
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: "Gagal memuat audio preview." }, { status: upstream.status });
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
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    });

    const rangeHeader = req.headers.get("range");
    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/i);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(totalLength - 1, parseInt(match[2], 10)) : totalLength - 1;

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
