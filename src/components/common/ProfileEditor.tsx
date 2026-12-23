import { useRef, useState, type ChangeEvent } from "react";
import { motion } from "motion/react";
import { Check, UserCircle2 } from "lucide-react";
import { saveProfile, uploadAvatar } from "../../utils/profile";
import { triggerHaptic } from "../../utils/helpers";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import { useTranslation } from "../../contexts/LanguageContext";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "./Flourish";
import HapticTap from "./HapticTap";
import CloseButton from "./CloseButton";

interface ProfileEditorUser {
  id: string;
  email?: string;
}

// Ligne renvoyée par getProfile — champs exacts définis côté SQL, pas
// encore répliqués ici en toute rigueur (même choix que ProfileRow,
// utils/profile.ts).
interface ProfileEditorProfile {
  first_name?: string;
  last_name?: string;
  username?: string;
  display_name?: string;
  birth_date?: string | null;
  avatar_url?: string;
}

interface ProfileEditorProps {
  user: ProfileEditorUser;
  profile: ProfileEditorProfile | null;
  onClose: () => void;
  onSaved?: (patch: Partial<ProfileEditorProfile>) => void;
  showToast?: (msg: string) => void;
}

/* ------------------------------------------------------------------ */
/*  MODIFIER LE PROFIL — sous-modale ouverte depuis la carte de profil  */
/*  en tête des Réglages (bouton "Modifier le profil" ou appui long sur  */
/*  l'avatar/le nom). Prénom, nom, surnom et photo — mêmes garanties      */
/*  hors-ligne que le reste de l'app (voir utils/profile.js).             */
/* ------------------------------------------------------------------ */
export default function ProfileEditor({ user, profile, onClose, onSaved, showToast }: ProfileEditorProps) {
  const { t } = useTranslation();
  useBodyScrollLock(true);
  const modalRef = useFocusTrap<HTMLDivElement>(onClose);
  const sheet = useDismissibleSheet(onClose, { scrollRef: modalRef });

  const [firstName, setFirstName] = useState((profile && profile.first_name) || "");
  const [lastName, setLastName] = useState((profile && profile.last_name) || "");
  const [username, setUsername] = useState((profile && (profile.username || profile.display_name)) || "");
  // `profile.birth_date` arrive de PostgreSQL au format ISO ("2000-05-14"
  // ou "2000-05-14T00:00:00") — un <input type="date"> n'accepte que les 10
  // premiers caractères ("AAAA-MM-JJ"), d'où le slice.
  const [birthDate, setBirthDate] = useState((profile && profile.birth_date && profile.birth_date.slice(0, 10)) || "");
  const [avatarUrl, setAvatarUrl] = useState((profile && profile.avatar_url) || null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAvatarClick = () => {
    triggerHaptic(15);
    fileRef.current && fileRef.current.click();
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file || !user) return;
    setUploading(true);
    try {
      const url = await uploadAvatar(file, user.id);
      await saveProfile(user.id, { avatarUrl: url });
      setAvatarUrl(url);
      onSaved && onSaved({ avatar_url: url });
      showToast && showToast(t("modals.profile.photoUpdatedToast"));
    } catch (err) {
      console.error(err);
      showToast && showToast(t("modals.profile.photoFailedToast"));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (saving || !user) return;
    setSaving(true);
    try {
      const trimmedFirst = firstName.trim();
      const trimmedLast = lastName.trim();
      const trimmedUsername = username.trim();
      await saveProfile(user.id, { firstName: trimmedFirst, lastName: trimmedLast, username: trimmedUsername, birthDate });
      onSaved && onSaved({ first_name: trimmedFirst, last_name: trimmedLast, username: trimmedUsername, birth_date: birthDate || null });
      showToast && showToast(t("modals.profile.savedToast"));
      onClose();
    } catch (err) {
      console.error(err);
      showToast && showToast(t("modals.profile.saveFailedToast"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div className="modal-backdrop" onClick={onClose} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        className="modal grimoire-page modal-swipeable"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <CloseButton onClick={onClose} aria-label={t("common.close")} />
        <h2 className="dropcap-title">{t("modals.profile.title")}</h2>
        <Flourish />

        <div className="profile-editor-row" style={{ marginBottom: 18 }}>
          <button type="button" className="avatar-picker" onClick={handleAvatarClick} disabled={uploading} title={t("modals.profile.changePhoto")} aria-label={t("modals.profile.changePhoto")}>
            {avatarUrl ? <img src={avatarUrl} alt="" className="avatar-img" loading="lazy" decoding="async" /> : <UserCircle2 size={26} />}
          </button>
          <p className="hint" style={{ fontStyle: "normal", margin: 0 }}>
            {uploading ? t("modals.profile.uploadingPhoto") : t("modals.profile.tapPhotoHint")}
          </p>
        </div>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleAvatarChange} />

        <div className="field-row">
          <label className="field">
            <span>{t("modals.profile.firstName")}</span>
            <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={t("modals.profile.firstNamePlaceholder")} />
          </label>
          <label className="field">
            <span>{t("modals.profile.lastName")}</span>
            <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={t("modals.profile.lastNamePlaceholder")} />
          </label>
        </div>
        <label className="field">
          <span>{t("modals.profile.username")}</span>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
            placeholder={user.email}
          />
        </label>
        <p className="hint" style={{ fontStyle: "normal", marginTop: 2 }}>
          {t("modals.profile.usernameHint")}
        </p>

        <label className="field" style={{ marginTop: 12 }}>
          <span>{t("modals.profile.birthDate")}</span>
          <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
        </label>

        <div className="cookmode-nav" style={{ marginTop: 16 }}>
          <button type="button" className="seal seal-gold" onClick={handleSave} disabled={saving}>
            <Check size={16} /> {saving ? t("modals.profile.saving") : t("common.save")}
            <HapticTap />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
