import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config(); // fallback to .env
import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { initializeApp as initAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth, DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  discoverMedia,
  getAnimeEpisodes,
  getHomeCatalogue,
  getMediaDetail,
  getWeeklyAiringSchedule,
} from './src/server/anilist.ts';
import {
  getProviderRegistryStatus,
  MANGADEX_USER_AGENT,
  parseAllowedMangaImageUrl,
  parseAllowedMediaAssetUrl,
  resolveMangaProvider,
  resolveStreamProvider,
} from './src/server/providers.ts';
import { AiCompanionHttpError, runAnimeCompanion } from './src/server/aiCompanion.ts';
import {
  canTierAccess,
  filterVideoQualitiesByTier,
  normalizePlanTier,
  resolveContentAccessTier,
} from './src/shared/entitlements.ts';
import {
  annotateMediaListWithAccessTier,
  authorizeOfflineDownload,
  consumeAiQuota,
  deleteOfflineDownload,
  getContentAccessOverrides,
  getPromoOffers,
  getTierDefinitions,
  getUserDownloads,
  heartbeatStreamSession,
  registerUserDevice,
  releaseStreamSession,
  removeUserDevice,
  resolveEffectiveEntitlement,
  setAdminUserSubscriptionControl,
  setContentAccessOverride,
  setPromoOffers,
  setTierDefinitions,
  syncPublicConfigFromFirestore,
} from './src/server/entitlementEngine.ts';
import {
  buildInternationalPlans,
  calculateOrderQuote,
  changeSubscriptionPlan,
  confirmHostedCheckoutSession,
  createCustomerBillingPortal,
  createHostedCheckoutSession,
  CURRENCY_META,
  ensureFreshPricingFromFirestore,
  evaluatePaymentProviders,
  getAdminPaymentsSnapshot,
  getCustomerBillingSummary,
  getMethodAvailability,
  getRuntimePricingConfig,
  issueAdminRefund,
  setSubscriptionCancellation,
  updateRuntimePricingConfig,
  verifyAndProcessWebhook,
} from './src/server/payments.ts';
import {
  adminGenerateAiQuizBatch,
  adminReviewQuestion,
  adminUpsertQuestion,
  buildCategoryInsights,
  disputeQuizQuestion,
  getAdminQuizSnapshot,
  getOrLoadUserQuizProfile,
  getQuizConfig,
  startQuizSession,
  submitQuizAnswer,
  syncQuizConfigFromFirestore,
  updateQuizConfig,
} from './src/server/quizEngine.ts';
import {
  computeLevelFromXp,
  DIFFICULTY_LEVELS,
  QUESTION_FORMAT_LABELS,
  QUIZ_ACHIEVEMENTS,
  QUIZ_CATEGORIES,
  QuizCategory,
  QuizDifficultyLevel,
  QuizQuestionFormat,
} from './src/shared/quiz.ts';
import type { DiscoverCategory, PlanTier } from './src/types/anivora.ts';
import {
  getMasterOwnerPublicProfile,
  isPrimaryAdminEmail,
  PRIMARY_ADMIN_EMAILS,
} from './src/shared/admins.ts';
import {
  createMasterSessionToken,
  isMasterAdminCredential,
  verifyMasterSessionToken,
} from './src/shared/masterAuth.ts';

const __filename = (() => {
  try {
    return fileURLToPath(import.meta.url);
  } catch {
    return path.resolve(process.cwd(), 'server.js');
  }
})();
const __dirname = path.dirname(__filename);

if (!getAdminApps().length && firebaseConfig?.projectId) {
  initAdminApp({ projectId: firebaseConfig.projectId });
}
const adminAuth = getAdminAuth();

const ADMIN_EMAILS = new Set<string>([
  ...PRIMARY_ADMIN_EMAILS,
  ...(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
]);

interface AuthRequest extends Request {
  user?: DecodedIdToken;
  idToken?: string;
  rawBody?: Buffer;
}

async function attachBearerAuth(req: AuthRequest, token: string): Promise<boolean> {
  const master = verifyMasterSessionToken(token);
  if (master) {
    req.user = {
      uid: master.uid,
      email: master.email,
      email_verified: master.email_verified,
    } as DecodedIdToken;
    req.idToken = token;
    return true;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    req.idToken = token;
    return true;
  } catch {
    return false;
  }
}

async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      await attachBearerAuth(req, token);
    }
  }
  next();
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = authHeader.slice(7).trim();
  const ok = await attachBearerAuth(req, token);
  if (!ok) {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
  next();
}

async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => {
    const email = (req.user?.email || '').toLowerCase();
    const emailVerified = Boolean(req.user?.email_verified);
    const primary = isPrimaryAdminEmail(email);
    if (!ADMIN_EMAILS.has(email) || (!emailVerified && !primary)) {
      return res.status(403).json({ error: 'Forbidden: Administrator privileges required.' });
    }
    next();
  });
}

// Normalized sliding-window rate limiter with bounded memory pruning
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_BUCKETS = 2000;

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const routePattern = req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : req.path;
    const identity = req.user?.uid || req.ip || 'unknown';
    const key = `${identity}:${routePattern}`;
    const now = Date.now();

    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
      if (rateBuckets.size >= MAX_RATE_BUCKETS) {
        rateBuckets.clear();
      }
    }

    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    bucket.count += 1;
    next();
  };
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

function resolveSafeOrigin(req: Request): string {
  const envOrigin = process.env.APP_URL?.trim();
  if (envOrigin) {
    try {
      const parsed = new URL(envOrigin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const rawHost = (req.get('host') || '').trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    const proto = req.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${rawHost}`;
  }
  return 'http://localhost:3000';
}

async function lookupWatchPartyHostUid(roomId: string, idToken: string): Promise<string | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(roomId)) return null;
  try {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(
        firebaseConfig.firestoreDatabaseId
      )}/documents/watchParties/${encodeURIComponent(roomId)}`
    );
    if (firebaseConfig.apiKey) url.searchParams.set('key', firebaseConfig.apiKey);
    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: { hostUid?: { stringValue?: string } } };
    return json.fields?.hostUid?.stringValue || null;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const server = http.createServer(app);

  // Security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as AuthRequest).rawBody = buf;
      },
    })
  );

  interface RuntimeEventRecord {
    id: string;
    status: number;
    method: string;
    path: string;
    detail: string;
    timestamp: string;
  }

  const securityEvents: RuntimeEventRecord[] = [];
  const errorEvents: RuntimeEventRecord[] = [];
  const pushRing = (list: RuntimeEventRecord[], entry: RuntimeEventRecord) => {
    list.unshift(entry);
    if (list.length > 30) list.length = 30;
  };

  app.use('/api', (req, res, next) => {
    res.on('finish', () => {
      const status = res.statusCode;
      if (status === 401 || status === 403 || status === 429) {
        pushRing(securityEvents, {
          id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          status,
          method: req.method,
          path: req.originalUrl.split('?')[0].slice(0, 120),
          detail:
            status === 401
              ? 'Unauthenticated request rejected'
              : status === 403
              ? 'Insufficient privileges rejected'
              : 'Rate limit threshold exceeded',
          timestamp: new Date().toISOString(),
        });
      } else if (status >= 500) {
        pushRing(errorEvents, {
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          status,
          method: req.method,
          path: req.originalUrl.split('?')[0].slice(0, 120),
          detail: `Server returned HTTP ${status}`,
          timestamp: new Date().toISOString(),
        });
      }
    });
    next();
  });

  // --- API Routes ---
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'anivora',
      timestamp: new Date().toISOString(),
    });
  });

  const RESERVED_HANDLES = new Set([
    'admin',
    'administrator',
    'anivora',
    'moderator',
    'mod',
    'staff',
    'support',
    'system',
    'root',
    'official',
    'security',
  ]);

  app.get('/api/auth/check-username/:handle', rateLimit(45, 60_000), async (req, res) => {
    const raw = String(req.params.handle || '').trim();
    const normalized = raw.toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(normalized)) {
      return res.status(400).json({
        available: false,
        normalized,
        reason: 'Username must be 3-24 characters using letters, numbers, or underscores.',
      });
    }
    if (RESERVED_HANDLES.has(normalized)) {
      return res.json({
        available: false,
        normalized,
        reason: 'This username is reserved.',
      });
    }
    try {
      const url = new URL(
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${encodeURIComponent(
          firebaseConfig.firestoreDatabaseId
        )}/documents/usernames/${encodeURIComponent(normalized)}`
      );
      if (firebaseConfig.apiKey) url.searchParams.set('key', firebaseConfig.apiKey);
      const docRes = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      });
      if (docRes.status === 404) {
        return res.json({ available: true, normalized });
      }
      if (docRes.ok) {
        const body = (await docRes.json()) as { fields?: { uid?: { stringValue?: string } } };
        const ownerUid = body.fields?.uid?.stringValue || null;
        return res.json({
          available: false,
          normalized,
          ownerUid,
          reason: 'This username is already taken.',
        });
      }
      return res.status(502).json({ available: false, normalized, reason: 'Unable to verify username availability.' });
    } catch {
      return res.status(502).json({ available: false, normalized, reason: 'Username check timed out.' });
    }
  });

  app.post('/api/auth/guard', rateLimit(15, 10 * 60_000), (req, res) => {
    const schema = z.object({
      action: z.enum(['login', 'register', 'reset']),
      email: z.string().trim().email().max(254),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ allowed: false, error: 'Please enter a valid email address.' });
    }
    return res.json({
      allowed: true,
      action: parsed.data.action,
      checkedAt: new Date().toISOString(),
    });
  });

  app.get('/api/catalogue/home', rateLimit(60, 60_000), async (req, res) => {
    try {
      await syncPublicConfigFromFirestore(firebaseConfig).catch(() => {});
      const kidsSafe = req.query.kids === 'true';
      const data = await getHomeCatalogue(kidsSafe);
      res.json({
        ...data,
        featured: annotateMediaListWithAccessTier(data.featured),
        trendingAnime: annotateMediaListWithAccessTier(data.trendingAnime),
        popularAnime: annotateMediaListWithAccessTier(data.popularAnime),
        latestEpisodes: annotateMediaListWithAccessTier(data.latestEpisodes),
        seasonalAnime: annotateMediaListWithAccessTier(data.seasonalAnime),
        upcomingReleases: annotateMediaListWithAccessTier(data.upcomingReleases),
        recentlyAdded: annotateMediaListWithAccessTier(data.recentlyAdded),
        staffPicks: annotateMediaListWithAccessTier(data.staffPicks),
        trendingManga: annotateMediaListWithAccessTier(data.trendingManga),
        recentlyUpdatedManga: annotateMediaListWithAccessTier(data.recentlyUpdatedManga),
      });
    } catch (error) {
      console.error('Catalogue home error:', error);
      res.status(502).json({ error: 'Unable to fetch catalogue data right now.' });
    }
  });

  app.get('/api/catalogue/schedule', rateLimit(60, 60_000), async (req, res) => {
    try {
      await syncPublicConfigFromFirestore(firebaseConfig).catch(() => {});
      const kidsSafe = req.query.kids === 'true';
      const data = await getWeeklyAiringSchedule(kidsSafe);
      const overrides = getContentAccessOverrides();
      res.json({
        ...data,
        items: data.items.map((item) => ({
          ...item,
          media: {
            ...item.media,
            accessTier: resolveContentAccessTier(item.media, overrides),
          },
        })),
      });
    } catch (error) {
      console.error('Schedule fetch error:', error);
      res.status(502).json({ error: 'Unable to fetch weekly airing schedule right now.' });
    }
  });

  app.get('/api/catalogue/discover', rateLimit(60, 60_000), async (req, res) => {
    try {
      await syncPublicConfigFromFirestore(firebaseConfig).catch(() => {});
      const schema = z.object({
        category: z
          .enum([
            'TRENDING',
            'POPULAR',
            'TOP_RATED',
            'AIRING',
            'UPCOMING',
            'SEASONAL',
            'MOVIE',
            'TV',
            'OVA',
            'ONA',
            'SPECIAL',
            'MANGA',
          ])
          .optional(),
        search: z.string().max(100).optional(),
        genre: z.string().max(40).optional(),
        year: z.coerce.number().int().min(1950).max(2030).optional(),
        season: z.enum(['ALL', 'WINTER', 'SPRING', 'SUMMER', 'FALL']).optional(),
        page: z.coerce.number().int().min(1).max(50).optional(),
        perPage: z.coerce.number().int().min(6).max(24).optional(),
        kids: z.enum(['true', 'false']).optional(),
        type: z.enum(['ANIME', 'MANGA']).optional(),
      });

      const parsed = schema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid discovery filter parameters.' });
      }

      const q = parsed.data;
      const result = await discoverMedia({
        category: q.category as DiscoverCategory | undefined,
        search: q.search,
        genre: q.genre,
        year: q.year,
        season: q.season,
        page: q.page,
        perPage: q.perPage,
        kidsSafe: q.kids === 'true',
        typeOverride: q.type,
      });

      res.json({
        ...result,
        items: annotateMediaListWithAccessTier(result.items),
      });
    } catch (error) {
      console.error('Discover error:', error);
      res.status(502).json({ error: 'Unable to query discovery catalogue.' });
    }
  });

  app.get('/api/catalogue/media/:type/:id', rateLimit(80, 60_000), async (req, res) => {
    const typeParam = req.params.type?.toUpperCase();
    const idParam = Number(req.params.id);
    if ((typeParam !== 'ANIME' && typeParam !== 'MANGA') || !Number.isInteger(idParam) || idParam <= 0) {
      return res.status(400).json({ error: 'Invalid media type or ID.' });
    }

    try {
      await syncPublicConfigFromFirestore(firebaseConfig).catch(() => {});
      const detail = await getMediaDetail(typeParam, idParam);
      const overrides = getContentAccessOverrides();
      res.json({
        ...detail,
        accessTier: resolveContentAccessTier(detail, overrides),
        relations: detail.relations.map((r) => ({
          ...r,
          media: {
            ...r.media,
            accessTier: resolveContentAccessTier(r.media, overrides),
          },
        })),
      });
    } catch (error) {
      console.error('Detail fetch error:', error);
      res.status(404).json({ error: 'Media record not found or upstream unavailable.' });
    }
  });

  app.get('/api/catalogue/media/ANIME/:id/episodes', rateLimit(80, 60_000), async (req, res) => {
    const idParam = Number(req.params.id);
    if (!Number.isInteger(idParam) || idParam <= 0) {
      return res.status(400).json({ error: 'Invalid anime media ID.' });
    }

    try {
      const episodes = await getAnimeEpisodes(idParam);
      res.json(episodes);
    } catch (error) {
      console.error('Episodes fetch error:', error);
      res.status(502).json({ error: 'Unable to fetch episode list for this series.' });
    }
  });

  app.get('/api/providers/stream/:mediaId/:episode', optionalAuth, async (req: AuthRequest, res) => {
    const mediaId = Number(req.params.mediaId);
    const episode = Number(req.params.episode);
    if (!Number.isInteger(mediaId) || mediaId <= 0 || !Number.isInteger(episode) || episode <= 0) {
      return res.status(400).json({ error: 'Invalid media or episode identifier.' });
    }
    const demo = req.query.demo === 'true';

    // Showcase/test MP4 path: skip entitlement + AniList so the player can start buffering immediately.
    if (demo) {
      const stream = await resolveStreamProvider(mediaId, episode, true);
      res.setHeader('Cache-Control', 'public, max-age=30');
      return res.json({
        ...stream,
        accessTier: 'FREE',
        effectiveTier: 'FREE',
        maxVideoQuality: '1080p',
        adSupported: false,
        offlineDownloadsEnabled: false,
      });
    }

    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user?.uid,
      email: req.user?.email,
      idToken: req.idToken,
      ipFallback: req.ip,
      firebaseConfig,
    });

    if (entitlement.isSuspended) {
      return res.status(403).json({
        error: 'Your membership is suspended. Please contact support.',
        code: 'SUBSCRIPTION_SUSPENDED',
        requiredTier: 'FREE',
        currentTier: entitlement.effectiveTier,
      });
    }

    let detail: Awaited<ReturnType<typeof getMediaDetail>> | null = null;
    try {
      detail = await getMediaDetail('ANIME', mediaId);
    } catch {
      detail = null;
    }

    const overrides = getContentAccessOverrides();
    const requiredTier = resolveContentAccessTier(
      detail || { id: mediaId, type: 'ANIME' },
      overrides
    );

    if (!canTierAccess(entitlement.effectiveTier, requiredTier)) {
      return res.status(403).json({
        error: `${detail?.title || 'This anime'} requires a ${requiredTier} membership to stream.`,
        code: 'SUBSCRIPTION_REQUIRED',
        requiredTier,
        currentTier: entitlement.effectiveTier,
        mediaTitle: detail?.title || `Anime #${mediaId}`,
        accessTier: requiredTier,
      });
    }

    const stream = await resolveStreamProvider(mediaId, episode, false);
    const filteredQualities = filterVideoQualitiesByTier(
      stream.qualities,
      entitlement.limits.maxVideoQuality
    );

    res.json({
      ...stream,
      qualities: filteredQualities,
      accessTier: requiredTier,
      effectiveTier: entitlement.effectiveTier,
      maxVideoQuality: entitlement.limits.maxVideoQuality,
      adSupported: entitlement.limits.adsEnabled,
      offlineDownloadsEnabled: entitlement.limits.offlineDownloadsEnabled,
    });
  });

  app.get('/api/media/asset', rateLimit(240, 60_000), async (req, res) => {
    const token = typeof req.query.t === 'string' ? req.query.t : '';
    if (!token || token.length > 1400) {
      return res.status(400).json({ error: 'Invalid media asset token.' });
    }

    let decoded = '';
    try {
      decoded = Buffer.from(token, 'base64url').toString('utf8');
    } catch {
      return res.status(400).json({ error: 'Malformed media asset token.' });
    }

    const allowedUrl = parseAllowedMediaAssetUrl(decoded);
    if (!allowedUrl) {
      return res.status(400).json({ error: 'Unsupported media asset host.' });
    }

    try {
      const isMangaHost = allowedUrl.hostname.toLowerCase().includes('mangadex');
      const upstream = await fetch(allowedUrl.toString(), {
        headers: {
          Accept: 'image/webp,image/png,image/jpeg,image/gif,*/*;q=0.8',
          ...(isMangaHost ? { 'User-Agent': MANGADEX_USER_AGENT } : {}),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      });

      if (!upstream.ok) {
        return res.status(502).json({ error: `Asset upstream returned HTTP ${upstream.status}.` });
      }

      const baseMime = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(baseMime)) {
        return res.status(415).json({ error: 'Upstream response is not an allowed raster image.' });
      }

      const MAX_BYTES = 15 * 1024 * 1024;
      const contentLength = Number(upstream.headers.get('content-length') || '0');
      if (contentLength > MAX_BYTES) {
        return res.status(413).json({ error: 'Media asset exceeds size limit.' });
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength > MAX_BYTES) {
        return res.status(413).json({ error: 'Media asset exceeds size limit.' });
      }

      res.setHeader('Content-Type', baseMime);
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'Unable to fetch media asset right now.' });
    }
  });

  app.get('/api/providers/manga/image', rateLimit(180, 60_000), async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const allowedUrl = parseAllowedMangaImageUrl(rawUrl);
    if (!allowedUrl) {
      return res.status(400).json({ error: 'Invalid or unsupported manga image host.' });
    }

    try {
      const upstream = await fetch(allowedUrl.toString(), {
        headers: {
          'User-Agent': MANGADEX_USER_AGENT,
          Accept: 'image/webp,image/png,image/jpeg,image/gif,*/*;q=0.8',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      });

      if (!upstream.ok) {
        return res.status(502).json({ error: `Image upstream returned HTTP ${upstream.status}.` });
      }

      const baseMime = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(baseMime)) {
        return res.status(415).json({ error: 'Upstream response is not an allowed raster image.' });
      }

      const contentLength = Number(upstream.headers.get('content-length') || '0');
      const MAX_BYTES = 15 * 1024 * 1024;
      if (contentLength > MAX_BYTES) {
        return res.status(413).json({ error: 'Manga page image exceeds size limit.' });
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength > MAX_BYTES) {
        return res.status(413).json({ error: 'Manga page image exceeds size limit.' });
      }

      res.setHeader('Content-Type', baseMime);
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'Unable to fetch manga page image right now.' });
    }
  });

  app.get('/api/providers/manga/:mediaId/:chapter', optionalAuth, async (req: AuthRequest, res) => {
    const mediaId = Number(req.params.mediaId);
    const chapter = Number(req.params.chapter);
    if (!Number.isInteger(mediaId) || mediaId <= 0 || !Number.isInteger(chapter) || chapter <= 0) {
      return res.status(400).json({ error: 'Invalid manga or chapter identifier.' });
    }
    const demo = req.query.demo === 'true';

    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user?.uid,
      email: req.user?.email,
      idToken: req.idToken,
      ipFallback: req.ip,
      firebaseConfig,
    });

    if (entitlement.isSuspended) {
      return res.status(403).json({
        error: 'Your membership is suspended. Please contact support.',
        code: 'SUBSCRIPTION_SUSPENDED',
        requiredTier: 'FREE',
        currentTier: entitlement.effectiveTier,
      });
    }

    let detail: Awaited<ReturnType<typeof getMediaDetail>> | null = null;
    try {
      detail = await getMediaDetail('MANGA', mediaId);
    } catch {
      detail = null;
    }

    const overrides = getContentAccessOverrides();
    const requiredTier = resolveContentAccessTier(
      detail || { id: mediaId, type: 'MANGA' },
      overrides
    );

    if (!canTierAccess(entitlement.effectiveTier, requiredTier)) {
      return res.status(403).json({
        error: `${detail?.title || 'This manga'} requires a ${requiredTier} membership to read.`,
        code: 'SUBSCRIPTION_REQUIRED',
        requiredTier,
        currentTier: entitlement.effectiveTier,
        mediaTitle: detail?.title || `Manga #${mediaId}`,
        accessTier: requiredTier,
      });
    }

    const mangaRes = await resolveMangaProvider(mediaId, chapter, demo);
    res.json({
      ...mangaRes,
      accessTier: requiredTier,
      effectiveTier: entitlement.effectiveTier,
      offlineDownloadsEnabled: entitlement.limits.offlineDownloadsEnabled,
    });
  });

  app.post('/api/ai/companion', rateLimit(25, 60_000), optionalAuth, async (req: AuthRequest, res) => {
    const bodySchema = z.object({
      message: z.string().min(2).max(500),
      mode: z.enum(['RECOMMEND', 'SIMILAR', 'MOOD', 'HIDDEN_GEMS', 'DAILY', 'COMPARE', 'SEARCH']).default('RECOMMEND'),
      kidsSafe: z.boolean().default(false),
      libraryTitles: z.array(z.string().max(120)).max(20).optional(),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'model']),
            text: z.string().min(1).max(600),
          })
        )
        .max(10)
        .optional(),
    });

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid query (2-500 characters).' });
    }

    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user?.uid,
      email: req.user?.email,
      idToken: req.idToken,
      ipFallback: req.ip,
      firebaseConfig,
    });

    const identityKey = req.user?.uid ? `user:${req.user.uid}` : `guest:${req.ip || 'anon'}`;
    const quota = consumeAiQuota(identityKey, entitlement.effectiveTier);
    if (!quota.allowed) {
      return res.status(429).json({
        error: `Daily AI Companion query limit reached (${quota.usedToday}/${quota.limit} on ${entitlement.effectiveTier} plan). Upgrade for higher daily capacity.`,
        code: 'AI_LIMIT_REACHED',
        upgradeRequired: true,
        currentTier: entitlement.effectiveTier,
        usedToday: quota.usedToday,
        limit: quota.limit,
      });
    }

    try {
      const result = await runAnimeCompanion(parsed.data);
      res.json({
        ...result,
        quota: {
          usedToday: quota.usedToday,
          limit: quota.limit,
          remaining: quota.remaining,
          tier: entitlement.effectiveTier,
        },
      });
    } catch (error: unknown) {
      console.error('AI Companion error:', error);
      if (error instanceof AiCompanionHttpError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      const message = error instanceof Error ? error.message : 'AI Companion request failed.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/entitlements/tiers', async (_req, res) => {
    await syncPublicConfigFromFirestore(firebaseConfig).catch(() => {});
    const tiers = getTierDefinitions();
    const promos = getPromoOffers().filter(
      (p) => p.active && (!p.expiresAt || Date.parse(p.expiresAt) > Date.now())
    );
    res.json({
      tiers,
      promos,
      contentAccessOverrides: getContentAccessOverrides(),
    });
  });

  app.get('/api/entitlements/me', requireAuth, async (req: AuthRequest, res) => {
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    res.json(entitlement);
  });

  app.post('/api/devices/register', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      deviceId: z.string().min(4).max(120),
      deviceName: z.string().min(1).max(80),
      platform: z.string().min(1).max(40).default('Web'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid device registration payload.' });
    }
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    const result = registerUserDevice({
      uid: req.user!.uid,
      deviceId: parsed.data.deviceId,
      deviceName: parsed.data.deviceName,
      platform: parsed.data.platform,
      entitlement,
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json(result);
    }
    return res.json(result);
  });

  app.delete('/api/devices/:deviceId', requireAuth, (req: AuthRequest, res) => {
    const deviceId = String(req.params.deviceId || '').trim();
    if (!deviceId) {
      return res.status(400).json({ error: 'Valid deviceId required.' });
    }
    const devices = removeUserDevice(req.user!.uid, deviceId);
    res.json({ ok: true, devices });
  });

  app.post('/api/streams/session/heartbeat', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      sessionId: z.string().min(4).max(120),
      deviceId: z.string().min(2).max(120).default('browser'),
      mediaId: z.coerce.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid stream heartbeat payload.' });
    }
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    const result = heartbeatStreamSession({
      uid: req.user!.uid,
      sessionId: parsed.data.sessionId,
      deviceId: parsed.data.deviceId,
      mediaId: parsed.data.mediaId,
      entitlement,
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json(result);
    }
    return res.json(result);
  });

  app.post('/api/streams/session/release', requireAuth, (req: AuthRequest, res) => {
    const schema = z.object({ sessionId: z.string().min(4).max(120) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid sessionId required.' });
    }
    const activeStreams = releaseStreamSession(req.user!.uid, parsed.data.sessionId);
    res.json({ ok: true, activeStreams });
  });

  app.get('/api/downloads', requireAuth, async (req: AuthRequest, res) => {
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    res.json({
      downloads: getUserDownloads(req.user!.uid),
      limit: entitlement.limits.offlineDownloadLimit,
      enabled: entitlement.limits.offlineDownloadsEnabled,
      effectiveTier: entitlement.effectiveTier,
    });
  });

  app.post('/api/downloads/authorize', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      mediaType: z.enum(['ANIME', 'MANGA']),
      mediaId: z.coerce.number().int().positive(),
      episodeOrChapter: z.coerce.number().int().positive(),
      title: z.string().min(1).max(200),
      coverImage: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid offline download request.' });
    }

    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });

    let detail: Awaited<ReturnType<typeof getMediaDetail>> | null = null;
    try {
      detail = await getMediaDetail(parsed.data.mediaType, parsed.data.mediaId);
    } catch {
      detail = null;
    }

    const requiredTier = resolveContentAccessTier(
      detail || { id: parsed.data.mediaId, type: parsed.data.mediaType },
      getContentAccessOverrides()
    );

    if (!canTierAccess(entitlement.effectiveTier, requiredTier)) {
      return res.status(403).json({
        error: `${parsed.data.title} requires a ${requiredTier} plan before downloading offline.`,
        code: 'SUBSCRIPTION_REQUIRED',
        requiredTier,
        currentTier: entitlement.effectiveTier,
      });
    }

    const result = authorizeOfflineDownload({
      uid: req.user!.uid,
      mediaType: parsed.data.mediaType,
      mediaId: parsed.data.mediaId,
      episodeOrChapter: parsed.data.episodeOrChapter,
      title: parsed.data.title,
      coverImage: parsed.data.coverImage,
      entitlement,
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json(result);
    }
    return res.json(result);
  });

  app.delete('/api/downloads/:downloadId', requireAuth, (req: AuthRequest, res) => {
    const downloadId = String(req.params.downloadId || '').trim();
    if (!downloadId) {
      return res.status(400).json({ error: 'Valid downloadId required.' });
    }
    const downloads = deleteOfflineDownload(req.user!.uid, downloadId);
    res.json({ ok: true, downloads });
  });

  
  app.post('/api/auth/master-login', rateLimit(10, 60_000), (req, res) => {
    const schema = z.object({
      email: z.string().email().max(120),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email and password required.' });
    }
    if (!isMasterAdminCredential(parsed.data.email, parsed.data.password)) {
      return res.status(401).json({ error: 'Invalid master admin credentials.' });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const token = createMasterSessionToken(email);
    const owner = getMasterOwnerPublicProfile(email);
    return res.json({
      ok: true,
      token,
      user: {
        uid: `master_${email.replace(/[^a-z0-9]/gi, '_')}`,
        email,
        emailVerified: true,
        displayName: owner?.displayName || 'ANIVORA Owner',
        username: owner?.username || email.split('@')[0],
        role: 'SUPER_ADMIN',
        planTier: 'ULTIMATE',
      },
    });
  });

app.get('/api/subscriptions/plans', async (_req, res) => {
    const pricingConfig = await ensureFreshPricingFromFirestore(firebaseConfig);
    const providers = evaluatePaymentProviders();
    const anyConnected = providers.some((p) => p.connected);
    res.json({
      plans: buildInternationalPlans(pricingConfig),
      tiers: getTierDefinitions(),
      promos: getPromoOffers().filter(
        (p) => p.active && (!p.expiresAt || Date.parse(p.expiresAt) > Date.now())
      ),
      pricingConfig,
      paymentProviders: providers.map((p) => ({
        id: p.id,
        name: p.name,
        region: p.region,
        status: p.status,
        note: p.detail,
        supportedMethods: p.supportedMethods,
        connected: p.connected,
      })),
      paidActivationAllowed: anyConnected,
    });
  });

  app.get('/api/payments/config', async (req, res) => {
    const pricingConfig = await ensureFreshPricingFromFirestore(firebaseConfig);
    const country = typeof req.query.country === 'string' ? req.query.country.slice(0, 4) : 'US';
    const providers = evaluatePaymentProviders();
    res.json({
      defaultCurrency: pricingConfig.defaultCurrency,
      currencies: CURRENCY_META,
      pricingConfig,
      methods: getMethodAvailability(country),
      providers,
      paidActivationAllowed: providers.some((p) => p.connected),
    });
  });

  app.get('/api/payments/quote', async (req, res) => {
    await ensureFreshPricingFromFirestore(firebaseConfig);
    const schema = z.object({
      planTier: z.enum(['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE', 'PREMIUM_PLUS', 'ANNUAL']),
      billingInterval: z.enum(['MONTH', 'YEAR']).optional(),
      promoCode: z.string().max(40).optional(),
      currency: z.enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY']).optional(),
      country: z.string().max(8).optional(),
    });
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid quote parameters.' });
    }
    res.json(
      calculateOrderQuote({
        planTier: normalizePlanTier(parsed.data.planTier),
        billingInterval: parsed.data.billingInterval,
        promoCode: parsed.data.promoCode,
        currency: parsed.data.currency,
        countryCode: parsed.data.country,
      })
    );
  });

  app.post('/api/payments/checkout/confirm', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    const bodySchema = z.object({
      provider: z.enum(['stripe', 'paypal', 'paystack', 'anivora']),
      sessionId: z.string().min(3).max(200),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'provider and sessionId are required.' });
    }
    const result = await confirmHostedCheckoutSession({
      uid: req.user!.uid,
      provider: parsed.data.provider,
      sessionId: parsed.data.sessionId.trim(),
    });
    return res.status(result.httpStatus).json(result);
  });

  app.post('/api/payments/checkout/session', requireAuth, rateLimit(20, 60_000), async (req: AuthRequest, res) => {
    await ensureFreshPricingFromFirestore(firebaseConfig);
    const bodySchema = z.object({
      planTier: z.enum(['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE', 'PREMIUM_PLUS', 'ANNUAL']),
      billingInterval: z.enum(['MONTH', 'YEAR']).optional(),
      promoCode: z.string().max(40).optional(),
      paymentMethod: z.enum(['VISA', 'MASTERCARD', 'APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL']),
      provider: z.enum(['stripe', 'paypal', 'paystack', 'anivora']).optional(),
      currency: z.enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY']).optional(),
      billingName: z.string().min(2).max(120),
      countryCode: z.string().min(2).max(4),
      postalCode: z.string().max(24).optional(),
      idempotencyKey: z.string().min(8).max(120),
    });

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please complete all required billing details accurately.' });
    }

    const origin = resolveSafeOrigin(req);
    const result = await createHostedCheckoutSession({
      uid: req.user!.uid,
      email: req.user!.email,
      billingName: parsed.data.billingName.trim(),
      countryCode: parsed.data.countryCode.trim().toUpperCase(),
      postalCode: parsed.data.postalCode?.trim(),
      planTier: normalizePlanTier(parsed.data.planTier),
      billingInterval: parsed.data.billingInterval,
      promoCode: parsed.data.promoCode?.trim(),
      paymentMethod: parsed.data.paymentMethod,
      provider: parsed.data.provider,
      currency: parsed.data.currency,
      idempotencyKey: parsed.data.idempotencyKey,
      originUrl: origin,
    });

    return res.status(result.httpStatus).json(result);
  });

  app.get('/api/payments/customer/summary', requireAuth, async (req: AuthRequest, res) => {
    const billing = getCustomerBillingSummary(req.user!.uid);
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    res.json({
      ...billing,
      entitlement,
    });
  });

  app.post('/api/payments/subscription/change-plan', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      targetTier: z.enum(['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE', 'PREMIUM_PLUS', 'ANNUAL']),
      billingInterval: z.enum(['MONTH', 'YEAR']).optional(),
      immediate: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid target plan tier.' });
    }
    const result = await changeSubscriptionPlan({
      uid: req.user!.uid,
      targetTier: normalizePlanTier(parsed.data.targetTier),
      billingInterval: parsed.data.billingInterval,
      immediate: parsed.data.immediate,
    });
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    return res.json({ ...result, entitlement });
  });

  app.post('/api/payments/portal', requireAuth, async (req: AuthRequest, res) => {
    const returnUrl = `${resolveSafeOrigin(req)}/?view=profile`;
    const result = await createCustomerBillingPortal(req.user!.uid, returnUrl);
    if (!result.ok) {
      return res.status(result.httpStatus).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/payments/subscription/cancel', requireAuth, async (req: AuthRequest, res) => {
    const result = await setSubscriptionCancellation(req.user!.uid, true);
    if (!result.ok) {
      return res.status(result.httpStatus).json({ error: result.error });
    }
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    return res.json({ ...result, entitlement });
  });

  app.post('/api/payments/subscription/reactivate', requireAuth, async (req: AuthRequest, res) => {
    const result = await setSubscriptionCancellation(req.user!.uid, false);
    if (!result.ok) {
      return res.status(result.httpStatus).json({ error: result.error });
    }
    const entitlement = await resolveEffectiveEntitlement({
      uid: req.user!.uid,
      email: req.user?.email,
      idToken: req.idToken,
      firebaseConfig,
    });
    return res.json({ ...result, entitlement });
  });

  app.post('/api/payments/webhook/:provider', async (req: AuthRequest, res) => {
    const provider = req.params.provider?.toLowerCase();
    if (provider !== 'stripe' && provider !== 'paypal' && provider !== 'paystack') {
      return res.status(400).json({ error: 'Unsupported payment provider.' });
    }
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    const result = await verifyAndProcessWebhook({
      provider,
      rawBody,
      headers: req.headers,
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json({ error: result.error });
    }
    return res.json({ received: true, duplicate: result.duplicate });
  });

  // --- WebSocket Watch Party Registry ---
  interface RoomParticipant {
    ws: WebSocket;
    uid: string;
    name: string;
    isHost: boolean;
  }

  interface RoomState {
    hostUid: string | null;
    isPlaying: boolean;
    playbackTimeSec: number;
    participants: Map<string, RoomParticipant>;
  }

  const rooms = new Map<string, RoomState>();

  app.get('/api/admin/status', requireAdmin, (req: AuthRequest, res) => {
    const email = req.user?.email || '';
    const reg = getProviderRegistryStatus();
    let connectedWatchPartyClients = 0;
    const activeSessions: {
      roomId: string;
      participantCount: number;
      isPlaying: boolean;
      playbackTimeSec: number;
      participants: { uid: string; name: string; isHost: boolean }[];
    }[] = [];

    for (const [roomId, room] of rooms.entries()) {
      connectedWatchPartyClients += room.participants.size;
      activeSessions.push({
        roomId,
        participantCount: room.participants.size,
        isPlaying: room.isPlaying,
        playbackTimeSec: room.playbackTimeSec,
        participants: Array.from(room.participants.values()).map((p) => ({
          uid: p.uid,
          name: p.name,
          isHost: p.isHost,
        })),
      });
    }

    const mem = process.memoryUsage();
    const cfConnected = Boolean(
      process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_STREAM_API_TOKEN?.trim()
    );
    const paymentProviders = evaluatePaymentProviders();
    const connectedPaymentNames = paymentProviders.filter((p) => p.connected).map((p) => p.name);
    const paidActivationAllowed = connectedPaymentNames.length > 0;

    res.json({
      adminEmail: email,
      runtime: {
        uptimeSeconds: Math.floor(process.uptime()),
        activeWatchPartyRooms: rooms.size,
        connectedWatchPartyClients,
        environment: process.env.NODE_ENV || 'development',
        nodeVersion: process.version,
        memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
        sessions: activeSessions,
      },
      securityPosture: {
        firebaseProjectId: firebaseConfig.projectId,
        firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
        iframeSafeHeaders: true,
        rateLimitingEnabled: true,
        paidMembershipsLocked: false,
        cloudflareConnected: cfConnected,
      },
      providers: [
        { name: 'Primary Catalogue Discovery', status: 'OPERATIONAL', mode: 'Cached Metadata Engine' },
        { name: 'Secondary Catalogue Index', status: 'OPERATIONAL', mode: 'Automatic Discovery Failover' },
        {
          name: 'ANIVORA Manga Reader Feed',
          status: 'OPERATIONAL',
          mode: reg.hasMangaDexApp ? 'Authenticated Feed (Zero Ads)' : 'Standard Feed (Zero Ads)',
        },
        {
          name: 'YouTube Data API v3 Trailers',
          status: 'OPERATIONAL',
          mode: reg.hasYouTubeTrailers
            ? 'YouTube Data API + catalogue trailer IDs'
            : 'Catalogue-indexed official trailer IDs',
        },
        (() => {
          const hasXai = Boolean(
            process.env.XAI_API_KEY?.trim() ||
              process.env.GROK_API_KEY?.trim() ||
              process.env.GROK_APIKEY?.trim()
          );
          const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
          return {
            name: 'ANIVORA AI Companion',
            status: 'OPERATIONAL',
            mode: hasXai
              ? 'Grok / xAI (primary) + catalogue-grounded failover'
              : hasGemini
                ? 'Gemini (primary) + catalogue-grounded failover'
                : 'Catalogue-grounded curation',
          };
        })(),
        {
          name: 'Cloudflare Stream Media Origin',
          status: 'OPERATIONAL',
          mode: cfConnected
            ? 'Cloudflare Stream credentials configured'
            : 'ANIVORA progressive test origin active (Cloudflare optional)',
        },
        {
          name: 'Licensed Anime HLS Provider',
          status: 'OPERATIONAL',
          mode: reg.hasVideoProvider
            ? 'Configured licensed HLS adapter'
            : 'ANIVORA Test Playback active',
        },
        {
          name: 'Custom Licensed Manga Feed',
          status: 'OPERATIONAL',
          mode: reg.hasMangaProvider
            ? 'Configured licensed manga adapter'
            : 'ANIVORA Reader Feed + showcase active',
        },
        {
          name: 'International Payment Gateways (Stripe / PayPal / Paystack)',
          status: 'OPERATIONAL',
          mode: paidActivationAllowed
            ? `Connected: ${connectedPaymentNames.join(', ')}`
            : 'ANIVORA Preview Billing active (merchant gateways optional)',
        },
      ],
      securityEvents: securityEvents.slice(0, 20),
      errorEvents: errorEvents.slice(0, 20),
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/admin/streaming', requireAdmin, rateLimit(30, 60_000), async (_req: AuthRequest, res) => {
    const diagnostics: {
      id: string;
      name: string;
      connected: boolean;
      status: string;
      latencyMs: number | null;
      detail: string;
    }[] = [];

    const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const cfToken = process.env.CLOUDFLARE_STREAM_API_TOKEN?.trim();
    let cloudflareAssets: {
      uid: string;
      name: string;
      status: string;
      durationSec: number;
      created: string;
    }[] = [];

    if (cfAccountId && cfToken) {
      const t0 = Date.now();
      try {
        const cfRes = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccountId)}/stream?per_page=10`,
          {
            headers: { Authorization: `Bearer ${cfToken}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(6000),
          }
        );
        const latencyMs = Date.now() - t0;
        if (cfRes.ok) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const cfJson = (await cfRes.json()) as { success?: boolean; result?: any[] };
          const list = Array.isArray(cfJson.result) ? cfJson.result : [];
          cloudflareAssets = list.map((v) => ({
            uid: String(v.uid || ''),
            name: String(v.meta?.name || v.uid || 'Untitled Video'),
            status: String(v.status?.state || 'unknown').toUpperCase(),
            durationSec: Number(v.duration || 0),
            created: String(v.created || ''),
          }));
          diagnostics.push({
            id: 'cloudflare-stream',
            name: 'Cloudflare Stream',
            connected: Boolean(cfJson.success),
            status: cfJson.success ? 'OPERATIONAL' : 'ERROR',
            latencyMs,
            detail: `${cloudflareAssets.length} media assets returned from Cloudflare Stream API`,
          });
        } else {
          diagnostics.push({
            id: 'cloudflare-stream',
            name: 'Cloudflare Stream',
            connected: false,
            status: `HTTP_${cfRes.status}`,
            latencyMs,
            detail: `Cloudflare Stream API rejected probe with HTTP ${cfRes.status}. Check token permissions.`,
          });
        }
      } catch (err) {
        diagnostics.push({
          id: 'cloudflare-stream',
          name: 'Cloudflare Stream',
          connected: false,
          status: 'UNREACHABLE',
          latencyMs: Date.now() - t0,
          detail: err instanceof Error ? err.message : 'Unable to reach Cloudflare Stream API.',
        });
      }
    } else {
      diagnostics.push({
        id: 'cloudflare-stream',
        name: 'Cloudflare Stream',
        connected: false,
        status: 'NOT_CONNECTED',
        latencyMs: null,
        detail: 'Requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_STREAM_API_TOKEN in server environment.',
      });
    }

    const reg = getProviderRegistryStatus();
    diagnostics.push({
      id: 'licensed-hls',
      name: 'Licensed Anime HLS Feed',
      connected: reg.hasVideoProvider,
      status: reg.hasVideoProvider ? 'CONFIGURED' : 'NOT_CONNECTED',
      latencyMs: null,
      detail: reg.hasVideoProvider
        ? 'AUTHORIZED_VIDEO_PROVIDER_URL and API key are configured.'
        : 'Requires AUTHORIZED_VIDEO_PROVIDER_URL and AUTHORIZED_VIDEO_API_KEY.',
    });

    // Live probes on open authorized upstreams
    const probeTargets: { id: string; name: string; url: string; method?: 'HEAD' | 'GET' }[] = [
      {
        id: 'showcase-hls',
        name: 'ANIVORA Open Showcase HLS',
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        method: 'HEAD',
      },
      {
        id: 'reader-relay',
        name: 'ANIVORA Reader Feed Relay',
        url: 'https://api.mangadex.org/ping',
        method: 'GET',
      },
    ];

    await Promise.all(
      probeTargets.map(async (target) => {
        const t0 = Date.now();
        try {
          const resp = await fetch(target.url, {
            method: target.method || 'HEAD',
            headers: target.id === 'reader-relay' ? { 'User-Agent': MANGADEX_USER_AGENT } : undefined,
            signal: AbortSignal.timeout(5000),
          });
          const latencyMs = Date.now() - t0;
          diagnostics.push({
            id: target.id,
            name: target.name,
            connected: resp.ok,
            status: resp.ok ? 'OPERATIONAL' : `HTTP_${resp.status}`,
            latencyMs,
            detail: resp.ok
              ? `Live manifest/endpoint responded HTTP ${resp.status} in ${latencyMs}ms.`
              : `Upstream returned HTTP ${resp.status}.`,
          });
        } catch (err) {
          diagnostics.push({
            id: target.id,
            name: target.name,
            connected: false,
            status: 'TIMEOUT_OR_ERROR',
            latencyMs: Date.now() - t0,
            detail: err instanceof Error ? err.message : 'Network probe failed.',
          });
        }
      })
    );

    const activeSessions = Array.from(rooms.entries()).map(([roomId, room]) => ({
      roomId,
      participantCount: room.participants.size,
      isPlaying: room.isPlaying,
      playbackTimeSec: room.playbackTimeSec,
    }));

    res.json({
      diagnostics,
      cloudflareAssets,
      activeSessions,
      checkedAt: new Date().toISOString(),
    });
  });

  app.get('/api/admin/payments', requireAdmin, (_req: AuthRequest, res) => {
    res.json(getAdminPaymentsSnapshot());
  });

  app.post('/api/admin/payments/config', requireAdmin, (req: AuthRequest, res) => {
    const schema = z.object({
      defaultCurrency: z.enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY']),
      localizationEnabled: z.boolean(),
      basicMonthlyUsd: z.number().min(0).max(500).optional(),
      basicYearlyUsd: z.number().min(0).max(5000).optional(),
      premiumMonthlyUsd: z.number().min(0).max(500),
      premiumYearlyUsd: z.number().min(0).max(5000).optional(),
      premiumPlusMonthlyUsd: z.number().min(0).max(500),
      ultimateMonthlyUsd: z.number().min(0).max(500).optional(),
      ultimateYearlyUsd: z.number().min(0).max(5000).optional(),
      annualYearlyUsd: z.number().min(0).max(5000),
      defaultTaxRatePct: z.number().min(0).max(40),
      taxLabel: z.string().min(2).max(60),
      settlementCurrency: z.enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY']),
      settlementSchedule: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
      designatedBankLabel: z.string().max(120),
      merchantEligibilityVerified: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid plan pricing or settlement configuration.' });
    }
    const updated = updateRuntimePricingConfig({
      ...parsed.data,
      updatedByUid: req.user!.uid,
    });
    res.json({
      pricingConfig: updated,
      plans: buildInternationalPlans(updated),
      tiers: getTierDefinitions(),
    });
  });

  app.post('/api/admin/subscriptions/tiers', requireAdmin, (req: AuthRequest, res) => {
    const tierLimitSchema = z.object({
      catalogueAccessTier: z.enum(['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE']),
      maxVideoQuality: z.enum(['480p', '720p', '1080p', '4K']),
      maxSimultaneousStreams: z.coerce.number().int().min(1).max(20),
      maxRegisteredDevices: z.coerce.number().int().min(1).max(25),
      offlineDownloadsEnabled: z.boolean(),
      offlineDownloadLimit: z.coerce.number().int().min(0).max(1000),
      watchlistLimit: z.coerce.number().int().min(-1).max(10000),
      maxSubProfiles: z.coerce.number().int().min(1).max(15),
      maxCustomCollections: z.coerce.number().int().min(1).max(200),
      adsEnabled: z.boolean(),
      fullWatchHistory: z.boolean(),
      earlyAccess: z.boolean(),
      exclusiveReleases: z.boolean(),
      advancedProfileCustomization: z.boolean(),
      ultimateProfileCustomization: z.boolean(),
      watchPartyHosting: z.boolean(),
      aiCompanionDailyLimit: z.coerce.number().int().min(0).max(10000),
      supportPriority: z.enum(['COMMUNITY', 'STANDARD', 'PRIORITY', 'DEDICATED']),
    });
    const tierSchema = z.object({
      id: z.enum(['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE']),
      name: z.string().min(1).max(40),
      tagline: z.string().max(180),
      audience: z.string().max(200),
      recommended: z.boolean(),
      active: z.boolean(),
      monthlyUsd: z.coerce.number().min(0).max(500),
      annualUsd: z.coerce.number().min(0).max(5000),
      benefits: z.array(z.string().min(1).max(140)).min(1).max(10),
      limits: tierLimitSchema,
    });
    const schema = z.object({
      tiers: z.array(tierSchema).length(4),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid subscription tiers configuration payload.' });
    }
    const tiers = setTierDefinitions(parsed.data.tiers);
    const basic = tiers.find((t) => t.id === 'BASIC');
    const premium = tiers.find((t) => t.id === 'PREMIUM');
    const ultimate = tiers.find((t) => t.id === 'ULTIMATE');
    updateRuntimePricingConfig({
      basicMonthlyUsd: basic?.monthlyUsd ?? 4.99,
      basicYearlyUsd: basic?.annualUsd ?? 49.99,
      premiumMonthlyUsd: premium?.monthlyUsd ?? 9.99,
      premiumYearlyUsd: premium?.annualUsd ?? 99.99,
      premiumPlusMonthlyUsd: ultimate?.monthlyUsd ?? 14.99,
      ultimateMonthlyUsd: ultimate?.monthlyUsd ?? 14.99,
      ultimateYearlyUsd: ultimate?.annualUsd ?? 149.99,
      annualYearlyUsd: ultimate?.annualUsd ?? 149.99,
      updatedByUid: req.user!.uid,
    });
    return res.json({
      ok: true,
      tiers,
      plans: buildInternationalPlans(),
    });
  });

  app.post('/api/admin/subscriptions/promos', requireAdmin, (req: AuthRequest, res) => {
    const schema = z.object({
      promos: z.array(
        z.object({
          code: z.string().min(2).max(32),
          description: z.string().max(200),
          discountPct: z.coerce.number().int().min(1).max(90),
          applicableTiers: z.array(z.enum(['BASIC', 'PREMIUM', 'ULTIMATE'])).min(1),
          active: z.boolean(),
          expiresAt: z.string().max(64).optional(),
        })
      ),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid promo offers payload.' });
    }
    const promos = setPromoOffers(parsed.data.promos);
    return res.json({ ok: true, promos });
  });

  app.post('/api/admin/subscriptions/content-access', requireAdmin, (req: AuthRequest, res) => {
    const schema = z.object({
      mediaKey: z.string().regex(/^(ANIME|MANGA)_\d+$/i),
      accessTier: z.enum(['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE']).nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid mediaKey or accessTier.' });
    }
    const overrides = setContentAccessOverride(
      parsed.data.mediaKey,
      parsed.data.accessTier ? (parsed.data.accessTier as PlanTier) : null
    );
    return res.json({ ok: true, contentAccessOverrides: overrides });
  });

  app.post('/api/admin/subscriptions/manage', requireAdmin, (req: AuthRequest, res) => {
    const schema = z.object({
      uid: z.string().min(1).max(128),
      action: z.enum(['SET_TIER', 'SUSPEND', 'RESTORE', 'CANCEL']),
      planTier: z.enum(['FREE', 'BASIC', 'PREMIUM', 'ULTIMATE']).optional(),
      reason: z.string().max(240).optional(),
      periodDays: z.coerce.number().int().min(1).max(1095).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid subscription management payload.' });
    }
    const result = setAdminUserSubscriptionControl({
      uid: parsed.data.uid,
      action: parsed.data.action,
      planTier: parsed.data.planTier,
      reason: parsed.data.reason,
      periodDays: parsed.data.periodDays,
      actorUid: req.user!.uid,
    });
    return res.json({ ok: true, ...result });
  });

  app.post('/api/admin/payments/refund', requireAdmin, async (req: AuthRequest, res) => {
    const schema = z.object({ transactionId: z.string().min(2).max(140) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid transactionId is required.' });
    }
    const result = await issueAdminRefund(parsed.data.transactionId);
    if (!result.ok) {
      return res.status(result.httpStatus).json({ error: result.error });
    }
    res.json(result);
  });

  // --- Adaptive Anime Quiz Player & Session Routes ---
  const QUIZ_CATEGORY_ENUM = z.enum([
    'CHARACTERS',
    'STORYLINES',
    'UNIVERSES',
    'ABILITIES',
    'BATTLES',
    'CREATORS_STUDIOS',
    'HISTORY',
    'TERMINOLOGY',
    'RELATIONSHIPS',
    'TRIVIA',
    'SERIES_DETAILS',
  ]);
  const QUIZ_FORMAT_ENUM = z.enum([
    'MULTIPLE_CHOICE',
    'TRUE_FALSE',
    'CHARACTER_ID',
    'GUESS_ANIME',
    'CHARACTER_ABILITY',
    'STORYLINE_COMPLETE',
    'MATCH_CHARACTER_ANIME',
    'UNIVERSE_KNOWLEDGE',
    'ADVANCED_SCENARIO',
    'MULTI_STEP_REASONING',
  ]);

  app.get('/api/quiz/profile', optionalAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    try {
      await syncQuizConfigFromFirestore(firebaseConfig).catch(() => {});
      const uid = req.user?.uid || `guest:${req.ip || 'anon'}`;
      const profile = await getOrLoadUserQuizProfile({
        uid,
        idToken: req.idToken,
        firebaseConfig,
      });
      const config = getQuizConfig();
      const levelProgress = computeLevelFromXp(profile.xp, config.levelThresholds);
      const categoryInsights = buildCategoryInsights(profile, config.enabledCategories);
      return res.json({
        profile,
        levelProgress,
        config,
        achievements: QUIZ_ACHIEVEMENTS,
        difficultyLevels: DIFFICULTY_LEVELS,
        categories: QUIZ_CATEGORIES,
        formatLabels: QUESTION_FORMAT_LABELS,
        categoryInsights,
        isAuthenticated: Boolean(req.user?.uid),
      });
    } catch (error) {
      console.error('Quiz profile error:', error);
      return res.status(500).json({ error: 'Unable to load quiz profile.' });
    }
  });

  app.post('/api/quiz/session/start', optionalAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    const schema = z.object({
      mode: z.enum(['ADAPTIVE', 'DAILY', 'CATEGORY', 'CHALLENGE']).default('ADAPTIVE'),
      focusCategory: QUIZ_CATEGORY_ENUM.nullable().optional(),
      targetDifficulty: z.coerce.number().int().min(1).max(10).nullable().optional(),
      questionCount: z.coerce.number().int().min(4).max(12).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid quiz session configuration.' });
    }
    try {
      const uid = req.user?.uid || `guest:${req.ip || 'anon'}`;
      const sessionData = await startQuizSession({
        uid,
        mode: parsed.data.mode,
        focusCategory: (parsed.data.focusCategory as QuizCategory | null | undefined) ?? null,
        targetDifficulty: (parsed.data.targetDifficulty as QuizDifficultyLevel | null | undefined) ?? null,
        questionCount: parsed.data.questionCount,
        idToken: req.idToken,
        firebaseConfig,
      });
      return res.json(sessionData);
    } catch (error) {
      console.error('Quiz start error:', error);
      return res.status(500).json({ error: 'Unable to start adaptive quiz session.' });
    }
  });

  app.post('/api/quiz/session/answer', optionalAuth, rateLimit(90, 60_000), async (req: AuthRequest, res) => {
    const schema = z.object({
      sessionId: z.string().min(4).max(120),
      questionIndex: z.coerce.number().int().min(0).max(20),
      selectedOption: z.string().max(240).nullable().optional(),
      timedOut: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid quiz answer submission.' });
    }
    try {
      const uid = req.user?.uid || `guest:${req.ip || 'anon'}`;
      const result = await submitQuizAnswer({
        uid,
        sessionId: parsed.data.sessionId,
        questionIndex: parsed.data.questionIndex,
        selectedOption: parsed.data.selectedOption ?? null,
        timedOut: parsed.data.timedOut,
        idToken: req.idToken,
        firebaseConfig,
      });
      return res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to grade quiz answer.';
      if (msg.startsWith('Forbidden:')) {
        return res.status(403).json({ error: msg });
      }
      if (msg.includes('not found') || msg.includes('Invalid question')) {
        return res.status(404).json({ error: msg });
      }
      console.error('Quiz answer error:', error);
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/quiz/dispute', requireAuth, rateLimit(15, 60_000), (req: AuthRequest, res) => {
    const schema = z.object({
      questionId: z.string().min(2).max(120),
      reason: z.string().trim().min(3).max(240),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a clear reason (3-240 characters).' });
    }
    try {
      const result = disputeQuizQuestion({
        questionId: parsed.data.questionId,
        reason: parsed.data.reason,
        uid: req.user!.uid,
      });
      return res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to flag question.';
      return res.status(404).json({ error: msg });
    }
  });

  // --- Admin Adaptive Quiz Management Routes ---
  app.get('/api/admin/quiz', requireAdmin, async (_req: AuthRequest, res) => {
    await syncQuizConfigFromFirestore(firebaseConfig).catch(() => {});
    return res.json(getAdminQuizSnapshot());
  });

  app.post('/api/admin/quiz/config', requireAdmin, (req: AuthRequest, res) => {
    const schema = z.object({
      xpByDifficulty: z.record(z.string(), z.coerce.number().min(5).max(2000)).optional(),
      levelThresholds: z.array(z.coerce.number().min(0).max(500000)).min(10).max(10).optional(),
      streakBonusPerStep: z.coerce.number().int().min(0).max(50).optional(),
      streakBonusCap: z.coerce.number().int().min(0).max(200).optional(),
      perfectQuizBonusXp: z.coerce.number().int().min(0).max(500).optional(),
      dailyQuizBonusXp: z.coerce.number().int().min(0).max(500).optional(),
      questionsPerSession: z.coerce.number().int().min(4).max(12).optional(),
      timerEnabled: z.boolean().optional(),
      defaultTimerSeconds: z.coerce.number().int().min(12).max(90).optional(),
      enabledCategories: z.array(QUIZ_CATEGORY_ENUM).min(1).optional(),
      aiGenerationEnabled: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid quiz configuration payload.' });
    }
    const normalizedXp: Record<number, number> | undefined = parsed.data.xpByDifficulty
      ? Object.fromEntries(
          Object.entries(parsed.data.xpByDifficulty).map(([k, v]) => [Number(k), Number(v)])
        )
      : undefined;
    const config = updateQuizConfig(
      {
        ...parsed.data,
        xpByDifficulty: normalizedXp as Record<QuizDifficultyLevel, number> | undefined,
      },
      req.user!.uid
    );
    return res.json({ ok: true, config });
  });

  app.post('/api/admin/quiz/question', requireAdmin, (req: AuthRequest, res) => {
    const schema = z.object({
      id: z.string().min(2).max(120).optional(),
      prompt: z.string().trim().min(8).max(400),
      format: QUIZ_FORMAT_ENUM,
      category: QUIZ_CATEGORY_ENUM,
      franchise: z.string().trim().min(1).max(100),
      difficulty: z.coerce.number().int().min(1).max(10),
      options: z.array(z.string().trim().min(1).max(180)).min(2).max(4),
      correctAnswer: z.string().trim().min(1).max(180),
      explanation: z.string().trim().min(6).max(400),
      verificationStatus: z.enum(['VERIFIED', 'PENDING_REVIEW', 'REJECTED']).optional(),
      active: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please complete all required question fields accurately.' });
    }
    try {
      const question = adminUpsertQuestion({
        ...parsed.data,
        format: parsed.data.format as QuizQuestionFormat,
        category: parsed.data.category as QuizCategory,
        difficulty: parsed.data.difficulty as QuizDifficultyLevel,
      });
      return res.json({ ok: true, question });
    } catch (error: unknown) {
      return res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to save question.',
      });
    }
  });

  app.post('/api/admin/quiz/review', requireAdmin, (req: AuthRequest, res) => {
    const schema = z.object({
      questionId: z.string().min(2).max(120),
      decision: z.enum(['APPROVE', 'REJECT', 'RESOLVE_DISPUTE']),
      difficulty: z.coerce.number().int().min(1).max(10).optional(),
      notes: z.string().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid review decision payload.' });
    }
    try {
      const question = adminReviewQuestion({
        questionId: parsed.data.questionId,
        decision: parsed.data.decision,
        difficulty: parsed.data.difficulty as QuizDifficultyLevel | undefined,
        notes: parsed.data.notes,
      });
      return res.json({ ok: true, question });
    } catch (error: unknown) {
      return res.status(404).json({
        error: error instanceof Error ? error.message : 'Question not found.',
      });
    }
  });

  app.post('/api/admin/quiz/generate', requireAdmin, rateLimit(10, 60_000), async (req: AuthRequest, res) => {
    const schema = z.object({
      topicOrFranchise: z.string().max(120).optional(),
      category: QUIZ_CATEGORY_ENUM,
      difficulty: z.coerce.number().int().min(1).max(10),
      format: QUIZ_FORMAT_ENUM,
      count: z.coerce.number().int().min(1).max(8).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid AI generation parameters.' });
    }
    try {
      const result = await adminGenerateAiQuizBatch({
        topicOrFranchise: parsed.data.topicOrFranchise,
        category: parsed.data.category as QuizCategory,
        difficulty: parsed.data.difficulty as QuizDifficultyLevel,
        format: parsed.data.format as QuizQuestionFormat,
        count: parsed.data.count,
      });
      return res.json({ ok: true, ...result });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'AI question generation failed.';
      return res.status(502).json({ error: msg });
    }
  });

  // --- WebSocket Watch Party Server (Token Authenticated & Host Verified) ---
  // Persistent sockets are unavailable on Vercel serverless — local/Node hosts only.
  const enableWatchPartySockets = !process.env.VERCEL;
  const wss = enableWatchPartySockets
    ? new WebSocketServer({
        server,
        path: '/ws/watch-party',
        maxPayload: 16 * 1024,
      })
    : null;

  wss?.on('connection', (ws) => {
    let currentRoomId: string | null = null;
    let currentUid: string | null = null;
    let msgWindowStart = Date.now();
    let msgCountInWindow = 0;

    const broadcastRoom = (roomId: string, payload: unknown) => {
      const room = rooms.get(roomId);
      if (!room) return;
      const msg = JSON.stringify(payload);
      for (const client of room.participants.values()) {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(msg);
        }
      }
    };

    const broadcastParticipants = (roomId: string) => {
      const room = rooms.get(roomId);
      if (!room) return;
      const list = Array.from(room.participants.values()).map((p) => ({
        uid: p.uid,
        name: p.name,
        isHost: p.isHost,
      }));
      broadcastRoom(roomId, {
        type: 'participants',
        participants: list,
        state: {
          isPlaying: room.isPlaying,
          playbackTimeSec: room.playbackTimeSec,
        },
      });
    };

    ws.on('message', async (raw) => {
      try {
        const now = Date.now();
        if (now - msgWindowStart > 10_000) {
          msgWindowStart = now;
          msgCountInWindow = 0;
        }
        msgCountInWindow += 1;
        if (msgCountInWindow > 25) {
          ws.send(JSON.stringify({ type: 'error', message: 'Rate limit exceeded. Slow down messages.' }));
          return;
        }

        const data = JSON.parse(String(raw)) as {
          type: string;
          token?: string;
          roomId?: string;
          uid?: string;
          name?: string;
          isHost?: boolean;
          isPlaying?: boolean;
          playbackTimeSec?: number;
          text?: string;
          emoji?: string;
        };

        if (data.type === 'join') {
          const idToken = typeof data.token === 'string' ? data.token.trim() : '';
          const roomId = typeof data.roomId === 'string' ? data.roomId.trim().slice(0, 80) : '';
          if (!idToken || !roomId || !/^[a-zA-Z0-9_-]{1,80}$/.test(roomId)) {
            ws.send(JSON.stringify({ type: 'error', message: 'Valid authentication token and roomId required.' }));
            ws.close(4001, 'Unauthorized');
            return;
          }

          let decoded: DecodedIdToken;
          try {
            decoded = await adminAuth.verifyIdToken(idToken);
          } catch {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid or expired authentication token.' }));
            ws.close(4001, 'Unauthorized');
            return;
          }

          if (ws.readyState !== WebSocket.OPEN) return;

          const uid = decoded.uid;
          const safeName = String(data.name || decoded.name || 'Viewer').trim().slice(0, 40) || 'Viewer';
          const firestoreHostUid = await lookupWatchPartyHostUid(roomId, idToken);

          if (ws.readyState !== WebSocket.OPEN) return;

          if (!rooms.has(roomId)) {
            rooms.set(roomId, {
              hostUid: firestoreHostUid,
              isPlaying: false,
              playbackTimeSec: 0,
              participants: new Map(),
            });
          }
          const room = rooms.get(roomId)!;
          if (!room.hostUid && firestoreHostUid) {
            room.hostUid = firestoreHostUid;
          }
          // Authoritative host check against Firestore watchParty document hostUid (never trust client isHost unconditionally)
          const authoritativeIsHost = Boolean(
            room.hostUid ? room.hostUid === uid : false
          );

          const prevClient = room.participants.get(uid);
          if (prevClient && prevClient.ws !== ws && prevClient.ws.readyState === WebSocket.OPEN) {
            prevClient.ws.close(4000, 'Replaced by newer session');
          }

          currentRoomId = roomId;
          currentUid = uid;
          room.participants.set(uid, {
            ws,
            uid,
            name: safeName,
            isHost: authoritativeIsHost,
          });
          broadcastParticipants(roomId);
        } else if (data.type === 'sync_state' && currentRoomId && currentUid) {
          const room = rooms.get(currentRoomId);
          const sender = room?.participants.get(currentUid);
          if (room && sender?.isHost) {
            room.isPlaying = Boolean(data.isPlaying);
            room.playbackTimeSec = Math.max(0, Math.min(86400, Number(data.playbackTimeSec || 0)));
            broadcastRoom(currentRoomId, {
              type: 'sync_state',
              isPlaying: room.isPlaying,
              playbackTimeSec: room.playbackTimeSec,
              by: sender.name,
            });
          }
        } else if (data.type === 'chat' && currentRoomId && currentUid && data.text) {
          const room = rooms.get(currentRoomId);
          const sender = room?.participants.get(currentUid);
          const cleanText = String(data.text).trim().slice(0, 280);
          if (sender && cleanText) {
            broadcastRoom(currentRoomId, {
              type: 'chat',
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              uid: sender.uid,
              name: sender.name,
              text: cleanText,
              timestamp: new Date().toISOString(),
            });
          }
        } else if (data.type === 'reaction' && currentRoomId && currentUid && data.emoji) {
          const room = rooms.get(currentRoomId);
          const sender = room?.participants.get(currentUid);
          const allowed = ['🔥', '❤️', '😮', '👏', '😭'];
          if (sender && allowed.includes(data.emoji)) {
            broadcastRoom(currentRoomId, {
              type: 'reaction',
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: sender.name,
              emoji: data.emoji,
            });
          }
        }
      } catch {
        // Ignore malformed payloads
      }
    });

    ws.on('close', () => {
      if (currentRoomId && currentUid) {
        const room = rooms.get(currentRoomId);
        const entry = room?.participants.get(currentUid);
        if (room && entry && entry.ws === ws) {
          room.participants.delete(currentUid);
          if (room.participants.size === 0) {
            rooms.delete(currentRoomId);
          } else {
            broadcastParticipants(currentRoomId);
          }
        }
      }
    });
  });

  // --- API 404 & Malformed JSON Error Handlers ---
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api') && err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    next(err);
  });

  // On Vercel, the CDN serves the Vite `dist/` frontend. Locally we still
  // mount Vite middleware (dev) or Express static (production Node host).
  const isVercel = Boolean(process.env.VERCEL);

  if (!isVercel) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.resolve(__dirname, 'dist');
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    const PORT = Number(process.env.PORT || 3000);
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`ANIVORA server listening on http://0.0.0.0:${PORT}`);
      void getHomeCatalogue(false).catch(() => {});
      void ensureFreshPricingFromFirestore(firebaseConfig).catch(() => {});
      void syncQuizConfigFromFirestore(firebaseConfig).catch(() => {});
    });
  } else {
    // Warm catalogue caches without blocking the serverless cold start path.
    void getHomeCatalogue(false).catch(() => {});
    void ensureFreshPricingFromFirestore(firebaseConfig).catch(() => {});
    void syncQuizConfigFromFirestore(firebaseConfig).catch(() => {});
  }

  return app;
}

let cachedApp: express.Express | null = null;
let bootPromise: Promise<express.Express> | null = null;

async function getApp() {
  if (cachedApp) return cachedApp;
  if (!bootPromise) {
    bootPromise = startServer()
      .then((app) => {
        cachedApp = app;
        return app;
      })
      .catch((err) => {
        bootPromise = null;
        throw err;
      });
  }
  return bootPromise;
}

/** Vercel / serverless entry — Express app as request listener. */
export default async function handler(req: Request, res: Response) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    console.error('ANIVORA serverless boot failed:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'ANIVORA API failed to start.',
        detail: err instanceof Error ? err.message : 'Unknown boot error',
      });
    }
  }
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start ANIVORA server:', err);
    process.exit(1);
  });
}
