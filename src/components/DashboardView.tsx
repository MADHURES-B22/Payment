import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  IndianRupee,
  Percent,
  QrCode,
  Webhook,
  XCircle,
} from 'lucide-react';
import type { AppView, PaymentOrder } from '../types/payment';
import { formatLocalDateKey } from '../lib/seed';
import { formatCountdown, formatCurrency, formatDateOnly, formatTimeOnly } from '../lib/format';
import { StatusBadge } from './StatusBadge';

interface DashboardViewProps {
  orders: PaymentOrder[];
  now: number;
  onNavigate: (view: AppView) => void;
  onInspectOrder: (order: PaymentOrder) => void;
  onSimulateWebhook: (orderId: string) => void;
}

export function DashboardView({
  orders,
  now,
  onNavigate,
  onInspectOrder,
  onSimulateWebhook,
}: DashboardViewProps) {
  const todayKey = formatLocalDateKey(now);

  const todayStats = useMemo(() => {
    const todaysOrders = orders.filter((o) => formatLocalDateKey(o.createdAt) === todayKey);
    const successOrders = todaysOrders.filter((o) => o.status === 'Success');
    const failedOrders = todaysOrders.filter((o) => o.status === 'Failed');
    const pendingOrders = todaysOrders.filter((o) => o.status === 'Pending');

    const todaysCollection = successOrders.reduce((sum, o) => sum + o.amount, 0);
    const completedTotal = successOrders.length + failedOrders.length;
    const successRate =
      completedTotal > 0 ? Math.round((successOrders.length / completedTotal) * 1000) / 10 : 0;

    return {
      todaysCollection,
      successCount: successOrders.length,
      failedCount: failedOrders.length,
      pendingCount: pendingOrders.length,
      totalToday: todaysOrders.length,
      successRate,
    };
  }, [orders, todayKey]);

  // 7-day bar chart series matching Tidewell's chart aesthetic
  const dailySeries = useMemo(() => {
    const days: Array<{
      dateKey: string;
      label: string;
      collected: number;
      successCount: number;
      failedCount: number;
    }> = [];

    for (let i = 6; i >= 0; i -= 1) {
      const ts = now - i * 24 * 60 * 60 * 1000;
      const key = formatLocalDateKey(ts);
      const label =
        i === 0
          ? 'Today'
          : new Date(ts).toLocaleDateString('en-IN', { weekday: 'short' });
      const dayOrders = orders.filter((o) => formatLocalDateKey(o.createdAt) === key);
      const success = dayOrders.filter((o) => o.status === 'Success');
      const failed = dayOrders.filter((o) => o.status === 'Failed');
      days.push({
        dateKey: key,
        label,
        collected: success.reduce((acc, o) => acc + o.amount, 0),
        successCount: success.length,
        failedCount: failed.length,
      });
    }
    return days;
  }, [orders, now]);

  const maxDayCollection = Math.max(1000, ...dailySeries.map((d) => d.collected));
  const [activeBarIndex, setActiveBarIndex] = useState<number>(6);
  const activeBar = dailySeries[activeBarIndex] ?? dailySeries[dailySeries.length - 1];

  const latestPending = useMemo(
    () => orders.find((o) => o.status === 'Pending') ?? null,
    [orders]
  );

  const recentOrders = useMemo(() => orders.slice(0, 6), [orders]);

  return (
    <div className="view-stack">
      {/* KPI Strip: Tidewell Hero Gradient + 3 Crisp White Cards */}
      <section className="kpi-grid" aria-label="Today's payment metrics">
        <article className="kpi-card kpi-card--hero">
          <div className="kpi-card__top">
            <div className="kpi-icon kpi-icon--hero" aria-hidden="true">
              <IndianRupee size={18} />
            </div>
            <div className="kpi-heading">
              <span className="kpi-title">Today&apos;s collection</span>
              <span className="kpi-sub">Settled QR payments today</span>
            </div>
          </div>
          <div className="kpi-card__value-row">
            <strong className="kpi-value tabular-nums">
              {formatCurrency(todayStats.todaysCollection)}
            </strong>
            <span className="kpi-pill kpi-pill--hero">
              {todayStats.successCount} settled
            </span>
          </div>
          <button
            type="button"
            className="kpi-card__footer"
            onClick={() => onNavigate('create-qr')}
          >
            <span>Create new payment QR</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__top">
            <div className="kpi-icon kpi-icon--success" aria-hidden="true">
              <CheckCircle2 size={18} />
            </div>
            <div className="kpi-heading">
              <span className="kpi-title">Success count</span>
              <span className="kpi-sub">Verified via webhook today</span>
            </div>
          </div>
          <div className="kpi-card__value-row">
            <strong className="kpi-value tabular-nums">{todayStats.successCount}</strong>
            <span className="kpi-pill kpi-pill--success">Paid</span>
          </div>
          <button
            type="button"
            className="kpi-card__footer"
            onClick={() => onNavigate('activity')}
          >
            <span>View successful orders</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__top">
            <div className="kpi-icon kpi-icon--danger" aria-hidden="true">
              <XCircle size={18} />
            </div>
            <div className="kpi-heading">
              <span className="kpi-title">Failed count</span>
              <span className="kpi-sub">Declined attempts today</span>
            </div>
          </div>
          <div className="kpi-card__value-row">
            <strong className="kpi-value tabular-nums">{todayStats.failedCount}</strong>
            <span className="kpi-pill kpi-pill--danger">Declined</span>
          </div>
          <button
            type="button"
            className="kpi-card__footer"
            onClick={() => onNavigate('webhook')}
          >
            <span>Inspect webhook logs</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__top">
            <div className="kpi-icon kpi-icon--neutral" aria-hidden="true">
              <Percent size={18} />
            </div>
            <div className="kpi-heading">
              <span className="kpi-title">Success rate</span>
              <span className="kpi-sub">
                {todayStats.pendingCount} pending · {todayStats.totalToday} total today
              </span>
            </div>
          </div>
          <div className="kpi-card__value-row">
            <strong className="kpi-value tabular-nums">
              {todayStats.successRate.toFixed(1)}%
            </strong>
            <span className="kpi-pill kpi-pill--neutral">Today</span>
          </div>
          <button
            type="button"
            className="kpi-card__footer"
            onClick={() => onNavigate('activity')}
          >
            <span>Review activity list</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </article>
      </section>

      {/* Middle Section: Collection Chart + Live Pending QR Spotlight */}
      <section className="dashboard-mid">
        <article className="card chart-card" aria-labelledby="chart-title">
          <div className="card__header">
            <div>
              <h2 id="chart-title" className="card__title">
                Collection flow, last 7 days
              </h2>
              <p className="card__subtitle tabular-nums">
                {formatCurrency(
                  dailySeries.reduce((sum, item) => sum + item.collected, 0)
                )}{' '}
                settled across 7 days
              </p>
            </div>
            <div className="chart-tooltip-pill" aria-live="polite">
              <span className="chart-tooltip-pill__date">{activeBar.label}</span>
              <strong className="tabular-nums">{formatCurrency(activeBar.collected, true)}</strong>
              <span className="chart-tooltip-pill__meta">
                {activeBar.successCount} ok / {activeBar.failedCount} failed
              </span>
            </div>
          </div>

          <div className="bar-chart" role="list" aria-label="Daily collection bars">
            {dailySeries.map((day, idx) => {
              const heightPct = Math.max(10, Math.round((day.collected / maxDayCollection) * 100));
              const isSelected = idx === activeBarIndex;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  role="listitem"
                  className={`bar-col ${isSelected ? 'is-selected' : ''}`}
                  onMouseEnter={() => setActiveBarIndex(idx)}
                  onFocus={() => setActiveBarIndex(idx)}
                  onClick={() => setActiveBarIndex(idx)}
                  aria-label={`${day.label}: ${formatCurrency(day.collected)}, ${day.successCount} succeeded, ${day.failedCount} failed`}
                >
                  <div className="bar-track">
                    <div className="bar-fill" style={{ height: `${heightPct}%` }} />
                  </div>
                  <span className="bar-label">{day.label}</span>
                </button>
              );
            })}
          </div>
        </article>

        <article className="card spotlight-card" aria-labelledby="spotlight-title">
          <div className="card__header">
            <div>
              <h2 id="spotlight-title" className="card__title">
                Active pending QR
              </h2>
              <p className="card__subtitle">
                Live countdown &amp; quick webhook trigger
              </p>
            </div>
            <QrCode size={20} className="muted-icon" aria-hidden="true" />
          </div>

          {latestPending ? (
            <div className="spotlight-body">
              <div className="spotlight-meta">
                <div>
                  <span className="eyebrow">{latestPending.orderId}</span>
                  <h3 className="spotlight-amount tabular-nums">
                    {formatCurrency(latestPending.amount)}
                  </h3>
                  <p className="spotlight-customer">
                    {latestPending.customerName} · {latestPending.mobile}
                  </p>
                </div>
                <StatusBadge status={latestPending.status} />
              </div>

              <div className="spotlight-timer">
                <span>Time remaining</span>
                <strong className="mono tabular-nums">
                  {formatCountdown(latestPending.expiresAt - now)}
                </strong>
              </div>

              <div className="spotlight-actions">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => onInspectOrder(latestPending)}
                >
                  <Eye size={15} />
                  <span>Open QR</span>
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => onSimulateWebhook(latestPending.orderId)}
                >
                  <Webhook size={15} />
                  <span>Simulate Webhook</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-mini">
              <p>No active Pending QRs right now.</p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onNavigate('create-qr')}
              >
                <QrCode size={16} />
                <span>Create Payment QR</span>
              </button>
            </div>
          )}
        </article>
      </section>

      {/* Bottom Section: Recent Activity Preview (Tidewell table style) */}
      <section className="card" aria-labelledby="recent-activity-title">
        <div className="card__header">
          <div>
            <h2 id="recent-activity-title" className="card__title">
              Recent activity
            </h2>
            <p className="card__subtitle">Latest payment QR requests and status updates</p>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => onNavigate('activity')}
          >
            View all ({orders.length})
          </button>
        </div>

        <div
          className="table-wrapper"
          tabIndex={0}
          role="region"
          aria-labelledby="recent-activity-title"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Order ID</th>
                <th>Date</th>
                <th>Time</th>
                <th className="num-col">Amount</th>
                <th>Status</th>
                <th className="action-col">QR</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map((order) => (
                <tr key={order.orderId}>
                  <th>
                    <div className="cell-primary">{order.customerName}</div>
                    <div className="cell-secondary mono">{order.mobile}</div>
                  </th>
                  <td data-label="Order ID" className="mono">
                    {order.orderId}
                  </td>
                  <td data-label="Date">{formatDateOnly(order.createdAt)}</td>
                  <td data-label="Time">{formatTimeOnly(order.createdAt)}</td>
                  <td data-label="Amount" className="num-col tabular-nums">
                    <strong>{formatCurrency(order.amount)}</strong>
                  </td>
                  <td data-label="Status">
                    <StatusBadge status={order.status} />
                  </td>
                  <td data-label="Action" className="action-col">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => onInspectOrder(order)}
                    >
                      <Eye size={14} />
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
