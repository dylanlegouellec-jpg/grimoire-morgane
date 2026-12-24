import { foodGrams, foodItems, normalizeFood } from "./foodFacts";
import { SERVINGS_MAX_PEOPLE, SERVINGS_MAX_UNITS } from "./servingsUnit";

/* ------------------------------------------------------------------ */
/*  ESTIMATION DU NOMBRE DE PARTS — sans réseau                          */
/*  Poids total des ingrédients (même calcul que les calories, voir       */
/*  foodFacts.ts) divisé par le poids cru habituel d'une part ou d'une     */
/*  pièce, reconnu d'après le titre. Une étape qui donne le poids           */
/*  (« faire des boules de 55 g ») l'emporte. Proposition à corriger.        */
/* ------------------------------------------------------------------ */

export interface ServingsEstimate {
  servings: number;
  /** null = « personnes ». */
  unit: string | null;
}

// Titre (sans accents) ; grammes crus par part ; unité ; "even" = se coupe en nombre pair.
// PRÉCIS D'ABORD : la première ligne qui correspond l'emporte.
const DISHES: [RegExp, number, string | null, "even"?][] = [
  [/mug ?cake/, Infinity, null],
  [/cookies?\b/, 40, "cookies"],
  [/madeleines?\b/, 31, "madeleines"],
  [/macarons?\b/, 36, "macarons"],
  [/pancakes?\b/, 51, "pancakes"],
  [/crepes?\b/, 65, "crêpes"],
  [/galettes? de sarrasin/, 110, "galettes"],
  [/gaufres?\b/, 80, "gaufres"],
  [/muffins?\b|cupcakes?\b/, 70, "muffins"],
  [/financiers?\b/, 35, "financiers"],
  [/caneles?\b/, 65, "cannelés"],
  [/sables\b/, 25, "sablés"],
  [/samoussas?\b/, 46, "samoussas"],
  [/pains? au lait|brioches? individuelles?/, 60, "pains au lait"],
  [/^(petits )?pains?$/, 70, "petits pains"],
  [/caramel au beurre|gianduja|pate a tartiner|confiture/, 20, "cuillères à soupe"],
  [/danettes?\b|cremes? dessert|yaourts?\b/, 125, "pots"],
  [/cremes? brulees?|panna cotta|mousses? au/, 135, "ramequins"],
  [/buche patissiere|gateau roule|biscuit roule/, 140, "parts", "even"],
  [/buche|entremets?/, 170, "parts", "even"],
  [/sable\b/, 67, "parts", "even"],
  [/brownie/, 80, "parts", "even"],
  [/tiramisu|\bfar\b|clafoutis|flan/, 200, "parts", "even"],
  [/cake|gateau|moelleux|fondant|marbre|quatre-quarts|cheesecake|tarte|brioche/, 95, "parts", "even"],
  [/empanada|quiche|pizza|tourte/, 210, "parts", "even"],
  [/focaccia/, 160, "parts", "even"],
  [/soupe|veloute|potage/, 350, null],
];
const DEFAULT_GRAMS = { sweet: 100, savoury: 380 };

// Aliments pesés secs : ils boivent de l'eau à la cuisson.
const DRY_STARCH = /\b(riz|pates|spaghettis?|tagliatelles?|macaronis?|semoule|boulgour|quinoa|lentilles?|pois casses)\b/;
const STEP_WEIGHT = /\b(?:boules?|patons?|boudins?|pieces?|parts?)[^.\d]{0,20}?\bde (\d{2,3}) ?g\b/;

export function estimateServings(recipe: { title?: string; category?: string; ingredients: unknown; steps?: unknown }): ServingsEstimate | null {
  const total = foodItems(recipe.ingredients).reduce(
    (sum, ing) => sum + foodGrams(ing) * (DRY_STARCH.test(normalizeFood(ing.name)) ? 2.4 : 1),
    0
  );
  if (total < 40) return null;
  const title = normalizeFood(recipe.title);
  const dish = DISHES.find(([re]) => re.test(title));
  const [, dishGrams, unit, even] = dish ?? [null, recipe.category === "Sucré" ? DEFAULT_GRAMS.sweet : DEFAULT_GRAMS.savoury, recipe.category === "Sucré" ? "parts" : null];
  const steps = Array.isArray(recipe.steps) ? recipe.steps : [];
  const written = steps.map((s) => (typeof s === "string" ? normalizeFood(s).match(STEP_WEIGHT) : null)).find(Boolean);
  const count = total / (written ? Number(written[1]) : dishGrams);
  const rounded = even && !written ? Math.round(count / 2) * 2 : Math.round(count);
  return { servings: Math.min(unit ? SERVINGS_MAX_UNITS : SERVINGS_MAX_PEOPLE, Math.max(1, rounded)), unit: unit ?? (written ? "pièces" : null) };
}
