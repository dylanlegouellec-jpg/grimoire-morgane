import { foodItems, lookupFood, nutriGrade, sumFoods } from "./foodFacts";
import type { NormalizedIngredient } from "./ingredients";
import type { NutriscoreGrade } from "./nutriscoreClient";

/* ------------------------------------------------------------------ */
/*  NUTRI-SCORE DANS L'APP — sans réseau                                */
/*  Même table d'aliments et même barème que la fonction serveur          */
/*  (api/nutriscore.ts, voir utils/foodFacts.ts) : la note ne change pas    */
/*  selon qu'on est en ligne ou non. Sert de repli quand le serveur est       */
/*  injoignable ou quand une recette n'a pas encore de note enregistrée.       */
/* ------------------------------------------------------------------ */
export function estimateNutriscoreLocal(ingredients: NormalizedIngredient[] = [], _category?: string): NutriscoreGrade {
  const items = foodItems(ingredients);
  return nutriGrade(sumFoods(items, items.map((ing) => lookupFood(ing.name)))) ?? "C";
}

export const NUTRI_COLORS: Record<NutriscoreGrade, string> = { A: "#2E7D32", B: "#8BA33F", C: "#C9A227", D: "#D4771C", E: "#B33A2E" };
