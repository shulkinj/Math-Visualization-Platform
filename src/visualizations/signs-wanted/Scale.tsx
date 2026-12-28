import { motion } from "motion/react";
import { sidesOf, type Draft } from "./logic";
import { S } from "./strings";
import { show, write } from "./write";

/** Half the beam, and how far it can tip. */
const REACH = 92;
const MOST_TIP = 13;
const MOVE = { type: "spring", stiffness: 90, damping: 11 } as const;

/** A balance scale. The = says where one side ends and the other starts, so there's nothing to weigh without it. */
export function Scale({ numbers, signs }: { numbers: readonly number[]; signs: Draft }) {
  const sides = sidesOf(numbers, signs);
  const apart = sides ? sides[1].amount - sides[0].amount : 0;
  // Even a difference of 1 is easy to see.
  const tip = Math.sign(apart) * Math.min(MOST_TIP, 5 + Math.abs(apart));
  const drop = Math.sin((tip * Math.PI) / 180) * REACH;
  const level = sides && apart === 0;
  return (
    <svg
      className={`sw-scale${sides ? "" : " idle"}${level ? " level" : ""}`}
      viewBox="0 0 320 172"
      role="img"
      aria-label={S.scale(sides)}
    >
      <path className="post" d="M160 34V160M122 162H198" />
      <g transform="translate(160 34)">
        <motion.path
          className="beam"
          d={`M${-REACH} 0H${REACH}`}
          initial={false}
          animate={{ rotate: tip }}
          transition={MOVE}
        />
        <circle className="pin" r={6} />
        {[-1, 1].map((way, i) => {
          const side = sides?.[i];
          return (
            <motion.g key={way} initial={false} animate={{ y: way * drop }} transition={MOVE}>
              <g transform={`translate(${way * REACH} 0)`}>
                <path className="string" d="M0 0L-40 62M0 0L40 62" />
                <path className="pan" d="M-56 62H56Q48 78 0 78Q-48 78 -56 62Z" />
                {side && (
                  <>
                    <text y={55} className="sum">
                      {write(side.numbers, side.signs)}
                    </text>
                    {side.signs.length > 0 && Number.isInteger(side.amount) && (
                      <text y={99} className="amount">
                        {S.makes(show(side.amount))}
                      </text>
                    )}
                  </>
                )}
              </g>
            </motion.g>
          );
        })}
      </g>
    </svg>
  );
}
