import { useRef, useSyncExternalStore, type MouseEvent, type TouchEvent } from "react";
import { markNativeTick, needsNativeSwitchHaptics, subscribeHapticSetting } from "../../utils/haptics";

/* ------------------------------------------------------------------ */
/*  « CLIC » TACTILE DE L'IPHONE — à poser en DERNIER enfant d'un bouton */
/*  Depuis iOS 26.5, Safari ignore les interrupteurs cliqués par          */
/*  programme : seul un vrai doigt posé sur un interrupteur natif fait     */
/*  encore réagir le Taptic Engine. On recouvre donc le bouton d'un         */
/*  <input switch> transparent (voir .haptic-tap, a11y.css) ; son clic       */
/*  remonte normalement jusqu'au onClick du bouton, une seule fois.           */
/*  Ne rend RIEN hors iPhone (Android vibre via triggerHaptic) ni quand le    */
/*  réglage « Retour tactile » est coupé.                                      */
/*  Ne pas mettre dans un bouton type="submit" ni dans un lien : le clic        */
/*  activerait l'interrupteur À LA PLACE de l'envoi ou de la navigation.         */
/* ------------------------------------------------------------------ */

// Au-delà, le doigt faisait défiler la page : ce n'est pas un appui (iOS 26
// peut quand même envoyer un clic à l'interrupteur dans ce cas).
const MOVE_TOLERANCE_PX = 10;

export default function HapticTap() {
  const enabled = useSyncExternalStore(subscribeHapticSetting, needsNativeSwitchHaptics);
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  if (!enabled) return null;

  const onTouchStart = (e: TouchEvent) => {
    const p = e.touches[0];
    start.current = p ? { x: p.clientX, y: p.clientY } : null;
    moved.current = false;
  };
  const onTouchMove = (e: TouchEvent) => {
    const p = e.touches[0];
    if (!p || !start.current) return;
    if (Math.hypot(p.clientX - start.current.x, p.clientY - start.current.y) > MOVE_TOLERANCE_PX) moved.current = true;
  };
  const onClick = (e: MouseEvent) => {
    if (moved.current) {
      moved.current = false;
      e.stopPropagation();
      return;
    }
    markNativeTick();
  };

  return (
    <input
      type="checkbox"
      // Attribut propre à Safari, inconnu des types React.
      {...{ switch: "" }}
      className="haptic-tap"
      aria-hidden="true"
      tabIndex={-1}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onClick={onClick}
      // Ne doit jamais passer pour une modification du formulaire autour.
      onChange={(e) => e.stopPropagation()}
    />
  );
}
