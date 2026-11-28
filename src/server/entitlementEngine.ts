import fs from 'fs';
import path from 'path';
import {
  BillingInterval,
  cloneDefaultTiers,
  DEFAULT_PROMO_OFFERS,
  EntitlementUsageSnapshot,
  getTierDefinition,
  normalizePlanTier,
  OfflineDownloadRecord,
  PLAN_TIER_RANK,
  PlanTier,
  PromoOfferConfig,
  RegisteredDeviceRecord,
  resolveContentAccessTier,
  SubscriptionLifecycleStatus,
  SubscriptionTierDefinition,
  UNLIMITED_ADMIN_LIMITS,
  UserEntitlementSnapshot,
} from '../shared/entitlements.ts';
import { isPrimaryAdminEmail } from '../shared/admins.ts';
import type {
  BillingInvoiceDoc,
  PaymentTransactionDoc,
  SubscriptionRecordDoc,
} from '../types/anivora.ts';

interface AdminPlanOverrideRecord {
  uid: string;
  planTier: PlanTier;
  status: SubscriptionLifecycleStatus;
  expiresAt?: string;
  reason?: string;
  updatedByUid: string;
  updatedAt: string;
}

interface PersistedBillingState {
  tierDefinitions: SubscriptionTierDefinition[];
  promoOffers: PromoOfferConfig[];
  contentAccessOverrides: Record<string, PlanTier>;
  subscriptionsByUid: Record<string, SubscriptionRecordDoc>;
  transactions: Record<string, PaymentTransactionDoc>;
  invoices: Record<string, BillingInvoiceDoc>;
  adminOverridesByUid: Record<string, AdminPlanOverrideRecord>;
  devicesByUid: Record<string, RegisteredDeviceRecord[]>;
  downloadsByUid: Record<string, OfflineDownloadRecord[]>;
  aiUsageByDay: Record<string, Record<string, number>>;
}

interface ActiveStreamLease {
  sessionId: string;
  uid: string;
  deviceId: string;
  mediaId: number;
  lastHeartbeatAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'anivora-subscription-state.json');
const STREAM_LEASE_TTL_MS = 45_000;

let stateLoaded = false;
let state: PersistedBillingState = {
  tierDefinitions: cloneDefaultTiers(),
  promoOffers: [...DEFAULT_PROMO_OFFERS],
  contentAccessOverrides: {},
  subscriptionsByUid: {},
  transactions: {},
  invoices: {},
  adminOverridesByUid: {},
  devicesByUid: {},
  downloadsByUid: {},
  aiUsageByDay: {},
};

const activeStreamLeasesByUid = new Map<string, Map<string, ActiveStreamLease>>();
let lastPublicConfigSyncAt = 0;

function ensureLoaded(): PersistedBillingState {
  if (stateLoaded) return state;
  stateLoaded = true;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedBillingState>;
      state = {
        tierDefinitions:
          Array.isArray(parsed.tierDefinitions) && parsed.tierDefinitions.length === 4
            ? parsed.tierDefinitions
            : cloneDefaultTiers(),
        promoOffers: Array.isArray(parsed.promoOffers) ? parsed.promoOffers : [...DEFAULT_PROMO_OFFERS],
        contentAccessOverrides:
          parsed.contentAccessOverrides && typeof parsed.contentAccessOverrides === 'object'
            ? parsed.contentAccessOverrides
            : {},
        subscriptionsByUid:
          parsed.subscriptionsByUid && typeof parsed.subscriptionsByUid === 'object'
            ? parsed.subscriptionsByUid
            : {},
        transactions:
          parsed.transactions && typeof parsed.transactions === 'object' ? parsed.transactions : {},
        invoices: parsed.invoices && typeof parsed.invoices === 'object' ? parsed.invoices : {},
        adminOverridesByUid:
          parsed.adminOverridesByUid && typeof parsed.adminOverridesByUid === 'object'
            ? parsed.adminOverridesByUid
            : {},
        devicesByUid:
          parsed.devicesByUid && typeof parsed.devicesByUid === 'object' ? parsed.devicesByUid : {},
        downloadsByUid:
          parsed.downloadsByUid && typeof parsed.downloadsByUid === 'object' ? parsed.downloadsByUid : {},
        aiUsageByDay:
          parsed.aiUsageByDay && typeof parsed.aiUsageByDay === 'object' ? parsed.aiUsageByDay : {},
      };
    }
  } catch (err) {
    console.warn('Could not read persisted billing state, using defaults:', err);
  }
  return state;
}

export function persistBillingState(): void {
  ensureLoaded();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // Keep only last 7 days of AI daily usage counters to bound file size
    const dayKeys = Object.keys(state.aiUsageByDay).sort();
    while (dayKeys.length > 7) {
      const oldest = dayKeys.shift();
      if (oldest) delete state.aiUsageByDay[oldest];
    }
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_FILE);
  } catch (err) {
    console.warn('Unable to persist billing state:', err);
  }
}

export function getTierDefinitions(): SubscriptionTierDefinition[] {
  return ensureLoaded().tierDefinitions.map((t) => ({
    ...t,
    benefits: [...t.benefits],
    limits: { ...t.limits },
  }));
}

export function setTierDefinitions(next: SubscriptionTierDefinition[]): SubscriptionTierDefinition[] {
  ensureLoaded();
  const orderedIds: PlanTier[] = ['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE'];
  const sanitized = orderedIds.map((id) => {
    const incoming = next.find((t) => t.id === id);
    const fallback = getTierDefinition(id);
    if (!incoming) return fallback;
    return {
      ...fallback,
      ...incoming,
      id,
      monthlyUsd: Math.max(0, Number(incoming.monthlyUsd ?? fallback.monthlyUsd)),
      annualUsd: Math.max(0, Number(incoming.annualUsd ?? fallback.annualUsd)),
      benefits: Array.isArray(incoming.benefits) && incoming.benefits.length > 0
        ? incoming.benefits.map((b) => String(b).trim()).filter(Boolean).slice(0, 10)
        : fallback.benefits,
      limits: {
        ...fallback.limits,
        ...(incoming.limits || {}),
        catalogueAccessTier: id,
      },
    };
  });
  state.tierDefinitions = sanitized;
  persistBillingState();
  return getTierDefinitions();
}

export function getPromoOffers(): PromoOfferConfig[] {
  return ensureLoaded().promoOffers.map((p) => ({
    ...p,
    applicableTiers: [...p.applicableTiers],
  }));
}

export function setPromoOffers(offers: PromoOfferConfig[]): PromoOfferConfig[] {
  ensureLoaded();
  state.promoOffers = offers
    .filter((o) => o && typeof o.code === 'string' && o.code.trim().length >= 2)
    .slice(0, 30)
    .map((o) => ({
      code: o.code.trim().toUpperCase().slice(0, 32),
      description: String(o.description || '').trim().slice(0, 200),
      discountPct: Math.min(90, Math.max(1, Math.round(Number(o.discountPct || 10)))),
      applicableTiers: (Array.isArray(o.applicableTiers) ? o.applicableTiers : ['BASIC', 'PREMIUM', 'ULTIMATE'])
        .map((t) => normalizePlanTier(t))
        .filter((t) => t !== 'FREE'),
      active: Boolean(o.active),
      expiresAt: o.expiresAt ? String(o.expiresAt) : undefined,
    }));
  persistBillingState();
  return getPromoOffers();
}

export function validatePromoCode(codeRaw: string | undefined, planTier: PlanTier): {
  valid: boolean;
  promo?: PromoOfferConfig;
  reason?: string;
} {
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return { valid: false };
  const offer = ensureLoaded().promoOffers.find((p) => p.code.toUpperCase() === code);
  if (!offer) return { valid: false, reason: 'Promotional code not found.' };
  if (!offer.active) return { valid: false, reason: 'Promotional code is inactive.' };
  if (offer.expiresAt && Date.parse(offer.expiresAt) <= Date.now()) {
    return { valid: false, reason: 'Promotional code has expired.' };
  }
  if (!offer.applicableTiers.includes(planTier)) {
    return { valid: false, reason: `Code ${offer.code} does not apply to the ${planTier} tier.` };
  }
  return { valid: true, promo: offer };
}

export function getContentAccessOverrides(): Record<string, PlanTier> {
  return { ...ensureLoaded().contentAccessOverrides };
}

export function setContentAccessOverride(mediaKey: string, tier: PlanTier | null): Record<string, PlanTier> {
  ensureLoaded();
  const cleanKey = mediaKey.trim().toUpperCase();
  if (!/^(ANIME|MANGA)_\d+$/.test(cleanKey)) {
    throw new Error('mediaKey must match ANIME_<id> or MANGA_<id>.');
  }
  if (!tier || tier === 'FREE') {
    if (tier === null) {
      delete state.contentAccessOverrides[cleanKey];
    } else {
      state.contentAccessOverrides[cleanKey] = 'FREE';
    }
  } else {
    state.contentAccessOverrides[cleanKey] = normalizePlanTier(tier);
  }
  persistBillingState();
  return getContentAccessOverrides();
}

export function replaceContentAccessOverrides(map: Record<string, string>): Record<string, PlanTier> {
  ensureLoaded();
  const next: Record<string, PlanTier> = {};
  for (const [k, v] of Object.entries(map || {})) {
    const cleanKey = k.trim().toUpperCase();
    if (/^(ANIME|MANGA)_\d+$/.test(cleanKey)) {
      next[cleanKey] = normalizePlanTier(v);
    }
  }
  state.contentAccessOverrides = next;
  persistBillingState();
  return getContentAccessOverrides();
}

export function getTransactionsMap(): Record<string, PaymentTransactionDoc> {
  return ensureLoaded().transactions;
}

export function getInvoicesMap(): Record<string, BillingInvoiceDoc> {
  return ensureLoaded().invoices;
}

export function getSubscriptionsMap(): Record<string, SubscriptionRecordDoc> {
  return ensureLoaded().subscriptionsByUid;
}

export function getAdminOverridesMap(): Record<string, AdminPlanOverrideRecord> {
  return ensureLoaded().adminOverridesByUid;
}

export function setAdminUserSubscriptionControl(params: {
  uid: string;
  action: 'SET_TIER' | 'SUSPEND' | 'RESTORE' | 'CANCEL';
  planTier?: PlanTier;
  reason?: string;
  periodDays?: number;
  actorUid: string;
}): {
  override: AdminPlanOverrideRecord;
  subscription: SubscriptionRecordDoc | null;
} {
  ensureLoaded();
  const nowIso = new Date().toISOString();
  const existingSub = state.subscriptionsByUid[params.uid] || null;
  const existingOverride = state.adminOverridesByUid[params.uid];

  if (params.action === 'SUSPEND') {
    const override: AdminPlanOverrideRecord = {
      uid: params.uid,
      planTier: 'FREE',
      status: 'SUSPENDED',
      reason: params.reason || 'Suspended by administrator',
      updatedByUid: params.actorUid,
      updatedAt: nowIso,
    };
    state.adminOverridesByUid[params.uid] = override;
    if (existingSub) {
      state.subscriptionsByUid[params.uid] = {
        ...existingSub,
        status: 'SUSPENDED',
        lastPaymentError: override.reason,
        updatedAt: nowIso,
      };
    }
    persistBillingState();
    return { override, subscription: state.subscriptionsByUid[params.uid] || null };
  }

  if (params.action === 'CANCEL') {
    const override: AdminPlanOverrideRecord = {
      uid: params.uid,
      planTier: 'FREE',
      status: 'CANCELLED',
      reason: params.reason || 'Cancelled by administrator',
      updatedByUid: params.actorUid,
      updatedAt: nowIso,
    };
    state.adminOverridesByUid[params.uid] = override;
    if (existingSub) {
      state.subscriptionsByUid[params.uid] = {
        ...existingSub,
        planTier: 'FREE',
        status: 'CANCELLED',
        cancelAtPeriodEnd: false,
        updatedAt: nowIso,
      };
    }
    persistBillingState();
    return { override, subscription: state.subscriptionsByUid[params.uid] || null };
  }

  if (params.action === 'RESTORE') {
    const targetTier = normalizePlanTier(
      params.planTier || existingSub?.planTier || existingOverride?.planTier || 'FREE'
    );
    delete state.adminOverridesByUid[params.uid];
    if (existingSub && existingSub.status === 'SUSPENDED') {
      state.subscriptionsByUid[params.uid] = {
        ...existingSub,
        status: targetTier === 'FREE' ? 'CANCELLED' : 'ACTIVE',
        lastPaymentError: undefined,
        updatedAt: nowIso,
      };
    }
    persistBillingState();
    return {
      override: {
        uid: params.uid,
        planTier: targetTier,
        status: targetTier === 'FREE' ? 'NONE' : 'ACTIVE',
        updatedByUid: params.actorUid,
        updatedAt: nowIso,
      },
      subscription: state.subscriptionsByUid[params.uid] || null,
    };
  }

  // SET_TIER
  const targetTier = normalizePlanTier(params.planTier || 'FREE');
  const expiresAt =
    params.periodDays && params.periodDays > 0
      ? new Date(Date.now() + params.periodDays * 86_400_000).toISOString()
      : undefined;

  const override: AdminPlanOverrideRecord = {
    uid: params.uid,
    planTier: targetTier,
    status: targetTier === 'FREE' ? 'NONE' : 'ACTIVE',
    expiresAt,
    reason: params.reason || 'Admin tier assignment',
    updatedByUid: params.actorUid,
    updatedAt: nowIso,
  };
  state.adminOverridesByUid[params.uid] = override;

  if (targetTier === 'FREE' && existingSub) {
    state.subscriptionsByUid[params.uid] = {
      ...existingSub,
      planTier: 'FREE',
      status: 'CANCELLED',
      cancelAtPeriodEnd: false,
      updatedAt: nowIso,
    };
  }
  persistBillingState();
  return { override, subscription: state.subscriptionsByUid[params.uid] || null };
}

export function expireElapsedSubscriptions(): number {
  ensureLoaded();
  const nowMs = Date.now();
  let changed = 0;

  for (const [uid, sub] of Object.entries(state.subscriptionsByUid)) {
    if (sub.status === 'ACTIVE' && sub.currentPeriodEnd) {
      const endMs = Date.parse(sub.currentPeriodEnd);
      if (Number.isFinite(endMs) && endMs <= nowMs) {
        state.subscriptionsByUid[uid] = {
          ...sub,
          status: sub.cancelAtPeriodEnd ? 'CANCELLED' : 'EXPIRED',
          cancelAtPeriodEnd: false,
          updatedAt: new Date(nowMs).toISOString(),
        };
        changed += 1;
      }
    }
  }

  if (changed > 0) {
    persistBillingState();
  }
  return changed;
}

function pruneStreamLeases(uid: string): Map<string, ActiveStreamLease> {
  let map = activeStreamLeasesByUid.get(uid);
  if (!map) {
    map = new Map();
    activeStreamLeasesByUid.set(uid, map);
  }
  const now = Date.now();
  for (const [sid, lease] of map.entries()) {
    if (now - lease.lastHeartbeatAt > STREAM_LEASE_TTL_MS) {
      map.delete(sid);
    }
  }
  return map;
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getAiUsageCountToday(identityKey: string): number {
  ensureLoaded();
  const day = getTodayKey();
  return state.aiUsageByDay[day]?.[identityKey] || 0;
}

export function consumeAiQuota(identityKey: string, tier: PlanTier): {
  allowed: boolean;
  usedToday: number;
  limit: number;
  remaining: number;
} {
  ensureLoaded();
  const tierDef = getTierDefinition(tier, state.tierDefinitions);
  const limit = tierDef.limits.aiCompanionDailyLimit;
  const day = getTodayKey();
  if (!state.aiUsageByDay[day]) state.aiUsageByDay[day] = {};
  const current = state.aiUsageByDay[day][identityKey] || 0;
  if (current >= limit) {
    return {
      allowed: false,
      usedToday: current,
      limit,
      remaining: 0,
    };
  }
  const next = current + 1;
  state.aiUsageByDay[day][identityKey] = next;
  persistBillingState();
  return {
    allowed: true,
    usedToday: next,
    limit,
    remaining: Math.max(0, limit - next),
  };
}

export async function syncPublicConfigFromFirestore(config: {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey?: string;
}) {
  ensureLoaded();
  const now = Date.now();
  if (now - lastPublicConfigSyncAt < 60_000) return;
  lastPublicConfigSyncAt = now;

  try {
    const plansUrl = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        config.projectId
      )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/systemConfig/plans`
    );
    if (config.apiKey) plansUrl.searchParams.set('key', config.apiKey);

    const plansRes = await fetch(plansUrl.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    if (plansRes.ok) {
      const docJson = (await plansRes.json()) as {
        fields?: Record<string, { stringValue?: string }>;
      };
      const f = docJson.fields;
      if (f?.tiersJson?.stringValue) {
        const parsedTiers = JSON.parse(f.tiersJson.stringValue);
        if (Array.isArray(parsedTiers) && parsedTiers.length === 4) {
          setTierDefinitions(parsedTiers);
        }
      }
      if (f?.promosJson?.stringValue) {
        const parsedPromos = JSON.parse(f.promosJson.stringValue);
        if (Array.isArray(parsedPromos)) {
          setPromoOffers(parsedPromos);
        }
      }
    }
  } catch {
    // Non-fatal fallback
  }

  try {
    const accessUrl = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        config.projectId
      )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/systemConfig/contentAccess`
    );
    if (config.apiKey) accessUrl.searchParams.set('key', config.apiKey);
    const accessRes = await fetch(accessUrl.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    if (accessRes.ok) {
      const docJson = (await accessRes.json()) as {
        fields?: Record<string, { stringValue?: string }>;
      };
      const raw = docJson.fields?.overridesJson?.stringValue;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          replaceContentAccessOverrides(parsed as Record<string, string>);
        }
      }
    }
  } catch {
    // Non-fatal fallback
  }
}

async function fetchUserFirestoreTierIfTokenProvided(params: {
  uid: string;
  idToken?: string;
  projectId: string;
  firestoreDatabaseId: string;
  apiKey?: string;
}): Promise<{ planTier: PlanTier | null; accountStatus: string | null }> {
  if (!params.idToken) return { planTier: null, accountStatus: null };
  try {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        params.projectId
      )}/databases/${encodeURIComponent(params.firestoreDatabaseId)}/documents/users/${encodeURIComponent(
        params.uid
      )}`
    );
    if (params.apiKey) url.searchParams.set('key', params.apiKey);
    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${params.idToken}`,
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { planTier: null, accountStatus: null };
    const json = (await res.json()) as {
      fields?: {
        planTier?: { stringValue?: string };
        accountStatus?: { stringValue?: string };
      };
    };
    const rawTier = json.fields?.planTier?.stringValue;
    const status = json.fields?.accountStatus?.stringValue || null;
    return {
      planTier: rawTier ? normalizePlanTier(rawTier) : null,
      accountStatus: status,
    };
  } catch {
    return { planTier: null, accountStatus: null };
  }
}

export async function resolveEffectiveEntitlement(params: {
  uid?: string | null;
  email?: string | null;
  idToken?: string;
  ipFallback?: string;
  firebaseConfig?: { projectId: string; firestoreDatabaseId: string; apiKey?: string };
}): Promise<UserEntitlementSnapshot> {
  ensureLoaded();
  expireElapsedSubscriptions();

  if (params.firebaseConfig) {
    await syncPublicConfigFromFirestore(params.firebaseConfig).catch(() => {});
  }

  const uid = params.uid || 'guest';
  if (!params.uid) {
    const guestDef = getTierDefinition('FREE', state.tierDefinitions);
    const guestIdentity = `guest:${params.ipFallback || 'anon'}`;
    return {
      uid: 'guest',
      effectiveTier: 'FREE',
      rawPlanTier: 'FREE',
      subscriptionStatus: 'NONE',
      billingInterval: 'MONTH',
      cancelAtPeriodEnd: false,
      isExpired: false,
      isSuspended: false,
      limits: { ...guestDef.limits },
      usage: {
        activeStreams: 0,
        registeredDevices: 0,
        offlineDownloads: 0,
        aiUsedToday: getAiUsageCountToday(guestIdentity),
      },
      devices: [],
      downloads: [],
    };
  }

  const sub = state.subscriptionsByUid[uid] || null;
  const adminOverride = state.adminOverridesByUid[uid] || null;

  let firestoreDocTier: PlanTier | null = null;
  let firestoreAccountStatus: string | null = null;
  if (params.firebaseConfig && params.idToken) {
    const fsUser = await fetchUserFirestoreTierIfTokenProvided({
      uid,
      idToken: params.idToken,
      ...params.firebaseConfig,
    });
    firestoreDocTier = fsUser.planTier;
    firestoreAccountStatus = fsUser.accountStatus;
  }

  let effectiveTier: PlanTier = 'FREE';
  let rawPlanTier: PlanTier = 'FREE';
  let subscriptionStatus: SubscriptionLifecycleStatus = 'NONE';
  let billingInterval: BillingInterval = 'MONTH';
  let cancelAtPeriodEnd = false;
  let currentPeriodStart: string | undefined;
  let currentPeriodEnd: string | undefined;
  let isExpired = false;
  let isSuspended = false;
  let lastPaymentError: string | undefined;

  const overrideActive = Boolean(
    adminOverride &&
      adminOverride.status === 'ACTIVE' &&
      (!adminOverride.expiresAt || Date.parse(adminOverride.expiresAt) > Date.now())
  );

  if (firestoreAccountStatus === 'SUSPENDED' || adminOverride?.status === 'SUSPENDED') {
    isSuspended = true;
    subscriptionStatus = 'SUSPENDED';
    effectiveTier = 'FREE';
    rawPlanTier = sub ? normalizePlanTier(sub.planTier) : 'FREE';
    lastPaymentError = adminOverride?.reason || 'Account subscription suspended.';
  } else if (overrideActive && adminOverride) {
    effectiveTier = normalizePlanTier(adminOverride.planTier);
    rawPlanTier = effectiveTier;
    subscriptionStatus = effectiveTier === 'FREE' ? 'NONE' : 'ACTIVE';
    billingInterval = sub?.billingInterval || 'MONTH';
    currentPeriodStart = sub?.currentPeriodStart;
    currentPeriodEnd = adminOverride.expiresAt || sub?.currentPeriodEnd;
  } else if (adminOverride?.status === 'CANCELLED') {
    effectiveTier = 'FREE';
    rawPlanTier = sub ? normalizePlanTier(sub.planTier) : 'FREE';
    subscriptionStatus = 'CANCELLED';
    lastPaymentError = adminOverride.reason;
  } else if (sub) {
    rawPlanTier = normalizePlanTier(sub.planTier);
    subscriptionStatus = sub.status;
    billingInterval = sub.billingInterval;
    cancelAtPeriodEnd = sub.cancelAtPeriodEnd;
    currentPeriodStart = sub.currentPeriodStart;
    currentPeriodEnd = sub.currentPeriodEnd;
    lastPaymentError = sub.lastPaymentError;

    if (sub.status === 'EXPIRED') {
      isExpired = true;
      effectiveTier = 'FREE';
    } else if (sub.status === 'ACTIVE') {
      effectiveTier = rawPlanTier;
    } else {
      effectiveTier = 'FREE';
    }
  } else if (adminOverride && adminOverride.expiresAt && Date.parse(adminOverride.expiresAt) <= Date.now()) {
    isExpired = true;
    subscriptionStatus = 'EXPIRED';
    effectiveTier = 'FREE';
  } else if (firestoreDocTier && firestoreDocTier !== 'FREE') {
    // Fallback for admin-assigned tier stored on Firestore user profile when no payment ledger conflict exists
    effectiveTier = firestoreDocTier;
    rawPlanTier = firestoreDocTier;
    subscriptionStatus = 'ACTIVE';
  }

  // Primary admins always receive unrestricted ULTIMATE entitlements.
  const primaryAdmin = isPrimaryAdminEmail(params.email);
  if (primaryAdmin && !isSuspended) {
    effectiveTier = 'ULTIMATE';
    rawPlanTier = 'ULTIMATE';
    subscriptionStatus = 'ACTIVE';
    isExpired = false;
  }

  const tierDef = primaryAdmin
    ? { ...getTierDefinition('ULTIMATE', state.tierDefinitions), limits: { ...UNLIMITED_ADMIN_LIMITS } }
    : getTierDefinition(effectiveTier, state.tierDefinitions);
  const leases = pruneStreamLeases(uid);
  const devices = state.devicesByUid[uid] || [];
  const downloads = state.downloadsByUid[uid] || [];

  const usage: EntitlementUsageSnapshot = {
    activeStreams: leases.size,
    registeredDevices: devices.length,
    offlineDownloads: downloads.length,
    aiUsedToday: getAiUsageCountToday(`user:${uid}`),
  };

  return {
    uid,
    effectiveTier,
    rawPlanTier,
    subscriptionStatus,
    billingInterval,
    cancelAtPeriodEnd,
    currentPeriodStart,
    currentPeriodEnd,
    isExpired,
    isSuspended,
    limits: { ...tierDef.limits },
    usage,
    devices: [...devices],
    downloads: [...downloads],
    lastPaymentError,
  };
}

export function registerUserDevice(params: {
  uid: string;
  deviceId: string;
  deviceName: string;
  platform: string;
  entitlement: UserEntitlementSnapshot;
}): {
  ok: true;
  devices: RegisteredDeviceRecord[];
} | {
  ok: false;
  httpStatus: number;
  code: string;
  error: string;
  devices: RegisteredDeviceRecord[];
  maxAllowed: number;
} {
  ensureLoaded();
  const uid = params.uid;
  const list = state.devicesByUid[uid] ? [...state.devicesByUid[uid]] : [];
  const nowIso = new Date().toISOString();
  const idx = list.findIndex((d) => d.deviceId === params.deviceId);
  const maxAllowed = params.entitlement.limits.maxRegisteredDevices;

  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      deviceName: params.deviceName || list[idx].deviceName,
      platform: params.platform || list[idx].platform,
      lastActiveAt: nowIso,
    };
    state.devicesByUid[uid] = list;
    persistBillingState();
    return { ok: true, devices: list };
  }

  if (list.length >= maxAllowed) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'DEVICE_LIMIT_REACHED',
      error: `Device allowance reached (${list.length}/${maxAllowed} for ${params.entitlement.effectiveTier} plan). Remove an existing device or upgrade your plan.`,
      devices: list,
      maxAllowed,
    };
  }

  list.push({
    deviceId: params.deviceId,
    deviceName: params.deviceName || 'Web Browser',
    platform: params.platform || 'Web',
    lastActiveAt: nowIso,
    createdAt: nowIso,
  });
  state.devicesByUid[uid] = list;
  persistBillingState();
  return { ok: true, devices: list };
}

export function removeUserDevice(uid: string, deviceId: string): RegisteredDeviceRecord[] {
  ensureLoaded();
  const list = (state.devicesByUid[uid] || []).filter((d) => d.deviceId !== deviceId);
  state.devicesByUid[uid] = list;
  persistBillingState();
  return list;
}

export function heartbeatStreamSession(params: {
  uid: string;
  sessionId: string;
  deviceId: string;
  mediaId: number;
  entitlement: UserEntitlementSnapshot;
}): {
  ok: true;
  activeStreams: number;
  maxSimultaneousStreams: number;
} | {
  ok: false;
  httpStatus: number;
  code: string;
  error: string;
  activeStreams: number;
  maxSimultaneousStreams: number;
} {
  const leases = pruneStreamLeases(params.uid);
  const maxStreams = params.entitlement.limits.maxSimultaneousStreams;
  const now = Date.now();

  if (leases.has(params.sessionId)) {
    leases.set(params.sessionId, {
      sessionId: params.sessionId,
      uid: params.uid,
      deviceId: params.deviceId,
      mediaId: params.mediaId,
      lastHeartbeatAt: now,
    });
    return { ok: true, activeStreams: leases.size, maxSimultaneousStreams: maxStreams };
  }

  if (leases.size >= maxStreams) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'STREAM_LIMIT_REACHED',
      error: `Simultaneous stream limit reached (${leases.size}/${maxStreams} active streams on ${params.entitlement.effectiveTier} plan). Stop another stream or upgrade.`,
      activeStreams: leases.size,
      maxSimultaneousStreams: maxStreams,
    };
  }

  leases.set(params.sessionId, {
    sessionId: params.sessionId,
    uid: params.uid,
    deviceId: params.deviceId,
    mediaId: params.mediaId,
    lastHeartbeatAt: now,
  });
  return { ok: true, activeStreams: leases.size, maxSimultaneousStreams: maxStreams };
}

export function releaseStreamSession(uid: string, sessionId: string): number {
  const leases = pruneStreamLeases(uid);
  leases.delete(sessionId);
  return leases.size;
}

export function authorizeOfflineDownload(params: {
  uid: string;
  mediaType: 'ANIME' | 'MANGA';
  mediaId: number;
  episodeOrChapter: number;
  title: string;
  coverImage?: string;
  entitlement: UserEntitlementSnapshot;
}): {
  ok: true;
  download: OfflineDownloadRecord;
  downloads: OfflineDownloadRecord[];
} | {
  ok: false;
  httpStatus: number;
  code: string;
  requiredTier?: PlanTier;
  error: string;
} {
  ensureLoaded();
  const { limits, effectiveTier } = params.entitlement;

  if (!limits.offlineDownloadsEnabled || limits.offlineDownloadLimit <= 0) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'SUBSCRIPTION_REQUIRED',
      requiredTier: 'PREMIUM',
      error: `Offline downloads are disabled on the ${effectiveTier} plan. Upgrade to Premium or Ultimate to save episodes and chapters offline.`,
    };
  }

  const dlId = `${params.mediaType}_${params.mediaId}_${params.episodeOrChapter}`;
  const current = state.downloadsByUid[params.uid] ? [...state.downloadsByUid[params.uid]] : [];
  const existingIdx = current.findIndex((d) => d.id === dlId);

  if (existingIdx < 0 && current.length >= limits.offlineDownloadLimit) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'DOWNLOAD_LIMIT_REACHED',
      requiredTier: PLAN_TIER_RANK[effectiveTier] < PLAN_TIER_RANK.ULTIMATE ? 'ULTIMATE' : undefined,
      error: `Offline download limit reached (${current.length}/${limits.offlineDownloadLimit} for ${effectiveTier} plan). Delete a saved download or upgrade to Ultimate.`,
    };
  }

  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 86_400_000);
  const record: OfflineDownloadRecord = {
    id: dlId,
    uid: params.uid,
    mediaType: params.mediaType,
    mediaId: params.mediaId,
    episodeOrChapter: params.episodeOrChapter,
    title: params.title,
    coverImage: params.coverImage,
    quality: limits.maxVideoQuality,
    sizeMb: params.mediaType === 'ANIME' ? (limits.maxVideoQuality === '4K' ? 920 : 410) : 28,
    authorizedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };

  if (existingIdx >= 0) {
    current[existingIdx] = record;
  } else {
    current.unshift(record);
  }
  state.downloadsByUid[params.uid] = current;
  persistBillingState();
  return { ok: true, download: record, downloads: current };
}

export function deleteOfflineDownload(uid: string, downloadId: string): OfflineDownloadRecord[] {
  ensureLoaded();
  const filtered = (state.downloadsByUid[uid] || []).filter((d) => d.id !== downloadId);
  state.downloadsByUid[uid] = filtered;
  persistBillingState();
  return filtered;
}

export function getUserDownloads(uid: string): OfflineDownloadRecord[] {
  ensureLoaded();
  return [...(state.downloadsByUid[uid] || [])];
}

export function annotateMediaListWithAccessTier<
  T extends {
    id: number;
    type: 'ANIME' | 'MANGA';
    format?: string | null;
    status?: string | null;
    averageScore?: number | null;
    popularity?: number | null;
    accessTier?: PlanTier;
  }
>(items: T[]): T[] {
  const overrides = getContentAccessOverrides();
  return items.map((item) => ({
    ...item,
    accessTier: resolveContentAccessTier(item, overrides),
  }));
}
