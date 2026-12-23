/* ------------------------------------------------------------------ */
/*  RETOUR HAPTIQUE — utilitaire cross-platform                        */
/*                                                                      */
/*  `navigator.vibrate()` est la seule API Web qui déclenche un vrai      */
/*  vibreur matériel — couverte ici, disponible sur Android/Chrome/Edge   */
/*  et la plupart des navigateurs basés sur Blink.                        */
/*                                                                        */
/*  iPhone : Safari n'implémente PAS l'API Vibration. Le seul « clic » du  */
/*  Taptic Engine accessible au Web est celui d'un interrupteur natif       */
/*  (<input type="checkbox" switch>, iOS 18+) :                              */
/*   - iOS 18 à 26.4 : basculé par programme (triggerIosTick plus bas) ;      */
/*   - iOS 26.5 et plus : Apple a bloqué cette astuce, seul un VRAI appui du   */
/*     doigt sur l'interrupteur compte. Les boutons en portent donc un,         */
/*     transparent : voir components/common/HapticTap.tsx.                       */
/*  Sinon (iOS plus ancien, hors geste), micro-retour VISUEL (.haptic-pulse).   */
/*                                                                        */
/*  Réglage "Retour tactile" (Accessibilité, voir utils/localSettings.js) : */
/*  coupe les DEUX mécanismes ensemble, vibration réelle et pulse visuel     */
/*  de repli, ainsi que les interrupteurs transparents de l'iPhone.          */
/* ------------------------------------------------------------------ */
import { getStoredHapticFeedback, HAPTIC_SETTING_EVENT } from "./localSettings";

const CAN_VIBRATE = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

// Même type que le premier argument de Navigator.vibrate() : un nombre de
// ms, ou un motif [on, off, on, ...].
export type VibratePattern = number | number[];

// À utiliser si un appelant a besoin d'adapter son comportement selon la
// disponibilité d'un vrai vibreur matériel (ex. insister moins sur le
// retour visuel quand la vibration réelle est déjà là).
export function isHapticVibrationSupported(): boolean {
  return CAN_VIBRATE;
}

// `pattern` : un nombre de ms, ou un motif [on, off, on, ...] — mêmes
// valeurs qu'avant (voir l'ancien triggerHaptic de utils/helpers.js, qui
// délègue maintenant ici). Retourne `true` si une vraie vibration a été
// déclenchée, `false` sinon (pas de support, réglage désactivé, ou échec
// silencieux).
export function triggerHaptic(pattern: VibratePattern = 15): boolean {
  if (!getStoredHapticFeedback()) return false;
  if (!CAN_VIBRATE) return triggerIosTick(pattern);
  try {
    return !!navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

/* --- iPhone : « clic » du Taptic Engine via un interrupteur natif -------
   Pas d'API de vibration dans Safari, MAIS depuis iOS 18 basculer un
   interrupteur natif (<input type="checkbox" switch>) produit le petit
   retour haptique du système. Recette éprouvée (bibliothèque ios-haptics) :
   à CHAQUE clic, un <label> neuf contenant l'interrupteur, masqué
   (display: none), ajouté à <head>, cliqué par programme puis retiré.
   Safari n'accepte ce clic que PENDANT un geste de l'utilisateur
   (navigator.userActivation.isActive) : hors geste (appui long déclenché
   par un minuteur…), on renvoie false pour que le repli visuel prenne le
   relais au lieu d'un silence total. Un motif [on, off, on, …] donne un
   clic par « on » (au plus 3). */
const IS_IOS =
  typeof navigator !== "undefined" &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
// Version d'iOS : « OS 18_0 like Mac OS X » (iPhone, PWA comprise) ou « Version/18.0 ».
export const IOS_MAJOR = (() => {
  if (typeof navigator === "undefined") return 0;
  // Le plus grand des deux : depuis iOS 26, Safari fige « OS 18_x » et seul « Version/ » suit.
  const os = navigator.userAgent.match(/OS (\d+)_/);
  const version = navigator.userAgent.match(/Version\/(\d+)/);
  return Math.max(os ? Number(os[1]) : 0, version ? Number(version[1]) : 0);
})();
// Interrupteur natif connu du navigateur (Safari 17.4+ expose input.switch).
const HAS_SWITCH = typeof HTMLInputElement !== "undefined" && "switch" in HTMLInputElement.prototype;
const IOS_SWITCH_HAPTICS = IS_IOS && IOS_MAJOR >= 18;

/** Faut-il poser un interrupteur transparent sur les boutons (HapticTap) ? */
export function needsNativeSwitchHaptics(): boolean {
  return IOS_SWITCH_HAPTICS && !CAN_VIBRATE && getStoredHapticFeedback();
}

export function subscribeHapticSetting(onChange: () => void): () => void {
  window.addEventListener(HAPTIC_SETTING_EVENT, onChange);
  return () => window.removeEventListener(HAPTIC_SETTING_EVENT, onChange);
}

// Le doigt vient de basculer un interrupteur (HapticTap) : iOS a déjà fait
// son clic, le triggerHaptic du onClick qui suit ne doit pas le doubler.
const NATIVE_TICK_WINDOW_MS = 80;
let lastNativeTick = -Infinity;
export function markNativeTick(): void {
  lastNativeTick = performance.now();
}

function hasUserActivation(): boolean {
  const ua = (typeof navigator !== "undefined" ? (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation : undefined);
  // Navigateur sans cette API : on tente quand même.
  return ua ? ua.isActive : true;
}

function tickOnce(): void {
  if (typeof document === "undefined") return;
  const label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  label.appendChild(input);
  (document.head || document.body).appendChild(label);
  try {
    label.click();
  } finally {
    label.remove();
  }
}

export function triggerIosTick(pattern: VibratePattern = 15): boolean {
  if (!IOS_SWITCH_HAPTICS || !hasUserActivation()) return false;
  try {
    const ticks = Array.isArray(pattern) ? pattern.filter((_, i) => i % 2 === 0).length : 1;
    const gaps = Array.isArray(pattern) ? pattern : [];
    if (performance.now() - lastNativeTick > NATIVE_TICK_WINDOW_MS) tickOnce();
    let delay = 0;
    for (let i = 1; i < Math.min(ticks, 3); i++) {
      delay += (gaps[2 * i - 2] || 0) + (gaps[2 * i - 1] || 0);
      window.setTimeout(tickOnce, delay);
    }
    return true;
  } catch {
    return false;
  }
}

/** Ce que l'app détecte, pour le bouton « Tester » des Réglages. */
export function hapticsDiagnostic() {
  return {
    vibrationApi: CAN_VIBRATE,
    ios: IS_IOS,
    iosVersion: IOS_MAJOR,
    nativeSwitch: HAS_SWITCH,
    iosClick: IOS_SWITCH_HAPTICS,
    enabled: getStoredHapticFeedback(),
  };
}

// Repli visuel pour les plateformes sans vibreur accessible (iOS) : ajoute
// brièvement une classe CSS de pulsation à l'élément fourni (ou à <html>
// par défaut si aucun élément n'est passé), retirée automatiquement après
// coup. N'essaie de vibrer QUE si aucun élément n'a été fourni pour le
// repli visuel serait de toute façon inutile (ex. depuis un contexte non-UI).
export function triggerHapticFeedback(target?: Element | null, pattern: VibratePattern = 15): boolean {
  if (!getStoredHapticFeedback()) return false;
  const vibrated = triggerHaptic(pattern);
  if (vibrated) return true;
  try {
    const el = target && typeof target.classList !== "undefined"
      ? target
      : (typeof document !== "undefined" ? document.documentElement : null);
    if (!el) return false;
    el.classList.add("haptic-pulse");
    window.setTimeout(() => el.classList.remove("haptic-pulse"), 180);
  } catch {
    /* ignore : purement décoratif, jamais bloquant */
  }
  return false;
}
