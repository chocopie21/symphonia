"use client";

import { useRef, useState, type DragEvent, type PointerEvent, type RefObject } from "react";
import {
  Download,
  Grid2x2,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AudioSourceMode, ExportProgress } from "@/types/symphonia";
import { formatClock } from "@/lib/lyrics";

interface PreviewStageProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  boxScale: number;
  onBoxScaleChange: (scale: number) => void;
  showSquareGuide: boolean;
  onToggleSquareGuide: () => void;
  onDropMediaFile: (file: File) => void;
  isPlaying: boolean;
  isBuffering: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  currentTimeSec: number;
  fullDurationSec: number;
  exportStartSec: number;
  exportDurationSec: number;
  loopExportOnly: boolean;
  onToggleLoopExportOnly: () => void;
  onSetExportStartHere: () => void;
  onSeek: (sec: number) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  detectedTextColor: string;
  detectedIsLightBg: boolean;
  autoContrastEnabled: boolean;
  audioSourceMode: AudioSourceMode;
  hasUploadedVideo: boolean;
  hasPreviewAudio: boolean;
  supportsTabAudioCapture: boolean;
  exportProgress: ExportProgress;
  onExportMp4: () => void;
  onExportFastSilent: () => void;
  onSwitchToPreview30s: () => void;
}

export function PreviewStage({
  canvasRef,
  canvasWidth,
  canvasHeight,
  boxScale,
  onBoxScaleChange,
  showSquareGuide,
  onToggleSquareGuide,
  onDropMediaFile,
  isPlaying,
  isBuffering,
  onTogglePlay,
  onRestart,
  currentTimeSec,
  fullDurationSec,
  exportStartSec,
  exportDurationSec,
  loopExportOnly,
  onToggleLoopExportOnly,
  onSetExportStartHere,
  onSeek,
  isMuted,
  onToggleMute,
  detectedTextColor,
  detectedIsLightBg,
  autoContrastEnabled,
  audioSourceMode,
  hasUploadedVideo,
  hasPreviewAudio,
  supportsTabAudioCapture,
  exportProgress,
  onExportMp4,
  onExportFastSilent,
  onSwitchToPreview30s,
}: PreviewStageProps) {
  const [isDragOverStage, setIsDragOverStage] = useState(false);
  const [isResizingBox, setIsResizingBox] = useState(false);
  const frameWrapperRef = useRef<HTMLDivElement | null>(null);
  const dragCounterRef = useRef(0);

  const isExporting =
    exportProgress.status === "preparing" ||
    exportProgress.status === "encoding" ||
    exportProgress.status === "muxing";

  const aspectRatioCss = `${canvasWidth} / ${canvasHeight}`;
  const isPortrait = canvasHeight > canvasWidth;
  const guideWidthPct =
    canvasWidth <= canvasHeight
      ? boxScale * 100
      : (canvasHeight / canvasWidth) * boxScale * 100;
  const guideHeightPct =
    canvasHeight <= canvasWidth
      ? boxScale * 100
      : (canvasWidth / canvasHeight) * boxScale * 100;

  const safeFullDur = Math.max(1, fullDurationSec);
  const exportEndSec = Math.min(safeFullDur, exportStartSec + exportDurationSec);
  const windowLeftPct = Math.min(100, Math.max(0, (exportStartSec / safeFullDur) * 100));
  const windowWidthPct = Math.min(
    100 - windowLeftPct,
    Math.max(2, ((exportEndSec - exportStartSec) / safeFullDur) * 100),
  );

  // Drag & Drop media directly onto the Preview Stage
  const handleStageDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (e.dataTransfer.types.includes("Files")) {
      setIsDragOverStage(true);
    }
  };

  const handleStageDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleStageDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragOverStage(false);
    }
  };

  const handleStageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDragOverStage(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onDropMediaFile(file);
    }
  };

  // Interactive corner-handle resizing directly on the 1:1 box
  const handleCornerPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const wrapper = frameWrapperRef.current;
    if (!wrapper) return;

    const rect = wrapper.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const shortestPx = Math.min(rect.width, rect.height);
    if (shortestPx <= 0) return;

    setIsResizingBox(true);

    const onMove = (ev: globalThis.PointerEvent) => {
      const halfSpan = Math.max(Math.abs(ev.clientX - cx), Math.abs(ev.clientY - cy));
      const nextScale = Math.min(1, Math.max(0.25, (halfSpan * 2) / shortestPx));
      onBoxScaleChange(Number(nextScale.toFixed(2)));
    };

    const onUp = () => {
      setIsResizingBox(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const stepBoxScale = (delta: number) => {
    const next = Math.min(1, Math.max(0.25, Number((boxScale + delta).toFixed(2))));
    onBoxScaleChange(next);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Stage Metadata & Quick Box Size Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <span
            className="inline-block h-3 w-3 rounded-full border border-[var(--border-strong)]"
            style={{ backgroundColor: detectedTextColor }}
            aria-hidden="true"
          />
          <span>
            {autoContrastEnabled
              ? detectedIsLightBg
                ? "Teks gelap"
                : "Teks terang"
              : "Manual"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Inline Lyric Box Scale Control */}
          <div className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-1.5 py-1">
            <button
              type="button"
              onClick={() => stepBoxScale(-0.06)}
              aria-label="Perkecil kotak lirik"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-muted)]"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <label htmlFor="quick-box-scale" className="sr-only">
              Ukuran kotak lirik 1:1
            </label>
            <input
              id="quick-box-scale"
              type="range"
              min={0.25}
              max={1}
              step={0.01}
              value={boxScale}
              onChange={(e) => onBoxScaleChange(Number(e.target.value))}
              className="studio-range !w-20 sm:!w-24"
            />
            <button
              type="button"
              onClick={() => stepBoxScale(0.06)}
              aria-label="Perbesar kotak lirik"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-muted)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[36px] pr-1 text-right text-[11px] font-semibold tabular-nums text-[var(--ink-secondary)]">
              {Math.round(boxScale * 100)}%
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleSquareGuide}
            aria-pressed={showSquareGuide}
            className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 text-xs font-medium transition-colors ${
              showSquareGuide
                ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Kotak 1:1</span>
          </button>
        </div>
      </div>

      {/* Centered Live Canvas Surface + Drag & Drop Target */}
      <div
        onDragEnter={handleStageDragEnter}
        onDragOver={handleStageDragOver}
        onDragLeave={handleStageDragLeave}
        onDrop={handleStageDrop}
        className={`relative flex min-h-[340px] flex-col items-center justify-center gap-2.5 rounded-[var(--radius-lg)] border-2 p-4 transition-colors sm:min-h-[450px] sm:p-5 ${
          isDragOverStage
            ? "border-dashed border-[var(--accent-signal)] bg-[var(--accent-signal-soft)]"
            : "border-solid border-[var(--border-subtle)] bg-[var(--surface-muted)]"
        }`}
      >
        <div
          ref={frameWrapperRef}
          className="relative overflow-hidden rounded-[var(--radius-md)] shadow-[0_14px_38px_-14px_rgba(20,20,19,0.22)] ring-1 ring-black/10"
          style={{
            aspectRatio: aspectRatioCss,
            height: isPortrait ? "min(52vh, 435px)" : "auto",
            width: isPortrait ? "auto" : "min(100%, 520px)",
            maxWidth: "100%",
            maxHeight: "52vh",
          }}
        >
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            onClick={onTogglePlay}
            className="block h-full w-full cursor-pointer"
            aria-label="Pratinjau video lirik kotak 1:1 Symphonia"
          />

          {/* Interactive 1:1 Box Frame & Corner Resize Handles (shown when Atur kotak 1:1 is on or while dragging) */}
          {showSquareGuide || isResizingBox ? (
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-dashed border-emerald-400 shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
              style={{
                width: `${guideWidthPct}%`,
                height: `${guideHeightPct}%`,
              }}
            >
              <span className="absolute -top-5 left-0 rounded bg-[#141413]/85 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white">
                Kotak 1:1 ({Math.round(boxScale * 100)}%)
              </span>

              {/* 4 Interactive Corner Drag Handles */}
              {(
                [
                  { id: "tl", pos: "-left-2 -top-2 cursor-nwse-resize" },
                  { id: "tr", pos: "-right-2 -top-2 cursor-nesw-resize" },
                  { id: "bl", pos: "-left-2 -bottom-2 cursor-nesw-resize" },
                  { id: "br", pos: "-right-2 -bottom-2 cursor-nwse-resize" },
                ] as const
              ).map((handle) => (
                <button
                  key={handle.id}
                  type="button"
                  aria-label="Tarik sudut untuk mengubah ukuran kotak lirik 1:1"
                  onPointerDown={handleCornerPointerDown}
                  className={`pointer-events-auto touch-none absolute h-5 w-5 rounded-full border-2 border-[#141413] bg-white shadow-sm ${handle.pos}`}
                />
              ))}
            </div>
          ) : null}
        </div>

        <p className="text-[11px] text-[var(--ink-muted)]">
          Drop foto / video di sini
        </p>

        {/* Full-stage Drag & Drop Overlay */}
        {isDragOverStage ? (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] bg-[var(--surface-panel)]/90 backdrop-blur-[2px]">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[var(--surface-panel)]">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              Lepaskan foto atau video
            </p>
          </div>
        ) : null}
      </div>

      {/* Full-Song Transport & 30-Second Export Deck */}
      <div className="space-y-3.5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Jeda pratinjau" : "Putar pratinjau"}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--ink-primary)] text-[var(--surface-panel)] transition-opacity hover:opacity-90"
          >
            {isBuffering ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            aria-label={loopExportOnly ? "Ulang dari awal klip export" : "Ulang dari awal lagu"}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <label htmlFor="preview-scrubber" className="sr-only">
              Posisi waktu lagu penuh
            </label>
            <div className="relative flex items-center">
              {/* Highlighted max-30s export slice on the full-song timeline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-[var(--accent-signal)]/35"
                style={{
                  left: `${windowLeftPct}%`,
                  width: `${windowWidthPct}%`,
                }}
              />
              <input
                id="preview-scrubber"
                type="range"
                min={0}
                max={safeFullDur}
                step={0.1}
                value={Math.min(safeFullDur, currentTimeSec)}
                onChange={(e) => onSeek(Number(e.target.value))}
                className="studio-range relative z-10"
              />
            </div>
            <div className="flex justify-between text-[11px] tabular-nums text-[var(--ink-muted)]">
              <span>{formatClock(currentTimeSec, true)}</span>
              <span>{formatClock(safeFullDur)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? "Aktifkan suara pratinjau" : "Bisukan suara pratinjau"}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* 30-Second Export Slice Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-xs">
          <div className="flex items-center gap-1.5 text-[var(--ink-primary)]">
            <Scissors className="h-3.5 w-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
            <span className="tabular-nums font-medium">
              {formatClock(exportStartSec)} – {formatClock(exportEndSec)} ({exportDurationSec}d)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSetExportStartHere}
              className="min-h-[30px] cursor-pointer rounded-[6px] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-2.5 text-[11px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--ink-primary)]"
            >
              Mulai sini
            </button>
            <button
              type="button"
              onClick={onToggleLoopExportOnly}
              aria-pressed={loopExportOnly}
              className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-[6px] border px-2.5 text-[11px] font-medium transition-colors ${
                loopExportOnly
                  ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Repeat className="h-3 w-3" aria-hidden="true" />
              <span>Loop</span>
            </button>
          </div>
        </div>

        {/* Export progress feedback */}
        {exportProgress.status !== "idle" ? (
          <div
            role="status"
            aria-live="polite"
            className={`space-y-1.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-xs ${
              exportProgress.status === "error"
                ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                : exportProgress.status === "done"
                  ? "bg-[var(--accent-signal-soft)] text-[var(--accent-signal)]"
                  : "bg-[var(--surface-muted)] text-[var(--ink-primary)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-medium">
              <span>{exportProgress.message}</span>
              {isExporting ? <span className="tabular-nums">{exportProgress.progress}%</span> : null}
            </div>
            {isExporting ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                <div
                  className="h-full bg-[var(--ink-primary)] transition-[width] duration-150"
                  style={{ width: `${exportProgress.progress}%` }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={onExportMp4}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--ink-primary)] px-5 text-sm font-semibold text-[var(--surface-panel)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Mengekspor ({exportProgress.progress}%)</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {audioSourceMode === "youtube_full"
                    ? supportsTabAudioCapture
                      ? `Unduh + Audio (${exportDurationSec}d)`
                      : `Unduh Tanpa Audio (${exportDurationSec}d)`
                    : audioSourceMode === "preview_30s"
                      ? `Unduh MP4 + Audio (${exportDurationSec}d)`
                      : audioSourceMode === "video_audio" && hasUploadedVideo
                        ? `Unduh + Audio Video (${exportDurationSec}d)`
                        : audioSourceMode === "upload_audio"
                          ? `Unduh + MP3 (${exportDurationSec}d)`
                          : `Unduh MP4 (${exportDurationSec}d)`}
                </span>
              </>
            )}
          </button>

          {audioSourceMode === "youtube_full" ? (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
              <span>
                {supportsTabAudioCapture
                  ? 'Aktifkan "Share tab audio" saat popup muncul.'
                  : "Audio YouTube tidak bisa direkam di browser HP."}
              </span>
              {supportsTabAudioCapture ? (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportFastSilent}
                  className="shrink-0 cursor-pointer font-medium text-[var(--ink-secondary)] underline underline-offset-2 hover:text-[var(--ink-primary)] disabled:opacity-45"
                >
                  Tanpa audio
                </button>
              ) : hasPreviewAudio ? (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onSwitchToPreview30s}
                  className="shrink-0 cursor-pointer font-semibold text-[var(--ink-primary)] underline underline-offset-2 disabled:opacity-45"
                >
                  Pakai Audio 30d
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
