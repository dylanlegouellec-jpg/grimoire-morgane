import { describe, expect, it } from "vitest";
import { driveFileToRecipe } from "../driveImport";
import { sameTitle } from "../driveTitles";

const DOC = "\uFEFFRecette de la bûche vanille\r\n\r\n\r\nNombre de parts : \r\n\r\nTemps de préparation : \r\n\r\nMatériel spécifique : \r\n* Moule à bûche\r\n* Thermomètre\r\n\r\nIngrédients : \r\n\r\nPour l'insert : \r\n* 500g de framboises \r\n* 3 feuilles de gélatine\r\n\r\nPréparation : \r\n\r\nPour l’insert : \r\n\r\nVerser dans le moule[a] et congeler. \r\n\r\nRemarques : \r\n\r\nÀ faire la veille. \r\n[a]Attendre que le coulis refroidisse.";

describe("driveFileToRecipe", () => {
  it("lit une fiche Google Docs : titre du fichier, catégorie du dossier, commentaires en remarque", () => {
    const found = driveFileToRecipe({ id: "f1", name: "Bûche vanille", category: "Sucré", text: DOC })!;
    expect(found).toMatchObject({ fileId: "f1", missingServings: true, missingTime: true });
    expect(found.recipe).toMatchObject({
      title: "Bûche vanille",
      category: "Sucré",
      servings: 4,
      notes: "Matériel : Moule à bûche, Thermomètre\n\nÀ faire la veille.\n\nAttendre que le coulis refroidisse.",
      steps: [{ isSection: true, title: "Pour l’insert" }, "Verser dans le moule et congeler."],
    });
    expect(found.recipe.ingredients).toHaveLength(3);
  });

  it("lit une fiche qui commence par le nom du plat, avec ses parts et son temps", () => {
    const found = driveFileToRecipe({ id: "f2", name: "Tarte", category: null, text: "Tarte\nNombre de parts : 8\nTemps de préparation : 1h30\nIngrédients :\n* 200g de sucre\nPréparation :\nCuire.\nRecette de mamie, à garder." })!;
    expect(found).toMatchObject({ missingServings: false, missingTime: false, recipe: { title: "Tarte", servings: 8, time: 90 } });
  });

  it("refuse une copie vierge du modèle", () => {
    expect(driveFileToRecipe({ id: "f4", name: "Copie", category: null, text: "Recette de : \n\nIngrédients : \n\nPréparation : \n\nRemarques :" })).toBeNull();
  });

  it("refuse un document qui n'est pas une fiche", () => {
    expect(driveFileToRecipe({ id: "f3", name: "Notes", category: null, text: "Penser au pain" })).toBeNull();
  });
});

describe("sameTitle", () => {
  it.each([["Foccacia", "Focaccia"], ["Bûche mangue passion framboise", "Bûche mangue - passion - framboise"], ["Madaleines", "Madeleines"], ["Samoussas au bœuf", "samoussas au boeuf"]])("%s = %s", (a, b) => expect(sameTitle(a, b)).toBe(true));
  it.each([["Tarte aux pommes", "Tarte aux poires"], ["Danettes au chocolat", "Danettes à la vanille"], ["Pain", "Bain"], ["", ""]])("%s ≠ %s", (a, b) => expect(sameTitle(a, b)).toBe(false));
});
