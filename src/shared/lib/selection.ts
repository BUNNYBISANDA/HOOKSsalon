/**
 * Pure service-selection rules. No storage, no React.
 *
 * Several printed-menu items are packages that already contain other items (e.g. "Haircut + wash" contains
 * a haircut). Each service lists the components it includes; two services that share a component overlap,
 * and must not be booked (or charged) together. The component table is read off the service names on the
 * printed menu. Edit COMPONENTS if the owner's rules differ. Services not listed here never conflict.
 */
import type { Service } from '@/shared/types';

export const COMPONENTS: Record<string, readonly string[]> = {
  cut: ['cut'],
  'cut-wash': ['cut', 'wash'],
  'cut-shave': ['cut', 'razor'],
  'cut-wash-shave': ['cut', 'wash', 'razor'],
  'kids-1-5': ['cut', 'kids-1-5'],
  'kids-6-12': ['cut', 'kids-6-12'],
  'wash-set': ['wash', 'wash-set'],
  'hair-tattoo': ['cut', 'hair-tattoo'],
  'gray-dye': ['cut', 'gray-dye'],
  'perm-curly': ['cut', 'wash', 'perm-curly'],
  'perm-volume': ['cut', 'wash', 'perm-volume'],
  'perm-twist': ['cut', 'wash', 'perm-twist'],
};

const parts = (id: string): readonly string[] => COMPONENTS[id] ?? [];

export function washCoveredByPerm(selected: readonly string[], incoming: string) {
  return incoming === 'wash-set' && selected.some(id => id.startsWith('perm-') && parts(id).includes('wash'));
}

/** True when the two services include a common component (a service always overlaps itself). */
export function overlap(a: string, b: string): boolean {
  if (a === b) return true;
  const pa = parts(a);
  return parts(b).some((c) => pa.includes(c));
}

/** The already-selected services that `incoming` would double up with. */
export function conflictsWith(selected: readonly string[], incoming: string): string[] {
  return selected.filter((id) => id !== incoming && overlap(id, incoming));
}

/** A new package replaces overlapping choices while preserving compatible extras. */
export function toggleSelection(selected: readonly string[], incoming: string, multi: boolean, services?: readonly Service[]): string[] {
  if (selected.includes(incoming)) return selected.filter(id => id !== incoming);
  if (!multi) return [incoming];
  if (washCoveredByPerm(selected, incoming)) return [...selected];
  // Use existing menu prices and durations. Wash + set supplies the one wash.
  const withSet = incoming === 'wash-set' || selected.includes('wash-set');
  const pkg = incoming === 'wash-set'
    ? selected.find(id => id === 'cut-wash' || id === 'cut-wash-shave')
    : incoming;
  if (withSet && (pkg === 'cut-wash' || pkg === 'cut-wash-shave')) {
    const base = pkg === 'cut-wash' ? 'cut' : 'cut-shave';
    if (!services || services.some(s => s.id === base)) {
      const extras = selected.filter(id => !overlap(id, base) && !overlap(id, 'wash-set'));
      return [base, 'wash-set', ...extras];
    }
  }
  return [...selected.filter(id => !overlap(id, incoming)), incoming];
}

/** Keep a selection in catalogue order, without duplicates or unknown services. */
export function normalize(ids: readonly string[], services: readonly Service[]): string[] {
  const set = new Set(ids);
  return services.filter((s) => set.has(s.id)).map((s) => s.id);
}

/**
 * Make any stored selection safe against the current catalogue: drops unknown services, keeps the
 * first of any overlapping pair, and keeps one service when the backend only supports one.
 */
export function sanitize(ids: readonly string[], services: readonly Service[], multi: boolean): string[] {
  const out: string[] = [];
  const known = normalize(ids, services);
  for (const id of known) {
    // Old drafts can list Wash + set before the perm in catalogue order.
    if (washCoveredByPerm(known, id)) continue;
    if (out.some((o) => overlap(o, id))) continue;
    out.push(id);
  }
  return multi ? out : out.slice(0, 1);
}

export interface Summary {
  items: Service[];
  count: number;
  total: number;
  /** At least one price is an estimate ("350++"): the total is a minimum. */
  variable: boolean;
  durationMin: number;
}

export function summarize(ids: readonly string[], services: readonly Service[]): Summary {
  const items = normalize(ids, services).map((id) => services.find((s) => s.id === id)!);
  return {
    items,
    count: items.length,
    total: items.reduce((n, s) => n + s.price, 0),
    variable: items.some((s) => !!s.plus),
    durationMin: items.reduce((n, s) => n + s.durationMin, 0),
  };
}

/**
 * One display/notification "service" standing for a whole selection. A single service is returned as is;
 * several are joined, with the summed price/duration.
 */
export function composite(ids: readonly string[], services: readonly Service[]): Service | undefined {
  const sum = summarize(ids, services);
  if (sum.count === 0) return undefined;
  if (sum.count === 1) return sum.items[0];
  const join = (f: (s: Service) => string) => sum.items.map(f).join(' + ');
  return {
    id: sum.items.map((s) => s.id).join('+'),
    nameTh: join((s) => s.nameTh),
    nameEn: join((s) => s.nameEn),
    price: sum.total,
    plus: sum.variable,
    durationMin: sum.durationMin,
    group: sum.items[0].group,
  };
}

/** The service(s) of a booking as one displayable Service (several are joined). */
export function bookingService(b: { serviceId: string; serviceIds?: string[] }, services: readonly Service[]): Service | undefined {
  return composite(b.serviceIds && b.serviceIds.length > 0 ? b.serviceIds : [b.serviceId], services);
}
