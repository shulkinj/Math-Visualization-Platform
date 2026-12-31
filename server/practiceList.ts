// Made by `npm run practice:list`. Don't edit it by hand.
import type { AnyPractice } from "../src/core/practice";
import areYouSure from "../src/visualizations/are-you-sure/practice";
import canItBeDone from "../src/visualizations/can-it-be-done/practice";
import crossedFacts from "../src/visualizations/crossed-facts/practice";
import flipQuest from "../src/visualizations/flip-quest/practice";
import fractionsExplorer from "../src/visualizations/fractions-explorer/practice";
import howManyAnswers from "../src/visualizations/how-many-answers/practice";
import knightErrands from "../src/visualizations/knight-errands/practice";
import noNumbersAllowed from "../src/visualizations/no-numbers-allowed/practice";
import oddSumOut from "../src/visualizations/odd-sum-out/practice";
import signsWanted from "../src/visualizations/signs-wanted/practice";
import solvingEquations from "../src/visualizations/solving-equations/practice";
import solvingInequalities from "../src/visualizations/solving-inequalities/practice";

/** Every activity that can be given as a checked set, by id. */
export const PRACTICE: Readonly<Record<string, AnyPractice>> = {
  "are-you-sure": areYouSure,
  "can-it-be-done": canItBeDone,
  "crossed-facts": crossedFacts,
  "flip-quest": flipQuest,
  "fractions-explorer": fractionsExplorer,
  "how-many-answers": howManyAnswers,
  "knight-errands": knightErrands,
  "no-numbers-allowed": noNumbersAllowed,
  "odd-sum-out": oddSumOut,
  "signs-wanted": signsWanted,
  "solving-equations": solvingEquations,
  "solving-inequalities": solvingInequalities,
};
