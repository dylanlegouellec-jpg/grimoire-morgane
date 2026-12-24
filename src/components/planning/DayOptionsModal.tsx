import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { CalendarDays, Send } from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import { useTranslation } from "../../contexts/LanguageContext";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "../common/Flourish";
import HapticTap from "../common/HapticTap";
import CloseButton from "../common/CloseButton";

interface DayOptionsModalProps {
  dayLabel: string;
  onClose: () => void;
  onSendDay: () => void;
  onSendWeek: () => void;
}

/* ------------------------------------------------------------------ */
/*  MENU D'UN JOUR DU PLAN — ouvert par un appui long sur le jour :      */
/*  envoi vers les courses de ce jour ou de toute la semaine affichée.   */
/* ------------------------------------------------------------------ */
export default function DayOptionsModal({ dayLabel, onClose, onSendDay, onSendWeek }: DayOptionsModalProps) {
  const { t } = useTranslation();
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });
  useBodyScrollLock(true);

  return createPortal(
    <motion.div className="modal-backdrop" onClick={onClose} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page recipe-options-modal modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="planning-day-options-title"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <CloseButton onClick={onClose} aria-label={t("common.close")} />
        <h2 className="dropcap-title" id="planning-day-options-title">{dayLabel}</h2>
        <Flourish />
        <div className="recipe-options-list">
          <button type="button" className="recipe-option-row" onClick={() => { triggerHaptic(15); onSendDay(); }}>
            <Send size={18} />
            <span>{t("planning.sendDayToShopping")}</span>
            <HapticTap />
          </button>
          <button type="button" className="recipe-option-row" onClick={() => { triggerHaptic(15); onSendWeek(); }}>
            <CalendarDays size={18} />
            <span>{t("planning.sendWeekToShopping")}</span>
            <HapticTap />
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}
