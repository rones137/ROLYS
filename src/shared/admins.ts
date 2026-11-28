/** Primary platform administrators — full Control Centre + ULTIMATE entitlements. */
export const PRIMARY_ADMIN_EMAILS = [
  'blaiserolys@gmail.com',
  'ryan2012emmanuel@gmail.com',
] as const;

/** Owner account used for master email/password unlock. */
export const MASTER_ADMIN_EMAIL = 'blaiserolys@gmail.com';

export function isPrimaryAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return PRIMARY_ADMIN_EMAILS.includes(
    email.trim().toLowerCase() as (typeof PRIMARY_ADMIN_EMAILS)[number]
  );
}
