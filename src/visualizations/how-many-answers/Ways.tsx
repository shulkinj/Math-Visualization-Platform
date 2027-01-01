import type { ReactNode } from "react";
import { byAnswer, write, type Tree, type Way } from "./logic";
import { S } from "./strings";

/** How it was grouped, drawn as bubbles inside bubbles, so nobody needs parentheses yet. */
function Bubbles({ tree, outer = true }: { tree: Tree; outer?: boolean }): ReactNode {
  if (tree.kind === "num") return tree.v;
  const inside =
    tree.kind === "two" ? (
      <>
        <Bubbles tree={tree.a} outer={false} /> {tree.sign} <Bubbles tree={tree.b} outer={false} />
      </>
    ) : tree.kind === "neg" ? (
      <>
        −<Bubbles tree={tree.a} outer={false} />
      </>
    ) : (
      <>
        <Bubbles tree={tree.a} outer={false} />
        <sup>{tree.n}</sup>
      </>
    );
  return outer ? inside : <span className="hma-bubble">{inside}</span>;
}

/** Every answer found, smallest first, with each way of getting it. The one from the agreed order (`usual`) is outlined. */
export function Ways({ ways, usual, written }: { ways: readonly Way[]; usual: string | null; written: boolean }) {
  return (
    <section className="hma-found" aria-label={S.found}>
      <h2>{S.found}</h2>
      {ways.length === 0 && <p className="hma-dim">{S.none}</p>}
      <ul>
        {byAnswer(ways).map(({ answer, ways: same }) => (
          <li key={answer} className={same.some((w) => w.key === usual) ? "usual" : ""}>
            <strong>{answer}</strong>
            <span className="hma-hows">
              {same.map((w) => (
                <span key={w.key} className="hma-how" role="img" aria-label={write(w.tree)}>
                  {written ? write(w.tree) : <Bubbles tree={w.tree} />}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
