import { act, renderHook, waitFor } from "@testing-library/react";
import type { ChangeEvent } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import type { Recipe } from "../useRecipes";

const { insertRow } = vi.hoisted(() => ({ insertRow: vi.fn(async () => {}) }));
vi.mock("../../constants", async (original) => ({ ...(await original<object>()), SUPABASE_READY: true }));
vi.mock("../../utils/supabase", () => ({ insertRow, updateRow: vi.fn(), deleteRow: vi.fn(), callRpc: vi.fn(), mapRecipeToRow: (r: unknown) => r }));
import useRecipes from "../useRecipes";

const recipe = (id: string, title: string) => ({ id, title, ingredients: [], steps: [] }) as unknown as Recipe;
const restore = async (initialRecipes: Recipe[], content: unknown) => {
  const showToast = vi.fn();
  const { result } = renderHook(() => useRecipes({ householdId: "f", initialRecipes, showToast }));
  const file = new File([JSON.stringify(content)], "grimoire.json");
  act(() => result.current.handleImportFile({ target: { files: [file], value: "x" } } as unknown as ChangeEvent<HTMLInputElement>));
  await waitFor(() => expect(showToast).toHaveBeenCalled());
  return { titles: result.current.recipes.map((r) => r.title), message: String(showToast.mock.calls[0][0]) };
};
beforeEach(() => insertRow.mockClear());

it("n'ajoute que les recettes absentes et garde celles du grimoire", async () => {
  const { titles, message } = await restore([recipe("a", "Crêpes"), recipe("b", "Pains")], [recipe("x", "crepes "), recipe("y", "Pains au lait"), recipe("z", "Pains")]);
  expect(titles).toEqual(["Pains au lait", "Crêpes", "Pains"]);
  expect(insertRow).toHaveBeenCalledTimes(1);
  expect(message).toMatch(/1.*2/);
});

it("restaure tout dans un grimoire vide", async () => {
  const { titles } = await restore([], [recipe("x", "Crêpes"), recipe("y", "Pains")]);
  expect(titles).toEqual(["Crêpes", "Pains"]);
  expect(insertRow).toHaveBeenCalledTimes(2);
});
