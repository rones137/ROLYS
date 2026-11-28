import { createHmac, timingSafeEqual } from 'crypto';
import {
  getMasterOwnerPublicProfile,
  isMasterOwnerEmail,
  isPrimaryAdminEmail,
  MASTER_ADMIN_EMAIL,
  MASTER_OWNER_EMAILS,
  type MasterOwnerEmail,
} from './admins.ts';

export { MASTER_ADMIN_EMAIL, MASTER_OWNER_EMAILS, isMasterOwnerEmail, getMasterOwnerPublicProfile };

const MASTER_TOKEN_PREFIX = 'anivora_master.';

/**
 * Server-only owner unlock passwords.
 * Env keys override builtins when set.
 * Never import this password map into client code.
 */
const MASTER_OWNER_PASSWORDS: Record<
  MasterOwnerEmail,
  { builtinPassword: string; envPasswordKey: string }
> = {
  'blaiserolys@gmail.com': {
    builtinPassword: 'ILOVEANIMEGIRLS',
    envPasswordKey: 'MASTER_ADMIN_PASSWORD',
  },
  'ryan2012emmanuel@gmail.com': {
    builtinPassword: 'Elavuna50.Ab1',
    envPasswordKey: 'MASTER_ADMIN_PASSWORD_RYAN',
  },
};

function ownerPassword(email: MasterOwnerEmail): string {
  const entry = MASTER_OWNER_PASSWORDS[email];
  if (!entry) return '';
  const fromEnv = (process.env[entry.envPasswordKey] || '').trim();
  return fromEnv || entry.builtinPassword;
}

function sessionSecret(): string {
  return (
    process.env.MASTER_SESSION_SECRET ||
    process.env.APP_URL ||
    'anivora-master-session-crimson-eclipse'
  );
}

function safeEqualString(aRaw: string, bRaw: string): boolean {
  const a = Buffer.from(aRaw);
  const b = Buffer.from(bRaw);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isMasterAdminCredential(email: string, password: string): boolean {
  const cleanEmail = email.trim().toLowerCase();
  if (!isMasterOwnerEmail(cleanEmail) || !isPrimaryAdminEmail(cleanEmail)) return false;
  const expected = ownerPassword(cleanEmail as MasterOwnerEmail);
  if (!expected) return false;
  return safeEqualString(password.trim(), expected);
}

export function createMasterSessionToken(email: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const publicProfile = getMasterOwnerPublicProfile(cleanEmail);
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    uid: `master_${cleanEmail.replace(/[^a-z0-9]/gi, '_')}`,
    email: cleanEmail,
    email_verified: true,
    role: 'SUPER_ADMIN',
    planTier: 'ULTIMATE',
    displayName: publicProfile?.displayName || 'ANIVORA Owner',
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
  if (!safeEqualString(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      uid?: string;
      email?: string;
      email_verified?: boolean;
      exp?: number;
    };
    if (!payload.uid || !payload.email || !payload.exp) return null;
    if (payload.exp * 1000 < Date.now()) return null;
    if (!isPrimaryAdminEmail(payload.email) || !isMasterOwnerEmail(payload.email)) return null;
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
