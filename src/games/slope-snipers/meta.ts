import { defineGameMeta } from "../../multiplayer/game";

export default defineGameMeta({
  id: "slope-snipers",
  title: "Slope Snipers",
  blurb: "Aim one straight line from your base with rise and run. Hit targets nobody else hits.",
  genres: ["Battle", "Deduction"],
  subject: "Algebra",
  topic: "Linear Functions",
  minPlayers: 2,
  maxPlayersPerPod: 6,
  estimatedMinutes: 15,
  mainOptions: ["ruleset", "rounds", "volleys", "timer"],
  // Nobody else is waiting, so there's no need for a timer. Only a teacher can start the "host" storms.
  solo: { bots: 3, config: { timer: "off" }, leaveOut: { events: ["host"] } },
  debriefPrompts: [
    "Why were some targets destroyed?",
    "How did you decide which line to risk?",
    "What do two lines that hit the same target have in common?",
    "Fleet: how can two lines tell you exactly where a vault is?",
    "Fleet: a vault is on two lines you know. How do you find it without guessing?",
    "Fleet: which slope should your shield have, and why?",
    "Fleet: after a mirror or swap storm, how do you pick a slope that still hits?",
    "Fleet: a vault drifts. What changes in your clue's equation, and what stays the same?",
    "Fleet: when is a scan worth more than a shot?",
  ],
});
