import { useEffect, useState } from "react";
import { BookPlus, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import { useTranslation } from "../../contexts/LanguageContext";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import { checkDrive, markDriveSeen, type DriveCheck } from "../../utils/driveImport";
import type { ParsedRecipe } from "../../utils/templateParser";
import CloseButton from "./CloseButton";
import Flourish from "./Flourish";
import HapticTap from "./HapticTap";
import Seal from "./Seal";

interface DriveImportModalProps {
  householdId: string;
  /** Résultat de la vérification faite à l'ouverture de l'app, s'il y en a un. */
  initial: DriveCheck | null;
  onImport: (recipes: ParsedRecipe[]) => void;
  onClose: () => void;
}

/* ------------------------------------------------------------------ */
/*  NOUVELLES RECETTES DU DOSSIER DRIVE : relire, cocher, ajouter.       */
/*  Celles qu'on laisse décochées ne sont ignorées que si on le demande.   */
/* ------------------------------------------------------------------ */
export default function DriveImportModal({ householdId, initial, onImport, onClose }: DriveImportModalProps) {
  const { t } = useTranslation();
  useBodyScrollLock(true);
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });
  const [check, setCheck] = useState(initial);
  const [request, setRequest] = useState(initial ? 0 : 1);
  const [all, setAll] = useState(false);
  const [error, setError] = useState("");
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!request) return undefined;
    let cancelled = false;
    checkDrive(householdId, all)
      .then((result) => { if (!cancelled) setCheck(result); })
      .catch((err: Error & { code?: string }) => {
        console.warn("[Drive]", err);
        if (!cancelled) setError(err.code === "not_configured" ? "driveImport.notConfigured" : "driveImport.failed");
      });
    return () => { cancelled = true; };
  }, [request, all, householdId]);

  const reload = (withIgnored: boolean) => {
    setCheck(null);
    setError("");
    setUnchecked(new Set());
    setAll(withIgnored);
    setRequest((n) => n + 1);
  };
  const toggle = (id: string) => setUnchecked((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const recipes = check?.recipes ?? [];
  const chosen = recipes.filter((r) => !unchecked.has(r.fileId));
  // Sans attendre : au pire (coupure), le titre les fera reconnaître.
  const remember = (ids: string[]) => { markDriveSeen(householdId, ids).catch((err) => console.warn("[Drive]", err)); };

  const add = () => {
    onImport(chosen.map((r) => r.recipe));
    remember(chosen.map((r) => r.fileId));
    onClose();
  };
  const ignore = () => {
    remember(chosen.map((r) => r.fileId));
    const left = recipes.filter((r) => unchecked.has(r.fileId));
    if (!left.length) onClose();
    else setCheck({ ...check!, recipes: left });
  };

  return (
    <motion.div className="modal-backdrop" onClick={onClose} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page form-clean modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("driveImport.title")}
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <CloseButton onClick={onClose} aria-label={t("common.close")} />
        <h2 className="dropcap-title">{t("driveImport.title")}</h2>
        <Flourish />
        <div aria-live="polite">
          {error && <p className="import-error">{t(error)}</p>}
          {!error && !check && <p className="hint">{t("driveImport.loading")}</p>}
          {check && !recipes.length && <p className="hint">{t("driveImport.nothing", { count: check.known })}</p>}
          {recipes.length > 0 && <p className="hint">{t("driveImport.hint")}</p>}
        </div>

        {recipes.length > 0 && (
          <ul className="drive-list">
            {recipes.map(({ fileId, recipe, missingServings, missingTime }) => (
              <li key={fileId} className="drive-item">
                <label>
                  <input type="checkbox" checked={!unchecked.has(fileId)} onChange={() => toggle(fileId)} />
                  <span>
                    <strong>{recipe.title}</strong>
                    <small>{t(recipe.category === "Sucré" ? "filters.sucre" : "filters.sale")} · {t("driveImport.counts", {
                      ingredients: recipe.ingredients.filter((i) => !("isSection" in i)).length,
                      steps: recipe.steps.filter((s) => typeof s === "string").length,
                    })}</small>
                  </span>
                </label>
                {missingServings && <p className="drive-missing">{t("driveImport.missingServings", { count: recipe.servings })}</p>}
                {missingTime && <p className="drive-missing">{t("driveImport.missingTime", { count: recipe.time })}</p>}
                <details>
                  <summary>{t("driveImport.preview")}</summary>
                  <ul>
                    {recipe.ingredients.map((i, n) => (
                      <li key={n}>{"isSection" in i ? <strong>{i.title}</strong> : [i.qty || "", i.unit, i.name].filter(Boolean).join(" ")}</li>
                    ))}
                  </ul>
                  <ol>
                    {recipe.steps.map((s, n) => <li key={n}>{typeof s === "string" ? s : <strong>{s.title}</strong>}</li>)}
                  </ol>
                </details>
              </li>
            ))}
          </ul>
        )}
        {check && check.unreadable.length > 0 && (
          <p className="hint">{t("driveImport.unreadable", { names: check.unreadable.join(", ") })}</p>
        )}

        {recipes.length > 0 && (
          <div className="drive-actions">
            <Seal tone="gold" onClick={add} disabled={!chosen.length}>
              <BookPlus size={16} /> {t("driveImport.add", { count: chosen.length })}
            </Seal>
            <button type="button" className="link-btn" onClick={ignore} disabled={!chosen.length}>
              {t("driveImport.ignore")}
              <HapticTap />
            </button>
          </div>
        )}
        {(error || (check && !recipes.length)) && (
          <Seal tone="gold" onClick={() => reload(!error)}>
            <RotateCcw size={16} /> {t(error ? "driveImport.retry" : "driveImport.showIgnored")}
          </Seal>
        )}
      </motion.div>
    </motion.div>
  );
}
