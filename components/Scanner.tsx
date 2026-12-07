'use client';
import { useEffect, useRef, useState } from 'react';

// BarcodeDetector first, ZXing-js fallback. EAN-13, UPC, QR, GS1 DataMatrix, GS1-128.
export default function Scanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const cb = useRef(onResult);
  cb.current = onResult;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let stopZxing: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const done = (text: string) => {
      if (stopped) return;
      stopped = true;
      navigator.vibrate?.(60);
      cb.current(text);
    };

    (async () => {
      try {
        const BD = (window as any).BarcodeDetector;
        const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code', 'data_matrix', 'code_128'];
        const supported: string[] = BD ? await BD.getSupportedFormats() : [];
        if (BD && supported.includes('ean_13')) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (!video.current) return;
          video.current.srcObject = stream;
          await video.current.play();
          const det = new BD({ formats: wanted.filter((f) => supported.includes(f)) });
          const loop = async () => {
            if (stopped || !video.current) return;
            try {
              const codes = await det.detect(video.current);
              if (codes[0]?.rawValue) return done(codes[0].rawValue);
            } catch {}
            timer = setTimeout(loop, 200);
          };
          loop();
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromVideoDevice(undefined, video.current!, (res) => {
            if (res) { controls.stop(); done(res.getText()); }
          });
          stopZxing = () => controls.stop();
        }
      } catch (e: any) {
        setErr(e?.name === 'NotAllowedError' ? 'The camera is blocked. Allow camera access in your browser settings, or go back and tap “Type it in”.' : 'No camera found. Go back and tap “Type it in” instead.');
      }
    })();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      stopZxing?.();
    };
  }, []);

  return (
    <div className="relative rounded-xl2 overflow-hidden bg-soil aspect-[4/3]">
      <video ref={video} className="w-full h-full object-cover" muted playsInline />
      <div className="absolute inset-8 border-2 border-cream/80 rounded-2xl pointer-events-none" />
      <div className="absolute inset-x-10 top-1/2 h-0.5 bg-clay/80 animate-pulse pointer-events-none" />
      {err && <p className="absolute inset-x-0 bottom-14 text-center text-cream text-sm px-4">{err}</p>}
      <button className="absolute bottom-3 right-3 btn bg-cream/90 text-bark" onClick={onClose}>Close</button>
    </div>
  );
}
