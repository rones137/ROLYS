import type { StreamSourceResponse } from '../types/anivora.ts';

/** Local progressive MP4s used only to verify player UI — not licensed anime. */
export const TEST_PLAYBACK_MP4_STREAMS = [
  {
    id: 'anivora-test-tokyo-leateq',
    label: 'ANIVORA Test Playback A',
    title: 'Tokyo / Leat’eq — Playback Verification Clip',
    mp4Url: '/assets/test-playback/tokyo-leateq-demo.mp4',
  },
  {
    id: 'anivora-test-bling-bang',
    label: 'ANIVORA Test Playback B',
    title: 'Bling-Bang-Bang-Born — Playback Verification Clip',
    mp4Url: '/assets/test-playback/bling-bang-bang-born-demo.mp4',
  },
] as const;

export const TEST_PLAYBACK_BANNER =
  'This video is for playback testing only. Licensed anime titles cannot stream here because ANIVORA does not hold distribution rights for commercial anime catalogues.';

/** Instant local demo source — no network round-trip required to start buffering. */
export function resolveTestPlaybackSource(mediaId: number, episode: number): StreamSourceResponse {
  const stream = TEST_PLAYBACK_MP4_STREAMS[(Math.max(1, episode) - 1) % TEST_PLAYBACK_MP4_STREAMS.length];
  return {
    mediaId,
    episode,
    authorized: true,
    isShowcaseDemo: true,
    providerLabel: stream.label,
    notice:
      'Test playback active. This clip verifies player controls only — ANIVORA is not licensed to stream commercial anime catalogues.',
    mp4Url: stream.mp4Url,
    hlsUrl: null,
    testPlaybackBanner: TEST_PLAYBACK_BANNER,
    audioTracks: [{ id: 'src', label: 'Source Audio', language: 'und' }],
    subtitles: [{ id: 'off', label: 'Off', language: 'none' }],
    qualities: ['Source'],
  };
}
