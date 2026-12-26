import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { Assignment, ClassDetail, SetWork } from "../../core/classApi";
import type { AnyPractice } from "../../core/practice";
import { loadPractice } from "../../core/practice/registry";
import { getWork, saveOverride, type Reply } from "../api";
import { useRoster } from "../roster/useRoster";
import { describe, resultFor, statusWords } from "../sheets/results";
import { plural, showTime } from "../words";
import { boxDate, fromBox, useAction, useClassDetail } from "./hooks";
import { Alert, Sure, Waiting } from "./parts";

/** `#/teach/class/:id/work/:assignment/:seat`: one student's actual work, and what the teacher can change. */
export function WorkPage() {
  const { id = "", assignment = "", seat = "" } = useParams();
  const { detail, now, reload, problem: missing } = useClassDetail(id);
  const { run, problem } = useAction();
  const roster = useRoster();
  const [work, setWork] = useState<SetWork[] | null>(null);
  const [practice, setPractice] = useState<AnyPractice | null>(null);
  const load = useCallback(() => run(getWork(assignment, seat)).then(setWork), [run, assignment, seat]);
  useEffect(() => {
    void (async () => load())();
  }, [load]);

  const homework = detail?.assignments.find((a) => a.id === assignment);
  const student = detail?.seats.find((s) => s.id === seat);
  const activity = homework?.activity;
  useEffect(() => {
    if (activity)
      loadPractice(activity).then(setPractice, () => {
        // No longer assignable. The answers can still be read.
      });
  }, [activity]);

  if (!detail) return <Waiting problem={missing} />;
  if (!homework || !student) return <p>That student or homework isn't in this class any more.</p>;
  return (
    <>
      <p>
        <Link to={`/teach/class/${id}`}>← {detail.label}</Link>
      </p>
      <h1>
        {roster.label(id, student.number)}: {homework.title}
      </h1>
      <Alert problem={problem} />
      <Changes
        key={JSON.stringify(detail.overrides)}
        detail={detail}
        now={now}
        homework={homework}
        seat={seat}
        reload={() => Promise.all([reload(), load()])}
      />
      {work?.length === 0 && <p>No work yet.</p>}
      {work?.map((s) => (
        <Work key={s.id} set={s} practice={practice} />
      ))}
    </>
  );
}

function Changes({
  detail,
  now,
  homework,
  seat,
  reload,
}: {
  detail: ClassDetail;
  now: number;
  homework: Assignment;
  seat: string;
  reload: () => Promise<unknown>;
}) {
  const r = resultFor(detail, homework, seat, now);
  const o = r.override;
  const { run, busy, problem } = useAction();
  const [due, setDue] = useState(o?.dueAt != null ? boxDate(o.dueAt, true) : "");
  const [score, setScore] = useState(o?.score != null ? String(o.score) : "");
  const save = async (change: object) => {
    const values = { excused: o?.excused ?? false, dueAt: o?.dueAt ?? null, score: o?.score ?? null, restart: false };
    if (await run(saveOverride(homework.id, seat, { ...values, ...change }) as Promise<Reply<unknown>>)) await reload();
  };
  return (
    <section className="class-box">
      <p>
        <b>{statusWords(r)}</b>
        {r.set?.answers ? (
          <>
            . {r.set.correct} of {r.set.count} right, {r.set.firstTry} of them first time.{" "}
            {plural(r.set.answers, "try", "tries")} and {plural(r.set.hintsUsed, "hint")} in all
            {r.set.longWay > 0 && `, ${r.set.longWay} the long way`}.
          </>
        ) : null}
        {r.points !== null && ` ${r.points} of ${homework.points} points.`}
        {r.extra.finished > 0 &&
          ` Extra credit: ${plural(r.extra.finished, "set")} finished, ${r.extra.counted} counted, ${r.extra.points} points.`}
      </p>
      <Alert problem={problem} />
      <div className="row wrap">
        <button disabled={busy} onClick={() => void save({ excused: !o?.excused })}>
          {o?.excused ? "Don't excuse" : "Excuse"}
        </button>
        <label className="row">
          Due
          <input
            type="datetime-local"
            aria-label="Due date for this student"
            value={due || boxDate(homework.dueAt, true)}
            onChange={(e) => setDue(e.target.value)}
          />
        </label>
        <button
          disabled={busy || !due || Number.isNaN(fromBox(due))}
          onClick={() => void save({ dueAt: fromBox(due) })}
        >
          Change the date
        </button>
        {o?.dueAt != null && (
          <button disabled={busy} onClick={() => void save({ dueAt: null })}>
            Use the class's date
          </button>
        )}
      </div>
      <div className="row wrap">
        <label className="row">
          Your score
          <input
            type="number"
            min={0}
            max={1000}
            step="any"
            value={score}
            placeholder={r.points === null ? "" : String(r.points)}
            onChange={(e) => setScore(e.target.value)}
          />
          of {homework.points}
        </label>
        <button disabled={busy || score === ""} onClick={() => void save({ score: Number(score) })}>
          Use this score
        </button>
        {o?.score != null && (
          <button disabled={busy} onClick={() => void save({ score: null })}>
            Use the calculated score
          </button>
        )}
      </div>
      {r.set && (
        <Sure label="Let them start over" yes="Give a fresh set" busy={busy} onYes={() => save({ restart: true })}>
          They'll get new problems, and the new set is the one that counts. This work is kept, and you can still see it
          here.
        </Sure>
      )}
    </section>
  );
}

function Work({ set, practice }: { set: SetWork; practice: AnyPractice | null }) {
  const mode = practice?.modes?.find((m) => m.id === set.mode)?.label;
  const level = practice?.levels.find((l) => l.id === set.level)?.label;
  const title =
    set.kind === "extra"
      ? `Extra set ${set.number + 1}`
      : set.number
        ? `Homework, start ${set.number + 1}`
        : "Homework";
  return (
    <section>
      <h2>{title}</h2>
      <p className="hint">
        {[mode, level, `started ${showTime(set.startedAt)}`, set.finishedAt && `finished ${showTime(set.finishedAt)}`]
          .filter(Boolean)
          .join(", ")}
      </p>
      <div className="results">
        <table>
          <thead>
            <tr>
              {["Problem", "Try", "Hints", "Result", "Answer", "Mistake", "Time", "When"].map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {set.attempts.map((a) => (
              <tr key={`${a.index}:${a.tryNumber}`}>
                <td>
                  {a.index + 1}. {describe(practice ?? undefined, set.problems[a.index])}
                </td>
                <td>{a.tryNumber}</td>
                <td>{a.hints}</td>
                <td className={a.checked.correct ? "good" : "bad"}>
                  {a.checked.longWay ? "Right, the long way" : a.checked.correct ? "Right" : "Wrong"}
                </td>
                <td>{a.checked.detail}</td>
                <td>{a.checked.mistake && (practice?.mistakes[a.checked.mistake]?.teacher ?? a.checked.mistake)}</td>
                <td>{a.seconds < 90 ? `${a.seconds} s` : `${Math.round(a.seconds / 60)} min`}</td>
                <td>
                  {showTime(a.answeredAt)}
                  {a.receivedAt - a.answeredAt > 10 * 60_000 && <span className="hint"> (sent later)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
