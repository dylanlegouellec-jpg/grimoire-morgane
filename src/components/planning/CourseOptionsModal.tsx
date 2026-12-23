import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { ArrowUpDown, Plus, RefreshCw, Trash2 } from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { useTranslation } from "../../contexts/LanguageContext";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "../common/Flourish";
import HapticTap from "../common/HapticTap";
import CloseButton from "../common/CloseButton";

interface CourseOptionsModalProps {
  label: string;
  reorderMode: boolean;
  onToggleReorder: () => void;
  onClose: () => void;
  onAdd: () => void;
  onMoveToMeal: () => void;
  onDeleteAll: () => void;
}

/* ------------------------------------------------------------------ */
/*  MENU D'ACTIONS SUR UN EN-TÊTE DE SOUS-CATÉGORIE ("Entrées", "Plats"…, */
/*  déclenché par l'appui long — voir PlanningCourseGroup.jsx) : même       */
/*  gabarit que MealOptionsModal.jsx/RecipeOptionsModal.jsx (portail vers   */
/*  <body>, focus trap, swipe pour fermer, classes .recipe-options-modal/    */
/*  .recipe-option-row déjà partagées par plusieurs menus sans lien avec     */
/*  les recettes). Le mode réorganisation (poignée ⋮⋮, voir                   */
/*  PlanningMealItem.jsx) se bascule ICI plutôt que via un bouton permanent    */
/*  en haut de la vue — voir MealSectionOptionsModal.jsx, même choix.          */
/*  "Déplacer vers un autre repas" ouvre le même sélecteur de moment que        */
/*  "Changer le moment du repas" (voir MoveMealSectionModal.jsx), mais           */
/*  restreint à CETTE SEULE sous-catégorie — les autres types de plat du          */
/*  moment d'origine restent à leur place.                                        */
/* ------------------------------------------------------------------ */
export default function CourseOptionsModal({ label, reorderMode, onToggleReorder, onClose, onAdd, onMoveToMeal, onDeleteAll }: CourseOptionsModalProps) {
  const { t } = useTranslation();
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });
  useBodyScrollLock(true);

  const handleAdd = () => {
    triggerHaptic(15);
    onAdd();
  };

  const handleToggleReorder = () => {
    triggerHaptic(15);
    onToggleReorder();
    onClose();
  };

  const handleMoveToMeal = () => {
    triggerHaptic(15);
    onMoveToMeal();
  };

  const handleDeleteAll = () => {
    triggerHaptic(30);
    onDeleteAll();
  };

  return createPortal(
    <motion.div className="modal-backdrop" onClick={onClose} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page recipe-options-modal modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <CloseButton onClick={onClose} aria-label={t("common.close")} />
        <h2 className="dropcap-title">{label}</h2>
        <Flourish />

        <div className="recipe-options-list">
          <button type="button" className="recipe-option-row" onClick={handleAdd}>
            <Plus size={18} />
            <span>{t("planning.addCourseOption")}</span>
            <HapticTap />
          </button>

          <button type="button" className="recipe-option-row" onClick={handleToggleReorder}>
            <ArrowUpDown size={18} />
            <span>{t(reorderMode ? "planning.reorderModeOff" : "planning.reorderModeOn")}</span>
            <HapticTap />
          </button>

          <button type="button" className="recipe-option-row" onClick={handleMoveToMeal}>
            <RefreshCw size={18} />
            <span>{t("planning.moveCourseOption")}</span>
            <HapticTap />
          </button>

          <button type="button" className="recipe-option-row danger" onClick={handleDeleteAll}>
            <Trash2 size={18} />
            <span>{t("planning.deleteAllCourseOption")}</span>
            <HapticTap />
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}
