import type { LyricLine, RevealMode } from "@/types/symphonia";

const LRC_TIME_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

export function formatClock(seconds: number, showDecimal = false): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (!showDecimal) {
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  const roundedTenths = Math.round(safe * 10);
  const totalWholeSecs = Math.floor(roundedTenths / 10);
  const tenths = roundedTenths % 10;
  const mins = Math.floor(totalWholeSecs / 60);
  const secs = totalWholeSecs % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function serializeLinesToLrc(lines: LyricLine[]): string {
  return lines
    .map((line) => {
      const mins = Math.floor(line.startSec / 60);
      const secs = (line.startSec % 60).toFixed(2).padStart(5, "0");
      return `[${String(mins).padStart(2, "0")}:${secs}] ${line.text}`;
    })
    .join("\n");
}

export function parseManualLyricsInput(raw: string, fallbackDuration = 30): LyricLine[] {
  const rows = raw
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);
  if (rows.length === 0) return [];

  const hasTimestamps = rows.some((row) => LRC_TIME_RE.test(row));
  LRC_TIME_RE.lastIndex = 0;

  if (hasTimestamps) {
    const parsed: Array<{ startSec: number; text: string }> = [];
    for (const row of rows) {
      const matches = [...row.matchAll(LRC_TIME_RE)];
      if (matches.length === 0) continue;
      const text = row.replace(LRC_TIME_RE, "").trim();
      if (!text) continue;
      for (const m of matches) {
        const min = Number(m[1]);
        const sec = Number(m[2]);
        const fracRaw = m[3] ?? "0";
        const frac =
          fracRaw.length === 3
            ? Number(fracRaw) / 1000
            : fracRaw.length === 2
              ? Number(fracRaw) / 100
              : Number(fracRaw) / 10;
        parsed.push({ startSec: min * 60 + sec + frac, text });
      }
    }
    parsed.sort((a, b) => a.startSec - b.startSec);
    return parsed.map((item, idx) => {
      const next = parsed[idx + 1];
      const endSec = next
        ? Math.max(item.startSec + 0.5, Math.min(next.startSec, item.startSec + 6.5))
        : Math.max(item.startSec + 2.2, item.startSec + 4);
      return {
        id: `manual-${idx}`,
        startSec: Number(item.startSec.toFixed(2)),
        endSec: Number(endSec.toFixed(2)),
        text: item.text,
      };
    });
  }

  // Plain lines: distribute evenly across fallbackDuration (max 30s)
  const totalWords = rows.reduce((sum, r) => sum + Math.max(1, r.split(/\s+/).length), 0);
  const effectiveDur = Math.min(30, Math.max(8, fallbackDuration));
  let cursor = 0.2;
  return rows.map((text, idx) => {
    const weight = Math.max(1, text.split(/\s+/).length) / totalWords;
    const dur = Math.max(1.2, (effectiveDur - 0.4) * weight);
    const startSec = cursor;
    const endSec = Math.min(effectiveDur, cursor + dur);
    cursor = endSec;
    return {
      id: `plain-${idx}`,
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(Math.max(startSec + 0.8, endSec).toFixed(2)),
      text,
    };
  });
}

/**
 * Splits a word into readable syllable chunks for authentic reference-style reveals
 * e.g. "story?" -> ["sto", "ry?"], "body?" -> ["bo", "dy?"], "outside," -> ["out", "side,"]
 */
export function splitWordIntoSyllables(word: string): string[] {
  const core = word.replace(/[^a-zA-ZÀ-ÿ]/g, "");
  if (core.length <= 3) return [word];

  // Match prefix punctuation, letters, suffix punctuation
  const match = word.match(/^([^a-zA-ZÀ-ÿ]*)([a-zA-ZÀ-ÿ']+)([^a-zA-ZÀ-ÿ]*)$/);
  if (!match) return [word];
  const [, leading, letters, trailing] = match;

  // Heuristic syllable segmentation (works cleanly for both English & Indonesian)
  const vowelGroups = [...letters.matchAll(/[aeiouyAEIOUY]+/g)];
  if (vowelGroups.length <= 1) return [word];

  // Avoid splitting silent trailing 'e' on short words like "live", "love", "time"
  const lower = letters.toLowerCase();
  if (
    vowelGroups.length === 2 &&
    lower.endsWith("e") &&
    !lower.endsWith("le") &&
    letters.length <= 5
  ) {
    return [word];
  }

  const cutPoints: number[] = [];
  for (let i = 0; i < vowelGroups.length - 1; i++) {
    const currEnd = (vowelGroups[i].index ?? 0) + vowelGroups[i][0].length;
    const nextStart = vowelGroups[i + 1].index ?? currEnd;
    const consonantGap = nextStart - currEnd;

    // Skip trailing silent 'e'
    if (
      i === vowelGroups.length - 2 &&
      lower.endsWith("e") &&
      nextStart === letters.length - 1 &&
      !lower.endsWith("le")
    ) {
      continue;
    }

    if (consonantGap <= 1) {
      cutPoints.push(currEnd);
    } else {
      cutPoints.push(currEnd + Math.floor(consonantGap / 2));
    }
  }

  if (cutPoints.length === 0) return [word];

  const chunks: string[] = [];
  let prev = 0;
  for (const cut of cutPoints) {
    if (cut > prev && cut < letters.length) {
      chunks.push(letters.slice(prev, cut));
      prev = cut;
    }
  }
  chunks.push(letters.slice(prev));

  if (chunks.length <= 1) return [word];
  chunks[0] = leading + chunks[0];
  chunks[chunks.length - 1] = chunks[chunks.length - 1] + trailing;
  return chunks;
}

export interface TimedWordState {
  fullWords: string[];
  visibleWords: string[];
}

/**
 * Given an active LyricLine and current track timestamp, computes which words (or partial syllable)
 * should be visible inside the 1:1 square box.
 */
export function getVisibleWordsForLine(
  line: LyricLine,
  trackTimeSec: number,
  revealMode: RevealMode,
): TimedWordState {
  const fullWords = line.text.trim().split(/\s+/).filter(Boolean);
  if (fullWords.length === 0) {
    return { fullWords: [], visibleWords: [] };
  }

  const duration = Math.max(0.4, line.endSec - line.startSec);
  const elapsed = Math.max(0, trackTimeSec - line.startSec);
  // Fix #8: Cap reveal span by word count so short lines ("Yeah", "Well") finish crisply on the beat
  // instead of dragging slowly across long instrumental gaps
  const naturalVocalSpan = Math.max(0.75, fullWords.length * 0.52);
  const activeSpan = Math.max(0.25, Math.min(duration * 0.8, naturalVocalSpan));
  const progress = Math.min(1, elapsed / activeSpan);

  if (revealMode === "line" || progress >= 1) {
    return { fullWords, visibleWords: fullWords };
  }

  if (revealMode === "word") {
    // Weight timing slightly by word length so longer words linger naturally
    const weights = fullWords.map((w) => Math.max(2, w.length + 1));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const targetWeight = progress * totalWeight;

    const visible: string[] = [];
    let acc = 0;
    for (let i = 0; i < fullWords.length; i++) {
      visible.push(fullWords[i]);
      acc += weights[i];
      if (acc >= targetWeight) break;
    }
    return { fullWords, visibleWords: visible };
  }

  // Syllable mode: step through syllables across words (e.g. "sto" -> "story?")
  const units: Array<{ wordIndex: number; textSoFar: string; weight: number }> = [];
  fullWords.forEach((word, wordIndex) => {
    const syllables = splitWordIntoSyllables(word);
    let built = "";
    syllables.forEach((syl) => {
      built += syl;
      units.push({
        wordIndex,
        textSoFar: built,
        weight: Math.max(1.5, syl.length),
      });
    });
  });

  const totalWeight = units.reduce((sum, u) => sum + u.weight, 0);
  const targetWeight = progress * totalWeight;

  let acc = 0;
  let activeUnit = units[0];
  for (const unit of units) {
    activeUnit = unit;
    acc += unit.weight;
    if (acc >= targetWeight) break;
  }

  const visibleWords = fullWords.slice(0, activeUnit.wordIndex);
  visibleWords.push(activeUnit.textSoFar);

  return { fullWords, visibleWords };
}

export function findActiveLyricLine(lines: LyricLine[], trackTimeSec: number): LyricLine | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (trackTimeSec >= line.startSec && trackTimeSec < line.endSec) {
      return line;
    }
  }
  return null;
}
