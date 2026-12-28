import { defineGameMeta } from "../../multiplayer/game";

export default defineGameMeta({
  id: "block-party",
  title: "Block Party",
  blurb: "Roll your block to your goal while everyone else is rolling theirs. All moves happen at once.",
  subject: "Algebra",
  topic: "Logic puzzle",
  minPlayers: 1,
  // The whole class shares one game, which makes its own pods and new ones every round.
  maxPlayersPerPod: 40,
  estimatedMinutes: 25,
  debriefPrompts: [
    "When was it worth waiting a turn?",
    "How did you guess where someone else would roll?",
    "Did anyone find a second way to their goal? When was it better?",
    "What changed when you could see that someone needed the same tiles as you?",
  ],
});
