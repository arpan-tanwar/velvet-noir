/**
 * Browser-safe account rules mirrored from `packages/db/src/accountSecurity.ts`,
 * plus the member card a recovered account is written back to.
 */
export const ACCOUNT_HANDLE_PATTERN = /^[a-z0-9_-]{3,24}$/;
export const ACCOUNT_PIN_PATTERN = /^\d{4,8}$/;

export const normalizeAccountHandle = (handle: string): string => handle.trim().toLowerCase();

/** Recovery codes ignore case, spacing and dashes. */
export const normalizeRecoveryCode = (code: string): string =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Why a handle and PIN would be refused, or null when they are fine. */
export function checkCredentials(handle: string, pin: string): string | null {
  if (!ACCOUNT_HANDLE_PATTERN.test(normalizeAccountHandle(handle))) {
    return 'Handles are 3–24 letters, digits, dashes or underscores';
  }
  return ACCOUNT_PIN_PATTERN.test(pin) ? null : 'A PIN is 4–8 digits';
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** e.g. `VN7Q-K3MD-9XWA-PL2R`. */
export function generateRecoveryCode(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length])
    .join('')
    .replace(/(.{4})(?=.)/g, '$1-');
}

/**
 * Makes a recovered account this browser's member card (the keys `components/identity.ts`
 * reads), and drops any tab-only guest card that would hide it.
 */
export function rememberRecoveredCard(playerId: string, sessionToken: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('vn.playerId', playerId);
    window.localStorage.setItem('vn.sessionToken', sessionToken);
    for (const field of ['playerId', 'sessionToken', 'displayName', 'avatarPreset']) {
      window.sessionStorage.removeItem(`vn.guest.${field}`);
    }
  } catch {
    // No storage: the recovered card lasts for this visit only.
  }
}
