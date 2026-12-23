import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Flashlight, ImageUp, Keyboard, QrCode, X } from 'lucide-react';
import { encodeClueQr, encodeGrinchQr, encodeSurpriseQr } from '../game/codec';
import { SAMPLE_CLUES } from '../game/rules';
import { detectQrFromImageFile, detectQrFromVideo } from '../utils/qrScanner';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onCodeDetected: (rawText: string) => void;
  doneClues: number[];
}

export function QrScannerModal({ open, onClose, onCodeDetected, doneClues }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafTimerRef = useRef<number | null>(null);
  const scanningRef = useRef<boolean>(false);
  const lastFiredRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [showManual, setShowManual] = useState<boolean>(false);
  const [manualCode, setManualCode] = useState<string>('');
  const [photoStatus, setPhotoStatus] = useState<string>('');

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (rafTimerRef.current) {
      window.clearTimeout(rafTimerRef.current);
      rafTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const handleDecoded = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const now = Date.now();
      if (lastFiredRef.current.text === clean && now - lastFiredRef.current.at < 2000) {
        return;
      }
      lastFiredRef.current = { text: clean, at: now };
      stopCamera();
      onCodeDetected(clean);
    },
    [onCodeDetected, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      setPhotoStatus('');
      setShowManual(false);
      return;
    }

    let cancelled = false;

    const start = async () => {
      setCameraState('starting');
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError('Este navegador no permite acceso directo a la cámara. Usa una foto del QR o pega el código.');
        setShowManual(true);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities ? (track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean }) : {};
        setTorchSupported(Boolean(caps.torch));
        setCameraState('active');
        scanningRef.current = true;

        const loop = async () => {
          if (!scanningRef.current || cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c) {
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              const hit = await detectQrFromVideo(v, c, ctx);
              if (hit && scanningRef.current && !cancelled) {
                handleDecoded(hit);
                return;
              }
            }
          }
          if (scanningRef.current && !cancelled) {
            rafTimerRef.current = window.setTimeout(loop, 180);
          }
        };
        void loop();
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Habilítalo en los ajustes o sube una foto del QR.'
            : 'No se pudo abrir la cámara. Puedes subir una foto del código QR o ingresarlo manualmente.';
        setCameraState('error');
        setCameraError(msg);
        setShowManual(true);
      }
    };

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [handleDecoded, open, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoStatus('Analizando imagen...');
    const hit = await detectQrFromImageFile(file);
    if (hit) {
      setPhotoStatus('');
      handleDecoded(hit);
    } else {
      setPhotoStatus('No se detectó ningún código QR válido en la foto.');
    }
  };

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDecoded(manualCode.trim());
    setManualCode('');
  };

  const simulateNextSampleClue = () => {
    const nextIdx = [1, 2, 3, 4, 5, 6].find((n) => !doneClues.includes(n)) || 1;
    const draft = SAMPLE_CLUES[nextIdx - 1];
    handleDecoded(encodeClueQr({ i: nextIdx, c: draft.c, q: draft.q, o: draft.o }));
  };

  const simulateSampleGrinch = () => {
    handleDecoded(encodeGrinchQr({ x: 99, s: 15, m: 'Canta un fragmento de tu villancico favorito' }));
  };

  const simulateSampleSurpriseBox = () => {
    handleDecoded(encodeSurpriseQr({ id: `box-${Date.now().toString(36)}`, ev: 'santa', s: 10, m: 'Caja Sorpresa aleatoria' }));
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/80 p-3 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Escáner de código QR"
    >
      <div className="festive-card w-full max-w-[420px] rounded-3xl overflow-hidden anim-sheet max-h-[90vh] flex flex-col">
        <div className="pt-2.5 pb-1 bg-[var(--surface-muted)] sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-[var(--border)] mx-auto" />
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)]">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#d99716]" />
            <h2 className="font-display text-2xl font-bold leading-none">Escanear QR</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[var(--border)]/40 transition-colors"
            aria-label="Cerrar escáner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          <div className="relative w-full aspect-square max-h-64 rounded-2xl overflow-hidden bg-[#081510] border border-[#d99716]/30 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${cameraState === 'active' ? 'opacity-100' : 'opacity-0'}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative w-48 h-48 rounded-2xl shadow-[0_0_0_999px_rgba(8,21,16,0.48)]">
                  <span className="absolute top-0 left-0 w-7 h-7 border-t-[3.5px] border-l-[3.5px] border-[#f5c542] rounded-tl-xl" />
                  <span className="absolute top-0 right-0 w-7 h-7 border-t-[3.5px] border-r-[3.5px] border-[#f5c542] rounded-tr-xl" />
                  <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3.5px] border-l-[3.5px] border-[#f5c542] rounded-bl-xl" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3.5px] border-r-[3.5px] border-[#f5c542] rounded-br-xl" />
                  <div className="absolute left-3 right-3 top-2 h-0.5 bg-[#f5c542] shadow-[0_0_12px_#f5c542] anim-scan" />
                </div>
              </div>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#f8efd9] p-4 text-center">
                <Camera className="w-9 h-9 text-[#f3c14d]" />
                <p className="text-sm">Activando cámara...</p>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#f8efd9] p-5 text-center">
                <Camera className="w-9 h-9 text-[#d43747]" />
                <p className="text-sm leading-snug">{cameraError}</p>
              </div>
            )}

            {torchSupported && cameraState === 'active' && (
              <button
                type="button"
                onClick={toggleTorch}
                className="absolute bottom-3 right-3 px-3 py-2 rounded-xl bg-black/60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Flashlight className="w-4 h-4" />
                {torchOn ? 'Apagar luz' : 'Linterna'}
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handlePhotoChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-2.5 px-3 rounded-xl festive-muted font-semibold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <ImageUp className="w-4 h-4 text-[#d99716]" />
              Foto QR
            </button>
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="flex-1 py-2.5 px-3 rounded-xl festive-muted font-semibold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Keyboard className="w-4 h-4 text-[#1f5a43] dark:text-[#6fd3a7]" />
              {showManual ? 'Ocultar manual' : 'Código manual'}
            </button>
          </div>

          {photoStatus && (
            <p className="text-xs text-center text-[#b3202f] dark:text-[#ff9aa4] font-medium">
              {photoStatus}
            </p>
          )}

          {showManual && (
            <div className="festive-muted rounded-2xl p-3 space-y-3">
              <form onSubmit={submitManual} className="space-y-2">
                <label htmlFor="manual-qr-input" className="block text-xs font-semibold text-[var(--ink-muted)]">
                  Pega un código QR (N1. o JSON)
                </label>
                <div className="flex gap-2">
                  <input
                    id="manual-qr-input"
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="N1. ..."
                    className="flex-1 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#b3202f] hover:bg-[#961926] text-white text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    Abrir
                  </button>
                </div>
              </form>

              <div className="pt-2 border-t border-[var(--border)]">
                <p className="text-xs font-semibold text-[var(--ink-muted)] mb-2">
                  Prueba rápida sin cámara:
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={simulateNextSampleClue}
                    className="px-3 py-1.5 rounded-lg bg-[#1f5a43] text-white text-xs font-semibold"
                  >
                    Pista siguiente
                  </button>
                  <button
                    type="button"
                    onClick={simulateSampleGrinch}
                    className="px-3 py-1.5 rounded-lg bg-[#2f7d32] text-white text-xs font-semibold"
                  >
                    Reto Grinch
                  </button>
                  <button
                    type="button"
                    onClick={simulateSampleSurpriseBox}
                    className="px-3 py-1.5 rounded-lg bg-[#d99716] text-[#1a1206] text-xs font-semibold"
                  >
                    Caja sorpresa
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
