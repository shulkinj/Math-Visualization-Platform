import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "knight-errands",
  title: "Knight Errands",
  description:
    "A knight has circles to land on, each one once. Find the order, work backward when you're stuck, and catch the errands that can't be done.",
  topic: "Arithmetic",
  subtopic: "Number puzzles",
  tags: ["puzzle", "logic", "chess", "knight", "path", "graph", "working backward"],
  renderer: "2d",
  practice: { levels: 5 },
});
