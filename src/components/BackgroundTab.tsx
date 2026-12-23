"use client";

import { useState, type ChangeEvent, type DragEvent } from "react";
import { Film, Image as ImageIcon, Palette, Sparkles, Trash2, Upload } from "lucide-react";
import type { AspectRatioMode, BackgroundConfig, BackgroundMode } from "@/types/symphonia";
import { GRADIENT_PRESETS, SOLID_PRESETS } from "@/lib/presets";
import { formatClock } from "@/lib/lyrics";
import { getCanvasDimensions } from "@/lib/canvas-renderer";

interface BackgroundTabProps {
  background: BackgroundConfig;
  onBackgroundChange: (next: BackgroundConfig) => void;
  aspectRatio: AspectRatioMode;
  onAspectRatioChange: (ratio: AspectRatioMode) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo: (file: File) => void;
  onDropMediaFile: (file: File) => void;
  onClearVideo: () => void;
  onClearImage: () => void;
  videoFileName: string | null;
  imageFileName: string | null;
}

export function BackgroundTab({
  background,
  onBackgroundChange,
  aspectRatio,
  onAspectRatioChange,
  onUploadImage,
  onUploadVideo,
  onDropMediaFile,
  onClearVideo,
  onClearImage,
  videoFileName,
  imageFileName,
}: BackgroundTabProps) {
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);

  const exportDims = getCanvasDimensions(
    aspectRatio,
    background.videoWidth,
    background.videoHeight,
    "export",
  );

  const setMode = (mode: BackgroundMode) => {
    onBackgroundChange({ ...background, mode });
  };

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadImage(file);
    e.target.value = "";
  };

  const handleVideoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadVideo(file);
    e.target.value = "";
  };

  const handleZoneDragOver = (e: DragEvent, kind: "image" | "video") => {
    e.preventDefault();
    e.stopPropagation();
    if (kind === "image") setIsDraggingImage(true);
    else setIsDraggingVideo(true);
  };

  const handleZoneDragLeave = (e: DragEvent, kind: "image" | "video") => {
    e.preventDefault();
    e.stopPropagation();
    if (kind === "image") setIsDraggingImage(false);
    else setIsDraggingVideo(false);
  };

  const handleZoneDrop = (e: DragEvent, kind: "image" | "video") => {
    e.preventDefault();
    e.stopPropagation();
    if (kind === "image") setIsDraggingImage(false);
    else setIsDraggingVideo(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onDropMediaFile(file);
  };

  const trimLength = Math.max(1, background.videoTrimEnd - background.videoTrimStart);

  const handleTrimStartChange = (newStart: number) => {
    const clampedStart = Math.max(0, Math.min(newStart, Math.max(0, background.videoDuration - 1)));
    let nextEnd = background.videoTrimEnd;
    if (nextEnd <= clampedStart + 1) {
      nextEnd = Math.min(background.videoDuration, clampedStart + 5);
    }
    if (nextEnd - clampedStart > 30) {
      nextEnd = Math.min(background.videoDuration, clampedStart + 30);
    }
    onBackgroundChange({
      ...background,
      videoTrimStart: Number(clampedStart.toFixed(1)),
      videoTrimEnd: Number(nextEnd.toFixed(1)),
    });
  };

  const handleTrimEndChange = (newEnd: number) => {
    const clampedEnd = Math.min(background.videoDuration, Math.max(newEnd, background.videoTrimStart + 1));
    let nextStart = background.videoTrimStart;
    if (clampedEnd - nextStart > 30) {
      nextStart = Math.max(0, clampedEnd - 30);
    }
    onBackgroundChange({
      ...background,
      videoTrimStart: Number(nextStart.toFixed(1)),
      videoTrimEnd: Number(clampedEnd.toFixed(1)),
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Background Mode Switcher */}
      <section aria-labelledby="bg-mode-heading" className="space-y-3">
        <h2 id="bg-mode-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
          Jenis latar belakang
        </h2>
        <div className="grid grid-cols-4 gap-1.5 rounded-[var(--radius-md)] bg-[var(--surface-muted)] p-1" role="tablist" aria-label="Mode latar belakang">
          {(
            [
              { id: "solid" as const, label: "Warna", icon: Palette },
              { id: "gradient" as const, label: "Gradien", icon: Sparkles },
              { id: "image" as const, label: "Foto", icon: ImageIcon },
              { id: "video" as const, label: "Video", icon: Film },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = background.mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`flex min-h-[42px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--surface-panel)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Mode-Specific Controls */}
      {background.mode === "solid" ? (
        <section aria-labelledby="solid-color-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 id="solid-color-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
              Pilih warna latar
            </h3>
            <span className="font-mono text-xs text-[var(--ink-muted)]">
              {background.solidColor.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {SOLID_PRESETS.map((preset) => {
              const selected =
                background.solidColor.toLowerCase() === preset.hex.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-label={`Pilih warna ${preset.name}`}
                  title={preset.name}
                  onClick={() =>
                    onBackgroundChange({ ...background, solidColor: preset.hex })
                  }
                  className={`group flex h-11 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border transition-transform hover:scale-[1.03] ${
                    selected
                      ? "border-[var(--ink-primary)] ring-2 ring-[var(--ink-primary)] ring-offset-2"
                      : "border-[var(--border-subtle)]"
                  }`}
                  style={{ backgroundColor: preset.hex }}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3">
            <label htmlFor="custom-solid-color" className="text-xs font-medium text-[var(--ink-secondary)]">
              Warna bebas
            </label>
            <input
              id="custom-solid-color"
              type="color"
              value={background.solidColor}
              onChange={(e) =>
                onBackgroundChange({ ...background, solidColor: e.target.value })
              }
              className="h-9 w-12 cursor-pointer rounded border border-[var(--border-strong)] bg-transparent p-0.5"
            />
            <input
              type="text"
              aria-label="Kode hex warna latar"
              value={background.solidColor}
              onChange={(e) => {
                const v = e.target.value;
                if (/^#[0-9a-fA-F]{0,6}$/.test(v)) {
                  onBackgroundChange({ ...background, solidColor: v });
                }
              }}
              className="h-9 w-24 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-2.5 font-mono text-xs text-[var(--ink-primary)]"
            />
          </div>

          {aspectRatio !== "1:1" ? (
            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3.5">
              <label className="flex cursor-pointer items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="block text-xs font-semibold text-[var(--ink-primary)]">
                    Bingkai kotak 1:1 di tengah (ala contoh video)
                  </span>
                  <span className="block text-xs text-[var(--ink-muted)]">
                    Menampilkan kotak warna 1:1 di atas latar bingkai atas-bawah.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={background.framedSquareCard}
                  onChange={(e) =>
                    onBackgroundChange({
                      ...background,
                      framedSquareCard: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[var(--ink-primary)]"
                />
              </label>

              {background.framedSquareCard ? (
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5">
                  <label htmlFor="frame-backdrop-color" className="text-xs text-[var(--ink-secondary)]">
                    Warna bingkai luar
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onBackgroundChange({ ...background, frameBackdropColor: "#000000" })
                      }
                      className={`h-7 cursor-pointer rounded px-2.5 text-xs font-medium ${
                        background.frameBackdropColor === "#000000"
                          ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                          : "border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)]"
                      }`}
                    >
                      Hitam
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onBackgroundChange({ ...background, frameBackdropColor: "#FFFFFF" })
                      }
                      className={`h-7 cursor-pointer rounded px-2.5 text-xs font-medium ${
                        background.frameBackdropColor === "#FFFFFF"
                          ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                          : "border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)]"
                      }`}
                    >
                      Putih
                    </button>
                    <input
                      id="frame-backdrop-color"
                      type="color"
                      value={background.frameBackdropColor}
                      onChange={(e) =>
                        onBackgroundChange({
                          ...background,
                          frameBackdropColor: e.target.value,
                        })
                      }
                      className="h-7 w-9 cursor-pointer rounded border border-[var(--border-strong)]"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {background.mode === "gradient" ? (
        <section aria-labelledby="gradient-heading" className="space-y-4">
          <h3 id="gradient-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
            Preset gradien
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {GRADIENT_PRESETS.map((preset) => {
              const selected = background.gradient.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onBackgroundChange({ ...background, gradient: preset })}
                  className={`flex h-16 cursor-pointer flex-col justify-end rounded-[var(--radius-sm)] border p-2 text-left transition-transform hover:scale-[1.02] ${
                    selected
                      ? "border-[var(--ink-primary)] ring-2 ring-[var(--ink-primary)] ring-offset-1"
                      : "border-[var(--border-subtle)]"
                  }`}
                  style={{
                    background: `linear-gradient(${preset.angle}deg, ${preset.from}, ${preset.to})`,
                  }}
                >
                  <span className="inline-block w-fit rounded bg-white/85 px-1.5 py-0.5 text-[11px] font-medium text-[#141413]">
                    {preset.name}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3">
            <label className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>Warna awal</span>
              <input
                type="color"
                value={background.gradient.from}
                onChange={(e) =>
                  onBackgroundChange({
                    ...background,
                    gradient: { ...background.gradient, id: "custom", from: e.target.value },
                  })
                }
                className="h-8 w-10 cursor-pointer rounded border border-[var(--border-strong)]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>Warna akhir</span>
              <input
                type="color"
                value={background.gradient.to}
                onChange={(e) =>
                  onBackgroundChange({
                    ...background,
                    gradient: { ...background.gradient, id: "custom", to: e.target.value },
                  })
                }
                className="h-8 w-10 cursor-pointer rounded border border-[var(--border-strong)]"
              />
            </label>
          </div>
        </section>
      ) : null}

      {background.mode === "image" ? (
        <section aria-labelledby="image-upload-heading" className="space-y-3">
          <h3 id="image-upload-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
            Unggah atau seret foto latar
          </h3>
          <label
            htmlFor="bg-image-input"
            onDragOver={(e) => handleZoneDragOver(e, "image")}
            onDragLeave={(e) => handleZoneDragLeave(e, "image")}
            onDrop={(e) => handleZoneDrop(e, "image")}
            className={`flex min-h-[126px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border-2 border-dashed p-5 text-center transition-colors ${
              isDraggingImage
                ? "border-[var(--accent-signal)] bg-[var(--accent-signal-soft)]"
                : "border-[var(--border-strong)] bg-[var(--surface-canvas)] hover:border-[var(--ink-primary)] hover:bg-[var(--surface-panel)]"
            }`}
          >
            <Upload className="h-5 w-5 text-[var(--ink-secondary)]" aria-hidden="true" />
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              {isDraggingImage
                ? "Lepaskan foto di sini"
                : imageFileName
                  ? "Seret foto baru atau klik untuk ganti"
                  : "Seret & lepas foto di sini, atau klik pilih"}
            </span>
            <span className="text-xs text-[var(--ink-muted)]">
              Mendukung JPG, PNG, WebP. Kamu juga bisa langsung drag & drop ke kotak pratinjau.
            </span>
          </label>
          <input
            id="bg-image-input"
            type="file"
            accept="image/*"
            onChange={handleImageFile}
            className="sr-only"
          />

          {imageFileName ? (
            <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3 py-2 text-xs">
              <span className="truncate font-medium text-[var(--ink-primary)]">{imageFileName}</span>
              <button
                type="button"
                onClick={onClearImage}
                className="inline-flex cursor-pointer items-center gap-1 text-[var(--danger)] hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hapus
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {background.mode === "video" ? (
        <section aria-labelledby="video-upload-heading" className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 id="video-upload-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
              Unggah atau seret video overlay (maks. 30 detik)
            </h3>
            {background.videoDuration > 0 ? (
              <span className="text-xs tabular-nums text-[var(--ink-muted)]">
                {background.videoWidth}×{background.videoHeight}
              </span>
            ) : null}
          </div>

          <label
            htmlFor="bg-video-input"
            onDragOver={(e) => handleZoneDragOver(e, "video")}
            onDragLeave={(e) => handleZoneDragLeave(e, "video")}
            onDrop={(e) => handleZoneDrop(e, "video")}
            className={`flex min-h-[128px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border-2 border-dashed p-5 text-center transition-colors ${
              isDraggingVideo
                ? "border-[var(--accent-signal)] bg-[var(--accent-signal-soft)]"
                : "border-[var(--border-strong)] bg-[var(--surface-canvas)] hover:border-[var(--ink-primary)] hover:bg-[var(--surface-panel)]"
            }`}
          >
            <Film className="h-5 w-5 text-[var(--ink-secondary)]" aria-hidden="true" />
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              {isDraggingVideo
                ? "Lepaskan video di sini"
                : videoFileName
                  ? "Seret video baru atau klik untuk ganti"
                  : "Seret & lepas video di sini, atau klik pilih"}
            </span>
            <span className="text-xs text-[var(--ink-muted)]">
              MP4, MOV, atau WebM. Video tampil penuh dengan overlay lirik kotak 1:1 transparan.
            </span>
          </label>
          <input
            id="bg-video-input"
            type="file"
            accept="video/*"
            onChange={handleVideoFile}
            className="sr-only"
          />

          {videoFileName ? (
            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-[var(--ink-primary)]">
                  {videoFileName}
                </span>
                <button
                  type="button"
                  onClick={onClearVideo}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[var(--danger)] hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hapus
                </button>
              </div>

              {background.videoDuration > 1 ? (
                <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--ink-secondary)]">
                      Potong video (batas maks. 30 detik)
                    </span>
                    <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                      {trimLength.toFixed(1)}d dipakai
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[var(--ink-muted)]">
                      <label htmlFor="video-trim-start">Mulai: {formatClock(background.videoTrimStart, true)}</label>
                      <span>Total: {formatClock(background.videoDuration, true)}</span>
                    </div>
                    <input
                      id="video-trim-start"
                      type="range"
                      min={0}
                      max={Math.max(0, Number((background.videoDuration - 1).toFixed(1)))}
                      step={0.1}
                      value={background.videoTrimStart}
                      onChange={(e) => handleTrimStartChange(Number(e.target.value))}
                      className="studio-range"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[var(--ink-muted)]">
                      <label htmlFor="video-trim-end">Selesai: {formatClock(background.videoTrimEnd, true)}</label>
                      <span>Maks rentang 30.0d</span>
                    </div>
                    <input
                      id="video-trim-end"
                      type="range"
                      min={Math.min(background.videoDuration, Number((background.videoTrimStart + 1).toFixed(1)))}
                      max={Number(background.videoDuration.toFixed(1))}
                      step={0.1}
                      value={background.videoTrimEnd}
                      onChange={(e) => handleTrimEndChange(Number(e.target.value))}
                      className="studio-range"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 3. Aspect Ratio Selector */}
      <section aria-labelledby="aspect-ratio-heading" className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
        <div className="flex items-center justify-between">
          <h2 id="aspect-ratio-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
            Rasio hasil video
          </h2>
          <span className="tabular-nums text-xs text-[var(--ink-muted)]">
            {exportDims.width} × {exportDims.height} px
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Pilih rasio video">
          {(
            [
              { id: "9:16" as const, label: "9:16", sub: "Reels" },
              { id: "1:1" as const, label: "1:1", sub: "Kotak" },
              { id: "16:9" as const, label: "16:9", sub: "Lanskap" },
              { id: "auto" as const, label: "Auto", sub: "Video" },
            ] as const
          ).map((ratio) => {
            const active = aspectRatio === ratio.id;
            const disabled = ratio.id === "auto" && background.videoWidth === 0;
            return (
              <button
                key={ratio.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => onAspectRatioChange(ratio.id)}
                className={`flex min-h-[54px] cursor-pointer flex-col items-center justify-center rounded-[var(--radius-sm)] border px-2 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span className="text-xs font-semibold">{ratio.label}</span>
                <span className={`text-[11px] ${active ? "opacity-80" : "text-[var(--ink-muted)]"}`}>
                  {ratio.sub}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[var(--ink-muted)]">
          Apa pun rasio videonya, area teks lirik tetap terkunci dalam proporsi kotak 1:1 di tengah.
        </p>
      </section>
    </div>
  );
}
