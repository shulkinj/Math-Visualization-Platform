import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Card, ClassDetail } from "../../core/classApi";
import type { PaceFlag } from "../../core/homework";
import { addSeats, deleteClass, deleteSeats, editClass, orderSeats, replaceCards } from "../api";
import { pastedNames } from "../roster/rosterFile";
import { RosterPanel } from "../roster/RosterPanel";
import { useRoster } from "../roster/useRoster";
import { DownloadPanel } from "../sheets/DownloadPanel";
import { PACE, resultFor, STATUS, statusWords } from "../sheets/results";
import { plural, showDay } from "../words";
import { CardSheet } from "./CardSheet";
import { useAction, useClassDetail, useNicknames, useTeach } from "./hooks";
import { NicknamesToCheck } from "./Nicknames";
import { Alert, ClassForm, Sure, Waiting } from "./parts";

const TABS = { homework: "Homework", students: "Students and cards", settings: "Settings" };
type Tab = keyof typeof TABS;

/** `#/teach/class/:id` */
export function ClassPage() {
  const { id = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const { detail, now, reload, problem } = useClassDetail(id);
  const [cards, setCards] = useState<Card[] | null>(null);
  const tab: Tab = Object.hasOwn(TABS, search.get("tab") ?? "") ? (search.get("tab") as Tab) : "homework";

  if (!detail) return <Waiting problem={problem} />;
  const nicknames = detail.seats.filter((s) => s.proposed !== null).length;
  if (cards)
    return (
      <CardSheet
        label={detail.label}
        cards={cards}
        onDone={() => {
          setCards(null);
          void reload();
        }}
      />
    );
  return (
    <>
      <div className="row wrap">
        <h1>{detail.label}</h1>
        <span className="spacer" />
        <Link className="button-link" to={`/teach/assign?class=${id}`}>
          Assign homework
        </Link>
      </div>
      <nav className="class-tabs" aria-label="Class">
        {Object.entries(TABS).map(([t, words]) => (
          <button
            key={t}
            aria-current={t === tab ? "page" : undefined}
            onClick={() => setSearch({ tab: t }, { replace: true })}
          >
            {words}
            {t === "students" && nicknames > 0 && ` · ${plural(nicknames, "nickname")} to check`}
          </button>
        ))}
      </nav>
      <Alert problem={problem} />
      {tab === "homework" && <HomeworkTab detail={detail} now={now} reload={reload} />}
      {tab === "students" && <StudentsTab detail={detail} reload={reload} onCards={setCards} />}
      {tab === "settings" && <SettingsTab detail={detail} reload={reload} />}
    </>
  );
}

interface TabProps {
  detail: ClassDetail;
  reload: () => Promise<void>;
}

function HomeworkTab({ detail, now, reload }: TabProps & { now: number }) {
  const roster = useRoster();
  const { assignments, seats, id } = detail;
  if (!seats.length) return <p>There are no students yet. Add some under “Students and cards”.</p>;
  if (!assignments.length)
    return (
      <p>
        No homework yet. <Link to={`/teach/assign?class=${id}`}>Assign some</Link>, and results will appear here by
        themselves.
      </p>
    );
  return (
    <>
      <div className="row wrap">
        <p className="hint">Choose a result to see the work, excuse it or give more time.</p>
        <span className="spacer" />
        <button onClick={() => void reload()}>Refresh</button>
      </div>
      <div className="results">
        <table>
          <thead>
            <tr>
              <th scope="col">Student</th>
              {assignments.map((a) => (
                <th scope="col" key={a.id}>
                  <Link to={`/teach/class/${id}/edit/${a.id}`} title="Change this homework">
                    {a.title}
                  </Link>
                  <div className="hint">
                    {a.opensAt > now ? `Opens ${showDay(a.opensAt)}` : `Due ${showDay(a.dueAt)}`}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {seats.map((s) => (
              <tr key={s.id}>
                <th scope="row">
                  {roster.label(id, s.number)}
                  {roster.nameOf(id, s.number) && <span className="hint"> {s.number}</span>}
                </th>
                {assignments.map((a) => {
                  const r = resultFor(detail, a, s.id, now);
                  return (
                    <td key={a.id} className={STATUS[r.status].look}>
                      <Link to={`/teach/class/${id}/work/${a.id}/${s.id}`}>
                        {statusWords(r)}
                        {r.extra.counted > 0 && <span className="hint"> +{r.extra.points} extra</span>}
                        {r.override?.score != null && <span className="hint"> your score: {r.override.score}</span>}
                        {r.flags.map((f) => (
                          <span key={f} className={`pace ${f}`}>
                            {PACE[f].words}
                          </span>
                        ))}
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Finished</th>
              {assignments.map((a) => {
                const all = seats.map((s) => resultFor(detail, a, s.id, now).status);
                const due = all.filter((s) => s !== "excused").length;
                return (
                  <td key={a.id}>
                    {all.filter((s) => s === "done" || s === "late").length} of {due}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
      <PaceKey flags={assignments.flatMap((a) => seats.flatMap((s) => resultFor(detail, a, s.id, now).flags))} />
      <DownloadPanel detail={detail} />
    </>
  );
}

/** What the speed flags mean, when there are any. */
function PaceKey({ flags }: { flags: PaceFlag[] }) {
  const seen = (["perfect", "rushing"] as const).filter((f) => flags.includes(f));
  if (!seen.length) return null;
  return (
    <section className="class-box">
      {seen.map((f) => (
        <p key={f}>
          <span className={`pace ${f}`}>{PACE[f].words}</span> {PACE[f].meaning}
        </p>
      ))}
      <p className="hint">
        Only you see these, and they never change points. They're a sign to look closer, not proof.
      </p>
    </section>
  );
}

function StudentsTab({ detail, reload, onCards }: TabProps & { onCards: (cards: Card[]) => void }) {
  const roster = useRoster();
  const { id, seats } = detail;
  const { run, busy, problem } = useAction();
  const nicknames = useNicknames(id, reload);
  const { reload: reloadAll } = useTeach();
  const [chosen, setChosen] = useState<string[]>([]);
  const [more, setMore] = useState(1);
  const [pasted, setPasted] = useState("");
  const list = pastedNames(pasted);

  const names = () => Object.fromEntries(seats.map((s) => [s.number, roster.nameOf(id, s.number) ?? ""]));
  const move = (from: number, by: number) => {
    const order = seats.map((s) => s.id);
    [order[from], order[from + by]] = [order[from + by], order[from]];
    void run(orderSeats(id, order)).then(reload);
  };
  const byName = () => {
    const last = (n: number) => roster.nameOf(id, n);
    const order = [...seats].sort((a, b) => {
      const [x, y] = [last(a.number), last(b.number)];
      // Seats without a name go last.
      return x === null || y === null ? Number(x === null) - Number(y === null) : x.localeCompare(y);
    });
    void run(
      orderSeats(
        id,
        order.map((s) => s.id),
      ),
    ).then(reload);
  };
  const picked = seats.filter((s) => chosen.includes(s.id));

  return (
    <>
      <Alert problem={problem ?? nicknames.problem} />
      <NicknamesToCheck detail={detail} reload={reload} />
      {seats.length > 0 && (
        <>
          <p className="hint">In your gradebook's order. Spreadsheets use the same order.</p>
          <table className="seat-table">
            <thead>
              <tr>
                <th scope="col">Choose</th>
                <th scope="col">Seat</th>
                <th scope="col">Name (stays on this computer)</th>
                <th scope="col">Nickname</th>
                <th scope="col">Order</th>
              </tr>
            </thead>
            <tbody>
              {seats.map((s, i) => (
                <tr key={s.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Choose seat ${s.number}`}
                      checked={chosen.includes(s.id)}
                      onChange={() => setChosen((c) => (c.includes(s.id) ? c.filter((x) => x !== s.id) : [...c, s.id]))}
                    />
                  </td>
                  <td>{s.number}</td>
                  <td>
                    <NameBox
                      key={roster.nameOf(id, s.number)}
                      label={`Name for seat ${s.number}`}
                      name={roster.nameOf(id, s.number) ?? ""}
                      onName={(name) => roster.setNames(id, { ...names(), [s.number]: name })}
                    />
                  </td>
                  <td>
                    {s.nickname !== null && (
                      <span className="row">
                        {s.nickname}
                        <button
                          aria-label={`Take back ${s.nickname}`}
                          disabled={nicknames.busy}
                          onClick={() => void nicknames.decide([s], "remove")}
                        >
                          Take back
                        </button>
                      </span>
                    )}
                  </td>
                  <td className="row">
                    <button
                      aria-label={`Move seat ${s.number} up`}
                      disabled={busy || i === 0}
                      onClick={() => move(i, -1)}
                    >
                      ↑
                    </button>
                    <button
                      aria-label={`Move seat ${s.number} down`}
                      disabled={busy || i === seats.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      ↓
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row wrap">
            <button disabled={busy} onClick={byName}>
              Sort by name
            </button>
            <button
              disabled={busy || !picked.length}
              onClick={() => void run(replaceCards(id, chosen)).then((r) => r && onCards(r.cards))}
            >
              Replace {picked.length === 1 ? "this card" : "these cards"}
            </button>
            {picked.length > 0 && (
              <Sure
                label={`Delete ${plural(picked.length, "student")}`}
                yes="Delete"
                busy={busy}
                onYes={async () => {
                  if (!(await run(deleteSeats(id, chosen)))) return;
                  roster.forgetSeats(
                    id,
                    picked.map((s) => s.number),
                  );
                  setChosen([]);
                  await Promise.all([reload(), reloadAll()]);
                }}
              >
                This deletes {picked.map((s) => roster.label(id, s.number)).join(", ")} and all their work. It can't be
                undone. Spreadsheets you saved are yours to delete.
              </Sure>
            )}
          </div>
          <p className="hint">Replacing a card stops the old one at once, and signs out anyone using it.</p>
          <section className="class-box">
            <h2>Paste a list of names</h2>
            <p>One on each line, in the same order as the table above. They stay on this computer.</p>
            <textarea
              rows={5}
              value={pasted}
              aria-label="Names, one on each line"
              autoComplete="off"
              onChange={(e) => setPasted(e.target.value)}
            />
            <div className="row wrap">
              <button
                disabled={!list.length}
                onClick={() => {
                  const given = names();
                  seats.forEach((s, i) => i < list.length && (given[s.number] = list[i]));
                  roster.setNames(id, given);
                  setPasted("");
                }}
              >
                Use these names
              </button>
              {list.length > 0 && list.length !== seats.length && (
                <span className="hint">
                  {plural(list.length, "name")} for {plural(seats.length, "student")}
                </span>
              )}
            </div>
          </section>
        </>
      )}
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault();
          void run(addSeats(id, more)).then((r) => {
            if (r) onCards(r.cards);
            void reloadAll();
          });
        }}
      >
        <label className="row">
          Add students
          <input
            type="number"
            min={1}
            max={60 - seats.length}
            value={more}
            onChange={(e) => setMore(+e.target.value)}
          />
        </label>
        <button disabled={busy || seats.length >= 60}>Make {more === 1 ? "a card" : "cards"}</button>
      </form>
      <RosterPanel />
    </>
  );
}

/** Saves when the teacher leaves the box or presses Enter, not at every letter. */
function NameBox({ label, name, onName }: { label: string; name: string; onName: (name: string) => void }) {
  const [value, setValue] = useState(name);
  const done = () => value !== name && onName(value);
  return (
    <input
      type="text"
      aria-label={label}
      value={value}
      maxLength={80}
      autoComplete="off"
      onChange={(e) => setValue(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => e.key === "Enter" && done()}
    />
  );
}

function SettingsTab({ detail, reload }: TabProps) {
  const { run, busy, problem } = useAction();
  const { reload: reloadAll } = useTeach();
  const roster = useRoster();
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  return (
    <>
      <Alert problem={problem} />
      <ClassForm
        start={detail}
        save="Save"
        busy={busy}
        onSave={(settings) =>
          void run(editClass(detail.id, settings)).then(async (ok) => {
            setSaved(!!ok);
            if (ok) await Promise.all([reload(), reloadAll()]);
          })
        }
      />
      {saved && <p role="status">Saved.</p>}
      <section>
        <h2>Delete this class</h2>
        <Sure
          label={`Delete ${detail.label}`}
          yes="Delete the class"
          busy={busy}
          onYes={async () => {
            if (!(await run(deleteClass(detail.id)))) return;
            roster.forgetClass(detail.id);
            await reloadAll();
            void navigate("/teach");
          }}
        >
          This deletes {detail.label}, its {plural(detail.seats.length, "student")}, and all their work. It can't be
          undone. Spreadsheets you saved are yours to delete.
        </Sure>
      </section>
    </>
  );
}
