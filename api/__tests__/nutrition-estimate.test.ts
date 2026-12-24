import { afterEach, beforeEach, expect, it, vi } from "vitest";
import handler from "../nutrition-estimate";

const call = async (ingredients: object[], servings: number) => {
  let body: unknown;
  await handler({ method: "POST", body: { ingredients, servings } }, { status: () => ({ json: (b) => { body = b; } }) });
  return body as { calories: number; protein: number };
};
// Tout doit venir de la table locale : aucun appel réseau.
beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("réseau interdit"); })));
afterEach(() => vi.unstubAllGlobals());

it("un sachet de levure pèse 11 g, le skyr est reconnu", async () => {
  const r = await call([{ qty: 6, unit: "", name: "Oeufs" }, { qty: 300, unit: "g", name: "Skyr" }, { qty: 1, unit: "", name: "Sachet de levure" }, { qty: 210, unit: "g", name: "Farine" }], 16);
  expect(r.calories).toBeGreaterThan(85);
  expect(r.calories).toBeLessThan(95);
  expect(fetch).not.toHaveBeenCalled();
});

it("reconnaît un plat salé", async () => {
  const r = await call([{ qty: 4, unit: "", name: "Grosses saucisses fumées" }, { qty: 2, unit: "", name: "Oignons" }, { qty: 3, unit: "", name: "Gousses d'ail" }, { qty: 2, unit: "", name: "Boites de tomates concassées" }], 4);
  expect(r.calories).toBeGreaterThan(400);
  expect(r.calories).toBeLessThan(600);
});

it("un jaune d’œuf n'est pas un œuf entier", async () => {
  expect((await call([{ qty: 2, unit: "", name: "jaunes d’oeuf" }], 1)).calories).toBe(116);
});

it("le chocolat au lait n'est pas du lait (gianduja)", async () => {
  const r = await call([{ qty: 150, unit: "g", name: "noisettes non mondées" }, { qty: 150, unit: "g", name: "chocolat au lait" }, { qty: 120, unit: "g", name: "sucre glace" }, { qty: 4, unit: "g", name: "fleur de sel" }], 4);
  expect(r.calories).toBeGreaterThan(540);
  expect(r.calories).toBeLessThan(570);
});
