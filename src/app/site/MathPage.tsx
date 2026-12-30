import { useDeferredValue, useEffect, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { getThumbnail } from "../../core/registry";
import { groupByTopic, matchesSearch, OPENING_QUESTIONS } from "../../core/topics";
import type { VisualizationMeta } from "../../core/types";
import { Waves } from "../HomeArt";
import { Hillside } from "../sky/Hillside";
import { setSkyTopic } from "../sky/settings";
import { FirstThing } from "./FirstThing";
import { CardLink, Frame, SearchBox, type Card } from "./Frame";
import { SubjectCards } from "./SubjectCards";
import { SubjectLine } from "./SubjectLine";
import { Units } from "./Units";
import { addressOf, placeIn, SUBJECTS, unitButton, type Subject, type Unit } from "./subjects";
import { scrollToExactly, useReturn, useSpot, useView } from "./view";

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
  const { subject, unit } = placeIn(useSearchParams()[0]);
  const search = useDeferredValue(view.search.trim());

  useEffect(() => setSkyTopic(subject?.name ?? null), [subject]);
  const heading1 = useRef<HTMLHeadingElement>(null);
  useSpot(section, address, left?.spot, () => unit && goToUnit(unit));

  const listed = all.filter((m) => section === "learn" || m.practice);
  const subjects = groupByTopic(listed);
  const found = search ? groupByTopic(listed.filter((m) => matchesSearch(m, search))) : [];
  const here = subjects.find((s) => s.name === subject?.name);
  const first = here?.subtopics[0].items[0];
  const home = section === "learn" ? "/" : "/practice";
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
    <Frame
      section={section}
      under={subject && <SubjectLine home={home} name={subject.name} title={heading1} />}
    >
      <header className="gallery-header">
        <h1 ref={heading1}>{subject && !search ? subject.name : title}</h1>
      </header>
      {!subject && <p className="hint section-intro">{intro}</p>}
      <div className="home-bar">
        <SearchBox things={things} value={view.search} onChange={(s) => change({ search: s })} />
      </div>
      {first && !search && (
        <FirstThing
          title={first.title}
          to={card(first).to}
          question={section === "learn" ? OPENING_QUESTIONS.find((q) => q.activity === first.id) : undefined}
        />
      )}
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
          <section data-topic={subject.name} data-span="4" data-room aria-label={`Units in ${subject.name}`}>
            {here ? (
              <Units
                subject={subject}
                units={here.subtopics}
                chosen={left ? undefined : unit}
                linkTo={(m) => card(m).to}
                cards={(u) => cards(u, "h3")}
              />
            ) : (
              <p>
                There are no practice sets in {subject.name} yet.{" "}
                <Link to={addressOf("/", subject.name)}>See {subject.name} on Learn</Link>
              </p>
            )}
          </section>
        ) : (
          <SubjectCards home={home} subjects={subjects} />
        )}
      </div>
    </Frame>
  );
}

/** Brings a unit to just below the line, and moves the keyboard there. */
function goToUnit(unit: Unit) {
  const button = document.getElementById(unitButton(unit));
  if (!button) return; // nothing to practice in it yet
  const covered = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  scrollToExactly(Math.round(button.getBoundingClientRect().top + window.scrollY - covered));
  button.focus({ preventScroll: true });
}

/** What a search finds, in every subject, with nothing folded away. */
function Found({
  subjects,
  cards,
}: {
  subjects: readonly Subject[];
  cards: (unit: Unit, heading: "h4") => ReactNode;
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
