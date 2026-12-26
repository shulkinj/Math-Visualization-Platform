import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AnyPractice, PracticeExamples } from ".";

/*
 * What every practice file must do, for contract*.test.ts. The long check is split into parts, each in its own file,
 * because Vitest runs files side by side.
 */
export const PARTS = 8;
const SEEDS = 1000;
const COUNT = 6;

const folder = (path: string) => path.split("/").at(-2)!;
const practices = import.meta.glob<AnyPractice>(["../../visualizations/*/practice.ts", "!../../visualizations/_*/**"], {
  eager: true,
  import: "default",
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const examples = import.meta.glob<PracticeExamples<any, any>>("../../visualizations/*/practice.examples.ts", {
  eager: true,
  import: "default",
});
export const examplesFor = new Map(Object.entries(examples).map(([path, e]) => [folder(path), e]));
export const cases = Object.entries(practices).map(([path, practice]) => ({ id: folder(path), practice }));
export const throughJson = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Everything an activity offers: each level, in each mode. */
export const setsOf = (practice: AnyPractice) =>
  (practice.modes ?? [{ id: undefined, label: "practice" }]).flatMap((m) =>
    practice.levels.map((l) => ({ mode: m.id, level: l.id, name: `${m.label}, ${l.label}` })),
  );

/** Practice must give the same result every time. */
export const banChance = () => {
  const banned = (name: string) => () => {
    throw new Error(`Practice must give the same result every time, so it can't use ${name}`);
  };
  beforeAll(() => {
    vi.spyOn(Math, "random").mockImplementation(banned("Math.random"));
    vi.spyOn(Date, "now").mockImplementation(banned("Date.now"));
  });
  afterAll(() => vi.restoreAllMocks());
};

/** Checks a share of every activity's sets, over all the seeds. */
export function checkSets(part: number) {
  banChance();
  const all = cases.flatMap(({ id, practice }) => setsOf(practice).map((s) => ({ id, practice, ...s })));
  describe(`practice problems, part ${part + 1} of ${PARTS}`, () => {
    it.each(all.filter((_, i) => i % PARTS === part))(
      `$id, $name: ${SEEDS} seeds give solvable problems of the right difficulty`,
      ({ id, practice, mode, level }) => {
        const example = examplesFor.get(id)!;
        const different = new Set<string>();
        /** Good answers that were called the long way. */
        const ordinary: string[] = [];
        for (let seed = 0; seed < SEEDS; seed++) {
          const problems = practice.generate({ seed, level, mode, count: COUNT });
          expect(problems).toHaveLength(COUNT);
          const texts = problems.map((p) => JSON.stringify(p));
          expect(new Set(texts).size, `repeats in seed ${seed}`).toBe(COUNT);
          if (seed % 50 === 0) {
            expect(practice.generate({ seed, level, mode, count: COUNT })).toEqual(problems);
            expect(practice.generate({ seed, level, mode, count: COUNT, params: { nonsense: [1] } })).toHaveLength(
              COUNT,
            );
          }
          problems.forEach((original, i) => {
            if (different.has(texts[i])) return; // already checked
            different.add(texts[i]);
            const problem = throughJson(original);
            const where = `seed ${seed}: ${practice.describe(problem)}`;
            expect(problem, where).toEqual(original);
            expect(practice.describe(problem), where).toBeTruthy();
            expect(example.misfit(problem, level), where).toBeNull();

            const right = practice.parseResponse(throughJson(example.solve(problem)));
            expect(right, where).not.toBeNull();
            const checked = practice.check(problem, right);
            expect(checked, where).toMatchObject({ correct: true });
            expect(checked.mistake, where).toBeUndefined();
            if (checked.longWay) ordinary.push(where);
            const long = different.size % 10 === 1 && example.long?.(problem);
            if (long) {
              const said = practice.check(problem, practice.parseResponse(throughJson(long)));
              expect(said, `${where}, the long way`).toMatchObject({ correct: true, longWay: true });
              expect(said.mistake, where).toBeUndefined();
            }
            expect(checked.skills.length, where).toBeGreaterThan(0);
            for (const s of checked.skills) expect(practice.skills, where).toContain(s);

            for (const { response, mistake } of example.wrong(problem)) {
              const wrong = practice.parseResponse(throughJson(response));
              const result = wrong === null ? null : practice.check(problem, wrong);
              // Compared by hand first: there are hundreds of thousands of these, and expect is slow.
              if (result && !result.correct && (result.mistake ?? null) === mistake) continue;
              const said = `${where}, answered ${JSON.stringify(response)}`;
              expect(result, said).toMatchObject({ correct: false });
              expect(result!.mistake ?? null, said).toBe(mistake);
            }
          });
        }
        expect(ordinary.length, `ordinary answers called long: ${ordinary[0]}`).toBeLessThan(different.size * 0.02);
        expect(different.size, "too few different problems").toBeGreaterThanOrEqual(20);
      },
      60_000,
    );
  });
}
