/** APR2026 topology and perspective-corrected relative bay proportions.
 * Scene units are provisional, not site measurements. See reconstruction/PROJECTION_STUDY.md.
 */
const left = -2.4;
const doorWindowJoin = -1.2;
const bayWidths = [1.36, 1.24, 1.25] as const;
const bayEdges = bayWidths.reduce<number[]>((edges, width) => [...edges, edges[edges.length - 1] + width], [doorWindowJoin]);

export const STOREFRONT = {
  left,
  doorWindowJoin,
  right: bayEdges[bayEdges.length - 1],
  bayWidths,
  bayEdges,
  bottom: 0,
  top: 2.75,
  frameWidth: 0.075,
  frameZ: -0.105,
} as const;

export const WINDOW_BAYS = bayWidths.map((width, i) => ({
  center: bayEdges[i] + width / 2,
  openWidth: width - STOREFRONT.frameWidth,
}));
export const TROUGH_WIDTH = STOREFRONT.right - STOREFRONT.doorWindowJoin - 0.12;
export const TROUGH_CENTER = (STOREFRONT.doorWindowJoin + STOREFRONT.right) / 2;

/** Approximate obstacle bounds in the entry plane, shared with the sweep regression. */
export const BLADE_SIGN = { x: -2.91, y: 2.416, z: 0.427, width: 0.236, height: 0.644, depth: 0.594 } as const;
export const ENTRANCE_CACTUS = { x: -2.92, z: 0.43, radius: 0.24 } as const;
export const DOOR_HINGE_Z = -0.06;
export const DOOR_ENVELOPE = { width: STOREFRONT.doorWindowJoin - STOREFRONT.left, halfThickness: 0.10 } as const;

// Housing centres. The recessed lens is 20 mm below the housing centre.
export const CANOPY_RISE = .205;
// One light over each side pier, equally spaced beyond the opening.
const pierOffset = .775;
export const DOWNLIGHTS = [STOREFRONT.left - pierOffset, STOREFRONT.right + pierOffset]
  .map(x => ({ x, y: 3.27 + CANOPY_RISE, z: 1.05 }));
