import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

vi.mock("../../utils/imageUpload", () => ({ uploadRecipeImage: vi.fn(async () => "https://abc.supabase.co/new.webp") }));
vi.mock("../../utils/pollinations", async (original) => ({
  ...(await original<typeof import("../../utils/pollinations")>()),
  downloadPollinationsImage: vi.fn(async () => new Blob(["x"], { type: "image/jpeg" })),
}));
import useRescueAiImages from "../useRescueAiImages";
import type { Recipe } from "../useRecipes";

const OLD = "https://image.pollinations.ai/prompt/tarte";
const recipes = [{ id: "a", imageUrl: OLD }, { id: "b", imageUrl: "https://abc.supabase.co/b.webp" }] as Recipe[];

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it("range l'ancienne illustration IA dans le stockage, sans toucher aux photos", async () => {
  const replaceRecipeImage = vi.fn(async () => {});
  renderHook(() => useRescueAiImages({ enabled: true, householdId: "f", recipes, replaceRecipeImage }));
  await vi.advanceTimersByTimeAsync(9000);
  expect(replaceRecipeImage).toHaveBeenCalledTimes(1);
  expect(replaceRecipeImage).toHaveBeenCalledWith("a", OLD, "https://abc.supabase.co/new.webp");
});

it("ne fait rien hors connexion ou sans compte", async () => {
  const replaceRecipeImage = vi.fn(async () => {});
  renderHook(() => useRescueAiImages({ enabled: false, householdId: "f", recipes, replaceRecipeImage }));
  await vi.advanceTimersByTimeAsync(9000);
  expect(replaceRecipeImage).not.toHaveBeenCalled();
});

it("range aussi une photo enregistrée en texte dans la recette", async () => {
  const replaceRecipeImage = vi.fn(async () => {});
  const data = "data:image/png;base64,iVBORw0KGgo=";
  renderHook(() => useRescueAiImages({ enabled: true, householdId: "f", recipes: [{ id: "c", imageUrl: data }] as Recipe[], replaceRecipeImage }));
  await vi.advanceTimersByTimeAsync(9000);
  vi.useRealTimers();
  await vi.waitFor(() => expect(replaceRecipeImage).toHaveBeenCalledWith("c", data, "https://abc.supabase.co/new.webp"));
});
