"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Download, Image as ImageIcon, Loader2, Music2, Type } from "lucide-react";
import type {
  AspectRatioMode,
  AudioSourceMode,
  BackgroundConfig,
  ExportProgress,
  LyricLine,
  LyricsResponse,
  PlatformSource,
  ResolveResponse,
  TrackCandidate,
  TypographyConfig,
} from "@/types/symphonia";
import type { YouTubeMatchCandidate } from "@/app/api/youtube-match/route";
import { DEFAULT_DEMO_LYRICS, GRADIENT_PRESETS } from "@/lib/presets";
import {
  recommendClipHighlights,
  recommendPreviewWindowHighlights,
  type ClipRecommendation,
} from "@/lib/highlights";
import { formatClock } from "@/lib/lyrics";
import type { AutoSyncResponse, AutoSyncUiState } from "@/lib/auto-sync";
import { DynamicContrastTracker } from "@/lib/contrast";
import { getCanvasDimensions, renderSymphoniaFrame } from "@/lib/canvas-renderer";
import { exportSymphoniaVideo, exportSymphoniaWithTabAudio } from "@/lib/exporter";
import {
  loadYouTubeIframeApi,
  SmoothYouTubeClock,
  type YTPlayerInstance,
} from "@/lib/youtube-player";
import { SymphoniaLogo } from "@/components/SymphoniaLogo";
import { LyricsTab } from "@/components/LyricsTab";
import { BackgroundTab } from "@/components/BackgroundTab";
import { TypographyTab } from "@/components/TypographyTab";
import { PreviewStage } from "@/components/PreviewStage";
import { TabAudioExportModal } from "@/components/TabAudioExportModal";

type StudioTabId = "lyrics" | "background" | "typography";

export function SymphoniaStudio() {
  const [activeTab, setActiveTab] = useState<StudioTabId>("lyrics");

  // Song search & lyrics state
  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [detectedPlatform, setDetectedPlatform] = useState<PlatformSource | null>(null);
  const [candidates, setCandidates] = useState<TrackCandidate[]>([]);
  const [selectedTrack, setSelectedTrack] = useState<TrackCandidate | null>(null);

  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [lyricsNotice, setLyricsNotice] = useState<string | null>(null);
  const [lines, setLines] = useState<LyricLine[]>(DEFAULT_DEMO_LYRICS);

  // Full-song YouTube audio state
  const [isLoadingYouTube, setIsLoadingYouTube] = useState(false);
  const [ytCandidates, setYtCandidates] = useState<YouTubeMatchCandidate[]>([]);
  const [ytCandidateIdx, setYtCandidateIdx] = useState(0);
  const [ytActualDuration, setYtActualDuration] = useState(0);
  const [isBuffering, setIsBuffering] = useState(false);

  // Full-song timeline + max-30s Export Window state
  const [exportStartSec, setExportStartSec] = useState(0);
  const [exportDurationSec, setExportDurationSec] = useState(25);
  const [previewLyricStartSec, setPreviewLyricStartSec] = useState(0);
  const [syncTrimSec, setSyncTrimSec] = useState(0);
  const [loopExportOnly, setLoopExportOnly] = useState(false);

  // Audio source & custom MP3 upload state
  const [audioSourceMode, setAudioSourceMode] = useState<AudioSourceMode>("mute");
  const [uploadedAudioUrl, setUploadedAudioUrl] = useState<string | null>(null);
  const [uploadedAudioName, setUploadedAudioName] = useState<string | null>(null);
  const [uploadedAudioDuration, setUploadedAudioDuration] = useState(0);

  // Background & Aspect Ratio state
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>("9:16");
  const [background, setBackground] = useState<BackgroundConfig>({
    mode: "solid",
    solidColor: "#FFFFFF",
    framedSquareCard: true,
    frameBackdropColor: "#000000",
    gradient: GRADIENT_PRESETS[0],
    imageUrl: null,
    videoUrl: null,
    videoWidth: 0,
    videoHeight: 0,
    videoDuration: 0,
    videoTrimStart: 0,
    videoTrimEnd: 0,
  });
  const [videoFileName, setVideoFileName] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string | null>(null);

  // Typography & Auto-Contrast state
  const [typography, setTypography] = useState<TypographyConfig>({
    fontId: "brat_arial",
    revealMode: "syllable",
    softBlur: 1.1,
    boxScale: 0.92,
    boxPadding: 0.1,
    justified: true,
    autoContrast: true,
    manualTextColor: "#0E0E0E",
    readabilityBoost: "shadow",
    condensed: true,
  });

  // Playback & Preview UI state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(3.4);
  const [isMuted, setIsMuted] = useState(false);
  const [showSquareGuide, setShowSquareGuide] = useState(false);
  const [contrastReadout, setContrastReadout] = useState({
    textColor: "#0E0E0E",
    isLightBg: true,
  });

  const [exportProgress, setExportProgress] = useState<ExportProgress>({
    status: "idle",
    progress: 0,
    message: "",
  });
  const [autoSyncState, setAutoSyncState] = useState<AutoSyncUiState>({
    status: "idle",
    message: null,
  });
  const [manualSyncArmed, setManualSyncArmed] = useState(false);
  const [tabAudioModalOpen, setTabAudioModalOpen] = useState(false);
  const [isRecordingTabAudio, setIsRecordingTabAudio] = useState(false);
  const abortTabAudioRef = useRef(false);

  const supportsTabAudio = useSyncExternalStore(
    () => () => {},
    () =>
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
      !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent),
    () => false,
  );

  // Refs for 60fps canvas + YouTube/Audio/Video master clock
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const samplerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const contrastTrackerRef = useRef<DynamicContrastTracker | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const imageElRef = useRef<HTMLImageElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const ytMountRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const ytClockRef = useRef(new SmoothYouTubeClock());
  const pendingYtVideoIdRef = useRef<string | null>(null);
  const ytCandidatesRef = useRef<YouTubeMatchCandidate[]>([]);
  const previewAudioProxyUrlRef = useRef<string | null>(null);
  const loadRequestIdRef = useRef(0);
  const autoSyncReqIdRef = useRef(0);
  const autoSyncCacheRef = useRef<Map<string, AutoSyncResponse>>(new Map());
  const startLoopOnlyRef = useRef<() => void>(() => {});
  const stopLoopOnlyRef = useRef<() => void>(() => {});

  const playheadRef = useRef(3.4);
  const isPlayingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastFrameWallRef = useRef<number>(0);
  const lastUiSyncWallRef = useRef<number>(0);
  const lastContrastWallRef = useRef<number>(0);

  const activeYtCandidate = ytCandidates[ytCandidateIdx] ?? null;

  useEffect(() => {
    ytCandidatesRef.current = ytCandidates;
  }, [ytCandidates]);

  const previewAudioProxyUrl = useMemo(() => {
    if (!selectedTrack?.previewUrl) return null;
    const params = new URLSearchParams({
      url: selectedTrack.previewUrl,
      track: selectedTrack.title,
      artist: selectedTrack.artist,
    });
    return `/api/audio-proxy?${params.toString()}`;
  }, [selectedTrack]);

  useEffect(() => {
    previewAudioProxyUrlRef.current = previewAudioProxyUrl;
  }, [previewAudioProxyUrl]);

  const activeLocalAudioUrl = useMemo(() => {
    if (audioSourceMode === "preview_30s") return previewAudioProxyUrl;
    if (audioSourceMode === "upload_audio") return uploadedAudioUrl;
    return null;
  }, [audioSourceMode, previewAudioProxyUrl, uploadedAudioUrl]);

  const clipRecommendations = useMemo(() => {
    if (audioSourceMode === "preview_30s") {
      return recommendPreviewWindowHighlights(lines, previewLyricStartSec, 30);
    }
    return recommendClipHighlights(lines, selectedTrack?.title);
  }, [audioSourceMode, lines, previewLyricStartSec, selectedTrack]);

  // Compute timeline duration: 30s in preview_30s, trimmed video length in video_audio, full song otherwise
  const fullDurationSec = useMemo(() => {
    if (audioSourceMode === "preview_30s") {
      return 30;
    }
    if (audioSourceMode === "video_audio" && background.videoTrimEnd > background.videoTrimStart) {
      return Math.max(1, Number((background.videoTrimEnd - background.videoTrimStart).toFixed(1)));
    }
    const lastLineEnd = lines.length > 0 ? lines[lines.length - 1].endSec + 1 : 30;
    if (audioSourceMode === "upload_audio" && uploadedAudioDuration > 0) {
      return Math.max(10, Math.round(uploadedAudioDuration));
    }
    if (audioSourceMode === "youtube_full") {
      if (ytActualDuration > 10) return Math.round(ytActualDuration);
      if (activeYtCandidate && activeYtCandidate.durationSec > 10) {
        return activeYtCandidate.durationSec;
      }
    }
    if (selectedTrack && selectedTrack.durationSec > 10) {
      return Math.max(selectedTrack.durationSec, Math.round(lastLineEnd));
    }
    return Math.max(30, Math.round(lastLineEnd));
  }, [
    activeYtCandidate,
    audioSourceMode,
    background.videoTrimEnd,
    background.videoTrimStart,
    lines,
    selectedTrack,
    uploadedAudioDuration,
    ytActualDuration,
  ]);

  const previewDimensions = useMemo(
    () =>
      getCanvasDimensions(
        aspectRatio,
        background.videoWidth,
        background.videoHeight,
        "preview",
      ),
    [aspectRatio, background.videoWidth, background.videoHeight],
  );

  // Store latest render inputs in a ref so the 60fps RAF loop reads fresh values without restarting
  const renderInputsRef = useRef({
    background,
    typography,
    lines,
    fullDurationSec,
    exportStartSec,
    exportDurationSec,
    previewLyricStartSec,
    syncTrimSec,
    loopExportOnly,
    audioSourceMode,
    isMuted,
  });

  useEffect(() => {
    renderInputsRef.current = {
      background,
      typography,
      lines,
      fullDurationSec,
      exportStartSec,
      exportDurationSec,
      previewLyricStartSec,
      syncTrimSec,
      loopExportOnly,
      audioSourceMode,
      isMuted,
    };
  }, [
    background,
    typography,
    lines,
    fullDurationSec,
    exportStartSec,
    exportDurationSec,
    previewLyricStartSec,
    syncTrimSec,
    loopExportOnly,
    audioSourceMode,
    isMuted,
  ]);

  const drawFrameAt = useCallback((songTimeSec: number, instantContrast = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!samplerCanvasRef.current) {
      samplerCanvasRef.current = document.createElement("canvas");
    }
    if (!contrastTrackerRef.current) {
      contrastTrackerRef.current = new DynamicContrastTracker();
    }

    const inputs = renderInputsRef.current;
    const lyricBase =
      inputs.audioSourceMode === "preview_30s" || inputs.audioSourceMode === "video_audio"
        ? inputs.previewLyricStartSec
        : 0;
    const result = renderSymphoniaFrame({
      ctx,
      canvas,
      samplerCanvas: samplerCanvasRef.current,
      contrastTracker: contrastTrackerRef.current,
      background: inputs.background,
      typography: inputs.typography,
      lines: inputs.lines,
      trackTimeSec: lyricBase + songTimeSec + inputs.syncTrimSec,
      videoElement: videoElRef.current,
      imageElement: imageElRef.current,
      instantContrast,
    });

    const now = performance.now();
    if (instantContrast || now - lastContrastWallRef.current > 150) {
      lastContrastWallRef.current = now;
      setContrastReadout((prev) =>
        prev.isLightBg === result.isLightBackground && prev.textColor === result.textColor
          ? prev
          : { textColor: result.textColor, isLightBg: result.isLightBackground },
      );
    }
  }, []);

  // Re-render static preview whenever visual settings change while paused
  useEffect(() => {
    if (!isPlayingRef.current) {
      drawFrameAt(playheadRef.current, true);
    }
  }, [
    background,
    typography,
    lines,
    previewLyricStartSec,
    syncTrimSec,
    audioSourceMode,
    previewDimensions.width,
    previewDimensions.height,
    drawFrameAt,
  ]);

  // Helper to mount/load a YouTube videoId into the hidden full-song player
  const loadYouTubeVideo = useCallback(async (videoId: string, autoplay: boolean) => {
    pendingYtVideoIdRef.current = videoId;
    try {
      const YT = await loadYouTubeIframeApi();
      // Guard if user switched songs while API was loading
      if (pendingYtVideoIdRef.current !== videoId) return;

      if (ytPlayerRef.current && ytReadyRef.current) {
        if (autoplay) {
          ytPlayerRef.current.loadVideoById({ videoId, startSeconds: playheadRef.current });
        } else {
          ytPlayerRef.current.cueVideoById({ videoId, startSeconds: playheadRef.current });
        }
        return;
      }

      if (!ytMountRef.current) return;
      ytMountRef.current.innerHTML = "";
      const innerDiv = document.createElement("div");
      ytMountRef.current.appendChild(innerDiv);

      ytPlayerRef.current = new YT.Player(innerDiv, {
        width: 200,
        height: 112,
        videoId,
        playerVars: {
          playsinline: 1,
          controls: 1,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          start: Math.floor(playheadRef.current),
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            ytReadyRef.current = true;
            e.target.setVolume(100);
            if (renderInputsRef.current.isMuted) e.target.mute();
            else e.target.unMute();
            const dur = e.target.getDuration();
            if (Number.isFinite(dur) && dur > 10) {
              setYtActualDuration(dur);
            }
            if (isPlayingRef.current && renderInputsRef.current.audioSourceMode === "youtube_full") {
              e.target.loadVideoById({ videoId, startSeconds: playheadRef.current });
            }
          },
          onStateChange: (e) => {
            // 1 = PLAYING, 2 = PAUSED, 3 = BUFFERING
            if (e.data === 3) {
              setIsBuffering(true);
            } else {
              setIsBuffering(false);
            }
            if (e.data === 1) {
              const dur = e.target.getDuration();
              if (Number.isFinite(dur) && dur > 10) {
                setYtActualDuration(dur);
              }
              // Two-way sync: if user taps Play directly on the mobile mini YouTube player, start lyric sync loop!
              if (
                renderInputsRef.current.audioSourceMode === "youtube_full" &&
                !isPlayingRef.current
              ) {
                const liveT = e.target.getCurrentTime();
                if (Number.isFinite(liveT)) {
                  playheadRef.current = liveT;
                  ytClockRef.current.reset(liveT);
                }
                startLoopOnlyRef.current();
              }
            } else if (e.data === 2) {
              if (
                renderInputsRef.current.audioSourceMode === "youtube_full" &&
                isPlayingRef.current
              ) {
                stopLoopOnlyRef.current();
              }
            }
          },
          onError: () => {
            setIsBuffering(false);
            // Fix #9: Bound fallback within ytCandidates length; if exhausted, switch cleanly to 30d preview
            setYtCandidateIdx((prev) => {
              const total = ytCandidatesRef.current.length;
              if (prev + 1 < total) return prev + 1;
              setAudioSourceMode((curr) =>
                curr === "youtube_full"
                  ? previewAudioProxyUrlRef.current
                    ? "preview_30s"
                    : "mute"
                  : curr,
              );
              setLyricsNotice("Embed YouTube dibatasi pada lagu ini — dialihkan ke audio 30d.");
              return prev;
            });
          },
        },
      });
    } catch {
      setIsBuffering(false);
    }
  }, []);

  // Whenever the active YouTube candidate changes, load it into the player
  useEffect(() => {
    if (!activeYtCandidate?.videoId) return;
    void loadYouTubeVideo(activeYtCandidate.videoId, isPlayingRef.current && audioSourceMode === "youtube_full");
  }, [activeYtCandidate?.videoId, audioSourceMode, loadYouTubeVideo]);

  // Sync mute state across YouTube, Audio, and Video elements
  useEffect(() => {
    if (ytPlayerRef.current && ytReadyRef.current) {
      if (isMuted || audioSourceMode !== "youtube_full") {
        ytPlayerRef.current.mute();
      } else {
        ytPlayerRef.current.unMute();
      }
    }
    if (audioElRef.current) {
      audioElRef.current.muted =
        isMuted || (audioSourceMode !== "upload_audio" && audioSourceMode !== "preview_30s");
    }
    if (videoElRef.current) {
      videoElRef.current.muted = isMuted || audioSourceMode !== "video_audio";
    }
  }, [isMuted, audioSourceMode]);

  useEffect(() => {
    const audio = audioElRef.current;
    if (!audio) return;
    audio.pause();
    if (activeLocalAudioUrl) {
      audio.load();
    }
  }, [activeLocalAudioUrl]);

  // Load uploaded image element cleanly
  useEffect(() => {
    if (!background.imageUrl) {
      imageElRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageElRef.current = img;
      if (!isPlayingRef.current) drawFrameAt(playheadRef.current, true);
    };
    img.src = background.imageUrl;
  }, [background.imageUrl, drawFrameAt]);

  const pausePlayback = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    setIsBuffering(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // Ignore player teardown race
      }
    }
    audioElRef.current?.pause();
    videoElRef.current?.pause();
  }, []);

  const syncMediaToSongTime = useCallback((songTimeSec: number, shouldPlay: boolean) => {
    const inputs = renderInputsRef.current;

    // 1. YouTube Full-Song Player (Mobile-safe: use loadVideoById/cueVideoById when UNSTARTED/CUED instead of seekTo-before-play)
    if (ytPlayerRef.current && ytReadyRef.current) {
      if (inputs.audioSourceMode === "youtube_full" && activeYtCandidate?.videoId) {
        if (inputs.isMuted) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
        ytClockRef.current.reset(songTimeSec);

        const state = ytPlayerRef.current.getPlayerState();
        const isUnstartedOrCued = state === -1 || state === 5;

        if (shouldPlay) {
          if (isUnstartedOrCued) {
            ytPlayerRef.current.loadVideoById({
              videoId: activeYtCandidate.videoId,
              startSeconds: songTimeSec,
            });
          } else {
            ytPlayerRef.current.seekTo(songTimeSec, true);
            ytPlayerRef.current.playVideo();
          }
        } else {
          if (isUnstartedOrCued) {
            ytPlayerRef.current.cueVideoById({
              videoId: activeYtCandidate.videoId,
              startSeconds: songTimeSec,
            });
          } else {
            ytPlayerRef.current.pauseVideo();
            ytPlayerRef.current.seekTo(songTimeSec, true);
          }
        }
      } else {
        ytPlayerRef.current.pauseVideo();
      }
    }

    // 2. Local Audio (Preview 30s OR Uploaded Full MP3)
    // Fix #2: Call play() synchronously inside user tap gesture (no async play() blocked on mobile)
    const audio = audioElRef.current;
    const usesLocalAudio =
      (inputs.audioSourceMode === "upload_audio" || inputs.audioSourceMode === "preview_30s") &&
      Boolean(activeLocalAudioUrl);
    if (audio && usesLocalAudio) {
      audio.muted = inputs.isMuted;
      const target = Math.max(0, songTimeSec);
      const applySeek = () => {
        const clamped =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.min(Math.max(0, audio.duration - 0.05), target)
            : target;
        if (Math.abs(audio.currentTime - clamped) > 0.2) {
          audio.currentTime = clamped;
        }
      };

      if (audio.readyState >= 1) {
        applySeek();
      } else {
        audio.addEventListener("loadedmetadata", applySeek, { once: true });
      }

      if (shouldPlay) {
        audio.play().catch(() => {});
      } else {
        audio.pause();
      }
    } else if (audio) {
      audio.pause();
    }

    // 3. Uploaded Background Video (Fix #6: Clean 0..trimLen timeline in video_audio mode)
    const video = videoElRef.current;
    if (video && inputs.background.mode === "video" && inputs.background.videoUrl) {
      const trimLen = Math.max(
        0.5,
        inputs.background.videoTrimEnd - inputs.background.videoTrimStart,
      );
      const offsetInClip =
        inputs.audioSourceMode === "video_audio"
          ? Math.max(0, songTimeSec)
          : Math.max(0, songTimeSec - inputs.exportStartSec);
      const targetVideoTime = inputs.background.videoTrimStart + (offsetInClip % trimLen);
      video.muted = inputs.isMuted || inputs.audioSourceMode !== "video_audio";
      if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
        const clamped = Math.min(Math.max(0, video.duration - 0.05), targetVideoTime);
        if (Math.abs(video.currentTime - clamped) > 0.2) {
          video.currentTime = clamped;
        }
      }
      if (shouldPlay) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    } else if (video) {
      video.pause();
    }
  }, [activeLocalAudioUrl, activeYtCandidate]);

  const runAnimationLoop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    isPlayingRef.current = true;
    setIsPlaying(true);
    lastFrameWallRef.current = performance.now();

    const loop = (now: number) => {
      if (!isPlayingRef.current) return;
      const dt = Math.min(0.1, (now - lastFrameWallRef.current) / 1000);
      lastFrameWallRef.current = now;

      const cur = renderInputsRef.current;
      const minT = cur.loopExportOnly ? cur.exportStartSec : 0;
      const maxT = cur.loopExportOnly
        ? Math.min(cur.fullDurationSec, cur.exportStartSec + cur.exportDurationSec)
        : cur.fullDurationSec;

      let nextTime = playheadRef.current;

      if (cur.audioSourceMode === "youtube_full" && ytPlayerRef.current && ytReadyRef.current) {
        const state = ytPlayerRef.current.getPlayerState();
        if (state === 1) {
          // Master clock: YouTube IFrame Player with 60fps smooth interpolation
          nextTime = ytClockRef.current.sample(ytPlayerRef.current, now);
          if (nextTime >= maxT) {
            nextTime = minT;
            syncMediaToSongTime(minT, true);
          }
        } else if (state === 0) {
          nextTime = minT;
          syncMediaToSongTime(minT, true);
        }
      } else if (
        (cur.audioSourceMode === "upload_audio" || cur.audioSourceMode === "preview_30s") &&
        audioElRef.current
      ) {
        const audio = audioElRef.current;
        if (!audio.paused && audio.readyState >= 2) {
          nextTime = audio.currentTime;
          if (audio.ended || nextTime >= maxT) {
            nextTime = minT;
            syncMediaToSongTime(minT, true);
          }
        }
      } else if (
        cur.audioSourceMode === "video_audio" &&
        videoElRef.current &&
        cur.background.mode === "video" &&
        cur.background.videoUrl
      ) {
        const video = videoElRef.current;
        if (!video.paused && video.readyState >= 2) {
          nextTime = Math.max(0, video.currentTime - cur.background.videoTrimStart);
          if (
            video.ended ||
            nextTime >= maxT ||
            video.currentTime >= cur.background.videoTrimEnd - 0.04
          ) {
            nextTime = minT;
            syncMediaToSongTime(minT, true);
          }
        }
      } else {
        nextTime = playheadRef.current + dt;
        if (nextTime >= maxT) {
          nextTime = minT;
          syncMediaToSongTime(minT, true);
        }
      }

      const video = videoElRef.current;
      if (
        cur.audioSourceMode !== "video_audio" &&
        video &&
        cur.background.mode === "video" &&
        cur.background.videoTrimEnd > cur.background.videoTrimStart &&
        video.currentTime >= cur.background.videoTrimEnd - 0.05
      ) {
        video.currentTime = cur.background.videoTrimStart;
      }

      playheadRef.current = nextTime;
      drawFrameAt(nextTime, false);

      if (now - lastUiSyncWallRef.current > 80) {
        lastUiSyncWallRef.current = now;
        setCurrentTimeSec(Number(nextTime.toFixed(2)));
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  }, [drawFrameAt, syncMediaToSongTime]);

  useEffect(() => {
    startLoopOnlyRef.current = runAnimationLoop;
    stopLoopOnlyRef.current = () => {
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [runAnimationLoop]);

  const startPlayback = useCallback(() => {
    const inputs = renderInputsRef.current;
    const minBound = inputs.loopExportOnly ? inputs.exportStartSec : 0;
    const maxBound = inputs.loopExportOnly
      ? Math.min(inputs.fullDurationSec, inputs.exportStartSec + inputs.exportDurationSec)
      : inputs.fullDurationSec;

    if (playheadRef.current < minBound || playheadRef.current >= maxBound - 0.1) {
      playheadRef.current = minBound;
      setCurrentTimeSec(minBound);
    }

    syncMediaToSongTime(playheadRef.current, true);
    runAnimationLoop();
  }, [runAnimationLoop, syncMediaToSongTime]);

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      pausePlayback();
    } else {
      startPlayback();
    }
  }, [pausePlayback, startPlayback]);

  const handleSeek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(renderInputsRef.current.fullDurationSec, sec));
      playheadRef.current = clamped;
      setCurrentTimeSec(clamped);
      syncMediaToSongTime(clamped, isPlayingRef.current);
      drawFrameAt(clamped, true);
    },
    [drawFrameAt, syncMediaToSongTime],
  );

  const handleJumpToLyricLine = useCallback(
    (line: LyricLine) => {
      const inputs = renderInputsRef.current;

      // Manual calibration mode (when user explicitly arms manual sync, or in video_audio mode while playing)
      if (
        (inputs.audioSourceMode === "preview_30s" && manualSyncArmed) ||
        inputs.audioSourceMode === "video_audio"
      ) {
        if (isPlayingRef.current) {
          const syncedStart = Math.max(
            0,
            Number((line.startSec - playheadRef.current - inputs.syncTrimSec).toFixed(2)),
          );
          setPreviewLyricStartSec(syncedStart);
          renderInputsRef.current.previewLyricStartSec = syncedStart;
          if (inputs.audioSourceMode === "preview_30s") {
            setManualSyncArmed(false);
            setAutoSyncState({
              status: "synced",
              message: `Sinkron manual · mulai ${formatClock(syncedStart, true)}`,
              offsetSec: syncedStart,
            });
          }
          drawFrameAt(playheadRef.current, true);
        } else {
          const nextStart = Number(line.startSec.toFixed(2));
          setPreviewLyricStartSec(nextStart);
          renderInputsRef.current.previewLyricStartSec = nextStart;
          if (inputs.audioSourceMode === "preview_30s") {
            setManualSyncArmed(false);
            setAutoSyncState({
              status: "synced",
              message: `Sinkron manual · mulai ${formatClock(nextStart, true)}`,
              offsetSec: nextStart,
            });
          }
          playheadRef.current = 0;
          setCurrentTimeSec(0);
          drawFrameAt(0, true);
        }
        return;
      }

      // In AI-synced 30d mode, tapping any line inside the 30s audio window seeks directly to that exact line!
      if (inputs.audioSourceMode === "preview_30s") {
        const relSec = line.startSec - inputs.previewLyricStartSec - inputs.syncTrimSec;
        if (relSec >= -0.6 && relSec < 29.8) {
          // +0.05s nudges past floating-point boundary so the tapped lyric renders immediately on frame 0
          const target = Math.max(0, Math.min(29.5, Number((relSec + 0.05).toFixed(2))));
          playheadRef.current = target;
          setCurrentTimeSec(target);
          syncMediaToSongTime(target, isPlayingRef.current);
          drawFrameAt(target, true);
        }
        return;
      }

      const targetSongTime = Math.max(0, Number((line.startSec - inputs.syncTrimSec).toFixed(2)));
      playheadRef.current = targetSongTime;
      setCurrentTimeSec(targetSongTime);
      syncMediaToSongTime(targetSongTime, isPlayingRef.current);
      drawFrameAt(targetSongTime, true);
    },
    [drawFrameAt, manualSyncArmed, syncMediaToSongTime],
  );

  const handleSetLineAsExportStart = useCallback(
    (line: LyricLine) => {
      const inputs = renderInputsRef.current;
      if (inputs.audioSourceMode === "preview_30s") {
        const relSec = Math.max(
          0,
          Math.min(25, Number((line.startSec - inputs.previewLyricStartSec).toFixed(1))),
        );
        setExportStartSec(relSec);
        const maxDur = Math.max(5, Math.floor(30 - relSec));
        setExportDurationSec((prev) => Math.min(prev, maxDur));
        playheadRef.current = relSec;
        setCurrentTimeSec(relSec);
        syncMediaToSongTime(relSec, isPlayingRef.current);
        drawFrameAt(relSec, true);
        return;
      }
      const startSec = Number(Math.max(0, line.startSec).toFixed(1));
      setExportStartSec(startSec);
      if (!isPlayingRef.current) {
        playheadRef.current = startSec;
        setCurrentTimeSec(startSec);
        drawFrameAt(startSec, true);
      }
    },
    [drawFrameAt, syncMediaToSongTime],
  );

  const handleApplyRecommendation = useCallback(
    (rec: ClipRecommendation) => {
      if (renderInputsRef.current.audioSourceMode === "preview_30s") {
        // In 30d mode, rec.startSec is already relative to the 30s audio (0..25s) — never overwrite previewLyricStartSec!
        setExportStartSec(rec.startSec);
        setExportDurationSec(rec.durationSec);
        playheadRef.current = rec.startSec;
        setCurrentTimeSec(rec.startSec);
        syncMediaToSongTime(rec.startSec, isPlayingRef.current);
        drawFrameAt(rec.startSec, true);
        return;
      }

      setExportStartSec(rec.startSec);
      setExportDurationSec(rec.durationSec);
      const targetSongTime = Math.max(
        0,
        Number((rec.startSec - renderInputsRef.current.syncTrimSec).toFixed(2)),
      );
      playheadRef.current = targetSongTime;
      setCurrentTimeSec(targetSongTime);
      syncMediaToSongTime(targetSongTime, isPlayingRef.current);
      drawFrameAt(targetSongTime, true);
    },
    [drawFrameAt, syncMediaToSongTime],
  );

  const handleNudgeSyncTrim = useCallback(
    (deltaSec: number) => {
      setSyncTrimSec((prev) => {
        const next = Number((prev + deltaSec).toFixed(2));
        renderInputsRef.current.syncTrimSec = next;
        if (!isPlayingRef.current) drawFrameAt(playheadRef.current, true);
        return next;
      });
    },
    [drawFrameAt],
  );

  // Auto-Sync AI: align 30-second catalog preview audio to LRCLIB lyric timestamps
  const runAutoSync30s = useCallback(
    async (
      overridePreviewUrl?: string | null,
      overrideLines?: LyricLine[],
      force = false,
    ) => {
      const targetPreviewUrl = overridePreviewUrl ?? selectedTrack?.previewUrl ?? null;
      const targetLines = overrideLines ?? renderInputsRef.current.lines;
      if (!targetPreviewUrl || targetLines.length === 0) return;

      const cacheKey = `${targetPreviewUrl}::${targetLines.length}::${targetLines[0]?.text ?? ""}`;
      const applySyncResult = (data: AutoSyncResponse) => {
        if (data.synced && typeof data.offsetSec === "number") {
          setPreviewLyricStartSec(data.offsetSec);
          renderInputsRef.current.previewLyricStartSec = data.offsetSec;
          setSyncTrimSec(0);
          renderInputsRef.current.syncTrimSec = 0;
          setManualSyncArmed(false);
          drawFrameAt(playheadRef.current, true);
          const providerLabel = data.provider === "gemini" ? "Gemini" : "AI";
          setAutoSyncState({
            status: "synced",
            message: `Sinkron ${providerLabel} · mulai ${formatClock(data.offsetSec, true)}`,
            provider: data.provider,
            offsetSec: data.offsetSec,
          });
        } else if (data.missingApiKey) {
          setManualSyncArmed(true);
          setAutoSyncState({
            status: "missing_key",
            message:
              data.message ??
              "Tambahkan GROQ_API_KEY atau GEMINI_API_KEY di Vercel untuk Auto-Sync AI.",
          });
        } else {
          setManualSyncArmed(true);
          setAutoSyncState({
            status: "error",
            message:
              data.message ?? "Belum cocok otomatis. Tap baris lirik saat dinyanyikan.",
          });
        }
      };

      if (!force) {
        const cached = autoSyncCacheRef.current.get(cacheKey);
        if (cached) {
          applySyncResult(cached);
          return;
        }
      }

      const reqId = ++autoSyncReqIdRef.current;
      setAutoSyncState({
        status: "syncing",
        message: "Menyinkronkan audio 30d dengan AI...",
      });

      try {
        const res = await fetch("/api/auto-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            previewUrl: targetPreviewUrl,
            lines: targetLines.map((l) => ({
              startSec: l.startSec,
              endSec: l.endSec,
              text: l.text,
            })),
          }),
        });
        const data = (await res.json()) as AutoSyncResponse;
        if (reqId !== autoSyncReqIdRef.current) return;
        if (data.synced) {
          autoSyncCacheRef.current.set(cacheKey, data);
        }
        applySyncResult(data);
      } catch {
        if (reqId !== autoSyncReqIdRef.current) return;
        setAutoSyncState({
          status: "error",
          message: "Gagal menghubungi layanan Auto-Sync AI.",
        });
      }
    },
    [drawFrameAt, selectedTrack],
  );

  const switchToPreview30sMode = useCallback(() => {
    pausePlayback();
    setManualSyncArmed(false);
    setAudioSourceMode("preview_30s");
    renderInputsRef.current.audioSourceMode = "preview_30s";
    setExportProgress({ status: "idle", progress: 0, message: "" });
    setExportStartSec(0);
    setExportDurationSec(30);
    playheadRef.current = 0;
    setCurrentTimeSec(0);
    drawFrameAt(0, true);
    void runAutoSync30s();
  }, [drawFrameAt, pausePlayback, runAutoSync30s]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Ignore
      }
    };
  }, []);

  // Spacebar Play/Pause shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT") {
        return;
      }
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleTogglePlay]);

  // Fetch synced lyrics + duration-matched full-song YouTube audio IN PARALLEL
  // Fix #7: Guard with loadRequestIdRef so rapid track switches never overwrite newer selections
  const loadTrackFullAssets = useCallback(async (track: TrackCandidate) => {
    const reqId = ++loadRequestIdRef.current;
    autoSyncReqIdRef.current++;
    setManualSyncArmed(false);
    setAutoSyncState({ status: "idle", message: null });
    setIsLoadingLyrics(true);
    setIsLoadingYouTube(true);
    setLyricsNotice(null);
    setSyncTrimSec(0);
    setYtActualDuration(0);

    const lyricsParams = new URLSearchParams({
      track: track.title,
      artist: track.artist,
      duration: String(track.durationSec),
    });

    const ytParams = new URLSearchParams({
      track: track.title,
      artist: track.artist,
      duration: String(track.durationSec),
    });

    const lyricsPromise = fetch(`/api/lyrics?${lyricsParams.toString()}`).then((r) =>
      r.ok ? (r.json() as Promise<LyricsResponse>) : null,
    );

    const ytPromise = track.youtubeVideoId
      ? Promise.resolve({
          found: true,
          videoId: track.youtubeVideoId,
          candidates: [
            {
              videoId: track.youtubeVideoId,
              title: `${track.artist} - ${track.title}`,
              channel: "YouTube Music",
              durationSec: track.durationSec,
              score: 100,
            },
          ] as YouTubeMatchCandidate[],
        })
      : fetch(`/api/youtube-match?${ytParams.toString()}`).then((r) =>
          r.ok
            ? (r.json() as Promise<{
                found: boolean;
                videoId: string | null;
                candidates: YouTubeMatchCandidate[];
              }>)
            : null,
        );

    const [lyricsRes, ytRes] = await Promise.allSettled([lyricsPromise, ytPromise]);
    if (reqId !== loadRequestIdRef.current) return;

    // 1. Apply synced lyrics
    let fetchedLines: LyricLine[] = [];
    let recommendedStart = 0;
    let recommendedDur = 25;
    if (lyricsRes.status === "fulfilled" && lyricsRes.value?.found && lyricsRes.value.lines.length > 0) {
      fetchedLines = lyricsRes.value.lines;
      setLines(fetchedLines);
      renderInputsRef.current.lines = fetchedLines;
      const recs = recommendClipHighlights(fetchedLines, track.title);
      recommendedStart =
        recs.length > 0 ? recs[0].startSec : Number(fetchedLines[0].startSec.toFixed(1));
      recommendedDur = recs.length > 0 ? recs[0].durationSec : 25;
      setPreviewLyricStartSec(recommendedStart);
      renderInputsRef.current.previewLyricStartSec = recommendedStart;
    } else {
      setLyricsNotice("Lirik tidak ditemukan di database. Klik Edit untuk tempel manual.");
    }
    setIsLoadingLyrics(false);

    // Store YouTube candidates so user can optionally switch to Full song anytime
    const hasYt =
      ytRes.status === "fulfilled" && ytRes.value?.found && ytRes.value.candidates.length > 0;
    if (hasYt && ytRes.value) {
      setYtCandidates(ytRes.value.candidates);
      setYtCandidateIdx(0);
    } else {
      setYtCandidates([]);
      setYtCandidateIdx(0);
    }
    setIsLoadingYouTube(false);

    // 2. Prefer YouTube Full song by default so full-song lyrics & Reff selection are synced immediately
    const currentMode = renderInputsRef.current.audioSourceMode;
    const keepUserLocalAudio = currentMode === "upload_audio" || currentMode === "video_audio";

    if (hasYt && !keepUserLocalAudio) {
      setAudioSourceMode("youtube_full");
      renderInputsRef.current.audioSourceMode = "youtube_full";
      setExportStartSec(recommendedStart);
      setExportDurationSec(recommendedDur);
      playheadRef.current = recommendedStart;
      setCurrentTimeSec(recommendedStart);
      drawFrameAt(recommendedStart, true);
    } else if (track.previewUrl && !keepUserLocalAudio) {
      setAudioSourceMode("preview_30s");
      renderInputsRef.current.audioSourceMode = "preview_30s";
      setExportStartSec(0);
      setExportDurationSec(30);
      playheadRef.current = 0;
      setCurrentTimeSec(0);
      drawFrameAt(0, true);
      if (fetchedLines.length > 0) {
        void runAutoSync30s(track.previewUrl, fetchedLines);
      }
    } else if (!keepUserLocalAudio) {
      setAudioSourceMode("mute");
      setExportStartSec(recommendedStart);
      setExportDurationSec(recommendedDur);
      playheadRef.current = recommendedStart;
      setCurrentTimeSec(recommendedStart);
      drawFrameAt(recommendedStart, true);
    }
  }, [drawFrameAt, runAutoSync30s]);

  const handleSelectTrack = useCallback(
    (track: TrackCandidate) => {
      pausePlayback();
      setSelectedTrack(track);
      void loadTrackFullAssets(track);
    },
    [loadTrackFullAssets, pausePlayback],
  );

  const handleSearchSubmit = useCallback(async () => {
    const trimmed = query.trim();
    if (!trimmed) return;

    setIsSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/resolve?q=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as ResolveResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal mencari lagu.");
      }

      setDetectedPlatform(data.detectedPlatform);
      setCandidates(data.tracks);

      if (data.tracks.length === 0) {
        setSearchError("Lagu tidak ditemukan. Coba ketik judul lagu dan nama artisnya langsung.");
        return;
      }

      if (data.detectedPlatform === "spotify" || data.detectedPlatform === "youtube_music") {
        handleSelectTrack(data.tracks[0]);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Terjadi kesalahan saat mencari lagu.");
    } finally {
      setIsSearching(false);
    }
  }, [query, handleSelectTrack]);

  const handleCycleYouTubeCandidate = useCallback(() => {
    if (ytCandidates.length <= 1) return;
    pausePlayback();
    setYtCandidateIdx((prev) => (prev + 1) % ytCandidates.length);
  }, [pausePlayback, ytCandidates.length]);

  const handleUploadAudioFile = useCallback(
    (file: File) => {
      pausePlayback();
      if (uploadedAudioUrl) URL.revokeObjectURL(uploadedAudioUrl);
      const url = URL.createObjectURL(file);
      setUploadedAudioUrl(url);
      setUploadedAudioName(file.name);
      setSyncTrimSec(0);
      playheadRef.current = 0;
      setCurrentTimeSec(0);
      setAudioSourceMode("upload_audio");

      const probe = document.createElement("audio");
      probe.preload = "metadata";
      probe.onloadedmetadata = () => {
        const dur = Number.isFinite(probe.duration) ? probe.duration : 30;
        setUploadedAudioDuration(dur);
        if (dur < exportDurationSec) {
          setExportDurationSec(Math.max(5, Math.min(30, Math.round(dur))));
        }
      };
      probe.src = url;
    },
    [exportDurationSec, pausePlayback, uploadedAudioUrl],
  );

  const handleClearUploadedAudio = useCallback(() => {
    pausePlayback();
    if (uploadedAudioUrl) URL.revokeObjectURL(uploadedAudioUrl);
    setUploadedAudioUrl(null);
    setUploadedAudioName(null);
    setUploadedAudioDuration(0);
    setAudioSourceMode(ytCandidates.length > 0 ? "youtube_full" : "mute");
  }, [pausePlayback, uploadedAudioUrl, ytCandidates.length]);

  const handleUploadImage = useCallback(
    (file: File) => {
      if (background.imageUrl) URL.revokeObjectURL(background.imageUrl);
      const url = URL.createObjectURL(file);
      setImageFileName(file.name);
      setBackground((prev) => ({
        ...prev,
        mode: "image",
        imageUrl: url,
      }));
    },
    [background.imageUrl],
  );

  const handleClearImage = useCallback(() => {
    if (background.imageUrl) URL.revokeObjectURL(background.imageUrl);
    setImageFileName(null);
    setBackground((prev) => ({
      ...prev,
      mode: "solid",
      imageUrl: null,
    }));
  }, [background.imageUrl]);

  const handleUploadVideo = useCallback(
    (file: File) => {
      pausePlayback();
      if (background.videoUrl) URL.revokeObjectURL(background.videoUrl);
      const url = URL.createObjectURL(file);
      setVideoFileName(file.name);

      const video = videoElRef.current;
      if (video) {
        video.src = url;
        video.load();
      }

      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.onloadedmetadata = () => {
        const dur = Number.isFinite(probe.duration) ? probe.duration : 15;
        const cappedEnd = Number(Math.min(30, Math.max(1, dur)).toFixed(1));
        setBackground((prev) => ({
          ...prev,
          mode: "video",
          videoUrl: url,
          videoWidth: probe.videoWidth || 720,
          videoHeight: probe.videoHeight || 1280,
          videoDuration: dur,
          videoTrimStart: 0,
          videoTrimEnd: cappedEnd,
        }));
        setAspectRatio("auto");
        setExportDurationSec((prevDur) =>
          Math.max(5, Math.min(30, Math.round(Math.min(prevDur, cappedEnd)))),
        );
        // If no song audio is active yet, automatically enable the uploaded video's own audio!
        setAudioSourceMode((prev) => (prev === "mute" ? "video_audio" : prev));
      };
      probe.src = url;
    },
    [background.videoUrl, pausePlayback],
  );

  const handleClearVideo = useCallback(() => {
    pausePlayback();
    if (background.videoUrl) URL.revokeObjectURL(background.videoUrl);
    setVideoFileName(null);
    setBackground((prev) => ({
      ...prev,
      mode: "solid",
      videoUrl: null,
      videoWidth: 0,
      videoHeight: 0,
      videoDuration: 0,
      videoTrimStart: 0,
      videoTrimEnd: 0,
    }));
    if (aspectRatio === "auto") setAspectRatio("9:16");
    if (audioSourceMode === "video_audio") {
      setAudioSourceMode(ytCandidates.length > 0 ? "youtube_full" : "mute");
    }
  }, [aspectRatio, audioSourceMode, background.videoUrl, pausePlayback, ytCandidates.length]);

  const handleDropMediaFile = useCallback(
    (file: File) => {
      if (file.type.startsWith("video/")) {
        handleUploadVideo(file);
        setActiveTab("background");
      } else if (file.type.startsWith("image/")) {
        handleUploadImage(file);
        setActiveTab("background");
      } else if (file.type.startsWith("audio/")) {
        handleUploadAudioFile(file);
        setActiveTab("lyrics");
      }
    },
    [handleUploadAudioFile, handleUploadImage, handleUploadVideo],
  );

  const runDirectExportMp4 = useCallback(async () => {
    pausePlayback();
    const baseName = selectedTrack
      ? `symphonia-${selectedTrack.artist}-${selectedTrack.title}`
      : "symphonia-lyric-video";

    const lyricStartSec =
      audioSourceMode === "preview_30s" || audioSourceMode === "video_audio"
        ? previewLyricStartSec + exportStartSec
        : exportStartSec;

    await exportSymphoniaVideo({
      aspectRatio,
      background,
      typography,
      lines,
      exportStartSec,
      exportDurationSec,
      lyricStartSec,
      syncTrimSec,
      audioSourceMode,
      previewAudioUrl: audioSourceMode === "preview_30s" ? previewAudioProxyUrl : null,
      uploadedAudioUrl,
      videoElement: videoElRef.current,
      imageElement: imageElRef.current,
      fileName: baseName,
      onProgress: setExportProgress,
    });
  }, [
    aspectRatio,
    audioSourceMode,
    background,
    exportDurationSec,
    exportStartSec,
    lines,
    pausePlayback,
    previewAudioProxyUrl,
    previewLyricStartSec,
    selectedTrack,
    syncTrimSec,
    typography,
    uploadedAudioUrl,
  ]);

  const handleRecordTabAudioExport = useCallback(async () => {
    setTabAudioModalOpen(false);
    pausePlayback();
    abortTabAudioRef.current = false;
    setIsRecordingTabAudio(true);

    const baseName = selectedTrack
      ? `symphonia-${selectedTrack.artist}-${selectedTrack.title}`
      : "symphonia-lyric-video";

    try {
      await exportSymphoniaWithTabAudio({
        aspectRatio,
        background,
        typography,
        lines,
        exportStartSec,
        exportDurationSec,
        syncTrimSec,
        videoElement: videoElRef.current,
        imageElement: imageElRef.current,
        fileName: baseName,
        shouldAbort: () => abortTabAudioRef.current,
        startMediaAtExportStart: async () => {
          playheadRef.current = exportStartSec;
          setCurrentTimeSec(exportStartSec);
          syncMediaToSongTime(exportStartSec, true);

          // Wait until YouTube actually enters PLAYING state (1) so audio + lyrics align at frame 0
          const yt = ytPlayerRef.current;
          if (yt && ytReadyRef.current && audioSourceMode === "youtube_full") {
            const deadline = performance.now() + 4500;
            while (performance.now() < deadline && !abortTabAudioRef.current) {
              if (yt.getPlayerState() === 1) {
                const liveT = yt.getCurrentTime();
                if (Number.isFinite(liveT)) {
                  ytClockRef.current.reset(liveT);
                  playheadRef.current = liveT;
                }
                break;
              }
              await new Promise((r) => setTimeout(r, 90));
            }
          }
        },
        stopMedia: () => {
          pausePlayback();
        },
        getLiveSongTimeSec: () => {
          const yt = ytPlayerRef.current;
          if (yt && ytReadyRef.current && yt.getPlayerState() === 1) {
            return ytClockRef.current.sample(yt, performance.now());
          }
          return playheadRef.current;
        },
        onProgress: setExportProgress,
      });
    } finally {
      setIsRecordingTabAudio(false);
    }
  }, [
    aspectRatio,
    audioSourceMode,
    background,
    exportDurationSec,
    exportStartSec,
    lines,
    pausePlayback,
    selectedTrack,
    syncMediaToSongTime,
    syncTrimSec,
    typography,
  ]);

  const handleExportMp4 = useCallback(() => {
    if (audioSourceMode === "youtube_full" && activeYtCandidate?.videoId) {
      pausePlayback();
      setTabAudioModalOpen(true);
      return;
    }
    void runDirectExportMp4();
  }, [activeYtCandidate, audioSourceMode, pausePlayback, runDirectExportMp4]);

  const isExporting =
    exportProgress.status === "preparing" ||
    exportProgress.status === "encoding" ||
    exportProgress.status === "muxing";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-canvas)]">
      {/* Hidden local media elements backing Canvas playback */}
      <audio
        ref={audioElRef}
        src={activeLocalAudioUrl ?? undefined}
        crossOrigin="anonymous"
        preload="auto"
        className="hidden"
      />
      <video
        ref={videoElRef}
        src={background.videoUrl ?? undefined}
        playsInline
        preload="auto"
        onLoadedData={() => {
          if (!isPlayingRef.current) drawFrameAt(playheadRef.current, true);
        }}
        className="hidden"
      />

      {/* Minimalist Studio Header — Single Primary Download CTA */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1260px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <SymphoniaLogo />
            {selectedTrack ? (
              <span className="hidden truncate border-l border-[var(--border-subtle)] pl-3.5 text-sm text-[var(--ink-muted)] md:inline">
                <strong className="font-medium text-[var(--ink-primary)]">
                  {selectedTrack.title}
                </strong>{" "}
                — {selectedTrack.artist}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportMp4}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-full bg-[var(--ink-primary)] px-4 text-xs font-semibold text-[var(--surface-panel)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span className="tabular-nums">{exportProgress.progress}%</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {audioSourceMode === "preview_30s" ||
                  audioSourceMode === "upload_audio" ||
                  audioSourceMode === "video_audio" ||
                  (audioSourceMode === "youtube_full" && supportsTabAudio)
                    ? `Unduh MP4 + Audio (${exportDurationSec}d)`
                    : `Unduh MP4 (${exportDurationSec}d)`}
                </span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main
        id="studio-main"
        className="mx-auto flex w-full max-w-[1260px] flex-1 flex-col px-4 pb-8 pt-2 sm:px-6 lg:py-5"
      >
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,410px)_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
          {/* Left Panel: Editor Controls */}
          <div className="order-2 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] lg:order-1">
            <nav
              aria-label="Pengaturan studio Symphonia"
              className="grid grid-cols-3 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-1.5 gap-1"
              role="tablist"
            >
              {(
                [
                  { id: "lyrics" as const, label: "Lagu", icon: Music2 },
                  { id: "background" as const, label: "Latar", icon: ImageIcon },
                  { id: "typography" as const, label: "Gaya", icon: Type },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={active}
                    aria-controls={`panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-sm)] px-2.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                      active
                        ? "bg-[var(--surface-panel)] text-[var(--ink-primary)] shadow-xs"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <div
              role="tabpanel"
              id={`panel-${activeTab}`}
              aria-labelledby={`tab-${activeTab}`}
              className="p-4 sm:p-5"
            >
              {activeTab === "lyrics" ? (
                <LyricsTab
                  query={query}
                  onQueryChange={setQuery}
                  onSearchSubmit={handleSearchSubmit}
                  isSearching={isSearching}
                  searchError={searchError}
                  detectedPlatform={detectedPlatform}
                  candidates={candidates}
                  selectedTrack={selectedTrack}
                  onSelectTrack={handleSelectTrack}
                  isLoadingLyrics={isLoadingLyrics}
                  isLoadingYouTube={isLoadingYouTube}
                  youtubeTitle={activeYtCandidate?.title ?? null}
                  youtubeCandidateCount={ytCandidates.length}
                  onCycleYouTubeCandidate={handleCycleYouTubeCandidate}
                  lyricsNotice={lyricsNotice}
                  lines={lines}
                  onLinesChange={setLines}
                  fullDurationSec={fullDurationSec}
                  exportStartSec={exportStartSec}
                  onExportStartChange={(sec) => {
                    const maxStart = Math.max(0, Math.floor(fullDurationSec - 5));
                    const clamped = Math.max(0, Math.min(maxStart, sec));
                    setExportStartSec(clamped);
                    if (audioSourceMode === "preview_30s") {
                      const maxDur = Math.max(5, Math.floor(fullDurationSec - clamped));
                      setExportDurationSec((prev) => Math.min(prev, maxDur));
                    }
                    playheadRef.current = clamped;
                    setCurrentTimeSec(clamped);
                    syncMediaToSongTime(clamped, isPlayingRef.current);
                    drawFrameAt(clamped, true);
                  }}
                  exportDurationSec={exportDurationSec}
                  onExportDurationChange={(sec) => {
                    const maxDur =
                      audioSourceMode === "preview_30s"
                        ? Math.max(5, Math.min(30, Math.floor(fullDurationSec - exportStartSec)))
                        : 30;
                    setExportDurationSec(Math.max(5, Math.min(maxDur, sec)));
                  }}
                  syncTrimSec={syncTrimSec}
                  onNudgeSyncTrim={handleNudgeSyncTrim}
                  onResetSyncTrim={() => {
                    setSyncTrimSec(0);
                    renderInputsRef.current.syncTrimSec = 0;
                    if (!isPlayingRef.current) drawFrameAt(playheadRef.current, true);
                  }}
                  onJumpToLyricLine={handleJumpToLyricLine}
                  onSetLineAsExportStart={handleSetLineAsExportStart}
                  recommendations={clipRecommendations}
                  onApplyRecommendation={handleApplyRecommendation}
                  audioSourceMode={audioSourceMode}
                  onAudioSourceModeChange={(mode) => {
                    if (mode === "preview_30s") {
                      switchToPreview30sMode();
                      return;
                    }
                    pausePlayback();
                    setAudioSourceMode(mode);
                    setExportProgress({ status: "idle", progress: 0, message: "" });
                    if (mode === "video_audio") {
                      setExportStartSec(0);
                      playheadRef.current = 0;
                      setCurrentTimeSec(0);
                    }
                  }}
                  hasYouTubeFull={ytCandidates.length > 0}
                  hasPreviewAudio={Boolean(previewAudioProxyUrl)}
                  hasVideoAudio={Boolean(background.videoUrl)}
                  uploadedAudioName={uploadedAudioName}
                  uploadedAudioDuration={uploadedAudioDuration}
                  onUploadAudioFile={handleUploadAudioFile}
                  onClearUploadedAudio={handleClearUploadedAudio}
                  isPlaying={isPlaying}
                  currentPlayTimeSec={currentTimeSec}
                  previewLyricStartSec={previewLyricStartSec}
                  manualSyncArmed={manualSyncArmed}
                  onToggleManualSyncArmed={() => setManualSyncArmed((prev) => !prev)}
                />
              ) : null}

              {activeTab === "background" ? (
                <BackgroundTab
                  background={background}
                  onBackgroundChange={setBackground}
                  aspectRatio={aspectRatio}
                  onAspectRatioChange={setAspectRatio}
                  onUploadImage={handleUploadImage}
                  onUploadVideo={handleUploadVideo}
                  onDropMediaFile={handleDropMediaFile}
                  onClearVideo={handleClearVideo}
                  onClearImage={handleClearImage}
                  videoFileName={videoFileName}
                  imageFileName={imageFileName}
                />
              ) : null}

              {activeTab === "typography" ? (
                <TypographyTab
                  typography={typography}
                  onTypographyChange={setTypography}
                  backgroundMode={background.mode}
                  detectedTextColor={contrastReadout.textColor}
                  detectedIsLightBg={contrastReadout.isLightBg}
                />
              ) : null}
            </div>
          </div>

          {/* Right Panel: Sticky Live Preview Stage (unpinned on mobile only when the YouTube Full mini dock is open so controls stay roomy) */}
          <div
            className={`order-1 -mx-4 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-2.5 pt-2 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:order-2 lg:sticky lg:top-20 lg:mx-0 lg:border-b-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none ${
              audioSourceMode === "youtube_full" && activeYtCandidate?.videoId
                ? ""
                : "sticky top-14 z-20"
            }`}
          >
            <PreviewStage
              canvasRef={canvasRef}
              canvasWidth={previewDimensions.width}
              canvasHeight={previewDimensions.height}
              boxScale={typography.boxScale}
              onBoxScaleChange={(scale) =>
                setTypography((prev) => ({ ...prev, boxScale: scale }))
              }
              showSquareGuide={showSquareGuide}
              onToggleSquareGuide={() => setShowSquareGuide((prev) => !prev)}
              onDropMediaFile={handleDropMediaFile}
              isPlaying={isPlaying}
              isBuffering={isBuffering}
              onTogglePlay={handleTogglePlay}
              currentTimeSec={currentTimeSec}
              fullDurationSec={fullDurationSec}
              exportStartSec={exportStartSec}
              exportDurationSec={exportDurationSec}
              loopExportOnly={loopExportOnly}
              onToggleLoopExportOnly={() => setLoopExportOnly((prev) => !prev)}
              onSeek={handleSeek}
              isMuted={isMuted}
              onToggleMute={() => setIsMuted((prev) => !prev)}
              audioSourceMode={audioSourceMode}
              hasPreviewAudio={Boolean(previewAudioProxyUrl)}
              ytMountRef={ytMountRef}
              hasYouTubeTrack={Boolean(activeYtCandidate?.videoId)}
              youtubeTitle={activeYtCandidate?.title ?? null}
              exportProgress={exportProgress}
              onCancelExport={
                isRecordingTabAudio
                  ? () => {
                      abortTabAudioRef.current = true;
                    }
                  : undefined
              }
              autoSyncState={autoSyncState}
              onRunAutoSync={() => void runAutoSync30s(undefined, undefined, true)}
              onSwitchToPreview30s={switchToPreview30sMode}
            />
          </div>
        </div>
      </main>

      <TabAudioExportModal
        open={tabAudioModalOpen}
        onClose={() => setTabAudioModalOpen(false)}
        trackTitle={selectedTrack?.title ?? "Lagu pilihan"}
        trackArtist={selectedTrack?.artist ?? "Symphonia"}
        exportStartSec={exportStartSec}
        exportDurationSec={exportDurationSec}
        supportsTabAudio={supportsTabAudio}
        hasPreviewAudio={Boolean(previewAudioProxyUrl)}
        onConfirmRecordTabAudio={() => void handleRecordTabAudioExport()}
        onSwitchToPreview30s={() => {
          setTabAudioModalOpen(false);
          switchToPreview30sMode();
        }}
        onExportSilent={() => {
          setTabAudioModalOpen(false);
          void runDirectExportMp4();
        }}
      />
    </div>
  );
}
