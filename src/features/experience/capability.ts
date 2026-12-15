/** Decide whether this device should get the 3D walkthrough or the classic page. */
export function canRunExperience(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
  } catch {
    return false;
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 2) return false;
  if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency < 3) return false;
  return true;
}

export const isPortrait = () => window.innerWidth / window.innerHeight < 0.9;
export const isSmallDevice = () => window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
