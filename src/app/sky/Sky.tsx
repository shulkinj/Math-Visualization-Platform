import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { clamp, TAU } from "./math";
import { Pen } from "./pen";
import { SCENES, type Scene } from "./scenes";
import { chooseScene, setSkyNow, useSky } from "./settings";
import "./sky.css";

/** The picture reaches 1 / MARGIN of the way to the canvas's edge. */
const MARGIN = 1.16;
/** How much of a second passes in the animation for each real one. */
const DRIFT = 0.6;
/** Scrolling this far, in pixels, pushes an animation along by a second. */
const PUSH = 130;
const FADE = 700;
/** How long a still or paused picture keeps drawing. The Mandelbrot set takes a few goes to work out. */
const SETTLE = 1500;
const IDS = SCENES.map((s) => s.id);

/** The math animation behind Learn, Practice and Play. Every other page is left alone, so that nothing competes with its math. */
export default function Sky() {
  const { pathname } = useLocation();
  return ["/", "/practice", "/play"].includes(pathname) ? <HomeSky /> : null;
}

/** Decoration only: it takes no clicks, and stays still for anyone who has asked their device for less motion. */
function HomeSky() {
  const sky = useSky();
  const id = chooseScene(IDS, sky);
  const scene = SCENES.find((s) => s.id === id)!;
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useStill();

  // The hidden link on the hill (HomeArt.tsx) needs to know what's showing.
  useEffect(() => {
    setSkyNow({ name: scene.name, wiki: scene.wiki });
    return () => setSkyNow(null);
  }, [scene]);

  // Kept outside React, because these change on every frame.
  const live = useRef({ scene, next: scene, clock: scene.still, fadeFrom: 0, scroll: 0, float: 0, wake: () => {} });
  useEffect(() => {
    const now = live.current;
    if (scene === now.next) return;
    now.next = scene;
    now.fadeFrom = performance.now();
    now.wake();
  }, [scene]);

  const stillScene = still ? scene : null; // redraws a still picture when the animation changes
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const now = live.current;

    const paint = (which: Scene, t: number) => {
      const sharp = Math.min(window.devicePixelRatio || 1, 1.75);
      const pixels = Math.round(el.clientWidth * sharp);
      if (pixels === 0) return; // not laid out yet
      if (el.width !== pixels) el.width = el.height = pixels;
      const r = pixels / 2 / MARGIN;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pixels, pixels);
      ctx.setTransform(r, 0, 0, r, pixels / 2, pixels / 2);
      ctx.save();
      ctx.lineCap = ctx.lineJoin = "round";
      which.draw(new Pen(ctx, sharp / r), t);
      ctx.restore();
    };

    if (stillScene) {
      const show = () => paint(stillScene, stillScene.still);
      show();
      const goes = setInterval(show, 30);
      const stop = setTimeout(() => clearInterval(goes), SETTLE);
      window.addEventListener("resize", show);
      return () => {
        clearInterval(goes);
        clearTimeout(stop);
        window.removeEventListener("resize", show);
      };
    }

    now.scroll = window.scrollY;
    let last = performance.now();
    let gap = 15;
    /** When paused, it draws until this time, then asks for no more frames until something changes. */
    let until = last + SETTLE;
    const run = (time: number) => {
      frame = !sky.paused || now.fadeFrom || time < until ? requestAnimationFrame(run) : 0;
      const passed = Math.min(100, time - last);
      if (time - last < gap) return;
      last = time;
      // Change animations by fading out and in again.
      let light = 1;
      if (now.fadeFrom) {
        const u = (time - now.fadeFrom) / FADE;
        if (u >= 1 && now.scene !== now.next) {
          now.scene = now.next;
          now.clock = now.scene.still;
        }
        light = clamp(Math.abs(u - 1));
        if (u >= 2) {
          now.fadeFrom = 0;
          until = time + SETTLE;
        }
      }
      if (!sky.paused) {
        now.clock += (passed / 1000) * DRIFT;
        now.float += passed / 1000;
        // Catches up with the scroll bar slowly, so a scroll is a push that dies away.
        now.scroll += (window.scrollY - now.scroll) * (1 - Math.exp(-passed / 420));
      }
      const before = performance.now();
      paint(now.scene, now.clock + now.scroll / PUSH);
      // A slow computer gets 30 pictures a second, evenly, instead of struggling for 60.
      gap = performance.now() - before > 11 ? 31 : 15;
      el.style.opacity = String(light);
      // It floats about a little, too.
      const f = now.float * TAU;
      el.style.transform = `translate(${(9 * Math.sin(f / 31)).toFixed(2)}px, ${(11 * Math.sin(f / 19)).toFixed(2)}px)`;
    };
    let frame = requestAnimationFrame(run);
    now.wake = () => {
      until = performance.now() + SETTLE;
      frame ||= requestAnimationFrame(run);
    };
    const { wake } = now;
    window.addEventListener("resize", wake);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", wake);
      now.wake = () => {};
    };
  }, [stillScene, sky.paused]);

  return (
    <div className="sky" aria-hidden="true">
      <canvas ref={canvas} data-scene={scene.id} />
    </div>
  );
}

/** Whether this device asks for less motion. */
function useStill() {
  const [still, setStill] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setStill(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return still;
}
