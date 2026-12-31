import { letterOf } from "../../core/constructions";
import type { BuiltTask, ReviewedTask } from "./work";

interface TaskWords {
  ask: string;
  about: string;
  hints: readonly string[];
  /** Shown once it's right. */
  why: string;
  /** The given points to join the finished one to. */
  joins: readonly number[];
}

/** The words for practice. New points get their letters in the order they're made, so these don't name them. */
export const P = {
  letter: letterOf,
  done: "I'm finished",
  point: "Choose the point you found.",
  drag: "Drag a given point to see that it still works.",
  picture: "The classmate's construction so far",
  tasks: {
    equal: {
      ask: "Make a triangle with three equal sides.",
      about: "AB is one side. Find the third corner.",
      hints: [
        "The corner has to be as far from A as B is. Which circle has every place that far from A?",
        "It also has to be as far from B as A is. So you need a second circle.",
        "Draw a circle around A through B, and a circle around B through A. Look at where they cross.",
      ],
      why: "Both circles are as wide as AB, so all three sides are as long as AB.",
      joins: [0, 1],
    },
    copy: {
      ask: "Copy AB onto the line.",
      about: "Start at C and go toward D. Find the point that's as far from C as B is from A.",
      hints: [
        "A compass remembers a length. Which length do you need it to remember?",
        "Open the compass from A to B. Then keep that width, and move the needle.",
        "Put the needle on C and draw. Look at where the circle crosses the line, on the side toward D.",
      ],
      why: "The compass kept its width, so the new length matches AB exactly.",
      joins: [2],
    },
    join: {
      ask: "Lay AB and CD end to end on the line.",
      about: "Start at E and go toward F. Find the point where the two lengths together would end.",
      hints: [
        "Do one length at a time. Where would AB end, if it started at E?",
        "Open the compass from A to B, put the needle on E, and mark where the circle crosses the line toward F.",
        "The second length starts where the first one ends. Open the compass from C to D, and put the needle there.",
      ],
      why: "The second circle starts where the first length ends, so the two lengths fit together with no gap.",
      joins: [4],
    },
    double: {
      ask: "Make a length twice as long as AB.",
      about: "Go from A through B, and keep going. Find the point that's twice as far from A as B is.",
      hints: [
        "You already have one length, from A to B. Where should the second one start?",
        "Put the needle on B, and keep the compass as wide as AB.",
        "Draw a circle around B through A. Look at where it crosses the line past B.",
      ],
      why: "The circle around B is as wide as AB, so it adds one more AB past B.",
      joins: [0],
    },
    triple: {
      ask: "Make a length three times as long as AB.",
      about: "Go from A through B, and keep going. Find the point that's three times as far from A as B is.",
      hints: [
        "You already have one length, from A to B. You need two more, one after the other.",
        "Draw a circle around B through A. It crosses the line past B, at twice the length. Put a point there.",
        "Keep the compass as wide as AB, and put the needle on your new point.",
      ],
      why: "Each step adds one more AB, and the compass kept its width. So the whole length is three of them.",
      joins: [0],
    },
    triangle: {
      ask: "Make a triangle from three lengths.",
      about:
        "AB is one side. The side from A should be as long as CD, and the side from B as long as EF. Find the third corner.",
      hints: [
        "The corner has to be exactly CD away from A. Which circle has every place that far from A?",
        "Open the compass from C to D. Then keep that width, and put the needle on A.",
        "Do the same with EF, around B. Look at where the two circles cross.",
      ],
      why: "One circle keeps the length CD from A, and the other keeps EF from B. They cross where both are right.",
      joins: [0, 1],
    },
    middle: {
      ask: "Find the middle of AB.",
      about: "It has to be exact, so nothing can be placed by eye.",
      hints: [
        "First look for two other places, each as far from A as from B. Which circles would help?",
        "Draw a circle around A through B, and a circle around B through A. They cross in two places.",
        "Draw the line through those two places. Look at where it crosses AB.",
      ],
      why: "The middle is the one place on AB that's as far from A as from B.",
      joins: [0],
    },
    quarter: {
      ask: "Find a quarter of AB.",
      about: "Find the point on AB that's a quarter of the way from A to B.",
      hints: [
        "A quarter is half of a half. What should you find first?",
        "Find the middle of AB. Circles of the same width around A and B cross in two places, and the line through those goes through the middle.",
        "Now do the same thing again, with A and the middle.",
      ],
      why: "Half of AB, cut in half again, is a quarter of AB.",
      joins: [0],
    },
    "half-angle": {
      ask: "Cut the angle at A in half.",
      about: "Find any point, other than A, on the line that cuts the angle in half.",
      hints: [
        "Start with two points, one on each side of the angle, that are the same distance from A. B can be one of them.",
        "Draw a circle around A through B. Put a point where it crosses the other side.",
        "Draw circles of the same width around those two points. Look at where they cross.",
      ],
      why: "If you folded the angle along the line from A through your point, one side would land exactly on the other.",
      joins: [0],
    },
    fair: {
      ask: "Find the place on the line that's as far from A as from B.",
      about: "The line goes through C and D. The place has to be exact.",
      hints: [
        "Forget the line through C and D for a moment. How could you find any place that's as far from A as from B?",
        "Draw a circle around A through B, and a circle around B through A. Both places where they cross are as far from A as from B.",
        "Every point on the line through those two places is as far from A as from B. Look at where it crosses the line through C and D.",
      ],
      why: "It's the only place on the line that's as far from A as from B.",
      joins: [0, 1],
    },
  } satisfies Record<BuiltTask, TaskWords>,

  reviews: {
    join: {
      given: "Segments AB and CD, and the line through E and F.",
      wants: (x: string) =>
        `A classmate wants to lay AB and CD end to end on the line. They start at E and go toward F, and say the two lengths end at ${x}.`,
    },
    triangle: {
      given: "Segments AB, CD and EF.",
      wants: (x: string) => `A classmate wants a triangle on AB, with A${x} as long as CD and B${x} as long as EF.`,
    },
    "middle-by": {
      given: "Segments AB and CD.",
      wants: (x: string) =>
        `A classmate wants the middle of AB, and says it's ${x}. Their plan is to keep the compass as wide as CD.`,
    },
    "fair-by": {
      given: "Segments AB and CD, and the line through E and F.",
      wants: (x: string) =>
        `A classmate wants the place on line EF that's as far from A as from B, and says it's ${x}. Their plan is to keep the compass as wide as CD.`,
    },
    "half-angle": {
      given: "The angle at A, with B on one side and C on the other.",
      wants: (x: string) =>
        `A classmate wants to cut the angle at A in half, and says the line from A through ${x} does it. Their plan is to keep the compass as wide as AB.`,
    },
  } satisfies Record<ReviewedTask, { given: string; wants: (x: string) => string }>,
};
