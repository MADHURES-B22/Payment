const textEncoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Constant-time string comparison to avoid timing side-channels on digest verification.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  return toHex(digest);
}

/**
 * Generates an HMAC-SHA256 signature formatted as `sha256=<hex>`.
 */
export async function signWebhookPayload(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payload));
  return `sha256=${toHex(signature)}`;
}

/**
 * Verifies an `X-Webhook-Signature` header (`sha256=<hex>`) against the payload and secret.
 */
export async function verifyWebhookSignature(
  payload: string,
  providedSignature: string,
  secret: string
): Promise<boolean> {
  const normalized = providedSignature.trim();
  if (!normalized.startsWith('sha256=') || !secret) {
    return false;
  }
  const expected = await signWebhookPayload(payload, secret);
  return constantTimeEqual(normalized.toLowerCase(), expected.toLowerCase());
}

export function generateSecureToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
