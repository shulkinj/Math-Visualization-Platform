import { defineMeta } from "../../core/defineVisualization";

export default defineMeta({
  id: "can-it-be-done",
  title: "Can It Be Done?",
  description:
    "Some puzzles have no answer, however long you try. Find a way when there is one, and a reason nobody can argue with when there isn't.",
  topic: "Logic",
  subtopic: "Proof",
  tags: [
    "proof",
    "prove",
    "reasoning",
    "impossible",
    "puzzle",
    "dominoes",
    "checkerboard",
    "coloring",
    "handshakes",
    "even and odd",
    "parity",
    "socks",
    "worst case",
    "pigeonhole",
    "invariant",
  ],
  renderer: "2d",
  practice: { levels: 3, ways: 2 },
});
