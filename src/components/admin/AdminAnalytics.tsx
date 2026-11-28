import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpen, Calendar, Crown, Download, Film, MessageSquare, TrendingUp } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { HomeCatalogueResponse } from '../../types/anivora';
import type { AdminContextShared, ChartDatum, PaymentsPayload } from './adminTypes';
import { MiniBarChart, downloadTextFile, escapeCsv, toMillis } from './adminTypes';

type RangeKey = '7D' | '30D' | '90D' | 'ALL';

interface MonthlyTrendRow {
  monthKey: string;
  monthLabel: string;
  newRegistrations: number;
  cumulativeUsers: number;
  activeUsers: number;
  totalPosts: number;
  reviews: number;
  discussions: number;
  polls: number;
  postReactions: number;
  watchParties: number;
  totalEngagementActions: number;
}

function toMonthKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString([], { month: 'short', year: 'numeric' });
}

export function AdminAnalytics({ shared }: { shared: AdminContextShared }) {
  const { authReady, firebaseUser, isAdmin, isPrimaryAdmin, getIdToken } = useAuth();
  const { users, posts, parties, catalogTitles, catalogUnitsByTitle, recordAudit, notifySuccess } = shared;

  const [range, setRange] = useState<RangeKey>('30D');
  const [catalogue, setCatalogue] = useState<HomeCatalogueResponse | null>(null);
  const [payments, setPayments] = useState<PaymentsPayload | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/catalogue/home?kids=false')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active) setCatalogue(d as HomeCatalogueResponse | null);
      })
      .catch(() => {
        if (active) setCatalogue(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin) {
      setPayments(null);
      return;
    }

    let active = true;
    void (async () => {
      try {
        let token = await getIdToken();
        if (!token) token = await getIdToken(true);
        if (!token || !active) return;

        let res = await fetch('/api/admin/payments', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          const refreshed = await getIdToken(true);
          if (refreshed && active) {
            res = await fetch('/api/admin/payments', {
              headers: { Authorization: `Bearer ${refreshed}` },
            });
          }
        }
        if (!active) return;
        if (res.status === 403 && !isPrimaryAdmin) {
          setPayments(null);
          return;
        }
        if (res.ok) {
          setPayments((await res.json()) as PaymentsPayload);
        }
      } catch {
        // Non-fatal in analytics summary
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, firebaseUser?.uid, isAdmin, isPrimaryAdmin, getIdToken]);

  const now = Date.now();
  const cutoffMs = useMemo(() => {
    if (range === '7D') return now - 7 * 24 * 60 * 60 * 1000;
    if (range === '30D') return now - 30 * 24 * 60 * 60 * 1000;
    if (range === '90D') return now - 90 * 24 * 60 * 60 * 1000;
    return 0;
  }, [range, now]);

  const usersInRange = useMemo(
    () =>
      users.filter((u) => {
        const ms = toMillis(u.createdAt);
        return range === 'ALL' ? true : ms >= cutoffMs;
      }),
    [users, range, cutoffMs]
  );

  const postsInRange = useMemo(
    () =>
      posts.filter((p) => {
        const ms = toMillis(p.createdAt);
        return range === 'ALL' ? true : ms >= cutoffMs;
      }),
    [posts, range, cutoffMs]
  );

  const registrationTrend = useMemo<ChartDatum[]>(() => {
    const bucketCount = range === '7D' ? 7 : range === '30D' ? 10 : 12;
    const spanMs =
      range === '7D'
        ? 7 * 24 * 60 * 60 * 1000
        : range === '30D'
        ? 30 * 24 * 60 * 60 * 1000
        : 90 * 24 * 60 * 60 * 1000;
    const startMs = now - spanMs;
    const stepMs = spanMs / bucketCount;
    const out: ChartDatum[] = [];

    for (let i = 0; i < bucketCount; i += 1) {
      const bStart = startMs + i * stepMs;
      const bEnd = bStart + stepMs;
      const count = users.filter((u) => {
        const ms = toMillis(u.createdAt);
        return ms >= bStart && ms < bEnd;
      }).length;
      out.push({
        label: new Date(bStart).toLocaleDateString([], { month: 'numeric', day: 'numeric' }),
        value: count,
      });
    }
    return out;
  }, [users, range, now]);

  const communityTrend = useMemo<ChartDatum[]>(() => {
    const reviews = postsInRange.filter((p) => p.kind === 'REVIEW').length;
    const discussions = postsInRange.filter((p) => p.kind === 'DISCUSSION').length;
    const polls = postsInRange.filter((p) => p.kind === 'POLL').length;
    return [
      { label: 'Reviews', value: reviews },
      { label: 'Discussions', value: discussions },
      { label: 'Polls', value: polls },
    ];
  }, [postsInRange]);

  const monthlyTrends = useMemo<MonthlyTrendRow[]>(() => {
    const nowDate = new Date(now);
    const monthsToShow = range === '7D' || range === '30D' ? 6 : 12;

    const monthKeysSet = new Set<string>();
    for (let i = monthsToShow - 1; i >= 0; i -= 1) {
      const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
      monthKeysSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    if (range === 'ALL') {
      for (const u of users) {
        const ms = toMillis(u.createdAt);
        if (ms > 0) monthKeysSet.add(toMonthKey(ms));
        const ums = toMillis(u.updatedAt);
        if (ums > 0) monthKeysSet.add(toMonthKey(ums));
      }
      for (const p of posts) {
        const ms = toMillis(p.createdAt);
        if (ms > 0) monthKeysSet.add(toMonthKey(ms));
      }
      for (const pt of parties) {
        const ms = toMillis(pt.createdAt);
        if (ms > 0) monthKeysSet.add(toMonthKey(ms));
      }
    }

    const sortedKeys = Array.from(monthKeysSet).sort();
    const earliestDisplayedKey = sortedKeys[0] ?? toMonthKey(now);
    let runningTotalUsers = users.filter((u) => {
      const ms = toMillis(u.createdAt);
      return ms > 0 && toMonthKey(ms) < earliestDisplayedKey;
    }).length;

    return sortedKeys.map((monthKey) => {
      const newRegistrations = users.filter((u) => {
        const ms = toMillis(u.createdAt);
        return ms > 0 && toMonthKey(ms) === monthKey;
      }).length;
      runningTotalUsers += newRegistrations;

      const activeUsers = users.filter((u) => {
        const ms = toMillis(u.updatedAt);
        return ms > 0 && toMonthKey(ms) === monthKey;
      }).length;

      const monthPosts = posts.filter((p) => {
        const ms = toMillis(p.createdAt);
        return ms > 0 && toMonthKey(ms) === monthKey;
      });
      const reviews = monthPosts.filter((p) => p.kind === 'REVIEW').length;
      const discussions = monthPosts.filter((p) => p.kind === 'DISCUSSION').length;
      const polls = monthPosts.filter((p) => p.kind === 'POLL').length;
      const postReactions = monthPosts.reduce((sum, p) => sum + (p.likesCount || 0), 0);

      const watchParties = parties.filter((pt) => {
        const ms = toMillis(pt.createdAt);
        return ms > 0 && toMonthKey(ms) === monthKey;
      }).length;

      return {
        monthKey,
        monthLabel: formatMonthLabel(monthKey),
        newRegistrations,
        cumulativeUsers: runningTotalUsers,
        activeUsers,
        totalPosts: monthPosts.length,
        reviews,
        discussions,
        polls,
        postReactions,
        watchParties,
        totalEngagementActions: monthPosts.length + postReactions + watchParties,
      };
    });
  }, [users, posts, parties, range, now]);

  const handleExportMonthlyCsv = async () => {
    const headers = [
      'month',
      'monthLabel',
      'newRegistrations',
      'cumulativeUsers',
      'activeUsers',
      'totalPosts',
      'reviews',
      'discussions',
      'polls',
      'postReactions',
      'watchPartiesCreated',
      'totalEngagementActions',
    ];
    const rows = monthlyTrends.map((row) =>
      [
        row.monthKey,
        row.monthLabel,
        row.newRegistrations,
        row.cumulativeUsers,
        row.activeUsers,
        row.totalPosts,
        row.reviews,
        row.discussions,
        row.polls,
        row.postReactions,
        row.watchParties,
        row.totalEngagementActions,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`anivora-monthly-trends-${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
    await recordAudit(
      'EXPORT_ANALYTICS_MONTHLY_CSV',
      `Exported ${monthlyTrends.length} monthly trend rows (${range})`
    );
    notifySuccess(`Exported ${monthlyTrends.length} months of registration & engagement trends to CSV.`);
  };

  const active24h = users.filter((u) => now - toMillis(u.updatedAt) <= 24 * 60 * 60 * 1000).length;
  const active30d = users.filter((u) => now - toMillis(u.updatedAt) <= 30 * 24 * 60 * 60 * 1000).length;

  const cmsEpisodeUnits = useMemo(() => {
    let eps = 0;
    let chs = 0;
    for (const t of catalogTitles) {
      const count = (catalogUnitsByTitle[t.id] || []).length;
      if (t.mediaType === 'ANIME') eps += Math.max(count, t.episodeCount);
      else chs += Math.max(count, t.chapterCount);
    }
    return { eps, chs };
  }, [catalogTitles, catalogUnitsByTitle]);

  return (
    <div className="space-y-6">
      {/* Range Filter Bar */}
      <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Platform Analytics & Verified Reporting
            </h2>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Metrics computed strictly from Firestore documents, live catalogue rankings, and server payment verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            {(['7D', '30D', '90D', 'ALL'] as RangeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  range === key
                    ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                    : 'bg-[#171720] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                {key}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleExportMonthlyCsv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#171720] hover:bg-[#B11226]/30 border border-white/10 hover:border-[#E21B3C]/60 text-xs font-medium text-[#F5F5F7] transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#E21B3C]" />
            Export Monthly CSV
          </button>
        </div>
      </div>

      {/* Key Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#A1A1AA]">DAU / MAU (Updated Timestamp)</p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            {active24h} / {active30d}
          </p>
          <p className="text-[11px] text-[#A1A1AA] tabular-nums">
            {usersInRange.length} registrations in {range} window
          </p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#A1A1AA]">Episode & Chapter Catalog</p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            {cmsEpisodeUnits.eps} ep · {cmsEpisodeUnits.chs} ch
          </p>
          <p className="text-[11px] text-[#A1A1AA]">Tracked across CMS records</p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#A1A1AA]">Community Engagement ({range})</p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            {postsInRange.length} posts
          </p>
          <p className="text-[11px] text-[#A1A1AA] tabular-nums">
            {postsInRange.reduce((s, p) => s + (p.likesCount || 0), 0)} total reactions
          </p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#A1A1AA]">Verified Revenue</p>
            <Crown className="w-4 h-4 text-[#E21B3C]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
            ${(payments?.verifiedRevenueUsd ?? 0).toFixed(2)}
          </p>
          <p className="text-[11px] text-[#FF3655]">
            {payments?.paidActivationAllowed ? 'Live gateway connected' : 'No verified payment gateway connected'}
          </p>
        </div>
      </div>

      {/* Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              User Registration Trends ({range})
            </h3>
          </div>
          <MiniBarChart
            data={registrationTrend}
            height={172}
            emptyText="No registration timestamps recorded in this range."
          />
        </section>

        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Community Post Mix ({range})
            </h3>
          </div>
          <MiniBarChart
            data={communityTrend}
            height={172}
            emptyText="No community posts created in this range."
          />
        </section>
      </div>

      {/* Monthly Registration & Engagement Trends Breakdown + CSV Export */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#E21B3C]" />
              <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
                Monthly Registration & Engagement Trends
              </h3>
            </div>
            <p className="text-xs text-[#A1A1AA]">
              Monthly rollups across {monthlyTrends.length} calendar periods from live user, community, and watch-party timestamps.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleExportMonthlyCsv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download Monthly CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                <th className="py-2.5 pr-4 font-medium">Month</th>
                <th className="py-2.5 px-3 font-medium text-right">New Users</th>
                <th className="py-2.5 px-3 font-medium text-right">Cumulative</th>
                <th className="py-2.5 px-3 font-medium text-right">Active Users</th>
                <th className="py-2.5 px-3 font-medium text-right">Posts</th>
                <th className="py-2.5 px-3 font-medium text-right">Reactions</th>
                <th className="py-2.5 px-3 font-medium text-right">Watch Parties</th>
                <th className="py-2.5 pl-3 font-medium text-right">Engagement Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {[...monthlyTrends].reverse().map((row) => (
                <tr key={row.monthKey} className="hover:bg-[#171720]/60 transition-colors">
                  <td className="py-2.5 pr-4 font-medium text-[#F5F5F7]">
                    <span>{row.monthLabel}</span>
                    <span className="ml-2 font-mono text-[11px] text-[#A1A1AA]">{row.monthKey}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F5F5F7]">
                    {row.newRegistrations}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A1A1AA]">
                    {row.cumulativeUsers}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F5F5F7]">
                    {row.activeUsers}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A1A1AA]">
                    {row.totalPosts}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A1A1AA]">
                    {row.postReactions}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A1A1AA]">
                    {row.watchParties}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#FF3655] font-medium">
                    {row.totalEngagementActions}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Popular Anime & Popular Manga from Live Catalogue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Popular Anime (Live Catalogue)
            </h3>
          </div>
          {!catalogue ? (
            <p className="text-xs text-[#A1A1AA]">Loading live catalogue popularity...</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {catalogue.popularAnime.slice(0, 6).map((item, i) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <span className="text-[#F5F5F7] truncate">
                    <span className="font-mono text-[#A1A1AA] mr-2">0{i + 1}</span>
                    {item.title}
                  </span>
                  <span className="font-mono tabular-nums text-[#FF3655] shrink-0">
                    {item.averageScore ? `${item.averageScore}%` : '—'} ·{' '}
                    {(item.popularity || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Trending Manga (Live Catalogue)
            </h3>
          </div>
          {!catalogue ? (
            <p className="text-xs text-[#A1A1AA]">Loading live manga rankings...</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {catalogue.trendingManga.slice(0, 6).map((item, i) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <span className="text-[#F5F5F7] truncate">
                    <span className="font-mono text-[#A1A1AA] mr-2">0{i + 1}</span>
                    {item.title}
                  </span>
                  <span className="font-mono tabular-nums text-[#FF3655] shrink-0">
                    {item.averageScore ? `${item.averageScore}%` : '—'} ·{' '}
                    {(item.popularity || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
