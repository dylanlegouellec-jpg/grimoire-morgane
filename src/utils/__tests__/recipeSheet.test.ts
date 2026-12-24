import { afterEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../../hooks/useRecipes";
import { driveFileToRecipe } from "../driveImport";
import { sameTitle } from "../driveTitles";
import { buildRecipeDocx, recipeSheetLines, sendRecipeSheet } from "../recipeSheet";

const RECIPE = {
  id: "r1", title: "Bûche vanille / framboise", category: "Sucré", time: 90, servings: 8, servingsUnit: null, favorite: false,
  ingredients: [{ isSection: true, title: "Insert" }, { qty: 500, unit: "g", name: "framboises" }, { qty: 1.5, unit: "", name: "feuilles de gélatine" }, { qty: null, unit: "", name: "sel & poivre" }],
  steps: [{ isSection: true, title: "Insert" }, "Mixer.", "Congeler 2 h."],
  notes: "À faire la veille.\n\nSe garde bien.",
} as unknown as Recipe;

afterEach(() => vi.unstubAllGlobals());

describe("recipeSheet", () => {
  it("écrit une fiche que l'import Drive relit à l'identique", () => {
    const text = recipeSheetLines(RECIPE).map((l) => l.text).join("\n");
    const { recipe, missingServings, missingTime } = driveFileToRecipe({ id: "x", name: RECIPE.title, category: "Sucré", text })!;
    expect({ missingServings, missingTime }).toEqual({ missingServings: false, missingTime: false });
    expect(recipe).toMatchObject({ title: RECIPE.title, time: 90, servings: 8, servingsUnit: null, steps: RECIPE.steps, notes: RECIPE.notes });
    expect(recipe.ingredients).toMatchObject([{ isSection: true, title: "Insert" }, { qty: 500, unit: "g", name: "framboises" }, { qty: 1.5 }, { name: "sel & poivre" }]);
  });

  it("produit un fichier Word (zip) avec le texte échappé", () => {
    const bytes = buildRecipeDocx(RECIPE);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect(new TextDecoder().decode(bytes)).toContain("sel &amp; poivre");
  });

  it.each([["docx", () => true], ["txt", (f: File) => f.type === "text/plain"]])("partage un .%s nommé d'après la recette", async (extension, accepts) => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {});
    vi.stubGlobal("navigator", { canShare: ({ files }: { files: File[] }) => accepts(files[0]), share });
    expect(await sendRecipeSheet(RECIPE)).toBe("shared");
    const name = share.mock.calls[0][0].files![0].name;
    expect(name).toBe(`Bûche vanille - framboise.${extension}`);
    expect(sameTitle(name.replace(/\.\w+$/, ""), RECIPE.title)).toBe(true);
  });
});
