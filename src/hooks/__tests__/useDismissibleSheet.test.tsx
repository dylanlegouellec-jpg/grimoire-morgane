import { useEffect, useRef } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, createEvent, waitFor } from "@testing-library/react";
import useDismissibleSheet from "../useDismissibleSheet";

/* Tirer une fenêtre vers le bas : soit la feuille suit le doigt, soit son
   contenu défile, jamais les deux (sur iPhone, le texte allait plus vite que
   la feuille). */

let sheetY = () => 0;
const onRender = vi.fn();

function Sheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const sheet = useDismissibleSheet(onClose, { scrollRef: ref });
  const { y } = sheet;
  useEffect(() => { sheetY = () => y.get(); }, [y]);
  useEffect(() => { onRender(); });
  const { onTouchStart, onTouchMove, onTouchEnd } = sheet.panHandlers;
  return (
    <div ref={ref} data-testid="sheet" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      <div data-testid="inner"><p data-testid="text">texte</p></div>
    </div>
  );
}

function setup() {
  const onClose = vi.fn();
  render(<Sheet onClose={onClose} />);
  const text = screen.getByTestId("text");
  const start = () => fireEvent.touchStart(text, { touches: [{ clientX: 100, clientY: 100 }] });
  // Renvoie vrai si le défilement natif a été bloqué.
  const move = (x: number, y: number) => {
    const e = createEvent.touchMove(text, { touches: [{ clientX: x, clientY: y }], cancelable: true });
    fireEvent(text, e);
    return e.defaultPrevented;
  };
  return { onClose, start, move, end: () => fireEvent.touchEnd(text) };
}

afterEach(cleanup);

describe("useDismissibleSheet", () => {
  it("en haut du contenu : bloque le défilement dès le premier pixel et ferme", () => {
    const { onClose, start, move, end } = setup();
    start();
    expect(move(100, 102)).toBe(true);
    expect(move(100, 260)).toBe(true);
    expect(sheetY()).toBe(160);
    end();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("aucun re-rendu pendant le tirage (les lignes déplaçables prenaient du retard sur la feuille)", () => {
    const { start, move } = setup();
    onRender.mockClear();
    start();
    move(100, 130);
    move(100, 180);
    expect(sheetY()).toBe(80);
    expect(screen.getByTestId("sheet").style.touchAction).toBe("none");
    expect(onRender).not.toHaveBeenCalled();
  });

  it("contenu déjà descendu : il défile seul, la feuille ne bouge pas, même arrivé en haut", () => {
    const { onClose, start, move, end } = setup();
    const sheet = screen.getByTestId("sheet");
    sheet.scrollTop = 50;
    start();
    expect(move(100, 110)).toBe(false);
    sheet.scrollTop = 0;
    expect(move(100, 300)).toBe(false);
    expect(sheetY()).toBe(0);
    end();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("vers le haut ou de côté : laisse faire le navigateur", () => {
    const { start, move, end } = setup();
    start();
    expect(move(100, 90)).toBe(false);
    end();
    start();
    expect(move(120, 105)).toBe(false);
    expect(sheetY()).toBe(0);
  });

  it("poignée d'une ligne (touch-action: none) : la feuille ne descend pas avec elle", () => {
    const { start, move } = setup();
    const real = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((el) =>
      (el === screen.getByTestId("text") ? { touchAction: "none" } : real(el)) as CSSStyleDeclaration);
    start();
    expect(move(100, 200)).toBe(false);
    expect(sheetY()).toBe(0);
    spy.mockRestore();
  });

  it("feuille gardée ouverte après le tirage (confirmation demandée) : elle revient en place", async () => {
    const { onClose, start, move, end } = setup();
    start();
    move(100, 300);
    end();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sheetY()).toBe(200);
    await waitFor(() => expect(sheetY()).toBeLessThan(5), { timeout: 3000 });
  });

  it("liste intérieure déjà descendue : elle garde la main", () => {
    const { start, move } = setup();
    screen.getByTestId("inner").scrollTop = 30;
    start();
    expect(move(100, 200)).toBe(false);
    expect(sheetY()).toBe(0);
  });
});
