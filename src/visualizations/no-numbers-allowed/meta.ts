import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "no-numbers-allowed",
  title: "No Numbers Allowed",
  description: "Make exact figures with a compass, and a ruler with its numbers rubbed off.",
  topic: "Geometry",
  subtopic: "Constructions",
  tags: ["compass", "straightedge", "ruler", "construct", "equilateral triangle", "circle", "radius", "exact"],
  renderer: "2d",
  practice: { levels: 3, ways: 2 },
});
