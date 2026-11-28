import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Bookmark, Calendar, ChevronLeft, ChevronRight, CreditCard, Info, MessageSquare, Play } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ANIVORA_ASSETS } from '../constants/assets';
import { useAuth } from '../context/AuthContext';
import { PLAN_TIER_RANK, type PlanTier } from '../shared/entitlements';
import { MediaCard } from './MediaCard';
import type {
  AiringScheduleItem,
  AppView,
  CommunityPostDoc,
  HomeCatalogueResponse,
  LibraryEntryDoc,
  MediaSummary,
  MediaType,
  ReleaseAlertDoc,
} from '../types/anivora';

interface HomeViewProps {
  catalogue: HomeCatalogueResponse | null;
  loading: boolean;
  error: string | null;
  library: LibraryEntryDoc[];
  communityPosts: CommunityPostDoc[];
  scheduleItems: AiringScheduleItem[];
  releaseAlerts: ReleaseAlertDoc[];
  onRetry: () => void;
  onSelectMedia: (media: MediaSummary) => void;
  onQuickSave: (media: MediaSummary) => void;
  onToggleAlert: (media: MediaSummary) => void;
  onOpenLibraryMedia: (type: MediaType, id: number, mode: 'detail' | 'watch' | 'reader') => void;
  onNavigate: (view: AppView, category?: string) => void;
  onSubscribeWithCard?: (tier: PlanTier) => void;
}

function MediaRail({
  title,
  subtitle,
  items,
  libraryMap,
  onSelectMedia,
  onQuickSave,
  onSeeAll,
}: {
  title: string;
  subtitle?: string;
  items: MediaSummary[];
  libraryMap: Map<string, LibraryEntryDoc>;
  onSelectMedia: (m: MediaSummary) => void;
  onQuickSave: (m: MediaSummary) => void;
  onSeeAll?: () => void;
}) {
  if (!items.length) return null;
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4 px-4 md:px-8">
        <div>
          <h2 className="font-display text-xl md:text-2xl font-semibold tracking-tight text-[#F5F5F7]">
            {title}
          </h2>
          {subtitle && <p className="text-sm text-[#A1A1AA] mt-1">{subtitle}</p>}
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] hover:text-[#FF3655] transition-colors whitespace-nowrap shrink-0"
          >
            View all
          </button>
        )}
      </div>

      <div className="flex gap-3.5 md:gap-4 overflow-x-auto no-scrollbar px-4 md:px-8 pb-1 snap-x snap-mandatory">
        {items.slice(0, 12).map((media, index) => (
          <motion.div
            key={`${media.type}-${media.id}`}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.28) }}
            className="w-[158px] sm:w-[176px] md:w-[188px] shrink-0 snap-start min-w-0"
          >
            <MediaCard
              media={media}
              onSelect={onSelectMedia}
              onQuickSave={onQuickSave}
              inLibrary={libraryMap.has(`${media.type}_${media.id}`)}
            />
          </motion.div>
        ))}
      </div>
    </section>
  );
}

export function HomeView({
  catalogue,
  loading,
  error,
  library,
  communityPosts,
  scheduleItems,
  releaseAlerts,
  onRetry,
  onSelectMedia,
  onQuickSave,
  onToggleAlert,
  onOpenLibraryMedia,
  onNavigate,
  onSubscribeWithCard,
}: HomeViewProps) {
  const { effectiveTier, isPrimaryAdmin } = useAuth();
  const showSubscribeStrip =
    !isPrimaryAdmin && PLAN_TIER_RANK[effectiveTier] < PLAN_TIER_RANK.PREMIUM;
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroImgError, setHeroImgError] = useState(false);
  const [paused, setPaused] = useState(false);

  const featured = catalogue?.featured || [];
  const activeHero = featured[heroIndex] || null;

  useEffect(() => {
    setHeroImgError(false);
  }, [heroIndex, activeHero?.id]);

  useEffect(() => {
    if (featured.length < 2 || paused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % featured.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [featured.length, paused]);

  const libraryMap = new Map<string, LibraryEntryDoc>();
  for (const item of library) {
    libraryMap.set(`${item.mediaType}_${item.mediaId}`, item);
  }

  const continueWatching = library.filter(
    (entry) => entry.mediaType === 'ANIME' && entry.status === 'WATCHING'
  );
  const continueReading = library.filter(
    (entry) => entry.mediaType === 'MANGA' && entry.status === 'READING'
  );

  const alertMap = new Map<string, ReleaseAlertDoc>();
  for (const a of releaseAlerts) {
    alertMap.set(a.mediaKey, a);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const upcomingStrip = scheduleItems
    .filter((slot) => slot.airingAt >= nowSec - 3600)
    .slice(0, 8);

  const formatSlotTime = (airingAtSec: number) => {
    const diff = airingAtSec - nowSec;
    const localTime = new Date(airingAtSec * 1000).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    if (diff <= 0) return `Aired · ${localTime}`;
    const mins = Math.floor(diff / 60);
    if (mins < 60) return `In ${Math.max(1, mins)}m · ${localTime}`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `In ${hrs}h · ${localTime}`;
    const days = Math.floor(hrs / 24);
    return `In ${days}d · ${localTime}`;
  };

  const userGenres = new Set(library.flatMap((l) => l.genres || []).slice(0, 6));
  const recommendedForYou = (
    catalogue
      ? [...catalogue.staffPicks, ...catalogue.popularAnime, ...catalogue.seasonalAnime]
      : []
  )
    .filter((m, idx, arr) => arr.findIndex((x) => x.id === m.id) === idx)
    .filter((m) => !libraryMap.has(`ANIME_${m.id}`))
    .sort((a, b) => {
      const aMatch = a.genres.filter((g) => userGenres.has(g)).length;
      const bMatch = b.genres.filter((g) => userGenres.has(g)).length;
      return bMatch - aMatch || (b.averageScore || 0) - (a.averageScore || 0);
    })
    .slice(0, 12);

  if (loading && !catalogue) {
    return (
      <div className="space-y-10 -mx-4 md:-mx-8">
        <div className="h-[72vh] min-h-[420px] max-h-[720px] bg-[#101018] animate-pulse relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_40%,rgba(177,18,38,0.18),transparent_55%)]" />
        </div>
        <div className="px-4 md:px-8 flex gap-4 overflow-hidden">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="w-[158px] sm:w-[176px] md:w-[188px] shrink-0 aspect-[3/4] rounded-lg bg-[#101018] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !catalogue) {
    return (
      <div className="mx-auto max-w-lg mt-16 text-center space-y-5 px-4">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#230910] border border-[#E21B3C]/35 flex items-center justify-center">
          <Play className="w-7 h-7 text-[#E21B3C]" />
        </div>
        <h2 className="font-display text-2xl font-semibold text-[#F5F5F7]">
          Catalogue temporarily unavailable
        </h2>
        <p className="text-sm text-[#A1A1AA] leading-relaxed">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="px-6 py-2.5 text-sm font-medium bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] rounded-lg transition-colors"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-14 -mx-4 md:-mx-8 pb-6">
      {/* Full-bleed cinematic hero */}
      {activeHero && (
        <motion.section
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45 }}
          className="relative h-[78vh] min-h-[480px] max-h-[820px] overflow-hidden bg-[#08080D] flex items-end"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <AnimatePresence mode="wait">
            <motion.img
              key={activeHero.id}
              src={
                !heroImgError && (activeHero.bannerImage || activeHero.coverImage)
                  ? activeHero.bannerImage || activeHero.coverImage
                  : ANIVORA_ASSETS.heroBackdrop
              }
              alt={activeHero.title}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 w-full h-full object-cover"
            />
          </AnimatePresence>

          <div className="absolute inset-0 bg-gradient-to-t from-[#08080D] via-[#08080D]/55 to-[#08080D]/15" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#08080D] via-[#08080D]/70 to-transparent" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_20%,rgba(226,27,60,0.22),transparent_45%)] pointer-events-none" />

          <div className="relative z-10 w-full px-4 md:px-10 lg:px-14 pb-12 md:pb-16 pt-28 flex flex-col md:flex-row md:items-end justify-between gap-8">
            <div className="max-w-2xl space-y-4">
              <motion.p
                key={`meta-${activeHero.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.4 }}
                className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#FF3655]"
              >
                Featured · {activeHero.seasonYear || 'Trending'}
                {activeHero.format ? ` · ${activeHero.format.replace(/_/g, ' ')}` : ''}
                {activeHero.averageScore ? ` · ${activeHero.averageScore}%` : ''}
              </motion.p>
              <motion.h1
                key={`title-${activeHero.id}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.45 }}
                className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-[#F5F5F7] leading-[0.95]"
              >
                {activeHero.title}
              </motion.h1>
              <motion.p
                key={`desc-${activeHero.id}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22, duration: 0.4 }}
                className="text-sm md:text-base text-[#C4C4CC] line-clamp-3 leading-relaxed max-w-xl"
              >
                {activeHero.description}
              </motion.p>
              <p className="text-xs text-[#A1A1AA] tracking-wide">
                {activeHero.genres.slice(0, 4).join(' · ')}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenLibraryMedia('ANIME', activeHero.id, 'watch')}
                  className="tv-focusable touch-target inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-semibold text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 shadow-[0_12px_40px_-12px_rgba(226,27,60,0.65)]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Watch Now
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMedia(activeHero)}
                  className="tv-focusable touch-target inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/8 hover:bg-white/12 border border-white/15 backdrop-blur-md text-sm font-medium text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                >
                  <Info className="w-4 h-4" />
                  Details
                </button>
                <button
                  type="button"
                  onClick={() => onQuickSave(activeHero)}
                  className="tv-focusable touch-target inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/12 backdrop-blur-md text-sm font-medium text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                >
                  <Bookmark className="w-4 h-4" />
                  {libraryMap.has(`ANIME_${activeHero.id}`) ? 'In Library' : 'My List'}
                </button>
              </div>
            </div>

            {featured.length > 1 && (
              <div className="flex items-center gap-3 shrink-0 self-end">
                <div className="hidden sm:flex items-center gap-1.5 mr-2">
                  {featured.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Show featured ${idx + 1}`}
                      onClick={() => setHeroIndex(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === heroIndex ? 'w-8 bg-[#E21B3C]' : 'w-2.5 bg-white/30 hover:bg-white/50'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHeroIndex((i) => (i - 1 + featured.length) % featured.length)}
                  aria-label="Previous featured anime"
                  className="w-11 h-11 rounded-full bg-black/45 border border-white/15 backdrop-blur-md flex items-center justify-center text-[#F5F5F7] hover:border-[#E21B3C] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setHeroIndex((i) => (i + 1) % featured.length)}
                  aria-label="Next featured anime"
                  className="w-11 h-11 rounded-full bg-black/45 border border-white/15 backdrop-blur-md flex items-center justify-center text-[#F5F5F7] hover:border-[#E21B3C] transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </motion.section>
      )}

      <div className="space-y-14">
        {showSubscribeStrip && (
          <section className="mx-4 md:mx-8 rounded-2xl border border-[#E21B3C]/35 bg-gradient-to-r from-[#230910] via-[#101018] to-[#101018] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#FF3655]">
                Membership
              </p>
              <p className="font-display text-lg font-bold text-[#F5F5F7] mt-0.5">
                Subscribe with card — unlock HD, downloads &amp; Watch Parties
              </p>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Visa · Mastercard · Apple Pay · Google Pay · from $4.99/mo
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSubscribeWithCard?.('PREMIUM')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B11226] hover:bg-[#E21B3C] text-sm font-semibold text-white"
              >
                <CreditCard className="w-4 h-4" />
                Subscribe Premium
              </button>
              <button
                type="button"
                onClick={() => onNavigate('membership')}
                className="px-4 py-2.5 rounded-xl border border-white/15 text-xs font-medium text-[#F5F5F7] hover:border-white/30"
              >
                See plans
              </button>
            </div>
          </section>
        )}

        {catalogue && (
          <MediaRail
            title="Trending Now"
            subtitle="Series gaining momentum across the catalogue"
            items={catalogue.trendingAnime}
            libraryMap={libraryMap}
            onSelectMedia={onSelectMedia}
            onQuickSave={onQuickSave}
            onSeeAll={() => onNavigate('discover', 'TRENDING')}
          />
        )}

        {continueWatching.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between px-4 md:px-8">
              <div>
                <h2 className="font-display text-xl md:text-2xl font-semibold text-[#F5F5F7]">
                  Continue Watching
                </h2>
                <p className="text-sm text-[#A1A1AA] mt-1">Pick up exactly where you left off</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] hover:text-[#FF3655] transition-colors"
              >
                Library
              </button>
            </div>
            <div className="flex gap-4 overflow-x-auto no-scrollbar px-4 md:px-8 pb-1">
              {continueWatching.slice(0, 12).map((entry) => (
                <div key={entry.id} className="w-[158px] sm:w-[176px] md:w-[188px] shrink-0 min-w-0">
                  <MediaCard
                    media={{
                      id: entry.mediaId,
                      type: 'ANIME',
                      title: entry.title,
                      titleRomaji: entry.title,
                      coverImage: entry.coverImage || '',
                      genres: entry.genres || [],
                      description: '',
                      isAdult: false,
                    }}
                    progressLabel={`EP ${Math.max(1, entry.progress || 1)}${
                      entry.lastPositionSec ? ` · ${Math.floor(entry.lastPositionSec / 60)}m` : ''
                    }`}
                    onSelect={() => onOpenLibraryMedia('ANIME', entry.mediaId, 'watch')}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {catalogue && (
          <MediaRail
            title="Latest Episodes"
            subtitle="Currently airing simulcasts"
            items={catalogue.latestEpisodes}
            libraryMap={libraryMap}
            onSelectMedia={onSelectMedia}
            onQuickSave={onQuickSave}
            onSeeAll={() => onNavigate('discover', 'AIRING')}
          />
        )}

        {upcomingStrip.length > 0 && (
          <section className="space-y-4 px-4 md:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl md:text-2xl font-semibold text-[#F5F5F7] flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#E21B3C]" />
                  Airing Soon
                </h2>
                <p className="text-sm text-[#A1A1AA] mt-1">
                  Next drops in your local timezone
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] hover:text-[#FF3655] transition-colors whitespace-nowrap shrink-0"
              >
                Full calendar
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {upcomingStrip.map((slot) => {
                const mediaKey = `${slot.media.type}_${slot.media.id}`;
                const alertOn = Boolean(alertMap.get(mediaKey)?.enabled);
                const aired = slot.airingAt <= nowSec;

                return (
                  <div
                    key={`${slot.scheduleId}-${slot.media.id}-${slot.episode}`}
                    className="min-w-[300px] max-w-[340px] bg-[#12121A]/90 border border-white/[0.07] hover:border-white/20 rounded-xl p-3.5 flex items-center gap-3 transition-colors backdrop-blur-sm"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        aired
                          ? onOpenLibraryMedia(slot.media.type, slot.media.id, 'watch')
                          : onSelectMedia(slot.media)
                      }
                      className="w-12 h-16 rounded-md overflow-hidden bg-[#101018] shrink-0 focus:outline-none"
                    >
                      {slot.media.coverImage ? (
                        <img
                          src={slot.media.coverImage}
                          alt={slot.media.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#171720] to-[#230B12]">
                          <Play className="w-4 h-4 text-[#E21B3C]" />
                        </div>
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-mono tabular-nums text-[#FF3655]">
                        EP {slot.episode} · {formatSlotTime(slot.airingAt)}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectMedia(slot.media)}
                        title={slot.media.title}
                        className="text-left block w-full min-w-0"
                      >
                        <h3 className="text-[13px] leading-snug font-medium text-[#F5F5F7] hover:text-[#FF3655] line-clamp-2 break-words [overflow-wrap:anywhere] mt-0.5 transition-colors">
                          {slot.media.title}
                        </h3>
                      </button>
                      <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">
                        {slot.media.genres.slice(0, 2).join(' · ') || 'Simulcast'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleAlert(slot.media)}
                      aria-label={
                        alertOn
                          ? `Disable alert for ${slot.media.title}`
                          : `Enable alert for ${slot.media.title}`
                      }
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        alertOn
                          ? 'bg-[#B11226]/25 border-[#E21B3C] text-[#FF3655]'
                          : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
                      }`}
                    >
                      {alertOn ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <MediaRail
          title="Recommended For You"
          subtitle={
            userGenres.size > 0
              ? `Matched to your taste · ${Array.from(userGenres).slice(0, 3).join(', ')}`
              : 'Curated starting points from top-rated releases'
          }
          items={recommendedForYou}
          libraryMap={libraryMap}
          onSelectMedia={onSelectMedia}
          onQuickSave={onQuickSave}
          onSeeAll={() => onNavigate('ai')}
        />

        {continueReading.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between px-4 md:px-8">
              <div>
                <h2 className="font-display text-xl md:text-2xl font-semibold text-[#F5F5F7]">
                  Continue Reading
                </h2>
                <p className="text-sm text-[#A1A1AA] mt-1">Resume from your last page</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('manga')}
                className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] hover:text-[#FF3655] transition-colors"
              >
                Manga
              </button>
            </div>
            <div className="flex gap-3.5 md:gap-4 overflow-x-auto no-scrollbar px-4 md:px-8 pb-1">
              {continueReading.slice(0, 12).map((entry) => (
                <div key={entry.id} className="w-[158px] sm:w-[176px] md:w-[188px] shrink-0 min-w-0">
                  <MediaCard
                    media={{
                      id: entry.mediaId,
                      type: 'MANGA',
                      title: entry.title,
                      titleRomaji: entry.title,
                      coverImage: entry.coverImage || '',
                      genres: entry.genres || [],
                      description: '',
                      isAdult: false,
                    }}
                    progressLabel={`CH ${Math.max(1, entry.progress || 1)} · P${entry.lastPage || 1}`}
                    onSelect={() => onOpenLibraryMedia('MANGA', entry.mediaId, 'reader')}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {catalogue && (
          <MediaRail
            title="Popular Anime"
            subtitle="All-time audience favorites"
            items={catalogue.popularAnime}
            libraryMap={libraryMap}
            onSelectMedia={onSelectMedia}
            onQuickSave={onQuickSave}
            onSeeAll={() => onNavigate('discover', 'POPULAR')}
          />
        )}

        {catalogue && (
          <MediaRail
            title="Trending Manga"
            subtitle="Most-read serialized works right now"
            items={catalogue.trendingManga}
            libraryMap={libraryMap}
            onSelectMedia={onSelectMedia}
            onQuickSave={onQuickSave}
            onSeeAll={() => onNavigate('manga')}
          />
        )}

        {catalogue && (
          <MediaRail
            title="This Season"
            subtitle="Current seasonal lineup"
            items={catalogue.seasonalAnime}
            libraryMap={libraryMap}
            onSelectMedia={onSelectMedia}
            onQuickSave={onQuickSave}
            onSeeAll={() => onNavigate('discover', 'SEASONAL')}
          />
        )}

        {catalogue && (
          <MediaRail
            title="Coming Soon"
            subtitle="Announced premieres on the horizon"
            items={catalogue.upcomingReleases}
            libraryMap={libraryMap}
            onSelectMedia={onSelectMedia}
            onQuickSave={onQuickSave}
            onSeeAll={() => onNavigate('discover', 'UPCOMING')}
          />
        )}

        {catalogue && (
          <MediaRail
            title="Staff Picks"
            subtitle="Critically acclaimed storytelling"
            items={catalogue.staffPicks}
            libraryMap={libraryMap}
            onSelectMedia={onSelectMedia}
            onQuickSave={onQuickSave}
            onSeeAll={() => onNavigate('discover', 'TOP_RATED')}
          />
        )}

        <section className="space-y-4 px-4 md:px-8">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-xl md:text-2xl font-semibold text-[#F5F5F7]">
                Community
              </h2>
              <p className="text-sm text-[#A1A1AA] mt-1">
                Reviews, discussions, and seasonal polls
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] hover:text-[#FF3655] transition-colors"
            >
              Join in
            </button>
          </div>

          {communityPosts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {communityPosts.slice(0, 3).map((post, index) => (
                <motion.button
                  key={post.id}
                  type="button"
                  onClick={() => onNavigate('community')}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.06 }}
                  className="text-left bg-gradient-to-br from-[#171720] to-[#101018] border border-white/[0.07] hover:border-[#B11226]/55 rounded-xl p-5 space-y-2.5 transition-colors"
                >
                  <p className="text-xs text-[#A1A1AA]">
                    {post.kind} · {post.authorName}
                    {post.rating ? ` · ${post.rating}/10` : ''}
                  </p>
                  <h3 className="font-display text-base font-semibold text-[#F5F5F7] line-clamp-1">
                    {post.title}
                  </h3>
                  <p className="text-sm text-[#A1A1AA] line-clamp-2">{post.body}</p>
                </motion.button>
              ))}
            </div>
          ) : (
            <div className="bg-[#12121A]/80 border border-white/[0.06] rounded-xl px-5 py-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-sm text-[#A1A1AA]">
                <MessageSquare className="w-4 h-4 text-[#E21B3C]" />
                <span>Be the first to post a review or start a seasonal poll.</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('community')}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] transition-colors shrink-0"
              >
                Write Post
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
