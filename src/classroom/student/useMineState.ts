import { useSyncExternalStore } from "react";
import { mine } from "./mine";

export const useMineState = () => useSyncExternalStore(mine.subscribe, mine.get);
