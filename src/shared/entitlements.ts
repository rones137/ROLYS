export type PlanTier = 'FREE' | 'BASIC' | 'PREMIUM' | 'ULTIMATE';
export type BillingInterval = 'MONTH' | 'YEAR';
export type VideoQuality = '480p' | '720p' | '1080p' | '4K';
export type SupportPriority = 'COMMUNITY' | 'STANDARD' | 'PRIORITY' | 'DEDICATED';
export type SubscriptionLifecycleStatus =
  | 'NONE'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'SUSPENDED'
  | 'INCOMPLETE';

export const PLAN_TIER_ORDER: PlanTier[] = ['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE'];

export const PLAN_TIER_RANK: Record<PlanTier, number> = {
  FREE: 0,
  BASIC: 1,
  PREMIUM: 2,
  ULTIMATE: 3,
};

export function normalizePlanTier(raw?: string | null): PlanTier {
  const val = String(raw || '').toUpperCase().trim();
  if (val === 'BASIC') return 'BASIC';
  if (val === 'PREMIUM') return 'PREMIUM';
  if (val === 'ULTIMATE' || val === 'PREMIUM_PLUS' || val === 'ANNUAL') return 'ULTIMATE';
  return 'FREE';
}

export function canTierAccess(userTier: PlanTier, requiredTier: PlanTier): boolean {
  return PLAN_TIER_RANK[userTier] >= PLAN_TIER_RANK[requiredTier];
}

export interface TierLimitsConfig {
  catalogueAccessTier: PlanTier;
  maxVideoQuality: VideoQuality;
  maxSimultaneousStreams: number;
  maxRegisteredDevices: number;
  offlineDownloadsEnabled: boolean;
  offlineDownloadLimit: number;
  watchlistLimit: number; // -1 for unlimited
  maxSubProfiles: number;
  maxCustomCollections: number;
  adsEnabled: boolean;
  fullWatchHistory: boolean;
  earlyAccess: boolean;
  exclusiveReleases: boolean;
  advancedProfileCustomization: boolean;
  ultimateProfileCustomization: boolean;
  watchPartyHosting: boolean;
  aiCompanionDailyLimit: number;
  supportPriority: SupportPriority;
}

export interface SubscriptionTierDefinition {
  id: PlanTier;
  name: string;
  tagline: string;
  audience: string;
  recommended: boolean;
  active: boolean;
  monthlyUsd: number;
  annualUsd: number;
  benefits: string[];
  limits: TierLimitsConfig;
}

export interface PromoOfferConfig {
  code: string;
  description: string;
  discountPct: number;
  applicableTiers: PlanTier[];
  active: boolean;
  expiresAt?: string;
}

export interface RegisteredDeviceRecord {
  deviceId: string;
  deviceName: string;
  platform: string;
  lastActiveAt: string;
  createdAt: string;
}

export interface OfflineDownloadRecord {
  id: string;
  uid: string;
  mediaType: 'ANIME' | 'MANGA';
  mediaId: number;
  episodeOrChapter: number;
  title: string;
  coverImage?: string;
  quality: VideoQuality;
  sizeMb: number;
  authorizedAt: string;
  expiresAt: string;
}

export interface EntitlementUsageSnapshot {
  activeStreams: number;
  registeredDevices: number;
  offlineDownloads: number;
  aiUsedToday: number;
}

export interface UserEntitlementSnapshot {
  uid: string;
  effectiveTier: PlanTier;
  rawPlanTier: PlanTier;
  subscriptionStatus: SubscriptionLifecycleStatus;
  billingInterval: BillingInterval;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  isExpired: boolean;
  isSuspended: boolean;
  limits: TierLimitsConfig;
  usage: EntitlementUsageSnapshot;
  devices: RegisteredDeviceRecord[];
  downloads: OfflineDownloadRecord[];
  lastPaymentError?: string;
}

export const VIDEO_QUALITY_HEIGHT: Record<VideoQuality, number> = {
  '480p': 480,
  '720p': 720,
  '1080p': 1080,
  '4K': 2160,
};

export function maxHeightForQuality(maxQuality: VideoQuality): number {
  return VIDEO_QUALITY_HEIGHT[maxQuality] || 480;
}

export function filterVideoQualitiesByTier(
  availableQualities: string[],
  maxQuality: VideoQuality
): string[] {
  const maxHeight = maxHeightForQuality(maxQuality);
  const parseHeight = (label: string): number => {
    const clean = label.toUpperCase();
    if (clean.includes('4K') || clean.includes('2160')) return 2160;
    const match = clean.match(/(\d{3,4})/);
    return match ? Number(match[1]) : 480;
  };
  const filtered = availableQualities.filter((q) => parseHeight(q) <= maxHeight);
  return filtered.length > 0 ? filtered : ['480p'];
}

export const DEFAULT_TIER_DEFINITIONS: SubscriptionTierDefinition[] = [
  {
    id: 'FREE',
    name: 'Free',
    tagline: 'Explore Anivora essentials with ad-supported standard streaming.',
    audience: 'New viewers exploring seasonal anime & open manga showcases',
    recommended: false,
    active: true,
    monthlyUsd: 0,
    annualUsd: 0,
    benefits: [
      'Starter anime & manga catalogue access',
      'Standard 480p streaming quality',
      '1 simultaneous stream · 1 registered device',
      'Basic watchlist (up to 15 titles) & 1 sub-profile',
      'Ad-supported playback & 5 daily AI Companion queries',
    ],
    limits: {
      catalogueAccessTier: 'FREE',
      maxVideoQuality: '480p',
      maxSimultaneousStreams: 1,
      maxRegisteredDevices: 1,
      offlineDownloadsEnabled: false,
      offlineDownloadLimit: 0,
      watchlistLimit: 15,
      maxSubProfiles: 1,
      maxCustomCollections: 1,
      adsEnabled: true,
      fullWatchHistory: false,
      earlyAccess: false,
      exclusiveReleases: false,
      advancedProfileCustomization: false,
      ultimateProfileCustomization: false,
      watchPartyHosting: false,
      aiCompanionDailyLimit: 5,
      supportPriority: 'COMMUNITY',
    },
  },
  {
    id: 'BASIC',
    name: 'Basic',
    tagline: 'Ad-free HD streaming across our expanded seasonal library.',
    audience: 'Regular anime & manga readers seeking ad-free HD viewing',
    recommended: false,
    active: true,
    monthlyUsd: 4.99,
    annualUsd: 49.99,
    benefits: [
      'Expanded anime & manga catalogue (Free + Basic titles)',
      'Ad-free 720p HD streaming across devices',
      '2 simultaneous streams · 2 registered devices',
      'Unlimited watchlist, full watch history & 5 collections',
      '25 daily AI Companion queries & standard support',
    ],
    limits: {
      catalogueAccessTier: 'BASIC',
      maxVideoQuality: '720p',
      maxSimultaneousStreams: 2,
      maxRegisteredDevices: 2,
      offlineDownloadsEnabled: false,
      offlineDownloadLimit: 0,
      watchlistLimit: -1,
      maxSubProfiles: 2,
      maxCustomCollections: 5,
      adsEnabled: false,
      fullWatchHistory: true,
      earlyAccess: false,
      exclusiveReleases: false,
      advancedProfileCustomization: false,
      ultimateProfileCustomization: false,
      watchPartyHosting: false,
      aiCompanionDailyLimit: 25,
      supportPriority: 'STANDARD',
    },
  },
  {
    id: 'PREMIUM',
    name: 'Premium',
    tagline: 'Full 4K cinema, offline downloads, Watch Parties, and early simulcasts.',
    audience: 'Dedicated viewers wanting 4K quality, downloads & Watch Parties',
    recommended: true,
    active: true,
    monthlyUsd: 9.99,
    annualUsd: 99.99,
    benefits: [
      'Full standard & premium catalogue + early episode access',
      'Ad-free Full HD 1080p & Ultra 4K streaming',
      '4 simultaneous streams · 4 registered devices',
      'Offline downloads (up to 25 episodes/chapters)',
      'Watch Party hosting, 4 sub-profiles & priority support',
    ],
    limits: {
      catalogueAccessTier: 'PREMIUM',
      maxVideoQuality: '4K',
      maxSimultaneousStreams: 4,
      maxRegisteredDevices: 4,
      offlineDownloadsEnabled: true,
      offlineDownloadLimit: 25,
      watchlistLimit: -1,
      maxSubProfiles: 4,
      maxCustomCollections: 15,
      adsEnabled: false,
      fullWatchHistory: true,
      earlyAccess: true,
      exclusiveReleases: false,
      advancedProfileCustomization: true,
      ultimateProfileCustomization: false,
      watchPartyHosting: true,
      aiCompanionDailyLimit: 100,
      supportPriority: 'PRIORITY',
    },
  },
  {
    id: 'ULTIMATE',
    name: 'Ultimate',
    tagline: 'Every exclusive premiere, maximum streams, 100 offline saves & VIP concierge.',
    audience: 'Power collectors & households wanting unrestricted VIP access',
    recommended: false,
    active: true,
    monthlyUsd: 14.99,
    annualUsd: 149.99,
    benefits: [
      'Complete Anivora vault including VIP exclusive releases',
      '4K Ultra HDR priority stream routing & zero ads',
      '6 simultaneous streams · 8 registered devices',
      'Up to 100 offline downloads & 6 household sub-profiles',
      '500 daily AI queries, 50 collections & dedicated VIP support',
    ],
    limits: {
      catalogueAccessTier: 'ULTIMATE',
      maxVideoQuality: '4K',
      maxSimultaneousStreams: 99,
      maxRegisteredDevices: 99,
      offlineDownloadsEnabled: true,
      offlineDownloadLimit: 9999,
      watchlistLimit: -1,
      maxSubProfiles: 20,
      maxCustomCollections: 999,
      adsEnabled: false,
      fullWatchHistory: true,
      earlyAccess: true,
      exclusiveReleases: true,
      advancedProfileCustomization: true,
      ultimateProfileCustomization: true,
      watchPartyHosting: true,
      aiCompanionDailyLimit: 999999,
      supportPriority: 'DEDICATED',
    },
  },
];

/** Hard-capped VIP limits applied to primary admins (never throttled). */
export const UNLIMITED_ADMIN_LIMITS: TierLimitsConfig = {
  catalogueAccessTier: 'ULTIMATE',
  maxVideoQuality: '4K',
  maxSimultaneousStreams: 99,
  maxRegisteredDevices: 99,
  offlineDownloadsEnabled: true,
  offlineDownloadLimit: 9999,
  watchlistLimit: -1,
  maxSubProfiles: 20,
  maxCustomCollections: 999,
  adsEnabled: false,
  fullWatchHistory: true,
  earlyAccess: true,
  exclusiveReleases: true,
  advancedProfileCustomization: true,
  ultimateProfileCustomization: true,
  watchPartyHosting: true,
  aiCompanionDailyLimit: 999999,
  supportPriority: 'DEDICATED',
};

export const DEFAULT_PROMO_OFFERS: PromoOfferConfig[] = [
  {
    code: 'ANIMEWELCOME',
    description: '20% off your first billing cycle on Basic, Premium, or Ultimate.',
    discountPct: 20,
    applicableTiers: ['BASIC', 'PREMIUM', 'ULTIMATE'],
    active: true,
  },
  {
    code: 'ULTIMATEVIP',
    description: '25% launch discount on Ultimate monthly or annual membership.',
    discountPct: 25,
    applicableTiers: ['ULTIMATE'],
    active: true,
  },
];

export function cloneDefaultTiers(): SubscriptionTierDefinition[] {
  return DEFAULT_TIER_DEFINITIONS.map((t) => ({
    ...t,
    benefits: [...t.benefits],
    limits: { ...t.limits },
  }));
}

export function getTierDefinition(
  tierId: PlanTier,
  tiers: SubscriptionTierDefinition[] = DEFAULT_TIER_DEFINITIONS
): SubscriptionTierDefinition {
  const normalized = normalizePlanTier(tierId);
  return (
    tiers.find((t) => t.id === normalized) ||
    DEFAULT_TIER_DEFINITIONS.find((t) => t.id === normalized) ||
    DEFAULT_TIER_DEFINITIONS[0]
  );
}

// Open showcase titles remain Free so anyone can verify playback & reader flows immediately.
const OPEN_SHOWCASE_KEYS = new Set<string>([
  'ANIME_21',
  'ANIME_16498',
  'ANIME_1',
  'ANIME_5114',
  'MANGA_30002',
  'MANGA_30013',
  'MANGA_53390',
]);

export function resolveContentAccessTier(
  media: {
    id: number;
    type: 'ANIME' | 'MANGA';
    format?: string | null;
    status?: string | null;
    averageScore?: number | null;
    popularity?: number | null;
    accessTier?: PlanTier | string | null;
  },
  overrides?: Record<string, PlanTier>
): PlanTier {
  const key = `${media.type}_${media.id}`;
  if (overrides && overrides[key]) {
    return normalizePlanTier(overrides[key]);
  }
  if (media.accessTier) {
    return normalizePlanTier(String(media.accessTier));
  }
  if (OPEN_SHOWCASE_KEYS.has(key)) {
    return 'FREE';
  }

  const format = String(media.format || '').toUpperCase();
  const status = String(media.status || '').toUpperCase();
  const score = typeof media.averageScore === 'number' ? media.averageScore : 0;
  const popularity = typeof media.popularity === 'number' ? media.popularity : 0;

  if (status === 'NOT_YET_RELEASED' || format === 'OVA' || (score >= 88 && popularity >= 180000)) {
    return 'ULTIMATE';
  }
  if (format === 'MOVIE' || score >= 82 || popularity >= 120000) {
    return 'PREMIUM';
  }
  if (status === 'RELEASING' || score >= 73 || popularity >= 38000) {
    return 'BASIC';
  }
  return 'FREE';
}
