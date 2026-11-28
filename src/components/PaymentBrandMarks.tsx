import React from 'react';
import type { PaymentMethodId } from '../types/anivora';

export function PaymentBrandMark({ method }: { method: PaymentMethodId }) {
  if (method === 'VISA') {
    return (
      <span
        className="inline-flex items-center justify-center px-2.5 py-1 rounded bg-[#142688] border border-white/15"
        aria-label="Visa"
      >
        <svg viewBox="0 0 48 16" className="h-3.5 w-auto" fill="none">
          <text
            x="2"
            y="13"
            fill="#FFFFFF"
            fontFamily="sans-serif"
            fontWeight="800"
            fontStyle="italic"
            fontSize="13"
            letterSpacing="0.5"
          >
            VISA
          </text>
        </svg>
      </span>
    );
  }

  if (method === 'MASTERCARD') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1C1C28] border border-white/15"
        aria-label="Mastercard"
      >
        <svg viewBox="0 0 32 20" className="h-3.5 w-auto" fill="none">
          <circle cx="11" cy="10" r="8" fill="#EB001B" />
          <circle cx="21" cy="10" r="8" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
        <span className="text-[10px] font-semibold text-[#F5F5F7] tracking-tight">Mastercard</span>
      </span>
    );
  }

  if (method === 'APPLE_PAY') {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded bg-black border border-white/20 text-[11px] font-semibold text-white">
        Apple Pay
      </span>
    );
  }

  if (method === 'GOOGLE_PAY') {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#1C1C28] border border-white/20 text-[11px] font-semibold text-[#F5F5F7]">
        Google Pay
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#003087] border border-white/20 text-[11px] font-bold italic text-white">
      PayPal
    </span>
  );
}
