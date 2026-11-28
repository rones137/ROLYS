import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { ANIVORA_ASSETS } from '../constants/assets';
import {
  renderOpeningMusicBuffer,
  startOpeningMusic,
  type OpeningPlaybackController,
} from '../lib/openingAudio';

export const INTRO_MUTED_STORAGE_KEY = 'anivora_intro_muted';
export const INTRO_VOLUME_STORAGE_KEY = 'anivora_intro_volume';
export const INTRO_AUTO_SKIP_STORAGE_KEY = 'anivora_intro_auto_skip';

interface OpeningSequenceProps {
  onComplete: () => void;
  forceImmediate?: boolean;
}

const INTRO_DURATION_MS = 8800;
const REDUCED_MOTION_DURATION_MS = 2200;
const EXIT_FADE_MS = 680;

interface Particle {
  kind: 'star' | 'ember' | 'petal';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  phase: number;
  orbitRadius: number;
  orbitAngle: number;
}

function readBoolPref(key: string, defaultValue = false): boolean {
  try {
    if (typeof window === 'undefined') return defaultValue;
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return raw === 'true';
  } catch {
    return defaultValue;
  }
}

function writeBoolPref(key: string, value: boolean) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value ? 'true' : 'false');
    }
  } catch {
    // Ignore storage restriction errors (e.g. private browsing)
  }
}

function readVolumePref(): number {
  try {
    if (typeof window === 'undefined') return 0.75;
    const raw = window.localStorage.getItem(INTRO_VOLUME_STORAGE_KEY);
    if (raw === null) return 0.75;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0.75;
    return Math.max(0.05, Math.min(1, parsed));
  } catch {
    return 0.75;
  }
}

function writeVolumePref(value: number) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(INTRO_VOLUME_STORAGE_KEY, String(value));
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function OpeningSequence({ onComplete, forceImmediate = false }: OpeningSequenceProps) {
  const [isExiting, setIsExiting] = useState(false);
  // Default to muted so users control intro audio directly via the volume slider/toggle
  const [isMuted, setIsMuted] = useState<boolean>(() =>
    readBoolPref(INTRO_MUTED_STORAGE_KEY, true)
  );
  const [volume, setVolume] = useState<number>(() => readVolumePref());
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [autoSkipPref, setAutoSkipPref] = useState<boolean>(() =>
    readBoolPref(INTRO_AUTO_SKIP_STORAGE_KEY, false)
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtrlRef = useRef<OpeningPlaybackController | null>(null);
  const startedAtPerfRef = useRef<number>(
    typeof performance !== 'undefined' ? performance.now() : Date.now()
  );
  const completedRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const clearTimers = useCallback(() => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const triggerExit = useCallback(
    (fadeAudioMs = 420) => {
      if (completedRef.current) return;
      completedRef.current = true;
      clearTimers();
      audioCtrlRef.current?.stop(fadeAudioMs);
      setIsExiting(true);
      exitTimerRef.current = window.setTimeout(() => {
        onComplete();
      }, EXIT_FADE_MS);
    },
    [clearTimers, onComplete]
  );

  const launchSyncedAudio = useCallback(async (mutedState: boolean, targetVolume: number) => {
    const elapsedSec = Math.max(
      0,
      ((typeof performance !== 'undefined' ? performance.now() : Date.now()) -
        startedAtPerfRef.current) /
        1000
    );
    audioCtrlRef.current?.stop(60);
    const ctrl = await startOpeningMusic(mutedState, elapsedSec, targetVolume);
    audioCtrlRef.current = ctrl;
    if (ctrl.started) {
      setAudioUnlocked(true);
    }
    return ctrl.started;
  }, []);

  // Pre-render score & launch visual + audio timeline immediately without blocking app load
  useEffect(() => {
    let active = true;
    startedAtPerfRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    void renderOpeningMusicBuffer();

    const durationMs = prefersReducedMotion ? REDUCED_MOTION_DURATION_MS : INTRO_DURATION_MS;
    finishTimerRef.current = window.setTimeout(() => {
      triggerExit(520);
    }, durationMs);

    void (async () => {
      const initialMute = readBoolPref(INTRO_MUTED_STORAGE_KEY, true);
      const initialVol = readVolumePref();
      const ctrl = await startOpeningMusic(initialMute, 0, initialVol);
      if (!active) {
        ctrl.stop(40);
        return;
      }
      audioCtrlRef.current = ctrl;
      if (ctrl.started) {
        setAudioUnlocked(true);
      }
    })();

    return () => {
      active = false;
      clearTimers();
      audioCtrlRef.current?.stop(120);
    };
  }, [clearTimers, forceImmediate, prefersReducedMotion, triggerExit]);

  // 60 FPS Canvas Engine: distant star embers, crimson embers & drifting sakura petals
  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let seed = 202611;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const isMobile = width < 640;
    const starCount = isMobile ? 26 : 46;
    const emberCount = isMobile ? 22 : 38;
    const petalCount = isMobile ? 16 : 28;
    const particles: Particle[] = [];

    for (let i = 0; i < starCount; i += 1) {
      particles.push({
        kind: 'star',
        x: rand() * width,
        y: rand() * height * 0.72,
        vx: (rand() - 0.5) * 0.04,
        vy: -0.02 - rand() * 0.05,
        size: 0.7 + rand() * 1.4,
        alpha: 0.25 + rand() * 0.5,
        angle: 0,
        spin: 0,
        phase: rand() * Math.PI * 2,
        orbitRadius: 0,
        orbitAngle: 0,
      });
    }

    for (let i = 0; i < emberCount; i += 1) {
      particles.push({
        kind: 'ember',
        x: rand() * width,
        y: rand() * height,
        vx: (rand() - 0.35) * 0.38,
        vy: -0.25 - rand() * 0.55,
        size: 1.4 + rand() * 2.5,
        alpha: 0.45 + rand() * 0.5,
        angle: 0,
        spin: 0,
        phase: rand() * Math.PI * 2,
        orbitRadius: 90 + rand() * 130,
        orbitAngle: rand() * Math.PI * 2,
      });
    }

    for (let i = 0; i < petalCount; i += 1) {
      particles.push({
        kind: 'petal',
        x: rand() * width,
        y: rand() * height,
        vx: 0.35 + rand() * 0.55,
        vy: 0.28 + rand() * 0.48,
        size: 4.5 + rand() * 5.2,
        alpha: 0.45 + rand() * 0.42,
        angle: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.032,
        phase: rand() * Math.PI * 2,
        orbitRadius: 110 + rand() * 115,
        orbitAngle: rand() * Math.PI * 2,
      });
    }

    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now - startedAtPerfRef.current;

      ctx.clearRect(0, 0, width, height);

      let globalFade = 1;
      if (elapsed < 1100) {
        globalFade = Math.max(0, elapsed / 1100);
      } else if (elapsed > 7900) {
        globalFade = Math.max(0, 1 - (elapsed - 7900) / 850);
      }

      const cx = width * 0.5;
      const cy = height * 0.46;
      const baseRingR = Math.min(width, height) * (isMobile ? 0.28 : 0.19);
      let vortexStrength = 0;
      if (elapsed >= 1950 && elapsed <= 4350) {
        const t = (elapsed - 1950) / 2400;
        vortexStrength = Math.sin(t * Math.PI) * 0.85;
      }

      let burstBoost = 0;
      if (elapsed >= 4000 && elapsed <= 4550) {
        burstBoost = (1 - (elapsed - 4000) / 550) * 1.4;
      }

      for (const p of particles) {
        if (p.kind === 'star') {
          p.x += p.vx * dt * 60;
          p.y += p.vy * dt * 60;
          if (p.y < -10) p.y = height * 0.72;
          const twinkle = 0.65 + 0.35 * Math.sin(now * 0.0022 + p.phase);
          const a = p.alpha * twinkle * globalFade;
          if (a <= 0.01) continue;
          ctx.fillStyle = `rgba(255, 195, 205, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'ember') {
          if (vortexStrength > 0.05) {
            p.orbitAngle += dt * (1.5 + vortexStrength * 1.3);
            const targetX = cx + Math.cos(p.orbitAngle) * (baseRingR + (p.orbitRadius - 140) * 0.35);
            const targetY = cy + Math.sin(p.orbitAngle) * (baseRingR + (p.orbitRadius - 140) * 0.35);
            p.x += (targetX - p.x) * dt * (1.8 * vortexStrength);
            p.y += (targetY - p.y) * dt * (1.8 * vortexStrength);
          } else {
            p.x += (p.vx + Math.sin(now * 0.0014 + p.phase) * 0.22) * dt * 60;
            p.y += p.vy * dt * 60;
          }

          if (burstBoost > 0.05) {
            const dx = p.x - cx;
            const dy = p.y - cy;
            const dist = Math.hypot(dx, dy) || 1;
            p.x += (dx / dist) * burstBoost * dt * 110;
            p.y += (dy / dist) * burstBoost * dt * 110;
          }

          if (p.y < -20) p.y = height + 15;
          if (p.x < -20) p.x = width + 15;
          if (p.x > width + 20) p.x = -15;

          const glowAlpha = p.alpha * globalFade * (0.72 + 0.28 * Math.sin(now * 0.004 + p.phase));
          if (glowAlpha <= 0.01) continue;
          ctx.fillStyle = `rgba(255, 54, 85, ${glowAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          if (vortexStrength > 0.05) {
            p.orbitAngle += dt * (1.75 + vortexStrength * 1.45);
            const targetX = cx + Math.cos(p.orbitAngle) * (baseRingR * 1.08);
            const targetY = cy + Math.sin(p.orbitAngle) * (baseRingR * 1.08);
            p.x += (targetX - p.x) * dt * (1.45 * vortexStrength);
            p.y += (targetY - p.y) * dt * (1.45 * vortexStrength);
            p.angle += p.spin * 2.2 * dt * 60;
          } else {
            p.x += (p.vx + Math.sin(now * 0.0018 + p.phase) * 0.35) * dt * 60;
            p.y += p.vy * dt * 60;
            p.angle += p.spin * dt * 60;
          }

          if (p.y > height + 24) {
            p.y = -20;
            p.x = rand() * width * 0.85;
          }
          if (p.x > width + 24) {
            p.x = -20;
          }

          const pa = p.alpha * globalFade;
          if (pa <= 0.01) continue;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          const scaleY = 0.65 + 0.35 * Math.cos(now * 0.003 + p.phase);
          ctx.scale(1, scaleY);
          ctx.fillStyle = `rgba(226, 27, 60, ${pa.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.bezierCurveTo(p.size * 0.72, -p.size * 0.35, p.size * 0.62, p.size * 0.72, 0, p.size);
          ctx.bezierCurveTo(-p.size * 0.62, p.size * 0.72, -p.size * 0.72, -p.size * 0.35, 0, -p.size);
          ctx.fill();
          ctx.restore();
        }
      }

      if (!completedRef.current) {
        rafRef.current = window.requestAnimationFrame(drawFrame);
      }
    };

    rafRef.current = window.requestAnimationFrame(drawFrame);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [prefersReducedMotion]);

  // Escape skips immediately
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        triggerExit(240);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerExit]);

  const handleToggleMute = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    writeBoolPref(INTRO_MUTED_STORAGE_KEY, nextMuted);

    if (!nextMuted && !audioUnlocked) {
      await launchSyncedAudio(false, volume);
    } else {
      audioCtrlRef.current?.setMuted(nextMuted);
      audioCtrlRef.current?.setVolume(volume);
    }
  };

  const handleVolumeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const pct = Number(e.target.value);
    const nextVol = Math.max(0, Math.min(1, pct / 100));
    const nextMuted = pct <= 0;

    if (!nextMuted) {
      setVolume(nextVol);
      writeVolumePref(nextVol);
    }
    setIsMuted(nextMuted);
    writeBoolPref(INTRO_MUTED_STORAGE_KEY, nextMuted);

    if (!nextMuted && !audioUnlocked) {
      await launchSyncedAudio(false, nextVol);
    } else {
      audioCtrlRef.current?.setVolume(nextMuted ? volume : nextVol);
      audioCtrlRef.current?.setMuted(nextMuted);
    }
  };

  const handleToggleAutoSkipPref = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !autoSkipPref;
    setAutoSkipPref(next);
    writeBoolPref(INTRO_AUTO_SKIP_STORAGE_KEY, next);
  };

  const handleSkipClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerExit(240);
  };

  const effectiveVolumePct = isMuted ? 0 : Math.round(volume * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ANIVORA opening animation"
      className={`fixed inset-0 z-[100] bg-[#040407] overflow-hidden flex flex-col items-center justify-center select-none transition-all duration-700 ease-out ${
        isExiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Scene 1–5 Atmospheric Japanese Landscape Silhouette (Mount Fuji, Pagoda & Torii Shrine) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none anivora-camera-dolly z-[1]"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 58% at 50% 54%, rgba(177, 18, 38, 0.24) 0%, rgba(120, 10, 26, 0.10) 42%, rgba(4, 4, 7, 0.98) 78%, #040407 100%)',
          }}
        />
        <svg
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full opacity-75"
        >
          <defs>
            <linearGradient id="anivoraHorizonGlow" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#040407" stopOpacity="0" />
              <stop offset="68%" stopColor="#B11226" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#08080D" stopOpacity="0.96" />
            </linearGradient>
            <linearGradient id="anivoraFujiSilhouette" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#260A12" />
              <stop offset="45%" stopColor="#12070C" />
              <stop offset="100%" stopColor="#050509" />
            </linearGradient>
          </defs>

          <rect x="0" y="240" width="1600" height="660" fill="url(#anivoraHorizonGlow)" />

          <path
            d="M 180 730 Q 520 680 710 430 L 765 395 L 835 395 L 890 430 Q 1080 680 1420 730 Z"
            fill="url(#anivoraFujiSilhouette)"
            opacity="0.92"
          />
          <path
            d="M 765 395 L 835 395 L 870 420 L 842 414 L 826 426 L 800 412 L 774 426 L 758 414 L 730 420 Z"
            fill="rgba(245, 245, 247, 0.14)"
          />

          <path
            d="M 0 740 Q 220 645 460 710 T 940 705 T 1600 685 L 1600 900 L 0 900 Z"
            fill="#07070C"
            opacity="0.95"
          />

          <g fill="#050509" opacity="0.96" transform="translate(215, 485)">
            <rect x="52" y="-36" width="4" height="38" />
            <path d="M 16 14 Q 54 4 92 14 L 82 22 L 26 22 Z" />
            <rect x="34" y="22" width="40" height="22" />
            <path d="M 8 44 Q 54 32 100 44 L 88 53 L 20 53 Z" />
            <rect x="30" y="53" width="48" height="24" />
            <path d="M 2 77 Q 54 63 106 77 L 94 87 L 14 87 Z" />
            <rect x="26" y="87" width="56" height="30" />
            <path d="M -6 117 Q 54 101 114 117 L 100 129 L 8 129 Z" />
            <rect x="20" y="129" width="68" height="75" />
          </g>

          <g fill="#050509" opacity="0.96" transform="translate(1150, 520)">
            <path d="M 0 8 Q 115 24 230 8 L 222 22 Q 115 34 8 22 Z" />
            <rect x="24" y="42" width="182" height="11" rx="2" />
            <rect x="106" y="22" width="18" height="24" rx="1" />
            <rect x="44" y="18" width="16" height="165" />
            <rect x="170" y="18" width="16" height="165" />
            <rect x="39" y="168" width="26" height="18" rx="2" />
            <rect x="165" y="168" width="26" height="18" rx="2" />
          </g>

          <path
            d="M 0 775 Q 400 725 800 755 T 1600 760 L 1600 900 L 0 900 Z"
            fill="#040407"
          />
        </svg>
      </div>

      {/* 60 FPS Canvas Layer: Stars, Glowing Crimson Embers & Sakura Petals */}
      {!prefersReducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-[2]"
        />
      )}

      {/* Top-Right Audio Control Bar (Mute Toggle + Volume Slider, Defaulting to Muted) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute top-4 right-4 sm:top-7 sm:right-8 z-30 flex items-center gap-2.5 px-3 py-1.5 min-h-[44px] sm:min-h-[40px] rounded-lg bg-[#101018]/90 border border-white/15"
      >
        <button
          type="button"
          onClick={(e) => void handleToggleMute(e)}
          aria-label={isMuted ? 'Unmute opening music' : 'Mute opening music'}
          className="inline-flex items-center justify-center p-1 text-[#F5F5F7] hover:text-[#FF3655] transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B3C]"
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4 text-[#A1A1AA]" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#FF3655]" />
          )}
        </button>

        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={effectiveVolumePct}
          onChange={(e) => void handleVolumeChange(e)}
          aria-label="Opening music volume"
          className="w-20 sm:w-24 accent-[#E21B3C] cursor-pointer h-1.5"
        />

        <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA] w-8 text-right">
          {effectiveVolumePct}%
        </span>
      </div>

      {/* Center Stage: Scene 2 Brushstroke Energy + Scene 3-4 Transparent Official ANIVORA Logo */}
      <div className="relative z-10 flex flex-col items-center justify-center px-5 text-center w-full max-w-2xl">
        <div className="relative w-[272px] h-[272px] sm:w-[360px] sm:h-[360px] md:w-[410px] md:h-[410px] flex items-center justify-center">
          {/* Scene 2 Deep Crimson Core Light (Behind Transparent Logo) */}
          <div
            aria-hidden="true"
            className="anivora-core-ignite absolute inset-4 rounded-full blur-3xl pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(255,54,85,0.44) 0%, rgba(177,18,38,0.28) 46%, rgba(8,8,13,0) 76%)',
            }}
          />

          {/* Scene 2 Hand-Painted Circular Red & White Energy Brushstroke */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 320"
            className="absolute inset-0 w-full h-full pointer-events-none -translate-y-[8%]"
          >
            <defs>
              <linearGradient id="anivoraBrushRed" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF3655" />
                <stop offset="50%" stopColor="#E21B3C" />
                <stop offset="100%" stopColor="#B11226" />
              </linearGradient>
              <linearGradient id="anivoraBrushInkWhite" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F5F5F7" stopOpacity="0.95" />
                <stop offset="65%" stopColor="#F5F5F7" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#E21B3C" stopOpacity="0.1" />
              </linearGradient>
            </defs>

            <path
              d="M 160 44 C 228 42 278 96 276 162 C 274 226 220 278 156 276 C 92 274 42 222 44 156 C 46 98 92 52 148 45"
              fill="none"
              stroke="url(#anivoraBrushRed)"
              strokeWidth="8.5"
              strokeLinecap="round"
              className="anivora-brush-crimson"
            />
            <path
              d="M 174 52 C 232 58 270 108 266 168 C 262 224 212 268 154 266 C 102 264 58 220 56 164"
              fill="none"
              stroke="url(#anivoraBrushInkWhite)"
              strokeWidth="4"
              strokeLinecap="round"
              className="anivora-brush-white"
            />
          </svg>

          {/* Scene 3–4 Transparent Official ANIVORA Logo (Zero Black Background, Particles Flow Behind) */}
          <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
            {/* Upper Emblem Layer (Reveals in Scene 3: 4-6s) */}
            <div
              className="anivora-official-logo-reveal absolute inset-0"
              style={{
                maskImage: 'linear-gradient(180deg, #000 0%, #000 72%, transparent 75%)',
                WebkitMaskImage: 'linear-gradient(180deg, #000 0%, #000 72%, transparent 75%)',
              }}
            >
              <img
                src={ANIVORA_ASSETS.officialLogoTransparent}
                alt="ANIVORA emblem"
                decoding="sync"
                loading="eager"
                className="w-full h-full object-contain"
              />
            </div>

            {/* Lower Brand Identity Layer (ANIVORA + WATCH. READ. DISCOVER. Reveals in Scene 4: 6-8s without any black rectangle veil) */}
            <div
              className="anivora-brand-text-reveal absolute inset-0"
              style={{
                maskImage: 'linear-gradient(180deg, transparent 72%, #000 75%, #000 100%)',
                WebkitMaskImage: 'linear-gradient(180deg, transparent 72%, #000 75%, #000 100%)',
              }}
            >
              <img
                src={ANIVORA_ASSETS.officialLogoTransparent}
                alt="ANIVORA — Watch. Read. Discover."
                decoding="sync"
                loading="eager"
                className="w-full h-full object-contain"
              />
            </div>

            {/* Scene 4 Soft Crimson Glow Travelling Across the Logo */}
            <div
              aria-hidden="true"
              className="anivora-crimson-glow-travel absolute inset-y-4 w-[42%] pointer-events-none mix-blend-screen"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(226,27,60,0.28) 38%, rgba(255,95,120,0.45) 50%, rgba(226,27,60,0.25) 62%, transparent 100%)',
                filter: 'blur(14px)',
              }}
            />
          </div>

          {/* Scene 3 Subtle Impact Anamorphic Flare */}
          <div
            aria-hidden="true"
            className="anivora-flare-sweep absolute inset-x-[-24%] top-[44%] h-[2px] pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(226,27,60,0.4) 24%, rgba(255,255,255,0.92) 50%, rgba(226,27,60,0.4) 76%, transparent 100%)',
              boxShadow: '0 0 24px 4px rgba(226, 27, 60, 0.72)',
            }}
          />
        </div>

        {/* Scene 4 Subtle Brand Epilogue */}
        <p className="anivora-epilogue-fade mt-1 text-xs sm:text-sm font-medium tracking-[0.26em] text-[#A1A1AA]">
          YOUR ANIME. <span className="text-[#F5F5F7]">YOUR WORLD.</span>
        </p>
      </div>

      {/* Bottom-Right Preferences & Skip Control */}
      <div className="absolute bottom-5 right-4 sm:bottom-8 sm:right-8 z-30 flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={handleToggleAutoSkipPref}
          aria-pressed={autoSkipPref}
          className={`inline-flex items-center justify-center min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B3C] ${
            autoSkipPref
              ? 'bg-[#230910] border-[#E21B3C]/50 text-[#F5F5F7]'
              : 'bg-[#101018]/80 hover:bg-[#171720] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
          }`}
        >
          {autoSkipPref ? 'Auto-Skip Saved' : 'Skip on Future Visits'}
        </button>

        <button
          type="button"
          onClick={handleSkipClick}
          className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-lg bg-[#101018]/90 hover:bg-[#171720] border border-white/15 text-xs font-medium text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B3C]"
        >
          Skip Intro
        </button>
      </div>
    </div>
  );
}
