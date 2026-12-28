import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { ActivitySettings, Assignment, ClassDetail, Late, NewAssignment } from "../../core/classApi";
import type { AnyPractice } from "../../core/practice";
import { hasPractice, loadPractice } from "../../core/practice/registry";
import { listVisualizations } from "../../core/registry";
import { decodeShare } from "../../core/share";
import { assign, deleteAssignment, editAssignment, getClass, type AssignmentEdit, type Problem } from "../api";
import { SetPlayer } from "../../components/practice/SetPlayer";
import { useRoster } from "../roster/useRoster";
import { boxDate, DAY, fromBox, useAction, useClassDetail, useTeach } from "./hooks";
import { Alert, Sure, Waiting } from "./parts";

const assignable = () => listVisualizations().filter((v) => hasPractice(v.id));

/** `#/teach/assign`: new homework. "Assign to a class" beside an activity opens it with the activity filled in. */
export function AssignPage() {
  const [search] = useSearchParams();
  const { workspace } = useTeach();
  const navigate = useNavigate();
  const { run, busy, problem } = useAction();
  const wanted = search.get("activity");
  const [activity, setActivity] = useState(wanted && hasPractice(wanted) ? wanted : assignable()[0].id);
  const share = useMemo(() => decodeShare(search.get("s")), [search]);
  const [classes, setClasses] = useState<string[]>(() => {
    const given = search.get("class");
    if (given) return [given];
    return workspace.classes.length === 1 ? [workspace.classes[0].id] : [];
  });
  const details = useDetails(classes);

  if (!workspace.classes.length)
    return (
      <p>
        First, <Link to="/teach">make a class</Link>.
      </p>
    );
  return (
    <>
      <h1>Assign homework</h1>
      {wanted && !hasPractice(wanted) && (
        <p className="class-notice">That activity doesn't have checked problems yet, so choose another one.</p>
      )}
      <div className="class-form">
        <label>
          Activity
          <select value={activity} onChange={(e) => setActivity(e.target.value)}>
            {assignable().map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Classes</legend>
          {workspace.classes.map((c) => (
            <label key={c.id} className="row">
              <input
                type="checkbox"
                checked={classes.includes(c.id)}
                onChange={() => setClasses((l) => (l.includes(c.id) ? l.filter((x) => x !== c.id) : [...l, c.id]))}
              />
              {c.label}
            </label>
          ))}
          {!classes.length && <p className="hint">Choose at least one class.</p>}
        </fieldset>
      </div>
      <Details
        key={activity}
        activity={activity}
        note={share?.t ?? ""}
        classes={details}
        save="Assign"
        busy={busy || !classes.length || details.length !== classes.length}
        problem={problem}
        onSave={(edit, sameForAll) => {
          const settings: ActivitySettings = {
            ...(share?.p && activity === wanted && { p: share.p }),
            ...(share?.lock && activity === wanted && { lock: share.lock }),
            ...(share?.hide && activity === wanted && { hide: true }),
          };
          const spec: NewAssignment = { ...edit, activity, classes, settings, sameForAll };
          void run(assign(spec)).then((ok) => ok && void navigate(`/teach/class/${classes[0]}`));
        }}
      />
    </>
  );
}

/** The seats in each class, for giving some students different work. */
function useDetails(ids: string[]) {
  const [known, setKnown] = useState<Record<string, ClassDetail>>({});
  const missing = ids.find((id) => !known[id]);
  useEffect(() => {
    if (missing) void getClass(missing).then((r) => r.ok && setKnown((k) => ({ ...k, [missing]: r.data })));
  }, [missing]);
  return ids.flatMap((id) => known[id] ?? []);
}

/** `#/teach/class/:id/edit/:assignment` */
export function EditPage() {
  const { id = "", assignment = "" } = useParams();
  const { detail, problem: missing } = useClassDetail(id);
  const { run, busy, problem } = useAction();
  const navigate = useNavigate();
  const homework = detail?.assignments.find((a) => a.id === assignment);
  const back = () => void navigate(`/teach/class/${id}`);
  if (!detail) return <Waiting problem={missing} />;
  if (!homework) return <p>That homework isn't in this class any more.</p>;
  return (
    <>
      <p>
        <Link to={`/teach/class/${id}`}>← {detail.label}</Link>
      </p>
      <h1>{homework.title}</h1>
      <Details
        activity={homework.activity}
        start={homework}
        note={homework.note}
        classes={[detail]}
        save="Save"
        busy={busy}
        problem={problem}
        onSave={(edit) => void run(editAssignment(assignment, edit)).then((ok) => ok && back())}
      />
      <section>
        <h2>Delete this homework</h2>
        <Sure
          label="Delete"
          yes="Delete the homework"
          busy={busy}
          onYes={() => run(deleteAssignment(assignment)).then((ok) => void (ok && back()))}
        >
          This deletes the homework and everyone's work on it. It can't be undone.
        </Sure>
      </section>
    </>
  );
}

interface DetailsProps {
  activity: string;
  start?: Assignment;
  note: string;
  classes: ClassDetail[];
  save: string;
  busy: boolean;
  problem: Problem | null;
  onSave: (edit: AssignmentEdit, sameForAll: boolean) => void;
}

function Details(props: DetailsProps) {
  const { activity } = props;
  const [practice, setPractice] = useState<AnyPractice | null>(null);
  useEffect(() => void loadPractice(activity).then(setPractice), [activity]);
  return practice ? <DetailsForm {...props} practice={practice} /> : <p className="hint">Loading…</p>;
}

type Way = { mode: string | null; level: number };

function DetailsForm({
  practice,
  activity,
  start,
  note: firstNote,
  classes,
  save,
  busy,
  problem,
  onSave,
}: DetailsProps & { practice: AnyPractice }) {
  const roster = useRoster();
  const { modes, levels } = practice;
  const [way, setWay] = useState<Way>({
    mode: start?.mode ?? modes?.[0].id ?? null,
    level: start?.level ?? levels[0].id,
  });
  const usualTitle = `${listVisualizations().find((v) => v.id === activity)?.title}: ${levels.find((l) => l.id === way.level)?.label}`;
  const [title, setTitle] = useState<string | null>(start?.title ?? null);
  const [note, setNote] = useState(firstNote);
  const [count, setCount] = useState(start?.count ?? 6);
  const [points, setPoints] = useState(start?.points ?? 10);
  const [opens, setOpens] = useState(() => boxDate(start?.opensAt ?? Date.now(), true));
  const [due, setDue] = useState(() => boxDate(start?.dueAt ?? fromBox(boxDate(Date.now() + DAY)), true));
  const [late, setLate] = useState<Late>(start?.late ?? "accept");
  const [same, setSame] = useState(start?.sameForAll ?? false);
  const [extra, setExtra] = useState(start?.extra ?? null);
  const [own, setOwn] = useState<Record<string, Way>>(() =>
    Object.fromEntries(
      classes.flatMap((c) =>
        c.targets.filter((t) => t.assignment === start?.id).map((t) => [t.seat, { mode: t.mode, level: t.level }]),
      ),
    ),
  );
  const [trying, setTrying] = useState(false);

  const started = new Set(
    classes.flatMap((c) =>
      c.sets
        .filter((s) => {
          const restarts = c.overrides.find((o) => o.assignment === s.assignment && o.seat === s.seat)?.restarts ?? 0;
          return s.assignment === start?.id && s.kind === "required" && s.number === restarts;
        })
        .map((s) => s.seat),
    ),
  );
  const fixed = started.size > 0;
  const [opensAt, dueAt] = [fromBox(opens), fromBox(due)];
  const wrongDates = dueAt <= opensAt;

  const ways = (value: Way, onChange: (w: Way) => void, label: string, disabled = false) => (
    <>
      {modes && (
        <select
          aria-label={`Mode ${label}`}
          value={value.mode ?? ""}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, mode: e.target.value })}
        >
          {modes.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      )}
      <select
        aria-label={`Level ${label}`}
        value={value.level}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, level: Number(e.target.value) })}
      >
        {levels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.id}. {l.label}
          </option>
        ))}
      </select>
    </>
  );

  if (trying)
    return (
      <Preview
        activity={activity}
        practice={practice}
        way={way}
        count={count}
        note={note}
        onDone={() => setTrying(false)}
      />
    );
  return (
    <form
      className="class-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (wrongDates || Number.isNaN(opensAt + dueAt)) return;
        const seats = new Set(classes.flatMap((c) => c.seats.map((s) => s.id)));
        const targets = Object.entries(own)
          .filter(([seat]) => seats.has(seat))
          .map(([seat, w]) => ({ seat, ...w }));
        const name = (title ?? usualTitle).slice(0, 80);
        onSave({ ...way, title: name, note, count, points, opensAt, dueAt, late, extra, targets }, same);
      }}
    >
      <fieldset>
        <legend>What to do</legend>
        <div className="row wrap">{ways(way, setWay, "for the class", fixed)}</div>
        {modes && <p className="hint">{modes.find((m) => m.id === way.mode)?.about}</p>}
        <label className="row">
          Problems
          <input
            type="number"
            min={1}
            max={30}
            required
            disabled={fixed}
            value={count}
            onChange={(e) => setCount(+e.target.value)}
          />
        </label>
        {fixed && <p className="hint">Students have started, so these can't change now.</p>}
        <label className="row">
          <input type="checkbox" checked={same} disabled={!!start} onChange={(e) => setSame(e.target.checked)} />
          Give everyone the same problems
        </label>
        <button type="button" onClick={() => setTrying(true)}>
          Try it yourself
        </button>
      </fieldset>
      <label>
        Title
        <input
          type="text"
          maxLength={80}
          required
          value={title ?? usualTitle}
          onChange={(e) => setTitle(e.target.value)}
        />
        <span className="hint">Students see the title and the note. Don't put anyone's name in them.</span>
      </label>
      <label>
        Note for students (optional)
        <input type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <fieldset>
        <legend>Dates</legend>
        <div className="row wrap">
          <label className="row">
            Opens
            <input type="datetime-local" required value={opens} onChange={(e) => setOpens(e.target.value)} />
          </label>
          <label className="row">
            Due
            <input type="datetime-local" required value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        </div>
        {wrongDates && (
          <p className="control-error" role="alert">
            The due date has to come after it opens.
          </p>
        )}
        <label className="row">
          <input type="radio" name="late" checked={late === "accept"} onChange={() => setLate("accept")} />
          Accept late work, marked “late”, for full points
        </label>
        <label className="row">
          <input type="radio" name="late" checked={late === "close"} onChange={() => setLate("close")} />
          Close it at the due date
        </label>
      </fieldset>
      <label className="row">
        Points
        <input
          type="number"
          min={0}
          max={1000}
          step="any"
          required
          value={points}
          onChange={(e) => setPoints(+e.target.value)}
        />
      </label>
      <p className="hint">
        A problem that's right in the end earns full points. The tries and hints it took are kept, and shown separately.
      </p>
      <fieldset>
        <legend>Extra credit</legend>
        <label className="row">
          <input
            type="checkbox"
            checked={!!extra}
            onChange={(e) => setExtra(e.target.checked ? { points: 1, accuracy: 80, cap: 3 } : null)}
          />
          Offer new practice sets once the homework is finished
        </label>
        {extra && (
          <div className="row wrap">
            <label className="row">
              <input
                type="number"
                aria-label="Points for each set"
                min={0}
                max={1000}
                step="any"
                value={extra.points}
                onChange={(e) => setExtra({ ...extra, points: +e.target.value })}
              />
              points a set, for at least
            </label>
            <label className="row">
              <input
                type="number"
                aria-label="Percent right first time"
                min={0}
                max={100}
                value={extra.accuracy}
                onChange={(e) => setExtra({ ...extra, accuracy: +e.target.value })}
              />
              % right first time, up to
            </label>
            <label className="row">
              <input
                type="number"
                aria-label="Most sets that count"
                min={1}
                max={20}
                value={extra.cap}
                onChange={(e) => setExtra({ ...extra, cap: +e.target.value })}
              />
              sets
            </label>
          </div>
        )}
      </fieldset>
      <details>
        <summary>
          Different work for some students{Object.keys(own).length > 0 && ` (${Object.keys(own).length})`}
        </summary>
        <p className="hint">Students see only their own, and nothing tells them it's easier or harder.</p>
        {classes.map((c) =>
          c.seats.map((s) => {
            const label = `for ${roster.label(c.id, s.number)}`;
            const locked = started.has(s.id);
            return (
              <div className="row wrap own-work" key={s.id}>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={!!own[s.id]}
                    disabled={locked}
                    onChange={(e) =>
                      setOwn((o) =>
                        e.target.checked
                          ? { ...o, [s.id]: way }
                          : Object.fromEntries(Object.entries(o).filter(([seat]) => seat !== s.id)),
                      )
                    }
                  />
                  {classes.length > 1 && `${c.label}, `}
                  {roster.label(c.id, s.number)}
                </label>
                {own[s.id] && ways(own[s.id], (w) => setOwn((o) => ({ ...o, [s.id]: w })), label, locked)}
                {locked && <span className="hint">started</span>}
              </div>
            );
          }),
        )}
      </details>
      <Alert problem={problem} />
      <button className="primary" disabled={busy}>
        {save}
      </button>
    </form>
  );
}

/** Works through a set as a student would. Nothing is sent or saved. */
function Preview({
  activity,
  practice,
  way,
  count,
  note,
  onDone,
}: {
  activity: string;
  practice: AnyPractice;
  way: Way;
  count: number;
  note: string;
  onDone: () => void;
}) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const problems = useMemo(
    () => practice.generate({ seed, mode: way.mode ?? undefined, level: way.level, count }),
    [practice, seed, way, count],
  );
  return (
    <div className="preview" role="dialog" aria-label="Preview">
      <SetPlayer
        key={seed}
        id={activity}
        practice={practice}
        problems={problems}
        note={note}
        back={<button onClick={onDone}>← Stop trying it</button>}
        saving={<span className="hint">Preview: nothing is saved</span>}
        check={async (index, raw) =>
          practice.check(problems[index], practice.parseResponse(JSON.parse(JSON.stringify(raw))))
        }
      >
        <button onClick={() => setSeed((s) => s + 1)}>New problems</button>
        <button className="primary" onClick={onDone}>
          Back to the assignment
        </button>
      </SetPlayer>
    </div>
  );
}
