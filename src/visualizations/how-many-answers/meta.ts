import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "how-many-answers",
  title: "How Many Answers?",
  description:
    "2 + 3 × 4 − 1 doesn't say where to start. Work it out in every order you can, and see how many different answers are hiding in it.",
  topic: "Arithmetic",
  subtopic: "Order of operations",
  tags: ["order of operations", "parentheses", "exponents", "puzzle"],
  renderer: "2d",
  practice: { levels: 6, ways: 2 },
});
