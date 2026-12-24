import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import RecipeForm from "../RecipeForm";
import { LanguageProvider } from "../../../contexts/LanguageContext";
import { markRecipeSealed, useSealedPulse, SEAL_PULSE_MS } from "../form/createAnimations";
import type { Recipe } from "../../../hooks/useRecipes";

/* ------------------------------------------------------------------ */
/*  Cachet de cire (enregistrement) : voir components/recipe/form/createAnimations.ts.   */
/* ------------------------------------------------------------------ */

vi.mock("../../../utils/nutriscoreClient", () => ({ fetchNutriscoreGrade: vi.fn(async () => "b") }));
vi.mock("../../../utils/audioUtils", () => ({ playSuccessSound: vi.fn() }));

// « Réduire les animations » simulé : jsdom n'a pas de matchMedia.
let reducedMotion = false;
vi.mock("motion/react", async () => {
  const actual = await vi.importActual<typeof import("motion/react")>("motion/react");
  return { ...actual, useReducedMotion: () => reducedMotion };
});

beforeEach(() => { reducedMotion = false; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const RECIPE = {
  id: "r1",
  title: "Crêpes",
  category: "Sucré",
  time: 20,
  servings: 4,
  carbs: null, calories: null, protein: null, fat: null,
  notes: null,
  illustrationKey: "crepes",
  favorite: false,
  ingredients: [{ qty: 250, unit: "g", name: "farine" }],
  steps: ["Mélanger"],
  nutriscoreGrade: "c",
} as unknown as Recipe;

function renderForm(props: Partial<Parameters<typeof RecipeForm>[0]> = {}) {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <LanguageProvider language="fr">
      <RecipeForm onSave={onSave} onClose={onClose} onDelete={vi.fn()} {...props} />
    </LanguageProvider>
  );
  return { onSave, onClose };
}

describe("enregistrement au cachet de cire", () => {
  it("onSave part tout de suite, le sceau tombe, la feuille se ferme ensuite", async () => {
    const { onSave, onClose } = renderForm({ initialRecipe: RECIPE });
    fireEvent.click(screen.getByText("Enregistrer les modifications"));
    // Le sceau est posé dès l'appui, avant même la fin de l'enregistrement.
    expect(document.querySelector(".wax-seal-stage")).not.toBeNull();
    expect(document.querySelector(".wax-seal-stage")?.getAttribute("aria-hidden")).toBe("true");
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    // Enregistré, mais la feuille attend la fin du sceau pour se refermer.
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), { timeout: 2500 });
  });

  it("« Réduire les animations » : pas de sceau, fermeture immédiate", async () => {
    reducedMotion = true;
    const { onSave, onClose } = renderForm({ initialRecipe: RECIPE });
    fireEvent.click(screen.getByText("Enregistrer les modifications"));
    expect(document.querySelector(".wax-seal-stage")).toBeNull();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("la carte enregistrée reçoit le halo doré, puis le perd", () => {
    vi.useFakeTimers();
    try {
      function Probe({ id }: { id: string }) {
        return <span data-testid={id}>{useSealedPulse(id) ? "on" : "off"}</span>;
      }
      render(<><Probe id="a" /><Probe id="b" /></>);
      act(() => markRecipeSealed("a"));
      expect(screen.getByTestId("a").textContent).toBe("on");
      expect(screen.getByTestId("b").textContent).toBe("off");
      act(() => { vi.advanceTimersByTime(SEAL_PULSE_MS + 10); });
      expect(screen.getByTestId("a").textContent).toBe("off");
    } finally {
      vi.useRealTimers();
    }
  });
});
