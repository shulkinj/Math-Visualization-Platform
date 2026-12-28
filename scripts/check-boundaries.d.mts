export function importsIn(code: string): string[];
export function packageProblem(from: string, spec: string): string | null;
export function problemWith(from: string, to: string): string | null;
export function practiceProblems(root: string, start: string): string[];
export function engineProblem(from: string, to: string, loads?: boolean): string | null;
export function loadedBy(code: string): string[];
