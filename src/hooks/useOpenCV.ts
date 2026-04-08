import { useState, useEffect } from 'react';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cv: any;
    Module: unknown;
  }
}

type OpenCVStatus = 'loading' | 'ready' | 'error';

export function useOpenCV(): { cvReady: boolean; status: OpenCVStatus } {
  const [status, setStatus] = useState<OpenCVStatus>('loading');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.cv && typeof window.cv.Mat === 'function') {
      setStatus('ready');
      return;
    }

    const scriptId = 'opencv-js-script';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;

    const onReady = () => {
      // OpenCV.js calls Module.onRuntimeInitialized when the WASM is ready
      if (window.cv && typeof window.cv.Mat === 'function') {
        setStatus('ready');
      } else {
        // poll in case the callback fires slightly before cv.Mat is set
        const poll = setInterval(() => {
          if (window.cv && typeof window.cv.Mat === 'function') {
            clearInterval(poll);
            setStatus('ready');
          }
        }, 50);
        setTimeout(() => {
          clearInterval(poll);
          if (status !== 'ready') setStatus('error');
        }, 15_000);
      }
    };

    if (!script) {
      // Attach the runtime-init callback BEFORE loading the script
      (window as Window & { Module?: { onRuntimeInitialized?: () => void } }).Module = {
        onRuntimeInitialized: onReady,
      };

      script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.src =
        'https://docs.opencv.org/4.10.0/opencv.js';
      script.onerror = () => setStatus('error');
      document.head.appendChild(script);
    } else {
      // Script already added (strict-mode double-invoke) — just poll
      const poll = setInterval(() => {
        if (window.cv && typeof window.cv.Mat === 'function') {
          clearInterval(poll);
          setStatus('ready');
        }
      }, 100);
      return () => clearInterval(poll);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { cvReady: status === 'ready', status };
}
