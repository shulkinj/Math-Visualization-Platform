/** Choosing, reading and writing files on the teacher's computer. */

/** The parts of the File System Access API that TypeScript doesn't know yet. Only Chrome and Edge have it. */
interface Pickers {
  showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options: object) => Promise<FileSystemFileHandle>;
}
type Permission = "granted" | "denied" | "prompt";
interface WithPermission {
  queryPermission?: (options: { mode: "readwrite" }) => Promise<Permission>;
  requestPermission?: (options: { mode: "readwrite" }) => Promise<Permission>;
}
const pickers = () => window as unknown as Pickers;
const TYPES = [{ description: "Roster", accept: { "text/csv": [".csv"] } }];

export const canRememberFiles = () => !!pickers().showSaveFilePicker;

/** Null when the teacher closes the window without choosing. */
const unlessCancelled = async <T>(choice: Promise<T>): Promise<T | null> => {
  try {
    return await choice;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
};

export const chooseNewFile = (name: string) =>
  unlessCancelled(pickers().showSaveFilePicker!({ suggestedName: name, types: TYPES }));
export const chooseExistingFile = async () =>
  (await unlessCancelled(pickers().showOpenFilePicker!({ types: TYPES })))?.[0] ?? null;

/** Whether the file can be used now. With `ask`, the browser may ask the teacher, which it allows only on a click. */
export async function mayUse(file: FileSystemFileHandle, ask: boolean): Promise<boolean> {
  const f = file as WithPermission;
  if (!f.queryPermission) return true;
  if ((await f.queryPermission({ mode: "readwrite" })) === "granted") return true;
  return ask && (await f.requestPermission!({ mode: "readwrite" })) === "granted";
}

/** Null if the file was moved or deleted. */
export async function readText(file: FileSystemFileHandle): Promise<string | null> {
  try {
    return await (await file.getFile()).text();
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotFoundError") return null;
    throw e;
  }
}
export async function writeText(file: FileSystemFileHandle, text: string) {
  const out = await file.createWritable();
  await out.write(text);
  await out.close();
}

/** Saves a file the ordinary way, into the downloads folder. */
export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
