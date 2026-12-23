/* ------------------------------------------------------------------ */
/*  GÉNÉRATION D'ILLUSTRATION PAR IA                                   */
/*                                                                      */
/*  L'app appelle api/generate-illustration.ts, qui compose la         */
/*  description du plat et renvoie { imageUrl } : une adresse du       */
/*  service gratuit Pollinations (aucune clé d'API). L'attente et les  */
/*  nouveaux essais sont gérés par utils/pollinations.ts.              */
/* ------------------------------------------------------------------ */

const AI_ENDPOINT = import.meta.env.VITE_AI_ILLUSTRATION_ENDPOINT || "/api/generate-illustration";

// Seuls ces champs de la recette sont lus ici — pas d'import d'un
// type Recipe complet (encore inexistant ailleurs dans le code) pour ne
// pas figer prématurément une forme qui n'a pas encore été modélisée.
interface IllustratedRecipe {
  title: string;
  category: string;
  ingredients?: readonly object[]; // ingrédients et titres de section mêlés
}

export async function generateAIIllustration(recipe: IllustratedRecipe): Promise<string> {
  const res = await fetch(AI_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: recipe.title,
      category: recipe.category,
      // Aide le serveur à décrire un plat dont le titre ne dit pas grand-chose.
      ingredients: (recipe.ingredients || []).map((i) => (i as { name?: string }).name).filter(Boolean),
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Génération IA impossible (${res.status}) ${text}`);
  }
  const data = await res.json();
  if (!data || !data.imageUrl) throw new Error("Réponse IA invalide (imageUrl manquant)");
  return data.imageUrl; // URL distante ou data: URI base64, les deux fonctionnent avec DishArt
}
