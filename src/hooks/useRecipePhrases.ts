import { useEffect, useState } from "react";
import { loadRecipePhrases } from "../utils/recipePhrases";

// En anglais seulement : charge les vraies traductions des recettes du foyer.
// Le nombre renvoyé change quand elles arrivent, pour redessiner les textes.
export default function useRecipePhrases(language: string, householdId: string | null): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (language !== "en" || !householdId) return;
    let active = true;
    loadRecipePhrases(householdId, () => setVersion((v) => v + 1), () => active).catch(() => {});
    return () => { active = false; };
  }, [language, householdId]);
  return version;
}
