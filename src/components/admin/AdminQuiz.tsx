import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  BrainCircuit,
  Check,
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_QUIZ_CONFIG,
  DIFFICULTY_LEVELS,
  QUESTION_FORMAT_LABELS,
  QUIZ_CATEGORIES,
  type QuestionVerificationStatus,
  type QuizCategory,
  type QuizConfig,
  type QuizDifficultyLevel,
  type QuizQuestionFormat,
  type QuizQuestionInternal,
} from '../../shared/quiz';
import { MiniBarChart, type AdminContextShared } from './adminTypes';

interface AdminQuizSnapshot {
  config: QuizConfig;
  stats: {
    totalBankQuestions: number;
    verifiedActiveQuestions: number;
    pendingReviewQuestions: number;
    rejectedQuestions: number;
    disputedQuestions: number;
    totalPlayersTracked: number;
    totalAttemptsRecorded: number;
    totalQuestionsAnswered: number;
    avgAccuracyPct: number;
  };
  categoryDistribution: {
    category: QuizCategory;
    label: string;
    enabled: boolean;
    bankCount: number;
    userAnswers: number;
    accuracyPct: number;
  }[];
  repetitionStats: {
    id: string;
    franchise: string;
    prompt: string;
    difficulty: QuizDifficultyLevel;
    timesPresented: number;
    correctRatePct: number;
    disputedCount: number;
  }[];
  questions: QuizQuestionInternal[];
}

type QuizAdminTab = 'overview' | 'bank' | 'ai_review' | 'config';

const ALL_FORMATS = Object.keys(QUESTION_FORMAT_LABELS) as QuizQuestionFormat[];

export function AdminQuiz({ shared }: { shared: AdminContextShared }) {
  const { authReady, firebaseUser, isAdmin, getIdToken } = useAuth();
  const { recordAudit, notifySuccess, notifyError } = shared;

  const [snapshot, setSnapshot] = useState<AdminQuizSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<QuizAdminTab>('overview');

  // Bank filter state
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [diffFilter, setDiffFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Question editor drawer/panel
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [qPrompt, setQPrompt] = useState('');
  const [qFranchise, setQFranchise] = useState('');
  const [qCategory, setQCategory] = useState<QuizCategory>('CHARACTERS');
  const [qFormat, setQFormat] = useState<QuizQuestionFormat>('MULTIPLE_CHOICE');
  const [qDifficulty, setQDifficulty] = useState<QuizDifficultyLevel>(3);
  const [qCorrect, setQCorrect] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qOpt4, setQOpt4] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [qStatus, setQStatus] = useState<QuestionVerificationStatus>('VERIFIED');
  const [qActive, setQActive] = useState(true);
  const [savingQuestion, setSavingQuestion] = useState(false);

  // AI batch generation controls
  const [aiTopic, setAiTopic] = useState('');
  const [aiCategory, setAiCategory] = useState<QuizCategory>('STORYLINES');
  const [aiDifficulty, setAiDifficulty] = useState<QuizDifficultyLevel>(6);
  const [aiFormat, setAiFormat] = useState<QuizQuestionFormat>('MULTIPLE_CHOICE');
  const [aiCount, setAiCount] = useState(4);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiBatchSummary, setAiBatchSummary] = useState<string | null>(null);

  // Editable config draft
  const [draftConfig, setDraftConfig] = useState<QuizConfig>(DEFAULT_QUIZ_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadEpochRef = useRef(0);

  const authorizedFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      let token = await getIdToken();
      if (!token) token = await getIdToken(true);
      if (!token) throw new Error('Administrator authentication token unavailable.');
      let res = await fetch(url, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(init?.headers || {}),
        },
      });
      if (res.status === 401) {
        const refreshed = await getIdToken(true);
        if (refreshed) {
          res = await fetch(url, {
            ...init,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${refreshed}`,
              ...(init?.headers || {}),
            },
          });
        }
      }
      return res;
    },
    [getIdToken]
  );

  const loadSnapshot = useCallback(async () => {
    if (!authReady || !firebaseUser || !isAdmin) return;
    const epoch = ++loadEpochRef.current;
    setLoading(true);
    try {
      const res = await authorizedFetch('/api/admin/quiz');
      if (loadEpochRef.current !== epoch) return;
      const json = (await res.json()) as AdminQuizSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Failed to load quiz administration snapshot.');
      setSnapshot(json);
      setDraftConfig(json.config);
    } catch (err) {
      if (loadEpochRef.current === epoch) {
        notifyError(err instanceof Error ? err.message : 'Unable to load quiz management data.');
      }
    } finally {
      if (loadEpochRef.current === epoch) setLoading(false);
    }
  }, [authReady, firebaseUser, isAdmin, authorizedFetch, notifyError]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const openCreateForm = () => {
    setEditingId(null);
    setQPrompt('');
    setQFranchise('');
    setQCategory('CHARACTERS');
    setQFormat('MULTIPLE_CHOICE');
    setQDifficulty(3);
    setQCorrect('');
    setQOpt2('');
    setQOpt3('');
    setQOpt4('');
    setQExplanation('');
    setQStatus('VERIFIED');
    setQActive(true);
    setEditorOpen(true);
  };

  const openEditForm = (q: QuizQuestionInternal) => {
    const others = q.options.filter(
      (opt) => opt.toLowerCase() !== q.correctAnswer.trim().toLowerCase()
    );
    setEditingId(q.id);
    setQPrompt(q.prompt);
    setQFranchise(q.franchise);
    setQCategory(q.category);
    setQFormat(q.format);
    setQDifficulty(q.difficulty);
    setQCorrect(q.correctAnswer);
    setQOpt2(others[0] || (q.format === 'TRUE_FALSE' ? (q.correctAnswer === 'True' ? 'False' : 'True') : ''));
    setQOpt3(others[1] || '');
    setQOpt4(others[2] || '');
    setQExplanation(q.explanation);
    setQStatus(q.verificationStatus);
    setQActive(q.active);
    setEditorOpen(true);
    setTab('bank');
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingQuestion) return;
    const options =
      qFormat === 'TRUE_FALSE'
        ? ['True', 'False']
        : [qCorrect.trim(), qOpt2.trim(), qOpt3.trim(), qOpt4.trim()].filter(Boolean);

    setSavingQuestion(true);
    try {
      const res = await authorizedFetch('/api/admin/quiz/question', {
        method: 'POST',
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          prompt: qPrompt.trim(),
          franchise: qFranchise.trim(),
          category: qCategory,
          format: qFormat,
          difficulty: qDifficulty,
          options,
          correctAnswer:
            qFormat === 'TRUE_FALSE'
              ? qCorrect.trim().toLowerCase() === 'false'
                ? 'False'
                : 'True'
              : qCorrect.trim(),
          explanation: qExplanation.trim(),
          verificationStatus: qStatus,
          active: qActive,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; question?: QuizQuestionInternal; error?: string };
      if (!res.ok) throw new Error(json.error || 'Failed to save question.');
      await recordAudit(editingId ? 'QUIZ_QUESTION_UPDATED' : 'QUIZ_QUESTION_CREATED', json.question?.id || 'question');
      notifySuccess(editingId ? 'Quiz question updated.' : 'Verified quiz question added to bank.');
      setEditorOpen(false);
      await loadSnapshot();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to save quiz question.');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleReviewDecision = async (
    questionId: string,
    decision: 'APPROVE' | 'REJECT' | 'RESOLVE_DISPUTE',
    difficulty?: QuizDifficultyLevel
  ) => {
    setReviewingId(questionId);
    try {
      const res = await authorizedFetch('/api/admin/quiz/review', {
        method: 'POST',
        body: JSON.stringify({
          questionId,
          decision,
          difficulty,
          notes:
            decision === 'APPROVE'
              ? 'Approved by ANIVORA administrator for live rotation.'
              : decision === 'REJECT'
              ? 'Rejected during administrator verification review.'
              : 'Dispute reviewed and cleared by administrator.',
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Review action failed.');
      await recordAudit(`QUIZ_REVIEW_${decision}`, questionId);
      notifySuccess(`Question ${questionId} marked ${decision.toLowerCase().replace('_', ' ')}.`);
      await loadSnapshot();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Review update failed.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleToggleActive = async (q: QuizQuestionInternal) => {
    try {
      const res = await authorizedFetch('/api/admin/quiz/question', {
        method: 'POST',
        body: JSON.stringify({
          id: q.id,
          prompt: q.prompt,
          format: q.format,
          category: q.category,
          franchise: q.franchise,
          difficulty: q.difficulty,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          verificationStatus: q.verificationStatus,
          active: !q.active,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || 'Could not toggle question status.');
      }
      await recordAudit('QUIZ_QUESTION_TOGGLED', `${q.id}:${!q.active ? 'active' : 'paused'}`);
      notifySuccess(`Question ${!q.active ? 'enabled' : 'disabled'}.`);
      await loadSnapshot();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to toggle question.');
    }
  };

  const handleGenerateAiBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generatingAi) return;
    setGeneratingAi(true);
    setAiBatchSummary(null);
    try {
      const res = await authorizedFetch('/api/admin/quiz/generate', {
        method: 'POST',
        body: JSON.stringify({
          topicOrFranchise: aiTopic.trim() || undefined,
          category: aiCategory,
          difficulty: aiDifficulty,
          format: aiFormat,
          count: aiCount,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        generated?: QuizQuestionInternal[];
        draftedCount?: number;
        filteredDuplicates?: number;
        rejectedByVerifier?: number;
      };
      if (!res.ok) throw new Error(json.error || 'AI generation batch failed.');

      const queued = json.generated?.length || 0;
      const summaryMsg = `Drafted ${json.draftedCount || 0} candidate(s) · Filtered ${json.filteredDuplicates || 0} duplicate(s) · Rejected ${json.rejectedByVerifier || 0} unverified · Queued ${queued} into Admin Review.`;
      setAiBatchSummary(summaryMsg);
      await recordAudit('QUIZ_AI_BATCH_GENERATED', `${aiCategory}:Lv${aiDifficulty}:${queued}`);
      notifySuccess(`Queued ${queued} verified-pass AI question(s) into Admin Verification Queue.`);
      await loadSnapshot();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!firebaseUser || savingConfig) return;
    setSavingConfig(true);
    try {
      const res = await authorizedFetch('/api/admin/quiz/config', {
        method: 'POST',
        body: JSON.stringify({
          xpByDifficulty: draftConfig.xpByDifficulty,
          levelThresholds: draftConfig.levelThresholds,
          streakBonusPerStep: draftConfig.streakBonusPerStep,
          streakBonusCap: draftConfig.streakBonusCap,
          perfectQuizBonusXp: draftConfig.perfectQuizBonusXp,
          dailyQuizBonusXp: draftConfig.dailyQuizBonusXp,
          questionsPerSession: draftConfig.questionsPerSession,
          timerEnabled: draftConfig.timerEnabled,
          defaultTimerSeconds: draftConfig.defaultTimerSeconds,
          enabledCategories: draftConfig.enabledCategories,
          aiGenerationEnabled: draftConfig.aiGenerationEnabled,
        }),
      });
      const json = (await res.json()) as { config?: QuizConfig; error?: string };
      if (!res.ok || !json.config) throw new Error(json.error || 'Failed to save quiz config.');

      // Persist authoritative JSON copy in Firestore /systemConfig/quiz
      try {
        await setDoc(doc(db, 'systemConfig', 'quiz'), {
          configJson: JSON.stringify(json.config),
          updatedByUid: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.WRITE, 'systemConfig/quiz');
      }

      setDraftConfig(json.config);
      await recordAudit('QUIZ_CONFIG_UPDATED', `sessions=${json.config.questionsPerSession}`);
      notifySuccess('Adaptive Quiz progression, XP rewards & categories updated cleanly.');
      await loadSnapshot();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to save quiz configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const filteredQuestions = useMemo(() => {
    if (!snapshot) return [];
    const term = search.trim().toLowerCase();
    return snapshot.questions.filter((q) => {
      if (catFilter !== 'ALL' && q.category !== catFilter) return false;
      if (diffFilter !== 'ALL' && q.difficulty !== Number(diffFilter)) return false;
      if (statusFilter === 'DISPUTED' && (q.disputedCount || 0) === 0) return false;
      if (
        statusFilter !== 'ALL' &&
        statusFilter !== 'DISPUTED' &&
        q.verificationStatus !== statusFilter
      ) {
        return false;
      }
      if (term) {
        const hay = `${q.prompt} ${q.franchise} ${q.correctAnswer} ${q.id}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [snapshot, search, catFilter, diffFilter, statusFilter]);

  const reviewQueue = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.questions.filter(
      (q) => q.verificationStatus === 'PENDING_REVIEW' || (q.disputedCount || 0) > 0
    );
  }, [snapshot]);

  const stats = snapshot?.stats;

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'overview', label: 'Overview & Repetition' },
              { id: 'bank', label: `Question Bank (${stats?.totalBankQuestions ?? 0})` },
              {
                id: 'ai_review',
                label: `AI Generation & Queue (${(stats?.pendingReviewQuestions ?? 0) + (stats?.disputedQuestions ?? 0)})`,
              },
              { id: 'config', label: 'XP, Levels & Rules' },
            ] as { id: QuizAdminTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'bg-[#171720] text-[#A1A1AA] hover:text-[#F5F5F7] border border-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Question
          </button>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs font-medium text-[#F5F5F7] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Add / Edit Question Panel */}
      {editorOpen && (
        <form
          onSubmit={(e) => void handleSaveQuestion(e)}
          className="bg-[#101018] border border-[#E21B3C]/35 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <h2 className="font-display text-base font-semibold text-[#F5F5F7] flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-[#FF3655]" />
              {editingId ? `Edit Question · ${editingId}` : 'Create Verified Quiz Question'}
            </h2>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-[#A1A1AA]">Franchise / Series</span>
              <input
                type="text"
                required
                value={qFranchise}
                onChange={(e) => setQFranchise(e.target.value)}
                placeholder="e.g. Fullmetal Alchemist"
                className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#A1A1AA]">Category</span>
              <select
                value={qCategory}
                onChange={(e) => setQCategory(e.target.value as QuizCategory)}
                className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
              >
                {QUIZ_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#A1A1AA]">Question Format</span>
              <select
                value={qFormat}
                onChange={(e) => setQFormat(e.target.value as QuizQuestionFormat)}
                className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
              >
                {ALL_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {QUESTION_FORMAT_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#A1A1AA]">Difficulty Level (1–10)</span>
              <select
                value={qDifficulty}
                onChange={(e) => setQDifficulty(Number(e.target.value) as QuizDifficultyLevel)}
                className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
              >
                {DIFFICULTY_LEVELS.map((d) => (
                  <option key={d.level} value={d.level}>
                    Lv.{d.level} · {d.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-[#A1A1AA]">Question Prompt</span>
            <textarea
              required
              rows={2}
              value={qPrompt}
              onChange={(e) => setQPrompt(e.target.value)}
              placeholder="Write a clear, unambiguous anime lore question..."
              className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
            />
          </label>

          {qFormat === 'TRUE_FALSE' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Canonical Answer</span>
                <select
                  value={qCorrect.toLowerCase() === 'false' ? 'False' : 'True'}
                  onChange={(e) => setQCorrect(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                >
                  <option value="True">True</option>
                  <option value="False">False</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Verification Status</span>
                <select
                  value={qStatus}
                  onChange={(e) => setQStatus(e.target.value as QuestionVerificationStatus)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                >
                  <option value="VERIFIED">VERIFIED (Live)</option>
                  <option value="PENDING_REVIEW">PENDING_REVIEW (Hidden)</option>
                  <option value="REJECTED">REJECTED (Disabled)</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] text-emerald-400">Correct Answer (Canonical)</span>
                <input
                  type="text"
                  required
                  value={qCorrect}
                  onChange={(e) => setQCorrect(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-emerald-500/35 text-xs text-[#F5F5F7]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Plausible Distractor #1</span>
                <input
                  type="text"
                  required
                  value={qOpt2}
                  onChange={(e) => setQOpt2(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Plausible Distractor #2</span>
                <input
                  type="text"
                  required
                  value={qOpt3}
                  onChange={(e) => setQOpt3(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Plausible Distractor #3</span>
                <input
                  type="text"
                  required
                  value={qOpt4}
                  onChange={(e) => setQOpt4(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <label className="block space-y-1 md:col-span-2">
              <span className="text-[11px] text-[#A1A1AA]">Post-Answer Explanation</span>
              <input
                type="text"
                required
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                placeholder="Explain why the correct answer is right..."
                className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-[#F5F5F7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={qActive}
                  onChange={(e) => setQActive(e.target.checked)}
                  className="accent-[#E21B3C]"
                />
                Active in Rotation
              </label>
              <button
                type="submit"
                disabled={savingQuestion}
                className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50"
              >
                {savingQuestion ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Question'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 1: OVERVIEW & REPETITION */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4">
              <p className="text-xs text-[#A1A1AA]">Verified Active Bank</p>
              <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
                {stats?.verifiedActiveQuestions ?? 0}
              </p>
              <p className="text-[11px] text-[#A1A1AA] mt-1">
                of {stats?.totalBankQuestions ?? 0} total records
              </p>
            </div>
            <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4">
              <p className="text-xs text-[#A1A1AA]">Pending AI Review</p>
              <p className="font-display text-2xl font-bold text-[#FF3655] tabular-nums mt-1">
                {stats?.pendingReviewQuestions ?? 0}
              </p>
              <p className="text-[11px] text-[#A1A1AA] mt-1">
                Never served until approved
              </p>
            </div>
            <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4">
              <p className="text-xs text-[#A1A1AA]">Disputed Flags</p>
              <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
                {stats?.disputedQuestions ?? 0}
              </p>
              <p className="text-[11px] text-[#A1A1AA] mt-1">
                Flagged by players for audit
              </p>
            </div>
            <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4">
              <p className="text-xs text-[#A1A1AA]">Global Avg Accuracy</p>
              <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
                {stats?.avgAccuracyPct ?? 0}%
              </p>
              <p className="text-[11px] text-[#A1A1AA] mt-1 tabular-nums">
                {stats?.totalAttemptsRecorded ?? 0} sessions · {stats?.totalPlayersTracked ?? 0} players
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Category Coverage */}
            <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                  Category Coverage & Popularity
                </h2>
                <span className="text-[11px] text-[#A1A1AA]">11 Topics</span>
              </div>

              <MiniBarChart
                data={(snapshot?.categoryDistribution || []).map((c) => ({
                  label: c.label.slice(0, 5),
                  value: c.bankCount,
                  hint: `${c.bankCount} verified · ${c.userAnswers} answers`,
                }))}
                emptyText="Loading category bank distribution..."
              />

              <div className="space-y-1.5 pt-2">
                {(snapshot?.categoryDistribution || []).map((c) => (
                  <div
                    key={c.category}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-[#171720] border border-white/[0.06]"
                  >
                    <span className="text-[#F5F5F7] font-medium">
                      {c.label}
                      <span className="text-[#A1A1AA] font-normal ml-2">
                        · {c.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                      {c.bankCount} Qs · {c.userAnswers} ans ({c.accuracyPct}%)
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Most Presented / Repetition Monitor */}
            <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                  Repetition & Dispute Monitor
                </h2>
                <span className="text-[11px] text-[#A1A1AA]">Top Presented</span>
              </div>

              {!snapshot?.repetitionStats.length ? (
                <div className="rounded-lg bg-[#171720] border border-white/[0.06] p-8 text-center text-xs text-[#A1A1AA]">
                  No quiz presentations recorded yet in this runtime window.
                </div>
              ) : (
                <div className="space-y-2">
                  {snapshot.repetitionStats.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-[#171720] border border-white/[0.06] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-[#F5F5F7] line-clamp-2">{item.prompt}</p>
                        {item.disputedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleReviewDecision(item.id, 'RESOLVE_DISPUTE')}
                            className="px-2 py-1 rounded bg-[#230910] border border-[#E21B3C]/40 text-[10px] font-mono text-[#FF3655] shrink-0"
                          >
                            {item.disputedCount} Flag(s) · Clear
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums">
                        {item.franchise} · Lv.{item.difficulty} · Shown {item.timesPresented}x · Pass {item.correctRatePct}%
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: QUESTION BANK */}
      {tab === 'bank' && (
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="relative block">
              <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search prompt, franchise, answer..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
              />
            </label>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
            >
              <option value="ALL">All Categories (11)</option>
              {QUIZ_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={diffFilter}
              onChange={(e) => setDiffFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
            >
              <option value="ALL">All Difficulties (Lv.1–10)</option>
              {DIFFICULTY_LEVELS.map((d) => (
                <option key={d.level} value={d.level}>
                  Lv.{d.level} · {d.title}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
            >
              <option value="ALL">All Statuses</option>
              <option value="VERIFIED">VERIFIED (Live)</option>
              <option value="PENDING_REVIEW">PENDING_REVIEW</option>
              <option value="REJECTED">REJECTED</option>
              <option value="DISPUTED">DISPUTED ONLY</option>
            </select>
          </div>

          <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums">
            Showing {filteredQuestions.length} of {snapshot?.questions.length ?? 0} questions
          </p>

          <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
            {filteredQuestions.map((q) => (
              <div
                key={q.id}
                className="p-4 rounded-lg bg-[#171720] border border-white/[0.07] space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="text-[11px] font-mono text-[#A1A1AA]">
                      {q.id} · {q.franchise} · {q.category} · Lv.{q.difficulty} · {QUESTION_FORMAT_LABELS[q.format]} ·{' '}
                      <span
                        className={
                          q.verificationStatus === 'VERIFIED'
                            ? 'text-emerald-400'
                            : q.verificationStatus === 'PENDING_REVIEW'
                            ? 'text-amber-300'
                            : 'text-[#FF3655]'
                        }
                      >
                        {q.verificationStatus}
                      </span>
                      {!q.active && ' · PAUSED'}
                      {(q.disputedCount || 0) > 0 && ` · ${q.disputedCount} DISPUTE(S)`}
                    </p>
                    <p className="text-xs font-medium text-[#F5F5F7]">{q.prompt}</p>
                    <p className="text-[11px] text-emerald-400">
                      Answer: {q.correctAnswer}
                      <span className="text-[#A1A1AA]">
                        {' '}
                        · Options: {q.options.filter((o) => o !== q.correctAnswer).join(' | ')}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(q)}
                      className="px-2.5 py-1.5 rounded bg-[#101018] hover:bg-[#1E1E2A] border border-white/10 text-[11px] text-[#F5F5F7]"
                    >
                      Edit
                    </button>
                    {q.verificationStatus !== 'VERIFIED' && (
                      <button
                        type="button"
                        disabled={reviewingId === q.id}
                        onClick={() => void handleReviewDecision(q.id, 'APPROVE')}
                        className="px-2.5 py-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-[11px] text-emerald-300"
                      >
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(q)}
                      className="px-2.5 py-1.5 rounded bg-[#101018] hover:bg-[#1E1E2A] border border-white/10 text-[11px] text-[#A1A1AA] hover:text-[#F5F5F7]"
                    >
                      {q.active ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: AI GENERATION & VERIFICATION QUEUE */}
      {tab === 'ai_review' && (
        <div className="space-y-6">
          <div className="bg-[#101018] border border-[#E21B3C]/30 rounded-xl p-4 flex items-start gap-3 text-xs text-[#A1A1AA]">
            <Sparkles className="w-4 h-4 text-[#FF3655] shrink-0 mt-0.5" />
            <p>
              <strong className="text-[#F5F5F7]">Verification Gate Enforced:</strong> Gemini generates candidate questions and runs a secondary independent fact-check pass. Passing items strictly enter{' '}
              <span className="font-mono text-[#F5F5F7]">PENDING_REVIEW</span> and are{' '}
              <strong className="text-[#F5F5F7]">never shown to players</strong> until an administrator clicks Approve.
            </p>
          </div>

          <form
            onSubmit={(e) => void handleGenerateAiBatch(e)}
            className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-[#F5F5F7] flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-[#FF3655]" />
              Generate & Fact-Check New AI Question Batch
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="block space-y-1 lg:col-span-2">
                <span className="text-[11px] text-[#A1A1AA]">Anime Franchise / Topic (Optional)</span>
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="e.g. Jujutsu Kaisen, Studio Bones, Cyberpunks..."
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Category</span>
                <select
                  value={aiCategory}
                  onChange={(e) => setAiCategory(e.target.value as QuizCategory)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                >
                  {QUIZ_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Target Difficulty</span>
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(Number(e.target.value) as QuizDifficultyLevel)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                >
                  {DIFFICULTY_LEVELS.map((d) => (
                    <option key={d.level} value={d.level}>
                      Lv.{d.level} · {d.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-[#A1A1AA]">Format</span>
                <select
                  value={aiFormat}
                  onChange={(e) => setAiFormat(e.target.value as QuizQuestionFormat)}
                  className="w-full px-3 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                >
                  {ALL_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {QUESTION_FORMAT_LABELS[f]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                <span>Batch Size:</span>
                <select
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="submit"
                disabled={generatingAi}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50"
              >
                <Sparkles className={`w-3.5 h-3.5 ${generatingAi ? 'animate-spin' : ''}`} />
                {generatingAi ? 'Drafting & Fact-Checking...' : 'Generate & Verify Batch'}
              </button>
            </div>

            {aiBatchSummary && (
              <div className="rounded-lg bg-[#171720] border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-300">
                {aiBatchSummary}
              </div>
            )}
          </form>

          {/* Pending Review & Disputed Queue */}
          <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Verification & Dispute Review Queue ({reviewQueue.length})
            </h3>

            {reviewQueue.length === 0 ? (
              <div className="rounded-lg bg-[#171720] border border-white/[0.06] p-8 text-center text-xs text-[#A1A1AA]">
                All questions are reviewed and zero pending AI drafts or player disputes remain.
              </div>
            ) : (
              <div className="space-y-3">
                {reviewQueue.map((q) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-lg bg-[#171720] border border-white/10 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-[#FF3655]">
                        {q.verificationStatus} · {q.sourceType} · {q.franchise} · Lv.{q.difficulty}
                        {(q.disputedCount || 0) > 0 && ` · ${q.disputedCount} PLAYER FLAG(S)`}
                      </span>
                      <span className="text-[#A1A1AA]">{q.id}</span>
                    </div>

                    <p className="text-sm font-medium text-[#F5F5F7]">{q.prompt}</p>
                    <p className="text-xs text-emerald-400">
                      Canonical: {q.correctAnswer}
                      <span className="text-[#A1A1AA]">
                        {' '}
                        · Distractors: {q.options.filter((o) => o !== q.correctAnswer).join(' | ')}
                      </span>
                    </p>
                    <p className="text-xs text-[#A1A1AA]">Explanation: {q.explanation}</p>
                    {q.verificationNotes && (
                      <p className="text-[11px] text-[#A1A1AA] italic">QA Note: {q.verificationNotes}</p>
                    )}
                    {q.disputeReasons && q.disputeReasons.length > 0 && (
                      <div className="rounded bg-[#230910] border border-[#E21B3C]/30 p-2 text-[11px] text-[#FF3655] space-y-0.5">
                        <p className="font-semibold flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Player Dispute Notes:
                        </p>
                        {q.disputeReasons.map((r, idx) => (
                          <p key={idx}>{r}</p>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={reviewingId === q.id}
                        onClick={() => void handleReviewDecision(q.id, 'APPROVE')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-xs text-emerald-300"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve & Go Live
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#101018] hover:bg-[#1E1E2A] border border-white/10 text-xs text-[#F5F5F7]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Before Approving
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === q.id}
                        onClick={() => void handleReviewDecision(q.id, 'REJECT')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#230910] hover:bg-[#E21B3C]/30 border border-[#E21B3C]/40 text-xs text-[#FF3655]"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      {(q.disputedCount || 0) > 0 && q.verificationStatus === 'VERIFIED' && (
                        <button
                          type="button"
                          disabled={reviewingId === q.id}
                          onClick={() => void handleReviewDecision(q.id, 'RESOLVE_DISPUTE')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#101018] border border-white/15 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Dismiss Flags
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: PROGRESSION, XP & CATEGORY CONFIG */}
      {tab === 'config' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* XP Per Difficulty Level */}
            <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#FF3655]" />
                <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                  XP Rewards by Difficulty (Levels 1–10)
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DIFFICULTY_LEVELS.map((tier) => (
                  <label
                    key={tier.level}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#171720] border border-white/[0.06] text-xs"
                  >
                    <span className="text-[#F5F5F7] truncate">
                      <span className="font-mono text-[#FF3655] mr-1.5">Lv.{tier.level}</span>
                      {tier.title}
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={2000}
                      value={draftConfig.xpByDifficulty[tier.level] ?? tier.defaultXp}
                      onChange={(e) => {
                        const val = Number(e.target.value) || tier.defaultXp;
                        setDraftConfig((prev) => ({
                          ...prev,
                          xpByDifficulty: {
                            ...prev.xpByDifficulty,
                            [tier.level]: val,
                          },
                        }));
                      }}
                      className="w-20 px-2 py-1 rounded bg-[#101018] border border-white/10 text-right font-mono text-xs text-[#F5F5F7] tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </section>

            {/* Level Thresholds */}
            <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                Cumulative Level XP Thresholds (1–10)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DIFFICULTY_LEVELS.map((tier, idx) => (
                  <label
                    key={tier.level}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#171720] border border-white/[0.06] text-xs"
                  >
                    <span className="text-[#F5F5F7] truncate">Rank {tier.level} · {tier.title}</span>
                    <input
                      type="number"
                      disabled={idx === 0}
                      min={0}
                      max={500000}
                      value={draftConfig.levelThresholds[idx] ?? 0}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setDraftConfig((prev) => {
                          const next = [...prev.levelThresholds];
                          next[idx] = val;
                          return { ...prev, levelThresholds: next };
                        });
                      }}
                      className="w-24 px-2 py-1 rounded bg-[#101018] border border-white/10 text-right font-mono text-xs text-[#F5F5F7] tabular-nums disabled:opacity-50"
                    />
                  </label>
                ))}
              </div>
            </section>
          </div>

          {/* Bonus Mechanics + Categories */}
          <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-5">
            <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
              Session Mechanics, Streak Bonuses & Enabled Categories
            </h2>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <label className="space-y-1 block">
                <span className="text-[11px] text-[#A1A1AA]">Qs / Session</span>
                <input
                  type="number"
                  min={4}
                  max={12}
                  value={draftConfig.questionsPerSession}
                  onChange={(e) =>
                    setDraftConfig((p) => ({ ...p, questionsPerSession: Number(e.target.value) || 8 }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-mono text-[#F5F5F7]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[11px] text-[#A1A1AA]">Timer Sec</span>
                <input
                  type="number"
                  min={12}
                  max={90}
                  value={draftConfig.defaultTimerSeconds}
                  onChange={(e) =>
                    setDraftConfig((p) => ({ ...p, defaultTimerSeconds: Number(e.target.value) || 25 }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-mono text-[#F5F5F7]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[11px] text-[#A1A1AA]">Streak Step XP</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={draftConfig.streakBonusPerStep}
                  onChange={(e) =>
                    setDraftConfig((p) => ({ ...p, streakBonusPerStep: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-mono text-[#F5F5F7]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[11px] text-[#A1A1AA]">Streak Cap XP</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={draftConfig.streakBonusCap}
                  onChange={(e) =>
                    setDraftConfig((p) => ({ ...p, streakBonusCap: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-mono text-[#F5F5F7]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[11px] text-[#A1A1AA]">Perfect Run XP</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={draftConfig.perfectQuizBonusXp}
                  onChange={(e) =>
                    setDraftConfig((p) => ({ ...p, perfectQuizBonusXp: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-mono text-[#F5F5F7]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[11px] text-[#A1A1AA]">Daily Bonus XP</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={draftConfig.dailyQuizBonusXp}
                  onChange={(e) =>
                    setDraftConfig((p) => ({ ...p, dailyQuizBonusXp: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-mono text-[#F5F5F7]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-[#F5F5F7]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.timerEnabled}
                  onChange={(e) => setDraftConfig((p) => ({ ...p, timerEnabled: e.target.checked }))}
                  className="accent-[#E21B3C]"
                />
                Enable Per-Question Countdown Timer
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.aiGenerationEnabled}
                  onChange={(e) =>
                    setDraftConfig((p) => ({ ...p, aiGenerationEnabled: e.target.checked }))
                  }
                  className="accent-[#E21B3C]"
                />
                Enable Dynamic Catalogue Expansion & AI Batch Pipeline
              </label>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-[#A1A1AA]">Active Quiz Categories</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {QUIZ_CATEGORIES.map((c) => {
                  const enabled = draftConfig.enabledCategories.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setDraftConfig((prev) => {
                          const exists = prev.enabledCategories.includes(c.id);
                          if (exists && prev.enabledCategories.length <= 1) return prev;
                          return {
                            ...prev,
                            enabledCategories: exists
                              ? prev.enabledCategories.filter((id) => id !== c.id)
                              : [...prev.enabledCategories, c.id],
                          };
                        });
                      }}
                      className={`px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                        enabled
                          ? 'bg-[#B11226]/20 border-[#E21B3C]/50 text-[#F5F5F7]'
                          : 'bg-[#171720] border-white/[0.06] text-[#A1A1AA]'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span>{c.label}</span>
                        {enabled && <CheckCircle2 className="w-3.5 h-3.5 text-[#FF3655]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void handleSaveConfig()}
                className="px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50"
              >
                {savingConfig ? 'Saving & Publishing...' : 'Save & Publish Quiz Configuration'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
