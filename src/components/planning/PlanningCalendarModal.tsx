import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { useTranslation } from "../../contexts/LanguageContext";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "../common/Flourish";
import CloseButton from "../common/CloseButton";
import CalendarPicker from "./CalendarPicker";

interface PlanningCalendarModalProps {
  /** Lundi de la semaine affichée (surlignée dans le calendrier). */
  weekStart: Date;
  /** Nombre de repas par date ISO, dans la portée affichée. */
  mealCounts: Map<string, number>;
  onClose: () => void;
  onSelectDate: (date: Date) => void;
}

/* ------------------------------------------------------------------ */
/*  CALENDRIER DU PLAN — ouvert par un appui long sur le titre « Mon     */
/*  plan de repas ». Les jours déjà remplis sont marqués ; toucher un    */
/*  jour affiche sa semaine et déplie ce jour (voir PlanningView.tsx).   */
/* ------------------------------------------------------------------ */
export default function PlanningCalendarModal({ weekStart, mealCounts, onClose, onSelectDate }: PlanningCalendarModalProps) {
  const { t } = useTranslation();
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });
  useBodyScrollLock(true);
  const [viewMonth, setViewMonth] = useState(weekStart);

  return createPortal(
    <motion.div className="modal-backdrop" onClick={onClose} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="planning-calendar-title"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <CloseButton onClick={onClose} aria-label={t("common.close")} />
        <h2 className="dropcap-title" id="planning-calendar-title">{t("planning.dateStepTitle")}</h2>
        <Flourish />
        <CalendarPicker
          viewMonth={viewMonth}
          onChangeMonth={setViewMonth}
          onSelectDate={onSelectDate}
          mealCounts={mealCounts}
          highlightWeek={weekStart}
        />
        <p className="calendar-legend"><span className="calendar-legend-mark" aria-hidden="true" />{t("planning.calendarLegend")}</p>
      </motion.div>
    </motion.div>,
    document.body
  );
}
