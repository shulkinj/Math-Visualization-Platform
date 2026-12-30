import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { StudentHome } from "../../core/classApi";
import { nextSteps, type Practicable } from "../../core/nextSteps";
import { listVisualizations } from "../../core/registry";
import { groupByTopic } from "../../core/topics";
import "./card.css";

/** Every activity with a practice set, in teaching order. */
const PRACTICABLE: readonly Practicable[] = groupByTopic(listVisualizations().filter((m) => m.practice)).flatMap((s) =>
  s.subtopics.flatMap((u) => u.items.map(({ id, title }) => ({ id, title, subject: s.name }))),
);

/**
 * One suggestion for a signed-in student, with the only solid button on the page. "Show another" goes round the rest.
 * With nothing to suggest it's `children`: what a visitor sees.
 */
export function NextStep({ home, subject, children }: { home: StudentHome; subject?: string; children?: ReactNode }) {
  const [turn, setTurn] = useState(0);
  const steps = nextSteps(home, home.now, PRACTICABLE, subject);
  if (!steps.length) return children;
  const step = steps[turn % steps.length];
  return (
    <div className="first-thing next-step" role="group" aria-label="Next step">
      <p aria-live="polite">
        <span>{step.reason}</span> {step.title}
      </p>
      <Link className="first-go" to={step.to} aria-label={`${step.button}: ${step.title}`}>
        {step.button}
      </Link>
      {steps.length > 1 && <button onClick={() => setTurn(turn + 1)}>Show another</button>}
    </div>
  );
}
