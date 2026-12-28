import { defineGameMeta } from "../../multiplayer/game";

export default defineGameMeta({
  id: "fake-equivalents",
  title: "Fake Equivalents",
  blurb: "Write a fake that looks equal but isn't. Fool your friends, then find the one that's true.",
  genres: ["Bluffing", "Party"],
  subject: "Algebra",
  topic: "Expressions",
  // One student and some bots are enough to try it. The lobby suggests three or more.
  minPlayers: 1,
  // Everyone shares one game and one prompt. The game makes its own small voting groups.
  maxPlayersPerPod: 40,
  supportsTeams: true,
  estimatedMinutes: 20,
  mainOptions: ["rounds", "tiers", "spice"],
  solo: { bots: 5 },
  debriefPrompts: [
    "Which fake was the most believable? What makes it look right?",
    "How can you be sure two expressions are equal, not just equal for one number?",
    "What's the fastest way to prove a fake is fake?",
    "What mistake would you warn next year's class about?",
  ],
});
