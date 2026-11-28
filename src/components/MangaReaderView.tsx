import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FileText,
  HardDriveDownload,
  Lock,
  Rows3,
  ShieldCheck,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import type {
  LibraryEntryDoc,
  MangaChapterResponse,
  MangaPageAsset,
  MediaDetail,
  PlanTier,
} from '../types/anivora';

interface MangaReaderViewProps {
  media: MediaDetail;
  onBack: () => void;
}

type ReaderMode = 'SINGLE' | 'DOUBLE' | 'SCROLL';
type ReadingDirection = 'RTL' | 'LTR';
type FitMode = 'FIT_SCREEN' | 'FIT_WIDTH';

function MangaPanelCanvas({
  page,
  fitMode,
}: {
  page: MangaPageAsset;
  fitMode: FitMode;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [page.imageUrl]);

  if (page.imageUrl && !imgFailed) {
    return (
      <div
        className={`relative rounded-lg overflow-hidden bg-[#101018] border border-white/10 flex items-center justify-center select-none ${
          fitMode === 'FIT_SCREEN' ? 'max-h-[80vh] mx-auto' : 'w-full'
        }`}
      >
        <img
          src={page.imageUrl}
          alt={page.caption}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={
            fitMode === 'FIT_SCREEN'
              ? 'max-h-[78vh] w-auto max-w-full object-contain mx-auto'
              : 'w-full h-auto object-contain'
          }
        />
        <span className="absolute bottom-2 right-2 bg-[#08080D]/80 border border-white/10 rounded px-2 py-0.5 text-[10px] font-mono tabular-nums text-[#A1A1AA]">
          P.{String(page.pageNumber).padStart(2, '0')}
        </span>
      </div>
    );
  }

  const toneClass =
    page.panelTone === 'crimson'
      ? 'from-[#230910] via-[#101018] to-[#08080D]'
      : page.panelTone === 'eclipse'
      ? 'from-[#161626] via-[#101018] to-[#08080D]'
      : 'from-[#171720] via-[#0E0E15] to-[#08080D]';

  return (
    <div
      className={`bg-gradient-to-b ${toneClass} border border-white/15 rounded-lg p-6 md:p-10 flex flex-col justify-between select-none ${
        fitMode === 'FIT_SCREEN' ? 'aspect-[2/3] max-h-[78vh] mx-auto' : 'aspect-[2/3] w-full'
      }`}
    >
      <div className="flex items-center justify-between text-[11px] font-mono text-[#A1A1AA] border-b border-white/10 pb-3">
        <span>{page.sceneHint}</span>
        <span className="tabular-nums">P.{String(page.pageNumber).padStart(2, '0')}</span>
      </div>

      {/* Illustrated Graphic Novel Frame Composition */}
      <div className="my-auto py-8 space-y-6">
        <div className="grid grid-cols-12 gap-3 h-48">
          <div className="col-span-7 rounded border border-white/15 bg-[#08080D]/70 p-4 flex items-end relative overflow-hidden">
            <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-[#B11226]/30 blur-xl" />
            <p className="text-xs font-medium text-[#F5F5F7] relative z-10">{page.title}</p>
          </div>
          <div className="col-span-5 rounded border border-[#B11226]/40 bg-[#101018]/80 p-3 flex flex-col justify-between">
            <div className="w-8 h-8 rounded-full border border-[#E21B3C] bg-[#B11226]/30 ml-auto" />
            <p className="text-[11px] text-[#A1A1AA]">
              {imgFailed ? 'Image host unavailable' : 'ANIVORA Showcase Panel'}
            </p>
          </div>
        </div>
        <div className="rounded border border-white/10 bg-[#08080D]/60 p-4">
          <p className="text-sm text-[#F5F5F7] leading-relaxed">{page.caption}</p>
        </div>
      </div>

      <div className="text-right text-[11px] font-mono text-[#A1A1AA] border-t border-white/10 pt-2">
        {imgFailed ? 'Fallback Reader Panel' : 'Authorized Showcase Edition'}
      </div>
    </div>
  );
}

export function MangaReaderView({ media, onBack }: MangaReaderViewProps) {
  const {
    firebaseUser,
    library,
    upsertLibraryItem,
    effectiveTier,
    getIdToken,
    openAuthModal,
    openUpgradeModal,
    refreshEntitlement,
  } = useAuth();
  const existingEntry = library.find((l) => l.id === `MANGA_${media.id}`);

  const [chapter, setChapter] = useState(Math.max(1, existingEntry?.progress || 1));
  const [pageIdx, setPageIdx] = useState(Math.max(0, (existingEntry?.lastPage || 1) - 1));
  const [positionHydrated, setPositionHydrated] = useState(!firebaseUser);
  const [resumedLabel, setResumedLabel] = useState<string | null>(null);
  const [useShowcaseDemo, setUseShowcaseDemo] = useState(false);
  const [data, setData] = useState<MangaChapterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessGate, setAccessGate] = useState<{
    code: string;
    message: string;
    requiredTier: PlanTier;
    currentTier: PlanTier;
  } | null>(null);
  const [offlineStatus, setOfflineStatus] = useState<string | null>(null);
  const [savingOffline, setSavingOffline] = useState(false);

  const [readerMode, setReaderMode] = useState<ReaderMode>('SINGLE');
  const [direction, setDirection] = useState<ReadingDirection>('RTL');
  const [fitMode, setFitMode] = useState<FitMode>('FIT_SCREEN');
  const [zoom, setZoom] = useState(100);
  const [brightness, setBrightness] = useState(100);

  // Retrieve the last known chapter & page directly from Firestore when resuming
  useEffect(() => {
    if (!firebaseUser) {
      setPositionHydrated(true);
      return;
    }
    let active = true;
    setPositionHydrated(false);
    const mediaKey = `MANGA_${media.id}`;
    const docPath = `users/${firebaseUser.uid}/library/${mediaKey}`;

    async function fetchSavedReadingPosition() {
      try {
        const snap = await getDoc(doc(db, 'users', firebaseUser!.uid, 'library', mediaKey));
        if (!active) return;
        if (snap.exists()) {
          const saved = snap.data() as LibraryEntryDoc;
          const savedChapter = Math.max(1, saved.progress || 1);
          const savedPage = Math.max(1, saved.lastPage || 1);
          setChapter(savedChapter);
          setPageIdx(savedPage - 1);
          if (savedChapter > 1 || savedPage > 1) {
            setResumedLabel(`Resumed at Ch. ${savedChapter} · Page ${savedPage}`);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, docPath);
      } finally {
        if (active) setPositionHydrated(true);
      }
    }

    void fetchSavedReadingPosition();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid, media.id]);

  const [fallbackPublisherUrl, setFallbackPublisherUrl] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const lastSavedPosRef = useRef<string | null>(null);

  useEffect(() => {
    lastSavedPosRef.current = null;
  }, [media.id]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      setAccessGate(null);
      setFallbackPublisherUrl(null);
      setFallbackNotice(null);
      try {
        const token = firebaseUser ? await getIdToken() : null;
        const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
        const res = await fetch(
          `/api/providers/manga/${media.id}/${chapter}?demo=${useShowcaseDemo}`,
          { headers }
        );
        if (res.status === 403) {
          const gate = (await res.json()) as {
            error?: string;
            code?: string;
            requiredTier?: PlanTier;
            currentTier?: PlanTier;
          };
          if (active) {
            setData(null);
            setAccessGate({
              code: gate.code || 'SUBSCRIPTION_REQUIRED',
              message: gate.error || 'Upgrade your ANIVORA membership to read this manga.',
              requiredTier: gate.requiredTier || 'BASIC',
              currentTier: gate.currentTier || effectiveTier,
            });
          }
          return;
        }
        if (!res.ok) {
          throw new Error(`Unable to load chapter ${chapter} (HTTP ${res.status}).`);
        }
        const json = (await res.json()) as MangaChapterResponse;
        if (!active) return;

        // If no hosted pages exist for this title/chapter, auto-load showcase panels while keeping the official publisher link accessible
        if (!useShowcaseDemo && (!json.authorized || json.pages.length === 0)) {
          setFallbackPublisherUrl(json.externalUrl || null);
          setFallbackNotice(json.notice || 'No directly hosted chapters are available for this title right now.');
          const demoRes = await fetch(`/api/providers/manga/${media.id}/${chapter}?demo=true`, { headers });
          if (!demoRes.ok) {
            throw new Error(`Unable to load showcase pages (HTTP ${demoRes.status}).`);
          }
          const demoJson = (await demoRes.json()) as MangaChapterResponse;
          if (!active) return;
          setData(demoJson);
          if (demoJson.pages.length > 0) {
            setPageIdx((prev) => Math.min(prev, demoJson.pages.length - 1));
          }
          return;
        }

        setData(json);
        if (json.pages.length > 0) {
          setPageIdx((prev) => Math.min(prev, json.pages.length - 1));
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load manga chapter.');
          setData(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [media.id, chapter, useShowcaseDemo, reloadTick, firebaseUser?.uid, effectiveTier, getIdToken]);

  const handleSaveChapterOffline = async () => {
    if (!firebaseUser) {
      openAuthModal('signin');
      return;
    }
    setSavingOffline(true);
    setOfflineStatus(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/downloads/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          mediaType: 'MANGA',
          mediaId: media.id,
          episodeOrChapter: chapter,
          title: media.title,
          coverImage: media.coverImage,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        code?: string;
        requiredTier?: PlanTier;
        currentTier?: PlanTier;
      };
      if (res.status === 403) {
        openUpgradeModal({
          title: 'Offline Chapter Downloads Locked',
          message:
            json.error ||
            'Offline chapter downloads require a Premium or Ultimate membership.',
          currentTier: json.currentTier || effectiveTier,
          requiredTier: json.requiredTier || 'PREMIUM',
          reasonCode: json.code,
        });
        return;
      }
      if (!res.ok) {
        setOfflineStatus(json.error || 'Unable to authorize offline chapter save.');
        return;
      }
      setOfflineStatus(`Chapter ${chapter} saved for offline reading.`);
      await refreshEntitlement();
    } finally {
      setSavingOffline(false);
    }
  };

  // Persist last reading position to Firestore once hydrated, loaded, and meaningfully progressed or already tracked
  useEffect(() => {
    if (!firebaseUser || !positionHydrated || loading || !data?.authorized) return;
    if (!existingEntry && chapter === 1 && pageIdx === 0) return;
    const posKey = `${media.id}:${chapter}:${pageIdx + 1}`;
    if (lastSavedPosRef.current === posKey) return;
    lastSavedPosRef.current = posKey;
    void upsertLibraryItem(media, {
      status: 'READING',
      progress: chapter,
      lastPage: pageIdx + 1,
    }).catch(() => {});
  }, [firebaseUser, positionHydrated, loading, data?.authorized, media.id, chapter, pageIdx, existingEntry]);

  const pages = data?.pages || [];
  const totalPages = pages.length;

  const stepPage = (delta: number) => {
    if (!totalPages) return;
    const step = readerMode === 'DOUBLE' ? 2 : 1;
    const effectiveDelta = direction === 'RTL' ? -delta : delta;
    const maxStart =
      readerMode === 'DOUBLE' && totalPages > 1 ? Math.max(0, totalPages - 2) : totalPages - 1;
    setPageIdx((prev) => Math.min(maxStart, Math.max(0, prev + effectiveDelta * step)));
  };

  useEffect(() => {
    if (readerMode === 'SCROLL' || !totalPages) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPage(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepPage(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readerMode, direction, totalPages]);

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#101018] border border-white/[0.08] rounded-xl p-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <span className="text-white/20">|</span>
          <h1 className="font-display text-sm md:text-base font-semibold text-[#F5F5F7] truncate max-w-xs">
            {media.title} · Ch. {chapter}
          </h1>
          {resumedLabel && (
            <span className="text-xs text-[#FF3655] tabular-nums hidden sm:inline">
              · {resumedLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Reader Modes */}
          <div className="flex items-center bg-[#171720] rounded-lg p-1 border border-white/[0.06]">
            <button
              type="button"
              onClick={() => setReaderMode('SINGLE')}
              className={`px-2.5 py-1 text-xs rounded flex items-center gap-1 ${
                readerMode === 'SINGLE' ? 'bg-[#B11226] text-[#F5F5F7]' : 'text-[#A1A1AA]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Single
            </button>
            <button
              type="button"
              onClick={() => setReaderMode('DOUBLE')}
              className={`px-2.5 py-1 text-xs rounded flex items-center gap-1 ${
                readerMode === 'DOUBLE' ? 'bg-[#B11226] text-[#F5F5F7]' : 'text-[#A1A1AA]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              Double
            </button>
            <button
              type="button"
              onClick={() => setReaderMode('SCROLL')}
              className={`px-2.5 py-1 text-xs rounded flex items-center gap-1 ${
                readerMode === 'SCROLL' ? 'bg-[#B11226] text-[#F5F5F7]' : 'text-[#A1A1AA]'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              Scroll
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDirection((d) => (d === 'RTL' ? 'LTR' : 'RTL'))}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7]"
          >
            Direction: {direction}
          </button>

          <button
            type="button"
            onClick={() => setFitMode((f) => (f === 'FIT_SCREEN' ? 'FIT_WIDTH' : 'FIT_SCREEN'))}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7]"
          >
            {fitMode === 'FIT_SCREEN' ? 'Fit Screen' : 'Fit Width'}
          </button>

          <div className="flex items-center gap-1.5 bg-[#171720] border border-white/10 rounded-lg px-2 py-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(60, z - 10))}
              aria-label="Zoom out"
              className="text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono tabular-nums text-[#F5F5F7] w-10 text-center">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(150, z + 10))}
              aria-label="Zoom in"
              className="text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <label className="flex items-center gap-1.5 bg-[#171720] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-[#A1A1AA]">
            <Sun className="w-3.5 h-3.5" />
            <input
              type="range"
              min={55}
              max={120}
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
              aria-label="Reader brightness"
              className="w-16 accent-[#E21B3C]"
            />
          </label>

          <button
            type="button"
            disabled={savingOffline}
            onClick={() => void handleSaveChapterOffline()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7] hover:border-[#E21B3C]"
          >
            {data?.offlineDownloadsEnabled ? (
              <HardDriveDownload className="w-3.5 h-3.5 text-[#E21B3C]" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#FF3655]" />
            )}
            {savingOffline ? 'Saving...' : 'Save Offline'}
          </button>
        </div>
      </div>

      {offlineStatus && (
        <div className="bg-[#101018] border border-emerald-500/40 rounded-lg px-4 py-2 text-xs text-emerald-300">
          {offlineStatus}
        </div>
      )}

      {/* Reader Viewport */}
      {accessGate ? (
        <div className="bg-[#101018] border border-[#E21B3C]/40 rounded-xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#B11226]/25 border border-[#E21B3C]/50 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-[#FF3655]" />
          </div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#FF3655]">
            {accessGate.currentTier} Plan · {accessGate.requiredTier} Required
          </p>
          <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
            Membership Upgrade Required
          </h2>
          <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">{accessGate.message}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                openUpgradeModal({
                  title: `Upgrade to ${accessGate.requiredTier}`,
                  message: accessGate.message,
                  currentTier: accessGate.currentTier,
                  requiredTier: accessGate.requiredTier,
                  reasonCode: accessGate.code,
                })
              }
              className="px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-semibold text-[#F5F5F7]"
            >
              Upgrade Membership
            </button>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="px-4 py-2.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              Retry Check
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="h-[520px] rounded-xl bg-[#101018] animate-pulse" />
      ) : loadError ? (
        <div className="bg-[#101018] border border-[#E21B3C]/50 rounded-xl p-10 text-center space-y-4">
          <p className="text-sm font-medium text-[#F5F5F7]">{loadError}</p>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
          >
            Retry Loading Chapter
          </button>
        </div>
      ) : data?.authorized && pages.length > 0 ? (
        <div
          className="overflow-auto rounded-xl bg-[#08080D] border border-white/[0.06] p-4 md:p-6"
          style={{ filter: `brightness(${brightness}%)` }}
        >
          <div
            className="mx-auto transition-transform duration-150"
            style={{ width: `${zoom}%`, maxWidth: readerMode === 'DOUBLE' ? '1100px' : '720px' }}
          >
            {readerMode === 'SCROLL' && (
              <div className="space-y-6">
                {pages.map((p) => (
                  <MangaPanelCanvas key={p.pageNumber} page={p} fitMode="FIT_WIDTH" />
                ))}
              </div>
            )}

            {readerMode === 'SINGLE' && pages[pageIdx] && (
              <MangaPanelCanvas page={pages[pageIdx]} fitMode={fitMode} />
            )}

            {readerMode === 'DOUBLE' && (
              <div
                className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${
                  direction === 'RTL' ? 'md:[direction:rtl]' : ''
                }`}
              >
                {pages[pageIdx] && (
                  <div className="[direction:ltr]">
                    <MangaPanelCanvas page={pages[pageIdx]} fitMode={fitMode} />
                  </div>
                )}
                {pages[pageIdx + 1] && (
                  <div className="[direction:ltr]">
                    <MangaPanelCanvas page={pages[pageIdx + 1]} fitMode={fitMode} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-[#E21B3C] mx-auto" />
          <div className="max-w-lg mx-auto space-y-2">
            <h2 className="font-display text-xl font-semibold text-[#F5F5F7]">
              {data?.providerLabel || 'Authorized Manga Provider Required'}
            </h2>
            <p className="text-sm text-[#A1A1AA]">{data?.notice}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {data?.externalUrl && (
              <a
                href={data.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2C] border border-white/15 text-sm font-medium text-[#F5F5F7]"
              >
                <BookOpen className="w-4 h-4 text-[#E21B3C]" />
                Read on Official Publisher
              </a>
            )}
            <button
              type="button"
              onClick={() => setUseShowcaseDemo(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
            >
              <BookOpen className="w-4 h-4" />
              Open Authorized Reader Showcase
            </button>
          </div>
        </div>
      )}

      {/* External Official Publisher Notice */}
      {fallbackNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#101018] border border-[#B11226]/35 text-xs text-[#A1A1AA]">
          <span>
            {fallbackNotice} Showing interactive ANIVORA Showcase pages below.
          </span>
          {fallbackPublisherUrl && (
            <a
              href={fallbackPublisherUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Read on Official Publisher
            </a>
          )}
        </div>
      )}

      {/* Provider Label Notice */}
      {data?.providerLabel && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-[#101018] border border-white/[0.06] text-xs text-[#A1A1AA]">
          <span>{data.providerLabel}</span>
          {data.externalUrl && (
            <a
              href={data.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FF3655] hover:underline"
            >
              Open Official Publisher Release
            </a>
          )}
        </div>
      )}

      {/* Bottom Chapter & Page Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#101018] border border-white/[0.08] rounded-xl p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={chapter <= 1}
            onClick={() => {
              setChapter((c) => Math.max(1, c - 1));
              setPageIdx(0);
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7] disabled:opacity-40"
          >
            Prev Chapter
          </button>
          <span className="text-xs font-mono tabular-nums text-[#A1A1AA] px-2">
            Chapter {chapter} / {data?.totalChapters || 12}
          </span>
          <button
            type="button"
            disabled={chapter >= (data?.totalChapters || 12)}
            onClick={() => {
              const maxChapters = data?.totalChapters || 12;
              setChapter((c) => Math.min(maxChapters, c + 1));
              setPageIdx(0);
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7] disabled:opacity-40"
          >
            Next Chapter
          </button>
        </div>

        {data?.authorized && readerMode !== 'SCROLL' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepPage(-1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7]"
            >
              <ChevronLeft className="w-4 h-4" />
              {direction === 'RTL' ? 'Next' : 'Prev'}
            </button>
            <span className="text-xs font-mono tabular-nums text-[#F5F5F7] px-2">
              Page {pageIdx + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => stepPage(1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7]"
            >
              {direction === 'RTL' ? 'Prev' : 'Next'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
