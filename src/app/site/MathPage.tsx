import { useDeferredValue, useEffect } from "react";
import { useSearchParams } from "react-router";
import { getThumbnail } from "../../core/registry";
import { groupByTopic, matchesSearch } from "../../core/topics";
import type { VisualizationMeta } from "../../core/types";
import { Waves } from "../HomeArt";
import { Hillside } from "../sky/Hillside";
import { setSkyTopic } from "../sky/settings";
import { CardLink, Frame, SearchBox, type Card } from "./Frame";
import { SubjectCards } from "./SubjectCards";
import { placeIn, SUBJECTS, type Subject, type Unit } from "./subjects";
import { useReturn, useSpot, useView } from "./view";

interface Props {
  section: "learn" | "practice";
  title: string;
  intro: string;
  /** What this section lists, for its search box and its messages: "activities". */
  things: string;
  card: (m: VisualizationMeta) => Partial<Card> & { to: string };
}

const all = SUBJECTS.flatMap((s) => s.subtopics.flatMap((u) => u.items));

/** Learn and Practice: a card for each subject, then the units inside one, and everything that matches a search. */
export function MathPage({ section, title, intro, things, card }: Props) {
  const { address, left } = useReturn();
  const [view, change] = useView(address, left);
  const { subject } = placeIn(useSearchParams()[0]);
  const search = useDeferredValue(view.search.trim());

  useEffect(() => setSkyTopic(subject?.name ?? null), [subject]);
  useSpot(section, address, left?.spot);

  const listed = all.filter((m) => section === "learn" || m.practice);
  const subjects = groupByTopic(listed);
  const found = search ? groupByTopic(listed.filter((m) => matchesSearch(m, search))) : [];
  const here = subjects.find((s) => s.name === subject?.name);
  const cards = (unit: Unit, heading: "h3" | "h4") => (
    <div className="unit-cards">
      {unit.items.map((m) => (
        <CardLink
          key={m.id}
          heading={heading}
          card={{ title: m.title, text: m.description, thumbnail: getThumbnail(m.id), ...card(m) }}
        />
      ))}
    </div>
  );

  return (
    <Frame section={section}>
      <header className="gallery-header">
        <h1>{subject && !search ? subject.name : title}</h1>
      </header>
      {!subject && <p className="hint section-intro">{intro}</p>}
      <div className="home-bar">
        <SearchBox things={things} value={view.search} onChange={(s) => change({ search: s })} />
      </div>
      <Hillside topic={(search ? found[0] : (subject ?? subjects[0]))?.name} />
      {search && found.length === 0 && (
        <p role="status">
          No {things} found. <button onClick={() => change({ filter: null, search: "" })}>Clear the search</button>
        </p>
      )}
      <div className="home-grid home-topics-grid" data-span="4">
        {search ? (
          <Found subjects={found} cards={cards} />
        ) : subject ? (
          <section data-topic={subject.name} data-span="4" data-room aria-label="Units">
            {here?.subtopics.map((u) => (
              <div key={u.name}>
                <h2>{u.name}</h2>
                {cards(u, "h3")}
              </div>
            ))}
          </section>
        ) : (
          <SubjectCards home={section === "learn" ? "/" : "/practice"} subjects={subjects} />
        )}
      </div>
    </Frame>
  );
}

/** What a search finds, in every subject, with nothing folded away. */
function Found({
  subjects,
  cards,
}: {
  subjects: readonly Subject[];
  cards: (unit: Unit, heading: "h4") => React.ReactNode;
}) {
  return subjects.map((s, i) => (
    <section key={s.name} data-topic={s.name} data-span="4">
      {i > 0 && <Waves seed={i} />}
      <h2>{s.name}</h2>
      {s.subtopics.map((u) => (
        <div key={u.name}>
          <h3>{u.name}</h3>
          {cards(u, "h4")}
        </div>
      ))}
    </section>
  ));
}
