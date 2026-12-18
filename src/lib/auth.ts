import type { RateLimitState, SessionRecord, StaffUser } from '../types/payment';
import { constantTimeEqual, generateSecureToken, sha256Hex, signWebhookPayload } from './crypto';

interface StaffCredentialRecord extends StaffUser {
  passwordHashPromise?: Promise<string>;
  demoPasscode: string;
}

const SESSION_STORAGE_KEY = 'tidepay_staff_session_v1';
const RATE_LIMIT_STORAGE_KEY = 'tidepay_login_ratelimit_v1';
const SESSION_CLIENT_KEY = 'tidepay_session_integrity_v1';

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000; // 30s lockout for demo testability
export const SESSION_TTL_MS = 30 * 60 * 1000; // 30 min absolute session
export const SESSION_IDLE_MS = 15 * 60 * 1000; // 15 min idle timeout

/**
 * 3 pre-configured staff users for the frontend MVP demo.
 * Passwords are verified via SHA-256 hash comparison.
 */
export const DEMO_STAFF_ACCOUNTS: ReadonlyArray<StaffCredentialRecord> = [
  {
    id: 'staff-1',
    username: 'ananya',
    email: 'ananya@tidepay.demo',
    name: 'Ananya Rao',
    role: 'Cashier',
    initials: 'AR',
    demoPasscode: 'Cashier@2026',
  },
  {
    id: 'staff-2',
    username: 'vikram',
    email: 'vikram@tidepay.demo',
    name: 'Vikram Mehta',
    role: 'Ops Lead',
    initials: 'VM',
    demoPasscode: 'OpsLead@2026',
  },
  {
    id: 'staff-3',
    username: 'priya',
    email: 'priya@tidepay.demo',
    name: 'Priya Nair',
    role: 'Admin',
    initials: 'PN',
    demoPasscode: 'Admin@2026',
  },
];

function getSessionSecret(): string {
  let secret = sessionStorage.getItem(SESSION_CLIENT_KEY);
  if (!secret) {
    secret = generateSecureToken(16);
    sessionStorage.setItem(SESSION_CLIENT_KEY, secret);
  }
  return secret;
}

function getRateLimitMap(): Record<string, RateLimitState> {
  try {
    const raw = localStorage.getItem(RATE_LIMIT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, RateLimitState>) : {};
  } catch {
    return {};
  }
}

function saveRateLimitMap(map: Record<string, RateLimitState>): void {
  localStorage.setItem(RATE_LIMIT_STORAGE_KEY, JSON.stringify(map));
}

function normalizeIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase() || '__global__';
}

export function getRateLimitStatus(identifier: string): {
  isLocked: boolean;
  remainingMs: number;
  attemptsUsed: number;
  attemptsLeft: number;
} {
  const key = normalizeIdentifier(identifier);
  const map = getRateLimitMap();
  const globalEntry = map['__global__'];
  const userEntry = map[key];

  const now = Date.now();
  const activeLockUntil = Math.max(
    globalEntry?.lockoutUntil ?? 0,
    userEntry?.lockoutUntil ?? 0
  );

  if (activeLockUntil > now) {
    return {
      isLocked: true,
      remainingMs: activeLockUntil - now,
      attemptsUsed: MAX_LOGIN_ATTEMPTS,
      attemptsLeft: 0,
    };
  }

  // Clear expired lockout automatically
  let dirty = false;
  for (const k of [key, '__global__']) {
    if (map[k]?.lockoutUntil && map[k].lockoutUntil! <= now) {
      delete map[k];
      dirty = true;
    }
  }
  if (dirty) saveRateLimitMap(map);

  const attemptsUsed = Math.max(userEntry?.attempts ?? 0, globalEntry?.attempts ?? 0);
  return {
    isLocked: false,
    remainingMs: 0,
    attemptsUsed,
    attemptsLeft: Math.max(0, MAX_LOGIN_ATTEMPTS - attemptsUsed),
  };
}

function recordFailedAttempt(identifier: string): ReturnType<typeof getRateLimitStatus> {
  const key = normalizeIdentifier(identifier);
  const map = getRateLimitMap();
  const now = Date.now();

  for (const bucket of [key, '__global__']) {
    const prev = map[bucket];
    const resetWindow = !prev || now - prev.lastAttemptAt > 10 * 60 * 1000;
    const nextAttempts = resetWindow ? 1 : prev.attempts + 1;
    map[bucket] = {
      attempts: nextAttempts,
      lastAttemptAt: now,
      lockoutUntil: nextAttempts >= MAX_LOGIN_ATTEMPTS ? now + LOCKOUT_DURATION_MS : null,
    };
  }
  saveRateLimitMap(map);
  return getRateLimitStatus(identifier);
}

function clearFailedAttempts(identifier: string): void {
  const key = normalizeIdentifier(identifier);
  const map = getRateLimitMap();
  delete map[key];
  delete map['__global__'];
  saveRateLimitMap(map);
}

export function resetAllRateLimits(): void {
  localStorage.removeItem(RATE_LIMIT_STORAGE_KEY);
}

export type LoginResult =
  | { ok: true; session: SessionRecord }
  | {
      ok: false;
      reason: 'locked' | 'invalid';
      message: string;
      remainingMs: number;
      attemptsLeft: number;
    };

export async function authenticateStaff(identifier: string, password: string): Promise<LoginResult> {
  const cleanId = identifier.trim().toLowerCase();
  const rate = getRateLimitStatus(cleanId);

  if (rate.isLocked) {
    const secs = Math.ceil(rate.remainingMs / 1000);
    return {
      ok: false,
      reason: 'locked',
      message: `Too many failed sign-in attempts. Try again in ${secs}s.`,
      remainingMs: rate.remainingMs,
      attemptsLeft: 0,
    };
  }

  const matched = DEMO_STAFF_ACCOUNTS.find(
    (u) => u.email.toLowerCase() === cleanId || u.username.toLowerCase() === cleanId
  );

  const submittedHash = await sha256Hex(password);
  const expectedHash = matched ? await sha256Hex(matched.demoPasscode) : await sha256Hex('__invalid__');

  if (!matched || !constantTimeEqual(submittedHash, expectedHash)) {
    const nextRate = recordFailedAttempt(cleanId);
    if (nextRate.isLocked) {
      const secs = Math.ceil(nextRate.remainingMs / 1000);
      return {
        ok: false,
        reason: 'locked',
        message: `Account temporarily locked after ${MAX_LOGIN_ATTEMPTS} failed attempts. Wait ${secs}s.`,
        remainingMs: nextRate.remainingMs,
        attemptsLeft: 0,
      };
    }
    return {
      ok: false,
      reason: 'invalid',
      message: `Invalid credentials. ${nextRate.attemptsLeft} attempt${nextRate.attemptsLeft === 1 ? '' : 's'} remaining before cooldown.`,
      remainingMs: 0,
      attemptsLeft: nextRate.attemptsLeft,
    };
  }

  clearFailedAttempts(cleanId);

  const now = Date.now();
  const token = generateSecureToken(24);
  const payload = `${token}:${matched.id}:${now}:${now + SESSION_TTL_MS}`;
  const signature = await signWebhookPayload(payload, getSessionSecret());

  const session: SessionRecord = {
    token,
    signature,
    userId: matched.id,
    username: matched.username,
    email: matched.email,
    name: matched.name,
    role: matched.role,
    initials: matched.initials,
    issuedAt: now,
    expiresAt: now + SESSION_TTL_MS,
    lastActivityAt: now,
  };

  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return { ok: true, session };
}

export async function loadValidSession(): Promise<SessionRecord | null> {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as SessionRecord;
    const now = Date.now();
    if (now >= session.expiresAt || now - session.lastActivityAt >= SESSION_IDLE_MS) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    const payload = `${session.token}:${session.userId}:${session.issuedAt}:${session.expiresAt}`;
    const expectedSig = await signWebhookPayload(payload, getSessionSecret());
    if (!constantTimeEqual(session.signature, expectedSig)) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }
}

export function touchSessionActivity(): SessionRecord | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as SessionRecord;
    session.lastActivityAt = Date.now();
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    return session;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
}
