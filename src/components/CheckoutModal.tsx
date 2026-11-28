import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Globe, Lock, ShieldCheck, Tag, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PaymentBrandMark } from './PaymentBrandMarks';
import type {
  BillingInterval,
  PaymentMethodId,
  PaymentProviderId,
  PlanTier,
  SupportedCurrencyCode,
} from '../types/anivora';

interface CurrencyMetaItem {
  symbol: string;
  rateFromUsd: number;
  decimals: number;
  label: string;
}

interface PaymentConfigPayload {
  defaultCurrency: SupportedCurrencyCode;
  currencies: Record<SupportedCurrencyCode, CurrencyMetaItem>;
  methods: {
    id: PaymentMethodId;
    label: string;
    tier: 'PRIMARY' | 'SECONDARY';
    recommendedProvider: PaymentProviderId;
    supportedInCountry: boolean;
    processorReady: boolean;
    requiresAppleDevice?: boolean;
    note: string;
  }[];
  providers: {
    id: PaymentProviderId;
    name: string;
    region: string;
    connected: boolean;
    status: string;
    missingCredentials: string[];
    detail: string;
  }[];
  paidActivationAllowed: boolean;
}

interface QuotePayload {
  planTier: PlanTier;
  currency: SupportedCurrencyCode;
  currencySymbol: string;
  billingInterval: BillingInterval;
  subtotalUsd: number;
  listSubtotalAmount: number;
  promoCodeApplied: string | null;
  promoError: string | null;
  discountPct: number;
  discountAmount: number;
  subtotalAmount: number;
  taxRatePct: number;
  taxLabel: string;
  taxAmount: number;
  totalAmount: number;
}

const COUNTRIES = [
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'ES', name: 'Spain' },
  { code: 'AU', name: 'Australia' },
  { code: 'JP', name: 'Japan' },
  { code: 'KE', name: 'Kenya' },
  { code: 'SG', name: 'Singapore' },
  { code: 'BR', name: 'Brazil' },
];

export function CheckoutModal({
  open,
  planTier,
  planName,
  billingInterval: initialInterval = 'MONTH',
  initialPromoCode = '',
  initialCurrency = 'USD',
  onClose,
}: {
  open: boolean;
  planTier: PlanTier;
  planName: string;
  billingInterval?: BillingInterval;
  initialPromoCode?: string;
  initialCurrency?: SupportedCurrencyCode;
  onClose: () => void;
}) {
  const {
    firebaseUser,
    isEmailVerified,
    isPrimaryAdmin,
    signedInEmail,
    userPublic,
    userPrivate,
    planPricing,
    openAuthModal,
    getIdToken,
  } = useAuth();
  const isSignedIn = Boolean(firebaseUser || signedInEmail || isPrimaryAdmin);

  const [currency, setCurrency] = useState<SupportedCurrencyCode>(initialCurrency);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>(initialInterval);
  const [promoDraft, setPromoDraft] = useState(initialPromoCode);
  const [appliedPromo, setAppliedPromo] = useState(initialPromoCode.trim().toUpperCase());
  const [countryCode, setCountryCode] = useState('US');
  const [billingName, setBillingName] = useState(userPublic?.username || '');
  const [billingEmail, setBillingEmail] = useState(userPrivate?.email || firebaseUser?.email || '');
  const [postalCode, setPostalCode] = useState('');
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('VISA');
  const [config, setConfig] = useState<PaymentConfigPayload | null>(null);
  const [quote, setQuote] = useState<QuotePayload | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutState, setCheckoutState] = useState<
    | { kind: 'idle' }
    | { kind: 'redirecting'; message: string }
    | { kind: 'error'; title: string; message: string; missingCredentials?: string[] }
  >({ kind: 'idle' });

  const [idempotencyKey] = useState(
    () => `anv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const supportsApplePayDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ApplePaySession' in window;
  }, []);

  useEffect(() => {
    setCurrency(initialCurrency);
    setBillingInterval(initialInterval);
    setPromoDraft(initialPromoCode);
    setAppliedPromo(initialPromoCode.trim().toUpperCase());
  }, [initialCurrency, initialInterval, initialPromoCode, open]);

  useEffect(() => {
    if (userPublic?.username && !billingName) setBillingName(userPublic.username);
    if ((userPrivate?.email || firebaseUser?.email) && !billingEmail) {
      setBillingEmail(userPrivate?.email || firebaseUser?.email || '');
    }
  }, [userPublic?.username, userPrivate?.email, firebaseUser?.email]);

  useEffect(() => {
    if (!open) return;
    setCheckoutState({ kind: 'idle' });
    fetch(`/api/payments/config?country=${encodeURIComponent(countryCode)}`)
      .then((r) => r.json())
      .then((json) => setConfig(json as PaymentConfigPayload))
      .catch(() => setConfig(null));
  }, [open, countryCode]);

  useEffect(() => {
    if (!open) return;
    const params = new URLSearchParams({
      planTier,
      billingInterval,
      currency,
      country: countryCode,
    });
    if (appliedPromo) params.set('promoCode', appliedPromo);
    fetch(`/api/payments/quote?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => setQuote(json as QuotePayload))
      .catch(() => setQuote(null));
  }, [open, planTier, billingInterval, currency, countryCode, appliedPromo]);

  const primaryMethods = (config?.methods || []).filter((m) => m.tier === 'PRIMARY');
  const secondaryMethods = (config?.methods || []).filter((m) => {
    if (m.tier !== 'SECONDARY') return false;
    if (!m.supportedInCountry) return false;
    if (m.requiresAppleDevice && !supportsApplePayDevice) return false;
    return true;
  });

  const visibleMethodIds = useMemo(
    () => new Set([...primaryMethods, ...secondaryMethods].map((m) => m.id)),
    [primaryMethods, secondaryMethods]
  );

  useEffect(() => {
    if (config && visibleMethodIds.size > 0 && !visibleMethodIds.has(selectedMethod)) {
      setSelectedMethod('VISA');
    }
  }, [config, visibleMethodIds, selectedMethod]);

  if (!open) return null;

  const activeMethodObj = config?.methods.find((m) => m.id === selectedMethod);
  const selectedProvider =
    activeMethodObj?.recommendedProvider || (selectedMethod === 'PAYPAL' ? 'paypal' : 'stripe');
  const selectedProviderInfo = config?.providers.find((p) => p.id === selectedProvider);

  const handleApplyPromo = () => {
    setAppliedPromo(promoDraft.trim().toUpperCase());
  };

  const handleProceedCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      openAuthModal('signin');
      return;
    }
    if (firebaseUser && !isEmailVerified && !isPrimaryAdmin) {
      openAuthModal('verify');
      return;
    }
    setSubmitting(true);
    setCheckoutState({ kind: 'idle' });

    try {
      const token = await getIdToken();
      const res = await fetch('/api/payments/checkout/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          planTier,
          billingInterval,
          promoCode: quote?.promoCodeApplied || appliedPromo || undefined,
          paymentMethod: selectedMethod,
          provider: selectedProvider,
          currency,
          billingName: billingName.trim(),
          countryCode,
          postalCode: postalCode.trim() || undefined,
          idempotencyKey,
        }),
      });

      const data = (await res.json()) as {
        checkoutUrl?: string;
        error?: string;
        code?: string;
        missingCredentials?: string[];
      };

      if (!res.ok) {
        setCheckoutState({
          kind: 'error',
          title:
            data.code === 'GATEWAY_NOT_CONNECTED'
              ? 'Payment Processor Not Connected'
              : 'Checkout Could Not Start',
          message:
            data.error ||
            'Unable to initiate hosted payment checkout. No charge was made.',
          missingCredentials: data.missingCredentials,
        });
        return;
      }

      if (data.checkoutUrl) {
        setCheckoutState({
          kind: 'redirecting',
          message: 'Redirecting securely to verified processor hosted checkout...',
        });
        window.location.assign(data.checkoutUrl);
      }
    } catch {
      setCheckoutState({
        kind: 'error',
        title: 'Network Error',
        message: 'Could not reach ANIVORA billing server. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-4xl bg-[#101018] border border-white/15 rounded-2xl overflow-hidden shadow-2xl my-6">
        {/* Header */}
        <div className="px-6 py-4 bg-[#08080D] border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-[#E21B3C]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#F5F5F7]">
                Secure International Checkout
              </h2>
              <p className="text-[11px] text-[#A1A1AA]">
                {planName} Plan · {billingInterval === 'YEAR' ? 'Annual' : 'Monthly'} Billing · Hosted PCI-compliant processing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 rounded-lg bg-[#171720] border border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleProceedCheckout} className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Payment Method & Billing Form */}
          <div className="lg:col-span-7 p-6 space-y-6 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
            {/* Primary Card Payment Methods */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#F5F5F7]">
                  Primary Card Methods
                </p>
                <span className="text-[11px] text-[#FF3655]">Recommended Worldwide</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {primaryMethods.map((m) => {
                  const active = selectedMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMethod(m.id)}
                      className={`text-left p-4 rounded-xl border transition-all space-y-2 ${
                        active
                          ? 'bg-[#230910] border-[#E21B3C] ring-1 ring-[#E21B3C]/60'
                          : 'bg-[#171720] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <PaymentBrandMark method={m.id} />
                        <span
                          className={`text-[10px] font-mono ${
                            m.processorReady ? 'text-emerald-400' : 'text-[#A1A1AA]'
                          }`}
                        >
                          {m.processorReady ? 'READY' : 'NOT_CONNECTED'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#F5F5F7]">
                        {m.label} Credit / Debit
                      </p>
                      <p className="text-[11px] text-[#A1A1AA] leading-relaxed">{m.note}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Secondary Payment Methods */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Additional International Wallets
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {secondaryMethods.map((m) => {
                  const active = selectedMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMethod(m.id)}
                      className={`text-left p-3 rounded-xl border transition-all space-y-1.5 ${
                        active
                          ? 'bg-[#230910] border-[#E21B3C]'
                          : 'bg-[#171720] border-white/10 hover:border-white/20'
                      }`}
                    >
                      <PaymentBrandMark method={m.id} />
                      <p className="text-[10px] text-[#A1A1AA]">
                        {m.processorReady ? 'Available' : 'Processor pending'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Billing Information */}
            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              <p className="text-xs font-semibold text-[#F5F5F7]">Billing Information</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={billingName}
                    onChange={(e) => setBillingName(e.target.value)}
                    placeholder="Cardholder / Account Name"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Receipt Email</label>
                  <input
                    type="email"
                    required
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Country / Region</label>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Postal / ZIP Code</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Optional / Region specific"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                  />
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg bg-[#171720] border border-white/[0.06] p-3 text-[11px] text-[#A1A1AA]">
                <ShieldCheck className="w-4 h-4 text-[#E21B3C] shrink-0 mt-0.5" />
                <span>
                  For PCI security, ANIVORA never collects or stores raw card numbers or CVV codes.
                  Card entry &amp; 3D Secure authentication happen strictly on the verified payment processor&apos;s hosted page.
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Order Summary, Interval, Promo & Status */}
          <div className="lg:col-span-5 p-6 bg-[#0C0C14] flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
                  Order Summary
                </h3>
                {planPricing.localizationEnabled && config?.currencies && (
                  <div className="inline-flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    <select
                      aria-label="Checkout currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as SupportedCurrencyCode)}
                      className="bg-[#171720] border border-white/10 rounded px-2 py-1 text-[11px] text-[#F5F5F7]"
                    >
                      {(Object.keys(config.currencies) as SupportedCurrencyCode[]).map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Billing Cycle Toggle */}
              <div className="grid grid-cols-2 gap-1.5 bg-[#171720] p-1 rounded-lg border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setBillingInterval('MONTH')}
                  className={`py-1.5 rounded-md font-medium transition-colors ${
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
                  className={`py-1.5 rounded-md font-medium transition-colors ${
                    billingInterval === 'YEAR'
                      ? 'bg-[#B11226] text-[#F5F5F7]'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                  }`}
                >
                  Annual (Save ~17%)
                </button>
              </div>

              {/* Promo Code Input */}
              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={promoDraft}
                      onChange={(e) => setPromoDraft(e.target.value.toUpperCase())}
                      placeholder="Promo code (optional)"
                      className="w-full pl-8 pr-3 py-1.5 bg-[#171720] border border-white/10 rounded-lg text-xs font-mono text-[#F5F5F7]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="px-3 py-1.5 rounded-lg bg-[#171720] border border-white/15 hover:border-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
                  >
                    Apply
                  </button>
                </div>
                {quote?.promoCodeApplied && (
                  <p className="text-[11px] text-emerald-400">
                    Promo {quote.promoCodeApplied} applied (-{quote.discountPct}%)
                  </p>
                )}
                {quote?.promoError && (
                  <p className="text-[11px] text-[#FF3655]">{quote.promoError}</p>
                )}
              </div>

              <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-[#F5F5F7]">{planName}</p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      Billed {billingInterval === 'YEAR' ? 'Annually' : 'Monthly'} · Cancel anytime
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[#F5F5F7] tabular-nums">
                    {quote ? `${quote.currencySymbol}${quote.listSubtotalAmount}` : '—'}
                  </span>
                </div>

                {quote && quote.discountAmount > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-emerald-400">
                    <span>Promo Discount ({quote.promoCodeApplied})</span>
                    <span className="font-mono tabular-nums">
                      -{quote.currencySymbol}
                      {quote.discountAmount}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-white/[0.06] space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between text-[#A1A1AA]">
                    <span>Selected Method</span>
                    <span className="text-[#F5F5F7] font-medium">
                      {selectedMethod.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#A1A1AA]">
                    <span>{quote?.taxLabel || 'Estimated Tax'}</span>
                    <span className="font-mono tabular-nums text-[#F5F5F7]">
                      {quote ? `${quote.currencySymbol}${quote.taxAmount}` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#A1A1AA]">
                    <span>Processor Adapter</span>
                    <span className="font-mono text-[#FF3655]">
                      {selectedProviderInfo?.name || selectedProvider}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between text-sm font-bold">
                  <span className="text-[#F5F5F7]">Total Due</span>
                  <span className="font-mono text-[#F5F5F7] tabular-nums">
                    {quote ? `${quote.currencySymbol}${quote.totalAmount} ${quote.currency}` : '—'}
                  </span>
                </div>
              </div>

              {checkoutState.kind === 'error' && (
                <div className="bg-[#230910] border border-[#E21B3C]/60 rounded-xl p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[#FF3655]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{checkoutState.title}</span>
                  </div>
                  <p className="text-[#F5F5F7] leading-relaxed">{checkoutState.message}</p>
                  {checkoutState.missingCredentials && checkoutState.missingCredentials.length > 0 && (
                    <p className="text-[11px] font-mono text-[#A1A1AA]">
                      Missing env keys: {checkoutState.missingCredentials.join(', ')}
                    </p>
                  )}
                </div>
              )}

              {checkoutState.kind === 'redirecting' && (
                <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 flex items-center gap-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{checkoutState.message}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-2">
              {!isSignedIn ? (
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className="w-full py-3 rounded-xl bg-[#B11226] hover:bg-[#E21B3C] text-xs font-semibold text-[#F5F5F7]"
                >
                  Sign In to Continue Checkout
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting || (selectedProviderInfo ? !selectedProviderInfo.connected : false)}
                  className="w-full py-3 rounded-xl bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-xs font-semibold text-[#F5F5F7] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {submitting
                    ? 'Opening secure card checkout...'
                    : selectedProvider === 'stripe'
                      ? `Pay with ${selectedMethod.replace('_', ' ')} · Stripe`
                      : selectedProvider === 'paypal'
                        ? 'Continue to PayPal'
                        : selectedProvider === 'anivora'
                          ? 'Activate with Preview Billing'
                          : `Continue with ${selectedMethod.replace('_', ' ')}`}
                </button>
              )}
              <p className="text-[10px] text-[#A1A1AA] text-center leading-relaxed">
                {selectedProvider === 'stripe'
                  ? 'Visa, Mastercard, Apple Pay & Google Pay via Stripe hosted Checkout. ANIVORA never stores raw card numbers. Membership activates when payment confirms.'
                  : selectedProvider === 'anivora'
                    ? 'Preview billing unlocks plans without a live card processor. Add Stripe keys for real charges and payouts.'
                    : 'Card data stays on the processor hosted page. Membership activates after payment confirmation.'}
              </p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
