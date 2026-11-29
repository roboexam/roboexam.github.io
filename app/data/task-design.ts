// Task design notes for the Datasets task panel: what each simulation task tests and how its five
// evaluation conditions are built. No result values live here; the panel deliberately shows none.
//
// Provenance, capability tags, conditional tags and the one-line requirement come from the generated
// manuscript bundle (paper-results.ts ← tables/task_capability_mapping.tex). Tag rules come from the
// shared scenario plan, and the five condition summaries from overview.ts (Sec. 3.1), so the panel
// repeats what the Overview and the Leaderboards already say. Everything else below is transcribed
// from the RoboExam manuscript (Overleaf clone overleaf_6ae6d352 at fce3c03); each block names its file
// and section. Transcriptions keep the manuscript's wording, lightly shortened; do not add claims here
// that the manuscript does not make.
import { CONDITIONS } from "./overview.ts";
import { paperResults, type PaperSetting } from "./paper-results.ts";
import { scenarioTags, type ScenarioTag } from "./scenario-plan.ts";

/** The five evaluation groups of a simulation task, keyed as the dataset catalog keys its splits. */
export type ConditionId = "id" | "visual" | "semantic" | "behavioral" | "failure";
export const CONDITION_IDS: ConditionId[] = ["id", "visual", "semantic", "behavioral", "failure"];
const PAPER_CONDITION: Record<ConditionId, PaperSetting> = { id: "ID", visual: "V", semantic: "S", behavioral: "B", failure: "REC" };
export const CONDITION_SHORT: Record<ConditionId, string> = { id: "ID", visual: "V-OOD", semantic: "S-OOD", behavioral: "B-OOD", failure: "REC" };

// sec/3_benchmark.tex, Sec. 3.1 "24 tabletop tasks"
export const PROVENANCE: Record<"RoboDojo" | "new", { label: string; text: string }> = {
  RoboDojo: {
    label: "Adapted from RoboDojo",
    text: "One of 17 tasks adapted from RoboDojo, which span memory-guided selection, precision insertion, deformable-object manipulation and multi-object assembly.",
  },
  new: {
    label: "Newly designed for RoboExam",
    text: "One of seven added tasks that extend coverage to relational goals, state-dependent action selection, sustained control and external-event response.",
  },
};

// sec/appendix/construction.tex, Supp. A.1 "Task Coverage and Tag Assignment" (the three paragraphs on the seven added tasks)
const SELECTION = "Target selection and spatial grounding";
const TRANSFORM = "Goal transformation, state setting and prerequisites";
const SUSTAINED = "Sustained control and event response";
export const NEW_TASK_RATIONALE: Record<string, { theme: string; text: string }> = {
  find_category_outlier: { theme: SELECTION, text: "Derives its target from scene relationships: it identifies a single object relative to the other objects." },
  place_between_references: { theme: SELECTION, text: "Derives its target from scene relationships: it infers an unmarked destination from two reference positions." },
  mirror_pair_layout: { theme: TRANSFORM, text: "Transforms positions and orientations." },
  set_button_colors: { theme: TRANSFORM, text: "Selects actions from the observed and requested states." },
  clear_keyboard_then_close_laptop: { theme: TRANSFORM, text: "Requires completing a prerequisite before beginning a different type of manipulation." },
  hold_water_mug: { theme: SUSTAINED, text: "Maintains height and orientation while retaining liquid over a continuous interval. With Hold Button Until Cue, it tests sustained constraints and responses to external events." },
  hold_button_until_cue: { theme: SUSTAINED, text: "Maintains mallet contact, then releases within a fixed window after a randomly timed visual cue. With Hold Water Mug, it tests sustained constraints and responses to external events." },
};

// tables/task_capability_mapping.tex caption (†, ‡) and sec/appendix/construction.tex, Supp. A.1 "Assignment criteria and overlaps"
export const CONDITIONAL_TAG_NOTES: Record<string, Partial<Record<ScenarioTag, string>>> = {
  solve_equation: { M: "Applies only to the three-equation extension; single-equation cases are excluded from M-specific aggregation." },
  set_button_colors: { M: "Applies only when both buttons require a change; single-button changes are excluded from M-specific aggregation." },
};

// tables/case_axis_design.tex, Supp. Table "Construction of the five simulation evaluation conditions"
export const CONDITION_CONSTRUCTION: Record<ConditionId, { question: string; construction: string; acceptance: string }> = {
  id: {
    question: "New-instance execution",
    construction: "Five new initializations per task within the training asset, task-program and parameter support. The task definition and success rule are preserved; source episodes are disjoint from training.",
    acceptance: "Separation from the clean training episodes and membership in the actual training support are verified, rather than assuming that a new seed establishes both.",
  },
  visual: {
    question: "Visual robustness",
    construction: "A registered visual change from five perturbation types: surface or background appearance, lighting, a higher camera view, a lower camera view, and irrelevant distractors. Goal bindings, task physics and success criteria are preserved.",
    acceptance: "The rendered change and task feasibility are verified; distractors stay outside the required work and viewing areas.",
  },
  semantic: {
    question: "Language robustness",
    construction: "Equivalent instruction variants: paraphrases, reordered clauses or verified alternative references. Entities, goals, quantities, required action order, thresholds and completion constraints are preserved.",
    acceptance: "Reference equivalence, ambiguity and overlap with training language augmentation are checked.",
  },
  behavioral: {
    question: "Behavioral generalization",
    construction: "A change to task structure, temporal requirements or physical interaction conditions. Program variants exclude the held-out combination from training and ID; physical variants keep the task goal while changing registered factors.",
    acceptance: "Each specified change is verified using task events or simulator readbacks.",
  },
  failure: {
    question: "Continuation after error",
    construction: "A real, recoverable error prefix is replayed from the source initialization, then control passes to the evaluated system at a fixed boundary. Physical state, completed work and task history are retained.",
    acceptance: "The preceding mistake and the remaining feasibility are verified. A normal pause is not an error, and an irreversible rule violation is not made recoverable by clearing its failure flag.",
  },
};

export type TaskConditionNote = { label: string; text: string; note?: string };
/** How a task-specific note is introduced: an example from the condition table, or the factor B-OOD changes. */
export const noteHeading = (note: TaskConditionNote) =>
  note.label === "Example" ? "Example from this task" : `Changed in this task: ${note.label.charAt(0).toLowerCase()}${note.label.slice(1)}`;

// tables/behavioral_task_variants.tex, Supp. Table "Task-specific B-OOD constructions" (five variants, B1–B5 order)
const MASS_FRICTION_NOTE = "Pairs are (mass, friction) multipliers relative to the task's baseline; friction scales both static and dynamic friction.";
const massFriction = (pairs: string, rest: string) => `Five (mass, friction) pairs: ${pairs}; ${rest}`;
const SCHEDULE = "(1.25, 1.00), (1.00, 1.30), (1.25, 1.30), (0.75, 0.70), (1.25, 0.70)";
const physical = (label: string, text: string, note?: string): TaskConditionNote => ({ label, text, ...(note ? { note } : {}) });
const BEHAVIORAL_VARIANTS: Record<string, TaskConditionNote> = {
  pour_liquid_into_cup: physical("Bottle mass and friction", massFriction(SCHEDULE, "baseline bottle mass 0.15 kg."), MASS_FRICTION_NOTE),
  stack_bowls: physical("Mass and friction of all three bowls", massFriction(SCHEDULE, "baseline mass 0.22 kg per bowl."), MASS_FRICTION_NOTE),
  push_T: physical("Mass and friction of the T-shaped object", massFriction(SCHEDULE, "baseline mass 0.35 kg."), MASS_FRICTION_NOTE),
  insert_key: physical("Key mass and friction", massFriction("(1.25, 1.00), (1.00, 1.30), (1.25, 1.30), (1.25, 0.70), (0.75, 1.30)", "baseline mass 0.20 kg."), MASS_FRICTION_NOTE),
  build_tower: physical("Mass and friction of the two horizontal boards", massFriction(SCHEDULE, "baseline mass 0.20 kg each."), MASS_FRICTION_NOTE),
  place_between_references: physical("Mass and friction of the target and reference objects", massFriction(SCHEDULE, "applied to the speaker, bowl and figurine."), MASS_FRICTION_NOTE),
  match_and_pick_from_conveyor: physical("Conveyor belt speed", "0.8, 0.9, 1.1, 1.2 and 1.3 times the 0.10 m/s baseline, giving 0.08, 0.09, 0.11, 0.12 and 0.13 m/s."),
  mirror_pair_layout: physical("Number and composition of movable objects", "Four objects (two blocks and two short boards); one block; one short board; three objects with an added block; three with an added short board. Repeated types are paired by order along the reference board."),
  clear_keyboard_then_close_laptop: physical("Planar size of the destination mat", "XY scale pairs (0.70, 0.70), (0.85, 0.85), (1.10, 1.10), (1.00, 1.25), (1.00, 1.50). Mat pose, Z scale and physical parameters remain fixed."),
  hold_water_mug: physical("Vessel geometry and fluid initialization", "Mug assets 00001, 00002 and 00011; then dense (6,914 particles, 2.8 mm spacing) and sparse (4,673 particles, 3.2 mm) fills in mug 00000. Per-particle mass is adjusted to retain 0.1485 kg of liquid in total."),
  hold_button_until_cue: physical("Release deadline or mallet contact properties", "Release windows of 0.5 and 1.5 s; tool static and dynamic friction both 0.5; tool mass 0.5× and 1.5× the 0.02 kg baseline. Unchanged deadlines remain 1.0 s."),
  // sec/appendix/construction.tex, Supp. A.2 "Condition applicability": task-program changes
  // (with tables/case_axis_design.tex: program variants exclude the held-out combination from training and ID)
  set_button_colors: { label: "Button-color state transitions", text: "Task-program variants: joint button-color transitions held out from training and ID." },
  pack_mixed_objects_into_box_v1: { label: "Object-packing order", text: "Task-program variants: object-packing orders held out from training and ID." },
};

// tables/case_axis_design.tex, "Example and acceptance requirement" column (the examples name these two tasks)
const CONDITION_EXAMPLES: Record<string, Partial<Record<ConditionId, TaskConditionNote>>> = {
  set_button_colors: {
    id: { label: "Example", text: "Uses transitions seen in training, with new initialization records." },
    semantic: { label: "Example", text: "Describes the right-button target before the left-button target, without changing either color or imposing an execution order." },
  },
  classify_objects_by_language: {
    failure: { label: "Example", text: "An object placed in the wrong category's bin must be retrieved and correctly sorted." },
  },
};

// sec/3_benchmark.tex, Sec. 3.1 "2,400 training demonstrations" and Supp. A.3 "Observation and action representations"
export const DATA_FACTS = {
  robot: "Dual-arm ARX X5 in Isaac Sim",
  actions: "Joint-space actions and 20D absolute end-effector actions (per arm: 3D target position, 6D rotation, gripper)",
  training: "clean demonstrations; each pairs the task instruction with three synchronized camera views and robot actions.",
};

// sec/3_benchmark.tex, Sec. 3.2 "Evaluation Protocols and Metrics" (task success rate and Subtask)
export const SCORING = [
  { label: "Success", text: "Binary per episode. The simulation checker enforces the task's terminal-state, order and sustained-state constraints." },
  { label: "Subtask", text: "Partial progress along the task's predefined subtasks and scoring rules, normalized to [0, 1]." },
];

export const DESIGN_SOURCES = "RoboExam paper: Sec. 3.1–3.2; Table “Task provenance and capability assignments”; Supp. A.1–A.3 with the tables on condition construction and task-specific B-OOD variants.";

export type TaskDesign = {
  id: string;
  origin: "RoboDojo" | "new";
  provenance: { label: string; text: string };
  requirement: string;
  rationale: { theme: string; text: string } | null;
  tags: { id: ScenarioTag; label: string; rule: string; conditional: string | null }[];
  conditions: {
    id: ConditionId; short: string; label: string; rule: string;
    question: string; construction: string; acceptance: string;
    specific: TaskConditionNote[];
  }[];
};

/** The design of one simulation task as the manuscript describes it, or null for a task outside the 24. */
export function taskDesignFor(taskId: string): TaskDesign | null {
  const key = taskId.toLowerCase();
  const task = paperResults.tasks.find((item) => item.id.toLowerCase() === key);
  if (!task) return null;
  const notes = CONDITIONAL_TAG_NOTES[task.id] ?? {};
  const tags = [...task.tags, ...task.conditionalTags].map((id) => {
    const tag = id as ScenarioTag;
    return { id: tag, label: scenarioTags[tag].label, rule: scenarioTags[tag].rule, conditional: task.conditionalTags.includes(id) ? notes[tag] ?? "Conditional assignment." : null };
  });
  return {
    id: task.id,
    origin: task.origin,
    provenance: PROVENANCE[task.origin],
    requirement: task.requirement,
    rationale: NEW_TASK_RATIONALE[task.id] ?? null,
    tags,
    conditions: CONDITION_IDS.map((id) => {
      const summary = CONDITIONS.find((item) => item.id === PAPER_CONDITION[id])!;
      const specific = [id === "behavioral" ? BEHAVIORAL_VARIANTS[task.id] : undefined, CONDITION_EXAMPLES[task.id]?.[id]]
        .filter((note): note is TaskConditionNote => !!note);
      return { id, short: CONDITION_SHORT[id], label: summary.label, rule: summary.rule, ...CONDITION_CONSTRUCTION[id], specific };
    }),
  };
}
