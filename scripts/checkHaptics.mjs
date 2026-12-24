/* ------------------------------------------------------------------ */
/*  Retour tactile dans un vrai navigateur (npm run test:haptics)       */
/*  Touche les onglets et les boutons du doigt (vrais événements          */
/*  tactiles) en se présentant comme un Android puis comme un iPhone :     */
/*   - Android : chaque appui appelle navigator.vibrate ;                   */
/*   - iPhone : chaque appui tombe sur l'interrupteur natif du bouton, qui   */
/*     bascule, et l'action se fait quand même.                              */
/*  Ne prouve pas que l'iPhone vibre : seul un vrai appareil peut le dire.    */
/* ------------------------------------------------------------------ */
import { spawn } from "node:child_process";
import { chromium, devices } from "playwright";

const PORT = Number(process.env.HAPTICS_PORT || 5198);
const URL = `http://127.0.0.1:${PORT}/?atelier=1`;
const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? "✔" : "✘"} ${message}`);
  if (!ok) failures.push(message);
};
const server = spawn("node", ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => server.kill());

async function run(browser, name, device, isIphone) {
  const context = await browser.newContext({ ...devices[device], serviceWorkers: "block" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((iphone) => {
    localStorage.setItem("grimoire_onboarding_completed", "1");
    window.__felt = [];
    if (iphone) {
      delete Navigator.prototype.vibrate; // Safari ne l'a pas
      document.addEventListener("click", (e) => { if (e.isTrusted && e.target.matches?.("input[switch]")) window.__felt.push("switch"); }, true);
    } else {
      const real = navigator.vibrate.bind(navigator);
      navigator.vibrate = (p) => { const ok = real(p); if (ok) window.__felt.push(p); return ok; };
    }
  }, isIphone);
  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".recipe-card");
  await page.waitForTimeout(3500); // fin de l'animation d'ouverture

  const tap = async (label, selector, done) => {
    await page.evaluate(() => { window.__felt.length = 0; });
    const target = page.locator(`${selector}:visible`).first();
    await target.scrollIntoViewIfNeeded({ timeout: 5000 });
    const box = await target.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(700);
    const felt = await page.evaluate(() => window.__felt);
    const happened = await page.evaluate(done.fn, done.arg);
    check(felt.length >= 1 && happened, `${name} · ${label} : retour tactile ${JSON.stringify(felt)}, action ${happened ? "faite" : "PAS faite"}`);
  };
  const isActive = (tab) => ({ fn: (t) => !!document.querySelector(`.nav-btn.active[data-tab="${t}"]`), arg: tab });
  const tabs = await page.$$eval(".nav-btn", (els) => els.map((e) => e.dataset.tab));
  for (const tab of [...tabs.slice(1), tabs[0]]) await tap(`onglet ${tab}`, `.nav-btn[data-tab="${tab}"]`, isActive(tab));
  await tap("filtre", ".filter-pill:nth-child(2)", { fn: () => document.querySelector(".filter-pill:nth-child(2)").classList.contains("active") });
  await tap("ouvrir les réglages", ".app-header-settings-btn", { fn: () => !!document.querySelector(".modal-close") });
  await tap("sous-menu des réglages", ".ios-row:nth-child(1)", { fn: () => !!document.querySelector(".modal-back") });
  await tap("retour", ".modal-back", { fn: () => !document.querySelector(".modal-back") });
  await tap("fermer", ".modal-close", { fn: () => !document.querySelector(".modal-close") });
  await tap("cœur d'une recette", ".recipe-card .fav-btn", { fn: () => !!document.querySelector(".recipe-card .fav-btn.active") && !document.querySelector(".modal-close") });
  await tap("ouvrir une recette (photo)", ".recipe-card .illus-wrap", { fn: () => !!document.querySelector(".detail-scroll") });
  await tap("fermer la fiche", ".detail-scroll .modal-close", { fn: () => !document.querySelector(".detail-scroll") });
  await page.waitForTimeout(900); // la photo finit de revenir dans sa carte
  await tap("ouvrir une recette (texte)", ".recipe-card .card-body", { fn: () => !!document.querySelector(".detail-scroll") });
  await tap("fermer la fiche", ".detail-scroll .modal-close", { fn: () => !document.querySelector(".detail-scroll") });
  await page.waitForTimeout(900);
  // Appui long : le menu s'ouvre et reste ouvert une fois le doigt levé.
  await page.evaluate(() => { window.__felt.length = 0; });
  const card = await page.locator(".recipe-card:visible .card-body").first().boundingBox();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: card.x + 40, y: card.y + 40 }] });
  await page.waitForTimeout(1100);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(600);
  const held = await page.evaluate(() => ({ menu: !!document.querySelector(".recipe-options-modal"), felt: window.__felt }));
  check(held.menu && (isIphone || held.felt.length === 1), `${name} · maintenir une recette : menu ${held.menu ? "ouvert" : "FERMÉ"}, retour ${JSON.stringify(held.felt)}`);
  check(errors.length === 0, `${name} · aucune erreur JavaScript ${errors[0] || ""}`);
  await context.close();
}

try {
  for (let i = 0; ; i++) {
    if (await fetch(URL).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("Le serveur de prévisualisation ne répond pas");
    await new Promise((r) => setTimeout(r, 250));
  }
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  await Promise.all([run(browser, "Android", "Pixel 7", false), run(browser, "iPhone", "iPhone 15", true)]);
  await browser.close();
} catch (err) {
  failures.push(String(err));
  console.error(err);
}
server.kill();
console.log(failures.length ? `\n${failures.length} vérification(s) en échec.` : "\nRetour tactile OK.");
process.exit(failures.length ? 1 : 0);
