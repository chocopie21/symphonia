import type { LyricLine } from "@/types/symphonia";

export interface ClipRecommendation {
  id: string;
  label: string;
  startSec: number;
  durationSec: number;
  previewText: string;
  kind: "reff" | "climax" | "beat";
}

function normalizeLineText(text: string): string {
  return text
    .toLowerCase()
    // Normalize common Cyrillic lookalikes found in crowdsourced LRC files
    .replace(/[\u0430]/g, "a")
    .replace(/[\u0435]/g, "e")
    .replace(/[\u043e]/g, "o")
    .replace(/[\u0440]/g, "p")
    .replace(/[\u0441]/g, "c")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function areLinesSimilar(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const wordsA = a.split(" ").filter((w) => w.length > 1);
  const wordsB = b.split(" ").filter((w) => w.length > 1);
  if (wordsA.length < 3 || wordsB.length < 3) return false;
  const setA = new Set(wordsA);
  let overlap = 0;
  for (const w of wordsB) {
    if (setA.has(w)) overlap++;
  }
  const union = new Set([...wordsA, ...wordsB]).size;
  return union > 0 && overlap / union >= 0.72;
}

/**
 * Computes a natural clip duration (15..30s) starting at startIdx,
 * snapped cleanly to the end of the last full lyric line that fits within 30 seconds.
 */
function snapClipDuration(lines: LyricLine[], startIdx: number, maxDuration = 30): number {
  const startSec = lines[startIdx].startSec;
  let endSec = Math.min(startSec + maxDuration, lines[startIdx].endSec);

  for (let i = startIdx + 1; i < lines.length; i++) {
    const lineEnd = lines[i].endSec;
    if (lineEnd - startSec > maxDuration) break;
    // Don't stretch across a huge instrumental silence (> 5.5s) at the end of a phrase
    const gap = lines[i].startSec - lines[i - 1].endSec;
    if (gap > 5.5 && lines[i - 1].endSec - startSec >= 16) break;
    endSec = lineEnd;
  }

  return Math.max(12, Math.min(30, Math.round(endSec - startSec)));
}

/**
 * Evaluates how rhythmic, vocal-dense, and visually engaging a ~25-30s lyric window is.
 */
function scoreWindowRhythm(
  lines: LyricLine[],
  startIdx: number,
  trackTitle?: string,
): number {
  const startSec = lines[startIdx].startSec;
  const targetEnd = startSec + 28;
  const titleNorm = trackTitle ? normalizeLineText(trackTitle) : "";

  let activeVocalSec = 0;
  let lineCount = 0;
  let wordCount = 0;
  let maxGap = 0;
  let titleHits = 0;
  let prevEnd = startSec;

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    if (line.startSec >= targetEnd) break;
    const clampedEnd = Math.min(targetEnd, line.endSec);
    const dur = Math.max(0, clampedEnd - line.startSec);
    const gap = Math.max(0, line.startSec - prevEnd);
    if (gap > maxGap) maxGap = gap;

    activeVocalSec += dur;
    lineCount += 1;
    wordCount += line.text.trim().split(/\s+/).filter(Boolean).length;

    if (titleNorm.length >= 3 && normalizeLineText(line.text).includes(titleNorm)) {
      titleHits += 1;
    }
    prevEnd = clampedEnd;
  }

  const coverage = Math.min(1, activeVocalSec / 26);
  // Ideal kinetic typography cadence: 5..12 lines in ~28s with tight gaps
  const lineScore = lineCount >= 5 && lineCount <= 12 ? 30 : Math.max(0, 24 - Math.abs(lineCount - 7) * 3);
  const wordScore = wordCount >= 28 && wordCount <= 85 ? 20 : Math.max(0, 15 - Math.abs(wordCount - 50) * 0.25);
  const gapPenalty = maxGap > 4.5 ? (maxGap - 4.5) * 8 : 0;
  const titleBonus = Math.min(18, titleHits * 9);

  return coverage * 45 + lineScore + wordScore + titleBonus - gapPenalty;
}

/**
 * Analyzes synced lyrics to recommend up to 3 best <=30s clips:
 * - Reff 1 (first repeated chorus hook)
 * - Reff 2 / Klimaks (later climax repeat or high-energy finale)
 * - Beat pas (highest rhythmic continuity & vocal cadence)
 */
export function recommendClipHighlights(
  lines: LyricLine[],
  trackTitle?: string,
): ClipRecommendation[] {
  if (lines.length < 4) return [];

  const normalized = lines.map((l) => normalizeLineText(l.text));

  // 1. Detect repeated chorus blocks (sequences of >= 2 consecutive similar lines)
  const repeatClusters: Array<{
    startIndices: number[];
    blockLen: number;
    rhythmScore: number;
  }> = [];

  const visitedStarts = new Set<number>();

  for (let i = 0; i < lines.length - 1; i++) {
    if (visitedStarts.has(i) || normalized[i].length < 8) continue;

    const matchingStarts = [i];
    let bestBlockLen = 1;

    for (let j = i + 2; j < lines.length; j++) {
      if (!areLinesSimilar(normalized[i], normalized[j])) continue;
      // Count consecutive matching lines starting at (i, j)
      let span = 1;
      while (
        i + span < j &&
        j + span < lines.length &&
        areLinesSimilar(normalized[i + span], normalized[j + span])
      ) {
        span++;
      }
      if (span >= 2) {
        matchingStarts.push(j);
        if (span > bestBlockLen) bestBlockLen = span;
      }
    }

    if (matchingStarts.length >= 2) {
      // Mark all lines inside this repeated block so we don't emit duplicates for line 2, line 3 of same chorus
      for (const s of matchingStarts) {
        for (let k = 0; k < bestBlockLen; k++) visitedStarts.add(s + k);
      }

      const avgScore =
        matchingStarts.reduce((sum, idx) => sum + scoreWindowRhythm(lines, idx, trackTitle), 0) /
        matchingStarts.length;

      repeatClusters.push({
        startIndices: matchingStarts,
        blockLen: bestBlockLen,
        rhythmScore: avgScore + bestBlockLen * 12 + matchingStarts.length * 8,
      });
    }
  }

  repeatClusters.sort((a, b) => b.rhythmScore - a.rhythmScore);

  const picked: ClipRecommendation[] = [];
  const isTooClose = (sec: number) => picked.some((p) => Math.abs(p.startSec - sec) < 22);

  // Add primary Reff 1 & Reff 2 from strongest chorus cluster
  if (repeatClusters.length > 0) {
    const topChorus = repeatClusters[0];
    const firstIdx = topChorus.startIndices[0];
    picked.push({
      id: `reff-1-${firstIdx}`,
      label: "Reff",
      startSec: Number(lines[firstIdx].startSec.toFixed(1)),
      durationSec: snapClipDuration(lines, firstIdx),
      previewText: lines[firstIdx].text,
      kind: "reff",
    });

    // Add later repeat (Reff 2 / Klimaks) if well-separated
    const laterIdx = topChorus.startIndices.find(
      (idx) => !isTooClose(lines[idx].startSec),
    );
    if (laterIdx !== undefined) {
      picked.push({
        id: `reff-2-${laterIdx}`,
        label: "Reff 2",
        startSec: Number(lines[laterIdx].startSec.toFixed(1)),
        durationSec: snapClipDuration(lines, laterIdx),
        previewText: lines[laterIdx].text,
        kind: "climax",
      });
    }
  }

  // 2. Find highest rhythmic / peak beat window outside existing picks (favoring energetic endings/bridges too)
  const totalSongEnd = lines[lines.length - 1].endSec;
  const candidates: Array<{ idx: number; score: number; isEnding: boolean }> = [];

  for (let i = 0; i < lines.length - 2; i++) {
    const startSec = lines[i].startSec;
    if (totalSongEnd - startSec < 14) continue;
    if (isTooClose(startSec)) continue;

    let score = scoreWindowRhythm(lines, i, trackTitle);
    const isEnding = startSec >= totalSongEnd * 0.72;
    if (isEnding) score += 8; // Final climax / bridge often hits hardest emotionally

    candidates.push({ idx: i, score, isEnding });
  }

  candidates.sort((a, b) => b.score - a.score);

  for (const cand of candidates) {
    if (picked.length >= 3) break;
    const sec = lines[cand.idx].startSec;
    if (isTooClose(sec)) continue;
    picked.push({
      id: `beat-${cand.idx}`,
      label: cand.isEnding ? "Klimaks" : "Beat pas",
      startSec: Number(sec.toFixed(1)),
      durationSec: snapClipDuration(lines, cand.idx),
      previewText: lines[cand.idx].text,
      kind: cand.isEnding ? "climax" : "beat",
    });
  }

  return picked;
}

/**
 * Generates up to 3 clean clip presets strictly INSIDE the synced 30s preview audio window
 * (0..30s audio time) so tapping a recommendation chip in 30d mode never breaks AI sync.
 */
export function recommendPreviewWindowHighlights(
  lines: LyricLine[],
  previewLyricStartSec: number,
  clipDurationSec = 30,
): ClipRecommendation[] {
  const windowLines = lines
    .map((line) => ({
      line,
      relStart: Number((line.startSec - previewLyricStartSec).toFixed(1)),
    }))
    .filter((item) => item.relStart >= -0.4 && item.relStart <= clipDurationSec - 5);

  if (windowLines.length === 0) return [];

  const picks: ClipRecommendation[] = [];

  // 1. Full 30s highlight from start
  const firstStart = Math.max(0, windowLines[0].relStart);
  const firstDur = Math.max(5, Math.min(30, Math.round(clipDurationSec - firstStart)));
  picks.push({
    id: "preview-full",
    label: "Penuh 30d",
    startSec: Number(firstStart.toFixed(1)),
    durationSec: firstDur,
    previewText: windowLines[0].line.text,
    kind: "reff",
  });

  // 2. Mid-clip hook (~6s..15s into the 30s preview)
  const midCand = windowLines.find((w) => w.relStart >= 6 && w.relStart <= 16);
  if (midCand) {
    picks.push({
      id: `preview-mid-${midCand.line.id}`,
      label: "Bagian tengah",
      startSec: Number(midCand.relStart.toFixed(1)),
      durationSec: Math.max(5, Math.min(20, Math.round(clipDurationSec - midCand.relStart))),
      previewText: midCand.line.text,
      kind: "beat",
    });
  }

  // 3. Climax / punchline (~14s..22s into the 30s preview, at least 5s after midCand)
  const climaxCand = windowLines.find(
    (w) =>
      w.relStart >= 14 &&
      w.relStart <= clipDurationSec - 6 &&
      (!midCand || w.relStart - midCand.relStart >= 4.5),
  );
  if (climaxCand) {
    picks.push({
      id: `preview-climax-${climaxCand.line.id}`,
      label: "Klimaks",
      startSec: Number(climaxCand.relStart.toFixed(1)),
      durationSec: Math.max(5, Math.min(16, Math.round(clipDurationSec - climaxCand.relStart))),
      previewText: climaxCand.line.text,
      kind: "climax",
    });
  }

  return picks;
}
