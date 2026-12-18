import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { PaymentOrder, WebhookLogEntry, WebhookPayload } from '../types/payment';
import { signWebhookPayload } from '../lib/crypto';
import { formatCurrency, formatTimeOnly } from '../lib/format';
import { DEFAULT_WEBHOOK_SECRET } from '../lib/webhook';
import { StatusBadge } from './StatusBadge';

interface WebhookViewProps {
  orders: PaymentOrder[];
  processedEventIds: string[];
  webhookLogs: WebhookLogEntry[];
  webhookSecret: string;
  onChangeSecret: (secret: string) => void;
  initialOrderId?: string | null;
  onSubmitWebhook: (rawPayload: string, signatureHeader: string) => Promise<WebhookLogEntry>;
}

export function WebhookView({
  orders,
  processedEventIds,
  webhookLogs,
  webhookSecret,
  onChangeSecret,
  initialOrderId,
  onSubmitWebhook,
}: WebhookViewProps) {
  const defaultOrder =
    orders.find((o) => o.orderId === initialOrderId) ??
    orders.find((o) => o.status === 'Pending') ??
    orders[0];

  const [selectedOrderId, setSelectedOrderId] = useState<string>(defaultOrder?.orderId ?? '');
  const [payloadText, setPayloadText] = useState<string>('');
  const [signatureHeader, setSignatureHeader] = useState<string>('');
  const [isSending, setIsSending] = useState(false);
  const [lastResult, setLastResult] = useState<WebhookLogEntry | null>(
    () => webhookLogs[0] ?? null
  );

  const selectedOrder = orders.find((o) => o.orderId === selectedOrderId) ?? orders[0];

  const buildScenario = async (
    scenario: 'success' | 'failed' | 'bad-sig' | 'duplicate' | 'mismatch',
    targetOrder = selectedOrder
  ) => {
    if (!targetOrder) return;

    const duplicateEventId =
      processedEventIds[0] || targetOrder.webhookEventId || `evt_dup_${Date.now()}`;
    const eventId =
      scenario === 'duplicate'
        ? duplicateEventId
        : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const payload: WebhookPayload = {
      event_id: eventId,
      order_id: targetOrder.orderId,
      status: scenario === 'failed' ? 'Failed' : 'Success',
      amount:
        scenario === 'mismatch'
          ? Math.round((targetOrder.amount + 100) * 100) / 100
          : targetOrder.amount,
      transaction_ref: `UTR${Date.now().toString().slice(-10)}`,
      timestamp: new Date().toISOString(),
      ...(scenario === 'failed' ? { failure_reason: 'Customer cancelled UPI mandate' } : {}),
    };

    const raw = JSON.stringify(payload, null, 2);
    const validSig = await signWebhookPayload(raw, webhookSecret);
    const finalSig =
      scenario === 'bad-sig'
        ? `${validSig.slice(0, -6)}dead00`
        : validSig;

    setPayloadText(raw);
    setSignatureHeader(finalSig);
  };

  // Populate default valid payload & signature once for the initial target order
  useEffect(() => {
    if (!defaultOrder) return;
    let cancelled = false;
    const payload: WebhookPayload = {
      event_id: `evt_init_${defaultOrder.orderId.slice(-4)}`,
      order_id: defaultOrder.orderId,
      status: 'Success',
      amount: defaultOrder.amount,
      transaction_ref: `UTR${Date.now().toString().slice(-10)}`,
      timestamp: new Date().toISOString(),
    };
    const raw = JSON.stringify(payload, null, 2);
    void signWebhookPayload(raw, webhookSecret).then((sig) => {
      if (!cancelled) {
        setPayloadText(raw);
        setSignatureHeader(sig);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [defaultOrder, webhookSecret]);

  const handleOrderSelect = (orderId: string) => {
    setSelectedOrderId(orderId);
    const nextOrder = orders.find((o) => o.orderId === orderId);
    if (nextOrder) {
      void buildScenario('success', nextOrder);
    }
  };

  const handleSend = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSending(true);
    try {
      const log = await onSubmitWebhook(payloadText, signatureHeader);
      setLastResult(log);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="view-stack">
      <div className="webhook-grid">
        {/* Left: Webhook Receiver Simulator */}
        <section className="card" aria-labelledby="webhook-heading">
          <div className="card__header">
            <div>
              <h2 id="webhook-heading" className="card__title">
                Webhook receiver &amp; verifier
              </h2>
              <p className="card__subtitle">
                Simulates <code>POST /api/webhooks/payments</code> with HMAC-SHA256, idempotency
                &amp; amount validation
              </p>
            </div>
            <span className="endpoint-pill mono">HMAC-SHA256</span>
          </div>

          <form className="stack-form" onSubmit={(e) => void handleSend(e)}>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="wh-order-select">Target payment order</label>
                <select
                  id="wh-order-select"
                  value={selectedOrder?.orderId ?? ''}
                  onChange={(e) => handleOrderSelect(e.target.value)}
                >
                  {orders.slice(0, 20).map((order) => (
                    <option key={order.orderId} value={order.orderId}>
                      {order.orderId} · {order.customerName} ({formatCurrency(order.amount)}) —{' '}
                      {order.status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="wh-secret">Webhook signing secret</label>
                <div className="secret-row">
                  <div className="input-icon-wrap">
                    <KeyRound size={15} className="input-icon" aria-hidden="true" />
                    <input
                      id="wh-secret"
                      type="text"
                      className="mono"
                      value={webhookSecret}
                      onChange={(e) => onChangeSecret(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => onChangeSecret(DEFAULT_WEBHOOK_SECRET)}
                    title="Reset webhook secret"
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>
            </div>

            {selectedOrder && (
              <div className="selected-order-bar">
                <span>
                  Selected: <strong className="mono">{selectedOrder.orderId}</strong> · Expected{' '}
                  <strong className="tabular-nums">{formatCurrency(selectedOrder.amount)}</strong>
                </span>
                <StatusBadge status={selectedOrder.status} />
              </div>
            )}

            <div className="field">
              <span className="filter-label">One-click verification scenarios</span>
              <div className="chip-row">
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => void buildScenario('success')}
                >
                  Valid Success (200)
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => void buildScenario('failed')}
                >
                  Valid Failed (200)
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => void buildScenario('bad-sig')}
                >
                  Tampered Signature (401)
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => void buildScenario('duplicate')}
                >
                  Duplicate Event (409)
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => void buildScenario('mismatch')}
                >
                  Amount Mismatch (400)
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="wh-signature">X-Webhook-Signature header</label>
              <input
                id="wh-signature"
                type="text"
                className="mono"
                value={signatureHeader}
                onChange={(e) => setSignatureHeader(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="wh-payload">JSON webhook payload</label>
              <textarea
                id="wh-payload"
                className="mono code-textarea"
                rows={8}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--lg btn--full"
              disabled={isSending}
            >
              <Send size={16} />
              <span>{isSending ? 'Verifying & processing…' : 'Deliver Webhook Payload'}</span>
            </button>
          </form>
        </section>

        {/* Right: Verification Pipeline Result + Delivery Log */}
        <section className="card" aria-labelledby="wh-log-heading">
          <div className="card__header">
            <div>
              <h2 id="wh-log-heading" className="card__title">
                Verification pipeline &amp; audit log
              </h2>
              <p className="card__subtitle">
                Every delivery is checked for signature, duplicate event_id, expiry, and amount
              </p>
            </div>
          </div>

          {lastResult ? (
            <div
              className={`pipeline-result ${
                lastResult.outcome === 'Accepted' ? 'is-accepted' : 'is-rejected'
              }`}
              role="status"
            >
              <div className="pipeline-result__head">
                <span className={`http-badge http-badge--${Math.floor(lastResult.httpCode / 100)}xx`}>
                  HTTP {lastResult.httpCode}
                </span>
                <strong>{lastResult.outcome}</strong>
                <span className="mono">{lastResult.eventId}</span>
              </div>
              <p>{lastResult.message}</p>

              <div className="check-steps">
                <span className={`check-step ${lastResult.signatureValid ? 'is-pass' : 'is-fail'}`}>
                  {lastResult.signatureValid ? (
                    <ShieldCheck size={14} />
                  ) : (
                    <ShieldAlert size={14} />
                  )}
                  1. Signature
                </span>
                <span
                  className={`check-step ${
                    !lastResult.signatureValid
                      ? 'is-skip'
                      : lastResult.duplicateDetected
                        ? 'is-fail'
                        : 'is-pass'
                  }`}
                >
                  2. Idempotency
                </span>
                <span
                  className={`check-step ${
                    lastResult.amountMatched === null
                      ? 'is-skip'
                      : lastResult.amountMatched
                        ? 'is-pass'
                        : 'is-fail'
                  }`}
                >
                  3. Amount Check
                </span>
              </div>
            </div>
          ) : (
            <div className="alert alert--info">
              <CheckCircle2 size={16} />
              <span>
                Select a scenario and click <strong>Deliver Webhook Payload</strong> to test
                signature verification, duplicate protection, and amount checks.
              </span>
            </div>
          )}

          <div className="wh-log-list" aria-label="Recent webhook deliveries">
            {webhookLogs.length === 0 ? (
              <div className="empty-mini">
                <p>No webhook deliveries recorded in this session yet.</p>
              </div>
            ) : (
              webhookLogs.map((entry) => (
                <div key={entry.id} className="wh-log-item">
                  <div className="wh-log-item__top">
                    <span className={`http-badge http-badge--${Math.floor(entry.httpCode / 100)}xx`}>
                      {entry.httpCode}
                    </span>
                    <span className="mono">{entry.orderId}</span>
                    <span className="wh-log-item__time">{formatTimeOnly(entry.receivedAt)}</span>
                  </div>
                  <div className="wh-log-item__msg">
                    {entry.outcome === 'Accepted' ? (
                      <CheckCircle2 size={14} className="text-success" />
                    ) : (
                      <AlertCircle size={14} className="text-danger" />
                    )}
                    <span>{entry.message}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
