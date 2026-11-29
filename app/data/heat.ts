// Cell shading for the leaderboard tables. Presentation only: it rescales values that are already
// on screen and never creates one. Within a column, 0 is the weakest ranked value and 1 the strongest,
// so the darkest cell is the best one whichever way the metric runs.

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export type HeatScale = "linear" | "log";

/**
 * The scale a column is shaded on. Every lower-is-better column on these boards is an error or a distance
 * (T2 end-effector position/rotation error in mm/°, M-MSE, JEDi): ratio-scale values where one model
 * (Motus) sits several times above the rest, which a straight scale would squeeze into one shade.
 * Those columns use a log scale; every other column is linear.
 */
export const heatScale = (higherIsBetter: boolean): HeatScale => (higherIsBetter ? "linear" : "log");

/**
 * Per-column heat in [0, 1] keyed by row id. Only ranked rows set the scale; unranked rows (the hybrid
 * agent) are placed on it and clamped. Missing values get no entry, so their cells stay unshaded.
 * A column whose ranked values are all equal has nothing to compare and sits at 0. A log column with a
 * value at or below zero cannot be logged and falls back to linear.
 */
export function columnHeat<T extends { id: string; ranked: boolean }>(
  rows: T[], read: (row: T) => number | null | undefined, higherIsBetter = true, scale: HeatScale = "linear",
): Map<string, number> {
  const log = scale === "log" && rows.map(read).filter(finite).every((value) => value > 0);
  const place = (value: number) => (log ? Math.log(value) : value);
  const scaleValues = rows.filter((row) => row.ranked).map(read).filter(finite).map(place);
  const heat = new Map<string, number>();
  if (!scaleValues.length) return heat;
  const low = Math.min(...scaleValues), high = Math.max(...scaleValues);
  for (const row of rows) {
    const value = read(row);
    if (!finite(value)) continue;
    const t = high === low ? 0 : (place(value) - low) / (high - low);
    heat.set(row.id, Math.min(1, Math.max(0, higherIsBetter ? t : 1 - t)));
  }
  return heat;
}
