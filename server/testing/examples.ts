import type { PracticeExamples } from "../../src/core/practice";
import areYouSure from "../../src/visualizations/are-you-sure/practice.examples";
import canItBeDone from "../../src/visualizations/can-it-be-done/practice.examples";
import crossedFacts from "../../src/visualizations/crossed-facts/practice.examples";
import flipQuest from "../../src/visualizations/flip-quest/practice.examples";
import fractions from "../../src/visualizations/fractions-explorer/practice.examples";
import howMany from "../../src/visualizations/how-many-answers/practice.examples";
import knightErrands from "../../src/visualizations/knight-errands/practice.examples";
import noNumbersAllowed from "../../src/visualizations/no-numbers-allowed/practice.examples";
import oddSumOut from "../../src/visualizations/odd-sum-out/practice.examples";
import signsWanted from "../../src/visualizations/signs-wanted/practice.examples";
import equations from "../../src/visualizations/solving-equations/practice.examples";
import inequalities from "../../src/visualizations/solving-inequalities/practice.examples";

/** Right and wrong answers to every kind of problem, for made-up students. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const practiceExamples: Record<string, PracticeExamples<any, any>> = {
  "are-you-sure": areYouSure,
  "can-it-be-done": canItBeDone,
  "crossed-facts": crossedFacts,
  "flip-quest": flipQuest,
  "fractions-explorer": fractions,
  "how-many-answers": howMany,
  "knight-errands": knightErrands,
  "no-numbers-allowed": noNumbersAllowed,
  "odd-sum-out": oddSumOut,
  "signs-wanted": signsWanted,
  "solving-equations": equations,
  "solving-inequalities": inequalities,
};
