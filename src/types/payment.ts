export type PaymentStatus = 'Pending' | 'Success' | 'Failed' | 'Expired';

export type StaffRole = 'Cashier' | 'Ops Lead' | 'Admin';

export interface StaffUser {
  id: string;
  username: string;
  email: string;
  name: string;
  role: StaffRole;
  initials: string;
}

export interface SessionRecord {
  token: string;
  signature: string;
  userId: string;
  username: string;
  email: string;
  name: string;
  role: StaffRole;
  initials: string;
  issuedAt: number;
  expiresAt: number;
  lastActivityAt: number;
}

export interface RateLimitState {
  attempts: number;
  lockoutUntil: number | null;
  lastAttemptAt: number;
}

export interface PaymentOrder {
  orderId: string;
  amount: number;
  currency: 'INR';
  expiryMinutes: number;
  createdAt: number;
  expiresAt: number;
  customerName: string;
  mobile: string;
  email: string;
  status: PaymentStatus;
  qrPayload: string;
  createdBy: string;
  updatedAt: number;
  webhookEventId?: string;
  transactionRef?: string;
  failureReason?: string;
}

export interface WebhookPayload {
  event_id: string;
  order_id: string;
  status: 'Success' | 'Failed';
  amount: number;
  transaction_ref: string;
  timestamp: string;
  failure_reason?: string;
}

export type WebhookHttpCode = 200 | 400 | 401 | 404 | 409 | 422;

export interface WebhookLogEntry {
  id: string;
  receivedAt: number;
  httpCode: WebhookHttpCode;
  outcome: 'Accepted' | 'Rejected';
  checkStage: 'Signature' | 'Idempotency' | 'Order Lookup' | 'Amount Match' | 'Completed';
  message: string;
  eventId: string;
  orderId: string;
  signatureValid: boolean;
  duplicateDetected: boolean;
  amountMatched: boolean | null;
}

export type AppView = 'dashboard' | 'create-qr' | 'activity' | 'webhook';

export interface ActivityFilters {
  search: string;
  status: 'All' | PaymentStatus;
  fromDate: string;
  toDate: string;
}
