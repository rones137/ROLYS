import React, { useState } from 'react';
import { FolderPlus, Trash2, Heart, Lock, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getTierDefinition } from '../shared/entitlements';
import { MediaCard } from './MediaCard';
import type { LibraryStatus, MediaType } from '../types/anivora';

interface LibraryViewProps {
  onOpenMedia: (type: MediaType, id: number, mode: 'detail' | 'watch' | 'reader') => void;
}

const ANIME_TABS: { id: LibraryStatus | 'FAVORITES'; label: string }[] = [
  { id: 'WATCHING', label: 'Watching' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'ON_HOLD', label: 'On Hold' },
  { id: 'DROPPED', label: 'Dropped' },
  { id: 'PLAN_TO_WATCH', label: 'Plan to Watch' },
  { id: 'FAVORITES', label: 'Favorites' },
];

const MANGA_TABS: { id: LibraryStatus | 'FAVORITES'; label: string }[] = [
  { id: 'READING', label: 'Reading' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'ON_HOLD', label: 'On Hold' },
  { id: 'DROPPED', label: 'Dropped' },
  { id: 'PLAN_TO_READ', label: 'Plan to Read' },
  { id: 'FAVORITES', label: 'Favorites' },
];

export function LibraryView({ onOpenMedia }: LibraryViewProps) {
  const {
    firebaseUser,
    isSignedIn: authSignedIn,
    isEmailVerified,
    userPublic,
    library,
    collections,
    effectiveTier,
    entitlement,
    openAuthModal,
    openUpgradeModal,
    removeLibraryItem,
    createCollection,
  } = useAuth();

  const [section, setSection] = useState<'ANIME' | 'MANGA' | 'HISTORY' | 'COLLECTIONS'>('ANIME');
  const [statusTab, setStatusTab] = useState<LibraryStatus | 'FAVORITES'>('WATCHING');
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colPublic, setColPublic] = useState(true);
  const [colNotice, setColNotice] = useState<string | null>(null);

  const tierLimits = entitlement?.limits ?? getTierDefinition(effectiveTier).limits;
  const watchlistLimit = tierLimits.watchlistLimit;
  const maxCustomCollections = tierLimits.maxCustomCollections;
  const collectionsAtLimit = collections.length >= maxCustomCollections;

  const isSignedIn = authSignedIn || Boolean(firebaseUser || userPublic);
  if (!isSignedIn || (firebaseUser && !isEmailVerified)) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">Personal Library</h1>
        <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
          {firebaseUser && !isEmailVerified
            ? 'Verify your email address to unlock your synced watchlists, reading progress, and collections.'
            : 'Sign in or create an account to sync your anime watchlists, manga reading progress, custom collections, and watch history across devices.'}
        </p>
        <button
          type="button"
          onClick={() =>
            openAuthModal(firebaseUser && !isEmailVerified ? 'verify' : 'signin')
          }
          className="px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
        >
          {firebaseUser && !isEmailVerified
            ? 'Complete Email Verification'
            : 'Sign In / Register'}
        </button>
      </div>
    );
  }

  const tabs = section === 'MANGA' ? MANGA_TABS : ANIME_TABS;
  const filteredItems = library.filter((item) => {
    if (section === 'HISTORY') return true;
    if (item.mediaType !== section) return false;
    if (statusTab === 'FAVORITES') return item.isFavorite;
    return item.status === statusTab;
  });

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim()) return;
    setColNotice(null);
    try {
      await createCollection(colName, colDesc, colPublic);
      setColName('');
      setColDesc('');
    } catch (err) {
      setColNotice(err instanceof Error ? err.message : 'Unable to create collection.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F5F7]">
            Personal Library
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1 tabular-nums">
            {library.length} / {watchlistLimit === -1 ? '∞' : watchlistLimit} tracked titles ·{' '}
            {collections.length} / {maxCustomCollections} collections · {effectiveTier} Plan
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-[#101018] p-1 rounded-lg border border-white/[0.06]">
          {(['ANIME', 'MANGA', 'HISTORY', 'COLLECTIONS'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setSection(tab);
                if (tab === 'ANIME') setStatusTab('WATCHING');
                if (tab === 'MANGA') setStatusTab('READING');
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                section === tab
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              {tab === 'ANIME'
                ? 'Anime List'
                : tab === 'MANGA'
                ? 'Manga List'
                : tab === 'HISTORY'
                ? 'History'
                : 'Collections'}
            </button>
          ))}
        </div>
      </div>

      {watchlistLimit > 0 && library.length > watchlistLimit && (
        <div className="bg-[#101018] border border-white/[0.08] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#A1A1AA]">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#FF3655] shrink-0 mt-0.5" />
            <span>
              Your {library.length} saved titles remain preserved. On the {effectiveTier} plan (cap:{' '}
              {watchlistLimit}), you can update existing titles or upgrade to Basic+ for unlimited additions.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              openUpgradeModal({
                title: 'Unlock Unlimited Watchlist',
                message: 'Upgrade to Basic, Premium, or Ultimate to add unlimited anime and manga to your watchlist.',
                currentTier: effectiveTier,
                requiredTier: 'BASIC',
                reasonCode: 'WATCHLIST_LIMIT_REACHED',
              })
            }
            className="px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] shrink-0"
          >
            Upgrade Plan
          </button>
        </div>
      )}

      {(section === 'ANIME' || section === 'MANGA') && (
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                statusTab === t.id
                  ? 'bg-[#171720] border-[#E21B3C] text-[#F5F5F7]'
                  : 'bg-[#101018] border-white/[0.06] text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {section === 'COLLECTIONS' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateCollection}
            className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between gap-2 text-[#F5F5F7]">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-[#E21B3C]" />
                <h2 className="font-display text-base font-semibold">New Collection</h2>
              </div>
              <span className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                {collections.length}/{maxCustomCollections}
              </span>
            </div>
            {colNotice && (
              <p className="text-xs text-[#FF3655] bg-[#230910] border border-[#E21B3C]/40 rounded-lg px-3 py-2">
                {colNotice}
              </p>
            )}
            <input
              type="text"
              required
              maxLength={60}
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder="Collection title (e.g. Dark Fantasy Essentials)"
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
            />
            <textarea
              rows={2}
              maxLength={240}
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
            />
            <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
              <input
                type="checkbox"
                checked={colPublic}
                onChange={(e) => setColPublic(e.target.checked)}
                className="accent-[#E21B3C]"
              />
              Publicly visible collection
            </label>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
            >
              {collectionsAtLimit && <Lock className="w-3.5 h-3.5" />}
              {collectionsAtLimit ? 'Upgrade for More Collections' : 'Create Collection'}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {collections.length === 0 ? (
              <div className="bg-[#101018] border border-white/[0.06] rounded-xl p-8 text-center text-sm text-[#A1A1AA]">
                No custom collections yet. Create one to organize titles from any detail page.
              </div>
            ) : (
              collections.map((col) => {
                const matched = library.filter((l) => col.itemKeys.includes(l.id));
                return (
                  <div
                    key={col.id}
                    className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#F5F5F7]">
                          {col.name}
                        </h3>
                        <p className="text-xs text-[#A1A1AA]">
                          {col.isPublic ? 'Public' : 'Private'} · {col.itemKeys.length} titles
                        </p>
                      </div>
                    </div>
                    {col.description && (
                      <p className="text-sm text-[#A1A1AA]">{col.description}</p>
                    )}
                    {matched.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                        {matched.map((entry) => (
                          <MediaCard
                            key={entry.id}
                            media={{
                              id: entry.mediaId,
                              type: entry.mediaType,
                              title: entry.title,
                              titleRomaji: entry.title,
                              coverImage: entry.coverImage || '',
                              genres: entry.genres || [],
                              description: '',
                              isAdult: false,
                            }}
                            onSelect={() => onOpenMedia(entry.mediaType, entry.mediaId, 'detail')}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-[#101018] border border-white/[0.06] rounded-xl p-10 text-center text-sm text-[#A1A1AA]">
          No titles in this list yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {filteredItems.map((entry) => (
            <div key={entry.id} className="space-y-2">
              <MediaCard
                media={{
                  id: entry.mediaId,
                  type: entry.mediaType,
                  title: entry.title,
                  titleRomaji: entry.title,
                  coverImage: entry.coverImage || '',
                  genres: entry.genres || [],
                  description: '',
                  isAdult: false,
                }}
                progressLabel={
                  entry.mediaType === 'ANIME'
                    ? `EP ${entry.progress || 0}${entry.rating ? ` · ${entry.rating}/10` : ''}`
                    : `CH ${entry.progress || 0} · P${entry.lastPage || 1}`
                }
                onSelect={() => onOpenMedia(entry.mediaType, entry.mediaId, 'detail')}
              />
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span className="truncate">{entry.status.replace(/_/g, ' ')}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {entry.isFavorite && <Heart className="w-3.5 h-3.5 text-[#E21B3C] fill-current" />}
                  <button
                    type="button"
                    onClick={() => void removeLibraryItem(entry.id)}
                    aria-label={`Remove ${entry.title}`}
                    className="hover:text-[#FF3655]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
