import { parseRecipeTemplate, type ParsedRecipe } from "./templateParser";
import { fetchTable, getAuthToken } from "./supabase";

/* ------------------------------------------------------------------ */
/*  IMPORT DEPUIS LE DOSSIER GOOGLE DRIVE — côté app                     */
/*  La lecture du dossier se fait dans api/drive-recipes.ts ; ici, le     */
/*  texte de chaque fiche devient une recette (utils/templateParser.ts).   */
/* ------------------------------------------------------------------ */
interface DriveFile {
  id: string;
  name: string;
  category: string | null;
  text: string;
}
export interface DriveRecipe {
  fileId: string;
  recipe: ParsedRecipe;
  missingServings: boolean;
  missingTime: boolean;
}
export interface DriveCheck {
  recipes: DriveRecipe[];
  /** Recettes du dossier déjà dans le grimoire. */
  known: number;
  /** Fichiers qui n'ont pas pu devenir une recette (PDF, photo, fiche vide…). */
  unreadable: string[];
}

export function driveFileToRecipe(file: DriveFile): DriveRecipe | null {
  // Google Docs exporte ses commentaires en fin de texte (« [a]Attention… »)
  // avec un renvoi dans la phrase : le renvoi part, le commentaire va en remarque.
  const comments: string[] = [];
  const text = file.text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/^\[[a-z]{1,2}\](.*)$/gm, (_, comment: string) => { comments.push(comment.trim()); return ""; })
    .replace(/\[[a-z]{1,2}\]/g, "");
  if (!/^\s*ingr[ée]dients?\b/im.test(text)) return null;
  const parsed = parseRecipeTemplate(`Recette de : ${file.name}\n${text.replace(/^\s*recette\b.*/i, "")}`);
  // Fiche vierge (copie du modèle) : le parseur a mis son texte de remplacement.
  if (!parsed || parsed.ingredients.every((i) => "isSection" in i || i.name === "Ingrédient à préciser")) return null;
  return {
    fileId: file.id,
    recipe: {
      ...parsed,
      title: file.name,
      category: file.category || parsed.category,
      notes: [parsed.notes, ...comments].filter(Boolean).join("\n\n") || null,
    },
    missingServings: !/^\s*(?:nombre\s*de\s*(?:parts?|portions?|personnes?)|pour|portions?)[^\S\n]*:?[^\S\n]*\d/im.test(text),
    missingTime: !/^\s*temps\s*de\s*pr[ée]paration[^\S\n]*:?[^\S\n]*[^\s:]/im.test(text),
  };
}

async function callDrive(body: Record<string, unknown>) {
  const res = await fetch("/api/drive-recipes", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getAuthToken()}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Object.assign(new Error(data?.error || `Drive ${res.status}`), { code: data?.code });
  return data;
}

export async function hasDriveFolder(householdId: string): Promise<boolean> {
  const rows = await fetchTable("drive_folders", `select=household_id&household_id=eq.${encodeURIComponent(householdId)}`);
  return Boolean(rows?.length);
}

export async function checkDrive(householdId: string, all = false): Promise<DriveCheck> {
  const data = (await callDrive({ householdId, all })) as { files: DriveFile[]; known: number; unreadable: string[] };
  const recipes: DriveRecipe[] = [];
  const unreadable = [...data.unreadable];
  for (const file of data.files) {
    const recipe = driveFileToRecipe(file);
    if (recipe) recipes.push(recipe);
    else unreadable.push(file.name);
  }
  return { recipes, known: data.known, unreadable };
}

export async function markDriveSeen(householdId: string, fileIds: string[]): Promise<void> {
  if (fileIds.length) await callDrive({ householdId, seen: fileIds });
}
