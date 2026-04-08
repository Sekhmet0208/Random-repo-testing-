/**
 * Core OpenCV.js image-processing pipeline for ART kit analysis.
 *
 * Pipeline:
 *  1. Load image into cv.Mat
 *  2. Blur check (Laplacian variance)
 *  3. CLAHE if contrast is low
 *  4. Find largest rectangular contour (the kit outline)
 *  5. Perspective warp → corrected flat image
 *  6. Detect orientation (landscape vs portrait) and normalise to portrait
 *     with the T-line region at the top
 *  7. Heuristic T-line detection (scan horizontal bands for red/pink peak)
 *  8. Crop T-line region
 *  9. Draw bounding box on corrected image
 * 10. Compute RGB + Hue histograms and stats
 */

import type { AnalysisResult } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CV = any;

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

function matToDataURL(cv: CV, mat: CV): string {
  const canvas = document.createElement('canvas');
  cv.imshow(canvas, mat);
  return canvas.toDataURL('image/png');
}

/** Load a data-url or Blob URL into an HTMLImageElement and then into a cv.Mat */
function dataURLToMat(cv: CV, dataUrl: string): Promise<CV> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const mat = cv.imread(canvas);
      resolve(mat);
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/** Compute Laplacian variance (sharpness estimator) */
function laplacianVariance(cv: CV, gray: CV): number {
  const lap = new cv.Mat();
  cv.Laplacian(gray, lap, cv.CV_64F);
  const mean = new cv.Mat();
  const stddev = new cv.Mat();
  cv.meanStdDev(lap, mean, stddev);
  const sigma = stddev.doubleAt(0, 0);
  const variance = sigma * sigma;
  lap.delete();
  mean.delete();
  stddev.delete();
  return variance;
}

/** Compute mean of a single-channel Mat */
function matMean(cv: CV, mat: CV): number {
  const m = cv.mean(mat);
  return m[0];
}

/** Sort 4 points: top-left, top-right, bottom-right, bottom-left */
function sortCorners(pts: { x: number; y: number }[]): { x: number; y: number }[] {
  const sorted = [...pts].sort((a, b) => a.y - b.y);
  const top = sorted.slice(0, 2).sort((a, b) => a.x - b.x);
  const bottom = sorted.slice(2, 4).sort((a, b) => a.x - b.x);
  return [top[0], top[1], bottom[1], bottom[0]]; // TL, TR, BR, BL
}

/** Euclidean distance */
function dist(
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

// --------------------------------------------------------------------------
// Main pipeline
// --------------------------------------------------------------------------

export async function analyzeARTImage(
  cv: CV,
  dataUrl: string
): Promise<AnalysisResult> {
  const warnings: string[] = [];

  // 1. Load
  const src = await dataURLToMat(cv, dataUrl);

  // Convert to grayscale for most operations
  const gray = new cv.Mat();
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

  // 2. Blur check
  const sharpness = laplacianVariance(cv, gray);
  if (sharpness < 80) {
    warnings.push(
      `Image appears blurry (sharpness score ${sharpness.toFixed(1)} < 80). ` +
        'For best results, retake the photo with the camera held steady.'
    );
  }

  // 3. CLAHE if low contrast
  const meanBrightness = matMean(cv, gray);
  let processGray = gray.clone();
  if (meanBrightness < 60 || meanBrightness > 220) {
    warnings.push('Low or high contrast detected — applying adaptive equalisation (CLAHE).');
    const clahe = new cv.CLAHE(2.0, new cv.Size(8, 8));
    clahe.apply(gray, processGray);
    clahe.delete();
  }

  // 4. Find kit outline ---------------------------------------------------
  const blurred = new cv.Mat();
  cv.GaussianBlur(processGray, blurred, new cv.Size(5, 5), 0);

  const edges = new cv.Mat();
  cv.Canny(blurred, edges, 30, 90);

  // Dilate to close small gaps
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  const dilated = new cv.Mat();
  cv.dilate(edges, dilated, kernel, new cv.Point(-1, -1), 2);

  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(dilated, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  // Pick the largest rectangular-ish contour
  let bestContour: CV | null = null;
  let bestArea = 0;
  const imageArea = src.rows * src.cols;

  const rectContours: { contour: CV; area: number }[] = [];

  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i);
    const area = cv.contourArea(c);
    if (area < imageArea * 0.05) { c.delete(); continue; } // ignore tiny

    const peri = cv.arcLength(c, true);
    const approx = new cv.Mat();
    cv.approxPolyDP(c, approx, 0.02 * peri, true);

    if (approx.rows >= 4 && approx.rows <= 8) {
      rectContours.push({ contour: approx, area });
      if (area > bestArea) {
        bestArea = area;
        if (bestContour) bestContour.delete();
        bestContour = approx.clone();
      }
    } else {
      approx.delete();
    }
    c.delete();
  }

  if (rectContours.length > 1) {
    warnings.push(
      `${rectContours.length} potential test kits detected — analysing the largest one.`
    );
  }

  // Clean up
  rectContours.forEach((r) => r.contour.delete());
  blurred.delete();
  edges.delete();
  dilated.delete();
  kernel.delete();
  contours.delete();
  hierarchy.delete();

  // 5. Perspective warp ---------------------------------------------------
  let corrected: CV;

  if (bestContour && bestArea > imageArea * 0.05) {
    // Extract 4 corner points from the best contour
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < bestContour.rows; i++) {
      pts.push({ x: bestContour.intAt(i, 0), y: bestContour.intAt(i, 1) });
    }
    bestContour.delete();

    // If more than 4 points, keep the 4 extreme ones
    const fourPts =
      pts.length === 4
        ? pts
        : (() => {
            const hull: { x: number; y: number }[] = [];
            // pick 4 corners by projecting onto diagonals
            const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
            const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
            const quadrants = [
              pts.filter((p) => p.x < cx && p.y < cy),
              pts.filter((p) => p.x >= cx && p.y < cy),
              pts.filter((p) => p.x >= cx && p.y >= cy),
              pts.filter((p) => p.x < cx && p.y >= cy),
            ];
            for (const q of quadrants) {
              if (q.length === 0) continue;
              // Point farthest from centre in each quadrant
              hull.push(
                q.reduce((best, p) =>
                  (p.x - cx) ** 2 + (p.y - cy) ** 2 >
                  (best.x - cx) ** 2 + (best.y - cy) ** 2
                    ? p
                    : best
                )
              );
            }
            return hull.length === 4 ? hull : pts.slice(0, 4);
          })();

    const corners = sortCorners(fourPts);
    const [tl, tr, br, bl] = corners;

    const wW = Math.max(dist(tl, tr), dist(bl, br));
    const wH = Math.max(dist(tl, bl), dist(tr, br));

    const srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
      tl.x, tl.y,
      tr.x, tr.y,
      br.x, br.y,
      bl.x, bl.y,
    ]);
    const dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
      0, 0,
      wW, 0,
      wW, wH,
      0, wH,
    ]);

    const M = cv.getPerspectiveTransform(srcPts, dstPts);
    corrected = new cv.Mat();
    cv.warpPerspective(src, corrected, M, new cv.Size(wW, wH));

    srcPts.delete();
    dstPts.delete();
    M.delete();
  } else {
    // No good contour — warn and use the original
    warnings.push(
      'Could not detect the test kit outline. Using the full image. Results may be less accurate.'
    );
    corrected = src.clone();
  }

  // 6. Normalise orientation ----------------------------------------------
  // We want the kit in PORTRAIT mode with the strip running top-to-bottom
  // (narrow axis = width, long axis = height).
  // If currently landscape, rotate 90° CW so that the narrow dimension becomes width.
  if (corrected.cols > corrected.rows) {
    const rotated = new cv.Mat();
    cv.rotate(corrected, rotated, cv.ROTATE_90_CLOCKWISE);
    corrected.delete();
    corrected = rotated;
  }

  // 7. Heuristic T-line detection -----------------------------------------
  // Strategy: convert corrected to grayscale, look at horizontal bands
  // for where there is a strong dark or coloured line (the test line).
  // ART kits typically have: [sample well] [C line] [T line] [sample window edge]
  // In our normalised portrait, the strip runs top→bottom.
  // We skip the top 15% (edge/label area) and scan the middle 70%.

  const corrGray = new cv.Mat();
  cv.cvtColor(corrected, corrGray, cv.COLOR_RGBA2GRAY);

  const stripHeight = corrected.rows;
  const stripWidth = corrected.cols;

  // We look for horizontal lines by computing the mean of each row in the
  // centre 60% of the width (avoid the labelled edges).
  const xStart = Math.floor(stripWidth * 0.20);
  const xEnd = Math.floor(stripWidth * 0.80);
  const yStart = Math.floor(stripHeight * 0.15);
  const yEnd = Math.floor(stripHeight * 0.85);

  // Row-wise mean intensity in the centre band
  const rowMeans: number[] = [];
  for (let y = yStart; y < yEnd; y++) {
    let sum = 0;
    for (let x = xStart; x < xEnd; x++) {
      sum += corrGray.ucharAt(y, x);
    }
    rowMeans.push(sum / (xEnd - xStart));
  }

  // Detect dark dips (lines are darker than background)
  const overallMean =
    rowMeans.reduce((a, b) => a + b, 0) / rowMeans.length;
  const threshold = overallMean * 0.85; // 15% darker than mean

  // Find contiguous dip regions
  type Band = { start: number; end: number; minVal: number };
  const bands: Band[] = [];
  let inBand = false;
  let bandStart = 0;
  let bandMin = 255;

  for (let i = 0; i < rowMeans.length; i++) {
    const v = rowMeans[i];
    if (v < threshold) {
      if (!inBand) { inBand = true; bandStart = i; bandMin = v; }
      else if (v < bandMin) bandMin = v;
    } else {
      if (inBand) {
        bands.push({ start: yStart + bandStart, end: yStart + i, minVal: bandMin });
        inBand = false;
        bandMin = 255;
      }
    }
  }
  if (inBand) {
    bands.push({ start: yStart + bandStart, end: yEnd, minVal: bandMin });
  }

  corrGray.delete();

  // ART strips normally have 2 lines: C and T.
  // In our orientation (sample well at bottom), T comes second from top.
  // We pick the TOP-MOST band as C, next as T — or, if only one band, that's T.
  const tLineBox = (() => {
    if (bands.length === 0) {
      // No line found — use region 40-55% of height as fallback
      const fallbackY = Math.floor(stripHeight * 0.40);
      const fallbackH = Math.floor(stripHeight * 0.15);
      const pad = Math.floor(stripWidth * 0.05);
      return { x: pad, y: fallbackY, w: stripWidth - 2 * pad, h: fallbackH };
    }

    // Sort bands by position
    const sorted = [...bands].sort((a, b) => a.start - b.start);

    // T line = second band (index 1) if ≥2, else first
    const tBand = sorted.length >= 2 ? sorted[1] : sorted[0];

    const pad = Math.floor(stripWidth * 0.05);
    const bandH = tBand.end - tBand.start;
    const extraPad = Math.max(Math.floor(bandH * 0.5), Math.floor(stripWidth * 0.05));

    return {
      x: pad,
      y: Math.max(0, tBand.start - extraPad),
      w: stripWidth - 2 * pad,
      h: bandH + 2 * extraPad,
    };
  })();

  const tLineDetected = bands.length > 0;
  if (!tLineDetected) {
    warnings.push('No T line visible — result is likely NEGATIVE.');
  }

  // 8. Crop T-line region -------------------------------------------------
  const roi = new cv.Rect(
    tLineBox.x,
    tLineBox.y,
    Math.min(tLineBox.w, corrected.cols - tLineBox.x),
    Math.min(tLineBox.h, corrected.rows - tLineBox.y)
  );
  const tLineMat = corrected.roi(roi);
  const tLineCropDataUrl = matToDataURL(cv, tLineMat);

  // 9. Draw bounding box on a copy of corrected ---------------------------
  const annotated = corrected.clone();
  cv.rectangle(
    annotated,
    new cv.Point(tLineBox.x, tLineBox.y),
    new cv.Point(tLineBox.x + tLineBox.w, tLineBox.y + tLineBox.h),
    new cv.Scalar(0, 255, 128, 255), // bright green
    3
  );
  // Small label
  cv.putText(
    annotated,
    'T-line region',
    new cv.Point(tLineBox.x + 4, Math.max(tLineBox.y - 6, 14)),
    cv.FONT_HERSHEY_SIMPLEX,
    0.6,
    new cv.Scalar(0, 255, 128, 255),
    2
  );

  const annotatedImageDataUrl = matToDataURL(cv, annotated);
  annotated.delete();
  corrected.delete();

  // 10. Histograms & stats ------------------------------------------------
  const { rgbHistogram, hueHistogram, stats } = computeHistogramsAndStats(cv, tLineMat);
  tLineMat.delete();
  src.delete();
  gray.delete();
  processGray.delete();

  return {
    annotatedImageDataUrl,
    tLineCropDataUrl,
    rgbHistogram,
    hueHistogram,
    stats,
    tLineDetected,
    warnings,
    tLineBox,
  };
}

// --------------------------------------------------------------------------
// Histograms & stats
// --------------------------------------------------------------------------

function computeHistogramsAndStats(
  cv: CV,
  mat: CV
): {
  rgbHistogram: { red: number[]; green: number[]; blue: number[] };
  hueHistogram: { hue: number[] };
  stats: import('../types').RGBStats;
} {
  // Convert to 3-channel BGR (OpenCV internal)
  const bgr = new cv.Mat();
  cv.cvtColor(mat, bgr, cv.COLOR_RGBA2BGR);

  // Split channels
  const bgrVec = new cv.MatVector();
  cv.split(bgr, bgrVec);
  const bCh = bgrVec.get(0);
  const gCh = bgrVec.get(1);
  const rCh = bgrVec.get(2);

  const histSize = new cv.MatVector();
  const s256 = new cv.Mat(1, 1, cv.CV_32S);
  s256.intPtr(0, 0)[0] = 256;
  histSize.push_back(s256);

  const ranges256 = new cv.Mat(1, 2, cv.CV_32F);
  ranges256.floatPtr(0, 0)[0] = 0;
  ranges256.floatPtr(0, 1)[0] = 256;

  const mask = new cv.Mat();

  const calcHist1 = (ch: CV) => {
    const histVec = new cv.MatVector();
    histVec.push_back(ch);
    const hist = new cv.Mat();
    cv.calcHist(histVec, [0], mask, hist, histSize, ranges256);
    const arr = Array.from({ length: 256 }, (_, i) => hist.floatAt(i, 0));
    hist.delete();
    histVec.delete();
    return arr;
  };

  const red = calcHist1(rCh);
  const green = calcHist1(gCh);
  const blue = calcHist1(bCh);

  // HSV hue histogram
  const hsv = new cv.Mat();
  cv.cvtColor(bgr, hsv, cv.COLOR_BGR2HSV);
  const hsvVec = new cv.MatVector();
  cv.split(hsv, hsvVec);
  const hCh = hsvVec.get(0);

  const histSize180 = new cv.MatVector();
  const s180 = new cv.Mat(1, 1, cv.CV_32S);
  s180.intPtr(0, 0)[0] = 180;
  histSize180.push_back(s180);

  const ranges180 = new cv.Mat(1, 2, cv.CV_32F);
  ranges180.floatPtr(0, 0)[0] = 0;
  ranges180.floatPtr(0, 1)[0] = 180;

  const hHistVec = new cv.MatVector();
  hHistVec.push_back(hCh);
  const hHist = new cv.Mat();
  cv.calcHist(hHistVec, [0], mask, hHist, histSize180, ranges180);
  const hue = Array.from({ length: 180 }, (_, i) => hHist.floatAt(i, 0));

  // Stats
  const meanMat = cv.mean(bgr);
  const meanR = Math.round(meanMat[2]);
  const meanG = Math.round(meanMat[1]);
  const meanB = Math.round(meanMat[0]);

  // Dominant colour = mode of each channel (peak of histogram)
  const peakR = red.indexOf(Math.max(...red));
  const peakG = green.indexOf(Math.max(...green));
  const peakB = blue.indexOf(Math.max(...blue));
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  const dominantHex = `#${toHex(peakR)}${toHex(peakG)}${toHex(peakB)}`;

  // Red/pink pixel percentage: hue 0-10 and 170-179 (OpenCV HSV hue is 0-179)
  const totalPixels = mat.rows * mat.cols;
  let redPinkCount = 0;
  for (let h = 0; h <= 10; h++) redPinkCount += hue[h];
  for (let h = 170; h < 180; h++) redPinkCount += hue[h];
  const redPinkPercent = totalPixels > 0 ? (redPinkCount / totalPixels) * 100 : 0;

  // Cleanup
  bgr.delete();
  bCh.delete(); gCh.delete(); rCh.delete();
  bgrVec.delete();
  s256.delete();
  ranges256.delete();
  hsv.delete();
  hCh.delete();
  hsvVec.delete();
  s180.delete();
  ranges180.delete();
  hHistVec.delete();
  hHist.delete();
  histSize.delete();
  histSize180.delete();
  mask.delete();

  return {
    rgbHistogram: { red, green, blue },
    hueHistogram: { hue },
    stats: { meanR, meanG, meanB, dominantHex, redPinkPercent },
  };
}
