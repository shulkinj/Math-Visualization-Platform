import { defineGameMeta } from "../../multiplayer/game";

export default defineGameMeta({
  id: "life-wars",
  title: "Life Wars",
  blurb: "Plant 8 cells in secret, then watch them grow, fade and spread into everyone else's.",
  genres: ["Strategy", "Party"],
  subject: "Logic",
  topic: "Conway's Game of Life",
  minPlayers: 2,
  // One shared board for the whole class.
  maxPlayersPerPod: 40,
  supportsTeams: true,
  estimatedMinutes: 15,
  mainOptions: ["rounds", "generations", "colors"],
  solo: { bots: 7, config: { colors: "off" } },
  debriefPrompts: [
    "Which small patterns never change? Why?",
    "Which patterns repeat themselves? How often?",
    "Could you have predicted generation 30 without running it?",
    "Your cells did something in the shared run that they didn't do in your test. What changed?",
    "The rules use only three numbers. Where does all this variety come from?",
  ],
});
