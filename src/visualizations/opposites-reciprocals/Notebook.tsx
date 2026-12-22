import { motion } from "motion/react";
import { Tex, TexText } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { numText, numTex, opposite, reciprocal, same, WONDERS, type Found, type Num, type Tab } from "./logic";

/** What the student has found, and questions worth chasing. Nothing here is scored. */
export function Notebook({ tab, homes, found, names }: { tab: Tab; homes: Num[]; found: Found; names: boolean }) {
  const list = homes.filter((x, i) => homes.findIndex((y) => same(x, y)) === i);
  const undo = (x: Num) => (tab === "add" ? opposite(x) : reciprocal(x)!);
  // Names come after the idea: once there are two examples to hang them on.
  const named = names && (tab === "flip" ? WONDERS.some((w) => w.tab === tab && found[w.id]) : list.length >= 2);
  return (
    <aside className="wb-book" aria-label="Your notebook">
      {tab !== "flip" && (
        <>
          <div className="wb-book-title">Ways back you found</div>
          {list.length === 0 && <p className="wb-dim">None yet. They'll collect here. Watch for a pattern.</p>}
          {list.slice(-6).map((x) => (
            <motion.div
              key={numText(x)}
              className="wb-pair"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease: smooth }}
            >
              <Tex>{`${numTex(x)} \\;\\leftrightarrow\\; ${numTex(undo(x))}`}</Tex>
            </motion.div>
          ))}
        </>
      )}
      {named && (
        <p className="wb-names">
          {tab !== "multiply" && (
            <span>
              Two numbers that add to 0 are called <b>opposites</b> (or additive inverses).{" "}
            </span>
          )}
          {tab !== "add" && (
            <span>
              Two numbers that multiply to 1 are called <b>reciprocals</b> (or multiplicative inverses).
            </span>
          )}
        </p>
      )}
      <div className="wb-book-title">Things to wonder about</div>
      {WONDERS.filter((w) => w.tab === tab).map((w) => (
        <div key={w.id} className={`wb-wonder${found[w.id] ? " found" : ""}`}>
          <span>{w.question}</span>
          {found[w.id] && (
            <motion.span
              className="wb-found"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8 }}
            >
              <TexText>{found[w.id]!}</TexText>
            </motion.span>
          )}
        </div>
      ))}
    </aside>
  );
}
