import { useDeferredValue, useEffect, useState } from "react";
import { Link } from "react-router";
import { Thumbnail } from "../components/thumbnail";
import { Tex } from "../components/Tex";
import { getThumbnail, listVisualizations } from "../core/registry";
import { groupByTopic, matchesSearch, type TopicName } from "../core/topics";
import type { VisualizationMeta } from "../core/types";
import { DESIGN } from "../theme/design";
import { CLASS_MODE } from "./common";
import { Constellations, HeroArt, HillEdge, Preview, Waves } from "./HomeArt";
import { Hillside } from "./sky/Hillside";
import { setSkyTopic } from "./sky/settings";
import "./gallery.css";

/** The most cards across, on a wide screen. gallery.css has fewer on smaller ones. */
const COLUMNS = 4;
const span = (cards: number) => Math.min(COLUMNS, cards);

/** Kept while the page is open, so coming back from an activity finds the list as it was. */
let last: { topic: TopicName | null; search: string } = { topic: null, search: "" };

/** Teacher home: every registered visualization, by topic and subtopic (core/topics.ts). */
export function Gallery() {
  const [view, setView] = useState(last);
  const change = (next: Partial<typeof last>) => setView((last = { ...view, ...next }));
  useEffect(() => setSkyTopic(view.topic), [view.topic]);
  const search = useDeferredValue(view.search.trim());

  const found = listVisualizations().filter((m) => matchesSearch(m, search));
  const topics = groupByTopic(found);
  const shown = topics.filter((t) => !view.topic || t.name === view.topic);
  // Sketchbook only: the activity shown large beside the list.
  const [picked, setPicked] = useState<string | null>(null);
  const visible = shown.flatMap((t) => t.subtopics.flatMap((s) => s.items));
  const preview = visible.find((m) => m.id === picked) ?? visible[0];

  return (
    <div className="gallery home">
      {DESIGN && <HeroArt design={DESIGN} />}
      <header className="gallery-header">
        <h1>Math Visualizations</h1>
        {CLASS_MODE && (
          <div className="row">
            <Link className="button-link" to="/class">
              Student sign-in
            </Link>
            <Link className="button-link" to="/teach">
              Teacher sign-in
            </Link>
          </div>
        )}
      </header>
      <p className="hint" style={{ fontSize: "1rem" }}>
        Open one to explore it, then use <em>Share with students</em> to make a link. <Tex>{"e^{i\\pi} + 1 = 0"}</Tex>
      </p>
      <p className="row" style={{ fontSize: "1rem", gap: "1.5rem" }}>
        <Link to="/host">Host a classroom game</Link>
        <Link to="/play">Join a game</Link>
      </p>

      <div className="home-bar">
        <div className="home-topics" role="group" aria-label="Topic">
          <button aria-pressed={!view.topic} onClick={() => change({ topic: null })}>
            All <span>{found.length}</span>
          </button>
          {groupByTopic(listVisualizations()).map(({ name }) => (
            <button key={name} aria-pressed={view.topic === name} onClick={() => change({ topic: name })}>
              {name} <span>{topics.find((t) => t.name === name)?.count ?? 0}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Search activities"
          placeholder="Search activities"
          value={view.search}
          onChange={(e) => change({ search: e.target.value })}
        />
      </div>

      {DESIGN === "moonrise" && <Hillside topic={shown[0]?.name} />}
      {shown.length === 0 && (
        <p role="status">
          No activities found{view.topic && ` in ${view.topic}`}.{" "}
          <button onClick={() => change({ topic: null, search: "" })}>Show all</button>
        </p>
      )}
      {DESIGN === "sketchbook" && preview && <Preview meta={preview} />}
      <div className="home-grid home-topics-grid" data-span={COLUMNS}>
        {DESIGN === "observatory" && <Constellations shown={visible.map((m) => m.id).join()} />}
        {shown.map((topic, i) => (
          <section key={topic.name} data-span={span(topic.count)} data-topic={topic.name}>
            {DESIGN === "hills" && <HillEdge seed={i} />}
            {DESIGN === "moonrise" && i > 0 && <Waves seed={i} />}
            <h2>{topic.name}</h2>
            <div className="home-grid" data-span={span(topic.count)}>
              {topic.subtopics.map(({ name, items }) => (
                <section key={name} data-span={span(items.length)}>
                  <h3>{name}</h3>
                  <div className="home-grid" data-span={span(items.length)}>
                    {items.map((m) => (
                      <ActivityCard key={m.id} meta={m} onPick={() => setPicked(m.id)} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function ActivityCard({ meta, onPick }: { meta: VisualizationMeta; onPick: () => void }) {
  const [plays, setPlays] = useState(0);
  const thumbnail = getThumbnail(meta.id);
  const replay = () => {
    setPlays((n) => n + 1);
    onPick();
  };
  return (
    <Link className="activity" data-subtopic={meta.subtopic} to={`/v/${meta.id}`} onMouseEnter={replay} onFocus={replay}>
      <div className="activity-picture">{thumbnail && <Thumbnail thumbnail={thumbnail} replay={plays} />}</div>
      <div className="activity-words">
        <h4>{meta.title}</h4>
        <p>{meta.description}</p>
      </div>
    </Link>
  );
}
