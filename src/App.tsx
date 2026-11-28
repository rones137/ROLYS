import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bell,
  Bookmark,
  BookOpen,
  Calendar,
  Compass,
  Crown,
  Flame,
  Home,
  Menu,
  MessageSquare,
  Search,
  Shield,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import { ANIVORA_ASSETS } from './constants/assets';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AnivoraLogo } from './components/AnivoraLogo';
import { OpeningSequence } from './components/OpeningSequence';
import { AuthModal } from './components/AuthModal';
import { HomeView } from './components/HomeView';
import { DiscoverView } from './components/DiscoverView';
import { ReleaseCalendarView } from './components/ReleaseCalendarView';
import { DetailView } from './components/DetailView';
import { StreamPlayerView } from './components/StreamPlayerView';
import { MangaReaderView } from './components/MangaReaderView';
import { AiCompanionView } from './components/AiCompanionView';
import { LibraryView } from './components/LibraryView';
import { CommunityView } from './components/CommunityView';
import { WatchPartyView } from './components/WatchPartyView';
import { GamificationView } from './components/GamificationView';
import { MembershipView } from './components/MembershipView';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/AdminView';
import { UpgradePromptModal } from './components/UpgradePromptModal';
import { CheckoutModal } from './components/CheckoutModal';
import { useDeviceFormFactor } from './hooks/useDeviceFormFactor';
import { getTierDefinition, type PlanTier } from './shared/entitlements';
import type {
  AppView,
  CommunityPostDoc,
  DiscoverCategory,
  HomeCatalogueResponse,
  MediaDetail,
  MediaSummary,
  MediaType,
  WeeklyScheduleResponse,
} from './types/anivora';

function AnivoraShell() {
  const formFactor = useDeviceFormFactor();
  const isPhoneShell = formFactor === 'mobile' || formFactor === 'tablet';
  const isTvShell = formFactor === 'tv';
  const {
    firebaseUser,
    isEmailVerified,
    userPublic,
    activeProfile,
    kidsMode,
    library,
    notifications,
    releaseAlerts,
    isAdmin,
    systemSettings,
    tierDefinitions,
    upgradePrompt,
    closeUpgradeModal,
    refreshEntitlement,
    getIdToken,
    openAuthModal,
    setPendingActionCode,
    applyVerificationCode,
    upsertLibraryItem,
    toggleReleaseAlert,
    reconcileReleaseAlerts,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();

  const [view, setView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('party')) return 'watch-party';
    if (params.get('checkout')) return 'membership';
    if (params.get('view') === 'profile') return 'profile';
    return 'home';
  });
  const [globalCheckout, setGlobalCheckout] = useState<{
    tier: PlanTier;
    name: string;
  } | null>(null);
  const [checkoutBanner, setCheckoutBanner] = useState<{
    kind: 'success' | 'cancelled';
    text: string;
  } | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('checkout');
    if (status === 'success') {
      return {
        kind: 'success',
        text: 'Confirming your payment with the card processor…',
      };
    }
    if (status === 'cancelled') {
      return {
        kind: 'cancelled',
        text: 'Checkout was cancelled before payment completed. No charges were placed.',
      };
    }
    return null;
  });
  const [showOpening, setShowOpening] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') || params.get('party') || params.get('mode')) return false;
    try {
      return window.localStorage.getItem('anivora_intro_auto_skip') !== 'true';
    } catch {
      return true;
    }
  });
  const [replayingOpening, setReplayingOpening] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [discoverCategory, setDiscoverCategory] = useState<DiscoverCategory>('TRENDING');
  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedMedia, setSelectedMedia] = useState<{ type: MediaType; id: number } | null>(null);
  const [activePlayerMedia, setActivePlayerMedia] = useState<MediaDetail | null>(null);
  const [partySeedMedia, setPartySeedMedia] = useState<MediaDetail | null>(null);

  const [homeCatalogue, setHomeCatalogue] = useState<HomeCatalogueResponse | null>(null);
  const [loadingHome, setLoadingHome] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyScheduleResponse | null>(null);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [communityPosts, setCommunityPosts] = useState<CommunityPostDoc[]>([]);

  const loadHome = async () => {
    setLoadingHome(true);
    setHomeError(null);
    try {
      const res = await fetch(`/api/catalogue/home?kids=${kidsMode}`);
      if (!res.ok) throw new Error('Unable to load ANIVORA catalogue.');
      const json = (await res.json()) as HomeCatalogueResponse;
      setHomeCatalogue(json);
    } catch (err) {
      setHomeError(err instanceof Error ? err.message : 'Failed to reach catalogue API.');
    } finally {
      setLoadingHome(false);
    }
  };

  const loadSchedule = async () => {
    setLoadingSchedule(true);
    setScheduleError(null);
    try {
      const res = await fetch(`/api/catalogue/schedule?kids=${kidsMode}`);
      if (!res.ok) throw new Error('Unable to load weekly airing schedule.');
      const json = (await res.json()) as WeeklyScheduleResponse;
      setWeeklySchedule(json);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Failed to load weekly schedule.');
    } finally {
      setLoadingSchedule(false);
    }
  };

  useEffect(() => {
    void loadHome();
    void loadSchedule();
  }, [kidsMode]);

  useEffect(() => {
    if (checkoutBanner?.kind !== 'success') return;

    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const provider = (params.get('provider') || 'stripe') as
      | 'stripe'
      | 'paypal'
      | 'paystack'
      | 'anivora';
    const sessionId = params.get('session_id') || '';

    const confirm = async () => {
      try {
        if (sessionId) {
          const token = await getIdToken();
          const res = await fetch('/api/payments/checkout/confirm', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ provider, sessionId }),
          });
          const data = (await res.json()) as {
            ok?: boolean;
            activated?: boolean;
            liveMode?: boolean;
            planTier?: string;
            error?: string;
            pendingWebhook?: boolean;
          };
          if (!cancelled) {
            if (res.ok && data.activated) {
              setCheckoutBanner({
                kind: 'success',
                text: data.liveMode
                  ? `Payment received. Your ${data.planTier || 'paid'} membership is now active.`
                  : `Payment confirmed${data.planTier ? ` · ${data.planTier} unlocked` : ''}. ${
                      data.liveMode === false
                        ? 'Stripe is in test mode — use sk_live_ keys for real charges.'
                        : ''
                    }`.trim(),
              });
            } else if (res.ok && data.pendingWebhook) {
              setCheckoutBanner({
                kind: 'success',
                text: 'Payment submitted. Membership finalizes when the processor webhook is verified.',
              });
            } else {
              setCheckoutBanner({
                kind: 'cancelled',
                text:
                  data.error ||
                  'Payment could not be confirmed yet. If you were charged, contact support with your receipt.',
              });
            }
          }
        }
      } catch {
        if (!cancelled) {
          setCheckoutBanner({
            kind: 'cancelled',
            text: 'Could not confirm payment with the server. Refresh after a moment or contact support if charged.',
          });
        }
      } finally {
        await refreshEntitlement();
        // Clean checkout query params from the URL after handling.
        params.delete('checkout');
        params.delete('provider');
        params.delete('session_id');
        const clean = params.toString()
          ? `${window.location.pathname}?${params.toString()}`
          : window.location.pathname;
        window.history.replaceState({}, '', clean);
      }
    };

    void confirm();
    return () => {
      cancelled = true;
    };
  }, [checkoutBanner?.kind, getIdToken, refreshEntitlement]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    if (mode === 'resetPassword' && oobCode) {
      setPendingActionCode({ mode: 'resetPassword', oobCode });
      openAuthModal('reset');
      params.delete('mode');
      params.delete('oobCode');
      params.delete('apiKey');
      params.delete('lang');
      const clean = params.toString() ? `${window.location.pathname}?${params.toString()}` : window.location.pathname;
      window.history.replaceState({}, '', clean);
    } else if (mode === 'verifyEmail' && oobCode) {
      void applyVerificationCode(oobCode).then(() => {
        openAuthModal(firebaseUser ? 'verify' : 'signin');
      });
      params.delete('mode');
      params.delete('oobCode');
      params.delete('apiKey');
      params.delete('lang');
      const clean = params.toString() ? `${window.location.pathname}?${params.toString()}` : window.location.pathname;
      window.history.replaceState({}, '', clean);
    }
  }, []);

  useEffect(() => {
    if (!weeklySchedule?.items.length || !firebaseUser) return;
    void reconcileReleaseAlerts(weeklySchedule.items);
  }, [weeklySchedule, firebaseUser, releaseAlerts, reconcileReleaseAlerts]);

  useEffect(() => {
    const toMs = (ts: unknown) =>
      ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function'
        ? (ts as { toMillis: () => number }).toMillis()
        : 0;
    const unsub = onSnapshot(
      query(collection(db, 'communityPosts'), where('likesCount', '>=', 0), limit(25)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityPostDoc, 'id'>),
        }));
        list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setCommunityPosts(list.slice(0, 6));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communityPosts')
    );
    return () => unsub();
  }, []);

  const navigate = (nextView: AppView, category?: string) => {
    if (category) {
      setDiscoverCategory(category as DiscoverCategory);
    }
    setView(nextView);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMediaDetail = (media: MediaSummary) => {
    setSelectedMedia({ type: media.type, id: media.id });
    setView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMediaMode = async (
    type: MediaType,
    id: number,
    mode: 'detail' | 'watch' | 'reader'
  ) => {
    if (mode === 'detail') {
      setSelectedMedia({ type, id });
      setView('detail');
      return;
    }
    try {
      const res = await fetch(`/api/catalogue/media/${type}/${id}`);
      if (res.ok) {
        const detail = (await res.json()) as MediaDetail;
        setActivePlayerMedia(detail);
        setSelectedMedia({ type, id });
        setView(mode);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {
      setSelectedMedia({ type, id });
      setView('detail');
    }
  };

  const handleQuickSave = async (media: MediaSummary) => {
    if (!firebaseUser) {
      openAuthModal();
      return;
    }
    await upsertLibraryItem(media, {
      status: media.type === 'ANIME' ? 'PLAN_TO_WATCH' : 'PLAN_TO_READ',
    });
  };

  const handleQuickToggleAlert = async (media: MediaSummary) => {
    if (!firebaseUser) {
      openAuthModal();
      return;
    }
    await toggleReleaseAlert(media);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    if (view !== 'manga' && view !== 'discover') {
      setView('discover');
    }
    setMobileMenuOpen(false);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems: { id: AppView; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'discover', label: 'Discover Anime', icon: <Compass className="w-4 h-4" /> },
    { id: 'calendar', label: 'Release Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'manga', label: 'Manga', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'ai', label: 'AI Companion', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'library', label: 'My Library', icon: <Bookmark className="w-4 h-4" /> },
    { id: 'community', label: 'Community', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'watch-party', label: 'Watch Parties', icon: <Users className="w-4 h-4" /> },
    { id: 'gamification', label: 'Quizzes & Wrapped', icon: <Trophy className="w-4 h-4" /> },
    { id: 'membership', label: 'Membership', icon: <Crown className="w-4 h-4" /> },
  ];

  const bottomTabs: { id: AppView | 'more'; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'discover', label: 'Discover', icon: <Compass className="w-5 h-5" /> },
    { id: 'library', label: 'Library', icon: <Bookmark className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
    { id: 'more', label: 'More', icon: <Menu className="w-5 h-5" /> },
  ];

  const immersivePlayer = view === 'watch' || view === 'reader';

  return (
    <div
      className="app-shell min-h-screen min-h-[100dvh] bg-[#08080D] text-[#F5F5F7] flex relative"
      data-form-factor={formFactor}
    >
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_top_left,rgba(177,18,38,0.14),transparent_42%),radial-gradient(ellipse_at_bottom_right,rgba(80,20,40,0.18),transparent_48%)]"
      />
      {/* Desktop / TV Sidebar */}
      <aside
        className={`${
          isTvShell ? 'flex' : 'hidden lg:flex'
        } flex-col w-60 fixed inset-y-0 bg-[#0C0C12]/92 backdrop-blur-xl border-r border-white/[0.07] z-30`}
      >
        <div className="h-16 px-5 flex items-center border-b border-white/[0.07]">
          <AnivoraLogo onClick={() => navigate('home')} />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`tv-focusable w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap touch-target ${
                  active
                    ? 'bg-[#B11226] text-[#F5F5F7] shadow-[0_10px_28px_-12px_rgba(226,27,60,0.7)]'
                    : 'text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/[0.04]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              aria-current={view === 'admin' ? 'page' : undefined}
              className={`tv-focusable w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap touch-target ${
                view === 'admin'
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#171720]'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Control Centre</span>
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-white/[0.07] text-xs text-[#A1A1AA]">
          <p className="font-medium text-[#F5F5F7]">YOUR ANIME. YOUR WORLD.</p>
          <p className="mt-0.5">Crimson Eclipse Edition</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && !isTvShell && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#101018] border-r border-white/10 h-full flex flex-col p-4 space-y-4 pt-[max(1rem,env(safe-area-inset-top))]">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
              <AnivoraLogo onClick={() => navigate('home')} />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="touch-target p-2 text-[#A1A1AA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Mobile">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={view === item.id ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium touch-target ${
                    view === item.id
                      ? 'bg-[#B11226] text-[#F5F5F7]'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium text-[#A1A1AA] hover:text-[#F5F5F7] touch-target"
                >
                  <Shield className="w-4 h-4" />
                  <span>Control Centre</span>
                </button>
              )}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div
        className={`relative z-10 flex-1 flex flex-col min-w-0 ${
          isTvShell || formFactor === 'desktop' ? 'lg:pl-60' : ''
        } ${isTvShell ? 'pl-60' : ''}`}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-20 min-h-16 h-auto py-2 bg-[#08080D]/75 backdrop-blur-xl border-b border-white/[0.07] px-4 md:px-8 flex items-center justify-between gap-3 safe-px">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {!isTvShell && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="lg:hidden touch-target p-2 rounded-lg bg-[#101018] border border-white/10 text-[#F5F5F7]"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className={isTvShell ? 'hidden' : 'lg:hidden'}>
              <AnivoraLogo compact onClick={() => navigate('home')} />
            </div>

            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                inputMode="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={isPhoneShell ? 'Search…' : 'Search anime, manga, genres...'}
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#101018] border border-white/10 rounded-lg text-[#F5F5F7] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E21B3C]"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {kidsMode && (
              <span className="hidden sm:inline-block text-xs font-medium text-[#FF3655] px-2">
                Kids Mode
              </span>
            )}

            <button
              type="button"
              onClick={() => navigate('library')}
              aria-label="Watchlist shortcuts"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#101018] hover:bg-[#171720] border border-white/10 text-xs font-medium text-[#F5F5F7]"
            >
              <Flame className="w-3.5 h-3.5 text-[#E21B3C]" />
              Watchlist
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-lg bg-[#101018] hover:bg-[#171720] border border-white/10 flex items-center justify-center text-[#F5F5F7]"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#E21B3C] text-[10px] font-mono flex items-center justify-center text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#101018] border border-white/15 rounded-xl p-3 shadow-2xl space-y-2 z-40">
                  <div className="flex items-center justify-between px-1">
                    <p className="text-xs font-semibold text-[#F5F5F7]">Notifications</p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="text-[11px] font-medium text-[#FF3655] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA] px-1 py-2">No notifications yet.</p>
                  ) : (
                    <div className="max-h-72 overflow-y-auto space-y-1.5">
                      {notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.read) void markNotificationRead(n.id);
                            if (n.mediaType && n.mediaId) {
                              setNotifOpen(false);
                              void openMediaMode(n.mediaType, n.mediaId, 'detail');
                            }
                          }}
                          className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors ${
                            n.read
                              ? 'bg-[#171720]/50 border-white/[0.04] text-[#A1A1AA]'
                              : 'bg-[#171720] border-[#B11226]/40 text-[#F5F5F7]'
                          }`}
                        >
                          <p className="font-medium">{n.title}</p>
                          <p className="text-[11px] text-[#A1A1AA] mt-0.5">{n.body}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {firebaseUser || userPublic ? (
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#101018] hover:bg-[#171720] border border-white/10 text-xs font-medium text-[#F5F5F7]"
              >
                <img
                  src={activeProfile?.avatarUrl || userPublic?.avatarUrl || ANIVORA_ASSETS.avatarRonin}
                  alt="Profile"
                  className="w-6 h-6 rounded object-cover"
                />
                <span className="hidden md:inline max-w-[110px] truncate">
                  {activeProfile?.name ||
                    userPublic?.displayName ||
                    userPublic?.username ||
                    (isEmailVerified ? 'Profile' : 'Verify Email')}
                </span>
                {isAdmin && (
                  <span className="hidden lg:inline text-[10px] font-mono uppercase tracking-wide text-[#FF3655]">
                    {userPublic?.planTier || 'ULTIMATE'}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Maintenance Banner / Non-Admin Gate */}
        {systemSettings.maintenanceMode && (
          <div className="bg-[#230910] border-b border-[#E21B3C]/40 px-4 md:px-8 py-2.5 text-xs text-[#F5F5F7] flex items-center justify-between gap-4">
            <span>
              <strong>Maintenance Mode Active:</strong> {systemSettings.maintenanceMessage}
            </span>
            {isAdmin && view !== 'admin' && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="px-2.5 py-1 rounded bg-[#B11226] hover:bg-[#E21B3C] text-[11px] font-medium whitespace-nowrap shrink-0"
              >
                Open Control Centre
              </button>
            )}
          </div>
        )}

        {/* Active Viewport */}
        <main
          className={`flex-1 w-full mx-auto ${
            view === 'home'
              ? 'max-w-none px-4 md:px-8 pt-0 pb-10'
              : 'max-w-[1440px] px-4 md:px-8 py-8'
          }`}
        >
          {systemSettings.maintenanceMode && !isAdmin && view !== 'profile' && view !== 'admin' ? (
            <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-4 max-w-xl mx-auto">
              <Shield className="w-9 h-9 text-[#E21B3C] mx-auto" />
              <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                Scheduled Platform Maintenance
              </h1>
              <p className="text-sm text-[#A1A1AA]">
                {systemSettings.maintenanceMessage ||
                  'ANIVORA is temporarily in maintenance mode while administrators update platform systems.'}
              </p>
              <div className="flex justify-center gap-3 pt-1">
                {!firebaseUser && !userPublic && (
                  <button
                    type="button"
                    onClick={() => openAuthModal()}
                    className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
                  >
                    Administrator Sign In
                  </button>
                )}
                {(firebaseUser || userPublic) && (
                  <button
                    type="button"
                    onClick={() => navigate('profile')}
                    className="px-4 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-medium text-[#F5F5F7]"
                  >
                    View Account & Support
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
          {view === 'home' && (
            <HomeView
              catalogue={homeCatalogue}
              loading={loadingHome}
              error={homeError}
              library={library}
              communityPosts={communityPosts}
              scheduleItems={weeklySchedule?.items || []}
              releaseAlerts={releaseAlerts}
              onRetry={() => void loadHome()}
              onSelectMedia={openMediaDetail}
              onQuickSave={(m) => void handleQuickSave(m)}
              onToggleAlert={(m) => void handleQuickToggleAlert(m)}
              onOpenLibraryMedia={(type, id, mode) => void openMediaMode(type, id, mode)}
              onNavigate={navigate}
              onSubscribeWithCard={(tier) => {
                const def = getTierDefinition(tier, tierDefinitions);
                setGlobalCheckout({ tier, name: def.name });
              }}
            />
          )}

          {view === 'discover' && (
            <DiscoverView
              mode="ANIME"
              initialCategory={discoverCategory}
              initialSearch={globalSearch}
              kidsSafe={kidsMode}
              library={library}
              onSelectMedia={openMediaDetail}
              onQuickSave={(m) => void handleQuickSave(m)}
            />
          )}

          {view === 'calendar' && (
            <ReleaseCalendarView
              schedule={weeklySchedule}
              loading={loadingSchedule}
              error={scheduleError}
              onRetry={() => void loadSchedule()}
              onSelectMedia={openMediaDetail}
              onWatchMedia={(type, id) => void openMediaMode(type, id, 'watch')}
            />
          )}

          {view === 'manga' && (
            <DiscoverView
              mode="MANGA"
              initialSearch={globalSearch}
              kidsSafe={kidsMode}
              library={library}
              onSelectMedia={openMediaDetail}
              onQuickSave={(m) => void handleQuickSave(m)}
            />
          )}

          {view === 'detail' && selectedMedia && (
            <DetailView
              mediaType={selectedMedia.type}
              mediaId={selectedMedia.id}
              onBack={() => setView(selectedMedia.type === 'MANGA' ? 'manga' : 'discover')}
              onSelectMedia={openMediaDetail}
              onOpenPlayer={(detail) => {
                setActivePlayerMedia(detail);
                setView('watch');
              }}
              onOpenReader={(detail) => {
                setActivePlayerMedia(detail);
                setView('reader');
              }}
              onCreateWatchParty={(detail) => {
                setPartySeedMedia(detail);
                setView('watch-party');
              }}
            />
          )}

          {view === 'watch' && activePlayerMedia && (
            <StreamPlayerView
              media={activePlayerMedia}
              onBack={() => setView('detail')}
              onStartWatchParty={(detail) => {
                setPartySeedMedia(detail);
                setView('watch-party');
              }}
            />
          )}

          {view === 'reader' && activePlayerMedia && (
            <MangaReaderView
              media={activePlayerMedia}
              onBack={() => setView('detail')}
            />
          )}

          {view === 'ai' && (
            <AiCompanionView
              onSelectMedia={openMediaDetail}
              onQuickSave={(m) => void handleQuickSave(m)}
            />
          )}

          {view === 'library' && (
            <LibraryView onOpenMedia={(type, id, mode) => void openMediaMode(type, id, mode)} />
          )}

          {view === 'community' && <CommunityView />}

          {view === 'watch-party' && <WatchPartyView seedMedia={partySeedMedia} />}

          {view === 'gamification' && (
            <GamificationView seasonalAnime={homeCatalogue?.seasonalAnime || []} />
          )}

          {view === 'membership' && <MembershipView checkoutBanner={checkoutBanner} />}

          {view === 'profile' && (
            <ProfileView onOpenMedia={(type, id, mode) => void openMediaMode(type, id, mode)} />
          )}

          {view === 'admin' && <AdminView onExitAdmin={() => navigate('home')} />}
            </>
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="desktop-footer border-t border-white/[0.06] px-4 md:px-8 py-6 text-xs text-[#A1A1AA] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src={ANIVORA_ASSETS.officialLogo}
              alt="ANIVORA official logo"
              className="w-7 h-7 rounded-md bg-black border border-white/10 object-contain shrink-0"
            />
            <p>ANIVORA · Your Anime. Your World.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <p>ANIVORA Curated Catalogue · Streaming &amp; manga adapters strictly enforce authorized sources.</p>
            <button
              type="button"
              onClick={() => {
                setReplayingOpening(true);
                setShowOpening(true);
              }}
              className="text-xs font-medium text-[#F5F5F7] hover:text-[#FF3655] transition-colors whitespace-nowrap shrink-0 underline underline-offset-4 decoration-white/20 hover:decoration-[#FF3655]"
            >
              Replay Intro
            </button>
          </div>
        </footer>
      </div>

      {/* Phone / tablet bottom navigation */}
      {isPhoneShell && !immersivePlayer && (
        <nav className="mobile-tab-bar lg:hidden" aria-label="Mobile tabs">
          {bottomTabs.map((tab) => {
            let active = false;
            if (tab.id === 'more') {
              active = mobileMenuOpen;
            } else if (tab.id === 'discover') {
              active = view === 'discover' || view === 'detail';
            } else if (tab.id === 'library') {
              // watch/reader hide this bar (immersivePlayer), so only library is active here
              active = view === 'library';
            } else {
              active = view === tab.id;
            }
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  if (tab.id === 'more') {
                    setMobileMenuOpen(true);
                    return;
                  }
                  navigate(tab.id);
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {showOpening && (
        <OpeningSequence
          forceImmediate={replayingOpening}
          onComplete={() => {
            setShowOpening(false);
            setReplayingOpening(false);
          }}
        />
      )}

      <AuthModal />
      <UpgradePromptModal
        prompt={upgradePrompt}
        tiers={tierDefinitions}
        onClose={closeUpgradeModal}
        onComparePlans={() => {
          closeUpgradeModal();
          navigate('membership');
        }}
        onSubscribeWithCard={(tier) => {
          closeUpgradeModal();
          const def = getTierDefinition(tier, tierDefinitions);
          setGlobalCheckout({ tier, name: def.name });
        }}
      />
      {globalCheckout && (
        <CheckoutModal
          open
          planTier={globalCheckout.tier}
          planName={globalCheckout.name}
          onClose={() => setGlobalCheckout(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AnivoraShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
