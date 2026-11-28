import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  User,
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  verifyPasswordResetCode,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { ANIVORA_ASSETS } from '../constants/assets';
import {
  DEFAULT_PROMO_OFFERS,
  DEFAULT_TIER_DEFINITIONS,
  getTierDefinition,
  normalizePlanTier,
  UNLIMITED_ADMIN_LIMITS,
  type TierLimitsConfig,
} from '../shared/entitlements';
import {
  getMasterOwnerPublicProfile,
  isMasterOwnerEmail,
  isPrimaryAdminEmail,
} from '../shared/admins';
import type { UpgradePromptContextState } from '../components/UpgradePromptModal';

const MASTER_SESSION_KEY = 'anivora_master_session';

interface MasterSessionState {
  token: string;
  uid: string;
  email: string;
  displayName: string;
  role: 'SUPER_ADMIN';
  planTier: 'ULTIMATE';
}
import type {
  AiringScheduleItem,
  LibraryEntryDoc,
  LibraryStatus,
  MediaSummary,
  MediaType,
  PlanPricingConfigDoc,
  PlanTier,
  PromoOfferConfig,
  ReleaseAlertDoc,
  SubProfileDoc,
  SubscriptionTierDefinition,
  SupportTicketDoc,
  SystemSettingsDoc,
  UserCollectionDoc,
  UserEntitlementSnapshot,
  UserPrivateDoc,
  UserPublicDoc,
} from '../types/anivora';

export type AuthModalMode = 'signin' | 'register' | 'forgot' | 'reset' | 'verify' | 'session';

export interface PendingActionCode {
  mode: 'resetPassword' | 'verifyEmail';
  oobCode: string;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsDoc = {
  maintenanceMode: false,
  maintenanceMessage:
    'ANIVORA is undergoing scheduled platform maintenance. Administrators retain full Control Centre access.',
  registrationsEnabled: true,
  communityPostingEnabled: true,
  watchPartiesEnabled: true,
  aiCompanionEnabled: true,
  kidsFilterStrict: false,
  requireAdminMfaNote: false,
  updatedByUid: 'system',
};

export const DEFAULT_PLAN_PRICING: PlanPricingConfigDoc = {
  defaultCurrency: 'USD',
  localizationEnabled: true,
  basicMonthlyUsd: 4.99,
  basicYearlyUsd: 49.99,
  premiumMonthlyUsd: 9.99,
  premiumYearlyUsd: 99.99,
  premiumPlusMonthlyUsd: 14.99,
  ultimateMonthlyUsd: 14.99,
  ultimateYearlyUsd: 149.99,
  annualYearlyUsd: 149.99,
  defaultTaxRatePct: 0,
  taxLabel: 'VAT / Sales Tax',
  settlementCurrency: 'USD',
  settlementSchedule: 'WEEKLY',
  designatedBankLabel: 'Configure business bank payout in processor dashboard',
  merchantEligibilityVerified: false,
  updatedByUid: 'system',
};

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  kind: 'SYSTEM' | 'COMMUNITY' | 'WATCH_PARTY' | 'MILESTONE' | 'RELEASE';
  mediaType?: MediaType;
  mediaId?: number;
  read: boolean;
  createdAt?: unknown;
}

const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'anivora',
  'moderator',
  'mod',
  'staff',
  'support',
  'system',
  'root',
  'official',
  'security',
]);

export function validateEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validateUsernameFormat(username: string): string | null {
  const trimmed = username.trim();
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(trimmed)) {
    return 'Username must be 3–24 characters using letters, numbers, or underscores only.';
  }
  if (RESERVED_HANDLES.has(trimmed.toLowerCase())) {
    return 'This username is reserved.';
  }
  return null;
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
  return null;
}

function normalizeHandleCandidate(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length >= 3 && !RESERVED_HANDLES.has(cleaned)) {
    return cleaned.slice(0, 20);
  }
  return 'viewer';
}

function mapFirebaseAuthError(error: unknown, fallback: string): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists. Sign in or use Forgot Password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/user-disabled':
      return 'This authentication account has been disabled. Contact support.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and numbers.';
    case 'auth/too-many-requests':
      return 'Too many attempts detected. Please wait a few minutes before trying again.';
    case 'auth/requires-recent-login':
      return 'Please sign out and sign in again before changing sensitive security settings.';
    case 'auth/expired-action-code':
      return 'This reset or verification link has expired. Please request a new link.';
    case 'auth/invalid-action-code':
      return 'This reset or verification link is invalid or has already been used.';
    case 'auth/operation-not-allowed':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching authentication servers. Check your connection and retry.';
    default:
      return error instanceof Error && error.message ? error.message : fallback;
  }
}

async function runServerAuthGuard(
  action: 'login' | 'register' | 'reset',
  email: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/guard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, email: email.trim() }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: body.error || 'Request blocked by security guard.' };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

interface AuthContextValue {
  firebaseUser: User | null;
  /** True for Firebase sessions and owner unlock (master) sessions. */
  isSignedIn: boolean;
  isEmailVerified: boolean;
  hasPasswordProvider: boolean;
  authReady: boolean;
  userPublic: UserPublicDoc | null;
  userPrivate: UserPrivateDoc | null;
  profiles: SubProfileDoc[];
  activeProfile: SubProfileDoc | null;
  kidsMode: boolean;
  library: LibraryEntryDoc[];
  collections: UserCollectionDoc[];
  notifications: NotificationItem[];
  releaseAlerts: ReleaseAlertDoc[];
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  /** Signed-in email from Firebase or master owner unlock. */
  signedInEmail: string | null;
  isSuspended: boolean;
  isRestricted: boolean;
  systemSettings: SystemSettingsDoc;
  planPricing: PlanPricingConfigDoc;
  effectiveTier: PlanTier;
  entitlement: UserEntitlementSnapshot | null;
  activeLimits: TierLimitsConfig;
  tierDefinitions: SubscriptionTierDefinition[];
  promoOffers: PromoOfferConfig[];
  contentAccessMap: Record<string, PlanTier>;
  deviceId: string;
  upgradePrompt: UpgradePromptContextState | null;
  openUpgradeModal: (ctx: UpgradePromptContextState) => void;
  closeUpgradeModal: () => void;
  refreshEntitlement: () => Promise<void>;
  removeRegisteredDevice: (deviceId: string) => Promise<void>;
  authLoading: boolean;
  authError: string | null;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  pendingActionCode: PendingActionCode | null;
  setAuthModalMode: (mode: AuthModalMode) => void;
  setPendingActionCode: (code: PendingActionCode | null) => void;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
  signIn: (forceSelectAccount?: boolean) => Promise<boolean>;
  signInWithEmail: (input: { email: string; password: string }) => Promise<{
    ok: boolean;
    needsVerification?: boolean;
    error?: string;
  }>;
  registerWithEmail: (input: {
    email: string;
    username: string;
    displayName?: string;
    password: string;
    confirmPassword: string;
    acceptedTerms: boolean;
  }) => Promise<{ ok: boolean; needsVerification?: boolean; error?: string }>;
  checkUsernameAvailability: (username: string) => Promise<{
    available: boolean;
    normalized: string;
    reason?: string;
  }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; message: string }>;
  refreshVerificationStatus: () => Promise<{ verified: boolean; message?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  verifyResetCode: (oobCode: string) => Promise<{ ok: boolean; email?: string; error?: string }>;
  completePasswordReset: (
    oobCode: string,
    newPassword: string
  ) => Promise<{ ok: boolean; message: string }>;
  applyVerificationCode: (oobCode: string) => Promise<{ ok: boolean; message: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  upsertLibraryItem: (
    media: MediaSummary,
    patch: Partial<{
      status: LibraryStatus;
      isFavorite: boolean;
      progress: number;
      lastPositionSec: number;
      lastPage: number;
      rating: number;
    }>
  ) => Promise<void>;
  removeLibraryItem: (mediaKey: string) => Promise<void>;
  createCollection: (name: string, description: string, isPublic: boolean) => Promise<void>;
  toggleCollectionItem: (collectionId: string, mediaKey: string) => Promise<void>;
  toggleReleaseAlert: (
    media: MediaSummary,
    options?: { notifyAheadMinutes?: 0 | 30 | 60; enabled?: boolean }
  ) => Promise<void>;
  updateReleaseAlertLeadTime: (mediaKey: string, notifyAheadMinutes: 0 | 30 | 60) => Promise<void>;
  reconcileReleaseAlerts: (scheduleItems: AiringScheduleItem[]) => Promise<void>;
  updatePublicProfile: (patch: {
    username?: string;
    displayName?: string;
    bio?: string;
    avatarUrl?: string;
    bannerUrl?: string;
  }) => Promise<void>;
  updatePrivacySettings: (patch: {
    showActivityPublicly?: boolean;
    allowWatchPartyInvites?: boolean;
  }) => Promise<void>;
  createSubProfile: (input: {
    name: string;
    isKids: boolean;
    pin?: string;
    avatarUrl?: string;
  }) => Promise<void>;
  switchSubProfile: (profileId: string, pinAttempt?: string) => Promise<boolean>;
  awardXp: (
    points: number,
    reasonTitle?: string,
    reasonBody?: string,
    options?: { incrementQuiz?: boolean }
  ) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  submitSupportTicket: (input: {
    category: SupportTicketDoc['category'];
    subject: string;
    message: string;
  }) => Promise<void>;
  exportAccountData: () => void;
  deleteUserAccountData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timestampMillis(ts: unknown): number {
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userPublic, setUserPublic] = useState<UserPublicDoc | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivateDoc | null>(null);
  const [profiles, setProfiles] = useState<SubProfileDoc[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>('primary');
  const [library, setLibrary] = useState<LibraryEntryDoc[]>([]);
  const [collections, setCollections] = useState<UserCollectionDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [releaseAlerts, setReleaseAlerts] = useState<ReleaseAlertDoc[]>([]);
  const [systemSettings, setSystemSettings] = useState<SystemSettingsDoc>(DEFAULT_SYSTEM_SETTINGS);
  const [planPricing, setPlanPricing] = useState<PlanPricingConfigDoc>(DEFAULT_PLAN_PRICING);
  const [tierDefinitions, setTierDefinitions] = useState<SubscriptionTierDefinition[]>(DEFAULT_TIER_DEFINITIONS);
  const [promoOffers, setPromoOffers] = useState<PromoOfferConfig[]>(DEFAULT_PROMO_OFFERS);
  const [contentAccessMap, setContentAccessMap] = useState<Record<string, PlanTier>>({});
  const [entitlement, setEntitlement] = useState<UserEntitlementSnapshot | null>(null);
  const [upgradePrompt, setUpgradePrompt] = useState<UpgradePromptContextState | null>(null);
  const [deviceId] = useState<string>(() => {
    try {
      const existing = window.localStorage.getItem('anivora_device_id');
      if (existing) return existing;
      const created = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem('anivora_device_id', created);
      return created;
    } catch {
      return `web-${Date.now().toString(36)}`;
    }
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');
  const [pendingActionCode, setPendingActionCode] = useState<PendingActionCode | null>(null);
  const [masterSession, setMasterSession] = useState<MasterSessionState | null>(() => {
    try {
      const raw = window.localStorage.getItem(MASTER_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as MasterSessionState;
      if (!parsed?.token || !isPrimaryAdminEmail(parsed.email)) return null;
      return parsed;
    } catch {
      return null;
    }
  });
  const masterSessionRef = useRef<MasterSessionState | null>(masterSession);
  masterSessionRef.current = masterSession;
  const reconcilingRef = useRef<boolean>(false);
  const authEpochRef = useRef<number>(0);
  const currentUidRef = useRef<string | null>(null);

  const isEmailVerified = Boolean(
    masterSession ||
      (firebaseUser &&
        (firebaseUser.emailVerified || isPrimaryAdminEmail(firebaseUser.email)))
  );
  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );

  // Subscribe to public platform configuration flags, configurable plan pricing, and content access overrides
  useEffect(() => {
    const unsubPlatform = onSnapshot(
      doc(db, 'systemConfig', 'platform'),
      (snap) => {
        if (snap.exists()) {
          setSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...(snap.data() as SystemSettingsDoc) });
        } else {
          setSystemSettings(DEFAULT_SYSTEM_SETTINGS);
        }
      },
      () => {
        setSystemSettings(DEFAULT_SYSTEM_SETTINGS);
      }
    );
    const unsubPlans = onSnapshot(
      doc(db, 'systemConfig', 'plans'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PlanPricingConfigDoc;
          setPlanPricing({ ...DEFAULT_PLAN_PRICING, ...data });
          if (data.tiersJson) {
            try {
              const parsed = JSON.parse(data.tiersJson) as SubscriptionTierDefinition[];
              if (Array.isArray(parsed) && parsed.length === 4) setTierDefinitions(parsed);
            } catch {
              // ignore malformed cached JSON
            }
          }
          if (data.promosJson) {
            try {
              const parsed = JSON.parse(data.promosJson) as PromoOfferConfig[];
              if (Array.isArray(parsed)) setPromoOffers(parsed);
            } catch {
              // ignore
            }
          }
        } else {
          setPlanPricing(DEFAULT_PLAN_PRICING);
        }
      },
      () => {
        setPlanPricing(DEFAULT_PLAN_PRICING);
      }
    );
    const unsubAccess = onSnapshot(
      doc(db, 'systemConfig', 'contentAccess'),
      (snap) => {
        if (snap.exists()) {
          const raw = (snap.data() as { overridesJson?: string }).overridesJson;
          if (raw) {
            try {
              setContentAccessMap(JSON.parse(raw) as Record<string, PlanTier>);
            } catch {
              setContentAccessMap({});
            }
          }
        }
      },
      () => {}
    );

    fetch('/api/entitlements/tiers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tiers?: SubscriptionTierDefinition[]; promos?: PromoOfferConfig[]; contentAccessOverrides?: Record<string, PlanTier> } | null) => {
        if (!data) return;
        if (Array.isArray(data.tiers) && data.tiers.length === 4) setTierDefinitions(data.tiers);
        if (Array.isArray(data.promos)) setPromoOffers(data.promos);
        if (data.contentAccessOverrides) setContentAccessMap(data.contentAccessOverrides);
      })
      .catch(() => {});

    return () => {
      unsubPlatform();
      unsubPlans();
      unsubAccess();
    };
  }, []);

  const bootstrapVerifiedUser = useCallback(async (user: User, epoch: number) => {
    // Primary admins may bootstrap without waiting on email verification.
    if (!user.emailVerified && !isPrimaryAdminEmail(user.email)) return;

    let pendingReg: { username?: string; displayName?: string } | null = null;
    try {
      const raw = window.localStorage.getItem(`anivora_pending_reg_${user.uid}`);
      if (raw) pendingReg = JSON.parse(raw) as { username?: string; displayName?: string };
    } catch {
      pendingReg = null;
    }

    const pubRef = doc(db, 'users', user.uid);
    const primaryAdmin = isPrimaryAdminEmail(user.email);

    try {
      const pubSnap = await getDoc(pubRef);
      if (authEpochRef.current !== epoch) return;

      if (!pubSnap.exists()) {
        const seedUsername =
          pendingReg?.username || user.displayName || user.email?.split('@')[0] || 'viewer';
        let cleanHandle = normalizeHandleCandidate(seedUsername);
        let displayUsername = (pendingReg?.username || user.displayName || cleanHandle).trim();
        if (displayUsername.length < 2) displayUsername = cleanHandle;
        displayUsername = displayUsername.slice(0, 36);

        const cleanDisplayName = (
          pendingReg?.displayName ||
          user.displayName ||
          displayUsername
        )
          .trim()
          .slice(0, 40);

        // Claim unique handle in /usernames/{handle}; append short UID suffix if already held by someone else
        try {
          const handleRef = doc(db, 'usernames', cleanHandle);
          const handleSnap = await getDoc(handleRef);
          if (handleSnap.exists() && handleSnap.data()?.uid !== user.uid) {
            cleanHandle = `${cleanHandle.slice(0, 17)}_${user.uid.slice(0, 5).toLowerCase()}`;
            displayUsername = cleanHandle;
          }
          await setDoc(doc(db, 'usernames', cleanHandle), {
            uid: user.uid,
            username: cleanHandle,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if handle conflict occurred concurrently
        }

        if (authEpochRef.current !== epoch) return;

        // Firestore create rules require role=USER + planTier=FREE; promote admins immediately after.
        await setDoc(pubRef, {
          uid: user.uid,
          username: displayUsername,
          usernameLower: cleanHandle,
          displayName: cleanDisplayName.length >= 2 ? cleanDisplayName : displayUsername,
          avatarUrl: ANIVORA_ASSETS.avatarRonin,
          bannerUrl: ANIVORA_ASSETS.profileBannerEclipse,
          bio: primaryAdmin ? 'ANIVORA platform administrator.' : 'Exploring stories across ANIVORA.',
          role: 'USER',
          planTier: 'FREE',
          xp: 0,
          level: 1,
          quizzesCompleted: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        try {
          window.localStorage.removeItem(`anivora_pending_reg_${user.uid}`);
        } catch {
          // ignore
        }

        if (authEpochRef.current !== epoch) return;
        if (primaryAdmin) {
          await updateDoc(pubRef, {
            role: 'SUPER_ADMIN',
            planTier: 'ULTIMATE',
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const existingData = pubSnap.data() as UserPublicDoc;
        if (
          primaryAdmin &&
          (existingData.role !== 'SUPER_ADMIN' || existingData.planTier !== 'ULTIMATE')
        ) {
          await updateDoc(pubRef, {
            role: 'SUPER_ADMIN',
            planTier: 'ULTIMATE',
            updatedAt: serverTimestamp(),
          });
        }
        // Backfill username reservation silently for existing members if missing
        if (!existingData.usernameLower) {
          const candidate = normalizeHandleCandidate(existingData.username || user.uid);
          try {
            const handleSnap = await getDoc(doc(db, 'usernames', candidate));
            if (!handleSnap.exists()) {
              await setDoc(doc(db, 'usernames', candidate), {
                uid: user.uid,
                username: candidate,
                createdAt: serverTimestamp(),
              });
            }
          } catch {
            // ignore
          }
        }
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
      } catch (structuredErr) {
        if (authEpochRef.current === epoch) {
          setAuthError(
            structuredErr instanceof Error
              ? 'Unable to synchronize user profile permissions.'
              : 'Unable to synchronize user profile.'
          );
        }
      }
    }

    if (authEpochRef.current !== epoch) return;

    const privRef = doc(db, 'users', user.uid, 'private', 'account');
    try {
      const privSnap = await getDoc(privRef);
      if (authEpochRef.current !== epoch) return;
      if (!privSnap.exists()) {
        await setDoc(privRef, {
          uid: user.uid,
          email: user.email || 'user@anivora.app',
          showActivityPublicly: true,
          allowWatchPartyInvites: true,
          activeProfileId: 'primary',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/private/account`);
      } catch {
        // Logged via handleFirestoreError
      }
    }

    if (authEpochRef.current !== epoch) return;

    const defaultProfileRef = doc(db, 'users', user.uid, 'profiles', 'primary');
    try {
      const profSnap = await getDoc(defaultProfileRef);
      if (authEpochRef.current !== epoch) return;
      if (!profSnap.exists()) {
        const rawProfName = (pendingReg?.displayName || user.displayName || 'Main Profile').trim();
        const profName = (rawProfName.length >= 1 ? rawProfName : 'Main Profile').slice(0, 28);
        await setDoc(defaultProfileRef, {
          uid: user.uid,
          name: profName,
          avatarUrl: ANIVORA_ASSETS.avatarRonin,
          isKids: false,
          pinProtected: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/profiles/primary`);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const epoch = ++authEpochRef.current;
      const nextUid = user?.uid ?? null;
      const uidChanged = currentUidRef.current !== nextUid;
      currentUidRef.current = nextUid;

      setFirebaseUser(user);
      setAuthError(null);

      const allowUnverifiedAdmin = Boolean(user && isPrimaryAdminEmail(user.email));
      const hasMasterSession = Boolean(masterSessionRef.current);

      // Always clear user-scoped state on logout OR direct account switch (User A -> User B).
      // Preserve synthetic master-session profile when Firebase has no user (password unlock path).
      if ((!user && !hasMasterSession) || (user && uidChanged) || (user && !user.emailVerified && !allowUnverifiedAdmin)) {
        setUserPublic(null);
        setUserPrivate(null);
        setProfiles([]);
        setActiveProfileId('primary');
        setLibrary([]);
        setCollections([]);
        setNotifications([]);
        setReleaseAlerts([]);
        reconcilingRef.current = false;
      }

      if (!user) {
        setAuthReady(true);
        return;
      }

      // Hold off Firestore bootstrap until email verification is complete (primary admins exempt)
      if (!user.emailVerified && !allowUnverifiedAdmin) {
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      try {
        await bootstrapVerifiedUser(user, epoch);
      } finally {
        if (authEpochRef.current === epoch) {
          setAuthReady(true);
        }
      }
    });
    return () => {
      authEpochRef.current += 1;
      unsub();
    };
  }, [bootstrapVerifiedUser]);

  // Real-time listeners gated on authenticated & verified user (primary admins exempt)
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      (!firebaseUser.emailVerified && !isPrimaryAdminEmail(firebaseUser.email))
    ) {
      return;
    }
    const uid = firebaseUser.uid;
    let active = true;

    const unsubPub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          setUserPublic(snap.data() as UserPublicDoc);
        } else {
          setUserPublic(null);
        }
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    const unsubPriv = onSnapshot(
      doc(db, 'users', uid, 'private', 'account'),
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as UserPrivateDoc;
          setUserPrivate(data);
          setActiveProfileId(data.activeProfileId || 'primary');
        } else {
          setUserPrivate(null);
          setActiveProfileId('primary');
        }
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.GET, `users/${uid}/private/account`);
      }
    );

    const unsubProfiles = onSnapshot(
      query(collection(db, 'users', uid, 'profiles'), where('uid', '==', uid)),
      (snap) => {
        if (!active) return;
        setProfiles(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubProfileDoc, 'id'>) })));
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, `users/${uid}/profiles`);
      }
    );

    const unsubLibrary = onSnapshot(
      query(collection(db, 'users', uid, 'library'), where('uid', '==', uid)),
      (snap) => {
        if (!active) return;
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryEntryDoc, 'id'>) }));
        items.sort((a, b) => timestampMillis(b.updatedAt) - timestampMillis(a.updatedAt));
        setLibrary(items);
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, `users/${uid}/library`);
      }
    );

    const unsubCollections = onSnapshot(
      query(collection(db, 'users', uid, 'collections'), where('uid', '==', uid)),
      (snap) => {
        if (!active) return;
        setCollections(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserCollectionDoc, 'id'>) })));
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, `users/${uid}/collections`);
      }
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'users', uid, 'notifications'), where('uid', '==', uid)),
      (snap) => {
        if (!active) return;
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
        items.sort((a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt));
        setNotifications(items);
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, `users/${uid}/notifications`);
      }
    );

    const unsubAlerts = onSnapshot(
      query(collection(db, 'users', uid, 'releaseAlerts'), where('uid', '==', uid)),
      (snap) => {
        if (!active) return;
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReleaseAlertDoc, 'id'>) }));
        items.sort((a, b) => timestampMillis(b.updatedAt) - timestampMillis(a.updatedAt));
        setReleaseAlerts(items);
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, `users/${uid}/releaseAlerts`);
      }
    );

    return () => {
      active = false;
      unsubPub();
      unsubPriv();
      unsubProfiles();
      unsubLibrary();
      unsubCollections();
      unsubNotifs();
      unsubAlerts();
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.emailVerified]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0] || null,
    [profiles, activeProfileId]
  );

  const kidsMode = Boolean(activeProfile?.isKids) || systemSettings.kidsFilterStrict;

  const isPrimaryAdmin = useMemo(() => {
    if (masterSession && isPrimaryAdminEmail(masterSession.email)) return true;
    return Boolean(firebaseUser && isPrimaryAdminEmail(firebaseUser.email));
  }, [firebaseUser, masterSession]);

  const isAdmin = useMemo(() => {
    if (isPrimaryAdmin) return true;
    if (!firebaseUser) return false;
    if (!firebaseUser.emailVerified) return false;
    if (!userPublic || userPublic.uid !== firebaseUser.uid) return false;
    return (
      userPublic.role === 'ADMIN' ||
      userPublic.role === 'SUPER_ADMIN' ||
      userPublic.role === 'MODERATOR'
    );
  }, [firebaseUser, isPrimaryAdmin, userPublic]);

  // Synthetic profile for master-session admins (Firebase password auth disabled on AI Studio).
  useEffect(() => {
    if (!masterSession) return;
    const owner = getMasterOwnerPublicProfile(masterSession.email);
    const username = owner?.username || masterSession.email.split('@')[0] || 'owner';
    const displayName = masterSession.displayName || owner?.displayName || 'ANIVORA Owner';
    setUserPublic({
      uid: masterSession.uid,
      username,
      usernameLower: username.toLowerCase(),
      displayName,
      avatarUrl: ANIVORA_ASSETS.avatarRonin,
      bannerUrl: ANIVORA_ASSETS.profileBannerEclipse,
      bio: 'ANIVORA platform administrator.',
      role: 'SUPER_ADMIN',
      planTier: 'ULTIMATE',
      accountStatus: 'ACTIVE',
      xp: 99999,
      level: 99,
      quizzesCompleted: 0,
    });
    setUserPrivate({
      uid: masterSession.uid,
      email: masterSession.email,
      showActivityPublicly: false,
      allowWatchPartyInvites: true,
      activeProfileId: 'primary',
    });
    setProfiles([
      {
        id: 'primary',
        uid: masterSession.uid,
        name: displayName,
        avatarUrl: ANIVORA_ASSETS.avatarRonin,
        isKids: false,
        pinProtected: false,
      },
    ]);
    setActiveProfileId('primary');
    setAuthReady(true);
  }, [masterSession]);

  const matchedUserPublic =
    firebaseUser && userPublic && userPublic.uid === firebaseUser.uid ? userPublic : null;
  const isSuspended = matchedUserPublic?.accountStatus === 'SUSPENDED' && !isPrimaryAdmin;
  const isRestricted = matchedUserPublic?.accountStatus === 'RESTRICTED' && !isPrimaryAdmin;

  const openAuthModal = useCallback(
    (mode?: AuthModalMode) => {
      setAuthError(null);
      if (mode) {
        setAuthModalMode(mode);
      } else if (masterSession) {
        setAuthModalMode('session');
      } else if (firebaseUser) {
        setAuthModalMode(firebaseUser.emailVerified ? 'session' : 'verify');
      } else {
        setAuthModalMode('signin');
      }
      setAuthModalOpen(true);
    },
    [firebaseUser, masterSession]
  );

  const closeAuthModal = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(false);
  }, []);

  const clearAuthError = () => setAuthError(null);

  const checkUsernameAvailability: AuthContextValue['checkUsernameAvailability'] = async (
    username
  ) => {
    const trimmed = username.trim();
    const normalized = trimmed.toLowerCase();
    const fmtErr = validateUsernameFormat(trimmed);
    if (fmtErr) {
      return { available: false, normalized, reason: fmtErr };
    }
    try {
      const res = await fetch(`/api/auth/check-username/${encodeURIComponent(normalized)}`);
      if (res.ok) {
        const json = (await res.json()) as {
          available: boolean;
          normalized: string;
          ownerUid?: string | null;
          reason?: string;
        };
        if (!json.available && firebaseUser && json.ownerUid === firebaseUser.uid) {
          return { available: true, normalized };
        }
        return {
          available: json.available,
          normalized: json.normalized,
          reason: json.reason,
        };
      }
    } catch {
      // Fallback directly to Firestore getDoc
    }
    try {
      const snap = await getDoc(doc(db, 'usernames', normalized));
      if (!snap.exists()) return { available: true, normalized };
      if (firebaseUser && snap.data()?.uid === firebaseUser.uid) {
        return { available: true, normalized };
      }
      return { available: false, normalized, reason: 'This username is already taken.' };
    } catch {
      return { available: true, normalized };
    }
  };

  const signIn = async (forceSelectAccount = false): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      googleProvider.setCustomParameters(
        forceSelectAccount ? { prompt: 'select_account' } : {}
      );
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
      return true;
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.'
        );
        setAuthModalOpen(true);
        return false;
      }
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/user-cancelled' ||
        message.includes('cancel')
      ) {
        setAuthError('Sign-in was cancelled before completing.');
        return false;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not authorized for Firebase Google Sign-In. Check Firebase Authentication authorized domains.'
        );
        setAuthModalOpen(true);
        return false;
      }
      console.error('Google Sign-In failed:', error);
      setAuthError(
        error instanceof Error ? error.message : 'Unable to complete Google sign-in right now.'
      );
      setAuthModalOpen(true);
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const completeMasterLogin = async (
    cleanEmail: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch('/api/auth/master-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password }),
    });
    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      token?: string;
      user?: {
        uid: string;
        email: string;
        displayName?: string;
      };
      error?: string;
    } | null;
    if (!res.ok || !json?.ok || !json.token || !json.user) {
      return { ok: false, error: json?.error || 'Invalid email or password.' };
    }
    const owner = getMasterOwnerPublicProfile(json.user.email);
    const session: MasterSessionState = {
      token: json.token,
      uid: json.user.uid,
      email: json.user.email,
      displayName: json.user.displayName || owner?.displayName || 'ANIVORA Owner',
      role: 'SUPER_ADMIN',
      planTier: 'ULTIMATE',
    };
    try {
      window.localStorage.setItem(MASTER_SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
    setMasterSession(session);
    setAuthModalOpen(false);
    return { ok: true };
  };

  const signInWithEmail: AuthContextValue['signInWithEmail'] = async ({ email, password }) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    if (!validateEmailAddress(cleanEmail)) {
      const msg = 'Please enter a valid email address.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }
    if (!cleanPassword) {
      const msg = 'Please enter your password.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      // Owner accounts: password-only master unlock — never touch Firebase Auth.
      if (isMasterOwnerEmail(cleanEmail)) {
        const master = await completeMasterLogin(cleanEmail, cleanPassword);
        if (!master.ok) {
          const msg = master.error || 'Invalid email or password.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }
        return { ok: true, needsVerification: false };
      }

      const guard = await runServerAuthGuard('login', cleanEmail);
      if (!guard.ok) {
        const msg = guard.error || 'Too many login attempts. Please try again later.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
        if (!cred.user.emailVerified && !isPrimaryAdminEmail(cred.user.email)) {
          setAuthModalMode('verify');
          return { ok: true, needsVerification: true };
        }
        setAuthModalOpen(false);
        return { ok: true, needsVerification: false };
      } catch (firebaseError) {
        const code = (firebaseError as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed' || code === 'auth/password-login-disabled') {
          const msg =
            'Email/password accounts are unavailable on this deployment. Use the owner admin email to sign in.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }
        const msg = mapFirebaseAuthError(firebaseError, 'Unable to sign in right now.');
        setAuthError(msg);
        return { ok: false, error: msg };
      }
    } catch (error) {
      const msg = mapFirebaseAuthError(error, 'Unable to sign in right now.');
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const registerWithEmail: AuthContextValue['registerWithEmail'] = async ({
    email,
    username,
    displayName,
    password,
    confirmPassword,
    acceptedTerms,
  }) => {
    if (!systemSettings.registrationsEnabled) {
      const msg = 'New account registrations are currently paused by an administrator.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }

    const cleanEmail = email.trim();
    const cleanUsername = username.trim();
    const cleanDisplay = (displayName || cleanUsername).trim();

    if (!validateEmailAddress(cleanEmail)) {
      const msg = 'Please enter a valid email address.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }
    const usernameErr = validateUsernameFormat(cleanUsername);
    if (usernameErr) {
      setAuthError(usernameErr);
      return { ok: false, error: usernameErr };
    }
    if (cleanDisplay.length < 2 || cleanDisplay.length > 40) {
      const msg = 'Display name must be between 2 and 40 characters.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      setAuthError(pwErr);
      return { ok: false, error: pwErr };
    }
    if (password !== confirmPassword) {
      const msg = 'Passwords do not match.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }
    if (!acceptedTerms) {
      const msg = 'You must accept the ANIVORA Terms and Conditions to register.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const guard = await runServerAuthGuard('register', cleanEmail);
      if (!guard.ok) {
        const msg = guard.error || 'Too many registration attempts. Please try again shortly.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      const handleCheck = await checkUsernameAvailability(cleanUsername);
      if (!handleCheck.available) {
        const msg = handleCheck.reason || 'This username is already taken.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanDisplay });
      try {
        window.localStorage.setItem(
          `anivora_pending_reg_${cred.user.uid}`,
          JSON.stringify({ username: cleanUsername, displayName: cleanDisplay })
        );
      } catch {
        // ignore storage restrictions
      }
      await sendEmailVerification(cred.user, { url: window.location.origin });
      setAuthModalMode('verify');
      return { ok: true, needsVerification: true };
    } catch (error) {
      const msg = mapFirebaseAuthError(error, 'Unable to create your account right now.');
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const resendVerificationEmail = async (): Promise<{ ok: boolean; message: string }> => {
    const user = auth.currentUser;
    if (!user) {
      return { ok: false, message: 'No signed-in account found.' };
    }
    if (user.emailVerified) {
      return { ok: true, message: 'Your email address is already verified.' };
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      await sendEmailVerification(user, { url: window.location.origin });
      return {
        ok: true,
        message: `Verification email sent to ${user.email}. Check your inbox and spam folder.`,
      };
    } catch (error) {
      const msg = mapFirebaseAuthError(error, 'Unable to send verification email right now.');
      setAuthError(msg);
      return { ok: false, message: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const refreshVerificationStatus = async (): Promise<{ verified: boolean; message?: string }> => {
    const user = auth.currentUser;
    if (!user) return { verified: false, message: 'No active session found.' };

    setAuthLoading(true);
    setAuthError(null);
    try {
      await user.reload();
      const reloaded = auth.currentUser;
      if (!reloaded || !reloaded.emailVerified) {
        return {
          verified: false,
          message:
            'Your email is not verified yet. Open the verification link in your inbox, then click Continue again.',
        };
      }
      await reloaded.getIdToken(true);
      const epoch = ++authEpochRef.current;
      setFirebaseUser(reloaded);
      await bootstrapVerifiedUser(reloaded, epoch);
      setAuthReady(true);
      setAuthModalMode('session');
      setAuthModalOpen(false);
      return { verified: true, message: 'Email verified and profile activated.' };
    } catch (error) {
      const msg = mapFirebaseAuthError(error, 'Unable to refresh verification status.');
      setAuthError(msg);
      return { verified: false, message: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const requestPasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; message: string }> => {
    const cleanEmail = email.trim();
    if (!validateEmailAddress(cleanEmail)) {
      const msg = 'Please enter a valid email address.';
      setAuthError(msg);
      return { ok: false, message: msg };
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const guard = await runServerAuthGuard('reset', cleanEmail);
      if (!guard.ok) {
        const msg = guard.error || 'Too many reset requests. Please try again later.';
        setAuthError(msg);
        return { ok: false, message: msg };
      }

      await sendPasswordResetEmail(auth, cleanEmail, { url: window.location.origin });
      return {
        ok: true,
        message: `If an account exists for ${cleanEmail}, a time-limited password reset link has been sent to that inbox.`,
      };
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/user-not-found') {
        return {
          ok: true,
          message: `If an account exists for ${cleanEmail}, a time-limited password reset link has been sent to that inbox.`,
        };
      }
      const msg = mapFirebaseAuthError(error, 'Unable to send password reset email.');
      setAuthError(msg);
      return { ok: false, message: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const verifyResetCode = async (
    oobCode: string
  ): Promise<{ ok: boolean; email?: string; error?: string }> => {
    try {
      const email = await verifyPasswordResetCode(auth, oobCode);
      return { ok: true, email };
    } catch (error) {
      return {
        ok: false,
        error: mapFirebaseAuthError(error, 'This password reset link is invalid or has expired.'),
      };
    }
  };

  const completePasswordReset = async (
    oobCode: string,
    newPassword: string
  ): Promise<{ ok: boolean; message: string }> => {
    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) {
      setAuthError(pwErr);
      return { ok: false, message: pwErr };
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
      setPendingActionCode(null);
      return {
        ok: true,
        message: 'Your password has been updated. You can now sign in with your new password.',
      };
    } catch (error) {
      const msg = mapFirebaseAuthError(error, 'Unable to reset password with this link.');
      setAuthError(msg);
      return { ok: false, message: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const applyVerificationCode = async (
    oobCode: string
  ): Promise<{ ok: boolean; message: string }> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await applyActionCode(auth, oobCode);
      setPendingActionCode(null);
      if (auth.currentUser) {
        await refreshVerificationStatus();
      }
      return {
        ok: true,
        message: 'Email address verified! Your ANIVORA account is ready.',
      };
    } catch (error) {
      const msg = mapFirebaseAuthError(error, 'Unable to verify email with this link.');
      setAuthError(msg);
      return { ok: false, message: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; message: string }> => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      return { ok: false, message: 'Sign in with your account before updating your password.' };
    }
    if (!user.providerData.some((p) => p.providerId === 'password')) {
      return {
        ok: false,
        message: 'This account uses Google Sign-In. Manage your password in Google Account settings.',
      };
    }
    if (!currentPassword) {
      return { ok: false, message: 'Enter your current password.' };
    }
    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) {
      return { ok: false, message: pwErr };
    }

    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      return { ok: true, message: 'Password updated successfully.' };
    } catch (error) {
      return {
        ok: false,
        message: mapFirebaseAuthError(error, 'Unable to update password right now.'),
      };
    }
  };

  const signOut = async () => {
    setAuthError(null);
    try {
      window.localStorage.removeItem(MASTER_SESSION_KEY);
    } catch {
      // ignore
    }
    setMasterSession(null);
    setUserPublic(null);
    setProfiles([]);
    setEntitlement(null);
    await firebaseSignOut(auth);
  };

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (masterSession?.token) return masterSession.token;
    const current = auth.currentUser;
    if (!current) return null;
    try {
      return await current.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, [masterSession]);

  const refreshEntitlement = useCallback(async () => {
    const token =
      masterSessionRef.current?.token ||
      (auth.currentUser
        ? await auth.currentUser
            .getIdToken()
            .catch(() => null)
        : null);
    if (!token) {
      if (!masterSessionRef.current) setEntitlement(null);
      return;
    }
    try {
      const res = await fetch('/api/entitlements/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const snapshot = (await res.json()) as UserEntitlementSnapshot;
        setEntitlement(snapshot);
      }
    } catch {
      // Non-fatal fallback
    }
  }, []);

  const removeRegisteredDevice = useCallback(async (targetDeviceId: string) => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch(`/api/devices/${encodeURIComponent(targetDeviceId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await refreshEntitlement();
    }
  }, [getIdToken, refreshEntitlement]);

  useEffect(() => {
    const hasMaster = Boolean(masterSession);
    const adminBypass = Boolean(firebaseUser && isPrimaryAdminEmail(firebaseUser.email));
    const firebaseOk = Boolean(
      firebaseUser && (firebaseUser.emailVerified || adminBypass)
    );
    if (!authReady || (!hasMaster && !firebaseOk)) {
      if (!hasMaster) setEntitlement(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const token = await getIdToken();
      if (!token || cancelled) return;
      try {
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Browser';
        const label = ua.includes('Mobile') ? 'Mobile Web' : 'Desktop Web';
        await fetch('/api/devices/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            deviceId,
            deviceName: label,
            platform: 'Web',
          }),
        });
      } catch {
        // Ignore device cap rejection on silent auto-register; enforced in billing UI & streams
      }
      if (!cancelled) await refreshEntitlement();
    })();
    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    masterSession?.uid,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    firebaseUser?.email,
    userPublic?.planTier,
    deviceId,
    getIdToken,
    refreshEntitlement,
  ]);

  const effectiveTier: PlanTier = useMemo(() => {
    if (isPrimaryAdmin) return 'ULTIMATE';
    if (entitlement) return normalizePlanTier(entitlement.effectiveTier);
    return normalizePlanTier(userPublic?.planTier);
  }, [isPrimaryAdmin, entitlement, userPublic?.planTier]);

  const activeLimits = useMemo(() => {
    if (isPrimaryAdmin) return UNLIMITED_ADMIN_LIMITS;
    if (entitlement?.limits) return entitlement.limits;
    return getTierDefinition(effectiveTier, tierDefinitions).limits;
  }, [isPrimaryAdmin, entitlement, effectiveTier, tierDefinitions]);

  const openUpgradeModal = useCallback((ctx: UpgradePromptContextState) => {
    setUpgradePrompt(ctx);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setUpgradePrompt(null);
  }, []);

  const awardXp: AuthContextValue['awardXp'] = async (
    points,
    reasonTitle,
    reasonBody,
    options
  ) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !userPublic) return;
    const uid = firebaseUser.uid;
    const safePoints = Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0;
    const nextXp = Math.min(10000000, Math.max(0, (userPublic.xp || 0) + safePoints));
    const nextLevel = Math.max(1, Math.floor(nextXp / 250) + 1);
    const leveledUp = nextLevel > (userPublic.level || 1);
    const nextQuizzesCompleted = options?.incrementQuiz
      ? Math.min(100000, (userPublic.quizzesCompleted || 0) + 1)
      : undefined;

    try {
      await updateDoc(doc(db, 'users', uid), {
        xp: nextXp,
        level: nextLevel,
        ...(nextQuizzesCompleted !== undefined ? { quizzesCompleted: nextQuizzesCompleted } : {}),
        updatedAt: serverTimestamp(),
      });
      if (leveledUp || reasonTitle) {
        const notifId = `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'users', uid, 'notifications', notifId), {
          uid,
          title: leveledUp ? `Level ${nextLevel} Reached` : reasonTitle || 'Milestone Recorded',
          body: leveledUp
            ? `You reached Level ${nextLevel} with ${nextXp} XP.`
            : reasonBody || `Earned +${safePoints} XP.`,
          kind: 'MILESTONE',
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const upsertLibraryItem: AuthContextValue['upsertLibraryItem'] = async (media, patch) => {
    // Owner unlock sessions keep a local library (no Firestore Auth user).
    if (masterSession && !firebaseUser) {
      const mediaKey = `${media.type}_${media.id}`;
      setLibrary((prev) => {
        const existing = prev.find((item) => item.id === mediaKey);
        if (!existing) {
          const defaultStatus: LibraryStatus =
            patch.status || (media.type === 'ANIME' ? 'PLAN_TO_WATCH' : 'PLAN_TO_READ');
          return [
            {
              id: mediaKey,
              uid: masterSession.uid,
              mediaType: media.type,
              mediaId: media.id,
              title: media.title.slice(0, 195),
              coverImage: (media.coverImage || '').slice(0, 490),
              status: defaultStatus,
              isFavorite: patch.isFavorite ?? false,
              progress: patch.progress ?? 0,
              totalCount: (media.type === 'ANIME' ? media.episodes : media.chapters) || 0,
              lastPositionSec: patch.lastPositionSec ?? 0,
              lastPage: patch.lastPage ?? 1,
              rating: patch.rating ?? 0,
              genres: media.genres.slice(0, 10),
            },
            ...prev,
          ];
        }
        return prev.map((item) =>
          item.id === mediaKey
            ? {
                ...item,
                ...(patch.status !== undefined ? { status: patch.status } : {}),
                ...(patch.isFavorite !== undefined ? { isFavorite: patch.isFavorite } : {}),
                ...(patch.progress !== undefined ? { progress: patch.progress } : {}),
                ...(patch.lastPositionSec !== undefined
                  ? { lastPositionSec: patch.lastPositionSec }
                  : {}),
                ...(patch.lastPage !== undefined ? { lastPage: patch.lastPage } : {}),
                ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
              }
            : item
        );
      });
      return;
    }

    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    const mediaKey = `${media.type}_${media.id}`;
    const docRef = doc(db, 'users', uid, 'library', mediaKey);

    try {
      let existing = library.find((item) => item.id === mediaKey);
      if (!existing) {
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          existing = { id: snap.id, ...(snap.data() as Omit<LibraryEntryDoc, 'id'>) };
        }
      }

      if (!existing) {
        if (activeLimits.watchlistLimit > 0 && library.length >= activeLimits.watchlistLimit) {
          const msg = `Free plan watchlists are capped at ${activeLimits.watchlistLimit} titles. Upgrade to Basic or higher for an unlimited watchlist.`;
          openUpgradeModal({
            title: 'Watchlist Limit Reached',
            message: msg,
            currentTier: effectiveTier,
            requiredTier: 'BASIC',
            reasonCode: 'WATCHLIST_LIMIT_REACHED',
          });
          throw new Error(msg);
        }
        const defaultStatus: LibraryStatus =
          patch.status || (media.type === 'ANIME' ? 'PLAN_TO_WATCH' : 'PLAN_TO_READ');
        await setDoc(docRef, {
          uid,
          mediaType: media.type,
          mediaId: media.id,
          title: media.title.slice(0, 195),
          coverImage: (media.coverImage || '').slice(0, 490),
          status: defaultStatus,
          isFavorite: patch.isFavorite ?? false,
          progress: patch.progress ?? 0,
          totalCount: (media.type === 'ANIME' ? media.episodes : media.chapters) || 0,
          lastPositionSec: patch.lastPositionSec ?? 0,
          lastPage: patch.lastPage ?? 1,
          rating: patch.rating ?? 0,
          genres: media.genres.slice(0, 10),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await awardXp(25, 'Library Updated', `Added ${media.title.slice(0, 50)} to your library.`);
      } else {
        await updateDoc(docRef, {
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.isFavorite !== undefined ? { isFavorite: patch.isFavorite } : {}),
          ...(patch.progress !== undefined ? { progress: patch.progress } : {}),
          ...(patch.lastPositionSec !== undefined ? { lastPositionSec: patch.lastPositionSec } : {}),
          ...(patch.lastPage !== undefined ? { lastPage: patch.lastPage } : {}),
          ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
          updatedAt: serverTimestamp(),
        });
        if (patch.progress !== undefined && patch.progress > existing.progress) {
          await awardXp(15);
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('capped at')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/library/${mediaKey}`);
    }
  };

  const removeLibraryItem = async (mediaKey: string) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    try {
      await deleteDoc(doc(db, 'users', firebaseUser.uid, 'library', mediaKey));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${firebaseUser.uid}/library/${mediaKey}`);
    }
  };

  const createCollection = async (name: string, description: string, isPublic: boolean) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    if (collections.length >= activeLimits.maxCustomCollections) {
      const msg = `Your ${effectiveTier} plan allows up to ${activeLimits.maxCustomCollections} custom collection(s). Upgrade for more collections.`;
      openUpgradeModal({
        title: 'Collection Allowance Reached',
        message: msg,
        currentTier: effectiveTier,
        requiredTier: effectiveTier === 'FREE' ? 'BASIC' : 'PREMIUM',
        reasonCode: 'COLLECTION_LIMIT_REACHED',
      });
      throw new Error(msg);
    }
    const uid = firebaseUser.uid;
    const colId = `col-${Date.now()}`;
    try {
      await setDoc(doc(db, 'users', uid, 'collections', colId), {
        uid,
        name: name.trim().slice(0, 58),
        description: description.trim().slice(0, 235),
        itemKeys: [],
        isPublic,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}/collections/${colId}`);
    }
  };

  const toggleCollectionItem = async (collectionId: string, mediaKey: string) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    const col = collections.find((c) => c.id === collectionId);
    if (!col) return;
    const exists = col.itemKeys.includes(mediaKey);
    const nextKeys = exists
      ? col.itemKeys.filter((k) => k !== mediaKey)
      : [...col.itemKeys, mediaKey].slice(0, 50);
    try {
      await updateDoc(doc(db, 'users', uid, 'collections', collectionId), {
        itemKeys: nextKeys,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/collections/${collectionId}`);
    }
  };

  const updatePublicProfile: AuthContextValue['updatePublicProfile'] = async (patch) => {
    const cleanDisplay =
      patch.displayName !== undefined ? patch.displayName.trim().slice(0, 40) : undefined;
    if (cleanDisplay !== undefined && cleanDisplay.length < 2) {
      throw new Error('Display name must be at least 2 characters.');
    }

    const cleanAvatar =
      patch.avatarUrl !== undefined
        ? patch.avatarUrl.startsWith('data:image/')
          ? patch.avatarUrl.slice(0, 44900)
          : patch.avatarUrl.trim().slice(0, 490)
        : undefined;

    // Owner unlock sessions keep a local synthetic profile (no Firebase Auth user).
    if (masterSession && !firebaseUser) {
      let nextUsername: string | undefined;
      let nextUsernameLower: string | undefined;
      if (patch.username !== undefined) {
        const candidate = patch.username.trim();
        const fmtErr = validateUsernameFormat(candidate);
        if (fmtErr) throw new Error(fmtErr);
        nextUsername = candidate.slice(0, 38);
        nextUsernameLower = candidate.toLowerCase();
      }
      setUserPublic((prev) =>
        prev
          ? {
              ...prev,
              ...(nextUsername !== undefined
                ? { username: nextUsername, usernameLower: nextUsernameLower! }
                : {}),
              ...(cleanDisplay !== undefined ? { displayName: cleanDisplay } : {}),
              ...(patch.bio !== undefined ? { bio: patch.bio.trim().slice(0, 290) } : {}),
              ...(cleanAvatar !== undefined ? { avatarUrl: cleanAvatar } : {}),
              ...(patch.bannerUrl !== undefined
                ? { bannerUrl: patch.bannerUrl.trim().slice(0, 490) }
                : {}),
            }
          : prev
      );
      if (cleanDisplay) {
        setProfiles((prev) =>
          prev.map((p) => (p.id === 'primary' ? { ...p, name: cleanDisplay } : p))
        );
      }
      if (cleanAvatar) {
        setProfiles((prev) =>
          prev.map((p) => (p.id === activeProfileId ? { ...p, avatarUrl: cleanAvatar } : p))
        );
      }
      return;
    }

    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;

    let nextUsername: string | undefined;
    let nextUsernameLower: string | undefined;

    if (patch.username !== undefined) {
      const candidate = patch.username.trim();
      const fmtErr = validateUsernameFormat(candidate);
      if (fmtErr) {
        throw new Error(fmtErr);
      }
      const lower = candidate.toLowerCase();
      const currentLower = userPublic?.usernameLower || userPublic?.username.toLowerCase();

      if (lower !== currentLower) {
        const check = await checkUsernameAvailability(candidate);
        if (!check.available) {
          throw new Error(check.reason || 'This username is already taken.');
        }
        await setDoc(doc(db, 'usernames', lower), {
          uid,
          username: candidate,
          createdAt: serverTimestamp(),
        });
        if (currentLower && /^[a-z0-9_]{3,24}$/.test(currentLower)) {
          try {
            const oldSnap = await getDoc(doc(db, 'usernames', currentLower));
            if (oldSnap.exists() && oldSnap.data()?.uid === uid) {
              await deleteDoc(doc(db, 'usernames', currentLower));
            }
          } catch {
            // ignore non-critical release failure
          }
        }
      }
      nextUsername = candidate.slice(0, 38);
      nextUsernameLower = lower;
    }

    try {
      await updateDoc(doc(db, 'users', uid), {
        ...(nextUsername !== undefined ? { username: nextUsername, usernameLower: nextUsernameLower } : {}),
        ...(cleanDisplay !== undefined ? { displayName: cleanDisplay } : {}),
        ...(patch.bio !== undefined ? { bio: patch.bio.trim().slice(0, 290) } : {}),
        ...(cleanAvatar !== undefined ? { avatarUrl: cleanAvatar } : {}),
        ...(patch.bannerUrl !== undefined ? { bannerUrl: patch.bannerUrl.trim().slice(0, 490) } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const updatePrivacySettings: AuthContextValue['updatePrivacySettings'] = async (patch) => {
    if (masterSession && !firebaseUser) {
      setUserPrivate((prev) =>
        prev
          ? { ...prev, ...patch }
          : {
              uid: masterSession.uid,
              email: masterSession.email,
              showActivityPublicly: patch.showActivityPublicly ?? false,
              allowWatchPartyInvites: patch.allowWatchPartyInvites ?? true,
              activeProfileId: 'primary',
            }
      );
      return;
    }
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    try {
      await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/account`);
    }
  };

  const createSubProfile: AuthContextValue['createSubProfile'] = async (input) => {
    if (profiles.length >= activeLimits.maxSubProfiles) {
      const msg = `Your ${effectiveTier} plan allows up to ${activeLimits.maxSubProfiles} household sub-profile(s). Upgrade to unlock more profiles.`;
      openUpgradeModal({
        title: 'Sub-Profile Limit Reached',
        message: msg,
        currentTier: effectiveTier,
        requiredTier: effectiveTier === 'FREE' ? 'BASIC' : 'PREMIUM',
        reasonCode: 'PROFILE_LIMIT_REACHED',
      });
      throw new Error(msg);
    }
    const cleanName = input.name.trim().slice(0, 30);
    if (!cleanName) return;

    if (masterSession && !firebaseUser) {
      const profileId = `prof-${Date.now()}`;
      const hasPin = Boolean(input.pin && input.pin.trim().length >= 4);
      setProfiles((prev) => [
        ...prev,
        {
          id: profileId,
          uid: masterSession.uid,
          name: cleanName,
          avatarUrl:
            input.avatarUrl ||
            (input.isKids ? ANIVORA_ASSETS.avatarMage : ANIVORA_ASSETS.avatarRonin),
          isKids: input.isKids,
          pinProtected: hasPin,
        },
      ]);
      return;
    }

    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    const profileId = `prof-${Date.now()}`;
    const hasPin = Boolean(input.pin && input.pin.trim().length >= 4);
    const pinHash = hasPin ? await sha256Hex(`${uid}:${input.pin!.trim()}`) : undefined;
    try {
      await setDoc(doc(db, 'users', uid, 'profiles', profileId), {
        uid,
        name: cleanName,
        avatarUrl: input.avatarUrl || (input.isKids ? ANIVORA_ASSETS.avatarMage : ANIVORA_ASSETS.avatarRonin),
        isKids: input.isKids,
        pinProtected: hasPin,
        ...(pinHash ? { pinHash } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}/profiles/${profileId}`);
    }
  };

  const switchSubProfile = async (profileId: string, pinAttempt?: string): Promise<boolean> => {
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return false;
    if (target.pinProtected && target.pinHash) {
      if (!pinAttempt) return false;
      const attemptHash = await sha256Hex(`${firebaseUser.uid}:${pinAttempt.trim()}`);
      if (attemptHash !== target.pinHash) return false;
    }
    setActiveProfileId(profileId);
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid, 'private', 'account'), {
        activeProfileId: profileId,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${firebaseUser.uid}/private/account`);
    }
    return true;
  };

  const markNotificationRead = async (notifId: string) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid, 'notifications', notifId), {
        read: true,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${firebaseUser.uid}/notifications/${notifId}`);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const unread = notifications.filter((n) => !n.read);
    if (!unread.length) return;
    const uid = firebaseUser.uid;
    try {
      await Promise.all(
        unread.map((n) =>
          updateDoc(doc(db, 'users', uid, 'notifications', n.id), {
            read: true,
          })
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications`);
    }
  };

  const toggleReleaseAlert: AuthContextValue['toggleReleaseAlert'] = async (media, options) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    const mediaKey = `${media.type}_${media.id}`;
    const alertRef = doc(db, 'users', uid, 'releaseAlerts', mediaKey);

    try {
      let existing = releaseAlerts.find((a) => a.mediaKey === mediaKey || a.id === mediaKey);
      if (!existing) {
        const snap = await getDoc(alertRef);
        if (snap.exists()) {
          existing = { id: snap.id, ...(snap.data() as Omit<ReleaseAlertDoc, 'id'>) };
        }
      }

      if (!existing) {
        await setDoc(alertRef, {
          uid,
          mediaKey,
          mediaType: media.type,
          mediaId: media.id,
          title: media.title.slice(0, 195),
          coverImage: (media.coverImage || '').slice(0, 490),
          enabled: options?.enabled ?? true,
          notifyAheadMinutes: options?.notifyAheadMinutes ?? 30,
          lastNotifiedEpisode: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const nextEnabled = options?.enabled !== undefined ? options.enabled : !existing.enabled;
        await updateDoc(alertRef, {
          enabled: nextEnabled,
          ...(options?.notifyAheadMinutes !== undefined
            ? { notifyAheadMinutes: options.notifyAheadMinutes }
            : {}),
          title: media.title.slice(0, 195),
          coverImage: (media.coverImage || existing.coverImage || '').slice(0, 490),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/releaseAlerts/${mediaKey}`);
    }
  };

  const updateReleaseAlertLeadTime = async (
    mediaKey: string,
    notifyAheadMinutes: 0 | 30 | 60
  ) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    try {
      await updateDoc(doc(db, 'users', uid, 'releaseAlerts', mediaKey), {
        notifyAheadMinutes,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/releaseAlerts/${mediaKey}`);
    }
  };

  const reconcileReleaseAlerts = useCallback(
    async (scheduleItems: AiringScheduleItem[]) => {
      if (!firebaseUser || !firebaseUser.emailVerified || !authReady || reconcilingRef.current) return;
      const enabledAlerts = releaseAlerts.filter((a) => a.enabled);
      if (!enabledAlerts.length || !scheduleItems.length) return;

      reconcilingRef.current = true;
      const uid = firebaseUser.uid;
      const nowSec = Math.floor(Date.now() / 1000);

      try {
        for (const alert of enabledAlerts) {
          const matchingSlots = scheduleItems
            .filter((slot) => slot.media.type === alert.mediaType && slot.media.id === alert.mediaId)
            .sort((a, b) => a.episode - b.episode);

          const dueSlot = matchingSlots.find((slot) => {
            const leadSec = (alert.notifyAheadMinutes || 0) * 60;
            const triggerAt = slot.airingAt - leadSec;
            const lastEp = alert.lastNotifiedEpisode || 0;
            return nowSec >= triggerAt && slot.episode > lastEp;
          });

          if (!dueSlot) continue;

          const notifId = `rel-${alert.mediaKey}-ep-${dueSlot.episode}`;
          const alreadyExists = notifications.some((n) => n.id === notifId);
          if (!alreadyExists) {
            const airedAlready = nowSec >= dueSlot.airingAt;
            const minsLeft = Math.max(1, Math.round((dueSlot.airingAt - nowSec) / 60));
            const title = airedAlready
              ? `${alert.title} · EP ${dueSlot.episode} Now Airing`
              : `${alert.title} · EP ${dueSlot.episode} Airing Soon`;
            const body = airedAlready
              ? `Episode ${dueSlot.episode} has released. Open ANIVORA to stream or update your progress.`
              : `Episode ${dueSlot.episode} airs in about ${minsLeft} min.`;

            await setDoc(doc(db, 'users', uid, 'notifications', notifId), {
              uid,
              title: title.slice(0, 98),
              body: body.slice(0, 275),
              kind: 'RELEASE',
              mediaType: alert.mediaType,
              mediaId: alert.mediaId,
              read: false,
              createdAt: serverTimestamp(),
            });
          }

          await updateDoc(doc(db, 'users', uid, 'releaseAlerts', alert.mediaKey), {
            lastNotifiedEpisode: dueSlot.episode,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/notifications`);
      } finally {
        reconcilingRef.current = false;
      }
    },
    [firebaseUser, authReady, releaseAlerts, notifications]
  );

  const submitSupportTicket: AuthContextValue['submitSupportTicket'] = async (input) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !userPublic) return;
    const ticketId = `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'supportTickets', ticketId), {
        userUid: firebaseUser.uid,
        username: userPublic.username.slice(0, 58),
        category: input.category,
        subject: input.subject.trim().slice(0, 138),
        message: input.message.trim().slice(0, 1480),
        status: 'OPEN',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `supportTickets/${ticketId}`);
    }
  };

  const exportAccountData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      publicProfile: userPublic,
      privateSettings: userPrivate,
      profiles: profiles.map(({ pinHash: _omit, ...rest }) => rest),
      library,
      collections,
      releaseAlerts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anivora-account-export-${userPublic?.uid || 'user'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteUserAccountData = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    try {
      for (const entry of library) {
        await deleteDoc(doc(db, 'users', uid, 'library', entry.id));
      }
      for (const col of collections) {
        await deleteDoc(doc(db, 'users', uid, 'collections', col.id));
      }
      for (const prof of profiles) {
        await deleteDoc(doc(db, 'users', uid, 'profiles', prof.id));
      }
      for (const notif of notifications) {
        await deleteDoc(doc(db, 'users', uid, 'notifications', notif.id));
      }
      for (const alert of releaseAlerts) {
        await deleteDoc(doc(db, 'users', uid, 'releaseAlerts', alert.id));
      }
      const handleLower = userPublic?.usernameLower || userPublic?.username.toLowerCase();
      if (handleLower && /^[a-z0-9_]{3,24}$/.test(handleLower)) {
        try {
          const handleSnap = await getDoc(doc(db, 'usernames', handleLower));
          if (handleSnap.exists() && handleSnap.data()?.uid === uid) {
            await deleteDoc(doc(db, 'usernames', handleLower));
          }
        } catch {
          // non-blocking
        }
      }
      await deleteDoc(doc(db, 'users', uid, 'private', 'account'));
      await deleteDoc(doc(db, 'users', uid));
      await firebaseSignOut(auth);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        isSignedIn: Boolean(firebaseUser || masterSession),
        isEmailVerified,
        hasPasswordProvider,
        authReady,
        userPublic,
        userPrivate,
        profiles,
        activeProfile,
        kidsMode,
        library,
        collections,
        notifications,
        releaseAlerts,
        isAdmin,
        isPrimaryAdmin,
        signedInEmail: firebaseUser?.email || masterSession?.email || null,
        isSuspended,
        isRestricted,
        systemSettings,
        planPricing,
        effectiveTier,
        entitlement,
        activeLimits,
        tierDefinitions,
        promoOffers,
        contentAccessMap,
        deviceId,
        upgradePrompt,
        openUpgradeModal,
        closeUpgradeModal,
        refreshEntitlement,
        removeRegisteredDevice,
        authLoading,
        authError,
        authModalOpen,
        authModalMode,
        pendingActionCode,
        setAuthModalMode,
        setPendingActionCode,
        openAuthModal,
        closeAuthModal,
        clearAuthError,
        signIn,
        signInWithEmail,
        registerWithEmail,
        checkUsernameAvailability,
        resendVerificationEmail,
        refreshVerificationStatus,
        requestPasswordReset,
        verifyResetCode,
        completePasswordReset,
        applyVerificationCode,
        changePassword,
        signOut,
        getIdToken,
        upsertLibraryItem,
        removeLibraryItem,
        createCollection,
        toggleCollectionItem,
        toggleReleaseAlert,
        updateReleaseAlertLeadTime,
        reconcileReleaseAlerts,
        updatePublicProfile,
        updatePrivacySettings,
        createSubProfile,
        switchSubProfile,
        awardXp,
        markNotificationRead,
        markAllNotificationsRead,
        submitSupportTicket,
        exportAccountData,
        deleteUserAccountData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
