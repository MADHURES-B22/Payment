import type {
  PaymentOrder,
  WebhookLogEntry,
  WebhookPayload,
} from '../types/payment';
import { verifyWebhookSignature } from './crypto';
import { formatCurrency } from './format';

export const DEFAULT_WEBHOOK_SECRET = 'whsec_tidepay_demo_9f4a2c8e1b7d';

export interface ProcessWebhookInput {
  rawPayload: string;
  signatureHeader: string;
  secret: string;
  orders: PaymentOrder[];
  processedEventIds: string[];
}

export interface ProcessWebhookResult {
  log: WebhookLogEntry;
  updatedOrders: PaymentOrder[];
  nextProcessedEventIds: string[];
}

export async function processIncomingWebhook(
  input: ProcessWebhookInput
): Promise<ProcessWebhookResult> {
  const receivedAt = Date.now();
  const baseId = `whlog_${receivedAt}_${Math.random().toString(36).slice(2, 7)}`;

  // 1. Verify HMAC-SHA256 signature first
  const signatureValid = await verifyWebhookSignature(
    input.rawPayload,
    input.signatureHeader,
    input.secret
  );

  let parsed: Partial<WebhookPayload> = {};
  try {
    parsed = JSON.parse(input.rawPayload) as Partial<WebhookPayload>;
  } catch {
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 400,
        outcome: 'Rejected',
        checkStage: 'Signature',
        message: 'Malformed JSON payload.',
        eventId: 'unknown',
        orderId: 'unknown',
        signatureValid,
        duplicateDetected: false,
        amountMatched: null,
      },
      updatedOrders: input.orders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  const eventId = String(parsed.event_id ?? '').trim() || 'missing_event_id';
  const orderId = String(parsed.order_id ?? '').trim() || 'missing_order_id';

  if (!signatureValid) {
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 401,
        outcome: 'Rejected',
        checkStage: 'Signature',
        message: 'Invalid X-Webhook-Signature (HMAC-SHA256 verification failed).',
        eventId,
        orderId,
        signatureValid: false,
        duplicateDetected: false,
        amountMatched: null,
      },
      updatedOrders: input.orders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  // 2. Duplicate / Idempotency protection
  if (!parsed.event_id || input.processedEventIds.includes(eventId)) {
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 409,
        outcome: 'Rejected',
        checkStage: 'Idempotency',
        message: !parsed.event_id
          ? 'Missing event_id for idempotency check.'
          : `Duplicate webhook event "${eventId}" ignored cleanly.`,
        eventId,
        orderId,
        signatureValid: true,
        duplicateDetected: Boolean(parsed.event_id),
        amountMatched: null,
      },
      updatedOrders: input.orders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  // 3. Order lookup & lifecycle check
  const targetIndex = input.orders.findIndex((o) => o.orderId === orderId);
  if (targetIndex === -1) {
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 404,
        outcome: 'Rejected',
        checkStage: 'Order Lookup',
        message: `Order "${orderId}" was not found.`,
        eventId,
        orderId,
        signatureValid: true,
        duplicateDetected: false,
        amountMatched: null,
      },
      updatedOrders: input.orders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  const order = input.orders[targetIndex];

  // Ensure expiry is respected even if timer tick hasn't run yet
  const isAlreadyExpired =
    order.status === 'Expired' ||
    (order.status === 'Pending' && receivedAt >= order.expiresAt);

  if (isAlreadyExpired) {
    const expiredOrders = input.orders.map((o, idx) =>
      idx === targetIndex ? { ...o, status: 'Expired' as const, updatedAt: receivedAt } : o
    );
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 422,
        outcome: 'Rejected',
        checkStage: 'Order Lookup',
        message: `Order ${orderId} is Expired and can no longer accept payment callbacks.`,
        eventId,
        orderId,
        signatureValid: true,
        duplicateDetected: false,
        amountMatched: null,
      },
      updatedOrders: expiredOrders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  if (order.status === 'Success' || order.status === 'Failed') {
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 409,
        outcome: 'Rejected',
        checkStage: 'Order Lookup',
        message: `Order ${orderId} is already finalized as ${order.status}.`,
        eventId,
        orderId,
        signatureValid: true,
        duplicateDetected: false,
        amountMatched: null,
      },
      updatedOrders: input.orders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  // 4. Amount check (compare in paise/cents to prevent floating point drift)
  const receivedAmount = Number(parsed.amount);
  const expectedPaise = Math.round(order.amount * 100);
  const receivedPaise = Number.isFinite(receivedAmount) ? Math.round(receivedAmount * 100) : -1;

  if (expectedPaise !== receivedPaise) {
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 400,
        outcome: 'Rejected',
        checkStage: 'Amount Match',
        message: `Amount mismatch: expected ${formatCurrency(order.amount)}, received ${
          Number.isFinite(receivedAmount) ? formatCurrency(receivedAmount) : 'invalid'
        }.`,
        eventId,
        orderId,
        signatureValid: true,
        duplicateDetected: false,
        amountMatched: false,
      },
      updatedOrders: input.orders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  // 5. Status validation & atomic update
  const nextStatus = parsed.status === 'Success' || parsed.status === 'Failed' ? parsed.status : null;
  if (!nextStatus) {
    return {
      log: {
        id: baseId,
        receivedAt,
        httpCode: 400,
        outcome: 'Rejected',
        checkStage: 'Amount Match',
        message: `Unsupported webhook status "${String(parsed.status)}". Expected "Success" or "Failed".`,
        eventId,
        orderId,
        signatureValid: true,
        duplicateDetected: false,
        amountMatched: true,
      },
      updatedOrders: input.orders,
      nextProcessedEventIds: input.processedEventIds,
    };
  }

  const updatedOrders = input.orders.map((o, idx) =>
    idx === targetIndex
      ? {
          ...o,
          status: nextStatus,
          updatedAt: receivedAt,
          webhookEventId: eventId,
          transactionRef: parsed.transaction_ref || `UTR${receivedAt.toString().slice(-10)}`,
          failureReason:
            nextStatus === 'Failed'
              ? parsed.failure_reason || 'Declined by issuer bank'
              : undefined,
        }
      : o
  );

  return {
    log: {
      id: baseId,
      receivedAt,
      httpCode: 200,
      outcome: 'Accepted',
      checkStage: 'Completed',
      message: `Verified & applied ${nextStatus} for ${orderId} (${formatCurrency(order.amount)}).`,
      eventId,
      orderId,
      signatureValid: true,
      duplicateDetected: false,
      amountMatched: true,
    },
    updatedOrders,
    nextProcessedEventIds: [eventId, ...input.processedEventIds].slice(0, 200),
  };
}
