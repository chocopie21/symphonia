"use client";

import { useEffect, useRef, useState, type DragEvent, type PointerEvent, type RefObject } from "react";
import {
  Grid2x2,
  Loader2,
  Pause,
  Play,
  Repeat,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AudioSourceMode, ExportProgress } from "@/types/symphonia";
import type { AutoSyncUiState } from "@/lib/auto-sync";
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
  currentTimeSec: number;
  fullDurationSec: number;
  exportStartSec: number;
  exportDurationSec: number;
  loopExportOnly: boolean;
  onToggleLoopExportOnly: () => void;
  onSeek: (sec: number) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  audioSourceMode: AudioSourceMode;
  hasPreviewAudio: boolean;
  ytMountRef: RefObject<HTMLDivElement | null>;
  hasYouTubeTrack: boolean;
  youtubeTitle: string | null;
  exportProgress: ExportProgress;
  onCancelExport?: () => void;
  autoSyncState: AutoSyncUiState;
  onRunAutoSync: () => void;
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
  currentTimeSec,
  fullDurationSec,
  exportStartSec,
  exportDurationSec,
  loopExportOnly,
  onToggleLoopExportOnly,
  onSeek,
  isMuted,
  onToggleMute,
  audioSourceMode,
  hasPreviewAudio,
  ytMountRef,
  hasYouTubeTrack,
  youtubeTitle,
  exportProgress,
  onCancelExport,
  autoSyncState,
  onRunAutoSync,
  onSwitchToPreview30s,
}: PreviewStageProps) {
  const [isDragOverStage, setIsDragOverStage] = useState(false);
  const [isResizingBox, setIsResizingBox] = useState(false);
  const [stageBox, setStageBox] = useState<{ w: number; h: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameWrapperRef = useRef<HTMLDivElement | null>(null);
  const dragCounterRef = useRef(0);

  // Measure the available inner stage rect so canvas wrapper ALWAYS keeps exact true aspect ratio (no squashing on 1:1 / 16:9 / Auto)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const measure = () => {
      const style = window.getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const w = Math.max(80, el.clientWidth - padX);
      const h = Math.max(80, el.clientHeight - padY);
      setStageBox((prev) => (prev && Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1 ? prev : { w, h }));
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isExporting =
    exportProgress.status === "preparing" ||
    exportProgress.status === "encoding" ||
    exportProgress.status === "muxing";

  const aspectRatioCss = `${canvasWidth} / ${canvasHeight}`;
  const isPortraitOrSquare = canvasHeight >= canvasWidth;

  let fittedFrameStyle: { width: string; height: string; aspectRatio?: string; maxWidth: string; maxHeight: string };
  if (stageBox && canvasWidth > 0 && canvasHeight > 0) {
    const scale = Math.min(stageBox.w / canvasWidth, stageBox.h / canvasHeight);
    fittedFrameStyle = {
      width: `${Math.max(80, Math.floor(canvasWidth * scale))}px`,
      height: `${Math.max(80, Math.floor(canvasHeight * scale))}px`,
      maxWidth: "100%",
      maxHeight: "100%",
    };
  } else {
    fittedFrameStyle = {
      aspectRatio: aspectRatioCss,
      height: isPortraitOrSquare ? "100%" : "auto",
      width: isPortraitOrSquare ? "auto" : "100%",
      maxWidth: "100%",
      maxHeight: "100%",
    };
  }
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

  const handleStageDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (e.dataTransfer.types.includes("Files")) setIsDragOverStage(true);
  };

  const handleStageDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleStageDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDragOverStage(false);
  };

  const handleStageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDragOverStage(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onDropMediaFile(file);
  };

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

  return (
    <div className="flex flex-col gap-2 lg:gap-3">
      {/* Pure Gallery Canvas Surface (Compact sticky on mobile, full gallery on desktop) */}
      <div
        ref={stageRef}
        onDragEnter={handleStageDragEnter}
        onDragOver={handleStageDragOver}
        onDragLeave={handleStageDragLeave}
        onDrop={handleStageDrop}
        className={`relative flex h-[30vh] min-h-[195px] max-h-[255px] items-center justify-center rounded-[var(--radius-lg)] border p-2.5 transition-colors sm:h-[34vh] sm:max-h-[300px] sm:p-4 lg:h-[500px] lg:max-h-[60vh] lg:min-h-[460px] lg:p-7 ${
          isDragOverStage
            ? "border-dashed border-[var(--accent-signal)] bg-[var(--accent-signal-soft)]"
            : "border-[var(--border-subtle)] bg-[var(--surface-muted)]"
        }`}
      >
        {/* Minimal floating corner toggle to resize 1:1 box directly */}
        <button
          type="button"
          onClick={onToggleSquareGuide}
          aria-pressed={showSquareGuide}
          title="Tarik sudut untuk ubah ukuran kotak 1:1"
          className={`absolute right-2.5 top-2.5 z-10 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium transition-colors lg:right-3 lg:top-3 ${
            showSquareGuide
              ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
              : "bg-[var(--surface-panel)]/90 text-[var(--ink-secondary)] ring-1 ring-[var(--border-subtle)] hover:text-[var(--ink-primary)]"
          }`}
        >
          <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{Math.round(boxScale * 100)}%</span>
        </button>

        <div
          ref={frameWrapperRef}
          className="relative overflow-hidden rounded-[var(--radius-md)] shadow-[0_18px_44px_-18px_rgba(20,20,19,0.24)] ring-1 ring-black/10"
          style={fittedFrameStyle}
        >
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            onClick={onTogglePlay}
            className="block h-full w-full cursor-pointer"
            aria-label="Pratinjau video lirik kotak 1:1 Symphonia"
          />

          {showSquareGuide || isResizingBox ? (
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-dashed border-emerald-400 shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
              style={{
                width: `${guideWidthPct}%`,
                height: `${guideHeightPct}%`,
              }}
            >
              {(
                [
                  { id: "tl", pos: "-left-2.5 -top-2.5 cursor-nwse-resize" },
                  { id: "tr", pos: "-right-2.5 -top-2.5 cursor-nesw-resize" },
                  { id: "bl", pos: "-left-2.5 -bottom-2.5 cursor-nesw-resize" },
                  { id: "br", pos: "-right-2.5 -bottom-2.5 cursor-nwse-resize" },
                ] as const
              ).map((handle) => (
                <button
                  key={handle.id}
                  type="button"
                  aria-label="Tarik sudut untuk ubah ukuran kotak 1:1"
                  onPointerDown={handleCornerPointerDown}
                  className={`pointer-events-auto touch-none absolute h-5 w-5 rounded-full border-2 border-[#141413] bg-white shadow-sm ${handle.pos}`}
                />
              ))}
            </div>
          ) : null}
        </div>

        {isDragOverStage ? (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] bg-[var(--surface-panel)]/92 backdrop-blur-[2px]">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[var(--surface-panel)]">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-[var(--ink-primary)]">Lepaskan media</p>
          </div>
        ) : null}
      </div>

      {/* Export Progress Toast (only visible during/after export) */}
      {exportProgress.status !== "idle" ? (
        <div
          role="status"
          aria-live="polite"
          className={`space-y-1.5 rounded-[var(--radius-md)] px-3.5 py-2.5 text-xs ${
            exportProgress.status === "error"
              ? "bg-[var(--danger-soft)] text-[var(--danger)]"
              : exportProgress.status === "done"
                ? "bg-[var(--accent-signal-soft)] text-[var(--accent-signal)]"
                : "bg-[var(--surface-panel)] text-[var(--ink-primary)] ring-1 ring-[var(--border-subtle)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-medium">
            <span className="min-w-0 truncate">{exportProgress.message}</span>
            <div className="flex shrink-0 items-center gap-2">
              {isExporting ? <span className="tabular-nums">{exportProgress.progress}%</span> : null}
              {isExporting && onCancelExport ? (
                <button
                  type="button"
                  onClick={onCancelExport}
                  className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                >
                  Batal
                </button>
              ) : null}
            </div>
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

      {/* Sleek Single-Row Transport Bar */}
      <div className="flex items-center gap-2 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3 py-2 lg:gap-2.5 lg:px-3.5 lg:py-2.5">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Jeda" : "Putar"}
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--ink-primary)] text-[var(--surface-panel)] transition-opacity hover:opacity-90 lg:h-10 lg:w-10"
        >
          {isBuffering ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : isPlaying ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px]" aria-hidden="true" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-0.5">
          <label htmlFor="preview-scrubber" className="sr-only">
            Timeline
          </label>
          <div className="relative flex items-center">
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
          onClick={onToggleLoopExportOnly}
          aria-pressed={loopExportOnly}
          aria-label="Loop klip"
          title="Loop klip"
          className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
            loopExportOnly
              ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
              : "text-[var(--ink-secondary)] hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]"
          }`}
        >
          <Repeat className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? "Aktifkan suara" : "Bisukan"}
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]"
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Compact Auto-Sync AI status bar in 30d mode (always visible right under player) */}
      {audioSourceMode === "preview_30s" && hasPreviewAudio ? (
        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3 py-1.5 text-[11px] lg:py-2 lg:text-xs">
          <div className="flex min-w-0 items-center gap-1.5">
            {autoSyncState.status === "syncing" ? (
              <Loader2
                className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--ink-primary)]"
                aria-hidden="true"
              />
            ) : (
              <Sparkles
                className={`h-3.5 w-3.5 shrink-0 ${
                  autoSyncState.status === "synced"
                    ? "text-[var(--accent-signal)]"
                    : "text-[var(--ink-muted)]"
                }`}
                aria-hidden="true"
              />
            )}
            <span
              className={`leading-snug ${
                autoSyncState.status === "synced"
                  ? "font-medium text-[var(--accent-signal)]"
                  : "text-[var(--ink-secondary)]"
              }`}
            >
              {autoSyncState.message ?? "Audio 30d siap — Auto-Sync AI aktif."}
            </span>
          </div>
          <button
            type="button"
            disabled={autoSyncState.status === "syncing"}
            onClick={onRunAutoSync}
            className="inline-flex min-h-[26px] shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[var(--ink-primary)] px-2 text-[11px] font-medium text-[var(--surface-panel)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {autoSyncState.status === "syncing" ? "Sync..." : "Sync AI"}
          </button>
        </div>
      ) : null}

      {/* In-viewport compact YouTube player dock (only shown when user switches to YouTube Full mode) */}
      <div
        className={`flex-col items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-2.5 sm:flex-row sm:items-center ${
          audioSourceMode === "youtube_full" && hasYouTubeTrack ? "flex" : "hidden"
        }`}
      >
        <div
          ref={ytMountRef}
          className="h-[112px] w-[200px] shrink-0 overflow-hidden rounded-[8px] bg-black"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="line-clamp-2 text-xs font-medium text-[var(--ink-primary)]">
            {youtubeTitle ?? "Audio YouTube"}
          </p>
          <p className="text-[11px] leading-snug text-[var(--ink-muted)]">
            Di HP, tap tombol play di video mini ini sekali jika suara belum keluar.
          </p>
          {hasPreviewAudio ? (
            <button
              type="button"
              onClick={onSwitchToPreview30s}
              className="cursor-pointer text-[11px] font-medium text-[var(--ink-primary)] underline underline-offset-2"
            >
              Pindah ke Audio 30d (untuk MP4 ber-audio)
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
