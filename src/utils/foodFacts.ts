/* ------------------------------------------------------------------ */
/*  TABLE DES ALIMENTS — source unique des calories ET du Nutri-Score    */
/*                                                                      */
/*  Utilisée par api/nutrition-estimate.ts, api/nutriscore.ts et l'app    */
/*  hors ligne (utils/nutriscore.ts) : avant, chacun avait sa table, ses   */
/*  poids et ses erreurs. Aucune dépendance : ce fichier tourne aussi bien  */
/*  dans le navigateur que dans les fonctions Vercel.                        */
/*  Valeurs moyennes pour 100 g (ordres de grandeur des tables Ciqual).       */
/* ------------------------------------------------------------------ */

export interface FoodProfile {
  energy: number;
  protein: number;
  carbs: number;
  fat: number;
  sugars: number;
  satFat: number;
  /** Sel en grammes (pas le sodium). */
  salt: number;
  fiber: number;
  /** Fruit, légume ou légumineuse au sens du Nutri-Score. */
  plant?: boolean;
  /** Viande rouge : points de protéines plafonnés par le barème. */
  redMeat?: boolean;
}

export interface FoodIngredient {
  name?: string;
  qty?: number | string;
  unit?: string;
  isSection?: boolean;
  title?: string;
}

// noms (séparés par |) ; kcal, protéines, glucides, lipides, sucres, saturés, sel, fibres ; P = végétal, R = viande rouge.
// PRÉCIS D'ABORD : la première ligne qui correspond l'emporte.
type Row = [string, number, number, number, number, number, number, number, number, ("P" | "R")?];
const ROWS: Row[] = [
  // Expressions trompeuses : leur mot final désigne un autre aliment.
  ["chocolat au lait", 535, 7, 59, 30, 55, 18, 0.2, 3],
  ["chocolat blanc", 539, 6, 59, 30, 59, 18, 0.2, 0],
  ["cacao", 355, 20, 14, 21, 1, 13, 0.1, 29],
  ["nesquik|chocolat en poudre", 380, 4.5, 80, 3, 76, 1.5, 0.3, 6],
  ["nutella|pate a tartiner", 539, 6, 57, 30, 56, 11, 0.1, 4],
  ["chocolat noir 70%", 570, 8, 34, 42, 29, 25, 0.02, 11],
  ["pepites de chocolat|chocolat noir|chocolat", 501, 5, 46, 31, 42, 19, 0.02, 9],
  ["beurre de cacahuete", 600, 25, 15, 50, 6, 9, 0.5, 6],
  ["lait concentre sucre", 325, 8, 55, 8.7, 55, 5.5, 0.3, 0],
  ["lait concentre", 135, 6.5, 10, 7.5, 10, 4.8, 0.3, 0],
  ["lait en poudre", 435, 30, 45, 15, 45, 9.5, 1, 0],
  ["lait entier", 65, 3.3, 4.8, 3.6, 4.8, 2.4, 0.1, 0],
  ["lait ecreme", 34, 3.4, 4.8, 0.1, 4.8, 0.1, 0.1, 0],
  ["lait de coco|creme de coco", 190, 2, 3, 19, 2, 17, 0.05, 1],
  ["lait d'amande|boisson aux amandes", 24, 0.5, 3, 1.1, 2.5, 0.1, 0.1, 0.3],
  ["patate douce", 86, 1.6, 20, 0.1, 6, 0, 0.1, 3],
  ["pomme de terre|patate", 77, 2, 17, 0.1, 0.8, 0, 0.01, 2],
  ["noix de coco|coco rapee", 660, 6, 8, 65, 6, 57, 0.05, 15],
  ["haricot vert", 31, 1.8, 4, 0.2, 2, 0, 0.01, 3.4, "P"],
  ["creme patissiere", 165, 4, 22, 6, 17, 3, 0.1, 0],
  ["creme de marron", 250, 1.2, 60, 0.6, 50, 0.1, 0.02, 3],
  ["noix de muscade", 335, 11, 40, 9, 4, 1.5, 0.1, 25],
  ["saint-jacques", 85, 17, 3, 0.7, 0, 0.2, 0.4, 0],
  ["vinaigre", 20, 0, 0.6, 0, 0.4, 0, 0.02, 0],
  ["fleur d'oranger|arome|extrait|colorant|poudre doree", 0, 0, 0, 0, 0, 0, 0, 0],
  // Œufs
  ["jaune d'oeuf", 322, 16, 3.6, 27, 0.6, 9.5, 0.12, 0],
  ["blanc d'oeuf", 52, 11, 0.7, 0.2, 0.7, 0, 0.42, 0],
  ["oeuf", 141, 12.6, 0.7, 9.8, 0.4, 3, 0.35, 0],
  // Pâtes, pains, biscuits
  ["pate brisee|pate sablee", 449, 6, 44, 27, 3, 13, 1, 2],
  ["pate feuilletee", 378, 6, 34, 24, 1.5, 14, 1, 2],
  ["pate a pizza", 265, 8, 49, 3.5, 2, 0.6, 1.2, 2.5],
  ["crepe dentelle", 470, 6, 75, 16, 38, 9, 0.6, 2],
  ["biscuit a la cuillere|boudoir", 380, 8, 78, 4, 45, 1.2, 0.25, 1.5],
  ["speculoos|petit beurre|biscuit", 470, 6, 70, 18, 28, 8, 0.8, 2],
  ["feuille de brick|brick", 300, 9, 58, 2.5, 1.5, 0.4, 1.3, 2.5],
  ["farine complete|farine integrale", 340, 12, 64, 2, 2, 0.4, 0.01, 10],
  ["farine", 364, 10, 76, 1, 0.7, 0.2, 0, 3],
  ["maizena|fecule", 350, 0.4, 86, 0.1, 0, 0, 0.02, 0.9],
  ["flocons d'avoine|avoine", 370, 13, 59, 7, 1, 1.3, 0.01, 10],
  ["semoule|boulgour|quinoa", 350, 12, 70, 2, 2, 0.4, 0.01, 5],
  ["chapelure", 370, 12, 72, 4, 5, 0.8, 1.5, 4],
  ["pain|baguette", 265, 9, 53, 1.5, 3, 0.3, 1.2, 3.5],
  ["riz", 350, 7, 78, 0.8, 0.3, 0.2, 0.01, 1.4],
  ["pates|spaghetti|tagliatelle|macaroni|lasagne", 355, 12, 71, 1.7, 3, 0.4, 0.01, 3.5],
  // Sucres
  ["sucre glace|sucre roux|sucre blanc|sucre vanille|sucre|cassonade", 400, 0, 100, 0, 100, 0, 0, 0],
  ["sirop de glucose", 316, 0, 79, 0, 40, 0, 0.1, 0],
  ["sirop|miel", 304, 0.3, 82, 0, 80, 0, 0.02, 0],
  ["confiture|gelee de fruit", 250, 0.4, 61, 0.1, 58, 0, 0.03, 1],
  ["caramel", 390, 1, 80, 8, 65, 5, 0.6, 0],
  // Laitages
  ["beurre demi-sel|beurre sale", 744, 0.8, 0.8, 82, 0.8, 54, 2, 0],
  ["beurre", 744, 0.8, 0.8, 82, 0.8, 54, 0.03, 0],
  ["mascarpone", 400, 4.5, 4.5, 41, 4.5, 28, 0.1, 0],
  ["creme legere|creme fraiche legere|creme liquide legere|creme epaisse legere", 162, 2.8, 4, 15, 4, 10, 0.1, 0],
  ["creme fraiche|creme liquide|creme fleurette|creme entiere|creme", 292, 2.2, 3, 30, 3, 20, 0.08, 0],
  ["skyr", 63, 11, 4, 0.2, 4, 0.1, 0.12, 0],
  ["fromage blanc|petit suisse|faisselle", 75, 7.5, 4, 3.2, 4, 2.1, 0.1, 0],
  ["yaourt", 60, 4, 5, 3, 5, 2, 0.13, 0],
  ["mozzarella", 250, 18, 2, 19, 1, 13, 0.6, 0],
  ["ricotta", 150, 9, 3, 11, 3, 7, 0.3, 0],
  ["feta", 270, 15, 1.5, 22, 1.5, 15, 2.5, 0],
  ["chevre", 300, 19, 1.5, 24, 1.5, 17, 1.4, 0],
  ["parmesan", 400, 34, 1, 29, 0, 19, 1.7, 0],
  ["fromage|gruyere|emmental|comte|cheddar|raclette|reblochon|cantal", 393, 27, 1, 31, 0.5, 20, 1, 0],
  ["lait", 47, 3.3, 4.8, 1.6, 4.8, 1, 0.1, 0],
  // Viandes et poissons
  ["saucisse fumee", 320, 15, 2, 28, 1, 10.5, 2.2, 0, "R"],
  ["saucisse|merguez|chipolata", 300, 14, 2, 26, 1, 10, 1.9, 0, "R"],
  ["chorizo|saucisson|salami", 455, 24, 2, 38, 1.5, 14.5, 3.5, 0, "R"],
  ["lardon|bacon|poitrine fumee", 280, 16, 0.8, 24, 0.5, 9, 2.7, 0, "R"],
  ["jambon", 120, 20, 0.8, 4, 0.8, 1.4, 1.9, 0, "R"],
  ["viande hachee|steak hache|boeuf|veau", 210, 19, 0, 15, 0, 6.5, 0.18, 0, "R"],
  ["porc|agneau|canard", 230, 19, 0, 17, 0, 6.3, 0.15, 0, "R"],
  ["cuisse de poulet", 185, 18, 0, 12, 0, 3.4, 0.2, 0],
  ["poulet|dinde", 125, 23, 0, 3.5, 0, 1, 0.15, 0],
  ["saumon|truite", 200, 20, 0, 13, 0, 2.7, 0.12, 0],
  ["thon", 116, 26, 0, 1, 0, 0.3, 0.8, 0],
  ["cabillaud|colin|poisson|crevette", 85, 19, 0, 0.9, 0, 0.2, 0.4, 0],
  ["tofu", 130, 14, 2, 8, 0.6, 1.2, 0.02, 1],
  // Légumineuses, fruits à coque, graines
  ["lentille|pois chiche|haricot rouge|haricot blanc|pois casse", 320, 22, 48, 3, 4, 0.4, 0.05, 15, "P"],
  ["poudre d'amande|amande", 600, 21, 9, 51, 5, 4, 0.01, 12],
  ["noisette", 628, 15, 7, 61, 4.3, 4.5, 0, 10],
  ["noix|cajou|pistache|cacahuete|pignon", 620, 18, 14, 54, 5, 7, 0.02, 8],
  ["pavot|graine de sesame|sesame", 525, 18, 13, 42, 3, 4.5, 0.07, 19],
  // Condiments
  ["concentre de tomate", 90, 4.3, 16, 0.5, 13, 0.1, 0.5, 4, "P"],
  ["sauce soja sucree", 200, 5, 45, 0, 40, 0, 9, 0],
  ["sauce soja", 65, 8, 6, 0.1, 1, 0, 14, 0],
  ["cube de bouillon|bouillon cube|bouillon en poudre", 200, 10, 20, 9, 5, 5, 45, 0],
  ["bouillon", 5, 0.4, 0.5, 0.2, 0.2, 0.1, 0.8, 0],
  ["moutarde", 150, 7, 5, 11, 3, 0.7, 5, 4],
  ["mayonnaise", 700, 1.3, 1.5, 76, 1.3, 6, 1.3, 0],
  ["huile de coco|huile de palme", 884, 0, 0, 100, 0, 80, 0, 0],
  ["huile", 884, 0, 0, 100, 0, 13, 0, 0],
  ["olive", 160, 1.2, 2, 16, 0.3, 2.3, 3, 4, "P"],
  ["levure chimique|bicarbonate", 112, 0, 28, 0, 0, 0, 27, 0],
  ["levure de boulanger|levure boulangere", 200, 24, 18, 4, 0, 0.6, 0.2, 14],
  ["sachet de levure|levure", 112, 0, 28, 0, 0, 0, 27, 0],
  ["gelatine", 350, 86, 0, 0, 0, 0, 0.6, 0],
  ["vanille", 288, 0.1, 13, 0.1, 13, 0, 0, 0],
  // Légumes
  ["sel", 0, 0, 0, 0, 0, 0, 100, 0],
  ["tomate", 20, 1, 3.5, 0.2, 3.2, 0, 0.05, 1.3, "P"],
  ["courgette|concombre", 17, 1.2, 2.2, 0.3, 2, 0.1, 0.01, 1.1, "P"],
  ["oignon|echalote", 40, 1.1, 7.5, 0.1, 5, 0, 0.01, 1.8, "P"],
  ["ail", 130, 6.4, 25, 0.5, 1.5, 0.1, 0.03, 4, "P"],
  ["carotte|betterave|potiron|courge|butternut", 40, 0.9, 7.5, 0.2, 5.5, 0, 0.15, 2.7, "P"],
  ["poivron", 28, 1, 5, 0.3, 4, 0, 0.01, 2, "P"],
  ["champignon|epinard|salade|laitue|roquette|poireau|brocoli|aubergine|chou|chou-fleur|navet|celeri|endive|radis|artichaut|fenouil|asperge|petit pois|legume", 30, 2.3, 4, 0.4, 2.3, 0.1, 0.08, 2.8, "P"],
  ["mais", 96, 3, 17, 1.5, 4, 0.2, 0.3, 2.5, "P"],
  // Fruits
  ["avocat", 170, 2, 2, 16, 0.5, 3, 0.02, 6, "P"],
  ["citron|lime|combawa", 29, 1.1, 5, 0.3, 2.5, 0, 0.01, 2.5, "P"],
  ["fruit de la passion|passion", 68, 2.2, 11, 0.7, 10, 0.1, 0.05, 7, "P"],
  ["framboise|fraise|mure|groseille|myrtille|fruit rouge", 45, 1.1, 6.5, 0.5, 6, 0, 0.01, 4.3, "P"],
  ["banane", 90, 1.1, 20, 0.3, 16, 0.1, 0.01, 2.5, "P"],
  ["raisin sec|datte|pruneau|abricot sec|figue seche", 290, 2.8, 66, 0.5, 62, 0.1, 0.03, 7, "P"],
  ["pomme|poire|peche|abricot|orange|clementine|mangue|ananas|kiwi|cerise|raisin|prune|melon|rhubarbe|fruit", 55, 0.7, 12, 0.3, 11, 0.1, 0.01, 2, "P"],
  // Épices et boissons
  ["curry|quatre-epices|curcuma|paprika|cumin|cannelle|gingembre|poivre|piment|muscade|epice|herbe|persil|basilic|thym|laurier|coriandre|ciboulette|menthe", 335, 11, 40, 9, 4, 1.5, 0.1, 25],
  ["cafe|the|eau", 1, 0, 0, 0, 0, 0, 0, 0],
  ["rhum|cognac|calvados|amaretto|grand marnier", 250, 0, 5, 0, 5, 0, 0, 0],
  ["biere|cidre", 42, 0.4, 3.5, 0, 2, 0, 0, 0],
  ["vin|marsala|porto", 90, 0.1, 3, 0, 2, 0, 0, 0],
];

export function normalizeFood(text: unknown): string {
  return (text || "")
    .toString()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/’/g, "'")
    .trim();
}

// Mots entiers seulement, pluriel (s/x) toléré sur CHAQUE mot (« pommes de
// terre »). Une apostrophe ouvre un mot : « d'eau » doit trouver « eau ».
function wordRegExp(name: string): RegExp {
  const body = name
    .split(" ")
    .map((w) => (/['-]|[sx]$/.test(w) || w.length < 3 ? w.replace(/oeuf$/, "oeufs?") : `${w}[sx]?`))
    .join("\\s+");
  return new RegExp(`(?:^|[\\s'(/,+])${body}(?=$|[\\s'),/;.+:])`);
}
const TABLE = ROWS.flatMap(([names, energy, protein, carbs, fat, sugars, satFat, salt, fiber, kind]) => {
  const profile: FoodProfile = { energy, protein, carbs, fat, sugars, satFat, salt, fiber, plant: kind === "P", redMeat: kind === "R" };
  return names.split("|").map((name) => ({ re: wordRegExp(name), profile }));
});

const cache = new Map<string, FoodProfile | null>();
/** Profil d'un ingrédient connu de la table, ou null. */
export function lookupFood(name: unknown): FoodProfile | null {
  const key = normalizeFood(name);
  if (!key) return null;
  const known = cache.get(key);
  if (known !== undefined) return known;
  const found = TABLE.find(({ re }) => re.test(key))?.profile ?? null;
  cache.set(key, found);
  return found;
}

/* --- Poids ---------------------------------------------------------- */
// Mesures écrites DANS le nom (« 2 | | càs de crème »), puis poids d'une pièce.
const NAME_MEASURES: [RegExp, number][] = [
  [/^noix de beurre/, 10],
  [/^noisettes? de beurre/, 5],
  [/^filets? (d'|de )huile/, 10],
  [/^zestes? /, 3],
  [/^poignees? /, 30],
  [/^tranches? /, 40],
  [/^cubes? de bouillon|^bouillon cube/, 10],
  [/^(optionnel|facultatif)|quelques gouttes|pointe de couteau|^pincees? /, 1],
  [/^(cas|cs|c\. ?a ?s\.?|c\. ?a soupe|cuilleres? a soupe)( de| d')/, 15],
  [/^(cac|cc|c\. ?a ?c\.?|c\. ?a cafe|cuilleres? a cafe)( de| d')/, 5],
  [/^tasses? de farine/, 125],
  [/^tasses? de sucre/, 200],
  [/^tasses?/, 240],
  [/^verres?/, 200],
];
const PIECE_WEIGHTS: [RegExp, number][] = [
  [/jaunes? d'/, 18],
  [/blancs? d'oeuf/, 33],
  [/sachet de sucre vanille/, 8],
  [/sachet|levure/, 11],
  [/vanille/, 3],
  [/colorant|arome|extrait/, 1],
  [/^eclats? /, 15],
  [/curry|curcuma|paprika|cumin|cannelle|gingembre|poivre|piment|muscade|epice|persil|basilic|thym|laurier|coriandre|ciboulette|menthe|^sel\b/, 2],
  [/gelatine/, 2],
  [/crepes? dentelle/, 10],
  [/biscuits? a la cuillere|boudoirs?/, 200],
  [/feuilles? de brick/, 17],
  [/gousses? d'ail/, 5],
  [/\bail\b/, 40],
  [/boites? de/, 400],
  [/chorizo/, 200],
  [/chevre/, 180],
  [/mozzarella/, 125],
  [/yaourt/, 125],
  [/saucisse/, 130],
  [/^huile/, 10],
  [/^lait/, 250],
  [/(cuisse|blanc|escalope|filet)s? de (poulet|dinde)/, 150],
  [/poulet/, 1200],
  [/pate (brisee|feuilletee|sablee|a pizza)/, 230],
  [/oeuf/, 50],
  [/oignon/, 100],
  [/echalote/, 25],
  [/tomate/, 120],
  [/citron vert|lime/, 60],
  [/citron/, 100],
  [/pommes? de terre|patate/, 150],
  [/pomme/, 150],
  [/carotte/, 80],
  [/courgette/, 200],
  [/aubergine/, 250],
  [/poivron/, 150],
  [/banane/, 120],
  [/poireau/, 150],
  [/avocat/, 170],
];
const DEFAULT_PIECE_GRAMS = 60;

/** Poids approximatif (g) d'une ligne d'ingrédient. */
export function foodGrams(ing: FoodIngredient): number {
  const qty = Number(ing.qty) || 0;
  if (qty <= 0) return 0;
  const name = normalizeFood(ing.name);
  const u = normalizeFood(ing.unit);
  if (/^kgs?$/.test(u)) return qty * 1000;
  if (/^g$|^grammes?$/.test(u)) return qty;
  if (/^l$|^litres?$/.test(u)) return qty * 1000;
  if (/^dls?$/.test(u)) return qty * 100;
  if (/^cls?$/.test(u)) return qty * 10;
  if (/^mls?$/.test(u)) return qty;
  if (/pince/.test(u)) return qty;
  if (/sachet/.test(u)) return qty * 11;
  if (/soupe|^cas$|^cs$/.test(u)) return qty * 15;
  if (/cafe|^cac$|^cc$/.test(u)) return qty * 5;
  if (/botte/.test(u)) return qty * 30;
  if (/gousse/.test(u)) return qty * (/vanille/.test(name) ? 3 : 5);
  // Unité libre du foyer (« 1 tasse », « 2 tranches ») : lue comme si elle était dans le nom.
  const full = u && !/^pieces?$/.test(u) ? `${u} de ${name}` : name;
  const measure = NAME_MEASURES.find(([re]) => re.test(full) || re.test(name)) ?? PIECE_WEIGHTS.find(([re]) => re.test(full));
  return qty * (measure ? measure[1] : DEFAULT_PIECE_GRAMS);
}

export function foodItems(ingredients: unknown): FoodIngredient[] {
  return (Array.isArray(ingredients) ? ingredients : []).filter((ing: FoodIngredient) => ing && !ing.isSection && ing.name);
}

/* --- Total d'une recette -------------------------------------------- */
export interface FoodTotals {
  /** Somme de la recette entière. */
  sum: Omit<FoodProfile, "plant" | "redMeat">;
  /** Poids des ingrédients reconnus, et part du poids total qu'ils représentent. */
  grams: number;
  coverage: number;
  plantGrams: number;
  redMeatGrams: number;
}
export function sumFoods(items: FoodIngredient[], profiles: (FoodProfile | null)[]): FoodTotals {
  const sum = { energy: 0, protein: 0, carbs: 0, fat: 0, sugars: 0, satFat: 0, salt: 0, fiber: 0 };
  let grams = 0, total = 0, plantGrams = 0, redMeatGrams = 0;
  items.forEach((ing, i) => {
    const w = foodGrams(ing);
    total += w;
    const p = profiles[i];
    if (!p || w <= 0) return;
    grams += w;
    (Object.keys(sum) as (keyof typeof sum)[]).forEach((k) => { sum[k] += (p[k] / 100) * w; });
    if (p.plant) plantGrams += w;
    if (p.redMeat) redMeatGrams += w;
  });
  return { sum, grams, coverage: total > 0 ? grams / total : 0, plantGrams, redMeatGrams };
}

/* --- Nutri-Score : barème officiel en vigueur (aliments solides) ------ */
export type NutriGrade = "A" | "B" | "C" | "D" | "E";
const points = (value: number, thresholds: number[]) => thresholds.filter((t) => value > t).length;
const KJ = [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350];
const SUGARS = [3.4, 6.8, 10, 14, 17, 20, 24, 27, 31, 34, 37, 41, 44, 48, 51];
const SAT_FAT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SALT = Array.from({ length: 20 }, (_, i) => (i + 1) / 5);
const FIBER = [3, 4.1, 5.2, 6.3, 7.4];
const PROTEIN = [2.4, 4.8, 7.2, 9.6, 12, 14, 17];

export function nutriGrade({ sum, grams, plantGrams, redMeatGrams }: FoodTotals): NutriGrade | null {
  if (grams <= 0) return null;
  const per100 = (v: number) => (v / grams) * 100;
  const negative =
    points(per100(sum.energy) * 4.184, KJ) + points(per100(sum.sugars), SUGARS) + points(per100(sum.satFat), SAT_FAT) + points(per100(sum.salt), SALT);
  const plantPct = per100(plantGrams);
  const plantPts = plantPct > 80 ? 5 : plantPct > 60 ? 2 : plantPct > 40 ? 1 : 0;
  let proteinPts = points(per100(sum.protein), PROTEIN);
  if (per100(redMeatGrams) > 20) proteinPts = Math.min(2, proteinPts);
  // À partir de 11 points négatifs, les protéines ne rattrapent plus rien.
  const score = negative - points(per100(sum.fiber), FIBER) - plantPts - (negative >= 11 ? 0 : proteinPts);
  if (score <= 0) return "A";
  if (score <= 2) return "B";
  if (score <= 10) return "C";
  if (score <= 18) return "D";
  return "E";
}
