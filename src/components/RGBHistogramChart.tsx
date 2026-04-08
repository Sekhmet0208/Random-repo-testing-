import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import type { ChannelHistogram } from '../types';
import styles from './HistogramChart.module.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface Props {
  histogram: ChannelHistogram;
}

// Downsample to every Nth bin for performance
const STEP = 4;

export function RGBHistogramChart({ histogram }: Props) {
  const labels = Array.from({ length: Math.ceil(256 / STEP) }, (_, i) =>
    String(i * STEP)
  );

  const sample = (arr: number[]) =>
    Array.from({ length: Math.ceil(arr.length / STEP) }, (_, i) =>
      arr[i * STEP] ?? 0
    );

  const data = {
    labels,
    datasets: [
      {
        label: 'Red',
        data: sample(histogram.red),
        borderColor: 'rgba(239,68,68,0.9)',
        backgroundColor: 'rgba(239,68,68,0.18)',
        borderWidth: 1.5,
        pointRadius: 0,
        fill: true,
        tension: 0.3,
      },
      {
        label: 'Green',
        data: sample(histogram.green),
        borderColor: 'rgba(34,197,94,0.9)',
        backgroundColor: 'rgba(34,197,94,0.18)',
        borderWidth: 1.5,
        pointRadius: 0,
        fill: true,
        tension: 0.3,
      },
      {
        label: 'Blue',
        data: sample(histogram.blue),
        borderColor: 'rgba(59,130,246,0.9)',
        backgroundColor: 'rgba(59,130,246,0.18)',
        borderWidth: 1.5,
        pointRadius: 0,
        fill: true,
        tension: 0.3,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 400 } as const,
    plugins: {
      legend: { position: 'top' as const, labels: { boxWidth: 12, font: { size: 11 } } },
      title: { display: false },
      tooltip: { mode: 'index' as const, intersect: false },
    },
    scales: {
      x: {
        title: { display: true, text: 'Intensity (0–255)', font: { size: 11 } },
        ticks: { maxTicksLimit: 9, font: { size: 10 } },
      },
      y: {
        title: { display: true, text: 'Pixel count', font: { size: 11 } },
        ticks: { font: { size: 10 } },
      },
    },
  };

  return (
    <div className={styles.chartWrap}>
      <h3 className={styles.chartTitle}>RGB Channel Histogram</h3>
      <div className={styles.canvas}>
        <Line data={data} options={options} />
      </div>
    </div>
  );
}
