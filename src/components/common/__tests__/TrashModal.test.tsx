import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { fetchTable, deleteRow } = vi.hoisted(() => ({ fetchTable: vi.fn(), deleteRow: vi.fn() }));
vi.mock("../../../utils/supabase", async (original) => ({ ...(await original<object>()), fetchTable, deleteRow }));
import TrashModal from "../TrashModal";

beforeEach(() => {
  fetchTable.mockReset().mockResolvedValue([{ id: "a", deleted_at: "2026-12-23T15:00:00Z", recipe: { id: "a", title: "Pains au lait", ingredients: [], steps: [] } }]);
  deleteRow.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

it("récupère une recette", async () => {
  const onRestoreRecipe = vi.fn(async () => true);
  render(<TrashModal householdId="f" recipes={[]} onSaveRecipe={vi.fn()} onRestoreRecipe={onRestoreRecipe} />);
  fireEvent.click(await screen.findByRole("button", { name: "Récupérer Pains au lait" }));
  await waitFor(() => expect(screen.queryByText("Pains au lait")).toBeNull());
  expect(onRestoreRecipe).toHaveBeenCalledWith(expect.objectContaining({ id: "a", title: "Pains au lait" }));
});

it("n'efface pour toujours qu'au second appui", async () => {
  render(<TrashModal householdId="f" recipes={[]} onSaveRecipe={vi.fn()} onRestoreRecipe={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Effacer Pains au lait pour toujours" }));
  expect(deleteRow).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmer : effacer" }));
  await waitFor(() => expect(deleteRow).toHaveBeenCalledWith("deleted_recipes", "a"));
});

it("panne : le dit et permet de réessayer", async () => {
  fetchTable.mockRejectedValueOnce(new Error("réseau"));
  render(<TrashModal householdId="f" recipes={[]} onSaveRecipe={vi.fn()} onRestoreRecipe={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }));
  expect(await screen.findByText("Pains au lait")).toBeTruthy();
});
