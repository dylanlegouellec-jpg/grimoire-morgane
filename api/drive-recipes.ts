import { createSign } from "node:crypto";
import { sameTitle, titleKey } from "../src/utils/driveTitles.js";

/* ------------------------------------------------------------------ */
/*  POST /api/drive-recipes — les nouvelles recettes du dossier Drive    */
/*                                                                      */
/*  Le dossier est partagé en lecture avec un « compte de service »      */
/*  Google (l'adresse de l'app) : elle ne voit que lui. Sa clé reste ici,  */
/*  dans la variable GOOGLE_SERVICE_ACCOUNT (le fichier JSON entier).       */
/*                                                                        */
/*  Le jeton de l'utilisateur sert à lire la base : ses règles d'accès      */
/*  décident donc si le foyer est le sien et s'il a un dossier relié.        */
/*                                                                          */
/*  { householdId }            -> { files, known, unreadable }               */
/*  { householdId, all: true } -> pareil, y compris les recettes ignorées     */
/*  { householdId, seen: [] }  -> note ces fichiers comme traités              */
/* ------------------------------------------------------------------ */
interface ApiRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: { householdId?: unknown; all?: unknown; seen?: unknown } | null;
}
interface ApiResponse {
  status(code: number): { json(body: unknown): void };
}
interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
}
interface FoundFile extends DriveItem {
  category: string | null;
}

// Mêmes valeurs publiques que src/constants/index.ts (voir keep-alive.ts).
const SUPABASE_URL = process.env.SUPABASE_URL || "https://mdvzdbbbueekrbzghetd.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1kdnpkYmJidWVla3JiemdoZXRkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY2ODA2ODcsImV4cCI6MjEwMjI1NjY4N30.nv1eLh9PViCPUk0OZ5herFMJyIcZuUgyJgETQz6IMis";

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
const DOC = "application/vnd.google-apps.document";
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const MAX_DEPTH = 3;
const MAX_FILES = 60;
const PARALLEL = 8;
const MAX_TEXT = 60_000;
const TIMEOUT_MS = 9000;

const request = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });

async function database(path: string, auth: string, init: RequestInit = {}): Promise<Record<string, unknown>[]> {
  const res = await request(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!res.ok) throw Object.assign(new Error(`Base : ${res.status}`), { status: res.status });
  const text = await res.text();
  return text ? JSON.parse(text) : [];
}

const markSeen = (householdId: string, ids: string[], auth: string) =>
  database("drive_seen_files", auth, {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify(ids.map((file_id) => ({ household_id: householdId, file_id }))),
  });

async function googleToken(rawKey: string): Promise<string> {
  const key = JSON.parse(rawKey) as { client_email: string; private_key: string };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claim = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 600,
  })}`;
  const signature = createSign("RSA-SHA256").update(claim).sign(key.private_key, "base64url");
  const res = await request("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${claim}.${signature}` }),
  });
  if (!res.ok) throw new Error(`Connexion Google : ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function driveGet(url: string, token: string): Promise<Response> {
  const res = await request(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Drive : ${res.status}`);
  return res;
}

async function listFolder(folderId: string, token: string): Promise<DriveItem[]> {
  const items: DriveItem[] = [];
  let pageToken = "";
  do {
    const query = new URLSearchParams({
      q: `'${folderId.replace(/['\\]/g, "")}' in parents and trashed = false`,
      fields: "nextPageToken,files(id,name,mimeType)",
      orderBy: "name",
      pageSize: "200",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      ...(pageToken ? { pageToken } : {}),
    });
    const page = (await (await driveGet(`${DRIVE}?${query}`, token)).json()) as { files?: DriveItem[]; nextPageToken?: string };
    items.push(...(page.files || []));
    pageToken = page.nextPageToken || "";
  } while (pageToken);
  return items;
}

// Sous-dossiers « Salé » / « Sucré » : ils donnent la catégorie.
async function walk(folderId: string, token: string, category: string | null = null, depth = 0): Promise<FoundFile[]> {
  const items = await listFolder(folderId, token);
  const nested = await Promise.all(items.filter((i) => i.mimeType === FOLDER && depth < MAX_DEPTH).map((folder) => {
    const key = titleKey(folder.name);
    return walk(folder.id, token, key.startsWith("sucre") ? "Sucré" : key.startsWith("sale") ? "Salé" : category, depth + 1);
  }));
  return [
    ...items.filter((i) => i.mimeType !== FOLDER && titleKey(i.name) !== "modele").map((i) => ({ ...i, category })),
    ...nested.flat(),
  ];
}

// « Tiramisu.docx » : l'extension ne fait pas partie du titre.
const titleOf = (file: DriveItem) => (file.mimeType === DOC ? file.name : file.name.replace(/\.[a-z0-9]{2,5}$/i, "")).trim();
const isReadable = (file: DriveItem) => file.mimeType === DOC || file.mimeType.startsWith("text/");

async function readText(file: DriveItem, token: string): Promise<string> {
  const url = `${DRIVE}/${encodeURIComponent(file.id)}`;
  const res = await driveGet(
    file.mimeType === DOC ? `${url}/export?mimeType=text%2Fplain` : `${url}?alt=media&supportsAllDrives=true`,
    token
  );
  return (await res.text()).slice(0, MAX_TEXT);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Méthode non autorisée" });
  const auth = String(req.headers?.authorization || "");
  const { householdId, all, seen } = req.body || {};
  if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Connexion requise" });
  if (typeof householdId !== "string" || !UUID.test(householdId)) return res.status(400).json({ error: "Foyer invalide" });

  try {
    const folder = (await database(`drive_folders?select=folder_id&household_id=eq.${householdId}`, auth))[0];
    if (!folder) return res.status(403).json({ error: "Aucun dossier relié à ce foyer" });

    if (Array.isArray(seen)) {
      const ids = seen.filter((id): id is string => typeof id === "string" && /^[\w-]{1,120}$/.test(id)).slice(0, 200);
      if (ids.length) await markSeen(householdId, ids, auth);
      return res.status(200).json({ ok: true });
    }

    const key = process.env.GOOGLE_SERVICE_ACCOUNT;
    if (!key) return res.status(503).json({ error: "Clé Google absente", code: "not_configured" });
    const token = await googleToken(key);

    const [found, seenRows, recipes] = await Promise.all([
      walk(String(folder.folder_id), token),
      database(`drive_seen_files?select=file_id&household_id=eq.${householdId}`, auth),
      database(`recipes?select=title&household_id=eq.${householdId}`, auth),
    ]);
    const seenIds = new Set(seenRows.map((r) => r.file_id));
    const inBook = found.filter((f) => recipes.some((r) => sameTitle(titleOf(f), String(r.title || ""))));
    // Déjà dans le grimoire : noté, pour ne pas revenir si le titre change ou
    // si la recette est supprimée.
    const toMark = inBook.filter((f) => !seenIds.has(f.id)).map((f) => f.id);
    if (toMark.length) await markSeen(householdId, toMark, auth);

    const fresh = found.filter((f) => !inBook.includes(f) && (all === true || !seenIds.has(f.id)));
    const readable = fresh.filter(isReadable).slice(0, MAX_FILES);
    const files: { id: string; name: string; category: string | null; text: string }[] = [];
    for (let i = 0; i < readable.length; i += PARALLEL) {
      files.push(...(await Promise.all(readable.slice(i, i + PARALLEL).map(async (f) => (
        { id: f.id, name: titleOf(f), category: f.category, text: await readText(f, token) }
      )))));
    }
    return res.status(200).json({ files, known: inBook.length, unreadable: fresh.filter((f) => !isReadable(f)).map((f) => f.name) });
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 401) return res.status(401).json({ error: "Connexion requise" });
    console.error("Import Drive :", error);
    return res.status(502).json({ error: "Lecture du dossier impossible" });
  }
}
