import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../../utils/nutritionClient", () => ({
  estimateNutritionOnline: vi.fn(async () => ({ calories: 800, protein: 10, carbs: 100, fat: 40 })),
}));

import RecipeForm from "../RecipeForm";
import { LanguageProvider } from "../../../contexts/LanguageContext";
import type { Recipe } from "../../../hooks/useRecipes";

const recipe = (qty: number) => ({
  id: "g", title: "Moelleux", category: "Sucré", time: 30, servings: 4, notes: null, favorite: false,
  ingredients: [{ qty, unit: "g", name: "farine" }], steps: ["Cuire"],
} as unknown as Recipe);
const open = (qty: number) =>
  render(<LanguageProvider language="fr"><RecipeForm initialRecipe={recipe(qty)} onClose={() => {}} onSave={() => {}} onDelete={() => {}} /></LanguageProvider>);

afterEach(cleanup);

it("estime les parts, et les calories estimées suivent", async () => {
  open(760);
  fireEvent.click(screen.getByText(/Valeurs nutritionnelles/));
  fireEvent.click(screen.getByText("Estimer la nutrition"));
  await waitFor(() => expect(screen.getByDisplayValue("800")).toBeTruthy());
  fireEvent.click(screen.getByText("Estimer les parts"));
  expect(screen.getByText("8 parts")).toBeTruthy();
  expect(screen.getByDisplayValue("400")).toBeTruthy();
});

it("sans quantité, explique quoi faire sans toucher aux portions", () => {
  open(0);
  fireEvent.click(screen.getByText("Estimer les parts"));
  expect(screen.getByRole("status").textContent).toContain("ingrédients");
  expect(screen.getByText("4 pers.")).toBeTruthy();
});
