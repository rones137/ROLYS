import React, { useMemo } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  ClipboardList,
  Crown,
  Film,
  MessageSquare,
  Server,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { normalizePlanTier } from '../../shared/entitlements';
import type { AdminContextShared, ChartDatum, ControlCentreSection } from './adminTypes';
import { MiniBarChart, formatTs, formatUptime, toMillis } from './adminTypes';

interface AdminOverviewProps {
  shared: AdminContextShared;
  onNavigateSection: (section: ControlCentreSection) => void;
}

export function AdminOverview({ shared, onNavigateSection }: AdminOverviewProps) {
  const {
    users,
    userByUid,
    posts,
    reports,
    auditLogs,
    supportTickets,
    catalogTitles,
    catalogUnitsByTitle,
    providers,
    runtime,
    serverTime,
  } = shared;

  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const stats = useMemo(() => {
    const activeUsers = users.filter((u) => (u.accountStatus || 'ACTIVE') === 'ACTIVE').length;
    const newRegs7d = users.filter((u) => {
      const ms = toMillis(u.createdAt);
      return ms > 0 && now - ms <= sevenDaysMs;
    }).length;

    const animeTitles = catalogTitles.filter((t) => t.mediaType === 'ANIME');
    const mangaTitles = catalogTitles.filter((t) => t.mediaType === 'MANGA');

    let mangaChaptersCount = 0;
    for (const m of mangaTitles) {
      const units = catalogUnitsByTitle[m.id] || [];
      mangaChaptersCount += Math.max(m.chapterCount || 0, units.length);
    }

    const activePaidMemberships = users.filter(
      (u) => normalizePlanTier(u.planTier) !== 'FREE'
    ).length;
    const openReports = reports.filter((r) => r.status === 'OPEN').length;
    const openTickets = supportTickets.filter((t) => t.status !== 'RESOLVED').length;
    const operationalCount = providers.filter((p) => p.status === 'OPERATIONAL').length;

    return {
      totalUsers: users.length,
      activeUsers,
      newRegs7d,
      animeCount: animeTitles.length,
      mangaCount: mangaTitles.length,
      mangaChaptersCount,
      activePaidMemberships,
      postsCount: posts.length,
      openReports,
      openTickets,
      operationalCount,
      totalProviders: providers.length,
    };
  }, [users, catalogTitles, catalogUnitsByTitle, reports, supportTickets, posts, providers, now]);

  // Real 7-day user registration chart buckets from user.createdAt
  const growthChartData = useMemo<ChartDatum[]>(() => {
    const buckets: ChartDatum[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dayStart = new Date(now - i * 24 * 60 * 60 * 1000);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = dayStart.getTime() + 24 * 60 * 60 * 1000;
      const count = users.filter((u) => {
        const ms = toMillis(u.createdAt);
        return ms >= dayStart.getTime() && ms < dayEnd;
      }).length;
      buckets.push({
        label: dayStart.toLocaleDateString([], { weekday: 'short' }),
        value: count,
        hint: dayStart.toLocaleDateString([], { month: 'short', day: 'numeric' }),
      });
    }
    return buckets;
  }, [users, now]);

  const recentUsers = useMemo(() => {
    return [...users].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)).slice(0, 6);
  }, [users]);

  const recentContent = useMemo(() => {
    return [...catalogTitles].sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt)).slice(0, 6);
  }, [catalogTitles]);

  const moderationAlerts = useMemo(() => {
    return reports.filter((r) => r.status === 'OPEN').slice(0, 5);
  }, [reports]);

  const kpis: { label: string; value: string | number; sub: string; section: ControlCentreSection; icon: React.ReactNode }[] = [
    {
      label: 'Total Registered Users',
      value: stats.totalUsers,
      sub: `${stats.activeUsers} active · ${stats.newRegs7d} new (7d)`,
      section: 'users',
      icon: <Users className="w-4 h-4 text-[#E21B3C]" />,
    },
    {
      label: 'New Registrations (7d)',
      value: stats.newRegs7d,
      sub: `${users.filter((u) => u.accountStatus === 'SUSPENDED').length} suspended accounts`,
      section: 'users',
      icon: <UserPlus className="w-4 h-4 text-[#E21B3C]" />,
    },
    {
      label: 'Anime Titles (CMS)',
      value: stats.animeCount,
      sub: `${catalogTitles.filter((t) => t.mediaType === 'ANIME' && t.status === 'PUBLISHED').length} published`,
      section: 'anime',
      icon: <Film className="w-4 h-4 text-[#E21B3C]" />,
    },
    {
      label: 'Manga Titles & Chapters',
      value: `${stats.mangaCount} / ${stats.mangaChaptersCount}`,
      sub: `${catalogTitles.filter((t) => t.mediaType === 'MANGA' && t.status === 'PUBLISHED').length} published titles`,
      section: 'manga',
      icon: <BookOpen className="w-4 h-4 text-[#E21B3C]" />,
    },
    {
      label: 'Active Paid Memberships',
      value: stats.activePaidMemberships,
      sub:
        providers.find((p) => p.name.toLowerCase().includes('payment'))?.status === 'OPERATIONAL'
          ? 'Payment gateway connected'
          : 'Payment gateway awaiting credentials',
      section: 'memberships',
      icon: <Crown className="w-4 h-4 text-[#E21B3C]" />,
    },
    {
      label: 'Community Activity',
      value: stats.postsCount,
      sub: `${posts.reduce((s, p) => s + (p.likesCount || 0), 0)} total reactions`,
      section: 'moderation',
      icon: <MessageSquare className="w-4 h-4 text-[#E21B3C]" />,
    },
    {
      label: 'Reported Content',
      value: stats.openReports,
      sub: `${stats.openTickets} open support tickets`,
      section: 'moderation',
      icon: <ShieldAlert className="w-4 h-4 text-[#FF3655]" />,
    },
    {
      label: 'Platform Health',
      value: stats.totalProviders > 0 ? `${stats.operationalCount}/${stats.totalProviders}` : 'Checking',
      sub: runtime ? `Uptime ${formatUptime(runtime.uptimeSeconds)}` : 'Probing runtime',
      section: 'settings',
      icon: <Activity className="w-4 h-4 text-emerald-400" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateSection(card.section)}
            className="text-left bg-[#101018] hover:bg-[#171720] border border-white/[0.08] hover:border-white/15 rounded-xl p-5 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#A1A1AA]">{card.label}</span>
              {card.icon}
            </div>
            <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
              {card.value}
            </p>
            <p className="text-[11px] text-[#A1A1AA] tabular-nums truncate">{card.sub}</p>
          </button>
        ))}
      </section>

      {/* Growth Chart & System Health */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <section className="xl:col-span-3 bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#E21B3C]" />
              <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                User Growth (Last 7 Days · Real Firestore Registrations)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('analytics')}
              className="text-xs text-[#FF3655] hover:underline whitespace-nowrap"
            >
              Full Analytics
            </button>
          </div>
          <MiniBarChart
            data={growthChartData}
            height={176}
            emptyText="No new user registrations recorded in the last 7 days."
          />
        </section>

        <section className="xl:col-span-2 bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#E21B3C]" />
              <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                System Health Indicators
              </h2>
            </div>
            {serverTime && (
              <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA]">
                {new Date(serverTime).toLocaleTimeString()}
              </span>
            )}
          </div>
          <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
            {providers.map((p) => {
              const ok = p.status === 'OPERATIONAL';
              return (
                <div
                  key={p.name}
                  className="bg-[#171720] border border-white/[0.05] rounded-lg px-3 py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="text-[#F5F5F7] truncate">{p.name}</span>
                  <span className={`font-mono shrink-0 ${ok ? 'text-emerald-400' : 'text-[#FF3655]'}`}>
                    {p.status}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 4 Real Activity Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recently Registered Users */}
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
              Recently Registered Users
            </h2>
            <button
              type="button"
              onClick={() => onNavigateSection('users')}
              className="text-xs text-[#FF3655] hover:underline"
            >
              Manage Users
            </button>
          </div>
          {recentUsers.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">No registered users found.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentUsers.map((u) => (
                <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#F5F5F7] truncate">{u.username}</p>
                    <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums">
                      {u.role} · {normalizePlanTier(u.planTier)} · {u.accountStatus || 'ACTIVE'}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#A1A1AA] tabular-nums shrink-0">
                    {formatTs(u.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Moderation Alerts */}
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF3655]" />
              <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                Moderation Alerts ({stats.openReports})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('moderation')}
              className="text-xs text-[#FF3655] hover:underline"
            >
              Open Queue
            </button>
          </div>
          {moderationAlerts.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">No open moderation alerts right now.</p>
          ) : (
            <div className="space-y-2.5">
              {moderationAlerts.map((rep) => (
                <div key={rep.id} className="bg-[#171720] border border-white/[0.06] rounded-lg p-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono text-[#FF3655]">{rep.targetType} · OPEN</span>
                    <span className="text-[#A1A1AA] tabular-nums">{formatTs(rep.createdAt)}</span>
                  </div>
                  <p className="text-xs text-[#F5F5F7] line-clamp-2">{rep.reason}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recently Added Content */}
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
              Recently Added CMS Content
            </h2>
            <button
              type="button"
              onClick={() => onNavigateSection('anime')}
              className="text-xs text-[#FF3655] hover:underline"
            >
              Manage Catalogue
            </button>
          </div>
          {recentContent.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              No CMS-managed anime or manga records created yet. Add or import titles in Anime or Manga Management.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentContent.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#F5F5F7] truncate">{c.title}</p>
                    <p className="text-[11px] text-[#A1A1AA] tabular-nums">
                      {c.mediaType} · {c.status} · {c.rightsDocumented ? `Rights: ${c.rightsHolder}` : 'Rights Unverified'}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#A1A1AA] tabular-nums shrink-0">
                    {formatTs(c.updatedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Administrative Activity */}
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#E21B3C]" />
              <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                Recent Administrative Activity
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('security')}
              className="text-xs text-[#FF3655] hover:underline"
            >
              Audit Trail
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">No administrative audit entries recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {auditLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono text-[#FF3655] truncate">{log.action}</p>
                    <p className="text-[11px] text-[#A1A1AA] truncate">
                      {log.target} · by {userByUid.get(log.actorUid)?.username || log.actorUid}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#A1A1AA] tabular-nums shrink-0">
                    {formatTs(log.createdAt)}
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
