import { useRef, useState, type ChangeEvent } from "react";
import { Download, FileText, FolderDown, Link2, Upload, Wand2 } from "lucide-react";
import { useTranslation } from "../../contexts/LanguageContext";
import Flourish from "./Flourish";
import Seal from "./Seal";

interface DataBackupModalProps {
  onExport: () => void;
  onImportFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onImportTextRecipe: () => void;
  onImportLink: () => void;
  /** Absent si aucun dossier Drive n'est relié au foyer. */
  onImportDrive?: () => void;
}

/* ------------------------------------------------------------------ */
/*  SOUS-VUE "SAUVEGARDE & IMPORTATION" — contenu seul, voir la note dans   */
/*  AccessibilitySettingsModal.jsx : rendu à l'intérieur de la coquille       */
/*  unique de SecretSettingsModal.jsx. Une importation réussie referme        */
/*  tout l'empilement des Réglages (voir onImportFile/onImportTextRecipe       */
/*  déjà enveloppés par l'appelant) — c'est le parent qui gère cette             */
/*  fermeture globale, cette vue se contente d'appeler les callbacks reçus.      */
/* ------------------------------------------------------------------ */
export default function DataBackupModal({ onExport, onImportFile, onImportTextRecipe, onImportLink, onImportDrive }: DataBackupModalProps) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [showImportChoice, setShowImportChoice] = useState(false);

  return (
    <>
      <h2 className="dropcap-title" style={{ marginTop: 34 }}>{t("settings.backup")}</h2>
      <Flourish />
      <p className="hint" style={{ fontStyle: "normal" }}>{t("settings.backupHint")}</p>

      <div className="cookmode-nav" style={{ marginTop: 12 }}>
        <Seal tone="gold" onClick={onExport}>
          <Download size={16} /> {t("settings.exportGrimoire")}
        </Seal>
        <Seal tone="gold" onClick={() => setShowImportChoice((v) => !v)}>
          <Upload size={16} /> {t("settings.importGrimoire")}
        </Seal>
      </div>
      {showImportChoice && (
        <div className="add-choice-list" style={{ marginTop: 14 }}>
          <Seal tone="gold" onClick={() => fileRef.current && fileRef.current.click()}>
            <FileText size={16} /> {t("settings.importJsonFile")}
          </Seal>
          <Seal tone="gold" onClick={onImportTextRecipe}>
            <Wand2 size={16} /> {t("settings.importTextSheet")}
          </Seal>
          <Seal tone="gold" onClick={onImportLink}>
            <Link2 size={16} /> {t("settings.importFromLink")}
          </Seal>
          {onImportDrive && (
            <Seal tone="gold" onClick={onImportDrive}>
              <FolderDown size={16} /> {t("settings.importFromDrive")}
            </Seal>
          )}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        style={{ display: "none" }}
        onChange={onImportFile}
      />
    </>
  );
}
