/** Decide whether this device should get the 3D walkthrough or the classic page. */
export function canRunExperience(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 2) return false;
  if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency < 3) return false;
  try {
    const c = document.createElement('canvas');
    // The installed Three.js WebGL renderer requires WebGL2. Release the probe
    // immediately so the scene does not compete with an unused context.
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    return false;
  }
  return true;
}

export const isPortrait = () => window.innerWidth / window.innerHeight < 0.9;
export const isSmallDevice = () => window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
