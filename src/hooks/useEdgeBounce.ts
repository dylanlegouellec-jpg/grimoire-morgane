import { useEffect } from "react";
import type { RefObject } from "react";
import { animate, type AnimationPlaybackControls } from "motion/react";

/* ------------------------------------------------------------------ */
/*  REBOND EN BUTÉE                                                      */
/*  L'élastique natif de la page est coupé (theme.css) : sur iPhone il     */
/*  décollait TOUTE la page et laissait un vide sombre au-dessus de          */
/*  l'en-tête. Ici seul le contenu bouge, sous l'en-tête et la barre du bas.   */
/*  Écouteurs passifs, jamais de preventDefault : le défilement reste natif.    */
/*  Les fenêtres (réglages, fiche…) gardent leur propre défilement.              */
/* ------------------------------------------------------------------ */
const MAX_PULL_PX = 70;
const SPRING = { type: "spring", stiffness: 260, damping: 24 } as const;
// Arrivée en butée sur l'élan : vitesse minimale, puis vitesse maximale rendue.
const MIN_FLING_PX_S = 500;
const MAX_KICK_PX_S = 1100;
const FLING_WINDOW_MS = 3000;

/** Le contenu suit le doigt de moins en moins, sans dépasser MAX_PULL_PX. */
export function rubberBand(distance: number): number {
  return Math.sign(distance) * MAX_PULL_PX * (1 - Math.exp(-Math.abs(distance) / 160));
}

const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Un transform laissé en place ancrerait les éléments fixes à ce bloc.
const shift = (node: HTMLElement, axis: "X" | "Y", px: number) => {
  node.style.transform = Math.abs(px) < 0.1 ? "" : `translate${axis}(${px}px)`;
};

/** Petit à-coup horizontal : premier ou dernier filtre atteint. */
export function nudgeX(node: HTMLElement, dir: 1 | -1): void {
  if (reducedMotion()) return;
  animate(0, 0, { ...SPRING, velocity: dir * 700, onUpdate: (v) => shift(node, "X", v), onComplete: () => shift(node, "X", 0) });
}

export default function useEdgeBounce(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    let anim: AnimationPlaybackControls | null = null;
    let offset = 0;
    let start: { x: number; y: number } | null = null;
    let anchor: number | null = null; // position du doigt en arrivant en butée
    let lastY = 0;
    let touchEndedAt = -Infinity;
    let scroll = { y: window.scrollY, t: 0, v: 0 };

    const set = (v: number) => { offset = v; shift(node, "Y", v); };
    const release = (velocity = 0) => {
      anim?.stop();
      anim = animate(offset, 0, { ...SPRING, velocity, onUpdate: set, onComplete: () => set(0) });
    };
    // Fenêtre ouverte (page figée) ou glisser-déposer du planning en cours.
    const blocked = () => document.body.style.position === "fixed" || !!document.querySelector(".planning-reorder-banner") || reducedMotion();
    const atTop = () => window.scrollY <= 0;
    const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;

    const onStart = (e: TouchEvent) => {
      const p = e.touches[0];
      start = p && e.touches.length === 1 && !blocked() ? { x: p.clientX, y: p.clientY } : null;
      anchor = null;
      if (p) lastY = p.clientY;
      if (offset) { anim?.stop(); set(0); }
    };
    const onMove = (e: TouchEvent) => {
      const p = e.touches[0];
      if (!start || !p) return;
      const step = p.clientY - lastY;
      lastY = p.clientY;
      if (e.defaultPrevented || e.touches.length !== 1) { start = null; if (offset) release(); return; }
      if (anchor == null) {
        // Seulement un geste vertical qui continue AU-DELÀ du bord.
        if (Math.abs(p.clientY - start.y) <= Math.abs(p.clientX - start.x)) return;
        if (!((step > 0 && atTop()) || (step < 0 && atBottom()))) return;
        anchor = p.clientY - step;
        start.y = Math.sign(step); // sens du tirage
      }
      const pulled = p.clientY - anchor;
      if (Math.sign(pulled) !== start.y) { set(0); start.y = anchor; anchor = null; return; }
      set(rubberBand(pulled));
    };
    const onEnd = () => {
      if (start) touchEndedAt = performance.now();
      start = null;
      anchor = null;
      if (offset) release();
    };
    const onScroll = () => {
      const now = performance.now();
      const y = window.scrollY;
      const dt = now - scroll.t;
      const before = scroll.v;
      const v = dt > 0 && dt < 60 ? ((y - scroll.y) / dt) * 1000 : 0;
      scroll = { y, t: now, v };
      // Seulement sur l'élan d'un vrai geste, jamais un saut fait par l'app.
      if (start || offset || now - touchEndedAt > FLING_WINDOW_MS || Math.abs(before) < MIN_FLING_PX_S || before * v <= 0) return;
      if (!((v < 0 && atTop()) || (v > 0 && atBottom())) || blocked()) return;
      touchEndedAt = -Infinity;
      release(-Math.sign(v) * Math.min(MAX_KICK_PX_S, Math.abs(before)));
    };

    const passive = { passive: true } as AddEventListenerOptions;
    node.addEventListener("touchstart", onStart, passive);
    node.addEventListener("touchmove", onMove, passive);
    node.addEventListener("touchend", onEnd, passive);
    node.addEventListener("touchcancel", onEnd, passive);
    window.addEventListener("scroll", onScroll, passive);
    return () => {
      anim?.stop();
      shift(node, "Y", 0);
      node.removeEventListener("touchstart", onStart);
      node.removeEventListener("touchmove", onMove);
      node.removeEventListener("touchend", onEnd);
      node.removeEventListener("touchcancel", onEnd);
      window.removeEventListener("scroll", onScroll);
    };
  }, [ref]);
}
