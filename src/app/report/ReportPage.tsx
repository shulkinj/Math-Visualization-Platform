import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router";
import { SiteFooter } from "../../components/SiteFooter";
import { KEEP_REPORT_DAYS, MOST_COMMENT, type ReportSection } from "../../core/reports";
import { TopBar } from "../site/TopBar";
import { PLACES, placeAt } from "./places";
import { sendReport } from "./send";
import "./report.css";

/** Chosen in the second menu for something that isn't on its list. */
const SOMETHING_ELSE = "other";

/** `#/report`: says what's broken, and where. */
export default function ReportPage() {
  const { state } = useLocation() as { state: { from?: string } | null };
  const [start] = useState(() => placeAt(state?.from));
  const [section, setSection] = useState<ReportSection | "">(start?.section ?? "");
  const [item, setItem] = useState(start?.item ?? "");
  const [comment, setComment] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [stage, setStage] = useState<"writing" | "sending" | "sent">("writing");

  const place = section && section !== "other" ? PLACES[section] : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!section || stage !== "writing") return;
    if (!comment.trim()) return setProblem("Write what went wrong first.");
    setStage("sending");
    setProblem(null);
    const wrong = await sendReport({
      section,
      item: place && item !== SOMETHING_ELSE ? item : null,
      comment: comment.trim(),
    });
    setProblem(wrong);
    setStage(wrong ? "writing" : "sent");
  };

  return (
    <div className="site-page">
      <TopBar section={null} />
      <main className="reading">
        <h1>Report a bug</h1>
        {stage === "sent" ? (
          <Sent
            again={() => {
              setComment("");
              setStage("writing");
            }}
          />
        ) : (
          <form className="report" onSubmit={submit}>
            <label>
              Where is the problem?
              <select
                required
                value={section}
                onChange={(e) => {
                  setSection(e.target.value as ReportSection);
                  setItem("");
                }}
              >
                <option value="" disabled>
                  Choose one
                </option>
                {Object.entries(PLACES).map(([id, { label }]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
                <option value="other">Other</option>
              </select>
            </label>
            {place && (
              <label>
                {place.which}
                <select required value={item} onChange={(e) => setItem(e.target.value)}>
                  <option value="" disabled>
                    Choose one
                  </option>
                  {place.groups.map((g) => (
                    <optgroup key={g.name} label={g.name}>
                      {g.items.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <option value={SOMETHING_ELSE}>Other</option>
                </select>
              </label>
            )}
            <label>
              What went wrong?
              <textarea
                required
                rows={6}
                maxLength={MOST_COMMENT}
                value={comment}
                aria-describedby="report-note"
                placeholder="What did you do, and what happened?"
                onChange={(e) => setComment(e.target.value)}
              />
            </label>
            <p className="hint" id="report-note">
              Please leave out names and anything else personal. Only what you choose and write here is sent, and it's
              deleted after {KEEP_REPORT_DAYS} days. We can't reply.
            </p>
            {problem && (
              <p className="control-error" role="alert">
                {problem}
              </p>
            )}
            <button className="primary" type="submit" disabled={stage === "sending"}>
              {stage === "sending" ? "Sending…" : "Send report"}
            </button>
          </form>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function Sent({ again }: { again: () => void }) {
  // The button that was pressed is gone, so the keyboard and screen readers start from here.
  const words = useRef<HTMLParagraphElement>(null);
  useEffect(() => words.current?.focus(), []);
  return (
    <>
      <p ref={words} tabIndex={-1} className="report-sent">
        Thank you. Your report was sent.
      </p>
      <button onClick={again}>Report something else</button>
    </>
  );
}
