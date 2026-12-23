import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import SecretSettingsModal from "../SecretSettingsModal";

/* Ordinateur : une fenêtre à deux volets. Téléphone : une feuille par réglage. */
function renderSettings(isDesktop: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: isDesktop && query.includes("min-width"), addEventListener: () => {}, removeEventListener: () => {} }));
  const props = { recipeSort: "recent", pressDuration: 750, theme: "light", language: "fr", textSize: "normal", navOpacity: 0, heroTreatment: "none", iconStyle: "grimoire", user: null, households: [], recipes: [], connectionStatus: "online", onClose: vi.fn() };
  render(<SecretSettingsModal {...(props as unknown as ComponentProps<typeof SecretSettingsModal>)} />);
}
const rows = () => document.querySelectorAll<HTMLButtonElement>(".ios-row");
const pane = () => document.querySelector(".settings-desktop-pane");

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("SecretSettingsModal", () => {
  it("ordinateur : le réglage choisi s'affiche à côté du menu, sans seconde fenêtre", () => {
    renderSettings(true);
    const first = pane()?.querySelector("h2")?.textContent;
    expect(first).toBeTruthy();
    expect(rows()[0].getAttribute("aria-current")).toBe("page");
    fireEvent.click(rows()[1]);
    expect(pane()?.querySelector("h2")?.textContent).not.toBe(first);
    expect(rows()[1].getAttribute("aria-current")).toBe("page");
    expect(document.querySelectorAll("[role='dialog']")).toHaveLength(1);
  });

  it("téléphone : le réglage s'ouvre dans sa propre feuille, avec un bouton retour", () => {
    renderSettings(false);
    expect(pane()).toBeNull();
    fireEvent.click(rows()[1]);
    expect(document.querySelectorAll("[role='dialog']")).toHaveLength(2);
    expect(document.querySelector(".modal-back")).not.toBeNull();
  });
});
