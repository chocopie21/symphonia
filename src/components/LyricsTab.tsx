"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  Check,
  Disc3,
  FileAudio,
  Link2,
  Loader2,
  PenLine,
  PlayCircle,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  AudioSourceMode,
  LyricLine,
  PlatformSource,
  TrackCandidate,
} from "@/types/symphonia";
import { formatClock, parseManualLyricsInput, serializeLinesToLrc } from "@/lib/lyrics";

interface LyricsTabProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSearchSubmit: () => void;
  isSearching: boolean;
  searchError: string | null;
  detectedPlatform: PlatformSource | null;
  candidates: TrackCandidate[];
  selectedTrack: TrackCandidate | null;
  onSelectTrack: (track: TrackCandidate) => void;
  isLoadingLyrics: boolean;
  isLoadingYouTube: boolean;
  youtubeTitle: string | null;
  youtubeCandidateCount: number;
  onCycleYouTubeCandidate: () => void;
  lyricsSynced: boolean;
  lyricsNotice: string | null;
  lines: LyricLine[];
  onLinesChange: (lines: LyricLine[]) => void;
  fullDurationSec: number;
  exportStartSec: number;
  onExportStartChange: (sec: number) => void;
  exportDurationSec: number;
  onExportDurationChange: (sec: number) => void;
  syncTrimSec: number;
  onNudgeSyncTrim: (deltaSec: number) => void;
  onResetSyncTrim: () => void;
  onJumpToLyricLine: (line: LyricLine) => void;
  onSetLineAsExportStart: (line: LyricLine) => void;
  audioSourceMode: AudioSourceMode;
  onAudioSourceModeChange: (mode: AudioSourceMode) => void;
  hasYouTubeFull: boolean;
  hasVideoAudio: boolean;
  uploadedAudioName: string | null;
  uploadedAudioDuration: number;
  onUploadAudioFile: (file: File) => void;
  onClearUploadedAudio: () => void;
  currentPlayTimeSec: number;
}

export function LyricsTab({
  query,
  onQueryChange,
  onSearchSubmit,
  isSearching,
  searchError,
  detectedPlatform,
  candidates,
  selectedTrack,
  onSelectTrack,
  isLoadingLyrics,
  isLoadingYouTube,
  youtubeTitle,
  youtubeCandidateCount,
  onCycleYouTubeCandidate,
  lyricsSynced,
  lyricsNotice,
  lines,
  onLinesChange,
  fullDurationSec,
  exportStartSec,
  onExportStartChange,
  exportDurationSec,
  onExportDurationChange,
  syncTrimSec,
  onNudgeSyncTrim,
  onResetSyncTrim,
  onJumpToLyricLine,
  onSetLineAsExportStart,
  audioSourceMode,
  onAudioSourceModeChange,
  hasYouTubeFull,
  hasVideoAudio,
  uploadedAudioName,
  uploadedAudioDuration,
  onUploadAudioFile,
  onClearUploadedAudio,
  currentPlayTimeSec,
}: LyricsTabProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftText, setDraftText] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit();
  };

  const handleOpenEditor = () => {
    if (!editorOpen) {
      setDraftText(serializeLinesToLrc(lines));
    }
    setEditorOpen((prev) => !prev);
  };

  const handleApplyManualLyrics = () => {
    const parsed = parseManualLyricsInput(draftText, exportDurationSec);
    if (parsed.length > 0) {
      onLinesChange(parsed);
      onExportStartChange(parsed[0].startSec);
    }
    setEditorOpen(false);
  };

  const handleAudioInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadAudioFile(file);
    }
    e.target.value = "";
  };

  const exportEndSec = Math.min(fullDurationSec, exportStartSec + exportDurationSec);
  const activeTrackTime = currentPlayTimeSec + syncTrimSec;

  return (
    <div className="space-y-6">
      {/* 1. Song Search / Link Input */}
      <section aria-labelledby="song-search-heading" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            id="song-search-heading"
            htmlFor="song-query-input"
            className="text-sm font-semibold text-[var(--ink-primary)]"
          >
            Lagu dari Spotify, YouTube Music, atau pencarian
          </label>
          {detectedPlatform && detectedPlatform !== "search" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-signal-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-signal)]">
              <Link2 className="h-3 w-3" aria-hidden="true" />
              {detectedPlatform === "spotify" ? "Spotify" : "YouTube Music"}
            </span>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <input
              id="song-query-input"
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Link Spotify / YT Music atau judul lagu..."
              className="h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] pl-10 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] focus:border-[var(--ink-primary)]"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || !query.trim()}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-4 text-sm font-medium text-[var(--surface-panel)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <span>Cari</span>
            )}
          </button>
        </form>

        {searchError ? (
          <p role="alert" className="text-xs text-[var(--danger)]">
            {searchError}
          </p>
        ) : (
          <p className="text-xs text-[var(--ink-muted)]">
            Lagu diputar penuh dari 00:00 agar langsung sinkron dengan lirik; potongan export maksimal 30 detik.
          </p>
        )}

        {/* Search candidates */}
        {candidates.length > 0 ? (
          <ul
            aria-label="Hasil pencarian lagu"
            className="max-h-52 space-y-1.5 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2"
          >
            {candidates.map((track) => {
              const isSelected = selectedTrack?.id === track.id;
              return (
                <li key={track.id}>
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track)}
                    className={`flex w-full min-h-[52px] cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? "bg-[var(--surface-panel)] ring-1 ring-[var(--ink-primary)]"
                        : "hover:bg-[var(--surface-panel)]"
                    }`}
                  >
                    {track.artworkUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={track.artworkUrl}
                        alt={`Sampul ${track.title}`}
                        className="h-10 w-10 shrink-0 rounded-md object-cover bg-[var(--surface-muted)]"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--surface-muted)] text-[var(--ink-muted)]">
                        <Disc3 className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                        {track.title}
                      </p>
                      <p className="truncate text-xs text-[var(--ink-secondary)]">
                        {track.artist}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs text-[var(--ink-muted)]">
                      <span className="tabular-nums">{formatClock(track.durationSec)}</span>
                      {isSelected ? (
                        <Check className="h-4 w-4 text-[var(--accent-signal)]" aria-hidden="true" />
                      ) : null}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {/* 2. Audio Source */}
      <section aria-labelledby="audio-source-heading" className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
        <div className="flex items-center justify-between">
          <h2 id="audio-source-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
            Sumber audio lagu penuh
          </h2>
          {isLoadingYouTube ? (
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Mencocokkan audio penuh...
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pilih sumber audio">
          {(
            [
              {
                id: "youtube_full" as const,
                label: "Lagu full (YouTube)",
                icon: PlayCircle,
                disabled: !hasYouTubeFull && !isLoadingYouTube,
              },
              {
                id: "upload_audio" as const,
                label: "Upload MP3 sendiri",
                icon: FileAudio,
                disabled: false,
              },
              {
                id: "video_audio" as const,
                label: "Audio video upload",
                icon: Volume2,
                disabled: !hasVideoAudio,
              },
              {
                id: "mute" as const,
                label: "Tanpa audio",
                icon: VolumeX,
                disabled: false,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = audioSourceMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={item.disabled}
                onClick={() => onAudioSourceModeChange(item.id)}
                className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {audioSourceMode === "youtube_full" && youtubeTitle ? (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-xs">
            <span className="truncate text-[var(--ink-secondary)]">
              Audio: <strong className="font-medium text-[var(--ink-primary)]">{youtubeTitle}</strong>
            </span>
            {youtubeCandidateCount > 1 ? (
              <button
                type="button"
                onClick={onCycleYouTubeCandidate}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-medium text-[var(--ink-primary)] underline-offset-2 hover:underline"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Versi lain
              </button>
            ) : null}
          </div>
        ) : null}

        {audioSourceMode === "upload_audio" ? (
          <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="audio-file-upload"
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-muted)]"
              >
                <FileAudio className="h-4 w-4" aria-hidden="true" />
                <span>{uploadedAudioName ? "Ganti file audio" : "Pilih MP3 / M4A / WAV"}</span>
              </label>
              <input
                id="audio-file-upload"
                type="file"
                accept="audio/*"
                onChange={handleAudioInput}
                className="sr-only"
              />
              {uploadedAudioName ? (
                <button
                  type="button"
                  onClick={onClearUploadedAudio}
                  className="cursor-pointer text-xs font-medium text-[var(--ink-secondary)] underline-offset-2 hover:underline"
                >
                  Hapus
                </button>
              ) : null}
            </div>

            {uploadedAudioName ? (
              <p className="truncate text-xs font-medium text-[var(--ink-primary)]">
                {uploadedAudioName} ({formatClock(uploadedAudioDuration)}) — otomatis masuk ke MP4 saat export.
              </p>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">
                Unggah lagu MP3 penuhmu sendiri agar potongan 30 detik ikut membawa audio di dalam file MP4.
              </p>
            )}
          </div>
        ) : null}
      </section>

      {/* 3. Export Clip Window (Max 30 Seconds) & Fine-Tune Sync */}
      <section aria-labelledby="export-window-heading" className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="export-window-heading" className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)]">
            <Scissors className="h-4 w-4 text-[var(--accent-signal)]" aria-hidden="true" />
            <span>Potongan export (maks. 30 detik)</span>
          </h2>
          <span className="tabular-nums text-xs font-medium text-[var(--accent-signal)]">
            {formatClock(exportStartSec)} – {formatClock(exportEndSec)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="export-start-slider" className="font-medium text-[var(--ink-secondary)]">
                Mulai export di
              </label>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {formatClock(exportStartSec, true)}
              </span>
            </div>
            <input
              id="export-start-slider"
              type="range"
              min={0}
              max={Math.max(0, Math.floor(fullDurationSec - 2))}
              step={0.5}
              value={Math.min(fullDurationSec, exportStartSec)}
              onChange={(e) => onExportStartChange(Number(e.target.value))}
              className="studio-range"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="export-duration-slider" className="font-medium text-[var(--ink-secondary)]">
                Durasi export
              </label>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {exportDurationSec} detik
              </span>
            </div>
            <input
              id="export-duration-slider"
              type="range"
              min={5}
              max={30}
              step={1}
              value={exportDurationSec}
              onChange={(e) => onExportDurationChange(Number(e.target.value))}
              className="studio-range"
            />
          </div>
        </div>

        {/* Fine-tune sync trim (for slight YouTube intro differences) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Koreksi sinkron ({syncTrimSec >= 0 ? `+${syncTrimSec.toFixed(1)}d` : `${syncTrimSec.toFixed(1)}d`})
          </span>
          <div className="flex items-center gap-1">
            {[
              { label: "-1d", delta: -1 },
              { label: "-0.2d", delta: -0.2 },
              { label: "+0.2d", delta: 0.2 },
              { label: "+1d", delta: 1 },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => onNudgeSyncTrim(btn.delta)}
                className="min-h-[30px] min-w-[40px] cursor-pointer rounded-[6px] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-2 text-[11px] font-semibold tabular-nums text-[var(--ink-primary)] transition-colors hover:border-[var(--ink-primary)]"
              >
                {btn.label}
              </button>
            ))}
            {Math.abs(syncTrimSec) > 0.05 ? (
              <button
                type="button"
                onClick={onResetSyncTrim}
                className="min-h-[30px] cursor-pointer rounded-[6px] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* 4. Full Synced Lyrics List + Manual Editor */}
      <section aria-labelledby="lyrics-list-heading" className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="lyrics-list-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
            Daftar lirik penuh
          </h2>
          <div className="flex items-center gap-2">
            {isLoadingLyrics ? (
              <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Memuat...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-[var(--accent-signal)]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {lyricsSynced ? "Tersinkronisasi" : "Estimasi waktu"}
              </span>
            )}
            <button
              type="button"
              onClick={handleOpenEditor}
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)]"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{editorOpen ? "Tutup" : "Edit"}</span>
            </button>
          </div>
        </div>

        {editorOpen ? (
          <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3">
            <label htmlFor="manual-lyrics-textarea" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Edit lirik (format <code>[00:12.50] baris</code> atau teks biasa per baris)
            </label>
            <textarea
              id="manual-lyrics-textarea"
              rows={6}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-2.5 font-mono text-xs leading-relaxed text-[var(--ink-primary)] focus:border-[var(--ink-primary)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[36px] cursor-pointer rounded-[var(--radius-sm)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyManualLyrics}
                className="min-h-[36px] cursor-pointer rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-3.5 text-xs font-medium text-[var(--surface-panel)] transition-opacity hover:opacity-90"
              >
                Terapkan lirik
              </button>
            </div>
          </div>
        ) : null}

        {lyricsNotice ? (
          <p className="rounded-[var(--radius-sm)] bg-[var(--accent-signal-soft)] px-3 py-2 text-xs text-[var(--accent-signal)]">
            {lyricsNotice}
          </p>
        ) : null}

        <p className="text-xs text-[var(--ink-muted)]">
          Klik baris untuk lompat ke detik itu. Klik tombol kanan untuk jadikan awal potongan 30 detik.
        </p>

        <div
          className="max-h-60 space-y-1 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2"
          role="list"
          aria-label="Daftar baris lirik lagu penuh"
        >
          {lines.map((line) => {
            const isCurrentlySinging =
              activeTrackTime >= line.startSec && activeTrackTime < line.endSec;
            const inExportWindow = line.endSec > exportStartSec && line.startSec < exportEndSec;
            return (
              <div
                key={line.id}
                role="listitem"
                className={`flex min-h-[38px] items-center justify-between gap-1.5 rounded-[var(--radius-sm)] px-2 py-1 text-xs transition-colors ${
                  isCurrentlySinging
                    ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : inExportWindow
                      ? "bg-[var(--surface-panel)] text-[var(--ink-primary)] ring-1 ring-[var(--accent-signal)]/40"
                      : "text-[var(--ink-muted)] hover:bg-[var(--surface-panel)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onJumpToLyricLine(line)}
                  className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2.5 py-1 text-left"
                >
                  <span className="shrink-0 tabular-nums opacity-75">
                    {formatClock(line.startSec)}
                  </span>
                  <span className="truncate font-medium">{line.text}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetLineAsExportStart(line)}
                  title="Jadikan awal potongan export 30 detik"
                  className={`shrink-0 cursor-pointer rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                    isCurrentlySinging
                      ? "bg-white/15 text-white hover:bg-white/25"
                      : "bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:bg-[var(--ink-primary)] hover:text-[var(--surface-panel)]"
                  }`}
                >
                  Awal 30d
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
