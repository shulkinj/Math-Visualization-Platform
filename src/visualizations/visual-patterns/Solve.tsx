import { useMemo, useState } from "react";
import {
  DotFigure,
  KIND_COLORS,
  usePainter,
  type FigureTools,
  type Painter,
  type Painting,
} from "../../components/dots";
import { TexText } from "../../components/Tex";
import {
  analyzeGrouping,
  exprTex,
  FIGURE_NUMBERS,
  P,
  type ExampleView,
  type Figure,
  type KindRule,
} from "../../core/patterns";
import { Compare } from "./Compare";
import { strings as S } from "./strings";
import { AnswerBox, FigureRow, num, Panel, RuleTex, valueText } from "./ui";

/** When a rule may be written with n. */
export type Symbols = "on request" | "always" | "hidden";

/** A saved grouping. `tex` identifies the rule even while it isn't on screen yet. */
export interface Way {
  id: number;
  name: string;
  painting: Painting;
  kinds: readonly KindRule[];
  total: P.Poly;
  tex: string;
}

interface SolveProps {
  figures: readonly Figure[];
  truth: P.Poly;
  views: readonly ExampleView[];
  /** The figure number in the question. */
  ask: number;
  showWords: boolean;
  symbols: Symbols;
  revealWhy: boolean;
  onMake?: () => void;
}

/** Circle groups, see them become a rule, save it, and compare it with another way. Remount for a new pattern. */
export function Solve({ figures, truth, views, ask, showWords, symbols, revealWhy, onMake }: SolveProps) {
  const painter = usePainter(figures);
  const { painting } = painter;
  const [ways, setWays] = useState<Way[]>([]);
  const [nextId, setNextId] = useState(1);
  /** Paintings the student has asked to see written with n. */
  const [written, setWritten] = useState<readonly Painting[]>([]);
  const isWritten = (p: Painting) => symbols === "always" || (symbols === "on request" && written.includes(p));
  const write = (p: Painting) => setWritten((w) => [...w, p]);

  const analysis = useMemo(() => analyzeGrouping(figures, painting.bubbles, painting.order), [figures, painting]);

  const save = (name: string, p: Painting) => {
    const a = analyzeGrouping(figures, p.bubbles, p.order);
    if (!a.ok) return;
    setWays((ws) => [...ws, { id: nextId, name, painting: p, kinds: a.kinds, total: a.total, tex: exprTex(a.kinds) }]);
    setNextId(nextId + 1);
  };
  const isSaved = (p: Painting) => ways.some((w) => w.painting === p);

  return (
    <>
      <header className="vp-banner">
        <h2>{S.solve.question(num(ask))}</h2>
        <p>{S.solve.dontCount}</p>
        <AnswerBox key={ask} figure={ask} truth={truth} right={S.solve.right} wrong={S.solve.wrong} />
      </header>

      <FigureRow figures={figures} bubbles={painting.bubbles} toolsFor={(i) => figureTools(painter, i)} />
      <Toolbar painter={painter} />

      <div role="status" className="vp-live">
        {painting.order.length > 0 && !analysis.ok && (
          <ul className="vp-issues">
            {analysis.issues.map((issue, i) => (
              <li key={i}>{S.result.issue(issue, S.kindName)}</li>
            ))}
          </ul>
        )}
        {analysis.ok && (
          <Panel label={S.result.label} className="vp-result">
            {showWords && (
              <p className="vp-words">
                {S.result.words(analysis.kinds)} <TexText className="vp-dim">{S.result.nIs}</TexText>
              </p>
            )}
            <p>{S.result.value(num(ask), valueText(analysis.total, ask))}</p>
            {isWritten(painting) && <RuleTex kinds={analysis.kinds} />}
            <div className="vp-row">
              <button
                className="primary"
                disabled={isSaved(painting)}
                onClick={() => save(S.ways.defaultName(nextId), painting)}
              >
                {isSaved(painting) ? S.result.saved : S.result.save}
              </button>
              {symbols === "on request" && !isWritten(painting) && (
                <button onClick={() => write(painting)}>
                  <TexText>{S.result.write}</TexText>
                </button>
              )}
            </div>
          </Panel>
        )}
      </div>

      {ways.length > 0 && (
        <Panel label={S.ways.title}>
          <h3>{S.ways.title}</h3>
          <ul className="vp-ways">
            {ways.map((w) => (
              <li key={w.id}>
                <DotFigure
                  figure={figures[2]}
                  bubbles={w.painting.bubbles[2]}
                  spacing={14}
                  label={`${w.name}: ${S.figure(3)}`}
                />
                <div className="vp-way">
                  <input
                    type="text"
                    value={w.name}
                    maxLength={40}
                    aria-label={S.ways.nameLabel}
                    onChange={(e) =>
                      setWays((ws) => ws.map((o) => (o.id === w.id ? { ...o, name: e.target.value } : o)))
                    }
                  />
                  {showWords && <span className="vp-dim">{S.result.words(w.kinds)}</span>}
                  {isWritten(w.painting) && <RuleTex kinds={w.kinds} />}
                  <div className="vp-row">
                    {symbols === "on request" && !isWritten(w.painting) && (
                      <button onClick={() => write(w.painting)}>
                        <TexText>{S.result.write}</TexText>
                      </button>
                    )}
                    <button disabled={w.painting === painting} onClick={() => painter.load(w.painting)}>
                      {S.ways.show}
                    </button>
                    <button onClick={() => setWays((ws) => ws.filter((o) => o.id !== w.id))}>{S.ways.remove}</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {ways.length === 1 && <p className="vp-prompt">{S.ways.another}</p>}
          {ways.length > 1 && <p className="vp-prompt">{S.ways.reflect}</p>}
          <div className="vp-row">
            <button disabled={painting.order.length === 0} onClick={painter.clear}>
              {S.ways.startOver}
            </button>
            {onMake && ways.length > 1 && <button onClick={onMake}>{S.ways.make}</button>}
          </div>
          {views.length > 0 && (
            <Classmates
              figures={figures}
              views={views}
              isAdded={isSaved}
              onAdd={(p) => save(S.ways.classmateName, p)}
            />
          )}
        </Panel>
      )}

      <Comparison
        ways={ways}
        ready={(w) => symbols === "hidden" || isWritten(w.painting)}
        ask={ask}
        showWords={showWords}
        symbols={symbols}
        revealWhy={revealWhy}
      />
    </>
  );
}

const figureTools = (p: Painter, i: number): FigureTools => ({
  selection: p.selection[i],
  onToggle: (key) => p.toggle(i, key),
  onLasso: (keys) => p.addToSelection(i, keys),
  onDeselect: () => p.deselect(i),
  onCircle: p.circle,
  onDelete: p.deleteSelected,
  dotLabel: S.dot,
});

function Toolbar({ painter: p }: { painter: Painter }) {
  return (
    <>
      <div className="vp-row vp-tools" role="toolbar" aria-label={S.tools.label}>
        <span className="vp-row" role="group" aria-label={S.tools.colors}>
          {KIND_COLORS.map((k) => (
            <button
              key={k.id}
              className="vp-color"
              style={{ "--kind": k.hex } as React.CSSProperties}
              aria-label={S.kindName(k.id)}
              title={S.kindName(k.id)}
              aria-pressed={p.activeKind === k.id}
              onClick={() => p.setKind(k.id)}
            />
          ))}
        </span>
        <button className="primary" disabled={!p.hasSelection} onClick={p.circle}>
          {S.tools.circle}
        </button>
        <button disabled={!p.canDelete} onClick={p.deleteSelected}>
          {S.tools.remove}
        </button>
        <button disabled={!p.canUndo} onClick={p.undo}>
          {S.tools.undo}
        </button>
        <button disabled={!p.canRedo} onClick={p.redo}>
          {S.tools.redo}
        </button>
        <button disabled={p.painting.order.length === 0 && !p.hasSelection} onClick={p.clear}>
          {S.tools.clear}
        </button>
      </div>
      <p className="vp-help">
        {S.tools.help} <span className="vp-keys">{S.tools.keys}</span>
      </p>
    </>
  );
}

/** Built-in ways of seeing the pattern, as pictures only: working out the rule is still the student's job. */
function Classmates({
  figures,
  views,
  isAdded,
  onAdd,
}: {
  figures: readonly Figure[];
  views: readonly ExampleView[];
  isAdded: (p: Painting) => boolean;
  onAdd: (p: Painting) => void;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const paintings = useMemo(
    () => views.map((v): Painting => ({ bubbles: FIGURE_NUMBERS.map((n) => v.build(n)), order: v.kinds })),
    [views],
  );
  if (index === null)
    return (
      <div className="vp-row">
        <button onClick={() => setIndex(0)}>{S.ways.classmate}</button>
      </div>
    );
  const painting = paintings[index];
  return (
    <div className="vp-classmate">
      <p className="vp-prompt">{S.classmate.title}</p>
      <FigureRow figures={figures} bubbles={painting.bubbles} maxSpacing={24} />
      <div className="vp-row">
        <button disabled={isAdded(painting)} onClick={() => onAdd(painting)}>
          {isAdded(painting) ? S.classmate.added : S.classmate.add}
        </button>
        <button onClick={() => setIndex((index + 1) % views.length)}>{S.classmate.next}</button>
        <button onClick={() => setIndex(null)}>{S.classmate.close}</button>
      </div>
    </div>
  );
}

/** Shows Compare once two saved ways look different but always agree. */
function Comparison({
  ways,
  ready,
  symbols,
  ...rest
}: {
  ways: readonly Way[];
  /** Whether the student has reached the point of seeing this way's rule. */
  ready: (w: Way) => boolean;
  ask: number;
  showWords: boolean;
  symbols: Symbols;
  revealWhy: boolean;
}) {
  const distinct = (list: readonly Way[]) => list.filter((w, i) => list.findIndex((o) => o.tex === w.tex) === i);
  const shown = distinct(ways.filter(ready));
  if (shown.length < 2)
    return distinct(ways).length > 1 ? (
      <p className="vp-prompt">
        <TexText>{S.ways.writeBoth}</TexText>
      </p>
    ) : null;
  const agreeing = shown.filter((w) => shown.some((o) => o !== w && P.equal(o.total, w.total)));
  const group = agreeing.filter((w) => P.equal(w.total, agreeing[0].total));
  return (
    <>
      {shown.some((w) => !P.equal(w.total, shown[0].total)) && <p className="vp-prompt">{S.compare.partWays}</p>}
      {group.length > 1 && <Compare ways={group} symbols={symbols !== "hidden"} {...rest} />}
    </>
  );
}
