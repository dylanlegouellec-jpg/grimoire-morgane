import { expect, it } from "vitest";
import { estimateServings } from "../servingsEstimate";

const ing = (...rows: [number, string, string][]) => rows.map(([qty, unit, name]) => ({ qty, unit, name }));
const FLOUR = (g: number) => ing([g, "g", "farine"]);

it("compte les pièces d'après le nom de la recette", () => {
  expect(estimateServings({ title: "Cookies au chocolat", category: "Sucré", ingredients: FLOUR(800) })).toEqual({ servings: 20, unit: "cookies" });
  expect(estimateServings({ title: "Crêpes de maman", category: "Sucré", ingredients: ing([300, "g", "farine"], [100, "g", "sucre"], [4, "", "œufs"], [60, "cl", "lait"]) })).toEqual({ servings: 18, unit: "crêpes" });
});

it("coupe un gâteau en un nombre pair de parts", () => {
  expect(estimateServings({ title: "Moelleux au chocolat", category: "Sucré", ingredients: FLOUR(760) })).toEqual({ servings: 8, unit: "parts" });
  expect(estimateServings({ title: "Sablé breton", category: "Sucré", ingredients: FLOUR(536) })).toEqual({ servings: 8, unit: "parts" });
});

it("le poids écrit dans une étape l'emporte", () => {
  expect(estimateServings({ title: "Buns", category: "Salé", ingredients: FLOUR(840), steps: ["Dégazer et faire des boules de 70g."] })).toEqual({ servings: 12, unit: "pièces" });
});

it("plat salé : en personnes, les pâtes crues gonflent à la cuisson", () => {
  expect(estimateServings({ title: "Pâtes à la tomate", category: "Salé", ingredients: ing([400, "g", "pâtes"], [500, "g", "tomates"]) })).toEqual({ servings: 4, unit: null });
});

it("mug cake pour une personne, rien sans quantités", () => {
  expect(estimateServings({ title: "Nutella mug cake", category: "Sucré", ingredients: FLOUR(130) })).toEqual({ servings: 1, unit: null });
  expect(estimateServings({ title: "Gâteau", category: "Sucré", ingredients: ing([0, "g", "farine"]) })).toBeNull();
});
