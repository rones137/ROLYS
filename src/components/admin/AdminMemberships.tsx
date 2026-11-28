import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Activity,
  Ban,
  Building2,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Sliders,
  Tag,
  Trash2,
  Webhook,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_TIER_DEFINITIONS,
  PLAN_TIER_ORDER,
  normalizePlanTier,
} from '../../shared/entitlements';
import type {
  PlanPricingConfigDoc,
  PlanTier,
  PromoOfferConfig,
  SubscriptionTierDefinition,
  SupportedCurrencyCode,
  VideoQuality,
} from '../../types/anivora';
import { ConfirmDialog, type AdminContextShared, type PaymentsPayload } from './adminTypes';

export function AdminMemberships({ shared }: { shared: AdminContextShared }) {
  const {
    authReady,
    firebaseUser,
    userPublic,
    isAdmin,
    isPrimaryAdmin,
    planPricing,
    tierDefinitions,
    promoOffers,
    refreshEntitlement,
    getIdToken,
  } = useAuth();
  const { users, recordAudit, notifySuccess, notifyError } = shared;

  const [payments, setPayments] = useState<PaymentsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingTiers, setSavingTiers] = useState(false);
  const [savingPromos, setSavingPromos] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [txSearch, setTxSearch] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<string>('ALL');
  const [ledgerTab, setLedgerTab] = useState<'transactions' | 'invoices' | 'webhooks' | 'settlements'>('transactions');
  const [refundTargetId, setRefundTargetId] = useState<string | null>(null);
  const paymentsEpochRef = useRef<number>(0);

  const [draftConfig, setDraftConfig] = useState<PlanPricingConfigDoc>(planPricing);
  const [draftTiers, setDraftTiers] = useState<SubscriptionTierDefinition[]>(
    tierDefinitions.length === 4 ? tierDefinitions : DEFAULT_TIER_DEFINITIONS
  );
  const [draftPromos, setDraftPromos] = useState<PromoOfferConfig[]>(promoOffers);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoDiscount, setNewPromoDiscount] = useState(15);
  const [newPromoDesc, setNewPromoDesc] = useState('');
  const [newPromoTiers, setNewPromoTiers] = useState<PlanTier[]>(['BASIC', 'PREMIUM', 'ULTIMATE']);
  const [subscriberSearch, setSubscriberSearch] = useState('');

  const canModifyTiers =
    isPrimaryAdmin || userPublic?.role === 'ADMIN' || userPublic?.role === 'SUPER_ADMIN';

  useEffect(() => {
    setDraftConfig(planPricing);
  }, [planPricing]);

  useEffect(() => {
    if (tierDefinitions.length === 4) {
      setDraftTiers(
        tierDefinitions.map((t) => ({
          ...t,
          benefits: [...t.benefits],
          limits: { ...t.limits },
        }))
      );
    }
  }, [tierDefinitions]);

  useEffect(() => {
    setDraftPromos(promoOffers);
  }, [promoOffers]);

  const loadPayments = useCallback(async () => {
    if (!authReady || !firebaseUser || !isAdmin) return;
    const reqEpoch = ++paymentsEpochRef.current;
    setLoading(true);
    try {
      let token = await getIdToken();
      if (!token) token = await getIdToken(true);
      if (!token || paymentsEpochRef.current !== reqEpoch) return;

      let res = await fetch('/api/admin/payments', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        const refreshed = await getIdToken(true);
        if (refreshed && paymentsEpochRef.current === reqEpoch) {
          res = await fetch('/api/admin/payments', {
            headers: { Authorization: `Bearer ${refreshed}` },
          });
        }
      }

      if (paymentsEpochRef.current !== reqEpoch) return;

      if (res.status === 403 && !isPrimaryAdmin) {
        setPayments(null);
        return;
      }

      if (res.ok) {
        const payload = (await res.json()) as PaymentsPayload;
        setPayments(payload);
        if (Array.isArray(payload.tierDefinitions) && payload.tierDefinitions.length === 4) {
          setDraftTiers(payload.tierDefinitions);
        }
        if (Array.isArray(payload.promoOffers)) {
          setDraftPromos(payload.promoOffers);
        }
      }
    } catch (err) {
      if (paymentsEpochRef.current === reqEpoch) {
        notifyError(err instanceof Error ? err.message : 'Unable to load payment telemetry.');
      }
    } finally {
      if (paymentsEpochRef.current === reqEpoch) {
        setLoading(false);
      }
    }
  }, [authReady, firebaseUser, isAdmin, isPrimaryAdmin, getIdToken, notifyError]);

  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin) {
      paymentsEpochRef.current += 1;
      setPayments(null);
      setLoading(false);
      return;
    }
    void loadPayments();
    return () => {
      paymentsEpochRef.current += 1;
    };
  }, [authReady, firebaseUser?.uid, isAdmin, loadPayments]);

  const handleSavePricingConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !canModifyTiers || savingConfig) return;
    setSavingConfig(true);
    try {
      const basicMonthlyUsd = Number(draftConfig.basicMonthlyUsd ?? 4.99);
      const basicYearlyUsd = Number(draftConfig.basicYearlyUsd ?? 49.99);
      const premiumMonthlyUsd = Number(draftConfig.premiumMonthlyUsd ?? 9.99);
      const premiumYearlyUsd = Number(draftConfig.premiumYearlyUsd ?? 99.99);
      const ultimateMonthlyUsd = Number(
        draftConfig.ultimateMonthlyUsd ?? draftConfig.premiumPlusMonthlyUsd ?? 14.99
      );
      const ultimateYearlyUsd = Number(
        draftConfig.ultimateYearlyUsd ?? draftConfig.annualYearlyUsd ?? 149.99
      );

      const syncedTiers = draftTiers.map((t) => {
        if (t.id === 'BASIC') return { ...t, monthlyUsd: basicMonthlyUsd, annualUsd: basicYearlyUsd };
        if (t.id === 'PREMIUM') return { ...t, monthlyUsd: premiumMonthlyUsd, annualUsd: premiumYearlyUsd };
        if (t.id === 'ULTIMATE') return { ...t, monthlyUsd: ultimateMonthlyUsd, annualUsd: ultimateYearlyUsd };
        return t;
      });
      setDraftTiers(syncedTiers);

      const payload = {
        defaultCurrency: draftConfig.defaultCurrency,
        localizationEnabled: draftConfig.localizationEnabled,
        basicMonthlyUsd,
        basicYearlyUsd,
        premiumMonthlyUsd,
        premiumYearlyUsd,
        premiumPlusMonthlyUsd: ultimateMonthlyUsd,
        ultimateMonthlyUsd,
        ultimateYearlyUsd,
        annualYearlyUsd: ultimateYearlyUsd,
        defaultTaxRatePct: Number(draftConfig.defaultTaxRatePct),
        taxLabel: draftConfig.taxLabel.trim() || 'VAT / Sales Tax',
        settlementCurrency: draftConfig.settlementCurrency,
        settlementSchedule: draftConfig.settlementSchedule,
        designatedBankLabel: draftConfig.designatedBankLabel.trim() || 'Configured in processor dashboard',
        merchantEligibilityVerified: draftConfig.merchantEligibilityVerified,
        tiersJson: JSON.stringify(syncedTiers),
        updatedByUid: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'systemConfig', 'plans'), payload, { merge: true });

      const token = await getIdToken();
      if (token) {
        const syncRes = await fetch('/api/admin/payments/config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ...payload,
            tiersJson: undefined,
            updatedAt: undefined,
            updatedByUid: undefined,
          }),
        });
        if (!syncRes.ok && !(syncRes.status === 403 && !isPrimaryAdmin)) {
          const syncErr = (await syncRes.json().catch(() => ({}))) as { error?: string };
          notifyError(syncErr.error || 'Saved to Firestore, but failed to mirror pricing to API cache.');
        }
      }

      await recordAudit(
        'ADMIN_PLAN_PRICING_UPDATED',
        `systemConfig/plans (Basic $${basicMonthlyUsd}, Premium $${premiumMonthlyUsd}, Ultimate $${ultimateMonthlyUsd})`
      );
      notifySuccess('4-tier subscription pricing, tax defaults, and settlement config updated.');
      await loadPayments();
      await refreshEntitlement();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to save pricing configuration.');
      handleFirestoreError(err, OperationType.WRITE, 'systemConfig/plans');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveTierLimits = async () => {
    if (!firebaseUser || !canModifyTiers || savingTiers) return;
    setSavingTiers(true);
    try {
      const token = (await getIdToken()) || (await getIdToken(true));
      if (token) {
        const res = await fetch('/api/admin/subscriptions/tiers', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ tiers: draftTiers }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Failed to update runtime tier limits.');
        }
      }

      const basic = draftTiers.find((t) => t.id === 'BASIC');
      const premium = draftTiers.find((t) => t.id === 'PREMIUM');
      const ultimate = draftTiers.find((t) => t.id === 'ULTIMATE');
      await setDoc(
        doc(db, 'systemConfig', 'plans'),
        {
          defaultCurrency: draftConfig.defaultCurrency,
          localizationEnabled: draftConfig.localizationEnabled,
          basicMonthlyUsd: basic?.monthlyUsd ?? 4.99,
          basicYearlyUsd: basic?.annualUsd ?? 49.99,
          premiumMonthlyUsd: premium?.monthlyUsd ?? 9.99,
          premiumYearlyUsd: premium?.annualUsd ?? 99.99,
          premiumPlusMonthlyUsd: ultimate?.monthlyUsd ?? 14.99,
          ultimateMonthlyUsd: ultimate?.monthlyUsd ?? 14.99,
          ultimateYearlyUsd: ultimate?.annualUsd ?? 149.99,
          annualYearlyUsd: ultimate?.annualUsd ?? 149.99,
          defaultTaxRatePct: Number(draftConfig.defaultTaxRatePct),
          taxLabel: draftConfig.taxLabel.trim() || 'VAT / Sales Tax',
          settlementCurrency: draftConfig.settlementCurrency,
          settlementSchedule: draftConfig.settlementSchedule,
          designatedBankLabel: draftConfig.designatedBankLabel.trim() || 'Configured in processor dashboard',
          merchantEligibilityVerified: draftConfig.merchantEligibilityVerified,
          tiersJson: JSON.stringify(draftTiers),
          updatedByUid: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await recordAudit('ADMIN_TIER_LIMITS_UPDATED', 'systemConfig/plans (tiersJson)');
      notifySuccess('Tier entitlements and restriction limits updated live.');
      await loadPayments();
      await refreshEntitlement();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to save tier restrictions.');
    } finally {
      setSavingTiers(false);
    }
  };

  const handleSavePromos = async (nextPromos: PromoOfferConfig[]) => {
    if (!firebaseUser || !canModifyTiers || savingPromos) return;
    setSavingPromos(true);
    try {
      const token = (await getIdToken()) || (await getIdToken(true));
      if (token) {
        const res = await fetch('/api/admin/subscriptions/promos', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ promos: nextPromos }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Failed to update promotional codes.');
        }
      }

      await setDoc(
        doc(db, 'systemConfig', 'plans'),
        {
          defaultCurrency: draftConfig.defaultCurrency,
          localizationEnabled: draftConfig.localizationEnabled,
          basicMonthlyUsd: Number(draftConfig.basicMonthlyUsd ?? 4.99),
          basicYearlyUsd: Number(draftConfig.basicYearlyUsd ?? 49.99),
          premiumMonthlyUsd: Number(draftConfig.premiumMonthlyUsd ?? 9.99),
          premiumYearlyUsd: Number(draftConfig.premiumYearlyUsd ?? 99.99),
          premiumPlusMonthlyUsd: Number(draftConfig.ultimateMonthlyUsd ?? draftConfig.premiumPlusMonthlyUsd ?? 14.99),
          ultimateMonthlyUsd: Number(draftConfig.ultimateMonthlyUsd ?? draftConfig.premiumPlusMonthlyUsd ?? 14.99),
          ultimateYearlyUsd: Number(draftConfig.ultimateYearlyUsd ?? draftConfig.annualYearlyUsd ?? 149.99),
          annualYearlyUsd: Number(draftConfig.ultimateYearlyUsd ?? draftConfig.annualYearlyUsd ?? 149.99),
          defaultTaxRatePct: Number(draftConfig.defaultTaxRatePct),
          taxLabel: draftConfig.taxLabel.trim() || 'VAT / Sales Tax',
          settlementCurrency: draftConfig.settlementCurrency,
          settlementSchedule: draftConfig.settlementSchedule,
          designatedBankLabel: draftConfig.designatedBankLabel.trim() || 'Configured in processor dashboard',
          merchantEligibilityVerified: draftConfig.merchantEligibilityVerified,
          promosJson: JSON.stringify(nextPromos),
          updatedByUid: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setDraftPromos(nextPromos);
      await recordAudit('ADMIN_PROMO_OFFERS_UPDATED', `systemConfig/plans (${nextPromos.length} promos)`);
      notifySuccess('Promotional offers updated.');
      await loadPayments();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to save promotional offers.');
    } finally {
      setSavingPromos(false);
    }
  };

  const handleManageSubscriber = async (
    uid: string,
    username: string,
    action: 'SET_TIER' | 'SUSPEND' | 'RESTORE' | 'CANCEL',
    planTier?: PlanTier,
    reason?: string
  ) => {
    if (!canModifyTiers || updatingUid === uid) return;
    setUpdatingUid(uid);
    try {
      const token = (await getIdToken()) || (await getIdToken(true));
      if (token) {
        const res = await fetch('/api/admin/subscriptions/manage', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            uid,
            action,
            ...(planTier ? { planTier } : {}),
            ...(reason ? { reason } : {}),
          }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Failed to update subscriber entitlement.');
        }
      }

      if (action === 'SET_TIER' && planTier) {
        await updateDoc(doc(db, 'users', uid), {
          planTier,
          updatedAt: serverTimestamp(),
        });
      }

      await recordAudit(`ADMIN_SUBSCRIPTION_${action}`, `users/${uid} (${username})${planTier ? ` -> ${planTier}` : ''}`);
      notifySuccess(
        action === 'SET_TIER' && planTier
          ? `Updated ${username}'s membership tier to ${planTier}.`
          : `Applied ${action} to ${username}'s subscription.`
      );
      await loadPayments();
      if (uid === firebaseUser?.uid) {
        await refreshEntitlement();
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to update subscriber state.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundTargetId) return;
    const targetId = refundTargetId;
    try {
      let token = await getIdToken();
      if (!token) token = await getIdToken(true);
      if (!token) {
        notifyError('Session expired. Please refresh or sign in again before issuing refunds.');
        return;
      }
      const res = await fetch('/api/admin/payments/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ transactionId: targetId }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        notifyError(json.error || 'Unable to process refund.');
      } else {
        await recordAudit('ADMIN_PAYMENT_REFUND_ISSUED', targetId);
        notifySuccess(`Refund recorded for transaction ${targetId}.`);
        await loadPayments();
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Network error issuing refund.');
    } finally {
      setRefundTargetId(null);
    }
  };

  const tierCounts: Record<PlanTier, number> = {
    FREE: users.filter((u) => normalizePlanTier(u.planTier) === 'FREE').length,
    BASIC: users.filter((u) => normalizePlanTier(u.planTier) === 'BASIC').length,
    PREMIUM: users.filter((u) => normalizePlanTier(u.planTier) === 'PREMIUM').length,
    ULTIMATE: users.filter((u) => normalizePlanTier(u.planTier) === 'ULTIMATE').length,
  };

  const subByUid = useMemo(() => {
    const map = new Map<string, NonNullable<PaymentsPayload['subscriptions']>[number]>();
    for (const s of payments?.subscriptions || []) {
      map.set(s.uid, s);
    }
    return map;
  }, [payments?.subscriptions]);

  const overrideByUid = useMemo(() => {
    const map = new Map<string, NonNullable<PaymentsPayload['adminOverrides']>[number]>();
    for (const o of payments?.adminOverrides || []) {
      map.set(o.uid, o);
    }
    return map;
  }, [payments?.adminOverrides]);

  const filteredSubscribers = useMemo(() => {
    const q = subscriberSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q) ||
          normalizePlanTier(u.planTier).toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [users, subscriberSearch]);

  const filteredTransactions = useMemo(() => {
    const list = payments?.transactions || [];
    return list.filter((tx) => {
      const matchesStatus = txStatusFilter === 'ALL' || tx.status === txStatusFilter;
      const q = txSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        tx.id.toLowerCase().includes(q) ||
        tx.uid.toLowerCase().includes(q) ||
        (tx.username || '').toLowerCase().includes(q) ||
        (tx.invoiceNumber || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [payments?.transactions, txSearch, txStatusFilter]);

  const updateTierField = (
    tierId: PlanTier,
    updater: (tier: SubscriptionTierDefinition) => SubscriptionTierDefinition
  ) => {
    setDraftTiers((prev) => prev.map((t) => (t.id === tierId ? updater(t) : t)));
  };

  return (
    <div className="space-y-6">
      {/* Processor Connection Notice */}
      <div className="bg-[#230910] border border-[#E21B3C]/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Lock className="w-4 h-4 text-[#FF3655] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-[#F5F5F7]">
              {payments?.paidActivationAllowed
                ? 'International Payment Processor Connected'
                : 'International Payment Processors NOT_CONNECTED · Zero Fabricated Revenue'}
            </p>
            <p className="text-[#A1A1AA]">
              {payments?.notice ||
                'Paid subscriptions activate strictly via signed server webhook verification after merchant eligibility and processor credentials are configured.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadPayments()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101018] border border-white/10 text-xs text-[#F5F5F7] shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Verify Gateways
        </button>
      </div>

      {/* Revenue, MRR & Subscription Analytics KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-1">
          <p className="text-[11px] text-[#A1A1AA] flex items-center gap-1">
            <DollarSign className="w-3.5 h-3.5 text-[#E21B3C]" />
            Verified Revenue
          </p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            ${(payments?.verifiedRevenueUsd || 0).toFixed(2)}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">Server-verified total</p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-1">
          <p className="text-[11px] text-[#A1A1AA]">Monthly Recurring (MRR)</p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            ${(payments?.mrrUsd || 0).toFixed(2)}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">Active subscriptions</p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-1">
          <p className="text-[11px] text-[#A1A1AA]">Active / Cancelled</p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            {payments?.metrics.activeSubscriptions || 0} / {payments?.metrics.cancelledSubscriptions || 0}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">Recurring accounts</p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-1">
          <p className="text-[11px] text-[#A1A1AA]">Succeeded Tx</p>
          <p className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
            {payments?.metrics.succeededTransactions || 0}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">Verified charges</p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-1">
          <p className="text-[11px] text-[#A1A1AA]">Failed Payments</p>
          <p className="font-display text-2xl font-bold text-[#FF3655] tabular-nums">
            {payments?.metrics.failedTransactions || 0}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">Dunning alerts</p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-1">
          <p className="text-[11px] text-[#A1A1AA]">Refunds</p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            {payments?.metrics.refundedTransactions || 0}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">Issued reversals</p>
        </div>
      </div>

      {/* Membership Tier Distribution & Payment Method Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <p className="text-xs font-semibold text-[#F5F5F7]">4-Tier Account Distribution</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {PLAN_TIER_ORDER.map((tierId) => (
              <div key={tierId} className="bg-[#171720] border border-white/[0.06] rounded-lg p-3">
                <p className="text-[#A1A1AA]">{tierId}</p>
                <p className="font-display text-xl font-bold text-[#F5F5F7] tabular-nums">
                  {tierCounts[tierId]}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <p className="text-xs font-semibold text-[#F5F5F7]">Payment Method Breakdown (Succeeded)</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            {(['VISA', 'MASTERCARD', 'APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL'] as const).map((m) => (
              <div key={m} className="bg-[#171720] border border-white/[0.06] rounded-lg p-3">
                <p className="text-[10px] text-[#A1A1AA] truncate">{m.replace('_', ' ')}</p>
                <p className="font-display text-lg font-bold text-[#F5F5F7] tabular-nums">
                  {payments?.methodBreakdown?.[m] || 0}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Configurable Subscription Pricing, Taxes & Bank Settlement Settings */}
      <form
        onSubmit={handleSavePricingConfig}
        className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Subscription Pricing, Currency Localization, Taxes &amp; Bank Settlement
            </h3>
          </div>
          <span className="text-[11px] text-[#A1A1AA]">Live synced via /systemConfig/plans</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[#A1A1AA] mb-1">Basic Monthly ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="500"
              disabled={!canModifyTiers}
              value={draftConfig.basicMonthlyUsd ?? 4.99}
              onChange={(e) =>
                setDraftConfig((d) => ({ ...d, basicMonthlyUsd: Number(e.target.value) }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#A1A1AA] mb-1">Basic Annual ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="5000"
              disabled={!canModifyTiers}
              value={draftConfig.basicYearlyUsd ?? 49.99}
              onChange={(e) =>
                setDraftConfig((d) => ({ ...d, basicYearlyUsd: Number(e.target.value) }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#A1A1AA] mb-1">Premium Monthly ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="500"
              disabled={!canModifyTiers}
              value={draftConfig.premiumMonthlyUsd}
              onChange={(e) =>
                setDraftConfig((d) => ({ ...d, premiumMonthlyUsd: Number(e.target.value) }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#A1A1AA] mb-1">Premium Annual ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="5000"
              disabled={!canModifyTiers}
              value={draftConfig.premiumYearlyUsd ?? 99.99}
              onChange={(e) =>
                setDraftConfig((d) => ({ ...d, premiumYearlyUsd: Number(e.target.value) }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#A1A1AA] mb-1">Ultimate Monthly ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="500"
              disabled={!canModifyTiers}
              value={draftConfig.ultimateMonthlyUsd ?? draftConfig.premiumPlusMonthlyUsd}
              onChange={(e) =>
                setDraftConfig((d) => ({
                  ...d,
                  ultimateMonthlyUsd: Number(e.target.value),
                  premiumPlusMonthlyUsd: Number(e.target.value),
                }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#A1A1AA] mb-1">Ultimate Annual ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="5000"
              disabled={!canModifyTiers}
              value={draftConfig.ultimateYearlyUsd ?? draftConfig.annualYearlyUsd}
              onChange={(e) =>
                setDraftConfig((d) => ({
                  ...d,
                  ultimateYearlyUsd: Number(e.target.value),
                  annualYearlyUsd: Number(e.target.value),
                }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-[#A1A1AA] mb-1">Default Display Currency</label>
            <select
              disabled={!canModifyTiers}
              value={draftConfig.defaultCurrency}
              onChange={(e) =>
                setDraftConfig((d) => ({
                  ...d,
                  defaultCurrency: e.target.value as SupportedCurrencyCode,
                }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="CAD">CAD (CA$)</option>
              <option value="AUD">AUD (A$)</option>
              <option value="JPY">JPY (¥)</option>
            </select>
          </div>
          <div>
            <label className="block text-[#A1A1AA] mb-1">Default Tax Rate (%)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="40"
              disabled={!canModifyTiers}
              value={draftConfig.defaultTaxRatePct}
              onChange={(e) =>
                setDraftConfig((d) => ({ ...d, defaultTaxRatePct: Number(e.target.value) }))
              }
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#A1A1AA] mb-1">Tax Label</label>
            <input
              type="text"
              maxLength={58}
              disabled={!canModifyTiers}
              value={draftConfig.taxLabel}
              onChange={(e) => setDraftConfig((d) => ({ ...d, taxLabel: e.target.value }))}
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[#A1A1AA] mb-1">Settlement</label>
              <select
                disabled={!canModifyTiers}
                value={draftConfig.settlementCurrency}
                onChange={(e) =>
                  setDraftConfig((d) => ({
                    ...d,
                    settlementCurrency: e.target.value as SupportedCurrencyCode,
                  }))
                }
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-2.5 py-2 text-[#F5F5F7]"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="CAD">CAD</option>
                <option value="AUD">AUD</option>
              </select>
            </div>
            <div>
              <label className="block text-[#A1A1AA] mb-1">Schedule</label>
              <select
                disabled={!canModifyTiers}
                value={draftConfig.settlementSchedule}
                onChange={(e) =>
                  setDraftConfig((d) => ({
                    ...d,
                    settlementSchedule: e.target.value as 'DAILY' | 'WEEKLY' | 'MONTHLY',
                  }))
                }
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-2.5 py-2 text-[#F5F5F7]"
              >
                <option value="DAILY">DAILY</option>
                <option value="WEEKLY">WEEKLY</option>
                <option value="MONTHLY">MONTHLY</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[#A1A1AA] mb-1">
              Designated Business Bank Label (Reference Only — Configured in Processor Dashboard)
            </label>
            <input
              type="text"
              maxLength={118}
              disabled={!canModifyTiers}
              value={draftConfig.designatedBankLabel}
              onChange={(e) =>
                setDraftConfig((d) => ({ ...d, designatedBankLabel: e.target.value }))
              }
              placeholder="e.g. Anivora Media LLC · Business Checking (Configured in Stripe Payouts)"
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-5 pt-4">
            <label className="inline-flex items-center gap-2 text-[#F5F5F7] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canModifyTiers}
                checked={draftConfig.localizationEnabled}
                onChange={(e) =>
                  setDraftConfig((d) => ({ ...d, localizationEnabled: e.target.checked }))
                }
                className="accent-[#E21B3C]"
              />
              Enable multi-currency localization
            </label>
            <label className="inline-flex items-center gap-2 text-[#F5F5F7] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canModifyTiers}
                checked={draftConfig.merchantEligibilityVerified}
                onChange={(e) =>
                  setDraftConfig((d) => ({
                    ...d,
                    merchantEligibilityVerified: e.target.checked,
                  }))
                }
                className="accent-[#E21B3C]"
              />
              Merchant eligibility verified
            </label>
          </div>
        </div>

        {canModifyTiers && (
          <button
            type="submit"
            disabled={savingConfig}
            className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-xs font-medium text-[#F5F5F7]"
          >
            {savingConfig ? 'Saving Configuration...' : 'Save Pricing & Settlement Config'}
          </button>
        )}
      </form>

      {/* Tier Capabilities & Restriction Limits Configurator */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#E21B3C]" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
                Tier Entitlement &amp; Restriction Configurator
              </h3>
              <p className="text-[11px] text-[#A1A1AA]">
                Server-enforced limits for video resolution, concurrent streams, registered devices, downloads, AI quota, and Watch Party hosting.
              </p>
            </div>
          </div>
          {canModifyTiers && (
            <button
              type="button"
              disabled={savingTiers}
              onClick={() => void handleSaveTierLimits()}
              className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-xs font-medium text-[#F5F5F7]"
            >
              {savingTiers ? 'Saving Limits...' : 'Save Tier Restrictions'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
          {draftTiers.map((tier) => (
            <div
              key={tier.id}
              className="bg-[#171720] border border-white/[0.07] rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
                <span className="font-display font-bold text-sm text-[#F5F5F7]">
                  {tier.name} ({tier.id})
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
                  <input
                    type="checkbox"
                    disabled={!canModifyTiers}
                    checked={tier.recommended}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({ ...t, recommended: e.target.checked }))
                    }
                    className="accent-[#E21B3C]"
                  />
                  Recommended
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Max Quality</label>
                  <select
                    disabled={!canModifyTiers}
                    value={tier.limits.maxVideoQuality}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, maxVideoQuality: e.target.value as VideoQuality },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7]"
                  >
                    <option value="480p">480p</option>
                    <option value="720p">720p</option>
                    <option value="1080p">1080p</option>
                    <option value="4K">4K</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Streams</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    disabled={!canModifyTiers}
                    value={tier.limits.maxSimultaneousStreams}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, maxSimultaneousStreams: Number(e.target.value) },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Devices</label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    disabled={!canModifyTiers}
                    value={tier.limits.maxRegisteredDevices}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, maxRegisteredDevices: Number(e.target.value) },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Download Cap</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    disabled={!canModifyTiers}
                    value={tier.limits.offlineDownloadLimit}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: {
                          ...t.limits,
                          offlineDownloadLimit: Number(e.target.value),
                          offlineDownloadsEnabled: Number(e.target.value) > 0,
                        },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">AI / Day</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    disabled={!canModifyTiers}
                    value={tier.limits.aiCompanionDailyLimit}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, aiCompanionDailyLimit: Number(e.target.value) },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Watchlist (-1 ∞)</label>
                  <input
                    type="number"
                    min={-1}
                    max={10000}
                    disabled={!canModifyTiers}
                    value={tier.limits.watchlistLimit}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, watchlistLimit: Number(e.target.value) },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Sub-Profiles</label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    disabled={!canModifyTiers}
                    value={tier.limits.maxSubProfiles}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, maxSubProfiles: Number(e.target.value) },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Collections</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    disabled={!canModifyTiers}
                    value={tier.limits.maxCustomCollections}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, maxCustomCollections: Number(e.target.value) },
                      }))
                    }
                    className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1.5 text-[#F5F5F7] font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-1 text-[11px] text-[#A1A1AA]">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Ads Enabled</span>
                  <input
                    type="checkbox"
                    disabled={!canModifyTiers}
                    checked={tier.limits.adsEnabled}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, adsEnabled: e.target.checked },
                      }))
                    }
                    className="accent-[#E21B3C]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Watch Party Hosting</span>
                  <input
                    type="checkbox"
                    disabled={!canModifyTiers}
                    checked={tier.limits.watchPartyHosting}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, watchPartyHosting: e.target.checked },
                      }))
                    }
                    className="accent-[#E21B3C]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Early Access Releases</span>
                  <input
                    type="checkbox"
                    disabled={!canModifyTiers}
                    checked={tier.limits.earlyAccess}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, earlyAccess: e.target.checked },
                      }))
                    }
                    className="accent-[#E21B3C]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>VIP Exclusive Catalogue</span>
                  <input
                    type="checkbox"
                    disabled={!canModifyTiers}
                    checked={tier.limits.exclusiveReleases}
                    onChange={(e) =>
                      updateTierField(tier.id, (t) => ({
                        ...t,
                        limits: { ...t.limits, exclusiveReleases: e.target.checked },
                      }))
                    }
                    className="accent-[#E21B3C]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Promotional Offers Manager */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Promotional Discount Codes
            </h3>
          </div>
          <span className="text-[11px] text-[#A1A1AA]">
            Validated server-side on /api/payments/quote and checkout creation
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {draftPromos.map((promo) => (
            <div
              key={promo.code}
              className="bg-[#171720] border border-white/[0.06] rounded-lg p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#F5F5F7]">{promo.code}</span>
                  <span className="text-[11px] font-mono text-[#FF3655]">{promo.discountPct}% OFF</span>
                  <span className="text-[10px] font-mono text-[#A1A1AA]">
                    [{promo.applicableTiers.join(', ')}]
                  </span>
                </div>
                <p className="text-[11px] text-[#A1A1AA] truncate">{promo.description}</p>
              </div>
              {canModifyTiers && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={savingPromos}
                    onClick={() =>
                      void handleSavePromos(
                        draftPromos.map((p) =>
                          p.code === promo.code ? { ...p, active: !p.active } : p
                        )
                      )
                    }
                    className={`px-2.5 py-1 rounded text-[11px] border ${
                      promo.active
                        ? 'bg-[#101018] border-emerald-500/40 text-emerald-400'
                        : 'bg-[#101018] border-white/10 text-[#A1A1AA]'
                    }`}
                  >
                    {promo.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    disabled={savingPromos}
                    onClick={() =>
                      void handleSavePromos(draftPromos.filter((p) => p.code !== promo.code))
                    }
                    aria-label={`Delete promo ${promo.code}`}
                    className="p-1.5 rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {canModifyTiers && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanCode = newPromoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
              if (cleanCode.length < 2 || newPromoTiers.length === 0) return;
              const nextPromos: PromoOfferConfig[] = [
                ...draftPromos.filter((p) => p.code !== cleanCode),
                {
                  code: cleanCode,
                  discountPct: Math.max(1, Math.min(90, Number(newPromoDiscount) || 10)),
                  applicableTiers: newPromoTiers,
                  description: newPromoDesc.trim() || `${newPromoDiscount}% promotional discount`,
                  active: true,
                },
              ];
              setNewPromoCode('');
              setNewPromoDesc('');
              void handleSavePromos(nextPromos);
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-2 border-t border-white/[0.06] text-xs"
          >
            <input
              type="text"
              required
              minLength={2}
              maxLength={24}
              value={newPromoCode}
              onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
              placeholder="PROMO CODE"
              className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono uppercase"
            />
            <input
              type="number"
              min={1}
              max={90}
              required
              value={newPromoDiscount}
              onChange={(e) => setNewPromoDiscount(Number(e.target.value))}
              placeholder="Discount %"
              className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] font-mono tabular-nums"
            />
            <input
              type="text"
              value={newPromoDesc}
              onChange={(e) => setNewPromoDesc(e.target.value)}
              placeholder="Description (e.g. Spring launch offer)"
              className="sm:col-span-2 bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
            />
            <button
              type="submit"
              disabled={savingPromos}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] font-medium disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Promo
            </button>
            <div className="sm:col-span-5 flex flex-wrap items-center gap-3 text-[11px] text-[#A1A1AA]">
              <span>Applies to:</span>
              {(['BASIC', 'PREMIUM', 'ULTIMATE'] as const).map((tierId) => (
                <label key={tierId} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPromoTiers.includes(tierId)}
                    onChange={(e) =>
                      setNewPromoTiers((prev) =>
                        e.target.checked ? [...prev, tierId] : prev.filter((t) => t !== tierId)
                      )
                    }
                    className="accent-[#E21B3C]"
                  />
                  {tierId}
                </label>
              ))}
            </div>
          </form>
        )}
      </section>

      {/* Replaceable Payment Provider Eligibility Matrix */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-[#E21B3C]" />
          <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
            Replaceable Payment Provider Connection &amp; Eligibility Matrix
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(payments?.gateways || []).map((gw) => (
            <div key={gw.id} className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#F5F5F7]">{gw.name}</span>
                <span
                  className={`font-mono text-[10px] ${
                    gw.connected ? 'text-emerald-400' : 'text-[#FF3655]'
                  }`}
                >
                  {gw.status}
                </span>
              </div>
              <p className="text-[11px] text-[#A1A1AA]">{gw.region}</p>
              {gw.supportedMethods && (
                <p className="text-[11px] font-mono text-[#F5F5F7]">
                  Methods: {gw.supportedMethods.join(', ')}
                </p>
              )}
              <p className="text-[11px] text-[#A1A1AA] leading-relaxed">{gw.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Ledger, Invoices, Webhook Monitor & Subscriber Lifecycle Management */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
            Transactions, Invoices, Webhooks &amp; Bank Settlements
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['transactions', `Transactions (${payments?.transactions.length || 0})`],
                ['invoices', `Invoices (${payments?.invoices.length || 0})`],
                ['webhooks', `Webhooks (${payments?.webhooks.length || 0})`],
                ['settlements', `Settlements (${payments?.settlements.length || 0})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLedgerTab(id)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border whitespace-nowrap ${
                  ledgerTab === id
                    ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                    : 'bg-[#171720] border-white/10 text-[#A1A1AA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {ledgerTab === 'transactions' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Search transaction ID, UID, invoice number..."
                  className="w-full pl-8 pr-3 py-1.5 bg-[#171720] border border-white/10 rounded-lg text-xs text-[#F5F5F7]"
                />
              </div>
              <select
                value={txStatusFilter}
                onChange={(e) => setTxStatusFilter(e.target.value)}
                className="bg-[#171720] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-[#F5F5F7]"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUCCEEDED">SUCCEEDED</option>
                <option value="PENDING">PENDING</option>
                <option value="FAILED">FAILED</option>
                <option value="REFUNDED">REFUNDED</option>
              </select>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-6 text-center text-xs text-[#A1A1AA] space-y-1">
                <ShieldAlert className="w-5 h-5 text-[#FF3655] mx-auto" />
                <p className="text-[#F5F5F7] font-medium">0 matching verified transactions.</p>
                <p>Transactions are only recorded when live processor webhook verification succeeds.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[#A1A1AA]">
                      <th className="py-2 pr-3">ID / Invoice</th>
                      <th className="py-2 pr-3">Method</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 pr-3 font-mono text-[#F5F5F7]">{tx.invoiceNumber || tx.id}</td>
                        <td className="py-2 pr-3 text-[#A1A1AA]">{tx.paymentMethod}</td>
                        <td className="py-2 pr-3 text-[#F5F5F7]">{normalizePlanTier(tx.planTier)}</td>
                        <td className="py-2 pr-3 font-mono tabular-nums text-[#F5F5F7]">
                          {tx.totalAmount} {tx.currency}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[#FF3655]">{tx.status}</td>
                        <td className="py-2">
                          {tx.status === 'SUCCEEDED' && canModifyTiers && (
                            <button
                              type="button"
                              onClick={() => setRefundTargetId(tx.id)}
                              className="px-2.5 py-1 rounded bg-[#230910] border border-[#E21B3C]/40 text-[11px] text-[#FF3655]"
                            >
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {ledgerTab === 'webhooks' && (
          <div className="space-y-2">
            {!payments?.webhooks.length ? (
              <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-6 text-center text-xs text-[#A1A1AA] space-y-1">
                <Webhook className="w-5 h-5 text-[#FF3655] mx-auto" />
                <p className="text-[#F5F5F7] font-medium">No webhook deliveries logged yet.</p>
                <p>
                  Every incoming call to <code className="text-[#FF3655]">/api/payments/webhook/:provider</code> (including rejected invalid signatures) is recorded here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {payments.webhooks.map((wh) => (
                  <div
                    key={wh.id}
                    className="bg-[#171720] border border-white/[0.06] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-mono text-[#F5F5F7]">
                        {wh.provider.toUpperCase()} · {wh.eventType}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA]">{wh.detail}</p>
                    </div>
                    <span
                      className={`font-mono text-[11px] ${
                        wh.status === 'PROCESSED' ? 'text-emerald-400' : 'text-[#FF3655]'
                      }`}
                    >
                      {wh.status} · {wh.signatureVerified ? 'SIG_OK' : 'SIG_REJECTED'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {ledgerTab === 'invoices' && (
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-6 text-center text-xs text-[#A1A1AA] space-y-1">
            <Activity className="w-5 h-5 text-[#FF3655] mx-auto" />
            <p className="text-[#F5F5F7] font-medium">
              {payments?.invoices.length || 0} customer invoices generated.
            </p>
            <p>Invoices issue automatically upon verified webhook payment confirmation.</p>
          </div>
        )}

        {ledgerTab === 'settlements' && (
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-6 text-center text-xs text-[#A1A1AA] space-y-1.5">
            <Building2 className="w-5 h-5 text-[#FF3655] mx-auto" />
            <p className="text-[#F5F5F7] font-medium">
              Bank Settlement Target: {draftConfig.settlementCurrency} · Schedule: {draftConfig.settlementSchedule}
            </p>
            <p>{draftConfig.designatedBankLabel}</p>
            <p>
              Reconciliation reports (gross, processing fees, refunds/chargebacks, net payout) populate once live processor payouts settle.
            </p>
          </div>
        )}

        {/* Subscriber Entitlement & Lifecycle Management Table */}
        <div className="pt-4 border-t border-white/[0.06] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#F5F5F7]">
                Subscriber Entitlement &amp; Lifecycle Controls
              </p>
              <p className="text-[11px] text-[#A1A1AA]">
                Server-enforced tier overrides, suspension, restoration, and end-of-cycle cancellations (does not create fake charges).
              </p>
            </div>
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={subscriberSearch}
                onChange={(e) => setSubscriberSearch(e.target.value)}
                placeholder="Filter members..."
                className="w-full pl-8 pr-3 py-1.5 bg-[#171720] border border-white/10 rounded-lg text-xs text-[#F5F5F7]"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2 pr-4">Member</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Subscription Status</th>
                  <th className="py-2 pr-4">Entitlement Tier</th>
                  <th className="py-2 text-right">Lifecycle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredSubscribers.map((u) => {
                  const sub = subByUid.get(u.uid);
                  const ov = overrideByUid.get(u.uid);
                  const currentTier = ov?.planTier || normalizePlanTier(u.planTier);
                  const isSubSuspended = Boolean(ov?.suspended) || sub?.status === 'SUSPENDED';
                  return (
                    <tr key={u.uid}>
                      <td className="py-2 pr-4 font-medium text-[#F5F5F7]">
                        {u.username}
                        <span className="block font-mono text-[10px] text-[#A1A1AA]">{u.uid}</span>
                      </td>
                      <td className="py-2 pr-4 font-mono text-[#A1A1AA]">{u.role}</td>
                      <td className="py-2 pr-4 font-mono text-[11px]">
                        {isSubSuspended ? (
                          <span className="text-[#FF3655]">SUSPENDED</span>
                        ) : sub ? (
                          <span className="text-[#F5F5F7]">
                            {sub.status} · {sub.billingInterval}
                            {sub.cancelAtPeriodEnd ? ' (Ends cycle)' : ''}
                          </span>
                        ) : (
                          <span className="text-[#A1A1AA]">STANDARD / OVERRIDE</span>
                        )}
                      </td>
                      <td className="py-2 pr-4">
                        <select
                          aria-label={`Plan tier for ${u.username}`}
                          disabled={!canModifyTiers || updatingUid === u.uid}
                          value={currentTier}
                          onChange={(e) =>
                            void handleManageSubscriber(
                              u.uid,
                              u.username,
                              'SET_TIER',
                              e.target.value as PlanTier
                            )
                          }
                          className="bg-[#171720] border border-white/10 rounded px-2 py-1 text-xs text-[#F5F5F7] disabled:opacity-50"
                        >
                          <option value="FREE">FREE</option>
                          <option value="BASIC">BASIC</option>
                          <option value="PREMIUM">PREMIUM</option>
                          <option value="ULTIMATE">ULTIMATE</option>
                        </select>
                      </td>
                      <td className="py-2 text-right">
                        {canModifyTiers && (
                          <div className="inline-flex items-center gap-1.5">
                            {!isSubSuspended ? (
                              <button
                                type="button"
                                disabled={updatingUid === u.uid || u.uid === firebaseUser?.uid}
                                onClick={() =>
                                  void handleManageSubscriber(
                                    u.uid,
                                    u.username,
                                    'SUSPEND',
                                    undefined,
                                    'Membership suspended by administrator'
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#230910] border border-[#E21B3C]/40 text-[11px] text-[#FF3655] disabled:opacity-40"
                              >
                                <Ban className="w-3 h-3" />
                                Suspend
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={updatingUid === u.uid}
                                onClick={() =>
                                  void handleManageSubscriber(u.uid, u.username, 'RESTORE')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#171720] border border-emerald-500/40 text-[11px] text-emerald-400 disabled:opacity-40"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Restore
                              </button>
                            )}
                            {sub && sub.status === 'ACTIVE' && !sub.cancelAtPeriodEnd && (
                              <button
                                type="button"
                                disabled={updatingUid === u.uid}
                                onClick={() =>
                                  void handleManageSubscriber(u.uid, u.username, 'CANCEL')
                                }
                                className="px-2.5 py-1 rounded bg-[#171720] border border-white/10 text-[11px] text-[#A1A1AA] hover:text-[#F5F5F7] disabled:opacity-40"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(refundTargetId)}
        title="Confirm Payment Refund"
        message={`Issue a refund for server-verified transaction ${refundTargetId || ''}? This updates the transaction and invoice status to REFUNDED.`}
        confirmLabel="Issue Refund"
        danger
        onConfirm={handleConfirmRefund}
        onCancel={() => setRefundTargetId(null)}
      />
    </div>
  );
}
