import { defineGameMeta } from "../../multiplayer/game";

export default defineGameMeta({
  id: "half-plane-land-grab",
  title: "Half-Plane Land Grab",
  blurb: "Fence off land with an inequality. When two fences overlap, the tighter one wins.",
  genres: ["Strategy"],
  subject: "Algebra",
  topic: "Linear Inequalities",
  // One student and some bots are enough to try it.
  minPlayers: 1,
  // One shared map for the whole class. The options can split it into smaller boards.
  maxPlayersPerPod: 40,
  supportsTeams: true,
  estimatedMinutes: 25,
  mainOptions: ["rounds", "spice", "mapSize"],
  solo: { bots: 5 },
  debriefPrompts: [
    "Two fences are parallel. Can the land they claim ever overlap?",
    "When is it worth leaving the boundary line out of your claim?",
    "How can you tell which side of a line an inequality means, without drawing it?",
    "Why did the smaller claim win? When would you want a big one?",
    "What does y < −3 mean on this map?",
  ],
});
