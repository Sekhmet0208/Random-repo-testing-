export interface RGBStats {
  meanR: number;
  meanG: number;
  meanB: number;
  dominantHex: string;
  redPinkPercent: number;
}

export interface ChannelHistogram {
  /** 256 bins, index = intensity 0-255 */
  red: number[];
  green: number[];
  blue: number[];
}

export interface HueHistogram {
  /** 180 bins, index = hue 0-179 */
  hue: number[];
}

export interface AnalysisResult {
  /** Data URL of the warped/corrected full image with bounding box overlay */
  annotatedImageDataUrl: string;
  /** Data URL of the tight crop around the T-line region */
  tLineCropDataUrl: string;
  rgbHistogram: ChannelHistogram;
  hueHistogram: HueHistogram;
  stats: RGBStats;
  tLineDetected: boolean;
  warnings: string[];
  /** Bounding box of T-line within the corrected image (for display info) */
  tLineBox: { x: number; y: number; w: number; h: number };
}

export type ProcessingStatus =
  | 'idle'
  | 'loading'
  | 'processing'
  | 'done'
  | 'error';
