"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { demoMediaUrl, heroWall } from "../data/home-demos";

// A faded wall of evaluation frames behind the page headings of Leaderboards and Datasets, after the
// leaderboard header of the Embodied First Exam site. It reuses the Overview hero's imagery: the
// four column posters of data/generated/hero-wall.json (already cached once the Overview has played),
// cut into their individual tiles. No video plays here; each lane is a strip of still frames that a
// CSS transform scrolls, tilted so the motion runs diagonally.

/**
 * Tile geometry of a hero-wall poster (scripts/build-hero-wall.py: 400 px wide, 225 px tiles on a
 * 12 px gap). A poster is frame 0 of its column video: "up" columns start on a tile edge, "down"
 * columns 4 px above one. We show the middle 208 px of each tile, which leaves a few pixels of slack
 * against that phase, and use the three tiles every poster shows whole.
 * These numbers (236 px pitch, 4 px phase) were measured on hero-wall-v1-20261108; re-check them if
 * scripts/build-hero-wall.py rebuilds the wall with a different layout.
 */
const POSTER_HEIGHT = 900;
const PITCH = 236;
const TILE = 224;
const CROP = 208;
const PHASE = { up: 0, down: -4 } as const;
const TILES_PER_POSTER = 3;

const LANES = 6;
const PER_LANE = 6;

type Tile = { key: string; src: string; position: string };

/** The posters' whole tiles in row order (T1, T2, T3, T4, T1, …), each as an object-position crop. */
function posterTiles(): Tile[] {
  return [...Array(TILES_PER_POSTER).keys()].flatMap((row) => heroWall.columns.map((column) => {
    const top = PHASE[column.direction] + row * PITCH + (TILE - CROP) / 2;
    return { key: `${column.track}-${row}`, src: demoMediaUrl(column.poster), position: `50% ${((100 * top) / (POSTER_HEIGHT - CROP)).toFixed(2)}%` };
  }));
}

/**
 * Lane i, slot j shows tile (2i + 5j) mod 12: a lane holds six different tiles, and the tiles above, below,
 * beside and diagonal to any tile come from other tracks (tiles alternate T1–T4, so index mod 4 is the track).
 */
function lanes(tiles: Tile[]) {
  return [...Array(LANES).keys()].map((lane) =>
    [...Array(PER_LANE).keys()].map((slot) => tiles[(lane * 2 + slot * 5) % tiles.length]));
}

/** `page` only tunes the wall's height to the heading it sits behind (board.css, .pageWall[data-page]). */
export function PageWall({ page }: { page: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // the lanes only move while the wall is on screen
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => { root.dataset.paused = entry.isIntersecting ? "false" : "true"; });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  const tiles = posterTiles();
  if (!tiles.length) return null;
  return <div className="pageWall" ref={ref} data-page={page} aria-hidden="true">
    <div className="pageWallPlane">
      {lanes(tiles).map((lane, index) => <div key={index} className={`pageWallLane ${index % 2 ? "isDown" : "isUp"}`}
        style={{ "--lane-delay": `${-index * 13}s` } as CSSProperties}>
        {/* the strip repeats once so the loop seams invisibly at -50% */}
        <div className="pageWallStrip">
          {[...lane, ...lane].map((tile, slot) => <span className="pageWallTile" key={`${tile.key}:${slot}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- crops of the cached hero posters; this static build has no image optimisation pipeline */}
            <img src={tile.src} alt="" width={400} height={POSTER_HEIGHT} loading="lazy" decoding="async" draggable={false}
              style={{ objectPosition: tile.position }}/>
          </span>)}
        </div>
      </div>)}
    </div>
  </div>;
}
