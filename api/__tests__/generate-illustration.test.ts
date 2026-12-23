import { describe, expect, it } from "vitest";
import { buildPrompt } from "../generate-illustration";

const prompt = (title: string, ingredients: string[] = [], category = "Sucré", seed = 1) => buildPrompt(title, category, ingredients, seed);

describe("description envoyée à l'IA", () => {
  it("donne la bonne forme au plat, avec ses parfums en anglais", () => {
    expect(prompt("brownie au chocolat")).toMatch(/square brownies.*chocolate/);
    expect(prompt("Cake citron / pavot")).toMatch(/loaf cake.*lemon and poppy seeds/);
    expect(prompt("Nutella mug cake")).toMatch(/coffee mug/);
    expect(prompt("bûche vanille / framboise")).toMatch(/Yule log.*raspberries and vanilla/);
    expect(prompt("Madeleines chèvre / chorizo", [], "Salé")).toMatch(/madeleines.*chorizo and goat cheese/);
    expect(prompt("madelaine")).toMatch(/madeleines/);
    expect(prompt("pains au lait")).toMatch(/milk bread rolls/);
  });

  it("plat inconnu : garde le titre et s'aide des ingrédients visibles", () => {
    expect(prompt("Délice de mamie", ["Farine", "Œufs", "Framboises"])).toMatch(/Délice de mamie.*raspberries/);
  });

  it("ne confond pas chocolat blanc et chocolat, ni pomme et pomme de terre", () => {
    expect(prompt("mousse chocolat blanc")).not.toMatch(/and chocolate|with chocolate/);
    expect(prompt("gratin de pommes de terre", [], "Salé")).not.toMatch(/apple/);
  });

  it("change de décor d'une demande à l'autre", () => {
    const seen = new Set(Array.from({ length: 40 }, (_, i) => prompt("brownie", [], "Sucré", i * 7919)));
    expect(seen.size).toBeGreaterThan(20);
  });
});
