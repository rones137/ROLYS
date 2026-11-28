import React from 'react';
import { createPortal } from 'react-dom';
import { CreditCard, Check, Crown, Lock, X } from 'lucide-react';
import { getTierDefinition, PlanTier } from '../shared/entitlements';
import type { SubscriptionTierDefinition } from '../types/anivora';

export interface UpgradePromptContextState {
  title?: string;
  message: string;
  currentTier: PlanTier;
  requiredTier: PlanTier;
  reasonCode?: string;
}

interface UpgradePromptModalProps {
  prompt: UpgradePromptContextState | null;
  tiers?: SubscriptionTierDefinition[];
  onClose: () => void;
  onComparePlans: (targetTier: PlanTier) => void;
  onSubscribeWithCard: (targetTier: PlanTier) => void;
}

export function UpgradePromptModal({
  prompt,
  tiers,
  onClose,
  onComparePlans,
  onSubscribeWithCard,
}: UpgradePromptModalProps) {
  if (!prompt) return null;

  const targetTierDef = getTierDefinition(prompt.requiredTier, tiers);
  const currentTierDef = getTierDefinition(prompt.currentTier, tiers);

  const sheet = (
    <div
      className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <button type="button" aria-label="Close" className="absolute inset-0" onClick={onClose} />
      <div className="relative z-[201] w-full max-w-md bg-[#111114] border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-white/[0.08] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#B11226]/25 border border-[#E21B3C]/40 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#FF3655]" />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#FF3655]">
                {currentTierDef.name} → {targetTierDef.name}
              </p>
              <h2
                id="upgrade-modal-title"
                className="font-display text-lg font-bold text-[#F5F5F7]"
              >
                {prompt.title || `Upgrade to ${targetTierDef.name}`}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade prompt"
            className="p-1.5 rounded-lg bg-white/5 text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-[#A1A1AA] leading-relaxed">{prompt.message}</p>

          <div className="bg-[#0A0A0E] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#FF3655]" />
                <span className="text-sm font-semibold text-[#F5F5F7]">
                  {targetTierDef.name}
                </span>
              </div>
              <span className="text-sm font-semibold tabular-nums text-[#F5F5F7]">
                ${targetTierDef.monthlyUsd.toFixed(2)}
                <span className="text-[11px] font-normal text-[#A1A1AA]">/mo</span>
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#C4C4CC]">
              {targetTierDef.benefits.slice(0, 4).map((benefit) => (
                <li key={benefit} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#E21B3C] shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onSubscribeWithCard(targetTierDef.id)}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#B11226] hover:bg-[#E21B3C] text-sm font-semibold text-white"
          >
            <CreditCard className="w-4 h-4" />
            Subscribe with Card · ${targetTierDef.monthlyUsd.toFixed(2)}/mo
          </button>
          <button
            type="button"
            onClick={() => onComparePlans(targetTierDef.id)}
            className="w-full py-2.5 rounded-xl border border-white/10 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            Compare all plans
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
}
