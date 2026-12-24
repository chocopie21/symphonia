"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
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
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="space-y-5">
      {/* 1. Reveal Animation */}
      <div className="grid grid-cols-3 gap-1.5 rounded-[var(--radius-md)] bg-[var(--surface-canvas)] p-1" role="radiogroup" aria-label="Animasi lirik">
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
              className={`min-h-[38px] cursor-pointer rounded-[var(--radius-sm)] text-xs font-medium transition-colors ${
                active
                  ? "bg-[var(--surface-panel)] text-[var(--ink-primary)] shadow-xs"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 2. Font Face */}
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
              className={`min-h-[42px] cursor-pointer rounded-[var(--radius-sm)] px-3 text-left text-sm font-medium transition-colors ${
                active
                  ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                  : "bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
              }`}
              style={{ fontFamily: font.canvasFamily }}
            >
              {font.label}
            </button>
          );
        })}
      </div>

      {/* 3. Box Size (Single clean source of truth) */}
      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex justify-between text-xs">
          <label htmlFor="box-scale-slider" className="font-medium text-[var(--ink-secondary)]">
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
                className={`min-h-[32px] cursor-pointer rounded-[var(--radius-sm)] text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                    : "bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Soft Blur & Auto Contrast */}
      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex items-center gap-3">
          <label htmlFor="soft-blur-slider" className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">
            Soft blur
          </label>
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
            className="studio-range flex-1"
          />
          <span className="w-10 shrink-0 text-right text-xs font-semibold tabular-nums text-[var(--ink-primary)]">
            {typography.softBlur.toFixed(1)}px
          </span>
        </div>

        <label className="flex min-h-[42px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]">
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
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--surface-canvas)] px-3 py-2 text-xs">
            <label htmlFor="manual-text-color" className="text-[var(--ink-secondary)]">
              Warna teks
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
      </div>

      {/* 5. Progressive Disclosure: Advanced Typography */}
      <div className="border-t border-[var(--border-subtle)] pt-3">
        <button
          type="button"
          onClick={() => setMoreOpen((prev) => !prev)}
          aria-expanded={moreOpen}
          className="flex min-h-[36px] w-full cursor-pointer items-center justify-between px-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <span>Lanjutan</span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${moreOpen ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {moreOpen ? (
          <div className="mt-3 space-y-3 rounded-[var(--radius-md)] bg-[var(--surface-canvas)] p-3">
            <div className="flex items-center gap-3">
              <label htmlFor="box-padding-slider" className="shrink-0 text-[11px] text-[var(--ink-muted)]">
                Padding
              </label>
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
                className="studio-range flex-1"
              />
              <span className="w-8 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[var(--ink-primary)]">
                {Math.round(typography.boxPadding * 100)}%
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] bg-[var(--surface-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)]">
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
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between rounded-[var(--radius-sm)] bg-[var(--surface-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)]">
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
                    className={`min-h-[34px] cursor-pointer rounded-[var(--radius-sm)] text-xs font-medium transition-colors ${
                      active
                        ? "bg-[var(--ink-primary)] text-[var(--surface-panel)]"
                        : "bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
