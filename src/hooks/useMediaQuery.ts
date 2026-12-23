import { useCallback, useSyncExternalStore } from "react";

/** Vrai tant que l'écran correspond à la requête CSS, suivi en direct (fenêtre redimensionnée). */
export default function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const mq = window.matchMedia?.(query);
    mq?.addEventListener("change", onChange);
    return () => mq?.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => !!window.matchMedia?.(query)?.matches);
}
