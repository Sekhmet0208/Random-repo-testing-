import styles from './ProcessingOverlay.module.css';

interface Props {
  status: 'loading' | 'processing';
}

const messages: Record<Props['status'], string> = {
  loading: 'Loading OpenCV.js…',
  processing: 'Analysing image…',
};

const details: Record<Props['status'], string> = {
  loading: 'Downloading WebAssembly module (~8 MB), please wait.',
  processing:
    'Detecting kit outline → correcting perspective → locating T line → computing histograms',
};

export function ProcessingOverlay({ status }: Props) {
  return (
    <div className={styles.overlay}>
      <div className={styles.spinner} />
      <p className={styles.message}>{messages[status]}</p>
      <p className={styles.detail}>{details[status]}</p>
    </div>
  );
}
