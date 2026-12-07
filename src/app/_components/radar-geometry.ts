import { GENRES, SUBJECTS } from "@/shared/catalog/tags";

// The radar chart's shape (UC-SHLF-kid-dashboard step 5; design/shlf.md, Components).
// Pure, so it is unit-tested with fixed input. Pinned so a wrong guess cannot hide an
// interest or rank them: axes follow the fixed interest list's order, never strength
// order; a point sits at 0.25 + 0.75 × strength of the radius, so every interest stays
// visible; strengths are never rescaled to the strongest.

const FIXED_ORDER: readonly string[] = [...GENRES, ...SUBJECTS];

export const CHART_RADIUS = 90;
/** How far past the axis end a label sits. */
const LABEL_GAP = 14;

export type RadarInput = { key: string; strength: number };

export type RadarAxis = {
  key: string;
  /** The axis end, at full radius. */
  end: { x: number; y: number };
  label: { x: number; y: number; anchor: "start" | "middle" | "end" };
};

export type RadarShape = { axes: RadarAxis[]; points: string };

const round = (n: number) => Math.round(n * 10) / 10 || 0;

/** Points around (0, 0), the first axis straight up, clockwise. */
export function radarGeometry(interests: readonly RadarInput[]): RadarShape {
  const ordered = [...interests].sort(
    (a, b) => FIXED_ORDER.indexOf(a.key) - FIXED_ORDER.indexOf(b.key),
  );
  const step = (2 * Math.PI) / ordered.length;
  const at = (index: number, radius: number) => {
    const angle = -Math.PI / 2 + index * step;
    return {
      x: round(Math.cos(angle) * radius),
      y: round(Math.sin(angle) * radius),
    };
  };
  const axes = ordered.map(({ key }, index): RadarAxis => {
    const label = at(index, CHART_RADIUS + LABEL_GAP);
    const anchor =
      Math.abs(label.x) < 1 ? "middle" : label.x > 0 ? "start" : "end";
    return { key, end: at(index, CHART_RADIUS), label: { ...label, anchor } };
  });
  const points = ordered
    .map(({ strength }, index) => {
      const radius = CHART_RADIUS * (0.25 + 0.75 * strength);
      const { x, y } = at(index, radius);
      return [x, y].join(",");
    })
    .join(" ");
  return { axes, points };
}
