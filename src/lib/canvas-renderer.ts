import type {
  AspectRatioMode,
  BackgroundConfig,
  LyricLine,
  TypographyConfig,
} from "@/types/symphonia";
import { LYRIC_FONTS } from "@/lib/presets";
import { findActiveLyricLine, getVisibleWordsForLine } from "@/lib/lyrics";
import {
  DynamicContrastTracker,
  getGradientBrightness,
  getHexBrightness,
  sampleCanvasRegionBrightness,
} from "@/lib/contrast";

export interface CanvasSize {
  width: number;
  height: number;
}

/** Returns even dimensions (required by H.264 video encoders) for preview or HD export. */
export function getCanvasDimensions(
  aspectRatio: AspectRatioMode,
  videoWidth: number,
  videoHeight: number,
  quality: "preview" | "export",
): CanvasSize {
  const maxLongEdge = quality === "export" ? 1280 : 720;

  let ratio = 9 / 16;
  if (aspectRatio === "1:1") ratio = 1;
  else if (aspectRatio === "16:9") ratio = 16 / 9;
  else if (aspectRatio === "auto" && videoWidth > 0 && videoHeight > 0) {
    ratio = Math.min(2.2, Math.max(0.45, videoWidth / videoHeight));
  }

  let width: number;
  let height: number;
  if (ratio >= 1) {
    width = maxLongEdge;
    height = Math.round(maxLongEdge / ratio);
  } else {
    height = maxLongEdge;
    width = Math.round(maxLongEdge * ratio);
  }

  // Ensure even dimensions for H.264
  width = Math.max(240, width - (width % 2));
  height = Math.max(240, height - (height % 2));
  return { width, height };
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  media: HTMLVideoElement | HTMLImageElement,
  mediaW: number,
  mediaH: number,
  canvasW: number,
  canvasH: number,
) {
  if (mediaW <= 0 || mediaH <= 0) return;
  const mediaRatio = mediaW / mediaH;
  const canvasRatio = canvasW / canvasH;

  let sx = 0;
  let sy = 0;
  let sw = mediaW;
  let sh = mediaH;

  if (mediaRatio > canvasRatio) {
    sw = mediaH * canvasRatio;
    sx = (mediaW - sw) / 2;
  } else {
    sh = mediaW / canvasRatio;
    sy = (mediaH - sh) / 2;
  }

  ctx.drawImage(media, sx, sy, sw, sh, 0, 0, canvasW, canvasH);
}

function resolveCanvasFontFamily(fontId: TypographyConfig["fontId"]): {
  family: string;
  weight: string;
} {
  const option = LYRIC_FONTS.find((f) => f.id === fontId) ?? LYRIC_FONTS[0];
  // Map CSS variables to resolved computed font names for Canvas 2D compatibility
  if (option.id === "inter_tight") {
    return { family: '"Inter", "Helvetica Neue", Arial, sans-serif', weight: "500" };
  }
  if (option.id === "space_grotesk") {
    return { family: '"Space Grotesk", "Helvetica Neue", Arial, sans-serif', weight: "500" };
  }
  if (option.id === "instrument_serif") {
    return { family: '"Instrument Serif", Georgia, serif', weight: "400" };
  }
  return { family: 'Arial, "Helvetica Neue", Helvetica, sans-serif', weight: "400" };
}

interface LayoutRow {
  wordIndices: number[];
}

interface ComputedBoxLayout {
  fontSize: number;
  lineHeight: number;
  rows: LayoutRow[];
}

/**
 * Computes optimal font size & word wrapping so the complete stanza fills the 1:1 square box
 * cleanly without overflowing horizontally or vertically.
 */
function computeSquareBoxLayout(
  ctx: CanvasRenderingContext2D,
  fullWords: string[],
  innerWidth: number,
  innerHeight: number,
  fontFamily: string,
  fontWeight: string,
  condenseX: number,
): ComputedBoxLayout {
  const effectiveWidth = innerWidth / condenseX;
  const minFont = Math.max(8, Math.floor(innerWidth * 0.05));
  const maxFont = Math.max(12, Math.floor(innerWidth * 0.275));

  const measureWrap = (fontSize: number): { rows: LayoutRow[]; fits: boolean } => {
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    const minSpace = ctx.measureText(" ").width * 1.1;
    const rows: LayoutRow[] = [];
    let currentRow: number[] = [];
    let currentWidth = 0;

    for (let i = 0; i < fullWords.length; i++) {
      const wordW = ctx.measureText(fullWords[i]).width;
      if (wordW > effectiveWidth * 1.02) {
        return { rows: [], fits: false };
      }
      if (currentRow.length === 0) {
        currentRow = [i];
        currentWidth = wordW;
      } else if (currentWidth + minSpace + wordW <= effectiveWidth) {
        currentRow.push(i);
        currentWidth += minSpace + wordW;
      } else {
        rows.push({ wordIndices: currentRow });
        currentRow = [i];
        currentWidth = wordW;
      }
    }
    if (currentRow.length > 0) {
      rows.push({ wordIndices: currentRow });
    }

    const lineHeight = fontSize * 1.18;
    const totalHeight = rows.length * lineHeight;
    return { rows, fits: totalHeight <= innerHeight * 0.96 };
  };

  // Binary search largest font size that fits comfortably
  let low = minFont;
  let high = maxFont;
  let bestFont = minFont;
  let bestRows: LayoutRow[] = [{ wordIndices: fullWords.map((_, i) => i) }];

  // Keep short 1-2 word stanzas (like "Yeah") impactful without being oversized
  const wordCapBoost = fullWords.length <= 2 ? 0.92 : 1;
  high = Math.floor(high * wordCapBoost);

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const attempt = measureWrap(mid);
    if (attempt.fits && attempt.rows.length > 0) {
      bestFont = mid;
      bestRows = attempt.rows;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return {
    fontSize: bestFont,
    lineHeight: bestFont * 1.18,
    rows: bestRows,
  };
}

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  samplerCanvas: HTMLCanvasElement;
  contrastTracker: DynamicContrastTracker;
  background: BackgroundConfig;
  typography: TypographyConfig;
  lines: LyricLine[];
  /** Current timestamp on the song timeline (already offset by lyricStartSec) */
  trackTimeSec: number;
  videoElement: HTMLVideoElement | null;
  imageElement: HTMLImageElement | null;
  instantContrast?: boolean;
}

export interface FrameContrastResult {
  textColor: string;
  isLightBackground: boolean;
  brightness: number;
}

export function renderSymphoniaFrame(params: RenderFrameParams): FrameContrastResult {
  const {
    ctx,
    canvas,
    samplerCanvas,
    contrastTracker,
    background,
    typography,
    lines,
    trackTimeSec,
    videoElement,
    imageElement,
    instantContrast = false,
  } = params;

  const { width, height } = canvas;
  const shortest = Math.min(width, height);
  const frameSize = shortest;
  const frameX = Math.round((width - frameSize) / 2);
  const frameY = Math.round((height - frameSize) / 2);
  const boxSize = Math.round(shortest * typography.boxScale);
  const boxX = Math.round((width - boxSize) / 2);
  const boxY = Math.round((height - boxSize) / 2);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Draw Background Layer
  const drawGradientFill = (x: number, y: number, w: number, h: number) => {
    const rad = ((background.gradient.angle - 90) * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const len = Math.max(w, h) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len,
    );
    grad.addColorStop(0, background.gradient.from);
    grad.addColorStop(1, background.gradient.to);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  };

  let staticBrightness: number | null = null;

  if (background.mode === "video" && videoElement && videoElement.readyState >= 2) {
    // Full-screen uploaded video with transparent 1:1 lyric overlay in center
    ctx.fillStyle = "#0A0A0A";
    ctx.fillRect(0, 0, width, height);
    drawCoverMedia(
      ctx,
      videoElement,
      videoElement.videoWidth || width,
      videoElement.videoHeight || height,
      width,
      height,
    );
  } else if (background.mode === "image" && imageElement && imageElement.complete && imageElement.naturalWidth > 0) {
    ctx.fillStyle = "#111111";
    ctx.fillRect(0, 0, width, height);
    drawCoverMedia(
      ctx,
      imageElement,
      imageElement.naturalWidth,
      imageElement.naturalHeight,
      width,
      height,
    );
  } else if (background.mode === "gradient") {
    if (background.framedSquareCard && width !== height) {
      ctx.fillStyle = background.frameBackdropColor;
      ctx.fillRect(0, 0, width, height);
      drawGradientFill(frameX, frameY, frameSize, frameSize);
    } else {
      drawGradientFill(0, 0, width, height);
    }
    staticBrightness = getGradientBrightness(background.gradient.from, background.gradient.to);
  } else {
    // Solid color mode (default)
    if (background.framedSquareCard && width !== height) {
      ctx.fillStyle = background.frameBackdropColor;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = background.solidColor;
      ctx.fillRect(frameX, frameY, frameSize, frameSize);
    } else {
      ctx.fillStyle = background.solidColor;
      ctx.fillRect(0, 0, width, height);
    }
    staticBrightness = getHexBrightness(background.solidColor);
  }

  // 2. Compute Auto-Contrast (Dynamic per-frame on video/image, instant on solid/gradient)
  let rawBrightness: number;
  if (staticBrightness !== null) {
    rawBrightness = staticBrightness;
  } else {
    rawBrightness = sampleCanvasRegionBrightness(canvas, boxX, boxY, boxSize, boxSize, samplerCanvas);
  }

  const contrastState = contrastTracker.update(rawBrightness, instantContrast || staticBrightness !== null);
  const textColor = typography.autoContrast ? contrastState.color : typography.manualTextColor;

  // 3. Optional Readability Boost (for busy video/image frames)
  if ((background.mode === "video" || background.mode === "image") && typography.readabilityBoost === "backdrop") {
    const cx = width / 2;
    const cy = height / 2;
    const scrimGrad = ctx.createRadialGradient(cx, cy, boxSize * 0.1, cx, cy, boxSize * 0.72);
    if (contrastState.isLightBackground) {
      scrimGrad.addColorStop(0, "rgba(255, 255, 255, 0.32)");
      scrimGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    } else {
      scrimGrad.addColorStop(0, "rgba(0, 0, 0, 0.36)");
      scrimGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    }
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(boxX - boxSize * 0.15, boxY - boxSize * 0.15, boxSize * 1.3, boxSize * 1.3);
  }

  // 4. Render Active Lyric Inside the Fixed 1:1 Square Box
  const activeLine = findActiveLyricLine(lines, trackTimeSec);

  if (activeLine) {
    const { fullWords, visibleWords } = getVisibleWordsForLine(
      activeLine,
      trackTimeSec,
      typography.revealMode,
    );

    if (fullWords.length > 0 && visibleWords.length > 0) {
      const pad = Math.round(boxSize * typography.boxPadding);
      const innerX = boxX + pad;
      const innerY = boxY + pad;
      const innerW = boxSize - pad * 2;
      const innerH = boxSize - pad * 2;

      const { family, weight } = resolveCanvasFontFamily(typography.fontId);
      const condenseX = typography.condensed ? 0.92 : 1;

      const layout = computeSquareBoxLayout(
        ctx,
        fullWords,
        innerW,
        innerH,
        family,
        weight,
        condenseX,
      );

      ctx.save();
      ctx.font = `${weight} ${layout.fontSize}px ${family}`;
      ctx.fillStyle = textColor;
      ctx.textBaseline = "top";

      // Soft blur scaled to canvas width (reference video signature aesthetic)
      const scaledBlur = typography.softBlur * (shortest / 720);
      if (scaledBlur > 0.05) {
        ctx.filter = `blur(${scaledBlur.toFixed(2)}px)`;
      }

      if (
        (background.mode === "video" || background.mode === "image") &&
        typography.readabilityBoost === "shadow"
      ) {
        ctx.shadowColor = contrastState.isLightBackground
          ? "rgba(255, 255, 255, 0.65)"
          : "rgba(0, 0, 0, 0.58)";
        ctx.shadowBlur = Math.round(layout.fontSize * 0.24);
        ctx.shadowOffsetY = Math.round(layout.fontSize * 0.04);
      }

      // Apply horizontal condensation inside the 1:1 box cleanly
      ctx.translate(innerX, innerY);
      ctx.scale(condenseX, 1);
      const scaledInnerW = innerW / condenseX;

      const visibleCount = visibleWords.length;

      for (let r = 0; r < layout.rows.length; r++) {
        const row = layout.rows[r];
        const rowWords: string[] = [];

        for (const wordIdx of row.wordIndices) {
          if (wordIdx < visibleCount) {
            rowWords.push(visibleWords[wordIdx]);
          }
        }
        if (rowWords.length === 0) continue;

        const y = r * layout.lineHeight;

        if (typography.justified && rowWords.length >= 2) {
          const wordWidths = rowWords.map((w) => ctx.measureText(w).width);
          const totalWordWidth = wordWidths.reduce((a, b) => a + b, 0);
          const gap = Math.max(
            ctx.measureText(" ").width * 0.55,
            (scaledInnerW - totalWordWidth) / (rowWords.length - 1),
          );

          let cursorX = 0;
          for (let i = 0; i < rowWords.length; i++) {
            ctx.fillText(rowWords[i], cursorX, y);
            cursorX += wordWidths[i] + gap;
          }
        } else {
          // Single-word row aligns cleanly to the left edge (matches reference video)
          ctx.fillText(rowWords[0], 0, y);
        }
      }

      ctx.restore();
    }
  }

  ctx.restore();

  return {
    textColor,
    isLightBackground: contrastState.isLightBackground,
    brightness: contrastState.brightness,
  };
}
