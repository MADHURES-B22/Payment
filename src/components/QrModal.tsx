import { useEffect, useRef, useState } from 'react';
import { Copy, Check, Download, Webhook, X, Clock } from 'lucide-react';
import type { PaymentOrder } from '../types/payment';
import { formatCountdown, formatCurrency, formatDateTime } from '../lib/format';
import { downloadOrderQrPng, generateQrDataUrl } from '../lib/qr';
import { StatusBadge } from './StatusBadge';

interface QrModalProps {
  order: PaymentOrder | null;
  now: number;
  onClose: () => void;
  onSimulateWebhook: (orderId: string) => void;
}

export function QrModal({ order, now, onClose, onSimulateWebhook }: QrModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (order) {
      if (!dialog.open) dialog.showModal();
      void generateQrDataUrl(order.qrPayload).then(setQrUrl);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [order]);

  if (!order) {
    return <dialog ref={dialogRef} className="qr-dialog" onClose={onClose} />;
  }

  const remainingMs = Math.max(0, order.expiresAt - now);
  const totalMs = Math.max(1, order.expiryMinutes * 60_000);
  const progressPct = order.status === 'Pending' ? Math.min(100, (remainingMs / totalMs) * 100) : 0;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(order.orderId);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <dialog
      ref={dialogRef}
      className="qr-dialog"
      aria-labelledby="qr-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="qr-dialog__panel">
        <div className="qr-dialog__header">
          <div>
            <p className="eyebrow">Payment QR Details</p>
            <h2 id="qr-dialog-title" className="qr-dialog__title">
              {order.orderId}
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close QR dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="qr-dialog__body">
          <div className="qr-stage">
            <div className="qr-stage__top">
              <span className="qr-stage__amount tabular-nums">
                {formatCurrency(order.amount)}
              </span>
              <StatusBadge status={order.status} />
            </div>

            <div className={`qr-frame ${order.status !== 'Pending' ? 'qr-frame--muted' : ''}`}>
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt={`Payment QR code for ${order.orderId}`}
                  width={220}
                  height={220}
                />
              ) : (
                <div className="qr-placeholder">Generating QR…</div>
              )}
            </div>

            <div className="countdown-box">
              <div className="countdown-box__row">
                <span className="countdown-box__label">
                  <Clock size={14} aria-hidden="true" />
                  {order.status === 'Pending' ? 'Expires in' : 'Timer'}
                </span>
                <span className="countdown-box__time tabular-nums">
                  {order.status === 'Pending' ? formatCountdown(remainingMs) : '00:00'}
                </span>
              </div>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </div>

          <dl className="detail-grid">
            <div>
              <dt>Customer</dt>
              <dd>{order.customerName}</dd>
            </div>
            <div>
              <dt>Mobile</dt>
              <dd className="mono">{order.mobile}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{order.email}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{formatDateTime(order.createdAt)}</dd>
            </div>
            {order.transactionRef && (
              <div>
                <dt>Transaction Ref</dt>
                <dd className="mono">{order.transactionRef}</dd>
              </div>
            )}
            {order.failureReason && (
              <div>
                <dt>Failure Reason</dt>
                <dd className="text-danger">{order.failureReason}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="qr-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied ? 'Copied ID' : 'Copy Order ID'}</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void downloadOrderQrPng(order)}
          >
            <Download size={16} />
            <span>Download PNG</span>
          </button>
          {order.status === 'Pending' && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onClose();
                onSimulateWebhook(order.orderId);
              }}
            >
              <Webhook size={16} />
              <span>Test Webhook</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
