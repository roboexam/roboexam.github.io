import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const TEST_SESSION_SECRET = "rendered-html-test-secret";

function sessionCookie() {
  process.env.AUTH_SESSION_SECRET = TEST_SESSION_SECRET;
  const expires = Math.floor(Date.now() / 1000) + 60;
  const payload = `test-user.${expires}`;
  const signature = createHmac("sha256", TEST_SESSION_SECRET).update(payload).digest("hex");
  return `unibench_session=${payload}.${signature}`;
}

async function render(pathname, {
  authenticated = false,
  accept = "text/html",
  headers = {},
  method = "GET",
} = {}) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, {
      method,
      headers: { accept, ...(authenticated ? { cookie: sessionCookie() } : {}), ...headers },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("redirects the obsolete login page to the homepage", async () => {
  const response = await render("/login");
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location"), "http://localhost").pathname, "/");
});

test("renders the dashboard introduction without login", async () => {
  const response = await render("/");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /RoboExam/);
  assert.match(html, /CVPR 2027 Workshop/);
  // the hero follows the manuscript's title, in English only
  assert.match(html, /A shared-task benchmark for robotic components and systems/);
  assert.doesNotMatch(html, /The final exam for Physical AI|Physical AI Benchmark/);
  assert.match(html, /You just can&#x27;t differentiate between<\/span> <span[^>]*>a robot and the very best of humans\./);
  assert.doesNotMatch(html, /你已无法分辨，何者是机器人，何者是人类中的至善者。/);
  assert.match(html, /Isaac Asimov, <cite>I, Robot<\/cite> \(1950\)/);
  // the Why section asks the manuscript's question and answers its three clauses
  assert.match(html, /Where does each system excel\?/);
  assert.match(html, /One shared exam/);
  assert.doesNotMatch(html, /阿西莫夫|我，机器人/);
  // the Correlation page was removed from the public dashboard
  assert.doesNotMatch(html, />Correlation</);
  // the Overview follows the demo video: components → question → benchmark → hybrid agent → findings → real robots → explore
  const order = ["Three components are shaping robotic agents.", "Where does each system excel", "24 tasks, five conditions, four tracks.", "Does seeing the future help a robot act?", "What the shared tasks show.", "id=\"home-demos-title\"", "Every result in the paper, on the leaderboard."].map((label) => html.indexOf(label));
  assert.ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])), `section order ${order}`);
  // track names follow the manuscript (abstract, Sec. 3.2)
  for (const title of ["VLM agents", "ACWMs", "Robot policies", "Real-robot deployment"]) assert.match(html, new RegExp(title));
  assert.doesNotMatch(html, /Embodied Agency|Physical Foresight|Simulation Deployment|Real-World Deployment/);
  assert.doesNotMatch(html, /Seven capabilities|State Grounding|Recovery &amp; Safety/);
  // the manuscript's six capability tags filter the 24-task gallery, with Order & stages lettered S
  const tagFilter = html.match(/<div class="tagFilter".*?<\/div>/)?.[0];
  assert.ok(tagFilter);
  assert.equal((tagFilter.match(/<button/g) ?? []).length, 7);
  assert.match(tagFilter, /<b>S<\/b>Order &amp; stages/);
  assert.doesNotMatch(tagFilter, /<b>[TH]<\/b>/);
  assert.equal((html.match(/class="taskTile/g) ?? []).length, 24);
  assert.match(html, /Failure recovery/);
  assert.match(html, /Similar averages, opposite strengths/);
  assert.match(html, /Visual change hurts most/);
  assert.match(html, /Seeing the true future rarely fixes a failed plan/);
  assert.match(html, /The agent misses most risks its forecasts show/);
  // Figures 2 and 4 are read one module at a time
  assert.equal((html.match(/class="figureTour/g) ?? []).length, 2);
  assert.match(html, /Leaderboards/);
  assert.doesNotMatch(html, /当前 baseline 训练与测评计划|RUN REGISTRY/);
  assert.doesNotMatch(html, /拟之而后言|识其境，推其变，成其事，应万变|Where Physical AI|纸上得来终觉浅|Lu You|Reason from observations|Perceive and reason without acting|Fire tests gold|Seneca|Toward human-level Physical AI|One robot|Build history|From profile to evidence|Read abilities first|reducing embodied intelligence to a single success rate|Capability × interface × regime|One syllabus\. Four exams|UniEmbodied-Bench|Unified Embodied Evaluation|Research preview|ICLR 2027/);
});

test("does not require an authentication cookie", async () => {
  const anonymous = await render("/");
  const authenticated = await render("/", { authenticated: true });
  assert.equal(anonymous.status, 200);
  assert.equal(authenticated.status, 200);
  assert.match(await authenticated.text(), /RoboExam/);
});

test("Track 2 current results use the normal dashboard shell and frozen v5 scores", async () => {
  const response = await render("/?track=T2");
  assert.equal(response.status, 200);
  const html = await response.text();
  const data = JSON.parse(readFileSync(new URL('../app/data/generated/acwm600-summary.json', import.meta.url), 'utf8'));
  assert.match(html, /Primary navigation/);
  assert.match(html, /data-testid="acwm600-table"/);
  assert.match(html, /data-reader="v5"/);
  assert.match(html, /trackMetricTable methodLeaderboard/);
  assert.match(html, /Protocol, coverage &amp; provenance/);
  assert.doesNotMatch(html, /Latest checkpoints\. Complete results\.|acwm600-results\.[^" ]+\.css/);
  for (const model of data.models) {
    assert.ok(html.includes(model.label), model.id);
    assert.ok(html.includes(model.groups.ALL.b.v5.position.mae.toFixed(3)), model.id);
    assert.ok(html.includes(model.groups.ALL.b.v5.rotation.mae.toFixed(3)), model.id);
  }
});

test("the retired standalone Track 2 page redirects into the existing dashboard", async () => {
  const response = await render('/track-2/results');
  assert.equal(response.status, 307);
  const target = new URL(response.headers.get('location'), 'http://localhost');
  assert.equal(target.pathname, '/');
  assert.equal(target.searchParams.get('track'), 'T2');
});

test("ACWM full-result download preserves all cases and rejects host-path queries", async () => {
  const response = await render('/api/acwm600-results', { accept: 'application/json' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), JSON.parse(readFileSync(new URL('../app/data/generated/acwm600-results.json', import.meta.url), 'utf8')));
  const invalid = await render('/api/acwm600-results?path=/mnt/private', { accept: 'application/json' });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error, 'invalid_query');
});

test("allows anonymous evidence access and rejects invalid requests", async () => {
  const sampleId = "0970d026706a3a8ed108e64410798032eeb2f4d586569e21c460d1e151f00608";
  const invalidMetric = await render(`/api/l1-phase1-evidence/items/${sampleId}?metric=../../private`, { accept: "application/json" });
  assert.equal(invalidMetric.status, 400);
  assert.equal((await invalidMetric.json()).error, "invalid_metric");

  const mismatch = await render(`/api/l1-phase1-evidence/items/${sampleId}?metric=l1b.area_hit_ratio`, { accept: "application/json" });
  assert.ok([404, 503].includes(mismatch.status));
  assert.ok(["sample_metric_mismatch", "evidence_unavailable"].includes((await mismatch.json()).error));
});

test("serves metric-specific GT and the actual Cosmos response for Figure 2", async () => {
  const sampleId = "0970d026706a3a8ed108e64410798032eeb2f4d586569e21c460d1e151f00608";
  const response = await render(`/api/l1-phase1-evidence/items/${sampleId}?metric=l1a.object_state_f1`, { accept: "application/json" });
  if (response.status === 503) {
    assert.equal((await response.json()).error, "evidence_unavailable");
    return;
  }
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /private, no-store/);
  const item = await response.json();
  assert.equal(item.canonicalSampleId, sampleId);
  assert.equal(item.membership.metricId, "l1a.object_state_f1");
  assert.equal(item.membership.nativeScore, 0.6086956521739131);
  assert.equal(item.memberships, undefined);
  assert.ok(item.membership.groundTruth.objects.find((object) => object.object_id === "bowl1").states.includes("stacked"));
  assert.ok(item.cosmos.parsedResponse.objects.every((object) => object.states.includes("stacked")));
});


test("redirects the retired standalone OOD page while keeping its media route guarded", async () => {
  const response = await render("/ood");
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location"), "http://localhost").pathname, "/");
  const invalid = await render("/api/ood-media?file=../../secret", { authenticated: true });
  assert.equal(invalid.status, 404);
});

test("publishes the raw review page and rejects unlisted media", async () => {
  const response = await render("/review");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /公盘数据质检/);
  assert.match(html, /不会改写原始文件/);
  assert.match(html, /Simulation raw/);
  assert.doesNotMatch(html, /runtime\/staging/);
  const invalidRaw = await render("/api/raw-review?path=%2Fetc%2Fpasswd");
  assert.equal(invalidRaw.status, 400);
  assert.equal((await render("/api/raw-review-media?id=unlisted")).status, 404);
  assert.equal((await render("/api/raw-review-trace?id=unlisted")).status, 400);
  assert.equal((await render("/api/raw-review-trace?id=" + "a".repeat(64))).status, 404);
  for (const file of ["../../secret", "0".repeat(64)+".mp4"]) {
    const invalid = await render("/api/review-media?file="+encodeURIComponent(file));
    assert.equal(invalid.status,404);
  }
});

test("Datasets renders the unified live dataset workspace", async () => {
  const response = await render("/datasets");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Task-aligned simulation episodes/);
  assert.match(html, /Pick a task to watch its 100 Training episodes/);
  assert.match(html, /24[\s\S]{0,30}Tasks/);
  assert.match(html, /3,000[\s\S]{0,30}Episodes/);
  assert.match(html, /24 tasks/);
  assert.match(html, /Simulation catalog summary/);
  assert.match(html, /Camera \+ action replay/);
  assert.doesNotMatch(html, /Scenario inventory|BENCHMARK COVERAGE/);
  assert.doesNotMatch(html, /Training · [\s\S]{0,40}2,400|Evaluation · [\s\S]{0,40}600|2 sets/);
  assert.doesNotMatch(html, /Simulation 原始数据/);
  assert.doesNotMatch(html, /reference episodes|admitted ·|\/mnt\//);
});

test("a task deep link opens the task-first Datasets view", async () => {
  const response = await render("/?task=mirror_pair_layout");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Task-aligned simulation episodes/);
  assert.match(html, /24 tasks/);
  assert.doesNotMatch(html, /A shared-task benchmark for robotic components and systems/);
});

test("serves compressed video renditions with ranges and immutable identity", async () => {
  const catalog = JSON.parse(readFileSync(
    new URL("../app/data/generated/video-renditions.json", import.meta.url),
    "utf8",
  ));
  const [sourceSha256, rendition] = Object.entries(catalog.items)[0];
  assert.ok(sourceSha256, "rendition catalog is empty");
  const path =
    `/api/video-renditions?source=${sourceSha256}` +
    `&profile=${catalog.profile.id}`;

  for (const invalid of [
    "/api/video-renditions",
    "/api/video-renditions?source=bad&profile=web-360p-v1",
    `/api/video-renditions?source=${"a".repeat(64)}&profile=bad`,
  ]) {
    assert.equal((await render(invalid, { accept: "video/mp4" })).status, 404);
  }

  const metadata = await render(path, { accept: "video/mp4", method: "HEAD" });
  assert.equal(metadata.status, 200);
  assert.equal(metadata.headers.get("content-length"), String(rendition.bytes));
  assert.equal(metadata.headers.get("accept-ranges"), "bytes");
  assert.equal(metadata.headers.get("etag"), `"${rendition.sha256}"`);
  assert.equal(metadata.headers.get("x-roboexam-source-sha256"), sourceSha256);

  const partial = await render(path, {
    accept: "video/mp4",
    headers: { range: "bytes=0-31" },
  });
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get("content-length"), "32");
  assert.equal((await partial.arrayBuffer()).byteLength, 32);

  const unchanged = await render(path, {
    accept: "video/mp4",
    headers: { "if-none-match": `"${rendition.sha256}"` },
  });
  assert.equal(unchanged.status, 304);
});


test("renders the UniBench-24 Track 1 board across five settings with selectable rollouts", async () => {
  const response = await render("/track-1");
  assert.equal(response.status, 200);
  const html = await response.text();
  const bundle = JSON.parse(readFileSync(new URL("../app/data/generated/t1-unibench-results.json", import.meta.url), "utf8"));
  for (const model of bundle.models) {
    assert.ok(html.includes(model.label), model.label);
    if (model.overall) assert.ok(html.includes(`<strong>${model.overall.overall.toFixed(1)}</strong>`), `${model.id} overall`);
  }
  for (const text of ["Overall", "VQA", "Subtask", "In-distribution", "Visual OOD", "Semantic OOD", "Behavioral OOD", "Failure recovery"]) assert.ok(html.includes(text), text);
  for (const label of ["Rollout model", "Rollout setting", "Rollout task", "Episode VQA", "Per-task subtask scores"]) assert.ok(html.includes(`aria-label="${label}"`), label);
  const first = bundle.episodes.find(episode => episode.modelId === bundle.models[0].id && episode.split === "ID" && episode.taskId === bundle.tasks[0].id);
  assert.ok(first, "first ID episode");
  assert.ok(html.includes(`<video src="${first.video.url}"`), first.video.id);
  assert.ok(html.includes(`data-episode-id="${first.id}"`));
  assert.doesNotMatch(html, /src="\/api\/t1-(benchmark-)?media\//);
  assert.doesNotMatch(html, /MiMo/);
  assert.doesNotMatch(html, /\/bh\/|\/mnt\//);
});

test("serves selected-episode VQA questions, first answers and exact saved scores", async () => {
  const detailBundle = JSON.parse(readFileSync(new URL("../app/data/generated/t1-benchmark-vqa.json", import.meta.url), "utf8"));
  for (const modelId of ["gpt-6-1-sol", "deepseek"]) {
    const expected = detailBundle.episodes.find(episode => episode.modelId === modelId && episode.taskId === "arrange_largest_number" && episode.layoutId === 100000);
    const response = await render(`/api/t1-benchmark-vqa/${expected.episodeId}`, { accept: "application/json" });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/json/);
    assert.deepEqual(await response.json(), expected);
  }
  const otherModelId = `${detailBundle.resultVersion}-mimo-arrange_largest_number-layout100000`;
  const invalid = await render(`/api/t1-benchmark-vqa/${otherModelId}`, { accept: "application/json" });
  assert.equal(invalid.status, 404);
  assert.equal(await invalid.text(), "");
});

test("serves both approved zero assignments without inventing model answers", async () => {
  const bundle = JSON.parse(readFileSync(new URL("../app/data/generated/t1-benchmark-vqa.json", import.meta.url), "utf8"));
  const expected = bundle.episodes.find(episode => episode.modelId === "gpt-6-1-sol" && episode.taskId === "classify_objects_by_language" && episode.layoutId === 100001);
  const response = await render(`/api/t1-benchmark-vqa/${expected.episodeId}`, { accept: "application/json" });
  assert.equal(response.status, 200);
  const actual = await response.json();
  const initial = actual.initial.filter(question => question.scoreOrigin === "policy_zero");
  const process = actual.checkpoints.filter(point => point.scoreOrigin === "policy_zero");
  assert.equal(initial.length, 1); assert.equal(process.length, 1);
  assert.equal(initial[0].score, 0); assert.equal(initial[0].observedScore, null); assert.equal(initial[0].response, null);
  assert.deepEqual(process[0].scores, { c2: 0, c3: 0 });
  assert.deepEqual(process[0].observedScores, { c2: null, c3: null }); assert.equal(process[0].response, null);
});

test("rejects an unlisted benchmark video without exposing private paths", async () => {
  const response = await render("/api/t1-benchmark-media/unlisted-video", { accept: "video/mp4" });
  assert.equal(response.status, 404);
  assert.doesNotMatch(await response.text(), /\/bh\/|\/mnt\/|\/Users\//);
});

test("serves the exact benchmark rollout through the built server with seek support", async () => {
  const bundle = JSON.parse(readFileSync(new URL("../app/data/generated/t1-benchmark-results.json", import.meta.url), "utf8"));
  const video = bundle.episodes[0].video;
  const head = await render(video.url, { accept: "video/mp4", method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-length"), String(video.bytes));
  assert.equal(head.headers.get("etag"), `"${video.sha256}"`);
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  const range = await render(video.url, { accept: "video/mp4", headers: { range: "bytes=0-31" } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get("content-range"), `bytes 0-31/${video.bytes}`);
  assert.equal((await range.arrayBuffer()).byteLength, 32);
});

test("rejects an unlisted Track 1 video in the built server", async () => {
  const response = await render("/api/t1-media/unlisted-video", { accept: "video/mp4" });
  assert.equal(response.status, 404);
});
