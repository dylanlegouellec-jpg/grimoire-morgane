import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useReducedMotion } from "motion/react";
import { TAB_EXIT_MS } from "../constants/motion";
import useExitThenSwitch from "./useExitThenSwitch";

/* ------------------------------------------------------------------ */
/*  Navigation entre les onglets de l'écran principal (AppShell) :       */
/*  onglet demandé et onglet affiché (sortie en fondu puis entrée), retour en haut de page à la bascule, et préchargement   */
/*  des onglets chargés à la demande. Sorti d'AppShell.tsx tel quel.        */
/* ------------------------------------------------------------------ */
export default function useTabNavigation(appContentRef: RefObject<HTMLElement | null>) {
  // `tab` : l'onglet DEMANDÉ (la pastille de la barre du bas glisse tout de
  // suite). `shownTab` : l'onglet réellement affiché, en retard de TAB_EXIT_MS
  // pour laisser le contenu actuel se fondre avant que le nouveau n'entre
  // (voir hooks/useExitThenSwitch.ts, et .tab-exit dans shell.css) — même
  // bascule en deux temps que les filtres de recettes. Tout ce qui s'affiche
  // DANS la page (barre de recherche, filtres, contenu de l'onglet) suit
  // `shownTab` ; seuls la barre de navigation, le tutoriel et le geste de
  // balayage restent sur `tab`.
  const [tab, setTab] = useState("recettes");
  const prefersReducedMotion = useReducedMotion();
  const { shown: shownTab, exiting: tabExiting } = useExitThenSwitch(tab, TAB_EXIT_MS, Boolean(prefersReducedMotion));
  // Position de défilement de chaque onglet : les onglets restent en mémoire
  // (<Activity>, voir AppShell), on retrouve donc aussi l'endroit où on en
  // était. Notée au moment où on QUITTE l'onglet (dans changeTab, avant que la
  // page ne change de hauteur), pour l'onglet réellement affiché.
  const shownTabRef = useRef(shownTab);
  shownTabRef.current = shownTab;
  const scrollPositionsRef = useRef<Record<string, { page: number; content: number }>>({});
  // Applique la position de l'onglet À LA BASCULE (le contenu est alors déjà
  // fondu, donc le saut ne se voit pas) : en haut pour un onglet jamais vu,
  // sinon là où on l'avait laissé. Sans ça, depuis un onglet défilé vers un
  // onglet plus court, le navigateur recalait lui-même le défilement d'un
  // coup, en plein milieu de la transition (mesuré : 600 -> 203 px). En
  // paysage, c'est .app-content qui défile, pas la page. Pas au premier montage.
  const tabScrollMountedRef = useRef(false);
  useLayoutEffect(() => {
    if (!tabScrollMountedRef.current) {
      tabScrollMountedRef.current = true;
      return;
    }
    const saved = scrollPositionsRef.current[shownTab];
    window.scrollTo(0, saved ? saved.page : 0);
    if (appContentRef.current) appContentRef.current.scrollTop = saved ? saved.content : 0;
  }, [shownTab, appContentRef]);
  // Précharge les trois onglets chargés à la demande (Plan, Frigo, Courses)
  // peu après le lancement, hors du chemin critique : sans ça, le premier
  // changement d'onglet montrait la baguette de chargement entre la sortie du
  // contenu actuel et l'entrée du nouveau, le temps de récupérer son chunk. Un
  // chunk déjà importé ici est servi tout de suite à React.lazy. Aucun octet
  // de plus à télécharger au final : la PWA précache déjà tous les chunks.
  useEffect(() => {
    const timer = setTimeout(() => {
      void import("../components/planning/PlanningView");
      void import("../components/fridge/FridgeView");
      void import("../components/shopping/ShoppingView");
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  const changeTab = useCallback((nextKey: string) => {
    if (nextKey !== shownTabRef.current) {
      scrollPositionsRef.current[shownTabRef.current] = {
        page: window.scrollY,
        content: appContentRef.current ? appContentRef.current.scrollTop : 0,
      };
    }
    setTab(nextKey);
  }, [appContentRef]);

  return { tab, shownTab, tabExiting, changeTab };
}
