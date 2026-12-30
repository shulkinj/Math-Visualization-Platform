import { Link } from "react-router";

/** Set only in a standalone export build: the one visualization this file contains. */
export const STANDALONE_ID: string | undefined = import.meta.env.VITE_STANDALONE_ID || undefined;

export { CLASS_MODE } from "../core/classMode";

export function NotFound({ message = "That page doesn't exist." }: { message?: string }) {
  return (
    <div className="center-message">
      <p>{message}</p>
      {!STANDALONE_ID && <Link to="/">Back to all visualizations</Link>}
    </div>
  );
}
