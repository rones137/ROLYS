import crypto from 'crypto';
import {
  BillingInterval,
  getTierDefinition,
  normalizePlanTier,
  PLAN_TIER_RANK,
} from '../shared/entitlements.ts';
import {
  expireElapsedSubscriptions,
  getAdminOverridesMap,
  getContentAccessOverrides,
  getInvoicesMap,
  getPromoOffers,
  getSubscriptionsMap,
  getTierDefinitions,
  getTransactionsMap,
  persistBillingState,
  resolveEffectiveEntitlement,
  setPromoOffers,
  setTierDefinitions,
  syncPublicConfigFromFirestore,
  setAdminUserSubscriptionControl,
  validatePromoCode,
} from './entitlementEngine.ts';
import type {
  BillingInvoiceDoc,
  PaymentMethodId,
  PaymentProviderId,
  PaymentTransactionDoc,
  PlanPricingConfigDoc,
  PlanTier,
  SettlementReportDoc,
  SubscriptionPlanInfo,
  SubscriptionRecordDoc,
  SupportedCurrencyCode,
  WebhookEventRecord,
} from '../types/anivora.ts';

export const CURRENCY_META: Record<
  SupportedCurrencyCode,
  { symbol: string; rateFromUsd: number; decimals: number; label: string }
> = {
  USD: { symbol: '$', rateFromUsd: 1, decimals: 2, label: 'US Dollar ($)' },
  EUR: { symbol: '€', rateFromUsd: 0.92, decimals: 2, label: 'Euro (€)' },
  GBP: { symbol: '£', rateFromUsd: 0.79, decimals: 2, label: 'British Pound (£)' },
  CAD: { symbol: 'CA$', rateFromUsd: 1.38, decimals: 2, label: 'Canadian Dollar (CA$)' },
  AUD: { symbol: 'A$', rateFromUsd: 1.53, decimals: 2, label: 'Australian Dollar (A$)' },
  JPY: { symbol: '¥', rateFromUsd: 152, decimals: 0, label: 'Japanese Yen (¥)' },
};

const REGIONAL_TAX_RATES: Record<string, { ratePct: number; label: string }> = {
  US: { ratePct: 0, label: 'Estimated State Tax (Calculated at Hosted Checkout)' },
  GB: { ratePct: 20, label: 'UK VAT (20%)' },
  DE: { ratePct: 19, label: 'EU VAT (19%)' },
  FR: { ratePct: 20, label: 'EU VAT (20%)' },
  NL: { ratePct: 21, label: 'EU VAT (21%)' },
  ES: { ratePct: 21, label: 'EU VAT (21%)' },
  CA: { ratePct: 13, label: 'GST / HST (13%)' },
  AU: { ratePct: 10, label: 'Australia GST (10%)' },
  JP: { ratePct: 10, label: 'Japan Consumption Tax (10%)' },
  KE: { ratePct: 16, label: 'Kenya VAT (16%)' },
};

export interface PaymentProviderEvaluation {
  id: PaymentProviderId;
  name: string;
  region: string;
  merchantEligibilityNote: string;
  supportedMethods: PaymentMethodId[];
  supportsRecurring: boolean;
  settlementCurrencies: SupportedCurrencyCode[];
  connected: boolean;
  status: 'OPERATIONAL' | 'PARTIAL_CREDENTIALS' | 'NOT_CONNECTED';
  missingCredentials: string[];
  detail: string;
}

let runtimePricingConfig: PlanPricingConfigDoc = {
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

const idempotencyCache = new Map<string, { createdAt: number; payload: unknown }>();
const processedWebhookIds = new Set<string>();
const webhookAuditLog: WebhookEventRecord[] = [];
const settlementLedger: SettlementReportDoc[] = [];

const MAX_IDEMPOTENCY_ENTRIES = 500;
const MAX_PROCESSED_WEBHOOKS = 1000;
let lastFirestorePlanSyncAt = 0;

function recordIdempotency(key: string, payload: unknown) {
  const now = Date.now();
  if (idempotencyCache.size >= MAX_IDEMPOTENCY_ENTRIES) {
    for (const [k, v] of idempotencyCache.entries()) {
      if (now - v.createdAt >= 10 * 60_000) idempotencyCache.delete(k);
    }
    if (idempotencyCache.size >= MAX_IDEMPOTENCY_ENTRIES) {
      const oldest = idempotencyCache.keys().next().value;
      if (oldest) idempotencyCache.delete(oldest);
    }
  }
  idempotencyCache.set(key, { createdAt: now, payload });
}

function recordProcessedWebhookId(id: string) {
  if (processedWebhookIds.size >= MAX_PROCESSED_WEBHOOKS) {
    const oldest = processedWebhookIds.values().next().value;
    if (oldest) processedWebhookIds.delete(oldest);
  }
  processedWebhookIds.add(id);
}

function pushWebhookLog(entry: WebhookEventRecord) {
  webhookAuditLog.unshift(entry);
  if (webhookAuditLog.length > 50) webhookAuditLog.length = 50;
}

export function getRuntimePricingConfig(): PlanPricingConfigDoc {
  return { ...runtimePricingConfig };
}

export function updateRuntimePricingConfig(patch: Partial<PlanPricingConfigDoc>): PlanPricingConfigDoc {
  runtimePricingConfig = {
    ...runtimePricingConfig,
    ...patch,
  };
  // Keep tier definitions aligned with flat pricing fields
  const currentTiers = getTierDefinitions().map((tier) => {
    if (tier.id === 'BASIC') {
      return {
        ...tier,
        monthlyUsd: patch.basicMonthlyUsd ?? tier.monthlyUsd,
        annualUsd: patch.basicYearlyUsd ?? tier.annualUsd,
      };
    }
    if (tier.id === 'PREMIUM') {
      return {
        ...tier,
        monthlyUsd: patch.premiumMonthlyUsd ?? tier.monthlyUsd,
        annualUsd: patch.premiumYearlyUsd ?? tier.annualUsd,
      };
    }
    if (tier.id === 'ULTIMATE') {
      return {
        ...tier,
        monthlyUsd: patch.ultimateMonthlyUsd ?? patch.premiumPlusMonthlyUsd ?? tier.monthlyUsd,
        annualUsd: patch.ultimateYearlyUsd ?? patch.annualYearlyUsd ?? tier.annualUsd,
      };
    }
    return tier;
  });
  setTierDefinitions(currentTiers);
  lastFirestorePlanSyncAt = Date.now();
  return getRuntimePricingConfig();
}

export async function ensureFreshPricingFromFirestore(config: {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey?: string;
}): Promise<PlanPricingConfigDoc> {
  const now = Date.now();
  if (now - lastFirestorePlanSyncAt < 60_000) {
    return getRuntimePricingConfig();
  }
  lastFirestorePlanSyncAt = now;

  await syncPublicConfigFromFirestore(config).catch(() => {});

  try {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        config.projectId
      )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/systemConfig/plans`
    );
    if (config.apiKey) url.searchParams.set('key', config.apiKey);

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return getRuntimePricingConfig();

    const docJson = (await res.json()) as {
      fields?: Record<
        string,
        { stringValue?: string; booleanValue?: boolean; doubleValue?: number; integerValue?: string }
      >;
    };
    const f = docJson.fields;
    if (!f) return getRuntimePricingConfig();

    const num = (key: string, fallback: number) => {
      const v = f[key];
      if (!v) return fallback;
      if (typeof v.doubleValue === 'number') return v.doubleValue;
      if (typeof v.integerValue === 'string') return Number(v.integerValue);
      return fallback;
    };
    const str = (key: string, fallback: string) => f[key]?.stringValue ?? fallback;
    const bool = (key: string, fallback: boolean) =>
      typeof f[key]?.booleanValue === 'boolean' ? f[key]!.booleanValue! : fallback;

    const currency = str('defaultCurrency', runtimePricingConfig.defaultCurrency) as SupportedCurrencyCode;
    const settlementCurrency = str(
      'settlementCurrency',
      runtimePricingConfig.settlementCurrency
    ) as SupportedCurrencyCode;
    const schedule = str('settlementSchedule', runtimePricingConfig.settlementSchedule) as
      | 'DAILY'
      | 'WEEKLY'
      | 'MONTHLY';

    runtimePricingConfig = {
      ...runtimePricingConfig,
      defaultCurrency: CURRENCY_META[currency] ? currency : runtimePricingConfig.defaultCurrency,
      localizationEnabled: bool('localizationEnabled', runtimePricingConfig.localizationEnabled),
      basicMonthlyUsd: num('basicMonthlyUsd', runtimePricingConfig.basicMonthlyUsd ?? 4.99),
      basicYearlyUsd: num('basicYearlyUsd', runtimePricingConfig.basicYearlyUsd ?? 49.99),
      premiumMonthlyUsd: num('premiumMonthlyUsd', runtimePricingConfig.premiumMonthlyUsd),
      premiumYearlyUsd: num('premiumYearlyUsd', runtimePricingConfig.premiumYearlyUsd ?? 99.99),
      premiumPlusMonthlyUsd: num('premiumPlusMonthlyUsd', runtimePricingConfig.premiumPlusMonthlyUsd),
      ultimateMonthlyUsd: num(
        'ultimateMonthlyUsd',
        num('premiumPlusMonthlyUsd', runtimePricingConfig.ultimateMonthlyUsd ?? 14.99)
      ),
      ultimateYearlyUsd: num(
        'ultimateYearlyUsd',
        num('annualYearlyUsd', runtimePricingConfig.ultimateYearlyUsd ?? 149.99)
      ),
      annualYearlyUsd: num('annualYearlyUsd', runtimePricingConfig.annualYearlyUsd),
      defaultTaxRatePct: num('defaultTaxRatePct', runtimePricingConfig.defaultTaxRatePct),
      taxLabel: str('taxLabel', runtimePricingConfig.taxLabel),
      settlementCurrency: CURRENCY_META[settlementCurrency]
        ? settlementCurrency
        : runtimePricingConfig.settlementCurrency,
      settlementSchedule:
        schedule === 'DAILY' || schedule === 'WEEKLY' || schedule === 'MONTHLY'
          ? schedule
          : runtimePricingConfig.settlementSchedule,
      designatedBankLabel: str('designatedBankLabel', runtimePricingConfig.designatedBankLabel),
      merchantEligibilityVerified: bool(
        'merchantEligibilityVerified',
        runtimePricingConfig.merchantEligibilityVerified
      ),
      updatedByUid: str('updatedByUid', runtimePricingConfig.updatedByUid),
    };
  } catch {
    // Non-fatal fallback
  }

  return getRuntimePricingConfig();
}

export function roundCurrency(amount: number, currency: SupportedCurrencyCode): number {
  const decimals = CURRENCY_META[currency]?.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return Math.round(amount * factor) / factor;
}

export function convertUsdAmount(usd: number, currency: SupportedCurrencyCode): number {
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  return roundCurrency(usd * meta.rateFromUsd, currency);
}

export function buildInternationalPlans(config = runtimePricingConfig): SubscriptionPlanInfo[] {
  const defs = getTierDefinitions();
  return defs.map((def) => {
    const monthlyUsd =
      def.id === 'FREE'
        ? 0
        : def.id === 'BASIC'
        ? config.basicMonthlyUsd ?? def.monthlyUsd
        : def.id === 'PREMIUM'
        ? config.premiumMonthlyUsd ?? def.monthlyUsd
        : config.ultimateMonthlyUsd ?? def.monthlyUsd;
    const yearlyUsd =
      def.id === 'FREE'
        ? 0
        : def.id === 'BASIC'
        ? config.basicYearlyUsd ?? def.annualUsd
        : def.id === 'PREMIUM'
        ? config.premiumYearlyUsd ?? def.annualUsd
        : config.ultimateYearlyUsd ?? def.annualUsd;

    return {
      id: def.id,
      name: def.name,
      tagline: def.tagline,
      recommended: def.recommended,
      priceMonthlyUsd: monthlyUsd,
      priceYearlyUsd: yearlyUsd,
      priceKesApprox: def.id === 'FREE' ? 'Free Forever' : `$${monthlyUsd.toFixed(2)}/mo USD`,
      audience: def.audience,
      features: def.benefits,
      activeInPreview: def.id === 'FREE',
      limits: def.limits,
    };
  });
}

export function evaluatePaymentProviders(): PaymentProviderEvaluation[] {
  const stripeSecret = process.env.STRIPE_SECRET_KEY?.trim() || '';
  const stripeWebhook = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
  const stripeMissing: string[] = [];
  // Secret alone unlocks hosted card Checkout; webhook is strongly recommended for background renewals.
  if (!stripeSecret) stripeMissing.push('STRIPE_SECRET_KEY');
  if (!stripeWebhook) stripeMissing.push('STRIPE_WEBHOOK_SECRET');

  const paypalClient = process.env.PAYPAL_CLIENT_ID?.trim() || '';
  const paypalSecret = process.env.PAYPAL_CLIENT_SECRET?.trim() || '';
  const paypalWebhook = process.env.PAYPAL_WEBHOOK_ID?.trim() || '';
  const paypalMissing: string[] = [];
  if (!paypalClient) paypalMissing.push('PAYPAL_CLIENT_ID');
  if (!paypalSecret) paypalMissing.push('PAYPAL_CLIENT_SECRET');
  if (!paypalWebhook) paypalMissing.push('PAYPAL_WEBHOOK_ID');

  const paystackSecret = process.env.PAYSTACK_SECRET_KEY?.trim() || '';
  const paystackWebhook = process.env.PAYSTACK_WEBHOOK_SECRET?.trim() || '';
  const paystackMissing: string[] = [];
  if (!paystackSecret) paystackMissing.push('PAYSTACK_SECRET_KEY');
  if (!paystackWebhook) paystackMissing.push('PAYSTACK_WEBHOOK_SECRET');

  const stripeCheckoutReady = Boolean(stripeSecret);
  const stripeWebhookReady = Boolean(stripeWebhook);
  const stripeReady = stripeCheckoutReady; // live Visa/Mastercard Checkout needs the secret key
  const paypalReady = paypalMissing.length === 0;
  const paystackReady = paystackMissing.length === 0;
  // Preview billing remains as a non-card fallback unless explicitly disabled.
  // When Stripe is connected, checkout prefers Stripe for real card charges.
  const previewBillingEnabled =
    process.env.ANIVORA_PREVIEW_BILLING?.trim() === 'true' ||
    (!stripeReady &&
      !paypalReady &&
      !paystackReady &&
      process.env.ANIVORA_PREVIEW_BILLING?.trim() !== 'false');

  return [
    {
      id: 'anivora',
      name: 'ANIVORA Preview Billing',
      region: 'Global preview activations (no merchant bank required)',
      merchantEligibilityNote:
        'Non-card fallback for demos. Use Stripe for live Visa/Mastercard settlement and payouts.',
      supportedMethods: ['VISA', 'MASTERCARD', 'APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL'],
      supportsRecurring: true,
      settlementCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY'],
      connected: previewBillingEnabled,
      status: previewBillingEnabled ? 'OPERATIONAL' : 'NOT_CONNECTED',
      missingCredentials: [],
      detail: previewBillingEnabled
        ? stripeReady
          ? 'Preview fallback available; live card Checkout prefers Stripe.'
          : 'Preview billing active until Stripe/PayPal/Paystack secrets are configured.'
        : 'Disabled — live merchant gateways only.',
    },
    {
      id: 'stripe',
      name: 'Stripe Global Billing',
      region: 'International (45+ countries; merchant eligibility verified on onboarding)',
      merchantEligibilityNote:
        'Verify merchant legal entity and bank payout currency before enabling live charges. Use sk_live_ keys for real money.',
      supportedMethods: ['VISA', 'MASTERCARD', 'APPLE_PAY', 'GOOGLE_PAY'],
      supportsRecurring: true,
      settlementCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY'],
      connected: stripeReady,
      status: stripeReady ? 'OPERATIONAL' : 'NOT_CONNECTED',
      missingCredentials: [
        ...(!stripeSecret ? ['STRIPE_SECRET_KEY'] : []),
        ...(!stripeWebhook ? ['STRIPE_WEBHOOK_SECRET'] : []),
      ],
      detail: stripeReady
        ? stripeWebhookReady
          ? 'Live Stripe Checkout + signed webhooks configured for Visa/Mastercard/Apple Pay/Google Pay.'
          : 'Live Stripe Checkout ready (STRIPE_SECRET_KEY). Add STRIPE_WEBHOOK_SECRET for renewal webhooks; return-URL confirm still activates memberships.'
        : 'Add STRIPE_SECRET_KEY (sk_live_… for real charges, sk_test_… for sandbox) to enable card payments.',
    },
    {
      id: 'paypal',
      name: 'PayPal Commerce Platform',
      region: 'Global (200+ markets; subject to PayPal Business account verification)',
      merchantEligibilityNote:
        'Supports PayPal Wallet plus Visa/Mastercard guest checkout where eligible.',
      supportedMethods: ['PAYPAL', 'VISA', 'MASTERCARD'],
      supportsRecurring: true,
      settlementCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
      connected: paypalReady,
      status: paypalReady
        ? 'OPERATIONAL'
        : paypalMissing.length < 3
        ? 'PARTIAL_CREDENTIALS'
        : 'NOT_CONNECTED',
      detail: paypalReady
        ? 'PayPal OAuth2 client and webhook verifier configured for hosted approval.'
        : `Requires ${paypalMissing.join(', ')} before PayPal checkout can activate.`,
      missingCredentials: paypalMissing,
    },
    {
      id: 'paystack',
      name: 'Paystack Regional Card & Wallet Adapter',
      region: 'Optional Regional Fallback (Select African & global Visa/Mastercard markets)',
      merchantEligibilityNote:
        'Secondary replaceable adapter — never prioritized ahead of international Visa/Mastercard.',
      supportedMethods: ['VISA', 'MASTERCARD'],
      supportsRecurring: true,
      settlementCurrencies: ['USD'],
      connected: paystackReady,
      status: paystackReady
        ? 'OPERATIONAL'
        : paystackMissing.length < 2
        ? 'PARTIAL_CREDENTIALS'
        : 'NOT_CONNECTED',
      missingCredentials: paystackMissing,
      detail: paystackReady
        ? 'Paystack secret and HMAC-SHA512 webhook verifier configured.'
        : `Requires ${paystackMissing.join(', ')} if enabled as a regional Visa/Mastercard adapter.`,
    },
  ];
}

export function getMethodAvailability(countryCode = 'US') {
  const providers = evaluatePaymentProviders();
  const anyCardReady = providers.some(
    (p) => p.connected && (p.supportedMethods.includes('VISA') || p.supportedMethods.includes('MASTERCARD'))
  );
  const stripeConnected = providers.find((p) => p.id === 'stripe')?.connected ?? false;
  const paypalConnected = providers.find((p) => p.id === 'paypal')?.connected ?? false;
  const anivoraConnected = providers.find((p) => p.id === 'anivora')?.connected ?? false;
  const defaultProvider: PaymentProviderId = stripeConnected
    ? 'stripe'
    : paypalConnected
      ? 'paypal'
      : anivoraConnected
        ? 'anivora'
        : 'stripe';
  const upperCountry = countryCode.toUpperCase();

  return [
    {
      id: 'VISA' as PaymentMethodId,
      label: 'Visa',
      tier: 'PRIMARY' as const,
      recommendedProvider: defaultProvider,
      supportedInCountry: true,
      processorReady: anyCardReady,
      note: stripeConnected
        ? 'Credit, debit & international Visa cards via hosted 3D Secure checkout.'
        : 'Preview activation via ANIVORA billing (live card processors optional).',
    },
    {
      id: 'MASTERCARD' as PaymentMethodId,
      label: 'Mastercard',
      tier: 'PRIMARY' as const,
      recommendedProvider: defaultProvider,
      supportedInCountry: true,
      processorReady: anyCardReady,
      note: stripeConnected
        ? 'Credit, debit & international Mastercard via hosted 3D Secure checkout.'
        : 'Preview activation via ANIVORA billing (live card processors optional).',
    },
    {
      id: 'APPLE_PAY' as PaymentMethodId,
      label: 'Apple Pay',
      tier: 'SECONDARY' as const,
      recommendedProvider: (stripeConnected ? 'stripe' : defaultProvider) as PaymentProviderId,
      supportedInCountry: upperCountry !== 'CN',
      processorReady: stripeConnected || anivoraConnected,
      requiresAppleDevice: true,
      note: 'Available on eligible Safari / iOS / macOS devices when a card processor is ready.',
    },
    {
      id: 'GOOGLE_PAY' as PaymentMethodId,
      label: 'Google Pay',
      tier: 'SECONDARY' as const,
      recommendedProvider: (stripeConnected ? 'stripe' : defaultProvider) as PaymentProviderId,
      supportedInCountry: upperCountry !== 'CN',
      processorReady: stripeConnected || anivoraConnected,
      note: 'Available on supported browsers and Android devices via verified card processor.',
    },
    {
      id: 'PAYPAL' as PaymentMethodId,
      label: 'PayPal',
      tier: 'SECONDARY' as const,
      recommendedProvider: (paypalConnected ? 'paypal' : defaultProvider) as PaymentProviderId,
      supportedInCountry: true,
      processorReady: paypalConnected || anivoraConnected,
      note: paypalConnected
        ? 'PayPal balance, linked bank, or PayPal recurring billing agreement.'
        : 'Preview activation via ANIVORA billing when PayPal secrets are not configured.',
    },
  ];
}

export function calculateOrderQuote(input: {
  planTier: PlanTier;
  billingInterval?: BillingInterval;
  promoCode?: string;
  currency?: SupportedCurrencyCode;
  countryCode?: string;
}) {
  const cfg = runtimePricingConfig;
  const currency: SupportedCurrencyCode =
    cfg.localizationEnabled && input.currency && CURRENCY_META[input.currency]
      ? input.currency
      : cfg.defaultCurrency;

  const tier = normalizePlanTier(input.planTier);
  const billingInterval: BillingInterval = input.billingInterval === 'YEAR' ? 'YEAR' : 'MONTH';
  const def = getTierDefinition(tier, getTierDefinitions());

  let baseUsd = 0;
  if (tier === 'BASIC') {
    baseUsd = billingInterval === 'YEAR' ? cfg.basicYearlyUsd ?? def.annualUsd : cfg.basicMonthlyUsd ?? def.monthlyUsd;
  } else if (tier === 'PREMIUM') {
    baseUsd = billingInterval === 'YEAR' ? cfg.premiumYearlyUsd ?? def.annualUsd : cfg.premiumMonthlyUsd ?? def.monthlyUsd;
  } else if (tier === 'ULTIMATE') {
    baseUsd =
      billingInterval === 'YEAR'
        ? cfg.ultimateYearlyUsd ?? cfg.annualYearlyUsd ?? def.annualUsd
        : cfg.ultimateMonthlyUsd ?? cfg.premiumPlusMonthlyUsd ?? def.monthlyUsd;
  }

  const listSubtotal = convertUsdAmount(baseUsd, currency);
  const promoCheck = validatePromoCode(input.promoCode, tier);
  const discountPct = promoCheck.valid && promoCheck.promo ? promoCheck.promo.discountPct : 0;
  const discountAmount = roundCurrency((listSubtotal * discountPct) / 100, currency);
  const subtotalAmount = roundCurrency(Math.max(0, listSubtotal - discountAmount), currency);

  const country = (input.countryCode || 'US').toUpperCase();
  const regional = REGIONAL_TAX_RATES[country];
  const taxRatePct = regional ? regional.ratePct : cfg.defaultTaxRatePct;
  const taxLabel = regional ? regional.label : cfg.taxLabel;
  const taxAmount = roundCurrency((subtotalAmount * taxRatePct) / 100, currency);
  const totalAmount = roundCurrency(subtotalAmount + taxAmount, currency);

  return {
    planTier: tier,
    currency,
    currencySymbol: CURRENCY_META[currency].symbol,
    billingInterval,
    subtotalUsd: baseUsd,
    listSubtotalAmount: listSubtotal,
    promoCodeApplied: promoCheck.valid && promoCheck.promo ? promoCheck.promo.code : null,
    promoError: input.promoCode && !promoCheck.valid ? promoCheck.reason || 'Invalid promo code.' : null,
    discountPct,
    discountAmount,
    subtotalAmount,
    taxRatePct,
    taxLabel,
    taxAmount,
    totalAmount,
  };
}

export async function createHostedCheckoutSession(params: {
  uid: string;
  email?: string;
  billingName: string;
  countryCode: string;
  postalCode?: string;
  planTier: PlanTier;
  billingInterval?: BillingInterval;
  promoCode?: string;
  paymentMethod: PaymentMethodId;
  provider?: PaymentProviderId;
  currency?: SupportedCurrencyCode;
  idempotencyKey: string;
  originUrl: string;
}) {
  const normalizedTier = normalizePlanTier(params.planTier);
  const billingInterval: BillingInterval = params.billingInterval === 'YEAR' ? 'YEAR' : 'MONTH';

  if (normalizedTier === 'FREE') {
    return {
      ok: false as const,
      httpStatus: 400,
      code: 'FREE_TIER_NO_CHECKOUT',
      error: 'Free Membership does not require commercial payment checkout.',
    };
  }

  const existingIdem = idempotencyCache.get(`${params.uid}:${params.idempotencyKey}`);
  if (existingIdem && Date.now() - existingIdem.createdAt < 10 * 60_000) {
    return {
      ok: true as const,
      httpStatus: 200,
      replayed: true,
      ...(existingIdem.payload as Record<string, unknown>),
    };
  }

  const providers = evaluatePaymentProviders();
  const anivoraReady = providers.find((p) => p.id === 'anivora')?.connected ?? false;
  const stripeReady = providers.find((p) => p.id === 'stripe')?.connected ?? false;
  const paypalReady = providers.find((p) => p.id === 'paypal')?.connected ?? false;
  const requested = params.provider;
  const chosenProviderId: PaymentProviderId =
    requested ||
    (params.paymentMethod === 'PAYPAL'
      ? paypalReady
        ? 'paypal'
        : anivoraReady
          ? 'anivora'
          : 'paypal'
      : stripeReady
        ? 'stripe'
        : anivoraReady
          ? 'anivora'
          : 'stripe');
  const providerInfo = providers.find((p) => p.id === chosenProviderId);

  if (!providerInfo || !providerInfo.supportedMethods.includes(params.paymentMethod)) {
    return {
      ok: false as const,
      httpStatus: 400,
      code: 'UNSUPPORTED_METHOD_FOR_PROVIDER',
      error: `${params.paymentMethod} is not supported by ${chosenProviderId}.`,
    };
  }

  if (!providerInfo.connected) {
    return {
      ok: false as const,
      httpStatus: 503,
      code: 'GATEWAY_NOT_CONNECTED',
      provider: chosenProviderId,
      missingCredentials: providerInfo.missingCredentials,
      error: `${providerInfo.name} is NOT_CONNECTED. Merchant onboarding & server credentials (${providerInfo.missingCredentials.join(
        ', '
      )}) must be configured before initiating live payments.`,
    };
  }

  const quote = calculateOrderQuote({
    planTier: normalizedTier,
    billingInterval,
    promoCode: params.promoCode,
    currency: params.currency,
    countryCode: params.countryCode,
  });

  if (chosenProviderId === 'anivora') {
    const nowIso = new Date().toISOString();
    // Embed plan + interval in the session id so confirm works across serverless instances.
    const txId = `tx-anivora-${normalizedTier}-${quote.billingInterval}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    const invoiceNumber = `INV-ANIVORA-${Date.now().toString(36).toUpperCase()}`;
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + (quote.billingInterval === 'YEAR' ? 12 : 1));

    const transactions = getTransactionsMap();
    const invoices = getInvoicesMap();
    const subscriptions = getSubscriptionsMap();

    transactions[txId] = {
      id: txId,
      uid: params.uid,
      username: params.email?.split('@')[0],
      planTier: normalizedTier,
      billingInterval: quote.billingInterval,
      promoCode: quote.promoCodeApplied || undefined,
      discountAmount: quote.discountAmount || undefined,
      provider: 'anivora',
      providerSessionId: `anivora-${params.idempotencyKey}`,
      paymentMethod: params.paymentMethod,
      currency: quote.currency,
      subtotalAmount: quote.subtotalAmount,
      taxAmount: quote.taxAmount,
      totalAmount: quote.totalAmount,
      processingFeeUsd: 0,
      status: 'SUCCEEDED',
      idempotencyKey: params.idempotencyKey,
      invoiceNumber,
      countryCode: params.countryCode.toUpperCase(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    invoices[invoiceNumber] = {
      id: invoiceNumber,
      invoiceNumber,
      uid: params.uid,
      transactionId: txId,
      planTier: normalizedTier,
      paymentMethod: params.paymentMethod,
      currency: quote.currency,
      subtotalAmount: quote.subtotalAmount,
      taxAmount: quote.taxAmount,
      totalAmount: quote.totalAmount,
      status: 'PAID',
      issuedAt: nowIso,
      billingName: params.billingName,
      billingCountry: params.countryCode.toUpperCase(),
    };

    subscriptions[params.uid] = {
      id: `sub-${params.uid}`,
      uid: params.uid,
      planTier: normalizedTier,
      provider: 'anivora',
      providerSubscriptionId: `anivora-sub-${params.uid}`,
      paymentMethod: params.paymentMethod,
      status: 'ACTIVE',
      cancelAtPeriodEnd: false,
      currency: quote.currency,
      amount: quote.totalAmount,
      billingInterval: quote.billingInterval,
      currentPeriodStart: nowIso,
      currentPeriodEnd: periodEnd.toISOString(),
      updatedAt: nowIso,
    };

    setAdminUserSubscriptionControl({
      uid: params.uid,
      action: 'SET_TIER',
      planTier: normalizedTier,
      periodDays: quote.billingInterval === 'YEAR' ? 365 : 31,
      reason: 'ANIVORA Preview Billing activation',
      actorUid: 'system:anivora-preview-billing',
    });
    persistBillingState();

    const payload = {
      ok: true as const,
      httpStatus: 200,
      provider: 'anivora' as const,
      activated: true,
      checkoutUrl: `${params.originUrl}/?checkout=success&provider=anivora&session_id=${encodeURIComponent(txId)}`,
      sessionId: txId,
      invoiceNumber,
      planTier: normalizedTier,
      billingInterval: quote.billingInterval,
      quote,
    };
    recordIdempotency(`${params.uid}:${params.idempotencyKey}`, payload);
    return payload;
  }

  if (chosenProviderId === 'stripe') {
    const stripeKey = process.env.STRIPE_SECRET_KEY!.trim();
    const decimals = CURRENCY_META[quote.currency].decimals;
    const unitAmount = Math.round(quote.totalAmount * Math.pow(10, decimals));
    const interval = quote.billingInterval === 'YEAR' ? 'year' : 'month';
    const isLiveMoney = stripeKey.startsWith('sk_live_');

    const form = new URLSearchParams();
    form.set('mode', 'subscription');
    form.set('success_url', `${params.originUrl}/?checkout=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}`);
    form.set('cancel_url', `${params.originUrl}/?checkout=cancelled&provider=stripe`);
    form.set('client_reference_id', params.uid);
    if (params.email) form.set('customer_email', params.email);
    // Card unlocks Visa/Mastercard; Apple Pay / Google Pay appear automatically on eligible devices.
    form.set('payment_method_types[0]', 'card');
    form.set('billing_address_collection', 'required');
    form.set('allow_promotion_codes', 'true');
    form.set('line_items[0][price_data][currency]', quote.currency.toLowerCase());
    form.set('line_items[0][price_data][unit_amount]', String(unitAmount));
    form.set('line_items[0][price_data][recurring][interval]', interval);
    form.set(
      'line_items[0][price_data][product_data][name]',
      `ANIVORA ${normalizedTier} (${quote.billingInterval})`
    );
    form.set(
      'line_items[0][price_data][product_data][description]',
      isLiveMoney
        ? 'Live ANIVORA membership subscription'
        : 'ANIVORA membership subscription (Stripe test mode)'
    );
    form.set('line_items[0][quantity]', '1');
    form.set('metadata[uid]', params.uid);
    form.set('metadata[planTier]', normalizedTier);
    form.set('metadata[billingInterval]', quote.billingInterval);
    form.set('metadata[currency]', quote.currency);
    if (quote.promoCodeApplied) form.set('metadata[promoCode]', quote.promoCodeApplied);
    form.set('metadata[paymentMethod]', params.paymentMethod);
    form.set('metadata[countryCode]', params.countryCode.toUpperCase());
    form.set('metadata[subtotalAmount]', String(quote.subtotalAmount));
    form.set('metadata[taxAmount]', String(quote.taxAmount));
    form.set('metadata[discountAmount]', String(quote.discountAmount));
    form.set('metadata[idempotencyKey]', params.idempotencyKey);
    form.set('subscription_data[metadata][uid]', params.uid);
    form.set('subscription_data[metadata][planTier]', normalizedTier);
    form.set('subscription_data[metadata][billingInterval]', quote.billingInterval);

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': params.idempotencyKey,
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10_000),
    });

    const stripeJson = (await stripeRes.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };

    if (!stripeRes.ok || !stripeJson.url || !stripeJson.id) {
      return {
        ok: false as const,
        httpStatus: 502,
        code: 'PROVIDER_SESSION_FAILED',
        error: stripeJson.error?.message || 'Stripe rejected hosted checkout session creation.',
      };
    }

    const txId = `tx-${stripeJson.id.slice(0, 28)}`;
    const transactions = getTransactionsMap();
    transactions[txId] = {
      id: txId,
      uid: params.uid,
      username: params.billingName,
      planTier: normalizedTier,
      billingInterval: quote.billingInterval,
      promoCode: quote.promoCodeApplied || undefined,
      discountAmount: quote.discountAmount,
      provider: 'stripe',
      providerSessionId: stripeJson.id,
      paymentMethod: params.paymentMethod,
      currency: quote.currency,
      subtotalAmount: quote.subtotalAmount,
      taxAmount: quote.taxAmount,
      totalAmount: quote.totalAmount,
      processingFeeUsd: 0,
      status: 'PENDING',
      idempotencyKey: params.idempotencyKey,
      countryCode: params.countryCode.toUpperCase(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    persistBillingState();

    const payload = {
      provider: 'stripe',
      sessionId: stripeJson.id,
      checkoutUrl: stripeJson.url,
      liveMode: isLiveMoney,
      quote,
      replayed: false,
    };
    recordIdempotency(`${params.uid}:${params.idempotencyKey}`, payload);

    return { ok: true as const, httpStatus: 200, ...payload };
  }

  if (chosenProviderId === 'paypal') {
    const mode = process.env.PAYPAL_MODE === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
    const authToken = Buffer.from(
      `${process.env.PAYPAL_CLIENT_ID!.trim()}:${process.env.PAYPAL_CLIENT_SECRET!.trim()}`
    ).toString('base64');

    const tokenRes = await fetch(`${mode}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(10_000),
    });
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      return {
        ok: false as const,
        httpStatus: 502,
        code: 'PAYPAL_AUTH_FAILED',
        error: 'Unable to authenticate with PayPal Commerce API.',
      };
    }

    const orderRes = await fetch(`${mode}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': params.idempotencyKey,
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            custom_id: `${params.uid}|${normalizedTier}|${params.paymentMethod}|${quote.billingInterval}`,
            description: `ANIVORA ${normalizedTier} (${quote.billingInterval})`,
            amount: {
              currency_code: quote.currency,
              value: quote.totalAmount.toFixed(CURRENCY_META[quote.currency].decimals),
            },
          },
        ],
        application_context: {
          brand_name: 'ANIVORA',
          return_url: `${params.originUrl}/?checkout=success&provider=paypal`,
          cancel_url: `${params.originUrl}/?checkout=cancelled&provider=paypal`,
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const orderJson = (await orderRes.json()) as {
      id?: string;
      links?: { rel: string; href: string }[];
      message?: string;
    };
    const approveLink = orderJson.links?.find((l) => l.rel === 'approve')?.href;
    if (!orderRes.ok || !orderJson.id || !approveLink) {
      return {
        ok: false as const,
        httpStatus: 502,
        code: 'PAYPAL_ORDER_FAILED',
        error: orderJson.message || 'PayPal rejected checkout order creation.',
      };
    }

    const payload = {
      provider: 'paypal',
      sessionId: orderJson.id,
      checkoutUrl: approveLink,
      quote,
      replayed: false,
    };
    recordIdempotency(`${params.uid}:${params.idempotencyKey}`, payload);
    return { ok: true as const, httpStatus: 200, ...payload };
  }

  // Paystack regional adapter
  const paystackMinorFactor = Math.pow(10, CURRENCY_META[quote.currency].decimals);
  const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY!.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email || 'billing@anivora.app',
      amount: Math.round(quote.totalAmount * paystackMinorFactor),
      currency: quote.currency,
      reference: `anv_${params.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)}`,
      callback_url: `${params.originUrl}/?checkout=success&provider=paystack`,
      metadata: {
        uid: params.uid,
        planTier: normalizedTier,
        billingInterval: quote.billingInterval,
        promoCode: quote.promoCodeApplied || undefined,
        paymentMethod: params.paymentMethod,
        countryCode: params.countryCode.toUpperCase(),
        currency: quote.currency,
        subtotalAmount: String(quote.subtotalAmount),
        taxAmount: String(quote.taxAmount),
        discountAmount: String(quote.discountAmount),
        idempotencyKey: params.idempotencyKey,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const paystackJson = (await paystackRes.json()) as {
    status?: boolean;
    message?: string;
    data?: { authorization_url?: string; reference?: string };
  };
  if (!paystackRes.ok || !paystackJson.status || !paystackJson.data?.authorization_url) {
    return {
      ok: false as const,
      httpStatus: 502,
      code: 'PAYSTACK_INIT_FAILED',
      error: paystackJson.message || 'Paystack rejected checkout initialization.',
    };
  }

  const payload = {
    provider: 'paystack',
    sessionId: paystackJson.data.reference || params.idempotencyKey,
    checkoutUrl: paystackJson.data.authorization_url,
    quote,
    replayed: false,
  };
  recordIdempotency(`${params.uid}:${params.idempotencyKey}`, payload);
  return { ok: true as const, httpStatus: 200, ...payload };
}

/**
 * Confirm a hosted Stripe Checkout session after the browser returns from Stripe.
 * Activates membership immediately even when webhooks are delayed or not yet configured.
 */
export async function confirmHostedCheckoutSession(params: {
  uid: string;
  provider: PaymentProviderId;
  sessionId: string;
}) {
  if (params.provider === 'anivora') {
    const transactions = getTransactionsMap();
    const tx = Object.values(transactions).find(
      (t) => t.uid === params.uid && (t.id === params.sessionId || t.providerSessionId === params.sessionId)
    );
    if (tx) {
      return {
        ok: true as const,
        httpStatus: 200,
        provider: 'anivora' as const,
        activated: tx.status === 'SUCCEEDED',
        planTier: tx.planTier,
        sessionId: params.sessionId,
      };
    }

    // Vercel serverless: in-memory tx from session create may be gone.
    // Session ids encode plan + interval: tx-anivora-{TIER}-{MONTH|YEAR}-{ts}-{rand}
    const parts = params.sessionId.split('-');
    // ["tx","anivora",TIER,INTERVAL,ts,rand] — TIER may be PREMIUM_PLUS etc.
    if (parts[0] !== 'tx' || parts[1] !== 'anivora' || parts.length < 5) {
      return {
        ok: false as const,
        httpStatus: 404,
        error: 'Preview checkout session was not found.',
      };
    }
    const intervalToken = parts[parts.length - 3];
    const tierToken = parts.slice(2, parts.length - 3).join('-');
    const planTier = normalizePlanTier(tierToken || 'BASIC');
    const billingInterval: BillingInterval =
      intervalToken === 'YEAR' ? 'YEAR' : 'MONTH';

    setAdminUserSubscriptionControl({
      uid: params.uid,
      action: 'SET_TIER',
      planTier,
      periodDays: billingInterval === 'YEAR' ? 365 : 31,
      reason: 'ANIVORA Preview Billing confirm (serverless replay)',
      actorUid: 'system:anivora-preview-billing',
    });
    persistBillingState();

    return {
      ok: true as const,
      httpStatus: 200,
      provider: 'anivora' as const,
      activated: true,
      planTier,
      sessionId: params.sessionId,
    };
  }

  if (params.provider === 'stripe') {
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      return {
        ok: false as const,
        httpStatus: 503,
        error: 'STRIPE_SECRET_KEY is not configured on the server.',
      };
    }
    if (!params.sessionId.startsWith('cs_')) {
      return {
        ok: false as const,
        httpStatus: 400,
        error: 'Invalid Stripe Checkout session id.',
      };
    }

    const sessionRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(params.sessionId)}`,
      {
        headers: { Authorization: `Bearer ${stripeKey}` },
        signal: AbortSignal.timeout(10_000),
      }
    );
    const session = (await sessionRes.json()) as {
      id?: string;
      status?: string;
      payment_status?: string;
      mode?: string;
      client_reference_id?: string;
      subscription?: string | { id?: string };
      amount_total?: number;
      currency?: string;
      metadata?: Record<string, string>;
      error?: { message?: string };
    };

    if (!sessionRes.ok || !session.id) {
      return {
        ok: false as const,
        httpStatus: 502,
        error: session.error?.message || 'Unable to retrieve Stripe Checkout session.',
      };
    }

    const sessionUid = String(session.client_reference_id || session.metadata?.uid || '');
    if (sessionUid && sessionUid !== params.uid) {
      return {
        ok: false as const,
        httpStatus: 403,
        error: 'Checkout session does not belong to this signed-in account.',
      };
    }

    const paid =
      session.payment_status === 'paid' ||
      session.status === 'complete' ||
      session.payment_status === 'no_payment_required';

    if (!paid) {
      return {
        ok: false as const,
        httpStatus: 402,
        error: `Stripe reports payment_status=${session.payment_status || 'unknown'}. Membership was not activated.`,
        paymentStatus: session.payment_status,
      };
    }

    applyVerifiedProviderEvent('stripe', 'checkout.session.completed', {
      id: session.id,
      client_reference_id: session.client_reference_id,
      amount_total: session.amount_total,
      currency: session.currency,
      metadata: session.metadata || {},
      subscription:
        typeof session.subscription === 'string'
          ? session.subscription
          : session.subscription?.id || '',
    });

    const planTier = normalizePlanTier(session.metadata?.planTier || 'PREMIUM');
    setAdminUserSubscriptionControl({
      uid: params.uid,
      action: 'SET_TIER',
      planTier,
      periodDays: session.metadata?.billingInterval === 'YEAR' ? 365 : 31,
      reason: 'Stripe Checkout return-URL confirmation',
      actorUid: 'system:stripe-checkout-confirm',
    });

    // Mark any pending transaction for this session as succeeded when present.
    const transactions = getTransactionsMap();
    for (const [id, tx] of Object.entries(transactions)) {
      if (tx.uid === params.uid && tx.providerSessionId === session.id && tx.status === 'PENDING') {
        transactions[id] = {
          ...tx,
          status: 'SUCCEEDED',
          updatedAt: new Date().toISOString(),
        };
      }
    }
    persistBillingState();

    return {
      ok: true as const,
      httpStatus: 200,
      provider: 'stripe' as const,
      activated: true,
      liveMode: stripeKey.startsWith('sk_live_'),
      planTier,
      sessionId: session.id,
      paymentStatus: session.payment_status,
    };
  }

  if (params.provider === 'paypal' || params.provider === 'paystack') {
    return {
      ok: true as const,
      httpStatus: 200,
      provider: params.provider,
      activated: false,
      pendingWebhook: true,
      sessionId: params.sessionId,
      message:
        'Return received. Final activation completes when the payment processor webhook is verified.',
    };
  }

  return {
    ok: false as const,
    httpStatus: 400,
    error: 'Unsupported checkout provider for confirmation.',
  };
}

function safeCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function verifyAndProcessWebhook(params: {
  provider: PaymentProviderId;
  rawBody: Buffer;
  headers: Record<string, string | string[] | undefined>;
}) {
  const nowIso = new Date().toISOString();
  const rawStr = params.rawBody.toString('utf8');

  if (params.provider === 'stripe') {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    const sigHeader = String(params.headers['stripe-signature'] || '');
    if (!secret || !sigHeader) {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'stripe',
        eventType: 'unknown',
        signatureVerified: false,
        idempotentDuplicate: false,
        status: 'REJECTED',
        detail: !secret
          ? 'STRIPE_WEBHOOK_SECRET not configured on server.'
          : 'Missing Stripe-Signature header.',
        receivedAt: nowIso,
      });
      return {
        ok: false as const,
        httpStatus: 401,
        error: 'Webhook signature verification failed.',
      };
    }

    const parts = Object.fromEntries(
      sigHeader.split(',').map((kv) => {
        const [k, ...rest] = kv.split('=');
        return [k.trim(), rest.join('=').trim()];
      })
    );
    const timestamp = Number(parts.t || 0);
    const v1 = parts.v1 || '';
    const ageSec = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${rawStr}`)
      .digest('hex');

    if (!timestamp || !v1 || ageSec > 300 || !safeCompareHex(v1, expected)) {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'stripe',
        eventType: 'signature_invalid',
        signatureVerified: false,
        idempotentDuplicate: false,
        status: 'REJECTED',
        detail: 'Invalid or expired Stripe HMAC-SHA256 signature.',
        receivedAt: nowIso,
      });
      return {
        ok: false as const,
        httpStatus: 401,
        error: 'Invalid Stripe webhook signature.',
      };
    }

    let event: { id?: string; type?: string; data?: { object?: Record<string, unknown> } };
    try {
      event = JSON.parse(rawStr);
    } catch {
      return { ok: false as const, httpStatus: 400, error: 'Malformed JSON payload.' };
    }

    const eventId = `stripe:${String(event.id || Date.now())}`;
    if (processedWebhookIds.has(eventId)) {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'stripe',
        eventType: String(event.type || 'unknown'),
        signatureVerified: true,
        idempotentDuplicate: true,
        status: 'IGNORED',
        detail: `Duplicate event ${eventId} ignored idempotently.`,
        receivedAt: nowIso,
      });
      return { ok: true as const, duplicate: true };
    }

    recordProcessedWebhookId(eventId);
    applyVerifiedProviderEvent('stripe', String(event.type || ''), event.data?.object || {});
    pushWebhookLog({
      id: `wh-${Date.now()}`,
      provider: 'stripe',
      eventType: String(event.type || 'unknown'),
      signatureVerified: true,
      idempotentDuplicate: false,
      status: 'PROCESSED',
      detail: `Verified and processed Stripe event ${eventId}.`,
      receivedAt: nowIso,
    });
    return { ok: true as const, duplicate: false };
  }

  if (params.provider === 'paystack') {
    const secret = process.env.PAYSTACK_WEBHOOK_SECRET?.trim() || process.env.PAYSTACK_SECRET_KEY?.trim();
    const sig = String(params.headers['x-paystack-signature'] || '');
    if (!secret || !sig) {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'paystack',
        eventType: 'unknown',
        signatureVerified: false,
        idempotentDuplicate: false,
        status: 'REJECTED',
        detail: 'Missing Paystack webhook secret or x-paystack-signature header.',
        receivedAt: nowIso,
      });
      return { ok: false as const, httpStatus: 401, error: 'Webhook signature verification failed.' };
    }

    const expected = crypto.createHmac('sha512', secret).update(rawStr).digest('hex');
    if (!safeCompareHex(sig, expected)) {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'paystack',
        eventType: 'signature_invalid',
        signatureVerified: false,
        idempotentDuplicate: false,
        status: 'REJECTED',
        detail: 'Invalid Paystack HMAC-SHA512 signature.',
        receivedAt: nowIso,
      });
      return { ok: false as const, httpStatus: 401, error: 'Invalid Paystack webhook signature.' };
    }

    let event: { event?: string; data?: Record<string, unknown> };
    try {
      event = JSON.parse(rawStr);
    } catch {
      return { ok: false as const, httpStatus: 400, error: 'Malformed JSON payload.' };
    }

    const ref = `paystack:${String((event.data?.reference as string) || Date.now())}`;
    if (processedWebhookIds.has(ref)) {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'paystack',
        eventType: String(event.event || 'unknown'),
        signatureVerified: true,
        idempotentDuplicate: true,
        status: 'IGNORED',
        detail: `Duplicate Paystack reference ${ref} ignored idempotently.`,
        receivedAt: nowIso,
      });
      return { ok: true as const, duplicate: true };
    }
    recordProcessedWebhookId(ref);
    applyVerifiedProviderEvent('paystack', String(event.event || ''), event.data || {});
    pushWebhookLog({
      id: `wh-${Date.now()}`,
      provider: 'paystack',
      eventType: String(event.event || 'unknown'),
      signatureVerified: true,
      idempotentDuplicate: false,
      status: 'PROCESSED',
      detail: `Verified and processed Paystack reference ${ref}.`,
      receivedAt: nowIso,
    });
    return { ok: true as const, duplicate: false };
  }

  // PayPal requires PAYPAL_WEBHOOK_ID, OAuth credentials, and all transmission signature headers
  const paypalWebhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
  const paypalClientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const paypalSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  const transmissionId = String(params.headers['paypal-transmission-id'] || '');
  const transmissionTime = String(params.headers['paypal-transmission-time'] || '');
  const certUrl = String(params.headers['paypal-cert-url'] || '');
  const authAlgo = String(params.headers['paypal-auth-algo'] || '');
  const transmissionSig = String(params.headers['paypal-transmission-sig'] || '');

  if (
    !paypalWebhookId ||
    !paypalClientId ||
    !paypalSecret ||
    !transmissionId ||
    !transmissionTime ||
    !certUrl ||
    !authAlgo ||
    !transmissionSig
  ) {
    pushWebhookLog({
      id: `wh-${Date.now()}`,
      provider: 'paypal',
      eventType: 'unknown',
      signatureVerified: false,
      idempotentDuplicate: false,
      status: 'REJECTED',
      detail: 'Missing PayPal webhook credentials or required transmission verification headers.',
      receivedAt: nowIso,
    });
    return { ok: false as const, httpStatus: 401, error: 'PayPal webhook verification failed.' };
  }

  let event: { id?: string; event_type?: string; resource?: Record<string, unknown> };
  try {
    event = JSON.parse(rawStr);
  } catch {
    return { ok: false as const, httpStatus: 400, error: 'Malformed JSON payload.' };
  }

  const mode = process.env.PAYPAL_MODE === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  try {
    const basicAuth = Buffer.from(`${paypalClientId}:${paypalSecret}`).toString('base64');
    const tokenRes = await fetch(`${mode}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(8000),
    });
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error('Unable to authenticate PayPal webhook verifier.');
    }

    const verifyRes = await fetch(`${mode}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_algo: authAlgo,
        cert_url: certUrl,
        transmission_id: transmissionId,
        transmission_sig: transmissionSig,
        transmission_time: transmissionTime,
        webhook_id: paypalWebhookId,
        webhook_event: event,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const verifyJson = (await verifyRes.json()) as { verification_status?: string };
    if (!verifyRes.ok || verifyJson.verification_status !== 'SUCCESS') {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'paypal',
        eventType: String(event.event_type || 'signature_invalid'),
        signatureVerified: false,
        idempotentDuplicate: false,
        status: 'REJECTED',
        detail: 'PayPal verify-webhook-signature did not return SUCCESS.',
        receivedAt: nowIso,
      });
      return { ok: false as const, httpStatus: 401, error: 'Invalid PayPal webhook signature.' };
    }

    const eventId = `paypal:${String(event.id || transmissionId)}`;
    if (processedWebhookIds.has(eventId)) {
      pushWebhookLog({
        id: `wh-${Date.now()}`,
        provider: 'paypal',
        eventType: String(event.event_type || 'unknown'),
        signatureVerified: true,
        idempotentDuplicate: true,
        status: 'IGNORED',
        detail: `Duplicate PayPal event ${eventId} ignored idempotently.`,
        receivedAt: nowIso,
      });
      return { ok: true as const, duplicate: true };
    }

    recordProcessedWebhookId(eventId);
    applyVerifiedProviderEvent('paypal', String(event.event_type || ''), event.resource || {});
    pushWebhookLog({
      id: `wh-${Date.now()}`,
      provider: 'paypal',
      eventType: String(event.event_type || 'unknown'),
      signatureVerified: true,
      idempotentDuplicate: false,
      status: 'PROCESSED',
      detail: `Verified and processed PayPal event ${eventId}.`,
      receivedAt: nowIso,
    });
    return { ok: true as const, duplicate: false };
  } catch (err) {
    pushWebhookLog({
      id: `wh-${Date.now()}`,
      provider: 'paypal',
      eventType: String(event.event_type || 'verify_error'),
      signatureVerified: false,
      idempotentDuplicate: false,
      status: 'REJECTED',
      detail: err instanceof Error ? err.message : 'PayPal signature verification error.',
      receivedAt: nowIso,
    });
    return { ok: false as const, httpStatus: 401, error: 'PayPal webhook verification failed.' };
  }
}

function parseCurrencyCode(raw?: unknown): SupportedCurrencyCode {
  const upper = String(raw || 'USD').toUpperCase() as SupportedCurrencyCode;
  return CURRENCY_META[upper] ? upper : 'USD';
}

function applyVerifiedProviderEvent(
  provider: PaymentProviderId,
  eventType: string,
  obj: Record<string, unknown>
) {
  const metadata = (obj.metadata as Record<string, string>) || {};
  let uid = metadata.uid || String(obj.client_reference_id || '');
  let planTier = normalizePlanTier(metadata.planTier || 'PREMIUM');
  let billingInterval: BillingInterval = metadata.billingInterval === 'YEAR' ? 'YEAR' : 'MONTH';
  let paymentMethod = (metadata.paymentMethod as PaymentMethodId) || (provider === 'paypal' ? 'PAYPAL' : 'VISA');

  // Parse PayPal custom_id ("uid|planTier|paymentMethod|interval") when present
  const customId = typeof obj.custom_id === 'string' ? obj.custom_id : '';
  if (!uid && customId.includes('|')) {
    const [pUid, pTier, pMethod, pInterval] = customId.split('|');
    if (pUid) uid = pUid;
    if (pTier) planTier = normalizePlanTier(pTier);
    if (pMethod === 'PAYPAL' || pMethod === 'VISA' || pMethod === 'MASTERCARD') paymentMethod = pMethod;
    if (pInterval === 'YEAR') billingInterval = 'YEAR';
  }
  if (String(metadata.planTier || '').toUpperCase() === 'ANNUAL') {
    billingInterval = 'YEAR';
  }

  if (!uid) return;

  const transactions = getTransactionsMap();
  const invoices = getInvoicesMap();
  const subscriptions = getSubscriptionsMap();
  const nowIso = new Date().toISOString();

  if (
    eventType === 'checkout.session.completed' ||
    eventType === 'invoice.payment_succeeded' ||
    eventType === 'charge.success' ||
    eventType === 'PAYMENT.CAPTURE.COMPLETED' ||
    eventType === 'PAYMENT.SALE.COMPLETED'
  ) {
    if (planTier === 'FREE') planTier = 'BASIC';

    const ppAmount = obj.amount as { value?: string; currency_code?: string } | undefined;
    const currency = parseCurrencyCode(
      metadata.currency || obj.currency || ppAmount?.currency_code || 'USD'
    );
    const decimals = CURRENCY_META[currency].decimals;
    const minorFactor = Math.pow(10, decimals);

    let subtotalAmount = Number(metadata.subtotalAmount || 0);
    const taxAmount = Number(metadata.taxAmount || 0);
    const discountAmount = Number(metadata.discountAmount || 0);
    if (subtotalAmount <= 0) {
      if (provider === 'paystack' && typeof obj.amount === 'number') {
        subtotalAmount = Number((obj.amount / minorFactor).toFixed(decimals));
      } else if (provider === 'stripe' && typeof obj.amount_total === 'number') {
        subtotalAmount = Number((obj.amount_total / minorFactor).toFixed(decimals));
      } else if (provider === 'paypal' && ppAmount?.value) {
        subtotalAmount = Number(ppAmount.value) || 0;
      }
    }

    const totalAmount = Number((subtotalAmount + taxAmount).toFixed(decimals));
    const feeUsd = Number((totalAmount * 0.029 + 0.3).toFixed(2));
    const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const invoiceNumber = `ANV-${new Date().getFullYear()}-${String(Object.keys(invoices).length + 1001)}`;

    transactions[txId] = {
      id: txId,
      uid,
      planTier,
      billingInterval,
      promoCode: metadata.promoCode || undefined,
      discountAmount,
      provider,
      providerSessionId: String(obj.id || obj.reference || ''),
      paymentMethod,
      currency,
      subtotalAmount,
      taxAmount,
      totalAmount,
      processingFeeUsd: feeUsd,
      status: 'SUCCEEDED',
      idempotencyKey: metadata.idempotencyKey || txId,
      invoiceNumber,
      countryCode: metadata.countryCode || 'US',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    invoices[invoiceNumber] = {
      id: invoiceNumber,
      invoiceNumber,
      uid,
      transactionId: txId,
      planTier,
      paymentMethod,
      currency,
      subtotalAmount,
      taxAmount,
      totalAmount,
      status: 'PAID',
      issuedAt: nowIso,
      billingCountry: metadata.countryCode || 'US',
    };

    const existingSub = subscriptions[uid];
    const nowDate = new Date();
    const baseTime =
      existingSub?.status === 'ACTIVE' &&
      existingSub.currentPeriodEnd &&
      Date.parse(existingSub.currentPeriodEnd) > nowDate.getTime() &&
      existingSub.planTier === planTier &&
      eventType === 'invoice.payment_succeeded'
        ? new Date(existingSub.currentPeriodEnd)
        : nowDate;
    const periodEnd = new Date(baseTime.getTime());
    periodEnd.setMonth(periodEnd.getMonth() + (billingInterval === 'YEAR' ? 12 : 1));

    subscriptions[uid] = {
      id: `sub-${uid}`,
      uid,
      planTier,
      provider,
      providerSubscriptionId: String(obj.subscription || obj.id || ''),
      paymentMethod,
      status: 'ACTIVE',
      cancelAtPeriodEnd: false,
      currency,
      amount: totalAmount,
      billingInterval,
      currentPeriodStart: nowIso,
      currentPeriodEnd: periodEnd.toISOString(),
      updatedAt: nowIso,
    };
    persistBillingState();
  } else if (
    eventType === 'invoice.payment_failed' ||
    eventType === 'charge.failed' ||
    eventType === 'PAYMENT.SALE.DENIED'
  ) {
    const currency = parseCurrencyCode(metadata.currency || obj.currency || 'USD');
    const txId = `tx-fail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    transactions[txId] = {
      id: txId,
      uid,
      planTier,
      billingInterval,
      provider,
      providerSessionId: String(obj.id || obj.reference || ''),
      paymentMethod,
      currency,
      subtotalAmount: Number(metadata.subtotalAmount || 0),
      taxAmount: Number(metadata.taxAmount || 0),
      totalAmount: Number(metadata.subtotalAmount || 0),
      processingFeeUsd: 0,
      status: 'FAILED',
      idempotencyKey: metadata.idempotencyKey || txId,
      countryCode: metadata.countryCode || 'US',
      failureReason: 'Payment processor reported a declined or failed authorization.',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const sub = subscriptions[uid];
    if (sub) {
      subscriptions[uid] = {
        ...sub,
        status: 'PAST_DUE',
        lastPaymentError: 'Payment declined or expired. Paid access paused until billing resolves.',
        updatedAt: nowIso,
      };
    }
    persistBillingState();
  } else if (eventType === 'customer.subscription.deleted' || eventType === 'BILLING.SUBSCRIPTION.CANCELLED') {
    const sub = subscriptions[uid];
    if (sub) {
      subscriptions[uid] = {
        ...sub,
        status: 'CANCELLED',
        cancelAtPeriodEnd: false,
        updatedAt: nowIso,
      };
      persistBillingState();
    }
  }
}

export function getCustomerBillingSummary(uid: string) {
  expireElapsedSubscriptions();
  const subscriptions = getSubscriptionsMap();
  const subscription = subscriptions[uid] || null;
  const transactions = Object.values(getTransactionsMap())
    .filter((t) => t.uid === uid)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const invoices = Object.values(getInvoicesMap())
    .filter((inv) => inv.uid === uid)
    .sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)));

  return {
    subscription,
    transactions,
    invoices,
    hasFailedPaymentAlert:
      subscription?.status === 'PAST_DUE' ||
      transactions.some((t) => t.status === 'FAILED'),
    checkedAt: new Date().toISOString(),
  };
}

export async function createCustomerBillingPortal(uid: string, returnUrl: string) {
  const sub = getSubscriptionsMap()[uid];
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey || !sub || sub.provider !== 'stripe' || !sub.providerSubscriptionId) {
    return {
      ok: false as const,
      httpStatus: 503,
      error:
        'Provider billing portal is only available when an active Stripe customer subscription exists and Stripe credentials are connected.',
    };
  }
  const subRes = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(sub.providerSubscriptionId)}`, {
    headers: { Authorization: `Bearer ${stripeKey}` },
    signal: AbortSignal.timeout(8000),
  });
  const subJson = (await subRes.json()) as { customer?: string };
  if (!subRes.ok || !subJson.customer) {
    return { ok: false as const, httpStatus: 502, error: 'Unable to resolve provider customer record.' };
  }
  const form = new URLSearchParams();
  form.set('customer', subJson.customer);
  form.set('return_url', returnUrl);
  const portalRes = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(8000),
  });
  const portalJson = (await portalRes.json()) as { url?: string; error?: { message?: string } };
  if (!portalRes.ok || !portalJson.url) {
    return {
      ok: false as const,
      httpStatus: 502,
      error: portalJson.error?.message || 'Unable to launch provider billing portal.',
    };
  }
  return { ok: true as const, url: portalJson.url };
}

export async function setSubscriptionCancellation(uid: string, cancelAtPeriodEnd: boolean) {
  const subscriptions = getSubscriptionsMap();
  const sub = subscriptions[uid];
  if (!sub || (sub.status !== 'ACTIVE' && sub.status !== 'CANCELLED')) {
    return {
      ok: false as const,
      httpStatus: 404,
      error: 'No active paid recurring subscription found for this account.',
    };
  }
  if (sub.provider === 'stripe' && sub.providerSubscriptionId && process.env.STRIPE_SECRET_KEY?.trim()) {
    const form = new URLSearchParams();
    form.set('cancel_at_period_end', cancelAtPeriodEnd ? 'true' : 'false');
    const res = await fetch(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(sub.providerSubscriptionId)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY.trim()}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) {
      return { ok: false as const, httpStatus: 502, error: 'Payment processor rejected subscription update.' };
    }
  }
  const updated: SubscriptionRecordDoc = {
    ...sub,
    cancelAtPeriodEnd,
    scheduledDowngradeTier: cancelAtPeriodEnd ? 'FREE' : undefined,
    updatedAt: new Date().toISOString(),
  };
  subscriptions[uid] = updated;
  persistBillingState();
  return { ok: true as const, subscription: updated };
}

export async function changeSubscriptionPlan(params: {
  uid: string;
  targetTier: PlanTier;
  billingInterval?: BillingInterval;
  immediate?: boolean;
}) {
  expireElapsedSubscriptions();
  const subscriptions = getSubscriptionsMap();
  const currentEntitlement = await resolveEffectiveEntitlement({ uid: params.uid });
  const currentTier = currentEntitlement.effectiveTier;
  const targetTier = normalizePlanTier(params.targetTier);
  const billingInterval: BillingInterval = params.billingInterval === 'YEAR' ? 'YEAR' : 'MONTH';

  if (targetTier === currentTier) {
    return {
      ok: true as const,
      mode: 'NO_CHANGE' as const,
      effectiveTier: currentTier,
      subscription: subscriptions[params.uid] || null,
      message: `Account is already on the ${targetTier} plan.`,
    };
  }

  // Any upgrade strictly requires verified payment via Checkout + Webhook
  if (PLAN_TIER_RANK[targetTier] > PLAN_TIER_RANK[currentTier]) {
    const quote = calculateOrderQuote({ planTier: targetTier, billingInterval });
    return {
      ok: true as const,
      mode: 'CHECKOUT_REQUIRED' as const,
      requiresCheckout: true,
      targetTier,
      billingInterval,
      quote,
      message: `Upgrading from ${currentTier} to ${targetTier} requires verified checkout payment.`,
    };
  }

  // Downgrade path preserves library, favorites, watch history, and profile data
  const sub = subscriptions[params.uid];
  const nowIso = new Date().toISOString();

  if (targetTier === 'FREE') {
    if (!sub || params.immediate || sub.status !== 'ACTIVE') {
      if (sub) {
        subscriptions[params.uid] = {
          ...sub,
          planTier: 'FREE',
          status: 'CANCELLED',
          cancelAtPeriodEnd: false,
          scheduledDowngradeTier: undefined,
          updatedAt: nowIso,
        };
      }
      // Also clear any active non-suspended admin override when user explicitly switches to Free
      const overrides = getAdminOverridesMap();
      if (overrides[params.uid] && overrides[params.uid].status !== 'SUSPENDED') {
        delete overrides[params.uid];
      }
      persistBillingState();
      return {
        ok: true as const,
        mode: 'DOWNGRADED_IMMEDIATE' as const,
        effectiveTier: 'FREE' as PlanTier,
        subscription: subscriptions[params.uid] || null,
        message: 'Downgraded to Free plan. Your library, watchlist, favorites, and watch history are preserved.',
      };
    }

    subscriptions[params.uid] = {
      ...sub,
      cancelAtPeriodEnd: true,
      scheduledDowngradeTier: 'FREE',
      updatedAt: nowIso,
    };
    persistBillingState();
    return {
      ok: true as const,
      mode: 'SCHEDULED_DOWNGRADE' as const,
      effectiveTier: currentTier,
      subscription: subscriptions[params.uid],
      message: `Scheduled downgrade to Free at the end of your billing period (${sub.currentPeriodEnd}). Access remains active until then.`,
    };
  }

  // Lower paid tier (e.g., ULTIMATE -> PREMIUM or PREMIUM -> BASIC)
  if (!sub || params.immediate) {
    if (sub) {
      subscriptions[params.uid] = {
        ...sub,
        planTier: targetTier,
        billingInterval,
        cancelAtPeriodEnd: false,
        scheduledDowngradeTier: undefined,
        updatedAt: nowIso,
      };
      persistBillingState();
    }
    return {
      ok: true as const,
      mode: 'DOWNGRADED_IMMEDIATE' as const,
      effectiveTier: sub ? targetTier : currentTier,
      subscription: sub ? subscriptions[params.uid] : null,
      message: `Switched to ${targetTier}. Your watchlist and watch history remain intact.`,
    };
  }

  subscriptions[params.uid] = {
    ...sub,
    scheduledDowngradeTier: targetTier,
    cancelAtPeriodEnd: false,
    updatedAt: nowIso,
  };
  persistBillingState();
  return {
    ok: true as const,
    mode: 'SCHEDULED_DOWNGRADE' as const,
    effectiveTier: currentTier,
    subscription: subscriptions[params.uid],
    message: `Scheduled switch to ${targetTier} on next renewal (${sub.currentPeriodEnd}).`,
  };
}

export async function issueAdminRefund(transactionId: string) {
  const transactions = getTransactionsMap();
  const invoices = getInvoicesMap();
  const tx = transactions[transactionId];
  if (!tx || tx.status !== 'SUCCEEDED') {
    return {
      ok: false as const,
      httpStatus: 404,
      error: 'No refundable succeeded server-verified transaction found for that ID.',
    };
  }
  tx.status = 'REFUNDED';
  tx.updatedAt = new Date().toISOString();
  transactions[transactionId] = tx;
  if (tx.invoiceNumber && invoices[tx.invoiceNumber]) {
    invoices[tx.invoiceNumber].status = 'REFUNDED';
  }
  persistBillingState();
  return { ok: true as const, transaction: tx };
}

export function getAdminPaymentsSnapshot() {
  expireElapsedSubscriptions();
  const providers = evaluatePaymentProviders();
  const anyConnected = providers.some((p) => p.connected);
  const allTx = Object.values(getTransactionsMap());
  const succeeded = allTx.filter((t) => t.status === 'SUCCEEDED');
  const failed = allTx.filter((t) => t.status === 'FAILED');
  const refunded = allTx.filter((t) => t.status === 'REFUNDED');
  const allSubs = Object.values(getSubscriptionsMap());
  const activeSubs = allSubs.filter((s) => s.status === 'ACTIVE');
  const cancelledSubs = allSubs.filter(
    (s) => s.status === 'CANCELLED' || s.status === 'EXPIRED' || s.cancelAtPeriodEnd
  );

  const verifiedRevenueUsd = Number(
    succeeded.reduce((acc, t) => acc + t.totalAmount, 0).toFixed(2)
  );
  const mrrUsd = Number(
    activeSubs
      .reduce((acc, s) => acc + (s.billingInterval === 'YEAR' ? s.amount / 12 : s.amount), 0)
      .toFixed(2)
  );

  const methodBreakdown: Record<PaymentMethodId, number> = {
    VISA: succeeded.filter((t) => t.paymentMethod === 'VISA').length,
    MASTERCARD: succeeded.filter((t) => t.paymentMethod === 'MASTERCARD').length,
    APPLE_PAY: succeeded.filter((t) => t.paymentMethod === 'APPLE_PAY').length,
    GOOGLE_PAY: succeeded.filter((t) => t.paymentMethod === 'GOOGLE_PAY').length,
    PAYPAL: succeeded.filter((t) => t.paymentMethod === 'PAYPAL').length,
  };

  return {
    paidActivationAllowed: anyConnected,
    verifiedRevenueUsd,
    mrrUsd,
    metrics: {
      activeSubscriptions: activeSubs.length,
      cancelledSubscriptions: cancelledSubs.length,
      succeededTransactions: succeeded.length,
      failedTransactions: failed.length,
      refundedTransactions: refunded.length,
    },
    methodBreakdown,
    gateways: providers,
    pricingConfig: getRuntimePricingConfig(),
    proposedPlans: buildInternationalPlans().map((plan) => ({
      ...plan,
      isProposal: plan.id !== 'FREE' && !anyConnected,
    })),
    tierDefinitions: getTierDefinitions(),
    promoOffers: getPromoOffers(),
    contentAccessOverrides: getContentAccessOverrides(),
    adminOverrides: Object.values(getAdminOverridesMap()),
    subscriptions: allSubs,
    transactions: allTx,
    invoices: Object.values(getInvoicesMap()),
    refunds: refunded,
    cancellations: cancelledSubs,
    webhooks: webhookAuditLog.slice(0, 25),
    settlements: settlementLedger,
    notice: anyConnected
      ? 'At least one international payment processor is connected with verified webhook validation.'
      : 'International payment processors are NOT_CONNECTED. Zero simulated charges or fake revenue figures are fabricated.',
    checkedAt: new Date().toISOString(),
  };
}

export { getTierDefinitions, setTierDefinitions, getPromoOffers, setPromoOffers, getContentAccessOverrides };
