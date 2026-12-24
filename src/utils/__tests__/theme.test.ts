import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { applyTheme, overrideStatusBarColor, refreshStatusBarColor, watchSystemTheme, SYSTEM_THEME_SETTLE_MS } from "../theme";

// applyTheme()/overrideStatusBarColor()/refreshStatusBarColor() garantissent
// tous les trois qu'une seule balise <meta name="theme-color"> existe à la
// fois (voir leurs commentaires respectifs, theme.ts) — cast direct plutôt
// qu'un narrowage répété à chaque appel dans ce fichier.
function themeColorMeta(): HTMLMetaElement | null {
  return document.querySelector('meta[name="theme-color"]');
}

/* ------------------------------------------------------------------ */
/*  RÉGRESSION : "en haut de mon écran c'est pas la même teinte" — la      */
/*  balise <meta name="theme-color"> (utilisée par iOS/Android pour         */
/*  colorer la barre d'état d'une PWA installée) restait figée à sa           */
/*  valeur statique d'index.html, sans jamais suivre le thème réellement       */
/*  appliqué — ni au changement clair/sombre, ni quand ce choix diverge du      */
/*  thème système (ex. "Sombre" choisi explicitement sur un appareil resté       */
/*  en clair). applyTheme() doit désormais corriger cette balise à chaque         */
/*  appel, vers la même couleur que --parchment pour le thème résolu.             */
/* ------------------------------------------------------------------ */

describe("applyTheme — synchronise <meta name=\"theme-color\">", () => {
  beforeEach(() => {
    document.head.innerHTML = '<meta name="theme-color" content="#f1e6c8">';
    document.documentElement.removeAttribute("data-theme");
  });
  afterEach(() => {
    document.head.innerHTML = "";
  });

  it("pose la couleur claire pour le thème 'light'", () => {
    applyTheme("light");
    expect(themeColorMeta()!.content).toBe("#f1e6c8");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("pose la couleur sombre pour le thème 'dark', même si le système reste clair", () => {
    applyTheme("dark");
    expect(themeColorMeta()!.content).toBe("#1c1917");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("ne casse rien si la balise <meta name=\"theme-color\"> est absente", () => {
    document.head.innerHTML = "";
    expect(() => applyTheme("dark")).not.toThrow();
  });

  it("remplace le nœud <meta> plutôt que de muter son attribut en place (repli iOS PWA)", () => {
    const before = themeColorMeta();
    applyTheme("dark");
    const after = themeColorMeta();
    expect(after).not.toBe(before);
    expect(after!.content).toBe("#1c1917");
    expect(document.querySelectorAll('meta[name="theme-color"]').length).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
/*  RÉGRESSION : mode cuisine (CookMode.jsx) toujours sombre quel que      */
/*  soit le thème choisi — mais peint son propre fond en style inline,      */
/*  sans jamais passer par applyTheme(). La balise <meta theme-color>        */
/*  restait donc au thème réel (souvent clair) pendant que l'écran            */
/*  affichait un fond sombre : la barre d'état d'une PWA installée ne          */
/*  correspondait à rien de visible. overrideStatusBarColor() permet à un       */
/*  tel écran d'imposer sa propre teinte, à charge pour lui de restaurer         */
/*  le vrai thème (via applyTheme) à sa fermeture.                                */
/* ------------------------------------------------------------------ */
describe("overrideStatusBarColor — impose une teinte hors du thème réel", () => {
  beforeEach(() => {
    document.head.innerHTML = '<meta name="theme-color" content="#f1e6c8">';
  });
  afterEach(() => {
    document.head.innerHTML = "";
  });

  it("pose la couleur demandée sur la balise <meta theme-color>", () => {
    overrideStatusBarColor("#2c221e");
    expect(themeColorMeta()!.content).toBe("#2c221e");
  });

  it("remplace le nœud <meta>, comme applyTheme() (repli iOS PWA)", () => {
    const before = themeColorMeta();
    overrideStatusBarColor("#2c221e");
    const after = themeColorMeta();
    expect(after).not.toBe(before);
    expect(document.querySelectorAll('meta[name="theme-color"]').length).toBe(1);
  });

  it("ne casse rien si la balise <meta name=\"theme-color\"> est absente", () => {
    document.head.innerHTML = "";
    expect(() => overrideStatusBarColor("#2c221e")).not.toThrow();
  });
});

/* ------------------------------------------------------------------ */
/*  RÉGRESSION (4e round) : mesuré par capture vidéo — l'ouverture           */
/*  d'UNE SEULE modale standard (juste son voile semi-transparent, sans      */
/*  aucun changement de thème) suffit à faire "geler" la barre d'état sur      */
/*  la teinte assombrie par ce voile ; elle ignore ensuite toute nouvelle       */
/*  valeur de <meta theme-color>. refreshStatusBarColor() réaffiche la           */
/*  couleur DÉJÀ déclarée (sans la recalculer) pour forcer iOS à la               */
/*  redessiner, sans jamais risquer d'écraser une teinte posée par ailleurs        */
/*  (ex. le mode cuisine, CookMode.jsx).                                            */
/* ------------------------------------------------------------------ */
describe("refreshStatusBarColor — réaffiche la couleur déjà déclarée", () => {
  beforeEach(() => {
    document.head.innerHTML = '<meta name="theme-color" content="#2c221e">';
  });
  afterEach(() => {
    document.head.innerHTML = "";
  });

  it("conserve la valeur actuelle de la balise <meta theme-color>", () => {
    refreshStatusBarColor();
    expect(themeColorMeta()!.content).toBe("#2c221e");
  });

  it("remplace tout de même le nœud <meta> (repli iOS PWA)", () => {
    const before = themeColorMeta();
    refreshStatusBarColor();
    const after = themeColorMeta();
    expect(after).not.toBe(before);
    expect(document.querySelectorAll('meta[name="theme-color"]').length).toBe(1);
  });

  it("ne casse rien si la balise <meta name=\"theme-color\"> est absente", () => {
    document.head.innerHTML = "";
    expect(() => refreshStatusBarColor()).not.toThrow();
  });
});

describe("watchSystemTheme — ignore les faux changements d'iOS au passage en arrière-plan", () => {
  let dark = true;
  let fire = () => {};
  const setHidden = (hidden: boolean) => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(hidden ? "hidden" : "visible");
    document.dispatchEvent(new Event("visibilitychange"));
  };
  const setSystem = (value: boolean) => { dark = value; fire(); };
  beforeEach(() => {
    vi.useFakeTimers();
    dark = true;
    vi.stubGlobal("matchMedia", () => ({
      get matches() { return dark; },
      addEventListener: (_: string, fn: () => void) => { fire = fn; },
      removeEventListener: () => { fire = () => {}; },
    }));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("photo claire puis sombre, app cachée ou juste revenue : rien ne change", () => {
    const onChange = vi.fn();
    const stop = watchSystemTheme(onChange);
    setHidden(true);
    setSystem(false);
    vi.advanceTimersByTime(1000);
    setHidden(false);
    vi.advanceTimersByTime(100);
    setSystem(true);
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
    stop();
  });

  it("vrai changement du système, app ouverte ou pendant son absence : suivi", () => {
    const onChange = vi.fn();
    const stop = watchSystemTheme(onChange);
    setSystem(false);
    vi.advanceTimersByTime(SYSTEM_THEME_SETTLE_MS);
    expect(onChange).toHaveBeenLastCalledWith("light");
    setHidden(true);
    setSystem(true);
    setHidden(false);
    vi.advanceTimersByTime(SYSTEM_THEME_SETTLE_MS);
    expect(onChange).toHaveBeenLastCalledWith("dark");
    expect(onChange).toHaveBeenCalledTimes(2);
    stop();
  });
});
