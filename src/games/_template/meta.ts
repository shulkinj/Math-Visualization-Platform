import { defineGameMeta } from "../../multiplayer/game";

export default defineGameMeta({
  id: "_template", // change to your folder's name
  title: "Factor Grab",
  blurb: "Pick a factor nobody else will pick.",
  subject: "Arithmetic",
  topic: "Number",
  minPlayers: 2,
  maxPlayersPerPod: 6,
  estimatedMinutes: 5,
  debriefPrompts: ["Which factors did everyone go for? Why?", "How do you know you've found every factor?"],
});
