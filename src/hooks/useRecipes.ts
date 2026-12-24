import { useCallback, useRef, useState } from "react";
import { SUPABASE_READY } from "../constants";
import { titleKey } from "../utils/driveTitles";
import { nextId } from "../utils/helpers";
import { normalizeIngredientList } from "../utils/ingredients";
import { normalizeServingsUnit } from "../utils/servingsUnit";
import { resolveIllustrationKey } from "../components/art";
import { insertRow, updateRow, deleteRow, callRpc, mapRecipeToRow } from "../utils/supabase";
import { translateCurrent } from "../utils/i18n";
import type { NormalizedIngredient } from "../utils/ingredients";
import type { StepEntry } from "../utils/helpers";
import type { ChangeEvent } from "react";

// Recette telle que manipulée par ce hook — pas encore un type Recipe
// partagé plus largement dans le code (même choix que ProfileRow,
// utils/profile.ts, ou RecipeRow, utils/supabase.ts).
export interface Recipe {
  id: string;
  title: string;
  category: string;
  time: number;
  servings: number;
  /** Unité des portions (« cookies », « parts »...) ; null/absent = personnes. Voir utils/servingsUnit.ts. */
  servingsUnit?: string | null;
  carbs: number | null;
  calories: number | null;
  protein: number | null;
  fat: number | null;
  notes: string | null;
  illustrationKey: string | null;
  favorite: boolean;
  ingredients: NormalizedIngredient[];
  steps: StepEntry[];
  imageUrl?: string | null;
  imageSource?: string | null;
  nutriscoreGrade?: string | null;
}

// Recette telle qu'extraite par un import (fiche texte, lien, fichier) —
// volontairement permissif : selon la source (parseRecipeTemplate,
// extraction IA...), certains champs peuvent être absents, mal typés ou
// non encore validés — d'où les conversions défensives (Number(...) || ...)
// déjà en place ci-dessous, préservées telles quelles.
interface ImportedRecipeInput {
  category?: string;
  title?: string;
  time?: unknown;
  servings?: unknown;
  servingsUnit?: unknown;
  carbs?: unknown;
  calories?: unknown;
  protein?: unknown;
  fat?: unknown;
  notes?: string | null;
  illustrationKey?: string;
  ingredients?: unknown[];
  steps?: unknown[];
}

interface UseRecipesParams {
  householdId?: string | null;
  initialRecipes?: Recipe[];
  showToast: (msg: string) => void;
}

/* ------------------------------------------------------------------ */
/*  RECETTES — état + actions CRUD                                     */
/*  Écriture optimiste sur l'état local, puis synchronisation Supabase  */
/*  (déjà résiliente : timeout + repli file hors-ligne, voir            */
/*  utils/supabase.js). En cas d'échec définitif (erreur serveur, pas    */
/*  seulement réseau), l'état local est annulé et l'utilisateur prévenu. */
/* ------------------------------------------------------------------ */
export default function useRecipes({ householdId, initialRecipes = [], showToast }: UseRecipesParams) {
  const [recipes, setRecipes] = useState<Recipe[]>(initialRecipes);

  // Miroir synchrone de `recipes`, lu par les actions ci-dessous : permet
  // de garder des callbacks à référence stable (deps réduites) sans lire
  // un état React potentiellement périmé dans une closure.
  const recipesRef = useRef(recipes);
  recipesRef.current = recipes;

  // Suppressions en cours d'envoi, attendues par restoreRecipe.
  const pendingDeletes = useRef(new Map<string, Promise<void>>());

  const saveRecipe = useCallback(async (recipe: Recipe) => {
    const exists = recipesRef.current.some((r) => r.id === recipe.id);
    setRecipes((prev) => (exists ? prev.map((r) => (r.id === recipe.id ? recipe : r)) : [recipe, ...prev]));
    if (!SUPABASE_READY) return;
    try {
      const row = mapRecipeToRow(recipe as unknown as Record<string, unknown>, householdId);
      if (exists) {
        await updateRow("recipes", recipe.id, row);
      } else {
        await insertRow("recipes", row);
      }
    } catch (err) {
      console.error(err);
      showToast(translateCurrent("messages.recipes.saveFailed"));
    }
  }, [householdId, showToast]);

  // Remplace seulement l'image, si elle n'a pas changé entre-temps
  // (voir useRescueAiImages.ts). Sans message : tâche de fond.
  const replaceRecipeImage = useCallback(async (id: string, oldUrl: string, newUrl: string) => {
    if (SUPABASE_READY) await updateRow("recipes", id, { image_url: newUrl });
    setRecipes((prev) => prev.map((r) => (r.id === id && r.imageUrl === oldUrl ? { ...r, imageUrl: newUrl } : r)));
  }, []);

  const importRecipe = useCallback((parsed: ImportedRecipeInput, successMessage: string) => {
    const category = parsed.category === "Sucré" ? "Sucré" : "Salé";
    const title = parsed.title || "";
    saveRecipe({
      id: nextId(),
      title,
      category,
      time: Number(parsed.time) || 30,
      servings: Number(parsed.servings) || 4,
      servingsUnit: normalizeServingsUnit(parsed.servingsUnit),
      carbs: parsed.carbs != null && !Number.isNaN(Number(parsed.carbs)) ? Number(parsed.carbs) : null,
      calories: parsed.calories != null && !Number.isNaN(Number(parsed.calories)) ? Number(parsed.calories) : null,
      protein: parsed.protein != null && !Number.isNaN(Number(parsed.protein)) ? Number(parsed.protein) : null,
      fat: parsed.fat != null && !Number.isNaN(Number(parsed.fat)) ? Number(parsed.fat) : null,
      notes: parsed.notes || null,
      illustrationKey: resolveIllustrationKey({ title, category, illustrationKey: parsed.illustrationKey }),
      favorite: false,
      ingredients: Array.isArray(parsed.ingredients) && parsed.ingredients.length
        ? normalizeIngredientList(
            parsed.ingredients.map((raw) => {
              const i = raw as Record<string, unknown> | null;
              return i && i.isSection
                ? { isSection: true, title: String(i.title || "").trim() }
                : { qty: Number(i && i.qty) || 0, unit: (i && i.unit) || "", name: String((i && i.name) || "").trim() };
            })
          )
        : [{ qty: 1, unit: "", name: "Ingrédient à préciser" }],
      steps: Array.isArray(parsed.steps) && parsed.steps.length
        ? (parsed.steps
            .map((raw) => {
              const s = raw as Record<string, unknown> | null;
              return s && typeof s === "object" && s.isSection
                ? { isSection: true as const, title: String(s.title || "").trim() }
                : String(s).trim();
            })
            .filter((s) => (typeof s === "object" ? true : s)) as StepEntry[])
        : ["Étape à préciser"],
    });
    showToast(successMessage);
  }, [saveRecipe, showToast]);

  const deleteRecipe = useCallback(async (id: string) => {
    const previous = recipesRef.current;
    setRecipes((prev) => prev.filter((r) => r.id !== id));
    if (!SUPABASE_READY) return;
    // La base copie elle-même la recette dans la corbeille (déclencheur
    // recipe_to_trash, voir supabase/migrations).
    const request = deleteRow("recipes", id);
    pendingDeletes.current.set(id, request);
    try {
      await request;
    } catch (err) {
      console.error(err);
      setRecipes(previous);
      showToast(translateCurrent("messages.recipes.deleteFailed"));
    }
  }, [showToast]);

  // Remet une recette supprimée (« Annuler » ou corbeille). Renvoie false si
  // la base a refusé.
  const restoreRecipe = useCallback(async (recipe: Recipe, index = 0): Promise<boolean> => {
    setRecipes((prev) => (prev.some((r) => r.id === recipe.id) ? prev : [...prev.slice(0, index), recipe, ...prev.slice(index)]));
    if (!SUPABASE_READY) return true;
    try {
      // « Annuler » tapé avant la fin de la suppression : on la laisse finir,
      // sinon elle effacerait la recette juste après son retour.
      await pendingDeletes.current.get(recipe.id)?.catch(() => {});
      await callRpc("restore_recipe", { p_id: recipe.id });
      return true;
    } catch (err) {
      console.error(err);
      setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
      showToast(translateCurrent("trash.restoreFailed"));
      return false;
    }
  }, [showToast]);

  const toggleFavorite = useCallback(async (id: string) => {
    const target = recipesRef.current.find((r) => r.id === id);
    if (!target) return;
    const nextFav = !target.favorite;
    setRecipes((prev) => prev.map((r) => (r.id === id ? { ...r, favorite: nextFav } : r)));
    if (!SUPABASE_READY) return;
    try {
      await updateRow("recipes", id, { is_favorite: nextFav });
    } catch (err) {
      console.error(err);
      setRecipes((prev) => prev.map((r) => (r.id === id ? { ...r, favorite: !nextFav } : r)));
      showToast(translateCurrent("messages.recipes.favoriteFailed"));
    }
  }, [showToast]);

  const exportGrimoire = useCallback(() => {
    try {
      const blob = new Blob([JSON.stringify(recipesRef.current, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "grimoire-de-morgane.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(translateCurrent("messages.recipes.exported"));
    } catch {
      showToast(translateCurrent("messages.recipes.exportFailed"));
    }
  }, [showToast]);

  const handleImportFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        // Contenu d'un fichier de grimoire exporté par un tiers — jamais
        // revalidé côté serveur, forme non fiable par nature (voir
        // decodeRecipeCode, utils/helpers.ts, pour le même principe côté
        // lien de partage). `unknown` + narrowage minimal plutôt qu'un
        // type Recipe complet, imposé par ce même flou.
        const data: unknown = JSON.parse(reader.result as string);
        const dataRecord = data as Record<string, unknown>;
        const list: Record<string, unknown>[] = Array.isArray(data)
          ? (data as Record<string, unknown>[])
          : Array.isArray(dataRecord.recipes)
            ? (dataRecord.recipes as Record<string, unknown>[])
            : [dataRecord];
        const valid = list.filter((r) => r && r.title);
        // Déjà dans le grimoire (même titre) : on garde celle du grimoire.
        const keyOf = (title: unknown) => titleKey(String(title)) || String(title);
        const existing = new Set(recipesRef.current.map((r) => keyOf(r.title)));
        const imported = valid
          .filter((r) => !existing.has(keyOf(r.title)))
          .map((r) => ({ ...r, id: nextId(), favorite: false, ingredients: normalizeIngredientList(r.ingredients) })) as unknown as Recipe[];
        setRecipes((prev) => [...imported, ...prev]);
        if (SUPABASE_READY) {
          for (const r of imported) {
            try { await insertRow("recipes", mapRecipeToRow(r as unknown as Record<string, unknown>, householdId)); } catch { /* on continue les autres */ }
          }
        }
        const skipped = valid.length - imported.length;
        showToast(translateCurrent(skipped ? "messages.recipes.importedSkipped" : "messages.recipes.imported", { count: imported.length, skipped }));
      } catch {
        showToast(translateCurrent("messages.recipes.importUnreadable"));
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }, [householdId, showToast]);

  return {
    recipes,
    setRecipes,
    saveRecipe,
    replaceRecipeImage,
    importRecipe,
    deleteRecipe,
    restoreRecipe,
    toggleFavorite,
    exportGrimoire,
    handleImportFile,
  };
}
