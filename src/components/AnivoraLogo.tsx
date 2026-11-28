import React from 'react';
import { ANIVORA_ASSETS } from '../constants/assets';

interface AnivoraLogoProps {
  compact?: boolean;
  onClick?: () => void;
}

/**
 * Official ANIVORA Brand Logo.
 */
export function AnivoraLogo({ compact = false, onClick }: AnivoraLogoProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B3C] rounded-lg group"
      aria-label="ANIVORA Home"
    >
      <div
        className={`${
          compact ? 'w-9 h-9 rounded-lg' : 'w-11 h-11 rounded-lg'
        } overflow-hidden bg-black border border-white/15 group-hover:border-[#E21B3C]/60 transition-colors shrink-0 shadow-sm`}
      >
        <img
          src={ANIVORA_ASSETS.officialLogo}
          alt="ANIVORA official logo"
          className={
            compact
              ? 'w-full h-full object-cover object-[50%_20%] scale-[1.28]'
              : 'w-full h-full object-contain'
          }
        />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span className="block font-display text-lg font-bold tracking-wider text-[#F5F5F7]">
            ANIV<span className="text-[#E21B3C]">O</span>RA
          </span>
          <span className="block text-[9px] font-medium tracking-[0.2em] text-[#A1A1AA] uppercase">
            Watch · Read · Discover
          </span>
        </div>
      )}
    </button>
  );
}
