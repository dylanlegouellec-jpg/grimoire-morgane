import { lookupFood, normalizeFood, type FoodIngredient, type FoodProfile } from "../src/utils/foodFacts.js";

/* ------------------------------------------------------------------ */
/*  Recherche d'un aliment inconnu de la table locale sur Open Food Facts  */
/*  (côté serveur : pas de blocage CORS). Cache + disjoncteur en mémoire,   */
/*  vidés à chaque démarrage à froid. Le « _ » du nom évite que Vercel en    */
/*  fasse une fonction publique.                                              */
/* ------------------------------------------------------------------ */
const OFF_SEARCH_URL = process.env.OFF_PROXY_URL || "https://world.openfoodfacts.org/cgi/search.pl";
const FETCH_TIMEOUT_MS = 2500;
const STOPWORDS = new Set(["de", "du", "des", "la", "le", "les", "un", "une", "et", "au", "aux", "en", "à"]);

const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 2 * 60 * 1000;
let consecutiveFailures = 0;
let circuitOpenUntil = 0;
const memoryCache = new Map<string, FoodProfile | null>();

function isCircuitOpen(): boolean {
  return Date.now() < circuitOpenUntil;
}
function recordFetchSuccess(): void {
  consecutiveFailures = 0;
  circuitOpenUntil = 0;
}
function recordFetchFailure(): void {
  consecutiveFailures += 1;
  if (consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  }
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function significantTokens(name: string): string[] {
  return normalizeFood(name)
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}
function isRelevantMatch(ingredientName: string, productName: unknown): boolean {
  const tokens = significantTokens(ingredientName);
  if (!tokens.length) return false;
  const prodNorm = normalizeFood(productName || "");
  if (!prodNorm) return false;
  return tokens.some((t) => prodNorm.includes(t));
}

function extractProfile(nutriments: Record<string, unknown> | null | undefined): FoodProfile | null {
  if (!nutriments) return null;
  const read = (key: string) => (nutriments[key] == null ? NaN : Number(nutriments[key]));
  const profile = {
    energy: read("energy-kcal_100g"),
    protein: read("proteins_100g"),
    carbs: read("carbohydrates_100g"),
    fat: read("fat_100g"),
    sugars: read("sugars_100g"),
    satFat: read("saturated-fat_100g"),
    salt: read("salt_100g"),
  };
  if (!Object.values(profile).every((v) => Number.isFinite(v) && v >= 0)) return null;
  return { ...profile, fiber: Math.max(0, read("fiber_100g") || 0) };
}

async function lookupIngredientOnline(name: string): Promise<FoodProfile | null> {
  const key = normalizeFood(name);
  if (!key) return null;
  if (memoryCache.has(key)) return memoryCache.get(key) ?? null;
  if (isCircuitOpen()) return null;

  let res: Response | undefined;
  try {
    const params = new URLSearchParams({
      search_terms: name,
      search_simple: "1",
      action: "process",
      json: "1",
      page_size: "8",
      fields: "product_name,nutriments",
    });
    res = await fetchWithTimeout(`${OFF_SEARCH_URL}?${params.toString()}`, FETCH_TIMEOUT_MS);
  } catch {
    recordFetchFailure();
    return null;
  }

  try {
    if (!res || !res.ok) throw new Error(`réponse HTTP invalide (${res ? res.status : "?"})`);
    const data = await res.json();
    const products = Array.isArray(data && data.products) ? data.products : [];

    let profile: FoodProfile | null = null;
    for (const product of products) {
      if (!isRelevantMatch(name, product.product_name)) continue;
      const candidate = extractProfile(product.nutriments);
      if (candidate) {
        profile = candidate;
        break;
      }
    }
    recordFetchSuccess();
    memoryCache.set(key, profile);
    return profile;
  } catch {
    return null;
  }
}

/** Table locale d'abord ; Open Food Facts seulement pour ce qu'elle ne connaît pas. */
export function findFoods(items: FoodIngredient[]): Promise<(FoodProfile | null)[]> {
  return Promise.all(items.map((ing) => lookupFood(ing.name) ?? lookupIngredientOnline(ing.name || "")));
}
