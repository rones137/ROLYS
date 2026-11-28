import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  buildQuestionFingerprint,
  computeLevelFromXp,
  computeTokenSimilarity,
  DEFAULT_QUIZ_CONFIG,
  getCategoryLabel,
  getDifficultyMeta,
  QUIZ_ACHIEVEMENTS,
  QUIZ_CATEGORIES,
  QuizAttemptReviewItem,
  QuizAttemptSummary,
  QuizCategory,
  QuizConfig,
  QuizDifficultyLevel,
  QuizQuestionClient,
  QuizQuestionFormat,
  QuizQuestionInternal,
  QUESTION_FORMAT_LABELS,
  QuestionVerificationStatus,
  shuffleArray,
  UserQuizProfile,
} from '../shared/quiz.ts';
import { getCuratedSeedQuestions } from './quizBank.ts';
import {
  AiGeneratedBatchResult,
  generateAndVerifyAiQuestions,
  synthesizeDynamicQuestionsFromCatalogue,
} from './quizAi.ts';

interface QuizAnswerRecord {
  questionIndex: number;
  questionId: string;
  selectedOption: string | null;
  correctOption: string;
  isCorrect: boolean;
  xpAwarded: number;
  streakBonusXp: number;
  difficulty: QuizDifficultyLevel;
  category: QuizCategory;
  format: QuizQuestionFormat;
  franchise: string;
  explanation: string;
  timedOut: boolean;
  answeredAt: string;
}

interface ActiveQuizSession {
  sessionId: string;
  uid: string;
  mode: 'ADAPTIVE' | 'DAILY' | 'CATEGORY' | 'CHALLENGE';
  focusCategory: QuizCategory | null;
  targetDifficulty: QuizDifficultyLevel | null;
  totalQuestions: number;
  startedAt: string;
  startingDifficulty: QuizDifficultyLevel;
  peakDifficulty: QuizDifficultyLevel;
  presentedQuestionIds: string[];
  presentedFranchises: string[];
  presentedFormats: QuizQuestionFormat[];
  questionOptionsByIndex: Record<number, { questionId: string; shuffledOptions: string[]; xpValue: number; timerSeconds: number }>;
  answersByIndex: Record<number, QuizAnswerRecord>;
  maxSessionStreak: number;
  currentSessionStreak: number;
  sessionXpEarned: number;
  completed: boolean;
  completedSummary?: QuizAttemptSummary;
}

interface PersistedQuizStore {
  config: QuizConfig;
  questions: QuizQuestionInternal[];
  profilesByUid: Record<string, UserQuizProfile>;
  sessionsById: Record<string, ActiveQuizSession>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const QUIZ_STATE_FILE = path.join(DATA_DIR, 'anivora-quiz-state.json');

let storeLoaded = false;
let quizStore: PersistedQuizStore = {
  config: { ...DEFAULT_QUIZ_CONFIG },
  questions: getCuratedSeedQuestions(),
  profilesByUid: {},
  sessionsById: {},
};

let lastQuizConfigSyncAt = 0;

function ensureStoreLoaded(): PersistedQuizStore {
  if (storeLoaded) return quizStore;
  storeLoaded = true;
  try {
    if (fs.existsSync(QUIZ_STATE_FILE)) {
      const raw = fs.readFileSync(QUIZ_STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedQuizStore>;
      const seedQuestions = getCuratedSeedQuestions();
      const loadedQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
      const existingIds = new Set(loadedQuestions.map((q) => q.id));
      const mergedQuestions = [
        ...loadedQuestions,
        ...seedQuestions.filter((sq) => !existingIds.has(sq.id)),
      ];

      quizStore = {
        config: parsed.config ? { ...DEFAULT_QUIZ_CONFIG, ...parsed.config } : { ...DEFAULT_QUIZ_CONFIG },
        questions: mergedQuestions,
        profilesByUid:
          parsed.profilesByUid && typeof parsed.profilesByUid === 'object' ? parsed.profilesByUid : {},
        sessionsById:
          parsed.sessionsById && typeof parsed.sessionsById === 'object' ? parsed.sessionsById : {},
      };
    }
  } catch (err) {
    console.warn('Could not load persisted quiz state, initializing seed bank:', err);
  }
  return quizStore;
}

export function persistQuizState(): void {
  ensureStoreLoaded();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // Prune completed sessions older than 48h to keep file compact
    const cutoff = Date.now() - 48 * 3600 * 1000;
    for (const [sid, sess] of Object.entries(quizStore.sessionsById)) {
      if (Date.parse(sess.startedAt) < cutoff) {
        delete quizStore.sessionsById[sid];
      }
    }
    const tmp = `${QUIZ_STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(quizStore, null, 2), 'utf8');
    fs.renameSync(tmp, QUIZ_STATE_FILE);
  } catch (err) {
    console.warn('Failed to persist quiz state:', err);
  }
}

export function resetQuizStoreForTest(): void {
  storeLoaded = true;
  quizStore = {
    config: { ...DEFAULT_QUIZ_CONFIG },
    questions: getCuratedSeedQuestions(),
    profilesByUid: {},
    sessionsById: {},
  };
}

export function getQuizConfig(): QuizConfig {
  const cfg = ensureStoreLoaded().config;
  return {
    ...DEFAULT_QUIZ_CONFIG,
    ...cfg,
    xpByDifficulty: { ...DEFAULT_QUIZ_CONFIG.xpByDifficulty, ...(cfg.xpByDifficulty || {}) },
    levelThresholds:
      Array.isArray(cfg.levelThresholds) && cfg.levelThresholds.length >= 10
        ? [...cfg.levelThresholds]
        : [...DEFAULT_QUIZ_CONFIG.levelThresholds],
    enabledCategories:
      Array.isArray(cfg.enabledCategories) && cfg.enabledCategories.length > 0
        ? [...cfg.enabledCategories]
        : [...DEFAULT_QUIZ_CONFIG.enabledCategories],
  };
}

export function updateQuizConfig(patch: Partial<QuizConfig>, actorUid?: string): QuizConfig {
  const store = ensureStoreLoaded();
  const current = getQuizConfig();
  const nextXp = { ...current.xpByDifficulty };
  if (patch.xpByDifficulty) {
    for (let lv = 1 as QuizDifficultyLevel; lv <= 10; lv = (lv + 1) as QuizDifficultyLevel) {
      const val = Number((patch.xpByDifficulty as Record<number, number>)[lv]);
      if (Number.isFinite(val) && val >= 5 && val <= 2000) {
        nextXp[lv] = Math.round(val);
      }
    }
  }

  let nextThresholds = [...current.levelThresholds];
  if (Array.isArray(patch.levelThresholds) && patch.levelThresholds.length >= 10) {
    const cleaned = patch.levelThresholds.slice(0, 10).map((n, idx) =>
      idx === 0 ? 0 : Math.max(50, Math.round(Number(n) || DEFAULT_QUIZ_CONFIG.levelThresholds[idx]))
    );
    // Ensure strictly non-decreasing ladder
    for (let i = 1; i < cleaned.length; i++) {
      if (cleaned[i] <= cleaned[i - 1]) {
        cleaned[i] = cleaned[i - 1] + 100;
      }
    }
    nextThresholds = cleaned;
  }

  store.config = {
    ...current,
    xpByDifficulty: nextXp,
    levelThresholds: nextThresholds,
    streakBonusPerStep:
      patch.streakBonusPerStep !== undefined
        ? Math.min(50, Math.max(0, Math.round(Number(patch.streakBonusPerStep))))
        : current.streakBonusPerStep,
    streakBonusCap:
      patch.streakBonusCap !== undefined
        ? Math.min(200, Math.max(0, Math.round(Number(patch.streakBonusCap))))
        : current.streakBonusCap,
    perfectQuizBonusXp:
      patch.perfectQuizBonusXp !== undefined
        ? Math.min(500, Math.max(0, Math.round(Number(patch.perfectQuizBonusXp))))
        : current.perfectQuizBonusXp,
    dailyQuizBonusXp:
      patch.dailyQuizBonusXp !== undefined
        ? Math.min(500, Math.max(0, Math.round(Number(patch.dailyQuizBonusXp))))
        : current.dailyQuizBonusXp,
    questionsPerSession:
      patch.questionsPerSession !== undefined
        ? Math.min(15, Math.max(3, Math.round(Number(patch.questionsPerSession))))
        : current.questionsPerSession,
    timerEnabled: patch.timerEnabled !== undefined ? Boolean(patch.timerEnabled) : current.timerEnabled,
    defaultTimerSeconds:
      patch.defaultTimerSeconds !== undefined
        ? Math.min(90, Math.max(10, Math.round(Number(patch.defaultTimerSeconds))))
        : current.defaultTimerSeconds,
    enabledCategories:
      Array.isArray(patch.enabledCategories) && patch.enabledCategories.length > 0
        ? patch.enabledCategories.filter((c): c is QuizCategory =>
            QUIZ_CATEGORIES.some((qc) => qc.id === c)
          )
        : current.enabledCategories,
    aiGenerationEnabled:
      patch.aiGenerationEnabled !== undefined
        ? Boolean(patch.aiGenerationEnabled)
        : current.aiGenerationEnabled,
    updatedByUid: actorUid || current.updatedByUid,
    updatedAt: new Date().toISOString(),
  };
  persistQuizState();
  return getQuizConfig();
}

export async function syncQuizConfigFromFirestore(firebaseConfig?: {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey?: string;
}): Promise<QuizConfig> {
  if (!firebaseConfig) return getQuizConfig();
  const now = Date.now();
  if (now - lastQuizConfigSyncAt < 30_000) return getQuizConfig();
  lastQuizConfigSyncAt = now;

  try {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/systemConfig/quiz`
    );
    if (firebaseConfig.apiKey) url.searchParams.set('key', firebaseConfig.apiKey);
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return getQuizConfig();
    const docJson = (await res.json()) as {
      fields?: { configJson?: { stringValue?: string }; updatedByUid?: { stringValue?: string } };
    };
    const rawJson = docJson.fields?.configJson?.stringValue;
    if (rawJson) {
      const parsed = JSON.parse(rawJson) as Partial<QuizConfig>;
      return updateQuizConfig(parsed, docJson.fields?.updatedByUid?.stringValue);
    }
  } catch {
    // Non-fatal fallback
  }
  return getQuizConfig();
}

function createEmptyQuizProfile(uid: string, initialXp = 0): UserQuizProfile {
  const cfg = getQuizConfig();
  const lvl = computeLevelFromXp(initialXp, cfg.levelThresholds);
  return {
    uid,
    xp: initialXp,
    level: lvl.level,
    rankTitle: lvl.rankTitle,
    adaptiveDifficulty: Math.min(3, Math.max(1, lvl.level > 1 ? 1.5 : 1.0)),
    currentDifficultyTier: (Math.min(3, Math.max(1, lvl.level > 1 ? 2 : 1)) as QuizDifficultyLevel),
    consecutiveCorrect: 0,
    consecutiveIncorrect: 0,
    currentStreak: 0,
    longestStreak: 0,
    quizzesCompleted: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    accuracyPct: 0,
    answeredQuestionIds: [],
    recentQuestionIds: [],
    categoryPerformance: {},
    achievements: [],
    records: {
      bestAccuracyPct: 0,
      longestStreak: 0,
      highestSessionXp: 0,
      highestDifficultyCleared: 1,
    },
    recentAttempts: [],
    updatedAt: new Date().toISOString(),
  };
}

function firestoreStringVal(val?: string) {
  return { stringValue: String(val || '') };
}

async function fetchUserQuizProfileFromFirestore(params: {
  uid: string;
  idToken: string;
  firebaseConfig: { projectId: string; firestoreDatabaseId: string; apiKey?: string };
}): Promise<{ profile?: Partial<UserQuizProfile>; userXp?: number; userQuizzesCompleted?: number }> {
  const result: { profile?: Partial<UserQuizProfile>; userXp?: number; userQuizzesCompleted?: number } = {};
  try {
    const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      params.firebaseConfig.projectId
    )}/databases/${encodeURIComponent(params.firebaseConfig.firestoreDatabaseId)}/documents/users/${encodeURIComponent(
      params.uid
    )}`;
    const qs = params.firebaseConfig.apiKey ? `?key=${encodeURIComponent(params.firebaseConfig.apiKey)}` : '';

    const [userRes, summaryRes] = await Promise.all([
      fetch(`${base}${qs}`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${params.idToken}` },
        signal: AbortSignal.timeout(3000),
      }),
      fetch(`${base}/quizProfile/summary${qs}`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${params.idToken}` },
        signal: AbortSignal.timeout(3000),
      }),
    ]);

    if (userRes.ok) {
      const uJson = (await userRes.json()) as {
        fields?: { xp?: { integerValue?: string }; quizzesCompleted?: { integerValue?: string } };
      };
      if (uJson.fields?.xp?.integerValue !== undefined) {
        result.userXp = Number(uJson.fields.xp.integerValue);
      }
      if (uJson.fields?.quizzesCompleted?.integerValue !== undefined) {
        result.userQuizzesCompleted = Number(uJson.fields.quizzesCompleted.integerValue);
      }
    }

    if (summaryRes.ok) {
      const sJson = (await summaryRes.json()) as {
        fields?: { profileJson?: { stringValue?: string } };
      };
      if (sJson.fields?.profileJson?.stringValue) {
        result.profile = JSON.parse(sJson.fields.profileJson.stringValue) as Partial<UserQuizProfile>;
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return result;
}

async function syncUserQuizProgressToFirestore(params: {
  profile: UserQuizProfile;
  latestAttempt?: QuizAttemptSummary;
  awardedQuizXp: number;
  incrementQuizCount: boolean;
  leveledUp: boolean;
  newlyUnlockedAchievements: string[];
  idToken?: string;
  firebaseConfig?: { projectId: string; firestoreDatabaseId: string; apiKey?: string };
}): Promise<void> {
  if (!params.idToken || !params.firebaseConfig || params.profile.uid.startsWith('guest:')) return;
  const { uid } = params.profile;
  const docPrefix = `projects/${params.firebaseConfig.projectId}/databases/${params.firebaseConfig.firestoreDatabaseId}/documents`;
  const commitUrl = `https://firestore.googleapis.com/v1/${docPrefix}:commit${
    params.firebaseConfig.apiKey ? `?key=${encodeURIComponent(params.firebaseConfig.apiKey)}` : ''
  }`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };

  try {
    const compactProfile: UserQuizProfile = {
      ...params.profile,
      answeredQuestionIds: params.profile.answeredQuestionIds.slice(-300),
      recentQuestionIds: params.profile.recentQuestionIds.slice(-60),
      recentAttempts: params.profile.recentAttempts.slice(0, 12).map((att) => ({
        ...att,
        reviewItems: undefined,
      })),
    };

    const writes: Array<Record<string, unknown>> = [
      {
        update: {
          name: `${docPrefix}/users/${uid}/quizProfile/summary`,
          fields: {
            uid: firestoreStringVal(uid),
            profileJson: firestoreStringVal(JSON.stringify(compactProfile)),
          },
        },
        updateTransforms: [
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ];

    if (params.awardedQuizXp > 0 || params.incrementQuizCount) {
      writes.push({
        update: {
          name: `${docPrefix}/users/${uid}`,
          fields: {
            xp: { integerValue: String(params.profile.xp) },
            level: { integerValue: String(params.profile.level) },
            quizzesCompleted: { integerValue: String(params.profile.quizzesCompleted) },
          },
        },
        updateMask: {
          fieldPaths: ['xp', 'level', 'quizzesCompleted'],
        },
        updateTransforms: [
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
        currentDocument: { exists: true },
      });
    }

    if (params.latestAttempt) {
      writes.push({
        update: {
          name: `${docPrefix}/users/${uid}/quizAttempts/${params.latestAttempt.attemptId}`,
          fields: {
            uid: firestoreStringVal(uid),
            attemptId: firestoreStringVal(params.latestAttempt.attemptId),
            attemptJson: firestoreStringVal(JSON.stringify(params.latestAttempt)),
            accuracyPct: { integerValue: String(params.latestAttempt.accuracyPct) },
            xpEarned: { integerValue: String(params.latestAttempt.xpEarned) },
          },
        },
        updateTransforms: [
          {
            fieldPath: 'createdAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
        currentDocument: { exists: false },
      });
    }

    if (params.leveledUp || params.newlyUnlockedAchievements.length > 0) {
      const notifId = `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const achNames = params.newlyUnlockedAchievements
        .map((id) => QUIZ_ACHIEVEMENTS.find((a) => a.id === id)?.title || id)
        .join(', ');
      const title = params.leveledUp
        ? `Quiz Level ${params.profile.level} · ${params.profile.rankTitle}`
        : `Achievement Unlocked`;
      const body = params.leveledUp
        ? `You reached Level ${params.profile.level} (${params.profile.rankTitle})${
            achNames ? ` and unlocked: ${achNames}` : ''
          }!`
        : `Unlocked ${achNames} in ANIVORA Adaptive Quiz!`;

      writes.push({
        update: {
          name: `${docPrefix}/users/${uid}/notifications/${notifId}`,
          fields: {
            uid: firestoreStringVal(uid),
            title: firestoreStringVal(title.slice(0, 100)),
            body: firestoreStringVal(body.slice(0, 280)),
            kind: firestoreStringVal('MILESTONE'),
            read: { booleanValue: false },
          },
        },
        updateTransforms: [
          {
            fieldPath: 'createdAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
        currentDocument: { exists: false },
      });
    }

    await fetch(commitUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Local persistent ledger still holds authoritative progression if offline
  }
}

export async function getOrLoadUserQuizProfile(params: {
  uid: string;
  idToken?: string;
  firebaseConfig?: { projectId: string; firestoreDatabaseId: string; apiKey?: string };
}): Promise<UserQuizProfile> {
  const store = ensureStoreLoaded();
  const cfg = getQuizConfig();
  let existing = store.profilesByUid[params.uid];

  if (params.idToken && params.firebaseConfig && !params.uid.startsWith('guest:')) {
    const remote = await fetchUserQuizProfileFromFirestore({
      uid: params.uid,
      idToken: params.idToken,
      firebaseConfig: params.firebaseConfig,
    });

    if (!existing && remote.profile) {
      existing = {
        ...createEmptyQuizProfile(params.uid, remote.userXp || 0),
        ...remote.profile,
        uid: params.uid,
      };
    }

    const base = existing || createEmptyQuizProfile(params.uid, remote.userXp || 0);
    // Sync XP upward cleanly if user earned non-quiz XP (library/community) in Firestore
    if (typeof remote.userXp === 'number' && remote.userXp > base.xp) {
      base.xp = remote.userXp;
    }
    const lvl = computeLevelFromXp(base.xp, cfg.levelThresholds);
    base.level = lvl.level;
    base.rankTitle = lvl.rankTitle;
    store.profilesByUid[params.uid] = base;
    persistQuizState();
    return base;
  }

  if (!existing) {
    existing = createEmptyQuizProfile(params.uid, 0);
    store.profilesByUid[params.uid] = existing;
    persistQuizState();
  } else {
    const lvl = computeLevelFromXp(existing.xp, cfg.levelThresholds);
    existing.level = lvl.level;
    existing.rankTitle = lvl.rankTitle;
  }

  return existing;
}

function getWeakCategoriesForProfile(
  profile: UserQuizProfile,
  enabledCategories: QuizCategory[]
): { weakest: QuizCategory[]; strongest: QuizCategory[] } {
  const scored = enabledCategories.map((cat) => {
    const stats = profile.categoryPerformance[cat];
    const answered = stats?.answered || 0;
    const accuracy = answered > 0 ? (stats!.correct / answered) * 100 : 50;
    return { cat, answered, accuracy };
  });

  const weakest = [...scored]
    .filter((s) => s.answered === 0 || s.accuracy < 68)
    .sort((a, b) => a.accuracy - b.accuracy || a.answered - b.answered)
    .map((s) => s.cat);

  const strongest = [...scored]
    .filter((s) => s.answered >= 2 && s.accuracy >= 70)
    .sort((a, b) => b.accuracy - a.accuracy || b.answered - a.answered)
    .map((s) => s.cat);

  return { weakest, strongest };
}

async function selectAdaptiveQuestionForSession(
  session: ActiveQuizSession,
  profile: UserQuizProfile
): Promise<QuizQuestionInternal> {
  const store = ensureStoreLoaded();
  const cfg = getQuizConfig();

  const targetTier: QuizDifficultyLevel =
    session.mode === 'CHALLENGE' && session.targetDifficulty
      ? session.targetDifficulty
      : (Math.min(10, Math.max(1, Math.round(profile.adaptiveDifficulty))) as QuizDifficultyLevel);

  const unlockedFormats = new Set(getDifficultyMeta(targetTier).unlockedFormats);
  const recentSet = new Set(profile.recentQuestionIds.slice(-45));
  const fullAnsweredSet = new Set(profile.answeredQuestionIds);
  const inSessionSet = new Set(session.presentedQuestionIds);
  const { weakest } = getWeakCategoriesForProfile(profile, cfg.enabledCategories);
  const weakSet = new Set(weakest.slice(0, 3));
  const lastFormat = session.presentedFormats[session.presentedFormats.length - 1];
  const recentFranchises = new Set(session.presentedFranchises.slice(-4));

  const getVerifiedPool = (ignoreRecent: boolean) =>
    store.questions.filter((q) => {
      if (!q.active || q.verificationStatus !== 'VERIFIED') return false;
      if (inSessionSet.has(q.id)) return false;
      if (!cfg.enabledCategories.includes(q.category)) return false;
      if (session.focusCategory && q.category !== session.focusCategory) return false;
      if (!ignoreRecent && recentSet.has(q.id)) return false;
      return true;
    });

  let candidates = getVerifiedPool(false);

  // If unseen/non-recent candidates near target difficulty are scarce, expand dynamically via verified catalogue synthesis!
  const nearTargetCount = candidates.filter((q) => Math.abs(q.difficulty - targetTier) <= 2).length;
  if (nearTargetCount < 3) {
    try {
      const synth = await synthesizeDynamicQuestionsFromCatalogue({
        existingQuestions: store.questions,
        targetDifficulty: targetTier,
        targetCategory: session.focusCategory || undefined,
        maxNewQuestions: 10,
      });
      if (synth.length > 0) {
        store.questions.push(...synth);
        persistQuizState();
        candidates = getVerifiedPool(false);
      }
    } catch {
      // Continue safely with existing pool
    }
  }

  // Fallback ONLY if a focused category exhausted every non-recent question in the whole bank
  if (candidates.length === 0) {
    candidates = getVerifiedPool(true);
  }
  if (candidates.length === 0) {
    candidates = store.questions.filter(
      (q) => q.active && q.verificationStatus === 'VERIFIED' && !inSessionSet.has(q.id)
    );
  }
  if (candidates.length === 0) {
    candidates = store.questions.filter((q) => q.active && q.verificationStatus === 'VERIFIED');
  }

  // Daily Quiz uses deterministic daily seed bias on first pick so users get a curated Daily mix
  const isDaily = session.mode === 'DAILY';
  const daySeed = Number(new Date().toISOString().slice(0, 10).replace(/-/g, '')) || 1;
  const pickIndexForSession = session.presentedQuestionIds.length;

  // Score every candidate question across adaptive dimensions + diversity + novelty
  const scored = candidates.map((q) => {
    const diffDelta = Math.abs(q.difficulty - targetTier);
    let score = 100 - diffDelta * 26;

    // Prefer unseen questions globally
    if (!fullAnsweredSet.has(q.id)) score += 35;

    // Reinforce weak category ~40% of the time in adaptive mode
    if (!session.focusCategory && weakSet.has(q.category)) {
      score += 18;
    }

    // Penalize repeating the same franchise back-to-back or within recent picks
    if (recentFranchises.has(q.franchise)) {
      score -= 42;
    }

    // Format diversity + unlock progression reward
    if (unlockedFormats.has(q.format)) {
      score += 14;
    } else if (q.difficulty > targetTier) {
      score -= 10;
    }
    if (lastFormat && q.format === lastFormat) {
      score -= 16;
    }
    if (targetTier >= 7 && (q.format === 'MULTI_STEP_REASONING' || q.format === 'ADVANCED_SCENARIO')) {
      score += 14;
    }

    // Random jitter (or seeded jitter in Daily mode) for true variety across sessions
    const jitter = isDaily
      ? (((daySeed * (pickIndexForSession + 3) + q.id.charCodeAt(0) * 17) % 23) - 8)
      : Math.random() * 24;
    score += jitter;

    return { q, score };
  });

  scored.sort((a, b) => b.score - a.score);
  // Pick randomly among top 3 close matches so even identical adaptive profiles experience variety
  const topPool = scored.slice(0, Math.min(3, scored.length));
  const chosen = isDaily
    ? topPool[0].q
    : topPool[Math.floor(Math.random() * topPool.length)].q;

  chosen.timesPresented = (chosen.timesPresented || 0) + 1;
  return chosen;
}

function buildClientQuestionPresentation(
  q: QuizQuestionInternal,
  config: QuizConfig
): { clientQuestion: QuizQuestionClient; shuffledOptions: string[] } {
  const diffMeta = getDifficultyMeta(q.difficulty);
  const shuffledOptions = q.format === 'TRUE_FALSE' ? ['True', 'False'] : shuffleArray(q.options);
  const xpValue = config.xpByDifficulty[q.difficulty] || diffMeta.defaultXp;
  const timerSeconds = config.timerEnabled
    ? Math.max(12, diffMeta.timerSeconds || config.defaultTimerSeconds)
    : 0;

  return {
    shuffledOptions,
    clientQuestion: {
      id: q.id,
      prompt: q.prompt,
      format: q.format,
      formatLabel: QUESTION_FORMAT_LABELS[q.format] || q.format,
      category: q.category,
      categoryLabel: getCategoryLabel(q.category),
      franchise: q.franchise,
      difficulty: q.difficulty,
      difficultyTitle: diffMeta.title,
      options: shuffledOptions,
      xpValue,
      timerSeconds,
    },
  };
}

export async function startQuizSession(params: {
  uid: string;
  mode?: 'ADAPTIVE' | 'DAILY' | 'CATEGORY' | 'CHALLENGE';
  focusCategory?: QuizCategory | null;
  targetDifficulty?: QuizDifficultyLevel | null;
  questionCount?: number;
  idToken?: string;
  firebaseConfig?: { projectId: string; firestoreDatabaseId: string; apiKey?: string };
}): Promise<{
  sessionId: string;
  mode: ActiveQuizSession['mode'];
  totalQuestions: number;
  questionIndex: number;
  question: QuizQuestionClient;
  profile: UserQuizProfile;
  levelProgress: ReturnType<typeof computeLevelFromXp>;
  config: QuizConfig;
}> {
  const store = ensureStoreLoaded();
  if (params.firebaseConfig) {
    await syncQuizConfigFromFirestore(params.firebaseConfig).catch(() => {});
  }
  const cfg = getQuizConfig();
  const profile = await getOrLoadUserQuizProfile({
    uid: params.uid,
    idToken: params.idToken,
    firebaseConfig: params.firebaseConfig,
  });

  const mode = params.mode || 'ADAPTIVE';
  const totalQuestions = Math.min(
    12,
    Math.max(4, params.questionCount || cfg.questionsPerSession || 8)
  );
  const focusCategory =
    mode === 'CATEGORY' && params.focusCategory && cfg.enabledCategories.includes(params.focusCategory)
      ? params.focusCategory
      : null;
  const targetDifficulty =
    mode === 'CHALLENGE' && params.targetDifficulty
      ? (Math.min(10, Math.max(1, Math.round(params.targetDifficulty))) as QuizDifficultyLevel)
      : null;

  if (mode === 'CHALLENGE' && targetDifficulty) {
    profile.adaptiveDifficulty = targetDifficulty;
    profile.currentDifficultyTier = targetDifficulty;
  }

  const startingDifficulty = (
    targetDifficulty || Math.min(10, Math.max(1, Math.round(profile.adaptiveDifficulty)))
  ) as QuizDifficultyLevel;

  const session: ActiveQuizSession = {
    sessionId: `qs-${crypto.randomUUID()}`,
    uid: params.uid,
    mode,
    focusCategory,
    targetDifficulty,
    totalQuestions,
    startedAt: new Date().toISOString(),
    startingDifficulty,
    peakDifficulty: startingDifficulty,
    presentedQuestionIds: [],
    presentedFranchises: [],
    presentedFormats: [],
    questionOptionsByIndex: {},
    answersByIndex: {},
    maxSessionStreak: 0,
    currentSessionStreak: 0,
    sessionXpEarned: 0,
    completed: false,
  };

  const firstQ = await selectAdaptiveQuestionForSession(session, profile);
  const { clientQuestion, shuffledOptions } = buildClientQuestionPresentation(firstQ, cfg);

  session.presentedQuestionIds.push(firstQ.id);
  session.presentedFranchises.push(firstQ.franchise);
  session.presentedFormats.push(firstQ.format);
  session.questionOptionsByIndex[0] = {
    questionId: firstQ.id,
    shuffledOptions,
    xpValue: clientQuestion.xpValue,
    timerSeconds: clientQuestion.timerSeconds,
  };

  store.sessionsById[session.sessionId] = session;
  persistQuizState();

  return {
    sessionId: session.sessionId,
    mode: session.mode,
    totalQuestions: session.totalQuestions,
    questionIndex: 0,
    question: clientQuestion,
    profile,
    levelProgress: computeLevelFromXp(profile.xp, cfg.levelThresholds),
    config: cfg,
  };
}

function evaluateUnlockedAchievements(
  profile: UserQuizProfile,
  latestSummary?: {
    totalQuestions: number;
    incorrectCount: number;
    mode: ActiveQuizSession['mode'];
  }
): { newlyUnlocked: string[]; achievementBonusXp: number } {
  const newlyUnlocked: string[] = [];
  let bonusXp = 0;
  const owned = new Set(profile.achievements);

  const unlock = (id: string) => {
    if (owned.has(id)) return;
    const def = QUIZ_ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    owned.add(id);
    profile.achievements.push(id);
    newlyUnlocked.push(id);
    bonusXp += def.bonusXp;
  };

  if (profile.quizzesCompleted >= 1) unlock('first_steps');
  if (profile.longestStreak >= 5 || profile.currentStreak >= 5) unlock('quick_thinker');
  if (profile.longestStreak >= 10 || profile.currentStreak >= 10) unlock('crimson_chain');

  const distinctCorrectCategories = Object.values(profile.categoryPerformance).filter(
    (s) => s && s.correct > 0
  ).length;
  if (distinctCorrectCategories >= 6) unlock('anime_enthusiast');

  const masteredAny = Object.values(profile.categoryPerformance).some(
    (s) => s && s.answered >= 8 && (s.correct / s.answered) * 100 >= 85
  );
  if (masteredAny) unlock('category_master');

  if (profile.level >= 5) unlock('knowledge_seeker');
  if (profile.level >= 8) unlock('anime_master');
  if (profile.level >= 10) unlock('anivora_legend');

  if (latestSummary && latestSummary.totalQuestions >= 5 && latestSummary.incorrectCount === 0) {
    unlock('perfect_run');
  }
  if (latestSummary && latestSummary.mode === 'DAILY') {
    unlock('daily_challenger');
  }

  return { newlyUnlocked, achievementBonusXp: bonusXp };
}

function buildFinalizedSummary(
  session: ActiveQuizSession,
  newlyUnlockedAchievements: string[],
  bonusXpTotal: number
): QuizAttemptSummary {
  const answers = Object.values(session.answersByIndex).sort(
    (a, b) => a.questionIndex - b.questionIndex
  );
  const correctCount = answers.filter((a) => a.isCorrect).length;
  const incorrectCount = Math.max(0, answers.length - correctCount);
  const accuracyPct = answers.length > 0 ? Math.round((correctCount / answers.length) * 100) : 0;
  const endingDiff = answers.length > 0 ? answers[answers.length - 1].difficulty : session.startingDifficulty;

  const reviewItems: QuizAttemptReviewItem[] = answers.map((a) => {
    const q = ensureStoreLoaded().questions.find((item) => item.id === a.questionId);
    return {
      questionId: a.questionId,
      prompt: q?.prompt || 'Question',
      franchise: a.franchise,
      category: a.category,
      format: a.format,
      difficulty: a.difficulty,
      selectedOption: a.selectedOption,
      correctOption: a.correctOption,
      isCorrect: a.isCorrect,
      xpAwarded: a.xpAwarded,
      explanation: a.explanation,
      timedOut: a.timedOut,
    };
  });

  return {
    attemptId: session.sessionId,
    mode: session.mode,
    focusCategory: session.focusCategory,
    startedAt: session.startedAt,
    completedAt: new Date().toISOString(),
    totalQuestions: answers.length,
    correctCount,
    incorrectCount,
    accuracyPct,
    xpEarned: session.sessionXpEarned + bonusXpTotal,
    startingDifficulty: session.startingDifficulty,
    endingDifficulty: endingDiff,
    peakDifficulty: session.peakDifficulty,
    maxSessionStreak: session.maxSessionStreak,
    newlyUnlockedAchievements,
    reviewItems,
  };
}

export async function submitQuizAnswer(params: {
  uid: string;
  sessionId: string;
  questionIndex: number;
  selectedOption: string | null;
  timedOut?: boolean;
  idToken?: string;
  firebaseConfig?: { projectId: string; firestoreDatabaseId: string; apiKey?: string };
}): Promise<{
  ok: true;
  duplicateBlocked: boolean;
  isCorrect: boolean;
  correctOption: string;
  explanation: string;
  xpAwarded: number;
  streakBonusXp: number;
  adaptationDelta: 'UP' | 'STEADY' | 'DOWN';
  previousDifficultyTier: QuizDifficultyLevel;
  nextDifficultyTier: QuizDifficultyLevel;
  finished: boolean;
  nextQuestionIndex?: number;
  nextQuestion?: QuizQuestionClient;
  summary?: QuizAttemptSummary;
  bonusBreakdown?: {
    perfectRunBonusXp: number;
    dailyBonusXp: number;
    achievementBonusXp: number;
  };
  leveledUp: boolean;
  previousLevel: number;
  profile: UserQuizProfile;
  levelProgress: ReturnType<typeof computeLevelFromXp>;
  categoryInsights: {
    strongest: { category: QuizCategory; label: string; accuracyPct: number; answered: number }[];
    needsWork: { category: QuizCategory; label: string; accuracyPct: number; answered: number }[];
  };
}> {
  const store = ensureStoreLoaded();
  const cfg = getQuizConfig();
  const session = store.sessionsById[params.sessionId];
  if (!session) {
    throw new Error('Quiz session not found or has expired.');
  }
  if (session.uid !== params.uid) {
    throw new Error('Forbidden: Quiz session belongs to another user.');
  }

  const profile = await getOrLoadUserQuizProfile({
    uid: params.uid,
    idToken: params.idToken,
    firebaseConfig: params.firebaseConfig,
  });

  const previousLevel = profile.level;
  const previousDifficultyTier = profile.currentDifficultyTier;

  // Idempotency guard: prevent duplicate XP on repeated submissions of same questionIndex or finished session
  const alreadyRecorded = session.answersByIndex[params.questionIndex];
  if (alreadyRecorded) {
    const nextIdx = params.questionIndex + 1;
    let nextQuestion: QuizQuestionClient | undefined;
    if (!session.completed && session.questionOptionsByIndex[nextIdx]) {
      const nq = store.questions.find(
        (q) => q.id === session.questionOptionsByIndex[nextIdx].questionId
      );
      if (nq) {
        nextQuestion = {
          id: nq.id,
          prompt: nq.prompt,
          format: nq.format,
          formatLabel: QUESTION_FORMAT_LABELS[nq.format] || nq.format,
          category: nq.category,
          categoryLabel: getCategoryLabel(nq.category),
          franchise: nq.franchise,
          difficulty: nq.difficulty,
          difficultyTitle: getDifficultyMeta(nq.difficulty).title,
          options: session.questionOptionsByIndex[nextIdx].shuffledOptions,
          xpValue: session.questionOptionsByIndex[nextIdx].xpValue,
          timerSeconds: session.questionOptionsByIndex[nextIdx].timerSeconds,
        };
      }
    }

    return {
      ok: true,
      duplicateBlocked: true,
      isCorrect: alreadyRecorded.isCorrect,
      correctOption: alreadyRecorded.correctOption,
      explanation: alreadyRecorded.explanation,
      xpAwarded: 0,
      streakBonusXp: 0,
      adaptationDelta: 'STEADY',
      previousDifficultyTier,
      nextDifficultyTier: profile.currentDifficultyTier,
      finished: session.completed,
      nextQuestionIndex: session.completed ? undefined : nextIdx,
      nextQuestion,
      summary: session.completedSummary,
      leveledUp: false,
      previousLevel,
      profile,
      levelProgress: computeLevelFromXp(profile.xp, cfg.levelThresholds),
      categoryInsights: buildCategoryInsights(profile, cfg.enabledCategories),
    };
  }

  const presented = session.questionOptionsByIndex[params.questionIndex];
  if (!presented) {
    throw new Error('Invalid question index for active session.');
  }

  const q = store.questions.find((item) => item.id === presented.questionId);
  if (!q) {
    throw new Error('Question record not found.');
  }

  const timedOut = Boolean(params.timedOut);
  const selectedClean =
    !timedOut && typeof params.selectedOption === 'string' ? params.selectedOption.trim() : null;
  const isCorrect =
    !timedOut &&
    selectedClean !== null &&
    selectedClean.toLowerCase() === q.correctAnswer.trim().toLowerCase();

  let baseXp = 0;
  let streakBonusXp = 0;

  if (isCorrect) {
    q.timesCorrect = (q.timesCorrect || 0) + 1;
    profile.totalCorrect += 1;
    profile.currentStreak += 1;
    profile.consecutiveCorrect += 1;
    profile.consecutiveIncorrect = 0;
    if (profile.currentStreak > profile.longestStreak) {
      profile.longestStreak = profile.currentStreak;
    }
    session.currentSessionStreak += 1;
    if (session.currentSessionStreak > session.maxSessionStreak) {
      session.maxSessionStreak = session.currentSessionStreak;
    }

    baseXp = presented.xpValue;
    if (profile.currentStreak >= 2 && cfg.streakBonusPerStep > 0) {
      streakBonusXp = Math.min(
        cfg.streakBonusCap,
        (profile.currentStreak - 1) * cfg.streakBonusPerStep
      );
    }

    // Intelligent Adaptive Difficulty Increase
    const prevAdapt = profile.adaptiveDifficulty;
    let climb = 0.35;
    if (profile.consecutiveCorrect >= 5) climb = 0.85;
    else if (profile.consecutiveCorrect >= 3) climb = 0.65;
    else if (q.difficulty >= Math.round(prevAdapt)) climb = 0.45;

    // Cross-category breadth bonus accelerates difficulty progression smoothly
    const strongCatsCount = Object.values(profile.categoryPerformance).filter(
      (s) => s && s.answered >= 3 && s.correct / s.answered >= 0.75
    ).length;
    if (strongCatsCount >= 4 && profile.consecutiveCorrect >= 2) {
      climb += 0.15;
    }
    profile.adaptiveDifficulty = Math.min(10, Number((prevAdapt + climb).toFixed(2)));
  } else {
    profile.currentStreak = 0;
    profile.consecutiveCorrect = 0;
    profile.consecutiveIncorrect += 1;
    session.currentSessionStreak = 0;

    // Gentle, fair adaptive fallback — never sends an experienced player back to beginner on 1 miss
    const prevAdapt = profile.adaptiveDifficulty;
    const minAnchor = Math.max(1, prevAdapt >= 5 ? Math.floor(prevAdapt * 0.55) : 1);
    const stepDown = profile.consecutiveIncorrect >= 3 ? 0.7 : profile.consecutiveIncorrect === 2 ? 0.45 : 0.2;
    profile.adaptiveDifficulty = Math.max(
      minAnchor,
      Number((prevAdapt - stepDown).toFixed(2))
    );
  }

  const newTier = Math.min(
    10,
    Math.max(1, Math.round(profile.adaptiveDifficulty))
  ) as QuizDifficultyLevel;
  profile.currentDifficultyTier = newTier;
  if (newTier > session.peakDifficulty) {
    session.peakDifficulty = newTier;
  }

  const adaptationDelta: 'UP' | 'STEADY' | 'DOWN' =
    newTier > previousDifficultyTier
      ? 'UP'
      : newTier < previousDifficultyTier
      ? 'DOWN'
      : 'STEADY';

  const questionXpTotal = baseXp + streakBonusXp;
  profile.xp += questionXpTotal;
  session.sessionXpEarned += questionXpTotal;

  profile.totalAnswered += 1;
  profile.accuracyPct =
    profile.totalAnswered > 0 ? Math.round((profile.totalCorrect / profile.totalAnswered) * 100) : 0;

  // Record history & rolling non-repeat window
  if (!profile.answeredQuestionIds.includes(q.id)) {
    profile.answeredQuestionIds.push(q.id);
    if (profile.answeredQuestionIds.length > 500) {
      profile.answeredQuestionIds = profile.answeredQuestionIds.slice(-500);
    }
  }
  profile.recentQuestionIds = [...profile.recentQuestionIds.filter((id) => id !== q.id), q.id].slice(-48);

  const catStats = profile.categoryPerformance[q.category] || {
    answered: 0,
    correct: 0,
    xpEarned: 0,
  };
  catStats.answered += 1;
  if (isCorrect) catStats.correct += 1;
  catStats.xpEarned += questionXpTotal;
  catStats.lastAnsweredAt = new Date().toISOString();
  profile.categoryPerformance[q.category] = catStats;

  const answerRecord: QuizAnswerRecord = {
    questionIndex: params.questionIndex,
    questionId: q.id,
    selectedOption: selectedClean,
    correctOption: q.correctAnswer,
    isCorrect,
    xpAwarded: questionXpTotal,
    streakBonusXp,
    difficulty: q.difficulty,
    category: q.category,
    format: q.format,
    franchise: q.franchise,
    explanation: q.explanation,
    timedOut,
    answeredAt: new Date().toISOString(),
  };
  session.answersByIndex[params.questionIndex] = answerRecord;

  const nextIdx = params.questionIndex + 1;
  const isFinalQuestion = nextIdx >= session.totalQuestions;

  let nextQuestion: QuizQuestionClient | undefined;
  let summary: QuizAttemptSummary | undefined;
  let bonusBreakdown:
    | { perfectRunBonusXp: number; dailyBonusXp: number; achievementBonusXp: number }
    | undefined;
  let newlyUnlockedAchievements: string[] = [];

  if (!isFinalQuestion) {
    const nq = await selectAdaptiveQuestionForSession(session, profile);
    const presentation = buildClientQuestionPresentation(nq, cfg);
    nextQuestion = presentation.clientQuestion;
    session.presentedQuestionIds.push(nq.id);
    session.presentedFranchises.push(nq.franchise);
    session.presentedFormats.push(nq.format);
    session.questionOptionsByIndex[nextIdx] = {
      questionId: nq.id,
      shuffledOptions: presentation.shuffledOptions,
      xpValue: nextQuestion.xpValue,
      timerSeconds: nextQuestion.timerSeconds,
    };

    const lvl = computeLevelFromXp(profile.xp, cfg.levelThresholds);
    profile.level = lvl.level;
    profile.rankTitle = lvl.rankTitle;
    profile.updatedAt = new Date().toISOString();
    persistQuizState();
  } else {
    // Finalize session atomically inside submitQuizAnswer
    session.completed = true;
    profile.quizzesCompleted += 1;

    const answers = Object.values(session.answersByIndex);
    const incorrectCount = answers.filter((a) => !a.isCorrect).length;
    const accuracyPct =
      answers.length > 0 ? Math.round(((answers.length - incorrectCount) / answers.length) * 100) : 0;

    let perfectRunBonusXp = 0;
    let dailyBonusXp = 0;

    if (answers.length >= 5 && incorrectCount === 0 && cfg.perfectQuizBonusXp > 0) {
      perfectRunBonusXp = cfg.perfectQuizBonusXp;
    }

    const todayKey = new Date().toISOString().slice(0, 10);
    if (session.mode === 'DAILY' && profile.dailyLastCompletedDate !== todayKey) {
      dailyBonusXp = cfg.dailyQuizBonusXp;
      profile.dailyLastCompletedDate = todayKey;
    }

    profile.xp += perfectRunBonusXp + dailyBonusXp;
    const lvlPreAch = computeLevelFromXp(profile.xp, cfg.levelThresholds);
    profile.level = lvlPreAch.level;
    profile.rankTitle = lvlPreAch.rankTitle;

    const achResult = evaluateUnlockedAchievements(profile, {
      totalQuestions: answers.length,
      incorrectCount,
      mode: session.mode,
    });
    newlyUnlockedAchievements = achResult.newlyUnlocked;
    profile.xp += achResult.achievementBonusXp;

    // Recompute level in case achievement bonus triggered another level threshold
    const lvlPost = computeLevelFromXp(profile.xp, cfg.levelThresholds);
    profile.level = lvlPost.level;
    profile.rankTitle = lvlPost.rankTitle;

    // Personal records
    if (accuracyPct > profile.records.bestAccuracyPct) {
      profile.records.bestAccuracyPct = accuracyPct;
    }
    if (profile.longestStreak > profile.records.longestStreak) {
      profile.records.longestStreak = profile.longestStreak;
    }
    const totalBonus = perfectRunBonusXp + dailyBonusXp + achResult.achievementBonusXp;
    const totalSessionXp = session.sessionXpEarned + totalBonus;
    if (totalSessionXp > profile.records.highestSessionXp) {
      profile.records.highestSessionXp = totalSessionXp;
    }
    const maxCleared = answers
      .filter((a) => a.isCorrect)
      .reduce<QuizDifficultyLevel>((acc, a) => (a.difficulty > acc ? a.difficulty : acc), 1);
    if (maxCleared > profile.records.highestDifficultyCleared) {
      profile.records.highestDifficultyCleared = maxCleared;
    }

    bonusBreakdown = {
      perfectRunBonusXp,
      dailyBonusXp,
      achievementBonusXp: achResult.achievementBonusXp,
    };

    summary = buildFinalizedSummary(session, newlyUnlockedAchievements, totalBonus);
    session.completedSummary = summary;

    profile.recentAttempts = [summary, ...profile.recentAttempts].slice(0, 20);
    profile.updatedAt = new Date().toISOString();
    persistQuizState();

    await syncUserQuizProgressToFirestore({
      profile,
      latestAttempt: summary,
      awardedQuizXp: summary.xpEarned,
      incrementQuizCount: true,
      leveledUp: profile.level > previousLevel,
      newlyUnlockedAchievements,
      idToken: params.idToken,
      firebaseConfig: params.firebaseConfig,
    });
  }

  const finalLevelProgress = computeLevelFromXp(profile.xp, cfg.levelThresholds);
  return {
    ok: true,
    duplicateBlocked: false,
    isCorrect,
    correctOption: q.correctAnswer,
    explanation: q.explanation,
    xpAwarded: isFinalQuestion ? summary!.xpEarned - (session.sessionXpEarned - questionXpTotal) : questionXpTotal,
    streakBonusXp,
    adaptationDelta,
    previousDifficultyTier,
    nextDifficultyTier: profile.currentDifficultyTier,
    finished: isFinalQuestion,
    nextQuestionIndex: isFinalQuestion ? undefined : nextIdx,
    nextQuestion,
    summary,
    bonusBreakdown,
    leveledUp: profile.level > previousLevel,
    previousLevel,
    profile,
    levelProgress: finalLevelProgress,
    categoryInsights: buildCategoryInsights(profile, cfg.enabledCategories),
  };
}

export function buildCategoryInsights(
  profile: UserQuizProfile,
  enabledCategories: QuizCategory[]
): {
  strongest: { category: QuizCategory; label: string; accuracyPct: number; answered: number }[];
  needsWork: { category: QuizCategory; label: string; accuracyPct: number; answered: number }[];
} {
  const entries = enabledCategories.map((cat) => {
    const s = profile.categoryPerformance[cat];
    const answered = s?.answered || 0;
    const accuracyPct = answered > 0 ? Math.round((s!.correct / answered) * 100) : 0;
    return {
      category: cat,
      label: getCategoryLabel(cat),
      accuracyPct,
      answered,
    };
  });

  const answeredEntries = entries.filter((e) => e.answered > 0);
  const strongest = [...answeredEntries]
    .sort((a, b) => b.accuracyPct - a.accuracyPct || b.answered - a.answered)
    .slice(0, 3);
  const needsWork = [...entries]
    .filter((e) => e.answered === 0 || e.accuracyPct < 75)
    .sort((a, b) => {
      if (a.answered > 0 && b.answered === 0) return -1;
      if (a.answered === 0 && b.answered > 0) return 1;
      return a.accuracyPct - b.accuracyPct;
    })
    .slice(0, 3);

  return { strongest, needsWork };
}

export function disputeQuizQuestion(params: {
  questionId: string;
  reason: string;
  uid: string;
}): { ok: boolean; disputedCount: number } {
  const store = ensureStoreLoaded();
  const q = store.questions.find((item) => item.id === params.questionId);
  if (!q) throw new Error('Question not found.');
  q.disputedCount = (q.disputedCount || 0) + 1;
  const note = `[${params.uid.slice(0, 8)}] ${params.reason.trim().slice(0, 200)}`;
  q.disputeReasons = [note, ...(q.disputeReasons || [])].slice(0, 10);
  q.updatedAt = new Date().toISOString();
  persistQuizState();
  return { ok: true, disputedCount: q.disputedCount };
}

// ================= ADMIN MANAGEMENT APIs =================

export function getAdminQuizSnapshot() {
  const store = ensureStoreLoaded();
  const cfg = getQuizConfig();
  const questions = store.questions;
  const profiles = Object.values(store.profilesByUid);

  const verifiedCount = questions.filter((q) => q.verificationStatus === 'VERIFIED' && q.active).length;
  const pendingReviewCount = questions.filter((q) => q.verificationStatus === 'PENDING_REVIEW').length;
  const rejectedCount = questions.filter((q) => q.verificationStatus === 'REJECTED').length;
  const disputedCount = questions.filter((q) => (q.disputedCount || 0) > 0).length;

  const totalAttemptsRecorded = profiles.reduce((acc, p) => acc + p.quizzesCompleted, 0);
  const totalQuestionsAnswered = profiles.reduce((acc, p) => acc + p.totalAnswered, 0);
  const totalCorrect = profiles.reduce((acc, p) => acc + p.totalCorrect, 0);
  const avgAccuracyPct =
    totalQuestionsAnswered > 0 ? Math.round((totalCorrect / totalQuestionsAnswered) * 100) : 0;

  const categoryDistribution = QUIZ_CATEGORIES.map((c) => {
    const bankCount = questions.filter((q) => q.category === c.id && q.verificationStatus === 'VERIFIED').length;
    let userAnswers = 0;
    let userCorrect = 0;
    for (const p of profiles) {
      const s = p.categoryPerformance[c.id];
      if (s) {
        userAnswers += s.answered;
        userCorrect += s.correct;
      }
    }
    return {
      category: c.id,
      label: c.label,
      enabled: cfg.enabledCategories.includes(c.id),
      bankCount,
      userAnswers,
      accuracyPct: userAnswers > 0 ? Math.round((userCorrect / userAnswers) * 100) : 0,
    };
  });

  const repetitionStats = questions
    .filter((q) => q.timesPresented > 0)
    .sort((a, b) => b.timesPresented - a.timesPresented)
    .slice(0, 12)
    .map((q) => ({
      id: q.id,
      franchise: q.franchise,
      prompt: q.prompt.slice(0, 90),
      difficulty: q.difficulty,
      timesPresented: q.timesPresented,
      correctRatePct: q.timesPresented > 0 ? Math.round((q.timesCorrect / q.timesPresented) * 100) : 0,
      disputedCount: q.disputedCount || 0,
    }));

  return {
    config: cfg,
    stats: {
      totalBankQuestions: questions.length,
      verifiedActiveQuestions: verifiedCount,
      pendingReviewQuestions: pendingReviewCount,
      rejectedQuestions: rejectedCount,
      disputedQuestions: disputedCount,
      totalPlayersTracked: profiles.length,
      totalAttemptsRecorded,
      totalQuestionsAnswered,
      avgAccuracyPct,
    },
    categoryDistribution,
    repetitionStats,
    questions,
  };
}

export function adminUpsertQuestion(input: {
  id?: string;
  prompt: string;
  format: QuizQuestionFormat;
  category: QuizCategory;
  franchise: string;
  difficulty: QuizDifficultyLevel;
  options: string[];
  correctAnswer: string;
  explanation: string;
  verificationStatus?: QuestionVerificationStatus;
  active?: boolean;
}): QuizQuestionInternal {
  const store = ensureStoreLoaded();
  const prompt = input.prompt.trim();
  const correctAnswer = input.correctAnswer.trim();
  const franchise = input.franchise.trim() || 'Anime';
  const explanation = input.explanation.trim();
  const cleanOptions = Array.from(new Set(input.options.map((o) => o.trim()).filter(Boolean)));
  if (!cleanOptions.some((o) => o.toLowerCase() === correctAnswer.toLowerCase())) {
    cleanOptions.unshift(correctAnswer);
  }

  const requiredCount = input.format === 'TRUE_FALSE' ? 2 : 4;
  if (cleanOptions.length < requiredCount) {
    throw new Error(`This format requires at least ${requiredCount} distinct answer options.`);
  }

  const fp = buildQuestionFingerprint(prompt, correctAnswer);
  const nowIso = new Date().toISOString();

  if (input.id) {
    const idx = store.questions.findIndex((q) => q.id === input.id);
    if (idx < 0) throw new Error('Question ID not found.');
    const existing = store.questions[idx];
    const updated: QuizQuestionInternal = {
      ...existing,
      prompt,
      format: input.format,
      category: input.category,
      franchise,
      difficulty: input.difficulty,
      options: cleanOptions.slice(0, requiredCount),
      correctAnswer,
      explanation,
      verificationStatus: input.verificationStatus || existing.verificationStatus,
      active: input.active !== undefined ? input.active : existing.active,
      disputedCount: input.verificationStatus === 'VERIFIED' ? 0 : existing.disputedCount,
      fingerprint: fp,
      updatedAt: nowIso,
    };
    store.questions[idx] = updated;
    persistQuizState();
    return updated;
  }

  const duplicate = store.questions.some(
    (q) => q.fingerprint === fp || computeTokenSimilarity(prompt, q.prompt) >= 0.72
  );
  if (duplicate) {
    throw new Error('A very similar or duplicate question already exists in the question bank.');
  }

  const created: QuizQuestionInternal = {
    id: `adm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    prompt,
    format: input.format,
    category: input.category,
    franchise,
    difficulty: input.difficulty,
    options: cleanOptions.slice(0, requiredCount),
    correctAnswer,
    explanation,
    verificationStatus: input.verificationStatus || 'VERIFIED',
    sourceType: 'ADMIN',
    verificationNotes: 'Added and verified by ANIVORA administrator.',
    active: input.active !== undefined ? input.active : true,
    timesPresented: 0,
    timesCorrect: 0,
    disputedCount: 0,
    disputeReasons: [],
    fingerprint: fp,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  store.questions.unshift(created);
  persistQuizState();
  return created;
}

export function adminReviewQuestion(params: {
  questionId: string;
  decision: 'APPROVE' | 'REJECT' | 'RESOLVE_DISPUTE';
  difficulty?: QuizDifficultyLevel;
  notes?: string;
}): QuizQuestionInternal {
  const store = ensureStoreLoaded();
  const q = store.questions.find((item) => item.id === params.questionId);
  if (!q) throw new Error('Question not found.');

  if (params.decision === 'APPROVE') {
    q.verificationStatus = 'VERIFIED';
    q.active = true;
    q.disputedCount = 0;
  } else if (params.decision === 'REJECT') {
    q.verificationStatus = 'REJECTED';
    q.active = false;
  } else {
    q.disputedCount = 0;
    q.disputeReasons = [];
  }

  if (params.difficulty) {
    q.difficulty = Math.min(10, Math.max(1, Math.round(params.difficulty))) as QuizDifficultyLevel;
  }
  if (params.notes) {
    q.verificationNotes = params.notes.slice(0, 240);
  }
  q.updatedAt = new Date().toISOString();
  persistQuizState();
  return q;
}

export async function adminGenerateAiQuizBatch(params: {
  topicOrFranchise?: string;
  category: QuizCategory;
  difficulty: QuizDifficultyLevel;
  format: QuizQuestionFormat;
  count?: number;
}): Promise<AiGeneratedBatchResult> {
  const store = ensureStoreLoaded();
  const res = await generateAndVerifyAiQuestions({
    ...params,
    existingQuestions: store.questions,
  });
  if (res.generated.length > 0) {
    store.questions.unshift(...res.generated);
    persistQuizState();
  }
  return res;
}
