import { useEffect, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { useTranslation } from "../../contexts/LanguageContext";
import type { Recipe } from "../../hooks/useRecipes";
import type { SaveRecipeFn } from "../../utils/nutritionBatch";
import { deleteRow, fetchTable, mapRowToRecipe } from "../../utils/supabase";
import { triggerHaptic } from "../../utils/helpers";
import Flourish from "./Flourish";
import HapticTap from "./HapticTap";
import UnusedPhotos from "./UnusedPhotos";

interface TrashModalProps {
  householdId: string | null;
  recipes: Recipe[];
  onSaveRecipe: SaveRecipeFn<Recipe>;
  onRestoreRecipe: (recipe: Recipe) => Promise<boolean>;
  showToast?: (msg: string) => void;
}

interface TrashEntry {
  id: string;
  recipe: Record<string, unknown>;
  deleted_at: string;
}

/* ------------------------------------------------------------------ */
/*  SOUS-VUE « CORBEILLE » — contenu seul, comme les autres sous-vues    */
/*  des Réglages. La table deleted_recipes est remplie par la base elle-  */
/*  même à chaque suppression (voir supabase/migrations).                 */
/* ------------------------------------------------------------------ */
export default function TrashModal({ householdId, recipes, onSaveRecipe, onRestoreRecipe, showToast }: TrashModalProps) {
  const { t, language } = useTranslation();
  const [entries, setEntries] = useState<TrashEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!householdId) return undefined;
    let cancelled = false;
    fetchTable("deleted_recipes", `select=id,recipe,deleted_at&household_id=eq.${encodeURIComponent(householdId)}&order=deleted_at.desc`)
      .then((rows: TrashEntry[] | null) => { if (!cancelled) setEntries(rows || []); })
      .catch((err: unknown) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => { cancelled = true; };
  }, [householdId, attempt]);

  const drop = (id: string) => setEntries((prev) => (prev ? prev.filter((e) => e.id !== id) : prev));

  const restore = async (entry: TrashEntry) => {
    triggerHaptic(20);
    setBusyId(entry.id);
    if (await onRestoreRecipe(mapRowToRecipe(entry.recipe) as Recipe)) {
      drop(entry.id);
      showToast?.(t("trash.restored"));
    }
    setBusyId(null);
  };

  // Deux appuis : le premier transforme le bouton en confirmation.
  const erase = async (entry: TrashEntry) => {
    triggerHaptic(30);
    if (confirmId !== entry.id) { setConfirmId(entry.id); return; }
    setBusyId(entry.id);
    try {
      await deleteRow("deleted_recipes", entry.id);
      drop(entry.id);
    } catch (err) {
      console.error(err);
      showToast?.(t("trash.deleteFailed"));
    }
    setConfirmId(null);
    setBusyId(null);
  };

  return (
    <>
      <h2 className="dropcap-title" style={{ marginTop: 34 }}>{t("trash.title")}</h2>
      <Flourish />
      <p className="hint" style={{ fontStyle: "normal" }}>{t("trash.hint")}</p>

      <div aria-live="polite">
        {failed && (
          <p className="hint">
            {t("trash.loadFailed")}{" "}
            <button type="button" className="link-btn" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>
              {t("trash.retry")}
              <HapticTap />
            </button>
          </p>
        )}
        {!failed && !entries && <p className="hint">{t("trash.loading")}</p>}
        {!failed && entries && entries.length === 0 && <p className="hint">{t("trash.empty")}</p>}
      </div>

      {!failed && entries && entries.length > 0 && (
        <ul className="trash-list">
          {entries.map((entry) => {
            const title = translateRecipeText(String(entry.recipe.title || ""), language);
            const image = entry.recipe.image_url as string | null;
            return (
              <li key={entry.id} className="trash-item">
                {image ? <img src={image} alt="" loading="lazy" decoding="async" crossOrigin="anonymous" /> : <span className="trash-no-image"><Trash2 size={20} /></span>}
                <div className="trash-text">
                  <strong>{title}</strong>
                  <span>{t("trash.deletedOn", { date: new Date(entry.deleted_at).toLocaleDateString(language, { day: "numeric", month: "long" }) })}</span>
                </div>
                <div className="trash-actions">
                  <button type="button" className="seal seal-gold" disabled={busyId !== null} aria-label={t("trash.restoreLabel", { title })} onClick={() => void restore(entry)}>
                    <RotateCcw size={15} /> {t("trash.restore")}
                    <HapticTap />
                  </button>
                  <button
                    type="button"
                    className={`trash-erase${confirmId === entry.id ? " is-confirming" : ""}`}
                    disabled={busyId !== null}
                    aria-label={confirmId === entry.id ? undefined : t("trash.deleteForeverLabel", { title })}
                    onClick={() => void erase(entry)}
                  >
                    {t(confirmId === entry.id ? "trash.deleteForeverConfirm" : "trash.deleteForever")}
                    <HapticTap />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {householdId && <UnusedPhotos recipes={recipes} onSaveRecipe={onSaveRecipe} showToast={showToast} />}
    </>
  );
}
