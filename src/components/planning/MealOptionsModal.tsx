import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { CalendarSync, Pencil, Trash2 } from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { useTranslation } from "../../contexts/LanguageContext";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "../common/Flourish";
import HapticTap from "../common/HapticTap";
import CloseButton from "../common/CloseButton";

interface MealOptionsModalProps {
  label: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  // « Déplacer… » vers un autre jour/moment (voir MoveMealModal.tsx,
  // planningMove.ts) — optionnel : absent, la ligne n'est pas affichée.
  onMove?: () => void;
}

/* ------------------------------------------------------------------ */
/*  MENU D'ACTIONS SUR UN PLAT DU PLAN (déclenché par l'appui long sur   */
/*  une ligne — voir PlanningMealItem.jsx) : mêmes composants/gabarit    */
/*  que RecipeOptionsModal.jsx (portail vers <body>, focus trap, swipe    */
/*  pour fermer), même classes .recipe-options-modal/.recipe-option-row  */
/*  déjà réutilisées telles quelles pour d'autres menus d'options sans     */
/*  lien avec les recettes (HouseholdOptionsModal, HouseholdMemberOptions- */
/*  Modal) — un nom générique de "feuille d'actions", pas propre aux       */
/*  recettes malgré son préfixe historique.                                */
/* ------------------------------------------------------------------ */
export default function MealOptionsModal({ label, onClose, onEdit, onDelete, onMove }: MealOptionsModalProps) {
  const { t } = useTranslation();
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });
  useBodyScrollLock(true);

  const handleEdit = () => {
    triggerHaptic(15);
    onEdit();
  };

  const handleMove = () => {
    triggerHaptic(15);
    if (onMove) onMove();
  };

  const handleDelete = () => {
    triggerHaptic(30);
    onDelete();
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
          <button type="button" className="recipe-option-row" onClick={handleEdit}>
            <Pencil size={18} />
            <span>{t("planning.editMealOption")}</span>
            <HapticTap />
          </button>

          {onMove && (
            <button type="button" className="recipe-option-row" onClick={handleMove}>
              <CalendarSync size={18} />
              <span>{t("planningMove.moveOption")}</span>
              <HapticTap />
            </button>
          )}

          <button type="button" className="recipe-option-row danger" onClick={handleDelete}>
            <Trash2 size={18} />
            <span>{t("planning.deleteMealOption")}</span>
            <HapticTap />
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}
