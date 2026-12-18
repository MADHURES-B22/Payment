import type { PaymentOrder } from '../types/payment';

export function buildQrPayload(order: {
  orderId: string;
  amount: number;
  customerName: string;
  expiresAt: number;
}): string {
  const params = new URLSearchParams({
    pa: 'tidepay.merchant@okaxis',
    pn: 'TidePay Collections',
    tr: order.orderId,
    am: order.amount.toFixed(2),
    cu: 'INR',
    tn: `Payment for ${order.customerName} (Exp ${new Date(order.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
  });
  return `upi://pay?${params.toString()}`;
}

export function formatLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createSeedOrders(now = Date.now()): PaymentOrder[] {
  const min = 60_000;
  const hour = 60 * min;
  const day = 24 * hour;

  const samples: Array<{
    suffix: string;
    amount: number;
    offsetMs: number;
    expiryMinutes: number;
    customerName: string;
    mobile: string;
    email: string;
    status: PaymentOrder['status'];
    createdBy: string;
    txRef?: string;
    eventId?: string;
    failureReason?: string;
  }> = [
    // Today's active & completed transactions
    {
      suffix: '8492',
      amount: 4850,
      offsetMs: -8 * min,
      expiryMinutes: 25,
      customerName: 'Rohan Kulkarni',
      mobile: '9820411234',
      email: 'rohan.k@example.com',
      status: 'Pending',
      createdBy: 'Ananya Rao',
    },
    {
      suffix: '8491',
      amount: 12400,
      offsetMs: -24 * min,
      expiryMinutes: 15,
      customerName: 'Meera Iyer',
      mobile: '9845098721',
      email: 'meera.iyer@example.com',
      status: 'Success',
      createdBy: 'Ananya Rao',
      txRef: 'UTR9048127731',
      eventId: 'evt_seed_8491',
    },
    {
      suffix: '8490',
      amount: 2150,
      offsetMs: -52 * min,
      expiryMinutes: 15,
      customerName: 'Kabir Sharma',
      mobile: '9910234512',
      email: 'kabir.s@example.com',
      status: 'Success',
      createdBy: 'Vikram Mehta',
      txRef: 'UTR9048127690',
      eventId: 'evt_seed_8490',
    },
    {
      suffix: '8489',
      amount: 6750,
      offsetMs: -1.4 * hour,
      expiryMinutes: 15,
      customerName: 'Neha Deshmukh',
      mobile: '9765409811',
      email: 'neha.d@example.com',
      status: 'Failed',
      createdBy: 'Ananya Rao',
      txRef: 'UTR9048127612',
      eventId: 'evt_seed_8489',
      failureReason: 'Insufficient bank balance',
    },
    {
      suffix: '8488',
      amount: 18900,
      offsetMs: -2.1 * hour,
      expiryMinutes: 30,
      customerName: 'Arjun Malhotra',
      mobile: '9811122334',
      email: 'arjun.m@example.com',
      status: 'Success',
      createdBy: 'Priya Nair',
      txRef: 'UTR9048127501',
      eventId: 'evt_seed_8488',
    },
    {
      suffix: '8487',
      amount: 3499,
      offsetMs: -2.8 * hour,
      expiryMinutes: 15,
      customerName: 'Sanya Kapoor',
      mobile: '9871190023',
      email: 'sanya.k@example.com',
      status: 'Expired',
      createdBy: 'Ananya Rao',
    },
    {
      suffix: '8486',
      amount: 8600,
      offsetMs: -3.5 * hour,
      expiryMinutes: 30,
      customerName: 'Devansh Joshi',
      mobile: '9822334455',
      email: 'devansh.j@example.com',
      status: 'Success',
      createdBy: 'Vikram Mehta',
      txRef: 'UTR9048127411',
      eventId: 'evt_seed_8486',
    },
    {
      suffix: '8485',
      amount: 1450,
      offsetMs: -4.2 * hour,
      expiryMinutes: 10,
      customerName: 'Pooja Verma',
      mobile: '9899112244',
      email: 'pooja.v@example.com',
      status: 'Failed',
      createdBy: 'Ananya Rao',
      txRef: 'UTR9048127320',
      eventId: 'evt_seed_8485',
      failureReason: 'UPI PIN timeout',
    },
    // Past days for date range filter, chart, and pagination
    {
      suffix: '8479',
      amount: 15200,
      offsetMs: -1 * day - 2 * hour,
      expiryMinutes: 30,
      customerName: 'Siddharth Bose',
      mobile: '9830091827',
      email: 'siddharth.b@example.com',
      status: 'Success',
      createdBy: 'Vikram Mehta',
      txRef: 'UTR9048112201',
      eventId: 'evt_seed_8479',
    },
    {
      suffix: '8478',
      amount: 4200,
      offsetMs: -1 * day - 5 * hour,
      expiryMinutes: 15,
      customerName: 'Tanya Bhatia',
      mobile: '9818877665',
      email: 'tanya.b@example.com',
      status: 'Success',
      createdBy: 'Ananya Rao',
      txRef: 'UTR9048112145',
      eventId: 'evt_seed_8478',
    },
    {
      suffix: '8477',
      amount: 7900,
      offsetMs: -1 * day - 7 * hour,
      expiryMinutes: 15,
      customerName: 'Nikhil Menon',
      mobile: '9847011223',
      email: 'nikhil.m@example.com',
      status: 'Expired',
      createdBy: 'Priya Nair',
    },
    {
      suffix: '8472',
      amount: 22500,
      offsetMs: -2 * day - 3 * hour,
      expiryMinutes: 30,
      customerName: 'Aarav Singhania',
      mobile: '9820055443',
      email: 'aarav.s@example.com',
      status: 'Success',
      createdBy: 'Priya Nair',
      txRef: 'UTR9048091002',
      eventId: 'evt_seed_8472',
    },
    {
      suffix: '8471',
      amount: 5100,
      offsetMs: -2 * day - 6 * hour,
      expiryMinutes: 15,
      customerName: 'Ishita Chatterjee',
      mobile: '9831144556',
      email: 'ishita.c@example.com',
      status: 'Failed',
      createdBy: 'Ananya Rao',
      txRef: 'UTR9048090988',
      eventId: 'evt_seed_8471',
      failureReason: 'Bank server declined',
    },
    {
      suffix: '8465',
      amount: 11800,
      offsetMs: -3 * day - 2 * hour,
      expiryMinutes: 20,
      customerName: 'Karan Gill',
      mobile: '9876500112',
      email: 'karan.g@example.com',
      status: 'Success',
      createdBy: 'Vikram Mehta',
      txRef: 'UTR9048050123',
      eventId: 'evt_seed_8465',
    },
    {
      suffix: '8464',
      amount: 3300,
      offsetMs: -3 * day - 5 * hour,
      expiryMinutes: 15,
      customerName: 'Ritika Sen',
      mobile: '9903322114',
      email: 'ritika.s@example.com',
      status: 'Success',
      createdBy: 'Ananya Rao',
      txRef: 'UTR9048050091',
      eventId: 'evt_seed_8464',
    },
    {
      suffix: '8458',
      amount: 16400,
      offsetMs: -4 * day - 3 * hour,
      expiryMinutes: 30,
      customerName: 'Varun Nambiar',
      mobile: '9895012345',
      email: 'varun.n@example.com',
      status: 'Success',
      createdBy: 'Priya Nair',
      txRef: 'UTR9048011190',
      eventId: 'evt_seed_8458',
    },
    {
      suffix: '8457',
      amount: 2950,
      offsetMs: -4 * day - 6 * hour,
      expiryMinutes: 15,
      customerName: 'Simran Kaur',
      mobile: '9814098765',
      email: 'simran.k@example.com',
      status: 'Expired',
      createdBy: 'Ananya Rao',
    },
    {
      suffix: '8451',
      amount: 9400,
      offsetMs: -5 * day - 2 * hour,
      expiryMinutes: 30,
      customerName: 'Pranav Gokhale',
      mobile: '9823011229',
      email: 'pranav.g@example.com',
      status: 'Success',
      createdBy: 'Vikram Mehta',
      txRef: 'UTR9047981200',
      eventId: 'evt_seed_8451',
    },
    {
      suffix: '8450',
      amount: 6100,
      offsetMs: -5 * day - 5 * hour,
      expiryMinutes: 15,
      customerName: 'Divya Krishnan',
      mobile: '9840099887',
      email: 'divya.k@example.com',
      status: 'Failed',
      createdBy: 'Ananya Rao',
      txRef: 'UTR9047981140',
      eventId: 'evt_seed_8450',
      failureReason: 'Daily UPI limit exceeded',
    },
    {
      suffix: '8442',
      amount: 14750,
      offsetMs: -6 * day - 4 * hour,
      expiryMinutes: 30,
      customerName: 'Aditya Rao',
      mobile: '9845123456',
      email: 'aditya.r@example.com',
      status: 'Success',
      createdBy: 'Priya Nair',
      txRef: 'UTR9047910088',
      eventId: 'evt_seed_8442',
    },
  ];

  return samples.map((item) => {
    const createdAt = now + item.offsetMs;
    const expiresAt = createdAt + item.expiryMinutes * min;
    const dateStamp = formatLocalDateKey(createdAt).replace(/-/g, '');
    const orderId = `ORD-${dateStamp}-${item.suffix}`;
    return {
      orderId,
      amount: item.amount,
      currency: 'INR',
      expiryMinutes: item.expiryMinutes,
      createdAt,
      expiresAt,
      customerName: item.customerName,
      mobile: item.mobile,
      email: item.email,
      status: item.status,
      qrPayload: buildQrPayload({
        orderId,
        amount: item.amount,
        customerName: item.customerName,
        expiresAt,
      }),
      createdBy: item.createdBy,
      updatedAt: createdAt + (item.status === 'Pending' ? 0 : 3 * min),
      webhookEventId: item.eventId,
      transactionRef: item.txRef,
      failureReason: item.failureReason,
    };
  });
}
