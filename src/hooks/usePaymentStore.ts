import { useCallback, useEffect, useState } from 'react';
import type { PaymentOrder, WebhookLogEntry } from '../types/payment';
import { buildQrPayload, createSeedOrders, formatLocalDateKey } from '../lib/seed';
import { DEFAULT_WEBHOOK_SECRET, processIncomingWebhook } from '../lib/webhook';

const ORDERS_STORAGE_KEY = 'tidepay_orders_v1';
const LOGS_STORAGE_KEY = 'tidepay_webhook_logs_v1';
const PROCESSED_EVENTS_KEY = 'tidepay_processed_events_v1';

function reconcileExpiredOrders(orders: PaymentOrder[], now = Date.now()): PaymentOrder[] {
  let changed = false;
  const next = orders.map((order) => {
    if (order.status === 'Pending' && now >= order.expiresAt) {
      changed = true;
      return { ...order, status: 'Expired' as const, updatedAt: now };
    }
    return order;
  });
  return changed ? next : orders;
}

function loadInitialOrders(): PaymentOrder[] {
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PaymentOrder[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return reconcileExpiredOrders(parsed);
      }
    }
  } catch {
    // Fallback to seed data
  }
  const seeded = createSeedOrders();
  localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function loadInitialEventIds(orders: PaymentOrder[]): string[] {
  try {
    const raw = localStorage.getItem(PROCESSED_EVENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to seed event IDs
  }
  return orders
    .map((o) => o.webhookEventId)
    .filter((id): id is string => Boolean(id));
}

function loadInitialLogs(): WebhookLogEntry[] {
  try {
    const raw = localStorage.getItem(LOGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WebhookLogEntry[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore parse error
  }
  return [];
}

export interface CreateOrderInput {
  amount: number;
  expiryMinutes: number;
  customerName: string;
  mobile: string;
  email: string;
  createdBy: string;
}

export function usePaymentStore() {
  const [orders, setOrders] = useState<PaymentOrder[]>(() => loadInitialOrders());
  const [processedEventIds, setProcessedEventIds] = useState<string[]>(() =>
    loadInitialEventIds(loadInitialOrders())
  );
  const [webhookLogs, setWebhookLogs] = useState<WebhookLogEntry[]>(() => loadInitialLogs());
  const [webhookSecret, setWebhookSecret] = useState<string>(DEFAULT_WEBHOOK_SECRET);
  const [now, setNow] = useState<number>(() => Date.now());

  // Persist changes
  useEffect(() => {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem(PROCESSED_EVENTS_KEY, JSON.stringify(processedEventIds));
  }, [processedEventIds]);

  useEffect(() => {
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(webhookLogs));
  }, [webhookLogs]);

  // Global 1-second clock tick for live QR countdowns and auto-expiry
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      setOrders((prev) => reconcileExpiredOrders(prev, current));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const createOrder = useCallback((input: CreateOrderInput): PaymentOrder => {
    const createdAt = Date.now();
    const expiresAt = createdAt + input.expiryMinutes * 60_000;
    const dateStamp = formatLocalDateKey(createdAt).replace(/-/g, '');
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const orderId = `ORD-${dateStamp}-${suffix}`;

    const newOrder: PaymentOrder = {
      orderId,
      amount: Math.round(input.amount * 100) / 100,
      currency: 'INR',
      expiryMinutes: input.expiryMinutes,
      createdAt,
      expiresAt,
      customerName: input.customerName.trim(),
      mobile: input.mobile.trim(),
      email: input.email.trim(),
      status: 'Pending',
      qrPayload: buildQrPayload({
        orderId,
        amount: input.amount,
        customerName: input.customerName.trim(),
        expiresAt,
      }),
      createdBy: input.createdBy,
      updatedAt: createdAt,
    };

    setOrders((prev) => [newOrder, ...prev]);
    return newOrder;
  }, []);

  const submitWebhook = useCallback(
    async (rawPayload: string, signatureHeader: string) => {
      const result = await processIncomingWebhook({
        rawPayload,
        signatureHeader,
        secret: webhookSecret,
        orders,
        processedEventIds,
      });

      setOrders(result.updatedOrders);
      setProcessedEventIds(result.nextProcessedEventIds);
      setWebhookLogs((prev) => [result.log, ...prev].slice(0, 50));
      return result.log;
    },
    [orders, processedEventIds, webhookSecret]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createSeedOrders(Date.now());
    const freshEvents = fresh
      .map((o) => o.webhookEventId)
      .filter((id): id is string => Boolean(id));
    setOrders(fresh);
    setProcessedEventIds(freshEvents);
    setWebhookLogs([]);
    setWebhookSecret(DEFAULT_WEBHOOK_SECRET);
  }, []);

  return {
    orders,
    processedEventIds,
    webhookLogs,
    webhookSecret,
    setWebhookSecret,
    now,
    createOrder,
    submitWebhook,
    resetDemoData,
  };
}
