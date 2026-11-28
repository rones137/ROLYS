export type QuizDifficultyLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type QuizCategory =
  | 'CHARACTERS'
  | 'STORYLINES'
  | 'UNIVERSES'
  | 'ABILITIES'
  | 'BATTLES'
  | 'CREATORS_STUDIOS'
  | 'HISTORY'
  | 'TERMINOLOGY'
  | 'RELATIONSHIPS'
  | 'TRIVIA'
  | 'SERIES_DETAILS';

export type QuizQuestionFormat =
  | 'MULTIPLE_CHOICE'
  | 'TRUE_FALSE'
  | 'CHARACTER_ID'
  | 'GUESS_ANIME'
  | 'CHARACTER_ABILITY'
  | 'STORYLINE_COMPLETE'
  | 'MATCH_CHARACTER_ANIME'
  | 'UNIVERSE_KNOWLEDGE'
  | 'ADVANCED_SCENARIO'
  | 'MULTI_STEP_REASONING';

export type QuestionVerificationStatus = 'VERIFIED' | 'PENDING_REVIEW' | 'REJECTED';
export type QuestionSourceType = 'CURATED' | 'CATALOGUE_SYNTHESIS' | 'AI_GENERATED' | 'ADMIN';

export interface DifficultyTierMeta {
  level: QuizDifficultyLevel;
  title: string;
  shortDesc: string;
  defaultXp: number;
  timerSeconds: number;
  unlockedFormats: QuizQuestionFormat[];
}

export const DIFFICULTY_LEVELS: DifficultyTierMeta[] = [
  {
    level: 1,
    title: 'Beginner',
    shortDesc: 'Famous characters, iconic titles & basic story foundations',
    defaultXp: 10,
    timerSeconds: 25,
    unlockedFormats: ['MULTIPLE_CHOICE', 'TRUE_FALSE', 'CHARACTER_ID', 'GUESS_ANIME', 'MATCH_CHARACTER_ANIME'],
  },
  {
    level: 2,
    title: 'Novice',
    shortDesc: 'Recognizable story events, locations & clear character connections',
    defaultXp: 15,
    timerSeconds: 25,
    unlockedFormats: ['MULTIPLE_CHOICE', 'TRUE_FALSE', 'CHARACTER_ID', 'GUESS_ANIME', 'MATCH_CHARACTER_ANIME', 'CHARACTER_ABILITY'],
  },
  {
    level: 3,
    title: 'Apprentice',
    shortDesc: 'Supporting characters, signature abilities & core anime terminology',
    defaultXp: 20,
    timerSeconds: 24,
    unlockedFormats: ['MULTIPLE_CHOICE', 'TRUE_FALSE', 'CHARACTER_ID', 'GUESS_ANIME', 'MATCH_CHARACTER_ANIME', 'CHARACTER_ABILITY', 'STORYLINE_COMPLETE'],
  },
  {
    level: 4,
    title: 'Intermediate',
    shortDesc: 'Detailed storylines, motivations, secondary cast & pivotal arcs',
    defaultXp: 30,
    timerSeconds: 24,
    unlockedFormats: ['MULTIPLE_CHOICE', 'TRUE_FALSE', 'CHARACTER_ID', 'GUESS_ANIME', 'CHARACTER_ABILITY', 'STORYLINE_COMPLETE', 'UNIVERSE_KNOWLEDGE'],
  },
  {
    level: 5,
    title: 'Skilled',
    shortDesc: 'Complex bonds, structured power systems & universe mechanics',
    defaultXp: 40,
    timerSeconds: 22,
    unlockedFormats: ['MULTIPLE_CHOICE', 'TRUE_FALSE', 'CHARACTER_ABILITY', 'STORYLINE_COMPLETE', 'UNIVERSE_KNOWLEDGE', 'MATCH_CHARACTER_ANIME'],
  },
  {
    level: 6,
    title: 'Advanced',
    shortDesc: 'Story interconnections, technical abilities & studio lineage',
    defaultXp: 55,
    timerSeconds: 22,
    unlockedFormats: ['MULTIPLE_CHOICE', 'CHARACTER_ABILITY', 'STORYLINE_COMPLETE', 'UNIVERSE_KNOWLEDGE', 'ADVANCED_SCENARIO'],
  },
  {
    level: 7,
    title: 'Expert',
    shortDesc: 'Deep lore, intricate histories & cross-arc causality',
    defaultXp: 70,
    timerSeconds: 25,
    unlockedFormats: ['MULTIPLE_CHOICE', 'STORYLINE_COMPLETE', 'UNIVERSE_KNOWLEDGE', 'ADVANCED_SCENARIO', 'MULTI_STEP_REASONING'],
  },
  {
    level: 8,
    title: 'Master',
    shortDesc: 'Specialized power-system rules, character psychology & rare details',
    defaultXp: 90,
    timerSeconds: 28,
    unlockedFormats: ['MULTIPLE_CHOICE', 'CHARACTER_ABILITY', 'UNIVERSE_KNOWLEDGE', 'ADVANCED_SCENARIO', 'MULTI_STEP_REASONING'],
  },
  {
    level: 9,
    title: 'Grandmaster',
    shortDesc: 'Multi-step deductions, subtle thematic links & elite lore',
    defaultXp: 120,
    timerSeconds: 30,
    unlockedFormats: ['MULTIPLE_CHOICE', 'UNIVERSE_KNOWLEDGE', 'ADVANCED_SCENARIO', 'MULTI_STEP_REASONING'],
  },
  {
    level: 10,
    title: 'ANIVORA LEGEND',
    shortDesc: 'Multi-layered reasoning across universes, lore & history',
    defaultXp: 150,
    timerSeconds: 32,
    unlockedFormats: ['MULTIPLE_CHOICE', 'ADVANCED_SCENARIO', 'MULTI_STEP_REASONING', 'UNIVERSE_KNOWLEDGE'],
  },
];

export const QUIZ_CATEGORIES: { id: QuizCategory; label: string; description: string }[] = [
  { id: 'CHARACTERS', label: 'Characters', description: 'Protagonists, rivals, mentors & iconic ensembles' },
  { id: 'STORYLINES', label: 'Storylines', description: 'Plot turns, story arcs & narrative causality' },
  { id: 'UNIVERSES', label: 'Universes', description: 'World-building, factions, laws & settings' },
  { id: 'ABILITIES', label: 'Abilities & Powers', description: 'Power systems, signature moves & constraints' },
  { id: 'BATTLES', label: 'Battles & Strategy', description: 'Tactical clashes, counters & decisive encounters' },
  { id: 'CREATORS_STUDIOS', label: 'Creators & Studios', description: 'Directors, mangaka, composers & animation studios' },
  { id: 'HISTORY', label: 'Anime History', description: 'Milestones, theatrical landmarks & era shifts' },
  { id: 'TERMINOLOGY', label: 'Terminology', description: 'Industry terms, broadcast formats & fan lexicon' },
  { id: 'RELATIONSHIPS', label: 'Relationships', description: 'Alliances, bloodlines, rivalries & contracts' },
  { id: 'TRIVIA', label: 'Trivia', description: 'Production details, symbolism & verified facts' },
  { id: 'SERIES_DETAILS', label: 'Series Details', description: 'Franchise-specific lore, artifacts & rules' },
];

export const QUESTION_FORMAT_LABELS: Record<QuizQuestionFormat, string> = {
  MULTIPLE_CHOICE: 'Multiple Choice',
  TRUE_FALSE: 'True / False',
  CHARACTER_ID: 'Character Identification',
  GUESS_ANIME: 'Guess the Anime',
  CHARACTER_ABILITY: 'Identify Ability',
  STORYLINE_COMPLETE: 'Storyline Detail',
  MATCH_CHARACTER_ANIME: 'Match Character & Anime',
  UNIVERSE_KNOWLEDGE: 'Universe Knowledge',
  ADVANCED_SCENARIO: 'Scenario Analysis',
  MULTI_STEP_REASONING: 'Multi-Step Reasoning',
};

export interface QuizCategoryConfig {
  id: QuizCategory;
  label: string;
  description: string;
  enabled: boolean;
}

export interface QuizConfig {
  xpByDifficulty: Record<QuizDifficultyLevel, number>;
  levelThresholds: number[]; // length 10: index 0 = Lv 1 (0), index 9 = Lv 10 cumulative XP
  streakBonusPerStep: number; // extra XP per streak > 1 (capped)
  streakBonusCap: number;
  perfectQuizBonusXp: number;
  dailyQuizBonusXp: number;
  questionsPerSession: number;
  timerEnabled: boolean;
  defaultTimerSeconds: number;
  enabledCategories: QuizCategory[];
  aiGenerationEnabled: boolean;
  updatedByUid?: string;
  updatedAt?: string;
}

export const DEFAULT_LEVEL_THRESHOLDS = [
  0,     // Level 1: Beginner
  120,   // Level 2: Novice
  300,   // Level 3: Apprentice
  560,   // Level 4: Intermediate
  920,   // Level 5: Skilled
  1400,  // Level 6: Advanced
  2050,  // Level 7: Expert
  2900,  // Level 8: Master
  4000,  // Level 9: Grandmaster
  5400,  // Level 10: ANIVORA LEGEND
];

export const DEFAULT_QUIZ_CONFIG: QuizConfig = {
  xpByDifficulty: {
    1: 10,
    2: 15,
    3: 20,
    4: 30,
    5: 40,
    6: 55,
    7: 70,
    8: 90,
    9: 120,
    10: 150,
  },
  levelThresholds: [...DEFAULT_LEVEL_THRESHOLDS],
  streakBonusPerStep: 5,
  streakBonusCap: 25,
  perfectQuizBonusXp: 50,
  dailyQuizBonusXp: 40,
  questionsPerSession: 8,
  timerEnabled: true,
  defaultTimerSeconds: 25,
  enabledCategories: QUIZ_CATEGORIES.map((c) => c.id),
  aiGenerationEnabled: true,
};

export interface QuizQuestionInternal {
  id: string;
  prompt: string;
  format: QuizQuestionFormat;
  category: QuizCategory;
  franchise: string;
  difficulty: QuizDifficultyLevel;
  options: string[];
  correctAnswer: string;
  explanation: string;
  verificationStatus: QuestionVerificationStatus;
  sourceType: QuestionSourceType;
  verificationNotes?: string;
  active: boolean;
  timesPresented: number;
  timesCorrect: number;
  disputedCount: number;
  disputeReasons?: string[];
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuizQuestionClient {
  id: string;
  prompt: string;
  format: QuizQuestionFormat;
  formatLabel: string;
  category: QuizCategory;
  categoryLabel: string;
  franchise: string;
  difficulty: QuizDifficultyLevel;
  difficultyTitle: string;
  options: string[]; // already shuffled cleanly per presentation
  xpValue: number;
  timerSeconds: number;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  bonusXp: number;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'CRIMSON';
}

export const QUIZ_ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_steps',
    title: 'First Steps',
    description: 'Complete your very first Anivora adaptive quiz session.',
    bonusXp: 25,
    tier: 'BRONZE',
  },
  {
    id: 'quick_thinker',
    title: 'Quick Thinker',
    description: 'Reach a streak of 5 consecutive correct answers.',
    bonusXp: 35,
    tier: 'BRONZE',
  },
  {
    id: 'crimson_chain',
    title: 'Crimson Chain',
    description: 'Reach a streak of 10 consecutive correct answers.',
    bonusXp: 65,
    tier: 'SILVER',
  },
  {
    id: 'anime_enthusiast',
    title: 'Anime Enthusiast',
    description: 'Answer questions correctly across 6 or more anime categories.',
    bonusXp: 45,
    tier: 'SILVER',
  },
  {
    id: 'category_master',
    title: 'Category Virtuoso',
    description: 'Reach 85%+ accuracy with at least 8 answered questions in one category.',
    bonusXp: 60,
    tier: 'GOLD',
  },
  {
    id: 'knowledge_seeker',
    title: 'Knowledge Seeker',
    description: 'Advance to Level 5 (Skilled).',
    bonusXp: 75,
    tier: 'SILVER',
  },
  {
    id: 'anime_master',
    title: 'Anime Master',
    description: 'Advance to Level 8 (Master).',
    bonusXp: 120,
    tier: 'GOLD',
  },
  {
    id: 'anivora_legend',
    title: 'Anivora Legend',
    description: 'Reach Level 10 — the pinnacle title of ANIVORA LEGEND.',
    bonusXp: 250,
    tier: 'CRIMSON',
  },
  {
    id: 'perfect_run',
    title: 'Perfect Run',
    description: 'Complete an entire quiz session with 100% accuracy.',
    bonusXp: 50,
    tier: 'GOLD',
  },
  {
    id: 'daily_challenger',
    title: 'Daily Challenger',
    description: 'Complete a Daily Anime Challenge quiz.',
    bonusXp: 40,
    tier: 'BRONZE',
  },
];

export interface CategoryStats {
  answered: number;
  correct: number;
  xpEarned: number;
  lastAnsweredAt?: string;
}

export interface QuizPersonalRecords {
  bestAccuracyPct: number;
  longestStreak: number;
  highestSessionXp: number;
  highestDifficultyCleared: QuizDifficultyLevel;
  fastestPerfectSeconds?: number;
}

export interface QuizAttemptReviewItem {
  questionId: string;
  prompt: string;
  franchise: string;
  category: QuizCategory;
  format: QuizQuestionFormat;
  difficulty: QuizDifficultyLevel;
  selectedOption: string | null;
  correctOption: string;
  isCorrect: boolean;
  xpAwarded: number;
  explanation: string;
  timedOut?: boolean;
}

export interface QuizAttemptSummary {
  attemptId: string;
  mode: 'ADAPTIVE' | 'DAILY' | 'CATEGORY' | 'CHALLENGE';
  focusCategory?: QuizCategory | null;
  startedAt: string;
  completedAt: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPct: number;
  xpEarned: number;
  startingDifficulty: QuizDifficultyLevel;
  endingDifficulty: QuizDifficultyLevel;
  peakDifficulty: QuizDifficultyLevel;
  maxSessionStreak: number;
  newlyUnlockedAchievements: string[];
  reviewItems?: QuizAttemptReviewItem[];
}

export interface UserQuizProfile {
  uid: string;
  xp: number;
  level: number;
  rankTitle: string;
  adaptiveDifficulty: number; // continuous float 1.0 - 10.0 for smooth adaptive trajectory
  currentDifficultyTier: QuizDifficultyLevel;
  consecutiveCorrect: number;
  consecutiveIncorrect: number;
  currentStreak: number;
  longestStreak: number;
  quizzesCompleted: number;
  totalAnswered: number;
  totalCorrect: number;
  accuracyPct: number;
  answeredQuestionIds: string[]; // capped recent history + full set tracking
  recentQuestionIds: string[];   // strictly excluded from immediate repeat
  categoryPerformance: Partial<Record<QuizCategory, CategoryStats>>;
  achievements: string[];
  dailyLastCompletedDate?: string; // YYYY-MM-DD
  records: QuizPersonalRecords;
  recentAttempts: QuizAttemptSummary[];
  updatedAt: string;
}

export function getDifficultyMeta(level: number): DifficultyTierMeta {
  const clamped = Math.min(10, Math.max(1, Math.round(level))) as QuizDifficultyLevel;
  return DIFFICULTY_LEVELS[clamped - 1] || DIFFICULTY_LEVELS[0];
}

export function getCategoryLabel(cat: QuizCategory): string {
  return QUIZ_CATEGORIES.find((c) => c.id === cat)?.label || cat;
}

export function computeLevelFromXp(
  totalXp: number,
  thresholds: number[] = DEFAULT_LEVEL_THRESHOLDS
): {
  level: number;
  rankTitle: string;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpRequiredForNext: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const sorted =
    Array.isArray(thresholds) && thresholds.length >= 10
      ? [...thresholds].slice(0, 10)
      : [...DEFAULT_LEVEL_THRESHOLDS];

  let level = 1;
  for (let i = 0; i < sorted.length; i++) {
    if (safeXp >= sorted[i]) {
      level = i + 1;
    }
  }

  let currentFloor = sorted[level - 1] ?? 0;
  let nextTarget = sorted[level];

  // Beyond level 10, scale consistently (+1500 XP per prestige level) while preserving ANIVORA LEGEND status
  if (level >= 10) {
    const base10 = sorted[9] ?? 5400;
    const step = 1500;
    const extraLevels = Math.floor(Math.max(0, safeXp - base10) / step);
    level = 10 + extraLevels;
    currentFloor = base10 + extraLevels * step;
    nextTarget = base10 + (extraLevels + 1) * step;
  }

  const span = Math.max(1, nextTarget - currentFloor);
  const xpIntoLevel = Math.max(0, safeXp - currentFloor);
  const xpRequiredForNext = Math.max(0, nextTarget - safeXp);
  const progressPct = Math.min(100, Math.max(0, Math.round((xpIntoLevel / span) * 100)));
  const rankTitle = getDifficultyMeta(Math.min(10, level)).title;

  return {
    level,
    rankTitle,
    currentLevelXp: currentFloor,
    nextLevelXp: nextTarget,
    xpIntoLevel,
    xpRequiredForNext,
    progressPct,
  };
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildQuestionFingerprint(prompt: string, correctAnswer: string): string {
  const norm = `${prompt} ${correctAnswer}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return norm;
}

export function computeTokenSimilarity(a: string, b: string): number {
  const stopWords = new Set(['which', 'what', 'whose', 'anime', 'character', 'following', 'true', 'false', 'story', 'about']);
  const tokensA = new Set(
    a
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w))
  );
  const tokensB = new Set(
    b
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w))
  );
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union === 0 ? 0 : intersection / union;
}
