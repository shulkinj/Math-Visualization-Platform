import { defineMeta } from "../../core/defineVisualization";

// To make a new visualization:
//   1. Copy this folder to src/visualizations/<your-id>/  (lowercase-with-dashes, no leading "_")
//   2. Set `id` below to match the folder name exactly.
//   3. It shows up in the gallery automatically, open to everyone.
//   4. Set `topic` and `subtopic` to choose its place on the home page. src/core/topics.ts lists them; add one there if
//      nothing fits.
//   5. Draw its moving picture for the home page in thumbnail.tsx. docs/ADDING_ACTIVITIES.md says what makes
//      a good one.
//   6. If it has right and wrong answers, suggest practice modes for it, such as Spot the mistake. docs/PRACTICE.md
//      says which suit what, and how to make it assignable.
export default defineMeta({
  id: "_template",
  title: "Template",
  description: "One sentence on what students will see.",
  topic: "Algebra",
  subtopic: "Equations",
  tags: [],
  renderer: "2d",
});
