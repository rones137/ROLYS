import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Film,
  LogIn,
  Menu,
  Radio,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { ANIVORA_ASSETS } from '../constants/assets';
import type {
  CatalogTitleDoc,
  CatalogUnitDoc,
  CommunityPostDoc,
  ModerationActionDoc,
  SupportTicketDoc,
  UserPublicDoc,
  WatchPartyDoc,
} from '../types/anivora';
import type {
  AdminContextShared,
  AuditLogItem,
  ControlCentreSection,
  ProviderStatus,
  ReportItem,
  RuntimeEventItem,
  RuntimeTelemetry,
  SecurityPosture,
} from './admin/adminTypes';
import { toMillis } from './admin/adminTypes';
import { AdminOverview } from './admin/AdminOverview';
import { AdminUsers } from './admin/AdminUsers';
import { AdminContentCms } from './admin/AdminContentCms';
import { AdminStreaming } from './admin/AdminStreaming';
import { AdminModeration } from './admin/AdminModeration';
import { AdminAnalytics } from './admin/AdminAnalytics';
import { AdminMemberships } from './admin/AdminMemberships';
import { AdminQuiz } from './admin/AdminQuiz';
import {
  AdminNotificationsSection,
  AdminSecuritySection,
  AdminSettingsSection,
} from './admin/AdminOpsPanel';

const SIDEBAR_SECTIONS: {
  id: ControlCentreSection;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'overview',
    label: 'Overview',
    subtitle: 'Platform KPIs, growth trends & live service health',
    icon: <Activity className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'users',
    label: 'User Management',
    subtitle: 'Search members, assign roles, moderate standing & resolve support tickets',
    icon: <Users className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'anime',
    label: 'Anime Management',
    subtitle: 'Manage anime catalogue records, episodes, artwork & distribution rights',
    icon: <Film className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'manga',
    label: 'Manga Management',
    subtitle: 'Manage manga titles, chapters, page counts & rights verification',
    icon: <BookOpen className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'streaming',
    label: 'Streaming Management',
    subtitle: 'Monitor Cloudflare Stream, HLS providers, processing queues & Watch Parties',
    icon: <Radio className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'moderation',
    label: 'Community Moderation',
    subtitle: 'Review reports, manage discussions & record enforcement history',
    icon: <ShieldAlert className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'quiz',
    label: 'Quiz Management',
    subtitle: 'Curate bank, verify AI drafts, configure 10-level XP rewards & audit disputes',
    icon: <BrainCircuit className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'analytics',
    label: 'Analytics & Reports',
    subtitle: 'Analyze user activity, popular rankings & verified revenue posture',
    icon: <BarChart3 className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'memberships',
    label: 'Memberships & Payments',
    subtitle: 'Review tier counts, proposal pricing & Paystack/Stripe gateway readiness',
    icon: <CreditCard className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    subtitle: 'Dispatch targeted system updates to individuals or member cohorts',
    icon: <Bell className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'settings',
    label: 'System Settings',
    subtitle: 'Control maintenance mode, feature toggles & API health checks',
    icon: <Settings className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'security',
    label: 'Security & Audit Logs',
    subtitle: 'Inspect role permissions, admin MFA readiness & exportable audit trails',
    icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
  },
];

export function AdminView({ onExitAdmin }: { onExitAdmin?: () => void }) {
  const {
    firebaseUser,
    authReady,
    userPublic,
    isAdmin,
    isPrimaryAdmin,
    getIdToken,
    openAuthModal,
  } = useAuth();

  const [section, setSection] = useState<ControlCentreSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [users, setUsers] = useState<UserPublicDoc[]>([]);
  const [posts, setPosts] = useState<CommunityPostDoc[]>([]);
  const [parties, setParties] = useState<WatchPartyDoc[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [moderationActions, setModerationActions] = useState<ModerationActionDoc[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketDoc[]>([]);
  const [catalogTitles, setCatalogTitles] = useState<CatalogTitleDoc[]>([]);
  const [catalogUnitsByTitle, setCatalogUnitsByTitle] = useState<Record<string, CatalogUnitDoc[]>>(
    {}
  );

  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [runtime, setRuntime] = useState<RuntimeTelemetry | null>(null);
  const [securityPosture, setSecurityPosture] = useState<SecurityPosture | null>(null);
  const [securityEvents, setSecurityEvents] = useState<RuntimeEventItem[]>([]);
  const [errorEvents, setErrorEvents] = useState<RuntimeEventItem[]>([]);
  const [serverTime, setServerTime] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const statusEpochRef = useRef<number>(0);

  const resetAllAdminState = useCallback(() => {
    statusEpochRef.current += 1;
    setUsers([]);
    setPosts([]);
    setParties([]);
    setReports([]);
    setAuditLogs([]);
    setModerationActions([]);
    setSupportTickets([]);
    setCatalogTitles([]);
    setCatalogUnitsByTitle({});
    setProviders([]);
    setRuntime(null);
    setSecurityPosture(null);
    setSecurityEvents([]);
    setErrorEvents([]);
    setServerTime(null);
    setStatusLoading(false);
    setFeedback(null);
    setError(null);
  }, []);

  const loadServerStatus = useCallback(async () => {
    if (!authReady || !isAdmin) return;
    const reqEpoch = ++statusEpochRef.current;
    setStatusLoading(true);
    setError(null);
    try {
      let token = await getIdToken();
      if (!token) {
        token = await getIdToken(true);
      }
      if (!token || statusEpochRef.current !== reqEpoch) {
        return;
      }

      let res = await fetch('/api/admin/status', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        const refreshed = await getIdToken(true);
        if (refreshed && statusEpochRef.current === reqEpoch) {
          res = await fetch('/api/admin/status', {
            headers: { Authorization: `Bearer ${refreshed}` },
          });
        }
      }

      if (statusEpochRef.current !== reqEpoch) return;

      if (res.status === 403 && !isPrimaryAdmin) {
        setProviders([]);
        setRuntime(null);
        setSecurityPosture(null);
        setSecurityEvents([]);
        setErrorEvents([]);
        setServerTime(null);
        return;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Server-side administrator verification failed.');
      }

      const json = (await res.json()) as {
        providers?: ProviderStatus[];
        runtime?: RuntimeTelemetry;
        securityPosture?: SecurityPosture;
        securityEvents?: RuntimeEventItem[];
        errorEvents?: RuntimeEventItem[];
        serverTime?: string;
      };

      if (statusEpochRef.current !== reqEpoch) return;

      setProviders(json.providers || []);
      setRuntime(json.runtime || null);
      setSecurityPosture(json.securityPosture || null);
      setSecurityEvents(json.securityEvents || []);
      setErrorEvents(json.errorEvents || []);
      setServerTime(json.serverTime || null);
    } catch (err) {
      if (statusEpochRef.current === reqEpoch) {
        setError(err instanceof Error ? err.message : 'Unable to load Control Centre status.');
      }
    } finally {
      if (statusEpochRef.current === reqEpoch) {
        setStatusLoading(false);
      }
    }
  }, [authReady, firebaseUser, isAdmin, isPrimaryAdmin, getIdToken]);

  useEffect(() => {
    if (!authReady || !isAdmin) {
      resetAllAdminState();
      return;
    }

    let active = true;
    void loadServerStatus();

    // Master email/password sessions authenticate via API tokens, not Firebase Auth,
    // so Firestore client listeners are skipped; Control Centre still loads via /api/admin/*.
    if (!firebaseUser) {
      const timer = window.setInterval(() => {
        if (active) void loadServerStatus();
      }, 15000);
      return () => {
        active = false;
        window.clearInterval(timer);
      };
    }

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), where('xp', '>=', 0), limit(250)),
      (snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => d.data() as UserPublicDoc);
        list.sort((a, b) => (b.xp || 0) - (a.xp || 0));
        setUsers(list);
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, 'users');
      }
    );

    const unsubPosts = onSnapshot(
      query(collection(db, 'communityPosts'), where('likesCount', '>=', 0), limit(100)),
      (snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityPostDoc, 'id'>),
        }));
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setPosts(list);
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, 'communityPosts');
      }
    );

    const unsubParties = onSnapshot(
      query(
        collection(db, 'watchParties'),
        where('status', 'in', ['WAITING', 'LIVE', 'ENDED']),
        limit(100)
      ),
      (snap) => {
        if (!active) return;
        setParties(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WatchPartyDoc, 'id'>) }))
        );
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, 'watchParties');
      }
    );

    const unsubCatalog = onSnapshot(
      query(
        collection(db, 'catalogTitles'),
        where('status', 'in', ['DRAFT', 'PUBLISHED', 'UNPUBLISHED']),
        limit(150)
      ),
      (snap) => {
        if (!active) return;
        setCatalogTitles(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogTitleDoc, 'id'>) }))
        );
      },
      (err) => {
        if (active) handleFirestoreError(err, OperationType.LIST, 'catalogTitles');
      }
    );

    let unsubReports = () => {};
    let unsubLogs = () => {};
    let unsubModActions = () => {};
    let unsubTickets = () => {};

    if (isPrimaryAdmin) {
      unsubReports = onSnapshot(
        query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          if (!active) return;
          setReports(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportItem, 'id'>) })));
        },
        (err) => {
          if (active) handleFirestoreError(err, OperationType.LIST, 'reports');
        }
      );

      unsubLogs = onSnapshot(
        query(collection(db, 'auditLogs'), where('actorUid', '>=', ''), limit(150)),
        (snap) => {
          if (!active) return;
          const logs = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AuditLogItem, 'id'>),
          }));
          logs.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
          setAuditLogs(logs);
        },
        (err) => {
          if (active) handleFirestoreError(err, OperationType.LIST, 'auditLogs');
        }
      );

      unsubModActions = onSnapshot(
        query(collection(db, 'moderationActions'), where('actorUid', '>=', ''), limit(100)),
        (snap) => {
          if (!active) return;
          const actions = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ModerationActionDoc, 'id'>),
          }));
          actions.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
          setModerationActions(actions);
        },
        (err) => {
          if (active) handleFirestoreError(err, OperationType.LIST, 'moderationActions');
        }
      );

      unsubTickets = onSnapshot(
        query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          if (!active) return;
          setSupportTickets(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketDoc, 'id'>) }))
          );
        },
        (err) => {
          if (active) handleFirestoreError(err, OperationType.LIST, 'supportTickets');
        }
      );
    } else {
      setReports([]);
      setAuditLogs([]);
      setModerationActions([]);
      setSupportTickets([]);
    }

    return () => {
      active = false;
      statusEpochRef.current += 1;
      unsubUsers();
      unsubPosts();
      unsubParties();
      unsubCatalog();
      unsubReports();
      unsubLogs();
      unsubModActions();
      unsubTickets();
    };
  }, [authReady, firebaseUser?.uid, isAdmin, isPrimaryAdmin, loadServerStatus, resetAllAdminState]);

  const trackedTitleIdsKey = useMemo(
    () =>
      catalogTitles
        .slice(0, 40)
        .map((t) => t.id)
        .sort()
        .join('|'),
    [catalogTitles]
  );

  // Subscribe to unit subcollections keyed by stable title ID set (avoids thrashing on metadata edits)
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin || !trackedTitleIdsKey) {
      setCatalogUnitsByTitle({});
      return;
    }

    let active = true;
    const activeIds = trackedTitleIdsKey.split('|').filter(Boolean);
    const activeSet = new Set(activeIds);

    setCatalogUnitsByTitle((prev) => {
      const next: Record<string, CatalogUnitDoc[]> = {};
      for (const key of Object.keys(prev)) {
        if (activeSet.has(key)) next[key] = prev[key];
      }
      return next;
    });

    const unsubs = activeIds.map((titleId) =>
      onSnapshot(
        query(collection(db, 'catalogTitles', titleId, 'units'), where('titleKey', '==', titleId)),
        (snap) => {
          if (!active) return;
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogUnitDoc, 'id'>) }))
            .sort((a, b) => a.unitNumber - b.unitNumber);
          setCatalogUnitsByTitle((prev) => ({ ...prev, [titleId]: items }));
        },
        (err) => {
          if (active) {
            handleFirestoreError(err, OperationType.LIST, `catalogTitles/${titleId}/units`);
          }
        }
      )
    );

    return () => {
      active = false;
      for (const u of unsubs) u();
    };
  }, [authReady, firebaseUser?.uid, isAdmin, trackedTitleIdsKey]);

  const userByUid = useMemo(() => {
    const map = new Map<string, UserPublicDoc>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const recordAudit = async (action: string, target: string) => {
    if (!firebaseUser) return; // Requires Firebase Auth for Firestore writes
    const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'auditLogs', logId), {
        actorUid: firebaseUser.uid,
        action: action.slice(0, 80),
        target: target.slice(0, 160),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      // Non-blocking audit logging so committed admin writes still confirm cleanly in UI
      console.error('Failed to record admin audit entry:', err);
    }
  };

  if (isAdmin && !authReady) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-3 max-w-xl mx-auto">
        <RefreshCw className="w-8 h-8 text-[#E21B3C] mx-auto animate-spin" />
        <h1 className="font-display text-lg font-semibold text-[#F5F5F7]">
          Synchronizing Administrator Session
        </h1>
        <p className="text-xs text-[#A1A1AA]">
          Verifying account profile and role permissions before loading Control Centre data...
        </p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-4 max-w-xl mx-auto">
        <ShieldAlert className="w-9 h-9 text-[#E21B3C] mx-auto" />
        <h1 className="font-display text-xl font-bold text-[#F5F5F7]">
          ANIVORA Control Centre Restricted
        </h1>
        <p className="text-sm text-[#A1A1AA]">
          {firebaseUser || userPublic
            ? `Signed in as ${firebaseUser?.email || userPublic?.username || 'user'}. Server-verified Administrator or Moderator privileges are required to open this workspace.`
            : 'Sign in with the administrator email/password (or a verified admin Google account) to open the ANIVORA Control Centre.'}
        </p>
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] transition-colors whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            {firebaseUser || userPublic ? 'Switch Account' : 'Sign In as Administrator'}
          </button>
        </div>
      </div>
    );
  }

  const shared: AdminContextShared = {
    users,
    userByUid,
    posts,
    parties,
    reports,
    auditLogs,
    moderationActions,
    supportTickets,
    catalogTitles,
    catalogUnitsByTitle,
    providers,
    runtime,
    securityPosture,
    securityEvents,
    errorEvents,
    serverTime,
    statusLoading,
    refreshStatus: loadServerStatus,
    recordAudit,
    notifySuccess: (msg) => {
      setError(null);
      setFeedback(msg);
    },
    notifyError: (msg) => {
      setError(msg);
    },
  };

  const activeMeta = SIDEBAR_SECTIONS.find((s) => s.id === section) || SIDEBAR_SECTIONS[0];
  const openReportsBadge = reports.filter((r) => r.status === 'OPEN').length;
  const openTicketsBadge = supportTickets.filter((t) => t.status !== 'RESOLVED').length;

  const selectSection = (next: ControlCentreSection) => {
    setSection(next);
    setMobileNavOpen(false);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* Collapsible Desktop Control Centre Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#101018] border border-white/[0.08] rounded-xl transition-all duration-200 sticky top-20 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        <div className="p-3.5 border-b border-white/[0.07] flex items-center justify-between gap-2">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={ANIVORA_ASSETS.officialLogo}
                alt="ANIVORA official logo"
                className="w-8 h-8 rounded-lg bg-black border border-white/15 object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF3655]">
                  Control Centre
                </p>
                <p className="text-xs font-semibold text-[#F5F5F7] truncate">
                  {isPrimaryAdmin ? 'SUPER_ADMIN' : userPublic?.role || 'STAFF'}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand Control Centre sidebar' : 'Collapse Control Centre sidebar'}
            className="p-1.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7] mx-auto lg:mx-0"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="p-2 space-y-1">
          {SIDEBAR_SECTIONS.map((item) => {
            const active = section === item.id;
            const countHint =
              item.id === 'moderation' && openReportsBadge > 0
                ? openReportsBadge
                : item.id === 'users' && openTicketsBadge > 0
                ? openTicketsBadge
                : null;
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => selectSection(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#B11226] text-[#F5F5F7]'
                    : 'text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#171720]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && countHint !== null && (
                  <span className="font-mono text-[10px] tabular-nums text-[#FF3655]">
                    {countHint}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {onExitAdmin && (
          <div className="p-2 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={onExitAdmin}
              title={sidebarCollapsed ? 'Back to ANIVORA' : undefined}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#171720] whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>Back to ANIVORA</span>}
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Control Centre Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#101018] border-r border-white/10 h-full flex flex-col p-4 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={ANIVORA_ASSETS.officialLogo}
                  alt="ANIVORA official logo"
                  className="w-8 h-8 rounded-lg bg-black border border-white/15 object-contain shrink-0"
                />
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF3655]">
                    ANIVORA Control Centre
                  </p>
                  <p className="text-xs font-semibold text-[#F5F5F7]">
                    {userPublic?.role || 'ADMIN'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close sections drawer"
                className="p-1.5 text-[#A1A1AA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {SIDEBAR_SECTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium ${
                    section === item.id
                      ? 'bg-[#B11226] text-[#F5F5F7]'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Control Centre Workspace */}
      <div className="flex-1 min-w-0 w-full space-y-6">
        <header className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open Control Centre sections"
              className="lg:hidden p-2 rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7] mt-0.5"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#FF3655] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                ANIVORA CONTROL CENTRE · {firebaseUser?.email || userPublic?.username || 'admin'}
              </p>
              <h1 className="font-display text-xl md:text-2xl font-bold text-[#F5F5F7]">
                {activeMeta.label}
              </h1>
              <p className="text-xs text-[#A1A1AA]">{activeMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="px-3 py-2 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs font-medium text-[#F5F5F7] whitespace-nowrap"
            >
              Session Info
            </button>
            <button
              type="button"
              onClick={() => void loadServerStatus()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>
        </header>

        {feedback && (
          <div className="bg-[#101018] border border-emerald-500/40 rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#F5F5F7]">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              {feedback}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="bg-[#230910] border border-[#E21B3C]/40 rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#F5F5F7]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-[#FF3655] hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {section === 'overview' && (
          <AdminOverview shared={shared} onNavigateSection={setSection} />
        )}
        {section === 'users' && <AdminUsers shared={shared} />}
        {section === 'anime' && <AdminContentCms mediaType="ANIME" shared={shared} />}
        {section === 'manga' && <AdminContentCms mediaType="MANGA" shared={shared} />}
        {section === 'streaming' && <AdminStreaming shared={shared} />}
        {section === 'moderation' && <AdminModeration shared={shared} />}
        {section === 'quiz' && <AdminQuiz shared={shared} />}
        {section === 'analytics' && <AdminAnalytics shared={shared} />}
        {section === 'memberships' && <AdminMemberships shared={shared} />}
        {section === 'notifications' && <AdminNotificationsSection shared={shared} />}
        {section === 'settings' && <AdminSettingsSection shared={shared} />}
        {section === 'security' && <AdminSecuritySection shared={shared} />}
      </div>
    </div>
  );
}
