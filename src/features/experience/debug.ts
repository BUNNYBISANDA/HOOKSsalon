/**
 * Runtime switches for the dev panel. In production nothing writes to these, so the defaults
 * apply. Kept tiny so it adds nothing meaningful to the bundle.
 */
export const debugFlags = {
  parallax: true,
};

/** Live camera readout written by the CameraRig (read by the dev panel only). */
export const cameraState = {
  pos: [0, 0, 0] as [number, number, number],
  target: [0, 0, 0] as [number, number, number],
  fov: 40,
};

/** Renderer stats, set by the dev probe inside the canvas (dev builds only). */
export const rendererState: { info: { render: { calls: number; triangles: number }; memory: { geometries: number; textures: number }; programs?: unknown[] | null } | null } = { info: null };
