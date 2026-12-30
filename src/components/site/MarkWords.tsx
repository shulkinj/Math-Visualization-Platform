import type { Mark } from "../../core/nextSteps";

/** A signed-in student's own mark on an activity. Never red, and "Done" has a tick as well as a color. */
export const MarkWords = ({ mark }: { mark: Mark }) => (
  <span className="mark" data-kind={mark.kind}>
    {mark.words}
  </span>
);
