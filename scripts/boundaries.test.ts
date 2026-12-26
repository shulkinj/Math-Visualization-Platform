import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { importsIn, packageProblem, practiceProblems, problemWith } from "./check-boundaries.mjs";

describe("folder boundaries", () => {
  it.each([
    ["src/visualizations/a/index.tsx", "src/core/math"],
    ["src/visualizations/a/index.tsx", "src/visualizations/a/logic"],
    ["src/games/a/index.ts", "src/multiplayer/game"],
    ["src/games/a/index.ts", "src/core/math"],
    ["src/app/App.tsx", "src/multiplayer/registry"],
    ["relay/node.ts", "src/multiplayer/relayRoom"],
    ["relay/worker.ts", "server"],
    ["src/app/App.tsx", "src/classroom/ClassroomApp"],
    ["src/classroom/x.tsx", "src/core/classApi"],
    ["server/routes.ts", "src/core/classApi"],
    ["server/x.ts", "src/visualizations/a/practice"],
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
    ["relay/node.ts", "server"],
    ["relay/worker.ts", "server/db/data"],
    ["src/app/App.tsx", "server"],
    ["src/classroom/x.tsx", "server/routes"],
    ["src/classroom/x.tsx", "src/visualizations/a/logic"],
    ["src/classroom/x.tsx", "src/multiplayer/names"],
    ["src/core/x.ts", "src/classroom/api"],
    ["src/visualizations/a/index.tsx", "src/classroom/api"],
    ["src/games/a/index.ts", "server"],
    ["src/multiplayer/x.ts", "src/classroom/api"],
    ["relay/worker.ts", "src/classroom/api"],
    ["server/x.ts", "src/visualizations/a/logic"],
    ["server/x.ts", "src/visualizations/a/practice.examples"],
    ["server/x.ts", "src/components/Tex"],
    ["server/x.ts", "relay/sameOrigin"],
  ])("%s may not import %s", (from, to) => expect(problemWith(from, to)).toBeTruthy());

  it("keeps the server free of anything that runs in only one place", () => {
    expect(packageProblem("server/db/data.ts", "node:sqlite")).toBeTruthy();
    expect(packageProblem("server/handler.ts", "cloudflare:workers")).toBeTruthy();
    expect(packageProblem("server/auth/access.ts", "jose")).toBeNull();
    expect(packageProblem("server/testing/nodeSqlite.ts", "node:sqlite")).toBeNull();
    expect(packageProblem("relay/node.ts", "node:http")).toBeNull();
  });

  it("finds every way of importing, and ignores comments", () => {
    const code = `import a, {\n  b,\n} from "./one";\nimport "./two.css";\nexport * from "./three";
      const x = lazy(() => import("./four")); // import "./no"\n/* from "./nope" */`;
    expect(importsIn(code).sort()).toEqual(["./four", "./one", "./three", "./two.css"]);
  });

  it("keeps practice files, and all they import, free of anything that needs a page", () => {
    const root = mkdtempSync(join(tmpdir(), "practice-"));
    const write = (path: string, code: string) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), code);
    };
    const start = "src/visualizations/a/practice.ts";
    write(start, `import "./logic";\nimport "../../core/math";`);
    write("src/core/math/index.ts", "");
    write("src/visualizations/a/logic.ts", "");
    write("src/visualizations/a/View.tsx", "");
    write("src/theme/colors.ts", "");
    try {
      expect(practiceProblems(root, start)).toEqual([]);
      for (const bad of ["react", "./View", "../../theme/colors", "./styles.css"]) {
        write("src/visualizations/a/logic.ts", `import "${bad}";`);
        expect(practiceProblems(root, start), bad).toHaveLength(1);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
