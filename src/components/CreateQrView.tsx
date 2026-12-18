import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  Mail,
  Phone,
  QrCode,
  Sparkles,
  User,
  Webhook,
} from 'lucide-react';
import type { CreateOrderInput } from '../hooks/usePaymentStore';
import type { PaymentOrder } from '../types/payment';
import { formatCountdown, formatCurrency, formatDateTime } from '../lib/format';
import { downloadOrderQrPng, generateQrDataUrl } from '../lib/qr';
import { StatusBadge } from './StatusBadge';

interface CreateQrViewProps {
  orders: PaymentOrder[];
  staffName: string;
  now: number;
  onCreateOrder: (input: CreateOrderInput) => PaymentOrder;
  onSimulateWebhook: (orderId: string) => void;
}

const EXPIRY_PRESETS = [5, 15, 30, 60];
const AMOUNT_PRESETS = [500, 1500, 5000, 12500];

export function CreateQrView({
  orders,
  staffName,
  now,
  onCreateOrder,
  onSimulateWebhook,
}: CreateQrViewProps) {
  const [amount, setAmount] = useState('2500');
  const [expiryMinutes, setExpiryMinutes] = useState('15');
  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [activeOrderId, setActiveOrderId] = useState<string | null>(
    () => orders.find((o) => o.status === 'Pending')?.orderId ?? orders[0]?.orderId ?? null
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const activeOrder = orders.find((o) => o.orderId === activeOrderId) ?? orders[0] ?? null;
  const activeQrPayload = activeOrder?.qrPayload ?? null;

  useEffect(() => {
    if (!activeQrPayload) return;
    let cancelled = false;
    void generateQrDataUrl(activeQrPayload).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [activeQrPayload]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 500_000) {
      setFormError('Enter a valid amount between ₹1 and ₹5,00,000.');
      return;
    }

    const parsedExpiry = Number(expiryMinutes);
    if (!Number.isInteger(parsedExpiry) || parsedExpiry < 1 || parsedExpiry > 1440) {
      setFormError('Expiry must be between 1 and 1440 minutes.');
      return;
    }

    const cleanName = customerName.trim();
    if (cleanName.length < 2) {
      setFormError('Please enter the customer full name.');
      return;
    }

    const digitsOnly = mobile.replace(/\D/g, '');
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      setFormError('Enter a valid 10 to 15 digit mobile number.');
      return;
    }

    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Enter an email address in the format name@example.com.');
      return;
    }

    const created = onCreateOrder({
      amount: parsedAmount,
      expiryMinutes: parsedExpiry,
      customerName: cleanName,
      mobile: mobile.trim(),
      email: cleanEmail,
      createdBy: staffName,
    });

    setActiveOrderId(created.orderId);
    setCustomerName('');
    setMobile('');
    setEmail('');
  };

  const handleFillSampleCustomer = () => {
    setAmount('3750');
    setExpiryMinutes('15');
    setCustomerName('Anika Deshpande');
    setMobile('9820192837');
    setEmail('anika.deshpande@example.com');
    setFormError(null);
  };

  const handleCopyPayload = async () => {
    if (!activeOrder) return;
    await navigator.clipboard.writeText(activeOrder.qrPayload);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const remainingMs = activeOrder ? Math.max(0, activeOrder.expiresAt - now) : 0;
  const totalMs = activeOrder ? Math.max(1, activeOrder.expiryMinutes * 60_000) : 1;
  const progressPct =
    activeOrder && activeOrder.status === 'Pending'
      ? Math.min(100, (remainingMs / totalMs) * 100)
      : 0;

  return (
    <div className="qr-workspace">
      {/* Left: Stripe-inspired Payment QR Form */}
      <section className="card" aria-labelledby="create-qr-heading">
        <div className="card__header">
          <div>
            <h2 id="create-qr-heading" className="card__title">
              Create payment QR
            </h2>
            <p className="card__subtitle">
              Generate a timed collection QR linked to a customer record
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={handleFillSampleCustomer}
          >
            <Sparkles size={14} />
            <span>Sample fill</span>
          </button>
        </div>

        {formError && (
          <div className="alert alert--danger" role="alert">
            <span>{formError}</span>
          </div>
        )}

        <form className="stack-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="qr-amount">Amount (INR)</label>
            <span id="qr-amount-hint" className="field__hint">
              Enter amount from ₹1.00 up to ₹5,00,000.00
            </span>
            <div className="input-prefix-wrap">
              <span className="input-prefix" aria-hidden="true">
                ₹
              </span>
              <input
                id="qr-amount"
                name="amount"
                type="number"
                step="0.01"
                min="1"
                max="500000"
                required
                inputMode="decimal"
                aria-describedby="qr-amount-hint"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="chip-row" role="group" aria-label="Amount presets">
              {AMOUNT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`chip-btn ${Number(amount) === preset ? 'is-active' : ''}`}
                  onClick={() => setAmount(String(preset))}
                >
                  ₹{preset.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="qr-expiry">QR expiry (minutes)</label>
            <span id="qr-expiry-hint" className="field__hint">
              QR automatically transitions to Expired when timer hits 00:00
            </span>
            <div className="chip-row" role="group" aria-label="Expiry presets">
              {EXPIRY_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className={`chip-btn ${Number(expiryMinutes) === mins ? 'is-active' : ''}`}
                  onClick={() => setExpiryMinutes(String(mins))}
                >
                  {mins} min
                </button>
              ))}
            </div>
            <input
              id="qr-expiry"
              name="expiryMinutes"
              type="number"
              min="1"
              max="1440"
              step="1"
              required
              inputMode="numeric"
              aria-describedby="qr-expiry-hint"
              value={expiryMinutes}
              onChange={(e) => setExpiryMinutes(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="qr-customer-name">Customer name</label>
            <div className="input-icon-wrap">
              <User size={16} className="input-icon" aria-hidden="true" />
              <input
                id="qr-customer-name"
                name="customerName"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                placeholder="e.g. Rohan Kulkarni"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="qr-mobile">Mobile number</label>
              <span id="qr-mobile-hint" className="field__hint">
                10-digit mobile or +country code
              </span>
              <div className="input-icon-wrap">
                <Phone size={16} className="input-icon" aria-hidden="true" />
                <input
                  id="qr-mobile"
                  name="mobile"
                  type="tel"
                  required
                  inputMode="tel"
                  autoComplete="tel"
                  pattern="[\d\s+\-]{10,16}"
                  aria-describedby="qr-mobile-hint"
                  placeholder="9820411234"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="qr-email">Customer email</label>
              <span id="qr-email-hint" className="field__hint">
                Format: name@example.com
              </span>
              <div className="input-icon-wrap">
                <Mail size={16} className="input-icon" aria-hidden="true" />
                <input
                  id="qr-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  aria-describedby="qr-email-hint"
                  placeholder="customer@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
          </div>

          <button type="submit" className="btn btn--primary btn--lg btn--full">
            <QrCode size={18} />
            <span>Generate Payment QR</span>
          </button>
        </form>
      </section>

      {/* Right: Live QR Display with Download, Countdown Timer, and Status */}
      <section className="card qr-display-card" aria-labelledby="qr-display-heading">
        <div className="card__header">
          <div>
            <h2 id="qr-display-heading" className="card__title">
              QR display
            </h2>
            <p className="card__subtitle">
              Real-time status, countdown timer &amp; PNG export
            </p>
          </div>
          {activeOrder && <StatusBadge status={activeOrder.status} />}
        </div>

        {activeOrder ? (
          <div className="qr-display-body">
            <div className="qr-stage">
              <div className="qr-stage__top">
                <div>
                  <span className="eyebrow">{activeOrder.orderId}</span>
                  <div className="qr-stage__amount tabular-nums">
                    {formatCurrency(activeOrder.amount)}
                  </div>
                </div>
                <span className="staff-tag">By {activeOrder.createdBy}</span>
              </div>

              <div
                className={`qr-frame ${activeOrder.status !== 'Pending' ? 'qr-frame--muted' : ''}`}
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Scannable QR code for ${activeOrder.orderId}`}
                    width={220}
                    height={220}
                  />
                ) : (
                  <div className="qr-placeholder">Rendering QR…</div>
                )}
              </div>

              <div className="countdown-box" aria-live="polite">
                <div className="countdown-box__row">
                  <span className="countdown-box__label">
                    <Clock size={15} aria-hidden="true" />
                    {activeOrder.status === 'Pending'
                      ? 'Time remaining'
                      : `Status: ${activeOrder.status}`}
                  </span>
                  <span className="countdown-box__time tabular-nums">
                    {activeOrder.status === 'Pending' ? formatCountdown(remainingMs) : '00:00'}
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
                <dd>{activeOrder.customerName}</dd>
              </div>
              <div>
                <dt>Mobile</dt>
                <dd className="mono">{activeOrder.mobile}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{activeOrder.email}</dd>
              </div>
              <div>
                <dt>Expires at</dt>
                <dd>{formatDateTime(activeOrder.expiresAt)}</dd>
              </div>
            </dl>

            <div className="qr-actions-row">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => void downloadOrderQrPng(activeOrder)}
              >
                <Download size={16} />
                <span>Download QR</span>
              </button>

              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => void handleCopyPayload()}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? 'Copied URI' : 'Copy URI'}</span>
              </button>

              {activeOrder.status === 'Pending' && (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => onSimulateWebhook(activeOrder.orderId)}
                >
                  <Webhook size={16} />
                  <span>Simulate Webhook</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="empty-mini">
            <p>Fill out the form to generate your first payment QR.</p>
          </div>
        )}
      </section>
    </div>
  );
}
