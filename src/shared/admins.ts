/** Primary platform administrators — full Control Centre + ULTIMATE entitlements. */
export const PRIMARY_ADMIN_EMAILS = [
  'blaiserolys@gmail.com',
  'ryan2012emmanuel@gmail.com',
] as const;

/** @deprecated Prefer MASTER_OWNER_EMAILS — kept for older imports. */
export const MASTER_ADMIN_EMAIL = 'blaiserolys@gmail.com';

/** Owner accounts that unlock via server-side password (Firebase Email/Password disabled). */
export const MASTER_OWNER_EMAILS = [
  'blaiserolys@gmail.com',
  'ryan2012emmanuel@gmail.com',
] as const;

export type MasterOwnerEmail = (typeof MASTER_OWNER_EMAILS)[number];

/** Public owner profile metadata safe for the browser bundle (no passwords). */
export const MASTER_OWNER_PUBLIC_PROFILES: Record<
  MasterOwnerEmail,
  { displayName: string; username: string }
> = {
  'blaiserolys@gmail.com': {
    displayName: 'Blaiserolys',
    username: 'blaiserolys',
  },
  'ryan2012emmanuel@gmail.com': {
    displayName: 'Ryan Emmanuel',
    username: 'ryan2012emmanuel',
  },
};

export function isPrimaryAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return PRIMARY_ADMIN_EMAILS.includes(
    email.trim().toLowerCase() as (typeof PRIMARY_ADMIN_EMAILS)[number]
  );
}

export function isMasterOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return MASTER_OWNER_EMAILS.includes(email.trim().toLowerCase() as MasterOwnerEmail);
}

export function getMasterOwnerPublicProfile(email?: string | null): {
  displayName: string;
  username: string;
} | null {
  if (!email) return null;
  const clean = email.trim().toLowerCase() as MasterOwnerEmail;
  return MASTER_OWNER_PUBLIC_PROFILES[clean] || null;
}
