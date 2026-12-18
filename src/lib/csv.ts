import type { PaymentOrder } from '../types/payment';

function escapeCsvCell(value: string | number | undefined): string {
  const raw = value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection while preserving readable values
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportOrdersToCsv(orders: PaymentOrder[], filenamePrefix = 'tidepay-activity'): void {
  const headers = [
    'Order ID',
    'Status',
    'Amount (INR)',
    'Customer Name',
    'Mobile',
    'Email',
    'Created At',
    'Expires At',
    'Created By',
    'Transaction Ref',
    'Webhook Event ID',
  ];

  const rows = orders.map((o) => [
    o.orderId,
    o.status,
    o.amount.toFixed(2),
    o.customerName,
    o.mobile,
    o.email,
    new Date(o.createdAt).toISOString(),
    new Date(o.expiresAt).toISOString(),
    o.createdBy,
    o.transactionRef ?? '',
    o.webhookEventId ?? '',
  ]);

  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}-${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
