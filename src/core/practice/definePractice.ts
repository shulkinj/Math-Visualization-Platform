import type { PracticeExamples, PracticeModule } from "./types";

/** Declare how an activity is practised. Use it as the default export of src/visualizations/<id>/practice.ts. */
export function definePractice<P, R>(module: PracticeModule<P, R>): PracticeModule<P, R> {
  return module;
}

/** Declare the examples that test it, as the default export of practice.examples.ts. The first argument gives the types. */
export function definePracticeExamples<P, R>(
  _practice: PracticeModule<P, R>,
  examples: PracticeExamples<P, R>,
): PracticeExamples<P, R> {
  return examples;
}
