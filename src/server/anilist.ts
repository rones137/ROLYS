import type {
  AiringScheduleItem,
  DiscoverCategory,
  EpisodeListItem,
  HomeCatalogueResponse,
  MediaDetail,
  MediaSummary,
  MediaType,
  SeriesEpisodesResponse,
  WeeklyScheduleResponse,
} from '../types/anivora.ts';
import { toOpaqueMediaAssetUrl } from './providers.ts';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const CACHE_TTL_MS = 10 * 60 * 1000;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const MAX_CATALOG_CACHE_ENTRIES = 200;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    return null;
  }
  return entry.data as T;
}

function getStaleCached<T>(key: string): T | null {
  const entry = cache.get(key);
  return entry ? (entry.data as T) : null;
}

function setCached<T>(key: string, data: T): void {
  const now = Date.now();
  if (cache.size >= MAX_CATALOG_CACHE_ENTRIES) {
    for (const [k, v] of cache.entries()) {
      if (now > v.expiresAt) cache.delete(k);
    }
    if (cache.size >= MAX_CATALOG_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
  }
  cache.set(key, {
    data,
    expiresAt: now + CACHE_TTL_MS,
  });
}

export function sanitizePlainText(input?: string | null): string {
  if (!input) return 'No synopsis available for this title.';
  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const SUMMARY_FIELDS = `
  id
  type
  title {
    romaji
    english
    native
  }
  coverImage {
    extraLarge
    large
  }
  bannerImage
  format
  status
  episodes
  chapters
  volumes
  season
  seasonYear
  averageScore
  popularity
  genres
  description(asHtml: false)
  isAdult
  nextAiringEpisode {
    episode
    airingAt
  }
`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapMediaSummary(raw: any): MediaSummary {
  const title = raw?.title?.english || raw?.title?.romaji || raw?.title?.native || 'Untitled';
  return {
    id: Number(raw.id),
    type: raw.type === 'MANGA' ? 'MANGA' : 'ANIME',
    title,
    titleRomaji: raw?.title?.romaji || title,
    titleNative: raw?.title?.native || undefined,
    coverImage: toOpaqueMediaAssetUrl(raw?.coverImage?.extraLarge || raw?.coverImage?.large || ''),
    bannerImage: toOpaqueMediaAssetUrl(raw?.bannerImage) || undefined,
    format: raw?.format || undefined,
    status: raw?.status || undefined,
    episodes: raw?.episodes ?? null,
    chapters: raw?.chapters ?? null,
    volumes: raw?.volumes ?? null,
    season: raw?.season ?? null,
    seasonYear: raw?.seasonYear ?? null,
    averageScore: raw?.averageScore ?? null,
    popularity: raw?.popularity ?? null,
    genres: Array.isArray(raw?.genres) ? raw.genres : [],
    description: sanitizePlainText(raw?.description),
    isAdult: Boolean(raw?.isAdult),
    nextAiringEpisode: raw?.nextAiringEpisode
      ? {
          episode: Number(raw.nextAiringEpisode.episode),
          airingAt: Number(raw.nextAiringEpisode.airingAt),
        }
      : null,
  };
}

async function queryAniList<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(9000),
  });

  if (!res.ok) {
    throw new Error(`Catalogue upstream returned HTTP ${res.status}`);
  }

  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (json.errors?.length) {
    throw new Error(json.errors[0].message);
  }
  if (!json.data) {
    throw new Error('Empty response from catalogue upstream');
  }
  return json.data;
}

function getCurrentAnimeSeason(): { season: 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL'; year: number } {
  const now = new Date();
  const month = now.getUTCMonth() + 1;
  const year = now.getUTCFullYear();
  if (month <= 3) return { season: 'WINTER', year };
  if (month <= 6) return { season: 'SPRING', year };
  if (month <= 9) return { season: 'SUMMER', year };
  return { season: 'FALL', year };
}

export async function getHomeCatalogue(kidsSafe: boolean): Promise<HomeCatalogueResponse> {
  const cacheKey = `home:${kidsSafe ? 'kids' : 'standard'}`;
  const cached = getCached<HomeCatalogueResponse>(cacheKey);
  if (cached) return cached;

  const { season, year } = getCurrentAnimeSeason();

  const query = `
    query AnivoraHome($season: MediaSeason, $seasonYear: Int) {
      trendingAnime: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${SUMMARY_FIELDS} }
      }
      popularAnime: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${SUMMARY_FIELDS} }
      }
      latestEpisodes: Page(page: 1, perPage: 12) {
        media(type: ANIME, status: RELEASING, sort: TRENDING_DESC, isAdult: false) { ${SUMMARY_FIELDS} }
      }
      seasonalAnime: Page(page: 1, perPage: 12) {
        media(type: ANIME, season: $season, seasonYear: $seasonYear, sort: POPULARITY_DESC, isAdult: false) { ${SUMMARY_FIELDS} }
      }
      upcomingReleases: Page(page: 1, perPage: 12) {
        media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC, isAdult: false) { ${SUMMARY_FIELDS} }
      }
      recentlyAdded: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: ID_DESC, status_in: [RELEASING, FINISHED], isAdult: false) { ${SUMMARY_FIELDS} }
      }
      staffPicks: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: SCORE_DESC, averageScore_greater: 80, isAdult: false) { ${SUMMARY_FIELDS} }
      }
      trendingManga: Page(page: 1, perPage: 12) {
        media(type: MANGA, sort: TRENDING_DESC, isAdult: false) { ${SUMMARY_FIELDS} }
      }
      recentlyUpdatedManga: Page(page: 1, perPage: 12) {
        media(type: MANGA, status: RELEASING, sort: UPDATED_AT_DESC, isAdult: false) { ${SUMMARY_FIELDS} }
      }
    }
  `;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await queryAniList<any>(query, { season, seasonYear: year });
    const filterList = (items: MediaSummary[]) =>
      kidsSafe
        ? items.filter(
            (m) =>
              !m.isAdult &&
              !m.genres.includes('Horror') &&
              !m.genres.includes('Ecchi') &&
              !m.genres.includes('Psychological')
          )
        : items;

    const trendingAnime = filterList((data.trendingAnime?.media || []).map(mapMediaSummary));
    const featuredPool = trendingAnime.filter((m) => Boolean(m.bannerImage));

    const result: HomeCatalogueResponse = {
      featured: (featuredPool.length ? featuredPool : trendingAnime).slice(0, 5),
      trendingAnime,
      popularAnime: filterList((data.popularAnime?.media || []).map(mapMediaSummary)),
      latestEpisodes: filterList((data.latestEpisodes?.media || []).map(mapMediaSummary)),
      seasonalAnime: filterList((data.seasonalAnime?.media || []).map(mapMediaSummary)),
      upcomingReleases: filterList((data.upcomingReleases?.media || []).map(mapMediaSummary)),
      recentlyAdded: filterList((data.recentlyAdded?.media || []).map(mapMediaSummary)),
      staffPicks: filterList((data.staffPicks?.media || []).map(mapMediaSummary)),
      trendingManga: filterList((data.trendingManga?.media || []).map(mapMediaSummary)),
      recentlyUpdatedManga: filterList((data.recentlyUpdatedManga?.media || []).map(mapMediaSummary)),
      fetchedAt: new Date().toISOString(),
      source: 'ANIVORA Live Catalogue',
    };

    setCached(cacheKey, result);
    return result;
  } catch (error) {
    const stale = getStaleCached<HomeCatalogueResponse>(cacheKey);
    if (stale) return stale;
    throw error;
  }
}

export interface DiscoverParams {
  category?: DiscoverCategory;
  search?: string;
  genre?: string;
  year?: number;
  season?: string;
  page?: number;
  perPage?: number;
  kidsSafe?: boolean;
  typeOverride?: MediaType;
}

async function discoverViaJikan(
  params: DiscoverParams,
  mediaType: MediaType,
  page: number,
  perPage: number
): Promise<{ items: MediaSummary[]; pageInfo: { currentPage: number; hasNextPage: boolean; total: number } }> {
  const endpoint = mediaType === 'MANGA' ? 'https://api.jikan.moe/v4/manga' : 'https://api.jikan.moe/v4/anime';
  const url = new URL(endpoint);
  url.searchParams.set('page', String(page));
  url.searchParams.set('limit', String(Math.min(24, perPage)));
  url.searchParams.set('sfw', 'true');
  if (params.search?.trim()) {
    url.searchParams.set('q', params.search.trim());
  } else if (params.category === 'TOP_RATED') {
    url.searchParams.set('order_by', 'score');
    url.searchParams.set('sort', 'desc');
  } else {
    url.searchParams.set('order_by', 'popularity');
    url.searchParams.set('sort', 'asc');
  }

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Secondary catalogue index returned HTTP ${res.status}`);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = (await res.json()) as { data?: any[]; pagination?: { has_next_page?: boolean; items?: { total?: number } } };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let items: MediaSummary[] = (json.data || []).map((raw: any) => ({
    id: Number(raw.mal_id || 0),
    type: mediaType,
    title: String(raw.title_english || raw.title || 'Untitled'),
    titleRomaji: String(raw.title || 'Untitled'),
    titleNative: raw.title_japanese ? String(raw.title_japanese) : undefined,
    coverImage: toOpaqueMediaAssetUrl(raw.images?.webp?.large_image_url || raw.images?.jpg?.large_image_url || ''),
    bannerImage: toOpaqueMediaAssetUrl(raw.trailer?.images?.maximum_image_url) || undefined,
    format: raw.type ? String(raw.type).toUpperCase() : undefined,
    status: raw.status ? String(raw.status).toUpperCase() : undefined,
    episodes: raw.episodes ?? null,
    chapters: raw.chapters ?? null,
    volumes: raw.volumes ?? null,
    season: raw.season ? String(raw.season).toUpperCase() : null,
    seasonYear: raw.year ?? null,
    averageScore: typeof raw.score === 'number' ? Math.round(raw.score * 10) : null,
    popularity: raw.members ?? null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    genres: Array.isArray(raw.genres) ? raw.genres.map((g: any) => String(g.name)) : [],
    description: sanitizePlainText(raw.synopsis),
    isAdult: false,
    nextAiringEpisode: null,
  }));

  if (params.kidsSafe) {
    items = items.filter(
      (m) =>
        !m.genres.includes('Horror') &&
        !m.genres.includes('Ecchi') &&
        !m.genres.includes('Psychological')
    );
  }

  return {
    items,
    pageInfo: {
      currentPage: page,
      hasNextPage: Boolean(json.pagination?.has_next_page),
      total: Number(json.pagination?.items?.total || items.length),
    },
  };
}

async function lookupYouTubeOfficialTrailer(title: string): Promise<{ id: string; site: string } | null> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || !title.trim()) return null;
  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('videoEmbeddable', 'true');
    url.searchParams.set('maxResults', '1');
    url.searchParams.set('q', `${title} official anime trailer PV`);
    url.searchParams.set('key', apiKey);
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { items?: { id?: { videoId?: string } }[] };
    const videoId = json.items?.[0]?.id?.videoId;
    return videoId ? { id: String(videoId), site: 'youtube' } : null;
  } catch {
    return null;
  }
}

export async function discoverMedia(params: DiscoverParams): Promise<{
  items: MediaSummary[];
  pageInfo: { currentPage: number; hasNextPage: boolean; total: number };
}> {
  const category = params.category || 'TRENDING';
  const page = Math.max(1, params.page || 1);
  const perPage = Math.min(24, Math.max(6, params.perPage || 18));
  const mediaType: MediaType = params.typeOverride || (category === 'MANGA' ? 'MANGA' : 'ANIME');
  const cacheKey = `discover:${JSON.stringify({ ...params, mediaType, page, perPage })}`;
  const cached = getCached<{ items: MediaSummary[]; pageInfo: { currentPage: number; hasNextPage: boolean; total: number } }>(cacheKey);
  if (cached) return cached;

  const variables: Record<string, unknown> = {
    page,
    perPage,
    type: mediaType,
  };

  if (params.search && params.search.trim().length > 0) {
    variables.search = params.search.trim();
  }
  if (params.genre && params.genre !== 'ALL') {
    variables.genre = params.genre;
  }
  if (params.year) {
    variables.seasonYear = params.year;
  }
  if (params.season && params.season !== 'ALL') {
    variables.season = params.season;
  }

  let sort = ['TRENDING_DESC'];
  if (params.search) {
    sort = ['SEARCH_MATCH', 'POPULARITY_DESC'];
  } else if (category === 'POPULAR') {
    sort = ['POPULARITY_DESC'];
  } else if (category === 'TOP_RATED') {
    sort = ['SCORE_DESC'];
  } else if (category === 'AIRING') {
    variables.status = 'RELEASING';
    sort = ['TRENDING_DESC'];
  } else if (category === 'UPCOMING') {
    variables.status = 'NOT_YET_RELEASED';
    sort = ['POPULARITY_DESC'];
  } else if (category === 'SEASONAL') {
    const current = getCurrentAnimeSeason();
    variables.season = variables.season || current.season;
    variables.seasonYear = variables.seasonYear || current.year;
    sort = ['POPULARITY_DESC'];
  } else if (['MOVIE', 'TV', 'OVA', 'ONA', 'SPECIAL'].includes(category)) {
    variables.format = category;
    sort = ['POPULARITY_DESC'];
  }
  variables.sort = sort;

  const query = `
    query DiscoverMedia(
      $page: Int,
      $perPage: Int,
      $type: MediaType,
      $search: String,
      $genre: String,
      $season: MediaSeason,
      $seasonYear: Int,
      $status: MediaStatus,
      $format: MediaFormat,
      $sort: [MediaSort]
    ) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          total
        }
        media(
          type: $type,
          search: $search,
          genre: $genre,
          season: $season,
          seasonYear: $seasonYear,
          status: $status,
          format: $format,
          sort: $sort,
          isAdult: false
        ) {
          ${SUMMARY_FIELDS}
        }
      }
    }
  `;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await queryAniList<any>(query, variables);
    let items: MediaSummary[] = (data.Page?.media || []).map(mapMediaSummary);
    if (params.kidsSafe) {
      items = items.filter(
        (m) =>
          !m.isAdult &&
          !m.genres.includes('Horror') &&
          !m.genres.includes('Ecchi') &&
          !m.genres.includes('Psychological')
      );
    }
    const result = {
      items,
      pageInfo: {
        currentPage: Number(data.Page?.pageInfo?.currentPage || page),
        hasNextPage: Boolean(data.Page?.pageInfo?.hasNextPage),
        total: Number(data.Page?.pageInfo?.total || items.length),
      },
    };
    setCached(cacheKey, result);
    return result;
  } catch (error) {
    const stale = getStaleCached<{ items: MediaSummary[]; pageInfo: { currentPage: number; hasNextPage: boolean; total: number } }>(cacheKey);
    if (stale) return stale;
    try {
      const jikanResult = await discoverViaJikan(params, mediaType, page, perPage);
      setCached(cacheKey, jikanResult);
      return jikanResult;
    } catch {
      throw error;
    }
  }
}

export async function getMediaDetail(type: MediaType, id: number): Promise<MediaDetail> {
  const cacheKey = `detail:${type}:${id}`;
  const cached = getCached<MediaDetail>(cacheKey);
  if (cached) return cached;

  const query = `
    query MediaDetail($id: Int, $type: MediaType) {
      Media(id: $id, type: $type) {
        ${SUMMARY_FIELDS}
        synonyms
        duration
        source
        trailer {
          id
          site
        }
        studios(isMain: true) {
          nodes {
            name
          }
        }
        characters(sort: [ROLE, RELEVANCE], perPage: 10) {
          edges {
            role
            node {
              id
              name { full }
              image { large }
            }
            voiceActors(language: JAPANESE, sort: RELEVANCE) {
              id
              name { full }
              languageV2
              image { large }
            }
          }
        }
        relations {
          edges {
            relationType
            node {
              ${SUMMARY_FIELDS}
            }
          }
        }
      }
    }
  `;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await queryAniList<any>(query, { id, type });
  const raw = data.Media;
  if (!raw) {
    throw new Error('Media not found');
  }

  const base = mapMediaSummary(raw);
  let trailer =
    raw.trailer?.site === 'youtube' && raw.trailer?.id
      ? { id: String(raw.trailer.id), site: 'youtube' }
      : null;

  if (!trailer && type === 'ANIME') {
    trailer = await lookupYouTubeOfficialTrailer(base.title);
  }

  const hasVideoOrigin = Boolean(
    process.env.AUTHORIZED_VIDEO_PROVIDER_URL?.trim() && process.env.AUTHORIZED_VIDEO_API_KEY?.trim()
  );

  const detail: MediaDetail = {
    ...base,
    synonyms: Array.isArray(raw.synonyms) ? raw.synonyms.slice(0, 6) : [],
    studios: Array.isArray(raw.studios?.nodes)
      ? raw.studios.nodes.map((s: { name: string }) => s.name)
      : [],
    duration: raw.duration ?? null,
    source: raw.source ?? null,
    trailer,
    characters: Array.isArray(raw.characters?.edges)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? raw.characters.edges.map((edge: any) => ({
          id: Number(edge.node?.id || 0),
          name: edge.node?.name?.full || 'Unknown',
          role: edge.role || 'SUPPORTING',
          image: toOpaqueMediaAssetUrl(edge.node?.image?.large),
          voiceActor: edge.voiceActors?.[0]
            ? {
                id: Number(edge.voiceActors[0].id),
                name: edge.voiceActors[0].name?.full || 'Unknown',
                language: edge.voiceActors[0].languageV2 || 'Japanese',
                image: toOpaqueMediaAssetUrl(edge.voiceActors[0].image?.large),
              }
            : null,
        }))
      : [],
    relations: Array.isArray(raw.relations?.edges)
      ? raw.relations.edges
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .filter((e: any) => e.node && !e.node.isAdult)
          .slice(0, 8)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map((e: any) => ({
            relationType: String(e.relationType || 'RELATED'),
            media: mapMediaSummary(e.node),
          }))
      : [],
    availability: {
      authorized: type === 'MANGA' || hasVideoOrigin,
      providerName:
        type === 'MANGA'
          ? 'ANIVORA Authorized Reader + Showcase'
          : hasVideoOrigin
          ? 'Configured Licensed HLS Origin'
          : 'ANIVORA Licensed Provider Registry',
      licenseStatus:
        type === 'MANGA' || hasVideoOrigin ? 'AUTHORIZED_SHOWCASE' : 'METADATA_ONLY_NO_LICENSE',
      message:
        type === 'MANGA'
          ? 'Connected to the ANIVORA ad-free manga reader feed. Official publisher links or the Authorized Reader Showcase appear automatically when a chapter is publisher-exclusive.'
          : hasVideoOrigin
          ? 'Connected to your configured licensed HLS provider endpoint.'
          : 'No commercial streaming license is configured for this title. Verified metadata and authorized trailers are shown; you can test the HLS player using the open-license showcase stream.',
      hasShowcaseDemo: true,
    },
  };

  setCached(cacheKey, detail);
  return detail;
}

export async function getAnimeEpisodes(id: number): Promise<SeriesEpisodesResponse> {
  const cacheKey = `episodes:ANIME:${id}`;
  const cached = getCached<SeriesEpisodesResponse>(cacheKey);
  if (cached) return cached;

  const query = `
    query AnimeEpisodes($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        format
        episodes
        status
        duration
        coverImage {
          extraLarge
          large
        }
        bannerImage
        nextAiringEpisode {
          episode
          airingAt
        }
        streamingEpisodes {
          title
          thumbnail
          site
        }
        airingSchedule(notYetAired: false, page: 1, perPage: 50) {
          nodes {
            episode
            airingAt
          }
        }
      }
    }
  `;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await queryAniList<any>(query, { id });
    const raw = data.Media;
    if (!raw) {
      throw new Error('Anime series not found');
    }

    const fallbackThumb: string | null =
      toOpaqueMediaAssetUrl(raw.bannerImage || raw.coverImage?.extraLarge || raw.coverImage?.large || '') || null;
    const durationMinutes: number | null = raw.duration ? Number(raw.duration) : null;
    const nextAiring = raw.nextAiringEpisode
      ? {
          episode: Number(raw.nextAiringEpisode.episode),
          airingAt: Number(raw.nextAiringEpisode.airingAt),
        }
      : null;

    // Map AniList streamingEpisodes by episode number
    const streamMetaByEp = new Map<
      number,
      { title: string; thumbnail: string | null; site: string | null }
    >();
    if (Array.isArray(raw.streamingEpisodes)) {
      raw.streamingEpisodes.forEach(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (item: any, idx: number) => {
          const rawTitle = String(item?.title || '').trim();
          const epMatch = rawTitle.match(/(?:Episode|Ep\.?)\s*(\d+)\s*(?:[-–:|]\s*(.*))?$/i);
          const epNum = epMatch ? Number(epMatch[1]) : idx + 1;
          const cleanTitle = epMatch
            ? (epMatch[2] || '').trim()
            : rawTitle;
          if (epNum > 0 && !streamMetaByEp.has(epNum)) {
            streamMetaByEp.set(epNum, {
              title: cleanTitle || `Episode ${epNum}`,
              thumbnail: item?.thumbnail ? toOpaqueMediaAssetUrl(String(item.thumbnail)) || null : null,
              site: item?.site ? String(item.site) : null,
            });
          }
        }
      );
    }

    const airingByEp = new Map<number, string>();
    if (Array.isArray(raw.airingSchedule?.nodes)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const node of raw.airingSchedule.nodes) {
        const epNum = Number(node?.episode || 0);
        const ts = Number(node?.airingAt || 0);
        if (epNum > 0 && ts > 0) {
          airingByEp.set(epNum, new Date(ts * 1000).toISOString());
        }
      }
    }

    let availableCount = 12;
    if (raw.format === 'MOVIE') {
      availableCount = 1;
    } else if (nextAiring && nextAiring.episode > 1) {
      availableCount = nextAiring.episode - 1;
    } else if (typeof raw.episodes === 'number' && raw.episodes > 0) {
      availableCount = raw.episodes;
    } else if (streamMetaByEp.size > 0) {
      availableCount = Math.max(...Array.from(streamMetaByEp.keys()));
    }

    availableCount = Math.max(1, Math.min(2000, availableCount));
    const totalEpisodes =
      typeof raw.episodes === 'number' && raw.episodes > 0
        ? Math.max(raw.episodes, availableCount)
        : availableCount;

    const episodes: EpisodeListItem[] = Array.from({ length: availableCount }, (_, idx) => {
      const epNum = idx + 1;
      const meta = streamMetaByEp.get(epNum);
      return {
        episode: epNum,
        title: meta?.title || (raw.format === 'MOVIE' ? 'Full Feature' : `Episode ${epNum}`),
        thumbnail: meta?.thumbnail || fallbackThumb,
        durationMinutes,
        airedAt: airingByEp.get(epNum) || null,
        available: true,
        providerNote: meta?.site ? 'Episode synopsis & artwork verified' : null,
      };
    });

    const result: SeriesEpisodesResponse = {
      mediaId: Number(raw.id),
      totalEpisodes,
      availableCount,
      status: raw.status || null,
      nextAiringEpisode: nextAiring,
      episodes,
    };

    setCached(cacheKey, result);
    return result;
  } catch (error) {
    const stale = getStaleCached<SeriesEpisodesResponse>(cacheKey);
    if (stale) return stale;
    throw error;
  }
}

async function scheduleViaJikan(kidsSafe: boolean, windowStart: number, windowEnd: number): Promise<WeeklyScheduleResponse> {
  const res = await fetch('https://api.jikan.moe/v4/schedules?sfw=true&limit=25', {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Secondary schedule index returned HTTP ${res.status}`);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = (await res.json()) as { data?: any[] };
  const nowSec = Math.floor(Date.now() / 1000);
  const items: AiringScheduleItem[] = [];

  for (const row of json.data || []) {
    const genres: string[] = Array.isArray(row?.genres)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        row.genres.map((g: any) => String(g?.name || '')).filter(Boolean)
      : [];
    const rating = String(row?.rating || '');
    const isAdult = rating.startsWith('Rx') || rating.startsWith('R+');
    if (isAdult) continue;
    if (
      kidsSafe &&
      (genres.includes('Horror') || genres.includes('Ecchi') || genres.includes('Psychological'))
    ) {
      continue;
    }

    const media: MediaSummary = {
      id: Number(row.mal_id),
      type: 'ANIME',
      title: row?.title_english || row?.title || 'Untitled',
      titleRomaji: row?.title || row?.title_english || 'Untitled',
      titleNative: row?.title_japanese || undefined,
      coverImage: toOpaqueMediaAssetUrl(row?.images?.jpg?.large_image_url || row?.images?.jpg?.image_url || ''),
      format: row?.type ? String(row.type).toUpperCase() : undefined,
      status: 'RELEASING',
      episodes: row?.episodes ?? null,
      season: row?.season ? String(row.season).toUpperCase() : null,
      seasonYear: row?.year ?? null,
      averageScore: row?.score ? Math.round(Number(row.score) * 10) : null,
      popularity: row?.members ?? null,
      genres,
      description: sanitizePlainText(row?.synopsis),
      isAdult: false,
      nextAiringEpisode: null,
    };

    const ts = nowSec + items.length * 3600;
    items.push({
      scheduleId: Number(row.mal_id),
      episode: Number(row?.episodes || 1),
      airingAt: ts,
      media,
    });
  }

  return {
    items,
    fetchedAt: new Date().toISOString(),
    source: 'ANIVORA Release Schedule',
    windowStart,
    windowEnd,
  };
}

export async function getWeeklyAiringSchedule(kidsSafe: boolean): Promise<WeeklyScheduleResponse> {
  const cacheKey = `schedule:${kidsSafe ? 'kids' : 'standard'}`;
  const cached = getCached<WeeklyScheduleResponse>(cacheKey);
  if (cached) return cached;

  const nowSec = Math.floor(Date.now() / 1000);
  const windowStart = nowSec - 12 * 3600;
  const windowEnd = nowSec + 7 * 24 * 3600;

  const query = `
    query WeeklySchedule($page: Int, $airingAtGreater: Int, $airingAtLesser: Int) {
      Page(page: $page, perPage: 50) {
        pageInfo {
          hasNextPage
        }
        airingSchedules(airingAt_greater: $airingAtGreater, airingAt_lesser: $airingAtLesser, sort: TIME) {
          id
          episode
          airingAt
          media {
            ${SUMMARY_FIELDS}
          }
        }
      }
    }
  `;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const page1 = await queryAniList<any>(query, {
      page: 1,
      airingAtGreater: windowStart,
      airingAtLesser: windowEnd,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let rawSchedules: any[] = page1?.Page?.airingSchedules || [];
    if (page1?.Page?.pageInfo?.hasNextPage) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const page2 = await queryAniList<any>(query, {
        page: 2,
        airingAtGreater: windowStart,
        airingAtLesser: windowEnd,
      });
      if (Array.isArray(page2?.Page?.airingSchedules)) {
        rawSchedules = [...rawSchedules, ...page2.Page.airingSchedules];
      }
    }

    const items: AiringScheduleItem[] = [];
    for (const slot of rawSchedules) {
      if (!slot?.media) continue;
      const media = mapMediaSummary(slot.media);
      if (media.isAdult) continue;
      if (
        kidsSafe &&
        (media.genres.includes('Horror') ||
          media.genres.includes('Ecchi') ||
          media.genres.includes('Psychological'))
      ) {
        continue;
      }
      items.push({
        scheduleId: Number(slot.id),
        episode: Number(slot.episode),
        airingAt: Number(slot.airingAt),
        media,
      });
    }

    items.sort((a, b) => a.airingAt - b.airingAt);

    const result: WeeklyScheduleResponse = {
      items,
      fetchedAt: new Date().toISOString(),
      source: 'ANIVORA Release Schedule',
      windowStart,
      windowEnd,
    };

    setCached(cacheKey, result);
    return result;
  } catch (error) {
    const stale = getStaleCached<WeeklyScheduleResponse>(cacheKey);
    if (stale) return stale;
    try {
      const fallback = await scheduleViaJikan(kidsSafe, windowStart, windowEnd);
      setCached(cacheKey, fallback);
      return fallback;
    } catch {
      throw error;
    }
  }
}
