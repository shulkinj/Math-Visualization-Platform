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
  /** For a shape with several corners to find. */
  points: (count: number, chosen: readonly string[]) =>
    chosen.length === 0
      ? `Choose the other ${count} corners, in any order.`
      : `Chosen: ${chosen.join(", ")}. ${count - chosen.length} more to choose. To take one back, choose it again.`,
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
    upright: {
      ask: "Make a right angle at A.",
      about: "Find any point, other than A, so that the line from A through it makes a right angle with line AB.",
      hints: [
        "Start with two points on the line that have A exactly halfway between them. B can be one of them.",
        "Draw a circle around A through B. Put a point where it crosses the line on the other side of A.",
        "Now open the compass from B to your new point. Draw a circle that wide around each of them, and look at where the two cross.",
      ],
      why: "Your point is as far from B as from the matching point on the other side of A. So the angles on both sides are equal, and each one is a right angle.",
      joins: [0],
    },
    drop: {
      ask: "Go from C straight to the line.",
      about: "Find the point on line AB where a line from C meets it at a right angle.",
      hints: [
        "Imagine folding the page along line AB. C would land on a matching point on the other side. Can you find it?",
        "The matching point is as far from A as C is, and as far from B as C is. So draw a circle around A through C, and a circle around B through C.",
        "Those circles cross at C and at its matching point. Draw the line through both, and look at where it crosses line AB.",
      ],
      why: "The line from C makes a right angle there. It's also the point on the line that's nearest to C.",
      joins: [2],
    },
    "copy-angle": {
      ask: "Copy the angle at A to D.",
      about:
        "One side of the new angle goes from D through E. Find any point, other than D, on its second side. The angle can open either way.",
      hints: [
        "A compass can't copy an angle, but it can copy lengths: how far along each side, and then how far across.",
        "Draw a circle around A through B, and put a point where it crosses the angle's other side. Then draw a circle just as wide around D, and put a point where it crosses the line toward E.",
        "Open the compass from B to your point on the first angle. Put the needle on your point on the line toward E. Look at where that circle crosses the one around D.",
      ],
      why: "Go the same distance along both sides of each angle, and the distance across is the same too. That makes the angles equal.",
      joins: [3],
    },
    parallel: {
      ask: "Make a parallel line through C.",
      about: "Find any point, other than C, so that the line through C and your point is parallel to line AB.",
      hints: [
        "When a four-sided shape has opposite sides that match in length, they're parallel too. A, B and C can be three of its corners.",
        "The fourth corner is as far from C as B is from A. Which circle has every place that far from C?",
        "Draw a circle around C as wide as AB, and a circle around B as wide as AC. They cross in two places. Choose the one on the other side of line BC from A.",
      ],
      why: "Your point and C are on the same side of line AB, and exactly the same distance from it. So the two lines never meet.",
      joins: [2],
    },
    hexagon: {
      ask: "Make a regular hexagon inside the circle.",
      about: "All six sides have to match. B is one corner. Find the other five, all on the circle.",
      hints: [
        "In a regular hexagon inside a circle, each side is as long as the circle's radius. Which width is that?",
        "Keep the compass as wide as AB. A circle around B crosses the given circle at the corners on both sides of B.",
        "Put the needle on each new corner in turn, always as wide as AB. Or draw the line through A and B first, which finds the corner straight across.",
      ],
      why: "Every side is as long as the radius, so each one makes an equal-sided triangle with A. Six of those fit exactly around A.",
      joins: [1],
    },
    third: {
      ask: "Make an equal-sided triangle inside the circle.",
      about: "B is one corner. Find the other two, both on the circle.",
      hints: [
        "The compass, as wide as AB, goes around the circle in exactly six steps. How many of those steps are between two corners of the triangle?",
        "Start at B and step around with the compass as wide as AB. Skip every other place you land.",
        "Here's a quicker way. Draw the line through A and B, to find the place straight across from B. A circle around that place, through A, crosses the given circle at both corners.",
      ],
      why: "The three corners are evenly spaced around the circle, so the three sides match.",
      joins: [1],
    },
    square: {
      ask: "Make a square inside the circle.",
      about: "B is one corner. Find the other three, all on the circle.",
      hints: [
        "One corner is straight across from B, through A. Which line finds it?",
        "The other two are exactly halfway between those, on each side. So you need a line through A at a right angle.",
        "The Halve a length tool draws that line for you. Use it with B and the corner straight across, and look at where the line crosses the circle.",
      ],
      why: "The two lines through A meet at a right angle, so they cut the circle into four equal parts.",
      joins: [1],
    },
    eighth: {
      ask: "Find the next corner of a regular octagon.",
      about:
        "The octagon has eight matching sides, with every corner on the circle. B is one corner. Find a corner right next to it.",
      hints: [
        "Eight is twice four. Where would the next corner of a square be?",
        "For the square, draw the line through A and B, and put a point where it crosses the circle again. Use Halve a length with B and that point. The new line crosses the circle at the square's next corner.",
        "The octagon's corner is halfway there. Use Halve an angle: choose A first, then B and the square's corner.",
      ],
      why: "A square's corners are a quarter of the way around from each other. Half of a quarter is an eighth, so eight of these fit exactly.",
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
    "upright-by": {
      given: "The line through A and B, and segment CD.",
      wants: (x: string) =>
        `A classmate wants a right angle at A, and says the line from A through ${x} makes one. Their plan is to find the point on the other side of A that's as far away as B, and then draw two matching circles as wide as CD.`,
    },
    "copy-angle": {
      given: "The angle at A, with B on one side and C on the other, and a side from D through E.",
      wants: (x: string) =>
        `A classmate wants to copy the angle at A to D, and says the line from D through ${x} does it. Their plan is to draw circles as wide as AB around A and D, and then copy the distance across.`,
    },
    "parallel-by": {
      given: "The line through A and B, and segment AC.",
      wants: (x: string) =>
        `A classmate wants a line through C that's parallel to line AB, and says the line through C and ${x} is. Their plan is to make C${x} as long as AB, and B${x} as long as AC.`,
    },
    third: {
      given: "The circle around A through B. It's called the given circle.",
      wants: (x: string, y = "") =>
        `A classmate wants an equal-sided triangle inside the given circle, and says its corners are B, ${x} and ${y}. Their plan is to take two steps around the circle with the compass as wide as AB, and then use the distance from B to ${x} as the width.`,
    },
    "square-by": {
      given: "The circle around A through B, called the given circle, and the line through A and B.",
      wants: (x: string, y = "", z = "") =>
        `A classmate wants a square inside the given circle, and says its corners are B, ${x}, ${y} and ${z}. Their plan is to use matching circles around B and ${x} to find ${y}, and then copy the side from B to ${y}.`,
    },
  } satisfies Record<ReviewedTask, { given: string; wants: (x: string, y?: string, z?: string) => string }>,
};
