import { useState } from "react";
import { motion } from "motion/react";
import { triggerHaptic } from "../../utils/haptics";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { useTranslation } from "../../contexts/LanguageContext";
import { useUnits } from "../../contexts/UnitsContext";
import { shoppingUnitOptions } from "../../utils/units";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "./Flourish";
import Seal from "./Seal";
import type { ShoppingItem } from "../../hooks/useShoppingLists";
import CloseButton from "./CloseButton";

/* ------------------------------------------------------------------ */
/*  SAISIE DE QUANTITÉ (Courses) — remplace l'ancienne molette à roue     */
/*  (voir PortionWheel.jsx, toujours utilisé ailleurs pour les portions    */
/*  de recette — seule la molette d'article de courses posait problème :   */
/*  scroll capricieux, peu lisible pour de grandes valeurs comme 600g).    */
/*  Ici : un champ de saisie direct + des raccourcis courants + un          */
/*  sélecteur d'unité, façon bottom sheet iOS.                              */
/* ------------------------------------------------------------------ */
// Liste PROPRE aux courses (« L », « unité » générique des raccourcis
// 1/2 ci-dessous), ajustée par les réglages du foyer (Réglages > Unités des
// ingrédients) : unités de base masquées retirées, unités ajoutées en plus
// — voir shoppingUnitOptions, utils/units.ts.
const UNIT_OPTIONS = ["g", "kg", "ml", "cl", "L", "sachet", "unité"];
const QUICK_PICKS = [
  { value: 1, unit: "unité", label: "1" },
  { value: 2, unit: "unité", label: "2" },
  { value: 50, unit: "g", label: "50g" },
  { value: 100, unit: "g", label: "100g" },
  { value: 250, unit: "g", label: "250g" },
  { value: 500, unit: "g", label: "500g" },
  { value: 1, unit: "kg", label: "1kg" },
];

interface QuantitySheetProps {
  item: ShoppingItem;
  onChange: (qty: number, unit: string) => void;
  onClose: () => void;
}

export default function QuantitySheet({ item, onChange, onClose }: QuantitySheetProps) {
  const { t, language } = useTranslation();
  useBodyScrollLock(true);
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });
  const [value, setValue] = useState(item.qty > 0 ? String(Math.round(item.qty * 100) / 100) : "");
  const [unit, setUnit] = useState(item.unit || "unité");
  const { unitSettings } = useUnits();
  // L'unité d'origine de l'article reste proposée même si le foyer l'a masquée.
  const unitOptions = shoppingUnitOptions(unitSettings, UNIT_OPTIONS, item.unit || "unité", ["unité"]);

  const applyQuickPick = (qp: typeof QUICK_PICKS[number]) => {
    triggerHaptic(12);
    setValue(String(qp.value));
    setUnit(qp.unit);
  };
  // Libellé affiché seulement — la valeur enregistrée reste `u` (« unité », « sachet »...).
  const unitLabel = (u: string) => (u === "unité" ? t("modals.quantity.unitUnit") : u === "sachet" ? t("modals.quantity.unitSachet") : u);
  const pickUnit = (u: string) => {
    triggerHaptic(10);
    setUnit(u);
  };

  const handleSave = () => {
    const num = parseFloat(String(value).replace(",", "."));
    onChange(Number.isFinite(num) && num >= 0 ? num : 0, unit);
    onClose();
  };

  return (
    <motion.div className="modal-backdrop" onClick={onClose} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page qty-sheet modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <CloseButton onClick={onClose} aria-label={t("common.close")} />
        <h2 className="dropcap-title">{translateRecipeText(item.name, language)}</h2>
        <Flourish />

        <input
          type="number"
          inputMode="decimal"
          className="qty-sheet-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
          placeholder="0"
          autoFocus
        />

        <p className="ios-group-title">{t("modals.quantity.quickPicks")}</p>
        <div className="qty-sheet-quick-picks">
          {QUICK_PICKS.filter((qp) => unitOptions.includes(qp.unit)).map((qp) => (
            <button key={qp.label} type="button" className="qty-sheet-chip" onClick={() => applyQuickPick(qp)}>
              {qp.label}
            </button>
          ))}
        </div>

        <p className="ios-group-title">{t("modals.quantity.unit")}</p>
        <div className="qty-sheet-units">
          {unitOptions.map((u) => (
            <button
              key={u}
              type="button"
              className={`qty-sheet-unit-pill ${unit === u ? "active" : ""}`}
              onClick={() => pickUnit(u)}
            >
              {unitLabel(u)}
            </button>
          ))}
        </div>

        <div className="qty-sheet-save">
          <Seal tone="gold" onClick={handleSave}>{t("common.save")}</Seal>
        </div>
      </motion.div>
    </motion.div>
  );
}
