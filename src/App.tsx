import { useState, useCallback } from 'react';
import { useOpenCV } from './hooks/useOpenCV';
import { analyzeARTImage } from './utils/imageProcessing';
import { ImageInput } from './components/ImageInput';
import { ResultDisplay } from './components/ResultDisplay';
import { ProcessingOverlay } from './components/ProcessingOverlay';
import type { AnalysisResult, ProcessingStatus } from './types';
import styles from './App.module.css';

export default function App() {
  const { cvReady, status: cvStatus } = useOpenCV();
  const [status, setStatus] = useState<ProcessingStatus>('idle');
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const handleImageReady = useCallback(
    async (dataUrl: string) => {
      setPreview(dataUrl);
      setError(null);
      setResult(null);

      if (!cvReady) {
        setError('OpenCV is still loading. Please wait a moment and try again.');
        return;
      }

      setStatus('processing');
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const cv = (window as any).cv;
        const res = await analyzeARTImage(cv, dataUrl);
        setResult(res);
        setStatus('done');
      } catch (err) {
        console.error(err);
        setError(
          `Processing failed: ${err instanceof Error ? err.message : String(err)}`
        );
        setStatus('error');
      }
    },
    [cvReady]
  );

  const handleReset = useCallback(() => {
    setResult(null);
    setPreview(null);
    setError(null);
    setStatus('idle');
  }, []);

  const isLoading = cvStatus === 'loading';
  const isBusy = status === 'processing' || isLoading;

  return (
    <div className={styles.app}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <span className={styles.logo}>🧬</span>
          <div>
            <h1 className={styles.appTitle}>ART Kit Analyser</h1>
            <p className={styles.appSub}>Antigen Rapid Test — T-line detection &amp; colour analysis</p>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        {/* OpenCV status banner */}
        {cvStatus === 'loading' && (
          <div className={styles.infoBanner}>
            Initialising OpenCV.js — this may take a few seconds on first load…
          </div>
        )}
        {cvStatus === 'error' && (
          <div className={`${styles.infoBanner} ${styles.errorBanner}`}>
            Failed to load OpenCV.js. Check your internet connection and refresh.
          </div>
        )}

        {/* Input — hide once we have a result */}
        {status !== 'done' && (
          <ImageInput onImageReady={handleImageReady} disabled={isBusy} />
        )}

        {/* Preview while processing */}
        {preview && status === 'processing' && (
          <div className={styles.previewCard}>
            <p className={styles.previewLabel}>Input image</p>
            <img src={preview} alt="Input preview" className={styles.previewImg} />
          </div>
        )}

        {/* Processing spinner */}
        {status === 'processing' && <ProcessingOverlay status="processing" />}
        {status === 'idle' && isLoading && <ProcessingOverlay status="loading" />}

        {/* Error */}
        {error && (
          <div className={styles.errorCard}>
            <strong>Error:</strong> {error}
            <button className={styles.retryBtn} onClick={handleReset}>
              Try again
            </button>
          </div>
        )}

        {/* Results */}
        {result && status === 'done' && (
          <ResultDisplay result={result} onReset={handleReset} />
        )}
      </main>

      <footer className={styles.footer}>
        <p>For informational purposes only — not a medical diagnostic tool.</p>
      </footer>
    </div>
  );
}
