import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "signs-wanted",
  title: "Signs Wanted",
  description:
    "Rows and columns of numbers cross, and the circles between them are empty. Put in the signs, with one = in every line, so that both sides are the same amount.",
  topic: "Arithmetic",
  subtopic: "Number puzzles",
  tags: [
    "puzzle",
    "logic",
    "equal sign",
    "equations",
    "adding",
    "subtracting",
    "multiplying",
    "dividing",
    "negative numbers",
  ],
  renderer: "2d",
  practice: { levels: 5 },
});
