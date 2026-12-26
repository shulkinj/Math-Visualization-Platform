import { createContext, use, useCallback, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { canRememberFiles, chooseExistingFile, chooseNewFile, download, mayUse, readText, writeText } from "./files";
import { cleanName, differences, readRoster, rosterText, tidy, type ClassLabel, type Names } from "./rosterFile";
import { loadRoster, removeRosters, saveRoster } from "./store";

export type FileState =
  | { is: "none" }
  /** Remembered, but the browser wants a click before reading it again. */
  | { is: "asleep"; name: string }
  | { is: "connected"; name: string }
  | { is: "missing"; name: string }
  /** The file and this browser's copy don't match. The teacher chooses. */
  | { is: "differs"; name: string; theirs: Names; count: number };

export interface Roster {
  /** False until names can be shown: loading, or signed out. */
  ready: boolean;
  /** The student's name, or null to show the seat number. */
  nameOf(classId: string, seat: number): string | null;
  /** "Ana Ruiz", or "Seat 12". */
  label(classId: string, seat: number): string;
  file: FileState;
  /** How many names there are. */
  count: number;
  problem: string | null;
  setNames(classId: string, names: Readonly<Record<number, string>>): void;
  forgetClass(classId: string): void;
  forgetSeats(classId: string, seats: number[]): void;
  /** Reads the remembered file again. Must come from a click. */
  reconnect(): void;
  /** Settles a difference. */
  choose(which: "file" | "browser"): void;
  openFile(chosen?: File): void;
  saveFile(): void;
  removeFromBrowser(): void;
}

const NAME = "class-roster.csv";

/**
 * Students' names, for the teacher's pages only. They come from this browser or the teacher's roster file, are shown
 * only while the teacher is signed in, and are never sent. `hide` takes them off the page at once.
 */
export function useRosterStore() {
  const [names, setShown] = useState<Names | null>(null);
  const [file, setFile] = useState<FileState>({ is: "none" });
  const [problem, setProblem] = useState<string | null>(null);
  /** Kept out of the page's state so that hiding can't leave a copy behind. */
  const held = useRef<{
    workspace: string;
    names: Names;
    handle?: FileSystemFileHandle;
    /** What the file said when we last read or wrote it. */
    lastText: string | null;
  } | null>(null);
  const classes = useRef<readonly ClassLabel[]>([]);

  const hide = useCallback(() => {
    held.current = null;
    // At once, not at the next chance: the browser may be about to keep a copy of this page.
    flushSync(() => {
      setShown(null);
      setFile({ is: "none" });
      setProblem(null);
    });
  }, []);

  const store = useCallback(async (next: Names) => {
    const h = held.current;
    if (!h) return;
    h.names = tidy(next);
    setShown(h.names);
    try {
      await saveRoster(h.workspace, { names: h.names, ...(h.handle && { file: h.handle }) });
    } catch {
      setProblem("This browser couldn't keep the names. Save a roster file so they aren't lost.");
    }
  }, []);

  /** Reads the file and compares. Never changes either side by itself. */
  const compare = useCallback(async (ask: boolean) => {
    const h = held.current;
    if (!h?.handle) return;
    const { handle } = h;
    const { name } = handle;
    if (!(await mayUse(handle, ask))) return setFile({ is: "asleep", name });
    const text = await readText(handle);
    if (held.current !== h) return; // Signed out meanwhile.
    if (text === null) return setFile({ is: "missing", name });
    h.lastText = text;
    // An empty file is one that was only just made.
    const theirs = text.trim() ? readRoster(text, classes.current) : {};
    if (!theirs) {
      setProblem(`${name} isn't a roster any more, so the copy in this browser is being used.`);
      return setFile({ is: "missing", name });
    }
    const count = differences(h.names, theirs);
    setFile(count ? { is: "differs", name, theirs, count } : { is: "connected", name });
  }, []);

  /** Writes this browser's names to the file. */
  const write = useCallback(async () => {
    const h = held.current;
    if (!h?.handle) return;
    const text = rosterText(h.names, classes.current);
    await writeText(h.handle, text);
    // Reading a file drops the mark at the start, so leave it out of the comparison.
    h.lastText = text.replace(/^\ufeff/, "");
    setFile({ is: "connected", name: h.handle.name });
  }, []);

  const attempt = useCallback((work: () => Promise<unknown>) => {
    setProblem(null);
    work().catch(() =>
      setProblem("That file couldn't be used. If it's open in another program, close it there and try again."),
    );
  }, []);

  const show = useCallback(
    async (workspace: string, known: readonly ClassLabel[]) => {
      classes.current = known;
      if (held.current?.workspace === workspace) return;
      const h: NonNullable<typeof held.current> = { workspace, names: {}, lastText: null };
      held.current = h;
      const saved = await loadRoster(workspace).catch(() => undefined);
      if (held.current !== h) return; // Signed out meanwhile.
      h.names = saved?.names ?? {};
      h.handle = saved?.file;
      setShown(h.names);
      await compare(false).catch(() => h.handle && setFile({ is: "asleep", name: h.handle.name }));
    },
    [compare],
  );

  /** Changes names here, and in the file too if nobody has changed it since we last looked. */
  const change = useCallback(
    (next: Names) =>
      attempt(async () => {
        await store(next);
        const h = held.current;
        if (!h?.handle || !(await mayUse(h.handle, false))) return;
        const text = await readText(h.handle);
        if (text !== null && text === h.lastText) await write();
        else await compare(false);
      }),
    [attempt, store, write, compare],
  );

  const roster = useMemo((): Roster => {
    const nameOf = (classId: string, seat: number) => names?.[classId]?.[seat] ?? null;
    /** Uses a file from now on, or just reads it once where the browser can't remember files. */
    const take = async (text: string, handle?: FileSystemFileHandle) => {
      const h = held.current;
      if (!h) return;
      const theirs = readRoster(text, classes.current);
      if (!theirs) return setProblem("That file isn't a roster. It needs the columns Class, Seat and Name.");
      if (handle) h.handle = handle;
      h.lastText = text;
      const count = differences(h.names, theirs);
      const name = handle?.name ?? "The file";
      // With no names here yet, there's nothing to lose.
      if (Object.keys(h.names).length === 0) {
        await store(theirs);
        setFile(handle ? { is: "connected", name } : { is: "none" });
      } else if (count) {
        await store(h.names);
        setFile({ is: "differs", name, theirs, count });
      } else {
        await store(h.names);
        setFile(handle ? { is: "connected", name } : { is: "none" });
      }
    };
    return {
      ready: names !== null,
      nameOf,
      label: (classId, seat) => nameOf(classId, seat) ?? `Seat ${seat}`,
      file,
      count: Object.values(names ?? {}).reduce((n, c) => n + Object.keys(c).length, 0),
      problem,
      setNames: (classId, given) => {
        const clean = Object.fromEntries(Object.entries(given).map(([seat, name]) => [seat, cleanName(name)]));
        if (held.current) change({ ...held.current.names, [classId]: clean });
      },
      forgetClass: (classId) => {
        if (held.current) change({ ...held.current.names, [classId]: {} });
      },
      forgetSeats: (classId, seats) => {
        const mine = held.current?.names[classId];
        if (mine)
          change({
            ...held.current!.names,
            [classId]: Object.fromEntries(Object.entries(mine).filter(([s]) => !seats.includes(Number(s)))),
          });
      },
      reconnect: () => attempt(() => compare(true)),
      choose: (which) =>
        attempt(async () => {
          if (file.is !== "differs") return;
          const h = held.current;
          if (which === "file") {
            await store(file.theirs);
            setFile(h?.handle ? { is: "connected", name: file.name } : { is: "none" });
          } else if (h?.handle) await write();
          else setFile({ is: "none" });
        }),
      openFile: (chosen) =>
        attempt(async () => {
          if (chosen) return take(await chosen.text());
          const handle = await chooseExistingFile();
          if (handle) await take((await readText(handle)) ?? "", handle);
        }),
      saveFile: () =>
        attempt(async () => {
          const h = held.current;
          if (!h) return;
          if (!canRememberFiles())
            return download(NAME, rosterText(h.names, classes.current), "text/csv;charset=utf-8");
          const handle = await chooseNewFile(NAME);
          if (!handle || held.current !== h) return;
          h.handle = handle;
          await write();
          await store(h.names);
        }),
      removeFromBrowser: () =>
        attempt(async () => {
          await removeRosters();
          const h = held.current;
          if (h) held.current = { workspace: h.workspace, names: {}, lastText: null };
          setShown({});
          setFile({ is: "none" });
        }),
    };
  }, [names, file, problem, attempt, change, compare, store, write]);

  return { roster, show, hide };
}

export const RosterContext = createContext<Roster | null>(null);
export function useRoster(): Roster {
  const roster = use(RosterContext);
  if (!roster) throw new Error("Names are only for the teacher's pages");
  return roster;
}
