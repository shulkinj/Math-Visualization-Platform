/** Development only, at #/engine3d-lab. Tries out everything in core/engine3d and components/stage3d. */
import { useState } from "react";
import { Link } from "react-router";
import { lastDisposal } from "../../components/stage3d";
import { STANDALONE_ID } from "../common";
import { FourBoards, LoadTest } from "./Crowds";
import { PlannedGames } from "./PlannedGames";
import { OneBoard } from "./OneBoard";
import type { Settings } from "./settings";
import "./lab.css";

const TABS = { "One board": OneBoard, "Four boards": FourBoards, "Load test": LoadTest, "Planned games": PlannedGames };
type Tab = keyof typeof TABS;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export default function Engine3DLab() {
  const [tab, setTab] = useState<Tab>("One board");
  const [settings, setSettings] = useState<Settings>({ quality: "auto", renderer: "auto", calm: false });
  const [shown, setShown] = useState(true);
  const [report, setReport] = useState("");
  const change = (part: Partial<Settings>) => setSettings((old) => ({ ...old, ...part }));
  const Page = TABS[tab];

  /** Opens and closes the stage over and over, and says what the graphics card was left holding. */
  async function churn() {
    const left: number[] = [];
    for (let i = 0; i < 20; i++) {
      setReport(`Opening and closing: ${i + 1} of 20`);
      setShown(false);
      await pause(60);
      const held = lastDisposal();
      left.push((held?.geometries ?? 0) + (held?.textures ?? 0));
      setShown(true);
      await pause(180);
    }
    setReport(`Closed 20 times. Left behind: ${Math.max(...left)} geometries and textures.`);
  }

  return (
    <div className="viewer lab3d">
      <header className="app-header">
        {!STANDALONE_ID && (
          <Link className="app-back" to="/">
            ← Home
          </Link>
        )}
        <h1>3D engine lab</h1>
        <nav className="row">
          {(Object.keys(TABS) as Tab[]).map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <label className="row">
          Quality
          <select value={settings.quality} onChange={(e) => change({ quality: e.target.value as Settings["quality"] })}>
            {["auto", "low", "medium", "high"].map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={settings.renderer === "2d"}
            onChange={(e) => change({ renderer: e.target.checked ? "2d" : "auto" })}
          />
          2D fallback
        </label>
        <label className="row">
          <input type="checkbox" checked={settings.calm} onChange={(e) => change({ calm: e.target.checked })} />
          Reduced motion
        </label>
        <button onClick={() => void churn()}>Open and close 20 times</button>
      </header>
      {report && (
        <p className="viewer-prompt" data-testid="report">
          {report}
        </p>
      )}
      <div className="viewer-body">{shown && <Page key={tab} settings={settings} />}</div>
    </div>
  );
}
