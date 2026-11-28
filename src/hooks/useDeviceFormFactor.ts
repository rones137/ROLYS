import { useEffect, useState } from 'react';

export type DeviceFormFactor = 'mobile' | 'tablet' | 'tv' | 'desktop';

function detectTvUa(ua: string): boolean {
  return /smart-?tv|smarttv|apple\s?tv|googletv|android\s?tv|aftb|aftt|aftm|bravia|hbbtv|netcast|viera|webos|tizen|roku|crkey|xbox|playstation|nintendo/i.test(
    ua
  );
}

function computeFormFactor(): DeviceFormFactor {
  if (typeof window === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const width = window.innerWidth;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const noHover = window.matchMedia('(hover: none)').matches;
  const largeScreen = width >= 1280;

  if (detectTvUa(ua) || (largeScreen && coarse && noHover)) {
    return 'tv';
  }
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Reactive form-factor for mobile / tablet / TV / desktop shells.
 * TV is inferred from UA or large coarse-pointer screens (10-foot UIs).
 */
export function useDeviceFormFactor(): DeviceFormFactor {
  const [formFactor, setFormFactor] = useState<DeviceFormFactor>(() => computeFormFactor());

  useEffect(() => {
    const update = () => setFormFactor(computeFormFactor());
    update();
    window.addEventListener('resize', update);
    const coarse = window.matchMedia('(pointer: coarse)');
    const hover = window.matchMedia('(hover: none)');
    coarse.addEventListener?.('change', update);
    hover.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      coarse.removeEventListener?.('change', update);
      hover.removeEventListener?.('change', update);
    };
  }, []);

  return formFactor;
}

export function isTouchLike(formFactor: DeviceFormFactor): boolean {
  return formFactor === 'mobile' || formFactor === 'tablet' || formFactor === 'tv';
}
