import jsQR from 'jsqr';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: {
      new (opts?: { formats?: string[] }): BarcodeDetectorLike;
      getSupportedFormats?: () => Promise<string[]>;
    };
  }
}

let cachedDetector: BarcodeDetectorLike | null | undefined;

async function getBarcodeDetector(): Promise<BarcodeDetectorLike | null> {
  if (cachedDetector !== undefined) return cachedDetector;
  try {
    if (window.BarcodeDetector) {
      const supported = window.BarcodeDetector.getSupportedFormats
        ? await window.BarcodeDetector.getSupportedFormats()
        : ['qr_code'];
      if (supported.includes('qr_code')) {
        cachedDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
        return cachedDetector;
      }
    }
  } catch {
    // Fall back to jsQR.
  }
  cachedDetector = null;
  return null;
}

export async function detectQrFromVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): Promise<string | null> {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;

  const detector = await getBarcodeDetector();
  if (detector) {
    try {
      const hits = await detector.detect(video);
      if (hits.length > 0 && hits[0].rawValue) {
        return hits[0].rawValue;
      }
    } catch {
      cachedDetector = null;
    }
  }

  const scale = Math.min(1, 460 / video.videoWidth);
  canvas.width = Math.max(1, Math.floor(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.floor(video.videoHeight * scale));
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'dontInvert',
  });
  return result?.data || null;
}

export async function detectQrFromImageFile(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        const maxSide = 1100;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.floor(img.width * scale));
        canvas.height = Math.max(1, Math.floor(img.height * scale));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const detector = await getBarcodeDetector();
        if (detector) {
          try {
            const hits = await detector.detect(canvas);
            if (hits.length > 0 && hits[0].rawValue) {
              resolve(hits[0].rawValue);
              return;
            }
          } catch {
            // Fall through to jsQR.
          }
        }

        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(data.data, data.width, data.height, {
          inversionAttempts: 'attemptBoth',
        });
        resolve(result?.data || null);
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };

    img.src = objectUrl;
  });
}
