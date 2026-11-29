import assert from "node:assert/strict";
import test from "node:test";

import { columnHeat, heatScale } from "../app/data/heat.ts";
import { buildMainBoard, metricTable } from "../app/data/main-board.ts";

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const row = (id, value, ranked = true) => ({ id, value, ranked });
const read = (item) => item.value;

test("heat runs from the weakest to the strongest ranked value, whichever way the column runs", () => {
  const rows = [row("a", 10), row("b", 20), row("c", 40)];
  const up = columnHeat(rows, read, true);
  assert.deepEqual([...up.keys()], ["a", "b", "c"]);
  assert.ok(close(up.get("a"), 0) && close(up.get("b"), 1 / 3) && close(up.get("c"), 1));
  const down = columnHeat(rows, read, false);
  assert.ok(close(down.get("a"), 1) && close(down.get("b"), 2 / 3) && close(down.get("c"), 0));
});

test("only ranked rows set the scale; unranked rows are placed on it and clamped", () => {
  const rows = [row("a", 10), row("b", 20), row("hybrid-high", 50, false), row("hybrid-mid", 15, false)];
  const heat = columnHeat(rows, read, true);
  assert.equal(heat.get("hybrid-high"), 1);
  assert.ok(close(heat.get("hybrid-mid"), 0.5));
});

test("missing values stay unshaded, and a column with nothing to compare sits at 0", () => {
  const heat = columnHeat([row("a", 5), row("b", null), row("c", undefined), row("d", Number.NaN), row("e", 5)], read, true);
  assert.deepEqual([...heat.entries()], [["a", 0], ["e", 0]]);
  assert.equal(columnHeat([row("a", null), row("b", 3, false)], read, true).size, 0);
});

test("lower-is-better (error) columns use a log scale; it falls back to linear at or below zero", () => {
  assert.equal(heatScale(true), "linear");
  assert.equal(heatScale(false), "log");
  // the geometric midpoint is half way on a log scale
  const logged = columnHeat([row("a", 1), row("b", 10), row("c", 100)], read, false, "log");
  assert.ok(close(logged.get("a"), 1) && close(logged.get("b"), 0.5) && close(logged.get("c"), 0));
  const withZero = columnHeat([row("a", 0), row("b", 10), row("c", 20)], read, false, "log");
  assert.ok(close(withZero.get("b"), 0.5), "a zero error cannot be logged, so the column stays linear");
});

test("T2 EE error: Motus stays lightest while the four other models get clearly different shades", () => {
  const t2 = buildMainBoard().find((track) => track.id === "T2");
  const errors = (item) => item.overallSecondary;
  const heat = columnHeat(t2.rows, errors, false, heatScale(false));
  const others = t2.rows.filter((item) => item.id !== "motus").sort((a, b) => errors(a) - errors(b));
  assert.equal(heat.get("motus"), 0);
  assert.equal(heat.get(others[0].id), 1);
  for (let index = 1; index < others.length; index += 1) assert.ok(heat.get(others[index].id) < heat.get(others[index - 1].id));
  const spread = (shades) => Math.max(...shades) - Math.min(...shades);
  const logSpread = spread(others.map((item) => heat.get(item.id)));
  const linear = columnHeat(t2.rows, errors, false);
  assert.ok(logSpread > 2 * spread(others.map((item) => linear.get(item.id))), "the log scale separates the non-Motus models");
});

test("every lower-is-better metric column of T2 holds positive errors, so the log scale applies", () => {
  const table = metricTable("T2");
  const errorColumns = table.columns.filter((column) => column.direction === "↓");
  assert.deepEqual(errorColumns.map((column) => column.id), ["mmse", "jedi", "eePos", "eeRot"]);
  for (const column of errorColumns) {
    const values = table.rows.map((item) => item.values[column.id]).filter((value) => typeof value === "number");
    assert.ok(values.length && values.every((value) => value > 0), `${column.id} is positive`);
  }
});
