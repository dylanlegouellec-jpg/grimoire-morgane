import { useEffect, useRef } from "react";
import { downloadPollinationsImage, isPollinationsUrl } from "../utils/pollinations";
import { uploadRecipeImage } from "../utils/imageUpload";
import type { Recipe } from "./useRecipes";

/* ------------------------------------------------------------------ */
/*  Anciennes illustrations IA : la recette ne gardait qu'un lien vers   */
/*  Pollinations, qui affiche une bannière « limite atteinte » quand trop  */
/*  d'images sont demandées. En tâche de fond, une par une, on range la     */
/*  vraie image dans notre stockage et on remplace le lien. Un échec est     */
/*  sans gravité : nouvel essai à la prochaine ouverture de l'app.            */
/* ------------------------------------------------------------------ */
const START_DELAY_MS = 8000; // laisse l'app démarrer tranquillement

interface RescueParams {
  enabled: boolean;
  householdId: string | null;
  recipes: Recipe[];
  replaceRecipeImage: (id: string, oldUrl: string, newUrl: string) => Promise<void>;
}

export default function useRescueAiImages({ enabled, householdId, recipes, replaceRecipeImage }: RescueParams): void {
  const recipesRef = useRef(recipes);
  recipesRef.current = recipes;
  const hasWork = enabled && !!householdId && recipes.some((r) => isPollinationsUrl(r.imageUrl));

  useEffect(() => {
    if (!hasWork) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      for (const { id, imageUrl } of recipesRef.current.filter((r) => isPollinationsUrl(r.imageUrl))) {
        if (signal.aborted || !navigator.onLine) return;
        try {
          const blob = await downloadPollinationsImage(imageUrl!, { signal });
          // Supprimée ou changée pendant l'attente : rien à ranger.
          if (signal.aborted || !recipesRef.current.some((r) => r.id === id && r.imageUrl === imageUrl)) continue;
          await replaceRecipeImage(id, imageUrl!, await uploadRecipeImage(blob, householdId));
        } catch (err) {
          if (!signal.aborted) console.warn("[illustration IA] sauvegarde reportée :", err);
        }
      }
    }, START_DELAY_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [hasWork, householdId, replaceRecipeImage]);
}
