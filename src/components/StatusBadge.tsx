import type { PaymentStatus } from '../types/payment';

interface StatusBadgeProps {
  status: PaymentStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={`status-pill status-pill--${status.toLowerCase()}`}>
      <span className="status-pill__dot" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
