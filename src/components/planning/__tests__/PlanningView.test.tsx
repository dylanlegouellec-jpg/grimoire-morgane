import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act, within } from "@testing-library/react";
import PlanningView from "../PlanningView";
import { LanguageProvider } from "../../../contexts/LanguageContext";
import type { MealPlanEntry } from "../../../hooks/useMealPlan";

/* Titre du plan (appui = semaine actuelle, appui long = calendrier) et menu
   d'un jour (appui long = envoi vers les courses). */

const entry = (id: string, date: string, recipeId: string | null) =>
  ({ id, date, mealType: "dejeuner", recipeId, customTitle: recipeId ? null : "Restes", scope: "household" }) as unknown as MealPlanEntry;

const PLAN = [entry("a", "2026-12-22", "r1"), entry("b", "2026-12-24", "r2"), entry("c", "2026-11-18", "r3"), entry("d", "2026-12-25", null)];

function setup() {
  const onSend = vi.fn();
  const showToast = vi.fn();
  render(
    <LanguageProvider language="fr">
      <PlanningView
        recipes={[]} mealPlan={PLAN} user={null} showToast={showToast} onSendToShoppingList={onSend}
        onAddMeal={vi.fn()} onRemoveMeal={vi.fn()} onRemoveMeals={vi.fn()} onUpdateMeal={vi.fn()}
        onReorderMeals={vi.fn()} onMoveMealSection={vi.fn()}
      />
    </LanguageProvider>
  );
  return { onSend, showToast };
}
const hold = (el: HTMLElement) => {
  fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: 10 }] });
  act(() => { vi.advanceTimersByTime(600); });
  fireEvent.touchEnd(el);
  fireEvent.click(el);
};
const title = () => screen.getByRole("button", { name: "Mon plan de repas" });
const day = (name: RegExp) => screen.getByRole("button", { name, expanded: false });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 24, 12)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("PlanningView", () => {
  it("toucher le titre ramène à la semaine actuelle", () => {
    setup();
    fireEvent.click(screen.getByLabelText("Semaine suivante"));
    expect(screen.queryByText(/lundi 21 décembre/)).toBeNull();
    fireEvent.click(title());
    expect(screen.getByText(/lundi 21 décembre/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("maintenir le titre ouvre le calendrier, jours remplis marqués, et un jour affiche sa semaine", () => {
    setup();
    hold(title());
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getAllByRole("button", { name: /repas planifié/ })).toHaveLength(3);
    fireEvent.click(dialog.getByLabelText("Mois précédent"));
    fireEvent.click(dialog.getByRole("button", { name: /18 novembre, 1 repas planifié/ }));
    expect(screen.getByText(/lundi 16 novembre/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /18 novembre/, expanded: true })).toBeTruthy();
  });

  it("l'envoi vers les courses est caché dans l'appui long d'un jour", () => {
    const { onSend } = setup();
    expect(screen.queryByText(/dans les courses/)).toBeNull();
    hold(day(/mardi 22 décembre/));
    fireEvent.click(screen.getByText("Envoyer ce jour dans les courses"));
    expect(onSend).toHaveBeenLastCalledWith(["r1"]);
  });

  it("lever le doigt après un appui long n'envoie pas de clic (il refermait le menu)", () => {
    setup();
    const el = day(/mardi 22 décembre/);
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: 10 }] });
    act(() => { vi.advanceTimersByTime(600); });
    expect(fireEvent.touchEnd(el)).toBe(false); // preventDefault() appelé
    // Un appui court, lui, reste un clic normal.
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: 10 }] });
    act(() => { vi.advanceTimersByTime(100); });
    expect(fireEvent.touchEnd(el)).toBe(true);
  });

  it("envoie toute la semaine, ou prévient si le jour n'a aucune recette", () => {
    const { onSend, showToast } = setup();
    hold(day(/mardi 22 décembre/));
    fireEvent.click(screen.getByText("Envoyer toute la semaine dans les courses"));
    expect(onSend).toHaveBeenLastCalledWith(["r1", "r2"]);
    act(() => { vi.advanceTimersByTime(2000); });
    cleanup();
    const second = setup();
    hold(day(/vendredi 25 décembre/));
    fireEvent.click(screen.getByText("Envoyer ce jour dans les courses"));
    expect(second.onSend).not.toHaveBeenCalled();
    expect(second.showToast).toHaveBeenCalledWith("Aucune recette prévue ce jour-là.");
    expect(showToast).not.toHaveBeenCalled();
  });
});
