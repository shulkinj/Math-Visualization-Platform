import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Card, ClassInfo } from "../../core/classApi";
import { dayWords } from "../../core/nextSteps";
import { addClass, addSeats, deleteEverything } from "../api";
import { RosterPanel } from "../roster/RosterPanel";
import { useRoster } from "../roster/useRoster";
import { plural, showDay } from "../words";
import { CardSheet } from "./CardSheet";
import { DAY, useAction, usualYearEnd, useTeach } from "./hooks";
import { Alert, ClassForm, Sure } from "./parts";

/** `#/teach`: a card for each class. */
export function ClassesPage() {
  const { workspace, reload } = useTeach();
  const { classes } = workspace;
  const { run, busy, problem } = useAction();
  const roster = useRoster();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(classes.length === 0);
  const [seats, setSeats] = useState(30);
  const [made, setMade] = useState<{ id: string; label: string; cards: Card[] } | null>(null);
  const [now] = useState(Date.now);

  if (made)
    return (
      <CardSheet
        label={made.label}
        cards={made.cards}
        onDone={() => {
          setMade(null);
          void navigate(`/teach/class/${made.id}?tab=students`);
        }}
      />
    );

  return (
    <>
      <h1>My classes</h1>
      <Alert problem={problem} />
      {classes.length > 0 && (
        <ul className="class-cards">
          {classes.map((c) => (
            <ClassCard key={c.id} c={c} now={now} />
          ))}
        </ul>
      )}
      {adding ? (
        <section className="class-box">
          <h2>New class</h2>
          <ClassForm
            start={{ label: "", gradebook: "done", yearEnd: usualYearEnd() }}
            save="Make the class and its cards"
            busy={busy}
            onSave={(settings) =>
              void (async () => {
                const added = await run(addClass(settings));
                if (!added) return;
                const cards = await run(addSeats(added.id, seats));
                await reload();
                setAdding(false);
                if (cards) setMade({ id: added.id, label: settings.label, cards: cards.cards });
              })()
            }
          >
            <label>
              Number of students
              <input
                type="number"
                min={1}
                max={60}
                value={seats}
                required
                onChange={(e) => setSeats(+e.target.value)}
              />
              <span className="hint">You can add more later.</span>
            </label>
          </ClassForm>
        </section>
      ) : (
        <button onClick={() => setAdding(true)}>Add a class</button>
      )}
      <RosterPanel />
      {classes.length > 0 && (
        <section>
          <h2>Delete everything</h2>
          <Sure
            label="Delete every class"
            yes="Delete everything"
            busy={busy}
            onYes={async () => {
              if (!(await run(deleteEverything()))) return;
              roster.removeFromBrowser();
              await reload();
            }}
          >
            This deletes all your classes, students, homework and results, and removes names from this browser. It can't
            be undone. Files you saved, such as spreadsheets and your roster file, are yours to delete.
          </Sure>
        </section>
      )}
    </>
  );
}

/** What a teacher would open a class to find out. */
function ClassCard({ c, now }: { c: ClassInfo; now: number }) {
  const page = `/teach/class/${c.id}`;
  const deletedOn = c.yearEnd + 60 * DAY;
  return (
    <li className="class-box">
      <h2>
        <Link to={page}>{c.label}</Link>
      </h2>
      <p className="hint">{plural(c.seats, "student")}</p>
      {c.next ? (
        <p>
          {c.next.title}, due {dayWords(c.next.dueAt, now)}
          <br />
          <span className="hint">
            {c.next.finished} of {c.next.students} finished
          </span>
        </p>
      ) : (
        <p className="hint">Nothing due.</p>
      )}
      {c.waiting + c.fast > 0 && (
        <div className="class-look">
          <h3>{plural(c.waiting + c.fast, "thing")} to look at</h3>
          <ul>
            {c.waiting > 0 && (
              <li>
                <Link to={`${page}?tab=students`}>{plural(c.waiting, "nickname")} to check</Link>
              </li>
            )}
            {c.fast > 0 && (
              <li>
                <Link to={page}>{plural(c.fast, "homework set")} done surprisingly fast</Link>
              </li>
            )}
          </ul>
        </div>
      )}
      {deletedOn - now < 14 * DAY && (
        <p className="control-error">
          This class will be deleted on {showDay(deletedOn)}. Download its spreadsheet now, or change its last day of
          school.
        </p>
      )}
      <Link className="button-link" to={`/teach/assign?class=${c.id}`}>
        Assign homework
      </Link>
    </li>
  );
}
