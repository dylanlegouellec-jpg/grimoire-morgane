import type { Recipe } from "../hooks/useRecipes";
import { groupIngredients, groupSteps, shareOrDownloadBlob } from "./helpers";
import { normalizeIngredientList } from "./ingredients";
import { servingsUnitFor } from "./servingsUnit";

/* ------------------------------------------------------------------ */
/*  FICHE D'UNE RECETTE AU FORMAT DU « MODÈLE » DU DRIVE                 */
/*  Toujours en français et avec les parts d'origine : c'est la recette   */
/*  qu'on range, pas l'affichage du moment. utils/driveImport.ts sait       */
/*  relire cette fiche.                                                      */
/* ------------------------------------------------------------------ */
interface SheetLine {
  text: string;
  bold?: boolean;
}

export function recipeSheetLines(recipe: Recipe): SheetLine[] {
  const servings = Number(recipe.servings) || 0;
  const unit = recipe.servingsUnit ? ` ${servingsUnitFor(recipe.servingsUnit, servings)}` : "";
  const lines: SheetLine[] = [
    { text: `Recette de : ${recipe.title}`, bold: true },
    { text: "" },
    { text: `Nombre de parts : ${servings ? `${servings}${unit}` : ""}` },
    { text: `Temps de préparation : ${recipe.time ? `${recipe.time} min` : ""}` },
    { text: "" },
    { text: "Ingrédients :", bold: true },
  ];
  groupIngredients(normalizeIngredientList(recipe.ingredients)).forEach((group) => {
    if (group.title) lines.push({ text: "" }, { text: `${group.title} :` });
    group.items.forEach((i) => lines.push({ text: `- ${[i.qty ? String(i.qty).replace(".", ",") : "", i.unit, i.name].filter(Boolean).join(" ")}` }));
  });
  lines.push({ text: "" }, { text: "Préparation :", bold: true });
  groupSteps(recipe.steps).forEach((group) => {
    if (group.title) lines.push({ text: "" }, { text: `${group.title} :` });
    group.steps.forEach((step) => lines.push({ text: step }));
  });
  lines.push({ text: "" }, { text: "Remarques :", bold: true });
  if (recipe.notes) recipe.notes.split("\n").forEach((text) => lines.push({ text }));
  return lines;
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

// Un .docx est un zip de fichiers XML. Rangés sans compression : quelques Ko,
// et aucune bibliothèque à charger.
function zip(files: [name: string, content: string][]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const u16 = (n: number) => [n & 255, (n >>> 8) & 255];
  const u32 = (n: number) => [...u16(n), ...u16(n >>> 16)];
  const body: number[] = [];
  const directory: number[] = [];
  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    // version, options, sans compression, heure, date (1er janvier 1980), tailles
    const meta = [...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(33), ...u32(crc32(data)), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0)];
    directory.push(...u32(0x02014b50), ...u16(20), ...meta, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(body.length), ...nameBytes);
    body.push(...u32(0x04034b50), ...meta, ...nameBytes);
    for (const byte of data) body.push(byte);
  }
  return new Uint8Array([
    ...body, ...directory,
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(directory.length), ...u32(body.length), ...u16(0),
  ]);
}

// Les caractères de contrôle sont interdits en XML : Word refuserait le fichier.
const escapeXml = (text: string) =>
  text.replace(/\p{Cc}/gu, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildRecipeDocx(recipe: Recipe): Uint8Array<ArrayBuffer> {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const relations = "http://schemas.openxmlformats.org/package/2006/relationships";
  const paragraphs = recipeSheetLines(recipe)
    .map(({ text, bold }) => `<w:p><w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`)
    .join("");
  return zip([
    ["[Content_Types].xml", `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ["_rels/.rels", `${xml}<Relationships xmlns="${relations}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/document.xml", `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}</w:body></w:document>`],
  ]);
}

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Ouvre le partage du téléphone (Drive y est proposé), ou télécharge la fiche. */
export function sendRecipeSheet(recipe: Recipe) {
  // Le nom du fichier est le titre : c'est lui qui fait reconnaître la recette
  // quand l'app relit le dossier.
  const name = recipe.title.replace(/\s*[/\\:*?"<>|]\s*/g, " - ").trim();
  const docx = new Blob([buildRecipeDocx(recipe)], { type: DOCX });
  // Chrome sur Android refuse de partager un .docx, mais accepte un .txt.
  const canShare = (file: File) => Boolean(navigator.canShare?.({ files: [file] }));
  if (!canShare(new File([docx], `${name}.docx`, { type: DOCX }))) {
    const text = new Blob([recipeSheetLines(recipe).map((l) => l.text).join("\n")], { type: "text/plain" });
    if (canShare(new File([text], `${name}.txt`, { type: "text/plain" }))) {
      return shareOrDownloadBlob(text, `${name}.txt`, recipe.title, "text/plain");
    }
  }
  return shareOrDownloadBlob(docx, `${name}.docx`, recipe.title, DOCX);
}
