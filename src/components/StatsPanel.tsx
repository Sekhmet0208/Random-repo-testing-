import type { RGBStats } from '../types';
import styles from './StatsPanel.module.css';

interface Props {
  stats: RGBStats;
  tLineDetected: boolean;
}

export function StatsPanel({ stats, tLineDetected }: Props) {
  const { meanR, meanG, meanB, dominantHex, redPinkPercent } = stats;

  const resultLabel = tLineDetected ? 'POSITIVE (T line detected)' : 'NEGATIVE (T line not detected)';
  const resultClass = tLineDetected ? styles.positive : styles.negative;

  return (
    <div className={styles.panel}>
      <h3 className={styles.title}>Analysis Summary</h3>

      <div className={`${styles.resultBadge} ${resultClass}`}>
        {tLineDetected ? '✓' : '✗'} {resultLabel}
      </div>

      <div className={styles.grid}>
        <div className={styles.stat}>
          <span className={styles.label}>Mean R</span>
          <span className={styles.value}>{meanR}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.label}>Mean G</span>
          <span className={styles.value}>{meanG}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.label}>Mean B</span>
          <span className={styles.value}>{meanB}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.label}>Red/Pink pixels</span>
          <span className={styles.value}>{redPinkPercent.toFixed(1)}%</span>
        </div>
      </div>

      <div className={styles.dominantRow}>
        <span className={styles.label}>Dominant colour</span>
        <div className={styles.swatchRow}>
          <span
            className={styles.swatch}
            style={{ background: dominantHex }}
            title={dominantHex}
          />
          <code className={styles.hex}>{dominantHex.toUpperCase()}</code>
        </div>
      </div>
    </div>
  );
}
