import { C } from "../theme/colors";
import type { ParamDef, ParamSchema, ParamValues } from "./types";

const MAX_STRING = 500;

export function defaultsOf<S extends ParamSchema>(schema: S): ParamValues<S> {
  const out: Record<string, unknown> = {};
  for (const [k, def] of Object.entries(schema)) out[k] = cloneDefault(def);
  return out as ParamValues<S>;
}

function cloneDefault(def: ParamDef): unknown {
  return def.type === "point" ? [def.default[0], def.default[1]] : def.default;
}

/**
 * Turn an untrusted value (e.g. from a share link) into a valid value for `def`.
 * Returns undefined if it can't be used, and the caller falls back to the default.
 */
export function coerceParam(def: ParamDef, raw: unknown): unknown {
  switch (def.type) {
    case "number": {
      const n = typeof raw === "number" ? raw : Number(raw);
      if (!Number.isFinite(n)) return undefined;
      return Math.min(def.max, Math.max(def.min, n));
    }
    case "boolean":
      return typeof raw === "boolean" ? raw : undefined;
    case "select":
      return typeof raw === "string" && def.options.includes(raw) ? raw : undefined;
    case "color":
      return typeof raw === "string" && raw in C ? raw : undefined;
    case "point":
      return Array.isArray(raw) &&
        raw.length === 2 &&
        raw.every((v) => typeof v === "number" && Number.isFinite(v))
        ? [raw[0], raw[1]]
        : undefined;
    case "expression":
    case "text":
      return typeof raw === "string" ? raw.slice(0, MAX_STRING) : undefined;
  }
}

/** Defaults overlaid with any valid overrides; invalid or unknown keys are dropped. */
export function resolveParams<S extends ParamSchema>(
  schema: S,
  overrides: Record<string, unknown> | undefined,
): ParamValues<S> {
  const values = defaultsOf(schema) as Record<string, unknown>;
  if (overrides) {
    for (const [k, raw] of Object.entries(overrides)) {
      const def = schema[k];
      if (!def) continue;
      const v = coerceParam(def, raw);
      if (v !== undefined) values[k] = v;
    }
  }
  return values as ParamValues<S>;
}

/** Only the values that differ from the defaults, which keeps share links short. */
export function diffFromDefaults<S extends ParamSchema>(
  schema: S,
  values: ParamValues<S>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, def] of Object.entries(schema)) {
    const v = (values as Record<string, unknown>)[k];
    if (JSON.stringify(v) !== JSON.stringify(def.default)) out[k] = v;
  }
  return out;
}
