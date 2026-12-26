import { useRef } from "react";
import { plural } from "../words";
import { canRememberFiles } from "./files";
import { useRoster } from "./useRoster";

/** Where names are kept, and the roster file. Nothing here is ever sent. */
export function RosterPanel() {
  const roster = useRoster();
  const { file } = roster;
  const chooser = useRef<HTMLInputElement>(null);
  const remembers = canRememberFiles();
  const s = file.is === "differs" ? plural(file.count, "name") : "";
  return (
    <section className="class-box">
      <h2>Students' names</h2>
      <p>
        Names stay on this computer: {roster.count ? `${plural(roster.count, "name")} in this browser` : "none yet"}
        {file.is === "connected" && <>, matching your roster file {file.name}</>}. They're never sent to the site.
      </p>
      {file.is === "asleep" && (
        <div className="class-notice">
          <p>
            Showing the copy in this browser. Reconnect to check {file.name} for changes. Your browser may ask for
            permission.
          </p>
          <button className="primary" onClick={roster.reconnect}>
            Reconnect roster
          </button>
        </div>
      )}
      {file.is === "missing" && (
        <p className="class-notice">
          {file.name} can't be found or read. It may have been moved. The copy in this browser is still here: open the
          file again, or save a new one.
        </p>
      )}
      {file.is === "differs" && (
        <div className="class-notice" role="alert">
          <p>
            {s} {file.count === 1 ? "is" : "are"} different in {file.name}. Which should be used?
          </p>
          <div className="row">
            <button onClick={() => roster.choose("file")}>Use the file</button>
            <button onClick={() => roster.choose("browser")}>
              {remembers ? "Use this browser's, and update the file" : "Keep this browser's"}
            </button>
          </div>
        </div>
      )}
      {roster.problem && (
        <p className="control-error" role="alert">
          {roster.problem}
        </p>
      )}
      <div className="row wrap">
        <button onClick={roster.saveFile}>Save a roster file</button>
        <button onClick={() => (remembers ? roster.openFile() : chooser.current?.click())}>Open a roster file</button>
        {roster.count > 0 && <button onClick={roster.removeFromBrowser}>Remove names from this browser</button>}
        <input
          ref={chooser}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const [chosen] = e.target.files ?? [];
            if (chosen) roster.openFile(chosen);
            e.target.value = "";
          }}
        />
      </div>
      <p className="hint">
        Save the file somewhere only you can open, not on a shared drive, and keep a second copy. You can edit it in
        Excel. Signing out hides names, but they stay on this computer, so lock it when you leave.
      </p>
    </section>
  );
}
