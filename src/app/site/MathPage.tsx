import { useDeferredValue, useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { getThumbnail } from "../../core/registry";
import { groupByTopic, matchesSearch, OPENING_QUESTIONS } from "../../core/topics";
import type { VisualizationMeta } from "../../core/types";
import { Waves } from "../HomeArt";
import { Hillside } from "../sky/Hillside";
import { setSkyTopic } from "../sky/settings";
import { Filters, type FilterChoice } from "./Filters";
import { FirstThing } from "./FirstThing";
import { NextStep } from "../../components/site/NextStep";
import { dueIn, marksFor } from "../../core/nextSteps";
import { useMine } from "./mine";
import { CardLink, type Card } from "../../components/site/CardLink";
import { Frame, SearchBox } from "./Frame";
import { SubjectCards } from "./SubjectCards";
import { SubjectLine } from "./SubjectLine";
import { Units } from "./Units";
import { addressOf, placeIn, SUBJECTS, unitButton, type Subject, type Unit } from "./subjects";
import { scrollToExactly, useReturn, useSpot, useView } from "./view";

interface Props {
  section: "learn" | "practice";
  title: string;
  /** `saved` is for a signed-in student, whose work is kept. */
  intro: { anyone: string; saved?: string };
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

  const navigate = useNavigate();
  const fromFilters = (useLocation().state as { filters?: boolean } | null)?.filters;

  // A search looks everywhere, whatever subject it starts from. Then a filter can narrow it.
  const topic = (search ? view.filter : null) ?? subject?.name ?? null;
  useEffect(() => setSkyTopic(topic), [topic]);
  const heading1 = useRef<HTMLHeadingElement>(null);
  useSpot(section, address, left?.spot, () => unit && goToUnit(unit));

  const listed = all.filter((m) => section === "learn" || m.practice);
  const subjects = groupByTopic(listed);
  const matches = groupByTopic(listed.filter((m) => matchesSearch(m, search)));
  const found = search ? matches.filter((s) => !view.filter || s.name === view.filter) : [];
  const here = subjects.find((s) => s.name === subject?.name);
  const first = here?.subtopics[0].items[0];
  const home = section === "learn" ? "/" : "/practice";
  const bySubject: FilterChoice = {
    by: "Subject",
    options: subjects.map(({ name }) => ({ name, count: matches.find((s) => s.name === name)?.count ?? 0 })),
    all: matches.reduce((n, s) => n + s.count, 0),
    chosen: search ? view.filter : (subject?.name ?? null),
    onChoose: (name) => {
      if (search) change({ filter: name });
      else if (name !== subject?.name) navigate(name ? addressOf(home, name) : home, { state: { filters: true } });
    },
  };
  const { home: mine, waiting } = useMine();
  const marks = mine && marksFor(mine, mine.now);
  const start = first && (
    <FirstThing
      title={first.title}
      to={card(first).to}
      question={section === "learn" ? OPENING_QUESTIONS.find((q) => q.activity === first.id) : undefined}
    />
  );
  const cards = (unit: Unit, heading: "h3" | "h4") => (
    <div className="unit-cards">
      {unit.items.map((m) => (
        <CardLink
          key={m.id}
          heading={heading}
          card={{
            title: m.title,
            text: m.description,
            thumbnail: getThumbnail(m.id),
            mark: marks?.get(m.id),
            ...card(m),
          }}
        />
      ))}
    </div>
  );

  return (
    <Frame section={section} under={subject && <SubjectLine home={home} name={subject.name} title={heading1} />}>
      <header className="gallery-header">
        <h1 ref={heading1}>{subject && !search ? subject.name : title}</h1>
      </header>
      {!subject && <p className="hint section-intro">{((mine || waiting) && intro.saved) || intro.anyone}</p>}
      <div className="home-bar">
        <SearchBox
          things={things}
          value={view.search}
          onChange={(s) => change(s.trim() ? { search: s } : { search: s, filter: null })}
        />
        {(subject || search) && <Filters filters={[bySubject]} focus={fromFilters} />}
      </div>
      {!search &&
        (mine ? (
          <NextStep key={subject?.name ?? ""} home={mine} subject={subject?.name}>
            {start}
          </NextStep>
        ) : waiting && start ? (
          <div className="first-wait">{start}</div>
        ) : (
          start
        ))}
      <Hillside topic={(search ? found[0] : (subject ?? subjects[0]))?.name} />
      {search && found.length === 0 && (
        <p role="status">
          No {things} found{view.filter && ` in ${view.filter}`}.{" "}
          <button onClick={() => change({ filter: null, search: "" })}>Show all</button>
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
                marks={marks}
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
          <SubjectCards
            home={home}
            subjects={subjects}
            due={(s) =>
              mine && dueIn(mine, mine.now, (id) => s.subtopics.some((u) => u.items.some((m) => m.id === id)))
            }
          />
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
function Found({ subjects, cards }: { subjects: readonly Subject[]; cards: (unit: Unit, heading: "h4") => ReactNode }) {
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
