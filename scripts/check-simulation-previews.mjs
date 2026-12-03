#!/usr/bin/env node
// Check the static snapshot's simulation previews, the way the public Datasets page reads them:
// every task × group answers, carries at least --min episodes (Training included), and every camera
// view of every preview episode maps to a clip that exists.
//
//   node --experimental-strip-types scripts/check-simulation-previews.mjs [--root public] [--min 1]
//     [--manifest app/data/generated/static-media.json]
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { canonicalRequest, staticKey } from "../app/static-site.ts";

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, all) => {
  if (arg.startsWith("--")) pairs.push([arg.slice(2), all[index + 1]]);
  return pairs;
}, []));
const root = path.resolve(args.root ?? "public");
const min = Number(args.min ?? 1);
const manifest = JSON.parse(await readFile(path.resolve(args.manifest ?? "app/data/generated/static-media.json"), "utf8")).media;
const read = async (url) => {
  const endpoint = canonicalRequest(url).split(/[/?]/)[2];
  return JSON.parse(await readFile(path.join(root, "static-api", endpoint, `${staticKey(url)}.json`), "utf8"));
};

const catalog = await read("/api/simulation-datasets");
const problems = [];
const counts = {};
let previews = 0, views = 0;
for (const task of catalog.simulationTasks) {
  for (const split of task.splits) {
    const label = `${task.id} · ${split.id}`;
    const entries = await read(`/api/simulation-datasets?dataset=${encodeURIComponent(split.datasetId)}&task=${encodeURIComponent(task.id)}`).catch(() => null);
    if (!entries) { problems.push(`${label}: no snapshot`); continue; }
    if (entries.dataset.id !== split.datasetId) problems.push(`${label}: dataset mismatch`);
    counts[split.id] = (counts[split.id] ?? 0) + (entries.episodes.length >= min ? 1 : 0);
    if (entries.episodes.length < min) problems.push(`${label}: ${entries.episodes.length} preview(s), want ${min}`);
    for (const row of entries.episodes) {
      const episode = await read(`/api/simulation-datasets?episode=${encodeURIComponent(row.id)}`).catch(() => null);
      if (!episode) { problems.push(`${label}: episode ${row.name} has no snapshot`); continue; }
      if (episode.datasetId !== split.datasetId || episode.id !== row.id) problems.push(`${label}: episode ${row.name} identity mismatch`);
      if (!episode.instruction) problems.push(`${label}: episode ${row.name} has no instruction`);
      if (episode.media.length !== 3) problems.push(`${label}: episode ${row.name} has ${episode.media.length} views`);
      previews += 1;
      for (const view of episode.media) {
        const file = manifest[canonicalRequest(view.renditionUrl ?? view.url)] ?? manifest[canonicalRequest(view.url)];
        if (!file) { problems.push(`${label}: ${row.name} ${view.label} has no clip`); continue; }
        const size = await stat(path.join(root, file)).then((info) => info.size, () => 0);
        if (!size) problems.push(`${label}: ${row.name} ${view.label} clip missing or empty (${file})`);
        else views += 1;
      }
    }
  }
}
console.log(`${catalog.simulationTasks.length} tasks · groups with ≥${min} preview:`, counts, `· ${previews} preview episodes · ${views} playable views`);
if (problems.length) {
  console.error(`${problems.length} problem(s):\n  ${problems.slice(0, 40).join("\n  ")}${problems.length > 40 ? "\n  …" : ""}`);
  process.exitCode = 1;
}
