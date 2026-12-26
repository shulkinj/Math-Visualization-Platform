import { useState, type ReactNode } from "react";
import type { ClassSettings, GradebookForm } from "../../core/classApi";
import type { Problem } from "../api";
import { problemLine } from "../words";
import { boxDate, FORMS, fromBox } from "./hooks";

/** What went wrong with the last thing the teacher did. */
export const Alert = ({ problem }: { problem: Problem | null }) =>
  problem && (
    <p className="control-error" role="alert">
      {problemLine(problem)}
    </p>
  );

/** While a class loads, or instead of it. */
export const Waiting = ({ problem }: { problem: Problem | null }) =>
  problem ? <Alert problem={problem} /> : <p className="hint">Loading…</p>;

/** Asks once more, in the page, before something that can't be undone. */
export function Sure({
  label,
  children,
  yes,
  onYes,
  busy = false,
}: {
  label: string;
  children: ReactNode;
  yes: string;
  onYes: () => Promise<unknown> | void;
  busy?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  return (
    <div className="class-notice" role="alertdialog" aria-label={label}>
      <p>{children}</p>
      <div className="row">
        <button autoFocus onClick={() => setAsking(false)}>
          Cancel
        </button>
        <button
          className="danger"
          disabled={busy}
          onClick={() => void Promise.resolve(onYes()).then(() => setAsking(false))}
        >
          {yes}
        </button>
      </div>
    </div>
  );
}

export function ClassForm({
  start,
  save,
  busy,
  onSave,
  children,
}: {
  start: ClassSettings;
  save: string;
  busy: boolean;
  onSave: (settings: ClassSettings) => void;
  children?: ReactNode;
}) {
  const [label, setLabel] = useState(start.label);
  const [gradebook, setGradebook] = useState(start.gradebook);
  const [end, setEnd] = useState(() => boxDate(start.yearEnd));
  const yearEnd = fromBox(end);
  return (
    <form
      className="class-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (label.trim() && !Number.isNaN(yearEnd)) onSave({ label, gradebook, yearEnd });
      }}
    >
      <label>
        Class
        <input
          type="text"
          value={label}
          maxLength={40}
          required
          placeholder="Period 2"
          onChange={(e) => setLabel(e.target.value)}
        />
        <span className="hint">Students see this. Don't put anyone's name in it.</span>
      </label>
      <label>
        Your gradebook takes
        <select value={gradebook} onChange={(e) => setGradebook(e.target.value as GradebookForm)}>
          {Object.entries(FORMS).map(([id, words]) => (
            <option key={id} value={id}>
              {words}
            </option>
          ))}
        </select>
      </label>
      <label>
        Last day of school
        <input type="date" value={end} required onChange={(e) => setEnd(e.target.value)} />
        <span className="hint">Everything about the class is deleted 60 days later.</span>
      </label>
      {children}
      <button className="primary" disabled={busy}>
        {save}
      </button>
    </form>
  );
}
