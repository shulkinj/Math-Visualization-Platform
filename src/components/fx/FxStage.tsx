import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { C, MANIM } from "../../theme/colors";
import { FxContext, type Fx } from "./context";
import "./fx.css";

/**
 * One canvas for every particle on the page, so a big moment costs one layer however many sparks fly.
 * It draws only while something is moving. `calm` (or the device's reduced-motion setting) turns off
 * particles, drifting backgrounds and shakes; the content itself never depends on them.
 */
const MAX_PARTICLES = 60;
const GOLD = [C.YELLOW, C.GOLD, MANIM.GOLD_A, C.WHITE];
const PARTY = [C.BLUE, C.GREEN, C.GOLD, C.RED, MANIM.PURPLE_A, C.TEAL];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  size: number;
  life: number;
  age: number;
  fall: number;
  color: string;
}

const QUERY = "(prefers-reduced-motion: reduce)";
function usePrefersCalm() {
  const [calm, setCalm] = useState(() => matchMedia(QUERY).matches);
  useEffect(() => {
    const m = matchMedia(QUERY);
    const update = () => setCalm(m.matches);
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return calm;
}

function createEngine() {
  let canvas: HTMLCanvasElement | null = null;
  let live: Particle[] = [];
  let frame = 0;
  let last = 0;

  const draw = (now: number) => {
    const g = canvas?.getContext("2d");
    frame = 0;
    if (!canvas || !g) return void (live = []);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    g.clearRect(0, 0, canvas.width, canvas.height);
    live = live.filter((p) => (p.age += dt) < p.life);
    for (const p of live) {
      p.vy += p.fall * dt;
      p.vx *= 1 - 1.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.save();
      g.globalAlpha = Math.min(1, 2 * (1 - p.age / p.life));
      g.translate(p.x, p.y);
      g.rotate(p.spin * p.age);
      g.fillStyle = p.color;
      g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      g.restore();
    }
    if (live.length) frame = requestAnimationFrame(draw);
  };

  return {
    add(more: Particle[]) {
      if (!canvas) return;
      // The canvas is only as sharp as the page's own pixels: sparks don't need more, and it costs a lot.
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
      }
      live = [...live, ...more].slice(-MAX_PARTICLES);
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    },
    attach(to: HTMLCanvasElement | null) {
      canvas = to;
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      live = [];
    },
  };
}

// Looks only: nothing in a game depends on where a spark goes.
const between = (a: number, b: number) => a + Math.random() * (b - a);

export function FxStage({
  calm: asked = false,
  className = "",
  children,
}: {
  calm?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = usePrefersCalm() || asked;
  const [engine] = useState(() => createEngine());
  useEffect(() => {
    engine.attach(canvas.current);
    return () => engine.stop();
  }, [engine]);
  useEffect(() => {
    if (calm) engine.stop();
  }, [calm, engine]);

  const fx = useMemo<Fx>(
    () => ({
      calm,
      burst(from, { count = 16, colors = "gold", speed = 320 } = {}) {
        const to = canvas.current?.getBoundingClientRect();
        if (calm || !from || !to) return;
        const r = from.getBoundingClientRect();
        const palette = colors === "gold" ? GOLD : colors === "party" ? PARTY : colors;
        engine.add(
          Array.from({ length: count }, (_, i) => {
            const a = (i / count) * 2 * Math.PI + between(-0.2, 0.2);
            const v = between(0.4, 1) * speed;
            return {
              x: r.x + r.width / 2 - to.x,
              y: r.y + r.height / 2 - to.y,
              vx: v * Math.cos(a) * 1.5,
              vy: v * Math.sin(a) - speed / 3,
              spin: between(-9, 9),
              size: between(6, 13),
              life: between(0.6, 1.2),
              age: 0,
              fall: 620,
              color: palette[i % palette.length],
            };
          }),
        );
      },
      confetti() {
        const c = canvas.current;
        if (calm || !c) return;
        engine.add(
          Array.from({ length: MAX_PARTICLES }, (_, i) => ({
            x: between(0, c.clientWidth),
            y: between(-c.clientHeight * 0.5, 0),
            vx: between(-40, 40),
            vy: between(60, 140),
            spin: between(-5, 5),
            size: between(8, 16),
            life: between(3.5, 6),
            age: 0,
            fall: 40,
            color: PARTY[i % PARTY.length],
          })),
        );
      },
    }),
    [calm, engine],
  );

  return (
    <FxContext value={fx}>
      <div className={`fx-stage ${calm ? "fx-calm" : ""} ${className}`}>
        {children}
        <canvas ref={canvas} className="fx-canvas" aria-hidden="true" />
      </div>
    </FxContext>
  );
}
