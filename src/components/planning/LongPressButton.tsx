import type { ButtonHTMLAttributes } from "react";
import useLongPress from "../../hooks/useLongPress";

const LONG_PRESS_DURATION_MS = 500;

interface LongPressButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onTap: () => void;
  onLongPress: () => void;
}

/* Bouton à deux gestes du plan (titre, en-tête d'un jour) : un appui simple,
   un appui long. Un composant à part car useLongPress s'utilise une fois par
   élément, or les jours sont rendus dans une boucle. */
export default function LongPressButton({ onTap, onLongPress, className = "", children, ...rest }: LongPressButtonProps) {
  const press = useLongPress<HTMLButtonElement>(onLongPress, LONG_PRESS_DURATION_MS);
  return (
    <button
      type="button"
      {...rest}
      ref={press.ref}
      className={`${className} long-press-btn press-anim press-${press.pressState}`}
      {...press.handlers}
      onClick={() => { if (!press.wasLongPress()) onTap(); }}
    >
      {children}
    </button>
  );
}
