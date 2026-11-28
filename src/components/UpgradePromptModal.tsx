import React from 'react';
import { ArrowRight, Check, Crown, Lock, X } from 'lucide-react';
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
}

export function UpgradePromptModal({
  prompt,
  tiers,
  onClose,
  onComparePlans,
}: UpgradePromptModalProps) {
  if (!prompt) return null;

  const targetTierDef = getTierDefinition(prompt.requiredTier, tiers);
  const currentTierDef = getTierDefinition(prompt.currentTier, tiers);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div className="w-full max-w-lg bg-[#101018] border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-white/[0.08] flex items-start justify-between gap-4 bg-gradient-to-br from-[#B11226]/20 via-[#101018] to-[#101018]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#B11226]/25 border border-[#E21B3C]/40 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#FF3655]" />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#FF3655]">
                {currentTierDef.name} Plan → {targetTierDef.name} Required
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
            className="p-1.5 rounded-lg bg-[#171720] border border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-[#A1A1AA] leading-relaxed">{prompt.message}</p>

          <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#FF3655]" />
                <span className="text-sm font-semibold text-[#F5F5F7]">
                  {targetTierDef.name} Plan Highlights
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#FF3655]">
                ${targetTierDef.monthlyUsd.toFixed(2)}/mo · ${targetTierDef.annualUsd.toFixed(2)}/yr
              </span>
            </div>
            <ul className="space-y-2 text-xs text-[#F5F5F7]">
              {targetTierDef.benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#E21B3C] shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-[#171720] border border-white/10 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              Stay on {currentTierDef.name}
            </button>
            <button
              type="button"
              onClick={() => onComparePlans(targetTierDef.id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-semibold text-[#F5F5F7] transition-colors"
            >
              Compare &amp; Upgrade to {targetTierDef.name}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
