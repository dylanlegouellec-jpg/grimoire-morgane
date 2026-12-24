import { getSupabaseClient } from "./supabaseClient";
import { setRecipePhrases, type RecipePhrases } from "./recipeTranslation";

// Vraies traductions anglaises des recettes du foyer (table
// recipe_translations), gardées sur l'appareil pour l'usage hors ligne.
const cacheKey = (householdId: string) => `grimoire_phrases_en_${householdId}`;

function readCache(householdId: string): RecipePhrases {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(householdId)) || "{}") as RecipePhrases;
  } catch {
    return {};
  }
}

// Appelle `onChange` dès que des traductions sont prêtes (copie locale d'abord,
// puis version à jour). Un échec réseau laisse la copie locale en place.
export async function loadRecipePhrases(householdId: string, onChange: () => void, isCurrent: () => boolean): Promise<void> {
  const cached = readCache(householdId);
  setRecipePhrases(cached);
  onChange();
  const client = getSupabaseClient();
  if (!client) return;
  const { data, error } = await client.from("recipe_translations").select("phrases").eq("household_id", householdId).maybeSingle();
  if (error || !isCurrent()) return;
  const phrases = ((data as { phrases?: RecipePhrases } | null)?.phrases) || {};
  if (JSON.stringify(phrases) === JSON.stringify(cached)) return;
  setRecipePhrases(phrases);
  onChange();
  try {
    localStorage.setItem(cacheKey(householdId), JSON.stringify(phrases));
  } catch { /* stockage plein : rechargé à la prochaine ouverture */ }
}
