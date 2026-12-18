import QRCode from 'qrcode';
import type { PaymentOrder } from '../types/payment';
import { formatCurrency, formatDateTime } from './format';

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B2F3A',
      light: '#FFFFFF',
    },
  });
}

/**
 * Renders a crisp downloadable PNG card containing the QR code and order summary.
 */
export async function downloadOrderQrPng(order: PaymentOrder): Promise<void> {
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, order.qrPayload, {
    width: 360,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B2F3A',
      light: '#FFFFFF',
    },
  });

  const width = 480;
  const height = 620;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#F4F7F8';
  ctx.fillRect(0, 0, width, height);

  // Main white card
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(24, 24, width - 48, height - 48, 20);
  ctx.fill();
  ctx.strokeStyle = '#DCE4E7';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header band
  const grad = ctx.createLinearGradient(24, 24, width - 24, 130);
  grad.addColorStop(0, '#0B4654');
  grad.addColorStop(1, '#14677B');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(24, 24, width - 48, 108, [20, 20, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#B8E3EB';
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  ctx.fillText('TIDEPAY PAYMENT QR', 48, 60);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.fillText(formatCurrency(order.amount), 48, 102);

  // QR Frame
  const qrSize = 276;
  const qrX = (width - qrSize) / 2;
  const qrY = 158;
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  // Details
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 16px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(order.customerName, width / 2, 466);

  ctx.fillStyle = '#475569';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(order.orderId, width / 2, 492);

  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px Inter, system-ui, sans-serif';
  ctx.fillText(`Expires: ${formatDateTime(order.expiresAt)}`, width / 2, 520);
  ctx.fillText(`Status: ${order.status.toUpperCase()}`, width / 2, 542);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${order.orderId}-qr.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
