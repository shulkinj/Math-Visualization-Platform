/** Plays a reveal in step with the game's clock, and says which part is showing, for the words, sounds and camera. */
import { useEffect, useMemo, useState } from "react";
import { boxAround, type BoardCamera } from "../../components/board";
import { play } from "../../components/fx";
import type { ShowScene } from "./atlas";
import { DUEL_FLOOD } from "./atlas";
import { pointAt, scoresOf, type Land } from "./map";
import { readClaim, readLand, readZone } from "./read";
import { applyRound, resolveRound } from "./resolve";
import { planShow } from "./show";
import type { Common } from "./views";

export type Part = "draw" | "wash" | "flash" | "contest" | "settle" | "boom" | "done";
export interface Beat {
  part: Part;
  /** Which spotlight, when the part is a contest. */
  n: number;
  /** The contest has been decided. */
  won: boolean;
}

export interface LiveShow extends ShowScene {
  after: Land;
  /** Each group's score once the land has settled. */
  scores: number[];
  beat: Beat;
}

const START: Beat = { part: "draw", n: 0, won: false };

function beatAt({ show }: ShowScene, t: number): Beat {
  const n = show.contests.findIndex((c) => t >= c.from && t < c.to);
  if (n >= 0) return { part: "contest", n, won: t >= show.contests[n].from + DUEL_FLOOD.from };
  const part: Part =
    t >= show.settle.to && t >= show.boom.to ? "done"
    : show.boom.to > show.boom.from && t >= show.boom.from ? "boom"
    : t >= show.settle.from ? "settle"
    : show.flash.to > show.flash.from && t >= show.flash.from ? "flash"
    : t >= show.wash.from ? "wash"
    : "draw"; // prettier-ignore
  return { part, n: 0, won: false };
}

/** Milliseconds into a reveal: from the host's timer if there is one, or counted here, stopping for a pause. */
class Clock {
  private ran = 0;
  private last = 0;
  private paused = false;
  private remaining: (() => number | null) | undefined;
  update(remaining: (() => number | null) | undefined, paused: boolean) {
    this.count();
    this.remaining = remaining;
    this.paused = paused;
  }
  private count() {
    const now = performance.now();
    if (this.last && !this.paused) this.ran += now - this.last;
    this.last = now;
  }
  /** `from` is the count when the reveal began. */
  read(end: number, from: number) {
    this.count();
    return end - (this.remaining?.() ?? end - (this.ran - from));
  }
  begin() {
    this.count();
    return this.ran;
  }
}

/** `remaining` ties it to the host's timer. Without it, the show runs from when it first appeared. */
export function useShow(view: Common, remaining: (() => number | null) | undefined, paused: boolean): LiveShow | null {
  const claims = view.phase === "resolve" ? view.claims?.join() : undefined;
  const [time] = useState(() => new Clock());
  useEffect(() => time.update(remaining, paused));
  const made = useMemo(() => {
    if (claims === undefined) return null;
    const land = readLand(view);
    const zone = readZone(view.zone);
    const played = (view.claims ?? []).map((c) => readClaim(view, c));
    const r = resolveRound(land, zone, played);
    const show = planShow(r, !!zone);
    const after: Land = { half: land.half, ...applyRound(land, r) };
    let from: number | null = null;
    const clock = () => time.read(show.end, (from ??= time.begin()));
    return { r, show, claims: played, after, scores: scoresOf(after, view.groups.length), clock };
    // The map and zone can't change while the claims are showing.
  }, [claims, view.round, time]); // oxlint-disable-line react-hooks/exhaustive-deps

  const [beat, setBeat] = useState<Beat>(START);
  useEffect(() => {
    if (!made) return;
    const look = () => {
      const b = beatAt(made, made.clock());
      setBeat((a) => (a.part === b.part && a.n === b.n && a.won === b.won ? a : b));
    };
    look();
    const t = setInterval(look, 50);
    return () => clearInterval(t);
  }, [made]);
  return useMemo(() => made && { ...made, beat }, [made, beat]);
}

/** Sounds, and the camera easing in on whatever matters. */
/** How much of the map's top the contest's card hides. It has just been drawn when this is asked. */
const coveredBy = () => (document.querySelector(".lg-duel")?.getBoundingClientRect().height ?? 0) + 20;

export function useDirector(live: LiveShow | null, camera: BoardCamera) {
  const beat = live?.beat;
  useEffect(() => {
    if (!live || !beat) return;
    const { r, show, claims, after } = live;
    switch (beat.part) {
      case "draw":
        camera.follow(null, 500);
        if (claims.length) play("pen");
        break;
      case "wash":
        play("whoosh");
        break;
      case "flash":
        play("heartbeat");
        break;
      case "contest": {
        const c = r.contests[show.contests[beat.n].contest];
        if (beat.won) {
          if (c.winner === null) play("shrug");
          else {
            play("stamp");
            play("ripple", beat.n);
          }
          break;
        }
        play("tick");
        const cells = c.cells.map((i) => pointAt(after.half, i));
        camera.follow(boxAround([...cells, ...c.claims.slice(0, 3).map((k) => claims[k].anchor)], 2), 650, coveredBy());
        break;
      }
      case "settle":
        camera.follow(null, 800);
        play(r.taken.length ? "ripple" : "shrug", 2);
        break;
      case "boom":
        play("coin", 3);
        break;
      case "done":
        if (r.taken.length) play("ding");
    }
    // Once for each part, whatever else changes.
  }, [live?.r, beat, camera]); // oxlint-disable-line react-hooks/exhaustive-deps
}
