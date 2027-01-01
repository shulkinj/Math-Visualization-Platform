/**
 * Two kinds of pods. `splitIntoPods` is the platform's own: a class too big for one game plays several copies of it.
 * `planPods` is for a game that takes the whole class and makes new small groups every round. `mixTeams` is the same, but with a
 * place for everyone. See docs/MULTIPLAYER.md.
 */
export { shareBots, splitIntoPods } from "./split";
export * from "./plan";
