import type { Slip } from "../../core/constructions";
import type { WalkStep } from "../../core/puzzles";

export const PARTS = ["eye", "circles", "why", "width", "half", "walk", "angle", "names"] as const;
export type Part = (typeof PARTS)[number];

export const EYE_WALK: readonly WalkStep[] = [
  {
    prompt: "The three sides looked equal. Why did they stop matching?",
    options: [
      {
        label: "C wasn't placed carefully enough",
        correct: false,
        feedback: "Start over and place C even better. Then let the page move B again. Does it help?",
      },
      {
        label: "Nothing connects C to A and B",
        correct: true,
        feedback: "Yes. When B moved, C stayed where you put it.",
      },
      {
        label: "The page moved B too far",
        correct: false,
        feedback: "Try dragging B just a little yourself. Do the sides still match?",
      },
    ],
    why: "A point placed by eye is right for one picture at best. You need a way to place C that's right for every picture.",
  },
];

export const WHY_WALK: readonly WalkStep[] = [
  {
    prompt: "Look at the circle around A. Which two sides go from its center to its edge?",
    options: [
      { label: "AB and BC", correct: false, feedback: "BC doesn't touch A, and A is the center of this circle." },
      { label: "AC and BC", correct: false, feedback: "BC doesn't touch A, and A is the center of this circle." },
      { label: "AB and AC", correct: true, feedback: "Yes. B and C are both on the circle around A." },
    ],
    why: "The compass kept the same width all the way around. So every point on the circle is the same distance from A, and AB = AC.",
  },
  {
    prompt: "Now look at the circle around B. What does it tell you?",
    options: [
      { label: "AB = BC", correct: true, feedback: "Yes. A and C are both on the circle around B." },
      { label: "AC = BC", correct: false, feedback: "AC doesn't touch B, and B is the center of this circle." },
      {
        label: "Nothing new",
        correct: false,
        feedback: "This circle has a different center. Which two points of the triangle are on it?",
      },
    ],
    why: "It's the same idea with a different center. A and C are the same distance from B.",
  },
  {
    prompt: "So AC = AB, and BC = AB. What about AC and BC?",
    options: [
      {
        label: "They could be slightly different",
        correct: false,
        feedback: "Both are exactly as long as AB. Is there any room for a difference?",
      },
      { label: "They must be equal too", correct: true, feedback: "Yes. Both match AB." },
      {
        label: "You'd have to measure them",
        correct: false,
        feedback: "Both are exactly as long as AB. What would measuring tell you that you don't know?",
      },
    ],
    why: "Two lengths that both match a third one match each other. So all three sides are equal, without measuring anything.",
  },
  {
    prompt:
      "Say you opened the compass a little wider than AB, and used that width for both circles. What would be true at the crossing?",
    options: [
      {
        label: "All three sides would still be equal",
        correct: false,
        feedback: "AC and BC would be as long as the new compass width. Is AB?",
      },
      {
        label: "AC = BC, but AB would be shorter",
        correct: true,
        feedback: "Yes. Two sides match, and the third doesn't.",
      },
      {
        label: "No two sides would be equal",
        correct: false,
        feedback: "Both circles have the same compass width. Which two sides are that long?",
      },
    ],
    why: "The crossing is one compass width from A and one from B, whatever the width is. AB only matches if you set the compass to it.",
  },
];

export const WIDTH_WALK: readonly WalkStep[] = [
  {
    prompt: "Make the compass width smaller, a little at a time. When do the circles stop meeting?",
    options: [
      {
        label: "When the compass width is less than AB",
        correct: false,
        feedback: "Make the width just a little less than AB. Do they still cross?",
      },
      {
        label: "When the compass width is less than half of AB",
        correct: true,
        feedback: "Yes. Then there's a gap between them.",
      },
      { label: "They always meet somewhere", correct: false, feedback: "Try the smallest width there is." },
    ],
    why: "Each circle reaches one compass width along AB. The two widths together have to cover all of AB, so each one needs at least half.",
  },
  {
    prompt: "What happens when the compass width is exactly half of AB?",
    options: [
      { label: "The circles cross twice", correct: false, feedback: "Count the points where they meet." },
      { label: "The circles touch at one point", correct: true, feedback: "Yes, and that point is on AB." },
      { label: "The circles don't meet", correct: false, feedback: "Look closely at the middle of AB." },
    ],
    why: "They meet only at the middle of AB. That can't be the corner of a triangle, because all three corners would be on one line.",
  },
  {
    prompt: "Now each circle has its own compass width. When do two circles not cross twice?",
    options: [
      {
        label: "Whenever the two widths are different",
        correct: false,
        feedback: "Make one width a little more than the other. Do they still cross?",
      },
      {
        label: "Only when both widths are too small",
        correct: false,
        feedback: "Try one very big circle and one very small one.",
      },
      {
        label: "When they don't reach each other, or one is inside the other",
        correct: true,
        feedback: "Yes. Those are the two ways to miss. In between, they can just touch.",
      },
    ],
    why: "If they cross, AB and the two widths are the sides of a triangle. So three lengths make a triangle only when each one is shorter than the other two together.",
  },
];

export const HALF_WALK: readonly WalkStep[] = [
  {
    prompt: "Would it still work with a wider compass?",
    options: [
      {
        label: "No, they have to go through A and B",
        correct: false,
        feedback:
          "The reason used one fact: each crossing is the same distance from A and B. Does that need this width?",
      },
      {
        label: "Yes, if both circles use the same width",
        correct: true,
        feedback: "Yes. Any width works if it's more than half of AB.",
      },
      {
        label: "Yes, even if the two widths are different",
        correct: false,
        feedback: "Then a crossing would be closer to one end than to the other. Would folding still match A with B?",
      },
    ],
    why: "Two circles of the same width always cross at places equally far from A and B. That's all the fold needs.",
  },
];

/** What a student sees for each kind of slip. */
type Wrong = Record<Slip, string>;

const bySlip = {
  "by-eye":
    "It might look right, but part of it was placed by eye. Use a crossing instead, so it stays right when things move.",
  "changed-width": "Close! The compass changed width between two circles that should match.",
  "wrong-center": "One circle is around the wrong point. Check where you put the needle each time.",
  "wrong-crossing": "The circles are right, but that isn't the crossing you need. Look at where else they meet.",
} satisfies Wrong;

export const S = {
  params: {
    part: "Part",
    level: "Practice level",
    way: "Way to practice",
    problem: "Problem",
    problemHint: "Opens the page on one problem. Make a new one from the last part.",
    parts: {
      eye: "1. By eye",
      circles: "2. Two circles",
      why: "3. Why it works",
      width: "4. How small is too small?",
      half: "5. Cut it in half",
      walk: "6. Around the circle",
      angle: "7. Half an angle",
      names: "8. What these are called",
    } satisfies Record<Part, string>,
  },
  levels: { "1": "1. Same length", "2": "2. Cut in half", "3": "3. Square and parallel", "4": "4. Inside a circle" },
  ways: { solve: "Build it", spot: "Spot the mistake" },
  problem: {
    make: "New problem",
    backToTour: "Back to the tour",
    broken: "This link's problem can't be used. Make a new one, or go back to the tour.",
    locked: "This link's problem can't be used.",
    right: "Correct!",
    wrong: "Not yet.",
  },
  back: "Back",
  next: "Next",
  skip: "Skip",
  part: (at: number) => `Part ${at + 1} of ${PARTS.length}`,
  reasonWords: { why: "Show me why", more: "Next step", again: "See it again" },
  board: "The board. Use the arrow keys to go from point to point, and Enter to choose one.",
  keep: "Keep building",
  hint: "Give me a hint",
  moreHint: "Another hint",
  sides: "The three sides, laid flat",

  eye: {
    ask: "Can you make all three sides exactly equal?",
    about:
      "AB is one side of a triangle. You have a compass, and a ruler with its numbers rubbed off. First, just use your eyes.",
    place: "Choose where the third corner goes.",
    adjust: "Drag C until the three sides look equal. The bars show the sides laid flat.",
    done: "They look equal",
    longest: (side: string) => `Look at the bars again. ${side} still sticks out.`,
    moving: "Now the page moves B. Watch the sides.",
    broke: "The sides matched, or nearly. Then B moved, and now they don't.",
    again: "Try placing C again",
  },
  circles: {
    ask: "Now can you make it exact?",
    about:
      "This time, find the third corner with your compass. You want a corner that stays right wherever A and B go.",
    done: "I found the third corner",
    point: "Choose your third corner.",
    right: "It's exact, and not just here. Drag A or B: the sides stay equal.",
    lesson: "Two circles are enough. Put one around each end, with the edge going through the other end.",
    again: "Try another segment",
    hints: [
      "C has to be as far from A as B is. Which circle has every place that far from A?",
      "Put the needle on A, open the compass to B, and draw. C is somewhere on that circle.",
      "C also has to be as far from B as A is. So draw a circle around B that goes through A.",
    ],
    wrong: {
      "by-eye":
        "It might look right, but it was placed by eye. Drag A or B and watch the sides. What could make it exact?",
      "changed-width": "Close! The compass changed width between circles. Which sides does that make different?",
      "wrong-center":
        "One circle is around the wrong point. Which two points should the third corner be measured from?",
      "wrong-crossing": "The circles are right, but that's not the crossing you need. Look at where else they meet.",
    } satisfies Wrong,
    notIt: "Those sides aren't all equal. Drag A or B and watch them change.",
  },
  why: {
    ask: "Why are the sides equal?",
    about: "Here's the finished triangle. You can drag A or B while you think.",
    lesson: "A circle is a promise: every point on it is the same distance from the center.",
  },
  width: {
    ask: "How small is too small?",
    about: "Both circles were drawn with the same compass width. Change it, and watch where they meet.",
    aboutTwo: "Now each circle has its own compass width.",
    picture: "Segment AB, with a circle around each end",
    both: "Compass width for both circles",
    a: "Compass width around A",
    b: "Compass width around B",
    bars: "AB, with the two compass widths laid end to end under it",
    ab: "AB",
    widths: "Widths",
    narrower: "Less",
    wider: "More",
    apart: "The circles don't meet.",
    touch: "The circles just touch, at one point.",
    twice: "The circles cross at two points.",
    within: "One circle is inside the other, so they don't meet.",
    lesson: "Two circles make a triangle only if they cross. The widths have to be enough to reach.",
  },
  half: {
    ask: "Where is the exact middle of AB?",
    about: "These are the same two circles as before. They cross twice, and you've only used one crossing so far.",
    done: "I found the middle",
    point: "Choose the middle point.",
    right: "That's the exact middle, wherever A and B go.",
    hints: [
      "The middle is the same distance from A and B. Which other places on the board are too?",
      "Each crossing is the same distance from A and B. Drag a line from one crossing to the other.",
      "Now look at where your line crosses AB.",
    ],
    wrong: bySlip,
    notIt: "That isn't always the middle. Drag A or B and see where it goes.",
    steps: [
      "Both circles have the same compass width. So each crossing is as far from A as it is from B.",
      "Fold the paper along the line through both crossings. The matching lengths land on each other, so A lands exactly on B.",
      "So the fold cuts AB in half. The angles on both sides of it match too, so it makes square corners.",
    ],
    lesson: "Two places that are each as far from A as from B are enough to cut AB in half at a right angle.",
  },
  walk: {
    ask: "How many steps to get back?",
    about:
      "The compass that drew this circle is still open from A to B. Put the needle on B and mark where the pencil meets the circle. Then move the needle to that mark, and do it again.",
    guess: "How many steps until you're back at B?",
    guesses: ["5", "6", "7", "You never land exactly on B"],
    kept: "Now find out.",
    step: "Take a step",
    count: (n: number) => `${n} ${n === 1 ? "step" : "steps"} so far.`,
    there: "Six steps, and the last one lands exactly on B.",
    again: "Start again",
    join: "Join the marks",
    all: "Every mark",
    other: "Every other mark",
    allSays: "Six equal sides.",
    otherSays: "Three equal sides, inside the circle this time.",
    steps: [
      "Look at the triangle made by A, B and the first mark. Each side is one compass width, so all three are equal.",
      "So its angles are equal too. They add to 180°, so each one is 60°.",
      "Every step makes another triangle like it. Six of them make 6 × 60° = 360° around A, which is exactly one full turn.",
    ],
    lesson: "It's exactly six, whatever size the circle is.",
  },
  angle: {
    ask: "Can you cut this angle exactly in half?",
    about: "Draw a line from A that splits the angle into two equal parts. Everything you need, you've already done.",
    done: "I drew the line",
    point: "Choose any point on your line, except A.",
    right: "That's exactly half. Drag A, B or C: it stays half.",
    hints: [
      "To cut AB in half, you used two places that match. Which two places on the sides of this angle are the same distance from A?",
      "Draw a circle around A. It crosses both sides of the angle at the same distance.",
      "Now draw two circles of the same width, one around each of those places.",
      "Choose a point where those two circles cross, and drag a line to it from A.",
    ],
    wrong: bySlip,
    notIt: "That line doesn't always cut the angle in half. Are your two centers the same distance from A?",
    steps: [
      "The circle around A crosses both sides at the same distance from A.",
      "The other two circles have the same compass width. So the place where they cross is the same distance from both of those centers.",
      "Fold along your line, and everything on one side lands on its match. So the two parts of the angle are equal.",
    ],
    lesson: "It's the same idea again: find places that match, and fold between them.",
  },
  names: {
    ask: "What these are called",
    list: [
      {
        name: "Construction",
        means:
          "An exact figure made with only a compass and a ruler without numbers. That ruler is called a straightedge.",
        such: ["This page has four: an equal-sided triangle, a middle, a six-sided figure and half an angle."],
      },
      {
        name: "Radius",
        means:
          "The distance from the center of a circle to its edge. It's what this page called the width of the compass.",
        such: ["In your triangle, all three sides were radii of the two circles."],
      },
      {
        name: "Equilateral triangle",
        means: "A triangle with three equal sides.",
        such: ["Two circles that go through each other's centers make one."],
      },
      {
        name: "Perpendicular bisector",
        means: "The line that cuts a segment in half and makes right angles with it.",
        such: ["You made one by joining the two crossings."],
      },
      {
        name: "Angle bisector",
        means: "The line that cuts an angle into two equal parts.",
        such: ["You made one with a circle around the corner, then two that match."],
      },
      {
        name: "Regular hexagon",
        means: "A figure with six equal sides and six equal angles.",
        such: ["Walking the compass around its own circle makes one."],
      },
    ],
    try: "Ready to try some? Nothing here is scored.",
    close: "Every one of these works for the same reason: a circle keeps one distance all the way around.",
  },
};
