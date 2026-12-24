const ALLOWED_HOST_PATTERNS = [
  /^audio-ssl\.itunes\.apple\.com$/i,
  /^is\d+-ssl\.mzstatic\.com$/i,
  /^cdns-preview-[a-z0-9]+\.dzcdn\.net$/i,
  /^cdnt-preview\.dzcdn\.net$/i,
  /^cdn-preview-[a-z0-9]+\.deezer\.com$/i,
];

export function isAllowedAudioHost(urlString: string): URL | null {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== "https:") return null;
    const isAllowed = ALLOWED_HOST_PATTERNS.some((pattern) => pattern.test(parsed.hostname));
    return isAllowed ? parsed : null;
  } catch {
    return null;
  }
}

export function normalizeAudioContentType(raw: string | null, urlPath: string): string {
  const lower = (raw ?? "").toLowerCase();
  if (
    lower.includes("m4p") ||
    lower.includes("m4a") ||
    lower.includes("mp4") ||
    /\.m4[ap]$/i.test(urlPath)
  ) {
    return "audio/mp4";
  }
  if (lower.includes("mpeg") || lower.includes("mp3") || /\.mp3$/i.test(urlPath)) {
    return "audio/mpeg";
  }
  return raw || "audio/mpeg";
}
