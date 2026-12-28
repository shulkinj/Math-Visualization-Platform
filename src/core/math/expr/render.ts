import { C } from "../../../theme/colors";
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
const MARK = C.RED.toLowerCase();
const mark = (tex: string) => `\\textcolor{${MARK}}{${tex}}`;

export const render = (e: Expr): Rendered => draw(e, null);
/** The same, with one node in red in the TeX: a number, a power, or the sign of a sum. */
export const renderMarked = (e: Expr, node: Expr): Rendered => draw(e, node);

function draw(e: Expr, marked: Expr | null): Rendered {
  const render = (x: Expr) => draw(x, marked);
  const wrapIf = (yes: boolean, x: Expr) => (yes ? wrap(render(x)) : render(x));
  const here = (tex: string) => (e === marked ? mark(tex) : tex);
  switch (e.k) {
    case "num":
      return { text: e.s, tex: here(e.s) };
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
      const sign = e === marked ? `\\mathbin{${mark(plus ? "+" : "-")}}` : plus ? "+" : "-";
      return { text: `${a.text} ${plus ? "+" : "−"} ${b.text}`, tex: `${a.tex} ${sign} ${b.tex}` };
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
      return { text: a.text + RAISED[e.e], tex: `${a.tex}^{${here(String(e.e))}}` };
    }
  }
}
