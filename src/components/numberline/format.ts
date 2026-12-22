import { fmt, type Op } from "../../core/numberline";

/** Whose balances the two points are in money view. */
export const MONEY_NAMES = ["Deshawn", "Maya"] as const;
/** Dollars for one step along the line. */
export const DOLLARS = 10;

/** -2 → "−$20" */
export function fmtMoney(v: number): string {
  const s = fmt(v * DOLLARS);
  return s.startsWith("-") ? `−$${s.slice(1)}` : `$${s}`;
}
export const moneyTex = (v: number) => fmtMoney(v).replace("−", "-").replace("$", "\\$");

const OP_TEX: Record<Op, string> = { multiply: "\\times", divide: "\\div", add: "+" };

/** "\times \left(-2\right)" */
export const opTex = (op: Op, k: number, show: (v: number) => string = fmt) =>
  `${OP_TEX[op]} ${k < 0 ? `\\left(${show(k)}\\right)` : show(k)}`;
