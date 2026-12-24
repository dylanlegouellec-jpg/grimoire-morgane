import { useRef, type ChangeEvent, type ReactNode } from "react";
import { ChevronRight, FileText, FolderDown, Link2, Wand2 } from "lucide-react";
import { useTranslation } from "../../contexts/LanguageContext";
import Flourish from "./Flourish";
import HapticTap from "./HapticTap";

interface RecipeImportPanelProps {
  onImportFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onImportTextRecipe: () => void;
  onImportLink: () => void;
  /** Absent si aucun dossier Drive n'est relié au foyer. */
  onImportDrive?: () => void;
}

/* ------------------------------------------------------------------ */
/*  SOUS-VUE « IMPORTER DES RECETTES » des Réglages : ajouter une ou       */
/*  quelques recettes. Le grimoire entier, lui, se sauvegarde et se         */
/*  restaure dans DataBackupModal.tsx.                                       */
/* ------------------------------------------------------------------ */
export default function RecipeImportPanel({ onImportFile, onImportTextRecipe, onImportLink, onImportDrive }: RecipeImportPanelProps) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const row = (key: string, color: string, icon: ReactNode, onClick: () => void) => (
    <button type="button" className="ios-row" onClick={onClick}>
      <span className="ios-row-icon" style={{ background: `var(--${color})` }}>{icon}</span>
      <span className="ios-row-title">
        {t(`recipeImport.${key}`)}
        <small className="ios-row-note">{t(`recipeImport.${key}Hint`)}</small>
      </span>
      <ChevronRight size={18} className="ios-chevron" />
      <HapticTap />
    </button>
  );

  return (
    <>
      <h2 className="dropcap-title" style={{ marginTop: 34 }}>{t("recipeImport.title")}</h2>
      <Flourish />
      <p className="hint" style={{ fontStyle: "normal" }}>{t("recipeImport.hint")}</p>
      <div className="ios-group" style={{ marginTop: 12 }}>
        {onImportDrive && row("drive", "forest", <FolderDown size={16} />, onImportDrive)}
        {row("link", "plum", <Link2 size={16} />, onImportLink)}
        {row("text", "gold", <Wand2 size={16} />, onImportTextRecipe)}
        {row("file", "wine", <FileText size={16} />, () => fileRef.current?.click())}
      </div>
      <input ref={fileRef} type="file" accept="application/json" style={{ display: "none" }} onChange={onImportFile} />
    </>
  );
}
