"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  ChevronDown,
  Disc3,
  FileAudio,
  Headphones,
  Loader2,
  PenLine,
  PlayCircle,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  AudioSourceMode,
  LyricLine,
  PlatformSource,
  TrackCandidate,
} from "@/types/symphonia";
import type { ClipRecommendation } from "@/lib/highlights";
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
  manualSyncArmed: boolean;
  onToggleManualSyncArmed: () => void;
}

export function LyricsTab({
  query,
  onQueryChange,
  onSearchSubmit,
  isSearching,
  searchError,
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
  manualSyncArmed,
  onToggleManualSyncArmed,
}: LyricsTabProps) {
  const [resultsExpanded, setResultsExpanded] = useState(true);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [showAllInPreview, setShowAllInPreview] = useState(false);
  const [draftText, setDraftText] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setResultsExpanded(true);
    onSearchSubmit();
  };

  const handlePickTrack = (track: TrackCandidate) => {
    setResultsExpanded(false);
    onSelectTrack(track);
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

  const isPreview30s = audioSourceMode === "preview_30s";
  const isOffsetSyncedMode = isPreview30s || audioSourceMode === "video_audio";
  const lyricWindowStart = isOffsetSyncedMode ? previewLyricStartSec + exportStartSec : exportStartSec;
  const lyricWindowEnd = lyricWindowStart + exportDurationSec;
  const activeTrackTime =
    (isOffsetSyncedMode ? previewLyricStartSec : 0) + currentPlayTimeSec + syncTrimSec;

  const preview30sLines = isPreview30s
    ? lines.filter(
        (l) =>
          l.startSec >= previewLyricStartSec - 0.5 &&
          l.startSec < previewLyricStartSec + 29.8,
      )
    : lines;

  const visibleLines =
    isPreview30s && !manualSyncArmed && !showAllInPreview && preview30sLines.length > 0
      ? preview30sLines
      : lines;

  const audioModeLabel =
    audioSourceMode === "preview_30s"
      ? "Audio 30d"
      : audioSourceMode === "youtube_full"
        ? "YouTube Full"
        : audioSourceMode === "upload_audio"
          ? "MP3"
          : audioSourceMode === "video_audio"
            ? "Audio Video"
            : "Bisu";

  return (
    <div className="space-y-5">
      {/* 1. Clean Search Input */}
      <div className="space-y-2.5">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <label htmlFor="song-query-input" className="sr-only">
              Cari lagu atau tempel link Spotify dan YouTube Music
            </label>
            <input
              id="song-query-input"
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Cari lagu atau paste link Spotify / YT..."
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] pl-10 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] focus:border-[var(--ink-primary)] focus:bg-[var(--surface-panel)]"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || !query.trim()}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-[var(--ink-primary)] px-4 text-xs font-semibold text-[var(--surface-panel)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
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

        {/* Selected Track Pill (clean summary once picked) */}
        {selectedTrack && !resultsExpanded ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--surface-canvas)] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {selectedTrack.artworkUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedTrack.artworkUrl}
                  alt={selectedTrack.title}
                  className="h-10 w-10 shrink-0 rounded-lg object-cover bg-[var(--surface-muted)]"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-muted)] text-[var(--ink-muted)]">
                  <Disc3 className="h-4 w-4" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                  {selectedTrack.title}
                </p>
                <p className="truncate text-xs text-[var(--ink-muted)]">
                  {selectedTrack.artist}
                </p>
              </div>
            </div>
            {candidates.length > 1 ? (
              <button
                type="button"
                onClick={() => setResultsExpanded(true)}
                className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
              >
                Ganti
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Search Results Dropdown */}
        {candidates.length > 0 && resultsExpanded ? (
          <div className="space-y-1">
            {selectedTrack ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setResultsExpanded(false)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  Tutup hasil
                </button>
              </div>
            ) : null}
            <ul
              aria-label="Hasil pencarian"
              className="max-h-52 space-y-1 overflow-y-auto rounded-[var(--radius-md)] bg-[var(--surface-canvas)] p-1.5"
            >
              {candidates.map((track) => {
                const active = selectedTrack?.id === track.id;
                return (
                  <li key={track.id}>
                    <button
                      type="button"
                      onClick={() => handlePickTrack(track)}
                      className={`flex w-full min-h-[48px] cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left transition-colors ${
                        active
                          ? "bg-[var(--surface-panel)] ring-1 ring-[var(--ink-primary)]"
                          : "hover:bg-[var(--surface-panel)]"
                      }`}
                    >
                      {track.artworkUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={track.artworkUrl}
                          alt={track.title}
                          className="h-9 w-9 shrink-0 rounded-md object-cover bg-[var(--surface-muted)]"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--surface-muted)] text-[var(--ink-muted)]">
                          <Disc3 className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-[var(--ink-muted)]">
                          {track.artist}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] tabular-nums text-[var(--ink-muted)]">
                        {formatClock(track.durationSec)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      {/* 2. Reff Recommendations + Clip Start & Duration (always visible, clean & compact) */}
      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        {recommendations.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rekomendasi klip">
            {recommendations.map((rec) => {
              const active = Math.abs(exportStartSec - rec.startSec) < 0.9;
              return (
                <button
                  key={rec.id}
                  type="button"
                  title={`${rec.label} — "${rec.previewText}"`}
                  onClick={() => onApplyRecommendation(rec)}
                  className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                      : "bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{rec.label}</span>
                  <span className="tabular-nums opacity-70">{formatClock(rec.startSec)}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <label htmlFor="export-start-slider" className="text-[var(--ink-muted)]">
                Mulai klip
              </label>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {formatClock(exportStartSec, true)}
              </span>
            </div>
            <input
              id="export-start-slider"
              type="range"
              min={0}
              max={Math.max(0, Math.floor(fullDurationSec - 5))}
              step={0.5}
              value={Math.min(Math.max(0, fullDurationSec - 5), exportStartSec)}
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
              max={
                isPreview30s
                  ? Math.max(5, Math.min(30, Math.floor(fullDurationSec - exportStartSec)))
                  : 30
              }
              step={1}
              value={exportDurationSec}
              onChange={(e) => onExportDurationChange(Number(e.target.value))}
              className="studio-range"
            />
          </div>
        </div>
      </div>

      {/* 3. Clean Lyrics List */}
      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            {manualSyncArmed
              ? "Tap baris saat dinyanyikan"
              : isPreview30s
                ? `Lirik dalam klip 30d (${preview30sLines.length})`
                : "Lirik"}
          </span>
          <div className="flex items-center gap-1.5">
            {isLoadingLyrics ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-muted)]" aria-hidden="true" />
            ) : null}
            {isPreview30s && !manualSyncArmed && lines.length > preview30sLines.length ? (
              <button
                type="button"
                onClick={() => setShowAllInPreview((prev) => !prev)}
                className="inline-flex min-h-[28px] cursor-pointer items-center rounded-md px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]"
              >
                {showAllInPreview ? "Klip 30d" : `Semua (${lines.length})`}
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleOpenEditor}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]"
            >
              <PenLine className="h-3 w-3" aria-hidden="true" />
              <span>{editorOpen ? "Tutup" : "Edit"}</span>
            </button>
          </div>
        </div>

        {editorOpen ? (
          <div className="space-y-2 rounded-[var(--radius-md)] bg-[var(--surface-canvas)] p-2.5">
            <label htmlFor="manual-lyrics-textarea" className="sr-only">
              Edit lirik
            </label>
            <textarea
              id="manual-lyrics-textarea"
              rows={6}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-2.5 font-mono text-xs leading-relaxed text-[var(--ink-primary)] focus:border-[var(--ink-primary)]"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[32px] cursor-pointer rounded-md px-3 text-xs text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyManualLyrics}
                className="min-h-[32px] cursor-pointer rounded-md bg-[var(--ink-primary)] px-3 text-xs font-medium text-[var(--surface-panel)]"
              >
                Simpan
              </button>
            </div>
          </div>
        ) : null}

        {lyricsNotice ? (
          <p className="rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
            {lyricsNotice}
          </p>
        ) : null}

        <div
          className="max-h-60 space-y-0.5 overflow-y-auto rounded-[var(--radius-md)] bg-[var(--surface-canvas)] p-1.5"
          role="list"
          aria-label="Baris lirik"
        >
          {visibleLines.map((line) => {
            const isCurrentlySinging =
              activeTrackTime >= line.startSec && activeTrackTime < line.endSec;
            const inExportWindow =
              line.endSec > lyricWindowStart && line.startSec < lyricWindowEnd;
            const rel30Sec = line.startSec - previewLyricStartSec;
            const isInside30sClip = isPreview30s && rel30Sec >= -0.5 && rel30Sec < 29.8;
            const displayClock =
              isPreview30s && !manualSyncArmed && isInside30sClip
                ? formatClock(Math.max(0, rel30Sec))
                : formatClock(line.startSec);

            return (
              <div
                key={line.id}
                role="listitem"
                className={`flex min-h-[38px] items-center justify-between gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-0.5 text-xs transition-colors ${
                  isCurrentlySinging
                    ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : inExportWindow
                      ? "bg-[var(--surface-panel)] text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:bg-[var(--surface-panel)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onJumpToLyricLine(line)}
                  className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2.5 py-1 text-left"
                >
                  <span className="shrink-0 tabular-nums opacity-65">{displayClock}</span>
                  <span className="truncate font-medium">{line.text}</span>
                </button>
                {(isPreview30s && manualSyncArmed) || audioSourceMode === "video_audio" ? (
                  isPlaying && !isCurrentlySinging ? (
                    <button
                      type="button"
                      onClick={() => onJumpToLyricLine(line)}
                      className="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-signal)] hover:bg-[var(--accent-signal-soft)]"
                    >
                      Pas
                    </button>
                  ) : null
                ) : !isPreview30s || isInside30sClip ? (
                  <button
                    type="button"
                    onClick={() => onSetLineAsExportStart(line)}
                    aria-label={`Mulai klip dari ${line.text}`}
                    title="Mulai klip dari baris ini"
                    className={`shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      isCurrentlySinging
                        ? "bg-white/15 text-white hover:bg-white/25"
                        : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    Awal
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Progressive Disclosure: Audio Source & Fine Sync Drawer */}
      <div className="border-t border-[var(--border-subtle)] pt-3">
        <button
          type="button"
          onClick={() => setAdvancedOpen((prev) => !prev)}
          aria-expanded={advancedOpen}
          className="flex min-h-[38px] w-full cursor-pointer items-center justify-between rounded-[var(--radius-sm)] px-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <span className="flex items-center gap-2">
            <span>Audio & sinkron</span>
            <span className="rounded-full bg-[var(--surface-canvas)] px-2 py-0.5 text-[11px] text-[var(--ink-primary)]">
              {audioModeLabel}
            </span>
            {isLoadingYouTube ? (
              <Loader2 className="h-3 w-3 animate-spin text-[var(--ink-muted)]" aria-hidden="true" />
            ) : null}
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${advancedOpen ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {advancedOpen ? (
          <div className="mt-3 space-y-3.5 rounded-[var(--radius-md)] bg-[var(--surface-canvas)] p-3">
            {/* 5-way Audio Source (30d AI-synced first as universal mobile+desktop default) */}
            <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Sumber audio">
              {(
                [
                  {
                    id: "preview_30s" as const,
                    label: "30d",
                    icon: Headphones,
                    disabled: !hasPreviewAudio,
                  },
                  {
                    id: "youtube_full" as const,
                    label: "Full",
                    icon: PlayCircle,
                    disabled: !hasYouTubeFull && !isLoadingYouTube,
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
                    className={`flex min-h-[38px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[var(--radius-sm)] text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                      active
                        ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                        : "bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {audioSourceMode === "youtube_full" && youtubeTitle ? (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-[var(--ink-muted)]">{youtubeTitle}</span>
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
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="audio-file-upload"
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] px-3 text-xs font-medium text-[var(--ink-primary)] ring-1 ring-[var(--border-subtle)] hover:ring-[var(--ink-primary)]"
                >
                  <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploadedAudioName ? "Ganti MP3" : "Pilih MP3"}</span>
                </label>
                <input
                  id="audio-file-upload"
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioInput}
                  className="sr-only"
                />
                {uploadedAudioName ? (
                  <div className="flex min-w-0 items-center gap-2 text-[11px]">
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

            {/* Fine sync nudge + optional manual tap-sync */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--ink-muted)]">
                Geser ({syncTrimSec >= 0 ? `+${syncTrimSec.toFixed(1)}d` : `${syncTrimSec.toFixed(1)}d`})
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
                    className="min-h-[28px] min-w-[36px] cursor-pointer rounded bg-[var(--surface-panel)] px-1.5 text-[11px] font-medium tabular-nums text-[var(--ink-primary)] ring-1 ring-[var(--border-subtle)] hover:ring-[var(--ink-primary)]"
                  >
                    {btn.label}
                  </button>
                ))}
                {Math.abs(syncTrimSec) > 0.05 ? (
                  <button
                    type="button"
                    onClick={onResetSyncTrim}
                    className="min-h-[28px] cursor-pointer px-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    Reset
                  </button>
                ) : null}
              </div>
            </div>

            {isPreview30s ? (
              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px]">
                <span className="text-[var(--ink-muted)]">
                  {manualSyncArmed
                    ? "Mode sync manual aktif — tap baris lirik saat dinyanyikan."
                    : "Atur ulang titik mulai secara manual?"}
                </span>
                <button
                  type="button"
                  onClick={onToggleManualSyncArmed}
                  className={`shrink-0 cursor-pointer rounded px-2 py-1 font-medium transition-colors ${
                    manualSyncArmed
                      ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                      : "bg-[var(--surface-panel)] text-[var(--ink-primary)] ring-1 ring-[var(--border-subtle)] hover:ring-[var(--ink-primary)]"
                  }`}
                >
                  {manualSyncArmed ? "Selesai" : "Sync manual"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
