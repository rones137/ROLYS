import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Calendar,
  Clock,
  Info,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  AiringScheduleItem,
  MediaSummary,
  MediaType,
  WeeklyScheduleResponse,
} from '../types/anivora';

interface ReleaseCalendarViewProps {
  schedule: WeeklyScheduleResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectMedia: (media: MediaSummary) => void;
  onWatchMedia: (type: MediaType, id: number) => void;
}

type FilterMode = 'ALL' | 'ALERTS' | 'LIBRARY';

function getLocalDayKey(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatLocalTime(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelativeCountdown(airingAtSec: number, nowSec: number): string {
  const diff = airingAtSec - nowSec;
  if (diff <= 0) {
    const agoMins = Math.floor(Math.abs(diff) / 60);
    if (agoMins < 60) return `Aired ${Math.max(1, agoMins)}m ago`;
    const agoHours = Math.floor(agoMins / 60);
    if (agoHours < 24) return `Aired ${agoHours}h ago`;
    return 'Aired recently';
  }
  const totalMins = Math.floor(diff / 60);
  if (totalMins < 60) return `In ${Math.max(1, totalMins)}m`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `In ${days}d ${remHours}h` : `In ${days}d`;
}

function SchedulePoster({ title, coverImage }: { title: string; coverImage: string }) {
  const [imgError, setImgError] = useState(false);

  if (coverImage && !imgError) {
    return (
      <img
        src={coverImage}
        alt={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-20 sm:w-24 aspect-[3/4] object-cover rounded-lg bg-[#101018] border border-white/[0.07] shrink-0"
      />
    );
  }

  return (
    <div className="w-20 sm:w-24 aspect-[3/4] rounded-lg bg-gradient-to-br from-[#171720] via-[#101018] to-[#230B12] border border-white/[0.07] flex flex-col items-center justify-center p-2 text-center shrink-0">
      <Play className="w-5 h-5 text-[#E21B3C] mb-1" />
      <span className="text-[10px] font-medium text-[#F5F5F7] line-clamp-3">{title}</span>
    </div>
  );
}

export function ReleaseCalendarView({
  schedule,
  loading,
  error,
  onRetry,
  onSelectMedia,
  onWatchMedia,
}: ReleaseCalendarViewProps) {
  const {
    firebaseUser,
    isEmailVerified,
    kidsMode,
    library,
    releaseAlerts,
    openAuthModal,
    toggleReleaseAlert,
    updateReleaseAlertLeadTime,
  } = useAuth();

  const [selectedDay, setSelectedDay] = useState<string>('TODAY');
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const timezoneName = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';
    } catch {
      return 'Local Time';
    }
  }, []);

  const dayTabs = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    const tabs: { key: string; dayKey: string | null; label: string; shortDate?: string }[] = [];

    for (let offset = 0; offset < 7; offset += 1) {
      const d = new Date(base.getTime() + offset * 86_400_000);
      const dayKey = getLocalDayKey(Math.floor(d.getTime() / 1000));
      const weekday = d.toLocaleDateString([], { weekday: 'short' });
      const shortDate = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
      tabs.push({
        key: offset === 0 ? 'TODAY' : dayKey,
        dayKey,
        label: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : weekday,
        shortDate,
      });
    }

    tabs.push({
      key: 'WEEK',
      dayKey: null,
      label: 'Full Week',
    });

    return tabs;
  }, []);

  const todayKey = dayTabs[0]?.dayKey || getLocalDayKey(nowSec);

  const alertMap = useMemo(() => {
    const map = new Map<string, (typeof releaseAlerts)[number]>();
    for (const alert of releaseAlerts) {
      map.set(alert.mediaKey, alert);
    }
    return map;
  }, [releaseAlerts]);

  const libraryKeys = useMemo(() => {
    return new Set(library.map((entry) => `${entry.mediaType}_${entry.mediaId}`));
  }, [library]);

  const activeAlertCount = useMemo(
    () => releaseAlerts.filter((a) => a.enabled).length,
    [releaseAlerts]
  );

  const nextUpcoming = useMemo(() => {
    if (!schedule?.items.length) return null;
    return schedule.items.find((item) => item.airingAt > nowSec) || null;
  }, [schedule, nowSec]);

  const filteredItems = useMemo(() => {
    const items = schedule?.items || [];
    const activeTab = dayTabs.find((t) => t.key === selectedDay);
    const targetDayKey = selectedDay === 'TODAY' ? todayKey : activeTab?.dayKey || null;
    const q = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      if (targetDayKey && getLocalDayKey(item.airingAt) !== targetDayKey) {
        return false;
      }
      const mediaKey = `${item.media.type}_${item.media.id}`;
      if (filterMode === 'ALERTS') {
        const alert = alertMap.get(mediaKey);
        if (!alert?.enabled) return false;
      } else if (filterMode === 'LIBRARY') {
        if (!libraryKeys.has(mediaKey)) return false;
      }
      if (q) {
        const hay = `${item.media.title} ${item.media.titleRomaji} ${item.media.genres.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [schedule, dayTabs, selectedDay, todayKey, filterMode, alertMap, libraryKeys, searchQuery]);

  const groupedByDay = useMemo(() => {
    const groups: { dayKey: string; label: string; items: AiringScheduleItem[] }[] = [];
    const map = new Map<string, AiringScheduleItem[]>();

    for (const item of filteredItems) {
      const key = getLocalDayKey(item.airingAt);
      const existing = map.get(key);
      if (existing) {
        existing.push(item);
      } else {
        map.set(key, [item]);
      }
    }

    for (const [dayKey, items] of map.entries()) {
      const [y, m, d] = dayKey.split('-').map(Number);
      const dateObj = new Date(y, (m || 1) - 1, d || 1);
      const label =
        dayKey === todayKey
          ? `Today · ${dateObj.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`
          : dateObj.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
      groups.push({ dayKey, label, items });
    }

    return groups;
  }, [filteredItems, todayKey]);

  const handleToggleAlert = async (item: AiringScheduleItem) => {
    if (!firebaseUser || !isEmailVerified) {
      openAuthModal(firebaseUser ? 'verify' : 'signin');
      return;
    }
    await toggleReleaseAlert(item.media);
  };

  return (
    <div className="space-y-8">
      {/* Page Header & Next Release Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-[#FF3655] flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            Simulcast Schedule · {timezoneName}
            {kidsMode ? ' · Kids Safe Filter Active' : ''}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F5F7]">
            Seasonal Release Calendar
          </h1>
          <p className="text-sm text-[#A1A1AA]">
            Track weekly episode airings in your local timezone and sync Firestore release alerts to your account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {nextUpcoming && (
            <button
              type="button"
              onClick={() => onSelectMedia(nextUpcoming.media)}
              className="text-left bg-[#101018] hover:bg-[#171720] border border-white/[0.08] rounded-lg px-4 py-2.5 transition-colors max-w-xs"
            >
              <p className="text-[11px] font-medium text-[#FF3655] flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3 h-3" />
                Airing Next · {formatRelativeCountdown(nextUpcoming.airingAt, nowSec)}
              </p>
              <p className="text-xs font-semibold text-[#F5F5F7] truncate mt-0.5 tabular-nums">
                {nextUpcoming.media.title} · EP {nextUpcoming.episode}
              </p>
            </button>
          )}

          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#101018] hover:bg-[#171720] border border-white/10 text-xs font-medium text-[#F5F5F7] whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Controls: Day Tabs + Filter Scope + Search */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {dayTabs.map((tab) => {
            const active = selectedDay === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedDay(tab.key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                    : 'bg-[#101018] border-white/[0.07] text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#171720]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.shortDate && (
                  <span className={`ml-1.5 text-[11px] ${active ? 'text-[#F5F5F7]/85' : 'text-[#A1A1AA]/75'}`}>
                    {tab.shortDate}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ALL', label: 'All Releases' },
                { id: 'ALERTS', label: `My Alerts (${activeAlertCount})` },
                { id: 'LIBRARY', label: 'In My Library' },
              ] as { id: FilterMode; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  filterMode === tab.id
                    ? 'bg-[#171720] border-[#E21B3C] text-[#F5F5F7]'
                    : 'bg-[#101018] border-white/[0.07] text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter schedule by title or genre..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#101018] border border-white/10 rounded-lg text-[#F5F5F7] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E21B3C]"
            />
          </div>
        </div>
      </div>

      {/* Main Schedule Body */}
      {loading && !schedule ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-36 rounded-xl bg-[#101018] border border-white/[0.06] animate-pulse"
            />
          ))}
        </div>
      ) : error && !schedule ? (
        <div className="bg-[#101018] border border-white/10 rounded-xl p-8 text-center space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Weekly schedule unavailable
          </h2>
          <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] transition-colors"
          >
            Retry Schedule
          </button>
        </div>
      ) : groupedByDay.length === 0 ? (
        <div className="bg-[#101018] border border-white/[0.07] rounded-xl p-8 text-center space-y-3">
          <Bell className="w-6 h-6 text-[#E21B3C] mx-auto" />
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            No matching releases for this view
          </h2>
          <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
            {filterMode === 'ALERTS'
              ? 'Subscribe to release alerts on any airing title to track upcoming episodes here.'
              : filterMode === 'LIBRARY'
              ? 'None of your saved library series have episodes airing in this day window.'
              : 'Try switching to Full Week or clearing your search filter.'}
          </p>
          <div className="pt-1 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedDay('WEEK');
                setFilterMode('ALL');
                setSearchQuery('');
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Show Full Week
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByDay.map((group) => (
            <section key={group.dayKey} className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
                <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
                  {group.label}
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                  {group.items.length} {group.items.length === 1 ? 'release' : 'releases'}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {group.items.map((slot) => {
                  const mediaKey = `${slot.media.type}_${slot.media.id}`;
                  const alertDoc = alertMap.get(mediaKey);
                  const isAlertEnabled = Boolean(alertDoc?.enabled);
                  const inLibrary = libraryKeys.has(mediaKey);
                  const alreadyAired = slot.airingAt <= nowSec;

                  return (
                    <article
                      key={`${slot.scheduleId}-${slot.media.id}-${slot.episode}`}
                      className="bg-[#171720] border border-white/[0.08] rounded-xl p-4 flex gap-4 items-start transition-colors hover:border-white/20"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectMedia(slot.media)}
                        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B3C] rounded-lg"
                      >
                        <SchedulePoster
                          title={slot.media.title}
                          coverImage={slot.media.coverImage}
                        />
                      </button>

                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                            <span className="font-mono font-medium text-[#FF3655]">
                              EP {slot.episode} · {formatLocalTime(slot.airingAt)}
                            </span>
                            <span className="text-[#A1A1AA] font-mono">
                              {formatRelativeCountdown(slot.airingAt, nowSec)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => onSelectMedia(slot.media)}
                            className="text-left block w-full focus:outline-none"
                          >
                            <h3 className="font-display text-base font-semibold text-[#F5F5F7] hover:text-[#FF3655] transition-colors line-clamp-1">
                              {slot.media.title}
                            </h3>
                          </button>

                          <p className="text-xs text-[#A1A1AA] line-clamp-1 tabular-nums">
                            {[
                              slot.media.format?.replace(/_/g, ' '),
                              slot.media.averageScore ? `${slot.media.averageScore}%` : null,
                              inLibrary ? 'In Library' : null,
                              ...slot.media.genres.slice(0, 2),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleAlert(slot)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                              isAlertEnabled
                                ? 'bg-[#B11226]/20 border-[#E21B3C] text-[#FF3655]'
                                : 'bg-[#101018] border-white/10 text-[#F5F5F7] hover:border-white/25'
                            }`}
                          >
                            {isAlertEnabled ? (
                              <>
                                <BellRing className="w-3.5 h-3.5" />
                                Alert On
                              </>
                            ) : (
                              <>
                                <BellOff className="w-3.5 h-3.5 text-[#A1A1AA]" />
                                Alert Me
                              </>
                            )}
                          </button>

                          {isAlertEnabled && alertDoc && (
                            <select
                              aria-label={`Alert timing for ${slot.media.title}`}
                              value={alertDoc.notifyAheadMinutes}
                              onChange={(e) =>
                                void updateReleaseAlertLeadTime(
                                  mediaKey,
                                  Number(e.target.value) as 0 | 30 | 60
                                )
                              }
                              className="bg-[#101018] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                            >
                              <option value={0}>At air time</option>
                              <option value={30}>30m before</option>
                              <option value={60}>1h before</option>
                            </select>
                          )}

                          {alreadyAired ? (
                            <button
                              type="button"
                              onClick={() => onWatchMedia(slot.media.type, slot.media.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 ml-auto"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              Watch
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectMedia(slot.media)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101018] hover:bg-[#1E1E2A] border border-white/10 text-xs font-medium text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 ml-auto"
                            >
                              <Info className="w-3.5 h-3.5" />
                              Details
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
