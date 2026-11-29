"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RealDatasetEntries, RealDatasetSummary, SimulationSplitId, SimulationTaskSummary } from "../data/real-datasets";
import { DATA_FACTS, DESIGN_SOURCES, noteHeading, SCORING, taskDesignFor, type ConditionId } from "../data/task-design";
import { dataUrl, STATIC_SITE } from "../static-site";
import { CapabilityIcon } from "./podium";

/** The instruction of the task's first Training episode (on the static site: its public sample). */
function useTrainingInstruction(apiPrefix: string, taskId: string, datasetId: string | undefined) {
  const key = `${datasetId ?? ""}:${taskId}`;
  const [loaded, setLoaded] = useState<{ key: string; text: string | null } | null>(null);
  useEffect(() => {
    if (!datasetId) return;
    const controller = new AbortController();
    fetch(dataUrl(`/api/${apiPrefix}?dataset=${encodeURIComponent(datasetId)}&task=${encodeURIComponent(taskId)}`), { signal: controller.signal })
      .then(response => response.ok ? response.json() as Promise<RealDatasetEntries> : null)
      .then(value => { if (!controller.signal.aborted) setLoaded({ key, text: value?.dataset.id === datasetId ? value.episodes[0]?.instruction || null : null }); })
      .catch(() => { if (!controller.signal.aborted) setLoaded({ key, text: null }); });
    return () => controller.abort();
  }, [apiPrefix, taskId, datasetId, key]);
  return !datasetId ? { done: true, text: null } : loaded?.key === key ? { done: true, text: loaded.text } : { done: false, text: null };
}

export type TaskDesignDrawerProps = {
  task: SimulationTaskSummary;
  index: number;
  total: number;
  trainingDataset: RealDatasetSummary | undefined;
  apiPrefix: string;
  /** Public sample episodes per group (static site only); null when unknown. */
  online: Partial<Record<SimulationSplitId, number>> | null;
  /** Open with this condition in view and expanded. */
  focus: ConditionId | null;
  onClose: () => void;
};

/**
 * A side panel explaining how a simulation task is designed: what it tests, its instruction, its data
 * and how each of the five evaluation conditions is built. It shows no model results on purpose.
 */
export function TaskDesignDrawer({ task, index, total, trainingDataset, apiPrefix, online, focus, onClose }: TaskDesignDrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const design = taskDesignFor(task.id);
  const training = task.splits.find(split => split.id === "training");
  const evaluation = task.splits.filter(split => split.id !== "training");
  const instruction = useTrainingInstruction(apiPrefix, task.id, training?.datasetId);
  const perCondition = new Set(evaluation.map(split => split.episodeCount));
  useEffect(() => {
    const node = dialog.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    return () => { node.close(); document.body.style.overflow = previousOverflow; opener?.focus(); };
  }, []);
  useEffect(() => {
    if (focus) document.getElementById(`task-design-${focus}`)?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [focus]);
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a click on the backdrop closes; Esc and the close button are the keyboard paths
    <dialog ref={dialog} className="taskDesignDialog" aria-labelledby="task-design-title" aria-describedby="task-design-summary"
      onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="taskDesignSheet">
        <header className="taskDesignTop">
          <div>
            <p className="taskDesignEyebrow">Task design · {String(index + 1).padStart(2, "0")} / {total}</p>
            <h2 id="task-design-title">{task.name}</h2>
            {design && <p className="taskDesignOrigin" data-origin={design.origin}>{design.provenance.label}</p>}
          </div>
          <button type="button" className="taskDesignClose" onClick={onClose} aria-label="Close task design"><X size={20}/></button>
        </header>
        {design ? <div className="taskDesignContent">
          <section className="taskDesignLead" id="task-design-summary">
            <p className="taskDesignRequirement">{design.requirement}.</p>
            <p>{design.provenance.text}</p>
            {design.rationale && <div className="taskDesignRationale"><strong>{design.rationale.theme}</strong><p>{design.rationale.text}</p></div>}
          </section>

          <section className="taskDesignSection" aria-labelledby="task-design-instruction">
            <h3 id="task-design-instruction">Instruction</h3>
            <blockquote className="taskDesignInstruction">{instruction.text ?? (instruction.done ? "Not recorded for this task." : "Loading…")}</blockquote>
            <p className="taskDesignNote">{STATIC_SITE ? "As given in the public Training sample. Wording can vary between episodes, and Semantic OOD cases rephrase it." : "As given in the first Training episode. Wording can vary between episodes, and Semantic OOD cases rephrase it."}</p>
          </section>

          <section className="taskDesignSection" aria-labelledby="task-design-tags">
            <h3 id="task-design-tags">What it tests</h3>
            <ul className="taskDesignTags">{design.tags.map(tag => <li key={tag.id}>
              <CapabilityIcon tag={tag.id} size={30}/>
              <div><strong>{tag.label}{tag.conditional && <em>Conditional</em>}</strong><p>{tag.rule}</p>{tag.conditional && <p className="taskDesignConditional">{tag.conditional}</p>}</div>
            </li>)}</ul>
          </section>

          <section className="taskDesignSection" aria-labelledby="task-design-data">
            <h3 id="task-design-data">Data</h3>
            <dl className="taskDesignFacts">
              {training && <div><dt>Training</dt><dd>{training.episodeCount.toLocaleString()} {DATA_FACTS.training}</dd></div>}
              {evaluation.length > 0 && <div><dt>Evaluation</dt><dd>{evaluation.reduce((sum, split) => sum + split.episodeCount, 0)} cases{perCondition.size === 1 ? `, ${[...perCondition][0]} under each of the ${evaluation.length} conditions below` : ""}.</dd></div>}
              {trainingDataset && <div><dt>Cameras</dt><dd>{trainingDataset.cameras.map(camera => camera.label).join(" · ")} · {trainingDataset.fps} fps</dd></div>}
              <div><dt>Robot</dt><dd>{DATA_FACTS.robot}</dd></div>
              <div><dt>Actions</dt><dd>{DATA_FACTS.actions}</dd></div>
            </dl>
          </section>

          <section className="taskDesignSection" aria-labelledby="task-design-conditions">
            <h3 id="task-design-conditions">Evaluation conditions</h3>
            <ol className="taskDesignConditions">{design.conditions.map(condition => {
              const split = task.splits.find(item => item.id === condition.id);
              const samples = online?.[condition.id];
              return <li key={condition.id} id={`task-design-${condition.id}`} data-focus={focus === condition.id || undefined}>
                <div className="taskDesignConditionHead">
                  <span>{condition.short}</span><strong>{condition.label}</strong>
                  <b>{split ? `${split.episodeCount} cases` : "—"}</b>
                </div>
                <p>{condition.rule}</p>
                {condition.specific.map(note => <div className="taskDesignSpecific" key={note.label}><strong>{noteHeading(note)}</strong><p>{note.text}</p>{note.note && <small>{note.note}</small>}</div>)}
                <details open={focus === condition.id || undefined}>
                  <summary>How these cases are built</summary>
                  <p><span>{condition.question}.</span> {condition.construction}</p>
                  <p className="taskDesignAcceptance"><span>Acceptance check.</span> {condition.acceptance}</p>
                </details>
                {STATIC_SITE && samples !== undefined && <p className={`taskDesignOnline${samples ? "" : " isMissing"}`}>{samples ? `${samples} public ${samples === 1 ? "sample" : "samples"} to watch` : "No public sample yet"}</p>}
              </li>;
            })}</ol>
          </section>

          <section className="taskDesignSection" aria-labelledby="task-design-scoring">
            <h3 id="task-design-scoring">How an episode is scored</h3>
            <dl className="taskDesignFacts">{SCORING.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.text}</dd></div>)}</dl>
          </section>

          <p className="taskDesignSource">Source: {DESIGN_SOURCES}</p>
        </div> : <p className="taskDesignContent taskDesignNote">No design notes are recorded for this task.</p>}
      </div>
    </dialog>
  );
}
