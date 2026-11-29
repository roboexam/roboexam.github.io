"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized static WebP frames; this static build has no image optimisation pipeline */

// The Overview below the hero, in the manuscript's order: the question (Sec. 1), the benchmark
// (Sec. 3), the hybrid agent (Sec. 4), the findings (Sec. 5). Numbers come from the manuscript
// bundle through data/overview.ts; images from data/overview-media.ts.
import { ArrowRight, ArrowUpRight, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  answeringVsActing, CONDITIONS, casesPerTask, demosPerTask, familyTsr, forecastReading, galleryTasks, hybridRuns, overviewStats,
  overviewTags, replay, strengthRows, trackSizes, visualShift,
} from "../data/overview";
import { conditionMedia, figureMedia, taskMedia } from "../data/overview-media";
import { tracks, type TrackId } from "../data/metric-plan";
import type { ScenarioTag } from "../data/scenario-plan";
import { FigureTour, type FigureRect, type FigureStep } from "./figure-tour";
import { MethodMarquee } from "./method-marquee";
import { CapabilityIcon, TrackIcon } from "./podium";


const pct = (part: number, whole: number) => `${((100 * part) / whole).toFixed(1)}%`;
const pp = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)} pp`;

function Heading({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children?: ReactNode }) {
  return <div className="storyHead">
    <p className="eyebrow">{eyebrow}</p>
    <h2 id={id}>{title}</h2>
    {children && <p className="storyLede">{children}</p>}
  </div>;
}

// The manuscript's question (Sec. 1), split at its three clauses; each clause is answered by one card below.
const QUESTION = [
  "Where does each system excel,",
  "how does it respond to changing conditions,",
  "and how are its components\u2019 outputs used during execution?",
];

/** The three components the manuscript's introduction opens with (Sec. 1), in track colours. */
const COMPONENTS = [
  { track: "T1", name: "Vision-language models", role: "Vision-language reasoning" },
  { track: "T2", name: "World models", role: "Action-outcome prediction" },
  { track: "T3", name: "Robot policies", role: "Robot control" },
] as const;

/** Lights the question word by word as it scrolls up the screen. Rendered fully lit; stays lit under reduced motion. */
function useScrollReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const words = [...root.querySelectorAll<HTMLElement>("[data-word]")];
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = root.getBoundingClientRect();
      // 0 when the heading's top reaches 85% of the viewport, 1 once its bottom passes the middle
      const start = window.innerHeight * 0.85;
      const span = start - window.innerHeight * 0.5 + box.height;
      const lit = Math.round(Math.min(1, Math.max(0, (start - box.top) / span)) * words.length);
      words.forEach((word, index) => word.classList.toggle("dim", index >= lit));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return ref;
}

/** Adds `isIn` once the element is a third on screen, so its wires draw and its parts settle in. */
function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { node.classList.add("isIn"); return; }
    node.classList.add("willReveal");
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { node.classList.add("isIn"); observer.disconnect(); }
    }, { threshold: 0.3 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return ref;
}

const jumpTo = (selector: string) => {
  const target = document.querySelector(selector);
  if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 110, behavior: "smooth" });
};

// three rows, 52 px tall with 14 px gaps: their centres sit at 26, 92 and 158 px of a 184 px column
const ROW_Y = [26, 92, 158];
const APART = [
  { track: "T1", who: "VLMs", scored: "Embodied QA" },
  { track: "T2", who: "World models", scored: "Future video" },
  { track: "T3", who: "Robot policies", scored: "Task execution" },
] as const;
const TOGETHER = [
  { track: "T1", who: "VLM agents" },
  { track: "T2", who: "ACWMs" },
  { track: "T3", who: "Robot policies" },
] as const;
const WIRE_COLORS = ["#4a56c0", "#7650b4", "#a94b9c"];

// The control loop: three nodes on one ring (centre 210,150, radius 110), clockwise from the top.
const LOOP_R = 110;
const LOOP_NODES = [
  { x: 210, y: 40, name: "VLM", sub: "reasons and plans", color: "#4a56c0" },
  { x: 305, y: 205, name: "World model", sub: "predicts the outcome", color: "#7650b4" },
  { x: 115, y: 205, name: "Policy", sub: "controls the robot", color: "#a94b9c" },
];
const LOOP_PATH = `M 210 ${150 - LOOP_R} A ${LOOP_R} ${LOOP_R} 0 1 1 209.99 ${150 - LOOP_R}`;

function ControlLoop() {
  return <figure className="loopDiagram">
    <svg viewBox="0 0 420 262" role="img" aria-label="Vision-language model, world model and policy connected in one control loop">
      <defs>
        <linearGradient id="loopGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a56c0"/><stop offset=".5" stopColor="#7650b4"/><stop offset="1" stopColor="#e07d73"/>
        </linearGradient>
      </defs>
      <circle className="loopRing" cx="210" cy="150" r={LOOP_R}/>
      <path className="loopFlow" d={LOOP_PATH}/>
      <circle className="loopBead" r="6">
        <animateMotion dur="4.8s" repeatCount="indefinite" path={LOOP_PATH}/>
      </circle>
      <text className="loopCenter" x="210" y="146">One</text>
      <text className="loopCenter" x="210" y="166">control loop</text>
      {LOOP_NODES.map((node) => <g key={node.name} className="loopNode" style={{ ["--node" as string]: node.color }}>
        <rect x={node.x - 78} y={node.y - 29} width="156" height="58" rx="16"/>
        <text x={node.x} y={node.y - 4}>{node.name}</text>
        <text className="sub" x={node.x} y={node.y + 16}>{node.sub}</text>
      </g>)}
    </svg>
    <figcaption>These components can work together in a single control loop.</figcaption>
  </figure>;
}

export function OverviewQuestion() {
  const question = useScrollReveal<HTMLHeadingElement>();
  const loop = useInView<HTMLDivElement>();
  const compare = useInView<HTMLDivElement>();
  const answers = useInView<HTMLOListElement>();
  return <section className="storySection storyQuestion" aria-labelledby="story-question-title">
    <div className="storyHead">
      <p className="eyebrow">Why RoboExam</p>
      <h2 id="story-question-title">Three components are shaping robotic agents.</h2>
      <p className="storyLede">Robotic agents increasingly combine vision-language reasoning, action-outcome prediction and robot control, in different ways: Gemini Robotics 1.5 uses a VLM to orchestrate a VLA model, and World Action Planner pairs VLM action proposals with <span className="noBreak">world-model rollouts.</span></p>
    </div>

    <div className="introLoop" ref={loop}>
      <ul className="componentCards" aria-label="The three components">
        {COMPONENTS.map((item) => <li key={item.name}><TrackIcon track={item.track} size={44}/><b>{item.name}</b><span>{item.role}</span></li>)}
      </ul>
      <ControlLoop/>
    </div>

    <p className="introThen">Yet these components are evaluated separately.</p>
    <div className="whyCompare" ref={compare}>
      <article className="whyPanel whyApart">
        <div className="whyPanelHead"><span className="whyTag">Today</span><h3>Evaluated apart</h3></div>
        <div className="whyFlow">
          <ul className="whyNodes">{APART.map((row) => <li key={row.who}><TrackIcon track={row.track} size={28}/>{row.who}</li>)}</ul>
          <svg className="whyWires" viewBox="0 0 100 184" preserveAspectRatio="none" aria-hidden="true">
            {ROW_Y.map((y) => <path key={y} d={`M0 ${y} L100 ${y}`}/>)}
          </svg>
          <ul className="whyNodes whyTargets">{APART.map((row) => <li key={row.scored}>{row.scored}</li>)}</ul>
        </div>
        <p>Different tasks and conditions make their scores hard to compare.</p>
      </article>

      <span className="whyArrow" aria-hidden="true"><ArrowRight size={22}/></span>

      <article className="whyPanel whyTogether">
        <div className="whyPanelHead"><span className="whyTag">RoboExam</span><h3>One shared exam</h3></div>
        <div className="whyFlow">
          <ul className="whyNodes">{TOGETHER.map((row) => <li key={row.who}><TrackIcon track={row.track} size={28}/>{row.who}</li>)}</ul>
          <svg className="whyWires" viewBox="0 0 100 184" preserveAspectRatio="none" aria-hidden="true">
            {ROW_Y.map((y, index) => <g key={y} style={{ ["--wire" as string]: WIRE_COLORS[index] }}>
              <path d={`M0 ${y} C 55 ${y}, 45 92, 100 92`}/>
              <path className="whyPulse" d={`M0 ${y} C 55 ${y}, 45 92, 100 92`} style={{ animationDelay: `${1.6 + index * 0.45}s` }}/>
            </g>)}
          </svg>
          <div className="whyHub">
            <b>{overviewStats.simCases}</b>
            <span>shared cases</span>
            <small>{`${overviewStats.tasks} tasks × ${CONDITIONS.length} conditions`}</small>
          </div>
        </div>
        <p><TrackIcon track="T4" size={24}/>A fourth track deploys the policies on real robots.</p>
      </article>
    </div>

    <p className="whyQuestionLead">Which leaves three questions</p>
    <h3 ref={question} className="whyQuestion">
      {QUESTION.map((clause, index) => <span key={clause} className="whyClause">
        {clause.split(" ").map((word, w) => <span key={w} data-word="">{word} </span>)}
        <sup className={`whyMark whyMark${index + 1}`} aria-hidden="true">{index + 1}</sup>{" "}
      </span>)}
    </h3>

    <ol className="whyAnswers" ref={answers} aria-label="How RoboExam answers each part">
      <li><button type="button" onClick={() => jumpTo(".storyBenchmark .tagFilter")}>
        <span className="whyMark whyMark1" aria-hidden="true">1</span>
        <h4>Where does each system excel?</h4>
        <p>Six task requirements organize every result.</p>
        <span className="whyVisual whyCaps">{overviewTags.map((tag) => <i key={tag.id} title={tag.label}><CapabilityIcon tag={tag.id} size={34}/></i>)}</span>
      </button></li>
      <li><button type="button" onClick={() => jumpTo(".conditionBlock")}>
        <span className="whyMark whyMark2" aria-hidden="true">2</span>
        <h4>How does it respond to changing conditions?</h4>
        <p>Every task runs under the same five conditions.</p>
        <span className="whyVisual whyConditions">{CONDITIONS.map((condition) => <i key={condition.id} title={condition.rule}>{condition.id === "ID" ? "ID" : condition.label.replace(" OOD", "").replace("Failure recovery", "Recovery")}</i>)}</span>
      </button></li>
      <li><button type="button" onClick={() => jumpTo("#story-hybrid-title")}>
        <span className="whyMark whyMark3" aria-hidden="true">3</span>
        <h4>How are its components’ outputs used?</h4>
        <p>A hybrid agent and decision replay link each forecast to what the agent does next.</p>
        <span className="whyVisual whySteps">{["Forecast", "Interpretation", "Action", "Outcome"].map((step) => <i key={step}>{step}</i>)}</span>
      </button></li>
    </ol>
  </section>;
}

/** Plays each tile's training clip while it is on screen; the still frame shows until the clip runs. */
function useGalleryPlayback() {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const video = entry.target as HTMLVideoElement;
        if (entry.isIntersecting) {
          if (!video.src && video.dataset.src) video.src = video.dataset.src;
          void video.play().catch(() => undefined);
        } else if (video.src) video.pause();
      }
    }, { rootMargin: "120px 0px", threshold: 0.2 });
    root.querySelectorAll("video").forEach((video) => observer.observe(video));
    return () => observer.disconnect();
  }, []);
  return ref;
}

function TaskTile({ task, dimmed, onOpen }: { task: (typeof galleryTasks)[number]; dimmed: boolean; onOpen: (taskId: string) => void }) {
  const media = taskMedia(task.id);
  // the clip is cropped exactly like its still frame
  const crop = media?.crop;
  const frame = crop ? { width: `${100 / crop.w}%`, height: `${100 / crop.h}%`, left: `${(-100 * crop.x) / crop.w}%`, top: `${(-100 * crop.y) / crop.h}%` } : undefined;
  return <li className={`taskTile ${dimmed ? "dimmed" : ""}`}>
    <button type="button" onClick={() => onOpen(task.id)} aria-label={`Play ${task.name} in Datasets`}>
      <figure>
        {media && <img src={media.image} width={media.width} height={media.height} alt="" loading="lazy" decoding="async"/>}
        {media && <video data-src={media.clip} style={frame} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1}
          onPlaying={(event) => event.currentTarget.classList.add("isPlaying")}/>}
        <span className="taskPlay" aria-hidden="true"><Play size={16} fill="currentColor"/></span>
        <figcaption><span>{task.name}</span>{task.isNew && <b>New</b>}</figcaption>
      </figure>
    </button>
  </li>;
}

/** A module box in a figure's pixels, as fractions of the whole figure. */
const box = (figure: { width: number; height: number }, x0: number, y0: number, x1: number, y1: number): FigureRect =>
  ({ x: x0 / figure.width, y: y0 / figure.height, w: (x1 - x0) / figure.width, h: (y1 - y0) / figure.height });
// Module boxes measured on the 2880-px renders of the manuscript's figures (Fig. 2: 2880×1195, Fig. 4: 2880×1320).
const TRACKS_FIGURE = { width: 2880, height: 1195 };
const HYBRID_FIGURE = { width: 2880, height: 1320 };

/** Figure 2, module by module; copy follows the figure caption and Sec. 3 of the manuscript. */
function trackSteps(onTrack: (track: TrackId) => void): FigureStep[] {
  return [
    { id: "fig2-case", label: "Shared case", title: "One shared case",
      body: "Every track starts from the same case: the same scene, initial state and instruction. T1–T3 evaluate every model on the same 600 simulation cases, built from the same source episodes and initialization files.",
      rect: box(TRACKS_FIGURE, 20, 52, 724, 468) },
    { id: "fig2-t1", badge: "T1", label: "VLM agents", title: "VLM agents act through a shared harness",
      body: "A VLM drives the robot through a fixed tool harness with observations, instructions and execution feedback. Initial and process VQA probe it in separate contexts; their answers never return to control.",
      rect: box(TRACKS_FIGURE, 782, 52, 2854, 420), action: { label: "T1 leaderboard", onClick: () => onTrack("T1") } },
    { id: "fig2-t2", badge: "T2", label: "ACWMs", title: "ACWMs predict video for fixed actions",
      body: "Given the initial observation and a fixed action sequence, an ACWM predicts video, which is compared with the simulator's reference under the same actions.",
      rect: box(TRACKS_FIGURE, 782, 424, 2854, 794), action: { label: "T2 leaderboard", onClick: () => onTrack("T2") } },
    { id: "fig2-t34", badge: "T3 / T4", label: "Robot policies", title: "Policies act in simulation and on real robots",
      body: "Policies generate action chunks from updated observations in one observation–action–feedback loop, in Isaac Sim (T3) or on real robots (T4), and report TSR and Subtask.",
      rect: box(TRACKS_FIGURE, 782, 798, 2854, 1168), action: { label: "T3 leaderboard", onClick: () => onTrack("T3") } },
    { id: "fig2-metrics", label: "Track metrics", title: "Shared tasks, track-specific metrics",
      body: "The tracks share task and condition definitions but keep their own inputs and metrics: initial VQA, process QA and execution for T1; frames, features and end-effector error for T2; outcomes, events and end-effector travel for T3.",
      rect: box(TRACKS_FIGURE, 20, 482, 724, 1168) },
  ];
}

/** Figure 4, module by module; copy follows the figure caption and Sec. 4 of the manuscript. */
const HYBRID_STEPS: FigureStep[] = [
  { id: "fig4-agent", badge: "a", label: "The hybrid agent", title: "Forecast before acting",
    body: "At each step the VLM writes robot-control code. Before executing, it can ask an ACWM to preview the planned action as synthetic video, then keep or revise the plan; the skill controller executes it and returns feedback.",
    rect: box(HYBRID_FIGURE, 26, 26, 754, 1304) },
  { id: "fig4-calls", badge: "1", label: "Calls in rollouts", title: "Every forecast call is recorded",
    body: "Pins mark where the agent called ACWM A during its rollouts. Each call links the candidate plan, the delivered frames, the VLM's reading, the executed actions and the outcome.",
    rect: box(HYBRID_FIGURE, 802, 126, 1494, 1228) },
  { id: "fig4-key", badge: "2", label: "Key actions", title: "Snapshots at key actions",
    body: "A recorded call binds a restorable snapshot to its plan at a key action, such as move → align, where the simulator's ground-truth future fails.",
    rect: box(HYBRID_FIGURE, 1508, 126, 1878, 1228) },
  { id: "fig4-compare", badge: "3", label: "GT vs. ACWMs", title: "Same action, different futures",
    body: "From the same snapshot and plan, predicted futures are compared with the simulator's ground truth: here ACWM A shows an overfitting success, ACWM B frame collapse, and ACWM C a faithful failure.",
    rect: box(HYBRID_FIGURE, 1892, 126, 2830, 1228) },
];

export function OverviewBenchmark({ onTrack, onOpenTask }: { onTrack: (track: TrackId) => void; onOpenTask: (taskId: string) => void }) {
  const [tag, setTag] = useState<ScenarioTag | null>(null);
  const gallery = useGalleryPlayback();
  const active = overviewTags.find((item) => item.id === tag) ?? null;
  const figure = figureMedia.tracks;
  return <section className="storySection storyBenchmark" aria-labelledby="story-benchmark-title">
    <Heading id="story-benchmark-title" eyebrow="The benchmark" title={`${overviewStats.tasks} tasks, five conditions, four tracks.`}>
      {`${overviewStats.tasks - overviewStats.newTasks} tasks are adapted from RoboDojo and ${overviewStats.newTasks} are new, all on a dual-arm ARX X5 in Isaac Sim. Each has ${demosPerTask} training demonstrations and ${casesPerTask} evaluation cases: ${overviewStats.demos.toLocaleString("en-US")} demonstrations and ${overviewStats.simCases} cases in all.`}
    </Heading>

    <div className="tagFilter" role="group" aria-label="Filter tasks by capability tag">
      <button type="button" aria-pressed={tag === null} onClick={() => setTag(null)}>{`All ${overviewStats.tasks}`}</button>
      {overviewTags.map((item) => <button type="button" key={item.id} aria-pressed={tag === item.id} onClick={() => setTag(tag === item.id ? null : item.id)}
        title={`${item.label}: ${item.tasks.length} of ${overviewStats.tasks} tasks`}>
        <CapabilityIcon tag={item.id} size={20}/><b>{item.letter}</b>{item.label}
      </button>)}
    </div>
    <p className="tagRule" aria-live="polite">{active ? `${active.label} · ${active.tasks.length} of ${overviewStats.tasks} tasks. ${active.rule}` : "Six overlapping tags describe what each task needs. Pick one to filter; click a task to watch it in Datasets."}</p>
    <ul className="taskGallery" ref={gallery} aria-label="The 24 simulation tasks">
      {galleryTasks.map((task) => <TaskTile key={task.id} task={task} dimmed={tag !== null && !task.tags.includes(tag)} onOpen={onOpenTask}/>)}
    </ul>

    <div className="conditionBlock">
      <h3>Every task runs under five conditions</h3>
      <ol className="conditionStrip">
        {CONDITIONS.map((condition) => {
          const sim = conditionMedia("sim", condition.id);
          const real = conditionMedia("real", condition.id);
          return <li key={condition.id}>
            <div className="conditionShots">
              {sim && <img src={sim.image} width={sim.width} height={sim.height} alt={`Simulation, ${condition.label}`} loading="lazy"/>}
              {real && <img src={real.image} width={real.width} height={real.height} alt={`Real robot, ${condition.label}`} loading="lazy"/>}
            </div>
            <strong>{condition.label}</strong>
            <p>{condition.rule}</p>
          </li>;
        })}
      </ol>
      <p className="figureNote">Top: Store tools in simulation. Bottom: towel folding on the real robot. Frames from Figure 3 of the paper.</p>
    </div>

    <FigureTour image={figure.image} width={figure.width} height={figure.height} label="How the four tracks evaluate one case" title="One case, four ways to evaluate it"
      alt="Figure 2 of the paper: one shared case evaluated by the four tracks" steps={trackSteps(onTrack)}
      caption="Figure 2 of the paper, one module at a time. Pick a step or click a module; the highlighted track opens its leaderboard."/>
    <nav className="trackLinks" aria-label="Open a track leaderboard">
      {tracks.map((track) => <button type="button" key={track.id} onClick={() => onTrack(track.id)}>
        <TrackIcon track={track.id} size={34}/>
        <span><b>{track.title}</b><small>{`${track.id} · ${trackSizes[track.id]} methods`}</small></span>
        <ArrowUpRight size={16} aria-hidden="true"/>
      </button>)}
    </nav>
  </section>;
}

export function OverviewHybrid() {
  const direct = hybridRuns.find((run) => run.id === "direct");
  const forecast = hybridRuns.find((run) => run.id === "forecast");
  const figure = figureMedia.hybrid;
  return <section className="storySection storyHybrid" aria-labelledby="story-hybrid-title">
    <Heading id="story-hybrid-title" eyebrow="A hybrid agent" title="Does seeing the future help a robot act?">
      We added an optional world-model forecast to PyRUA-Lean, a VLM-driven robot-control agent running DeepSeek-V4.1 Flash. Before it acts, the agent can preview a candidate plan as LingBot-VA video, then keep or revise the plan.
    </Heading>
    <FigureTour image={figure.image} width={figure.width} height={figure.height} label="The hybrid agent and forecast comparison"
      alt="Figure 4 of the paper: the hybrid agent's pipeline and forecast comparison" steps={HYBRID_STEPS}
      caption="Figure 4 of the paper, one module at a time. The examples illustrate forecast differences; matched decision replay is reported below."/>
    {direct && forecast && <div className="hybridNumbers">
      <div><span>Without forecasting</span><b>{`${direct.tsr.toFixed(1)}%`}</b><small>{`TSR · Subtask ${direct.subtask.toFixed(1)}`}</small></div>
      <div><span>With forecasting</span><b>{`${forecast.tsr.toFixed(1)}%`}</b><small>{`TSR · Subtask ${forecast.subtask.toFixed(1)}`}</small></div>
      <p>{`On the same ${overviewStats.simCases} cases, forecasting adds ${pp(forecast.tsr - direct.tsr)}, which is not statistically significant. To see why, decision replay restores ${replay.points} recorded decision points and changes only the video the agent sees: none, one of four world models, or the simulator's ground truth.`}</p>
    </div>}
  </section>;
}

export function OverviewFindings() {
  const maxGap = Math.max(...strengthRows.map((row) => Math.abs(row.gapPp)));
  const maxDrop = Math.max(...visualShift.rows.map((row) => Math.abs(row.pp)));
  const { repairs } = replay;
  const riskRow = forecastReading.rows.find((row) => row.forecast === "Risk") ?? forecastReading.rows[0];
  return <section className="storySection storyFindings" aria-labelledby="story-findings-title">
    <Heading id="story-findings-title" eyebrow="Findings" title="What the shared tasks show."/>
    <div className="findingsGrid four">
      <article className="findingCard">
        <h3>Similar averages, opposite strengths</h3>
        <p className="findingLead">{`VLM agents average ${familyTsr.T1.toFixed(1)}% TSR and policies ${familyTsr.T3.toFixed(1)}%, yet each wins different tasks.`}</p>
        <div className="findingBody">
        <ul className="divergeBars" aria-label="Tasks with the largest gap between mean VLM-agent and mean policy TSR">
          {strengthRows.map((row) => {
            const width = `${(Math.abs(row.gapPp) / maxGap) * 50}%`;
            const agents = row.gapPp > 0;
            return <li key={row.id} title={`${row.task}: VLM agents ${row.t1.toFixed(1)}% vs policies ${row.t3.toFixed(1)}% TSR`}
              aria-label={`${row.task}: ${agents ? "VLM agents" : "policies"} lead by ${Math.abs(row.gapPp).toFixed(1)} points`}>
              <span className="barLabel"><span>{row.task}</span><b>{pp(row.gapPp)}</b></span>
              <span className="divergeTrack"><i className={agents ? "agents" : "policies"} style={agents ? { left: "50%", width } : { right: "50%", width }}/></span>
            </li>;
          })}
        </ul>
        <div className="divergeLegend" aria-hidden="true"><span><i className="swatch agents"/>VLM agents lead</span><span><i className="swatch policies"/>Policies lead</span></div>
        </div>
      </article>

      <article className="findingCard">
        <h3>Visual change hurts most</h3>
        <p className="findingLead">New textures, lighting, backgrounds, distractors or viewpoints cost policies and the hybrid agent the most success and more than double world-model error. VLM agents barely notice.</p>
        <div className="findingBody">
        <ul className="dropBars" aria-label="Change in TSR from ID to visual OOD">
          {visualShift.rows.map((row) => <li key={row.id} title={`${row.label} (${row.detail}): ${pp(row.pp)} TSR from ID to V-OOD`}>
            <span className="barLabel"><span>{row.label}<small>{row.detail}</small></span><b>{pp(row.pp)}</b></span>
            <span className="dropTrack"><i style={{ width: `${(Math.abs(row.pp) / maxDrop) * 100}%` }}/></span>
          </li>)}
        </ul>
        <div className="ratioTiles" aria-label="T2 world-model error under visual OOD relative to ID">
          <div><b>{`×${visualShift.t2.ee.toFixed(2)}`}</b><span>EE-position error</span></div>
          <div><b>{`×${visualShift.t2.mmse.toFixed(2)}`}</b><span>M-MSE</span></div>
        </div>
        </div>
      </article>

      <article className="findingCard">
        <h3>Seeing the true future rarely fixes a failed plan</h3>
        <p className="findingLead">{`At the ${replay.planFails} decision points where the original plan fails, the agent reaches its local goal this often:`}</p>
        <div className="findingBody">
        <ul className="replayBars" aria-label={`Local-goal attainment at ${replay.planFails} failed-plan points, by supplied video`}>
          {replay.rows.map((row) => <li key={row.forecast} className={row.forecast === "GT" ? "emphasis" : ""} title={`${row.forecast}: ${row.planFails} of ${replay.planFails}; ${row.all} of ${replay.points} over all points`}>
            <span className="barLabel"><span>{row.forecast === "Blank" ? "No video" : row.forecast === "GT" ? "Ground truth" : row.forecast}</span><b>{`${row.planFails} / ${replay.planFails}`}</b></span>
            <span className="replayTrack"><i style={{ width: `${(row.planFails / replay.planFails) * 100}%` }}/></span>
          </li>)}
        </ul>
        </div>
        <p className="findingFoot">{`A repair exists at ${repairs.repairablePoints} of the ${repairs.unsolvedFailedPoints} points nothing solved, yet fresh runs find it ${repairs.blank.successes} of ${repairs.blank.n} times without video and ${repairs.gt.successes} of ${repairs.gt.n} with ground truth.`}</p>
      </article>

      <article className="findingCard">
        <h3>The agent misses most risks its forecasts show</h3>
        <p className="findingLead">{`Of ${forecastReading.calls} reviewed forecasting calls, ${riskRow.n} forecasts show risk. The VLM reads ${riskRow.risk} of them as risk (${pct(riskRow.risk, riskRow.n)}) and ${riskRow.success} as success (${pct(riskRow.success, riskRow.n)}).`}</p>
        <div className="findingBody">
        <ul className="readingBars" aria-label="How the VLM reads each forecast, by what the forecast shows">
          {forecastReading.rows.map((row) => <li key={row.forecast} className={row.forecast === "Risk" ? "emphasis" : ""}
            title={`Forecast shows ${row.forecast.toLowerCase()} (${row.n} calls): read as success ${row.success}, as risk ${row.risk}, other ${row.other}`}>
            <span className="barLabel"><span>{`Forecast shows ${row.forecast.toLowerCase()}`}</span><b>{row.n}</b></span>
            <span className="readingTrack">
              {(["success", "risk", "other"] as const).map((key) => row[key] > 0 && <i key={key} className={key} style={{ width: `${(row[key] / row.n) * 100}%` }}>{row[key] / row.n >= 0.12 ? pct(row[key], row.n) : ""}</i>)}
            </span>
          </li>)}
        </ul>
        <div className="readingLegend" aria-hidden="true"><span>VLM reads it as</span><span><i className="swatch success"/>Success</span><span><i className="swatch risk"/>Risk</span><span><i className="swatch other"/>Other</span></div>
        </div>
        <p className="findingFoot">Forecast labels come from an AI-assisted review checked by two human reviewers on a stratified sample (Figure 7).</p>
      </article>
    </div>
    <p className="findingNote">{`Answering is not acting: T1 agents score ${answeringVsActing.vqa[0].toFixed(0)}–${answeringVsActing.vqa[1].toFixed(0)}% on VQA but complete only ${answeringVsActing.tsr[0].toFixed(0)}–${answeringVsActing.tsr[1].toFixed(0)}% of tasks.`}</p>
  </section>;
}

export function OverviewExplore({ onLeaderboards, onDatasets }: { onLeaderboards: () => void; onDatasets: () => void }) {
  return <section className="storySection storyExplore" aria-labelledby="story-explore-title">
    <Heading id="story-explore-title" eyebrow="Explore" title="Every result in the paper, on the leaderboard.">
      Table 1, the per-condition and per-metric breakdowns, the real-robot runs, and the training and evaluation data.
    </Heading>
    <div className="heroCtas storyCtas">
      <button type="button" className="heroPrimary" onClick={onLeaderboards}>Explore leaderboards <ArrowRight size={17}/></button>
      <button type="button" className="heroSecondary" onClick={onDatasets}>Datasets <ArrowUpRight size={16}/></button>
    </div>
    <MethodMarquee/>
  </section>;
}
