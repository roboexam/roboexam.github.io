/**
 * Reader-facing names for the real-robot datasets and their camera views, derived from the catalog
 * fields the exporter already provides (directory name, robot type, instruction). Nothing here is a
 * result value; the dataset ID, raw name and full instruction stay available in Details.
 *
 * Naming follows the 2026-12-02 website handoff: the collection codes T1/T2/T3 are task names here
 * (they are not the paper's evaluation tracks), the platform is AgileX or Tienyi without the source
 * directory suffix, and `success` / `lerobot_RoboMIND` stay out of the default title.
 */

type DatasetFields = { kind: string; name: string; robotType: string };

export type RealDatasetLabel = {
  /** Collection task code from the directory, e.g. T1. */
  code: string;
  /** Reader-facing task name, e.g. Button Sequence. */
  task: string;
  /** Scene number from the directory, e.g. ID1. */
  scene: string;
  /** Platform without the directory suffix, e.g. AgileX. */
  platform: string;
  /** First line of the dataset list: task and scene. */
  sidebar: string;
};

const TASKS: Record<string, { name: string; short?: string }> = {
  T1: { name: "Button Sequence" },
  // the towel datasets record one fixed instruction id; the handoff gives its reading form
  T2: { name: "Towel Folding", short: "Fold up, then right." },
  T3: { name: "Puzzle Insertion" },
};

const PLATFORMS: [RegExp, string][] = [
  [/^agilex/i, "AgileX"],
  [/^tienyi/i, "Tienyi"],
];

/** The puzzle pieces named in the insertion instructions. */
const PIECES = ["carrot", "eggplant", "broccoli", "corn", "cucumber"];

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** Task, scene and platform of a real-robot dataset, or null for anything the naming does not cover. */
export function realDatasetLabel(dataset: DatasetFields): RealDatasetLabel | null {
  if (dataset.kind !== "robot") return null;
  const match = /_(T\d)_(ID\d+)(?:_|\b)/.exec(dataset.name);
  const task = match ? TASKS[match[1]] : undefined;
  const platform = PLATFORMS.find(([pattern]) => pattern.test(dataset.robotType))?.[1];
  if (!match || !task || !platform) return null;
  return { code: match[1], task: task.name, scene: match[2], platform, sidebar: `${task.name} · ${match[2]}` };
}

/** A short reading form of an episode instruction, e.g. `Red → Green → Blue → Red`; the full text goes to Details. */
export function shortInstruction(code: string | null | undefined, instruction: string): string {
  const text = instruction.trim();
  if (code === "T1") {
    const order = /order:\s*(.+?)\.?\s*$/i.exec(text)?.[1];
    const colors = order?.split("→").map(part => part.trim()).filter(Boolean) ?? [];
    if (colors.length > 1) return colors.map(capital).join(" → ");
  }
  if (code === "T2" && TASKS.T2.short) return TASKS.T2.short;
  if (code === "T3") {
    const pieces = [...text.toLowerCase().matchAll(new RegExp(PIECES.join("|"), "g"))].map(found => found[0]);
    if (pieces.length > 1) return pieces.map(capital).join(" → ");
  }
  return text;
}

/** One name per camera view across real and simulation data: Head, Left wrist, Right wrist. */
export function cameraLabel(view: { camera: string; label: string }): string {
  const key = `${view.camera} ${view.label}`.toLowerCase();
  if (/left/.test(key)) return "Left wrist";
  if (/right/.test(key)) return "Right wrist";
  if (/head|cam_high|front|camera_0\b/.test(key)) return "Head";
  return view.label;
}

/** `Episode 000 · 41.1 s` from an exported episode name such as `episode_000000`. */
export function episodeLabel(episode: { name: string; index: number; durationSeconds: number }): string {
  const number = /(\d+)\s*$/.exec(episode.name)?.[1];
  const id = String(number === undefined ? episode.index : Number(number)).padStart(3, "0");
  return `Episode ${id} · ${episode.durationSeconds.toFixed(1)} s`;
}
