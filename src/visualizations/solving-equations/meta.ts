import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "solving-equations",
  title: "Solving Equations",
  description:
    "Pick up terms and move them around. Every move keeps the balance, and some paths are shorter than others. Can you find the shortest?",
  topic: "Algebra",
  subtopic: "Equations",
  tags: ["equations", "inverse operations", "like terms", "distributing"],
  renderer: "2d",
  practice: { levels: 6, ways: 4 },
});
