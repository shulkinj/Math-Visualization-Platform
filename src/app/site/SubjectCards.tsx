import { Link } from "react-router";
import { MarkWords } from "../../components/site/MarkWords";
import { Thumbnail } from "../../components/thumbnail";
import { getThumbnail } from "../../core/registry";
import { useReplay } from "../../components/site/replay";
import { addressOf, type Subject } from "./subjects";

/** The first page of Learn and of Practice: a card for each subject, with a button for each of its units. */
export function SubjectCards({
  home,
  subjects,
  due,
}: {
  home: string;
  subjects: readonly Subject[];
  /** What a signed-in student has due in a subject, such as "1 due Friday". */
  due: (s: Subject) => string | null;
}) {
  return (
    <section data-topic={subjects[0]?.name} data-span="4" data-room aria-label="Subjects">
      <ul className="subject-cards" data-across={subjects.length > 6 ? 4 : 3}>
        {subjects.map((s) => (
          <SubjectCard key={s.name} home={home} subject={s} due={due(s)} />
        ))}
      </ul>
    </section>
  );
}

function SubjectCard({
  home,
  subject: { name, count, subtopics },
  due,
}: {
  home: string;
  subject: Subject;
  due: string | null;
}) {
  const [plays, replay] = useReplay();
  const picture = getThumbnail(subtopics[0].items[0].id);
  return (
    <li className="subject-card" data-topic={name} onMouseEnter={replay}>
      <Link className="subject-open" to={addressOf(home, name)} onFocus={replay}>
        <div className="activity-picture">{picture && <Thumbnail thumbnail={picture} replay={plays} />}</div>
        <h2>{name}</h2>
        <span className="subject-count">
          {count === 1 ? "1 activity" : `${count} activities`}
          {due && (
            <>
              {" · "}
              <MarkWords mark={{ kind: "due", words: due }} />
            </>
          )}
        </span>
      </Link>
      <ul className="subject-units" aria-label={`Units in ${name}`}>
        {subtopics.map((u) => (
          <li key={u.name}>
            <Link to={addressOf(home, name, u.name)}>{u.name}</Link>
          </li>
        ))}
      </ul>
    </li>
  );
}
