import { Link } from "react-router";
import { Tex } from "../components/Tex";
import { listVisualizations } from "../core/registry";
import type { VisualizationMeta } from "../core/types";

/** Only where class mode is set up (`npm run deploy:staging`), so guests elsewhere aren't sent to a dead end. */
const SHOW_SIGN_IN = import.meta.env.DEV || import.meta.env.VITE_CLASS_MODE === "1";

/** Teacher home: every registered visualization, grouped by topic. */
export function Gallery() {
  const byTopic = new Map<string, VisualizationMeta[]>();
  for (const m of listVisualizations()) {
    byTopic.set(m.topic, [...(byTopic.get(m.topic) ?? []), m]);
  }

  return (
    <div className="gallery">
      <header className="gallery-header">
        <h1>Math Visualizations</h1>
        {/* Student sign-in will go beside this once it exists. */}
        {SHOW_SIGN_IN && (
          <Link className="button-link" to="/teach">
            Teacher sign-in
          </Link>
        )}
      </header>
      <p className="hint" style={{ fontSize: "1rem" }}>
        Open one to explore it, then use <em>Share with students</em> to make a link. <Tex>{"e^{i\\pi} + 1 = 0"}</Tex>
      </p>
      <p className="row" style={{ fontSize: "1rem", gap: "1.5rem" }}>
        <Link to="/host">Host a classroom game</Link>
        <Link to="/play">Join a game</Link>
        <Link to="/solo">Play against bots</Link>
      </p>
      {[...byTopic].map(([topic, metas]) => (
        <section key={topic}>
          <h2>{topic}</h2>
          <div className="cards">
            {metas.map((m) => (
              <Link key={m.id} className="card" to={`/v/${m.id}`}>
                <h3>{m.title}</h3>
                <p>{m.description}</p>
                {m.tags && m.tags.length > 0 && (
                  <div className="tags">
                    {m.tags.map((t) => (
                      <span className="tag" key={t}>
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
