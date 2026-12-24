import { useRef, useState } from "react";
import { motion } from "motion/react";
import { CheckSquare, ShoppingBasket, Square } from "lucide-react";
import { FILTERS } from "../../constants";
import { normalize, categoryClass, categoryLabel } from "../../utils/helpers";
import { triggerHaptic } from "../../utils/haptics";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION, SPRING_PILL } from "../../constants/motion";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "../common/Flourish";
import Seal from "../common/Seal";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { useTranslation } from "../../contexts/LanguageContext";
import type { Recipe } from "../../hooks/useRecipes";
import { compareFr } from "../../utils/intlCache";
import HapticTap from "../common/HapticTap";
import CloseButton from "../common/CloseButton";

interface RecipePickerModalProps {
  recipes: Recipe[];
  onGenerate: (ids: string[]) => void;
  onClose: () => void;
}

/* ------------------------------------------------------------------ */
/*  GÉNÉRER LA LISTE DE COURSES À PARTIR DE RECETTES — bottom sheet      */
/*  dédiée (remplace l'ancien bloc "Choisir des recettes" toujours         */
/*  déplié dans ShoppingView.jsx). La fusion intelligente avec la liste    */
/*  existante se fait côté hook — voir generateShoppingList dans           */
/*  hooks/useShoppingLists.js.                                             */
/* ------------------------------------------------------------------ */
export default function RecipePickerModal({ recipes, onGenerate, onClose }: RecipePickerModalProps) {
  const { t, dict, language } = useTranslation();
  useBodyScrollLock(true);
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  // scrollRef pointe sur .recipe-picker-body (le corps défilant), PAS sur
  // la modale elle-même : celle-ci ne défile jamais (mise en page flex,
  // voir shopping.css), c'est son corps interne qui déborde. Avec
  // modalRef ici, atScrollTop() aurait toujours renvoyé "vrai" (la modale
  // n'a jamais de scrollTop propre), transformant tout tirage vers le bas
  // dans la liste — même en plein milieu d'un défilement normal — en
  // fermeture involontaire.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const sheet = useDismissibleSheet(onClose, { scrollRef: bodyRef });
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState("tout");

  const toggleRecipe = (id: string) => {
    triggerHaptic(10);
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const selectAll = () => { triggerHaptic(15); setSelected(recipes.map((r) => r.id)); };
  const selectNone = () => { triggerHaptic(10); setSelected([]); };

  const filtered = [...recipes]
    .filter((r) => filter === "tout" || normalize(r.category) === filter)
    .sort((a, b) => compareFr(a.title, b.title));

  const handleGenerate = () => {
    if (!selected.length) return;
    onGenerate(selected);
    onClose();
  };

  return (
    <motion.div className="modal-backdrop" onClick={onClose} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page recipe-picker-modal modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        {/* En-tête fixe / corps scrollable (voir .recipe-picker-modal dans
            styles/index.css) — le corps est la SEULE zone qui défile ; le
            bouton "Générer la liste" est son dernier enfant, en sticky
            flottant (voir plus bas), pas un pied de page séparé. */}
        <div className="recipe-picker-header">
          <CloseButton onClick={onClose} aria-label={t("common.close")} />
          <h2 className="dropcap-title">{t("shopping.generateFromRecipes")}</h2>
          <Flourish />

          <div className="filter-bar recipe-picker-filters">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  className={`filter-pill ${active ? "active" : ""}`}
                  onClick={() => { triggerHaptic(10); setFilter(f.key); }}
                >
                  {/* Pastille dorée glissante — Framer Motion (layoutId
                      "recipe-picker-filter-pill", propre à CETTE modale : un
                      autre layoutId que celui des filtres Recettes
                      d'AppShell.jsx, chacun avec son propre état "filter"
                      local, jamais les deux montés à la fois de toute façon
                      mais autant éviter tout risque de collision). */}
                  {active && (
                    <motion.span
                      layoutId="recipe-picker-filter-pill"
                      className="filter-indicator"
                      transition={SPRING_PILL}
                    />
                  )}
                  {t(`filters.${f.key}`)}
                  <HapticTap />
                </button>
              );
            })}
          </div>

          <div className="shopping-actions">
            <button type="button" className="link-btn" onClick={selectAll}><CheckSquare size={14} /> {t("ui.shopping.checkAll")}</button>
            <button type="button" className="link-btn" onClick={selectNone}><Square size={14} /> {t("ui.shopping.uncheckAll")}</button>
          </div>
        </div>

        <div className="recipe-picker-body" ref={bodyRef}>
          {filtered.length === 0 ? (
            <p className="hint">{t("ui.shopping.noRecipeInCategory")}</p>
          ) : (
            <div className="recipe-select-list">
              {filtered.map((r) => (
                <label className="recipe-select-row card" key={r.id}>
                  <input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggleRecipe(r.id)} />
                  <span>{translateRecipeText(r.title, language)}</span>
                  <span className={`chip ${categoryClass(r)}`}>{(dict.labels as Record<string, string>)[categoryLabel(r)] || categoryLabel(r)}</span>
                </label>
              ))}
            </div>
          )}

          {/* Bouton flottant, pas de bandeau : rendu à l'INTÉRIEUR du corps
              défilant (pas comme pied de page séparé) et "position: sticky"
              (voir .recipe-picker-floating-footer dans styles/index.css) pour
              rester ancré en bas de la zone visible pendant le défilement,
              sans fond ni bordure propres — seul le sceau lui-même est
              visible et cliquable (pointer-events "none" sur le conteneur,
              "auto" sur le bouton) pour ne jamais bloquer le défilement ni
              masquer les dernières recettes derrière un bandeau opaque.
              Complètement absent du DOM tant qu'aucune recette n'est cochée. */}
          {selected.length > 0 && (
            <div className="recipe-picker-floating-footer">
              <Seal tone="gold" onClick={handleGenerate}>
                <ShoppingBasket size={16} /> {t("ui.shopping.generateList", { count: selected.length, plural: selected.length > 1 ? "s" : "" })}
              </Seal>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
