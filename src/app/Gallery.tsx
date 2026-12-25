import { Link } from "react-router";
import { Tex } from "../components/Tex";
import { listVisualizations } from "../core/registry";
import type { VisualizationMeta } from "../core/types";

/** Teacher home: every registered visualization, grouped by topic. */
export function Gallery() {
  const byTopic = new Map<string, VisualizationMeta[]>();
  for (const m of listVisualizations()) {
    byTopic.set(m.topic, [...(byTopic.get(m.topic) ?? []), m]);
  }

  return (
    <div className="gallery">
      <h1 style={{ fontWeight: "normal", fontSize: "2.2rem", marginBottom: 0 }}>
        Math Visualizations
      </h1>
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
