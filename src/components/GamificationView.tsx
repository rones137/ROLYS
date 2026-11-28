import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  Award,
  BarChart2,
  BrainCircuit,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Flag,
  Flame,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import type {
  AchievementDefinition,
  QuizAttemptSummary,
  QuizCategory,
  QuizConfig,
  QuizDifficultyLevel,
  QuizQuestionClient,
  UserQuizProfile,
} from '../shared/quiz';
import { DIFFICULTY_LEVELS, QUIZ_ACHIEVEMENTS, QUIZ_CATEGORIES } from '../shared/quiz';
import type { MediaSummary, UserPublicDoc } from '../types/anivora';

interface GamificationViewProps {
  seasonalAnime: MediaSummary[];
}

interface LevelProgressInfo {
  level: QuizDifficultyLevel;
  rankTitle: string;
  currentLevelFloorXp: number;
  nextLevelXp: number | null;
  progressPct: number;
}

interface CategoryInsightItem {
  category: QuizCategory;
  label: string;
  accuracyPct: number;
  answered: number;
}

interface QuizProfileResponse {
  profile: UserQuizProfile;
  levelProgress: LevelProgressInfo;
  config: QuizConfig;
  achievements: AchievementDefinition[];
  categories: { id: QuizCategory; label: string; description: string }[];
  categoryInsights: {
    strongest: CategoryInsightItem[];
    needsWork: CategoryInsightItem[];
  };
  isAuthenticated: boolean;
}

interface ActivePlayState {
  sessionId: string;
  mode: 'ADAPTIVE' | 'DAILY' | 'CATEGORY' | 'CHALLENGE';
  totalQuestions: number;
  questionIndex: number;
  question: QuizQuestionClient;
  selectedOption: string | null;
  answerFeedback: {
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
  } | null;
}

type QuizViewStage = 'HUB' | 'PLAYING' | 'RESULTS';
type HubSubTab = 'PLAY' | 'ANALYTICS' | 'ACHIEVEMENTS' | 'HISTORY';

export function GamificationView({ seasonalAnime }: GamificationViewProps) {
  const { firebaseUser, isEmailVerified, userPublic, library, awardXp, openAuthModal, getIdToken } =
    useAuth();

  const [leaderboard, setLeaderboard] = useState<UserPublicDoc[]>([]);
  const [votedId, setVotedId] = useState<number | null>(null);
  const [actionNotice, setActionNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    null
  );

  // Adaptive Quiz state
  const [quizLoading, setQuizLoading] = useState(true);
  const [quizProfileData, setQuizProfileData] = useState<QuizProfileResponse | null>(null);
  const [stage, setStage] = useState<QuizViewStage>('HUB');
  const [hubTab, setHubTab] = useState<HubSubTab>('PLAY');

  // Start options
  const [selectedMode, setSelectedMode] = useState<'ADAPTIVE' | 'DAILY' | 'CATEGORY' | 'CHALLENGE'>(
    'ADAPTIVE'
  );
  const [focusCategory, setFocusCategory] = useState<QuizCategory>('CHARACTERS');
  const [targetDifficulty, setTargetDifficulty] = useState<QuizDifficultyLevel>(3);
  const [startingQuiz, setStartingQuiz] = useState(false);

  // Active Gameplay state
  const [playState, setPlayState] = useState<ActivePlayState | null>(null);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number>(0);

  // Results & Review state
  const [lastSummary, setLastSummary] = useState<QuizAttemptSummary | null>(null);
  const [lastBonusBreakdown, setLastBonusBreakdown] = useState<{
    perfectRunBonusXp: number;
    dailyBonusXp: number;
    achievementBonusXp: number;
  } | null>(null);
  const [lastLeveledUp, setLastLeveledUp] = useState<{ from: number; to: number } | null>(null);
  const [showReviewPanel, setShowReviewPanel] = useState(true);

  // Dispute flag inline control
  const [disputeTargetId, setDisputeTargetId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputedQuestionIds, setDisputedQuestionIds] = useState<string[]>([]);
  const [submittingDispute, setSubmittingDispute] = useState(false);

  // Audio feedback (synthesized cleanly via Web Audio API; muted toggle accessible anytime)
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playTone = useCallback(
    (kind: 'correct' | 'wrong' | 'levelup') => {
      if (soundMuted || typeof window === 'undefined') return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const now = ctx.currentTime;
        const notes =
          kind === 'levelup'
            ? [523.25, 659.25, 783.99, 1046.5]
            : kind === 'correct'
            ? [587.33, 880]
            : [220, 174.61];

        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = kind === 'wrong' ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.075);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.075);
          gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.075 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.075);
          osc.stop(now + idx * 0.075 + 0.24);
        });
      } catch {
        // Ignore audio restrictions silently
      }
    },
    [soundMuted]
  );

  // Leaderboard snapshot
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'users'), where('xp', '>=', 0), orderBy('xp', 'desc'), limit(10)),
      (snap) => {
        setLeaderboard(snap.docs.map((d) => d.data() as UserPublicDoc));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
    return () => unsub();
  }, []);

  const quizFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(init?.headers as Record<string, string> | undefined),
      };
      if (firebaseUser) {
        const token = await getIdToken().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      return fetch(url, { ...init, headers });
    },
    [firebaseUser, getIdToken]
  );

  const loadQuizProfile = useCallback(async () => {
    setQuizLoading(true);
    try {
      const res = await quizFetch('/api/quiz/profile');
      if (!res.ok) throw new Error('Unable to load adaptive quiz profile.');
      const data = (await res.json()) as QuizProfileResponse;
      setQuizProfileData(data);
    } catch (err) {
      setActionNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not load quiz data.',
      });
    } finally {
      setQuizLoading(false);
    }
  }, [quizFetch]);

  useEffect(() => {
    void loadQuizProfile();
  }, [loadQuizProfile, firebaseUser?.uid]);

  const handleStartQuiz = async (
    overrideMode?: 'ADAPTIVE' | 'DAILY' | 'CATEGORY' | 'CHALLENGE'
  ) => {
    if (startingQuiz) return;
    const modeToUse = overrideMode || selectedMode;
    setStartingQuiz(true);
    setActionNotice(null);
    setDisputeTargetId(null);
    setLastLeveledUp(null);
    setLastBonusBreakdown(null);
    try {
      const res = await quizFetch('/api/quiz/session/start', {
        method: 'POST',
        body: JSON.stringify({
          mode: modeToUse,
          focusCategory: modeToUse === 'CATEGORY' ? focusCategory : null,
          targetDifficulty: modeToUse === 'CHALLENGE' ? targetDifficulty : null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        sessionId: string;
        mode: ActivePlayState['mode'];
        totalQuestions: number;
        questionIndex: number;
        question: QuizQuestionClient;
        profile: UserQuizProfile;
        levelProgress: LevelProgressInfo;
        config: QuizConfig;
      };
      if (!res.ok) throw new Error(json.error || 'Could not start quiz session.');

      setQuizProfileData((prev) =>
        prev
          ? {
              ...prev,
              profile: json.profile,
              levelProgress: json.levelProgress,
              config: json.config,
            }
          : prev
      );
      setPlayState({
        sessionId: json.sessionId,
        mode: json.mode,
        totalQuestions: json.totalQuestions,
        questionIndex: json.questionIndex,
        question: json.question,
        selectedOption: null,
        answerFeedback: null,
      });
      setTimeRemaining(json.question.timerSeconds || 0);
      setStage('PLAYING');
    } catch (err) {
      setActionNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to start quiz.',
      });
    } finally {
      setStartingQuiz(false);
    }
  };

  const handleSubmitAnswer = useCallback(
    async (option: string | null, timedOut = false) => {
      if (!playState || playState.answerFeedback || submittingAnswer) return;
      setSubmittingAnswer(true);
      setPlayState((prev) => (prev ? { ...prev, selectedOption: option } : prev));
      try {
        const res = await quizFetch('/api/quiz/session/answer', {
          method: 'POST',
          body: JSON.stringify({
            sessionId: playState.sessionId,
            questionIndex: playState.questionIndex,
            selectedOption: option,
            timedOut,
          }),
        });
        const json = (await res.json()) as {
          error?: string;
          duplicateBlocked?: boolean;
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
          levelProgress: LevelProgressInfo;
          categoryInsights: {
            strongest: CategoryInsightItem[];
            needsWork: CategoryInsightItem[];
          };
        };
        if (!res.ok) throw new Error(json.error || 'Could not submit quiz answer.');

        if (json.leveledUp) {
          playTone('levelup');
          setLastLeveledUp({ from: json.previousLevel, to: json.profile.level });
        } else {
          playTone(json.isCorrect ? 'correct' : 'wrong');
        }

        setQuizProfileData((prev) =>
          prev
            ? {
                ...prev,
                profile: json.profile,
                levelProgress: json.levelProgress,
                categoryInsights: json.categoryInsights,
              }
            : prev
        );

        setPlayState((prev) =>
          prev
            ? {
                ...prev,
                answerFeedback: {
                  isCorrect: json.isCorrect,
                  correctOption: json.correctOption,
                  explanation: json.explanation,
                  xpAwarded: json.xpAwarded,
                  streakBonusXp: json.streakBonusXp,
                  adaptationDelta: json.adaptationDelta,
                  previousDifficultyTier: json.previousDifficultyTier,
                  nextDifficultyTier: json.nextDifficultyTier,
                  finished: json.finished,
                  nextQuestionIndex: json.nextQuestionIndex,
                  nextQuestion: json.nextQuestion,
                  summary: json.summary,
                  bonusBreakdown: json.bonusBreakdown,
                  leveledUp: json.leveledUp,
                  previousLevel: json.previousLevel,
                },
              }
            : prev
        );
      } catch (err) {
        setActionNotice({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Unable to grade quiz answer.',
        });
      } finally {
        setSubmittingAnswer(false);
      }
    },
    [playState, submittingAnswer, quizFetch, playTone]
  );

  // Per-question timer countdown
  useEffect(() => {
    if (stage !== 'PLAYING' || !playState) return;
    if (playState.answerFeedback) return;
    if (!playState.question.timerSeconds || playState.question.timerSeconds <= 0) return;

    const timer = window.setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void handleSubmitAnswer(null, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [stage, playState?.sessionId, playState?.questionIndex, playState?.answerFeedback, handleSubmitAnswer]);

  const handleAdvanceQuestion = useCallback(() => {
    if (!playState?.answerFeedback) return;
    const fb = playState.answerFeedback;
    if (fb.finished && fb.summary) {
      setLastSummary(fb.summary);
      setLastBonusBreakdown(fb.bonusBreakdown || null);
      setShowReviewPanel(true);
      setStage('RESULTS');
      return;
    }
    if (fb.nextQuestion && typeof fb.nextQuestionIndex === 'number') {
      setPlayState({
        ...playState,
        questionIndex: fb.nextQuestionIndex,
        question: fb.nextQuestion,
        selectedOption: null,
        answerFeedback: null,
      });
      setTimeRemaining(fb.nextQuestion.timerSeconds || 0);
    }
  }, [playState]);

  // Keyboard shortcuts during gameplay: 1-4 selects option, Enter advances
  useEffect(() => {
    if (stage !== 'PLAYING' || !playState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!playState.answerFeedback && !submittingAnswer) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < playState.question.options.length) {
          void handleSubmitAnswer(playState.question.options[idx], false);
        }
      } else if (playState.answerFeedback && e.key === 'Enter') {
        e.preventDefault();
        handleAdvanceQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, playState, submittingAnswer, handleSubmitAnswer, handleAdvanceQuestion]);

  const handleSubmitDispute = async (questionId: string) => {
    if (!firebaseUser || !isEmailVerified) {
      openAuthModal(firebaseUser ? 'verify' : 'signin');
      return;
    }
    if (disputeReason.trim().length < 3 || submittingDispute) return;
    setSubmittingDispute(true);
    try {
      const res = await quizFetch('/api/quiz/dispute', {
        method: 'POST',
        body: JSON.stringify({ questionId, reason: disputeReason.trim() }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not flag question.');
      setDisputedQuestionIds((prev) => [...prev, questionId]);
      setDisputeTargetId(null);
      setDisputeReason('');
      setActionNotice({
        tone: 'ok',
        text: 'Question flagged for administrator verification review.',
      });
    } catch (err) {
      setActionNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit question dispute.',
      });
    } finally {
      setSubmittingDispute(false);
    }
  };

  // Existing Library & Wrapped insights
  const animeCompleted = library.filter(
    (l) => l.mediaType === 'ANIME' && l.status === 'COMPLETED'
  ).length;
  const mangaCompleted = library.filter(
    (l) => l.mediaType === 'MANGA' && l.status === 'COMPLETED'
  ).length;
  const totalEpisodesTracked = library
    .filter((l) => l.mediaType === 'ANIME')
    .reduce((acc, item) => acc + (item.progress || 0), 0);
  const totalChaptersTracked = library
    .filter((l) => l.mediaType === 'MANGA')
    .reduce((acc, item) => acc + (item.progress || 0), 0);

  const topGenre = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of library) {
      for (const g of item.genres || []) {
        counts.set(g, (counts.get(g) || 0) + 1);
      }
    }
    let best = 'Not enough data yet';
    let max = 0;
    for (const [g, c] of counts.entries()) {
      if (c > max) {
        max = c;
        best = g;
      }
    }
    return best;
  }, [library]);

  const milestones = [
    { label: 'First Library Entry', done: library.length >= 1 },
    { label: '5 Tracked Works', done: library.length >= 5 },
    { label: 'Completed 1 Anime Series', done: animeCompleted >= 1 },
    { label: 'Completed 1 Manga Series', done: mangaCompleted >= 1 },
    { label: '25+ Episodes Logged', done: totalEpisodesTracked >= 25 },
  ];

  const handleSeasonalVote = async (media: MediaSummary) => {
    if (!firebaseUser || !isEmailVerified) {
      openAuthModal(firebaseUser ? 'verify' : 'signin');
      return;
    }
    if (votedId === media.id) return;
    const previousVote = votedId;
    setVotedId(media.id);
    try {
      await awardXp(15, 'Seasonal Vote Cast', `Voted for ${media.title} in Seasonal Picks.`);
      setActionNotice({
        tone: 'ok',
        text: `Seasonal vote recorded for ${media.title} (+15 XP).`,
      });
    } catch {
      setVotedId(previousVote);
      setActionNotice({
        tone: 'error',
        text: 'Unable to record seasonal vote right now. Please try again.',
      });
    }
  };

  const qProfile = quizProfileData?.profile;
  const levelInfo = quizProfileData?.levelProgress;
  const qConfig = quizProfileData?.config;
  const enabledCatIds = qConfig?.enabledCategories || QUIZ_CATEGORIES.map((c) => c.id);
  const ownedAchievements = new Set(qProfile?.achievements || []);
  const todayKey = new Date().toISOString().slice(0, 10);
  const dailyDoneToday = qProfile?.dailyLastCompletedDate === todayKey;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-white/[0.06] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F5F7]">
            Adaptive Quiz, Milestones & Wrapped
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Dynamic non-repeating anime trivia across 10 adaptive difficulty tiers, live category mastery & verified Wrapped stats
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSoundMuted((m) => !m)}
            aria-label={soundMuted ? 'Unmute quiz sound effects' : 'Mute quiz sound effects'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#101018] border border-white/10 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#FF3655]" />}
            <span>{soundMuted ? 'SFX Muted' : 'SFX On'}</span>
          </button>

          {(qProfile || userPublic) && (
            <div className="bg-[#101018] border border-white/10 rounded-lg px-4 py-2 text-xs tabular-nums">
              <span className="text-[#FF3655] font-semibold">
                Lv.{qProfile?.level ?? userPublic?.level ?? 1} · {qProfile?.rankTitle || 'Beginner'}
              </span>
              <span className="text-[#A1A1AA]">
                {' '}
                · {(qProfile?.xp ?? userPublic?.xp ?? 0).toLocaleString()} XP
              </span>
            </div>
          )}
        </div>
      </div>

      {actionNotice && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs border flex items-center justify-between gap-3 ${
            actionNotice.tone === 'error'
              ? 'bg-[#230910] border-[#E21B3C]/40 text-[#FF3655]'
              : 'bg-[#101018] border-emerald-500/35 text-emerald-300'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-[11px] opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ==================== ADAPTIVE QUIZ ARENA ==================== */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl overflow-hidden">
        {/* Quiz Progression Top Telemetry Bar */}
        <div className="p-5 md:p-6 border-b border-white/[0.07] bg-[#13131D] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#B11226]/20 border border-[#E21B3C]/40 flex items-center justify-center shrink-0">
                <BrainCircuit className="w-5 h-5 text-[#FF3655]" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#F5F5F7]">
                  ANIVORA Adaptive Anime Quiz Engine
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Tier Lv.{qProfile?.currentDifficultyTier ?? 1} (
                  {DIFFICULTY_LEVELS[(qProfile?.currentDifficultyTier ?? 1) - 1]?.title}) ·{' '}
                  {qProfile?.quizzesCompleted ?? 0} quizzes completed ·{' '}
                  {qProfile?.accuracyPct ?? 0}% overall accuracy
                </p>
              </div>
            </div>

            {stage === 'HUB' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'PLAY', label: 'Start Quiz', icon: <Play className="w-3.5 h-3.5" /> },
                    { id: 'ANALYTICS', label: 'Category Mastery', icon: <BarChart2 className="w-3.5 h-3.5" /> },
                    {
                      id: 'ACHIEVEMENTS',
                      label: `Achievements (${ownedAchievements.size}/${QUIZ_ACHIEVEMENTS.length})`,
                      icon: <Award className="w-3.5 h-3.5" />,
                    },
                    { id: 'HISTORY', label: 'Recent Runs', icon: <Clock className="w-3.5 h-3.5" /> },
                  ] as { id: HubSubTab; label: string; icon: React.ReactNode }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHubTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      hubTab === t.id
                        ? 'bg-[#B11226] text-[#F5F5F7]'
                        : 'bg-[#171720] text-[#A1A1AA] hover:text-[#F5F5F7] border border-white/10'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            )}

            {stage !== 'HUB' && (
              <button
                type="button"
                onClick={() => {
                  setStage('HUB');
                  setPlayState(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                Back to Quiz Hub
              </button>
            )}
          </div>

          {/* 10-Level XP Progress Bar + Streak Strip */}
          {levelInfo && qProfile && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-center">
              <div className="lg:col-span-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-[#F5F5F7]">
                    Rank {levelInfo.level} / 10 · <span className="text-[#FF3655]">{levelInfo.rankTitle}</span>
                  </span>
                  <span className="font-mono text-[#A1A1AA]">
                    {levelInfo.nextLevelXp !== null
                      ? `${qProfile.xp.toLocaleString()} / ${levelInfo.nextLevelXp.toLocaleString()} XP to Lv.${levelInfo.level + 1}`
                      : `${qProfile.xp.toLocaleString()} XP · MAX RANK ACHIEVED`}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#1C1C28] overflow-hidden border border-white/[0.06]">
                  <div
                    className="h-full bg-gradient-to-r from-[#B11226] to-[#FF3655] transition-all duration-300"
                    style={{ width: `${Math.max(4, levelInfo.progressPct)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-[#171720] border border-white/[0.06] rounded-lg py-1.5 px-2">
                  <p className="text-[10px] text-[#A1A1AA] uppercase">Streak</p>
                  <p className="font-mono text-sm font-bold text-[#FF3655] tabular-nums flex items-center justify-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    {qProfile.currentStreak}
                  </p>
                </div>
                <div className="bg-[#171720] border border-white/[0.06] rounded-lg py-1.5 px-2">
                  <p className="text-[10px] text-[#A1A1AA] uppercase">Best</p>
                  <p className="font-mono text-sm font-bold text-[#F5F5F7] tabular-nums">
                    {qProfile.longestStreak}
                  </p>
                </div>
                <div className="bg-[#171720] border border-white/[0.06] rounded-lg py-1.5 px-2">
                  <p className="text-[10px] text-[#A1A1AA] uppercase">Cleared</p>
                  <p className="font-mono text-sm font-bold text-[#F5F5F7] tabular-nums">
                    Lv.{qProfile.records.highestDifficultyCleared}
                  </p>
                </div>
              </div>
            </div>
          )}

          {!quizLoading && quizProfileData && !quizProfileData.isAuthenticated && (
            <div className="rounded-lg bg-[#171720] border border-white/10 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#A1A1AA]">
                Guest preview active — sign in with a verified account to persist XP, achievements & history across devices.
              </span>
              <button
                type="button"
                onClick={() => openAuthModal(firebaseUser ? 'verify' : 'signin')}
                className="text-[#FF3655] font-medium hover:underline"
              >
                {firebaseUser ? 'Verify Email' : 'Sign In / Create Account'}
              </button>
            </div>
          )}
        </div>

        {/* STAGE: HUB */}
        {stage === 'HUB' && (
          <div className="p-5 md:p-6">
            {quizLoading && !qProfile ? (
              <div className="py-12 text-center space-y-2 text-xs text-[#A1A1AA]">
                <RefreshCw className="w-6 h-6 text-[#E21B3C] mx-auto animate-spin" />
                <p>Loading adaptive quiz profile and verified question bank...</p>
              </div>
            ) : hubTab === 'PLAY' ? (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Mode Cards */}
                <div className="lg:col-span-2 space-y-4">
                  <p className="text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                    Select Game Mode
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedMode('ADAPTIVE')}
                      className={`text-left p-4 rounded-xl border transition-colors space-y-1.5 ${
                        selectedMode === 'ADAPTIVE'
                          ? 'bg-[#B11226]/20 border-[#E21B3C]'
                          : 'bg-[#171720] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                          <Compass className="w-4 h-4 text-[#FF3655]" />
                          Adaptive Journey
                        </span>
                        <span className="font-mono text-[10px] text-[#FF3655]">RECOMMENDED</span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        Adjusts dynamically between Lv.1 Beginner and Lv.10 ANIVORA LEGEND based on streaks, reinforces weak topics, and unlocks advanced formats.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedMode('DAILY')}
                      className={`text-left p-4 rounded-xl border transition-colors space-y-1.5 ${
                        selectedMode === 'DAILY'
                          ? 'bg-[#B11226]/20 border-[#E21B3C]'
                          : 'bg-[#171720] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-[#FF3655]" />
                          Daily Challenge
                        </span>
                        <span className="font-mono text-[10px] text-emerald-400">
                          {dailyDoneToday ? 'COMPLETED TODAY' : `+${qConfig?.dailyQuizBonusXp ?? 60} BONUS XP`}
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        Curated daily multi-franchise gauntlet across varied categories with a bonus XP award on first completion each day.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedMode('CATEGORY')}
                      className={`text-left p-4 rounded-xl border transition-colors space-y-1.5 ${
                        selectedMode === 'CATEGORY'
                          ? 'bg-[#B11226]/20 border-[#E21B3C]'
                          : 'bg-[#171720] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                          <Layers className="w-4 h-4 text-[#FF3655]" />
                          Topic Focus
                        </span>
                        <span className="font-mono text-[10px] text-[#A1A1AA]">
                          {enabledCatIds.length} TOPICS
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        Sharpen mastery in a single anime category to unlock the Category Master achievement.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedMode('CHALLENGE')}
                      className={`text-left p-4 rounded-xl border transition-colors space-y-1.5 ${
                        selectedMode === 'CHALLENGE'
                          ? 'bg-[#B11226]/20 border-[#E21B3C]'
                          : 'bg-[#171720] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                          <Zap className="w-4 h-4 text-[#FF3655]" />
                          Tier Gauntlet
                        </span>
                        <span className="font-mono text-[10px] text-[#FF3655]">LV.1 – LV.10</span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        Test yourself at a chosen difficulty tier directly — from Novice quickfire up to Grandmaster multi-step reasoning.
                      </p>
                    </button>
                  </div>

                  {/* Contextual Selector for CATEGORY or CHALLENGE mode */}
                  {selectedMode === 'CATEGORY' && (
                    <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4 space-y-3">
                      <p className="text-xs font-medium text-[#F5F5F7]">Choose Focus Category</p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {QUIZ_CATEGORIES.filter((c) => enabledCatIds.includes(c.id)).map((c) => {
                          const catStat = qProfile?.categoryPerformance[c.id];
                          const acc =
                            catStat && catStat.answered > 0
                              ? `${Math.round((catStat.correct / catStat.answered) * 100)}%`
                              : 'New';
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setFocusCategory(c.id)}
                              className={`px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                                focusCategory === c.id
                                  ? 'bg-[#B11226] border-[#FF3655] text-[#F5F5F7]'
                                  : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
                              }`}
                            >
                              <div className="font-medium truncate">{c.label}</div>
                              <div className="font-mono text-[10px] opacity-80">{acc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {selectedMode === 'CHALLENGE' && (
                    <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F5F5F7]">Target Difficulty Tier</span>
                        <span className="font-mono text-[#FF3655]">
                          Lv.{targetDifficulty} · {DIFFICULTY_LEVELS[targetDifficulty - 1].title} (+
                          {qConfig?.xpByDifficulty[targetDifficulty] ??
                            DIFFICULTY_LEVELS[targetDifficulty - 1].defaultXp}{' '}
                          XP / Q)
                        </span>
                      </div>
                      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                        {DIFFICULTY_LEVELS.map((tier) => (
                          <button
                            key={tier.level}
                            type="button"
                            onClick={() => setTargetDifficulty(tier.level)}
                            className={`py-2 rounded-lg border text-xs font-mono font-bold transition-colors ${
                              targetDifficulty === tier.level
                                ? 'bg-[#B11226] border-[#FF3655] text-[#F5F5F7]'
                                : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
                            }`}
                          >
                            {tier.level}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-[#A1A1AA]">
                        {DIFFICULTY_LEVELS[targetDifficulty - 1].shortDesc}
                      </p>
                    </div>
                  )}
                </div>

                {/* Launch Sidebar Card */}
                <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-wider text-[#FF3655]">
                        Session Briefing
                      </p>
                      <h3 className="font-display text-base font-bold text-[#F5F5F7] mt-1">
                        {selectedMode === 'ADAPTIVE'
                          ? 'Adaptive Journey'
                          : selectedMode === 'DAILY'
                          ? 'Daily Challenge'
                          : selectedMode === 'CATEGORY'
                          ? QUIZ_CATEGORIES.find((c) => c.id === focusCategory)?.label
                          : `Tier ${targetDifficulty} Gauntlet`}
                      </h3>
                    </div>

                    <div className="space-y-2 text-xs text-[#A1A1AA]">
                      <div className="flex justify-between">
                        <span>Questions</span>
                        <span className="font-mono text-[#F5F5F7]">
                          {qConfig?.questionsPerSession ?? 8} non-repeating
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Starting Difficulty</span>
                        <span className="font-mono text-[#FF3655]">
                          Lv.
                          {selectedMode === 'CHALLENGE'
                            ? targetDifficulty
                            : qProfile?.currentDifficultyTier ?? 1}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Answer Order</span>
                        <span className="font-mono text-[#F5F5F7]">Shuffled Server-Side</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Streak Bonus</span>
                        <span className="font-mono text-emerald-400">
                          Up to +{qConfig?.streakBonusCap ?? 25} XP/Q
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Perfect Run Bonus</span>
                        <span className="font-mono text-emerald-400">
                          +{qConfig?.perfectQuizBonusXp ?? 40} XP
                        </span>
                      </div>
                    </div>

                    {quizProfileData?.categoryInsights.needsWork.length ? (
                      <div className="rounded-lg bg-[#101018] border border-white/[0.06] p-3 space-y-1">
                        <p className="text-[10px] font-mono uppercase text-[#A1A1AA]">
                          Focus Recommendation
                        </p>
                        <p className="text-xs text-[#F5F5F7]">
                          {quizProfileData.categoryInsights.needsWork
                            .map((c) => c.label)
                            .join(' · ')}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    disabled={startingQuiz}
                    onClick={() => void handleStartQuiz()}
                    className="w-full py-3 rounded-xl bg-[#B11226] hover:bg-[#E21B3C] text-sm font-semibold text-[#F5F5F7] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {startingQuiz ? 'Assembling Fresh Questions...' : 'Start Adaptive Session'}
                  </button>
                </div>
              </div>
            ) : hubTab === 'ANALYTICS' ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-[#171720] border border-white/[0.07] rounded-xl p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5" />
                      Strongest Categories
                    </p>
                    {quizProfileData?.categoryInsights.strongest.length ? (
                      quizProfileData.categoryInsights.strongest.map((c) => (
                        <div key={c.category} className="flex justify-between text-xs">
                          <span className="text-[#F5F5F7]">{c.label}</span>
                          <span className="font-mono text-emerald-400 tabular-nums">
                            {c.accuracyPct}% ({c.answered} Qs)
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[#A1A1AA]">
                        Complete a quiz session to identify your strongest categories.
                      </p>
                    )}
                  </div>

                  <div className="bg-[#171720] border border-white/[0.07] rounded-xl p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#FF3655] flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5" />
                      Suggested Practice Categories
                    </p>
                    {quizProfileData?.categoryInsights.needsWork.length ? (
                      quizProfileData.categoryInsights.needsWork.map((c) => (
                        <div key={c.category} className="flex justify-between text-xs">
                          <span className="text-[#F5F5F7]">{c.label}</span>
                          <span className="font-mono text-[#A1A1AA] tabular-nums">
                            {c.answered > 0 ? `${c.accuracyPct}% (${c.answered} Qs)` : 'Untested'}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[#A1A1AA]">Strong mastery across all active topics!</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {QUIZ_CATEGORIES.map((c) => {
                    const stat = qProfile?.categoryPerformance[c.id];
                    const answered = stat?.answered || 0;
                    const acc = answered > 0 ? Math.round((stat!.correct / answered) * 100) : 0;
                    return (
                      <div
                        key={c.id}
                        className="bg-[#171720] border border-white/[0.06] rounded-lg p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#F5F5F7]">{c.label}</span>
                          <span className="font-mono text-[#FF3655] tabular-nums">
                            {answered > 0 ? `${acc}%` : '—'}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#101018] overflow-hidden">
                          <div
                            className="h-full bg-[#E21B3C]"
                            style={{ width: `${answered > 0 ? Math.max(4, acc) : 0}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums">
                          {stat?.correct || 0}/{answered} correct · {stat?.xpEarned || 0} XP
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : hubTab === 'ACHIEVEMENTS' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {QUIZ_ACHIEVEMENTS.map((ach) => {
                  const unlocked = ownedAchievements.has(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`p-4 rounded-xl border space-y-1.5 ${
                        unlocked
                          ? 'bg-[#B11226]/15 border-[#E21B3C]/50'
                          : 'bg-[#171720] border-white/[0.06] opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5">
                          <Award
                            className={`w-4 h-4 ${unlocked ? 'text-[#FF3655]' : 'text-[#A1A1AA]'}`}
                          />
                          {ach.title}
                        </span>
                        <span className="font-mono text-[10px] text-emerald-400">
                          +{ach.bonusXp} XP
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA]">{ach.description}</p>
                      <p className="text-[10px] font-mono uppercase text-[#FF3655]">
                        {unlocked ? 'UNLOCKED' : 'LOCKED'}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                {!qProfile?.recentAttempts.length ? (
                  <div className="rounded-lg bg-[#171720] border border-white/[0.06] p-8 text-center text-xs text-[#A1A1AA]">
                    Complete your first adaptive quiz session to view verified attempt logs here.
                  </div>
                ) : (
                  qProfile.recentAttempts.map((att) => (
                    <div
                      key={att.attemptId}
                      className="p-4 rounded-lg bg-[#171720] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[#F5F5F7]">
                          {att.mode} Quiz
                          {att.focusCategory ? ` · ${att.focusCategory}` : ''}
                        </p>
                        <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums mt-0.5">
                          {new Date(att.completedAt).toLocaleString()} · Difficulty Lv.
                          {att.startingDifficulty} → Lv.{att.endingDifficulty} (Peak Lv.
                          {att.peakDifficulty})
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-[#F5F5F7] font-semibold">
                          {att.correctCount}/{att.totalQuestions} ({att.accuracyPct}%)
                        </p>
                        <p className="text-emerald-400 text-[11px]">+{att.xpEarned} XP</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* STAGE: PLAYING */}
        {stage === 'PLAYING' && playState && (
          <div className="p-5 md:p-7 space-y-5">
            {/* Progress & Metadata Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-mono text-[#A1A1AA] tabular-nums">
                  Question {playState.questionIndex + 1} of {playState.totalQuestions} ·{' '}
                  <span className="text-[#F5F5F7]">{playState.question.formatLabel}</span> ·{' '}
                  <span>{playState.question.categoryLabel}</span>
                </p>
                <p className="text-xs font-mono text-[#FF3655] tabular-nums">
                  {playState.question.franchise} · Lv.{playState.question.difficulty}{' '}
                  {playState.question.difficultyTitle} (+{playState.question.xpValue} XP base)
                </p>
              </div>

              {playState.question.timerSeconds > 0 && (
                <div className="flex items-center gap-2 bg-[#171720] border border-white/10 rounded-lg px-3 py-1.5">
                  <Clock
                    className={`w-3.5 h-3.5 ${
                      timeRemaining <= 6 && !playState.answerFeedback
                        ? 'text-[#FF3655] animate-pulse'
                        : 'text-[#A1A1AA]'
                    }`}
                  />
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      timeRemaining <= 6 && !playState.answerFeedback
                        ? 'text-[#FF3655]'
                        : 'text-[#F5F5F7]'
                    }`}
                  >
                    {playState.answerFeedback ? 'Locked' : `${timeRemaining}s`}
                  </span>
                </div>
              )}
            </div>

            {/* Session Progress Strip */}
            <div className="h-1.5 rounded-full bg-[#171720] overflow-hidden">
              <div
                className="h-full bg-[#E21B3C] transition-all duration-300"
                style={{
                  width: `${((playState.questionIndex + (playState.answerFeedback ? 1 : 0)) / playState.totalQuestions) * 100}%`,
                }}
              />
            </div>

            {/* Prompt */}
            <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-5 md:p-6 space-y-5">
              <h3 className="font-display text-base md:text-lg font-semibold text-[#F5F5F7] leading-snug">
                {playState.question.prompt}
              </h3>

              {/* Answer Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {playState.question.options.map((opt, idx) => {
                  const fb = playState.answerFeedback;
                  const isSelected = playState.selectedOption === opt;
                  const isCanonical =
                    fb && opt.trim().toLowerCase() === fb.correctOption.trim().toLowerCase();

                  let btnStyle =
                    'bg-[#101018] hover:bg-[#1E1E2A] border-white/10 text-[#F5F5F7]';
                  if (fb) {
                    if (isCanonical) {
                      btnStyle =
                        'bg-emerald-500/15 border-emerald-500/60 text-emerald-200';
                    } else if (isSelected && !fb.isCorrect) {
                      btnStyle =
                        'bg-[#B11226]/25 border-[#E21B3C] text-[#FF3655]';
                    } else {
                      btnStyle =
                        'bg-[#101018] border-white/[0.05] text-[#A1A1AA] opacity-60';
                    }
                  }

                  return (
                    <button
                      key={`${playState.question.id}-${idx}`}
                      type="button"
                      disabled={Boolean(fb) || submittingAnswer}
                      onClick={() => void handleSubmitAnswer(opt, false)}
                      className={`text-left px-4 py-3.5 rounded-xl border text-xs md:text-sm transition-colors flex items-center justify-between gap-3 ${btnStyle}`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-white/[0.06] font-mono text-[11px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="break-words">{opt}</span>
                      </span>
                      {fb && isCanonical && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      {fb && isSelected && !fb.isCorrect && (
                        <XCircle className="w-4 h-4 text-[#FF3655] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Post-Answer Server-Verified Feedback */}
              {playState.answerFeedback && (
                <div
                  className={`rounded-xl p-4 border space-y-3 ${
                    playState.answerFeedback.isCorrect
                      ? 'bg-emerald-950/20 border-emerald-500/35'
                      : 'bg-[#230910]/60 border-[#E21B3C]/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold flex items-center gap-1.5 ${
                        playState.answerFeedback.isCorrect
                          ? 'text-emerald-300'
                          : 'text-[#FF3655]'
                      }`}
                    >
                      {playState.answerFeedback.isCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Correct!
                          {playState.answerFeedback.xpAwarded > 0 && (
                            <span className="font-mono ml-1">
                              +{playState.answerFeedback.xpAwarded} XP
                              {playState.answerFeedback.streakBonusXp > 0
                                ? ` (incl. +${playState.answerFeedback.streakBonusXp} streak bonus)`
                                : ''}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4" />
                          {playState.selectedOption === null
                            ? `Time expired — Answer: ${playState.answerFeedback.correctOption}`
                            : `Incorrect — Answer: ${playState.answerFeedback.correctOption}`}
                        </>
                      )}
                    </span>

                    <span className="font-mono text-[11px] text-[#A1A1AA]">
                      {playState.answerFeedback.adaptationDelta === 'UP' &&
                        `Adaptive Difficulty Climbed: Lv.${playState.answerFeedback.previousDifficultyTier} → Lv.${playState.answerFeedback.nextDifficultyTier}`}
                      {playState.answerFeedback.adaptationDelta === 'DOWN' &&
                        `Difficulty Calibrated Gently: Lv.${playState.answerFeedback.previousDifficultyTier} → Lv.${playState.answerFeedback.nextDifficultyTier}`}
                      {playState.answerFeedback.adaptationDelta === 'STEADY' &&
                        `Adaptive Tier Steady: Lv.${playState.answerFeedback.nextDifficultyTier}`}
                    </span>
                  </div>

                  <p className="text-xs text-[#F5F5F7]/90 leading-relaxed">
                    {playState.answerFeedback.explanation}
                  </p>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAdvanceQuestion}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-semibold text-[#F5F5F7]"
                    >
                      <span>
                        {playState.answerFeedback.finished ? 'View Final Results' : 'Next Question'}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STAGE: RESULTS & ANSWER REVIEW */}
        {stage === 'RESULTS' && lastSummary && (
          <div className="p-5 md:p-7 space-y-6">
            {lastLeveledUp && (
              <div className="rounded-xl bg-gradient-to-r from-[#B11226]/30 to-[#171720] border border-[#FF3655]/50 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Sparkles className="w-5 h-5 text-[#FF3655] shrink-0" />
                  <div>
                    <p className="font-display text-sm font-bold text-[#F5F5F7]">
                      Level Up! Rank {lastLeveledUp.from} → Rank {lastLeveledUp.to} (
                      {qProfile?.rankTitle})
                    </p>
                    <p className="text-xs text-[#A1A1AA]">
                      Higher adaptive question formats unlocked cleanly.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4">
                <p className="text-xs text-[#A1A1AA]">Score</p>
                <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
                  {lastSummary.correctCount} / {lastSummary.totalQuestions}
                </p>
                <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums mt-0.5">
                  {lastSummary.accuracyPct}% accuracy
                </p>
              </div>

              <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4">
                <p className="text-xs text-[#A1A1AA]">XP Earned</p>
                <p className="font-display text-2xl font-bold text-emerald-400 tabular-nums mt-1">
                  +{lastSummary.xpEarned}
                </p>
                <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                  {lastBonusBreakdown &&
                  lastBonusBreakdown.perfectRunBonusXp +
                    lastBonusBreakdown.dailyBonusXp +
                    lastBonusBreakdown.achievementBonusXp >
                    0
                    ? `Includes +${
                        lastBonusBreakdown.perfectRunBonusXp +
                        lastBonusBreakdown.dailyBonusXp +
                        lastBonusBreakdown.achievementBonusXp
                      } bonus XP`
                    : 'Base + Streak XP'}
                </p>
              </div>

              <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4">
                <p className="text-xs text-[#A1A1AA]">Adaptive Tier</p>
                <p className="font-display text-2xl font-bold text-[#FF3655] tabular-nums mt-1">
                  Lv.{lastSummary.startingDifficulty} → {lastSummary.endingDifficulty}
                </p>
                <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                  Peak reached: Lv.{lastSummary.peakDifficulty}
                </p>
              </div>

              <div className="bg-[#171720] border border-white/[0.08] rounded-xl p-4">
                <p className="text-xs text-[#A1A1AA]">Best Streak</p>
                <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
                  {lastSummary.maxSessionStreak}
                </p>
                <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                  All-time best: {qProfile?.longestStreak ?? lastSummary.maxSessionStreak}
                </p>
              </div>
            </div>

            {lastSummary.newlyUnlockedAchievements.length > 0 && (
              <div className="bg-[#171720] border border-emerald-500/35 rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  Achievements Unlocked This Session
                </p>
                <div className="flex flex-wrap gap-2">
                  {lastSummary.newlyUnlockedAchievements.map((id) => {
                    const def = QUIZ_ACHIEVEMENTS.find((a) => a.id === id);
                    return (
                      <div
                        key={id}
                        className="px-3 py-1.5 rounded-lg bg-[#101018] border border-emerald-500/30 text-xs text-[#F5F5F7]"
                      >
                        {def?.title || id}{' '}
                        <span className="font-mono text-emerald-400">+{def?.bonusXp || 0} XP</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowReviewPanel((s) => !s)}
                className="px-3.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-medium text-[#F5F5F7]"
              >
                {showReviewPanel ? 'Hide Answer Review' : 'Show Answer Review'} (Read-Only)
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStage('HUB')}
                  className="px-4 py-2 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7]"
                >
                  Quiz Hub
                </button>
                <button
                  type="button"
                  disabled={startingQuiz}
                  onClick={() => void handleStartQuiz(lastSummary.mode)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-semibold text-[#F5F5F7]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Play Fresh Session
                </button>
              </div>
            </div>

            {/* Read-Only Answer Review */}
            {showReviewPanel && lastSummary.reviewItems && (
              <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                <p className="text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                  Verified Answer Review ({lastSummary.reviewItems.length} Questions)
                </p>
                {lastSummary.reviewItems.map((item, idx) => {
                  const alreadyDisputed = disputedQuestionIds.includes(item.questionId);
                  return (
                    <div
                      key={`${item.questionId}-${idx}`}
                      className="p-4 rounded-xl bg-[#171720] border border-white/[0.07] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#A1A1AA]">
                          Q{idx + 1} · {item.franchise} · {item.category} · Lv.{item.difficulty}
                        </span>
                        <span className={item.isCorrect ? 'text-emerald-400' : 'text-[#FF3655]'}>
                          {item.isCorrect ? `Correct (+${item.xpAwarded} XP)` : 'Incorrect'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#F5F5F7]">{item.prompt}</p>
                      <div className="text-xs space-y-0.5">
                        <p className="text-emerald-400">Canonical Answer: {item.correctOption}</p>
                        {!item.isCorrect && (
                          <p className="text-[#FF3655]">
                            Your Selection:{' '}
                            {item.timedOut ? 'Timed Out' : item.selectedOption || 'None'}
                          </p>
                        )}
                      </div>
                      <p className="text-xs text-[#A1A1AA]">{item.explanation}</p>

                      <div className="pt-1">
                        {alreadyDisputed ? (
                          <span className="text-[11px] text-amber-300 font-mono inline-flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" /> Flagged for admin verification
                          </span>
                        ) : disputeTargetId === item.questionId ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={disputeReason}
                              onChange={(e) => setDisputeReason(e.target.value)}
                              placeholder="Briefly explain what seems inaccurate..."
                              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-[#101018] border border-white/15 text-xs text-[#F5F5F7]"
                            />
                            <button
                              type="button"
                              disabled={submittingDispute}
                              onClick={() => void handleSubmitDispute(item.questionId)}
                              className="px-3 py-1.5 rounded-lg bg-[#B11226] text-xs text-[#F5F5F7]"
                            >
                              Submit Flag
                            </button>
                            <button
                              type="button"
                              onClick={() => setDisputeTargetId(null)}
                              className="text-xs text-[#A1A1AA]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDisputeTargetId(item.questionId);
                              setDisputeReason('');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-[#FF3655]"
                          >
                            <Flag className="w-3 h-3" />
                            Report Question / Answer Issue
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ==================== ANIVORA WRAPPED ==================== */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#FF3655]">
          <Trophy className="w-4 h-4" />
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Your ANIVORA Wrapped (Verified Stats)
          </h2>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4">
            <p className="text-xs text-[#A1A1AA]">Episodes Tracked</p>
            <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
              {totalEpisodesTracked}
            </p>
          </div>
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4">
            <p className="text-xs text-[#A1A1AA]">Chapters Read</p>
            <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
              {totalChaptersTracked}
            </p>
          </div>
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4">
            <p className="text-xs text-[#A1A1AA]">Completed Titles</p>
            <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
              {animeCompleted + mangaCompleted}
            </p>
          </div>
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4">
            <p className="text-xs text-[#A1A1AA]">Top Genre</p>
            <p className="font-display text-lg font-bold text-[#F5F5F7] mt-1 truncate">
              {topGenre}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Library Milestones */}
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">Library Milestones</h2>
          </div>
          <div className="space-y-2.5">
            {milestones.map((m) => (
              <div
                key={m.label}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#171720] border border-white/[0.06]"
              >
                <span className="text-xs text-[#F5F5F7]">{m.label}</span>
                <CheckCircle2
                  className={`w-4 h-4 ${m.done ? 'text-[#E21B3C]' : 'text-[#A1A1AA]/30'}`}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Leaderboard */}
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">XP Leaderboard</h2>
          <div className="space-y-2">
            {leaderboard.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">No ranked profiles yet.</p>
            ) : (
              leaderboard.map((u, idx) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#171720] text-xs"
                >
                  <span className="text-[#F5F5F7] truncate">
                    <span className="font-mono text-[#A1A1AA] mr-2">#{idx + 1}</span>
                    {u.username}
                  </span>
                  <span className="font-mono tabular-nums text-[#FF3655]">
                    Lv.{u.level} · {u.xp} XP
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Seasonal Voting */}
      {seasonalAnime.length > 0 && (
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Seasonal Standout Voting
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {seasonalAnime.slice(0, 4).map((anime) => (
              <div
                key={anime.id}
                className="bg-[#171720] border border-white/[0.06] rounded-lg p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-medium text-[#F5F5F7] line-clamp-1">{anime.title}</p>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {anime.averageScore ? `${anime.averageScore}% Score` : 'Current Season'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={votedId === anime.id}
                  onClick={() => void handleSeasonalVote(anime)}
                  className={`w-full py-2 text-xs font-medium rounded-md transition-colors disabled:cursor-default ${
                    votedId === anime.id
                      ? 'bg-[#B11226] text-[#F5F5F7]'
                      : 'bg-[#101018] hover:bg-[#B11226] text-[#F5F5F7] border border-white/10'
                  }`}
                >
                  {votedId === anime.id ? 'Vote Recorded' : 'Vote Standout'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
