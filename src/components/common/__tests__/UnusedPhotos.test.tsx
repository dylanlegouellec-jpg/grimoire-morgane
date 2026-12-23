import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Recipe } from "../../../hooks/useRecipes";

const { rpc, remove } = vi.hoisted(() => ({ rpc: vi.fn(), remove: vi.fn() }));
vi.mock("../../../utils/supabaseClient", async (original) => ({
  ...(await original<object>()),
  getSupabaseClient: () => ({
    rpc,
    storage: { from: () => ({ remove, getPublicUrl: (p: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/recipe-images/${p}` } }) }) },
  }),
}));
import UnusedPhotos from "../UnusedPhotos";

const row = (path: string) => ({ path, created_at: "2026-10-20T10:00:00Z" });
const recipes = [{ id: "r1", title: "Tarte", imageUrl: "https://x/ancienne.webp" }] as Recipe[];

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: [row("f/a.webp"), row("f/b.jpg")], error: null });
  remove.mockReset().mockResolvedValue({ error: null });
});
afterEach(cleanup);

it("remet une photo sur une recette", async () => {
  const onSaveRecipe = vi.fn();
  render(<UnusedPhotos recipes={recipes} onSaveRecipe={onSaveRecipe} />);
  fireEvent.click((await screen.findAllByRole("button", { name: /Photo du/ }))[0]);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "r1" } });
  await waitFor(() => expect(screen.getAllByRole("button", { name: /Photo du/ })).toHaveLength(1));
  expect(onSaveRecipe).toHaveBeenCalledWith(expect.objectContaining({ id: "r1", imageUrl: expect.stringContaining("/recipe-images/f/a.webp") }));
  expect(remove).not.toHaveBeenCalled();
});

it("n'efface tout qu'au second appui, sans toucher à une photo redevenue utile", async () => {
  render(<UnusedPhotos recipes={recipes} onSaveRecipe={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: /Effacer les 2 photos/ }));
  expect(remove).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: [row("f/b.jpg")], error: null });
  fireEvent.click(screen.getByRole("button", { name: /Confirmer/ }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith(["f/b.jpg", "f/b.thumb.jpg"]));
});
