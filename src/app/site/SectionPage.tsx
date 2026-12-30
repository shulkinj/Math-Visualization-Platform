import { useDeferredValue, useEffect, useState, type ReactNode } from "react";
import type { TopicName } from "../../core/topics";
import { Waves } from "../HomeArt";
import { Hillside } from "../sky/Hillside";
import { setSkyTopic } from "../sky/settings";
import { CardLink, Frame, SearchBox, type Card } from "./Frame";
import { lastGames, rememberGames, useReturn, useSpot, type View } from "./view";

/** The most cards across, on a wide screen. gallery.css has fewer on smaller ones. */
const COLUMNS = 4;
const span = (cards: number) => Math.min(COLUMNS, cards);

/** A band of the list, with its own heading. */
export interface Band {
  name: string;
  /** Which subject's color it has. */
  color: TopicName;
  /** Without a name, a group's cards go straight under the band's heading. */
  groups: { name?: string; cards: Card[] }[];
}

/** A button that narrows the list. */
export interface Filter {
  name: string;
  /** Whose hill and sky go with it. */
  color: TopicName;
}

interface Props {
  title: string;
  intro: ReactNode;
  /** What it lists, for its search box and its messages: "games". */
  things: string;
  /** What the filters are, for screen readers: "Kind of game". */
  filterBy: string;
  filters: readonly Filter[];
  /** For everything that matches a search, whatever the filter, the names of the filters it's under. */
  find: (search: string) => (readonly string[])[];
  /** The bands to show, already narrowed. */
  bands: (view: View) => Band[];
}

/** Play's layout: a title, filters and search, then every card. Learn and Practice have MathPage.tsx. */
export function SectionPage({ title, intro, things, filterBy, filters, find, bands }: Props) {
  const [view, setView] = useState(lastGames);
  const change = (next: Partial<View>) => setView(rememberGames({ ...view, ...next }));
  const color = filters.find((f) => f.name === view.filter)?.color ?? null;
  useEffect(() => setSkyTopic(color), [color]);
  const { address, left } = useReturn();
  useSpot("play", address, left?.spot);
  const search = useDeferredValue(view.search.trim());

  const found = find(search);
  const shown = bands({ filter: view.filter, search });
  const count = (band: Band) => band.groups.reduce((n, g) => n + g.cards.length, 0);

  return (
    <Frame section="play">
        <header className="gallery-header">
          <h1>{title}</h1>
        </header>
        {intro}

        <div className="home-bar">
          <div className="home-topics" role="group" aria-label={filterBy}>
            <button aria-pressed={!view.filter} onClick={() => change({ filter: null })}>
              All <span>{found.length}</span>
            </button>
            {filters.map(({ name }) => (
              <button key={name} aria-pressed={view.filter === name} onClick={() => change({ filter: name })}>
                {name} <span>{found.filter((f) => f.includes(name)).length}</span>
              </button>
            ))}
          </div>
          <SearchBox things={things} value={view.search} onChange={(search) => change({ search })} />
        </div>

        <Hillside topic={shown[0]?.color} />
        {shown.length === 0 && (
          <p role="status">
            {search ? `No ${things} found` : `No ${things} yet`}
            {view.filter && ` in ${view.filter}`}.{" "}
            <button onClick={() => change({ filter: null, search: "" })}>Show all</button>
          </p>
        )}
        <div className="home-grid home-topics-grid" data-span={COLUMNS}>
          {shown.map((band, i) => (
            <section key={band.name} data-span={span(count(band))} data-topic={band.color}>
              {i > 0 && <Waves seed={i} />}
              <h2>{band.name}</h2>
              <div className="home-grid" data-span={span(count(band))}>
                {band.groups.map(({ name, cards }) => (
                  <section key={name ?? band.name} data-span={span(cards.length)}>
                    {name && <h3>{name}</h3>}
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
    </Frame>
  );
}
