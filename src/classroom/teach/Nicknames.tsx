import type { ClassDetail } from "../../core/classApi";
import { useRoster } from "../roster/useRoster";
import { useNicknames } from "./hooks";
import { Alert } from "./parts";

/** Nicknames students have asked for, to say yes or no to. Nothing at all when there are none. */
export function NicknamesToCheck({ detail, reload }: { detail: ClassDetail; reload: () => Promise<void> }) {
  const roster = useRoster();
  const { decide, busy, problem } = useNicknames(detail.id, reload);
  const waiting = detail.seats.filter((s) => s.proposed !== null);
  if (!waiting.length) return <Alert problem={problem} />;
  return (
    <section className="class-notice" aria-label="Nicknames to check">
      <h2>Nicknames to check</h2>
      <p>Only you and the student can see these. Once approved, a nickname shows on the student's page and in games.</p>
      <Alert problem={problem} />
      <ul className="homework-list">
        {waiting.map((s) => (
          <li key={s.id}>
            <div>
              <h3>{s.proposed}</h3>
              <p className="hint">
                {roster.label(detail.id, s.number)}
                {s.nickname !== null && `, now called ${s.nickname}`}
              </p>
            </div>
            <button aria-label={`Approve ${s.proposed}`} disabled={busy} onClick={() => void decide([s], "approve")}>
              Approve
            </button>
            <button aria-label={`Say no to ${s.proposed}`} disabled={busy} onClick={() => void decide([s], "refuse")}>
              Say no
            </button>
          </li>
        ))}
      </ul>
      {waiting.length > 1 && (
        <button className="primary" disabled={busy} onClick={() => void decide(waiting, "approve")}>
          Approve all {waiting.length}
        </button>
      )}
    </section>
  );
}
