import { useState } from "react";
import { AlertTriangle, Shield, User, X } from "lucide-react";
import { motion } from "motion/react";
import { triggerHaptic } from "../../utils/helpers";
import { changeHouseholdMemberRole, removeHouseholdMember } from "../../utils/auth";
import { useTranslation } from "../../contexts/LanguageContext";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "./Flourish";
import Seal from "./Seal";
import HapticTap from "./HapticTap";
import CloseButton from "./CloseButton";

interface HouseholdMemberLike {
  role: string;
  display_name?: string;
  email?: string;
  user_id: string;
}

interface HouseholdMemberOptionsModalProps {
  member: HouseholdMemberLike;
  householdId: string;
  onClose: () => void;
  onChanged: () => void;
}

/* ------------------------------------------------------------------ */
/*  OPTIONS D'UN MEMBRE DU FOYER (déclenché par appui long, admins        */
/*  seulement — voir HouseholdManagerModal.jsx) — changer son rôle ou le   */
/*  retirer du foyer. Même esprit que HouseholdOptionsModal.jsx pour les   */
/*  foyers eux-mêmes. Les deux garde-fous ("dernier admin ne peut ni se     */
/*  rétrograder ni se retirer") sont appliqués côté serveur (voir la        */
/*  refonte SQL, change_household_member_role / remove_household_member) : */
/*  l'erreur renvoyée s'affiche simplement ici, jamais devinée côté client. */
/* ------------------------------------------------------------------ */
export default function HouseholdMemberOptionsModal({ member, householdId, onClose, onChanged }: HouseholdMemberOptionsModalProps) {
  const { t } = useTranslation();
  useBodyScrollLock(true);
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });
  const [busy, setBusy] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [error, setError] = useState("");

  const isAdmin = member.role === "admin";
  const name = member.display_name || member.email;

  const handleChangeRole = async () => {
    if (busy) return;
    triggerHaptic(15);
    setBusy(true);
    setError("");
    try {
      await changeHouseholdMemberRole(householdId, member.user_id, isAdmin ? "member" : "admin");
      onChanged();
      onClose();
    } catch (err) {
      setError((err instanceof Error && err.message) || t("household.requestActionFailedToast"));
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await removeHouseholdMember(householdId, member.user_id);
      onChanged();
      onClose();
    } catch (err) {
      setError((err instanceof Error && err.message) || t("household.requestActionFailedToast"));
      setBusy(false);
    }
  };

  return (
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
        <h2 className="dropcap-title">{name}</h2>
        <Flourish />

        <div className="recipe-options-list">
          {!confirmingRemove ? (
            <>
              <button type="button" className="recipe-option-row" onClick={handleChangeRole} disabled={busy}>
                {isAdmin ? <User size={18} /> : <Shield size={18} />}
                <span>{isAdmin ? t("household.demoteToMember") : t("household.promoteToAdmin")}</span>
                <HapticTap />
              </button>
              <button
                type="button"
                className="recipe-option-row danger"
                onClick={() => { triggerHaptic(15); setConfirmingRemove(true); }}
                disabled={busy}
              >
                <X size={18} />
                <span>{t("household.removeMember")}</span>
                <HapticTap />
              </button>
            </>
          ) : (
            <>
              <p className="hint recipe-options-error" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <AlertTriangle size={16} /> {t("household.removeMemberConfirm", { name })}
              </p>
              <div className="cookmode-nav">
                <Seal tone="gold" onClick={() => setConfirmingRemove(false)}>{t("common.cancel")}</Seal>
                <Seal tone="gold" onClick={handleRemove} haptic={30}>
                  {busy ? t("household.removing") : t("household.confirmRemove")}
                </Seal>
              </div>
            </>
          )}
        </div>

        {error && <p className="hint recipe-options-error">{error}</p>}
      </motion.div>
    </motion.div>
  );
}
