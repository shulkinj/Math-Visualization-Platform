import { parse } from "mathjs";

export type CompiledFn = (...args: number[]) => number;

export type CompileResult =
  | { ok: true; fn: CompiledFn; tex: string }
  | { ok: false; error: string };

const PREFIX = /^\s*(?:[a-zA-Z]\s*\([^)]*\)|y)\s*=\s*/; // strips "f(x) =" or "y ="

/**
 * Compile a teacher-typed expression such as "sin(x)/x" into a fast JS function.
 * Import this only from visualizations that need it: mathjs is large, and
 * because modules are lazy-loaded it only downloads with those modules.
 */
export function compileExpression(src: string, variables: readonly string[] = ["x"]): CompileResult {
  const text = src.replace(PREFIX, "").trim();
  if (!text) return { ok: false, error: "Enter an expression" };
  if (text.length > 500) return { ok: false, error: "Expression is too long" };
  try {
    const node = parse(text);
    const code = node.compile();
    const scope: Record<string, number> = {};
    const fn: CompiledFn = (...args) => {
      for (let i = 0; i < variables.length; i++) scope[variables[i]] = args[i] ?? 0;
      const r = code.evaluate(scope);
      return typeof r === "number" ? r : NaN;
    };
    // Try it once to catch unknown symbols like "sinx".
    fn(...variables.map(() => 0.123));
    return { ok: true, fn, tex: node.toTex({ parenthesis: "auto" }) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
