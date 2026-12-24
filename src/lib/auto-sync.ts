export interface SimpleLyricLine {
  startSec: number;
  endSec: number;
  text: string;
}

export interface WhisperSegment {
  start: number;
  end: number;
  text: string;
}

export interface AutoSyncResponse {
  synced: boolean;
  offsetSec?: number;
  confidence?: number;
  matchedText?: string;
  provider?: "groq" | "gemini" | "vercel";
  missingApiKey?: boolean;
  message?: string;
}

export interface AutoSyncUiState {
  status: "idle" | "syncing" | "synced" | "error" | "missing_key";
  message: string | null;
  provider?: "groq" | "gemini" | "vercel";
  offsetSec?: number;
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[\u0430]/g, "a")
    .replace(/[\u0435]/g, "e")
    .replace(/[\u043e]/g, "o")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/** Word overlap + prefix similarity (handles slight Whisper lyric mishearings cleanly) */
function phraseSimilarity(heard: string, lyric: string): number {
  const a = normalizeWords(heard);
  const b = normalizeWords(lyric);
  if (a.length === 0 || b.length === 0) return 0;

  let matches = 0;
  for (const wA of a) {
    if (
      b.some(
        (wB) =>
          wA === wB ||
          (wA.length >= 4 &&
            wB.length >= 4 &&
            (wA.startsWith(wB.slice(0, 4)) || wB.startsWith(wA.slice(0, 4)))),
      )
    ) {
      matches++;
    }
  }

  const precision = matches / a.length;
  const recall = matches / b.length;
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}

/**
 * Multi-segment consensus offset alignment:
 * Every transcribed segment votes for candidate offsets (lyric.startSec - seg.start).
 * The offset cluster with the highest cumulative similarity across the whole 30s clip wins.
 */
export function alignSegmentsToLyrics(
  segments: WhisperSegment[],
  lines: SimpleLyricLine[],
): { offsetSec: number; confidence: number; matchedText: string } | null {
  const validSegments = segments.filter((s) => normalizeWords(s.text).length >= 2);
  if (validSegments.length === 0 || lines.length === 0) return null;

  interface OffsetVote {
    offset: number;
    score: number;
    lyricText: string;
  }

  const votes: OffsetVote[] = [];

  for (const seg of validSegments) {
    for (let i = 0; i < lines.length; i++) {
      // Compare against single lyric line AND concatenated 2-line pair (Whisper often merges 2 LRC lines)
      const singleSim = phraseSimilarity(seg.text, lines[i].text);
      const pairText = i + 1 < lines.length ? `${lines[i].text} ${lines[i + 1].text}` : "";
      const pairSim = pairText ? phraseSimilarity(seg.text, pairText) : 0;
      const bestSim = Math.max(singleSim, pairSim);

      if (bestSim >= 0.34) {
        const candidateOffset = Math.max(0, lines[i].startSec - seg.start);
        votes.push({
          offset: candidateOffset,
          score: bestSim * Math.min(1.5, 0.7 + normalizeWords(seg.text).length * 0.12),
          lyricText: lines[i].text,
        });
      }
    }
  }

  if (votes.length === 0) return null;

  // Find offset cluster with highest consensus score within ±1.6s window
  // Slight preference (+0.05 margin) for earlier chorus on exact repeated-chorus ties
  let bestClusterScore = 0;
  let bestWeightedOffset = 0;
  let bestTopText = votes[0].lyricText;

  for (const anchor of votes) {
    let clusterScore = 0;
    let weightedSum = 0;
    let topVoteScore = 0;
    let topText = anchor.lyricText;

    for (const v of votes) {
      if (Math.abs(v.offset - anchor.offset) <= 1.6) {
        clusterScore += v.score;
        weightedSum += v.offset * v.score;
        if (v.score > topVoteScore) {
          topVoteScore = v.score;
          topText = v.lyricText;
        }
      }
    }

    if (clusterScore > bestClusterScore + 0.05) {
      bestClusterScore = clusterScore;
      bestWeightedOffset = weightedSum / clusterScore;
      bestTopText = topText;
    }
  }

  const confidence = Math.min(
    1,
    Number((bestClusterScore / Math.max(1.5, validSegments.length * 0.6)).toFixed(2)),
  );
  return {
    offsetSec: Number(Math.max(0, bestWeightedOffset).toFixed(2)),
    confidence,
    matchedText: bestTopText,
  };
}

/** Build a compact vocabulary prompt sampled evenly across the song (covers verses + chorus). */
export function buildWhisperVocabHint(lines: SimpleLyricLine[]): string {
  if (lines.length === 0) return "";
  const step = Math.max(1, Math.floor(lines.length / 18));
  const picked: string[] = [];
  for (let i = 0; i < lines.length && picked.length < 18; i += step) {
    const clean = lines[i].text.trim();
    if (clean) picked.push(clean);
  }
  return picked.join(", ").slice(0, 450);
}
