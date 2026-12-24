import { normalize, parseDurationMinutes } from "./helpers";
import { normalizeIngredientList } from "./ingredients";
import { normalizeServingsUnit } from "./servingsUnit";
import type { NormalizedIngredient } from "./ingredients";

export interface ParsedRecipe {
  title: string;
  category: string;
  time: number;
  servings: number;
  /** « Pour : 20 cookies » -> "cookies" ; « 4 personnes » ou rien -> null. */
  servingsUnit: string | null;
  carbs: null;
  notes: string | null;
  ingredients: NormalizedIngredient[];
  steps: (string | { isSection: true; title: string })[];
}

/* ------------------------------------------------------------------ */
/*  PARSEUR DE FICHE TEXTE ("Recette de : …", "Ingrédients : …", …)    */
/* ------------------------------------------------------------------ */

export const TEMPLATE_SECTIONS = [
  { key: "title", test: /^recette\s*(de|:)?\s*:?\s*/i },
  { key: "servings", test: /^nombre\s*de\s*(parts?|portions?|personnes?)\s*:?\s*/i },
  // « Pour : 20 cookies », « Pour 6 personnes », « Portions : 8 » — une
  // ligne COURTE faite seulement d'un nombre et d'une unité : jamais
  // « Pour la pâte : » (titre de sous-section, voir isSectionHeaderLine) ni
  // une étape « Pour 4 personnes, doubler le beurre » (qui ferait sinon
  // basculer toute la suite de la préparation dans les portions).
  { key: "servings", test: /^(?:pour|portions?)\s*:?\s*(?=\d+\s*[\p{L}'’. -]{0,30}$)/iu },
  { key: "time", test: /^temps\s*de\s*pr[ée]paration\s*:?\s*/i },
  { key: "equipment", test: /^mat[ée]riel\s*(sp[ée]cifique)?\s*:?\s*/i },
  { key: "ingredients", test: /^ingr[ée]dients?\s*:?\s*/i },
  { key: "steps", test: /^pr[ée]paration\s*:?\s*/i },
  // Autres façons courantes de titrer la préparation (« Procédé : »,
  // « Étapes », « Instructions : »…) — seulement seules sur leur ligne ou
  // suivies d'un deux-points, pour ne jamais prendre une étape ordinaire
  // (« Réalisation du biscuit en deux temps ») pour un titre de section.
  { key: "steps", test: /^(?:proc[ée]d[ée]s?|[ée]tapes?|instructions?|m[ée]thode|d[ée]roul[ée]|r[ée]alisation)\s*(?::\s*|$)/i },
  { key: "notes", test: /^remarques?\s*:?\s*/i },
];

export function normalizeUnit(raw: string): string {
  const u = normalize(raw);
  if (!u) return "";
  if (/^g(rammes?)?$/.test(u)) return "g";
  if (/^kgs?$/.test(u)) return "kg";
  if (/^mls?$/.test(u)) return "ml";
  if (/^cls?$/.test(u)) return "cl";
  if (/^l(itres?)?$/.test(u)) return "l";
  if (/^pi[e]?ces?$/.test(u)) return "pièce";
  if (/^pincees?$/.test(u)) return "pincée";
  if (/(c\s*a?\s*soupe|cuilleres?\s*a\s*soupe)/.test(u)) return "c. à soupe";
  if (/(c\s*a?\s*cafe|cuilleres?\s*a\s*cafe)/.test(u)) return "c. à café";
  return raw.trim();
}

// Plage et pas de la molette de quantité, adaptés à l'unité de l'ingrédient :
// un pas de 1 est inutilisable pour "380 g" (il faudrait 380 crans de
// molette), donc on élargit la plage et on grossit le pas pour les grosses
// unités (g, ml), plus finement pour kg/l, et on garde un pas de 1 pour les
// unités qui se comptent naturellement (pièce, pincée, cuillères...).
export interface WheelRange {
  min: number;
  max: number;
  step: number;
}

export function getWheelRange(unit: string): WheelRange {
  const u = normalize(unit);
  if (/^g$|^grammes?$/.test(u) || /^ml$/.test(u)) return { min: 0, max: 2000, step: 5 };
  if (/^kgs?$/.test(u) || /^l$|^litres?$/.test(u)) return { min: 0, max: 20, step: 0.25 };
  if (/^cls?$/.test(u)) return { min: 0, max: 200, step: 5 };
  return { min: 0, max: 99, step: 1 };
}

// Une ligne DANS la section Ingrédients ou Préparation est un titre de
// sous-section (ex. "Pour l'insert :", "Biscuit madeleine :") plutôt qu'un
// ingrédient/une étape ordinaire si :
//  - elle se termine par un deux-points (le critère principal demandé), ou
//  - elle commence par "Pour le/la/les/l'..." (tournure très courante pour
//    introduire un sous-groupe, même sans deux-points final : "Pour la pâte").
// Jamais si elle commence par une quantité chiffrée ou une puce explicite —
// ça, c'est toujours un ingrédient/une étape, quoi qu'il arrive ensuite sur
// la ligne.
function isSectionHeaderLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^[\d.,]+\s/.test(trimmed)) return false;
  if (/^[-•*]\s/.test(trimmed)) return false;
  if (/:\s*$/.test(trimmed)) return true;
  if (/^pour\s+(le|la|les|l['’])/i.test(trimmed)) return true;
  return false;
}

function stripSectionColon(line: string): string {
  return line.replace(/:\s*$/, "").trim();
}

// Mots-indices comptés (pas seulement « présent ou non ») : une pincée de
// sel ou un beurre demi-sel ne suffit plus à classer une bûche au chocolat
// en « Salé ». Mots entiers seulement (« ail » ne se cache plus dans
// « détail », « sel » dans « demi-sel » est retiré à part).
const SWEET_WORDS = /\b(sucres?|chocolats?|vanille|desserts?|gateaux?|tartes?|patisseries?|miel|confitures?|biscuits?|creme patissiere|caramel|buche|glacage|entremets?|meringues?|praline|cacao|fruits? de la passion|crepes?)\b/g;
const SAVORY_WORDS = /\b(poulets?|boeuf|porc|poissons?|legumes?|sel|poivre|fromages?|viandes?|sauce|oignons?|ail|lardons?|jambon|echalotes?)\b/g;

export function guessCategoryFromText(text: string): string {
  const t = normalize(text).replace(/demi[\s-]?sel/g, "");
  const sweet = (t.match(SWEET_WORDS) || []).length;
  const savory = (t.match(SAVORY_WORDS) || []).length;
  if (sweet > savory) return "Sucré";
  return "Salé";
}

export function parseRecipeTemplate(raw: string): ParsedRecipe | null {
  const lines = (raw || "").split("\n");
  const sections: Record<string, string> = {};
  // Lignes avant la toute première section reconnue : sans « Recette de : »,
  // la première d'entre elles sert de titre (fiche qui commence simplement
  // par le nom de la recette).
  const preamble: string[] = [];
  let current: string | null = null;
  let buffer: string[] = [];
  const flush = () => {
    if (current) {
      const text = buffer.join("\n").trim();
      sections[current] = sections[current] ? `${sections[current]}\n${text}` : text;
    }
    buffer = [];
  };
  lines.forEach((lineRaw) => {
    const line = lineRaw.trim();
    if (!line) {
      if (current) buffer.push("");
      return;
    }
    let matchedKey = null;
    let rest = "";
    for (const def of TEMPLATE_SECTIONS) {
      const m = line.match(def.test);
      if (m) {
        matchedKey = def.key;
        rest = line.slice(m[0].length).trim();
        break;
      }
    }
    if (matchedKey) {
      flush();
      current = matchedKey;
      if (rest) buffer.push(rest);
    } else if (current) {
      buffer.push(line);
    } else {
      preamble.push(line);
    }
  });
  flush();

  const title = ((sections.title || "").split("\n")[0] || (sections.ingredients ? preamble[0] || "" : ""))
    .replace(/:\s*$/, "")
    .trim();
  if (!title) return null;

  // Le nombre, puis ce qui le suit sur la même ligne comme unité
  // (« 20 cookies » -> "cookies", « 4 personnes » -> null, voir
  // normalizeServingsUnit).
  const servingsMatch = (sections.servings || "").match(/(\d+)\s*([^\n]*)/);
  const servings = servingsMatch ? parseInt(servingsMatch[1], 10) : 4;
  const servingsUnit = servingsMatch ? normalizeServingsUnit(servingsMatch[2].replace(/[.,;:!)]+$/, "")) : null;

  const timeText = sections.time || "";
  const timeDigitsMatch = timeText.match(/\d+/);
  const time = parseDurationMinutes(timeText) || (timeDigitsMatch ? parseInt(timeDigitsMatch[0], 10) : 30);

  const ingredientLines = (sections.ingredients || "")
    .split("\n")
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
  const ingredients = ingredientLines.map((line) => {
    // Titre de sous-section ("Pour l'insert :", "Biscuit madeleine :") —
    // jamais traité comme un ingrédient, voir isSectionHeaderLine ci-dessus.
    if (isSectionHeaderLine(line)) {
      return { isSection: true, title: stripSectionColon(line) };
    }
    // « 60g (6cl) de crème » : l'équivalence entre parenthèses juste après
    // l'unité est ignorée, pour garder « crème » comme nom. L'unité doit
    // être un mot entier : « 2 gousses d'ail » n'est pas « 2 g » de
    // « ousses d'ail », ni « 1 lime » « 1 l » de « ime ».
    const m = line.match(/^([\d.,]+)\s*(?:(g|kg|ml|cl|l|litres?|pi[e]?ces?|pincees?|c\.?\s*[aà]\s*soupe|c\.?\s*[aà]\s*caf[ée]|cuill[eè]res?\s*[aà]\s*soupe|cuill[eè]res?\s*[aà]\s*caf[ée])(?![a-zà-ÿ])(?:\s*\([^)]*\))?)?\s*(?:de\s+|d['’])?(.+)$/i);
    if (m && m[3]) {
      return { qty: parseFloat(m[1].replace(",", ".")) || 0, unit: normalizeUnit(m[2] || ""), name: m[3].trim() };
    }
    return { qty: 1, unit: "", name: line };
  });

  const stepLines = (sections.steps || "")
    .split("\n")
    .map((l) => l.replace(/^(\d+[.)]|[-•*])\s*/, "").trim())
    .filter(Boolean);
  // Même repérage de sous-section pour la préparation ("Mousse à la
  // vanille :", "Pour la garniture :") — voir groupSteps (utils/helpers.js),
  // qui sait déjà afficher ces titres { isSection: true, title } comme des
  // séparateurs plutôt que comme une étape numérotée.
  const steps: ParsedRecipe["steps"] = stepLines.map((line) => (
    isSectionHeaderLine(line) ? { isSection: true as const, title: stripSectionColon(line) } : line
  ));

  const equipment = (sections.equipment || "").split("\n").map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean).join(", ");
  const notesText = (sections.notes || "").replace(/\n{3,}/g, "\n\n").trim();
  const notes = equipment ? `Matériel : ${equipment}${notesText ? `\n\n${notesText}` : ""}` : notesText || null;

  return {
    title,
    category: guessCategoryFromText(`${title} ${ingredientLines.join(" ")}`),
    time: time || 30,
    servings: servings || 4,
    servingsUnit,
    carbs: null,
    notes,
    ingredients: ingredients.length ? normalizeIngredientList(ingredients) : [{ qty: 1, unit: "", name: "Ingrédient à préciser" }],
    steps: steps.length ? steps : ["Étape à préciser"],
  };
}

/* ------------------------------------------------------------------ */
/*  TEXTE D'EXEMPLE (placeholder du champ d'import texte)              */
/* ------------------------------------------------------------------ */

export const TEMPLATE_PLACEHOLDER = `Recette de : Entremet vanille-framboise
Nombre de parts : 8
Temps de préparation : 90 min
Ingrédients :
Biscuit madeleine :
150 g farine
100 g beurre
Pour l'insert framboise :
200 g framboises
30 g sucre
Préparation :
Biscuit madeleine :
Pétrir la farine, l'eau, la levure et le sel.
Laisser lever 1 heure puis incorporer le beurre.
Pour l'insert framboise :
Mixer les framboises avec le sucre puis chinoiser.
Remarques : encore meilleur tiède.`;

