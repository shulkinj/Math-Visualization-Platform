import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "odd-sum-out",
  title: "Odd Sum Out",
  description:
    "In every group, one number is two of the others added together. Hunt for it with adding or with distances, and follow the answers to the last group.",
  topic: "Arithmetic",
  subtopic: "Number puzzles",
  tags: ["puzzle", "logic", "adding", "subtracting", "sum", "difference", "negative numbers", "products"],
  renderer: "2d",
  practice: { levels: 5 },
});
