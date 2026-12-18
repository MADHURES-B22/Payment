import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FilterX,
  Search,
  Webhook,
} from 'lucide-react';
import type { ActivityFilters, PaymentOrder, PaymentStatus } from '../types/payment';
import { exportOrdersToCsv } from '../lib/csv';
import { formatCurrency, formatDateOnly, formatTimeOnly } from '../lib/format';
import { formatLocalDateKey } from '../lib/seed';
import { StatusBadge } from './StatusBadge';

interface ActivityViewProps {
  orders: PaymentOrder[];
  now: number;
  onInspectOrder: (order: PaymentOrder) => void;
  onSimulateWebhook: (orderId: string) => void;
}

const STATUS_OPTIONS: Array<'All' | PaymentStatus> = [
  'All',
  'Pending',
  'Success',
  'Failed',
  'Expired',
];

export function ActivityView({
  orders,
  now,
  onInspectOrder,
  onSimulateWebhook,
}: ActivityViewProps) {
  const [filters, setFilters] = useState<ActivityFilters>({
    search: '',
    status: 'All',
    fromDate: '',
    toDate: '',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  const filteredOrders = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    return orders.filter((order) => {
      if (filters.status !== 'All' && order.status !== filters.status) {
        return false;
      }

      if (query) {
        const matchesQuery =
          order.orderId.toLowerCase().includes(query) ||
          order.customerName.toLowerCase().includes(query) ||
          order.mobile.toLowerCase().includes(query);
        if (!matchesQuery) return false;
      }

      const orderDateKey = formatLocalDateKey(order.createdAt);
      if (filters.fromDate && orderDateKey < filters.fromDate) {
        return false;
      }
      if (filters.toDate && orderDateKey > filters.toDate) {
        return false;
      }

      return true;
    });
  }, [orders, filters]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, safePage, pageSize]);

  const updateFilter = <K extends keyof ActivityFilters>(key: K, value: ActivityFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const applyQuickDate = (daysBack: number | null) => {
    if (daysBack === null) {
      setFilters((prev) => ({ ...prev, fromDate: '', toDate: '' }));
    } else {
      const toKey = formatLocalDateKey(now);
      const fromKey = formatLocalDateKey(now - daysBack * 24 * 60 * 60 * 1000);
      setFilters((prev) => ({ ...prev, fromDate: fromKey, toDate: toKey }));
    }
    setPage(1);
  };

  const clearFilters = () => {
    setFilters({ search: '', status: 'All', fromDate: '', toDate: '' });
    setPage(1);
  };

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.status !== 'All' ||
    filters.fromDate !== '' ||
    filters.toDate !== '';

  const startIndex = filteredOrders.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, filteredOrders.length);

  return (
    <section className="card" aria-labelledby="activity-heading">
      <div className="card__header">
        <div>
          <h2 id="activity-heading" className="card__title">
            Payment activity
          </h2>
          <p className="card__subtitle">
            Search by Order ID, customer name, or mobile; filter and export filtered CSV
          </p>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => exportOrdersToCsv(filteredOrders)}
          disabled={filteredOrders.length === 0}
        >
          <Download size={15} />
          <span>Export CSV ({filteredOrders.length})</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="filters-bar">
        <div className="search-field">
          <Search size={16} className="input-icon" aria-hidden="true" />
          <label htmlFor="activity-search" className="visually-hidden">
            Search by Order ID, customer name, or mobile
          </label>
          <input
            id="activity-search"
            type="search"
            placeholder="Search Order ID, name, or mobile…"
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label htmlFor="activity-status" className="filter-label">
            Status
          </label>
          <select
            id="activity-status"
            value={filters.status}
            onChange={(e) =>
              updateFilter('status', e.target.value as ActivityFilters['status'])
            }
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="activity-from" className="filter-label">
            From
          </label>
          <input
            id="activity-from"
            type="date"
            value={filters.fromDate}
            onChange={(e) => updateFilter('fromDate', e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label htmlFor="activity-to" className="filter-label">
            To
          </label>
          <input
            id="activity-to"
            type="date"
            value={filters.toDate}
            onChange={(e) => updateFilter('toDate', e.target.value)}
          />
        </div>

        <div className="quick-dates" role="group" aria-label="Quick date filters">
          <button
            type="button"
            className="chip-btn"
            onClick={() => applyQuickDate(0)}
          >
            Today
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => applyQuickDate(6)}
          >
            Last 7d
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={clearFilters}
            >
              <FilterX size={14} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Responsive Table Container */}
      <div
        className="table-wrapper"
        tabIndex={0}
        role="region"
        aria-labelledby="activity-heading"
      >
        {paginatedOrders.length === 0 ? (
          <div className="empty-state">
            <p>No payment records match your current search or filter criteria.</p>
            {hasActiveFilters && (
              <button type="button" className="btn btn--secondary btn--sm" onClick={clearFilters}>
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Order ID</th>
                <th>Created</th>
                <th>Staff</th>
                <th className="num-col">Amount</th>
                <th>Status</th>
                <th className="action-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedOrders.map((order) => (
                <tr key={order.orderId}>
                  <th>
                    <div className="cell-primary">{order.customerName}</div>
                    <div className="cell-secondary mono">{order.mobile}</div>
                  </th>
                  <td data-label="Order ID" className="mono">
                    <div>{order.orderId}</div>
                    {order.transactionRef && (
                      <div className="cell-secondary">{order.transactionRef}</div>
                    )}
                  </td>
                  <td data-label="Created">
                    <div>{formatDateOnly(order.createdAt)}</div>
                    <div className="cell-secondary">{formatTimeOnly(order.createdAt)}</div>
                  </td>
                  <td data-label="Staff">{order.createdBy}</td>
                  <td data-label="Amount" className="num-col tabular-nums">
                    <strong>{formatCurrency(order.amount)}</strong>
                  </td>
                  <td data-label="Status">
                    <StatusBadge status={order.status} />
                  </td>
                  <td data-label="Actions" className="action-col">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => onInspectOrder(order)}
                      >
                        <Eye size={14} />
                        <span>QR</span>
                      </button>
                      {order.status === 'Pending' && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => onSimulateWebhook(order.orderId)}
                          title="Open in Webhook Receiver"
                        >
                          <Webhook size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Bar */}
      <div className="pagination-bar">
        <div className="pagination-bar__info tabular-nums">
          Showing <strong>{startIndex}</strong>–<strong>{endIndex}</strong> of{' '}
          <strong>{filteredOrders.length}</strong> orders
        </div>

        <div className="pagination-bar__controls">
          <label htmlFor="page-size-select" className="filter-label">
            Rows
          </label>
          <select
            id="page-size-select"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            <option value={8}>8</option>
            <option value={10}>10</option>
            <option value={25}>25</option>
          </select>

          <div className="page-buttons">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft size={15} />
              <span>Prev</span>
            </button>

            <span className="page-indicator tabular-nums">
              Page {safePage} of {totalPages}
            </span>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
            >
              <span>Next</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
