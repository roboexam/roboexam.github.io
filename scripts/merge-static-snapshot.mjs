#!/usr/bin/env node
// Merge an incremental export (export-static-site.mjs --only simulation, then build-static-media.sh)
// into the published static snapshot, without touching anything the increment does not carry.
//
//   node scripts/merge-static-snapshot.mjs --base <snapshot dir> --add <export dir> [--manifest <static-media.json>]
//
// <snapshot dir> holds static-api/ and static-media/ (public/ in a checkout, or the unpacked release
// asset). --manifest is the committed URL → file map (default app/data/generated/static-media.json).
// Data snapshots in the increment replace the base's answer to the same request; clips are added and
// must not clash with a different file already in the snapshot.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, all) => {
  if (arg.startsWith("--")) pairs.push([arg.slice(2), all[index + 1]]);
  return pairs;
}, []));
if (!args.base || !args.add) throw new Error("usage: merge-static-snapshot.mjs --base <dir> --add <dir> [--manifest <file>]");
const base = path.resolve(args.base);
const add = path.resolve(args.add);
const manifestFile = path.resolve(args.manifest ?? "app/data/generated/static-media.json");

async function files(root, relative = "") {
  const out = [];
  for (const entry of await readdir(path.join(root, relative), { withFileTypes: true }).catch(() => [])) {
    const next = path.join(relative, entry.name);
    if (entry.isDirectory()) out.push(...await files(root, next));
    else out.push(next);
  }
  return out;
}
const sha = async (file) => createHash("sha256").update(await readFile(file)).digest("hex");
const exists = (file) => stat(file).then(() => true, () => false);

let replaced = 0, added = 0, clips = 0, same = 0;
for (const relative of await files(add, "static-api")) {
  const target = path.join(base, relative);
  if (await exists(target)) replaced += 1; else added += 1;
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(add, relative), target);
}
for (const relative of await files(add, "static-media")) {
  const target = path.join(base, relative);
  if (await exists(target)) {
    if (await sha(target) !== await sha(path.join(add, relative))) throw new Error(`clip clash: ${relative} differs from the published file`);
    same += 1;
    continue;
  }
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(add, relative), target);
  clips += 1;
}

const manifest = JSON.parse(await readFile(manifestFile, "utf8"));
const increment = JSON.parse(await readFile(path.join(add, "static-media.json"), "utf8"));
if (manifest.schemaVersion !== increment.schemaVersion) throw new Error("static-media manifest versions differ");
for (const [url, file] of Object.entries(increment.media)) {
  if (manifest.media[url] && manifest.media[url] !== file) throw new Error(`manifest clash for ${url}: ${manifest.media[url]} / ${file}`);
  if (!await exists(path.join(base, file))) throw new Error(`manifest points at a missing clip: ${file}`);
  manifest.media[url] = file;
}
manifest.media = Object.fromEntries(Object.entries(manifest.media).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
console.log(`data: ${added} added, ${replaced} replaced · clips: ${clips} added, ${same} already present · manifest: ${Object.keys(manifest.media).length} clips`);
