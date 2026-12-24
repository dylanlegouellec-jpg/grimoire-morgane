import { motion } from "motion/react";
import Flourish from "./Flourish";
import Seal from "./Seal";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { useTranslation } from "../../contexts/LanguageContext";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import CloseButton from "./CloseButton";

interface DeleteConfirmModalProps {
  recipe: { title: string };
  onConfirm: () => void;
  onCancel: () => void;
}

export default function DeleteConfirmModal({ recipe, onConfirm, onCancel }: DeleteConfirmModalProps) {
  const { t, language } = useTranslation();
  const modalRef = useFocusTrap<HTMLDivElement>(onCancel);
  const sheet = useDismissibleSheet(onCancel, { scrollRef: modalRef });
  return (
    <motion.div className="modal-backdrop" onClick={onCancel} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <CloseButton onClick={onCancel} aria-label={t("common.close")} />
        <h2 className="dropcap-title">{t("modals.delete.title")}</h2>
        <Flourish />
        <p className="hint" style={{ fontStyle: "normal" }}>
          {t("modals.delete.bodyBefore")}<strong>{translateRecipeText(recipe.title, language)}</strong>{t("modals.delete.bodyAfter")}
        </p>
        <div className="cookmode-nav" style={{ marginTop: 16 }}>
          <Seal tone="gold" onClick={onCancel}>{t("common.cancel")}</Seal>
          <Seal tone="danger" onClick={onConfirm} haptic={30}>{t("common.delete")}</Seal>
        </div>
      </motion.div>
    </motion.div>
  );
}
