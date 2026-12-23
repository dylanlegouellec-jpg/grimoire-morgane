// Vercel invoque ce handler avec de vrais VercelRequest/VercelResponse,
// bien plus riches — seuls les champs effectivement utilisés ici sont
// modélisés, pour ne pas dépendre de @vercel/node (voir le commentaire de
// nutrition-estimate.ts : chaque fonction reste volontairement autonome).
interface ApiRequest {
  method?: string;
  body?: { title?: unknown; category?: unknown; ingredients?: unknown } | null;
}
interface ApiResponse {
  status(code: number): { json(body: unknown): void };
}

// Débarrasse le titre de tout caractère qui pourrait perturber le prompt
// ou l'URL (guillemets, retours à la ligne, crochets...) tout en gardant
// les lettres accentuées, chiffres, espaces, apostrophes et tirets — un
// titre de recette français reste lisible une fois nettoyé.
function sanitizeTitle(title: unknown): string {
  return String(title || '')
    .normalize('NFC')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s'’-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ------------------------------------------------------------------ */
/*  DU TITRE FRANÇAIS À LA DESCRIPTION DE LA PHOTO                      */
/*  Le modèle gratuit comprend mal le français (« cake » et « brownie »   */
/*  donnaient des muffins) et recopiait le même décor partout. On lui dit   */
/*  donc en anglais : la FORME du plat, ses parfums, puis un décor tiré au   */
/*  hasard, différent à chaque demande.                                      */
/* ------------------------------------------------------------------ */
// Du plus précis au plus général : le premier trouvé gagne. Sans accents,
// en minuscules (voir plain()).
const DISHES: [RegExp, string][] = [
  [/pains? au lait/, "hot dog buns, oblong soft bread rolls with shiny brown crust"],
  [/pains? perdus?/, "French toast slices"],
  [/mug ?cake/, "mug cake in a coffee mug"],
  [/cheese ?cake/, "cheesecake slice"],
  [/pancakes?/, "stack of pancakes"],
  [/cup ?cakes?/, "cupcakes"],
  [/muffins?/, "muffins"],
  [/brownies?/, "brownies, square pieces"],
  [/cookies?/, "cookies"],
  [/buches?/, "Swiss roll cake, sliced yule log"],
  [/marbre/, "marble loaf cake, sliced"],
  [/moelleux|fondant|coulant/, "chocolate lava cake"],
  [/quatre.?quarts|\bcakes?\b/, "loaf cake, sliced pound cake"],
  [/crepes?/, "folded French crepes"],
  [/gaufres?/, "Belgian waffles"],
  [/macarons?/, "French macarons"],
  [/mad[ae]l[ea]?ines?/, "French madeleines, shell-shaped cakes"],
  [/cremes? brulees?/, "creme brulee in a ramekin"],
  [/creme diplomate|creme patissiere/, "bowl of pastry cream"],
  [/danettes?|creme dessert|flans? patissiers?/, "pudding in small glass jars"],
  [/mousses?/, "mousse dessert in glasses"],
  [/tiramisus?/, "tiramisu slice"],
  [/far breton/, "baked custard cake, square slice"],
  [/sables?|palets?/, "shortbread cookies"],
  [/caramels?/, "caramel sauce in a glass jar"],
  [/gianduja|pralines?|truffes?/, "chocolate truffles"],
  [/brioches?/, "brioche loaf"],
  [/croissants?/, "croissants"],
  [/chouquettes?|choux|eclairs?/, "cream puffs"],
  [/crumbles?/, "fruit crumble in a baking dish"],
  [/clafoutis/, "clafoutis in a baking dish"],
  [/quiches?/, "quiche"],
  [/tartelettes?/, "small tarts"],
  [/tartes? tatins?/, "apple tarte tatin"],
  [/tartes?/, "tart"],
  [/pizzas?/, "pizza"],
  [/foc+ac+ias?/, "focaccia bread with rosemary"],
  [/empanadas?/, "empanadas"],
  [/samou?ssas?|samosas?/, "samosas"],
  [/rougail/, "sausage and tomato stew with rice"],
  [/lasagnes?/, "lasagna"],
  [/gratins?/, "gratin in a baking dish, melted cheese"],
  [/risottos?/, "risotto"],
  [/burgers?|hamburgers?/, "burger"],
  [/soupes?|veloutes?|potages?/, "bowl of soup"],
  [/salades?/, "bowl of salad"],
  [/currys?|caris?/, "curry with rice"],
  [/tacos?/, "tacos"],
  [/wraps?|burritos?/, "wrap cut in half"],
  [/sushis?|makis?/, "sushi rolls"],
  [/pates|spaghettis?|tagliatelles?|carbonara|bolognaise/, "plate of pasta"],
  [/gateaux?/, "round cake on a cake stand"],
  [/pains?/, "rustic bread loaf, sliced"],
  [/glaces?|sorbets?/, "ice cream scoops"],
  [/compotes?|confitures?/, "jam in a glass jar"],
];

// Parfums et ingrédients qui SE VOIENT. La farine ou les oeufs n'aident pas.
const FLAVOURS: [RegExp, string][] = [
  [/chocolat blanc/, "white chocolate"],
  [/chocolat|cacao|nutella/, "chocolate"],
  [/fruits? de la passion|passion/, "passion fruit"],
  [/mangues?/, "mango"],
  [/framboises?/, "raspberries"],
  [/fraises?/, "strawberries"],
  [/myrtilles?/, "blueberries"],
  [/cerises?/, "cherries"],
  [/citrons? verts?/, "lime"],
  [/citrons?/, "lemon"],
  [/oranges?/, "orange"],
  [/pommes? de terre/, "potatoes"],
  [/pommes?/, "apple"],
  [/poires?/, "pear"],
  [/bananes?/, "banana"],
  [/abricots?/, "apricot"],
  [/noix de coco|\bcoco\b/, "coconut"],
  [/pavot/, "poppy seeds"],
  [/noisettes?/, "hazelnuts"],
  [/amandes?/, "almonds"],
  [/pistaches?/, "pistachio"],
  [/caramel/, "caramel"],
  [/\bcafe\b/, "coffee"],
  [/matcha/, "matcha"],
  [/skyr|yaourt/, "yogurt"],
  [/vanille/, "vanilla"],
  [/chorizo/, "chorizo"],
  [/chevre/, "goat cheese"],
  [/saumon/, "salmon"],
  [/thon/, "tuna"],
  [/crevettes?/, "shrimp"],
  [/poulet/, "chicken"],
  [/boeuf|viande hachee/, "beef"],
  [/lardons?|bacon/, "bacon"],
  [/jambon/, "ham"],
  [/saucisses?/, "sausage"],
  [/courgettes?/, "zucchini"],
  [/carottes?/, "carrots"],
  [/champignons?/, "mushrooms"],
  [/epinards?/, "spinach"],
  [/poireaux?/, "leeks"],
  [/potiron|potimarron|courge\b/, "pumpkin"],
  [/poivrons?/, "bell pepper"],
  [/tomates?/, "tomato"],
];

// Décors : un élément de chaque liste, choisis par la graine. Neutres et en
// quelques mots : le modèle déteint les couleurs du décor sur le plat
// (une table verte donnait une bûche verte) et se perd dans les longues phrases.
const VIEWS = ["overhead view", "side view", "close-up", "three-quarter view"];
const SURFACES = ["white plate", "white marble table", "wooden board", "grey stone plate", "linen tablecloth", "baking tray"];
const LIGHTS = ["bright daylight", "warm sunlight", "soft window light", "dark moody background"];

function plain(text: unknown): string {
  return String(text || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/œ/gi, "oe").toLowerCase();
}

function findFlavours(text: string, max: number): string[] {
  const found: string[] = [];
  let rest = text;
  for (const [re, english] of FLAVOURS) {
    if (!re.test(rest)) continue;
    rest = rest.replace(new RegExp(re.source, "g"), " "); // « chocolat blanc » ne compte pas aussi comme « chocolat »
    if (!found.includes(english)) found.push(english);
  }
  return found.slice(0, max);
}

export function buildPrompt(title: string, category: unknown, ingredients: unknown, seed: number): string {
  const name = plain(title);
  const dish = DISHES.find(([re]) => re.test(name));
  const names = (Array.isArray(ingredients) ? ingredients.slice(0, 40) : []).map((i) => plain(i).slice(0, 80)).join(", ");
  // Le titre d'abord ; les ingrédients seulement s'il ne dit rien du goût
  // et que le plat n'est pas déjà décrit.
  let flavours = findFlavours(name, 3);
  if (!flavours.length && !dish) flavours = findFlavours(names, 3);
  const kind = category === "Sucré" ? "homemade French dessert" : "homemade French savory dish";
  const subject = dish ? dish[1] : `${title}, ${kind}`;
  const pick = (list: string[], step: number) => list[Math.floor(seed / step) % list.length];
  return [
    `food photography of ${flavours.length ? `${flavours.join(" and ")} ` : ""}${subject}`,
    `on a ${pick(SURFACES, 7)}`,
    pick(VIEWS, 1),
    pick(LIGHTS, 61),
    "delicious, realistic",
  ].join(", ");
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  // On s'assure que c'est bien une requête POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const { title, category, ingredients } = req.body || {};
  const cleanTitle = sanitizeTitle(title);
  if (!cleanTitle) {
    return res.status(400).json({ error: 'Titre de recette manquant.' });
  }

  // Graine au hasard : redemander une illustration en donne une NOUVELLE,
  // dans un autre décor.
  const seed = Math.floor(Math.random() * 1_000_000_000);
  const prompt = buildPrompt(cleanTitle.slice(0, 120), category, ingredients, seed);

  // Pollinations.ai génère l'image directement à partir de l'URL — on
  // encode le texte pour qu'il soit lisible dans un lien web, et on force
  // une haute résolution + le modèle le plus qualitatif disponible côté
  // Pollinations pour du photoréalisme (flux).
  const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&model=flux&seed=${seed}`;

  try {
    // On renvoie l'URL gratuite à l'application
    res.status(200).json({ imageUrl: imageUrl });

  } catch (error) {
    console.error("Erreur de génération :", error);
    res.status(500).json({ error: "Impossible de générer l'illustration pour le moment." });
  }
}
