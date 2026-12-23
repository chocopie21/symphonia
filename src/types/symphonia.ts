export type PlatformSource = "spotify" | "youtube_music" | "search";

export interface TrackCandidate {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSec: number;
  artworkUrl?: string;
  previewUrl?: string;
  youtubeVideoId?: string;
  source: "itunes" | "deezer" | "spotify" | "youtube_music";
}

export interface ResolveResponse {
  detectedPlatform: PlatformSource;
  resolvedQuery: string;
  extractedTitle?: string;
  extractedArtist?: string;
  tracks: TrackCandidate[];
}

export interface LyricLine {
  id: string;
  /** Timestamp in seconds from start of full track */
  startSec: number;
  /** End timestamp in seconds */
  endSec: number;
  text: string;
}

export interface LyricsResponse {
  found: boolean;
  synced: boolean;
  trackName?: string;
  artistName?: string;
  durationSec?: number;
  syncedLyrics?: string;
  plainLyrics?: string;
  lines: LyricLine[];
}

export type RevealMode = "word" | "syllable" | "line";

export type AspectRatioMode = "9:16" | "1:1" | "16:9" | "auto";

export type BackgroundMode = "solid" | "gradient" | "image" | "video";

export type AudioSourceMode = "youtube_full" | "preview_30s" | "upload_audio" | "video_audio" | "mute";

export type ReadabilityBoostMode = "none" | "shadow" | "backdrop";

export type LyricFontId = "brat_arial" | "inter_tight" | "space_grotesk" | "instrument_serif";

export interface GradientPreset {
  id: string;
  name: string;
  from: string;
  to: string;
  angle: number;
}

export interface BackgroundConfig {
  mode: BackgroundMode;
  solidColor: string;
  /** When mode is solid/gradient and aspect ratio is 9:16 or 16:9, optionally frame a centered 1:1 card over black/white letterbox like the reference TikTok */
  framedSquareCard: boolean;
  frameBackdropColor: string;
  gradient: GradientPreset;
  imageUrl: string | null;
  videoUrl: string | null;
  videoWidth: number;
  videoHeight: number;
  videoDuration: number;
  videoTrimStart: number;
  videoTrimEnd: number;
}

export interface TypographyConfig {
  fontId: LyricFontId;
  revealMode: RevealMode;
  /** Soft blur amount in px (0 = crisp, 1.4 = authentic brat soft blur) */
  softBlur: number;
  /** Square box size relative to shortest canvas dimension (0.62 - 0.94) */
  boxScale: number;
  /** Inner padding ratio inside square box (0.06 - 0.16) */
  boxPadding: number;
  /** Justify multi-word lines edge-to-edge */
  justified: boolean;
  /** Automatically flip text dark/light based on background or dynamic video frame brightness */
  autoContrast: boolean;
  /** Manual text color when autoContrast is disabled */
  manualTextColor: string;
  /** Extra legibility aid for busy video frames */
  readabilityBoost: ReadabilityBoostMode;
  /** Slight horizontal condense like Arial Narrow / Brat */
  condensed: boolean;
}

export interface ExportProgress {
  status: "idle" | "preparing" | "encoding" | "muxing" | "done" | "error";
  progress: number;
  message: string;
}
