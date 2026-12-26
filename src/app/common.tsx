import { Link } from "react-router";

/** Set only in a standalone export build: the one visualization this file contains. */
export const STANDALONE_ID: string | undefined = import.meta.env.VITE_STANDALONE_ID || undefined;

/** Only where class mode is set up (`npm run deploy:staging`), so guests elsewhere aren't sent to a dead end. */
export const CLASS_MODE = !STANDALONE_ID && (import.meta.env.DEV || import.meta.env.VITE_CLASS_MODE === "1");

export function NotFound({ message = "That page doesn't exist." }: { message?: string }) {
  return (
    <div className="center-message">
      <p>{message}</p>
      {!STANDALONE_ID && <Link to="/">Back to all visualizations</Link>}
    </div>
  );
}
