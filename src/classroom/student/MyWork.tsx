import { useEffect } from "react";
import { Link } from "react-router";
import { CardLink } from "../../components/site/CardLink";
import { MarkWords } from "../../components/site/MarkWords";
import { NextStep } from "../../components/site/NextStep";
import type { GradebookForm, StudentAssignment, StudentHome } from "../../core/classApi";
import { dueWords, homeworkAddress, homeworkToDo } from "../../core/nextSteps";
import { getMeta, getThumbnail } from "../../core/registry";
import { plural, showDay, showHour } from "../words";
import { mine } from "./mine";
import { Nickname } from "./Nickname";
import type { Outbox } from "./outbox";
import { Saving } from "./Saving";
import { useMineState } from "./useMineState";

/** `#/class`: one thing to do next, what's due, what's done, and the student's nickname. */
export function MyWork({ home, outbox }: { home: StudentHome; outbox: Outbox }) {
  const { stale } = useMineState();
  useEffect(() => {
    // Once waiting answers are saved, the lists have changed.
    if (stale) void mine.freshen();
  }, [stale]);

  const todo = homeworkToDo(home.assignments);
  const done = home.assignments
    .filter((a) => !todo.includes(a))
    .sort((a, b) => (b.finishedAt ?? b.dueAt) - (a.finishedAt ?? a.dueAt));
  return (
    <main className="class-main my-work" data-section="own">
      <h1>My work</h1>
      <p className="hint">
        {home.classLabel} <Saving outbox={outbox} quiet />
      </p>
      <NextStep home={home} />
      <h2>To do</h2>
      {todo.length ? (
        <ul className="unit-cards work-cards">
          {todo.map((a) => (
            <li key={a.id} data-topic={getMeta(a.activity)?.topic}>
              <CardLink
                heading="h3"
                card={{
                  to: homeworkAddress(a.id),
                  title: a.title,
                  text: `${dueWords(a.dueAt, home.now)} at ${showHour(a.dueAt)}`,
                  thumbnail: getThumbnail(a.activity),
                  facts: [a.done ? `${a.done} of ${a.count} done` : plural(a.count, "problem")],
                  action: a.done ? "Carry on" : "Start",
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Nothing due.</p>
      )}
      {done.length > 0 && (
        <>
          <h2>Done</h2>
          <ul className="homework-list">
            {done.map((a) => (
              <DoneLine key={a.id} a={a} form={home.gradebook} />
            ))}
          </ul>
        </>
      )}
      <Nickname nickname={home.nickname} reload={mine.load} />
    </main>
  );
}

/** What the homework came to, as the teacher's gradebook has it. */
function resultWords(a: StudentAssignment, form: GradebookForm): string {
  if (typeof a.result !== "number") return a.result ?? "";
  return form === "percent" ? `${a.result}%` : `${a.result} of ${plural(a.points, "point")}`;
}

function DoneLine({ a, form }: { a: StudentAssignment; form: GradebookForm }) {
  const finished = a.finishedAt !== null;
  const when = finished
    ? `Finished ${showDay(a.finishedAt!)}`
    : a.status === "excused"
      ? "You don't need to do this one."
      : `Closed ${showDay(a.dueAt)}, with ${a.done} of ${plural(a.count, "problem")} done`;
  const words = resultWords(a, form);
  return (
    <li>
      <div>
        <h3>{a.done > 0 ? <Link to={homeworkAddress(a.id)}>{a.title}</Link> : a.title}</h3>
        <p className="hint">{when}</p>
        {a.extra && (
          <p className="hint">
            Extra credit: {a.extra.counted} of {plural(a.extra.cap, "set")} earned. A set counts when at least{" "}
            {a.extra.accuracy}% are right first time.
          </p>
        )}
      </div>
      {finished ? <MarkWords mark={{ kind: "done", words }} /> : <span>{words}</span>}
      {a.extra && !a.closed && (
        <Link className="button-link" to={`${homeworkAddress(a.id)}/extra`}>
          {a.extra.underway ? "Carry on with extra practice" : "New practice set"}
        </Link>
      )}
    </li>
  );
}
