import assert from "node:assert/strict";
import test from "node:test";

import { cameraLabel, episodeLabel, realDatasetLabel, shortInstruction } from "../app/data/real-dataset-labels.ts";

// Fixture: the 22 real-robot directory names and robot types of the published catalog (2,938 episodes).
const AGILEX = "agilex_cobotmagic2_dualArm-gripper-3cameras_35";
const T17 = "tienyi_prod2.5_dualArm-gripper-3cameras_17";
const T40 = "tienyi_prod2.5_dualArm-gripper-3cameras_40";
const FIXTURE_DATASETS = [
  ...["T1_ID1", "T1_ID2", "T1_ID3", "T1_ID4", "T1_ID5", "T2_ID1", "T2_ID2", "T3_ID1", "T3_ID2", "T3_ID3", "T3_ID4_chongcai_", "T3_ID5"]
    .map((suffix) => [AGILEX, `${AGILEX}_${suffix}`]),
  ...["T3_ID2_", "T3_ID3", "T3_ID4", "T3_ID5"].map((suffix) => [T17, `tienyi_prod2_5_dualarm_gripper_3cameras_17_${suffix}`]),
  [T17, "tienyi_prod2-5_dualarm_gripper_3cameras_17_T3_ID1_"],
  ...["T1_ID1", "T1_ID2_chongcai", "T1_ID3_chongcai", "T1_ID4", "T1_ID5"].map((suffix) => [T40, `tienyi_prod2_5_dualarm_gripper_3cameras_40_${suffix}`]),
].map(([robotType, directory]) => ({ kind: "robot", robotType, name: `${robotType} · ${directory} · success · lerobot_RoboMIND` }));

test("all 22 real-robot datasets get a task, scene and platform, with no directory noise", () => {
  assert.equal(FIXTURE_DATASETS.length, 22);
  const labels = FIXTURE_DATASETS.map(realDatasetLabel);
  assert.ok(labels.every(Boolean));
  for (const label of labels) {
    assert.match(label.sidebar, /^(Button Sequence|Towel Folding|Puzzle Insertion) · ID[1-5]$/);
    assert.match(label.platform, /^(AgileX|Tienyi)$/);
    assert.doesNotMatch(JSON.stringify(label), /success|lerobot|RoboMIND|#|_35|_17|_40|chongcai/);
  }
  assert.deepEqual(labels[0], { code: "T1", task: "Button Sequence", scene: "ID1", platform: "AgileX", sidebar: "Button Sequence · ID1" });
  assert.equal(labels.filter((label) => label.platform === "Tienyi").length, 10);
  assert.equal(labels.filter((label) => label.task === "Towel Folding").length, 2);
});

test("ego recordings and unrecognised directories keep their own names", () => {
  assert.equal(realDatasetLabel({ kind: "ego", robotType: "", name: "ego · something" }), null);
  assert.equal(realDatasetLabel({ kind: "robot", robotType: "unknown_arm", name: "unknown_arm · x_T1_ID1" }), null);
  assert.equal(realDatasetLabel({ kind: "robot", robotType: AGILEX, name: `${AGILEX} · no task code` }), null);
});

test("short instructions follow the handoff examples and fall back to the full text", () => {
  assert.equal(shortInstruction("T1", "Press the buttons in the order: red → green → blue → red."), "Red → Green → Blue → Red");
  assert.equal(shortInstruction("T1", "Press the buttons in the order: green → blue → red → green"), "Green → Blue → Red → Green");
  assert.equal(shortInstruction("T2", "fold_towel_in_half_twice"), "Fold up, then right.");
  assert.equal(shortInstruction("T3", "Place the carrot, then the eggplant, then the broccoli into their matching slots"), "Carrot → Eggplant → Broccoli");
  // recorded typos in the source instructions still read cleanly
  assert.equal(shortInstruction("T3", "Place the broccoli , then the cucumber, then the eggplantinto their matching slots"), "Broccoli → Cucumber → Eggplant");
  assert.equal(shortInstruction("T3", "Place the cucumber , then the carrot, then the corn their matching slots"), "Cucumber → Carrot → Corn");
  assert.equal(shortInstruction("T1", "Something else entirely"), "Something else entirely");
  assert.equal(shortInstruction(null, "Stack the bowls"), "Stack the bowls");
});

test("camera views and episodes read as Head / Left wrist / Right wrist and Episode 000 · 41.1 s", () => {
  assert.equal(cameraLabel({ camera: "camera_observations.color_images.camera_head", label: "camera_head" }), "Head");
  assert.equal(cameraLabel({ camera: "camera_observations.color_images.camera_wrist_left", label: "camera_wrist_left" }), "Left wrist");
  assert.equal(cameraLabel({ camera: "camera_observations.color_images.camera_wrist_right", label: "camera_wrist_right" }), "Right wrist");
  assert.equal(cameraLabel({ camera: "observation.images.cam_high", label: "Front / high" }), "Head");
  assert.equal(cameraLabel({ camera: "observation.images.cam_left_wrist", label: "Left wrist" }), "Left wrist");
  assert.equal(episodeLabel({ name: "episode_000000", index: 0, durationSeconds: 41.1 }), "Episode 000 · 41.1 s");
  assert.equal(episodeLabel({ name: "episode_000900", index: 0, durationSeconds: 37.366666 }), "Episode 900 · 37.4 s");
});
