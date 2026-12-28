import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "flip-quest",
  title: "Flip Quest",
  description:
    "Predict, test, and try to break the rule: what happens to an inequality when you multiply by a negative?",
  topic: "Algebra",
  subtopic: "Inequalities",
  tags: ["inequalities", "negative numbers", "number line", "puzzle"],
  renderer: "2d",
  practice: { levels: 3 },
});
