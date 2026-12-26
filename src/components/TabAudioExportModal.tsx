"use client";

import { useEffect } from "react";
import {
  Check,
  Headphones,
  MonitorUp,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { formatClock } from "@/lib/lyrics";

interface TabAudioExportModalProps {
  open: boolean;
  onClose: () => void;
  trackTitle: string;
  trackArtist: string;
  exportStartSec: number;
  exportDurationSec: number;
  supportsTabAudio: boolean;
  hasPreviewAudio: boolean;
  onConfirmRecordTabAudio: () => void;
  onSwitchToPreview30s: () => void;
  onExportSilent: () => void;
}

export function TabAudioExportModal({
  open,
  onClose,
  trackTitle,
  trackArtist,
  exportStartSec,
  exportDurationSec,
  supportsTabAudio,
  hasPreviewAudio,
  onConfirmRecordTabAudio,
  onSwitchToPreview30s,
  onExportSilent,
}: TabAudioExportModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const endSec = exportStartSec + exportDurationSec;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tab-audio-modal-title"
    >
      <div
        className="w-full max-w-[440px] overflow-hidden rounded-t-[20px] border border-[var(--border-subtle)] bg-[var(--surface-panel)] shadow-[0_28px_72px_-16px_rgba(20,20,19,0.35)] sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)]">
              <Volume2 className="h-3 w-3 text-[var(--accent-signal)]" aria-hidden="true" />
              <span>Export Video + Audio</span>
            </div>
            <h2
              id="tab-audio-modal-title"
              className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]"
            >
              {supportsTabAudio ? "Rekam audio lagu full" : "Simpan video dengan audio"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 pb-5">
          {/* Active Clip Summary Card */}
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                {trackTitle}
              </p>
              <p className="truncate text-xs text-[var(--ink-muted)]">{trackArtist}</p>
            </div>
            <span className="shrink-0 rounded-md bg-[var(--surface-panel)] px-2 py-1 text-[11px] font-semibold tabular-nums text-[var(--ink-primary)] ring-1 ring-[var(--border-subtle)]">
              {formatClock(exportStartSec)} – {formatClock(endSec)} · {exportDurationSec}d
            </span>
          </div>

          {supportsTabAudio ? (
            <>
              {/* Clean Visual Guide Mockup of the native browser permission step */}
              <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3.5">
                <p className="text-xs font-medium text-[var(--ink-secondary)]">
                  Setelah klik tombol di bawah, ikuti 2 langkah di popup browser:
                </p>

                <div className="space-y-2">
                  <div className="flex items-center gap-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] px-3 py-2 ring-1 ring-[var(--border-subtle)]">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-[10px] font-semibold text-[var(--surface-panel)]">
                      1
                    </span>
                    <MonitorUp className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                    <span className="text-xs text-[var(--ink-primary)]">
                      Pilih tab <strong>Symphonia</strong> ini
                    </span>
                  </div>

                  {/* Highlighted toggle mockup showing exact switch to enable */}
                  <div className="flex items-center justify-between gap-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] px-3 py-2 ring-1 ring-[var(--accent-signal)]/40">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-signal)] text-[10px] font-semibold text-white">
                        2
                      </span>
                      <span className="text-xs text-[var(--ink-primary)]">
                        Nyalakan <strong>Also allow tab audio</strong>
                      </span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="flex h-5 w-9 shrink-0 items-center justify-end rounded-full bg-[var(--accent-signal)] p-0.5"
                    >
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-xs">
                        <Check className="h-2.5 w-2.5 text-[var(--accent-signal)]" strokeWidth={3} />
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] leading-snug text-[var(--ink-muted)]">
                  Popup izin browser tidak bisa disembunyikan karena keamanan bawaan Chrome, Edge &amp; Brave. Audio direkam real-time selama {exportDurationSec} detik.
                </p>
              </div>

              {/* Primary & Secondary Actions */}
              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  onClick={onConfirmRecordTabAudio}
                  className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--ink-primary)] px-4 text-sm font-semibold text-[var(--surface-panel)] transition-opacity hover:opacity-90"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>Lanjut &amp; Rekam Audio ({exportDurationSec}d)</span>
                </button>

                {hasPreviewAudio ? (
                  <button
                    type="button"
                    onClick={onSwitchToPreview30s}
                    className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-muted)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
                    <span>Atau pakai Audio 30d + Auto-Sync AI (tanpa popup)</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={onExportSilent}
                  className="flex h-9 w-full cursor-pointer items-center justify-center rounded-full text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
                >
                  Unduh video tanpa audio saja
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="rounded-[var(--radius-md)] bg-[var(--surface-canvas)] px-3.5 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Browser HP belum mendukung rekam audio tab langsung dari YouTube. Untuk menghasilkan <strong>MP4 ber-audio</strong> langsung, pindah ke <strong>Audio 30d + Auto-Sync AI</strong> atau unggah file MP3.
              </p>

              <div className="space-y-2">
                {hasPreviewAudio ? (
                  <button
                    type="button"
                    onClick={onSwitchToPreview30s}
                    className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--ink-primary)] px-4 text-sm font-semibold text-[var(--surface-panel)] transition-opacity hover:opacity-90"
                  >
                    <Headphones className="h-4 w-4" aria-hidden="true" />
                    <span>Pindah ke Audio 30d + Auto-Sync AI</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={onExportSilent}
                  className="flex h-10 w-full cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-muted)]"
                >
                  Tetap unduh tanpa audio (untuk TikTok / IG Reels)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
