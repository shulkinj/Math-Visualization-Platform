import { useMemo, useState } from "react";
import type { ClassDetail, SetWork } from "../../core/classApi";
import type { AnyPractice } from "../../core/practice";
import { loadPractice } from "../../core/practice/registry";
import { exportWork } from "../api";
import { download } from "../roster/files";
import { useRoster } from "../roster/useRoster";
import { boxDate, fromBox, useAction } from "../teach/hooks";
import { Alert } from "../teach/parts";
import { csvText } from "./csv";
import {
  attemptsSheet,
  classroomSheet,
  extraSheet,
  fileName,
  helpSheet,
  homeworkSheet,
  plainRows,
  type SheetOptions,
} from "./results";
import { xlsxFile } from "./xlsx";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Makes the spreadsheet here, in the teacher's browser, which is the only place that has names. */
export function DownloadPanel({ detail }: { detail: ClassDetail }) {
  const roster = useRoster();
  const { run, busy, problem } = useAction();
  const [withNames, setWithNames] = useState(true);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [left, setLeft] = useState<string[]>([]);

  const inDates = useMemo(
    () =>
      detail.assignments.filter(
        (a) => (!from || a.dueAt >= fromBox(`${from}T00:00`)) && (!to || boxDate(a.dueAt) <= to),
      ),
    [detail, from, to],
  );
  const assignments = inDates.filter((a) => !left.includes(a.id));
  const now = () => Date.now();

  const options = (): SheetOptions => ({
    assignments,
    nameOf: withNames ? (seat) => roster.nameOf(detail.id, seat) : null,
    now: now(),
  });

  /** Every answer. Asking for it also notes in the log that results were exported. */
  const allWork = async () => {
    const work: SetWork[] = [];
    let after: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof run<{ sets: SetWork[]; next: string | null }>>> = await run(
        exportWork(
          detail.id,
          assignments.map((a) => a.id),
          after,
        ),
      );
      if (!page) return null;
      work.push(...page.sets);
      after = page.next;
    } while (after);
    return work;
  };

  const excel = async () => {
    const work = await allWork();
    if (!work) return;
    const ids = [...new Set(assignments.map((a) => a.activity))];
    const loaded = await Promise.all(
      ids.map((id) =>
        loadPractice(id).then(
          (p) => [id, p] as const,
          () => null,
        ),
      ),
    );
    const practices: Record<string, AnyPractice> = Object.fromEntries(loaded.filter((x) => x !== null));
    const o = options();
    const sheets = [
      homeworkSheet(detail, o),
      classroomSheet(detail, o),
      extraSheet(detail, o),
      helpSheet(detail, o),
      attemptsSheet(detail, o, work, practices),
    ];
    download(`${fileName(detail.label, "homework", now())}.xlsx`, xlsxFile(sheets) as BlobPart, XLSX);
  };
  const csv = async () => {
    // Nothing more is needed for this one, but the log should still say that it was exported.
    if (!(await run(exportWork(detail.id, [], null)))) return;
    const text = csvText(plainRows(homeworkSheet(detail, options())));
    download(`${fileName(detail.label, "homework", now())}.csv`, text, "text/csv;charset=utf-8");
  };

  return (
    <section className="class-box">
      <h2>Download spreadsheet</h2>
      <Alert problem={problem} />
      <div className="row wrap">
        <label className="row">
          Due from
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="row">
          to
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="row">
          <input type="checkbox" checked={withNames} onChange={(e) => setWithNames(e.target.checked)} />
          Include names
        </label>
      </div>
      <details>
        <summary>
          {assignments.length} of {detail.assignments.length} assignments
        </summary>
        {inDates.map((a) => (
          <label key={a.id} className="row">
            <input
              type="checkbox"
              checked={!left.includes(a.id)}
              onChange={() => setLeft((l) => (l.includes(a.id) ? l.filter((x) => x !== a.id) : [...l, a.id]))}
            />
            {a.title}
          </label>
        ))}
      </details>
      <div className="row wrap">
        <button className="primary" disabled={busy || !assignments.length} onClick={() => void excel()}>
          Download Excel file
        </button>
        <button disabled={busy || !assignments.length} onClick={() => void csv()}>
          Just homework, as CSV
        </button>
      </div>
      <p className="hint">
        The first tab has a block to copy into your gradebook. “For Google Classroom” lists scores by last name, to type
        down each column there: Classroom can't open a spreadsheet of grades. The file is made in this browser. It's a
        student record, so keep it somewhere safe, and delete it when you're done with it.
      </p>
    </section>
  );
}
