import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "fractions-explorer",
  title: "Fractions Explorer",
  description:
    "Split, group, add, take away, multiply and divide fraction bars, and watch every step happen. Find the fewest moves to each answer.",
  topic: "Arithmetic",
  subtopic: "Fractions",
  tags: [
    "fractions",
    "equivalent fractions",
    "simplifying",
    "adding fractions",
    "multiplying fractions",
    "dividing fractions",
  ],
  renderer: "2d",
  practice: { levels: 8 },
});
