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
  [/pains? au lait/, "several small oval golden milk bread rolls with shiny egg wash crust, piled in a basket"],
  [/pains? perdus?/, "slices of golden French toast stacked on a plate"],
  [/mug ?cake/, "a cake baked inside a ceramic coffee mug, with a spoon"],
  [/cheese ?cake/, "a slice of creamy cheesecake with a biscuit base"],
  [/pancakes?/, "a tall stack of fluffy round pancakes"],
  [/cup ?cakes?/, "several cupcakes with swirled frosting"],
  [/muffins?/, "several muffins with domed tops"],
  [/brownies?/, "fudgy square brownies cut into flat squares, stacked, with a crackled shiny top"],
  [/cookies?/, "large round flat cookies with melting chunks, on a baking sheet"],
  [/buches?/, "a Yule log cake, long rolled cake shaped like a log, one slice cut showing the spiral"],
  [/marbre/, "a sliced marble loaf cake showing dark and light swirls"],
  [/moelleux|fondant|coulant/, "a round chocolate lava cake cut open with a molten center"],
  [/quatre.?quarts|\bcakes?\b/, "a rectangular loaf cake baked in a loaf tin, with several slices cut in front"],
  [/crepes?/, "thin folded French crepes on a plate"],
  [/gaufres?/, "golden Belgian waffles with deep square pockets"],
  [/macarons?/, "colorful smooth French macarons with ruffled feet, lined up"],
  [/mad[ae]l[ea]?ines?/, "shell-shaped French madeleines"],
  [/cremes? brulees?/, "creme brulee in a shallow ramekin with a cracked caramelized sugar crust"],
  [/creme diplomate|creme patissiere/, "a bowl of thick smooth vanilla pastry cream with a whisk"],
  [/danettes?|creme dessert|flans? patissiers?/, "small glass jars of silky dessert cream"],
  [/mousses?/, "airy mousse in small glasses"],
  [/tiramisus?/, "a square portion of tiramisu showing its layers, cocoa on top"],
  [/far breton/, "a square slice of far breton, dense golden custard cake with a browned top"],
  [/sables?|palets?/, "thick round golden butter shortbread cookies, stacked"],
  [/caramels?/, "a glass jar of glossy caramel sauce dripping from a spoon"],
  [/gianduja|pralines?|truffes?/, "small glossy chocolate confections on parchment paper"],
  [/brioches?/, "a braided golden brioche loaf, partly sliced"],
  [/croissants?/, "flaky golden croissants"],
  [/chouquettes?|choux|eclairs?/, "golden choux pastries filled with cream"],
  [/crumbles?/, "a baking dish of crumble with a rough golden topping"],
  [/clafoutis/, "a round baking dish of clafoutis studded with fruit"],
  [/quiches?/, "a round quiche in a fluted crust with one slice removed"],
  [/tartelettes?/, "several small individual tarts in fluted crusts"],
  [/tartes? tatins?/, "an upside-down caramelized apple tart"],
  [/tartes?/, "a round tart in a fluted crust, one slice cut out"],
  [/pizzas?/, "a whole pizza with a blistered crust"],
  [/foc+ac+ias?/, "a rectangular golden focaccia with dimples, rosemary and coarse salt"],
  [/empanadas?/, "golden half-moon empanadas with crimped edges, one cut open"],
  [/samou?ssas?|samosas?/, "crispy golden triangular samosas with a small bowl of sauce"],
  [/rougail/, "a Creole stew of sliced smoked sausages in chunky tomato sauce, with a bowl of rice"],
  [/lasagnes?/, "a square portion of lasagna showing its layers"],
  [/gratins?/, "a baking dish of bubbling gratin with a browned cheese crust"],
  [/risottos?/, "a shallow bowl of creamy risotto"],
  [/burgers?|hamburgers?/, "a tall burger in a toasted bun"],
  [/soupes?|veloutes?|potages?/, "a bowl of thick soup seen with a spoon and bread"],
  [/salades?/, "a wide bowl of fresh colorful salad"],
  [/currys?|caris?/, "a bowl of curry with rice"],
  [/tacos?/, "folded tacos lined up"],
  [/wraps?|burritos?/, "a wrap cut in half showing its filling"],
  [/sushis?|makis?/, "assorted sushi rolls on a slate"],
  [/pates|spaghettis?|tagliatelles?|carbonara|bolognaise/, "a plate of pasta coated in sauce"],
  [/gateaux?/, "a whole round cake on a cake stand with one slice cut out"],
  [/pains?/, "rustic crusty bread loaves, one sliced"],
  [/glaces?|sorbets?/, "scoops of ice cream in a bowl"],
  [/compotes?|confitures?/, "a glass jar of homemade fruit preserve with a spoon"],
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
  [/skyr|yaourt/, "a spoonful of thick white yogurt"],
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

// Décors : un élément de chaque liste, choisis par la graine.
const VIEWS = ["overhead flat lay view", "three-quarter view", "low side view, close-up", "wide view with the whole dish visible", "macro close-up on the texture"];
const SURFACES = ["white marble countertop", "pale blue linen tablecloth", "dark slate surface", "terracotta tiled table", "sage green painted table", "light oak table", "cream ceramic plate on a striped cloth", "vintage baking tray with parchment paper"];
const LIGHTS = ["bright morning window light", "golden late afternoon sunlight with long shadows", "soft overcast daylight", "moody candlelit ambiance", "crisp airy studio light"];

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
    `Photo of ${subject}${flavours.length ? `, made with ${flavours.join(" and ")}` : ""}`,
    pick(VIEWS, 1),
    `on a ${pick(SURFACES, 7)}`,
    pick(LIGHTS, 61),
    "realistic homemade food photography, appetizing, sharp detail, no text",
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
