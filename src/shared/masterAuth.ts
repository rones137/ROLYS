import { createHmac, timingSafeEqual } from 'crypto';
import { isPrimaryAdminEmail, MASTER_ADMIN_EMAIL } from './admins.ts';

export { MASTER_ADMIN_EMAIL };

const MASTER_TOKEN_PREFIX = 'anivora_master.';

/**
 * Owner unlock password for blaiserolys@gmail.com.
 * Env MASTER_ADMIN_PASSWORD overrides this when set.
 * Firebase Email/Password is disabled on the AI Studio project, so this
 * server-side unlock is the only password path for the owner account.
 */
const BUILTIN_MASTER_PASSWORD = 'ILOVEANIMEGIRLS';

function masterPassword(): string {
  const fromEnv = (process.env.MASTER_ADMIN_PASSWORD || '').trim();
  return fromEnv || BUILTIN_MASTER_PASSWORD;
}

function sessionSecret(): string {
  return (
    process.env.MASTER_SESSION_SECRET ||
    process.env.APP_URL ||
    'anivora-master-session-crimson-eclipse'
  );
}

export function isMasterAdminCredential(email: string, password: string): boolean {
  const expected = masterPassword();
  if (!expected) return false;
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail !== MASTER_ADMIN_EMAIL || !isPrimaryAdminEmail(cleanEmail)) return false;
  const cleanPassword = password.trim();
  const a = Buffer.from(cleanPassword);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createMasterSessionToken(email: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    uid: `master_${email.replace(/[^a-z0-9]/gi, '_').toLowerCase()}`,
    email: email.trim().toLowerCase(),
    email_verified: true,
    role: 'SUPER_ADMIN',
    planTier: 'ULTIMATE',
    iat: now,
    exp: now + 60 * 60 * 24 * 30, // 30 days
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', sessionSecret()).update(body).digest('base64url');
  return `${MASTER_TOKEN_PREFIX}${body}.${sig}`;
}

export function verifyMasterSessionToken(token: string): {
  uid: string;
  email: string;
  email_verified: boolean;
} | null {
  if (!token.startsWith(MASTER_TOKEN_PREFIX)) return null;
  const raw = token.slice(MASTER_TOKEN_PREFIX.length);
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', sessionSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      uid?: string;
      email?: string;
      email_verified?: boolean;
      exp?: number;
    };
    if (!payload.uid || !payload.email || !payload.exp) return null;
    if (payload.exp * 1000 < Date.now()) return null;
    if (!isPrimaryAdminEmail(payload.email)) return null;
    return {
      uid: payload.uid,
      email: payload.email,
      email_verified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

export function isMasterSessionToken(token: string): boolean {
  return token.startsWith(MASTER_TOKEN_PREFIX);
}
