import { useDeferredValue, useEffect, useState, type ReactNode } from "react";
import { SiteFooter } from "../../components/SiteFooter";
import { Thumbnail } from "../../components/thumbnail";
import { listVisualizations } from "../../core/registry";
import { groupByTopic, TOPICS, type TopicName } from "../../core/topics";
import type { ThumbnailDef } from "../../core/types";
import { Link } from "react-router";
import { Stars, Waves } from "../HomeArt";
import { Hillside } from "../sky/Hillside";
import { setSkyTopic } from "../sky/settings";
import { TopBar, type SectionName } from "./TopBar";
import { lastView, rememberView, useSpot, type View } from "./view";
import "../gallery.css";

/** The most cards across, on a wide screen. gallery.css has fewer on smaller ones. */
const COLUMNS = 4;
const span = (cards: number) => Math.min(COLUMNS, cards);

export interface Card {
  /** Where it goes. */
  to: string;
  title: string;
  text: string;
  thumbnail?: ThumbnailDef;
  /** Short facts below the sentence, such as "6 levels". */
  facts?: string[];
  /** What the card does, as its button. Learn's cards have none: they just open. */
  action?: string;
}

/** A band of the list, with its own heading. */
export interface Band {
  name: string;
  /** Which subject's color it has. */
  color: TopicName;
  groups: { name: string; cards: Card[] }[];
}

interface Props {
  section: SectionName;
  title: string;
  intro: ReactNode;
  /** What this section lists, for its search box and its messages: "activities". */
  things: string;
  /** Everything that matches a search, in every subject. */
  find: (search: string) => { topic: TopicName }[];
  /** The bands to show, already narrowed. */
  bands: (view: View) => Band[];
}

const LEARNED = groupByTopic(listVisualizations()).map((t) => t.name);

/** The layout that Learn, Practice and Play share: the bar, a title, subjects and search, then cards. */
export function SectionPage({ section, title, intro, things, find, bands }: Props) {
  const [view, setView] = useState(lastView);
  const change = (next: Partial<View>) => setView(rememberView({ ...view, ...next }));
  // Subjects with activities, and any others this section has something in: Logic has only games.
  const names = TOPICS.map((t) => t.name).filter((n) => LEARNED.includes(n) || find("").some((f) => f.topic === n));
  const topic = view.topic && names.includes(view.topic) ? view.topic : null;
  useEffect(() => setSkyTopic(topic), [topic]);
  useSpot(section);
  const search = useDeferredValue(view.search.trim());

  const found = find(search);
  const shown = bands({ topic, search });
  const count = (band: Band) => band.groups.reduce((n, g) => n + g.cards.length, 0);

  return (
    <div className="site-page">
      <TopBar section={section} />
      <main className="gallery home" data-section={section}>
        <Stars />
        <header className="gallery-header">
          <h1>{title}</h1>
        </header>
        {intro}

        <div className="home-bar">
          <div className="home-topics" role="group" aria-label="Topic">
            <button aria-pressed={!topic} onClick={() => change({ topic: null })}>
              All <span>{found.length}</span>
            </button>
            {names.map((name) => (
              <button key={name} aria-pressed={topic === name} onClick={() => change({ topic: name })}>
                {name} <span>{found.filter((f) => f.topic === name).length}</span>
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label={`Search ${things}`}
            placeholder={`Search ${things}`}
            value={view.search}
            onChange={(e) => change({ search: e.target.value })}
          />
        </div>

        <Hillside topic={shown[0]?.color} />
        {shown.length === 0 && (
          <p role="status">
            {search ? `No ${things} found` : `No ${things} yet`}
            {topic && ` in ${topic}`}. <button onClick={() => change({ topic: null, search: "" })}>Show all</button>
          </p>
        )}
        <div className="home-grid home-topics-grid" data-span={COLUMNS}>
          {shown.map((band, i) => (
            <section key={band.name} data-span={span(count(band))} data-topic={band.color}>
              {i > 0 && <Waves seed={i} />}
              <h2>{band.name}</h2>
              <div className="home-grid" data-span={span(count(band))}>
                {band.groups.map(({ name, cards }) => (
                  <section key={name} data-span={span(cards.length)}>
                    <h3>{name}</h3>
                    <div className="home-grid" data-span={span(cards.length)}>
                      {cards.map((c) => (
                        <CardLink key={c.to} card={c} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function CardLink({ card }: { card: Card }) {
  const { to, title, text, thumbnail, facts, action } = card;
  const [plays, setPlays] = useState(0);
  const replay = () => setPlays((n) => n + 1);
  return (
    <Link className="activity" to={to} onMouseEnter={replay} onFocus={replay}>
      <div className="activity-picture">{thumbnail && <Thumbnail thumbnail={thumbnail} replay={plays} />}</div>
      <div className="activity-words">
        <h4>{title}</h4>
        <p>{text}</p>
        {(facts || action) && (
          <div className="activity-foot">
            <span>{facts?.join(" · ")}</span>
            {/* The whole card is the link, so this only looks like a button. */}
            {action && <span className="activity-go">{action}</span>}
          </div>
        )}
      </div>
    </Link>
  );
}
