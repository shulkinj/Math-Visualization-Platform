import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "function-explorer",
  title: "Function & Tangent Explorer",
  description: "Type any function, then slide a tangent line along it to see the derivative as a slope.",
  topic: "Calculus",
  subtopic: "Derivatives",
  tags: ["derivatives", "graphs", "tangent line"],
  renderer: "2d",
  optionsForStudents: true,
});
