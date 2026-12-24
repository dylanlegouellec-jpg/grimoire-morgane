import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { useTranslation } from "../../contexts/LanguageContext";
import type { Recipe } from "../../hooks/useRecipes";
import type { SaveRecipeFn } from "../../utils/nutritionBatch";
import { triggerHaptic } from "../../utils/helpers";
import { thumbUrlFor } from "../../utils/thumbnails";
import { erasePhotos, fetchUnusedPhotos, type UnusedPhoto } from "../../utils/unusedPhotos";
import HapticTap from "./HapticTap";

interface UnusedPhotosProps {
  recipes: Recipe[];
  onSaveRecipe: SaveRecipeFn<Recipe>;
  showToast?: (msg: string) => void;
}

/* ------------------------------------------------------------------ */
/*  CORBEILLE — partie « Photos inutilisées ». Toucher une photo ouvre   */
/*  ses deux actions : la remettre sur une recette, ou l'effacer. Rien   */
/*  n'est jamais effacé tout seul.                                        */
/* ------------------------------------------------------------------ */
export default function UnusedPhotos({ recipes, onSaveRecipe, showToast }: UnusedPhotosProps) {
  const { t, language } = useTranslation();
  const [photos, setPhotos] = useState<UnusedPhoto[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"one" | "all" | null>(null);
  const [busy, setBusy] = useState(false);

  // Section accessoire : en cas de panne elle reste simplement masquée, le
  // reste de la corbeille affiche déjà le message d'erreur.
  const load = useCallback(async () => {
    try {
      return await fetchUnusedPhotos();
    } catch (err) {
      console.warn("[corbeille] photos inutilisées indisponibles :", err);
      return null;
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    void load().then((list) => { if (!cancelled && list) setPhotos(list); });
    return () => { cancelled = true; };
  }, [load]);

  if (!photos.length) return null;
  const current = photos.find((p) => p.path === selected);
  const dateOf = (p: UnusedPhoto) => new Date(p.createdAt).toLocaleDateString(language, { day: "numeric", month: "long" });

  const select = (path: string) => {
    triggerHaptic(10);
    setConfirming(null);
    setSelected((prev) => (prev === path ? null : path));
  };

  const putBack = async (recipeId: string) => {
    const recipe = recipes.find((r) => r.id === recipeId);
    if (!recipe || !current) return;
    triggerHaptic(20);
    setBusy(true);
    await onSaveRecipe({ ...recipe, imageUrl: current.url });
    // L'ancienne photo de la recette arrive à son tour dans la corbeille.
    const list = await load();
    setPhotos((prev) => (list || prev).filter((p) => p.path !== current.path));
    setSelected(null);
    setBusy(false);
    showToast?.(t("trash.photoPutBack", { title: translateRecipeText(recipe.title, language) }));
  };

  // Deux appuis, comme pour les recettes.
  const erase = async (kind: "one" | "all") => {
    triggerHaptic(30);
    if (confirming !== kind) { setConfirming(kind); return; }
    const paths = kind === "all" ? photos.map((p) => p.path) : [selected as string];
    setBusy(true);
    try {
      await erasePhotos(paths);
      setPhotos((prev) => prev.filter((p) => !paths.includes(p.path)));
      setSelected(null);
      showToast?.(t("trash.photosErased"));
    } catch (err) {
      console.error(err);
      showToast?.(t("trash.photosEraseFailed"));
    }
    setConfirming(null);
    setBusy(false);
  };

  return (
    <section className="trash-photos">
      <h3>{t("trash.photosTitle", { count: photos.length })}</h3>
      <p className="hint" style={{ fontStyle: "normal" }}>{t("trash.photosHint")}</p>
      <ul className="trash-photo-grid">
        {photos.map((p) => (
          <li key={p.path}>
            <button type="button" aria-pressed={p.path === selected} aria-label={t("trash.photoLabel", { date: dateOf(p) })} disabled={busy} onClick={() => select(p.path)}>
              <img
                src={thumbUrlFor(p.url) || p.url}
                alt=""
                loading="lazy"
                decoding="async"
                crossOrigin="anonymous"
                // Les plus anciennes photos n'ont pas de miniature.
                onError={(e) => { if (e.currentTarget.src !== p.url) e.currentTarget.src = p.url; }}
              />
              <HapticTap />
            </button>
          </li>
        ))}
      </ul>
      {current && (
        <div className="trash-photo-actions">
          <img src={current.url} alt="" crossOrigin="anonymous" />
          <label>
            {t("trash.photoPutBackLabel")}
            <select value="" disabled={busy} onChange={(e) => void putBack(e.target.value)}>
              <option value="" disabled>{t("trash.photoChooseRecipe")}</option>
              {[...recipes].sort((a, b) => a.title.localeCompare(b.title, language)).map((r) => <option key={r.id} value={r.id}>{translateRecipeText(r.title, language)}</option>)}
            </select>
          </label>
          <button type="button" className={`trash-erase${confirming === "one" ? " is-confirming" : ""}`} disabled={busy} onClick={() => void erase("one")}>
            {t(confirming === "one" ? "trash.deleteForeverConfirm" : "trash.photoErase")}
            <HapticTap />
          </button>
        </div>
      )}
      <button type="button" className={`trash-erase trash-erase-all${confirming === "all" ? " is-confirming" : ""}`} disabled={busy} onClick={() => void erase("all")}>
        <Trash2 size={15} /> {t(confirming === "all" ? "trash.photosEraseAllConfirm" : "trash.photosEraseAll", { count: photos.length })}
        <HapticTap />
      </button>
    </section>
  );
}
