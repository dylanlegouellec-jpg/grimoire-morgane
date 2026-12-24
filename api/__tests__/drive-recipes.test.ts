import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import handler from "../drive-recipes";

const HOUSE = "11111111-2222-3333-4444-555555555555";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KEY = JSON.stringify({ client_email: "app@x.iam", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
const DOC = "application/vnd.google-apps.document";
const FOLDER = "application/vnd.google-apps.folder";

let linked = true;
let calls: { url: string; init: RequestInit }[] = [];
const json = (value: unknown) => new Response(JSON.stringify(value));

beforeEach(() => {
  linked = true;
  calls = [];
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT", KEY);
  vi.stubGlobal("fetch", vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = decodeURIComponent(String(input).replace(/\+/g, " "));
    calls.push({ url, init });
    if (url.includes("/drive_folders")) return json(linked ? [{ folder_id: "root" }] : []);
    if (url.includes("/drive_seen_files")) return init.method === "POST" ? new Response(null, { status: 201 }) : json([{ file_id: "ignored" }]);
    if (url.includes("/recipes?")) return json([{ title: "Focaccia" }]);
    if (url.includes("oauth2")) return json({ access_token: "tok" });
    if (url.includes("'root' in parents")) return json({ files: [{ id: "sweet", name: "Sucré", mimeType: FOLDER }, { id: "m", name: "Modèle", mimeType: DOC }, { id: "fo", name: "Foccacia.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }] });
    if (url.includes("'sweet' in parents")) return json({ files: [{ id: "new", name: "Tarte", mimeType: DOC }, { id: "ignored", name: "Flan", mimeType: DOC }, { id: "pdf", name: "Scan.pdf", mimeType: "application/pdf" }] });
    if (url.includes("/export")) return new Response("Ingrédients :");
    throw new Error(`Appel inattendu ${url}`);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const call = async (body: Record<string, unknown>, authorization: string | undefined = "Bearer u") => {
  let out = { status: 0, body: {} as Record<string, unknown> };
  await handler({ method: "POST", headers: { authorization }, body }, { status: (status) => ({ json: (b) => { out = { status, body: b as Record<string, unknown> }; } }) });
  return out;
};

it("ne renvoie que les nouvelles fiches, avec la catégorie du dossier", async () => {
  expect(await call({ householdId: HOUSE })).toEqual({
    status: 200,
    body: { files: [{ id: "new", name: "Tarte", category: "Sucré", text: "Ingrédients :" }], known: 1, unreadable: ["Scan.pdf"] },
  });
  const marked = calls.find((c) => c.init.method === "POST" && c.url.includes("drive_seen_files"));
  expect(JSON.parse(String(marked?.init.body))).toEqual([{ household_id: HOUSE, file_id: "fo" }]);
});

it("revoit aussi les recettes ignorées sur demande", async () => {
  const { body } = await call({ householdId: HOUSE, all: true });
  expect((body.files as { id: string }[]).map((f) => f.id)).toEqual(["new", "ignored"]);
});

it("n'appelle jamais Google pour un foyer sans dossier relié", async () => {
  linked = false;
  expect((await call({ householdId: HOUSE })).status).toBe(403);
  expect(calls.some((c) => c.url.includes("google"))).toBe(false);
});

it("refuse sans connexion ou avec un foyer invalide, et signale la clé absente", async () => {
  expect((await call({ householdId: HOUSE }, "")).status).toBe(401);
  expect((await call({ householdId: "x&select=*" })).status).toBe(400);
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT", "");
  expect(await call({ householdId: HOUSE })).toMatchObject({ status: 503, body: { code: "not_configured" } });
});
