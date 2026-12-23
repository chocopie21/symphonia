"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  Check,
  Disc3,
  FileAudio,
  Headphones,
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
import type { ClipRecommendation } from "@/lib/highlights";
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
  recommendations: ClipRecommendation[];
  onApplyRecommendation: (rec: ClipRecommendation) => void;
  audioSourceMode: AudioSourceMode;
  onAudioSourceModeChange: (mode: AudioSourceMode) => void;
  hasYouTubeFull: boolean;
  hasPreviewAudio: boolean;
  hasVideoAudio: boolean;
  uploadedAudioName: string | null;
  uploadedAudioDuration: number;
  onUploadAudioFile: (file: File) => void;
  onClearUploadedAudio: () => void;
  isPlaying: boolean;
  currentPlayTimeSec: number;
  previewLyricStartSec: number;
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
  recommendations,
  onApplyRecommendation,
  audioSourceMode,
  onAudioSourceModeChange,
  hasYouTubeFull,
  hasPreviewAudio,
  hasVideoAudio,
  uploadedAudioName,
  uploadedAudioDuration,
  onUploadAudioFile,
  onClearUploadedAudio,
  isPlaying,
  currentPlayTimeSec,
  previewLyricStartSec,
}: LyricsTabProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftText, setDraftText] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit();
  };

  const handleOpenEditor = () => {
    if (!editorOpen) setDraftText(serializeLinesToLrc(lines));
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
    if (file) onUploadAudioFile(file);
    e.target.value = "";
  };

  const exportEndSec = Math.min(fullDurationSec, exportStartSec + exportDurationSec);
  const isOffsetSyncedMode = audioSourceMode === "preview_30s" || audioSourceMode === "video_audio";
  const lyricWindowStart = isOffsetSyncedMode ? previewLyricStartSec + exportStartSec : exportStartSec;
  const lyricWindowEnd = lyricWindowStart + exportDurationSec;
  const activeTrackTime =
    (isOffsetSyncedMode ? previewLyricStartSec : 0) + currentPlayTimeSec + syncTrimSec;

  return (
    <div className="space-y-5">
      {/* 1. Song Search / Link */}
      <section aria-labelledby="song-search-heading" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            id="song-search-heading"
            htmlFor="song-query-input"
            className="text-xs font-semibold text-[var(--ink-secondary)]"
          >
            Lagu
          </label>
          {detectedPlatform && detectedPlatform !== "search" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-signal-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-signal)]">
              <Link2 className="h-3 w-3" aria-hidden="true" />
              {detectedPlatform === "spotify" ? "Spotify" : "YT Music"}
            </span>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <input
              id="song-query-input"
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Link Spotify, YT Music, atau judul..."
              className="h-10 w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] focus:border-[var(--ink-primary)]"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || !query.trim()}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-4 text-xs font-semibold text-[var(--surface-panel)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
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
        ) : null}

        {candidates.length > 0 ? (
          <ul
            aria-label="Hasil pencarian"
            className="max-h-48 space-y-1 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-1.5"
          >
            {candidates.map((track) => {
              const isSelected = selectedTrack?.id === track.id;
              return (
                <li key={track.id}>
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track)}
                    className={`flex w-full min-h-[46px] cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-left transition-colors ${
                      isSelected
                        ? "bg-[var(--surface-panel)] ring-1 ring-[var(--ink-primary)]"
                        : "hover:bg-[var(--surface-panel)]"
                    }`}
                  >
                    {track.artworkUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={track.artworkUrl}
                        alt={track.title}
                        className="h-9 w-9 shrink-0 rounded object-cover bg-[var(--surface-muted)]"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-[var(--surface-muted)] text-[var(--ink-muted)]">
                        <Disc3 className="h-4 w-4" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--ink-primary)]">
                        {track.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--ink-muted)]">
                        {track.artist}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                      <span className="tabular-nums">{formatClock(track.durationSec)}</span>
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
                      ) : null}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {/* 2. Audio Source (Compact 1-row 4-way selector) */}
      <section aria-labelledby="audio-source-heading" className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex items-center justify-between">
          <h2 id="audio-source-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
            Audio
          </h2>
          {isLoadingYouTube ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-muted)]" aria-hidden="true" />
          ) : null}
        </div>

        <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Sumber audio">
          {(
            [
              {
                id: "youtube_full" as const,
                label: "Full",
                icon: PlayCircle,
                disabled: !hasYouTubeFull && !isLoadingYouTube,
              },
              {
                id: "preview_30s" as const,
                label: "30d",
                icon: Headphones,
                disabled: !hasPreviewAudio,
              },
              {
                id: "upload_audio" as const,
                label: "MP3",
                icon: FileAudio,
                disabled: false,
              },
              {
                id: "video_audio" as const,
                label: "Video",
                icon: Volume2,
                disabled: !hasVideoAudio,
              },
              {
                id: "mute" as const,
                label: "Bisu",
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
                className={`flex min-h-[40px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[var(--radius-sm)] border px-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {isOffsetSyncedMode ? (
          <p className="rounded-[var(--radius-sm)] bg-[var(--accent-signal-soft)] px-2.5 py-1.5 text-[11px] text-[var(--accent-signal)]">
            Putar lalu tap baris lirik yang sedang dinyanyikan — hasil MP4 langsung 100% sinkron.
          </p>
        ) : null}

        {audioSourceMode === "youtube_full" && youtubeTitle ? (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-[11px]">
            <span className="truncate text-[var(--ink-secondary)]">{youtubeTitle}</span>
            {youtubeCandidateCount > 1 ? (
              <button
                type="button"
                onClick={onCycleYouTubeCandidate}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-medium text-[var(--ink-primary)] hover:underline"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Ganti
              </button>
            ) : null}
          </div>
        ) : null}

        {audioSourceMode === "upload_audio" ? (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5">
            <label
              htmlFor="audio-file-upload"
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
            >
              <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{uploadedAudioName ? "Ganti MP3" : "Pilih MP3 / M4A"}</span>
            </label>
            <input
              id="audio-file-upload"
              type="file"
              accept="audio/*"
              onChange={handleAudioInput}
              className="sr-only"
            />
            {uploadedAudioName ? (
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <span className="truncate text-[var(--ink-secondary)]">
                  {uploadedAudioName} ({formatClock(uploadedAudioDuration)})
                </span>
                <button
                  type="button"
                  onClick={onClearUploadedAudio}
                  className="shrink-0 cursor-pointer text-[var(--danger)] hover:underline"
                >
                  Hapus
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* 3. Export Clip Window (Max 30s) & Sync Trim */}
      <section aria-labelledby="export-window-heading" className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="export-window-heading" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
            <Scissors className="h-3.5 w-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
            <span>Klip (maks. 30d)</span>
          </h2>
          <span className="tabular-nums text-xs font-medium text-[var(--ink-primary)]">
            {formatClock(exportStartSec)} – {formatClock(exportEndSec)}
          </span>
        </div>

        {recommendations.length > 0 && !isOffsetSyncedMode ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rekomendasi reff dan beat">
            {recommendations.map((rec) => {
              const active = Math.abs(exportStartSec - rec.startSec) < 1.2;
              return (
                <button
                  key={rec.id}
                  type="button"
                  title={`${rec.label} (${formatClock(rec.startSec)}, ${rec.durationSec}d) — "${rec.previewText}"`}
                  onClick={() => onApplyRecommendation(rec)}
                  className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:border-[var(--ink-primary)]"
                  }`}
                >
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{rec.label}</span>
                  <span className="tabular-nums opacity-75">{formatClock(rec.startSec)}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <label htmlFor="export-start-slider" className="text-[var(--ink-muted)]">
                Mulai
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
            <div className="flex justify-between text-[11px]">
              <label htmlFor="export-duration-slider" className="text-[var(--ink-muted)]">
                Durasi
              </label>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {exportDurationSec}d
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

        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] px-2.5 py-1.5">
          <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
            Sinkron ({syncTrimSec >= 0 ? `+${syncTrimSec.toFixed(1)}d` : `${syncTrimSec.toFixed(1)}d`})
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
                className="min-h-[28px] min-w-[38px] cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-1.5 text-[11px] font-medium tabular-nums text-[var(--ink-primary)] hover:border-[var(--ink-primary)]"
              >
                {btn.label}
              </button>
            ))}
            {Math.abs(syncTrimSec) > 0.05 ? (
              <button
                type="button"
                onClick={onResetSyncTrim}
                className="min-h-[28px] cursor-pointer px-1.5 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* 4. Synced Lyrics List */}
      <section aria-labelledby="lyrics-list-heading" className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="lyrics-list-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
            Lirik
          </h2>
          <div className="flex items-center gap-2">
            {isLoadingLyrics ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-muted)]" aria-hidden="true" />
            ) : null}
            <button
              type="button"
              onClick={handleOpenEditor}
              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
            >
              <PenLine className="h-3 w-3" aria-hidden="true" />
              <span>{editorOpen ? "Tutup" : "Edit"}</span>
            </button>
          </div>
        </div>

        {editorOpen ? (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5">
            <label htmlFor="manual-lyrics-textarea" className="sr-only">
              Editor teks lirik
            </label>
            <textarea
              id="manual-lyrics-textarea"
              rows={6}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-2 font-mono text-xs leading-relaxed text-[var(--ink-primary)] focus:border-[var(--ink-primary)]"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[34px] cursor-pointer rounded-[var(--radius-sm)] px-3 text-xs text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyManualLyrics}
                className="min-h-[34px] cursor-pointer rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-3 text-xs font-medium text-[var(--surface-panel)]"
              >
                Simpan
              </button>
            </div>
          </div>
        ) : null}

        {lyricsNotice ? (
          <p className="rounded-[var(--radius-sm)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)]">
            {lyricsNotice}
          </p>
        ) : null}

        <div
          className="max-h-60 space-y-1 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-1.5"
          role="list"
          aria-label="Baris lirik"
        >
          {lines.map((line) => {
            const isCurrentlySinging =
              activeTrackTime >= line.startSec && activeTrackTime < line.endSec;
            const inExportWindow =
              line.endSec > lyricWindowStart && line.startSec < lyricWindowEnd;
            return (
              <div
                key={line.id}
                role="listitem"
                className={`flex min-h-[36px] items-center justify-between gap-1.5 rounded-[var(--radius-sm)] px-2 py-0.5 text-xs transition-colors ${
                  isCurrentlySinging
                    ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : inExportWindow
                      ? "bg-[var(--surface-panel)] text-[var(--ink-primary)] ring-1 ring-[var(--accent-signal)]/35"
                      : "text-[var(--ink-muted)] hover:bg-[var(--surface-panel)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onJumpToLyricLine(line)}
                  className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 py-1 text-left"
                >
                  <span className="shrink-0 tabular-nums opacity-70">
                    {formatClock(line.startSec)}
                  </span>
                  <span className="truncate font-medium">{line.text}</span>
                </button>
                {isOffsetSyncedMode ? (
                  <button
                    type="button"
                    onClick={() => onJumpToLyricLine(line)}
                    className={`shrink-0 cursor-pointer rounded px-1.5 py-1 text-[10px] font-medium transition-colors ${
                      isCurrentlySinging
                        ? "bg-white/15 text-white"
                        : "bg-[var(--accent-signal-soft)] text-[var(--accent-signal)] hover:bg-[var(--ink-primary)] hover:text-[var(--surface-panel)]"
                    }`}
                  >
                    {isPlaying ? "Pas di sini" : "Mulai sini"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSetLineAsExportStart(line)}
                    aria-label={`Mulai klip dari ${line.text}`}
                    title="Mulai klip dari sini"
                    className={`shrink-0 cursor-pointer rounded px-1.5 py-1 text-[10px] font-medium transition-colors ${
                      isCurrentlySinging
                        ? "bg-white/15 text-white hover:bg-white/25"
                        : "bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:bg-[var(--ink-primary)] hover:text-[var(--surface-panel)]"
                    }`}
                  >
                    Awal
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
