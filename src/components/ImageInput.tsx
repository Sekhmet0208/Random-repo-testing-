import { useRef, useCallback } from 'react';
import { useCamera } from '../hooks/useCamera';
import styles from './ImageInput.module.css';

interface Props {
  onImageReady: (dataUrl: string) => void;
  disabled?: boolean;
}

export function ImageInput({ onImageReady, disabled }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    videoRef,
    isCameraActive,
    cameraError,
    startCamera,
    stopCamera,
    captureFrame,
  } = useCamera();

  const handleCapture = useCallback(() => {
    const frame = captureFrame();
    if (frame) {
      stopCamera();
      onImageReady(frame);
    }
  }, [captureFrame, stopCamera, onImageReady]);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // Reset input so same file can be picked again
      e.target.value = '';

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onImageReady(reader.result);
        }
      };
      reader.readAsDataURL(file);
    },
    [onImageReady]
  );

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Load Test Kit Image</h2>

      {/* Camera preview */}
      {isCameraActive && (
        <div className={styles.cameraWrap}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={styles.video}
          />
          <div className={styles.cameraButtons}>
            <button
              className={`${styles.btn} ${styles.btnCapture}`}
              onClick={handleCapture}
              disabled={disabled}
            >
              📸 Capture
            </button>
            <button
              className={`${styles.btn} ${styles.btnSecondary}`}
              onClick={stopCamera}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!isCameraActive && (
        <div className={styles.inputRow}>
          <button
            className={`${styles.btn} ${styles.btnCamera}`}
            onClick={startCamera}
            disabled={disabled}
          >
            📷 Use Camera
          </button>

          <button
            className={`${styles.btn} ${styles.btnUpload}`}
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
          >
            📁 Upload File
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            className={styles.hiddenInput}
            onChange={handleFileChange}
            disabled={disabled}
          />
        </div>
      )}

      {cameraError && (
        <p className={styles.error}>{cameraError}</p>
      )}

      <p className={styles.hint}>
        Accepted formats: JPG, PNG, HEIC, WebP
      </p>
    </div>
  );
}
