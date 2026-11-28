import type { MangaChapterResponse, MangaPageAsset, StreamSourceResponse } from '../types/anivora.ts';
import { getMediaDetail } from './anilist.ts';

/** Local progressive MP4s used only to verify player UI — not licensed anime. */
const TEST_PLAYBACK_MP4_STREAMS = [
  {
    id: 'anivora-test-tokyo-leateq',
    label: 'ANIVORA Test Playback A',
    title: 'Tokyo / Leat’eq — Playback Verification Clip',
    mp4Url: '/assets/test-playback/tokyo-leateq-demo.mp4',
  },
  {
    id: 'anivora-test-bling-bang',
    label: 'ANIVORA Test Playback B',
    title: 'Bling-Bang-Bang-Born — Playback Verification Clip',
    mp4Url: '/assets/test-playback/bling-bang-bang-born-demo.mp4',
  },
];

const TEST_PLAYBACK_BANNER =
  'This video is for playback testing only. Licensed anime titles cannot stream here because ANIVORA does not hold distribution rights for commercial anime catalogues.';

const MANGADEX_API = 'https://api.mangadex.org';
export const MANGADEX_USER_AGENT = 'Anivora/1.0 (Non-Commercial Anime & Manga Companion)';

export function parseAllowedMangaImageUrl(rawUrl: string): URL | null {
  if (!rawUrl || rawUrl.length > 1000) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443') return null;
    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      host === 'uploads.mangadex.org' ||
      host === 'api.mangadex.org' ||
      /^[a-z0-9-]+\.mangadex\.network$/.test(host);
    if (!isAllowedHost) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseAllowedMediaAssetUrl(rawUrl: string): URL | null {
  if (!rawUrl || rawUrl.length > 1000) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443') return null;
    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      host === 's4.anilist.co' ||
      /^[a-z0-9-]+\.anilist\.co$/.test(host) ||
      host === 'cdn.myanimelist.net' ||
      host === 'uploads.mangadex.org' ||
      host === 'api.mangadex.org' ||
      /^[a-z0-9-]+\.mangadex\.network$/.test(host) ||
      host === 'i.ytimg.com' ||
      host === 'img.youtube.com' ||
      /^[a-z0-9-]+\.ak\.crunchyroll\.com$/.test(host) ||
      host === 'static.crunchyroll.com' ||
      host === 'media.kitsu.app' ||
      host === 'media.kitsu.io';
    if (!isAllowedHost) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function toOpaqueMediaAssetUrl(rawUrl?: string | null): string {
  if (!rawUrl || !rawUrl.trim()) return '';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/api/media/asset?t=')) return trimmed;
  const allowed = parseAllowedMediaAssetUrl(trimmed);
  if (allowed) {
    return `/api/media/asset?t=${Buffer.from(allowed.toString(), 'utf8').toString('base64url')}`;
  }
  if (/anilist|jikan|myanimelist|mangadex|mux/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

interface TimedCache<T> {
  data: T;
  expiresAt: number;
}

const mdFeedCache = new Map<string, TimedCache<{ id: string; title: string; chapters: MdChapterEntry[] }>>();
const mdAtHomeCache = new Map<string, TimedCache<{ baseUrl: string; hash: string; files: string[]; dataSaver: boolean }>>();
const MAX_PROVIDER_CACHE_ENTRIES = 150;

function setBoundedTimedCache<T>(map: Map<string, TimedCache<T>>, key: string, value: TimedCache<T>) {
  const now = Date.now();
  if (map.size >= MAX_PROVIDER_CACHE_ENTRIES) {
    for (const [k, v] of map.entries()) {
      if (now > v.expiresAt) map.delete(k);
    }
    if (map.size >= MAX_PROVIDER_CACHE_ENTRIES) {
      const oldest = map.keys().next().value;
      if (oldest) map.delete(oldest);
    }
  }
  map.set(key, value);
}

interface MdChapterEntry {
  id: string;
  chapterNum: number;
  chapterLabel: string;
  title: string;
  pages: number;
  externalUrl: string | null;
  scanlationGroup: string;
}

function normalizeHttpsBaseUrl(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function normalizeTitleMatch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function getProviderRegistryStatus() {
  const hasVideoProvider = Boolean(
    normalizeHttpsBaseUrl(process.env.AUTHORIZED_VIDEO_PROVIDER_URL) &&
      process.env.AUTHORIZED_VIDEO_API_KEY?.trim()
  );
  const hasYouTubeTrailers = Boolean(process.env.YOUTUBE_API_KEY?.trim());
  const hasMangaProvider = Boolean(
    normalizeHttpsBaseUrl(process.env.AUTHORIZED_MANGA_PROVIDER_URL) &&
      process.env.AUTHORIZED_MANGA_API_KEY?.trim()
  );
  const hasMangaDexApp = Boolean(
    process.env.MANGADEX_CLIENT_ID?.trim() && process.env.MANGADEX_CLIENT_SECRET?.trim()
  );

  return {
    hasVideoProvider,
    hasYouTubeTrailers,
    hasMangaProvider,
    hasMangaDexApp,
    hasMangaDexPublic: true,
    hasJikanFallback: true,
  };
}

export async function resolveStreamProvider(
  mediaId: number,
  episode: number,
  useShowcaseDemo: boolean
): Promise<StreamSourceResponse> {
  const baseUrl = normalizeHttpsBaseUrl(process.env.AUTHORIZED_VIDEO_PROVIDER_URL);
  const apiKey = process.env.AUTHORIZED_VIDEO_API_KEY?.trim();

  // If the operator configured a licensed video partner / authorized HLS origin in server Secrets,
  // request the signed playback manifest server-side without exposing secrets to the browser.
  if (baseUrl && apiKey && !useShowcaseDemo) {
    try {
      const upstream = await fetch(`${baseUrl}/streams/${mediaId}/episodes/${episode}`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        throw new Error(`Licensed stream provider returned HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as Partial<StreamSourceResponse>;
      if (!data.hlsUrl || typeof data.hlsUrl !== 'string') {
        throw new Error('Configured provider response did not include an authorized HLS URL.');
      }
      return {
        mediaId,
        episode,
        authorized: true,
        isShowcaseDemo: false,
        providerLabel: data.providerLabel || 'Configured Licensed Stream Provider',
        notice: data.notice || 'Streaming via configured authorized provider.',
        hlsUrl: data.hlsUrl,
        audioTracks: Array.isArray(data.audioTracks)
          ? data.audioTracks
          : [{ id: 'jp', label: 'Japanese (Original Track)', language: 'ja' }],
        subtitles: Array.isArray(data.subtitles)
          ? data.subtitles
          : [{ id: 'off', label: 'Off', language: 'none' }],
        qualities: Array.isArray(data.qualities) ? data.qualities : ['Auto', '1080p', '720p'],
      };
    } catch (error) {
      return {
        mediaId,
        episode,
        authorized: false,
        isShowcaseDemo: false,
        providerLabel: 'Configured Licensed Provider (Unavailable)',
        notice:
          error instanceof Error
            ? `${error.message}. Verify AUTHORIZED_VIDEO_PROVIDER_URL and AUTHORIZED_VIDEO_API_KEY in server secrets, or load the open-license showcase stream.`
            : 'Unable to reach configured stream provider.',
        hlsUrl: null,
        audioTracks: [],
        subtitles: [],
        qualities: [],
      };
    }
  }

  // Alternate the two local test clips by episode so every title can exercise the player.
  const stream = TEST_PLAYBACK_MP4_STREAMS[(Math.max(1, episode) - 1) % TEST_PLAYBACK_MP4_STREAMS.length];
  return {
    mediaId,
    episode,
    authorized: true,
    isShowcaseDemo: true,
    providerLabel: stream.label,
    notice:
      'Test playback active. This clip verifies player controls only — ANIVORA is not licensed to stream commercial anime catalogues.',
    mp4Url: stream.mp4Url,
    hlsUrl: null,
    testPlaybackBanner: TEST_PLAYBACK_BANNER,
    audioTracks: [
      { id: 'src', label: 'Source Audio', language: 'und' },
    ],
    subtitles: [
      { id: 'off', label: 'Off', language: 'none' },
    ],
    qualities: ['Source'],
  };
}

async function lookupMangaDexChapters(
  mediaId: number
): Promise<{ id: string; title: string; chapters: MdChapterEntry[] } | null> {
  const cacheKey = `md:${mediaId}`;
  const cached = mdFeedCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const detail = await getMediaDetail('MANGA', mediaId);
  const candidateTitles = Array.from(
    new Set(
      [detail.title, detail.titleRomaji, ...(detail.synonyms || [])]
        .map((t) => t?.trim())
        .filter((t): t is string => Boolean(t && t.length >= 2))
    )
  );

  if (candidateTitles.length === 0) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let matches: any[] = [];
  let usedSearchTitle = candidateTitles[0];

  for (const queryTitle of candidateTitles.slice(0, 3)) {
    const searchUrl = new URL(`${MANGADEX_API}/manga`);
    searchUrl.searchParams.set('title', queryTitle);
    searchUrl.searchParams.set('limit', '8');
    searchUrl.searchParams.append('contentRating[]', 'safe');
    searchUrl.searchParams.append('contentRating[]', 'suggestive');

    const searchRes = await fetch(searchUrl.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': MANGADEX_USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
    if (!searchRes.ok) {
      throw new Error(`Manga catalog lookup returned HTTP ${searchRes.status}`);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const searchJson = (await searchRes.json()) as { data?: any[] };
    if (searchJson.data && searchJson.data.length > 0) {
      matches = searchJson.data;
      usedSearchTitle = queryTitle;
      break;
    }
  }

  if (matches.length === 0) return null;

  const normalizedTargets = candidateTitles.map(normalizeTitleMatch);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let bestMatch: any = matches[0];
  let bestScore = -1;

  for (const item of matches) {
    const titlesMap = item?.attributes?.title || {};
    const altTitles: Record<string, string>[] = item?.attributes?.altTitles || [];
    const allStrings: string[] = [
      ...Object.values(titlesMap).map(String),
      ...altTitles.flatMap((obj) => Object.values(obj).map(String)),
    ];
    let score = 0;
    for (const s of allStrings) {
      const norm = normalizeTitleMatch(s);
      if (!norm) continue;
      if (normalizedTargets.includes(norm)) {
        score = Math.max(score, 100);
      } else if (normalizedTargets.some((t) => norm.includes(t) || t.includes(norm))) {
        score = Math.max(score, 60);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  const mdId = String(bestMatch.id);
  const mdTitle =
    String(
      bestMatch?.attributes?.title?.en ||
        Object.values(bestMatch?.attributes?.title || {})[0] ||
        usedSearchTitle
    );

  const feedUrl = new URL(`${MANGADEX_API}/manga/${mdId}/feed`);
  feedUrl.searchParams.append('translatedLanguage[]', 'en');
  feedUrl.searchParams.set('order[chapter]', 'asc');
  feedUrl.searchParams.set('limit', '100');
  feedUrl.searchParams.append('includes[]', 'scanlation_group');
  feedUrl.searchParams.append('contentRating[]', 'safe');
  feedUrl.searchParams.append('contentRating[]', 'suggestive');

  const feedRes = await fetch(feedUrl.toString(), {
    headers: { Accept: 'application/json', 'User-Agent': MANGADEX_USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!feedRes.ok) {
    throw new Error(`Manga chapter feed returned HTTP ${feedRes.status}`);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const feedJson = (await feedRes.json()) as { data?: any[] };
  const rawChapters = feedJson.data || [];

  const byChapterNum = new Map<number, MdChapterEntry>();
  rawChapters.forEach((ch, idx) => {
    const attr = ch?.attributes || {};
    const parsedNum = attr.chapter ? Number(attr.chapter) : idx + 1;
    const chapterNum = Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : idx + 1;
    const pages = Number(attr.pages || 0);
    const externalUrl = attr.externalUrl ? String(attr.externalUrl) : null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const groupRel = (ch?.relationships || []).find((r: any) => r.type === 'scanlation_group');
    const scanlationGroup = String(groupRel?.attributes?.name || 'Community Translation');

    const existing = byChapterNum.get(chapterNum);
    // Prefer entries with hosted readable pages over external-only links
    if (!existing || (existing.pages === 0 && pages > 0)) {
      byChapterNum.set(chapterNum, {
        id: String(ch.id),
        chapterNum,
        chapterLabel: String(attr.chapter || chapterNum),
        title: String(attr.title || '').trim(),
        pages,
        externalUrl,
        scanlationGroup,
      });
    }
  });

  const chapters = Array.from(byChapterNum.values()).sort((a, b) => a.chapterNum - b.chapterNum);
  const result = { id: mdId, title: mdTitle, chapters };
  setBoundedTimedCache(mdFeedCache, cacheKey, { data: result, expiresAt: Date.now() + 10 * 60 * 1000 });
  return result;
}

async function resolveMangaDexChapter(
  mediaId: number,
  chapter: number
): Promise<MangaChapterResponse | null> {
  try {
    const mdData = await lookupMangaDexChapters(mediaId);
    if (!mdData || mdData.chapters.length === 0) {
      return null;
    }

    const totalChapters = Math.max(
      mdData.chapters.length,
      Math.ceil(mdData.chapters[mdData.chapters.length - 1]?.chapterNum || 1)
    );

    const target =
      mdData.chapters.find((c) => Math.floor(c.chapterNum) === chapter) ||
      mdData.chapters[chapter - 1] ||
      mdData.chapters[0];

    if (!target) return null;

    if (target.pages === 0 && target.externalUrl) {
      return {
        mediaId,
        chapter,
        authorized: false,
        isShowcaseDemo: false,
        providerLabel: 'ANIVORA · Official Publisher Link',
        notice: `Chapter ${target.chapterLabel} of "${mdData.title}" is hosted directly by the official publisher.`,
        totalChapters,
        pages: [],
        chapterTitle: target.title || undefined,
        externalUrl: target.externalUrl,
      };
    }

    if (target.pages === 0) return null;

    const atHomeKey = `atHome:${target.id}`;
    let atHome = mdAtHomeCache.get(atHomeKey);
    if (!atHome || Date.now() > atHome.expiresAt) {
      const serverRes = await fetch(`${MANGADEX_API}/at-home/server/${target.id}`, {
        headers: { Accept: 'application/json', 'User-Agent': MANGADEX_USER_AGENT },
        signal: AbortSignal.timeout(8000),
      });
      if (!serverRes.ok) {
        throw new Error(`Manga image server lookup returned HTTP ${serverRes.status}`);
      }
      const serverJson = (await serverRes.json()) as {
        baseUrl?: string;
        chapter?: { hash?: string; data?: string[]; dataSaver?: string[] };
      };
      const baseUrl = serverJson.baseUrl;
      const hash = serverJson.chapter?.hash;
      const saverFiles = serverJson.chapter?.dataSaver || [];
      const fullFiles = serverJson.chapter?.data || [];
      const useSaver = saverFiles.length > 0;
      const files = useSaver ? saverFiles : fullFiles;

      if (!baseUrl || !hash || files.length === 0) {
        return null;
      }

      atHome = {
        data: { baseUrl, hash, files, dataSaver: useSaver },
        // MangaDex@Home URLs must not be cached beyond 15 minutes; use 4 minutes safely
        expiresAt: Date.now() + 4 * 60 * 1000,
      };
      setBoundedTimedCache(mdAtHomeCache, atHomeKey, atHome);
    }

    const { baseUrl, hash, files, dataSaver } = atHome.data;
    const modeDir = dataSaver ? 'data-saver' : 'data';
    const tones: ('crimson' | 'eclipse' | 'slate')[] = ['crimson', 'eclipse', 'slate'];

    const pages: MangaPageAsset[] = files.map((file, idx) => {
      const upstreamUrl = `${baseUrl.replace(/\/+$/, '')}/${modeDir}/${hash}/${file}`;
      return {
        pageNumber: idx + 1,
        title: target.title
          ? `Ch. ${target.chapterLabel} — ${target.title}`
          : `Chapter ${target.chapterLabel} · Page ${idx + 1}`,
        caption: `${mdData.title} · Page ${idx + 1} of ${files.length}`,
        panelTone: tones[idx % tones.length],
        sceneHint: `ANIVORA READER · CH.${target.chapterLabel}`,
        imageUrl: toOpaqueMediaAssetUrl(upstreamUrl),
      };
    });

    return {
      mediaId,
      chapter,
      authorized: true,
      isShowcaseDemo: false,
      providerLabel: 'ANIVORA Authorized Reader Feed',
      notice: `Streaming authorized ad-free reader pages for "${mdData.title}".`,
      totalChapters,
      pages,
      chapterTitle: target.title || undefined,
    };
  } catch (err) {
    console.warn('Manga chapter resolution fallback:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function resolveMangaProvider(
  mediaId: number,
  chapter: number,
  useShowcaseDemo: boolean
): Promise<MangaChapterResponse> {
  const baseUrl = normalizeHttpsBaseUrl(process.env.AUTHORIZED_MANGA_PROVIDER_URL);
  const apiKey = process.env.AUTHORIZED_MANGA_API_KEY?.trim();

  if (baseUrl && apiKey && !useShowcaseDemo) {
    try {
      const upstream = await fetch(`${baseUrl}/manga/${mediaId}/chapters/${chapter}`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        throw new Error(`Licensed manga provider returned HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as Partial<MangaChapterResponse>;
      if (!Array.isArray(data.pages) || data.pages.length === 0) {
        throw new Error('Configured manga provider returned no authorized pages.');
      }
      return {
        mediaId,
        chapter,
        authorized: true,
        isShowcaseDemo: false,
        providerLabel: data.providerLabel || 'Configured Authorized Manga Provider',
        notice: data.notice || 'Reading via configured authorized manga feed.',
        totalChapters: Number(data.totalChapters || 12),
        pages: data.pages,
      };
    } catch (error) {
      return {
        mediaId,
        chapter,
        authorized: false,
        isShowcaseDemo: false,
        providerLabel: 'Configured Manga Provider (Unavailable)',
        notice:
          error instanceof Error
            ? `${error.message}. Verify AUTHORIZED_MANGA_PROVIDER_URL and AUTHORIZED_MANGA_API_KEY in server secrets.`
            : 'Unable to reach configured manga provider.',
        totalChapters: 12,
        pages: [],
      };
    }
  }

  if (!useShowcaseDemo) {
    const mdResult = await resolveMangaDexChapter(mediaId, chapter);
    if (mdResult) {
      return mdResult;
    }

    return {
      mediaId,
      chapter,
      authorized: false,
      isShowcaseDemo: false,
      providerLabel: 'No Directly Hosted Chapters Available',
      notice:
        'This title has no directly hosted English chapters available right now (likely exclusive to an official publisher). Open the Authorized Reader Showcase below to test all reader modes.',
      totalChapters: 12,
      pages: [],
    };
  }

  const pages: MangaPageAsset[] = [
    {
      pageNumber: 1,
      title: `Chapter ${chapter} — Eclipse Over Neo-Kagura`,
      caption: 'Page 01 · Establishing wide shot across the obsidian rooftops as the crimson eclipse begins.',
      panelTone: 'crimson',
      sceneHint: 'ACT I · THE ECLIPSE SIGNAL',
    },
    {
      pageNumber: 2,
      title: 'The Watchtower Encounter',
      caption: 'Page 02 · Footsteps echo across wet slate tiles. A silver seal flares in the mist.',
      panelTone: 'eclipse',
      sceneHint: 'PANEL 02 · SILENT CONFRONTATION',
    },
    {
      pageNumber: 3,
      title: 'Blade Drawn in Shadow',
      caption: 'Page 03 · High-contrast speed lines slice across the frame as sparks ignite.',
      panelTone: 'slate',
      sceneHint: 'PANEL 03 · FIRST CLASH',
    },
    {
      pageNumber: 4,
      title: 'Echoes of the Archive',
      caption: 'Page 04 · Ancient glyphs illuminate the inner sanctum walls in deep ruby light.',
      panelTone: 'crimson',
      sceneHint: 'PANEL 04 · HIDDEN ARCHIVE',
    },
    {
      pageNumber: 5,
      title: 'Unbroken Oath',
      caption: 'Page 05 · Two silhouettes stand overlooking the awakened district below.',
      panelTone: 'eclipse',
      sceneHint: 'PANEL 05 · RESOLVE',
    },
    {
      pageNumber: 6,
      title: 'To Be Continued',
      caption: `Page 06 · End of Chapter ${chapter} (Authorized Anivora Showcase Edition).`,
      panelTone: 'slate',
      sceneHint: 'CHAPTER FINALE',
    },
  ];

  return {
    mediaId,
    chapter,
    authorized: true,
    isShowcaseDemo: true,
    providerLabel: 'ANIVORA Original Showcase Edition (Authorized Demo)',
    notice:
      'Viewing authorized original showcase panels to test all reader modes, brightness, zoom, reading direction, and Firestore page sync.',
    totalChapters: 12,
    pages,
  };
}
