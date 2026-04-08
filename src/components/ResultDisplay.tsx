import type { AnalysisResult } from '../types';
import { RGBHistogramChart } from './RGBHistogramChart';
import { HueHistogramChart } from './HueHistogramChart';
import { StatsPanel } from './StatsPanel';
import styles from './ResultDisplay.module.css';

interface Props {
  result: AnalysisResult;
  onReset: () => void;
}

export function ResultDisplay({ result, onReset }: Props) {
  const {
    annotatedImageDataUrl,
    tLineCropDataUrl,
    rgbHistogram,
    hueHistogram,
    stats,
    tLineDetected,
    warnings,
  } = result;

  return (
    <div className={styles.container}>
      {/* Warnings */}
      {warnings.length > 0 && (
        <div className={styles.warnings}>
          {warnings.map((w, i) => (
            <div key={i} className={styles.warning}>
              ⚠ {w}
            </div>
          ))}
        </div>
      )}

      {/* Summary stats */}
      <StatsPanel stats={stats} tLineDetected={tLineDetected} />

      {/* Images */}
      <div className={styles.imageSection}>
        <div className={styles.imageCard}>
          <h3 className={styles.imageTitle}>Corrected Image (with T-line overlay)</h3>
          <img
            src={annotatedImageDataUrl}
            alt="Corrected ART kit with T-line bounding box"
            className={styles.image}
          />
        </div>
        <div className={styles.imageCard}>
          <h3 className={styles.imageTitle}>T-line Crop Region</h3>
          <img
            src={tLineCropDataUrl}
            alt="Cropped T-line region"
            className={`${styles.image} ${styles.cropImage}`}
          />
          {!tLineDetected && (
            <p className={styles.noLine}>
              No T line detected in this region — likely negative
            </p>
          )}
        </div>
      </div>

      {/* Histograms */}
      <RGBHistogramChart histogram={rgbHistogram} />
      <HueHistogramChart histogram={hueHistogram} />

      {/* Reset */}
      <button className={styles.resetBtn} onClick={onReset}>
        ↩ Analyse another image
      </button>
    </div>
  );
}
