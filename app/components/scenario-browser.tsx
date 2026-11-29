"use client";

import { Database, Video } from 'lucide-react';
import { useState } from 'react';
import { RealDatasetBrowser, SimulationDatasetBrowser } from './real-dataset-browser';
import { homeDemos } from '../data/home-demos';
import { PAPER_DEMOS_PER_TASK } from '../data/paper-results';
import { STATIC_SITE } from '../static-site';

export function ScenarioBrowser() {
  // ?source=real (from the Overview's real-robot clips) opens the real-robot view.
  // RoboExam has no egocentric data, so the public site names and counts real-robot datasets only.
  const [view, setView] = useState<'episodes' | 'real'>(() => typeof window !== 'undefined' && new URL(window.location.href).searchParams.get('source') === 'real' ? 'real' : 'episodes');
  return <div className="scenarioBrowser">
    <nav className="datasetSourceNav" aria-label="Dataset source">
      <button type="button" className={view === 'episodes' ? 'active' : ''} aria-pressed={view === 'episodes'} onClick={() => setView('episodes')}>
        <span className="datasetSourceIcon"><Database size={17}/></span><span><strong>Simulation</strong>{!STATIC_SITE && <small>Tasks, episodes &amp; actions</small>}</span>
        <b>24 tasks</b>
      </button>
      <button type="button" className={view === 'real' ? 'active' : ''} aria-pressed={view === 'real'} onClick={() => setView('real')}>
        <span className="datasetSourceIcon"><Video size={17}/></span><span><strong>{STATIC_SITE ? 'Real robot' : 'Real & Ego'}</strong>{!STATIC_SITE && <small>Camera + action replay</small>}</span><b>{STATIC_SITE ? `${homeDemos.totals.datasets} datasets` : '2 sources'}</b>
      </button>
    </nav>
    <div className="datasetSourceContext">
      <div><span>{view === 'episodes' ? 'SIMULATION DATA' : 'PHYSICAL DATA'}</span>
        <h2>{view === 'episodes' ? 'Task-aligned simulation episodes' : STATIC_SITE ? 'Real-robot episodes' : 'Real & ego episodes'}</h2></div>
      <p>{view === 'episodes'
        ? STATIC_SITE ? `Pick a task to read its design and watch a Training sample. Each task has ${PAPER_DEMOS_PER_TASK} Training demonstrations and 25 evaluation cases: five each for ID, Visual, Semantic and Behavioral OOD, and Failure recovery.` : 'Pick a task to watch its 100 Training episodes and five episodes from each ID, OOD and Failure recovery group.'
        : STATIC_SITE ? 'Replay the robot cameras together with the recorded actions.' : 'Replay robot and egocentric cameras together with the recorded actions.'}</p>
    </div>
    {view === 'real' ? <RealDatasetBrowser embedded/> : <SimulationDatasetBrowser embedded/>}
  </div>;
}
