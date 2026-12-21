import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
}

export function QrCodeCanvas({ value, size = 180 }: QrCodeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    void QRCode.toCanvas(canvas, value, {
      width: size,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  }, [value, size]);

  return (
    <div className="inline-flex items-center justify-center rounded-xl bg-white p-2 border border-slate-200">
      <canvas
        ref={canvasRef}
        aria-label={`QR code for joining ${value}`}
        width={size}
        height={size}
        className="block rounded"
      />
    </div>
  );
}
