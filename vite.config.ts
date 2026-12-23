import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { countGrimoireLoc } from "./scripts/countLoc.ts";
import { buildCodeManifest } from "./scripts/codeMap.ts";
import { getBuildInfo } from "./scripts/buildInfo.ts";
import type { WorkboxPlugin } from "workbox-core";

// DishArt.tsx (handleImgError) retente une image en échec avec un
// paramètre anti-cache `?retry=<timestamp>`, jamais réutilisé deux fois —
// sans ceci, cette URL matche quand même les règles CacheFirst ci-dessous
// (elles ne filtrent que sur host/chemin, jamais sur la query string) et
// s'y retrouve mise en cache comme une entrée à part entière, permanente,
// qui ne sera plus jamais redemandée. Résultat mesuré : le compteur
// "Images en cache" du Panneau de Diagnostics grimpe sans fin au fil des
// ratés réseau, sans le moindre rapport avec le nombre réel de recettes
// illustrées. Ce plugin Workbox normalise la clé de cache (lecture ET
// écriture) en retirant ce paramètre : la version d'origine et sa
// tentative retentée retombent alors sur la même entrée. Un vrai échec
// réseau n'est de toute façon jamais mis en cache (cacheableResponse
// n'accepte que les statuts 0/200 ci-dessous) : rien ne force donc jamais
// une réponse cassée à ressortir du cache pour une entrée déjà normalisée.
//
// RÉGRESSION (corrigée ici) : la première version passait "retry" en
// paramètre d'une fonction fabrique englobante, capturé par closure dans
// `cacheKeyWillBeUsed` — invisible dans le code source de ce fichier,
// mais generateSW (vite-plugin-pwa/workbox-build) sérialise chaque
// fonction de `runtimeCaching` isolément via `Function.prototype.
// toString()` pour l'écrire telle quelle dans le service worker statique
// généré, SANS jamais capturer les variables de portée englobante d'une
// closure. Résultat vérifié dans dist/sw.js : `paramName` s'y retrouvait
// comme identifiant libre, jamais défini dans ce fichier — une ReferenceError
// à CHAQUE appel de cacheKeyWillBeUsed (lecture ET écriture), qui a cassé
// le chargement de absolument toutes les images (Supabase Storage ET
// Pollinations), quel que soit l'état du réseau, dès l'activation de ce
// nouveau service worker. Plus aucune valeur ne doit venir d'une portée
// englobante ici : "retry" est donc écrit en dur, directement à l'intérieur
// de la fonction elle-même, pour survivre intacte à cette sérialisation.
function ignoreRetryCacheBust(): WorkboxPlugin {
  return {
    cacheKeyWillBeUsed: async ({ request }) => {
      const url = new URL(request.url);
      url.searchParams.delete("retry");
      return url.toString();
    },
  };
}

// Limite gratuite dépassée, Pollinations répond 402 avec une BANNIÈRE
// publicitaire en guise d'image, que <img> afficherait comme une photo :
// on la transforme en échec, DishArt montre alors le dessin du Grimoire.
// Sérialisée comme ci-dessus : aucune variable extérieure.
function rejectErrorImages(): WorkboxPlugin {
  return {
    fetchDidSucceed: async ({ request, response }) => {
      if (request.destination === "image" && response.status >= 400) throw new Error("Image refusée : " + response.status);
      return response;
    },
  };
}

// Calculé une seule fois au démarrage de Vite (dev ET build) — jamais dans
// le navigateur, voir scripts/countLoc.ts. `vitest.config.ts` définit la
// même constante de la même façon : les deux doivent rester synchronisés.
const GRIMOIRE_LOC = countGrimoireLoc(fileURLToPath(new URL("./src", import.meta.url)));
// Carte du code du Panneau de Diagnostics (voir scripts/codeMap.ts) — calculée
// une seule fois ici, comme GRIMOIRE_LOC ci-dessus. `vitest.config.ts` doit
// définir la même constante, sans quoi `__GRIMOIRE_CODE__` serait indéfinie
// pendant les tests.
const GRIMOIRE_CODE = buildCodeManifest(fileURLToPath(new URL(".", import.meta.url)));
// Version de l'app (commit + date de construction) du Panneau de Diagnostics, voir
// scripts/buildInfo.ts — même remarque : `vitest.config.ts` doit définir la même
// constante.
const GRIMOIRE_BUILD = getBuildInfo();

/* ------------------------------------------------------------------ */
/*  PWA — mode hors-ligne réel                                          */
/*                                                                        */
/*  Avant : manifest.json existait mais aucun service worker n'était      */
/*  enregistré nulle part dans le code (voir src/main.jsx). Résultat :    */
/*  un utilisateur ouvrant l'app sans réseau n'avait AUCUNE garantie que  */
/*  le shell (HTML/JS/CSS) se charge, quelles que soient les données      */
/*  déjà présentes dans localStorage — l'app pouvait tout simplement ne   */
/*  pas démarrer, précisément dans le scénario visé ("au fond d'un        */
/*  supermarché").                                                        */
/*                                                                        */
/*  Maintenant : vite-plugin-pwa (Workbox) précache l'app shell au         */
/*  premier chargement, et applique une stratégie "NetworkFirst" sur       */
/*  les appels Supabase — on tente toujours le réseau en premier (les      */
/*  données les plus fraîches), mais on retombe sur la dernière réponse    */
/*  connue si le réseau ne répond pas dans les temps. Ça vient en          */
/*  complément, pas en remplacement, de la synchronisation applicative     */
/*  déjà en place (localStorage + file hors-ligne, voir                    */
/*  utils/localCache.js et utils/offlineQueue.js) : le service worker       */
/*  garantit que l'app démarre, la couche applicative garantit qu'elle      */
/*  reste utilisable une fois démarrée.                                    */
/* ------------------------------------------------------------------ */
// Date de construction : écrite dans /version.json (pas précaché, voir
// globPatterns), JAMAIS dans le code. Une date dans le code changeait le nom
// de tous les fichiers à chaque déploiement, même sans aucun changement, et
// chaque téléphone retéléchargeait toute l'app (~2 Mo). Voir fetchBuildDate,
// utils/diagnostics.ts.
function versionFile(): Plugin {
  return {
    name: "grimoire-version-file",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify(GRIMOIRE_BUILD) });
    },
  };
}

// Bibliothèques dans leurs propres fichiers : leur nom ne change que si
// elles sont mises à jour, donc un déploiement de l'app ne les fait pas
// retélécharger (avant : tout était dans le fichier principal, qui change à
// chaque version).
function vendorChunk(id: string): string | undefined {
  if (!id.includes("node_modules")) return undefined;
  if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "vendor-react";
  if (/node_modules\/@supabase\//.test(id)) return "vendor-supabase";
  if (/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return "vendor-motion";
  return undefined;
}

export default defineConfig({
  define: {
    __GRIMOIRE_LOC__: JSON.stringify(GRIMOIRE_LOC),
    __GRIMOIRE_CODE__: JSON.stringify(GRIMOIRE_CODE),
    __GRIMOIRE_BUILD__: JSON.stringify({ commit: GRIMOIRE_BUILD.commit }),
  },
  build: {
    // Minification du CSS par esbuild (comme avec Vite 5), pas Lightning CSS
    // (défaut de Vite 8) : Lightning CSS supprimait le « backdrop-filter » de
    // la barre de navigation (elle perdait son flou) et réécrivait d'autres
    // règles. Le CSS produit par esbuild a été vérifié écran par écran.
    cssMinify: "esbuild",
    rollupOptions: {
      output: { manualChunks: vendorChunk },
    },
  },
  plugins: [
    react(),
    versionFile(),
    VitePWA({
      // "prompt" : une nouvelle version s'installe puis ATTEND que l'utilisateur tape
      // sur « Recharger » (bandeau, utils/appUpdate.ts). Avant : "autoUpdate", qui
      // activait la nouvelle version tout seul et rechargeait l'onglet — une recette
      // en cours de saisie pouvait disparaître. Avec "prompt", l'ancienne version
      // garde ses propres fichiers en cache jusque-là : pas de 404 sur du code supprimé.
      registerType: "prompt",
      // Le plugin ajoute de lui-même les icônes du manifeste au précache (en plus de
      // `globPatterns`, que `globIgnores` ci-dessous ne peut donc pas retirer). Le
      // navigateur les récupère à l'installation de l'app, jamais l'app elle-même :
      // les précacher ajouterait ~0,5 Mo à télécharger à chaque nouvelle version.
      includeManifestIcons: false,
      manifest: {
        name: "Le Grimoire de Morgane",
        short_name: "Grimoire",
        // Sans "lang", le plugin PWA écrit "en" par défaut dans le manifeste généré :
        // l'app est en français (la langue de l'interface se règle ensuite dans
        // les Réglages, indépendamment de celle-ci).
        lang: "fr",
        description: "Ton grimoire de recettes : plan de repas, frigo et liste de courses, même sans réseau.",
        start_url: "/",
        display: "standalone",
        // Alignées sur --parchment (theme.css), pas un blanc cassé
        // générique — sans ça, l'écran de démarrage (background_color) et
        // la barre d'état Android (theme_color) d'une PWA installée
        // affichaient une teinte visiblement différente du reste de l'app
        // juste en dessous. Reste la valeur du thème clair : la balise
        // <meta name="theme-color"> d'index.html, elle, est corrigée en
        // direct par applyTheme() (utils/theme.js) selon le thème
        // réellement actif — mais le manifest n'a qu'une seule valeur
        // statique, sans notion de thème clair/sombre.
        background_color: "#f1e6c8",
        theme_color: "#f1e6c8",
        // "any" (et non plus "portrait") : l'app installée suit la rotation
        // du téléphone. Le paysage a sa propre mise en page, resserrée pour
        // une faible hauteur (styles/responsive.css, « TÉLÉPHONE EN
        // PAYSAGE ») ; le mode cuisine a la sienne (styles/cookmode.css).
        orientation: "any",
        // PNG aux tailles réellement déclarées (192 et 512), plus une icône
        // "maskable" À PART : Android la découpe (cercle, carré arrondi…) et ne
        // garantit visible que le cercle central de 80 % — le cookie y est donc
        // centré à 70 % sur fond noir uni. Avant : un seul JPEG déclaré 512x512
        // (il en faisait 649) avec purpose "any maskable", qu'Android découpait au
        // hasard. L'icône de l'écran d'accueil iPhone reste Icon.jpeg
        // (apple-touch-icon, index.html) : iOS veut un carré plein.
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        // Raccourcis d'un appui long sur l'icône de l'app installée (Android ;
        // iOS ne les gère pas). Traités à l'ouverture par AppShell
        // (paramètre ?raccourci=, retiré de l'adresse aussitôt lu).
        shortcuts: [
          { name: "Nouvelle recette", short_name: "Nouvelle recette", url: "/?raccourci=nouvelle-recette", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Liste de courses", short_name: "Courses", url: "/?raccourci=courses", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Planning des repas", short_name: "Planning", url: "/?raccourci=planning", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
        ],
      },
      workbox: {
        // Précache tout ce qui compose l'app elle-même : sans réseau,
        // c'est ce qui permet à l'app de s'ouvrir malgré tout.
        globPatterns: ["**/*.{js,css,html,ico,jpeg,png,svg,webp,woff2}"],
        // Les icônes du manifeste sont récupérées par le navigateur à l'installation,
        // jamais par l'app : inutile de les précacher (~0,5 Mo de plus à chaque version).
        globIgnores: [
          "fonts/*-ext.woff2", // lettres rares, voir index.html
          "icon-192.png",
          "icon-512.png",
          "icon-maskable-512.png",
          // Export PDF du livre de cuisine (cookbookPdf.ts) : ~770 Ko rarement
          // utilisés. Plus précachés à chaque version : téléchargés à la
          // première utilisation, puis gardés (voir « lazy-libs » plus bas).
          "assets/jspdf*.js",
          "assets/html2canvas*.js",
          "assets/purify.es*.js",
          "assets/index.es-*.js",
        ],
        // Prend le contrôle des pages ouvertes dès l'activation (le tout premier
        // chargement devient utilisable hors ligne sans rechargement). Avec
        // "prompt", une mise à jour n'active rien tant que l'utilisateur n'a pas
        // tapé sur « Recharger » : ce réglage ne change donc rien à ce moment-là.
        clientsClaim: true,
        runtimeCaching: [
          {
            // Les bibliothèques d'export PDF retirées du précache (globIgnores) :
            // gardées après leur premier téléchargement, pour que l'export
            // fonctionne ensuite hors ligne.
            urlPattern: ({ url }) => /\/assets\/(jspdf|html2canvas|purify\.es|index\.es-).*\.js$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "lazy-libs",
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 24 * 60 * 60 },
            },
          },
          {
            // Ping de connectivité (pingSupabase() / useConnectionStatus.js,
            // repéré par #_conncheck=1 — un FRAGMENT d'URL, pas un
            // paramètre `?...` : voir le commentaire détaillé dans
            // pingSupabase(), utils/supabase.js, sur pourquoi ce marqueur a
            // été déplacé là — jamais transmis à Supabase lui-même, tout en
            // restant visible ici via `url.hash`) — DOIT taper le vrai
            // réseau à chaque fois, jamais retomber sur une réponse mise en
            // cache. Sans cette règle, il tombait sous la règle générale
            // juste en dessous (même hôte/chemin) : NetworkFirst y retombe
            // sur le cache si le réseau échoue, et un fetch() servi depuis
            // le cache résout normalement (aucune exception) — la pastille
            // de statut restait alors "en ligne" indéfiniment, même hors
            // ligne, dès qu'une réponse Supabase avait été mise en cache
            // une fois (quasi toujours vrai après le tout premier
            // chargement). DOIT rester AVANT la règle générale ci-dessous :
            // Workbox retient la première correspondance, jamais la plus
            // spécifique.
            urlPattern: ({ url }) => url.hostname.endsWith(".supabase.co") && url.hash.includes("_conncheck"),
            handler: "NetworkOnly",
          },
          {
            // Lectures Supabase (recettes, app_state, shopping_lists) :
            // réseau en premier, secours sur la dernière réponse en
            // cache si le réseau ne répond pas dans les 5s.
            urlPattern: ({ url }) => url.hostname.endsWith(".supabase.co") && url.pathname.startsWith("/rest/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "supabase-rest-cache",
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 50, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Images de recettes hébergées dans Supabase Storage : une
            // fois vue, une image reste disponible hors-ligne.
            //
            // Nom de cache en "-v2" : DishArt.jsx ne posait pas
            // crossOrigin="anonymous" sur son <img> avant ce correctif,
            // donc les entrées "-v1" pouvaient contenir des réponses
            // OPAQUES (requêtes no-cors) — un cache opaque est ensuite
            // resservi tel quel à toute requête ultérieure, y compris les
            // fetch() CORS de l'export carte (recipeCardCanvas.js), le
            // rendant illisible pour le canvas quelle que soit la méthode
            // employée côté export. Changer le nom force les navigateurs
            // déjà installés à repartir d'un cache propre plutôt que de
            // rester coincés indéfiniment sur les anciennes entrées
            // opaques (jusqu'à 30 jours sinon, la durée de vie du cache).
            urlPattern: ({ url }) => url.hostname.endsWith(".supabase.co") && url.pathname.includes("/storage/"),
            handler: "CacheFirst",
            options: {
              cacheName: "supabase-storage-images-v2",
              expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
              plugins: [ignoreRetryCacheBust()],
            },
          },
          {
            // Illustrations générées par Pollinations.ai (voir
            // api/generate-illustration.js) : chaque URL encode le prompt
            // complet, donc une même URL = toujours la même image — une
            // fois affichée une première fois, la resservir depuis le
            // cache plutôt que le réseau est toujours correct, jamais
            // périmé. CacheFirst, comme les images Supabase Storage
            // ci-dessus, pour qu'une recette illustrée reste consultable
            // sans réseau. Même renommage "-v2" et pour la même raison
            // (voir le commentaire détaillé juste au-dessus).
            urlPattern: ({ url }) => url.hostname === "image.pollinations.ai",
            handler: "CacheFirst",
            options: {
              cacheName: "pollinations-images-v2",
              expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
              plugins: [ignoreRetryCacheBust(), rejectErrorImages()],
            },
          },
        ],
      },
    }),
  ],
});
