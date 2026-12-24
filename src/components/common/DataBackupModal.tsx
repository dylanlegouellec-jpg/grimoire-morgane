import { useRef, type ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import { useTranslation } from "../../contexts/LanguageContext";
import Flourish from "./Flourish";
import Seal from "./Seal";

interface DataBackupModalProps {
  onExport: () => void;
  onImportFile: (e: ChangeEvent<HTMLInputElement>) => void;
}

/* ------------------------------------------------------------------ */
/*  SOUS-VUE « SAUVEGARDE DU GRIMOIRE » — contenu seul, rendu dans la       */
/*  coquille de SecretSettingsModal.tsx. Uniquement le grimoire ENTIER :     */
/*  l'ajout d'une recette vit dans RecipeImportPanel.tsx.                     */
/* ------------------------------------------------------------------ */
export default function DataBackupModal({ onExport, onImportFile }: DataBackupModalProps) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <h2 className="dropcap-title" style={{ marginTop: 34 }}>{t("settings.backup")}</h2>
      <Flourish />
      <p className="hint" style={{ fontStyle: "normal" }}>{t("settings.backupHint")}</p>
      <div className="cookmode-nav" style={{ marginTop: 12 }}>
        <Seal tone="gold" onClick={onExport}>
          <Download size={16} /> {t("settings.exportGrimoire")}
        </Seal>
        <Seal tone="gold" onClick={() => fileRef.current?.click()}>
          <Upload size={16} /> {t("settings.importGrimoire")}
        </Seal>
      </div>
      <p className="hint" style={{ fontStyle: "normal" }}>{t("settings.importGrimoireHint")}</p>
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
