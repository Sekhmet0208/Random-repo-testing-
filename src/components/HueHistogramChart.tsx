import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { HueHistogram } from '../types';
import styles from './HistogramChart.module.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip);

interface Props {
  histogram: HueHistogram;
}

/** Map OpenCV HSV hue (0-179) to a CSS colour for the bar */
function hueToRgb(h: number): string {
  // OpenCV hue: 0-179 maps to 0-358°
  const deg = (h / 179) * 358;
  return `hsl(${deg}, 80%, 55%)`;
}

export function HueHistogramChart({ histogram }: Props) {
  const labels = Array.from({ length: 180 }, (_, i) => String(i));

  const backgroundColors = labels.map((_, i) => hueToRgb(i));

  const data = {
    labels,
    datasets: [
      {
        label: 'Hue',
        data: histogram.hue,
        backgroundColor: backgroundColors,
        borderWidth: 0,
        barPercentage: 1.0,
        categoryPercentage: 1.0,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 400 } as const,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items: { label: string }[]) => `Hue ${items[0].label}°`,
        },
      },
    },
    scales: {
      x: {
        title: { display: true, text: 'Hue (0–180, OpenCV HSV)', font: { size: 11 } },
        ticks: {
          maxTicksLimit: 10,
          font: { size: 10 },
          callback: (_: unknown, i: number) => (i % 20 === 0 ? String(i) : ''),
        },
      },
      y: {
        title: { display: true, text: 'Pixel count', font: { size: 11 } },
        ticks: { font: { size: 10 } },
      },
    },
  };

  return (
    <div className={styles.chartWrap}>
      <h3 className={styles.chartTitle}>HSV Hue Histogram</h3>
      <div className={styles.canvas}>
        <Bar data={data} options={options} />
      </div>
      <p className={styles.hint}>
        Red/pink signal: hue 0–10 and 170–179
      </p>
    </div>
  );
}
