import { C, type PaletteColor } from "../theme/colors";
import type { ParamDef, ParamSchema, Point2 } from "../core/types";
import { Tex } from "./Tex";

interface ControlsProps {
  schema: ParamSchema;
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  isLocked: (key: string) => boolean;
  /** Why an option of a select can't be chosen now, in a few words. It stays in the list, grayed out. */
  problemWith?: (key: string, option: string) => string | null;
  /** The heading, or null for none. */
  title?: string | null;
}

/** A controls panel generated from a visualization's param schema. */
export function Controls({ schema, values, onChange, isLocked, problemWith, title = "Controls" }: ControlsProps) {
  const entries = Object.entries(schema);
  if (entries.length === 0) return null;
  return (
    <section>
      {title && <h2>{title}</h2>}
      {entries.map(([key, def]) => (
        <Control
          key={key}
          def={def}
          value={values[key]}
          locked={isLocked(key)}
          problemWith={problemWith && ((option) => problemWith(key, option))}
          onChange={(v) => onChange(key, v)}
        />
      ))}
    </section>
  );
}

function Label({ def, value }: { def: ParamDef; value?: string }) {
  return (
    <div className="control-label">
      <span>{def.tex ? <Tex>{def.tex}</Tex> : def.label}</span>
      {value !== undefined && <span className="control-value">{value}</span>}
    </div>
  );
}

function Control({
  def,
  value,
  locked,
  onChange,
  problemWith,
}: {
  def: ParamDef;
  value: unknown;
  locked: boolean;
  onChange: (v: unknown) => void;
  problemWith?: (option: string) => string | null;
}) {
  const cls = `control${locked ? " locked" : ""}`;
  const hint = def.hint && <div className="hint">{def.hint}</div>;

  switch (def.type) {
    case "number": {
      const n = value as number;
      const step = def.step ?? (def.max - def.min) / 100;
      const decimals = Math.max(0, Math.ceil(-Math.log10(step)));
      return (
        <div className={cls}>
          <Label def={def} value={n.toFixed(decimals)} />
          <input
            type="range"
            min={def.min}
            max={def.max}
            step={step}
            value={n}
            disabled={locked}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          {hint}
        </div>
      );
    }
    case "boolean":
      return (
        <div className={cls}>
          <label className="row">
            <input type="checkbox" checked={value as boolean} disabled={locked} onChange={(e) => onChange(e.target.checked)} />
            {def.tex ? <Tex>{def.tex}</Tex> : def.label}
          </label>
          {hint}
        </div>
      );
    case "select":
      return (
        <div className={cls}>
          <Label def={def} />
          <select value={value as string} disabled={locked} onChange={(e) => onChange(e.target.value)}>
            {def.options.map((o) => {
              const problem = problemWith?.(o) ?? null;
              return (
                <option key={o} value={o} disabled={problem !== null}>
                  {def.optionLabels?.[o] ?? o}
                  {problem !== null && ` (${problem})`}
                </option>
              );
            })}
          </select>
          {hint}
        </div>
      );
    case "color":
      return (
        <div className={cls}>
          <Label def={def} />
          <div className="swatches">
            {(Object.keys(C) as PaletteColor[])
              .filter((k) => k !== "BG")
              .map((k) => (
                <button
                  key={k}
                  title={k}
                  className={`swatch${value === k ? " selected" : ""}`}
                  style={{ background: C[k] }}
                  disabled={locked}
                  onClick={() => onChange(k)}
                />
              ))}
          </div>
          {hint}
        </div>
      );
    case "point": {
      const [x, y] = value as Point2;
      return (
        <div className={cls}>
          <Label def={def} value={`(${x.toFixed(1)}, ${y.toFixed(1)})`} />
          <div className="point-inputs">
            <input type="number" step={0.1} value={x} disabled={locked} onChange={(e) => onChange([Number(e.target.value), y])} />
            <input type="number" step={0.1} value={y} disabled={locked} onChange={(e) => onChange([x, Number(e.target.value)])} />
          </div>
          {hint ?? <div className="hint">You can also drag it on the canvas.</div>}
        </div>
      );
    }
    case "expression":
    case "text":
      return (
        <div className={cls}>
          <Label def={def} />
          <input
            type="text"
            value={value as string}
            disabled={locked}
            spellCheck={false}
            onChange={(e) => onChange(e.target.value)}
            style={def.type === "expression" ? { fontFamily: "ui-monospace, monospace" } : undefined}
          />
          {hint}
        </div>
      );
  }
}
