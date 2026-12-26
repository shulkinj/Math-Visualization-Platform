import { useSyncExternalStore } from "react";
import type { Outbox } from "./outbox";

export const useOutbox = (outbox: Outbox) => useSyncExternalStore(outbox.subscribe, outbox.get);
