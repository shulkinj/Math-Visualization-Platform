# Fake Equivalents

Everyone sees one expression, like `3(x − 2)`, and writes a fake: something that looks equal but isn't. The fakes are mixed with one expression that really is equal. Find it, and hope your friends fall for yours.

- [Teacher guide](#teacher-guide)
- [Spice: adding twists](#spice-adding-twists)
- [Rules](#rules)
- [Add prompts](#add-prompts)
- [Work on the code](#work-on-the-code)

## Teacher guide

**What it's for:** seeing why two expressions are or aren't equivalent. To write a good fake, students have to think of a mistake someone would really make. It suits the end of a unit on distributing, combining like terms, or factoring.

**Time:** about 20 minutes for 6 rounds. **Players:** best with 3 to 40. Two students sharing a device can join as "Ava & Ben".

### Before class

1. Open `#/play`, choose **Fake Equivalents**, and pick **With your class**.
2. Set the rounds, difficulty, topics and biggest voting group. The other options are fine as they are.
3. To try it alone, pick **On your own** and press **Play**. You play as a student in the same tab. With a small class, add bots.

### During the game

Project the host screen. Each step ends early once everyone is finished, and the button at the top right moves on whenever you like.

| Step       | Students                                              | You                                                                              |
| ---------- | ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| Get ready  | Look at the expression                                | Read it aloud                                                                    |
| Write      | Write a fake. A fake that's really equal is sent back | Nothing written shows on the projector, only who is done                         |
| Vote       | Test numbers, then pick the true one                  | Ask: "It matches at x = 2. Is that enough?"                                      |
| The reveal | See who fell for what                                 | Before each card, ask what mistake someone would make to get it                  |
| The proof  | Compare the values and graphs                         | Move the slider. Fakes can cross the true one, but only the true one stays on it |
| Scores     | See the class standings                               | The last round counts double                                                     |

With several voting groups, the projector shows one group's cards at a time. Pick a group's tab to show another. Students always see their own group.

### Afterwards

The game ends with a look back: the most believable fake, the mistakes that fooled people, how often each prompt's true answer was found, and one discussion question at a time. **Download CSV** and **Download JSON** save the results to your computer. The files identify students only by the nicknames they chose. Nothing is stored online.

### Good to know

- **No one is rushed.** Speed earns nothing. If the time limits feel tight, raise them.
- **Calm mode** on the host screen turns off the flying pieces and shaking for the whole class. Devices set to reduce motion do this by themselves.
- **Sound is off** until you press the sound button. Students have their own. The sounds are party-game stings the browser makes itself, so there is nothing to download.
- **Late students** start with the next round. Someone who loses their connection comes back to the same place and score.
- **Teams** are set in the lobby. Teammates' points add up, and you can't vote for a teammate's fake.

## Spice: adding twists

The plain game needs no twists. When a class knows it well, choose a **Spice** in the setup. The list of rounds under the options shows what each round will have, with anything new filled in.

| Spice  | What it adds                                                                                           | Rounds needed |
| ------ | ------------------------------------------------------------------------------------------------------ | ------------- |
| None   | Nothing. This is the plain game                                                                        | Any           |
| Mild   | Match-Point from halfway, then Wagers in the last round                                                | 2             |
| Medium | Mild, plus Constraint Cards one round after Match-Point                                                | 4             |
| Hot    | Medium, plus one round of Two Truths and a Lie just before the final                                   | 6             |
| Custom | Whichever twists you choose, starting when you choose. Two Truths can also be the final or every round | 2             |

A good order for a class is None, Mild, Medium, Hot, one game at a time. With too few rounds, Medium and Hot are grayed out.

Round 1 is plain, unless every round is Two Truths and a Lie. When a twist first appears, a **NEW TWIST** screen explains it with an example. Read it aloud, then press **Got it, play**. Students can read it again with **How this twist works** (the **?** button on a phone), and late students get the ones they missed.

### The twists

- **Match-Point.** Each student gets a secret target, like x = 2. If their fake has the same value as the true expression there, they're a Perfect Liar and get 3 points for each person fooled, not 2. Missing the target costs nothing. Afterwards, ask: "It matched at x = 2. Why is it still a fake?"
- **Constraint Cards.** Each student gets a secret rule, like "use a division", that what they write has to follow. Breaking it doesn't use up a try. Everyone may swap one card per game, and the Wild card allows anything.
- **Two Truths and a Lie.** Everyone writes something that _is_ equal but looks different. The game then changes one thing in one true expression, and the class looks for that imposter. You get 3 points for finding it, and 2 for each person who wrongly accuses your card.
- **Wagers.** Students can bet chips on their vote. If they're right, they win that many points. If they're wrong, the chips go to whoever wrote the card they picked. Nobody can go below 0, and betting 0 is fine. Before the final, the projector shows the standings and who can still catch up.

Each student has at most one secret at a time: a target or a card.

## Rules

1. **Write.** You get 3 tries. Only a fake that turns out to be equal uses one up, and typing mistakes are free. You can change your fake until you lock it in.
2. **Vote.** Your group's fakes are shuffled with the true one. You can't pick your own. By default you may test 2 numbers, which shows every card's value there.
3. **Score.** Double in the last round:
   - **3 points** for finding the true one
   - **2 points** for each person your fake fools

Fakes that mean the same thing, like `3x − 2` and `−2 + 3x`, share a card, and everyone who wrote one gets the points. If a group has too few cards, the game adds common mistakes of its own. Nobody scores when those fool someone.

### With twists

Each round is settled in this order:

1. **Points.** 3 for finding the right card, 2 for each person fooled, and 1 more for each person fooled by a Perfect Liar.
2. **Double** in the last round. This doubles points, never chips.
3. **Chips**, one player at a time in order of player ID. The bank pays right bets. Wrong bets, or whatever the player has left, go to the authors of the card they picked, split evenly, with any remainder to the author with the lowest ID. Chips lost to one of the game's own cards disappear.

In Two Truths and a Lie, something that isn't equal uses up a try. Something equal that looks too much like the original is sent back for free. The imposter is always the game's work, so no one gets points for it.

## Add prompts

### For one class, in the lobby

Type them into **Your own prompts**. Separate prompts with `;` and add mistakes, if you like, after `|`:

```
2(x + 5) = 2x + 10 | 2x + 5 | 7x ; 4x - x = 3x | 4
```

The lobby says so if an answer isn't equal or a mistake is. Up to 10 are played, before any others. Students can see what you type if you're projecting.

### For everyone, in the code

Add an entry to `BANK` in `src/games/fake-equivalents/bank.ts`:

```ts
{
  id: "dist-2-x-plus-5",
  expression: "2(x + 5)",
  answer: "2x + 10",
  tier: 1,
  category: "distribute",
  mistakes: [
    m("2x + 5", "Forgot to multiply the second term", "The 2 multiplies every term inside the parentheses."),
    m("7x", "Combined unlike terms", "x terms and plain numbers can't be added into one term."),
    m("x + 10", "Forgot to multiply the first term", "The 2 multiplies the x as well."),
  ],
},
```

- `tier` is 1 (easy) to 3 (hard).
- The answer must be equal but look different.
- Give at least 3 mistakes that aren't equal to the answer or each other. Use ones students really make, because these become the game's own fakes, and name the mistake when a student writes the same thing.
- The label goes on a ribbon, so keep it to a few words. The last text is one sentence about what went wrong.
- Expressions may use one letter, whole numbers, decimals, fractions, `+ − × /`, parentheses, and whole-number powers. You can divide by a number but not by a letter.

`npm test` checks every prompt.

## Work on the code

- `npm run sim -- fake-equivalents --players 30` plays a full game with bots and checks that nothing hidden is sent. Add `--teams 4` for teams, `--spice hot` for twists, and `--skill novice`, `average` or `sharp` for the bots. It also plays 20 quick games (`--games` changes that) and prints a balance report: points by skill and where points came from.
- Bots only get their own `PlayerView`, the same as a student.
- `#/games/fake-equivalents/fx-lab` plays every animation under `npm run dev`, as the projector or a student, with up to 40 players. It isn't in the published site. Open **Sounds** there to hear each sound. They are made in `src/components/fx/sound.ts`.
- The whole class is one game, so everyone gets the same prompt. `pods.ts` makes new voting groups each round.

| File                               | Job                                                                        |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `rules.ts`, `cards.ts`, `state.ts` | The rules, as pure functions                                               |
| `views.ts`                         | What each screen is told. Hidden things are left out here, not just hidden |
| `reveal.ts`                        | The order of the reveal                                                    |
| `schedule.ts`                      | Which twists are on in which round. Everything else asks this              |
| `challenges.ts`                    | Targets and cards, and who gets which                                      |
| `disguise.ts`                      | Whether a true expression looks different enough, and planting the lie     |
| `settle.ts`                        | Points and chips                                                           |
| `intros.ts`, `Twists.tsx`          | The NEW TWIST explanations and the twists' screens                         |
| `bots.ts`, `sim.ts`                | The bots, and the simulator's balance report                               |
| `debrief.ts`                       | The look back and downloads                                                |
| `src/core/math/expr/`              | Reads algebra and decides exactly whether two expressions are equal        |

### Left for later

For round two, after students have played this one ([roadmap](../ROADMAP.md#games)):

- **Bought tests:** spend a point on an extra test number.
- **Catch-up:** the bottom third get one free test or cross-out while voting.
- **Fake of the Round steal:** the most convincing fake takes a point from the leader.
- **Duel rounds:** one team writes fakes for the other to vote on, then they swap.
- **Tables and graphs:** show one, and the cards are possible equations.
- **Mistake passport:** a private end screen of the mistakes a student fell for, and invented best.
- **Secret marks:** fooling a secretly assigned rival pays extra. Wait to see how a class handles competition.
