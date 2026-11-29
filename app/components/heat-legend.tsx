import type { CSSProperties } from "react";

/** Inline style for a shaded cell: `heat` in [0, 1] from data/heat.ts; missing values stay unshaded. */
export const heatStyle = (heat: number | undefined): CSSProperties | undefined =>
  heat === undefined ? undefined : ({ "--heat": heat.toFixed(3) } as CSSProperties);

/** Key for the table shading; the ramp follows the surrounding track colour (--track). `log`: the table has error columns shaded on a log scale. */
export function HeatLegend({ log = false }: { log?: boolean }) {
  const title = `Each column is shaded from its weakest to its strongest ranked value${log ? "; error columns (lower is better) are shaded on a log scale" : ""}. A dash is a missing value.`;
  return <span className="heatLegend" title={title}>
    <span>Per column</span><span className="heatLegendRamp"><span>worse</span><i aria-hidden="true"/><span>better</span></span>
  </span>;
}
