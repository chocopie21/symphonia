"use client";

import type { BackgroundMode, ReadabilityBoostMode, RevealMode, TypographyConfig } from "@/types/symphonia";
import { LYRIC_FONTS } from "@/lib/presets";

interface TypographyTabProps {
  typography: TypographyConfig;
  onTypographyChange: (next: TypographyConfig) => void;
  backgroundMode: BackgroundMode;
  detectedTextColor: string;
  detectedIsLightBg: boolean;
}

export function TypographyTab({
  typography,
  onTypographyChange,
  backgroundMode,
  detectedTextColor,
  detectedIsLightBg,
}: TypographyTabProps) {
  const isMediaBg = backgroundMode === "video" || backgroundMode === "image";

  return (
    <div className="space-y-6">
      {/* 1. Reveal Cadence */}
      <section aria-labelledby="reveal-mode-heading" className="space-y-2.5">
        <h2 id="reveal-mode-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
          Animasi kemunculan teks
        </h2>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Pilih gaya kemunculan lirik">
          {(
            [
              { id: "syllable" as const, label: "Suku kata", hint: "sto → story?" },
              { id: "word" as const, label: "Per kata", hint: "How did this" },
              { id: "line" as const, label: "Per baris", hint: "Satu bait utuh" },
            ] as const
          ).map((item) => {
            const active = typography.revealMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onTypographyChange({ ...typography, revealMode: item.id })}
                className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-[var(--radius-sm)] border px-2 py-2 text-center transition-colors ${
                  active
                    ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span className="text-xs font-semibold">{item.label}</span>
                <span className={`text-[11px] ${active ? "opacity-80" : "text-[var(--ink-muted)]"}`}>
                  {item.hint}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Font Face */}
      <section aria-labelledby="font-select-heading" className="space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
        <h2 id="font-select-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
          Tipografi kotak 1:1
        </h2>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pilih font lirik">
          {LYRIC_FONTS.map((font) => {
            const active = typography.fontId === font.id;
            return (
              <button
                key={font.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  onTypographyChange({
                    ...typography,
                    fontId: font.id,
                    condensed: font.defaultCondensed,
                  })
                }
                className={`flex min-h-[58px] cursor-pointer flex-col justify-center rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors ${
                  active
                    ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span className="text-sm font-medium" style={{ fontFamily: font.canvasFamily }}>
                  {font.label}
                </span>
                <span className={`text-[11px] ${active ? "opacity-80" : "text-[var(--ink-muted)]"}`}>
                  {font.caption}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Square Box Proportions & Soft Blur */}
      <section aria-labelledby="box-controls-heading" className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
        <h2 id="box-controls-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
          Proporsi & tekstur huruf
        </h2>

        <div className="space-y-3.5">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <label htmlFor="soft-blur-slider" className="font-medium text-[var(--ink-secondary)]">
                Soft blur (efek kamera halus)
              </label>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {typography.softBlur.toFixed(1)} px
              </span>
            </div>
            <input
              id="soft-blur-slider"
              type="range"
              min={0}
              max={2.4}
              step={0.1}
              value={typography.softBlur}
              onChange={(e) =>
                onTypographyChange({ ...typography, softBlur: Number(e.target.value) })
              }
              className="studio-range"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <label htmlFor="box-scale-slider" className="font-medium text-[var(--ink-secondary)]">
                Ukuran kotak 1:1
              </label>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {Math.round(typography.boxScale * 100)}%
              </span>
            </div>
            <input
              id="box-scale-slider"
              type="range"
              min={0.25}
              max={1}
              step={0.01}
              value={typography.boxScale}
              onChange={(e) =>
                onTypographyChange({ ...typography, boxScale: Number(e.target.value) })
              }
              className="studio-range"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: "Kecil", value: 0.38 },
                { label: "Sedang", value: 0.6 },
                { label: "Besar", value: 0.8 },
                { label: "Penuh", value: 0.94 },
              ].map((preset) => {
                const active = Math.abs(typography.boxScale - preset.value) < 0.03;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onTypographyChange({ ...typography, boxScale: preset.value })}
                    className={`min-h-[32px] cursor-pointer rounded-[6px] border text-[11px] font-medium transition-colors ${
                      active
                        ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <label htmlFor="box-padding-slider" className="font-medium text-[var(--ink-secondary)]">
                Margin dalam kotak
              </label>
              <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                {Math.round(typography.boxPadding * 100)}%
              </span>
            </div>
            <input
              id="box-padding-slider"
              type="range"
              min={0.05}
              max={0.18}
              step={0.01}
              value={typography.boxPadding}
              onChange={(e) =>
                onTypographyChange({ ...typography, boxPadding: Number(e.target.value) })
              }
              className="studio-range"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]">
            <span>Rata kanan-kiri</span>
            <input
              type="checkbox"
              checked={typography.justified}
              onChange={(e) =>
                onTypographyChange({ ...typography, justified: e.target.checked })
              }
              className="h-4 w-4 cursor-pointer accent-[var(--ink-primary)]"
            />
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]">
            <span>Huruf ramping</span>
            <input
              type="checkbox"
              checked={typography.condensed}
              onChange={(e) =>
                onTypographyChange({ ...typography, condensed: e.target.checked })
              }
              className="h-4 w-4 cursor-pointer accent-[var(--ink-primary)]"
            />
          </label>
        </div>
      </section>

      {/* 4. Dynamic Auto-Contrast & Readability Boost */}
      <section aria-labelledby="contrast-heading" className="space-y-3.5 border-t border-[var(--border-subtle)] pt-5">
        <h2 id="contrast-heading" className="text-sm font-semibold text-[var(--ink-primary)]">
          Warna teks & kontras dinamis
        </h2>

        <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3.5">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-[var(--ink-primary)]">
              Warna teks otomatis adaptif
            </span>
            <span className="block text-xs text-[var(--ink-muted)]">
              Mengubah teks hitam atau putih secara otomatis mengikuti kecerahan latar dan setiap frame video.
            </span>
          </div>
          <input
            type="checkbox"
            checked={typography.autoContrast}
            onChange={(e) =>
              onTypographyChange({ ...typography, autoContrast: e.target.checked })
            }
            className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[var(--ink-primary)]"
          />
        </label>

        {typography.autoContrast ? (
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3 py-2 text-xs">
            <span className="text-[var(--ink-secondary)]">Status deteksi saat ini</span>
            <span className="inline-flex items-center gap-2 font-medium text-[var(--ink-primary)]">
              <span
                className="inline-block h-3.5 w-3.5 rounded-full border border-[var(--border-strong)]"
                style={{ backgroundColor: detectedTextColor }}
                aria-hidden="true"
              />
              {detectedIsLightBg ? "Latar terang → teks gelap" : "Latar gelap → teks putih"}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3 py-2.5 text-xs">
            <label htmlFor="manual-text-color" className="font-medium text-[var(--ink-secondary)]">
              Warna teks manual
            </label>
            <input
              id="manual-text-color"
              type="color"
              value={typography.manualTextColor}
              onChange={(e) =>
                onTypographyChange({ ...typography, manualTextColor: e.target.value })
              }
              className="h-8 w-12 cursor-pointer rounded border border-[var(--border-strong)]"
            />
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Bantuan keterbacaan di video / foto
            </span>
            {!isMediaBg ? (
              <span className="text-[11px] text-[var(--ink-muted)]">Aktif saat mode Foto/Video</span>
            ) : null}
          </div>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Bantuan keterbacaan teks">
            {(
              [
                { id: "none" as ReadabilityBoostMode, label: "Polos" },
                { id: "shadow" as ReadabilityBoostMode, label: "Bayangan halus" },
                { id: "backdrop" as ReadabilityBoostMode, label: "Latar lembut" },
              ] as const
            ).map((opt) => {
              const active = typography.readabilityBoost === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    onTypographyChange({ ...typography, readabilityBoost: opt.id })
                  }
                  className={`min-h-[40px] cursor-pointer rounded-[var(--radius-sm)] border px-2 text-xs font-medium transition-colors ${
                    active
                      ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
