import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type {
  AspectRatioMode,
  AudioSourceMode,
  BackgroundConfig,
  ExportProgress,
  LyricLine,
  TypographyConfig,
} from "@/types/symphonia";
import { getCanvasDimensions, renderSymphoniaFrame } from "@/lib/canvas-renderer";
import { DynamicContrastTracker } from "@/lib/contrast";

export interface ExportMp4Options {
  aspectRatio: AspectRatioMode;
  background: BackgroundConfig;
  typography: TypographyConfig;
  lines: LyricLine[];
  exportStartSec: number;
  exportDurationSec: number;
  /** Track lyric timestamp corresponding to t=0 of the exported clip (equals exportStartSec for full songs, or previewLyricStartSec + exportStartSec for preview_30s) */
  lyricStartSec: number;
  syncTrimSec: number;
  audioSourceMode: AudioSourceMode;
  previewAudioUrl: string | null;
  uploadedAudioUrl: string | null;
  videoElement: HTMLVideoElement | null;
  imageElement: HTMLImageElement | null;
  fileName: string;
  onProgress: (progress: ExportProgress) => void;
}

export interface ExportTabAudioOptions {
  aspectRatio: AspectRatioMode;
  background: BackgroundConfig;
  typography: TypographyConfig;
  lines: LyricLine[];
  exportStartSec: number;
  exportDurationSec: number;
  syncTrimSec: number;
  videoElement: HTMLVideoElement | null;
  imageElement: HTMLImageElement | null;
  fileName: string;
  /** Starts playing the song (YouTube / local) from exportStartSec */
  startMediaAtExportStart: () => Promise<void>;
  /** Stops media playback once recording completes */
  stopMedia: () => void;
  /** Reads current synced song time in seconds */
  getLiveSongTimeSec: () => number;
  onProgress: (progress: ExportProgress) => void;
}

async function seekVideoTo(video: HTMLVideoElement, targetTime: number): Promise<void> {
  const clamped = Math.max(0, Math.min(Math.max(0, video.duration - 0.03), targetTime));
  if (Math.abs(video.currentTime - clamped) < 0.008) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done, { once: true });
    setTimeout(done, 180);
    video.currentTime = clamped;
  });
}

async function fetchAndDecodeAudioBuffer(
  url: string,
  trimStartSec: number,
  durationSec: number,
): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    const audioCtx = new AudioContext({ sampleRate: 48000 });
    try {
      const decoded = await audioCtx.decodeAudioData(arrayBuffer);
      const sampleRate = decoded.sampleRate;
      const channels = Math.min(2, decoded.numberOfChannels);
      const startSample = Math.min(decoded.length, Math.max(0, Math.floor(trimStartSec * sampleRate)));
      const targetFrames = Math.min(
        decoded.length - startSample,
        Math.max(1, Math.floor(durationSec * sampleRate)),
      );
      if (targetFrames <= 0) return null;

      const trimmed = audioCtx.createBuffer(channels, targetFrames, sampleRate);
      for (let ch = 0; ch < channels; ch++) {
        const src = decoded.getChannelData(ch);
        trimmed.copyToChannel(src.subarray(startSample, startSample + targetFrames), ch);
      }
      return trimmed;
    } finally {
      await audioCtx.close();
    }
  } catch {
    return null;
  }
}

async function findSupportedVideoConfig(
  width: number,
  height: number,
  fps: number,
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;

  const candidates = ["avc1.640028", "avc1.4d0028", "avc1.42001f", "avc1.42E01E"];
  for (const codec of candidates) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: 5_000_000,
      framerate: fps,
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) return config;
    } catch {
      // Try next profile
    }
  }
  return null;
}

function downloadBlob(blob: Blob, fileName: string, ext: string): string {
  const safeBase =
    fileName
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "symphonia-lyric";
  const finalName = `${safeBase}.${ext}`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return finalName;
}

async function exportWithWebCodecs(
  options: ExportMp4Options,
): Promise<{ blob: Blob; includedAudio: boolean }> {
  const {
    aspectRatio,
    background,
    typography,
    lines,
    exportStartSec,
    exportDurationSec,
    lyricStartSec,
    syncTrimSec,
    audioSourceMode,
    previewAudioUrl,
    uploadedAudioUrl,
    videoElement,
    imageElement,
    onProgress,
  } = options;

  const fps = 30;
  const duration = Math.min(30, Math.max(1, exportDurationSec));
  const totalFrames = Math.round(duration * fps);

  const { width, height } = getCanvasDimensions(
    aspectRatio,
    background.videoWidth,
    background.videoHeight,
    "export",
  );

  const videoConfig = await findSupportedVideoConfig(width, height, fps);
  if (!videoConfig) {
    throw new Error("WEBCODECS_UNSUPPORTED");
  }

  onProgress({ status: "preparing", progress: 4, message: "Menyiapkan audio & encoder MP4..." });

  let audioBuffer: AudioBuffer | null = null;
  if (audioSourceMode === "upload_audio" && uploadedAudioUrl) {
    audioBuffer = await fetchAndDecodeAudioBuffer(uploadedAudioUrl, exportStartSec, duration);
  } else if (audioSourceMode === "video_audio" && background.videoUrl) {
    audioBuffer = await fetchAndDecodeAudioBuffer(
      background.videoUrl,
      background.videoTrimStart,
      duration,
    );
  } else if (audioSourceMode === "preview_30s" && previewAudioUrl) {
    // WYSIWYG: exact same 30s audio stream & start offset as preview
    audioBuffer = await fetchAndDecodeAudioBuffer(previewAudioUrl, exportStartSec, duration);
  }

  let canEncodeAudio = false;
  if (audioBuffer && typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined") {
    try {
      const audioSupport = await AudioEncoder.isConfigSupported({
        codec: "mp4a.40.2",
        sampleRate: audioBuffer.sampleRate,
        numberOfChannels: audioBuffer.numberOfChannels,
        bitrate: 128_000,
      });
      canEncodeAudio = Boolean(audioSupport.supported);
    } catch {
      canEncodeAudio = false;
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width,
      height,
    },
    audio:
      canEncodeAudio && audioBuffer
        ? {
            codec: "aac",
            numberOfChannels: audioBuffer.numberOfChannels,
            sampleRate: audioBuffer.sampleRate,
          }
        : undefined,
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });
  videoEncoder.configure(videoConfig);

  let audioEncoder: AudioEncoder | null = null;
  if (canEncodeAudio && audioBuffer) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: "mp4a.40.2",
      sampleRate: audioBuffer.sampleRate,
      numberOfChannels: audioBuffer.numberOfChannels,
      bitrate: 128_000,
    });
  }

  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = width;
  renderCanvas.height = height;
  const ctx = renderCanvas.getContext("2d");
  if (!ctx) throw new Error("Gagal menginisialisasi Canvas 2D.");

  const samplerCanvas = document.createElement("canvas");
  const contrastTracker = new DynamicContrastTracker();

  let exportVideo: HTMLVideoElement | null = null;
  if (background.mode === "video" && background.videoUrl) {
    exportVideo = document.createElement("video");
    exportVideo.src = background.videoUrl;
    exportVideo.muted = true;
    exportVideo.playsInline = true;
    exportVideo.preload = "auto";
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      exportVideo!.addEventListener("loadeddata", done, { once: true });
      setTimeout(done, 2500);
    });
  } else if (background.mode === "video" && videoElement) {
    exportVideo = videoElement;
  }

  const videoTrimLen = Math.max(0.5, background.videoTrimEnd - background.videoTrimStart);

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (encodeError) throw encodeError;

    const timeSec = frameIdx / fps;

    if (exportVideo && background.mode === "video") {
      const loopedOffset = timeSec % videoTrimLen;
      await seekVideoTo(exportVideo, background.videoTrimStart + loopedOffset);
    }

    renderSymphoniaFrame({
      ctx,
      canvas: renderCanvas,
      samplerCanvas,
      contrastTracker,
      background,
      typography,
      lines,
      trackTimeSec: lyricStartSec + syncTrimSec + timeSec,
      videoElement: exportVideo,
      imageElement,
      instantContrast: frameIdx === 0,
    });

    const timestampUs = Math.round(timeSec * 1_000_000);
    const frame = new VideoFrame(renderCanvas, {
      timestamp: timestampUs,
      duration: Math.round(1_000_000 / fps),
    });

    const keyFrame = frameIdx % (fps * 2) === 0;
    videoEncoder.encode(frame, { keyFrame });
    frame.close();

    if (videoEncoder.encodeQueueSize > 8) {
      await videoEncoder.flush();
    }

    if (frameIdx % 4 === 0 || frameIdx === totalFrames - 1) {
      const pct = Math.round(8 + (frameIdx / totalFrames) * 78);
      onProgress({
        status: "encoding",
        progress: pct,
        message: `Merender frame ${frameIdx + 1} / ${totalFrames}...`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  if (audioEncoder && audioBuffer) {
    onProgress({ status: "muxing", progress: 88, message: "Menyinkronkan track audio..." });
    const sampleRate = audioBuffer.sampleRate;
    const channels = audioBuffer.numberOfChannels;
    const totalSamples = audioBuffer.length;
    const chunkSize = 1024;

    for (let offset = 0; offset < totalSamples; offset += chunkSize) {
      const frameCount = Math.min(chunkSize, totalSamples - offset);
      const planar = new Float32Array(frameCount * channels);
      for (let ch = 0; ch < channels; ch++) {
        const chData = audioBuffer.getChannelData(ch);
        planar.set(chData.subarray(offset, offset + frameCount), ch * frameCount);
      }

      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: frameCount,
        numberOfChannels: channels,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar,
      });

      audioEncoder.encode(audioData);
      audioData.close();
    }

    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress({ status: "muxing", progress: 95, message: "Menyelesaikan file MP4..." });
  await videoEncoder.flush();
  videoEncoder.close();

  muxer.finalize();
  if (encodeError) throw encodeError;

  return {
    blob: new Blob([target.buffer], { type: "video/mp4" }),
    includedAudio: Boolean(audioEncoder && audioBuffer),
  };
}

/**
 * Real-time MP4/WebM export that captures live tab audio (including full YouTube song audio!)
 * via the browser's native getDisplayMedia("Also share tab audio") dialog.
 * Guarantees 100% synced audio + 1:1 lyric video in the downloaded file!
 */
export async function exportSymphoniaWithTabAudio(options: ExportTabAudioOptions): Promise<void> {
  const {
    aspectRatio,
    background,
    typography,
    lines,
    exportStartSec,
    exportDurationSec,
    syncTrimSec,
    videoElement,
    imageElement,
    fileName,
    startMediaAtExportStart,
    stopMedia,
    getLiveSongTimeSec,
    onProgress,
  } = options;

  const duration = Math.min(30, Math.max(1, exportDurationSec));
  let displayStream: MediaStream | null = null;
  let exportVideo: HTMLVideoElement | null = null;

  try {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error(
        "Browser ini belum mendukung rekam audio tab. Gunakan Chrome/Edge desktop atau unggah file MP3.",
      );
    }

    onProgress({
      status: "preparing",
      progress: 3,
      message: 'Pilih tab ini di popup browser dan pastikan "Share tab audio" aktif...',
    });

    // Request current tab audio (browser shows native one-click confirmation)
    const displayOptions: DisplayMediaStreamOptions & {
      preferCurrentTab?: boolean;
      selfBrowserSurface?: string;
    } = {
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      } as MediaTrackConstraints,
      preferCurrentTab: true,
      selfBrowserSurface: "include",
    };

    displayStream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
    const audioTracks = displayStream.getAudioTracks();
    if (audioTracks.length === 0) {
      throw new Error(
        'Audio tab tidak ikut dibagikan. Ulangi dan pastikan centang "Share tab audio" aktif di popup.',
      );
    }

    const { width, height } = getCanvasDimensions(
      aspectRatio,
      background.videoWidth,
      background.videoHeight,
      "export",
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D tidak tersedia.");

    const samplerCanvas = document.createElement("canvas");
    const contrastTracker = new DynamicContrastTracker();

    // Prepare dedicated background video element for smooth real-time playback if needed
    if (background.mode === "video" && background.videoUrl) {
      exportVideo = document.createElement("video");
      exportVideo.src = background.videoUrl;
      exportVideo.muted = true;
      exportVideo.playsInline = true;
      exportVideo.preload = "auto";
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        exportVideo!.addEventListener("loadeddata", done, { once: true });
        setTimeout(done, 2000);
      });
      exportVideo.currentTime = background.videoTrimStart;
    } else if (background.mode === "video" && videoElement) {
      exportVideo = videoElement;
    }

    // Build combined stream: HD Canvas Video + Live Tab Audio
    const canvasStream = canvas.captureStream(30);
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    const mimeCandidates = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4;codecs=avc1,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    const mimeType =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "video/webm";
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";

    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
      audioBitsPerSecond: 192_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const stoppedPromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    onProgress({
      status: "preparing",
      progress: 8,
      message: "Memulai lagu & merekam audio secara real-time...",
    });

    // Start the YouTube / media song right at exportStartSec and wait until it's actually playing
    await startMediaAtExportStart();

    if (exportVideo && background.mode === "video") {
      exportVideo.currentTime = background.videoTrimStart;
      exportVideo.play().catch(() => {});
    }

    // Draw initial frame before starting recorder so frame 0 isn't blank
    renderSymphoniaFrame({
      ctx,
      canvas,
      samplerCanvas,
      contrastTracker,
      background,
      typography,
      lines,
      trackTimeSec: exportStartSec + syncTrimSec,
      videoElement: exportVideo,
      imageElement,
      instantContrast: true,
    });

    recorder.start(250);
    const startWall = performance.now();
    const videoTrimEnd = background.videoTrimEnd;
    const videoTrimStart = background.videoTrimStart;

    await new Promise<void>((resolve) => {
      const tick = () => {
        const elapsed = (performance.now() - startWall) / 1000;

        if (elapsed >= duration || recorder.state !== "recording") {
          if (recorder.state === "recording") recorder.stop();
          resolve();
          return;
        }

        if (
          exportVideo &&
          background.mode === "video" &&
          videoTrimEnd > videoTrimStart &&
          exportVideo.currentTime >= videoTrimEnd - 0.05
        ) {
          exportVideo.currentTime = videoTrimStart;
        }

        const liveSongTime = getLiveSongTimeSec();
        renderSymphoniaFrame({
          ctx,
          canvas,
          samplerCanvas,
          contrastTracker,
          background,
          typography,
          lines,
          trackTimeSec: liveSongTime + syncTrimSec,
          videoElement: exportVideo,
          imageElement,
          instantContrast: false,
        });

        const pct = Math.min(96, Math.round(10 + (elapsed / duration) * 86));
        onProgress({
          status: "encoding",
          progress: pct,
          message: `Merekam video + audio (${elapsed.toFixed(1)}d / ${duration}d)...`,
        });

        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    onProgress({ status: "muxing", progress: 98, message: "Menyimpan file video..." });
    const blob = await stoppedPromise;
    const finalName = downloadBlob(blob, fileName, ext);

    onProgress({
      status: "done",
      progress: 100,
      message: `Selesai! ${finalName} (${duration}d) lengkap dengan audio lagu berhasil diunduh.`,
    });
  } catch (err) {
    onProgress({
      status: "error",
      progress: 0,
      message:
        err instanceof Error && err.name === "NotAllowedError"
          ? "Izin rekam audio tab dibatalkan."
          : err instanceof Error
            ? err.message
            : "Gagal merekam video dengan audio.",
    });
  } finally {
    stopMedia();
    if (exportVideo && exportVideo !== videoElement) {
      exportVideo.pause();
      exportVideo.src = "";
    }
    if (displayStream) {
      displayStream.getTracks().forEach((t) => t.stop());
    }
  }
}

async function exportWithMediaRecorderFallback(
  options: ExportMp4Options,
): Promise<{ blob: Blob; ext: string; includedAudio: boolean }> {
  const {
    aspectRatio,
    background,
    typography,
    lines,
    exportStartSec,
    exportDurationSec,
    lyricStartSec,
    syncTrimSec,
    audioSourceMode,
    previewAudioUrl,
    uploadedAudioUrl,
    videoElement,
    imageElement,
    onProgress,
  } = options;

  const duration = Math.min(30, Math.max(1, exportDurationSec));
  const { width, height } = getCanvasDimensions(
    aspectRatio,
    background.videoWidth,
    background.videoHeight,
    "preview",
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia.");

  const samplerCanvas = document.createElement("canvas");
  const contrastTracker = new DynamicContrastTracker();

  // Decode audio & route via WebAudio MediaStreamAudioDestinationNode so fallback ALSO carries real audio on mobile!
  let audioBuffer: AudioBuffer | null = null;
  if (audioSourceMode === "upload_audio" && uploadedAudioUrl) {
    audioBuffer = await fetchAndDecodeAudioBuffer(uploadedAudioUrl, exportStartSec, duration);
  } else if (audioSourceMode === "video_audio" && background.videoUrl) {
    audioBuffer = await fetchAndDecodeAudioBuffer(
      background.videoUrl,
      background.videoTrimStart,
      duration,
    );
  } else if (audioSourceMode === "preview_30s" && previewAudioUrl) {
    audioBuffer = await fetchAndDecodeAudioBuffer(previewAudioUrl, exportStartSec, duration);
  }

  const canvasStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  let fallbackAudioCtx: AudioContext | null = null;
  let audioSourceNode: AudioBufferSourceNode | null = null;

  if (audioBuffer) {
    try {
      fallbackAudioCtx = new AudioContext();
      const dest = fallbackAudioCtx.createMediaStreamDestination();
      audioSourceNode = fallbackAudioCtx.createBufferSource();
      audioSourceNode.buffer = audioBuffer;
      audioSourceNode.connect(dest);
      tracks.push(...dest.stream.getAudioTracks());
    } catch {
      fallbackAudioCtx = null;
      audioSourceNode = null;
    }
  }

  const combinedStream = new MediaStream(tracks);
  const mimeCandidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "video/webm";
  const ext = mimeType.includes("mp4") ? "mp4" : "webm";

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_000_000,
    audioBitsPerSecond: 128_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(250);
  audioSourceNode?.start(0);
  const startWall = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - startWall) / 1000;
      if (elapsed >= duration) {
        recorder.stop();
        resolve();
        return;
      }

      renderSymphoniaFrame({
        ctx,
        canvas,
        samplerCanvas,
        contrastTracker,
        background,
        typography,
        lines,
        trackTimeSec: lyricStartSec + syncTrimSec + elapsed,
        videoElement,
        imageElement,
        instantContrast: elapsed < 0.05,
      });

      onProgress({
        status: "encoding",
        progress: Math.round((elapsed / duration) * 95),
        message: `Merekam video (${elapsed.toFixed(1)}d / ${duration.toFixed(1)}d)...`,
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  try {
    audioSourceNode?.stop();
    await fallbackAudioCtx?.close();
  } catch {
    // Ignore cleanup errors
  }

  const blob = await stopped;
  return { blob, ext, includedAudio: Boolean(audioSourceNode) };
}

export async function exportSymphoniaVideo(options: ExportMp4Options): Promise<void> {
  try {
    let blob: Blob;
    let ext = "mp4";
    let includedAudio = false;

    try {
      const res = await exportWithWebCodecs(options);
      blob = res.blob;
      includedAudio = res.includedAudio;
    } catch (err) {
      if (err instanceof Error && err.message === "WEBCODECS_UNSUPPORTED") {
        const fallback = await exportWithMediaRecorderFallback(options);
        blob = fallback.blob;
        ext = fallback.ext;
        includedAudio = fallback.includedAudio;
      } else {
        throw err;
      }
    }

    const finalName = downloadBlob(blob, options.fileName, ext);

    options.onProgress({
      status: "done",
      progress: 100,
      message: includedAudio
        ? `Selesai! ${finalName} (${options.exportDurationSec}d) lengkap dengan audio berhasil diunduh.`
        : `Selesai! ${finalName} (${options.exportDurationSec}d) tanpa audio berhasil diunduh.`,
    });
  } catch (err) {
    options.onProgress({
      status: "error",
      progress: 0,
      message: err instanceof Error ? err.message : "Gagal mengekspor video.",
    });
  }
}
