// Synthesizes a 9.0-second stereo Japanese-inspired cinematic score using OfflineAudioContext
// synchronized to ANIVORA's 5-scene opening sequence, with synced offset playback and smooth mute/fade.

const TRACK_DURATION_SEC = 9.05;
const SAMPLE_RATE = 44100;

let cachedBuffer: AudioBuffer | null = null;
let sharedAudioCtx: AudioContext | null = null;

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getOfflineAudioContextClass(): typeof OfflineAudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext ||
    null
  );
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createHallImpulseResponse(
  ctx: BaseAudioContext,
  durationSec = 2.4,
  decay = 2.5
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const channelData = impulse.getChannelData(ch);
    let seed = ch === 0 ? 1337 : 7331;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      const white = (seed / 2147483647) * 2 - 1;
      const env = Math.pow(1 - i / length, decay);
      const preDelay = i < ctx.sampleRate * 0.022 ? 0.15 : 1;
      channelData[i] = white * env * preDelay;
    }
  }
  return impulse;
}

// Deep atmospheric sub-drone for Scene 1 awakening & Scene 3-4 sustain
function scheduleDrone(
  ctx: BaseAudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  peakGain: number
) {
  const oscSub = ctx.createOscillator();
  const oscFifth = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  oscSub.type = 'sine';
  oscSub.frequency.value = freq;

  oscFifth.type = 'triangle';
  oscFifth.frequency.value = freq * 1.5;

  const fifthGain = ctx.createGain();
  fifthGain.gain.value = 0.16;

  filter.type = 'lowpass';
  filter.frequency.value = 340;

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(1.4, duration * 0.3));
  gain.gain.setValueAtTime(peakGain, startTime + duration * 0.72);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  oscSub.connect(filter);
  oscFifth.connect(fifthGain);
  fifthGain.connect(filter);
  filter.connect(gain);
  gain.connect(dryDest);
  gain.connect(wetDest);

  oscSub.start(startTime);
  oscFifth.start(startTime);
  oscSub.stop(startTime + duration + 0.05);
  oscFifth.stop(startTime + duration + 0.05);
}

// Soft traditional bamboo flute (shakuhachi-inspired breath + warm fundamental)
function scheduleShakuhachiPhrase(
  ctx: BaseAudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  midi: number,
  startTime: number,
  duration: number,
  peakGain: number,
  pan = 0
) {
  const freq = midiToFreq(midi);
  const osc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const toneGain = ctx.createGain();
  const panner = ctx.createStereoPanner();

  osc.type = 'sine';
  // Slight authentic upward pitch bend into center tone
  osc.frequency.setValueAtTime(freq * 0.965, startTime);
  osc.frequency.exponentialRampToValueAtTime(freq, startTime + Math.min(0.28, duration * 0.25));

  lfo.type = 'sine';
  lfo.frequency.value = 4.6;
  lfoGain.gain.setValueAtTime(0, startTime);
  lfoGain.gain.linearRampToValueAtTime(freq * 0.008, startTime + duration * 0.45);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  toneGain.gain.setValueAtTime(0.0001, startTime);
  toneGain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.45, duration * 0.35));
  toneGain.gain.setValueAtTime(peakGain * 0.88, startTime + duration * 0.72);
  toneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  // Subtle bamboo breath texture
  const noiseLen = Math.floor(ctx.sampleRate * duration);
  const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
  const ndata = noiseBuf.getChannelData(0);
  let seed = 31337;
  for (let i = 0; i < noiseLen; i += 1) {
    seed = (seed * 16807) % 2147483647;
    ndata[i] = (seed / 2147483647) * 2 - 1;
  }
  const breathSrc = ctx.createBufferSource();
  breathSrc.buffer = noiseBuf;
  const breathFilter = ctx.createBiquadFilter();
  breathFilter.type = 'bandpass';
  breathFilter.frequency.value = Math.min(2400, freq * 2.1);
  breathFilter.Q.value = 5.5;
  const breathGain = ctx.createGain();
  breathGain.gain.setValueAtTime(0.0001, startTime);
  breathGain.gain.linearRampToValueAtTime(peakGain * 0.16, startTime + 0.18);
  breathGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  panner.pan.value = pan;

  osc.connect(toneGain);
  toneGain.connect(panner);

  breathSrc.connect(breathFilter);
  breathFilter.connect(breathGain);
  breathGain.connect(panner);

  panner.connect(dryDest);
  panner.connect(wetDest);

  osc.start(startTime);
  lfo.start(startTime);
  breathSrc.start(startTime);
  osc.stop(startTime + duration + 0.05);
  lfo.stop(startTime + duration + 0.05);
  breathSrc.stop(startTime + duration + 0.05);
}

function scheduleTaikoHit(
  ctx: BaseAudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  startTime: number,
  peakGain: number,
  pitchStart = 115,
  pitchEnd = 36
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(pitchStart, startTime);
  osc.frequency.exponentialRampToValueAtTime(pitchEnd, startTime + 0.38);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.15);

  osc.connect(gain);
  gain.connect(dryDest);
  gain.connect(wetDest);
  osc.start(startTime);
  osc.stop(startTime + 1.2);

  // Resonant drum skin transient
  const length = Math.floor(ctx.sampleRate * 0.09);
  const noiseBuf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  let seed = 4242;
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    data[i] = ((seed / 2147483647) * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.02));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 310;
  filter.Q.value = 1.2;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(peakGain * 0.36, startTime);
  nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);

  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(dryDest);
  noise.start(startTime);
}

function scheduleStringsPad(
  ctx: BaseAudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  midis: number[],
  startTime: number,
  duration: number,
  gainLevel: number,
  cutoffStart: number,
  cutoffPeak: number
) {
  const chordBus = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(cutoffStart, startTime);
  filter.frequency.exponentialRampToValueAtTime(cutoffPeak, startTime + duration * 0.52);
  filter.frequency.exponentialRampToValueAtTime(Math.max(360, cutoffStart), startTime + duration);

  chordBus.gain.setValueAtTime(0.0001, startTime);
  chordBus.gain.linearRampToValueAtTime(gainLevel, startTime + Math.min(0.75, duration * 0.38));
  chordBus.gain.setValueAtTime(gainLevel, startTime + duration * 0.68);
  chordBus.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  chordBus.connect(filter);
  filter.connect(dryDest);
  filter.connect(wetDest);

  for (const midi of midis) {
    const baseFreq = midiToFreq(midi);
    for (const detuneCents of [-9, 0, 9]) {
      const osc = ctx.createOscillator();
      osc.type = detuneCents === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.value = baseFreq;
      osc.detune.value = detuneCents;
      osc.connect(chordBus);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.06);
    }
  }
}

function scheduleKotoPluck(
  ctx: BaseAudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  midi: number,
  startTime: number,
  peakGain: number,
  pan = 0,
  decaySec = 1.25
) {
  const freq = midiToFreq(midi);
  const oscMain = ctx.createOscillator();
  const oscHarmonic = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const panner = ctx.createStereoPanner();

  oscMain.type = 'triangle';
  oscMain.frequency.value = freq;

  oscHarmonic.type = 'sine';
  oscHarmonic.frequency.value = freq * 2;

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(5600, freq * 6.2), startTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.3), startTime + 0.55);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

  panner.pan.value = pan;

  const harmGain = ctx.createGain();
  harmGain.gain.value = 0.28;

  oscMain.connect(filter);
  oscHarmonic.connect(harmGain);
  harmGain.connect(filter);
  filter.connect(gain);
  gain.connect(panner);
  panner.connect(dryDest);
  panner.connect(wetDest);

  oscMain.start(startTime);
  oscHarmonic.start(startTime);
  oscMain.stop(startTime + decaySec + 0.06);
  oscHarmonic.stop(startTime + decaySec + 0.06);
}

function scheduleSilkWindRiser(
  ctx: BaseAudioContext,
  wetDest: AudioNode,
  startTime: number,
  duration: number
) {
  const length = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(2, length, ctx.sampleRate);
  let seed = 9001;
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 2.4;
  filter.frequency.setValueAtTime(240, startTime);
  filter.frequency.exponentialRampToValueAtTime(2600, startTime + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(0.075, startTime + duration - 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.12);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(wetDest);
  src.start(startTime);
  src.stop(startTime + duration + 0.16);
}

export async function renderOpeningMusicBuffer(): Promise<AudioBuffer | null> {
  if (cachedBuffer) return cachedBuffer;

  const OfflineCtx = getOfflineAudioContextClass();
  if (!OfflineCtx) return null;

  const ctx = new OfflineCtx(2, Math.floor(SAMPLE_RATE * TRACK_DURATION_SEC), SAMPLE_RATE);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -15;
  compressor.knee.value = 20;
  compressor.ratio.value = 3.6;
  compressor.attack.value = 0.012;
  compressor.release.value = 0.28;

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.88, 0);
  masterGain.gain.setValueAtTime(0.88, 7.95);
  masterGain.gain.exponentialRampToValueAtTime(0.0001, TRACK_DURATION_SEC);

  const dryBus = ctx.createGain();
  dryBus.gain.value = 0.68;

  const wetBus = ctx.createGain();
  wetBus.gain.value = 0.5;

  const convolver = ctx.createConvolver();
  convolver.buffer = createHallImpulseResponse(ctx, 2.35, 2.45);

  dryBus.connect(compressor);
  wetBus.connect(convolver);
  convolver.connect(compressor);
  compressor.connect(masterGain);
  masterGain.connect(ctx.destination);

  // =========================================================
  // SCENE 1: THE AWAKENING (0.0s - 2.0s)
  // Soft atmospheric drone, shakuhachi breath, distant koto embers
  // =========================================================
  scheduleDrone(ctx, dryBus, wetBus, midiToFreq(38), 0.04, 8.2, 0.14); // D2 foundation
  scheduleShakuhachiPhrase(ctx, dryBus, wetBus, 62, 0.25, 1.75, 0.09, -0.18); // D4
  scheduleKotoPluck(ctx, dryBus, wetBus, 69, 0.55, 0.11, -0.35, 1.45); // A4
  scheduleKotoPluck(ctx, dryBus, wetBus, 77, 1.25, 0.10, 0.35, 1.5);  // F5

  // =========================================================
  // SCENE 2: THE ENERGY (2.0s - 4.0s)
  // Swirling brushstroke koto cascade, swelling strings, soft taiko pulse
  // =========================================================
  scheduleStringsPad(ctx, dryBus, wetBus, [50, 57, 64, 65], 1.85, 2.15, 0.07, 280, 1450); // Dm9
  scheduleStringsPad(ctx, dryBus, wetBus, [46, 53, 57, 62, 69], 3.05, 1.2, 0.085, 520, 2100); // Bbmaj7 swell

  scheduleTaikoHit(ctx, dryBus, wetBus, 2.05, 0.24, 90, 38);
  scheduleTaikoHit(ctx, dryBus, wetBus, 2.75, 0.28, 96, 38);
  scheduleTaikoHit(ctx, dryBus, wetBus, 3.38, 0.34, 104, 37);

  const energyCascade: [number, number, number][] = [
    [62, 2.08, -0.45], // D4
    [65, 2.30, -0.25], // F4
    [67, 2.52, -0.05], // G4
    [69, 2.74, 0.20],  // A4
    [72, 2.96, 0.42],  // C5
    [74, 3.18, 0.15],  // D5
    [77, 3.40, -0.20], // F5
    [79, 3.62, -0.40], // G5
    [81, 3.82, 0.25],  // A5
  ];
  for (const [midi, time, pan] of energyCascade) {
    scheduleKotoPluck(ctx, dryBus, wetBus, midi, time, 0.145, pan, 1.15);
  }

  scheduleSilkWindRiser(ctx, wetBus, 2.95, 1.04);

  // =========================================================
  // SCENE 3: THE LOGO REVEAL (4.0s - 6.0s)
  // Deep cinematic impact + soaring orchestral bloom + signature ANIVORA bell motif
  // =========================================================
  scheduleTaikoHit(ctx, dryBus, wetBus, 4.0, 0.56, 128, 34);
  scheduleStringsPad(ctx, dryBus, wetBus, [48, 55, 62, 64, 67], 4.0, 2.0, 0.095, 760, 2350); // Csus4/Cadd9 bloom
  scheduleShakuhachiPhrase(ctx, dryBus, wetBus, 74, 4.35, 1.55, 0.075, 0.22); // D5

  // Signature ANIVORA melodic motif
  scheduleKotoPluck(ctx, dryBus, wetBus, 81, 4.04, 0.21, -0.26, 1.45); // A5
  scheduleKotoPluck(ctx, dryBus, wetBus, 79, 4.44, 0.17, 0.26, 1.35);  // G5
  scheduleKotoPluck(ctx, dryBus, wetBus, 81, 4.84, 0.19, -0.18, 1.35); // A5
  scheduleKotoPluck(ctx, dryBus, wetBus, 86, 5.28, 0.24, 0.0, 1.85);   // D6 hero chime
  scheduleTaikoHit(ctx, dryBus, wetBus, 5.28, 0.28, 86, 40);

  // =========================================================
  // SCENE 4: THE BRAND IDENTITY (6.0s - 8.0s)
  // Noble sustained Dm9 chord + upper shimmer for ANIVORA & WATCH. READ. DISCOVER.
  // =========================================================
  scheduleStringsPad(ctx, dryBus, wetBus, [50, 57, 62, 65, 69, 76], 5.85, 2.3, 0.09, 680, 1900);
  scheduleKotoPluck(ctx, dryBus, wetBus, 77, 6.22, 0.13, -0.32, 1.5); // F5
  scheduleKotoPluck(ctx, dryBus, wetBus, 76, 6.72, 0.12, 0.30, 1.5);  // E5
  scheduleKotoPluck(ctx, dryBus, wetBus, 74, 7.22, 0.15, 0.0, 1.65);  // D5

  // =========================================================
  // SCENE 5: TRANSITION INTO APP (8.0s - 9.05s)
  // Graceful final temple resonance dissolving smoothly into the homepage
  // =========================================================
  scheduleKotoPluck(ctx, dryBus, wetBus, 81, 7.82, 0.11, -0.15, 1.25); // A5 soft resolve
  scheduleKotoPluck(ctx, dryBus, wetBus, 86, 8.12, 0.13, 0.12, 1.15);  // D6 final breath

  cachedBuffer = await ctx.startRendering();
  return cachedBuffer;
}

export interface OpeningPlaybackController {
  started: boolean;
  isMuted: boolean;
  volume: number;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  stop: (fadeMs?: number) => void;
}

export async function startOpeningMusic(
  initiallyMuted = true,
  startOffsetSec = 0,
  initialVolume = 0.75
): Promise<OpeningPlaybackController> {
  const clampVol = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.75));
  let volume = clampVol(initialVolume);

  const CtxClass = getAudioContextClass();
  if (!CtxClass) {
    return {
      started: false,
      isMuted: initiallyMuted,
      volume,
      setMuted: () => {},
      setVolume: () => {},
      stop: () => {},
    };
  }

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new CtxClass();
  }
  const ctx = sharedAudioCtx;

  const bufferPromise = renderOpeningMusicBuffer();

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Blocked by browser autoplay policy until user interacts
    }
  }

  const buffer = await bufferPromise;
  if (!buffer || ctx.state !== 'running') {
    return {
      started: false,
      isMuted: initiallyMuted,
      volume,
      setMuted: () => {},
      setVolume: () => {},
      stop: () => {},
    };
  }

  const safeOffset = Math.max(0, Math.min(Math.max(0, buffer.duration - 0.1), startOffsetSec));
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const gainNode = ctx.createGain();
  const targetGain = (m: boolean, v: number) => (m || v <= 0.001 ? 0.0001 : Math.max(0.0001, v * 0.95));
  gainNode.gain.setValueAtTime(targetGain(initiallyMuted, volume), ctx.currentTime);

  source.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start(0, safeOffset);

  let stopped = false;
  let muted = initiallyMuted;

  const rampGain = (nextMuted: boolean, nextVol: number) => {
    if (stopped || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
    gainNode.gain.exponentialRampToValueAtTime(targetGain(nextMuted, nextVol), now + 0.09);
  };

  return {
    started: true,
    isMuted: muted,
    volume,
    setMuted: (nextMuted: boolean) => {
      muted = nextMuted;
      rampGain(muted, volume);
    },
    setVolume: (nextVolume: number) => {
      volume = clampVol(nextVolume);
      rampGain(muted, volume);
    },
    stop: (fadeMs = 340) => {
      if (stopped) return;
      stopped = true;
      try {
        const now = ctx.currentTime;
        const fadeSec = Math.max(0.04, fadeMs / 1000);
        gainNode.gain.cancelScheduledValues(now);
        gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        source.stop(now + fadeSec + 0.05);
      } catch {
        // Ignore if already stopped
      }
    },
  };
}
