import React, { useEffect, useState } from 'react';
import { Crown, Sparkles, Send, RotateCcw, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getTierDefinition } from '../shared/entitlements';
import { MediaCard } from './MediaCard';
import type { MediaSummary } from '../types/anivora';

type AiMode =
  | 'RECOMMEND'
  | 'SIMILAR'
  | 'MOOD'
  | 'HIDDEN_GEMS'
  | 'DAILY'
  | 'COMPARE'
  | 'SEARCH';

interface AiCompanionViewProps {
  onSelectMedia: (media: MediaSummary) => void;
  onQuickSave: (media: MediaSummary) => void;
}

const MODES: { id: AiMode; label: string; promptExample: string }[] = [
  {
    id: 'RECOMMEND',
    label: 'Personalized',
    promptExample: 'Find me a dark fantasy anime with excellent storytelling and interesting characters.',
  },
  {
    id: 'MOOD',
    label: 'Mood Discovery',
    promptExample: 'Something atmospheric and contemplative for a quiet rainy night.',
  },
  {
    id: 'SIMILAR',
    label: 'Similar Anime',
    promptExample: 'Anime with tactical mind games and high-stakes tension like Death Note or Code Geass.',
  },
  {
    id: 'HIDDEN_GEMS',
    label: 'Hidden Gems',
    promptExample: 'Underrated sci-fi or mystery series with strong writing.',
  },
  {
    id: 'DAILY',
    label: 'Daily Pick',
    promptExample: 'Curate today’s standout seasonal or classic picks.',
  },
  {
    id: 'COMPARE',
    label: 'Compare Titles',
    promptExample: 'Compare Frieren and Vinland Saga on pacing, themes, and character growth.',
  },
  {
    id: 'SEARCH',
    label: 'Natural Search',
    promptExample: 'Mecha anime with political intrigue and grounded animation.',
  },
];

interface AiResponseState {
  summary: string;
  reasoning: string;
  recommendations: { media: MediaSummary; whyItFits: string }[];
  groundedSource: string;
}

interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

export function AiCompanionView({ onSelectMedia, onQuickSave }: AiCompanionViewProps) {
  const {
    kidsMode,
    library,
    isAdmin,
    systemSettings,
    effectiveTier,
    entitlement,
    openUpgradeModal,
    refreshEntitlement,
    getIdToken,
  } = useAuth();
  const [mode, setMode] = useState<AiMode>('RECOMMEND');
  const [prompt, setPrompt] = useState(MODES[0].promptExample);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [result, setResult] = useState<AiResponseState | null>(null);
  const [history, setHistory] = useState<HistoryTurn[]>([]);
  const defaultAiLimit =
    entitlement?.limits.aiCompanionDailyLimit ??
    getTierDefinition(effectiveTier).limits.aiCompanionDailyLimit;
  const [quotaState, setQuotaState] = useState<{ usedToday: number; limit: number }>({
    usedToday: entitlement?.usage.aiUsedToday ?? 0,
    limit: defaultAiLimit,
  });

  useEffect(() => {
    setQuotaState({
      usedToday: entitlement?.usage.aiUsedToday ?? 0,
      limit:
        entitlement?.limits.aiCompanionDailyLimit ??
        getTierDefinition(effectiveTier).limits.aiCompanionDailyLimit,
    });
  }, [
    effectiveTier,
    entitlement?.usage.aiUsedToday,
    entitlement?.limits.aiCompanionDailyLimit,
  ]);

  if (!systemSettings.aiCompanionEnabled && !isAdmin) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-3">
        <Sparkles className="w-9 h-9 text-[#E21B3C] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">AI Companion Paused</h1>
        <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
          ANIVORA Anime Companion is temporarily disabled by platform administrators.
        </p>
      </div>
    );
  }

  const libraryKeys = new Set(library.map((l) => `${l.mediaType}_${l.mediaId}`));

  const runQuery = async (queryText: string) => {
    const cleanQuery = queryText.trim();
    if (cleanQuery.length < 2 || loading) return;
    setLoading(true);
    setError(null);
    setLimitReached(false);

    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/companion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: cleanQuery,
          mode,
          kidsSafe: kidsMode,
          libraryTitles: library.slice(0, 12).map((l) => l.title),
          history: history.slice(-6),
        }),
      });
      const data = (await res.json()) as AiResponseState & {
        error?: string;
        code?: string;
        usedToday?: number;
        limit?: number;
        quota?: { usedToday: number; limit: number; remaining: number };
      };
      if (!res.ok) {
        if (typeof data.usedToday === 'number' && typeof data.limit === 'number') {
          setQuotaState({ usedToday: data.usedToday, limit: data.limit });
        }
        if (res.status === 429 || data.code === 'AI_LIMIT_REACHED') {
          setLimitReached(true);
          const nextTier =
            effectiveTier === 'FREE'
              ? 'BASIC'
              : effectiveTier === 'BASIC'
              ? 'PREMIUM'
              : 'ULTIMATE';
          openUpgradeModal({
            title: 'Daily AI Companion Quota Reached',
            message:
              data.error ||
              `You reached your daily limit on the ${effectiveTier} plan. Upgrade to ${nextTier} for higher daily curation capacity.`,
            currentTier: effectiveTier,
            requiredTier: nextTier,
            reasonCode: 'AI_LIMIT_REACHED',
          });
        }
        throw new Error(data.error || 'AI Companion failed to respond.');
      }
      if (data.quota) {
        setQuotaState({ usedToday: data.quota.usedToday, limit: data.quota.limit });
      }
      void refreshEntitlement();
      setResult(data);
      setHistory((prev) => [
        ...prev.slice(-4),
        { role: 'user', text: cleanQuery },
        { role: 'model', text: data.summary },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Companion.');
    } finally {
      setLoading(false);
    }
  };

  const submitQuery = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await runQuery(prompt);
  };

  const resetConversation = () => {
    setHistory([]);
    setResult(null);
    setError(null);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-white/[0.06] pb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#FF3655] text-xs font-medium mb-1">
            <Sparkles className="w-4 h-4" />
            Catalogue-Grounded Curation
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F5F7]">
            ANIVORA Anime Companion
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Ask in natural language. Every recommendation is verified directly against live ANIVORA catalogue metadata—zero invented titles or stats.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="px-3 py-1.5 rounded-lg bg-[#101018] border border-white/10 text-xs text-[#A1A1AA] font-mono tabular-nums">
            {effectiveTier} · {quotaState.usedToday} / {quotaState.limit} daily queries
          </span>
          {(result || history.length > 0) && (
            <button
              type="button"
              onClick={resetConversation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101018] hover:bg-[#171720] border border-white/10 text-xs text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Session
            </button>
          )}
        </div>
      </div>

      {/* Mode Selector */}
      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMode(m.id);
              setPrompt(m.promptExample);
              setError(null);
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === m.id
                ? 'bg-[#B11226] text-[#F5F5F7]'
                : 'bg-[#101018] border border-white/[0.07] text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Prompt Form */}
      <form onSubmit={submitQuery} className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 space-y-3">
        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void runQuery(prompt);
            }
          }}
          placeholder="Describe your ideal mood, genre blend, manga/anime preference, or titles to compare... (Enter to send)"
          className="w-full bg-[#171720] border border-white/10 rounded-lg p-3.5 text-sm text-[#F5F5F7] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E21B3C]"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#A1A1AA]">
            {kidsMode
              ? 'Kids Safe filter active · Adult and mature horror/ecchi titles excluded'
              : library.length > 0
              ? `Using ${Math.min(12, library.length)} titles from your personal library as taste context`
              : 'Track titles in your library to personalize recommendations further'}
          </p>
          <button
            type="submit"
            disabled={loading || prompt.trim().length < 2}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-sm font-medium text-[#F5F5F7] transition-colors"
          >
            <Send className="w-4 h-4" />
            {loading ? 'Curating...' : result ? 'Ask Follow-Up' : 'Ask Companion'}
          </button>
        </div>
      </form>

      {error && (
        <div className="bg-[#230910] border border-[#E21B3C]/50 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[#F5F5F7]">
          <span>{error}</span>
          <div className="flex items-center gap-2 shrink-0">
            {limitReached && (
              <button
                type="button"
                onClick={() => {
                  const nextTier =
                    effectiveTier === 'FREE'
                      ? 'BASIC'
                      : effectiveTier === 'BASIC'
                      ? 'PREMIUM'
                      : 'ULTIMATE';
                  openUpgradeModal({
                    title: 'Increase Daily AI Capacity',
                    message: error,
                    currentTier: effectiveTier,
                    requiredTier: nextTier,
                    reasonCode: 'AI_LIMIT_REACHED',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
              >
                <Crown className="w-3.5 h-3.5" />
                Upgrade Plan
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => void runQuery(prompt)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#171720] border border-white/15 hover:border-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Retry
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Curating recommendations">
          <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-3">
            <div className="h-3 w-44 rounded bg-[#E21B3C]/30" />
            <div className="h-5 w-3/4 rounded bg-white/10" />
            <div className="h-3.5 w-full rounded bg-white/[0.06]" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((slot) => (
              <div
                key={slot}
                className="bg-[#101018] border border-white/[0.07] rounded-xl p-4 flex gap-4"
              >
                <div className="w-28 h-40 rounded-lg bg-white/[0.06] shrink-0" />
                <div className="flex-1 space-y-2.5 py-1">
                  <div className="h-4 w-5/6 rounded bg-white/10" />
                  <div className="h-3 w-2/3 rounded bg-white/[0.06]" />
                  <div className="h-3 w-full rounded bg-white/[0.05]" />
                  <div className="h-3 w-4/5 rounded bg-white/[0.05]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {!loading && result && (
        <div className="space-y-6">
          <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-2">
            <p className="text-xs font-medium text-[#FF3655]">{result.groundedSource}</p>
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              {result.summary}
            </h2>
            {result.reasoning && (
              <p className="text-sm text-[#A1A1AA] leading-relaxed">{result.reasoning}</p>
            )}
          </div>

          {result.recommendations.length === 0 ? (
            <div className="bg-[#101018] border border-white/[0.07] rounded-xl p-6 text-sm text-[#A1A1AA]">
              No matching titles were returned for that specific filter combination. Try refining your prompt or adjusting Kids Mode.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {result.recommendations.map(({ media, whyItFits }) => (
                <div
                  key={`${media.type}-${media.id}`}
                  className="bg-[#101018] border border-white/[0.07] rounded-xl p-4 flex gap-4"
                >
                  <div className="w-28 shrink-0">
                    <MediaCard
                      media={media}
                      onSelect={onSelectMedia}
                      onQuickSave={onQuickSave}
                      inLibrary={libraryKeys.has(`${media.type}_${media.id}`)}
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <button
                      type="button"
                      onClick={() => onSelectMedia(media)}
                      className="text-left font-display text-base font-semibold text-[#F5F5F7] hover:text-[#FF3655] line-clamp-2"
                    >
                      {media.title}
                    </button>
                    <p className="text-xs text-[#A1A1AA] tabular-nums">
                      {media.type === 'MANGA' ? 'Manga' : 'Anime'} · {media.seasonYear || '—'} ·{' '}
                      {media.averageScore ? `${media.averageScore}%` : 'Unscored'}
                      {media.episodes ? ` · ${media.episodes} eps` : media.chapters ? ` · ${media.chapters} ch` : ''}
                    </p>
                    <p className="text-xs text-[#F5F5F7]/90 leading-relaxed">{whyItFits}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
