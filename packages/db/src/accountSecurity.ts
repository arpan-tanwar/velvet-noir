import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/**
 * Account secrets are never stored in plain text. Session tokens and recovery codes are
 * high-entropy, so a SHA-256 digest suffices; PINs are low-entropy, so they go through
 * scrypt salted with the normalised handle. (Server-side rate limiting on recover is
 * still required — a 4–8 digit PIN is not a password.)
 */

export const ACCOUNT_HANDLE_PATTERN = /^[a-z0-9_-]{3,24}$/;
export const ACCOUNT_PIN_PATTERN = /^\d{4,8}$/;

export function normalizeAccountHandle(handle: string): string {
  return String(handle ?? '').trim().toLowerCase();
}

export function isValidAccountHandle(handle: string): boolean {
  return ACCOUNT_HANDLE_PATTERN.test(normalizeAccountHandle(handle));
}

export function isValidAccountPin(pin: string): boolean {
  return ACCOUNT_PIN_PATTERN.test(String(pin ?? ''));
}

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

export function hashSessionToken(token: string): string {
  return sha256(`velvet-noir:session:${token}`);
}

/** Recovery codes are case/spacing/dash-insensitive. */
export function normalizeRecoveryCode(code: string): string {
  return String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashRecoveryCode(code: string): string {
  return sha256(`velvet-noir:recovery:${normalizeRecoveryCode(code)}`);
}

export function hashAccountPin(handle: string, pin: string): string {
  return scryptSync(String(pin), `velvet-noir:pin:${normalizeAccountHandle(handle)}`, 32).toString('hex');
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** e.g. `VN7Q-K3MD-9XWA-PL2R` (80 bits of entropy). */
export function generateRecoveryCode(): string {
  const bytes = randomBytes(16);
  let out = '';
  for (let i = 0; i < 16; i++) {
    out += RECOVERY_ALPHABET[bytes[i]! % RECOVERY_ALPHABET.length];
    if (i % 4 === 3 && i < 15) out += '-';
  }
  return out;
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Constant-time comparison of two hex/utf8 digests. */
export function secretHashesEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0) return false;
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
