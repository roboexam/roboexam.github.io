import assert from "node:assert/strict";
import test from "node:test";

import { CONDITIONS } from "../app/data/overview.ts";
import { paperResults } from "../app/data/paper-results.ts";
import { scenarioTags } from "../app/data/scenario-plan.ts";
import {
  CONDITION_CONSTRUCTION, CONDITION_IDS, CONDITION_SHORT, CONDITIONAL_TAG_NOTES, DATA_FACTS, DESIGN_SOURCES,
  NEW_TASK_RATIONALE, noteHeading, PROVENANCE, SCORING, taskDesignFor,
} from "../app/data/task-design.ts";

const tasks = paperResults.tasks;
const designs = tasks.map((task) => [task, taskDesignFor(task.id)]);
const newTasks = tasks.filter((task) => task.origin === "new").map((task) => task.id);

// tables/behavioral_task_variants.tex lists 11 physical variants; Supp. A.2 adds two task-program variants
const B_OOD_TASKS = [
  "pour_liquid_into_cup", "stack_bowls", "push_T", "insert_key", "build_tower", "place_between_references",
  "match_and_pick_from_conveyor", "mirror_pair_layout", "clear_keyboard_then_close_laptop", "hold_water_mug",
  "hold_button_until_cue", "set_button_colors", "pack_mixed_objects_into_box_v1",
];

test("every manuscript task has a design, found case-insensitively; other ids have none", () => {
  assert.equal(tasks.length, 24);
  for (const [task, design] of designs) {
    assert.ok(design, task.id);
    assert.equal(design.id, task.id);
    assert.equal(design.origin, task.origin);
    assert.equal(design.requirement, task.requirement);
    assert.deepEqual(taskDesignFor(task.id.toUpperCase()), design);
  }
  assert.equal(taskDesignFor("not_a_roboexam_task"), null);
  assert.equal(taskDesignFor(""), null);
});

test("provenance counts match the manuscript text, and only the seven added tasks carry a rationale", () => {
  assert.equal(tasks.filter((task) => task.origin === "RoboDojo").length, 17);
  assert.equal(newTasks.length, 7);
  assert.match(PROVENANCE.RoboDojo.text, /One of 17 tasks/);
  assert.match(PROVENANCE.new.text, /One of seven added tasks/);
  assert.deepEqual(Object.keys(NEW_TASK_RATIONALE).sort(), [...newTasks].sort());
  for (const [task, design] of designs) {
    assert.deepEqual(design.provenance, PROVENANCE[task.origin]);
    assert.equal(design.rationale, NEW_TASK_RATIONALE[task.id] ?? null, task.id);
  }
});

test("tags are the manuscript's assignments, with conditional tags marked and explained", () => {
  for (const [task, design] of designs) {
    assert.deepEqual(design.tags.map((tag) => tag.id), [...task.tags, ...task.conditionalTags], task.id);
    for (const tag of design.tags) {
      assert.equal(tag.label, scenarioTags[tag.id].label);
      assert.equal(tag.rule, scenarioTags[tag.id].rule);
      if (task.conditionalTags.includes(tag.id)) assert.ok(tag.conditional, `${task.id} ${tag.id} explains its condition`);
      else assert.equal(tag.conditional, null, `${task.id} ${tag.id}`);
    }
  }
  // a note never names a task or tag the manuscript does not mark conditional
  for (const [taskId, notes] of Object.entries(CONDITIONAL_TAG_NOTES)) {
    const task = tasks.find((item) => item.id === taskId);
    assert.ok(task, taskId);
    for (const tag of Object.keys(notes)) assert.ok(task.conditionalTags.includes(tag), `${taskId} ${tag}`);
  }
  for (const task of tasks.filter((item) => item.conditionalTags.length)) {
    for (const tag of task.conditionalTags) assert.ok(CONDITIONAL_TAG_NOTES[task.id]?.[tag], `${task.id} ${tag} has a manuscript note`);
  }
});

test("the five conditions repeat the Overview's labels and rules in catalog order", () => {
  const paperId = { id: "ID", visual: "V", semantic: "S", behavioral: "B", failure: "REC" };
  assert.deepEqual(CONDITION_IDS, ["id", "visual", "semantic", "behavioral", "failure"]);
  assert.deepEqual(Object.keys(CONDITION_CONSTRUCTION), CONDITION_IDS);
  assert.deepEqual(Object.values(CONDITION_SHORT), ["ID", "V-OOD", "S-OOD", "B-OOD", "REC"]);
  for (const [task, design] of designs) {
    assert.deepEqual(design.conditions.map((condition) => condition.id), CONDITION_IDS, task.id);
    for (const condition of design.conditions) {
      const summary = CONDITIONS.find((item) => item.id === paperId[condition.id]);
      assert.equal(condition.label, summary.label);
      assert.equal(condition.rule, summary.rule);
      assert.equal(condition.short, CONDITION_SHORT[condition.id]);
      const construction = CONDITION_CONSTRUCTION[condition.id];
      assert.equal(condition.question, construction.question);
      assert.equal(condition.construction, construction.construction);
      assert.equal(condition.acceptance, construction.acceptance);
      for (const text of [condition.question, condition.construction, condition.acceptance]) assert.ok(text.trim().length > 0);
    }
  }
});

test("B-OOD notes cover exactly the tasks of the manuscript's variant tables", () => {
  const withNote = designs.filter(([, design]) => design.conditions.find((condition) => condition.id === "behavioral").specific.length).map(([task]) => task.id);
  assert.deepEqual(withNote.sort(), [...B_OOD_TASKS].sort());
  let schedules = 0;
  for (const [task, design] of designs) {
    const notes = design.conditions.find((condition) => condition.id === "behavioral").specific;
    assert.ok(notes.length <= 1, task.id);
    for (const note of notes) {
      assert.notEqual(note.label, "Example");
      assert.ok(note.text.trim().length > 0);
      // the mass–friction schedules are five pairs each, as in the table
      if (/^Five \(mass, friction\) pairs/.test(note.text)) {
        assert.equal(note.text.match(/\(\d\.\d\d, \d\.\d\d\)/g)?.length, 5, task.id);
        assert.match(note.note ?? "", /multipliers relative to the task's baseline/);
        schedules += 1;
      }
    }
  }
  assert.equal(schedules, 6, "six tasks change mass and friction");
});

test("condition examples appear only where the condition table names the task", () => {
  const examples = designs.flatMap(([task, design]) => design.conditions.flatMap((condition) =>
    condition.specific.filter((note) => note.label === "Example").map(() => `${task.id}:${condition.id}`)));
  assert.deepEqual(examples.sort(), ["classify_objects_by_language:failure", "set_button_colors:id", "set_button_colors:semantic"]);
});

test("note headings distinguish an example from the factor B-OOD changes", () => {
  assert.equal(noteHeading({ label: "Example", text: "x" }), "Example from this task");
  assert.equal(noteHeading({ label: "Bottle mass and friction", text: "x" }), "Changed in this task: bottle mass and friction");
  const design = taskDesignFor("pour_liquid_into_cup");
  const [note] = design.conditions.find((condition) => condition.id === "behavioral").specific;
  assert.equal(noteHeading(note), "Changed in this task: bottle mass and friction");
});

test("a task design carries text only, never a result value", () => {
  const leaves = (value, at) => {
    if (value === null || typeof value === "string") return;
    assert.equal(typeof value, "object", `${at} is ${typeof value}`);
    for (const [key, child] of Object.entries(value)) leaves(child, `${at}.${key}`);
  };
  for (const [task, design] of designs) leaves(design, task.id);
  for (const value of [DATA_FACTS, SCORING, DESIGN_SOURCES]) leaves(value, "shared");
  for (const [task, design] of designs) assert.doesNotMatch(JSON.stringify(design), /\d%|success rate of|TSR\b/i, task.id);
});
