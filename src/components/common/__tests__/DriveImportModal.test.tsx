import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import DriveImportModal from "../DriveImportModal";
import { LanguageProvider } from "../../../contexts/LanguageContext";
import { checkDrive, driveFileToRecipe, markDriveSeen, type DriveCheck } from "../../../utils/driveImport";

vi.mock("../../../utils/driveImport", async (original) => ({
  ...(await original<typeof import("../../../utils/driveImport")>()),
  checkDrive: vi.fn(),
  markDriveSeen: vi.fn(async () => {}),
}));

const recipe = (id: string, name: string) => driveFileToRecipe({ id, name, category: "Sucré", text: "Ingrédients :\n* 200g de sucre\nPréparation :\nCuire." })!;
const CHECK: DriveCheck = { recipes: [recipe("a", "Tarte"), recipe("b", "Flan")], known: 31, unreadable: ["Scan"] };

function open(initial: DriveCheck | null) {
  const onImport = vi.fn();
  const onClose = vi.fn();
  render(<LanguageProvider language="fr"><DriveImportModal householdId="h" initial={initial} onImport={onImport} onClose={onClose} /></LanguageProvider>);
  return { onImport, onClose };
}
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("n'ajoute que les recettes cochées", () => {
  const { onImport, onClose } = open(CHECK);
  expect(checkDrive).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole("checkbox")[1]);
  fireEvent.click(screen.getByText("Ajouter (1)"));
  expect(onImport).toHaveBeenCalledWith([expect.objectContaining({ title: "Tarte", category: "Sucré" })]);
  expect(markDriveSeen).toHaveBeenCalledWith("h", ["a"]);
  expect(onClose).toHaveBeenCalled();
});

it("ignorer ne crée aucune recette et garde les autres à l'écran", () => {
  const { onImport, onClose } = open(CHECK);
  fireEvent.click(screen.getAllByRole("checkbox")[1]);
  fireEvent.click(screen.getByText("Ne plus proposer celles cochées"));
  expect(onImport).not.toHaveBeenCalled();
  expect(markDriveSeen).toHaveBeenCalledWith("h", ["a"]);
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.queryByText("Tarte")).toBeNull();
});

it("dit quand le dossier n'est pas encore branché", async () => {
  vi.mocked(checkDrive).mockRejectedValue(Object.assign(new Error("x"), { code: "not_configured" }));
  open(null);
  await waitFor(() => expect(screen.getByText(/pas encore branché/)).toBeTruthy());
});
