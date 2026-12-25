import { describe, expect, it } from "vitest";
import { importsIn, problemWith } from "./check-boundaries.mjs";

describe("folder boundaries", () => {
  it.each([
    ["src/visualizations/a/index.tsx", "src/core/math"],
    ["src/visualizations/a/index.tsx", "src/visualizations/a/logic"],
    ["src/games/a/index.ts", "src/multiplayer/game"],
    ["src/games/a/index.ts", "src/core/math"],
    ["src/app/App.tsx", "src/multiplayer/registry"],
    ["relay/node.ts", "src/multiplayer/relayRoom"],
  ])("%s may import %s", (from, to) => expect(problemWith(from, to)).toBeNull());

  it.each([
    ["src/core/x.ts", "src/games/a"],
    ["src/components/x.tsx", "src/multiplayer/game"],
    ["src/theme/x.ts", "src/visualizations/a"],
    ["src/visualizations/a/index.tsx", "src/visualizations/b/logic"],
    ["src/visualizations/a/index.tsx", "src/multiplayer/game"],
    ["src/visualizations/a/index.tsx", "src/app/common"],
    ["src/games/a/index.ts", "src/games/b/logic"],
    ["src/games/a/index.ts", "src/visualizations/a/logic"],
    ["src/multiplayer/x.ts", "src/games/a"],
    ["relay/node.ts", "src/games/a"],
  ])("%s may not import %s", (from, to) => expect(problemWith(from, to)).toBeTruthy());

  it("finds every way of importing, and ignores comments", () => {
    const code = `import a, {\n  b,\n} from "./one";\nimport "./two.css";\nexport * from "./three";
      const x = lazy(() => import("./four")); // import "./no"\n/* from "./nope" */`;
    expect(importsIn(code).sort()).toEqual(["./four", "./one", "./three", "./two.css"]);
  });
});
