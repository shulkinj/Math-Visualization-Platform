import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "crossed-facts",
  title: "Crossed Facts",
  description:
    "Three numbers make four facts, and the facts cross like a crossword. Two of the numbers are enough to find the third, and then to fill in every square.",
  topic: "Arithmetic",
  subtopic: "Number puzzles",
  tags: [
    "puzzle",
    "crossword",
    "fact family",
    "adding",
    "subtracting",
    "multiplying",
    "dividing",
    "inverse",
    "negative numbers",
  ],
  renderer: "2d",
  practice: { levels: 5 },
});
