"use client";
/* eslint-disable @next/next/no-img-element -- pre-sized static WebP figure; this static build has no image optimisation pipeline */

// A paper figure read one module at a time: a spotlight moves across the unchanged figure, a step
// list names each module, and a caption explains it. The tour plays by itself while on screen
// (stopping for good once the reader picks a step) and stays put under reduced motion. Below
// 980 px the stage zooms into the active module instead, because the whole figure is unreadable there.
import { ArrowUpRight, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** A module of the figure as fractions of its width and height. */
export type FigureRect = { x: number; y: number; w: number; h: number };
export type FigureStep = {
  id: string;
  /** Short step label, e.g. "T1 · Embodied agency". */
  label: string;
  /** Optional badge before the label (a track id or a step number). */
  badge?: ReactNode;
  title: string;
  body: string;
  rect: FigureRect;
  action?: { label: string; onClick: () => void };
};

const STEP_MS = 6000;

export function FigureTour({ image, width, height, alt, steps, caption, label, title }: {
  image: string; width: number; height: number; alt: string;
  steps: FigureStep[]; caption: ReactNode; label: string; title?: string;
}) {
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  // "auto" plays while on screen; "paused" by the reader's button; "manual" once they pick a step
  const [mode, setMode] = useState<"auto" | "paused" | "manual">("auto");
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(motion.matches);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.45 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const playing = mode === "auto" && inView && !reduced;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setActive((index) => (index + 1) % steps.length), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, active, steps.length]);

  // on narrow screens the step strip scrolls sideways: keep the active step in it
  useEffect(() => {
    const list = tabs.current;
    const tab = list?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: Math.max(0, tab.offsetLeft - 20), behavior: reduced ? "auto" : "smooth" });
  }, [active, reduced]);

  const pick = useCallback((index: number) => { setActive(index); setMode("manual"); }, []);
  const step = steps[active];
  const box = (rect: FigureRect): CSSProperties => ({ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` });
  // the zoomed stage: the module fills the frame, so the image is scaled by 1 / module size
  const zoom: CSSProperties = {
    aspectRatio: `${step.rect.w * width} / ${step.rect.h * height}`,
  };
  const zoomImage: CSSProperties = {
    width: `${100 / step.rect.w}%`,
    left: `${(-100 * step.rect.x) / step.rect.w}%`,
    top: `${(-100 * step.rect.y) / step.rect.h}%`,
  };

  return <section ref={root} className={`figureTour ${playing ? "isPlaying" : ""}`} aria-label={label} style={{ ["--tour-ms" as string]: `${STEP_MS}ms` }}>
    {title && <h3 className="tourTitle">{title}</h3>}
    <div className="tourSteps" ref={tabs} role="tablist" aria-label={`${label}: modules`}>
      {steps.map((item, index) => <button key={item.id} type="button" role="tab" aria-selected={index === active} aria-controls={`${item.id}-panel`}
        id={`${item.id}-tab`} className={index === active ? "active" : ""} onClick={() => pick(index)}>
        {item.badge && <span className="tourBadge">{item.badge}</span>}
        <span className="tourLabel">{item.label}</span>
        {index === active && playing && <i className="tourProgress" key={`${item.id}:${active}`} aria-hidden="true"/>}
      </button>)}
      {!reduced && <button type="button" className="tourPlay" onClick={() => setMode(playing ? "paused" : "auto")} aria-label={playing ? "Pause the tour" : "Play the tour"}>
        {playing ? <Pause size={16}/> : <Play size={16}/>}
      </button>}
    </div>

    <div className="tourStage">
      <div className="tourWhole">
        <img src={image} width={width} height={height} alt={alt} loading="lazy" decoding="async"/>
        {steps.map((item, index) => <button key={item.id} type="button" className="tourHotspot" style={box(item.rect)} tabIndex={-1}
          aria-hidden="true" onClick={() => (index === active && item.action ? item.action.onClick() : pick(index))}/>)}
        <span className="tourSpot" style={box(step.rect)} aria-hidden="true"/>
      </div>
      <div className="tourZoom" style={zoom}>
        <img src={image} width={width} height={height} alt="" aria-hidden="true" loading="lazy" decoding="async" style={zoomImage}/>
      </div>
    </div>

    <div className="tourCaption" role="tabpanel" id={`${step.id}-panel`} aria-labelledby={`${step.id}-tab`} aria-live="polite" key={step.id}>
      <h3>{step.title}</h3>
      <p>{step.body}</p>
      {step.action && <button type="button" className="tourAction" onClick={step.action.onClick}>{step.action.label}<ArrowUpRight size={16} aria-hidden="true"/></button>}
    </div>
    <p className="tourNote">{caption}</p>
  </section>;
}
