/**
 * The one way expressions are written on screen, whoever wrote them, so the style never gives an author away.
 * It keeps the structure ("3x − 2 + 0" stays unsimplified) and adds parentheses only where leaving them out
 * would change the structure. Reading the text back gives the same text again.
 */
import type { Expr } from "./ast";

export interface Rendered {
  /** For plain text, with a real minus sign and raised digits: "3(x − 2)²". */
  text: string;
  /** For KaTeX. */
  tex: string;
}

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const both = (f: (part: "text" | "tex") => string): Rendered => ({ text: f("text"), tex: f("tex") });

const wrap = (r: Rendered): Rendered => ({
  text: `(${r.text})`,
  tex: r.tex.includes("\\frac") ? `\\left(${r.tex}\\right)` : `(${r.tex})`,
});
const isSum = (e: Expr) => e.k === "add" || e.k === "sub" || e.k === "neg";
const wrapIf = (yes: boolean, e: Expr) => (yes ? wrap(render(e)) : render(e));

export function render(e: Expr): Rendered {
  switch (e.k) {
    case "num":
      return { text: e.s, tex: e.s };
    case "var":
      return { text: e.v, tex: e.v };
    case "neg": {
      const a = wrapIf(isSum(e.a), e.a);
      return { text: `−${a.text}`, tex: `-${a.tex}` };
    }
    case "add":
    case "sub": {
      const a = render(e.a);
      const b = wrapIf(isSum(e.b), e.b);
      const plus = e.k === "add";
      return { text: `${a.text} ${plus ? "+" : "−"} ${b.text}`, tex: `${a.tex} ${plus ? "+" : "-"} ${b.tex}` };
    }
    case "mul": {
      const a = wrapIf(isSum(e.a), e.a);
      // KaTeX stacks fractions, so only the plain text needs (1/2)x.
      if (e.a.k === "div") a.text = `(${a.text})`;
      const b = wrapIf(isSum(e.b) || e.b.k === "mul" || e.b.k === "div", e.b);
      const touching = b.text.startsWith("(") || (!/^\d/.test(b.text) && /[\d)]$/.test(a.text));
      return touching ? both((p) => a[p] + b[p]) : { text: `${a.text} · ${b.text}`, tex: `${a.tex} \\cdot ${b.tex}` };
    }
    case "div": {
      const top = wrapIf(isSum(e.a), e.a);
      const bottom = wrapIf(e.b.k !== "num" && e.b.k !== "pow", e.b);
      return { text: `${top.text}/${bottom.text}`, tex: `\\frac{${render(e.a).tex}}{${render(e.b).tex}}` };
    }
    case "pow": {
      const a = wrapIf(e.a.k !== "var" && !(e.a.k === "num" && !e.a.s.includes(".")), e.a);
      return { text: a.text + RAISED[e.e], tex: `${a.tex}^{${e.e}}` };
    }
  }
}
