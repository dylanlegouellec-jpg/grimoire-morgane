import { foodItems, sumFoods } from "../src/utils/foodFacts.js";
import { findFoods } from "./_openFoodFacts.js";

/* ------------------------------------------------------------------ */
/*  POST /api/nutrition-estimate — { ingredients, servings }                */
/*  -> { calories, protein, carbs, fat } PAR PORTION, ou { error }            */
/*  Même table d'aliments que le Nutri-Score (src/utils/foodFacts.ts) ;         */
/*  Open Food Facts seulement pour les ingrédients qu'elle ne connaît pas.       */
/*  Appelée à la demande (bouton d'estimation), jamais à l'affichage.             */
/* ------------------------------------------------------------------ */
interface ApiRequest {
  method?: string;
  body?: { ingredients?: unknown; servings?: unknown } | null;
}
interface ApiResponse {
  status(code: number): { json(body: unknown): void };
}
interface NutritionResult {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

// En dessous de cette part du poids reconnue, mieux vaut ne rien proposer
// qu'un chiffre faux.
const MIN_COVERAGE = 0.6;

async function estimateNutrition(ingredients: unknown, servings: unknown): Promise<NutritionResult | null> {
  const items = foodItems(ingredients);
  const { sum, coverage } = sumFoods(items, await findFoods(items));
  if (coverage < MIN_COVERAGE) return null;
  const portions = Math.max(1, Number(servings) || 1);
  const round1 = (v: number) => Math.round((v / portions) * 10) / 10;
  return { calories: Math.round(sum.energy / portions), protein: round1(sum.protein), carbs: round1(sum.carbs), fat: round1(sum.fat) };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Méthode non autorisée" });
  }

  const { ingredients, servings } = req.body || {};
  if (!Array.isArray(ingredients)) {
    return res.status(400).json({ error: "`ingredients` doit être un tableau" });
  }
  if (ingredients.length > 100) {
    return res.status(400).json({ error: "Trop d'ingrédients" });
  }

  try {
    const result = await estimateNutrition(ingredients, servings);
    if (!result) {
      return res.status(200).json({ error: "Pas assez d'ingrédients reconnus pour estimer la nutrition." });
    }
    return res.status(200).json(result);
  } catch (error) {
    console.error("Erreur d'estimation nutritionnelle :", error);
    return res.status(500).json({ error: "Estimation nutritionnelle impossible pour le moment." });
  }
}
