import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  Check,
  Crown,
  Globe,
  Lock,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  PLAN_TIER_ORDER,
  PLAN_TIER_RANK,
  getTierDefinition,
} from '../shared/entitlements';
import { CheckoutModal } from './CheckoutModal';
import { PaymentBrandMark } from './PaymentBrandMarks';
import type {
  BillingInterval,
  PaymentMethodId,
  PlanTier,
  PromoOfferConfig,
  SubscriptionPlanInfo,
  SubscriptionTierDefinition,
  SupportedCurrencyCode,
} from '../types/anivora';

interface CurrencyMetaItem {
  symbol: string;
  rateFromUsd: number;
  decimals: number;
  label: string;
}

interface PlansResponse {
  plans: SubscriptionPlanInfo[];
  tiers?: SubscriptionTierDefinition[];
  promos?: PromoOfferConfig[];
  paymentProviders: {
    id: string;
    name: string;
    region: string;
    status: string;
    note: string;
    supportedMethods?: PaymentMethodId[];
    connected?: boolean;
  }[];
  paidActivationAllowed: boolean;
}

const CURRENCY_RATES: Record<SupportedCurrencyCode, CurrencyMetaItem> = {
  USD: { symbol: '$', rateFromUsd: 1, decimals: 2, label: 'USD ($)' },
  EUR: { symbol: '€', rateFromUsd: 0.92, decimals: 2, label: 'EUR (€)' },
  GBP: { symbol: '£', rateFromUsd: 0.79, decimals: 2, label: 'GBP (£)' },
  CAD: { symbol: 'CA$', rateFromUsd: 1.38, decimals: 2, label: 'CAD (CA$)' },
  AUD: { symbol: 'A$', rateFromUsd: 1.53, decimals: 2, label: 'AUD (A$)' },
  JPY: { symbol: '¥', rateFromUsd: 152, decimals: 0, label: 'JPY (¥)' },
};

export function MembershipView({
  checkoutBanner,
}: {
  checkoutBanner?: { kind: 'success' | 'cancelled'; text: string } | null;
}) {
  const {
    firebaseUser,
    signedInEmail,
    userPublic,
    isPrimaryAdmin,
    effectiveTier,
    entitlement,
    tierDefinitions,
    promoOffers,
    planPricing,
    getIdToken,
    openAuthModal,
    refreshEntitlement,
  } = useAuth();
  const isSignedIn = Boolean(firebaseUser || signedInEmail || userPublic || isPrimaryAdmin);

  const [data, setData] = useState<PlansResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('MONTH');
  const [currency, setCurrency] = useState<SupportedCurrencyCode>(
    planPricing.defaultCurrency || 'USD'
  );
  const [promoDraft, setPromoDraft] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoOfferConfig | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<{
    tier: PlanTier;
    name: string;
  } | null>(null);
  const [downgradeTarget, setDowngradeTarget] = useState<SubscriptionTierDefinition | null>(null);
  const [changingPlan, setChangingPlan] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState<string | null>(null);

  useEffect(() => {
    setCurrency(planPricing.defaultCurrency || 'USD');
  }, [planPricing.defaultCurrency]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    fetch('/api/subscriptions/plans')
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as PlansResponse;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) {
          setData(null);
          setLoadError('Unable to load subscription tiers right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const activePromos = useMemo(() => {
    const list = data?.promos?.length ? data.promos : promoOffers;
    return list.filter((p) => p.active && (!p.expiresAt || Date.parse(p.expiresAt) > Date.now()));
  }, [data?.promos, promoOffers]);

  const mergedTiers = useMemo(() => {
    const baseSource = data?.tiers?.length ? data.tiers : tierDefinitions;
    return PLAN_TIER_ORDER.map((tierId) => {
      const def = getTierDefinition(tierId, baseSource);
      const monthlyUsd =
        tierId === 'FREE'
          ? 0
          : tierId === 'BASIC'
          ? planPricing.basicMonthlyUsd ?? def.monthlyUsd
          : tierId === 'PREMIUM'
          ? planPricing.premiumMonthlyUsd ?? def.monthlyUsd
          : planPricing.ultimateMonthlyUsd ?? planPricing.premiumPlusMonthlyUsd ?? def.monthlyUsd;
      const annualUsd =
        tierId === 'FREE'
          ? 0
          : tierId === 'BASIC'
          ? planPricing.basicYearlyUsd ?? def.annualUsd
          : tierId === 'PREMIUM'
          ? planPricing.premiumYearlyUsd ?? def.annualUsd
          : planPricing.ultimateYearlyUsd ?? planPricing.annualYearlyUsd ?? def.annualUsd;
      return {
        ...def,
        monthlyUsd,
        annualUsd,
      };
    });
  }, [data?.tiers, tierDefinitions, planPricing]);

  const formatLocalizedPrice = (usd: number) => {
    if (usd <= 0) return `${CURRENCY_RATES[currency].symbol}0`;
    const meta = CURRENCY_RATES[currency] || CURRENCY_RATES.USD;
    const val =
      meta.decimals === 0
        ? Math.round(usd * meta.rateFromUsd)
        : Number((usd * meta.rateFromUsd).toFixed(meta.decimals));
    return `${meta.symbol}${val}`;
  };

  const applyPromoCode = (codeRaw: string) => {
    const clean = codeRaw.trim().toUpperCase();
    setPromoDraft(clean);
    if (!clean) {
      setAppliedPromo(null);
      setPromoFeedback(null);
      return;
    }
    const found = activePromos.find((p) => p.code.toUpperCase() === clean);
    if (!found) {
      setAppliedPromo(null);
      setPromoFeedback(`Promo code "${clean}" is not active or does not exist.`);
      return;
    }
    setAppliedPromo(found);
    setPromoFeedback(
      `${found.code} applied: ${found.discountPct}% off ${found.applicableTiers.join(', ')} plans.`
    );
  };

  const handleConfirmDowngrade = async (immediate: boolean) => {
    if (!downgradeTarget || !firebaseUser) return;
    setChangingPlan(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/payments/subscription/change-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          targetTier: downgradeTarget.id,
          billingInterval,
          immediate,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setSelectedNotice(json.error || 'Unable to process plan switch right now.');
      } else {
        setSelectedNotice(
          json.message ||
            `Plan updated to ${downgradeTarget.name}. Your library, favorites, and watch history remain intact.`
        );
        await refreshEntitlement();
      }
    } catch {
      setSelectedNotice('Network error while switching plans. Please try again.');
    } finally {
      setChangingPlan(false);
      setDowngradeTarget(null);
    }
  };

  const currentTierDef = getTierDefinition(effectiveTier, mergedTiers);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F5F7]">
            ANIVORA Memberships
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Four server-enforced membership tiers with instant quality scaling, streaming limits, and transparent billing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Monthly / Annual Switcher */}
          <div
            role="group"
            aria-label="Billing interval"
            className="flex items-center bg-[#101018] border border-white/10 rounded-lg p-1 text-xs"
          >
            <button
              type="button"
              onClick={() => setBillingInterval('MONTH')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                billingInterval === 'MONTH'
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingInterval('YEAR')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                billingInterval === 'YEAR'
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              Annual · Save ~17%
            </button>
          </div>

          {planPricing.localizationEnabled && (
            <div className="flex items-center gap-2 bg-[#101018] border border-white/10 rounded-lg px-3 py-2">
              <Globe className="w-4 h-4 text-[#E21B3C]" />
              <select
                aria-label="Display currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as SupportedCurrencyCode)}
                className="bg-transparent text-xs font-semibold text-[#F5F5F7] focus:outline-none"
              >
                {(Object.keys(CURRENCY_RATES) as SupportedCurrencyCode[]).map((code) => (
                  <option key={code} value={code} className="bg-[#101018]">
                    {CURRENCY_RATES[code].label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Signed-in Active Entitlement Status Bar */}
      {firebaseUser && (
        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#B11226]/20 border border-[#E21B3C]/40 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-[#FF3655]" />
            </div>
            <div>
              <p className="font-semibold text-[#F5F5F7]">
                Active Plan: {currentTierDef.name} ({entitlement?.subscriptionStatus || 'FREE'})
              </p>
              <p className="text-[#A1A1AA]">
                Max Quality: {entitlement?.limits.maxVideoQuality || currentTierDef.limits.maxVideoQuality} ·{' '}
                Streams: {entitlement?.limits.maxSimultaneousStreams || currentTierDef.limits.maxSimultaneousStreams} ·{' '}
                Devices: {entitlement?.usage.registeredDevices || 0}/{entitlement?.limits.maxRegisteredDevices || currentTierDef.limits.maxRegisteredDevices} ·{' '}
                {entitlement?.limits.adsEnabled ? 'Ad-Supported' : 'Ad-Free'}
                {entitlement?.cancelAtPeriodEnd && entitlement.currentPeriodEnd
                  ? ` · Cancels ${new Date(entitlement.currentPeriodEnd).toLocaleDateString()}`
                  : ''}
              </p>
            </div>
          </div>
          <span className="font-mono text-[11px] text-[#A1A1AA] tabular-nums">
            AI Quota Today: {entitlement?.usage.aiUsedToday ?? 0}/
            {entitlement?.limits.aiCompanionDailyLimit ?? currentTierDef.limits.aiCompanionDailyLimit}
          </span>
        </div>
      )}

      {/* Payment Methods & Promotional Code Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[#101018] border border-white/[0.08] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-[#F5F5F7]">Payment Methods:</span>
            <PaymentBrandMark method="VISA" />
            <PaymentBrandMark method="MASTERCARD" />
            <PaymentBrandMark method="APPLE_PAY" />
            <PaymentBrandMark method="GOOGLE_PAY" />
            <PaymentBrandMark method="PAYPAL" />
          </div>
          <p className="text-[11px] text-[#A1A1AA]">
            VAT / regional taxes computed transparently at checkout
          </p>
        </div>

        <div className="lg:col-span-5 bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={promoDraft}
                onChange={(e) => setPromoDraft(e.target.value.toUpperCase())}
                placeholder="Enter promo code (e.g. ANIMEWELCOME)"
                className="w-full pl-8 pr-3 py-1.5 bg-[#171720] border border-white/10 rounded-lg text-xs font-mono text-[#F5F5F7]"
              />
            </div>
            <button
              type="button"
              onClick={() => applyPromoCode(promoDraft)}
              className="px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
            >
              Apply
            </button>
          </div>
          {promoFeedback ? (
            <p className={`text-[11px] ${appliedPromo ? 'text-emerald-400' : 'text-[#FF3655]'}`}>
              {promoFeedback}
            </p>
          ) : activePromos.length > 0 ? (
            <p className="text-[11px] text-[#A1A1AA]">
              Active offers:{' '}
              {activePromos.map((p, idx) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => applyPromoCode(p.code)}
                  className="text-[#FF3655] hover:underline font-mono mr-2"
                >
                  {p.code} (-{p.discountPct}%){idx < activePromos.length - 1 ? ',' : ''}
                </button>
              ))}
            </p>
          ) : null}
        </div>
      </div>

      {checkoutBanner && (
        <div
          className={`rounded-xl p-4 text-sm border ${
            checkoutBanner.kind === 'success'
              ? 'bg-[#101018] border-emerald-500/50 text-[#F5F5F7]'
              : 'bg-[#230910] border-[#E21B3C]/50 text-[#F5F5F7]'
          }`}
        >
          {checkoutBanner.text}
        </div>
      )}

      {selectedNotice && (
        <div className="bg-[#101018] border border-[#E21B3C]/50 rounded-xl p-4 text-sm text-[#F5F5F7] flex items-center justify-between gap-3">
          <span>{selectedNotice}</span>
          <button
            type="button"
            onClick={() => setSelectedNotice(null)}
            className="text-[#A1A1AA] hover:text-[#F5F5F7]"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Tier Pricing Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-96 rounded-xl bg-[#101018] animate-pulse border border-white/[0.06]"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="bg-[#101018] border border-[#E21B3C]/40 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm text-[#F5F5F7]">{loadError}</p>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {mergedTiers.map((tier) => {
            const isCurrent = effectiveTier === tier.id;
            const isUpgrade = PLAN_TIER_RANK[tier.id] > PLAN_TIER_RANK[effectiveTier];
            const isDowngrade = PLAN_TIER_RANK[tier.id] < PLAN_TIER_RANK[effectiveTier];
            const baseUsd = billingInterval === 'YEAR' ? tier.annualUsd : tier.monthlyUsd;
            const promoApplies =
              appliedPromo &&
              appliedPromo.applicableTiers.includes(tier.id) &&
              baseUsd > 0;
            const discountedUsd = promoApplies
              ? Number((baseUsd * (1 - appliedPromo!.discountPct / 100)).toFixed(2))
              : baseUsd;

            return (
              <div
                key={tier.id}
                className={`bg-[#101018] rounded-xl p-6 flex flex-col justify-between border transition-colors ${
                  tier.recommended
                    ? 'border-[#E21B3C] ring-1 ring-[#E21B3C]/30'
                    : isCurrent
                    ? 'border-white/30'
                    : 'border-white/[0.08]'
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#FF3655]">
                        {tier.recommended
                          ? 'Recommended'
                          : tier.id === 'ULTIMATE'
                          ? 'VIP All-Access'
                          : tier.id}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-mono uppercase text-emerald-400">
                          Current
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#F5F5F7]">{tier.name}</h2>
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">{tier.tagline}</p>
                  </div>

                  <div className="tabular-nums space-y-0.5">
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-3xl font-bold text-[#F5F5F7]">
                        {formatLocalizedPrice(discountedUsd)}
                      </span>
                      <span className="text-xs text-[#A1A1AA]">
                        {baseUsd === 0 ? 'Forever' : billingInterval === 'YEAR' ? '/year' : '/month'}
                      </span>
                    </div>
                    {promoApplies && (
                      <p className="text-[11px] text-emerald-400 font-mono">
                        Was {formatLocalizedPrice(baseUsd)} · {appliedPromo!.discountPct}% off ({appliedPromo!.code})
                      </p>
                    )}
                    {currency !== 'USD' && baseUsd > 0 && (
                      <p className="text-[11px] text-[#A1A1AA]">
                        ≈ ${discountedUsd.toFixed(2)} USD
                      </p>
                    )}
                  </div>

                  {/* Key Quota Strip */}
                  <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-3 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-[#A1A1AA] block">Video Max</span>
                      <span className="font-semibold text-[#F5F5F7]">
                        {tier.limits.maxVideoQuality}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#A1A1AA] block">Streams / Devices</span>
                      <span className="font-semibold text-[#F5F5F7] tabular-nums">
                        {tier.limits.maxSimultaneousStreams} / {tier.limits.maxRegisteredDevices}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#A1A1AA] block">Offline Saves</span>
                      <span className="font-semibold text-[#F5F5F7] tabular-nums">
                        {tier.limits.offlineDownloadsEnabled
                          ? `Up to ${tier.limits.offlineDownloadLimit}`
                          : 'Disabled'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#A1A1AA] block">Ads</span>
                      <span className="font-semibold text-[#F5F5F7]">
                        {tier.limits.adsEnabled ? 'Enabled' : 'Ad-Free'}
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-2 pt-2 border-t border-white/[0.06]">
                    {tier.benefits.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs text-[#A1A1AA]">
                        <Check className="w-3.5 h-3.5 text-[#E21B3C] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || !tier.active}
                  onClick={() => {
                    if (!tier.active || isCurrent) return;
                    if (!isSignedIn) {
                      openAuthModal('signin');
                      return;
                    }
                    // Paid plans always open checkout (upgrade / switch / renew).
                    // FREE uses the downgrade confirmation path.
                    if (tier.id === 'FREE') {
                      setDowngradeTarget(tier);
                      return;
                    }
                    setCheckoutTarget({ tier: tier.id, name: tier.name });
                  }}
                  className={`mt-6 w-full py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                    isCurrent
                      ? 'bg-[#171720] border border-white/15 text-[#A1A1AA] cursor-default'
                      : isDowngrade && tier.id === 'FREE'
                      ? 'bg-[#171720] hover:bg-[#1E1E2C] border border-white/15 text-[#F5F5F7]'
                      : 'bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7]'
                  }`}
                >
                  {tier.id !== 'FREE' && !isCurrent && !data?.paidActivationAllowed && (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  {isDowngrade && tier.id === 'FREE' && <ArrowDownRight className="w-3.5 h-3.5" />}
                  {isCurrent
                    ? 'Current Plan'
                    : !tier.active
                    ? 'Unavailable'
                    : tier.id === 'FREE'
                    ? `Downgrade to ${tier.name}`
                    : isUpgrade
                    ? `Upgrade to ${tier.name}`
                    : `Checkout — ${tier.name}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Tier Comparison Matrix */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#E21B3C]" />
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Full Tier &amp; Entitlement Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#A1A1AA]">
                <th className="py-2.5 pr-4">Capability</th>
                {mergedTiers.map((t) => (
                  <th key={t.id} className="py-2.5 px-3 font-display text-[#F5F5F7]">
                    {t.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] tabular-nums">
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Catalogue Access</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 text-[#F5F5F7]">
                    {t.id === 'FREE'
                      ? 'Starter Titles'
                      : t.id === 'BASIC'
                      ? 'Expanded Standard'
                      : t.id === 'PREMIUM'
                      ? 'Full + Early Simulcasts'
                      : 'Complete + VIP Vault'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Maximum Streaming Quality</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 font-mono text-[#F5F5F7]">
                    {t.limits.maxVideoQuality}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Advertising Experience</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 text-[#F5F5F7]">
                    {t.limits.adsEnabled ? 'Ad-Supported' : '100% Ad-Free'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Simultaneous Streams / Devices</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 font-mono text-[#F5F5F7]">
                    {t.limits.maxSimultaneousStreams} streams · {t.limits.maxRegisteredDevices} devices
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Offline Downloads</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 text-[#F5F5F7]">
                    {t.limits.offlineDownloadsEnabled
                      ? `Up to ${t.limits.offlineDownloadLimit}`
                      : 'Not included'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Watchlist &amp; Collections</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 text-[#F5F5F7]">
                    {t.limits.watchlistLimit === -1 ? 'Unlimited' : `${t.limits.watchlistLimit} titles`} ·{' '}
                    {t.limits.maxCustomCollections} collections
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Sub-Profiles</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 font-mono text-[#F5F5F7]">
                    {t.limits.maxSubProfiles}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">AI Companion Daily Quota</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 font-mono text-[#F5F5F7]">
                    {t.limits.aiCompanionDailyLimit} / day
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Watch Party Hosting &amp; Early Access</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 text-[#F5F5F7]">
                    {t.limits.watchPartyHosting ? 'Included' : 'Join Only'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-[#A1A1AA]">Customer Support Priority</td>
                {mergedTiers.map((t) => (
                  <td key={t.id} className="py-2.5 px-3 font-mono text-[#FF3655]">
                    {t.limits.supportPriority}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Replaceable Payment Provider Transparency */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              International Payment Processors &amp; Merchant Readiness
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[#A1A1AA]">
            Settlement Currency: {planPricing.settlementCurrency} · {planPricing.settlementSchedule}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(data?.paymentProviders || []).map((prov) => (
            <div
              key={prov.id}
              className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#F5F5F7]">{prov.name}</p>
                <span
                  className={`text-[10px] font-mono ${
                    prov.connected ? 'text-emerald-400' : 'text-[#FF3655]'
                  }`}
                >
                  {prov.status}
                </span>
              </div>
              <p className="text-[11px] text-[#A1A1AA]">{prov.region}</p>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">{prov.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Downgrade Confirmation Modal */}
      {downgradeTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#101018] border border-white/15 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
              Downgrade to {downgradeTarget.name} Plan?
            </h3>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Your watchlist, favorites, watch history, collections, and XP are always preserved.
              You can downgrade immediately or schedule it at the end of your current billing cycle.
            </p>
            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={changingPlan}
                onClick={() => setDowngradeTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#A1A1AA]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={changingPlan}
                onClick={() => void handleConfirmDowngrade(false)}
                className="px-4 py-2 rounded-lg bg-[#171720] border border-white/15 text-xs font-medium text-[#F5F5F7]"
              >
                Schedule at Period End
              </button>
              <button
                type="button"
                disabled={changingPlan}
                onClick={() => void handleConfirmDowngrade(true)}
                className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-semibold text-[#F5F5F7]"
              >
                {changingPlan ? 'Switching...' : 'Downgrade Immediately'}
              </button>
            </div>
          </div>
        </div>
      )}

      {checkoutTarget && (
        <CheckoutModal
          open={Boolean(checkoutTarget)}
          planTier={checkoutTarget.tier}
          planName={checkoutTarget.name}
          billingInterval={billingInterval}
          initialPromoCode={appliedPromo?.code || ''}
          initialCurrency={currency}
          onClose={() => setCheckoutTarget(null)}
        />
      )}
    </div>
  );
}
