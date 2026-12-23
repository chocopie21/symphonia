// Minimal typed wrapper for YouTube IFrame Player API (full-song synchronized playback)

export interface YTPlayerInstance {
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    config: {
      width?: number | string;
      height?: number | string;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
        onError?: (e: { data: number; target: YTPlayerInstance }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null;

export function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser only"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error("YouTube API gagal dimuat."));
      }
    };

    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => reject(new Error("Gagal memuat YouTube IFrame API."));
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

/**
 * Smooth 60fps clock interpolator on top of YouTube's ~100ms getCurrentTime() updates.
 * Guarantees zero visual stutter for syllable/word reveals while staying locked to the real song.
 */
export class SmoothYouTubeClock {
  private lastReportedYtTime = 0;
  private lastReportWallMs = 0;
  private initialized = false;

  reset(timeSec = 0) {
    this.lastReportedYtTime = timeSec;
    this.lastReportWallMs = performance.now();
    this.initialized = true;
  }

  sample(player: YTPlayerInstance, nowMs: number): number {
    const ytTime = player.getCurrentTime();
    const state = player.getPlayerState();

    if (!Number.isFinite(ytTime)) return this.lastReportedYtTime;

    // Only interpolate forward when YouTube is actively PLAYING (state === 1)
    if (state !== 1) {
      this.lastReportedYtTime = ytTime;
      this.lastReportWallMs = nowMs;
      this.initialized = true;
      return ytTime;
    }

    if (!this.initialized || Math.abs(ytTime - this.lastReportedYtTime) > 0.002) {
      // YouTube reported a fresh timestamp tick — snap our anchor
      this.lastReportedYtTime = ytTime;
      this.lastReportWallMs = nowMs;
      this.initialized = true;
      return ytTime;
    }

    // Between YouTube's ~100ms internal ticks, interpolate smoothly up to 0.25s max
    const elapsedSinceTick = Math.min(0.25, Math.max(0, (nowMs - this.lastReportWallMs) / 1000));
    return this.lastReportedYtTime + elapsedSinceTick;
  }
}
