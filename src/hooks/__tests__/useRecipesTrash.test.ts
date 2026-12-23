import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { Recipe } from "../useRecipes";

const { deleteRow, callRpc } = vi.hoisted(() => ({ deleteRow: vi.fn(), callRpc: vi.fn() }));
vi.mock("../../constants", async (original) => ({ ...(await original<object>()), SUPABASE_READY: true }));
vi.mock("../../utils/supabase", () => ({ insertRow: vi.fn(), updateRow: vi.fn(), deleteRow, callRpc, mapRecipeToRow: vi.fn() }));
import useRecipes from "../useRecipes";

const list = ["a", "b", "c"].map((id) => ({ id, title: id })) as Recipe[];
const setup = () => {
  const showToast = vi.fn();
  return { showToast, ...renderHook(() => useRecipes({ householdId: "f", initialRecipes: list, showToast })) };
};
beforeEach(() => { deleteRow.mockReset().mockResolvedValue(undefined); callRpc.mockReset().mockResolvedValue(undefined); });

it("Annuler remet la recette à sa place, après la fin de la suppression", async () => {
  let finish = () => {};
  deleteRow.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
  const { result } = setup();
  act(() => { void result.current.deleteRecipe("b"); });
  expect(result.current.recipes.map((r) => r.id)).toEqual(["a", "c"]);
  let undo: Promise<boolean> | undefined;
  act(() => { undo = result.current.restoreRecipe(list[1], 1); });
  expect(result.current.recipes.map((r) => r.id)).toEqual(["a", "b", "c"]);
  await act(async () => { await Promise.resolve(); });
  expect(callRpc).not.toHaveBeenCalled();
  await act(async () => { finish(); expect(await undo).toBe(true); });
  expect(callRpc).toHaveBeenCalledWith("restore_recipe", { p_id: "b" });
});

it("récupération refusée : la recette n'apparaît pas à tort, et on le dit", async () => {
  callRpc.mockRejectedValue(new Error("non"));
  const { result, showToast } = setup();
  await act(async () => { expect(await result.current.restoreRecipe({ id: "z", title: "z" } as Recipe)).toBe(false); });
  expect(result.current.recipes.map((r) => r.id)).toEqual(["a", "b", "c"]);
  expect(showToast).toHaveBeenCalled();
});
