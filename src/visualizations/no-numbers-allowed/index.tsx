import { MotionConfig } from "motion/react";
import { useCallback, useState } from "react";
import { Stage, useStageFont } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { AnglePart, CirclesPart, EyePart, HalfPart, WalkPart, WhyPart, WidthPart } from "./Learn";
import meta from "./meta";
import { PARTS, S, type Part } from "./strings";
import "./styles.css";

const params = {
  part: { type: "select", label: S.params.part, default: "eye", options: PARTS, optionLabels: S.params.parts },
} as const;

type Props = VisualizationProps<typeof params>;

function NoNumbersAllowed(props: Props) {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Tour {...props} />
      </MotionConfig>
    </Stage>
  );
}

const PAGES = {
  eye: EyePart,
  circles: CirclesPart,
  why: WhyPart,
  width: WidthPart,
  half: HalfPart,
  walk: WalkPart,
  angle: AnglePart,
} as const satisfies Partial<Record<Part, unknown>>;

function Tour({ params: p, setParam, isLocked }: Props) {
  const font = useStageFont(36, 15);
  const [done, setDone] = useState<Part | null>(null);
  const at = PARTS.indexOf(p.part);
  const finish = useCallback(() => setDone(p.part), [p.part]);
  const go = (to: number) => setParam("part", PARTS[to]);
  const Page = p.part === "names" ? null : PAGES[p.part];
  return (
    <div className="nna-root" style={{ fontSize: font }}>
      <div className="nna-part" key={p.part}>
        {Page ? <Page onDone={finish} /> : <Names />}
      </div>
      {!isLocked("part") && (
        <nav className="nna-nav" aria-label="Parts">
          <button type="button" disabled={at === 0} onClick={() => go(at - 1)}>
            {S.back}
          </button>
          <span className="dim">{S.part(at)}</span>
          {at < PARTS.length - 1 && (
            <button type="button" className={done === p.part ? "primary" : ""} onClick={() => go(at + 1)}>
              {done === p.part ? S.next : S.skip}
            </button>
          )}
        </nav>
      )}
    </div>
  );
}

/** The names come last, each with what the student already did. */
function Names() {
  return (
    <div className="nna-names">
      <h2>{S.names.ask}</h2>
      <dl>
        {S.names.list.map(({ name, means, such }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              {means}
              <ul>
                {such.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
      <p className="nna-lesson">{S.names.close}</p>
    </div>
  );
}

export default defineVisualization({ meta, params, Component: NoNumbersAllowed });
