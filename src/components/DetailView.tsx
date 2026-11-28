import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  BookOpen,
  Heart,
  Lock,
  Play,
  ShieldAlert,
  Star,
  Tv,
  Users,
} from 'lucide-react';
import { ANIVORA_ASSETS } from '../constants/assets';
import { useAuth } from '../context/AuthContext';
import { canTierAccess, resolveContentAccessTier } from '../shared/entitlements';
import { MediaCard } from './MediaCard';
import type { LibraryStatus, MediaDetail, MediaSummary, MediaType } from '../types/anivora';

interface DetailViewProps {
  mediaType: MediaType;
  mediaId: number;
  onBack: () => void;
  onSelectMedia: (media: MediaSummary) => void;
  onOpenPlayer: (detail: MediaDetail) => void;
  onOpenReader: (detail: MediaDetail) => void;
  onCreateWatchParty: (detail: MediaDetail) => void;
}

export function DetailView({
  mediaType,
  mediaId,
  onBack,
  onSelectMedia,
  onOpenPlayer,
  onOpenReader,
  onCreateWatchParty,
}: DetailViewProps) {
  const {
    firebaseUser,
    isSignedIn,
    library,
    collections,
    releaseAlerts,
    effectiveTier,
    entitlement,
    contentAccessMap,
    upsertLibraryItem,
    toggleCollectionItem,
    toggleReleaseAlert,
    updateReleaseAlertLeadTime,
    isEmailVerified,
    openAuthModal,
    openUpgradeModal,
  } = useAuth();
  const canTrackLibrary = isSignedIn && isEmailVerified;
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/catalogue/media/${mediaType}/${mediaId}`);
        if (!res.ok) throw new Error('Unable to load title details.');
        const data = (await res.json()) as MediaDetail;
        if (active) setDetail(data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [mediaType, mediaId]);

  const mediaKey = `${mediaType}_${mediaId}`;
  const libraryEntry = library.find((l) => l.id === mediaKey);
  const releaseAlert = releaseAlerts.find((a) => a.mediaKey === mediaKey || a.id === mediaKey);
  const isAlertEnabled = Boolean(releaseAlert?.enabled);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-72 rounded-xl bg-[#101018] animate-pulse" />
        <div className="h-40 rounded-xl bg-[#101018] animate-pulse" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-8 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <p className="text-sm text-[#F5F5F7]">{error || 'Title not found.'}</p>
      </div>
    );
  }

  const statuses: LibraryStatus[] =
    detail.type === 'ANIME'
      ? ['WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLAN_TO_WATCH']
      : ['READING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLAN_TO_READ'];

  const requiredTier = resolveContentAccessTier(detail, contentAccessMap);
  const canAccessTitle = canTierAccess(effectiveTier, requiredTier);
  const canHostWatchParty = Boolean(
    entitlement?.limits.watchPartyHosting ?? canTierAccess(effectiveTier, 'PREMIUM')
  );

  return (
    <div className="space-y-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to browse
      </button>

      {/* Banner & Primary Info */}
      <section className="relative rounded-xl overflow-hidden bg-[#101018] border border-white/[0.08]">
        <div className="h-56 md:h-72 relative overflow-hidden">
          <img
            src={detail.bannerImage || detail.coverImage || ANIVORA_ASSETS.heroBackdrop}
            alt={detail.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101018] via-[#101018]/65 to-transparent" />
        </div>

        <div className="relative px-6 pb-8 -mt-20 md:-mt-28 flex flex-col md:flex-row gap-6 md:gap-8">
          <div className="w-36 md:w-48 shrink-0">
            <img
              src={detail.coverImage || ANIVORA_ASSETS.heroBackdrop}
              alt={detail.title}
              referrerPolicy="no-referrer"
              className="w-full aspect-[3/4] object-cover rounded-lg border border-white/10 shadow-xl bg-[#171720]"
            />
          </div>

          <div className="flex-1 space-y-4 pt-2 md:pt-14">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#FF3655]">
                {detail.type}
                {detail.format ? ` · ${detail.format}` : ''}
                {detail.status ? ` · ${detail.status.replace(/_/g, ' ')}` : ''}
                {detail.seasonYear ? ` · ${detail.season ? `${detail.season} ` : ''}${detail.seasonYear}` : ''}
              </p>
              <h1 className="font-display text-2xl md:text-4xl font-bold text-[#F5F5F7]">
                {detail.title}
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                {[detail.titleRomaji, detail.titleNative, ...detail.synonyms.slice(0, 2)]
                  .filter((v, i, arr) => v && arr.indexOf(v) === i)
                  .join(' · ')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#A1A1AA] tabular-nums">
              {detail.averageScore && (
                <span className="inline-flex items-center gap-1.5 text-[#F5F5F7] font-medium">
                  <Star className="w-3.5 h-3.5 text-[#E21B3C] fill-current" />
                  {detail.averageScore}% Community Score
                </span>
              )}
              {detail.type === 'ANIME' ? (
                <span>{detail.episodes ? `${detail.episodes} Episodes` : 'Ongoing Episodes'}</span>
              ) : (
                <span>
                  {detail.chapters ? `${detail.chapters} Chapters` : 'Ongoing Serialization'}
                  {detail.volumes ? ` · ${detail.volumes} Volumes` : ''}
                </span>
              )}
              {detail.studios.length > 0 && <span>Studio: {detail.studios.join(', ')}</span>}
              {detail.genres.length > 0 && <span>{detail.genres.join(' · ')}</span>}
            </div>

            <p className="text-sm text-[#F5F5F7]/90 leading-relaxed max-w-3xl whitespace-pre-line">
              {detail.description}
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {detail.type === 'ANIME' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canAccessTitle) {
                        openUpgradeModal({
                          title: `${requiredTier} Membership Required`,
                          message: `${detail.title} requires an active ${requiredTier} or higher plan to stream.`,
                          currentTier: effectiveTier,
                          requiredTier,
                          reasonCode: 'SUBSCRIPTION_REQUIRED',
                        });
                        return;
                      }
                      onOpenPlayer(detail);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7] transition-colors"
                  >
                    {canAccessTitle ? (
                      <Play className="w-4 h-4 fill-current" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                    {canAccessTitle ? 'Open Stream Player' : `Unlock with ${requiredTier}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canHostWatchParty) {
                        openUpgradeModal({
                          title: 'Watch Party Hosting Requires Premium',
                          message: 'Upgrade to Premium or Ultimate to host synchronized Watch Parties.',
                          currentTier: effectiveTier,
                          requiredTier: 'PREMIUM',
                          reasonCode: 'WATCH_PARTY_HOST_LOCKED',
                        });
                        return;
                      }
                      onCreateWatchParty(detail);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2C] border border-white/10 text-sm font-medium text-[#F5F5F7] transition-colors"
                  >
                    <Users className="w-4 h-4" />
                    Host Watch Party
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!canAccessTitle) {
                      openUpgradeModal({
                        title: `${requiredTier} Membership Required`,
                        message: `${detail.title} requires an active ${requiredTier} or higher plan to read.`,
                        currentTier: effectiveTier,
                        requiredTier,
                        reasonCode: 'SUBSCRIPTION_REQUIRED',
                      });
                      return;
                    }
                    onOpenReader(detail);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7] transition-colors"
                >
                  {canAccessTitle ? (
                    <BookOpen className="w-4 h-4" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  {canAccessTitle ? 'Open Manga Reader' : `Unlock with ${requiredTier}`}
                </button>
              )}

              {!canAccessTitle && (
                <button
                  type="button"
                  onClick={() =>
                    openUpgradeModal({
                      title: `Subscribe to unlock ${detail.title}`,
                      message: `Get ${requiredTier} or higher to watch this title with card checkout — Visa, Mastercard, Apple Pay & Google Pay.`,
                      currentTier: effectiveTier,
                      requiredTier,
                      reasonCode: 'SUBSCRIBE_CTA',
                    })
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E21B3C]/60 bg-[#230910] text-sm font-semibold text-[#FF3655] transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  Subscribe with Card
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  canTrackLibrary
                    ? void upsertLibraryItem(detail, { isFavorite: !(libraryEntry?.isFavorite ?? false) })
                    : openAuthModal(firebaseUser ? 'verify' : 'signin')
                }
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  libraryEntry?.isFavorite
                    ? 'bg-[#B11226]/20 border-[#E21B3C] text-[#FF3655]'
                    : 'bg-[#171720] border-white/10 text-[#F5F5F7] hover:border-white/25'
                }`}
              >
                <Heart className={`w-4 h-4 ${libraryEntry?.isFavorite ? 'fill-current' : ''}`} />
                {libraryEntry?.isFavorite ? 'Favorited' : 'Favorite'}
              </button>

              {detail.type === 'ANIME' && (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      canTrackLibrary
                        ? void toggleReleaseAlert(detail)
                        : openAuthModal(firebaseUser ? 'verify' : 'signin')
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isAlertEnabled
                        ? 'bg-[#B11226]/20 border-[#E21B3C] text-[#FF3655]'
                        : 'bg-[#171720] border-white/10 text-[#F5F5F7] hover:border-white/25'
                    }`}
                  >
                    {isAlertEnabled ? (
                      <BellRing className="w-4 h-4" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                    {isAlertEnabled ? 'Episode Alert On' : 'Episode Alert'}
                  </button>

                  {isAlertEnabled && releaseAlert && (
                    <select
                      aria-label="Episode alert timing"
                      value={releaseAlert.notifyAheadMinutes}
                      onChange={(e) =>
                        void updateReleaseAlertLeadTime(
                          mediaKey,
                          Number(e.target.value) as 0 | 30 | 60
                        )
                      }
                      className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2.5 text-xs font-medium text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                    >
                      <option value={0}>At air time</option>
                      <option value={30}>30m before</option>
                      <option value={60}>1h before</option>
                    </select>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Library Tracking & Verified Availability */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#101018] border border-white/[0.07] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Personal Library Tracking
          </h2>
          {canTrackLibrary ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">List Status</label>
                  <select
                    value={libraryEntry?.status || ''}
                    onChange={(e) => {
                      const val = e.target.value as LibraryStatus;
                      if (val) void upsertLibraryItem(detail, { status: val });
                    }}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                  >
                    <option value="">Not in library</option>
                    {statuses.map((st) => (
                      <option key={st} value={st}>
                        {st.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Your Score (1-10)</label>
                  <select
                    value={libraryEntry?.rating || 0}
                    onChange={(e) =>
                      void upsertLibraryItem(detail, { rating: Number(e.target.value) })
                    }
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                  >
                    <option value={0}>Unrated</option>
                    {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} / 10
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {collections.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <p className="text-xs text-[#A1A1AA]">Add to Custom Collection</p>
                  <div className="flex flex-wrap gap-2">
                    {collections.map((col) => {
                      const active = col.itemKeys.includes(mediaKey);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => void toggleCollectionItem(col.id, mediaKey)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                            active
                              ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                              : 'bg-[#171720] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
                          }`}
                        >
                          {active ? `In ${col.name}` : `+ ${col.name}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#A1A1AA]">
                {firebaseUser && !isEmailVerified
                  ? 'Verify your email address to save this title to your Watching/Reading list and sync progress.'
                  : 'Sign in or create an account to save this title to your Watching/Reading list, rate it, and sync progress.'}
              </p>
              <button
                type="button"
                onClick={() => openAuthModal(firebaseUser ? 'verify' : 'signin')}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] transition-colors"
              >
                {firebaseUser && !isEmailVerified ? 'Verify Email to Track' : 'Sign In / Create Account'}
              </button>
            </div>
          )}
        </section>

        <section className="bg-[#101018] border border-white/[0.07] rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#F5F5F7]">
            <ShieldAlert className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold">Verified Provider Availability</h2>
          </div>
          <p className="text-xs font-medium text-[#A1A1AA]">{detail.availability.providerName}</p>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">{detail.availability.message}</p>
        </section>
      </div>

      {/* Authorized Official Trailer */}
      {detail.trailer?.site === 'youtube' && (
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
            <Tv className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-xl font-semibold text-[#F5F5F7]">
              Official Authorized Trailer
            </h2>
          </div>
          <div className="aspect-video max-w-3xl rounded-xl overflow-hidden bg-[#101018] border border-white/10">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(detail.trailer.id)}?rel=0`}
              title={`${detail.title} Official Trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full"
            />
          </div>
        </section>
      )}

      {/* Characters & Voice Actors */}
      {detail.characters.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#F5F5F7] border-b border-white/[0.06] pb-3">
            Characters & Japanese Voice Cast
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {detail.characters.map((char) => (
              <div
                key={char.id}
                className="flex items-center justify-between gap-4 bg-[#101018] border border-white/[0.06] rounded-lg p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {char.image && (
                    <img
                      src={char.image}
                      alt={char.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-14 object-cover rounded bg-[#171720] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F5F5F7] truncate">{char.name}</p>
                    <p className="text-xs text-[#A1A1AA]">{char.role}</p>
                  </div>
                </div>

                {char.voiceActor && (
                  <div className="flex items-center gap-3 text-right min-w-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F5F5F7] truncate">
                        {char.voiceActor.name}
                      </p>
                      <p className="text-xs text-[#A1A1AA]">{char.voiceActor.language}</p>
                    </div>
                    {char.voiceActor.image && (
                      <img
                        src={char.voiceActor.image}
                        alt={char.voiceActor.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-14 object-cover rounded bg-[#171720] shrink-0"
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related Anime & Manga */}
      {detail.relations.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#F5F5F7] border-b border-white/[0.06] pb-3">
            Related Works
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {detail.relations.map((rel) => (
              <div key={`${rel.media.type}-${rel.media.id}`} className="space-y-1">
                <p className="text-[11px] font-medium text-[#A1A1AA] truncate">
                  {rel.relationType.replace(/_/g, ' ')}
                </p>
                <MediaCard media={rel.media} onSelect={onSelectMedia} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
