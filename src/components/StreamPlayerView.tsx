import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  HardDriveDownload,
  Keyboard,
  LayoutGrid,
  List,
  ListVideo,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  ShieldCheck,
  SkipForward,
  Tv,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ANIVORA_ASSETS } from '../constants/assets';
import { useAuth } from '../context/AuthContext';
import { resolveTestPlaybackSource } from '../shared/testPlayback';
import type {
  EpisodeListItem,
  LibraryEntryDoc,
  MediaDetail,
  PlanTier,
  SeriesEpisodesResponse,
  StreamSourceResponse,
} from '../types/anivora';

interface StreamPlayerViewProps {
  media: MediaDetail;
  onBack: () => void;
  onStartWatchParty?: (media: MediaDetail) => void;
}

interface ShowcaseCue {
  start: number;
  end: number;
  en: string;
  ja: string;
}

const SHOWCASE_CUES: ShowcaseCue[] = [
  {
    start: 2,
    end: 10,
    en: 'Demo test playback · No anime distribution license. Player controls are live.',
    ja: 'デモ再生のみ・商業アニメ配信ライセンスなし。プレイヤー操作は有効です。',
  },
  {
    start: 11,
    end: 20,
    en: 'Use keyboard shortcuts: Space to pause, J/L to skip 10s, F for fullscreen.',
    ja: 'ショートカット: Spaceで一時停止、J/Lで10秒スキップ、Fで全画面表示。',
  },
  {
    start: 21,
    end: 32,
    en: 'Timestamps automatically save every 30 seconds when signed in.',
    ja: 'サインイン時、再生位置は30秒ごとに自動保存されます。',
  },
];

const EPISODES_PER_PAGE = 24;

export function StreamPlayerView({ media, onBack, onStartWatchParty }: StreamPlayerViewProps) {
  const {
    firebaseUser,
    userPublic,
    library,
    upsertLibraryItem,
    effectiveTier,
    entitlement,
    deviceId,
    getIdToken,
    openAuthModal,
    openUpgradeModal,
    refreshEntitlement,
  } = useAuth();
  const isSignedIn = Boolean(firebaseUser || userPublic);
  const existingEntry = library.find((l) => l.id === `ANIME_${media.id}`);

  const [episodesData, setEpisodesData] = useState<SeriesEpisodesResponse | null>(null);
  const [loadingEpisodes, setLoadingEpisodes] = useState(true);
  const [episodesError, setEpisodesError] = useState<string | null>(null);
  const [episodesRetryNonce, setEpisodesRetryNonce] = useState(0);
  const [episodeDrawerOpen, setEpisodeDrawerOpen] = useState(false);
  const [episodeLayout, setEpisodeLayout] = useState<'LIST' | 'GRID'>('LIST');
  const [episodeSearch, setEpisodeSearch] = useState('');
  const [failedThumbs, setFailedThumbs] = useState<Record<number, boolean>>({});

  const fallbackEpisodeCount = Math.max(1, media.episodes || 12);
  const [episode, setEpisode] = useState<number>(Math.max(1, existingEntry?.progress || 1));
  const [episodePage, setEpisodePage] = useState<number>(
    Math.floor((Math.max(1, existingEntry?.progress || 1) - 1) / EPISODES_PER_PAGE)
  );
  const [useShowcaseDemo, setUseShowcaseDemo] = useState(true);
  const [playerMode, setPlayerMode] = useState<'HLS' | 'TRAILER'>('HLS');
  // Start buffering the known local demo clip immediately — don't wait on the stream API.
  const [source, setSource] = useState<StreamSourceResponse | null>(() =>
    resolveTestPlaybackSource(media.id, Math.max(1, existingEntry?.progress || 1))
  );
  const [loadingSource, setLoadingSource] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [accessGate, setAccessGate] = useState<{
    code: string;
    message: string;
    requiredTier: PlanTier;
    currentTier: PlanTier;
  } | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [savingOffline, setSavingOffline] = useState(false);
  const [streamRetryNonce, setStreamRetryNonce] = useState(0);
  const streamSessionIdRef = useRef<string>(
    `stream-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  );

  const [savedResumeSec, setSavedResumeSec] = useState<number>(existingEntry?.lastPositionSec || 0);
  const [resumedNoticeSec, setResumedNoticeSec] = useState<number | null>(null);
  const [lastSavedSec, setLastSavedSec] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const pendingResumeRef = useRef<number>(0);
  const latestTimeRef = useRef<number>(0);
  const episodeRef = useRef<number>(episode);
  const authorizedRef = useRef<boolean>(false);
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clickDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [bufferedTime, setBufferedTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  // Start muted so browsers allow immediate autoplay; users can unmute from controls.
  const [muted, setMuted] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [theatreMode, setTheatreMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [autoplayNext, setAutoplayNext] = useState(true);
  const [selectedAudio, setSelectedAudio] = useState('jp');
  const [selectedSubtitle, setSelectedSubtitle] = useState('en');
  const [selectedQuality, setSelectedQuality] = useState('Auto');
  const [hlsLevels, setHlsLevels] = useState<{ index: number; height: number }[]>([]);
  const [hlsAudioTracks, setHlsAudioTracks] = useState<{ id: number; name: string; lang?: string }[]>([]);
  const [hlsSubtitleTracks, setHlsSubtitleTracks] = useState<{ id: number; name: string; lang?: string }[]>([]);
  const [nativeSubtitleText, setNativeSubtitleText] = useState<string>('');

  const [controlsVisible, setControlsVisible] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [hoverTime, setHoverTime] = useState<{ sec: number; leftPct: number } | null>(null);
  const [isDraggingTimeline, setIsDraggingTimeline] = useState(false);
  const [upNextCountdown, setUpNextCountdown] = useState<number | null>(null);
  const [pulseFeedback, setPulseFeedback] = useState<'play' | 'pause' | 'back' | 'forward' | null>(null);

  episodeRef.current = episode;
  authorizedRef.current = Boolean(source?.authorized);

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const hrs = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    if (hrs > 0) {
      return `${hrs}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const triggerPulse = (kind: 'play' | 'pause' | 'back' | 'forward') => {
    setPulseFeedback(kind);
    setTimeout(() => {
      setPulseFeedback((curr) => (curr === kind ? null : curr));
    }, 520);
  };

  const bumpControlsVisibility = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimerRef.current) {
      clearTimeout(hideControlsTimerRef.current);
    }
    hideControlsTimerRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setControlsVisible(false);
      }
    }, 2800);
  }, []);

  // Retrieve the last known episode & timestamp directly from Firestore when resuming
  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    const mediaKey = `ANIME_${media.id}`;
    const docPath = `users/${firebaseUser.uid}/library/${mediaKey}`;

    async function fetchLastPosition() {
      try {
        const snap = await getDoc(doc(db, 'users', firebaseUser!.uid, 'library', mediaKey));
        if (!active || !snap.exists()) return;
        const data = snap.data() as LibraryEntryDoc;
        const savedEp = Math.max(1, data.progress || 1);
        const savedPos = Math.max(0, Number(data.lastPositionSec || 0));
        setEpisode(savedEp);
        setEpisodePage(Math.floor((savedEp - 1) / EPISODES_PER_PAGE));
        setSavedResumeSec(savedPos);
        if (savedPos > 3) {
          pendingResumeRef.current = savedPos;
          const video = videoRef.current;
          if (
            savedEp === episodeRef.current &&
            video &&
            video.readyState >= 1 &&
            video.currentTime < 3
          ) {
            const mediaDuration = video.duration || 0;
            if (mediaDuration === 0 || savedPos < mediaDuration - 2) {
              video.currentTime = savedPos;
              latestTimeRef.current = savedPos;
              setCurrentTime(savedPos);
              setResumedNoticeSec(savedPos);
              pendingResumeRef.current = 0;
            }
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, docPath);
      }
    }

    void fetchLastPosition();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid, media.id]);

  // Keep pending resume aligned if switching episodes
  useEffect(() => {
    setUpNextCountdown(null);
    if (existingEntry && existingEntry.progress === episode && existingEntry.lastPositionSec) {
      const sec = Math.max(0, Number(existingEntry.lastPositionSec));
      setSavedResumeSec(sec);
      if (sec > 3) {
        pendingResumeRef.current = sec;
      }
    } else if (existingEntry && existingEntry.progress !== episode) {
      setSavedResumeSec(0);
      pendingResumeRef.current = 0;
      latestTimeRef.current = 0;
      setCurrentTime(0);
      setBufferedTime(0);
      setResumedNoticeSec(null);
    }
  }, [episode, existingEntry?.progress, existingEntry?.lastPositionSec]);

  // Fetch the list of all available episodes for the selected series
  useEffect(() => {
    let active = true;
    async function loadEpisodes() {
      setLoadingEpisodes(true);
      setEpisodesError(null);
      try {
        const res = await fetch(`/api/catalogue/media/ANIME/${media.id}/episodes`);
        if (!res.ok) throw new Error('Unable to load series episode list.');
        const data = (await res.json()) as SeriesEpisodesResponse;
        if (active) {
          setEpisodesData(data);
          setFailedThumbs({});
          setEpisode((curr) =>
            data.availableCount > 0 ? Math.min(curr, data.availableCount) : curr
          );
        }
      } catch (err) {
        if (active) {
          setEpisodesError(err instanceof Error ? err.message : 'Failed to load episodes.');
        }
      } finally {
        if (active) setLoadingEpisodes(false);
      }
    }
    void loadEpisodes();
    return () => {
      active = false;
    };
  }, [media.id, episodesRetryNonce]);

  const availableEpisodes: EpisodeListItem[] = useMemo(() => {
    if (episodesData?.episodes && episodesData.episodes.length > 0) {
      return episodesData.episodes;
    }
    return Array.from({ length: fallbackEpisodeCount }, (_, idx) => ({
      episode: idx + 1,
      title: media.format === 'MOVIE' ? 'Full Feature' : `Episode ${idx + 1}`,
      thumbnail: media.bannerImage || media.coverImage || ANIVORA_ASSETS.heroBackdrop,
      durationMinutes: media.duration ?? null,
      airedAt: null,
      available: true,
      providerNote: null,
    }));
  }, [episodesData, fallbackEpisodeCount, media]);

  const totalEpisodes = episodesData?.availableCount || availableEpisodes.length;
  const currentEpisodeMeta = useMemo(
    () =>
      availableEpisodes.find((e) => e.episode === episode) || {
        episode,
        title: `Episode ${episode}`,
        thumbnail: media.bannerImage || media.coverImage || ANIVORA_ASSETS.heroBackdrop,
        durationMinutes: media.duration ?? null,
        airedAt: null,
        available: true,
        providerNote: null,
      },
    [availableEpisodes, episode, media]
  );

  useEffect(() => {
    let active = true;
    async function loadProvider() {
      setStreamError(null);
      setAccessGate(null);

      // Demo/test clips: seed the player instantly, then refresh metadata in the background.
      if (useShowcaseDemo) {
        const optimistic = resolveTestPlaybackSource(media.id, episode);
        setSource(optimistic);
        setLoadingSource(false);
        // Warm the first bytes so the progressive MP4 can start as soon as <video> attaches.
        void fetch(optimistic.mp4Url!, {
          method: 'GET',
          headers: { Range: 'bytes=0-131071' },
          cache: 'force-cache',
        }).catch(() => {});
      } else {
        setLoadingSource(true);
        setSource(null);
      }

      try {
        // Only wait on auth when we need entitlement for licensed streams.
        const token = useShowcaseDemo ? null : await getIdToken();
        const res = await fetch(
          `/api/providers/stream/${media.id}/${episode}?demo=${useShowcaseDemo}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          }
        );
        if (res.status === 403) {
          const gate = (await res.json()) as {
            error?: string;
            code?: string;
            requiredTier?: PlanTier;
            currentTier?: PlanTier;
          };
          if (active) {
            setSource(null);
            setAccessGate({
              code: gate.code || 'SUBSCRIPTION_REQUIRED',
              message: gate.error || 'Upgrade your ANIVORA membership to stream this episode.',
              requiredTier: gate.requiredTier || 'BASIC',
              currentTier: gate.currentTier || effectiveTier,
            });
          }
          return;
        }
        if (!res.ok) throw new Error('Unable to reach stream provider adapter.');
        const data = (await res.json()) as StreamSourceResponse;
        if (active) setSource(data);
      } catch (err) {
        if (active) {
          // Keep optimistic demo source if the metadata refresh fails.
          if (!useShowcaseDemo) {
            setStreamError(err instanceof Error ? err.message : 'Stream provider unavailable.');
          }
        }
      } finally {
        if (active) setLoadingSource(false);
      }
    }
    void loadProvider();
    return () => {
      active = false;
    };
  }, [media.id, episode, useShowcaseDemo, streamRetryNonce, firebaseUser?.uid, effectiveTier, getIdToken]);

  // Simultaneous stream session heartbeat (enforces maxSimultaneousStreams per tier)
  useEffect(() => {
    if (!source?.authorized || accessGate) return;
    let active = true;
    const sessionId = streamSessionIdRef.current;

    const sendHeartbeat = async () => {
      const token = await getIdToken();
      // Guests and unauthenticated viewers skip heartbeat; master/Firebase sessions enroll.
      if (!token || !active) return;
      try {
        const res = await fetch('/api/streams/session/heartbeat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            sessionId,
            deviceId,
            mediaId: media.id,
          }),
        });
        if (res.status === 403 && active) {
          const gate = (await res.json()) as {
            error?: string;
            code?: string;
            requiredTier?: PlanTier;
            currentTier?: PlanTier;
          };
          videoRef.current?.pause();
          setAccessGate({
            code: gate.code || 'STREAM_LIMIT_REACHED',
            message:
              gate.error ||
              'Maximum simultaneous streams reached for your plan. Stop another stream or upgrade.',
            requiredTier: gate.requiredTier || 'BASIC',
            currentTier: gate.currentTier || effectiveTier,
          });
        }
      } catch {
        // Transient network hiccup ignored on background heartbeat
      }
    };

    void sendHeartbeat();
    const timer = setInterval(() => void sendHeartbeat(), 20_000);

    return () => {
      active = false;
      clearInterval(timer);
      void getIdToken().then((token) => {
        if (!token) return;
        void fetch('/api/streams/session/release', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId }),
          keepalive: true,
        }).catch(() => {});
      });
    };
  }, [source?.authorized, accessGate, media.id, deviceId, effectiveTier, getIdToken]);

  const handleSaveOffline = async () => {
    const tokenProbe = await getIdToken();
    if (!tokenProbe) {
      openAuthModal('signin');
      return;
    }
    setSavingOffline(true);
    setDownloadStatus(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/downloads/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          mediaType: 'ANIME',
          mediaId: media.id,
          episodeOrChapter: episode,
          title: media.title,
          coverImage: media.coverImage,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
        requiredTier?: PlanTier;
        currentTier?: PlanTier;
      };
      if (res.status === 403) {
        openUpgradeModal({
          title: 'Offline Downloads Locked',
          message:
            json.error ||
            'Offline downloads require a Premium or Ultimate membership.',
          currentTier: json.currentTier || effectiveTier,
          requiredTier: json.requiredTier || 'PREMIUM',
          reasonCode: json.code,
        });
        return;
      }
      if (!res.ok) {
        setDownloadStatus(json.error || 'Unable to authorize offline save.');
        return;
      }
      setDownloadStatus(`Episode ${episode} saved for offline playback.`);
      await refreshEntitlement();
    } finally {
      setSavingOffline(false);
    }
  };

  // Attach progressive MP4 test clips or HLS.js when an authorized source is active
  useEffect(() => {
    const video = videoRef.current;
    const mp4Url = source?.mp4Url || null;
    const hlsUrl = source?.hlsUrl || null;
    if (!video || !source?.authorized || (!mp4Url && !hlsUrl)) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setStreamError(null);
    setHlsLevels([]);
    setHlsAudioTracks([]);
    setHlsSubtitleTracks([]);
    setNativeSubtitleText('');

    if (savedResumeSec > 3) {
      pendingResumeRef.current = savedResumeSec;
    }

    // Prefer local progressive MP4 demos (license-free playback verification).
    if (mp4Url) {
      if (video.getAttribute('src') !== mp4Url) {
        video.src = mp4Url;
        video.load();
      }
      const tryAutoplay = () => {
        video.muted = true;
        setMuted(true);
        void video.play().then(() => {
          setIsPlaying(true);
          setIsBuffering(false);
        }).catch(() => {
          // Browser blocked autoplay — user can tap play.
        });
      };
      if (video.readyState >= 2) {
        tryAutoplay();
      } else {
        video.addEventListener('loadeddata', tryAutoplay, { once: true });
      }
      return () => {
        video.removeEventListener('loadeddata', tryAutoplay);
      };
    }

    if (!hlsUrl) return;

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        startLevel: 0,
        autoStartLoad: true,
        maxBufferLength: 20,
        maxMaxBufferLength: 40,
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setHlsLevels(
          hls.levels.map((lvl, index) => ({
            index,
            height: lvl.height || 0,
          }))
        );
        if (hls.audioTracks?.length) {
          setHlsAudioTracks(
            hls.audioTracks.map((t, idx) => ({
              id: idx,
              name: t.name || `Track ${idx + 1}`,
              lang: t.lang,
            }))
          );
        }
        if (hls.subtitleTracks?.length) {
          setHlsSubtitleTracks(
            hls.subtitleTracks.map((s, idx) => ({
              id: idx,
              name: s.name || `Subtitle ${idx + 1}`,
              lang: s.lang,
            }))
          );
        }
        video.muted = true;
        setMuted(true);
        void video
          .play()
          .then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          })
          .catch(() => {});
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_evt, data) => {
        setHlsAudioTracks(
          data.audioTracks.map((t, idx) => ({
            id: idx,
            name: t.name || `Track ${idx + 1}`,
            lang: t.lang,
          }))
        );
      });

      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_evt, data) => {
        setHlsSubtitleTracks(
          data.subtitleTracks.map((s, idx) => ({
            id: idx,
            name: s.name || `Subtitle ${idx + 1}`,
            lang: s.lang,
          }))
        );
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          setStreamError('Network interruption while loading HLS segments. Retry to reconnect.');
          setIsBuffering(false);
        } else {
          setStreamError('Playback engine encountered an error with this stream manifest.');
          setIsBuffering(false);
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = hlsUrl;
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [source?.mp4Url, source?.hlsUrl, source?.authorized, episode, streamRetryNonce]);

  const persistCurrentPosition = useCallback(
    (posSec?: number, targetEpisode?: number) => {
      if (!firebaseUser || !authorizedRef.current) return;
      const rawTime = posSec ?? videoRef.current?.currentTime ?? latestTimeRef.current;
      const sec = Math.floor(rawTime || 0);
      if (!Number.isFinite(sec) || sec < 0) return;
      setLastSavedSec(sec);
      void upsertLibraryItem(media, {
        status: 'WATCHING',
        progress: targetEpisode ?? episodeRef.current,
        lastPositionSec: sec,
      });
    },
    [firebaseUser, media, upsertLibraryItem]
  );

  // Save current playback timestamp to Firestore every 30 seconds while playing, and flush on unmount
  useEffect(() => {
    if (!firebaseUser || !source?.authorized) return;
    const effectEp = episode;
    const timer = setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) {
        persistCurrentPosition(videoRef.current.currentTime, effectEp);
      }
    }, 30000);
    return () => {
      clearInterval(timer);
      if (latestTimeRef.current > 0 && episodeRef.current === effectEp) {
        persistCurrentPosition(latestTimeRef.current, effectEp);
      }
    };
  }, [firebaseUser, source?.authorized, episode, media.id, persistCurrentPosition]);

  // Track Fullscreen changes cleanly
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Sync embedded HLS textTracks cue changes when available
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = video.textTracks;
    const onCueChange = () => {
      let activeText = '';
      for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        if (track.mode === 'showing' && track.activeCues && track.activeCues.length > 0) {
          const cue = track.activeCues[0] as VTTCue;
          if (cue?.text) {
            activeText = cue.text;
            break;
          }
        }
      }
      setNativeSubtitleText(activeText);
    };

    for (let i = 0; i < tracks.length; i++) {
      tracks[i].addEventListener('cuechange', onCueChange);
    }
    return () => {
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].removeEventListener('cuechange', onCueChange);
      }
    };
  }, [hlsSubtitleTracks, selectedSubtitle]);

  // Countdown timer for "Up Next" autoplay overlay
  useEffect(() => {
    if (upNextCountdown === null) return;
    if (upNextCountdown <= 0) {
      setUpNextCountdown(null);
      if (episode < totalEpisodes) {
        const nextEp = episode + 1;
        setEpisode(nextEp);
        setEpisodePage(Math.floor((nextEp - 1) / EPISODES_PER_PAGE));
        persistCurrentPosition(0, nextEp);
      }
      return;
    }
    const id = setTimeout(() => setUpNextCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(id);
  }, [upNextCountdown, episode, totalEpisodes, persistCurrentPosition]);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    bumpControlsVisibility();
    if (video.paused) {
      try {
        await video.play();
        setIsPlaying(true);
        triggerPulse('play');
      } catch {
        // Autoplay policy or stream not ready
      }
    } else {
      video.pause();
      setIsPlaying(false);
      triggerPulse('pause');
    }
  }, [bumpControlsVisibility]);

  const handleSeek = useCallback(
    (nextSec: number) => {
      const video = videoRef.current;
      if (!video) return;
      const maxTime = duration || video.duration || 0;
      const clamped = Math.max(0, maxTime > 0 ? Math.min(maxTime, nextSec) : nextSec);
      video.currentTime = clamped;
      latestTimeRef.current = clamped;
      setCurrentTime(clamped);
      setUpNextCountdown(null);
      persistCurrentPosition(clamped);
      bumpControlsVisibility();
    },
    [duration, persistCurrentPosition, bumpControlsVisibility]
  );

  const skipRelative = useCallback(
    (delta: number) => {
      const base = videoRef.current?.currentTime ?? latestTimeRef.current;
      handleSeek(base + delta);
      triggerPulse(delta < 0 ? 'back' : 'forward');
    },
    [handleSeek]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (videoRef.current) videoRef.current.muted = nextMuted;
    bumpControlsVisibility();
  }, [muted, bumpControlsVisibility]);

  const toggleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await containerRef.current.requestFullscreen();
    }
  }, []);

  const togglePiP = useCallback(async () => {
    if (!videoRef.current) return;
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else if (document.pictureInPictureEnabled) {
      await videoRef.current.requestPictureInPicture();
    }
  }, []);

  // Keyboard shortcuts while player view is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!source?.authorized) return;

      const key = e.key.toLowerCase();
      switch (key) {
        case ' ':
        case 'k':
        case 'enter':
        case 'mediaplaypause':
        case 'mediaplay':
        case 'mediapause':
          e.preventDefault();
          void togglePlay();
          break;
        case 'j':
        case 'arrowleft':
        case 'mediarewind':
          e.preventDefault();
          skipRelative(-10);
          break;
        case 'l':
        case 'arrowright':
        case 'mediafastforward':
          e.preventDefault();
          skipRelative(10);
          break;
        case 'mediastop':
          e.preventDefault();
          if (videoRef.current) {
            videoRef.current.pause();
            videoRef.current.currentTime = 0;
            setIsPlaying(false);
          }
          break;
        case 'arrowup': {
          e.preventDefault();
          const nextVol = Math.min(1, Number((volume + 0.05).toFixed(2)));
          setVolume(nextVol);
          setMuted(false);
          if (videoRef.current) {
            videoRef.current.volume = nextVol;
            videoRef.current.muted = false;
          }
          bumpControlsVisibility();
          break;
        }
        case 'arrowdown': {
          e.preventDefault();
          const nextVol = Math.max(0, Number((volume - 0.05).toFixed(2)));
          setVolume(nextVol);
          setMuted(nextVol === 0);
          if (videoRef.current) {
            videoRef.current.volume = nextVol;
            videoRef.current.muted = nextVol === 0;
          }
          bumpControlsVisibility();
          break;
        }
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          void toggleFullscreen();
          break;
        case 't':
          e.preventDefault();
          setTheatreMode((v) => !v);
          break;
        case '?':
          setShowShortcuts((s) => !s);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [source?.authorized, togglePlay, skipRelative, volume, toggleMute, toggleFullscreen, bumpControlsVisibility]);

  const handleQualityChange = (label: string) => {
    setSelectedQuality(label);
    if (!hlsRef.current) return;
    if (label === 'Auto') {
      hlsRef.current.currentLevel = -1;
    } else {
      const targetHeight = parseInt(label, 10);
      const match = hlsLevels.find((l) => l.height === targetHeight);
      if (match) hlsRef.current.currentLevel = match.index;
    }
  };

  const handleAudioChange = (trackId: string) => {
    setSelectedAudio(trackId);
    if (hlsRef.current && hlsAudioTracks.length > 0) {
      const idx = hlsAudioTracks.findIndex(
        (t) => t.lang?.toLowerCase().startsWith(trackId) || String(t.id) === trackId
      );
      if (idx >= 0) {
        hlsRef.current.audioTrack = idx;
      }
    }
  };

  const handleSubtitleChange = (subId: string) => {
    setSelectedSubtitle(subId);
    if (hlsRef.current) {
      if (subId === 'off') {
        hlsRef.current.subtitleTrack = -1;
      } else if (hlsSubtitleTracks.length > 0) {
        const idx = hlsSubtitleTracks.findIndex(
          (s) => s.lang?.toLowerCase().startsWith(subId) || String(s.id) === subId
        );
        hlsRef.current.subtitleTrack = idx >= 0 ? idx : 0;
      }
    }
  };

  const selectEpisode = (epNum: number) => {
    const clamped = Math.max(1, Math.min(totalEpisodes, epNum));
    if (clamped === episode) return;
    latestTimeRef.current = 0;
    setCurrentTime(0);
    setBufferedTime(0);
    setResumedNoticeSec(null);
    setEpisode(clamped);
    setEpisodePage(Math.floor((clamped - 1) / EPISODES_PER_PAGE));
    if (firebaseUser && source?.authorized) {
      persistCurrentPosition(0, clamped);
    }
  };

  const seekFromPointer = (clientX: number) => {
    const el = timelineRef.current;
    if (!el || !duration) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    handleSeek(ratio * duration);
  };

  const updateHoverTime = (clientX: number) => {
    const el = timelineRef.current;
    if (!el || !duration) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setHoverTime({ sec: ratio * duration, leftPct: ratio * 100 });
  };

  const qualityOptions = useMemo(() => {
    if (hlsLevels.length > 0) {
      const uniqueHeights = Array.from(
        new Set(hlsLevels.map((l) => l.height).filter((h) => h > 0))
      ).sort((a, b) => b - a);
      return ['Auto', ...uniqueHeights.map((h) => `${h}p`)];
    }
    return source?.qualities || ['Auto', '1080p', '720p', '480p'];
  }, [hlsLevels, source?.qualities]);

  const activeCaptionText = useMemo(() => {
    if (selectedSubtitle === 'off') return '';
    if (nativeSubtitleText) return nativeSubtitleText;
    const cue = SHOWCASE_CUES.find((c) => currentTime >= c.start && currentTime <= c.end);
    if (!cue) return '';
    return selectedSubtitle === 'ja' ? cue.ja : cue.en;
  }, [selectedSubtitle, nativeSubtitleText, currentTime]);

  const showSkipIntro =
    Boolean(source?.authorized) &&
    duration > 180 &&
    currentTime >= 15 &&
    currentTime <= 90;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedTime / duration) * 100) : 0;

  const filteredEpisodes = useMemo(() => {
    const q = episodeSearch.trim().toLowerCase();
    if (!q) return availableEpisodes;
    return availableEpisodes.filter(
      (ep) =>
        String(ep.episode).includes(q) ||
        `episode ${ep.episode}`.includes(q) ||
        ep.title.toLowerCase().includes(q)
    );
  }, [availableEpisodes, episodeSearch]);

  const totalEpisodePages = Math.max(1, Math.ceil(filteredEpisodes.length / EPISODES_PER_PAGE));
  const safeEpisodePage = Math.min(episodePage, totalEpisodePages - 1);
  const visibleEpisodes = useMemo(() => {
    if (episodeSearch.trim()) {
      return filteredEpisodes.slice(0, EPISODES_PER_PAGE);
    }
    const startIdx = safeEpisodePage * EPISODES_PER_PAGE;
    return filteredEpisodes.slice(startIdx, startIdx + EPISODES_PER_PAGE);
  }, [filteredEpisodes, episodeSearch, safeEpisodePage]);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {media.title}
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {media.trailer?.site === 'youtube' && media.trailer?.id && (
            <div className="flex items-center bg-[#101018] border border-white/[0.08] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setPlayerMode('HLS')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  playerMode === 'HLS'
                    ? 'bg-[#B11226] text-[#F5F5F7]'
                    : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                {source?.mp4Url ? 'Test Playback' : 'Stream'}
              </button>
              <button
                type="button"
                onClick={() => setPlayerMode('TRAILER')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  playerMode === 'TRAILER'
                    ? 'bg-[#B11226] text-[#F5F5F7]'
                    : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Official Trailer
              </button>
            </div>
          )}

          <span className="text-xs font-mono tabular-nums text-[#A1A1AA] hidden sm:inline">
            Episode {episode} / {totalEpisodes}
          </span>

          <label className="inline-flex items-center gap-2 text-xs text-[#A1A1AA] cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#101018] border border-white/[0.08]">
            <input
              type="checkbox"
              checked={autoplayNext}
              onChange={(e) => setAutoplayNext(e.target.checked)}
              className="accent-[#E21B3C]"
            />
            Autoplay Next
          </label>

          {onStartWatchParty && (
            <button
              type="button"
              onClick={() => {
                if (!entitlement?.limits.watchPartyHosting && effectiveTier !== 'PREMIUM' && effectiveTier !== 'ULTIMATE') {
                  openUpgradeModal({
                    title: 'Watch Party Hosting Requires Premium',
                    message: 'Hosting synchronized Watch Parties unlocks on Premium and Ultimate memberships.',
                    currentTier: effectiveTier,
                    requiredTier: 'PREMIUM',
                    reasonCode: 'WATCH_PARTY_HOST_LOCKED',
                  });
                  return;
                }
                onStartWatchParty(media);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#101018] border border-white/10 text-[#F5F5F7] hover:border-[#E21B3C] transition-colors whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-[#E21B3C]" />
              Watch Party
            </button>
          )}

          <button
            type="button"
            disabled={savingOffline}
            onClick={() => void handleSaveOffline()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#101018] border border-white/10 text-[#F5F5F7] hover:border-[#E21B3C] transition-colors whitespace-nowrap"
          >
            {source?.offlineDownloadsEnabled ? (
              <HardDriveDownload className="w-3.5 h-3.5 text-[#E21B3C]" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#FF3655]" />
            )}
            {savingOffline ? 'Saving...' : 'Save Offline'}
          </button>

          <button
            type="button"
            onClick={() => setTheatreMode((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              theatreMode
                ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#101018] border-white/10 text-[#F5F5F7] hover:border-[#E21B3C]'
            }`}
          >
            {theatreMode ? 'Standard Width' : 'Theatre Mode'}
          </button>

          <button
            type="button"
            onClick={() => setShowShortcuts((s) => !s)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showShortcuts
                ? 'bg-[#171720] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Shortcuts</span>
          </button>
        </div>
      </div>

      {/* Keyboard Shortcuts Reference Panel */}
      {showShortcuts && (
        <div className="mx-auto max-w-6xl bg-[#101018] border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[#A1A1AA]">
            <span>
              <strong className="font-mono text-[#F5F5F7]">Space / K</strong> Play or Pause
            </span>
            <span>
              <strong className="font-mono text-[#F5F5F7]">J / ←</strong> Rewind 10s
            </span>
            <span>
              <strong className="font-mono text-[#F5F5F7]">L / →</strong> Forward 10s
            </span>
            <span>
              <strong className="font-mono text-[#F5F5F7]">↑ / ↓</strong> Volume
            </span>
            <span>
              <strong className="font-mono text-[#F5F5F7]">M</strong> Mute
            </span>
            <span>
              <strong className="font-mono text-[#F5F5F7]">T</strong> Theatre
            </span>
            <span>
              <strong className="font-mono text-[#F5F5F7]">F</strong> Fullscreen
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcuts(false)}
            aria-label="Close shortcuts"
            className="text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Cinema Player Stage */}
      <div
        ref={containerRef}
        onMouseMove={bumpControlsVisibility}
        onMouseLeave={() => {
          if (isPlaying && !isDraggingTimeline) setControlsVisible(false);
        }}
        className={`relative mx-auto bg-[#08080D] border border-white/10 overflow-hidden select-none transition-all ${
          isFullscreen
            ? 'w-full h-full rounded-none border-0'
            : theatreMode
            ? 'w-full rounded-xl'
            : 'max-w-6xl rounded-xl'
        }`}
      >
        {playerMode === 'TRAILER' && media.trailer?.site === 'youtube' && media.trailer?.id ? (
          <div className="aspect-video bg-black">
            <iframe
              title={`${media.title} Official Trailer`}
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(media.trailer.id)}?rel=0`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        ) : accessGate ? (
          <div className="aspect-video bg-[#101018] relative flex flex-col items-center justify-center p-8 text-center">
            <img
              src={media.bannerImage || media.coverImage || ANIVORA_ASSETS.heroBackdrop}
              alt={media.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-20"
            />
            <div className="relative z-10 max-w-md space-y-4 flex flex-col items-center">
              <div className="w-12 h-12 rounded-xl bg-[#B11226]/25 border border-[#E21B3C]/50 flex items-center justify-center">
                <Lock className="w-6 h-6 text-[#FF3655]" />
              </div>
              <p className="text-xs font-mono uppercase tracking-wider text-[#FF3655]">
                {accessGate.currentTier} Plan · {accessGate.requiredTier} Required
              </p>
              <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
                {accessGate.code === 'STREAM_LIMIT_REACHED'
                  ? 'Simultaneous Stream Limit Reached'
                  : 'Membership Upgrade Required'}
              </h2>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">{accessGate.message}</p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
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
                  onClick={() => setStreamRetryNonce((n) => n + 1)}
                  className="px-4 py-2.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
                >
                  Retry Check
                </button>
              </div>
            </div>
          </div>
        ) : loadingSource && !(source?.authorized && (source.mp4Url || source.hlsUrl)) ? (
          <div className="aspect-video bg-[#101018] flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 text-[#E21B3C] animate-spin" />
            <p className="text-xs text-[#A1A1AA]">Connecting to stream provider...</p>
          </div>
        ) : source?.authorized && (source.mp4Url || source.hlsUrl) ? (
          <div className={`relative bg-black ${isFullscreen ? 'w-full h-full flex items-center justify-center' : 'aspect-video'}`}>
            <video
              ref={videoRef}
              poster={media.bannerImage || media.coverImage || ANIVORA_ASSETS.heroBackdrop}
              className={`w-full ${isFullscreen ? 'h-full object-contain' : 'h-full object-contain bg-black'}`}
              playsInline
              preload="auto"
              autoPlay
              muted={muted}
              onClick={() => {
                if (clickDebounceRef.current) {
                  clearTimeout(clickDebounceRef.current);
                  clickDebounceRef.current = null;
                  void toggleFullscreen();
                  return;
                }
                clickDebounceRef.current = setTimeout(() => {
                  clickDebounceRef.current = null;
                  void togglePlay();
                }, 200);
              }}
              onTimeUpdate={() => {
                const video = videoRef.current;
                if (!video) return;
                const t = video.currentTime || 0;
                latestTimeRef.current = t;
                setCurrentTime(t);
                if (video.buffered.length > 0) {
                  setBufferedTime(video.buffered.end(video.buffered.length - 1));
                }
              }}
              onProgress={() => {
                const video = videoRef.current;
                if (video && video.buffered.length > 0) {
                  setBufferedTime(video.buffered.end(video.buffered.length - 1));
                }
              }}
              onWaiting={() => setIsBuffering(true)}
              onCanPlay={() => setIsBuffering(false)}
              onPlaying={() => {
                setIsBuffering(false);
                setIsPlaying(true);
                bumpControlsVisibility();
              }}
              onLoadedMetadata={() => {
                const video = videoRef.current;
                if (!video) return;
                const mediaDuration = video.duration || 0;
                setDuration(mediaDuration);
                video.volume = volume;
                video.muted = muted;
                video.playbackRate = playbackRate;
                const resumeAt = pendingResumeRef.current;
                if (resumeAt > 3 && (mediaDuration === 0 || resumeAt < mediaDuration - 2)) {
                  video.currentTime = resumeAt;
                  latestTimeRef.current = resumeAt;
                  setCurrentTime(resumeAt);
                  setResumedNoticeSec(resumeAt);
                  pendingResumeRef.current = 0;
                }
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => {
                setIsPlaying(false);
                setControlsVisible(true);
                if (videoRef.current && !videoRef.current.ended) {
                  persistCurrentPosition(videoRef.current.currentTime);
                }
              }}
              onEnded={() => {
                setIsPlaying(false);
                setControlsVisible(true);
                if (autoplayNext && episode < totalEpisodes) {
                  setUpNextCountdown(5);
                }
              }}
            />

            {/* Top Cinema Scrim Overlay */}
            <div
              className={`pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/40 to-transparent px-5 py-4 flex items-center justify-between gap-4 transition-opacity duration-200 ${
                controlsVisible || !isPlaying || episodeDrawerOpen ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#FF3655] truncate">
                  {source.providerLabel}
                </p>
                <p className="font-display text-sm md:text-base font-semibold text-[#F5F5F7] truncate">
                  {media.title} · Ep {episode}
                  {currentEpisodeMeta.title && currentEpisodeMeta.title !== `Episode ${episode}`
                    ? ` — ${currentEpisodeMeta.title}`
                    : ''}
                </p>
              </div>
              <div className="pointer-events-auto flex items-center gap-2 shrink-0">
                {resumedNoticeSec !== null && (
                  <div className="flex items-center gap-2.5 bg-[#08080D]/85 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-[#F5F5F7]">
                    <span className="tabular-nums">Resumed at {formatTime(resumedNoticeSec)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        handleSeek(0);
                        setResumedNoticeSec(null);
                      }}
                      className="text-[#FF3655] hover:underline font-medium"
                    >
                      Restart
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setEpisodeDrawerOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    episodeDrawerOpen
                      ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                      : 'bg-[#08080D]/85 border-white/15 text-[#F5F5F7] hover:border-[#E21B3C]'
                  }`}
                >
                  <ListVideo className="w-3.5 h-3.5" />
                  Episodes ({totalEpisodes})
                </button>
              </div>
            </div>

            {/* In-Player Slide-Over Episode Switcher Drawer */}
            {episodeDrawerOpen && (
              <div className="absolute inset-y-0 right-0 w-72 sm:w-80 bg-[#08080D]/95 backdrop-blur-md border-l border-white/15 z-30 flex flex-col">
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5F5F7] truncate">
                      Available Episodes ({totalEpisodes})
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] truncate">{media.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEpisodeDrawerOpen(false)}
                    aria-label="Close episode drawer"
                    className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                  {availableEpisodes.map((epItem) => {
                    const isCurrent = epItem.episode === episode;
                    const isSaved = existingEntry?.progress === epItem.episode;
                    return (
                      <button
                        key={epItem.episode}
                        type="button"
                        onClick={() => {
                          selectEpisode(epItem.episode);
                          setEpisodeDrawerOpen(false);
                        }}
                        className={`w-full text-left flex items-center gap-2.5 p-2 rounded-lg border transition-colors ${
                          isCurrent
                            ? 'bg-[#B11226]/25 border-[#E21B3C] text-[#F5F5F7]'
                            : 'bg-[#101018]/90 border-white/[0.06] text-[#F5F5F7] hover:border-white/25'
                        }`}
                      >
                        <span className="w-8 h-8 rounded bg-[#171720] font-mono tabular-nums text-xs flex items-center justify-center shrink-0 text-[#FF3655]">
                          {epItem.episode}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium truncate">
                            {epItem.title}
                          </p>
                          <p className="text-[11px] text-[#A1A1AA] tabular-nums truncate">
                            {isCurrent
                              ? 'Now Playing'
                              : isSaved && existingEntry?.lastPositionSec
                              ? `Resume ${formatTime(existingEntry.lastPositionSec)}`
                              : epItem.durationMinutes
                              ? `${epItem.durationMinutes} min`
                              : 'Available'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Center Play Button (when paused and no error/countdown) */}
            {!isPlaying && !isBuffering && !streamError && upNextCountdown === null && (
              <button
                type="button"
                onClick={() => void togglePlay()}
                aria-label="Start playback"
                className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#B11226]/95 hover:bg-[#E21B3C] text-[#F5F5F7] flex items-center justify-center shadow-2xl border border-white/20 transition-transform hover:scale-105"
              >
                <Play className="w-7 h-7 fill-current ml-0.5" />
              </button>
            )}

            {/* Buffering Spinner */}
            {isBuffering && !streamError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                <Loader2 className="w-10 h-10 text-[#E21B3C] animate-spin" />
              </div>
            )}

            {/* Gesture / Shortcut Visual Pulse */}
            {pulseFeedback && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-black/70 border border-white/15 flex flex-col items-center justify-center text-[#F5F5F7]">
                  {pulseFeedback === 'play' && <Play className="w-6 h-6 fill-current" />}
                  {pulseFeedback === 'pause' && <Pause className="w-6 h-6" />}
                  {pulseFeedback === 'back' && (
                    <>
                      <RotateCcw className="w-5 h-5" />
                      <span className="text-[10px] font-mono">-10s</span>
                    </>
                  )}
                  {pulseFeedback === 'forward' && (
                    <>
                      <RotateCw className="w-5 h-5" />
                      <span className="text-[10px] font-mono">+10s</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Live Subtitle Caption Overlay */}
            {activeCaptionText && (
              <div className="pointer-events-none absolute inset-x-4 bottom-24 flex justify-center">
                <p className="max-w-2xl text-center bg-[#08080D]/85 border border-white/10 rounded-md px-3.5 py-1.5 text-sm md:text-base text-[#F5F5F7] leading-snug shadow-lg">
                  {activeCaptionText}
                </p>
              </div>
            )}

            {/* Skip Intro Floating Action */}
            {showSkipIntro && (
              <button
                type="button"
                onClick={() => handleSeek(currentTime + 85)}
                className="absolute right-5 bottom-24 z-10 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#08080D]/90 hover:bg-[#B11226] border border-white/20 text-xs font-medium text-[#F5F5F7] transition-colors shadow-lg"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Skip Intro (+85s)
              </button>
            )}

            {/* Up Next Autoplay Countdown Overlay */}
            {upNextCountdown !== null && episode < totalEpisodes && (
              <div className="absolute inset-0 bg-[#08080D]/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center space-y-4 z-20">
                <p className="text-xs font-medium text-[#FF3655]">
                  Up Next in {upNextCountdown}s
                </p>
                <h2 className="font-display text-xl md:text-2xl font-bold text-[#F5F5F7]">
                  {media.title} — Episode {episode + 1}
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setUpNextCountdown(null);
                      selectEpisode(episode + 1);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Play Episode {episode + 1} Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpNextCountdown(null)}
                    className="px-4 py-2.5 rounded-lg bg-[#171720] border border-white/15 text-sm font-medium text-[#A1A1AA] hover:text-[#F5F5F7]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Stream Error Overlay */}
            {streamError && (
              <div className="absolute inset-0 bg-[#08080D]/90 flex flex-col items-center justify-center p-6 text-center space-y-4 z-20">
                <p className="text-sm font-medium text-[#F5F5F7] max-w-md">{streamError}</p>
                <button
                  type="button"
                  onClick={() => setStreamRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Stream
                </button>
              </div>
            )}

            {/* Auto-Hiding Bottom Controls HUD */}
            <div
              className={`player-controls-hud absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] px-4 space-y-2.5 transition-opacity duration-200 ${
                controlsVisible || !isPlaying || isDraggingTimeline ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              {/* Custom Crimson Scrub Bar */}
              <div
                ref={timelineRef}
                role="slider"
                tabIndex={0}
                aria-label="Seek playback timeline"
                aria-valuemin={0}
                aria-valuemax={Math.floor(duration || 0)}
                aria-valuenow={Math.floor(currentTime)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    skipRelative(-10);
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    skipRelative(10);
                  }
                }}
                onMouseMove={(e) => updateHoverTime(e.clientX)}
                onMouseLeave={() => setHoverTime(null)}
                onPointerDown={(e) => {
                  setIsDraggingTimeline(true);
                  seekFromPointer(e.clientX);
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (isDraggingTimeline) {
                    seekFromPointer(e.clientX);
                  }
                }}
                onPointerUp={(e) => {
                  setIsDraggingTimeline(false);
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }}
                className="group relative h-5 flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E21B3C]"
              >
                {hoverTime && (
                  <div
                    style={{ left: `${hoverTime.leftPct}%` }}
                    className="pointer-events-none absolute -top-7 -translate-x-1/2 bg-[#08080D] border border-white/15 rounded px-2 py-0.5 text-[11px] font-mono tabular-nums text-[#F5F5F7]"
                  >
                    {formatTime(hoverTime.sec)}
                  </div>
                )}

                <div className="relative w-full h-1.5 group-hover:h-2 transition-all rounded-full bg-white/20 overflow-hidden">
                  <div
                    style={{ width: `${bufferedPct}%` }}
                    className="absolute inset-y-0 left-0 bg-white/30"
                  />
                  <div
                    style={{ width: `${progressPct}%` }}
                    className="absolute inset-y-0 left-0 bg-[#E21B3C]"
                  />
                </div>
                <div
                  style={{ left: `${progressPct}%` }}
                  className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#FF3655] border border-white shadow opacity-0 group-hover:opacity-100 transition-opacity"
                />
              </div>

              {/* Control Clusters */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void togglePlay()}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-9 h-9 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] flex items-center justify-center transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => skipRelative(-10)}
                    aria-label="Rewind 10 seconds"
                    title="Rewind 10s (J)"
                    className="w-9 h-9 rounded-lg bg-[#171720]/90 hover:bg-[#1E1E2C] border border-white/10 text-[#F5F5F7] flex items-center justify-center"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => skipRelative(10)}
                    aria-label="Forward 10 seconds"
                    title="Forward 10s (L)"
                    className="w-9 h-9 rounded-lg bg-[#171720]/90 hover:bg-[#1E1E2C] border border-white/10 text-[#F5F5F7] flex items-center justify-center"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>

                  {episode < totalEpisodes && (
                    <button
                      type="button"
                      onClick={() => selectEpisode(episode + 1)}
                      aria-label="Next Episode"
                      title="Next Episode"
                      className="w-9 h-9 rounded-lg bg-[#171720]/90 hover:bg-[#1E1E2C] border border-white/10 text-[#F5F5F7] flex items-center justify-center"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    className="w-9 h-9 rounded-lg bg-[#171720]/90 hover:bg-[#1E1E2C] border border-white/10 text-[#F5F5F7] flex items-center justify-center"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVolume(v);
                      setMuted(v === 0);
                      if (videoRef.current) {
                        videoRef.current.volume = v;
                        videoRef.current.muted = v === 0;
                      }
                    }}
                    aria-label="Volume"
                    className="w-16 sm:w-20 accent-[#E21B3C] cursor-pointer"
                  />

                  <span className="text-xs font-mono tabular-nums text-[#F5F5F7] pl-1">
                    {formatTime(currentTime)} <span className="text-[#A1A1AA]">/ {formatTime(duration)}</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedAudio}
                    onChange={(e) => handleAudioChange(e.target.value)}
                    aria-label="Audio language"
                    className="bg-[#171720]/95 border border-white/15 rounded-md px-2 py-1.5 text-xs text-[#F5F5F7]"
                  >
                    {(hlsAudioTracks.length > 1
                      ? hlsAudioTracks.map((t) => ({ id: String(t.id), label: t.name }))
                      : source.audioTracks
                    ).map((t) => (
                      <option key={t.id} value={t.id}>
                        Audio: {t.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedSubtitle}
                    onChange={(e) => handleSubtitleChange(e.target.value)}
                    aria-label="Subtitle track"
                    className="bg-[#171720]/95 border border-white/15 rounded-md px-2 py-1.5 text-xs text-[#F5F5F7]"
                  >
                    {source.subtitles.map((s) => (
                      <option key={s.id} value={s.id}>
                        Sub: {s.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedQuality}
                    onChange={(e) => handleQualityChange(e.target.value)}
                    aria-label="Quality"
                    className="bg-[#171720]/95 border border-white/15 rounded-md px-2 py-1.5 text-xs text-[#F5F5F7]"
                  >
                    {qualityOptions.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>

                  <select
                    value={playbackRate}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      setPlaybackRate(r);
                      if (videoRef.current) videoRef.current.playbackRate = r;
                    }}
                    aria-label="Playback speed"
                    className="bg-[#171720]/95 border border-white/15 rounded-md px-2 py-1.5 text-xs font-mono text-[#F5F5F7]"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <option key={r} value={r}>
                        {r}x
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setEpisodeDrawerOpen((v) => !v)}
                    aria-label="Toggle episode drawer"
                    title="Episodes"
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                      episodeDrawerOpen
                        ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                        : 'bg-[#171720]/90 border-white/15 text-[#F5F5F7] hover:border-[#E21B3C]'
                    }`}
                  >
                    <ListVideo className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void togglePiP()}
                    aria-label="Picture in Picture"
                    title="Picture in Picture"
                    className="w-8 h-8 rounded-lg bg-[#171720]/90 border border-white/15 text-[#F5F5F7] flex items-center justify-center hover:border-[#E21B3C]"
                  >
                    <PictureInPicture2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    aria-label="Toggle Fullscreen"
                    title="Fullscreen (F)"
                    className="w-8 h-8 rounded-lg bg-[#171720]/90 border border-white/15 text-[#F5F5F7] flex items-center justify-center hover:border-[#E21B3C]"
                  >
                    {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative aspect-video bg-[#101018] flex flex-col items-center justify-center p-8 text-center">
            <img
              src={media.bannerImage || media.coverImage || ANIVORA_ASSETS.heroBackdrop}
              alt={media.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08080D] via-[#08080D]/80 to-[#08080D]/60" />

            <div className="relative z-10 max-w-lg space-y-4 flex flex-col items-center">
              <ShieldCheck className="w-10 h-10 text-[#E21B3C]" />
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#FF3655]">
                  {media.title} · Episode {episode}
                </p>
                <h2 className="font-display text-xl md:text-2xl font-semibold text-[#F5F5F7]">
                  {source?.providerLabel || 'Authorized Source Required'}
                </h2>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  {streamError || source?.notice}
                </p>
                {firebaseUser && savedResumeSec > 3 && (
                  <p className="text-xs text-[#F5F5F7] tabular-nums">
                    Saved resume timestamp found: {formatTime(savedResumeSec)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setUseShowcaseDemo(true);
                  setStreamRetryNonce((n) => n + 1);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7] transition-colors shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Load Demo Test Playback
              </button>
            </div>
          </div>
        )}
      </div>

      {(source?.isShowcaseDemo || source?.testPlaybackBanner) && (
        <div className={`mx-auto ${theatreMode ? 'w-full' : 'max-w-6xl'}`}>
          <div className="rounded-lg border border-amber-500/35 bg-[#1a1208] px-4 py-3 text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">
              Demo playback · No anime license
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#F5F5F7]/90">
              {source.testPlaybackBanner ||
                'This clip verifies player controls only. ANIVORA does not hold distribution rights for commercial anime catalogues.'}
            </p>
          </div>
        </div>
      )}

      {/* Playback Sync Bar & Available Episodes */}
      <div className={`mx-auto space-y-5 ${theatreMode ? 'w-full' : 'max-w-6xl'}`}>
        {source?.adSupported && (
          <div className="bg-[#171720] border border-white/[0.08] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#A1A1AA]">
              <strong className="text-[#F5F5F7]">Free Plan Ad-Supported Playback</strong> · Streaming capped at{' '}
              <span className="font-mono text-[#FF3655]">{source.maxVideoQuality || '480p'}</span>.
            </span>
            <button
              type="button"
              onClick={() =>
                openUpgradeModal({
                  title: 'Go Ad-Free in HD or 4K',
                  message: 'Upgrade to Basic for ad-free 720p HD, or Premium for 4K Ultra HD and offline downloads.',
                  currentTier: effectiveTier,
                  requiredTier: 'BASIC',
                  reasonCode: 'AD_FREE_UPGRADE',
                })
              }
              className="px-3 py-1 rounded-md bg-[#B11226] hover:bg-[#E21B3C] text-[11px] font-semibold text-[#F5F5F7]"
            >
              Remove Ads
            </button>
          </div>
        )}

        {downloadStatus && (
          <div className="bg-[#101018] border border-emerald-500/40 rounded-lg px-4 py-2.5 text-xs text-emerald-300">
            {downloadStatus}
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#101018] border border-white/[0.07] rounded-xl p-5">
          <div className="space-y-1">
            <p className="text-xs text-[#FF3655] font-medium">
              {source?.providerLabel} · {selectedQuality} (Max {source?.maxVideoQuality || '480p'}) ·{' '}
              {source?.adSupported ? 'Ad-Supported' : 'Ad-Free'} · {playbackRate}x
            </p>
            <h1 className="font-display text-lg md:text-xl font-semibold text-[#F5F5F7]">
              {media.title} — Episode {episode}
              {currentEpisodeMeta.title && currentEpisodeMeta.title !== `Episode ${episode}`
                ? `: ${currentEpisodeMeta.title}`
                : ''}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A1A1AA] tabular-nums">
              <span>
                {isSignedIn
                  ? lastSavedSec !== null
                    ? `Saved at ${formatTime(lastSavedSec)} · Auto-saves every 30s`
                    : resumedNoticeSec !== null
                    ? `Resumed from ${formatTime(resumedNoticeSec)} · Auto-saves every 30s`
                    : savedResumeSec > 3
                    ? `Last saved position: ${formatTime(savedResumeSec)}`
                    : firebaseUser
                    ? 'Playback position saves to Firestore every 30s'
                    : 'Owner unlock active · Cloud resume sync needs Firebase session'
                  : 'Sign in to save resume position across devices'}
              </span>

              {firebaseUser && source?.authorized && (
                <button
                  type="button"
                  onClick={() => persistCurrentPosition()}
                  className="inline-flex items-center gap-1 text-[#F5F5F7] hover:text-[#FF3655] font-medium"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Position Now
                </button>
              )}

              {resumedNoticeSec !== null && (
                <button
                  type="button"
                  onClick={() => {
                    handleSeek(0);
                    setResumedNoticeSec(null);
                  }}
                  className="inline-flex items-center gap-1 text-[#FF3655] hover:underline font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restart from 0:00
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={episode <= 1}
              onClick={() => selectEpisode(episode - 1)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7] disabled:opacity-40 hover:border-[#E21B3C]"
            >
              <ChevronLeft className="w-4 h-4" />
              Prev Ep
            </button>
            <span className="px-3 text-xs font-mono tabular-nums text-[#A1A1AA]">
              {episode} / {totalEpisodes}
            </span>
            <button
              type="button"
              disabled={episode >= totalEpisodes}
              onClick={() => selectEpisode(episode + 1)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7] disabled:opacity-40 hover:border-[#E21B3C]"
            >
              Next Ep
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Fetched Available Episodes Directory */}
        <section className="bg-[#101018] border border-white/[0.07] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
                Available Episodes ({totalEpisodes})
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5 tabular-nums">
                {episodesData?.status ? `${episodesData.status.replace(/_/g, ' ')} · ` : ''}
                {episodesData?.totalEpisodes && episodesData.totalEpisodes > totalEpisodes
                  ? `${totalEpisodes} of ${episodesData.totalEpisodes} episodes aired`
                  : `${totalEpisodes} episodes available to stream`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {totalEpisodes > 6 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={episodeSearch}
                    onChange={(e) => setEpisodeSearch(e.target.value)}
                    placeholder="Filter episode # or title..."
                    aria-label="Filter episodes"
                    className="pl-8 pr-3 py-1.5 text-xs bg-[#171720] border border-white/10 rounded-lg text-[#F5F5F7] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E21B3C] w-48"
                  />
                </div>
              )}

              <div className="flex items-center bg-[#171720] border border-white/[0.08] rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setEpisodeLayout('LIST')}
                  aria-label="Episode list view"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md transition-colors ${
                    episodeLayout === 'LIST'
                      ? 'bg-[#B11226] text-[#F5F5F7]'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setEpisodeLayout('GRID')}
                  aria-label="Episode grid view"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md transition-colors ${
                    episodeLayout === 'GRID'
                      ? 'bg-[#B11226] text-[#F5F5F7]'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Grid
                </button>
              </div>
            </div>
          </div>

          {!episodeSearch.trim() && totalEpisodePages > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from({ length: totalEpisodePages }, (_, pIdx) => {
                const start = pIdx * EPISODES_PER_PAGE + 1;
                const end = Math.min(filteredEpisodes.length, (pIdx + 1) * EPISODES_PER_PAGE);
                return (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => setEpisodePage(pIdx)}
                    className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors ${
                      safeEpisodePage === pIdx
                        ? 'bg-[#B11226] text-[#F5F5F7]'
                        : 'bg-[#171720] text-[#A1A1AA] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {start}-{end}
                  </button>
                );
              })}
            </div>
          )}

          {loadingEpisodes ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="h-20 rounded-lg bg-[#171720] animate-pulse" />
              ))}
            </div>
          ) : episodesError ? (
            <div className="bg-[#171720] border border-white/10 rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#A1A1AA]">
                {episodesError} Showing fallback episode sequence ({fallbackEpisodeCount} episodes).
              </p>
              <button
                type="button"
                onClick={() => setEpisodesRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Fetch
              </button>
            </div>
          ) : visibleEpisodes.length === 0 ? (
            <p className="text-xs text-[#A1A1AA] py-4">
              No episodes match &ldquo;{episodeSearch}&rdquo;.
            </p>
          ) : episodeLayout === 'LIST' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleEpisodes.map((epItem) => {
                const isCurrent = epItem.episode === episode;
                const isSavedEp = existingEntry?.progress === epItem.episode;
                const thumbSrc =
                  failedThumbs[epItem.episode] || !epItem.thumbnail
                    ? media.bannerImage || media.coverImage || ANIVORA_ASSETS.heroBackdrop
                    : epItem.thumbnail;

                return (
                  <button
                    key={epItem.episode}
                    type="button"
                    onClick={() => selectEpisode(epItem.episode)}
                    className={`group text-left flex items-center gap-3.5 p-2.5 rounded-xl border transition-colors ${
                      isCurrent
                        ? 'bg-[#B11226]/20 border-[#E21B3C]'
                        : isSavedEp
                        ? 'bg-[#171720] border-[#B11226]/60 hover:border-[#E21B3C]'
                        : 'bg-[#171720]/80 border-white/[0.06] hover:border-white/25'
                    }`}
                  >
                    <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-[#08080D] shrink-0">
                      <img
                        src={thumbSrc}
                        alt={`Episode ${epItem.episode}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedThumbs((prev) => ({ ...prev, [epItem.episode]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <span className="absolute bottom-1 left-1 bg-[#08080D]/85 px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums text-[#F5F5F7]">
                        EP {epItem.episode}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-medium text-[#F5F5F7] truncate">
                        {epItem.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#A1A1AA] tabular-nums">
                        {isCurrent && (
                          <span className="text-[#FF3655] font-medium">Now Playing</span>
                        )}
                        {!isCurrent && isSavedEp && existingEntry?.lastPositionSec ? (
                          <span className="text-[#FF3655] font-medium">
                            Resume {formatTime(existingEntry.lastPositionSec)}
                          </span>
                        ) : null}
                        {epItem.durationMinutes && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {epItem.durationMinutes}m
                          </span>
                        )}
                        {epItem.airedAt && (
                          <span>
                            {new Date(epItem.airedAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12 gap-2">
              {visibleEpisodes.map((epItem) => {
                const isCurrent = epItem.episode === episode;
                const isSavedEp = existingEntry?.progress === epItem.episode;
                return (
                  <button
                    key={epItem.episode}
                    type="button"
                    title={epItem.title}
                    onClick={() => selectEpisode(epItem.episode)}
                    className={`py-2 px-2 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                      isCurrent
                        ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7] font-semibold'
                        : isSavedEp
                        ? 'bg-[#171720] border-[#B11226]/60 text-[#F5F5F7] hover:border-[#E21B3C]'
                        : 'bg-[#171720] border-white/[0.06] text-[#A1A1AA] hover:text-[#F5F5F7] hover:border-white/20'
                    }`}
                  >
                    Ep {epItem.episode}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
