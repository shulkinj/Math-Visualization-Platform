import { useState } from "react";
import { Link } from "react-router";
import type { OpeningQuestion } from "../../core/topics";

interface Props {
  title: string;
  /** Where its solid button goes. It's the only one on the page. */
  to: string;
  /** With a question, the button waits for a guess. */
  question?: OpeningQuestion;
}

/**
 * The first thing to do in a subject. A guess is never marked, saved or sent.
 * Phase 2.1 puts a signed-in student's own next step here instead: see docs/CLASSROOM_PLATFORM_PROMPT.md.
 */
export function FirstThing({ title, to, question }: Props) {
  const [guess, setGuess] = useState<string | null>(null);
  const go = (words: string, label?: string) => (
    <Link className="first-go" to={to} aria-label={label}>
      {words}
    </Link>
  );
  if (!question)
    return (
      <div className="first-thing" role="group" aria-label="Start here">
        <p>
          <span>Start here</span> {title}
        </p>
        {go("Start", `Start ${title}`)}
      </div>
    );
  return (
    <div className="first-thing asks" role="group" aria-labelledby="first-ask">
      <p id="first-ask">{question.ask}</p>
      <div className="first-answers">
        {question.answers.map((a) => (
          <button key={a} aria-pressed={guess === a} onClick={() => setGuess(a)}>
            {a}
          </button>
        ))}
        {guess !== null && go("Find out")}
      </div>
    </div>
  );
}
