export type MediaType = 'ANIME' | 'MANGA';

export type DiscoverCategory =
  | 'TRENDING'
  | 'POPULAR'
  | 'TOP_RATED'
  | 'AIRING'
  | 'UPCOMING'
  | 'SEASONAL'
  | 'MOVIE'
  | 'TV'
  | 'OVA'
  | 'ONA'
  | 'SPECIAL'
  | 'MANGA';

export type LibraryStatus =
  | 'WATCHING'
  | 'READING'
  | 'COMPLETED'
  | 'ON_HOLD'
  | 'DROPPED'
  | 'PLAN_TO_WATCH'
  | 'PLAN_TO_READ';

import type {
  PlanTier,
  BillingInterval,
  VideoQuality,
  SubscriptionLifecycleStatus,
  SubscriptionTierDefinition,
  PromoOfferConfig,
  UserEntitlementSnapshot,
} from '../shared/entitlements.ts';

export type {
  PlanTier,
  BillingInterval,
  VideoQuality,
  SubscriptionLifecycleStatus,
  SubscriptionTierDefinition,
  PromoOfferConfig,
  UserEntitlementSnapshot,
};

export type UserRole = 'GUEST' | 'USER' | 'MODERATOR' | 'ADMIN' | 'SUPER_ADMIN';
export type AccountStatus = 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED';

export interface MediaSummary {
  id: number;
  type: MediaType;
  title: string;
  titleRomaji: string;
  titleNative?: string;
  coverImage: string;
  bannerImage?: string;
  format?: string;
  status?: string;
  episodes?: number | null;
  chapters?: number | null;
  volumes?: number | null;
  season?: string | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
  genres: string[];
  description: string;
  isAdult: boolean;
  accessTier?: PlanTier;
  nextAiringEpisode?: {
    episode: number;
    airingAt: number;
  } | null;
}

export interface CharacterItem {
  id: number;
  name: string;
  role: string;
  image: string;
  voiceActor?: {
    id: number;
    name: string;
    language: string;
    image: string;
  } | null;
}

export interface RelatedMediaItem {
  relationType: string;
  media: MediaSummary;
}

export interface ProviderAvailability {
  authorized: boolean;
  providerName: string;
  licenseStatus: 'AUTHORIZED_SHOWCASE' | 'METADATA_ONLY_NO_LICENSE';
  message: string;
  hasShowcaseDemo: boolean;
}

export interface MediaDetail extends MediaSummary {
  synonyms: string[];
  studios: string[];
  duration?: number | null;
  source?: string | null;
  trailer?: {
    id: string;
    site: string;
  } | null;
  characters: CharacterItem[];
  relations: RelatedMediaItem[];
  availability: ProviderAvailability;
}

export interface HomeCatalogueResponse {
  featured: MediaSummary[];
  trendingAnime: MediaSummary[];
  popularAnime: MediaSummary[];
  latestEpisodes: MediaSummary[];
  seasonalAnime: MediaSummary[];
  upcomingReleases: MediaSummary[];
  recentlyAdded: MediaSummary[];
  staffPicks: MediaSummary[];
  trendingManga: MediaSummary[];
  recentlyUpdatedManga: MediaSummary[];
  fetchedAt: string;
  source: string;
}

export interface StreamSourceResponse {
  mediaId: number;
  episode: number;
  authorized: boolean;
  isShowcaseDemo: boolean;
  providerLabel: string;
  notice: string;
  /** Progressive MP4 test playback (preferred for local license-free demos). */
  mp4Url?: string | null;
  hlsUrl: string | null;
  audioTracks: { id: string; label: string; language: string }[];
  subtitles: { id: string; label: string; language: string }[];
  qualities: string[];
  accessTier?: PlanTier;
  effectiveTier?: PlanTier;
  maxVideoQuality?: VideoQuality;
  adSupported?: boolean;
  offlineDownloadsEnabled?: boolean;
  code?: string;
  requiredTier?: PlanTier;
  /** Persistent on-player legal/test banner. */
  testPlaybackBanner?: string | null;
}

export interface EpisodeListItem {
  episode: number;
  title: string;
  thumbnail?: string | null;
  durationMinutes?: number | null;
  airedAt?: string | null;
  available: boolean;
  providerNote?: string | null;
}

export interface SeriesEpisodesResponse {
  mediaId: number;
  totalEpisodes: number;
  availableCount: number;
  status?: string | null;
  nextAiringEpisode?: {
    episode: number;
    airingAt: number;
  } | null;
  episodes: EpisodeListItem[];
}

export interface MangaPageAsset {
  pageNumber: number;
  title: string;
  caption: string;
  panelTone: 'crimson' | 'eclipse' | 'slate';
  sceneHint: string;
  imageUrl?: string;
}

export interface MangaChapterResponse {
  mediaId: number;
  chapter: number;
  authorized: boolean;
  isShowcaseDemo: boolean;
  providerLabel: string;
  notice: string;
  totalChapters: number;
  pages: MangaPageAsset[];
  chapterTitle?: string;
  attribution?: string;
  sourceUrl?: string;
  externalUrl?: string;
  accessTier?: PlanTier;
  effectiveTier?: PlanTier;
  offlineDownloadsEnabled?: boolean;
  code?: string;
  requiredTier?: PlanTier;
}

export interface UserPublicDoc {
  uid: string;
  username: string;
  usernameLower?: string;
  displayName?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  bio?: string;
  role: UserRole;
  planTier: PlanTier;
  accountStatus?: AccountStatus;
  moderationNote?: string;
  xp: number;
  level: number;
  quizzesCompleted?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UsernameReservationDoc {
  uid: string;
  username: string;
  createdAt?: unknown;
}

export interface UserPrivateDoc {
  uid: string;
  email: string;
  showActivityPublicly: boolean;
  allowWatchPartyInvites: boolean;
  activeProfileId?: string;
  updatedAt?: unknown;
}

export interface SubProfileDoc {
  id: string;
  uid: string;
  name: string;
  avatarUrl?: string;
  isKids: boolean;
  pinProtected: boolean;
  pinHash?: string;
}

export interface LibraryEntryDoc {
  id: string;
  uid: string;
  mediaType: MediaType;
  mediaId: number;
  title: string;
  coverImage?: string;
  status: LibraryStatus;
  isFavorite: boolean;
  progress: number;
  totalCount?: number;
  lastPositionSec?: number;
  lastPage?: number;
  rating?: number;
  genres?: string[];
  updatedAt?: unknown;
}

export interface UserCollectionDoc {
  id: string;
  uid: string;
  name: string;
  description?: string;
  itemKeys: string[];
  isPublic: boolean;
}

export interface CommunityPostDoc {
  id: string;
  authorUid: string;
  authorName: string;
  authorAvatar?: string;
  kind: 'REVIEW' | 'DISCUSSION' | 'POLL';
  mediaId?: number;
  mediaTitle?: string;
  mediaType: 'ANIME' | 'MANGA' | 'GENERAL';
  title: string;
  body: string;
  rating?: number;
  likesCount: number;
  pollOptions?: string[];
  createdAt?: unknown;
}

export interface WatchPartyDoc {
  id: string;
  hostUid: string;
  hostName: string;
  title: string;
  mediaId: number;
  mediaTitle: string;
  episodeNumber: number;
  authorizedSourceId: string;
  status: 'WAITING' | 'LIVE' | 'ENDED';
  playbackTimeSec: number;
  isPlaying: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionPlanInfo {
  id: PlanTier;
  name: string;
  tagline?: string;
  recommended?: boolean;
  priceMonthlyUsd: number;
  priceYearlyUsd?: number;
  priceKesApprox: string;
  audience: string;
  features: string[];
  activeInPreview: boolean;
  limits?: SubscriptionTierDefinition['limits'];
}

export interface AiringScheduleItem {
  scheduleId: number;
  episode: number;
  airingAt: number; // Unix seconds UTC
  media: MediaSummary;
}

export interface WeeklyScheduleResponse {
  items: AiringScheduleItem[];
  fetchedAt: string;
  source: string;
  windowStart: number;
  windowEnd: number;
}

export interface ReleaseAlertDoc {
  id: string;
  uid: string;
  mediaKey: string;
  mediaType: MediaType;
  mediaId: number;
  title: string;
  coverImage?: string;
  enabled: boolean;
  notifyAheadMinutes: 0 | 30 | 60;
  lastNotifiedEpisode?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogTitleDoc {
  id: string;
  mediaType: MediaType;
  anilistId?: number;
  title: string;
  titleRomaji?: string;
  synopsis: string;
  coverImage: string;
  bannerImage?: string;
  format: string;
  releaseYear?: number;
  season?: string;
  genres: string[];
  studios: string[];
  status: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';
  rightsDocumented: boolean;
  rightsHolder: string;
  rightsNotes?: string;
  accessTier?: PlanTier;
  episodeCount: number;
  chapterCount: number;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogUnitDoc {
  id: string;
  titleKey: string;
  unitType: 'EPISODE' | 'CHAPTER';
  unitNumber: number;
  title: string;
  synopsis?: string;
  durationOrPages: number;
  assetReference?: string;
  status: 'DRAFT' | 'PROCESSING' | 'READY' | 'FAILED' | 'PUBLISHED';
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModerationActionDoc {
  id: string;
  actorUid: string;
  targetType: 'USER' | 'POST' | 'REPLY' | 'PARTY';
  targetId: string;
  targetUid?: string;
  actionType: 'WARNING' | 'RESTRICTION' | 'SUSPENSION' | 'RESTORE' | 'CONTENT_REMOVAL' | 'REPORT_DISMISSED';
  reason: string;
  evidence?: string;
  createdAt?: unknown;
}

export interface SupportTicketDoc {
  id: string;
  userUid: string;
  username: string;
  category: 'ACCOUNT' | 'APPEAL' | 'MEMBERSHIP' | 'CONTENT' | 'TECHNICAL';
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  adminResponse?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SystemSettingsDoc {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationsEnabled: boolean;
  communityPostingEnabled: boolean;
  watchPartiesEnabled: boolean;
  aiCompanionEnabled: boolean;
  kidsFilterStrict: boolean;
  requireAdminMfaNote: boolean;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface StreamingDiagnosticItem {
  id: string;
  name: string;
  connected: boolean;
  status: string;
  latencyMs: number | null;
  detail: string;
}

export type PaymentMethodId = 'VISA' | 'MASTERCARD' | 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL';
export type PaymentProviderId = 'stripe' | 'paypal' | 'paystack' | 'anivora';
export type SupportedCurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'JPY';

export interface PlanPricingConfigDoc {
  defaultCurrency: SupportedCurrencyCode;
  localizationEnabled: boolean;
  basicMonthlyUsd?: number;
  basicYearlyUsd?: number;
  premiumMonthlyUsd: number;
  premiumYearlyUsd?: number;
  premiumPlusMonthlyUsd: number;
  ultimateMonthlyUsd?: number;
  ultimateYearlyUsd?: number;
  annualYearlyUsd: number;
  defaultTaxRatePct: number;
  taxLabel: string;
  settlementCurrency: SupportedCurrencyCode;
  settlementSchedule: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  designatedBankLabel: string;
  merchantEligibilityVerified: boolean;
  tiersJson?: string;
  promosJson?: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface PaymentTransactionDoc {
  id: string;
  uid: string;
  username?: string;
  planTier: PlanTier;
  billingInterval?: BillingInterval;
  promoCode?: string;
  discountAmount?: number;
  provider: PaymentProviderId;
  providerSessionId?: string;
  paymentMethod: PaymentMethodId;
  currency: SupportedCurrencyCode;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  processingFeeUsd: number;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED' | 'DISPUTED';
  idempotencyKey: string;
  invoiceNumber?: string;
  countryCode?: string;
  failureReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRecordDoc {
  id: string;
  uid: string;
  planTier: PlanTier;
  provider: PaymentProviderId;
  providerSubscriptionId?: string;
  paymentMethod: PaymentMethodId;
  status: 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED' | 'SUSPENDED' | 'INCOMPLETE';
  cancelAtPeriodEnd: boolean;
  scheduledDowngradeTier?: PlanTier;
  currency: SupportedCurrencyCode;
  amount: number;
  billingInterval: 'MONTH' | 'YEAR';
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  lastPaymentError?: string;
  updatedAt?: unknown;
}

export interface BillingInvoiceDoc {
  id: string;
  invoiceNumber: string;
  uid: string;
  transactionId: string;
  planTier: PlanTier;
  paymentMethod: PaymentMethodId;
  currency: SupportedCurrencyCode;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  status: 'PAID' | 'OPEN' | 'VOID' | 'REFUNDED';
  issuedAt: string;
  billingName?: string;
  billingCountry?: string;
}

export interface SettlementReportDoc {
  id: string;
  provider: PaymentProviderId;
  settlementCurrency: SupportedCurrencyCode;
  grossAmount: number;
  processingFees: number;
  refundsAndChargebacks: number;
  netSettledAmount: number;
  transactionCount: number;
  status: 'SCHEDULED' | 'IN_TRANSIT' | 'SETTLED';
  settledAt?: string;
}

export interface WebhookEventRecord {
  id: string;
  provider: PaymentProviderId;
  eventType: string;
  signatureVerified: boolean;
  idempotentDuplicate: boolean;
  status: 'PROCESSED' | 'REJECTED' | 'IGNORED';
  detail: string;
  receivedAt: string;
}

export type AppView =
  | 'home'
  | 'discover'
  | 'calendar'
  | 'manga'
  | 'detail'
  | 'watch'
  | 'reader'
  | 'ai'
  | 'library'
  | 'community'
  | 'watch-party'
  | 'gamification'
  | 'membership'
  | 'profile'
  | 'admin';
