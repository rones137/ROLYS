import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { discoverMedia, getHomeCatalogue, getMediaDetail } from './anilist.ts';
import type { MediaDetail, MediaSummary, MediaType } from '../types/anivora.ts';

export type AiMode =
  | 'RECOMMEND'
  | 'SIMILAR'
  | 'MOOD'
  | 'HIDDEN_GEMS'
  | 'DAILY'
  | 'COMPARE'
  | 'SEARCH';

export interface CompanionHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

interface CompanionRequest {
  message: string;
  mode: AiMode;
  kidsSafe: boolean;
  libraryTitles?: string[];
  history?: CompanionHistoryTurn[];
}

export interface CompanionResult {
  summary: string;
  reasoning: string;
  recommendations: {
    media: MediaSummary;
    whyItFits: string;
  }[];
  groundedSource: string;
}

export class AiCompanionHttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AiCompanionHttpError';
  }
}

const KNOWN_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];

function extractGenreFromPrompt(prompt: string): string | undefined {
  const lower = prompt.toLowerCase();
  for (const genre of KNOWN_GENRES) {
    if (lower.includes(genre.toLowerCase())) {
      return genre;
    }
  }
  if (lower.includes('dark fantasy')) return 'Fantasy';
  if (lower.includes('cyberpunk') || lower.includes('mecha') || lower.includes('space')) return 'Sci-Fi';
  if (lower.includes('wholesome') || lower.includes('cozy') || lower.includes('relax')) return 'Slice of Life';
  if (lower.includes('suspense') || lower.includes('mind')) return 'Psychological';
  return undefined;
}

function detectRequestedMediaType(prompt: string): MediaType | 'BOTH' {
  const lower = prompt.toLowerCase();
  const wantsManga = /\b(manga|manhwa|manhua|chapters?|read|reading)\b/.test(lower);
  const wantsAnime = /\b(anime|episodes?|watch|watching|ova|ona|movie|film|series)\b/.test(lower);
  if (wantsManga && !wantsAnime) return 'MANGA';
  if (wantsManga && wantsAnime) return 'BOTH';
  return 'ANIME';
}

function extractTitleMentions(prompt: string): string[] {
  const mentions = new Set<string>();

  // 1. Quoted titles: "Title" or 'Title'
  for (const match of prompt.matchAll(/["“']([^"”']{2,60})["”']/g)) {
    const val = match[1].trim();
    if (val.length >= 2) mentions.add(val);
  }

  // 2. Explicit comparison / similarity clauses: "compare X and Y", "X vs Y", "like X or Y"
  const compareSegment = prompt
    .replace(/\b(on|about|regarding|for|in terms of)\b.*$/i, '')
    .replace(/^(please\s+)?(compare|contrast|versus|vs\.?|anime like|manga like|shows like|similar to|find me|recommend|something like)\s+/i, '');

  const splitParts = compareSegment
    .split(/\s+(?:and|vs\.?|versus|or|&)\s+|,\s*/i)
    .map((s) =>
      s
        .replace(/^(an?|the)\s+/i, '')
        .replace(/[.?!:;]+$/g, '')
        .trim()
    )
    .filter((s) => s.length >= 3 && s.length <= 55);

  if (splitParts.length >= 2) {
    for (const part of splitParts.slice(0, 4)) {
      mentions.add(part);
    }
  }

  // 3. Capitalized multi-word / proper-noun title phrases inside natural sentences
  const stopWords = new Set([
    'Compare',
    'Recommend',
    'Find',
    'Anime',
    'Manga',
    'Daily',
    'Something',
    'Underrated',
    'Curate',
    'Today',
    'Mecha',
    'Kids',
    'Best',
    'Top',
  ]);
  for (const match of prompt.matchAll(/\b([A-Z][a-zA-Z0-9':!-]+(?:\s+(?:of|the|no|ni|to|in|and|&|[A-Z][a-zA-Z0-9':!-]+)){0,4})\b/g)) {
    const phrase = match[1].trim();
    if (phrase.length >= 3 && !stopWords.has(phrase)) {
      mentions.add(phrase);
    }
  }

  return Array.from(mentions).slice(0, 5);
}

function extractSearchKeywords(prompt: string): string | undefined {
  const cleaned = prompt
    .replace(
      /\b(find me|recommend|something|like|similar to|anime|manga|series|shows?|with|excellent|good|great|storytelling|interesting|characters|please|compare|contrast|pacing|themes|character growth|today'?s|standout|seasonal|classic|picks?|curate|underrated|hidden gems?|dark fantasy|high-stakes|tension|tactical|mind games)\b/gi,
      ' '
    )
    .replace(/[^\w\s:'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length >= 3) {
    return cleaned.slice(0, 60);
  }
  return undefined;
}

function parseGeminiError(err: unknown): { status: number; message: string; retryable: boolean } {
  const raw = err instanceof Error ? err.message : String(err || '');
  let code = 0;
  let apiStatus = '';
  let apiMessage = raw;

  // Check numeric status on SDK error object if present
  if (err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number') {
    code = (err as { status: number }).status;
  }

  // Extract JSON payload embedded inside SDK error messages
  const jsonStart = raw.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') code = parsed.error.code;
        if (typeof parsed.error.status === 'string') apiStatus = parsed.error.status;
        if (typeof parsed.error.message === 'string') apiMessage = parsed.error.message;
      }
    } catch {
      // Non-JSON error message; fall back to regex inspection
    }
  }

  const upper = `${apiStatus} ${apiMessage} ${raw}`.toUpperCase();
  if (code === 503 || upper.includes('UNAVAILABLE') || upper.includes('HIGH DEMAND')) {
    return {
      status: 503,
      message: 'The AI curation service is temporarily busy. Please try again in a few moments.',
      retryable: true,
    };
  }
  if (code === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA') || upper.includes('RATE LIMIT')) {
    return {
      status: 429,
      message: 'AI request quota is temporarily saturated. Please wait a moment and retry.',
      retryable: true,
    };
  }
  if (code === 400 || upper.includes('API_KEY_INVALID') || upper.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: 'AI service rejected the request configuration. Please verify the server configuration.',
      retryable: false,
    };
  }
  if (code === 403 || upper.includes('PERMISSION_DENIED')) {
    return {
      status: 503,
      message: 'AI service credentials lack required permissions. Check Settings > Secrets.',
      retryable: false,
    };
  }
  if (code === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'Configured AI curation model is currently unavailable.',
      retryable: false,
    };
  }
  if (upper.includes('TIMEOUT') || upper.includes('FETCH') || upper.includes('ECONNRESET') || upper.includes('NETWORK')) {
    return {
      status: 503,
      message: 'Network interruption reaching the AI curation service. Please try again.',
      retryable: true,
    };
  }

  return {
    status: code >= 400 && code < 600 ? code : 502,
    message: apiMessage.slice(0, 220) || 'AI Companion failed to respond.',
    retryable: code >= 500,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const AI_RESPONSE_CACHE = new Map<string, { expiresAt: number; result: CompanionResult }>();
const AI_CACHE_TTL_MS = 3 * 60 * 1000;
const AI_MAX_CACHE_ENTRIES = 100;

function getAiCacheKey(input: CompanionRequest): string | null {
  if (input.history && input.history.length > 0) return null;
  const normMsg = input.message.trim().toLowerCase().replace(/\s+/g, ' ');
  const libSig = (input.libraryTitles || []).slice(0, 6).join('|').toLowerCase();
  return `${input.mode}::${input.kidsSafe ? '1' : '0'}::${normMsg}::${libSig}`;
}

export async function runAnimeCompanion(input: CompanionRequest): Promise<CompanionResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiCompanionHttpError(503, 'AI Companion is not configured on the server (missing GEMINI_API_KEY).');
  }

  const cacheKey = getAiCacheKey(input);
  if (cacheKey) {
    const cached = AI_RESPONSE_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // Step 1: Gather verified real-time catalogue candidates with compact network fan-out
  const rawGenre = extractGenreFromPrompt(input.message);
  const genre =
    input.kidsSafe && (rawGenre === 'Horror' || rawGenre === 'Psychological')
      ? undefined
      : rawGenre;
  const requestedType = detectRequestedMediaType(input.message);
  const titleMentions = extractTitleMentions(input.message);
  const keywordSearch = extractSearchKeywords(input.message);

  const searchQueries: Promise<{ items: MediaSummary[] }>[] = [];
  const primaryType: MediaType = requestedType === 'MANGA' ? 'MANGA' : 'ANIME';

  // Run targeted title searches for mentioned titles (critical for COMPARE & SIMILAR prompts)
  for (const mention of titleMentions.slice(0, input.mode === 'COMPARE' ? 3 : 2)) {
    searchQueries.push(
      discoverMedia({
        category: 'POPULAR',
        search: mention,
        perPage: 5,
        kidsSafe: input.kidsSafe,
        typeOverride: primaryType,
      }).catch(() => ({ items: [] }))
    );
  }

  if (requestedType === 'BOTH') {
    searchQueries.push(
      discoverMedia({
        category: 'MANGA',
        genre,
        search: keywordSearch,
        perPage: 8,
        kidsSafe: input.kidsSafe,
        typeOverride: 'MANGA',
      }).catch(() => ({ items: [] }))
    );
  }

  const shouldRunPrimaryDiscover =
    Boolean(genre) ||
    requestedType === 'MANGA' ||
    input.mode === 'HIDDEN_GEMS' ||
    (titleMentions.length === 0 && Boolean(keywordSearch) && (input.mode === 'SEARCH' || input.mode === 'SIMILAR' || input.mode === 'COMPARE'));

  const [home, discovered, ...mentionResults] = await Promise.all([
    getHomeCatalogue(input.kidsSafe),
    shouldRunPrimaryDiscover
      ? discoverMedia({
          category:
            requestedType === 'MANGA'
              ? 'MANGA'
              : input.mode === 'HIDDEN_GEMS'
              ? 'TOP_RATED'
              : 'POPULAR',
          genre,
          search:
            titleMentions.length === 0 &&
            !genre &&
            keywordSearch &&
            keywordSearch.split(' ').length <= 3 &&
            (input.mode === 'SEARCH' || input.mode === 'SIMILAR' || input.mode === 'COMPARE')
              ? keywordSearch
              : undefined,
          perPage: 10,
          kidsSafe: input.kidsSafe,
          typeOverride: primaryType,
        }).catch(() => ({ items: [] as MediaSummary[] }))
      : Promise.resolve({ items: [] as MediaSummary[] }),
    ...searchQueries,
  ]);

  const candidateByKey = new Map<string, MediaSummary>();
  const candidateById = new Map<number, MediaSummary>();
  const addPool = (items: MediaSummary[]) => {
    for (const item of items) {
      if (
        input.kidsSafe &&
        (item.isAdult ||
          item.genres.includes('Horror') ||
          item.genres.includes('Ecchi') ||
          item.genres.includes('Psychological'))
      ) {
        continue;
      }
      const key = `${item.type}:${item.id}`;
      if (!candidateByKey.has(key)) {
        candidateByKey.set(key, item);
      }
      if (!candidateById.has(item.id)) {
        candidateById.set(item.id, item);
      }
    }
  };

  for (const res of mentionResults) {
    addPool(res.items);
  }
  addPool(discovered.items);

  if (input.mode === 'HIDDEN_GEMS') {
    const gems = [...home.staffPicks, ...home.seasonalAnime].filter(
      (m) => (m.averageScore ?? 0) >= 75 && (m.popularity ?? 999999) < 180000
    );
    addPool(gems);
  }

  if (requestedType === 'MANGA' || requestedType === 'BOTH') {
    addPool(home.trendingManga);
    addPool(home.recentlyUpdatedManga);
  }
  if (requestedType !== 'MANGA') {
    addPool(home.trendingAnime);
    addPool(home.staffPicks);
    addPool(home.popularAnime);
    addPool(home.seasonalAnime);
  }

  const maxCandidates = input.mode === 'COMPARE' || requestedType === 'BOTH' ? 14 : 12;
  const candidates = Array.from(candidateByKey.values()).slice(0, maxCandidates);
  if (candidates.length === 0) {
    return {
      summary: 'No matching catalogue titles were found for those constraints.',
      reasoning: 'Try broadening your mood, genre, or search terms.',
      recommendations: [],
      groundedSource: 'ANIVORA Catalogue AI',
    };
  }

  // Enrich top 2 titles strictly in COMPARE mode with a fast 1.2s cap so external lookups never stall latency
  const enrichedDetails = new Map<string, MediaDetail>();
  if (input.mode === 'COMPARE') {
    const toEnrich = candidates.slice(0, 2);
    const details = await Promise.all(
      toEnrich.map((c) =>
        Promise.race([
          getMediaDetail(c.type, c.id).catch(() => null),
          sleep(1200).then(() => null),
        ])
      )
    );
    for (const d of details) {
      if (d) {
        enrichedDetails.set(`${d.type}:${d.id}`, d);
      }
    }
  }

  const groundedContext = candidates.map((m) => {
    const detail = enrichedDetails.get(`${m.type}:${m.id}`);
    return {
      id: m.id,
      mediaType: m.type,
      title: m.title,
      format: m.format,
      episodes: m.episodes,
      chapters: m.chapters,
      ...(detail ? { durationMinutes: detail.duration ?? null, studios: detail.studios } : {}),
      seasonYear: m.seasonYear,
      averageScore: m.averageScore,
      genres: m.genres.slice(0, 4),
      synopsis: (detail?.description || m.description).slice(0, detail ? 220 : 140),
    };
  });

  const systemInstruction = `You are ANIVORA Companion, an expert anime and manga curator.
CRITICAL RULES:
1. ONLY select titles present in PROVIDED_CATALOGUE. Never invent titles, IDs, scores, counts, or studios.
2. NEVER mention any external metadata databases, APIs, or third-party sources; refer only to ANIVORA's catalogue.
3. Pick ${input.mode === 'COMPARE' ? '2 to 4' : '3 to 5'} best matches from PROVIDED_CATALOGUE and return exact numeric "id" and "mediaType" ("ANIME" or "MANGA").
4. Keep "summary", "reasoning", and each "whyItFits" crisp, insightful, and concise (1-2 sentences each).`;

  const historyLines = (input.history || [])
    .slice(-4)
    .map((h) => `${h.role === 'user' ? 'User' : 'Companion'}: ${h.text.slice(0, 220)}`)
    .join('\n');

  const userPrompt = `Mode: ${input.mode} | Request: ${input.message}
${historyLines ? `Context:\n${historyLines}\n` : ''}${input.libraryTitles?.length ? `Library: ${input.libraryTitles.slice(0, 8).join(', ')}\n` : ''}KidsSafe: ${input.kidsSafe ? 'YES' : 'NO'}
PROVIDED_CATALOGUE:
${JSON.stringify(groundedContext)}`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary: {
        type: Type.STRING,
        description: 'Direct 1-2 sentence curation summary answering the user request.',
      },
      reasoning: {
        type: Type.STRING,
        description: 'Brief note on themes, tone, pacing, or comparison points across the selected titles.',
      },
      picks: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.INTEGER, description: 'Exact numeric id from PROVIDED_CATALOGUE' },
            mediaType: { type: Type.STRING, description: 'Exact mediaType ("ANIME" or "MANGA")' },
            whyItFits: { type: Type.STRING, description: '1-2 sentence reason why this title fits' },
          },
          required: ['id', 'whyItFits'],
        },
      },
    },
    required: ['summary', 'reasoning', 'picks'],
  };

  // Prioritize gemini-3.1-flash-lite (minimal thinking latency) first, with gemini-4-hydrogen (LOW thinking) failover
  const attempts: { model: string; useLowThinking: boolean; delayBeforeMs: number }[] = [
    { model: 'gemini-3.1-flash-lite', useLowThinking: false, delayBeforeMs: 0 },
    { model: 'gemini-3.1-flash-lite', useLowThinking: false, delayBeforeMs: 250 },
    { model: 'gemini-4-hydrogen', useLowThinking: true, delayBeforeMs: 250 },
  ];

  let responseText: string | undefined;
  let usedModel = 'gemini-3.1-flash-lite';
  let lastParsedError: { status: number; message: string; retryable: boolean } | null = null;

  for (const attempt of attempts) {
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: attempt.model,
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
            ...(attempt.useLowThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('TIMEOUT reaching AI curation service')), 8500)
        ),
      ]);
      responseText = (response.text ?? '').trim();
      usedModel = attempt.model;
      if (responseText) break;
    } catch (err) {
      const parsedErr = parseGeminiError(err);
      lastParsedError = parsedErr;
      if (!parsedErr.retryable) {
        throw new AiCompanionHttpError(parsedErr.status, parsedErr.message);
      }
    }
  }

  if (!responseText) {
    const errInfo = lastParsedError || {
      status: 503,
      message: 'AI curation service is temporarily unavailable. Please try again shortly.',
    };
    throw new AiCompanionHttpError(errInfo.status, errInfo.message);
  }

  // Strip optional markdown code fences before JSON parsing
  const cleanedJson = responseText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: {
    summary?: string;
    reasoning?: string;
    picks?: { id: number; mediaType?: string; whyItFits: string }[];
  } = {};

  try {
    parsed = JSON.parse(cleanedJson);
  } catch {
    throw new AiCompanionHttpError(502, 'AI Companion returned an unreadable response. Please retry.');
  }

  const verifiedRecommendations: { media: MediaSummary; whyItFits: string }[] = [];
  const seenKeys = new Set<string>();

  for (const pick of parsed.picks || []) {
    const numericId = Number(pick.id);
    const normalizedType = pick.mediaType?.toUpperCase() === 'MANGA' ? 'MANGA' : 'ANIME';
    const match =
      (pick.mediaType ? candidateByKey.get(`${normalizedType}:${numericId}`) : undefined) ||
      candidateById.get(numericId);

    if (match) {
      const matchKey = `${match.type}:${match.id}`;
      if (!seenKeys.has(matchKey)) {
        seenKeys.add(matchKey);
        verifiedRecommendations.push({
          media: match,
          whyItFits: String(pick.whyItFits || '').slice(0, 320),
        });
      }
    }
  }

  const cleanExternalMentions = (text: string) =>
    text
      .replace(/\bAniList\b/gi, 'ANIVORA Catalogue')
      .replace(/\bMyAnimeList\b|\bJikan\b|\bMangaDex\b/gi, 'ANIVORA Index');

  const finalResult: CompanionResult = {
    summary: cleanExternalMentions(
      String(parsed.summary || 'Curated recommendations verified against the ANIVORA catalogue.')
    ),
    reasoning: cleanExternalMentions(String(parsed.reasoning || '')),
    recommendations: verifiedRecommendations,
    groundedSource:
      usedModel === 'gemini-4-hydrogen'
        ? 'ANIVORA Catalogue AI · Deep Curation'
        : 'ANIVORA Catalogue AI · Instant Curation',
  };

  if (cacheKey) {
    if (AI_RESPONSE_CACHE.size >= AI_MAX_CACHE_ENTRIES) {
      const oldestKey = AI_RESPONSE_CACHE.keys().next().value;
      if (oldestKey) AI_RESPONSE_CACHE.delete(oldestKey);
    }
    AI_RESPONSE_CACHE.set(cacheKey, {
      expiresAt: Date.now() + AI_CACHE_TTL_MS,
      result: finalResult,
    });
  }

  return finalResult;
}
