import type { ButtonHTMLAttributes } from "react";
import { X } from "lucide-react";
import { triggerHaptic } from "../../utils/haptics";
import HapticTap from "./HapticTap";

interface CloseButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: number;
}

/** La croix « Fermer » de toutes les fenêtres, avec son retour tactile. */
export default function CloseButton({ size = 20, onClick, ...rest }: CloseButtonProps) {
  return (
    <button type="button" className="modal-close" onClick={(e) => { triggerHaptic(10); onClick?.(e); }} {...rest}>
      <X size={size} />
      <HapticTap />
    </button>
  );
}
