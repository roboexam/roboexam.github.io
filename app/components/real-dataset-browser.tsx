"use client";

import { BookOpen, Camera, ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, RefreshCw, Search, VideoOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  RealDatasetCatalog,
  RealDatasetEpisode,
  RealDatasetSummary,
  RealEpisodeEntry,
  SimulationSplitId,
  SimulationTaskSplit,
  SimulationTaskSummary,
} from "../data/real-datasets";
import { secondsLabel } from "../data/curated-dataset";
import { ActionTracePanel } from "./action-trace-panel";
import { BOARD_SCENES, BOARD_TAGS } from "../data/main-board";
import type { ScenarioTag } from "../data/scenario-plan";
import { CapabilityIcon } from "./podium";
import { TaskDesignDrawer } from "./task-design-drawer";
import { noteHeading, taskDesignFor, type ConditionId } from "../data/task-design";
import { dataUrl, mediaUrl, say, STATIC_SITE } from "../static-site";
import { cameraLabel, episodeLabel, realDatasetLabel, shortInstruction, type RealDatasetLabel } from "../data/real-dataset-labels";

type DatasetEntries = { dataset: RealDatasetSummary; version: string; episodes: RealEpisodeEntry[] };
type BrowserMode = "real" | "simulation";

async function read<T>(apiPrefix: string, query: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(dataUrl(`/api/${apiPrefix}${query}`), { signal, cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 503 ? say("The data source is temporarily unavailable. Try again shortly.", "数据源暂时不可读，请稍后重试。") : say("Could not load the data. Refresh to try again.", "无法读取数据，请刷新重试。"));
  return response.json();
}

/** Capability tags of a simulation task, from the same scenario plan as the Overview and the leaderboard. */
const taskTagsFor = (taskId: string) => BOARD_SCENES.find(scene => scene.id.toLowerCase() === taskId.toLowerCase())?.tags ?? [];
const tagLabel = (tag: string) => BOARD_TAGS.find(item => item.id === tag)?.label ?? tag;

function EpisodePlayer({ episode, title, autoPlay = false }: { episode: RealDatasetEpisode; title: string; autoPlay?: boolean }) {
  const videos = useRef<Record<string, HTMLVideoElement | null>>({});
  const panel = useRef<HTMLDivElement>(null);
  const autoStarted = useRef(false);
  const [theater, setTheater] = useState(false);
  const media = episode.media;
  const supportsFast = media.length > 0 && media.every(view => !!view.renditionUrl);
  const master = media.find(view => /(?:cam_high|camera_head|camera_0)$/.test(view.camera)) ?? media[0];
  const [ready, setReady] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [rate, setRate] = useState(1);
  const [quality, setQuality] = useState<"fast" | "original">(supportsFast ? "fast" : "original");
  const [loadSecondary, setLoadSecondary] = useState(false);
  const duration = media.length ? Math.min(...media.map(view => view.durationSeconds)) : 0;
  const canPlay = !!master && ready.includes(master.id) && !failed.includes(master.id);
  const start = (view: RealDatasetEpisode["media"][number]) => quality === "fast" ? 0 : view.startSeconds;
  const end = (view: RealDatasetEpisode["media"][number]) => start(view) + view.durationSeconds;
  const source = (view: RealDatasetEpisode["media"][number]) => mediaUrl(quality === "fast" ? view.renditionUrl : view.url);

  function seek(seconds: number) {
    const relative = Math.max(0, Math.min(seconds, duration));
    for (const view of media) {
      const video = videos.current[view.id];
      if (video && ready.includes(view.id) && !failed.includes(view.id)) video.currentTime = start(view) + relative;
    }
    setTime(relative);
  }
  function pause() {
    for (const video of Object.values(videos.current)) video?.pause();
    setPlaying(false);
  }
  function changeRate(next: number) {
    for (const video of Object.values(videos.current)) if (video) video.playbackRate = next;
    setRate(next);
  }
  async function toggle() {
    if (playing) { pause(); return; }
    seek(time >= duration - .05 ? 0 : time);
    const outcomes = media.filter(view => ready.includes(view.id) && !failed.includes(view.id)).map(view => {
      const video = videos.current[view.id];
      if (video) video.playbackRate = rate;
      return video?.play();
    });
    await Promise.allSettled(outcomes);
    if (master && !videos.current[master.id]?.paused) setPlaying(true);
    else pause();
  }
  function switchQuality(next: "fast" | "original") {
    if (next === quality) return;
    pause();
    setReady([]);
    setFailed([]);
    setLoadSecondary(false);
    setQuality(next);
  }
  function markReady(view: RealDatasetEpisode["media"][number]) {
    setReady(current => current.includes(view.id) ? current : [...current, view.id]);
    if (view.id === master?.id) setLoadSecondary(true);
    const video = videos.current[view.id];
    const masterVideo = master ? videos.current[master.id] : null;
    if ((playing || (masterVideo && !masterVideo.paused)) && video && view.id !== master?.id && video.paused) {
      video.currentTime = start(view) + time;
      video.playbackRate = rate;
      void video.play().catch(() => {});
    }
  }
  function update(id: string) {
    if (id !== master?.id) return;
    const current = videos.current[id];
    if (!current) return;
    const relative = Math.max(0, current.currentTime - start(master));
    if (relative >= duration || current.currentTime >= end(master)) { pause(); seek(duration); return; }
    setTime(relative);
    if (playing) for (const view of media) {
      const video = videos.current[view.id];
      if (video && view.id !== id && ready.includes(view.id) && !failed.includes(view.id) && Math.abs(video.currentTime - start(view) - relative) > .15) {
        video.currentTime = start(view) + relative;
      }
    }
  }
  // arriving from an Overview tile: bring the player into view and start it (muted, so browsers allow it)
  useEffect(() => { if (autoPlay) panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [autoPlay]);
  useEffect(() => {
    if (!autoPlay || !canPlay || autoStarted.current) return;
    autoStarted.current = true;
    void toggle();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- start once, as soon as the main camera can play
  }, [autoPlay, canPlay]);
  useEffect(() => {
    const sync = () => setTheater(document.fullscreenElement === panel.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  function toggleTheater() {
    const node = panel.current;
    if (!node) return;
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    // iOS Safari has no element fullscreen: fall back to a full-window overlay
    if (node.requestFullscreen) void node.requestFullscreen().catch(() => setTheater((value) => !value));
    else setTheater((value) => !value);
  }
  if (!media.length) return <p className="reviewLoading">{say("No video for this episode.", "此样本暂无可播放视频。")}</p>;
  return <div className="realPlayer" data-episode-id={episode.id}>
    <div className="realReplayLayout">
      <div className={`realMediaPanel ${theater ? "isTheater" : ""}`} ref={panel}>
        <div className="realCameraGrid">{media.map(view =>
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a mouse shortcut; the Play button is the keyboard control
          <figure key={view.id} onClick={() => { if (canPlay) void toggle(); }}>
          <figcaption><Camera size={15}/>{STATIC_SITE ? cameraLabel(view) : view.label}</figcaption>
          <video key={`${view.id}:${quality}`} ref={node => { videos.current[view.id] = node; }}
            src={(view.id === master?.id || loadSecondary) && source(view) ? `${source(view)}#t=${start(view)},${end(view)}` : undefined}
            preload={view.id === master?.id || loadSecondary ? "auto" : "none"} muted playsInline aria-label={`${title} · ${STATIC_SITE ? cameraLabel(view) : view.label}`}
            onLoadedMetadata={() => {
              const video = videos.current[view.id];
              if (video) { video.currentTime = start(view) + Math.min(time, duration); video.playbackRate = rate; }
            }}
            onCanPlay={() => markReady(view)}
            onTimeUpdate={() => update(view.id)} onEnded={() => { if (view.id === master?.id) pause(); }}
            onError={() => {
              if (quality === "fast") { switchQuality("original"); return; }
              pause(); setFailed(current => current.includes(view.id) ? current : [...current, view.id]);
            }}>
            <track kind="captions" src="/no-spoken-audio.vtt" srcLang="en" label="No spoken audio"/>
          </video>
          {failed.includes(view.id) ? <p role="status">{say("Video unavailable", "视频暂时不可用")}</p> : !ready.includes(view.id) && <p role="status">{view.id === master?.id || loadSecondary ? say("Loading video…", "正在加载视频…") : say("Waiting for the main camera…", "等待主相机…")}</p>}
        </figure>)}</div>
        <div className="realPlaybackControls">
          <button type="button" className="realPlayButton" disabled={!canPlay} onClick={() => { void toggle(); }} aria-label={playing ? "Pause all cameras" : "Play all cameras"}>{playing ? <Pause size={20} fill="currentColor"/> : <Play size={20} fill="currentColor"/>}</button>
          <input type="range" className="realScrub" min={0} max={duration} step={.02} value={Math.min(time, duration)} disabled={!canPlay} aria-label="Episode position"
            style={{ ["--played" as string]: `${duration ? (100 * Math.min(time, duration)) / duration : 0}%` }} onChange={event => seek(Number(event.target.value))}/>
          <span>{secondsLabel(time)} / {secondsLabel(duration)}</span>
          <label><span>Speed</span><select aria-label="Playback speed" value={rate} onChange={event => changeRate(Number(event.target.value))}>
            {[.5, 1, 1.5, 2].map(value => <option value={value} key={value}>{value}×</option>)}
          </select></label>
          {!STATIC_SITE && <label><span>Resolution · 清晰度</span><select aria-label="视频清晰度" value={quality} onChange={event => switchQuality(event.target.value as "fast" | "original")}>
            {supportsFast && <option value="fast">360p · 快速</option>}
            <option value="original">Original · 原始</option>
          </select></label>}
          <button type="button" className="realTheaterButton" onClick={toggleTheater} aria-label={theater ? "Exit full screen" : "Full screen"} title={theater ? "Exit full screen" : "Full screen"}>{theater ? <Minimize2 size={18}/> : <Maximize2 size={18}/>}</button>
        </div>
      </div>
      <ActionTracePanel episodeId={episode.id} currentTime={time} source={episode.trace}/>
    </div>
  </div>;
}

function Episode({ id, dataset, apiPrefix, label = null, autoPlay = false }: { id: string; dataset: RealDatasetSummary; apiPrefix: string; label?: RealDatasetLabel | null; autoPlay?: boolean }) {
  const [episode, setEpisode] = useState<RealDatasetEpisode | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void read<RealDatasetEpisode>(apiPrefix, `?episode=${encodeURIComponent(id)}`, controller.signal).then(value => {
      if (value.id !== id || value.datasetId !== dataset.id) throw new Error(say("The episode does not match the catalog. Refresh to try again.", "样本身份不一致，请刷新目录。"));
      if (!controller.signal.aborted) setEpisode(value);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : say("Could not load the episode.", "无法读取样本。")); });
    return () => controller.abort();
  }, [apiPrefix, id, dataset.id]);
  if (error) return <p className="reviewError" role="alert">{error}</p>;
  if (!episode) return <p className="reviewLoading">{say("Loading the episode…", "正在读取样本与相机…")}</p>;
  return <article className="realEpisode">
    <div className="episodeInstruction"><span>{say("Instruction", "Instruction · 任务指令")}</span><p className="reviewInstruction">{episode.instruction ? (label ? shortInstruction(label.code, episode.instruction) : episode.instruction) : say("No instruction recorded", "未记录任务指令")}</p></div>
    <EpisodePlayer key={`${dataset.id}:${episode.id}:${episode.metadataSha256}`} episode={episode} title={label ? `${label.sidebar} · ${label.platform} · ${episodeLabel(episode)}` : `${dataset.name} ${episode.name}`} autoPlay={autoPlay}/>
    <div className="realEpisodeFacts"><span>{episode.frames.toLocaleString()} {say("frames", "帧")}</span><span>{secondsLabel(episode.durationSeconds)}</span><span>{dataset.fps} FPS</span><span>{episode.media.length} {say("views", "路相机")}</span></div>
    {label && <details className="rawReviewDetails realEpisodeDetails"><summary>Details</summary><dl>
      <dt>Dataset</dt><dd>{dataset.name}</dd>
      <dt>Instruction</dt><dd>{episode.instruction || "Not recorded"}</dd>
      <dt>Episode</dt><dd>{episode.name}</dd>
      <dt>Format</dt><dd>{dataset.format}</dd>
    </dl></details>}
    {!!episode.warnings.length && <ul className="rawReviewWarnings">{episode.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
    {!STATIC_SITE && <details className="rawReviewDetails"><summary>样本与来源身份</summary><dl><dt>Dataset / schema</dt><dd>{dataset.id} · roboexam.{apiPrefix === "simulation-datasets" ? "simulation" : "real"}-datasets.v1</dd><dt>原始 episode</dt><dd>{episode.originalEpisodeId ?? "未记录"}</dd><dt>元数据 SHA-256</dt><dd>{episode.metadataSha256}</dd><dt>Camera views</dt><dd>{episode.media.map(view => `${view.label} (${view.id})`).join(" · ") || "未提供"}</dd></dl></details>}
  </article>;
}

const simulationSplits: { id: SimulationSplitId; label: string; detail: string }[] = [
  { id: "training", label: "Training", detail: "训练集 · Policy + ACWM" },
  { id: "id", label: "ID", detail: "同分布评测" },
  { id: "visual", label: "Visual OOD", detail: "视觉域外" },
  { id: "semantic", label: "Semantic OOD", detail: "语义域外" },
  { id: "behavioral", label: "Behavioral OOD", detail: "行为域外" },
  { id: "failure", label: "Failure recovery", detail: "失败恢复" },
];

function splitDefinition(id: SimulationSplitId) {
  return simulationSplits.find(split => split.id === id)!;
}

/**
 * A simulation group the public snapshot carries no episode for: say so, say what the group is, and
 * point to the task design and to a group that can be watched, instead of an empty player.
 */
function NoPublicSample({ task, split, trainingOnline, onOpenDesign, onShowTraining }: {
  task: SimulationTaskSummary; split: SimulationTaskSplit; trainingOnline: boolean;
  onOpenDesign: (focus: ConditionId | null) => void; onShowTraining: () => void;
}) {
  const definition = splitDefinition(split.id);
  const condition = split.id === "training" ? null : taskDesignFor(task.id)?.conditions.find(item => item.id === split.id) ?? null;
  return <div className="simNoSample" role="status">
    <span className="simNoSampleIcon" aria-hidden="true"><VideoOff size={22}/></span>
    <div className="simNoSampleBody">
      <h4>No public sample for {definition.label} yet</h4>
      <p>{condition ? `This task has ${split.episodeCount} ${definition.label} evaluation cases; their videos are not on the public site yet.` : "The videos of this group are not on the public site yet."}</p>
      {condition && <div className="simNoSampleCondition"><strong>What {condition.label} changes</strong><p>{condition.rule}</p>
        {condition.specific.map(note => <p key={note.label}><b>{noteHeading(note)}.</b> {note.text}</p>)}</div>}
      <div className="simNoSampleActions">
        <button type="button" onClick={() => onOpenDesign(condition ? condition.id : null)} aria-haspopup="dialog"><BookOpen size={16}/>{condition ? `How ${condition.short} is built for this task` : "Read the task design"}</button>
        {trainingOnline && split.id !== "training" && <button type="button" onClick={onShowTraining}><Play size={15}/>Watch the Training sample</button>}
      </div>
    </div>
  </div>;
}

function DatasetWorkspace({ dataset, revision, apiPrefix, mode, simulation, autoPlay = false }: {
  dataset: RealDatasetSummary; revision: number; apiPrefix: string; mode: BrowserMode; autoPlay?: boolean;
  simulation?: { task: SimulationTaskSummary; split: SimulationTaskSplit; trainingOnline: boolean; onOpenDesign: (focus: ConditionId | null) => void; onShowTraining: () => void };
}) {
  const [data, setData] = useState<DatasetEntries | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const simulationTaskId = simulation?.task.id ?? "";
  // the public site names real-robot datasets by task, scene and platform; the raw name moves to Details
  const label = STATIC_SITE && mode === "real" ? realDatasetLabel(dataset) : null;
  useEffect(() => {
    const controller = new AbortController();
    const task = simulationTaskId ? `&task=${encodeURIComponent(simulationTaskId)}` : "";
    void read<DatasetEntries>(apiPrefix, `?dataset=${encodeURIComponent(dataset.id)}${task}`, controller.signal).then(value => {
      if (value.dataset.id !== dataset.id) throw new Error(say("The dataset does not match the catalog. Refresh to try again.", "数据集身份不一致，请刷新目录。"));
      if (!controller.signal.aborted) { setData(value); setError(""); }
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : say("Could not load the dataset.", "无法读取数据集。")); });
    return () => controller.abort();
  }, [apiPrefix, dataset.id, revision, simulationTaskId]);
  if (error) return <p className="reviewError" role="alert">{error}</p>;
  const episodes = data?.episodes.filter(row => `${row.name} ${STATIC_SITE ? episodeLabel(row) : ""} ${row.instruction} ${row.originalEpisodeId ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const episode = episodes.find(row => row.id === selectedId) ?? episodes[0];
  const index = episode ? episodes.indexOf(episode) : -1;
  const split = simulation ? splitDefinition(simulation.split.id) : null;
  // the static site carries a few sample episodes per group, so its counts come from the catalog
  const visibleFrames = STATIC_SITE ? undefined : data?.episodes.reduce((sum, row) => sum + row.frames, 0);
  const visibleEpisodes = (STATIC_SITE ? undefined : data?.episodes.length) ?? simulation?.split.episodeCount ?? dataset.episodeCount;
  // the public snapshot leaves some groups without a sample episode: no search, no empty player
  const noPublicSample = STATIC_SITE && !!data && !data.episodes.length;
  return <section className="rawReviewPanel realDatasetPanel" aria-label={mode === "simulation" ? say("Simulation episodes", "Simulation 样本浏览") : say("Real-robot episodes", "Real & Ego 样本浏览")}>
    <div className="rawReviewHeading">{label ? <div className="realDatasetTitle"><h3>{label.task}</h3><span className="realDatasetChips"><b>{label.scene}</b><b>{label.platform}</b></span></div> : <h3>{simulation?.task.name ?? dataset.name}</h3>}<span>{split ? (STATIC_SITE ? split.label : `${split.label} · ${split.detail}`) : dataset.kind === "ego" ? "Ego" : "Real robot"}{STATIC_SITE ? "" : ` · ${dataset.format}`}</span></div>
    {STATIC_SITE ? <div className="realDatasetFacts"><span>{visibleEpisodes.toLocaleString()} episodes</span>{data && <span>{noPublicSample ? "No public preview yet" : `${data.episodes.length} ${data.episodes.length === 1 ? "preview" : "previews"}`}</span>}<span>{dataset.cameras.length} views</span><span>{dataset.fps} fps</span></div>
    : <div className="realDatasetFacts"><span>{mode === "simulation" ? `Robot: ${dataset.robotType || "未记录"}` : `Robot / device: ${dataset.robotType || "未记录"}`}</span>{mode === "real" && <span>{dataset.taskCount.toLocaleString()} 个任务</span>}<span>{visibleEpisodes.toLocaleString()} 个 episode</span><span>{visibleFrames === undefined ? "正在统计帧数" : `${visibleFrames.toLocaleString()} 帧`}</span><span>{dataset.cameras.length} 路相机</span><span>{dataset.fps} FPS</span></div>}
    {!STATIC_SITE && <details className="rawReviewDetails realIdentity"><summary>目录来源与质量状态</summary><dl><dt>Dataset ID</dt><dd>{dataset.id}</dd><dt>Format / schema</dt><dd>{dataset.format} · {mode === "simulation" ? "roboexam.simulation-datasets.v1" : "roboexam.real-datasets.v1"}</dd><dt>可读性</dt><dd>{dataset.availability === "available" ? "Available" : "Unavailable"}</dd><dt>QC</dt><dd>未提供独立审核状态{dataset.warnings.length ? ` · ${dataset.warnings.length} 条目录提示` : ""}</dd></dl></details>}
    {!!dataset.warnings.length && <ul className="rawReviewWarnings">{dataset.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
    {!noPublicSample && <label className="realSearch"><Search size={17}/><span className="curatedSrOnly">{say("Search episodes", "搜索样本或任务指令")}</span><input type="search" placeholder={say("Search episodes or instructions…", "搜索样本或任务指令…")} value={query} onChange={event => setQuery(event.target.value)}/></label>}
    {!data ? <p className="reviewLoading">{say("Loading…", "正在读取数据集…")}</p> : noPublicSample && simulation
      ? <NoPublicSample task={simulation.task} split={simulation.split} trainingOnline={simulation.trainingOnline} onOpenDesign={simulation.onOpenDesign} onShowTraining={simulation.onShowTraining}/>
      : !episode ? <p className="reviewLoading">{noPublicSample ? "No sample episode from this dataset is online." : say("No matching episode.", "没有匹配的样本。")}</p> : <>
      <div className="reviewEpisodeControls"><label>{say("Episode", "选择样本")} <small>{index + 1} / {episodes.length}</small><select value={episode.id} onChange={event => setSelectedId(event.target.value)}>{episodes.map(row => <option key={row.id} value={row.id}>{STATIC_SITE ? episodeLabel(row) : `${row.name} · ${row.instruction}`}</option>)}</select></label>
        <div><button type="button" disabled={index <= 0} aria-label={say("Previous episode", `上一条 ${mode === "simulation" ? "Simulation" : "Real & Ego"} 样本`)} onClick={() => setSelectedId(episodes[index - 1].id)}><ChevronLeft size={18}/></button><button type="button" disabled={index >= episodes.length - 1} aria-label={say("Next episode", `下一条 ${mode === "simulation" ? "Simulation" : "Real & Ego"} 样本`)} onClick={() => setSelectedId(episodes[index + 1].id)}><ChevronRight size={18}/></button></div>
      </div>
      <Episode key={`${dataset.id}:${episode.id}:${data.version}`} id={episode.id} dataset={dataset} apiPrefix={apiPrefix} label={label} autoPlay={autoPlay}/>
    </>}
  </section>;
}

function DatasetBrowser({ embedded = false, mode }: {
  embedded?: boolean; mode: BrowserMode;
}) {
  const apiPrefix = mode === "simulation" ? "simulation-datasets" : "real-datasets";
  const [catalog, setCatalog] = useState<RealDatasetCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);
  const [revision, setRevision] = useState(0);
  const [kind, setKind] = useState<"all" | "robot" | "ego">("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [taskQuery, setTaskQuery] = useState("");
  const [taskTag, setTaskTag] = useState<ScenarioTag | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState(() =>
    typeof window === "undefined" ? "" : new URL(window.location.href).searchParams.get("task") ?? "");
  const [splitId, setSplitId] = useState<SimulationSplitId>("training");
  // links from the Overview: ?play=1 starts the first episode, ?dataset= picks a real dataset by name
  const [autoPlay, setAutoPlay] = useState(() => typeof window !== "undefined" && new URL(window.location.href).searchParams.get("play") === "1");
  const [datasetHint] = useState(() => typeof window === "undefined" ? "" : new URL(window.location.href).searchParams.get("dataset") ?? "");
  const [design, setDesign] = useState<{ taskId: string; focus: ConditionId | null } | null>(null);
  // the static site serves a sample of each group; which groups have one is read per task
  const [online, setOnline] = useState<{ taskId: string; counts: Partial<Record<SimulationSplitId, number>> } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function update(force = false) {
      setLoading(true);
      let delay = 30000;
      try {
        const value = await read<RealDatasetCatalog>(apiPrefix, force ? "?refresh=1" : "", controller.signal);
        const expectedSchema = mode === "simulation" ? "roboexam.simulation-datasets.v1" : "roboexam.real-datasets.v1";
        if (value.schemaVersion !== expectedSchema) throw new Error(say("The catalog version does not match.", "数据目录版本不一致。"));
        if (mode === "simulation" && !Array.isArray(value.simulationTasks)) throw new Error(say("The simulation task catalog version does not match.", "Simulation 任务目录版本不一致。"));
        if (controller.signal.aborted) return;
        delay = Math.max(1000, value.refreshSeconds * 1000) + 100;
        setCatalog(value); setError(""); setRevision(current => current + 1);
      } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : say("Could not load the catalog.", "无法读取目录。")); }
      finally { if (!controller.signal.aborted) { setLoading(false); if (!STATIC_SITE) timer = setTimeout(() => { void update(); }, delay); } }
    }
    void update(request > 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [apiPrefix, mode, request]);
  // RoboExam has no egocentric data: the public site lists real-robot datasets only
  const allDatasets = (catalog?.datasets ?? []).filter(row => !STATIC_SITE || row.kind !== "ego");
  const simulationTasks = catalog?.simulationTasks ?? [];
  const filteredTasks = simulationTasks.filter(task =>
    `${task.name} ${task.id}`.toLowerCase().includes(taskQuery.trim().toLowerCase()) && (!taskTag || taskTagsFor(task.id).includes(taskTag)));
  const activeTask = simulationTasks.find(task => task.id === selectedTaskId) ?? simulationTasks[0];
  const activeSplit = activeTask?.splits.find(split => split.id === splitId) ?? activeTask?.splits[0];
  const listLabel = (row: RealDatasetSummary) => STATIC_SITE ? realDatasetLabel(row) : null;
  const datasets = allDatasets.filter(row => (kind === "all" || row.kind === kind) &&
      `${row.name} ${row.robotType} ${listLabel(row)?.sidebar ?? ""} ${listLabel(row)?.platform ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const dataset = mode === "simulation"
    ? allDatasets.find(row => row.id === activeSplit?.datasetId)
    : datasets.find(row => row.id === selectedId) ?? (datasetHint ? datasets.find(row => row.name.includes(datasetHint)) : undefined) ?? datasets[0];
  const episodeCount = allDatasets.reduce((sum, row) => sum + row.episodeCount, 0);
  useEffect(() => {
    if (!STATIC_SITE || mode !== "simulation" || !activeTask) return;
    const controller = new AbortController();
    const taskId = activeTask.id;
    void Promise.all(activeTask.splits.map(split =>
      read<DatasetEntries>(apiPrefix, `?dataset=${encodeURIComponent(split.datasetId)}&task=${encodeURIComponent(taskId)}`, controller.signal)
        .then(value => [split.id, value.episodes.length] as const, () => null)))
      .then(rows => { if (!controller.signal.aborted) setOnline({ taskId, counts: Object.fromEntries(rows.filter(row => row !== null)) }); });
    return () => controller.abort();
  }, [apiPrefix, mode, activeTask]);
  const onlineCounts = online && online.taskId === activeTask?.id ? online.counts : null;
  function chooseTask(taskId: string) {
    setSelectedTaskId(taskId);
    setAutoPlay(false);
    const url = new URL(window.location.href);
    url.searchParams.set("task", taskId);
    url.searchParams.delete("episode");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
  return <div className={`reviewBoard realDatasetBrowser${mode === "simulation" ? " simulationDatasetBrowser" : ""}${embedded ? " datasetEmbedded" : ""}`}>
    {!embedded && <section className="reviewHero"><div><div className="reviewEyebrow"><Camera size={16}/>{mode === "simulation" ? "SIMULATION · TASK-FIRST" : "REAL ROBOT · EGOCENTRIC"}</div><h2>{mode === "simulation" ? "Simulation 数据" : "Real & Ego 数据"}</h2><p>{mode === "simulation" ? "按任务浏览 Training、ID、三类 OOD 与失败恢复样本，同步回放三路相机和机器人动作。" : "浏览真实机器人示范与第一视角记录，查看任务指令、样本时长和已有相机画面。"}</p><span>{mode === "simulation" ? "24 tasks · 100 training + 25 evaluation episodes per task" : "Real robot demonstrations · Egocentric recordings"}</span></div>
      <div className="reviewStats"><div><strong>{mode === "simulation" ? catalog?.simulationTasks?.length ?? "—" : catalog?.datasets.length ?? "—"}</strong><small>{mode === "simulation" ? "任务" : "数据集"}</small></div><div><strong>{catalog ? episodeCount.toLocaleString() : "—"}</strong><small>样本</small></div></div>
    </section>}
    {embedded ? <section className="datasetSummaryStrip" aria-label={mode === "simulation" ? "Simulation catalog summary" : say("Real-robot catalog summary", "Real and ego catalog summary")}>
      <div><strong>{mode === "simulation" ? catalog?.simulationTasks?.length ?? 24 : catalog ? allDatasets.length : "—"}</strong><span>{mode === "simulation" ? "Tasks" : "Datasets"}</span></div><div><strong>{catalog ? episodeCount.toLocaleString() : mode === "simulation" ? "3,000" : "—"}</strong><span>Episodes</span></div>
      <div className="datasetSummaryAction"><span role="status">{error || (catalog ? (STATIC_SITE ? (mode === "simulation" ? "One preview per task and condition is online" : "One preview per dataset is online") : `${mode === "simulation" ? "125 episodes / task · " : ""}扫描于 ${new Date(catalog.scannedAt).toLocaleString()}`) : say("Loading the catalog…", `正在读取 ${mode === "simulation" ? "Simulation" : "Real & Ego"} 目录…`))}</span>{!STATIC_SITE && <button type="button" disabled={loading} onClick={() => setRequest(current => current + 1)}><RefreshCw size={15}/>{loading ? "扫描中…" : "刷新"}</button>}</div>
    </section> : <div className="rawReviewRefresh"><span role="status">{error || (catalog ? `最近扫描：${new Date(catalog.scannedAt).toLocaleString()}` : `正在读取 ${mode === "simulation" ? "Simulation" : "Real & Ego"} 目录…`)}</span><button type="button" disabled={loading} onClick={() => setRequest(current => current + 1)}><RefreshCw size={15}/>{loading ? "扫描中…" : "刷新"}</button></div>}
    {mode === "real" && <div className="realDatasetFilters">{!STATIC_SITE && <div className="reportSwitch" aria-label="数据类型筛选">{([["all", "全部"], ["robot", "Real robot"], ["ego", "Ego"]] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}</div>}<label className="realSearch"><Search size={17}/><span className="curatedSrOnly">{say("Search datasets", "搜索 Real & Ego 数据集")}</span><input type="search" placeholder={say("Search datasets…", "搜索数据集…")} value={query} onChange={event => setQuery(event.target.value)}/></label></div>}
    {error ? <p className="reviewError" role="alert">{error}</p> : mode === "simulation" ? <div className="simulationTaskWorkspace">
      <aside className="simulationTaskRail">
        <div className="simulationTaskRailHeading"><span>{say("Tasks", "Task · 任务")}</span><strong>{simulationTasks.length || 24}</strong></div>
        <label className="realSearch"><Search size={16}/><span className="curatedSrOnly">{say("Search tasks", "搜索 Simulation 任务")}</span><input type="search" placeholder={say("Search tasks…", "搜索任务…")} value={taskQuery} onChange={event => setTaskQuery(event.target.value)}/></label>
        <div className="simTagFilter" role="group" aria-label="Filter tasks by capability">{BOARD_TAGS.map(tag => <button type="button" key={tag.id} aria-pressed={taskTag === tag.id} title={`${tag.label}: ${tag.rule}`} aria-label={`${tag.label} (${tag.scenes.length} tasks)`} onClick={() => setTaskTag(taskTag === tag.id ? null : tag.id)}><CapabilityIcon tag={tag.id} size={26}/></button>)}</div>
        {taskTag && <p className="simTagActive"><b>{BOARD_TAGS.find(tag => tag.id === taskTag)?.label}</b> · {filteredTasks.length} tasks<button type="button" onClick={() => setTaskTag(null)}>Clear</button></p>}
        <nav aria-label="Simulation tasks">{filteredTasks.map(task => <button type="button" key={task.id} aria-pressed={activeTask?.id === task.id} onClick={() => chooseTask(task.id)}><b>{String(task.sceneId + 1).padStart(2, "0")}</b><span><strong>{task.name}</strong><i className="simTaskTagIcons" aria-label={taskTagsFor(task.id).map(tagLabel).join(", ")}>{taskTagsFor(task.id).map(tag => <CapabilityIcon key={tag} tag={tag} size={18}/>)}</i>{!STATIC_SITE && <small>{task.episodeCount} episodes</small>}</span></button>)}</nav>
        {catalog && filteredTasks.length === 0 && <p>{say("No matching task.", "没有匹配的任务。")}</p>}
      </aside>
      <div className="simulationTaskStage">
        {activeTask && <header className="simulationTaskHeader"><div><span>Task {activeTask.sceneId + 1} of {simulationTasks.length}</span><h3>{activeTask.name}</h3>
          <ul className="simTaskTags" aria-label="Capability tags">{taskTagsFor(activeTask.id).map(tag => <li key={tag} title={BOARD_TAGS.find(item => item.id === tag)?.rule}><CapabilityIcon tag={tag} size={22}/>{tagLabel(tag)}</li>)}</ul></div>
          <div className="simTaskHeaderSide"><strong className="simTaskCount">{activeTask.episodeCount}<small>episodes</small></strong>
            <button type="button" className="simTaskDesignButton" aria-haspopup="dialog" onClick={() => setDesign({ taskId: activeTask.id, focus: null })}><BookOpen size={16}/>Task design</button></div></header>}
        {activeTask && <nav className="simulationSplitRail" aria-label={`${activeTask.name} data groups`}>{simulationSplits.map(definition => {
          const split = activeTask.splits.find(candidate => candidate.id === definition.id);
          const samples = onlineCounts?.[definition.id];
          return <button type="button" key={definition.id} disabled={!split} aria-pressed={activeSplit?.id === definition.id} onClick={() => { setSplitId(definition.id); setAutoPlay(false); }}><span><strong>{definition.label}</strong>{!STATIC_SITE ? <small>{definition.detail}</small> : samples !== undefined && <small className={samples ? "" : "simSplitNoSample"}>{samples ? `${samples} ${samples === 1 ? "preview" : "previews"} / ${split?.episodeCount ?? samples} episodes` : "No public preview"}</small>}</span><b>{split?.episodeCount ?? "—"}</b></button>;
        })}</nav>}
        {dataset && activeTask && activeSplit ? dataset.availability === "available"
          ? <DatasetWorkspace key={`${dataset.id}:${activeTask.id}:${activeSplit.id}`} dataset={dataset} revision={revision} apiPrefix={apiPrefix} mode={mode} autoPlay={autoPlay}
            simulation={{ task: activeTask, split: activeSplit, trainingOnline: !!onlineCounts?.training,
              onOpenDesign: focus => setDesign({ taskId: activeTask.id, focus }), onShowTraining: () => { setSplitId("training"); setAutoPlay(false); } }}/>
          : <p className="reviewLoading">{say("This group is temporarily unavailable. Refresh to try again.", "此数据分组暂时不可读，请稍后刷新。")}{dataset.warnings.join(" ")}</p>
          : <p className="reviewLoading">{catalog ? say("Preparing the task groups…", "正在建立任务分组…") : say("Loading the catalog…", "正在读取目录…")}</p>}
      </div>
    </div> : <div className="realDatasetWorkspace">
      <nav className="realDatasetList" aria-label={say("Real-robot datasets", "Real & Ego 数据集")}>{datasets.map(row => { const named = listLabel(row); return <button type="button" key={row.id} aria-pressed={dataset?.id === row.id} onClick={() => { setSelectedId(row.id); setAutoPlay(false); }}><strong>{named ? named.sidebar : row.name}</strong><span>{named ? named.platform : row.kind === "ego" ? "Ego" : "Real robot"} · {row.episodeCount.toLocaleString()} {say("episodes", "个样本")}</span>{!STATIC_SITE && <small>{row.format} · {row.cameras.length} 路相机{row.availability === "unavailable" ? " · 暂不可读" : ""}</small>}</button>; })}</nav>
      {dataset ? dataset.availability === "available" ? <DatasetWorkspace key={dataset.id} dataset={dataset} revision={revision} apiPrefix={apiPrefix} mode={mode} autoPlay={autoPlay}/> : <p className="reviewLoading">{say("This dataset is temporarily unavailable. Refresh to try again.", "此数据集暂时不可读，请稍后刷新。")}{dataset.warnings.join(" ")}</p> : <p className="reviewLoading">{catalog ? say("No matching dataset.", "没有匹配的数据集。") : say("Loading the catalog…", "正在读取目录…")}</p>}
    </div>}
    {mode === "simulation" && design && activeTask?.id === design.taskId && <TaskDesignDrawer key={`${design.taskId}:${design.focus ?? ""}`} task={activeTask}
      index={activeTask.sceneId} total={simulationTasks.length} apiPrefix={apiPrefix} online={onlineCounts} focus={design.focus}
      trainingDataset={allDatasets.find(row => row.id === activeTask.splits.find(split => split.id === "training")?.datasetId)} onClose={() => setDesign(null)}/>}
    {!!catalog?.warnings.length && <details className="rawReviewWarnings"><summary>{say(`Catalog notes (${catalog.warnings.length})`, `目录提示（${catalog.warnings.length}）`)}</summary><ul>{catalog.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></details>}
  </div>;
}

export function RealDatasetBrowser({ embedded = false }: { embedded?: boolean }) {
  return <DatasetBrowser embedded={embedded} mode="real"/>;
}

export function SimulationDatasetBrowser({ embedded = false }: { embedded?: boolean }) {
  return <DatasetBrowser embedded={embedded} mode="simulation"/>;
}
