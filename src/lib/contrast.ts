export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return { r: 255, g: 255, b: 255 };
}

function linearizeChannel(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG 2.2 relative luminance (0 = pitch black, 1 = pure white) */
export function getRelativeLuminance(rgb: RgbColor): number {
  return (
    0.2126 * linearizeChannel(rgb.r) +
    0.7152 * linearizeChannel(rgb.g) +
    0.0722 * linearizeChannel(rgb.b)
  );
}

export function getPerceivedBrightness(rgb: RgbColor): number {
  return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
}

export function getHexBrightness(hex: string): number {
  return getPerceivedBrightness(hexToRgb(hex));
}

export function getGradientBrightness(fromHex: string, toHex: string): number {
  return (getHexBrightness(fromHex) + getHexBrightness(toHex)) / 2;
}

/**
 * Picks optimal accessible ink color (#0E0E0E vs #FFFFFF) against a static background brightness.
 * Threshold tuned so mid-bright colors like Brat Green (#8ACE00, ~0.68) get crisp dark ink.
 */
export function pickStaticAutoTextColor(brightness: number): "#0E0E0E" | "#FFFFFF" {
  return brightness >= 0.52 ? "#0E0E0E" : "#FFFFFF";
}

/**
 * Samples average perceived brightness of a rectangular region on a canvas/video
 * using a tiny 24x24 offscreen canvas (< 0.2ms per frame).
 */
export function sampleCanvasRegionBrightness(
  sourceCanvas: HTMLCanvasElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  samplerCanvas: HTMLCanvasElement,
): number {
  const size = 24;
  if (samplerCanvas.width !== size) samplerCanvas.width = size;
  if (samplerCanvas.height !== size) samplerCanvas.height = size;

  const ctx = samplerCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return 0.5;

  ctx.drawImage(sourceCanvas, rx, ry, rw, rh, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  let total = 0;
  const pixelCount = size * size;
  for (let i = 0; i < data.length; i += 4) {
    total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return total / (pixelCount * 255);
}

/**
 * Smooth frame-aware contrast tracker with hysteresis + color interpolation.
 * Prevents annoying flickering when video brightness hovers around mid-gray.
 */
export class DynamicContrastTracker {
  private smoothedBrightness: number | null = null;
  private isLightBg = true;
  /** Current text tone: 0 = dark ink (#0E0E0E), 1 = white ink (#FFFFFF) */
  private currentTone = 0;

  reset(initialBrightness = 0.9) {
    this.smoothedBrightness = initialBrightness;
    this.isLightBg = initialBrightness >= 0.52;
    this.currentTone = this.isLightBg ? 0 : 1;
  }

  update(rawBrightness: number, instant = false): {
    color: string;
    isLightBackground: boolean;
    brightness: number;
  } {
    if (this.smoothedBrightness === null || instant) {
      this.smoothedBrightness = rawBrightness;
      this.isLightBg = rawBrightness >= 0.52;
      this.currentTone = this.isLightBg ? 0 : 1;
    } else {
      // Exponential moving average to ignore single-frame flashes
      this.smoothedBrightness = this.smoothedBrightness * 0.8 + rawBrightness * 0.2;

      // Hysteresis band [0.45 .. 0.57] avoids rapid flip-flopping
      if (this.isLightBg && this.smoothedBrightness < 0.45) {
        this.isLightBg = false;
      } else if (!this.isLightBg && this.smoothedBrightness > 0.57) {
        this.isLightBg = true;
      }

      const targetTone = this.isLightBg ? 0 : 1;
      this.currentTone += (targetTone - this.currentTone) * 0.22;
    }

    const channel = Math.round(14 + this.currentTone * (255 - 14));
    const color = `rgb(${channel}, ${channel}, ${channel})`;

    return {
      color,
      isLightBackground: this.isLightBg,
      brightness: this.smoothedBrightness,
    };
  }
}
