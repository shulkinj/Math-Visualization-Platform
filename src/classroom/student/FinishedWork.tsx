import type { ReactNode } from "react";
import type { StudentSet } from "../../core/classApi";
import { outcomeAt, type AnyPractice, type SetProgress } from "../../core/practice";
import { getMeta } from "../../core/registry";
import { describe } from "../sheets/results";

const RESULT = { first: "Right first time", later: "Right in the end", missed: "Not this time", open: "" };

/** A finished set, opened again: each problem, and what the student said. */
export function FinishedWork({
  set,
  practice,
  progress,
  back,
  children,
}: {
  set: StudentSet;
  practice: AnyPractice;
  progress: SetProgress;
  back: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="class-main finished-work">
      <p>{back}</p>
      <h1>{set.title || getMeta(set.activity)?.title}</h1>
      <div className="results">
        <table>
          <thead>
            <tr>
              <th scope="col">Problem</th>
              <th scope="col">Your answers</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {set.problems.map((problem, i) => {
              const outcome = outcomeAt(progress, i);
              return (
                <tr key={i}>
                  <td>
                    {i + 1}. {describe(practice, problem)}
                  </td>
                  <td>
                    {progress.attempts
                      .filter((a) => a.index === i)
                      .map((a) => a.checked.detail)
                      .filter(Boolean)
                      .join(", then ")}
                  </td>
                  <td className={outcome === "missed" ? "quiet" : "good"}>{RESULT[outcome]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row wrap">{children}</div>
    </main>
  );
}
