import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, CreditCard, Lock, X } from 'lucide-react';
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

type PayOption = 'CARD' | 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL';

function optionToMethod(option: PayOption): PaymentMethodId {
  if (option === 'CARD') return 'VISA';
  return option;
}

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
    openAuthModal,
    getIdToken,
  } = useAuth();
  const isSignedIn = Boolean(firebaseUser || signedInEmail || isPrimaryAdmin);

  const [currency, setCurrency] = useState<SupportedCurrencyCode>(initialCurrency);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>(initialInterval);
  const [promoDraft, setPromoDraft] = useState(initialPromoCode);
  const [appliedPromo, setAppliedPromo] = useState(initialPromoCode.trim().toUpperCase());
  const [showPromo, setShowPromo] = useState(Boolean(initialPromoCode));
  const [countryCode, setCountryCode] = useState('US');
  const [billingName, setBillingName] = useState(userPublic?.username || '');
  const [billingEmail, setBillingEmail] = useState(
    userPrivate?.email || firebaseUser?.email || signedInEmail || ''
  );
  const [payOption, setPayOption] = useState<PayOption>('CARD');
  const [config, setConfig] = useState<PaymentConfigPayload | null>(null);
  const [quote, setQuote] = useState<QuotePayload | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutState, setCheckoutState] = useState<
    | { kind: 'idle' }
    | { kind: 'redirecting'; message: string }
    | { kind: 'error'; title: string; message: string }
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
    setShowPromo(Boolean(initialPromoCode));
    setCheckoutState({ kind: 'idle' });
  }, [initialCurrency, initialInterval, initialPromoCode, open]);

  useEffect(() => {
    if (userPublic?.username && !billingName) setBillingName(userPublic.username);
    const nextEmail = userPrivate?.email || firebaseUser?.email || signedInEmail || '';
    if (nextEmail && !billingEmail) setBillingEmail(nextEmail);
  }, [userPublic?.username, userPrivate?.email, firebaseUser?.email, signedInEmail]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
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

  const methodReady = useMemo(() => {
    const map = new Map((config?.methods || []).map((m) => [m.id, m]));
    return {
      card: Boolean(map.get('VISA')?.processorReady || map.get('MASTERCARD')?.processorReady),
      apple: Boolean(map.get('APPLE_PAY')?.processorReady && supportsApplePayDevice),
      google: Boolean(map.get('GOOGLE_PAY')?.processorReady),
      paypal: Boolean(map.get('PAYPAL')?.processorReady),
    };
  }, [config, supportsApplePayDevice]);

  if (!open) return null;

  const selectedMethod = optionToMethod(payOption);
  const activeMethodObj = config?.methods.find((m) => m.id === selectedMethod);
  const selectedProvider =
    activeMethodObj?.recommendedProvider || (payOption === 'PAYPAL' ? 'paypal' : 'stripe');
  const selectedProviderInfo = config?.providers.find((p) => p.id === selectedProvider);
  const processorConnected = selectedProviderInfo?.connected ?? false;
  const totalLabel = quote
    ? `${quote.currencySymbol}${quote.totalAmount.toFixed(quote.currency === 'JPY' ? 0 : 2)}`
    : '—';
  const intervalLabel = billingInterval === 'YEAR' ? 'year' : 'month';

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
          idempotencyKey,
        }),
      });

      const data = (await res.json()) as {
        checkoutUrl?: string;
        error?: string;
        code?: string;
      };

      if (!res.ok) {
        setCheckoutState({
          kind: 'error',
          title: 'Payment could not start',
          message: data.error || 'Unable to open checkout. No charge was made.',
        });
        return;
      }

      if (data.checkoutUrl) {
        setCheckoutState({
          kind: 'redirecting',
          message: 'Opening secure payment…',
        });
        window.location.assign(data.checkoutUrl);
      }
    } catch {
      setCheckoutState({
        kind: 'error',
        title: 'Connection error',
        message: 'Could not reach billing. Check your connection and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const sheet = (
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-title"
    >
      <button
        type="button"
        aria-label="Close checkout"
        className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative z-[201] w-full sm:max-w-[420px] max-h-[92vh] sm:max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#111114] border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:mx-4 overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 pt-4 pb-3 bg-[#111114] border-b border-white/[0.06]">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#A1A1AA]">
              ANIVORA Checkout
            </p>
            <h2 id="checkout-title" className="font-display text-lg font-bold text-[#F5F5F7] truncate">
              {planName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 p-2 rounded-full bg-white/5 hover:bg-white/10 text-[#A1A1AA] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleProceedCheckout} className="flex flex-col min-h-0 flex-1">
        <div className="px-5 pt-4 space-y-4 overflow-y-auto flex-1 min-h-0">
          <div className="rounded-xl bg-[#0A0A0E] border border-white/[0.07] px-4 py-3.5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] text-[#A1A1AA]">Due today</p>
                <p className="font-display text-[28px] leading-none font-bold text-white tabular-nums mt-1">
                  {totalLabel}
                </p>
                <p className="text-[11px] text-[#A1A1AA] mt-1.5">
                  then {totalLabel}/{intervalLabel} · cancel anytime
                </p>
              </div>
              <div className="flex rounded-lg bg-[#17171E] p-0.5 border border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBillingInterval('MONTH')}
                  className={`px-2.5 py-1.5 rounded-md font-medium ${
                    billingInterval === 'MONTH'
                      ? 'bg-[#B11226] text-white'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingInterval('YEAR')}
                  className={`px-2.5 py-1.5 rounded-md font-medium ${
                    billingInterval === 'YEAR'
                      ? 'bg-[#B11226] text-white'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  Yearly
                </button>
              </div>
            </div>

            {quote && (
              <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-1 text-[11px] text-[#A1A1AA]">
                <div className="flex justify-between">
                  <span>{planName} plan</span>
                  <span className="tabular-nums text-[#F5F5F7]">
                    {quote.currencySymbol}
                    {quote.listSubtotalAmount}
                  </span>
                </div>
                {quote.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Discount</span>
                    <span className="tabular-nums">
                      -{quote.currencySymbol}
                      {quote.discountAmount}
                    </span>
                  </div>
                )}
                {quote.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{quote.taxLabel}</span>
                    <span className="tabular-nums text-[#F5F5F7]">
                      {quote.currencySymbol}
                      {quote.taxAmount}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-[#F5F5F7]">Payment method</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayOption('CARD')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  payOption === 'CARD'
                    ? 'border-[#E21B3C] bg-[#230910]'
                    : 'border-white/10 bg-[#17171E] hover:border-white/25'
                }`}
              >
                <CreditCard className="w-4 h-4 text-[#F5F5F7]" />
                <span className="text-xs font-semibold text-[#F5F5F7]">Card</span>
                <span className="ml-auto flex items-center gap-1">
                  <PaymentBrandMark method="VISA" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPayOption('PAYPAL')}
                disabled={!methodReady.paypal && !processorConnected}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-40 ${
                  payOption === 'PAYPAL'
                    ? 'border-[#E21B3C] bg-[#230910]'
                    : 'border-white/10 bg-[#17171E] hover:border-white/25'
                }`}
              >
                <PaymentBrandMark method="PAYPAL" />
              </button>
              {(methodReady.apple || supportsApplePayDevice) && (
                <button
                  type="button"
                  onClick={() => setPayOption('APPLE_PAY')}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    payOption === 'APPLE_PAY'
                      ? 'border-[#E21B3C] bg-[#230910]'
                      : 'border-white/10 bg-[#17171E] hover:border-white/25'
                  }`}
                >
                  <PaymentBrandMark method="APPLE_PAY" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setPayOption('GOOGLE_PAY')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  payOption === 'GOOGLE_PAY'
                    ? 'border-[#E21B3C] bg-[#230910]'
                    : 'border-white/10 bg-[#17171E] hover:border-white/25'
                }`}
              >
                <PaymentBrandMark method="GOOGLE_PAY" />
              </button>
            </div>
            {payOption === 'CARD' && (
              <p className="text-[10px] text-[#A1A1AA] leading-relaxed">
                Visa & Mastercard accepted. Card details are entered on the secure payment page — ANIVORA never sees your card number.
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold text-[#F5F5F7]">Billing details</p>
            <div>
              <label className="block text-[10px] text-[#A1A1AA] mb-1" htmlFor="checkout-email">
                Email
              </label>
              <input
                id="checkout-email"
                type="email"
                required
                value={billingEmail}
                onChange={(e) => setBillingEmail(e.target.value)}
                autoComplete="email"
                className="w-full rounded-lg bg-[#0A0A0E] border border-white/10 px-3 py-2.5 text-sm text-[#F5F5F7] placeholder:text-[#52525B] focus:outline-none focus:border-[#E21B3C]/70"
                placeholder="you@email.com"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[#A1A1AA] mb-1" htmlFor="checkout-name">
                Name on account
              </label>
              <input
                id="checkout-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={billingName}
                onChange={(e) => setBillingName(e.target.value)}
                autoComplete="name"
                className="w-full rounded-lg bg-[#0A0A0E] border border-white/10 px-3 py-2.5 text-sm text-[#F5F5F7] placeholder:text-[#52525B] focus:outline-none focus:border-[#E21B3C]/70"
                placeholder="Full name"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[#A1A1AA] mb-1" htmlFor="checkout-country">
                  Country
                </label>
                <select
                  id="checkout-country"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full rounded-lg bg-[#0A0A0E] border border-white/10 px-3 py-2.5 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]/70"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-[#A1A1AA] mb-1" htmlFor="checkout-currency">
                  Currency
                </label>
                <select
                  id="checkout-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as SupportedCurrencyCode)}
                  className="w-full rounded-lg bg-[#0A0A0E] border border-white/10 px-3 py-2.5 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]/70"
                >
                  {(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY'] as SupportedCurrencyCode[]).map(
                    (code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>
          </div>

          <div>
            {!showPromo ? (
              <button
                type="button"
                onClick={() => setShowPromo(true)}
                className="text-[11px] text-[#FF3655] hover:underline"
              >
                Add promo code
              </button>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoDraft}
                  onChange={(e) => setPromoDraft(e.target.value.toUpperCase())}
                  placeholder="PROMO"
                  className="flex-1 rounded-lg bg-[#0A0A0E] border border-white/10 px-3 py-2 text-xs font-mono text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]/70"
                />
                <button
                  type="button"
                  onClick={() => setAppliedPromo(promoDraft.trim().toUpperCase())}
                  className="px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#F5F5F7] hover:border-[#E21B3C]"
                >
                  Apply
                </button>
              </div>
            )}
            {quote?.promoCodeApplied && (
              <p className="mt-1 text-[11px] text-emerald-400">
                {quote.promoCodeApplied} applied (−{quote.discountPct}%)
              </p>
            )}
            {quote?.promoError && (
              <p className="mt-1 text-[11px] text-[#FF3655]">{quote.promoError}</p>
            )}
          </div>

          {checkoutState.kind === 'error' && (
            <div className="rounded-xl border border-[#E21B3C]/50 bg-[#230910] px-3 py-2.5 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#FF3655]">
                <AlertCircle className="w-3.5 h-3.5" />
                {checkoutState.title}
              </div>
              <p className="text-[#F5F5F7] leading-relaxed">{checkoutState.message}</p>
            </div>
          )}

          {checkoutState.kind === 'redirecting' && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {checkoutState.message}
            </div>
          )}
          </div>

          <div className="shrink-0 px-5 py-4 border-t border-white/[0.06] bg-[#111114] space-y-2">
            {!isSignedIn ? (
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="w-full py-3.5 rounded-xl bg-[#B11226] hover:bg-[#E21B3C] text-sm font-semibold text-white"
              >
                Sign in to pay
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || !processorConnected}
                className="w-full py-3.5 rounded-xl bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" />
                {submitting
                  ? 'Opening payment…'
                  : payOption === 'PAYPAL'
                    ? `Pay ${totalLabel} with PayPal`
                    : payOption === 'APPLE_PAY'
                      ? `Pay ${totalLabel} with Apple Pay`
                      : payOption === 'GOOGLE_PAY'
                        ? `Pay ${totalLabel} with Google Pay`
                        : `Pay ${totalLabel}`}
              </button>
            )}
            <p className="text-[10px] text-center text-[#71717A] leading-relaxed">
              Secured checkout · Cancel anytime · Receipt emailed after payment
            </p>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
}
