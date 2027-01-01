import { expect, it } from "vitest";
import { listVisualizations } from "../../core/registry";
import { listGames } from "../../multiplayer/registry";
import { PLACES, placeAt } from "./places";

const ids = (section: keyof typeof PLACES) => PLACES[section].groups.flatMap((g) => g.items.map((i) => i.id)).sort();

it("offers every lesson, practice set and game once", () => {
  const all = listVisualizations();
  expect(ids("learn")).toEqual(all.map((v) => v.id).sort());
  expect(ids("practice")).toEqual(all.flatMap((v) => (v.practice ? [v.id] : [])).sort());
  expect(ids("play")).toEqual(
    listGames()
      .map((g) => g.id)
      .sort(),
  );
});

it("knows which one an address is about", () => {
  const game = listGames()[0].id;
  expect(placeAt("/v/flip-quest")).toEqual({ section: "learn", item: "flip-quest" });
  expect(placeAt("/practice/flip-quest")).toEqual({ section: "practice", item: "flip-quest" });
  for (const way of ["game", "host", "solo"])
    expect(placeAt(`/${way}/${game}`)).toEqual({ section: "play", item: game });
  for (const path of [undefined, "/", "/practice", "/play/BCDF", "/v/nothing", "/teach/flip-quest"])
    expect(placeAt(path)).toBeNull();
});
