import React, { useState } from 'react';
import { Bookmark, Check, Play, BookOpen, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canTierAccess, resolveContentAccessTier } from '../shared/entitlements';
import type { MediaSummary } from '../types/anivora';

interface MediaCardProps {
  media: MediaSummary;
  onSelect: (media: MediaSummary) => void;
  onQuickSave?: (media: MediaSummary) => void;
  inLibrary?: boolean;
  progressLabel?: string;
}

export function MediaCard({
  media,
  onSelect,
  onQuickSave,
  inLibrary = false,
  progressLabel,
}: MediaCardProps) {
  const { effectiveTier, contentAccessMap, isPrimaryAdmin, isAdmin } = useAuth();
  const [imgError, setImgError] = useState(false);

  const requiredTier = resolveContentAccessTier(media, contentAccessMap);
  const locked =
    !(isPrimaryAdmin || isAdmin) && !canTierAccess(effectiveTier, requiredTier);

  const metaParts: string[] = [];
  if (media.seasonYear) metaParts.push(String(media.seasonYear));
  if (media.format) metaParts.push(media.format.replace(/_/g, ' '));
  if (media.averageScore) metaParts.push(`${media.averageScore}%`);

  return (
    <article className="group flex flex-col w-full min-w-0">
      <div className="media-card-surface relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-[#171720] border border-white/[0.07] shadow-[0_18px_40px_-28px_rgba(0,0,0,0.9)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:border-white/20">
        <button
          type="button"
          onClick={() => onSelect(media)}
          className="block w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080D]"
        >
          {media.coverImage && !imgError ? (
            <img
              src={media.coverImage}
              alt={media.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#171720] via-[#101018] to-[#230B12] text-center">
              {media.type === 'MANGA' ? (
                <BookOpen className="w-7 h-7 text-[#E21B3C] mb-2" />
              ) : (
                <Play className="w-7 h-7 text-[#E21B3C] mb-2" />
              )}
              <span className="text-xs font-medium text-[#F5F5F7] line-clamp-3">
                {media.title}
              </span>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-[#08080D]/95 via-[#08080D]/20 to-transparent opacity-80 group-hover:opacity-95 transition-opacity pointer-events-none" />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
            <span className="w-12 h-12 rounded-full bg-[#B11226]/92 border border-white/20 flex items-center justify-center shadow-lg">
              {media.type === 'MANGA' ? (
                <BookOpen className="w-5 h-5 text-white" />
              ) : (
                <Play className="w-5 h-5 text-white fill-current" />
              )}
            </span>
          </div>
        </button>

        {requiredTier !== 'FREE' && (
          <div
            className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border ${
              locked
                ? 'bg-[#08080D]/90 border-[#E21B3C]/60 text-[#FF3655]'
                : 'bg-[#08080D]/80 border-white/15 text-[#F5F5F7]'
            }`}
          >
            {locked && <Lock className="w-2.5 h-2.5" />}
            {requiredTier}
          </div>
        )}

        {onQuickSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickSave(media);
            }}
            aria-label={inLibrary ? 'Saved in library' : 'Add to library'}
            className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-md flex items-center justify-center transition-colors border ${
              inLibrary
                ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#08080D]/80 border-white/10 text-[#F5F5F7] hover:bg-[#B11226]'
            }`}
          >
            {inLibrary ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
        )}

        {progressLabel && (
          <div className="absolute left-2.5 bottom-2.5 text-[11px] font-mono tabular-nums text-[#F5F5F7] bg-[#08080D]/85 px-2 py-0.5 rounded border border-white/10">
            {progressLabel}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSelect(media)}
        title={media.title}
        className="mt-2.5 w-full min-w-0 text-left focus:outline-none"
      >
        <h3 className="text-[13px] leading-snug font-medium text-[#F5F5F7] group-hover:text-[#FF3655] transition-colors line-clamp-2 break-words [overflow-wrap:anywhere] min-h-[2.5rem]">
          {media.title}
        </h3>
        <p className="mt-1 text-[11px] leading-tight text-[#A1A1AA] tabular-nums line-clamp-1">
          {metaParts.length ? metaParts.join(' · ') : media.type}
        </p>
      </button>
    </article>
  );
}
