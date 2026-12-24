import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValue, useTransform, useIsPresent, animate } from "motion/react";
import type { RefObject, TouchEvent } from "react";
import { SPRING_CLOSE, pulledSheetExit } from "../constants/motion";

/* ------------------------------------------------------------------ */
/*  "TIRER POUR FERMER" — version Framer Motion de useSwipeToDismiss.js */
/*  (retiré : ce hook le remplace partout, voir git log pour l'ancienne */
/*  implémentation 100% CSS/JS maison — reprise ici quasi telle quelle    */
/*  pour la RECONNAISSANCE du geste, voir plus bas, seul le RENDU change   */
/*  vraiment : `y.set()` — une MotionValue Framer — au lieu d'un useState  */
/*  redessinant tout à chaque pixel).                                      */
/*                                                                          */
/*  RÉGRESSION CORRIGÉE (bug réel, jamais détecté avant la mise en          */
/*  production) : une première réécriture Framer de ce hook reposait sur     */
/*  le geste "pan" (onPanStart/onPan/onPanEnd), délibérément passif — jamais   */
/*  preventDefault() — pour ne jamais gêner le défilement natif du contenu.     */
/*  Testée uniquement à la souris (Playwright `page.mouse`, qui génère de        */
/*  vrais PointerEvent mais ne passe JAMAIS par l'arbitrage tactile natif du       */
/*  navigateur) : ça marchait très bien. Sur un vrai écran tactile en revanche,     */
/*  `.modal`/`.grimoire-page` porte `touch-action: pan-y` (pour le défilement        */
/*  natif du contenu) — et un navigateur qui voit ce `touch-action` tranche EN        */
/*  FAVEUR DU DÉFILEMENT NATIF dès le premier `touchmove`, quoi que fasse le JS :       */
/*  il annule alors le suivi de pointeur de Framer via un `pointercancel` (vérifié :     */
/*  tous les `touchmove` suivants deviennent `cancelable: false`). Le geste de           */
/*  fermeture se voyait donc interrompu après quelques pixels et repartait en             */
/*  ressort vers 0 — jamais assez pour déclencher la fermeture. Un remplacement            */
/*  par `drag`+`dragControls` (censé, à la différence de "pan", prendre la main sur         */
/*  le geste) a été tenté ensuite mais n'a RIEN changé : `touch-action: pan-y` est            */
/*  une décision prise par le compositeur du navigateur dès le premier `touchmove`             */
/*  (avant même qu'aucun JS ne s'exécute) — aucune API Framer ne peut la contourner              */
/*  après coup, quel que soit le système de geste utilisé par-dessus.                              */
/*                                                                                                     */
/*  D'où le retour à des écouteurs tactiles NATIFS (onTouchStart/onTouchMove/onTouchEnd,               */
/*  exactement comme l'ancien hook) plutôt qu'un système de geste Framer : le seul                       */
/*  moyen fiable de gagner cet arbitrage est de POSITIVEMENT faire basculer                                */
/*  `touch-action` sur CET ÉLÉMENT à "none" dès que le tirage vers le bas est confirmé                      */
/*  (verrouillage d'axe à 8px, voir AXIS_LOCK_THRESHOLD_PX) — suffisamment tôt pour                           */
/*  gagner de vitesse le seuil de "commit" du navigateur — plutôt que d'espérer          */
/*  qu'un système de geste plus haut niveau y parvienne à notre place.               */
/*                                                                                                     */
/*  IPHONE : UN SEUL MOUVEMENT À LA FOIS. React pose ses écouteurs "touchmove" en mode passif : un       */
/*  preventDefault() dans onTouchMove n'a donc AUCUN effet, et Safari ignore un changement de              */
/*  `touch-action` en cours de geste. Le contenu faisait alors son propre rebond PENDANT que la feuille      */
/*  descendait : le texte allait plus vite que la feuille. D'où l'écouteur natif non passif posé sur la       */
/*  zone qui défile, et une décision unique, prise au TOUT PREMIER mouvement (après, Safari a déjà lancé son   */
/*  défilement et ne le rend plus) : soit la feuille suit le doigt, soit le contenu défile, jamais les deux.    */
const AXIS_LOCK_THRESHOLD_PX = 8;
const DISMISS_DISTANCE_PX = 100;
// L'ancien hook mesurait une vitesse en px/ms (0.6) ; Framer exprime la
// sienne en px/s (info.velocity) — même seuil, juste convertie.
const DISMISS_VELOCITY_PX_PER_S = 600;

interface UseDismissibleSheetOptions {
  scrollRef?: RefObject<HTMLElement | null>;
  disabled?: boolean;
}

type GestureOwner = "undecided" | "sheet" | "content";

// Une zone défilante imbriquée (liste, champ de texte long...) déjà descendue
// garde la main : tirer vers le bas doit d'abord la faire remonter. De même une
// poignée (touch-action: none) gère elle-même son geste : la ligne d'ingrédient
// suivait le doigt PENDANT que la feuille descendait, donc deux fois trop vite.
function hasOwnGesture(target: EventTarget | null, limit: HTMLElement | null): boolean {
  for (let el = target instanceof Element ? target : null; el && el !== limit; el = el.parentElement) {
    if (el.scrollTop > 0 || getComputedStyle(el).touchAction === "none") return true;
  }
  return false;
}

export default function useDismissibleSheet(onDismiss: () => void, { scrollRef, disabled = false }: UseDismissibleSheetOptions = {}) {
  const y = useMotionValue(0);
  // Estompe le CONTENU pendant le tirage (jamais la feuille elle-même, ni
  // son fond) — inconditionnel, à l'appelant de s'en servir ou non (voir
  // `contentStyle` plus bas, à étaler sur un DIV ENVELOPPANT LE CONTENU).
  // PAS posé dans `panHandlers.style` à côté de `y` : "opacity" y est déjà
  // la cible de l'animation d'entrée/sortie de la feuille elle-même
  // (MODAL_SHEET_MOTION, src/constants/motion.js) — une valeur DÉRIVÉE
  // (useTransform) sur cette même clé viendrait se battre avec elle. `y`
  // seul n'a pas ce problème : une MotionValue "brute" (useMotionValue, pas
  // useTransform) qu'on anime PAR-DESSUS avec `animate`/`exit` est un usage
  // prévu et documenté de Framer Motion (pas une valeur calculée en
  // continu comme celle-ci) — d'où pourquoi la feuille entière ne peut pas
  // s'estomper pendant le tirage ici (l'ancien hook le permettait via une
  // option `fade`, retirée : un seul appelant s'en servait, voir
  // SecretSettingsModal.jsx, qui utilise désormais `contentStyle` comme les
  // autres — différence visuelle mineure, la feuille garde son propre fond
  // opaque pendant le tirage au lieu de laisser transparaître la page
  // derrière).
  const contentOpacity = useTransform(y, [0, 300], [1, 0.4]);

  const startXRef = useRef(0);
  const startYRef = useRef<number | null>(null);
  const ownerRef = useRef<GestureOwner>("undecided");
  const draggingRef = useRef(false);
  // Deux derniers échantillons (position + horodatage) : sert à calculer une
  // vitesse INSTANTANÉE au relâchement (celle du tout dernier mouvement), pas
  // une moyenne depuis le début du geste — un "flick" rapide doit fermer la
  // modale même si la distance totale tirée reste sous le seuil.
  const prevSampleRef = useRef<{ y: number; time: number }>({ y: 0, time: 0 });
  const lastSampleRef = useRef<{ y: number; time: number }>({ y: 0, time: 0 });
  // `touch-action` posé directement sur l'élément, PAS via un état React : un
  // re-rendu au début du tirage faisait croire aux lignes déplaçables
  // (Reorder.Item, animées à chaque changement de position) qu'elles avaient
  // bougé avec la feuille, elles la suivaient alors avec 20 à 40 px de retard.
  const sheetElRef = useRef<HTMLElement | null>(null);
  const setDragging = (dragging: boolean) => {
    draggingRef.current = dragging;
    if (sheetElRef.current) sheetElRef.current.style.touchAction = dragging ? "none" : "";
  };
  // Fermée en tirant : sortie tout droit vers le bas (pulledSheetExit). Si la
  // feuille est finalement restée (modifications non enregistrées à confirmer),
  // elle revient en place ; le court délai laisse le parent la retirer.
  const [pulledAway, setPulledAway] = useState(false);
  const isPresent = useIsPresent();
  useEffect(() => {
    if (!pulledAway || !isPresent) return undefined;
    const timer = setTimeout(() => {
      setPulledAway(false);
      animate(y, 0, SPRING_CLOSE);
    }, 80);
    return () => clearTimeout(timer);
  }, [pulledAway, isPresent, y]);

  const atScrollTop = useCallback(() => {
    const el = scrollRef && scrollRef.current;
    return !el || el.scrollTop <= 0;
  }, [scrollRef]);

  // Appelée par l'écouteur natif ET par celui de React : seul le premier
  // mouvement du geste décide, les appels suivants relisent la réponse.
  const decideOwner = useCallback((clientX: number, clientY: number, target: EventTarget | null): GestureOwner => {
    if (ownerRef.current !== "undecided" || startYRef.current == null) return ownerRef.current;
    const dx = clientX - startXRef.current;
    const dy = clientY - startYRef.current;
    if (dx === 0 && dy === 0) return "undecided";
    const scroller = scrollRef?.current ?? null;
    const pullsDown = dy > 0 && dy >= Math.abs(dx);
    ownerRef.current = pullsDown && atScrollTop() && !hasOwnGesture(target, scroller) ? "sheet" : "content";
    return ownerRef.current;
  }, [atScrollTop, scrollRef]);

  // Écouteur natif non passif (voir le commentaire de tête). Posé avant tout
  // contact : Safari ignore un écouteur ajouté pendant le geste. Sans liste de
  // dépendances car la zone peut n'apparaître qu'à un rendu suivant, mais
  // reposé seulement si l'élément change (jamais en plein geste).
  const blockNativeScroll = useCallback((event: globalThis.TouchEvent) => {
    const t = event.touches[0];
    if (!t || startYRef.current == null) return;
    if (decideOwner(t.clientX, t.clientY, event.target) === "sheet" && event.cancelable) event.preventDefault();
  }, [decideOwner]);
  const listenedRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = scrollRef?.current ?? null;
    if (el === listenedRef.current) return;
    listenedRef.current?.removeEventListener("touchmove", blockNativeScroll);
    el?.addEventListener("touchmove", blockNativeScroll, { passive: false });
    listenedRef.current = el;
  });
  useEffect(() => () => {
    listenedRef.current?.removeEventListener("touchmove", blockNativeScroll);
    listenedRef.current = null;
  }, [blockNativeScroll]);

  const recordSample = (clientY: number) => {
    prevSampleRef.current = lastSampleRef.current;
    lastSampleRef.current = { y: clientY, time: Date.now() };
  };

  const reset = () => {
    startYRef.current = null;
    ownerRef.current = "undecided";
    setDragging(false);
  };

  const handleTouchStart = (event: TouchEvent) => {
    if (disabled) return;
    const t = event.touches && event.touches[0];
    if (!t) return;
    // Fenêtre ouverte PAR-DESSUS (portail) : React fait remonter ses touchers
    // jusqu'ici, mais ce geste ne concerne pas cette feuille.
    if (!event.currentTarget.contains(event.target as Node)) return;
    sheetElRef.current = event.currentTarget as HTMLElement;
    startXRef.current = t.clientX;
    startYRef.current = t.clientY;
    ownerRef.current = "undecided";
    draggingRef.current = false;
    prevSampleRef.current = { y: t.clientY, time: Date.now() };
    lastSampleRef.current = prevSampleRef.current;
  };

  const handleTouchMove = (event: TouchEvent) => {
    if (disabled || startYRef.current == null) return;
    const t = event.touches && event.touches[0];
    if (!t) return;
    const dy = t.clientY - startYRef.current;

    if (decideOwner(t.clientX, t.clientY, event.target) !== "sheet") {
      recordSample(t.clientY);
      return;
    }

    if (!draggingRef.current) {
      // Pas encore confirmé : sous le seuil, ou pas au sommet du scroll — on
      // ne touche à rien, le scroll natif (ou l'immobilité d'un appui) se
      // déroule normalement.
      if (dy < AXIS_LOCK_THRESHOLD_PX || !atScrollTop()) {
        recordSample(t.clientY);
        return;
      }
      setDragging(true);
    }

    if (!atScrollTop()) {
      // Le contenu a défilé entre-temps (ex. remonté puis re-tiré) : on
      // abandonne proprement et on laisse le scroll natif reprendre la main.
      y.set(0);
      reset();
      return;
    }

    recordSample(t.clientY);

    if (dy <= 0) {
      y.set(0);
      return;
    }

    // Tirage vers le bas confirmé depuis le sommet : on prend la main sur CE
    // geste précis (voir le commentaire de fichier). `stopPropagation` évite
    // aussi de faire remonter le geste vers un éventuel ancêtre React (ex. le
    // swipe de semaine du Planning) — les modales sont montées via
    // createPortal dans <body>, mais React fait remonter ses événements
    // synthétiques le long de l'arbre REACT (pas du DOM) à travers les
    // portails.
    event.stopPropagation();
    y.set(dy);
  };

  const handleTouchEnd = (event?: TouchEvent) => {
    if (disabled) return;
    const wasDragging = draggingRef.current;
    const distance = y.get();
    const { y: prevY, time: prevTime } = prevSampleRef.current;
    const { y: lastY, time: lastTime } = lastSampleRef.current;
    const elapsed = Math.max(1, lastTime - prevTime);
    const velocity = Math.max(0, ((lastY - prevY) / elapsed) * 1000); // px/s
    reset();

    if (!wasDragging) return;

    const shouldDismiss = distance > DISMISS_DISTANCE_PX || velocity > DISMISS_VELOCITY_PX_PER_S;
    if (shouldDismiss) {
      // Empêche toute inertie de défilement résiduelle que le navigateur
      // pourrait vouloir appliquer à ce relâchement précis (même l'ancien
      // hook 100% maison le faisait ici).
      if (event && event.cancelable) event.preventDefault();
      // Pas d'animation manuelle ici : `onDismiss` retire ce composant de son
      // parent, et son `exit` (pulledSheetExit) prend le relais en repartant de
      // LA VALEUR ACTUELLE de `y`, puisque c'est la même MotionValue.
      // Lâchée en plein mouvement, la dernière position n'est pas encore à
      // l'écran : posée tout de suite, sinon le re-rendu de la fermeture
      // redonne aux lignes déplaçables le retard décrit à `setDragging`.
      if (sheetElRef.current) sheetElRef.current.style.transform = `translateY(${distance}px)`;
      setPulledAway(true);
      onDismiss();
    } else {
      animate(y, 0, SPRING_CLOSE);
    }
  };

  return {
    // À étaler sur le <motion.div> de la feuille elle-même (celui qui a déjà
    // `initial`/`animate`/`exit`, voir MODAL_SHEET_MOTION) — jamais sur un
    // enfant : ces écouteurs doivent être posés directement sur l'élément qui
    // doit suivre le doigt.
    panHandlers: {
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: handleTouchEnd,
      style: { y },
      ...(pulledAway ? { exit: pulledSheetExit() } : {}),
    },
    // Optionnel — à étaler sur un <motion.div> ENVELOPPANT le contenu
    // (jamais la feuille elle-même) si cette modale doit estomper son
    // contenu pendant le tirage. Ignoré (mais inoffensif) si non utilisé.
    contentStyle: { opacity: contentOpacity },
    y,
    /** Vrai pendant un tirage confirmé (à lire dans un geste, pas au rendu). */
    isPulling: () => draggingRef.current,
  };
}
