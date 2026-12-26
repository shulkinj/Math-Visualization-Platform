import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "linear-transformation",
  title: "Linear Transformations",
  description: "See a 2×2 matrix as a transformation of the whole plane: watch where î and ĵ land.",
  topic: "Linear Algebra",
  subtopic: "Matrices & transformations",
  tags: ["matrices", "vectors", "determinant"],
  renderer: "2d",
  optionsForStudents: true,
});
