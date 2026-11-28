import React, { useEffect, useState } from 'react';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { MediaCard } from './MediaCard';
import type { DiscoverCategory, LibraryEntryDoc, MediaSummary, MediaType } from '../types/anivora';

interface DiscoverViewProps {
  mode: 'ANIME' | 'MANGA';
  initialCategory?: DiscoverCategory;
  initialSearch?: string;
  kidsSafe: boolean;
  library: LibraryEntryDoc[];
  onSelectMedia: (media: MediaSummary) => void;
  onQuickSave: (media: MediaSummary) => void;
}

const ANIME_CATEGORIES: { id: DiscoverCategory; label: string }[] = [
  { id: 'TRENDING', label: 'Trending' },
  { id: 'POPULAR', label: 'Popular' },
  { id: 'TOP_RATED', label: 'Top Rated' },
  { id: 'AIRING', label: 'Currently Airing' },
  { id: 'UPCOMING', label: 'Upcoming' },
  { id: 'SEASONAL', label: 'Seasonal' },
  { id: 'TV', label: 'TV Series' },
  { id: 'MOVIE', label: 'Movies' },
  { id: 'OVA', label: 'OVA' },
  { id: 'ONA', label: 'ONA' },
  { id: 'SPECIAL', label: 'Specials' },
];

const GENRES = [
  'ALL',
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];

export function DiscoverView({
  mode,
  initialCategory = 'TRENDING',
  initialSearch = '',
  kidsSafe,
  library,
  onSelectMedia,
  onQuickSave,
}: DiscoverViewProps) {
  const [category, setCategory] = useState<DiscoverCategory>(
    mode === 'MANGA' ? 'MANGA' : initialCategory
  );
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [genre, setGenre] = useState('ALL');
  const [year, setYear] = useState('');
  const [season, setSeason] = useState('ALL');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<MediaSummary[]>([]);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCategory(mode === 'MANGA' ? 'MANGA' : initialCategory);
    setPage(1);
  }, [mode, initialCategory]);

  useEffect(() => {
    setSearchInput(initialSearch);
    setDebouncedSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set('category', mode === 'MANGA' ? 'MANGA' : category);
        params.set('type', mode);
        params.set('page', String(page));
        params.set('perPage', '18');
        params.set('kids', String(kidsSafe));
        if (debouncedSearch) params.set('search', debouncedSearch);
        if (genre !== 'ALL') params.set('genre', genre);
        if (year) params.set('year', year);
        if (season !== 'ALL' && mode === 'ANIME') params.set('season', season);

        const res = await fetch(`/api/catalogue/discover?${params.toString()}`);
        if (!res.ok) throw new Error('Failed to load discovery results.');
        const data = (await res.json()) as {
          items: MediaSummary[];
          pageInfo: { hasNextPage: boolean };
        };
        if (active) {
          setItems(data.items);
          setHasNextPage(data.pageInfo.hasNextPage);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Discovery query failed.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [mode, category, debouncedSearch, genre, year, season, page, kidsSafe]);

  const libraryKeys = new Set(library.map((l) => `${l.mediaType}_${l.mediaId}`));
  const safeGenres = kidsSafe
    ? GENRES.filter((g) => g !== 'Psychological')
    : GENRES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F5F7]">
            {mode === 'MANGA' ? 'Manga Catalogue' : 'Discover Anime'}
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            {mode === 'MANGA'
              ? 'Search serialized manga, one-shots, and recently updated volumes'
              : 'Browse trending series, seasonal premieres, films, OVAs, and classics'}
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={mode === 'MANGA' ? 'Search manga titles...' : 'Search anime titles...'}
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#101018] border border-white/10 rounded-lg text-[#F5F5F7] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E21B3C]"
          />
        </div>
      </div>

      {/* Category tabs for Anime */}
      {mode === 'ANIME' && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {ANIME_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                setPage(1);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                category === cat.id
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'bg-[#101018] text-[#A1A1AA] hover:text-[#F5F5F7] border border-white/[0.06]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      {/* Advanced Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#101018] border border-white/[0.06] rounded-lg p-3.5">
        <div>
          <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">Genre</label>
          <select
            value={genre}
            onChange={(e) => {
              setGenre(e.target.value);
              setPage(1);
            }}
            className="w-full bg-[#171720] border border-white/10 rounded-md px-3 py-2 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
          >
            {safeGenres.map((g) => (
              <option key={g} value={g}>
                {g === 'ALL' ? 'All Genres' : g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">Release Year</label>
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="w-full bg-[#171720] border border-white/10 rounded-md px-3 py-2 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
          >
            <option value="">Any Year</option>
            {Array.from({ length: 20 }, (_, i) => 2026 - i).map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
            {mode === 'ANIME' ? 'Season' : 'Sort Mode'}
          </label>
          {mode === 'ANIME' ? (
            <select
              value={season}
              onChange={(e) => {
                setSeason(e.target.value);
                setPage(1);
              }}
              className="w-full bg-[#171720] border border-white/10 rounded-md px-3 py-2 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
            >
              <option value="ALL">All Seasons</option>
              <option value="WINTER">Winter</option>
              <option value="SPRING">Spring</option>
              <option value="SUMMER">Summer</option>
              <option value="FALL">Fall</option>
            </select>
          ) : (
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as DiscoverCategory);
                setPage(1);
              }}
              className="w-full bg-[#171720] border border-white/10 rounded-md px-3 py-2 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
            >
              <option value="MANGA">Trending Manga</option>
              <option value="POPULAR">Most Popular</option>
              <option value="TOP_RATED">Highest Rated</option>
            </select>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="aspect-[3/4] rounded-lg bg-[#101018] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-[#101018] border border-white/10 rounded-lg p-6 text-sm text-[#A1A1AA]">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-[#101018] border border-white/10 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm text-[#F5F5F7] font-medium">No matching titles found</p>
          <p className="text-xs text-[#A1A1AA]">
            Try clearing your genre, year, or search filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setGenre('ALL');
              setYear('');
              setSeason('ALL');
              setPage(1);
            }}
            className="px-4 py-2 text-xs font-medium bg-[#171720] hover:bg-[#B11226] text-[#F5F5F7] rounded-lg border border-white/10 transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {items.map((media) => (
            <MediaCard
              key={`${media.type}-${media.id}`}
              media={media}
              onSelect={onSelectMedia}
              onQuickSave={onQuickSave}
              inLibrary={libraryKeys.has(`${media.type}_${media.id}`)}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#101018] border border-white/10 text-[#F5F5F7] disabled:opacity-40 hover:border-[#E21B3C] transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>
        <span className="text-xs font-mono tabular-nums text-[#A1A1AA]">Page {page}</span>
        <button
          type="button"
          disabled={!hasNextPage || loading}
          onClick={() => setPage((p) => p + 1)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#101018] border border-white/10 text-[#F5F5F7] disabled:opacity-40 hover:border-[#E21B3C] transition-colors"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
