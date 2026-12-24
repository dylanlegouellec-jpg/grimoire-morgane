import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../contexts/LanguageContext";
import { checkDrive, hasDriveFolder, type DriveCheck } from "../utils/driveImport";
import type { ShowToast } from "./useToast";

// Laisse l'app s'ouvrir tranquillement avant d'aller voir le dossier.
const FIRST_CHECK_MS = 5000;

/* ------------------------------------------------------------------ */
/*  NOUVELLES RECETTES DU DOSSIER DRIVE                                  */
/*  Une vérification par ouverture de l'app, silencieuse : un message      */
/*  n'apparaît que s'il y a du nouveau. Rien n'est ajouté sans accord.      */
/* ------------------------------------------------------------------ */
export default function useDriveImport(householdId: string | null, showToast: ShowToast) {
  const { t } = useTranslation();
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<DriveCheck | null>(null);
  const latest = useRef({ t, showToast });
  latest.current = { t, showToast };

  useEffect(() => {
    setAvailable(false);
    setFound(null);
    if (!householdId) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        if (!(await hasDriveFolder(householdId)) || cancelled) return;
        setAvailable(true);
        const check = await checkDrive(householdId);
        if (cancelled || !check.recipes.length) return;
        setFound(check);
        const count = check.recipes.length;
        latest.current.showToast(latest.current.t(count > 1 ? "driveImport.foundMany" : "driveImport.foundOne", { count }), {
          label: latest.current.t("driveImport.view"),
          onAction: () => setOpen(true),
          duration: 12000,
        });
      } catch (err) {
        console.warn("[Drive]", err);
      }
    }, FIRST_CHECK_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [householdId]);

  return {
    available,
    open,
    found,
    openDriveImport: () => setOpen(true),
    // Le résultat a servi : la prochaine ouverture relit le dossier.
    closeDriveImport: () => { setOpen(false); setFound(null); },
  };
}
