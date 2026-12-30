import type { ReactNode } from "react";
import type { Problem } from "./api";
import { PROBLEMS } from "./words";

/** Something went wrong, in place of a whole page. `children` are the other ways on. */
export function Trouble({ problem, retry, children }: { problem: Problem; retry?: () => void; children?: ReactNode }) {
  const [title, detail] = PROBLEMS[problem];
  return (
    <main className="center-message">
      <h1>{title}</h1>
      <p className="class-detail">{detail}</p>
      {retry && ["offline", "server", "slow-down"].includes(problem) && (
        <button className="primary" onClick={retry}>
          Try again
        </button>
      )}
      {children}
    </main>
  );
}
