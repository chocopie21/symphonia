"use client";

import type { BackgroundMode, ReadabilityBoostMode, TypographyConfig } from "@/types/symphonia";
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
}: TypographyTabProps) {
  return (
    <div className="space-y-5">
      {/* 1. Reveal Mode */}
      <section aria-labelledby="reveal-mode-heading" className="space-y-2">
        <h2 id="reveal-mode-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
          Animasi
        </h2>
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Animasi lirik">
          {(
            [
              { id: "syllable" as const, label: "Suku kata" },
              { id: "word" as const, label: "Per kata" },
              { id: "line" as const, label: "Per baris" },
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
                className={`min-h-[40px] cursor-pointer rounded-[var(--radius-sm)] border text-xs font-medium transition-colors ${
                  active
                    ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Font Face */}
      <section aria-labelledby="font-select-heading" className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
        <h2 id="font-select-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
          Font
        </h2>
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Pilih font">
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
                className={`min-h-[42px] cursor-pointer rounded-[var(--radius-sm)] border px-3 text-left text-sm font-medium transition-colors ${
                  active
                    ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
                style={{ fontFamily: font.canvasFamily }}
              >
                {font.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Box & Letter Proportions */}
      <section aria-labelledby="box-controls-heading" className="space-y-3.5 border-t border-[var(--border-subtle)] pt-4">
        <h2 id="box-controls-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
          Kotak & huruf
        </h2>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <label htmlFor="box-scale-slider" className="text-[var(--ink-secondary)]">
                Ukuran kotak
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
                    className={`min-h-[30px] cursor-pointer rounded-[6px] border text-[11px] font-medium transition-colors ${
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <label htmlFor="soft-blur-slider" className="text-[var(--ink-secondary)]">
                  Soft blur
                </label>
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {typography.softBlur.toFixed(1)}px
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

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <label htmlFor="box-padding-slider" className="text-[var(--ink-secondary)]">
                  Padding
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
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]">
            <span>Justify</span>
            <input
              type="checkbox"
              checked={typography.justified}
              onChange={(e) =>
                onTypographyChange({ ...typography, justified: e.target.checked })
              }
              className="h-4 w-4 cursor-pointer accent-[var(--ink-primary)]"
            />
          </label>
          <label className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]">
            <span>Ramping</span>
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

      {/* 4. Auto-Contrast & Readability */}
      <section aria-labelledby="contrast-heading" className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <h2 id="contrast-heading" className="text-xs font-semibold text-[var(--ink-secondary)]">
          Warna teks
        </h2>

        <label className="flex min-h-[42px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]">
          <span>Auto kontras</span>
          <input
            type="checkbox"
            checked={typography.autoContrast}
            onChange={(e) =>
              onTypographyChange({ ...typography, autoContrast: e.target.checked })
            }
            className="h-4 w-4 cursor-pointer accent-[var(--ink-primary)]"
          />
        </label>

        {!typography.autoContrast ? (
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3 py-2 text-xs">
            <label htmlFor="manual-text-color" className="text-[var(--ink-secondary)]">
              Warna manual
            </label>
            <input
              id="manual-text-color"
              type="color"
              value={typography.manualTextColor}
              onChange={(e) =>
                onTypographyChange({ ...typography, manualTextColor: e.target.value })
              }
              className="h-7 w-10 cursor-pointer rounded border border-[var(--border-strong)]"
            />
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Efek bayangan teks">
          {(
            [
              { id: "none" as ReadabilityBoostMode, label: "Polos" },
              { id: "shadow" as ReadabilityBoostMode, label: "Shadow" },
              { id: "backdrop" as ReadabilityBoostMode, label: "Glow" },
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
                className={`min-h-[38px] cursor-pointer rounded-[var(--radius-sm)] border text-xs font-medium transition-colors ${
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
      </section>
    </div>
  );
}
