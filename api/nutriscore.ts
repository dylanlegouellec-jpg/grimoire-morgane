import { foodItems, nutriGrade, sumFoods, type NutriGrade } from "../src/utils/foodFacts.js";
import { findFoods } from "./_openFoodFacts.js";

/* ------------------------------------------------------------------ */
/*  POST /api/nutriscore — { ingredients } -> { grade: "A".."E" }          */
/*  Additionne les ingrédients (table commune avec les calories, voir        */
/*  src/utils/foodFacts.ts), ramène le total à 100 g et applique le barème     */
/*  officiel. Appelée à la création/édition d'une recette, jamais à             */
/*  l'affichage. Si elle échoue, l'app calcule elle-même avec la même table.     */
/* ------------------------------------------------------------------ */
interface ApiRequest {
  method?: string;
  body?: { ingredients?: unknown; category?: unknown } | null;
}
interface ApiResponse {
  status(code: number): { json(body: unknown): void };
}

async function estimateNutriscore(ingredients: unknown): Promise<NutriGrade> {
  const items = foodItems(ingredients);
  return nutriGrade(sumFoods(items, await findFoods(items))) ?? "C";
}

/* ------------------------------------------------------------------ */
/*  HANDLER                                                             */
/* ------------------------------------------------------------------ */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Méthode non autorisée" });
  }

  const { ingredients } = req.body || {};
  if (!Array.isArray(ingredients)) {
    return res.status(400).json({ error: "`ingredients` doit être un tableau" });
  }
  // Garde-fou basique contre un abus de l'endpoint (payload démesuré).
  if (ingredients.length > 100) {
    return res.status(400).json({ error: "Trop d'ingrédients" });
  }

  try {
    const grade = await estimateNutriscore(ingredients);
    return res.status(200).json({ grade });
  } catch (error) {
    console.error("Erreur de calcul Nutri-Score :", error);
    return res.status(500).json({ error: "Calcul Nutri-Score impossible" });
  }
}
