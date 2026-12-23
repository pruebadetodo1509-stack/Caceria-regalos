import QRCode from 'qrcode';

export interface PrintableQrItem {
  id: string;
  label: string;
  subtitle: string;
  payload: string;
  accentHex: string;
  dataUrl: string;
}

export async function renderQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'L',
    margin: 2,
    width: 480,
    color: {
      dark: '#14261f',
      light: '#ffffff',
    },
  });
}

export async function downloadQrSheetPng(items: PrintableQrItem[], filename = 'pistas-qr-nochebuena.png'): Promise<void> {
  if (items.length === 0) return;

  const cols = 2;
  const rows = Math.ceil(items.length / cols);
  const cellW = 540;
  const cellH = 600;
  const padX = 50;
  const padY = 80;
  const canvas = document.createElement('canvas');
  canvas.width = padX * 2 + cols * cellW + 40;
  canvas.height = padY + rows * cellH + 60;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#163b2e';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Cacería de Regalos · Nochebuena', canvas.width / 2, 54);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * (cellW + 40);
    const y = padY + row * cellH + 16;

    // Card frame
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = item.accentHex || '#163b2e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x, y, cellW, cellH - 36, 18);
    ctx.fill();
    ctx.stroke();

    // Label
    ctx.fillStyle = item.accentHex || '#163b2e';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(item.label, x + cellW / 2, y + 50);

    ctx.fillStyle = '#5b4636';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(item.subtitle.slice(0, 42), x + cellW / 2, y + 84);

    // Draw QR image
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = item.dataUrl;
    });

    const qrSize = 420;
    ctx.drawImage(img, x + (cellW - qrSize) / 2, y + 104, qrSize, qrSize);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo crear la imagen PNG.'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve();
    }, 'image/png');
  });
}
