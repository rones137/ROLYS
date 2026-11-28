import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  FileText,
  HardDriveDownload,
  Laptop,
  RefreshCw,
  Trash2,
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
  BillingInvoiceDoc,
  PaymentTransactionDoc,
  PlanTier,
  SubscriptionRecordDoc,
} from '../types/anivora';

interface CustomerBillingSummary {
  subscription: SubscriptionRecordDoc | null;
  transactions: PaymentTransactionDoc[];
  invoices: BillingInvoiceDoc[];
  hasFailedPaymentAlert: boolean;
  checkedAt: string;
}

export function BillingSettingsSection({
  onFeedback,
}: {
  onFeedback: (msg: string) => void;
}) {
  const {
    firebaseUser,
    isPrimaryAdmin,
    effectiveTier,
    entitlement,
    activeLimits,
    tierDefinitions,
    planPricing,
    getIdToken,
    refreshEntitlement,
    removeRegisteredDevice,
  } = useAuth();
  const [summary, setSummary] = useState<CustomerBillingSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkoutTarget, setCheckoutTarget] = useState<{
    tier: PlanTier;
    name: string;
  } | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<BillingInvoiceDoc | null>(null);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [busyDownloadId, setBusyDownloadId] = useState<string | null>(null);

  const loadBillingSummary = async () => {
    const token = await getIdToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/payments/customer/summary', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setSummary((await res.json()) as CustomerBillingSummary);
      }
      await refreshEntitlement();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBillingSummary();
  }, [firebaseUser?.uid, getIdToken]);

  const handleOpenPortal = async () => {
    const token = await getIdToken();
    const res = await fetch('/api/payments/portal', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const json = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !json.url) {
      onFeedback(json.error || 'Customer billing portal requires an active processor subscription.');
      return;
    }
    window.location.assign(json.url);
  };

  const handleCancelOrReactivate = async (cancel: boolean) => {
    const token = await getIdToken();
    const endpoint = cancel
      ? '/api/payments/subscription/cancel'
      : '/api/payments/subscription/reactivate';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      onFeedback(json.error || 'No active recurring subscription found.');
      return;
    }
    onFeedback(
      cancel
        ? 'Recurring renewal cancelled at period end.'
        : 'Recurring subscription reactivated.'
    );
    await loadBillingSummary();
  };

  const handleDowngradeTier = async (targetTier: PlanTier) => {
    const token = await getIdToken();
    const res = await fetch('/api/payments/subscription/change-plan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ targetTier, immediate: true }),
    });
    const json = (await res.json()) as { message?: string; error?: string };
    if (!res.ok) {
      onFeedback(json.error || 'Unable to downgrade plan.');
      return;
    }
    onFeedback(
      json.message ||
        `Switched to ${targetTier}. Your watchlist, favorites, and watch history remain preserved.`
    );
    await loadBillingSummary();
  };

  const handleDeleteDownload = async (downloadId: string) => {
    setBusyDownloadId(downloadId);
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/downloads/${encodeURIComponent(downloadId)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        await refreshEntitlement();
        onFeedback('Removed offline download slot.');
      }
    } finally {
      setBusyDownloadId(null);
    }
  };

  const downloadInvoiceReceipt = (inv: BillingInvoiceDoc) => {
    const lines = [
      'ANIVORA ENTERTAINMENT PLATFORM — OFFICIAL RECEIPT',
      '===================================================',
      `Invoice Number : ${inv.invoiceNumber}`,
      `Issued At      : ${inv.issuedAt}`,
      `Status         : ${inv.status}`,
      `Plan Tier      : ${inv.planTier}`,
      `Payment Method : ${inv.paymentMethod}`,
      `Subtotal       : ${inv.subtotalAmount} ${inv.currency}`,
      `Tax            : ${inv.taxAmount} ${inv.currency}`,
      `Total Paid     : ${inv.totalAmount} ${inv.currency}`,
      `Transaction ID : ${inv.transactionId}`,
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.invoiceNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sub = summary?.subscription;
  const currentTierDef = getTierDefinition(effectiveTier, tierDefinitions);
  const nextUpgradeTier: PlanTier =
    effectiveTier === 'FREE'
      ? 'BASIC'
      : effectiveTier === 'BASIC'
      ? 'PREMIUM'
      : 'ULTIMATE';
  const nextUpgradeDef = getTierDefinition(nextUpgradeTier, tierDefinitions);

  return (
    <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-[#E21B3C]" />
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Membership, Devices &amp; Billing
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void loadBillingSummary()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Billing
        </button>
      </div>

      {summary?.hasFailedPaymentAlert && (
        <div className="bg-[#230910] border border-[#E21B3C]/60 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-[#FF3655] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#F5F5F7]">Payment Attention Required</p>
              <p className="text-[#A1A1AA]">
                {sub?.lastPaymentError ||
                  'A recent renewal attempt failed. Paid access is paused until billing succeeds.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleOpenPortal()}
            className="px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
          >
            Update Payment Method
          </button>
        </div>
      )}

      {/* Current Plan & Entitlement Quotas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 space-y-1.5">
          <p className="text-[11px] text-[#A1A1AA]">Current Active Tier</p>
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#FF3655]" />
            <p className="font-display text-lg font-bold text-[#F5F5F7]">
              {currentTierDef.name} ({effectiveTier})
            </p>
          </div>
          <p className="text-[11px] text-[#A1A1AA]">
            {isPrimaryAdmin
              ? 'Owner unlock · full Ultimate access'
              : sub
                ? `Status: ${sub.status}${sub.cancelAtPeriodEnd ? ' (Cancels at period end)' : ''}`
                : effectiveTier === 'FREE'
                  ? 'Free Membership active · Ad-supported 480p'
                  : `${currentTierDef.name} membership active`}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">
            Max Quality: {activeLimits.maxVideoQuality} ·{' '}
            {activeLimits.adsEnabled ? 'Ads On' : 'Ad-Free'} · AI:{' '}
            {entitlement?.usage.aiUsedToday ?? 0}/{activeLimits.aiCompanionDailyLimit}/day
          </p>
        </div>

        <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 space-y-1.5">
          <p className="text-[11px] text-[#A1A1AA]">Next Renewal &amp; Method</p>
          <p className="text-sm font-semibold text-[#F5F5F7]">
            {sub?.currentPeriodEnd
              ? new Date(sub.currentPeriodEnd).toLocaleDateString()
              : 'No active renewal'}
          </p>
          <div className="pt-0.5">
            {sub ? (
              <PaymentBrandMark method={sub.paymentMethod} />
            ) : (
              <p className="text-[11px] text-[#A1A1AA]">
                Visa, Mastercard, Apple Pay, Google Pay &amp; PayPal supported
              </p>
            )}
          </div>
        </div>

        <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 flex flex-col justify-between gap-2">
          <p className="text-[11px] text-[#A1A1AA]">Subscription Controls</p>
          <div className="flex flex-wrap gap-2">
            {effectiveTier !== 'ULTIMATE' ? (
              <button
                type="button"
                onClick={() =>
                  setCheckoutTarget({
                    tier: nextUpgradeTier,
                    name: nextUpgradeDef.name,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[11px] font-medium text-[#F5F5F7]"
              >
                Upgrade to {nextUpgradeDef.name}
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setCheckoutTarget({
                    tier: 'ULTIMATE',
                    name: 'Ultimate',
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[11px] font-medium text-[#F5F5F7]"
              >
                Open Checkout
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleOpenPortal()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#101018] border border-white/10 text-[11px] text-[#F5F5F7]"
            >
              <ExternalLink className="w-3 h-3" />
              Billing Portal
            </button>
            {sub && sub.status === 'ACTIVE' && (
              <button
                type="button"
                onClick={() => void handleCancelOrReactivate(!sub.cancelAtPeriodEnd)}
                className="px-3 py-1.5 rounded-lg bg-[#101018] border border-white/10 text-[11px] text-[#FF3655]"
              >
                {sub.cancelAtPeriodEnd ? 'Reactivate Renewal' : 'Cancel Renewal'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4-Tier Quick Plan Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PLAN_TIER_ORDER.map((tierId) => {
          const def = getTierDefinition(tierId, tierDefinitions);
          const isCurrent = effectiveTier === tierId;
          const isDowngrade = PLAN_TIER_RANK[tierId] < PLAN_TIER_RANK[effectiveTier];
          const priceLabel =
            tierId === 'FREE' ? 'Free' : `$${def.monthlyUsd.toFixed(2)}/mo`;
          return (
            <button
              key={tierId}
              type="button"
              disabled={isCurrent}
              onClick={() => {
                if (tierId === 'FREE' && isDowngrade) {
                  void handleDowngradeTier(tierId);
                } else if (!isCurrent) {
                  setCheckoutTarget({ tier: tierId, name: def.name });
                }
              }}
              className={`flex items-center justify-between px-4 py-2.5 rounded-lg border text-xs transition-colors ${
                isCurrent
                  ? 'bg-[#230910] border-[#E21B3C]/60 text-[#F5F5F7] cursor-default'
                  : 'bg-[#171720] hover:border-[#E21B3C]/60 border-white/[0.08]'
              }`}
            >
              <span className="font-medium text-[#F5F5F7]">
                {def.name} {isCurrent ? '(Active)' : isDowngrade ? '(Switch)' : ''}
              </span>
              <span className="font-mono text-[#FF3655] tabular-nums">{priceLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Registered Devices & Offline Downloads */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5">
              <Laptop className="w-3.5 h-3.5 text-[#E21B3C]" />
              Registered Devices
            </span>
            <span className="font-mono text-[#A1A1AA] tabular-nums">
              {entitlement?.devices.length ?? 0} / {entitlement?.limits.maxRegisteredDevices ?? 1}
            </span>
          </div>
          {!entitlement?.devices.length ? (
            <p className="text-xs text-[#A1A1AA] bg-[#171720] border border-white/[0.06] rounded-lg p-4">
              Your current browser registers automatically once signed in.
            </p>
          ) : (
            <div className="space-y-2">
              {entitlement.devices.map((dev) => (
                <div
                  key={dev.deviceId}
                  className="bg-[#171720] border border-white/[0.06] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#F5F5F7] truncate">{dev.deviceName}</p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      {dev.platform} · Last active {new Date(dev.lastActiveAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyDeviceId === dev.deviceId}
                    onClick={async () => {
                      setBusyDeviceId(dev.deviceId);
                      try {
                        await removeRegisteredDevice(dev.deviceId);
                        onFeedback(`Removed device ${dev.deviceName}.`);
                      } finally {
                        setBusyDeviceId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#101018] border border-white/10 text-[11px] text-[#FF3655] disabled:opacity-40"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5">
              <HardDriveDownload className="w-3.5 h-3.5 text-[#E21B3C]" />
              Offline Downloads
            </span>
            <span className="font-mono text-[#A1A1AA] tabular-nums">
              {activeLimits.offlineDownloadsEnabled
                ? `${entitlement?.downloads.length ?? 0} / ${activeLimits.offlineDownloadLimit}`
                : 'Premium Required'}
            </span>
          </div>
          {!activeLimits.offlineDownloadsEnabled ? (
            <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 text-xs text-[#A1A1AA] flex items-center justify-between gap-3">
              <span>Offline downloads unlock on Premium (25) and Ultimate (100).</span>
              <button
                type="button"
                onClick={() => setCheckoutTarget({ tier: 'PREMIUM', name: 'Premium' })}
                className="px-2.5 py-1 rounded bg-[#B11226] text-[#F5F5F7] shrink-0"
              >
                Upgrade
              </button>
            </div>
          ) : !(entitlement?.downloads.length) ? (
            <p className="text-xs text-[#A1A1AA] bg-[#171720] border border-white/[0.06] rounded-lg p-4">
              No episodes or chapters saved for offline viewing yet.
            </p>
          ) : (
            <div className="space-y-2">
              {entitlement.downloads.map((dl) => (
                <div
                  key={dl.id}
                  className="bg-[#171720] border border-white/[0.06] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#F5F5F7] truncate">
                      {dl.title} · {dl.mediaType === 'ANIME' ? 'Ep' : 'Ch'} {dl.episodeOrChapter}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      {dl.quality} · {dl.sizeMb} MB · Expires{' '}
                      {new Date(dl.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyDownloadId === dl.id}
                    onClick={() => void handleDeleteDownload(dl.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#101018] border border-white/10 text-[11px] text-[#FF3655] disabled:opacity-40"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Payment History & Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#F5F5F7]">Payment History</p>
          {!summary?.transactions.length ? (
            <p className="text-xs text-[#A1A1AA] bg-[#171720] border border-white/[0.06] rounded-lg p-4">
              No verified payment transactions recorded for this account yet.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="bg-[#171720] border border-white/[0.06] rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-medium text-[#F5F5F7]">
                      {tx.planTier} ({tx.billingInterval || 'MONTH'}) · {tx.paymentMethod}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      {tx.status} · {String(tx.createdAt).slice(0, 10)}
                      {tx.promoCode ? ` · Promo: ${tx.promoCode}` : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-[#F5F5F7]">
                    {tx.totalAmount} {tx.currency}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#F5F5F7]">Invoices &amp; Receipts</p>
          {!summary?.invoices.length ? (
            <p className="text-xs text-[#A1A1AA] bg-[#171720] border border-white/[0.06] rounded-lg p-4">
              Receipts and itemized VAT/tax invoices appear here after verified checkout.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.invoices.map((inv) => (
                <div
                  key={inv.invoiceNumber}
                  className="bg-[#171720] border border-white/[0.06] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-mono font-semibold text-[#F5F5F7]">{inv.invoiceNumber}</p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      {inv.status} · {inv.totalAmount} {inv.currency}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#101018] border border-white/10 text-[11px] text-[#F5F5F7]"
                    >
                      <FileText className="w-3 h-3" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadInvoiceReceipt(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#101018] border border-white/10 text-[11px] text-[#FF3655]"
                    >
                      <Download className="w-3 h-3" />
                      Receipt
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectedInvoice && (
        <div className="bg-[#08080D] border border-white/15 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono font-semibold text-[#FF3655]">
              Invoice {selectedInvoice.invoiceNumber}
            </span>
            <button
              type="button"
              onClick={() => setSelectedInvoice(null)}
              className="text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              Close
            </button>
          </div>
          <p className="text-[#A1A1AA]">
            Plan: {selectedInvoice.planTier} · Subtotal: {selectedInvoice.subtotalAmount}{' '}
            {selectedInvoice.currency} · Tax: {selectedInvoice.taxAmount}{' '}
            {selectedInvoice.currency} · Total: {selectedInvoice.totalAmount}{' '}
            {selectedInvoice.currency}
          </p>
        </div>
      )}

      {checkoutTarget && (
        <CheckoutModal
          open={Boolean(checkoutTarget)}
          planTier={checkoutTarget.tier}
          planName={checkoutTarget.name}
          initialCurrency={planPricing.defaultCurrency}
          onClose={() => setCheckoutTarget(null)}
        />
      )}
    </section>
  );
}
