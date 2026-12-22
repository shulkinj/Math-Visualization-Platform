import { MotionConfig } from "motion/react";
import { useCallback, useMemo, useState } from "react";
import { Stage, useStageSize } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { AddPanel } from "./AddPanel";
import { FlipPanel } from "./FlipPanel";
import { parseList, type Found, type Num, type Tab } from "./logic";
import meta from "./meta";
import { MultiplyPanel } from "./MultiplyPanel";
import { Notebook } from "./Notebook";
import "./styles.css";

const TABS = ["add", "multiply", "flip"] as const;
const TAB_LABELS = { add: "Back to 0", multiply: "Back to 1", flip: "Flip machine" };
const ADD_NUMBERS = "3, -4, 2/3, 5, -3/2";
const MULTIPLY_NUMBERS = "3, 1/2, 2/3, 5/4, -2, 0";
const FLIP_NUMBERS = "2/3, 4, -1/2, 1/5, 1, 0";

const listHint = "Separate with commas. Whole numbers and fractions, with tops and bottoms up to 6.";
const params = {
  tab: { type: "select", label: "Page", default: "add", options: TABS, optionLabels: TAB_LABELS },
  addNumbers: { type: "text", label: "Back to 0: starting numbers", default: ADD_NUMBERS, hint: listHint },
  multiplyNumbers: { type: "text", label: "Back to 1: starting numbers", default: MULTIPLY_NUMBERS, hint: listHint },
  flipNumbers: { type: "text", label: "Flip machine: starting numbers", default: FLIP_NUMBERS, hint: listHint },
  allowOwn: { type: "boolean", label: "Let students choose their own numbers", default: true },
  showNudge: { type: "boolean", label: "Offer nudges", default: true },
  showNames: {
    type: "boolean",
    label: "Introduce the words",
    default: true,
    hint: "Opposite and reciprocal, once students have found an example or two.",
  },
} as const;

type Props = VisualizationProps<typeof params>;

function WaysBack(props: Props) {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Activity {...props} />
      </MotionConfig>
    </Stage>
  );
}

function Activity({ params: p, setParam, isLocked }: Props) {
  const { height } = useStageSize();
  const tab: Tab = (TABS as readonly string[]).includes(p.tab) ? p.tab : "add";
  const [homes, setHomes] = useState<{ add: Num[]; multiply: Num[] }>({ add: [], multiply: [] });
  const [found, setFound] = useState<Found>({});
  const text = tab === "add" ? p.addNumbers : tab === "multiply" ? p.multiplyNumbers : p.flipNumbers;
  const fallback = tab === "add" ? ADD_NUMBERS : tab === "multiply" ? MULTIPLY_NUMBERS : FLIP_NUMBERS;
  const numbers = useMemo(() => parseList(text, fallback), [text, fallback]);

  // Keep the first example of each discovery: it's the one the student made.
  const onFound = useCallback((f: Found) => setFound((old) => ({ ...f, ...old })), []);
  const shared = { numbers, allowOwn: p.allowOwn, showNudge: p.showNudge, onFound };
  const addHome = (which: "add" | "multiply") => (x: Num) => setHomes((h) => ({ ...h, [which]: [...h[which], x] }));

  return (
    <div className="wb-root" style={{ fontSize: Math.max(11, height / 33) }}>
      <div className="wb-page">
        {!isLocked("tab") && (
          <div className="wb-tabs" role="tablist" aria-label="Pages">
            {TABS.map((id) => (
              <button
                key={id}
                role="tab"
                aria-selected={id === tab}
                className={id === tab ? "active" : ""}
                onClick={() => setParam("tab", id)}
              >
                {TAB_LABELS[id]}
              </button>
            ))}
          </div>
        )}
        {tab === "add" ? (
          <AddPanel key={text} {...shared} homes={homes.add} onHome={addHome("add")} />
        ) : tab === "multiply" ? (
          <MultiplyPanel key={text} {...shared} homes={homes.multiply} onHome={addHome("multiply")} />
        ) : (
          <FlipPanel key={text} {...shared} />
        )}
      </div>
      <Notebook tab={tab} homes={tab === "flip" ? [] : homes[tab]} found={found} names={p.showNames} />
    </div>
  );
}

export default defineVisualization({ meta, params, Component: WaysBack });
