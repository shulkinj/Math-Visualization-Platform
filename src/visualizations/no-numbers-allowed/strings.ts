import type { Slip } from "../../core/constructions";

export const S = {
  ask: "Can you make all three sides exactly equal?",
  about:
    "This is one side of a triangle. Find where the third corner goes. Your ruler draws straight lines, but it has no numbers.",
  board: "The board. Use the arrow keys to go from point to point, and Enter to choose one.",
  done: "I found the third corner",
  point: "Choose your third corner.",
  back: "Keep building",
  right: "It's exact, and not just here. Drag A or B: the sides stay equal.",
  sides: "The three sides, laid flat",
  side: (a: string, b: string) => `${a}${b}`,
  again: "Try another segment",
  wrong: {
    "by-eye":
      "It might look right, but it was placed by eye. Drag A or B and watch the sides. What could make it exact?",
    "changed-width": "Close! The compass changed width between circles. Which sides does that make different?",
    "wrong-center": "One circle is around the wrong point. Which two points should the third corner be measured from?",
    "wrong-crossing": "The circles are right, but that's not the crossing you need. Look at where else they meet.",
  } satisfies Record<Slip, string>,
  notIt: "Those sides aren't all equal. Drag A or B and watch them change.",
};
