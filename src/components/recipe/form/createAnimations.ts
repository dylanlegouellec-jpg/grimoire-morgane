import { useSyncExternalStore } from "react";

/* ------------------------------------------------------------------ */
/*  ANIMATION D'ENREGISTREMENT D'UNE RECETTE : « CACHET DE CIRE »        */
/*  Minutages, vol de la feuille vers la carte de la grille et halo doré  */
/*  posé sur cette carte (markRecipeSealed/useSealedPulse). Le dessin du   */
/*  sceau vit dans WaxSeal.tsx, les styles dans createAnimations.css.       */
/*  L'ouverture du formulaire est entièrement en CSS (même fichier).         */
/* ------------------------------------------------------------------ */

// --- Minutages (ms) ----------------------------------------------------
// Sceau : la chute dure SEAL_IMPACT_MS (son + vibration à l'impact), le
// rebond se calme, puis la feuille se referme à SEAL_CLOSE_MS et vole vers
// sa carte en FLIGHT_MS. Total perçu ≈ 1,2 s.
export const SEAL_IMPACT_MS = 360;
export const SEAL_CLOSE_MS = 780;
export const FLIGHT_MS = 440;
export const SEAL_HAPTIC = [18, 40, 34];
// Durée du halo doré sur la carte (createAnimations.css, .card-sealed).
export const SEAL_PULSE_MS = 1300;

/**
 * Vol de la feuille vers la carte de la recette dans la grille : la cible
 * d'`exit` Framer (transform autour du centre de la feuille). null si la
 * carte n'est pas visible à l'écran (autre onglet, filtre qui la masque,
 * hors de la zone visible) ou si une autre modale est ouverte dessous
 * (édition depuis la fiche recette) : sortie normale dans ce cas.
 */
export function cardFlightTarget(sheet: HTMLElement | null, recipeId: string) {
  if (!sheet || typeof document === "undefined") return null;
  if (document.querySelectorAll(".modal-backdrop").length > 1) return null;
  const card = Array.from(document.querySelectorAll<HTMLElement>(".recipe-card[data-recipe-id]"))
    .find((el) => el.dataset.recipeId === recipeId);
  if (!card) return null;
  const c = card.getBoundingClientRect();
  const f = sheet.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const vw = window.innerWidth || document.documentElement.clientWidth;
  if (!c.width || !f.width || c.bottom < 0 || c.top > vh || c.right < 0 || c.left > vw) return null;
  return {
    x: c.left + c.width / 2 - (f.left + f.width / 2),
    y: c.top + c.height / 2 - (f.top + f.height / 2),
    scale: c.width / f.width,
  };
}

// --- Halo doré sur la carte qui vient d'être scellée -----------------
// Un petit magasin global (une seule recette à la fois) plutôt qu'une prop
// descendue d'AppShell -> RecipesView -> RecipeCard : seule la carte
// concernée se re-rend (useSyncExternalStore compare un booléen).
let sealed: { id: string; stamp: number } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Fait briller la carte `id` (après `delayMs`, le temps que la feuille arrive). */
export function markRecipeSealed(id: string, delayMs = 0): void {
  const start = () => {
    const stamp = Date.now();
    sealed = { id, stamp };
    emit();
    setTimeout(() => {
      if (sealed && sealed.stamp === stamp) {
        sealed = null;
        emit();
      }
    }, SEAL_PULSE_MS);
  };
  if (delayMs > 0) setTimeout(start, delayMs);
  else start();
}

/** Vrai pendant le halo doré de la carte `id`. */
export function useSealedPulse(id: string): boolean {
  return useSyncExternalStore(subscribe, () => !!sealed && sealed.id === id, () => false);
}
