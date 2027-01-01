import { defineGameMeta } from "../../multiplayer/game";

export default defineGameMeta({
  id: "block-party",
  title: "Block Party",
  blurb: "Plan a route for every block, then roll them all at once. One bump and you start again.",
  genres: ["Puzzle", "Party"],
  subject: "Logic",
  topic: "Logic puzzle",
  minPlayers: 1,
  // The whole class shares one game and one board. The game makes its own teams.
  maxPlayersPerPod: 40,
  estimatedMinutes: 25,
  mainOptions: ["mode", "difficulty", "rounds", "teamSize"],
  // Nobody to play against: it's you and the puzzle.
  solo: { bots: 0, config: { mode: "clockwork", minutes: 0, teamSize: "3" } },
  debriefPrompts: [
    "How could you tell there'd be a bump before you ran it?",
    "Whose route had to change so that everyone could get home? Why that one?",
    "When was it better to wait, and when was it better to go around?",
    "How do you know nobody can do it in fewer turns?",
  ],
});
