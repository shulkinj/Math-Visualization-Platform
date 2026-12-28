# Game design rules

Every game in `src/games/` follows these. Check a new game against them before building it. Planned ones are in the [roadmap](ROADMAP.md#games).

1. **The math is the mechanic, not a gate.** Never "answer a question to earn a move". Students do math because it is how they play. In Slope Snipers, choosing rise and run _is_ the shot.
2. **Never reward raw speed.** Prefer choices that everyone locks in together, hidden information, shared targets, and scores that depend on what opponents do. Timers are generous caps, or off.
3. **Reveal the algebra after the action.** Show equations and values in a replay, for the class to talk about. Give the teacher discussion questions in `debriefPrompts`.
4. **Nobody is knocked out early.** Late joiners come in at the next round.

Also:

- **Hidden means not sent.** If a student shouldn't know something yet, leave it out of `viewForPlayer`. Hiding it on the screen isn't enough. The projector is public too, so leave it out of `viewForHost`.
- **Don't give answers away by accident.** Sort lists, so their order says nothing. Don't point out a good move before the reveal.
- **Color plus shape.** Never tell players or outcomes apart by color alone.
- **Touch, trackpad and keyboard all work.** Buttons are at least 44 px, and nothing needs hovering.
- **Respect reduced motion**, and make no sound unless someone turns it on.
- **Anything students write** goes through `studentText`, so the teacher approves it first. There is no chat.
