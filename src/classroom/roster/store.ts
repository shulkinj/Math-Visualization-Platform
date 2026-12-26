import type { Names } from "./rosterFile";

/** What this browser keeps for a teacher's workspace. It's never sent anywhere. */
export interface SavedRoster {
  names: Names;
  /** The roster file the teacher chose, where the browser can remember one (Chrome and Edge). */
  file?: FileSystemFileHandle;
}

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("class-roster", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("rosters");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function run<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("rosters", mode);
      const request = use(tx.objectStore("rosters"));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const loadRoster = (workspace: string) =>
  run<SavedRoster | undefined>("readonly", (s) => s.get(workspace) as IDBRequest<SavedRoster | undefined>);
export const saveRoster = (workspace: string, roster: SavedRoster) => run("readwrite", (s) => s.put(roster, workspace));
/** Every workspace's, because the button says it removes names from this browser. */
export const removeRosters = () => run("readwrite", (s) => s.clear());
