import { describe, it, expect } from "vitest";
import { scalePerServing } from "../form/recipeFormRows";

describe("scalePerServing", () => {
  it("suit le nombre de portions (bûche de 8 à 10 parts)", () => {
    expect(scalePerServing(746, 8 / 10, 0)).toBe(597);
    expect(scalePerServing(11.8, 8 / 10)).toBe(9.4);
  });
  it("ne touche à rien si les portions n'ont pas changé ou si la valeur manque", () => {
    expect(scalePerServing(250.55, 1)).toBe(250.55);
    expect(scalePerServing(null, 2)).toBeNull();
  });
});
