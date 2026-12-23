"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { recommendClipHighlights, type ClipRecommendation } from "@/lib/highlights";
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
  const [lyricsSynced, setLyricsSynced] = useState(true);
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

  // Detect desktop tab-audio support (mobile Chrome/Safari do not support getDisplayMedia)
  const [supportsTabAudioCapture, setSupportsTabAudioCapture] = useState(false);

  useEffect(() => {
    const isMobileUa = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const hasDisplayMedia = Boolean(navigator.mediaDevices?.getDisplayMedia);
    setSupportsTabAudioCapture(!isMobileUa && hasDisplayMedia);
  }, []);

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

  const playheadRef = useRef(3.4);
  const isPlayingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastFrameWallRef = useRef<number>(0);
  const lastUiSyncWallRef = useRef<number>(0);
  const lastContrastWallRef = useRef<number>(0);

  const activeYtCandidate = ytCandidates[ytCandidateIdx] ?? null;

  const previewAudioProxyUrl = useMemo(() => {
    if (!selectedTrack?.previewUrl) return null;
    return `/api/audio-proxy?url=${encodeURIComponent(selectedTrack.previewUrl)}`;
  }, [selectedTrack?.previewUrl]);

  const activeLocalAudioUrl = useMemo(() => {
    if (audioSourceMode === "preview_30s") return previewAudioProxyUrl;
    if (audioSourceMode === "upload_audio") return uploadedAudioUrl;
    return null;
  }, [audioSourceMode, previewAudioProxyUrl, uploadedAudioUrl]);

  const clipRecommendations = useMemo(
    () => recommendClipHighlights(lines, selectedTrack?.title),
    [lines, selectedTrack?.title],
  );

  // Compute timeline duration: 30s in preview_30s mode, full song duration otherwise
  const fullDurationSec = useMemo(() => {
    if (audioSourceMode === "preview_30s") {
      return 30;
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
    const lyricBase = inputs.audioSourceMode === "preview_30s" ? inputs.previewLyricStartSec : 0;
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
        height: 200,
        videoId,
        playerVars: {
          playsinline: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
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
              e.target.seekTo(playheadRef.current, true);
              e.target.playVideo();
            }
          },
          onStateChange: (e) => {
            // 1 = PLAYING, 3 = BUFFERING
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
            }
          },
          onError: () => {
            setIsBuffering(false);
            // Automatically fall back to next candidate if embed is restricted (error 101/150)
            setYtCandidateIdx((prev) => {
              return prev + 1;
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

    // 1. YouTube Full-Song Player
    if (ytPlayerRef.current && ytReadyRef.current) {
      if (inputs.audioSourceMode === "youtube_full" && activeYtCandidate?.videoId) {
        if (inputs.isMuted) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
        ytClockRef.current.reset(songTimeSec);
        ytPlayerRef.current.seekTo(songTimeSec, true);
        if (shouldPlay) {
          ytPlayerRef.current.playVideo();
        } else {
          ytPlayerRef.current.pauseVideo();
        }
      } else {
        ytPlayerRef.current.pauseVideo();
      }
    }

    // 2. Local Audio (Preview 30s OR Uploaded Full MP3)
    const audio = audioElRef.current;
    const usesLocalAudio =
      (inputs.audioSourceMode === "upload_audio" || inputs.audioSourceMode === "preview_30s") &&
      Boolean(activeLocalAudioUrl);
    if (audio && usesLocalAudio) {
      audio.muted = inputs.isMuted;
      const target = Math.max(0, songTimeSec);
      const applySeekAndPlay = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = Math.min(Math.max(0, audio.duration - 0.05), target);
        } else {
          audio.currentTime = target;
        }
        if (shouldPlay && isPlayingRef.current) {
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
      };
      if (audio.readyState >= 1) {
        applySeekAndPlay();
      } else {
        const onReady = () => {
          audio.removeEventListener("loadedmetadata", onReady);
          applySeekAndPlay();
        };
        audio.addEventListener("loadedmetadata", onReady, { once: true });
        if (shouldPlay) audio.play().catch(() => {});
      }
    } else if (audio) {
      audio.pause();
    }

    // 3. Uploaded Background Video
    const video = videoElRef.current;
    if (video && inputs.background.mode === "video" && inputs.background.videoUrl) {
      const trimLen = Math.max(
        0.5,
        inputs.background.videoTrimEnd - inputs.background.videoTrimStart,
      );
      const offsetInClip = Math.max(0, songTimeSec - inputs.exportStartSec);
      const targetVideoTime = inputs.background.videoTrimStart + (offsetInClip % trimLen);
      video.muted = inputs.isMuted || inputs.audioSourceMode !== "video_audio";
      if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = Math.min(Math.max(0, video.duration - 0.05), targetVideoTime);
      }
      if (shouldPlay) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    } else if (video) {
      video.pause();
    }
  }, [activeLocalAudioUrl, activeYtCandidate?.videoId]);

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

    isPlayingRef.current = true;
    setIsPlaying(true);
    lastFrameWallRef.current = performance.now();
    syncMediaToSongTime(playheadRef.current, true);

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
          // Track ended — loop cleanly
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
          nextTime = cur.exportStartSec + Math.max(0, video.currentTime - cur.background.videoTrimStart);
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
        // Silent playback
        nextTime = playheadRef.current + dt;
        if (nextTime >= maxT) {
          nextTime = minT;
          syncMediaToSongTime(minT, true);
        }
      }

      // Loop background video inside its trim bounds if audio is master clock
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

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      pausePlayback();
    } else {
      startPlayback();
    }
  }, [pausePlayback, startPlayback]);

  const handleRestart = useCallback(() => {
    const startPoint = renderInputsRef.current.loopExportOnly
      ? renderInputsRef.current.exportStartSec
      : 0;
    playheadRef.current = startPoint;
    setCurrentTimeSec(startPoint);
    syncMediaToSongTime(startPoint, isPlayingRef.current);
    drawFrameAt(startPoint, true);
  }, [drawFrameAt, syncMediaToSongTime]);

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

  // Clicking a lyric line:
  // - In Preview 30d mode: 1-tap live sync (locks this line to the exact current audio second so preview === MP4!)
  // - In Full song mode: jumps audio & canvas straight to that exact timestamp!
  const handleJumpToLyricLine = useCallback(
    (line: LyricLine) => {
      const inputs = renderInputsRef.current;
      if (inputs.audioSourceMode === "preview_30s") {
        if (isPlayingRef.current) {
          const syncedStart = Math.max(
            0,
            Number((line.startSec - playheadRef.current - inputs.syncTrimSec).toFixed(2)),
          );
          setPreviewLyricStartSec(syncedStart);
          renderInputsRef.current.previewLyricStartSec = syncedStart;
          drawFrameAt(playheadRef.current, true);
        } else {
          const nextStart = Number(line.startSec.toFixed(2));
          setPreviewLyricStartSec(nextStart);
          renderInputsRef.current.previewLyricStartSec = nextStart;
          playheadRef.current = 0;
          setCurrentTimeSec(0);
          drawFrameAt(0, true);
        }
        return;
      }

      const targetSongTime = Math.max(0, Number((line.startSec - inputs.syncTrimSec).toFixed(2)));
      playheadRef.current = targetSongTime;
      setCurrentTimeSec(targetSongTime);
      syncMediaToSongTime(targetSongTime, isPlayingRef.current);
      drawFrameAt(targetSongTime, true);
    },
    [drawFrameAt, syncMediaToSongTime],
  );

  const handleSetLineAsExportStart = useCallback((line: LyricLine) => {
    setExportStartSec(Number(Math.max(0, line.startSec).toFixed(1)));
  }, []);

  const handleApplyRecommendation = useCallback(
    (rec: ClipRecommendation) => {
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

  const handleSetExportStartHere = useCallback(() => {
    setExportStartSec(Number(Math.max(0, playheadRef.current).toFixed(1)));
  }, []);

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
  const loadTrackFullAssets = useCallback(async (track: TrackCandidate) => {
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

    // 1. Apply synced lyrics
    if (lyricsRes.status === "fulfilled" && lyricsRes.value?.found && lyricsRes.value.lines.length > 0) {
      const fetchedLines = lyricsRes.value.lines;
      setLines(fetchedLines);
      setLyricsSynced(lyricsRes.value.synced);
      const recs = recommendClipHighlights(fetchedLines, track.title);
      const recommendedStart = recs.length > 0 ? recs[0].startSec : Number(fetchedLines[0].startSec.toFixed(1));
      const recommendedDur = recs.length > 0 ? recs[0].durationSec : 25;

      setPreviewLyricStartSec(recommendedStart);

      // On mobile browsers where YouTube tab-audio capture isn't supported, prefer WYSIWYG Preview 30d when available
      const useMobilePreview = !supportsTabAudioCapture && Boolean(track.previewUrl);
      if (useMobilePreview) {
        setExportStartSec(0);
        setExportDurationSec(Math.min(30, recommendedDur));
      } else {
        setExportStartSec(recommendedStart);
        setExportDurationSec(recommendedDur);
      }
      playheadRef.current = 0;
      setCurrentTimeSec(0);
    } else {
      setLyricsSynced(false);
      setLyricsNotice(
        "Lirik tidak ditemukan di database. Klik Edit untuk tempel manual.",
      );
    }
    setIsLoadingLyrics(false);

    // 2. Apply audio mode (YouTube Full on desktop, WYSIWYG Preview 30d on mobile if available)
    if (ytRes.status === "fulfilled" && ytRes.value?.found && ytRes.value.candidates.length > 0) {
      setYtCandidates(ytRes.value.candidates);
      setYtCandidateIdx(0);
      setAudioSourceMode((prev) => {
        if (prev === "upload_audio" || prev === "video_audio") return prev;
        if (!supportsTabAudioCapture && track.previewUrl) return "preview_30s";
        return "youtube_full";
      });
    } else {
      setYtCandidates([]);
      setYtCandidateIdx(0);
      setAudioSourceMode((prev) => {
        if (prev === "upload_audio" || prev === "video_audio") return prev;
        return track.previewUrl ? "preview_30s" : "mute";
      });
    }
    setIsLoadingYouTube(false);
  }, [supportsTabAudioCapture]);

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

  const handleExportFast = useCallback(
    async (forceMute = false) => {
      pausePlayback();
      const baseName = selectedTrack
        ? `symphonia-${selectedTrack.artist}-${selectedTrack.title}`
        : "symphonia-lyric-video";

      const effectiveMode: AudioSourceMode = forceMute ? "mute" : audioSourceMode;
      const lyricStartSec =
        audioSourceMode === "preview_30s"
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
        audioSourceMode: effectiveMode,
        previewAudioUrl: effectiveMode === "preview_30s" ? previewAudioProxyUrl : null,
        uploadedAudioUrl,
        videoElement: videoElRef.current,
        imageElement: imageElRef.current,
        fileName: baseName,
        onProgress: setExportProgress,
      });
    },
    [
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
    ],
  );

  const handleExportMp4 = useCallback(async () => {
    // On desktop Chrome/Edge with YouTube full-song audio, record live synced tab audio.
    // On mobile browsers (where getDisplayMedia isn't supported), automatically export native MP4 + preview/local audio!
    if (
      audioSourceMode === "youtube_full" &&
      supportsTabAudioCapture &&
      ytPlayerRef.current &&
      ytReadyRef.current
    ) {
      pausePlayback();
      const baseName = selectedTrack
        ? `symphonia-${selectedTrack.artist}-${selectedTrack.title}`
        : "symphonia-lyric-video";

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
        startMediaAtExportStart: async () => {
          const player = ytPlayerRef.current;
          if (!player) return;
          player.unMute();
          player.setVolume(100);
          ytClockRef.current.reset(exportStartSec);
          player.seekTo(exportStartSec, true);
          player.playVideo();

          // Wait up to 4s for YouTube player to enter PLAYING state (1) so frame 0 matches audio start
          await new Promise<void>((resolve) => {
            const startedAt = performance.now();
            const poll = () => {
              if (player.getPlayerState() === 1 || performance.now() - startedAt > 4000) {
                ytClockRef.current.reset(player.getCurrentTime());
                resolve();
                return;
              }
              setTimeout(poll, 40);
            };
            poll();
          });
        },
        stopMedia: () => {
          try {
            ytPlayerRef.current?.pauseVideo();
          } catch {
            // Ignore
          }
        },
        getLiveSongTimeSec: () => {
          const player = ytPlayerRef.current;
          if (!player) return exportStartSec;
          return ytClockRef.current.sample(player, performance.now());
        },
        onProgress: setExportProgress,
      });
      return;
    }

    await handleExportFast(false);
  }, [
    aspectRatio,
    audioSourceMode,
    background,
    exportDurationSec,
    exportStartSec,
    handleExportFast,
    lines,
    pausePlayback,
    selectedTrack,
    supportsTabAudioCapture,
    syncTrimSec,
    typography,
  ]);

  const isExporting =
    exportProgress.status === "preparing" ||
    exportProgress.status === "encoding" ||
    exportProgress.status === "muxing";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-canvas)]">
      {/* Offscreen YouTube Full-Song Audio Player (kept tiny & pointer-events-none so browser permits playback) */}
      <div
        ref={ytMountRef}
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] top-0 h-[200px] w-[200px] opacity-0"
      />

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

      {/* Minimalist Studio Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <SymphoniaLogo />
            {selectedTrack ? (
              <div className="hidden items-center gap-1.5 border-l border-[var(--border-subtle)] pl-3.5 md:flex min-w-0">
                <span className="truncate text-sm font-medium text-[var(--ink-primary)]">
                  {selectedTrack.title}
                </span>
                <span className="truncate text-sm text-[var(--ink-muted)]">
                  — {selectedTrack.artist}
                </span>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportMp4}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-3.5 text-xs font-medium text-[var(--surface-panel)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span className="tabular-nums">{exportProgress.progress}%</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Unduh ({exportDurationSec}d)</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main
        id="studio-main"
        className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col px-4 py-5 sm:px-6"
      >
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
          {/* Left Panel: Editor Controls */}
          <div className="order-2 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] lg:order-1">
            <nav
              aria-label="Pengaturan studio Symphonia"
              className="grid grid-cols-3 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-1.5 gap-1"
              role="tablist"
            >
              {(
                [
                  { id: "lyrics" as const, label: "Lirik", icon: Music2 },
                  { id: "background" as const, label: "Latar", icon: ImageIcon },
                  { id: "typography" as const, label: "Teks", icon: Type },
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
                  lyricsSynced={lyricsSynced}
                  lyricsNotice={lyricsNotice}
                  lines={lines}
                  onLinesChange={setLines}
                  fullDurationSec={fullDurationSec}
                  exportStartSec={exportStartSec}
                  onExportStartChange={(sec) =>
                    setExportStartSec(Math.max(0, Math.min(fullDurationSec - 1, sec)))
                  }
                  exportDurationSec={exportDurationSec}
                  onExportDurationChange={(sec) =>
                    setExportDurationSec(Math.max(5, Math.min(30, sec)))
                  }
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
                    pausePlayback();
                    setAudioSourceMode(mode);
                    if (mode === "preview_30s") {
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

          {/* Right Panel: Sticky Live Preview Stage */}
          <div className="order-1 lg:sticky lg:top-20 lg:order-2">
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
              onRestart={handleRestart}
              currentTimeSec={currentTimeSec}
              fullDurationSec={fullDurationSec}
              exportStartSec={exportStartSec}
              exportDurationSec={exportDurationSec}
              loopExportOnly={loopExportOnly}
              onToggleLoopExportOnly={() => setLoopExportOnly((prev) => !prev)}
              onSetExportStartHere={handleSetExportStartHere}
              onSeek={handleSeek}
              isMuted={isMuted}
              onToggleMute={() => setIsMuted((prev) => !prev)}
              detectedTextColor={contrastReadout.textColor}
              detectedIsLightBg={contrastReadout.isLightBg}
              autoContrastEnabled={typography.autoContrast}
              audioSourceMode={audioSourceMode}
              hasUploadedVideo={Boolean(background.videoUrl)}
              hasPreviewAudio={Boolean(previewAudioProxyUrl)}
              supportsTabAudioCapture={supportsTabAudioCapture}
              exportProgress={exportProgress}
              onExportMp4={handleExportMp4}
              onExportFastSilent={() => {
                void handleExportFast(true);
              }}
              onSwitchToPreview30s={() => {
                pausePlayback();
                setAudioSourceMode("preview_30s");
                setExportStartSec(0);
                playheadRef.current = 0;
                setCurrentTimeSec(0);
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
