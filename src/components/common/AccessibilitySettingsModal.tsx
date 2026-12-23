import { useState } from "react";
import { useTranslation } from "../../contexts/LanguageContext";
import { getStoredSoundEffects, storeSoundEffects, getStoredHapticFeedback, storeHapticFeedback, getStoredBackGestureCloses, storeBackGestureCloses } from "../../utils/localSettings";
import { playClickSound } from "../../utils/audioUtils";
import { triggerHaptic, triggerHapticFeedback, hapticsDiagnostic } from "../../utils/haptics";
import Flourish from "./Flourish";
import HapticTap from "./HapticTap";
import SegmentedControl from "./SegmentedControl";
import Switch from "./Switch";
import { PRESS_DURATION_OPTIONS } from "./pressDuration";
import { TEXT_SIZE_OPTIONS } from "./textSize";

// PRESS_DURATION_OPTIONS / TEXT_SIZE_OPTIONS (pressDuration.js / textSize.js)
// portent leurs valeurs ET des libellés français en dur — partagés avec
// RecipeForm, on ne change pas leur forme pour ne pas casser cet autre
// consommateur. Ici, on ne garde que la valeur et on retraduit le libellé
// via ces deux petites tables clé technique -> clé de traduction.
const PRESS_DURATION_LABEL_KEYS: Record<number, string> = { 500: "settings.pressShort", 750: "settings.pressStandard", 1000: "settings.pressLong" };
const TEXT_SIZE_LABEL_KEYS: Record<string, string> = { normal: "settings.textSizeNormal", large: "settings.textSizeLarge" };

interface AccessibilitySettingsModalProps {
  pressDuration: number;
  onSetPressDuration: (value: number) => void;
  textSize: string;
  onSetTextSize: (value: string) => void;
}

/* ------------------------------------------------------------------ */
/*  SOUS-VUE "ACCESSIBILITÉ" — contenu seul, PAS de conteneur modal        */
/*  propre : rendu à l'intérieur de la coquille unique de                   */
/*  SecretSettingsModal.jsx (voir son état activeView), pour ne jamais       */
/*  faire coexister deux .modal-backdrop empilés à l'écran. Le titre/         */
/*  Flourish restent ici (propres à cette vue), le bouton "< Réglages" et      */
/*  le corps de la modale (fond, bordure, animation) sont désormais gérés       */
/*  une seule fois par le parent.                                                */
/* ------------------------------------------------------------------ */
export default function AccessibilitySettingsModal({
  pressDuration,
  onSetPressDuration,
  textSize,
  onSetTextSize,
}: AccessibilitySettingsModalProps) {
  const { t } = useTranslation();
  const [soundEffects, setSoundEffectsState] = useState(() => getStoredSoundEffects());
  const setSoundEffects = (value: boolean) => {
    storeSoundEffects(value);
    setSoundEffectsState(value);
    if (value) playClickSound();
  };
  const [hapticFeedback, setHapticFeedbackState] = useState(() => getStoredHapticFeedback());
  const setHapticFeedback = (value: boolean) => {
    // Stocké AVANT le triggerHaptic de confirmation ci-dessous : celui-ci
    // relit ce même réglage (voir utils/haptics.js) — l'appeler avant
    // l'écriture le ferait juger "encore désactivé" et l'avaler en silence.
    storeHapticFeedback(value);
    setHapticFeedbackState(value);
    if (value) triggerHaptic(15);
  };

  // Bouton « Tester » : déclenche le retour tactile et dit ce que l'app a pu
  // faire sur CET appareil (clic iPhone, vibration Android, ou seulement le
  // pulse visuel) — pour vérifier sans deviner.
  const [hapticTestResult, setHapticTestResult] = useState<string | null>(null);
  const testHaptic = (target: HTMLElement) => {
    const d = hapticsDiagnostic();
    const felt = triggerHapticFeedback(target, [30, 60, 30]);
    if (!d.enabled) setHapticTestResult(t("settings.hapticTestOff"));
    else if (d.vibrationApi) setHapticTestResult(t(felt ? "settings.hapticTestVibrated" : "settings.hapticTestNone"));
    else if (d.iosClick) setHapticTestResult(t(felt ? "settings.hapticTestIosClick" : "settings.hapticTestIosNoGesture", { version: d.iosVersion }));
    else if (d.ios) setHapticTestResult(t("settings.hapticTestIosOld", { version: d.iosVersion || "?" }));
    else setHapticTestResult(t("settings.hapticTestNone"));
  };

  const [backGesture, setBackGestureState] = useState(() => getStoredBackGestureCloses());
  const setBackGesture = (value: boolean) => {
    storeBackGestureCloses(value);
    setBackGestureState(value);
  };

  return (
    <>
      <h2 className="dropcap-title" style={{ marginTop: 34 }}>{t("settings.accessibility")}</h2>
      <Flourish />

      <p className="ios-group-title">{t("settings.pressDurationTitle")}</p>
      <div className="ios-group ios-group-padded">
        <SegmentedControl
          options={PRESS_DURATION_OPTIONS.map(({ value }) => ({ value: String(value), label: t(PRESS_DURATION_LABEL_KEYS[value]) }))}
          value={String(pressDuration)}
          onChange={(v) => onSetPressDuration(Number(v))}
          ariaLabel={t("settings.pressDurationTitle")}
        />
      </div>
      <p className="hint" style={{ fontStyle: "normal", marginTop: 8 }}>
        {t("settings.pressDurationHint")}
      </p>

      <p className="ios-group-title">{t("settings.textSizeTitle")}</p>
      <div className="ios-group ios-group-padded">
        <SegmentedControl
          options={TEXT_SIZE_OPTIONS.map(({ value }) => ({ value, label: t(TEXT_SIZE_LABEL_KEYS[value]) }))}
          value={textSize}
          onChange={onSetTextSize}
          ariaLabel={t("settings.textSizeTitle")}
        />
      </div>

      <div className="ios-group">
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">{t("settings.soundEffects")}</span>
            <span className="settings-row-sub">{t("settings.soundEffectsHint")}</span>
          </div>
          <Switch checked={soundEffects} onChange={setSoundEffects} label={t("settings.soundEffects")} />
        </div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">{t("settings.hapticFeedback")}</span>
            <span className="settings-row-sub">{t("settings.hapticFeedbackHint")}</span>
          </div>
          <Switch checked={hapticFeedback} onChange={setHapticFeedback} label={t("settings.hapticFeedback")} />
        </div>
        <div className="settings-row settings-row-test">
          <button type="button" className="link-btn" onClick={(e) => testHaptic(e.currentTarget)}>
            {t("settings.hapticTest")}
            <HapticTap />
          </button>
          {hapticTestResult && <span className="settings-row-sub" role="status">{hapticTestResult}</span>}
        </div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">{t("settings.backGesture")}</span>
            <span className="settings-row-sub">{t("settings.backGestureHint")}</span>
          </div>
          <Switch checked={backGesture} onChange={setBackGesture} label={t("settings.backGesture")} />
        </div>
      </div>
    </>
  );
}
