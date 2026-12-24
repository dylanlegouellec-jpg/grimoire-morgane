import { afterEach, expect, it } from "vitest";
import { phraseKey, setRecipePhrases, translateRecipeText } from "../recipeTranslation";

afterEach(() => setRecipePhrases({}));

it("une vraie traduction passe avant le mot à mot, malgré l'apostrophe et la casse", () => {
  setRecipePhrases({ [phraseKey("Ajouter les jaunes d’oeuf.")]: "add the egg yolks." });
  expect(translateRecipeText("Ajouter les jaunes d'oeuf.", "en")).toBe("Add the egg yolks.");
  expect(translateRecipeText("Ajouter les jaunes d'oeuf.", "fr")).toBe("Ajouter les jaunes d'oeuf.");
});

it("sans traduction, le mot à mot reconnaît l'apostrophe courbe", () => {
  expect(translateRecipeText("jaunes d’oeuf", "en")).toBe("egg yolks");
  expect(translateRecipeText("beurre et sucre", "en")).toBe("butter and sugar");
});
