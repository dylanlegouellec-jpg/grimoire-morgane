import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

import { DEFAULT_BASICS, SUPABASE_READY, demoRecipes } from "./constants";
import { loadLocalCache } from "./utils/localCache";
import { getStoredTheme, storeTheme, applyTheme, watchSystemTheme, refreshStatusBarColor } from "./utils/theme";
import {
  getStoredPressDuration,
  storePressDuration,
  getStoredShowNutriscore,
  storeShowNutriscore,
  getStoredTextSize,
  storeTextSize,
  applyTextSize,
  getStoredNavOpacity,
  storeNavOpacity,
  applyNavOpacity,
  getStoredLanguage,
  storeLanguage,
  getStoredOnboardingCompleted,
  storeOnboardingCompleted,
  getStoredHeroTreatment,
  storeHeroTreatment,
  getStoredIconStyle,
  storeIconStyle,
} from "./utils/localSettings";
import { getProfile, saveProfile, pressDurationFromDb } from "./utils/profile";
import { dismissSplash } from "./utils/splash";
import { getOnboardingCompletedFromProfile, saveOnboardingCompletedToProfile } from "./utils/onboarding";
import type { ThemeSetting } from "./utils/theme";
import type { TextSize, Language, IconStyle } from "./utils/localSettings";

import useSupabaseAuth from "./hooks/useSupabaseAuth";
import useToast from "./hooks/useToast";
import useRecipes from "./hooks/useRecipes";
import useRescueAiImages from "./hooks/useRescueAiImages";
import usePantry from "./hooks/usePantry";
import useMealPlan from "./hooks/useMealPlan";
import useShoppingLists from "./hooks/useShoppingLists";
import useOfflineSync from "./hooks/useOfflineSync";
import useConnectionStatus from "./hooks/useConnectionStatus";
import { useIsAnyModalOpen } from "./hooks/useBodyScrollLock";

import LoadingScreen from "./screens/LoadingScreen";
import LoginScreen from "./screens/LoginScreen";
import AppShell from "./screens/AppShell";
import { LanguageProvider } from "./contexts/LanguageContext";
import { IconStyleProvider } from "./contexts/IconStyleContext";
import { UnitsProvider } from "./contexts/UnitsContext";
import { normalizeUnitSettings } from "./utils/units";
import type { UnitSettings } from "./utils/units";
import { translateCurrent } from "./utils/i18n";
import type { Recipe } from "./hooks/useRecipes";
import type { ShoppingList } from "./hooks/useShoppingLists";
import type { MealPlanEntry } from "./hooks/useMealPlan";
import type {
  SettingsApi,
  HouseholdApi,
  HouseholdMemberLike,
  SyncApi,
  PendingImportRecipe,
  ShoppingApi,
} from "./screens/appShellTypes";

// Reproduit le déséquilibre réel signalé en mode invité (4 recettes Salé /
// 20 Sucré) pour rejouer fidèlement le bug de bascule de filtre — la
// fonction demoRecipes() seule (3 Salé / 3 Sucré, partagée avec le repli
// hors-ligne normal quand Supabase est injoignable) est trop équilibrée
// pour reproduire un filtre qui révèle très peu de cartes face à un autre
// qui en révèle beaucoup.
function buildGuestDemoRecipes(): Recipe[] {
  const base = demoRecipes() as unknown as Recipe[];
  const sale = base.filter((r) => r.category === "Salé");
  const sucre = base.filter((r) => r.category === "Sucré");
  const clone = (r: Recipe, n: number): Recipe => ({ ...r, id: `${r.id}-g${n}`, title: `${r.title} ${n}` });
  const extraSale = Array.from({ length: Math.max(0, 4 - sale.length) }, (_, i) => clone(sale[i % sale.length], i + 1));
  const extraSucre = Array.from({ length: Math.max(0, 20 - sucre.length) }, (_, i) => clone(sucre[i % sucre.length], i + 1));
  return [...sale, ...extraSale, ...sucre, ...extraSucre];
}

/* ------------------------------------------------------------------ */
/*  APPLICATION PRINCIPALE                                             */
/*                                                                      */
/*  Ce fichier ne fait plus que du branchement : authentification,      */
/*  hooks de données (recettes / frigo / courses / synchro), thème, et   */
/*  le choix du bon écran. Toute la logique métier vit désormais dans    */
/*  src/hooks/*, et tout le rendu de l'app connectée vit dans            */
/*  src/screens/AppShell.jsx — voir l'audit "God Component" (point 5).   */
/* ------------------------------------------------------------------ */
export default function GrimoireDeMorgane() {
  // Lu une seule fois au montage : hydrate l'app instantanément avec les
  // dernières données connues, avant même que Supabase réponde (ou en
  // l'absence totale de réseau — coeur de l'offline-first).
  const localCacheRef = useRef<ReturnType<typeof loadLocalCache>>(null);
  if (localCacheRef.current === null) localCacheRef.current = loadLocalCache() || {};
  const localCache = localCacheRef.current;

  // Accès de test TEMPORAIRE (?atelier=1) : contourne l'écran de connexion
  // Google pour ouvrir directement l'app avec des recettes de démo, sans
  // jamais toucher au vrai compte/foyer Supabase de l'utilisateur (aucune
  // session authentifiée n'existe dans ce mode — toute tentative
  // d'écriture réseau serait de toute façon rejetée par les policies RLS,
  // qui exigent une session valide). Sert uniquement à déboguer des bugs
  // d'affichage/animation sans avoir besoin des identifiants réels de
  // l'utilisateur — à retirer une fois le débogage terminé.
  const isGuestModeRef = useRef<boolean | null>(null);
  if (isGuestModeRef.current === null) {
    isGuestModeRef.current =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("atelier") === "1";
  }
  const isGuestMode = isGuestModeRef.current;

  const [theme, setThemeState] = useState(() => getStoredTheme()); // "light" | "dark" | "system"
  const { toast, showToast, hideToast } = useToast();
  // L'écran de démarrage de index.html (#splash) s'efface dès ce premier
  // montage : quel que soit l'écran choisi plus bas (chargement, connexion,
  // app), il est déjà dessiné en dessous. Voir utils/splash.ts.
  useEffect(() => {
    dismissSplash();
  }, []);
  const guestToastShownRef = useRef(false);
  useEffect(() => {
    if (isGuestMode && !guestToastShownRef.current) {
      guestToastShownRef.current = true;
      showToast(translateCurrent("ui.app.guestModeToast"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    user,
    householdId,
    households,
    householdLoading,
    switchHousehold,
    createHousehold,
    renameHousehold,
    deleteHousehold,
    requestJoinHousehold,
    getPendingHouseholdRequests,
    approveHouseholdMember,
    rejectHouseholdMember,
    refreshHouseholds,
    loading: authLoading,
    signInWithGoogle,
    signOut,
  } = useSupabaseAuth();

  // Apparence + Accessibilité : toujours lus en local d'abord (offline-
  // first, jamais bloquant), puis synchronisés PAR COMPTE dans la table
  // `profiles` dès qu'une session existe (voir l'effet de "pull" ci-dessous
  // et utils/profile.js) — propres à l'utilisateur, jamais partagés avec
  // le reste du foyer.
  const [pressDuration, setPressDurationState] = useState(() => getStoredPressDuration());
  const [showNutriscore, setShowNutriscoreState] = useState(() => getStoredShowNutriscore());
  const [textSize, setTextSizeState] = useState(() => getStoredTextSize());
  // Purement local à l'appareil (voir utils/localSettings.js) : pas de
  // colonne dédiée dans `profiles`, donc rien à tirer/pousser côté compte
  // comme le font le thème et les trois réglages juste au-dessus.
  const [navOpacity, setNavOpacityState] = useState(() => getStoredNavOpacity());
  const setNavOpacity = (value: number) => {
    storeNavOpacity(value);
    setNavOpacityState(value);
  };
  // Réglage de PROFIL (voir constants/index.js, HERO_TREATMENTS) — synchronisé
  // avec Supabase comme le thème/l'appui long/la taille de texte ci-dessous :
  // chaque membre du foyer garde son propre choix (jamais partagé entre les
  // membres), mais le retrouve désormais aussi sur ses autres appareils.
  const [heroTreatment, setHeroTreatmentState] = useState(() => getStoredHeroTreatment());
  const setHeroTreatment = (key: string) => {
    storeHeroTreatment(key);
    setHeroTreatmentState(key);
    if (user) saveProfile(user.id, { heroTreatment: key }).catch((err) => console.error("Sync habillage visuel impossible :", err));
  };
  // Même principe que heroTreatment ci-dessus — voir contexts/IconStyleContext.jsx
  // pour comment cette valeur redescend jusqu'aux icônes de catégorie
  // (rayons de courses, moments du Plan...) sans prop-drilling.
  const [iconStyle, setIconStyleState] = useState(() => getStoredIconStyle());
  const setIconStyle = (style: string) => {
    storeIconStyle(style as IconStyle);
    setIconStyleState(style as IconStyle);
    if (user) saveProfile(user.id, { iconStyle: style }).catch((err) => console.error("Sync style des icônes impossible :", err));
  };
  // Réglage mémorisé localement uniquement (pas encore de vraie traduction
  // à synchroniser — voir la note dans utils/localSettings.js).
  const [language, setLanguageState] = useState(() => getStoredLanguage());
  const setLanguage = (lang: string) => {
    storeLanguage(lang as Language);
    setLanguageState(lang as Language);
  };

  const setPressDuration = (ms: number) => {
    storePressDuration(ms);
    setPressDurationState(ms);
    if (user) saveProfile(user.id, { pressDuration: ms }).catch((err) => console.error("Sync appui long impossible :", err));
  };
  const setShowNutriscore = (value: boolean) => {
    storeShowNutriscore(value);
    setShowNutriscoreState(value);
    if (user) saveProfile(user.id, { showNutriscore: value }).catch((err) => console.error("Sync badge Nutri-Score impossible :", err));
  };
  const setTextSize = (size: string) => {
    storeTextSize(size as TextSize);
    setTextSizeState(size as TextSize);
    if (user) saveProfile(user.id, { textSize: size }).catch((err) => console.error("Sync taille de texte impossible :", err));
  };

  // Statut du tutoriel guidé (onboarding) — même principe que le thème/
  // l'appui long ci-dessus (local d'abord, puis synchronisé par compte),
  // mais via utils/onboarding.js plutôt que utils/profile.js : voir son
  // commentaire de fichier pour pourquoi cette synchronisation reste
  // délibérément isolée (colonne `profiles.has_completed_onboarding` à
  // ajouter à la main, pas encore garantie sur toute installation).
  // `onboardingResolved` distingue "pas encore terminé" de "on ne sait pas
  // encore si un autre appareil l'a déjà terminé" : sans lui, AppShell.jsx
  // lancerait le tuto pour un utilisateur qui l'a déjà vu sur un autre
  // appareil, le temps que cette valeur "vraie" arrive du réseau — un
  // clignotement (tuto qui s'ouvre puis se referme tout seul) plutôt qu'une
  // vraie absence d'affichage.
  const [hasCompletedOnboarding, setHasCompletedOnboardingState] = useState(() => getStoredOnboardingCompleted());
  const [onboardingResolved, setOnboardingResolved] = useState(false);
  const setHasCompletedOnboarding = (value: boolean) => {
    storeOnboardingCompleted(value);
    setHasCompletedOnboardingState(value);
    if (user) saveOnboardingCompletedToProfile(user.id, value).catch((err) => console.error("Sync statut de tutoriel impossible :", err));
  };

  const recipesApi = useRecipes({
    householdId,
    initialRecipes: Array.isArray(localCache.recipes) && localCache.recipes.length
      ? (localCache.recipes as Recipe[])
      : (isGuestMode ? buildGuestDemoRecipes() : []),
    showToast,
  });
  const shoppingApi = useShoppingLists({
    householdId,
    userId: user && user.id,
    initialLists: Array.isArray(localCache.shoppingLists) ? (localCache.shoppingLists as ShoppingList[]) : [],
    initialActiveListId: localCache.activeListId || null,
    showToast,
  });
  const pantryApi = usePantry({
    initialPantry: Array.isArray(localCache.pantry) ? (localCache.pantry as string[]) : [],
    initialBasics: Array.isArray(localCache.basics) ? (localCache.basics as string[]) : DEFAULT_BASICS,
    showToast,
    addManualItemToShoppingList: shoppingApi.addManualItem,
  });
  const mealPlanApi = useMealPlan({
    initialMealPlan: Array.isArray(localCache.mealPlan) ? (localCache.mealPlan as MealPlanEntry[]) : [],
  });
  // Unités d'ingrédients du FOYER (Réglages > Unités des ingrédients, voir
  // utils/units.ts) : comme pantry/basics, cache local d'abord puis
  // app_state.units via useOfflineSync — en mode invité, local seulement.
  const [unitSettings, setUnitSettings] = useState<UnitSettings | null>(() => normalizeUnitSettings(localCache.units));

  // Statut de connexion RÉEL (ping Supabase, pas juste navigator.onLine —
  // voir hooks/useConnectionStatus.js) : alimente la bannière "Hors ligne"
  // et la pastille de statut sur l'avatar du profil. `recheckConnection`
  // permet au bouton "Réessayer" du bandeau de forcer une revérification
  // immédiate plutôt que d'attendre le prochain ping programmé. Calculé
  // AVANT useOfflineSync ci-dessous, qui s'en sert désormais pour savoir
  // quand rejouer la file hors-ligne (voir son commentaire).
  const { status: connectionStatus, recheck: recheckConnection } = useConnectionStatus();

  const sync = useOfflineSync({
    authLoading,
    user,
    householdId,
    localCache,
    connectionStatus,
    recipes: recipesApi.recipes,
    setRecipes: recipesApi.setRecipes,
    pantry: pantryApi.pantry,
    setPantry: pantryApi.setPantry,
    basics: pantryApi.basics,
    setBasics: pantryApi.setBasics,
    mealPlan: mealPlanApi.mealPlan,
    setMealPlan: mealPlanApi.setMealPlan,
    units: unitSettings,
    setUnits: setUnitSettings,
    shoppingLists: shoppingApi.shoppingLists,
    setShoppingLists: shoppingApi.setShoppingLists,
    activeListId: shoppingApi.activeListId,
    setActiveListId: shoppingApi.setActiveListId,
    shoppingScope: shoppingApi.shoppingScope,
    showToast,
  });

  useRescueAiImages({
    enabled: !!user && connectionStatus === "online",
    householdId,
    recipes: recipesApi.recipes,
    replaceRecipeImage: recipesApi.replaceRecipeImage,
  });

  // Applique le thème sur <html data-theme="..."> avant la peinture du
  // navigateur (useLayoutEffect) pour limiter le flash de la mauvaise
  // couleur au démarrage. Si "Système" est choisi, on réapplique à
  // chaque bascule clair/sombre de l'OS.
  useLayoutEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return undefined;
    return watchSystemTheme(() => applyTheme("system"));
  }, [theme]);

  // REGRESSION (4e round) : mesuré par capture vidéo — l'ouverture d'UNE
  // SEULE modale standard (son simple voile semi-transparent, sans aucun
  // changement de thème) suffit à faire "geler" la barre d'état sur la
  // teinte assombrie par ce voile ; elle ignore ensuite tout nouveau
  // <meta theme-color> jusqu'au relancement de l'app. On force donc un
  // réaffichage (pas un recalcul — voir refreshStatusBarColor()) dès la
  // fermeture de la DERNIÈRE modale standard ouverte. Contrairement à la
  // tentative revertée (#92/#93) qui RÉAPPLIQUAIT LE THÈME RÉEL ici (et
  // entrait donc en conflit avec la teinte propre du mode cuisine,
  // CookMode.jsx, ouvert juste après une telle fermeture), ceci ne
  // change jamais la valeur — CookMode reste donc seul maître de la
  // sienne, capturée/restaurée indépendamment (voir son propre effet).
  const anyModalOpen = useIsAnyModalOpen();
  const wasModalOpenRef = useRef(anyModalOpen);
  useEffect(() => {
    if (wasModalOpenRef.current && !anyModalOpen) refreshStatusBarColor();
    wasModalOpenRef.current = anyModalOpen;
  }, [anyModalOpen]);

  // Même principe que le thème, pour <html data-text-size="...">.
  useLayoutEffect(() => {
    applyTextSize(textSize);
  }, [textSize]);

  // Idem, en variable CSS --nav-opacity sur <html> (voir .bottom-nav).
  useLayoutEffect(() => {
    applyNavOpacity(navOpacity);
  }, [navOpacity]);

  const setTheme = (nextTheme: string) => {
    storeTheme(nextTheme as ThemeSetting);
    setThemeState(nextTheme as ThemeSetting);
    if (user) saveProfile(user.id, { theme: nextTheme }).catch((err) => console.error("Sync thème impossible :", err));
  };

  // À la connexion (ou au changement de compte), les préférences propres
  // à CE compte priment sur les valeurs locales de l'appareil : elles
  // sont tirées une fois depuis `profiles` et remplacent l'état courant —
  // c'est ce qui fait que le thème/l'appui long/le badge Nutri-Score/la
  // taille de texte suivent l'utilisateur d'un appareil à l'autre. Tant
  // que le réseau n'a pas répondu (ou en l'absence de ligne dans
  // `profiles`, ex. tout premier lancement), les valeurs locales déjà
  // appliquées ci-dessus restent affichées — jamais d'écran bloqué.
  // Pas de flag "cancelled" ici : ce composant racine ne se démonte
  // jamais réellement en usage normal, et le repli sur `syncedUserIdRef`
  // empêche déjà tout nouvel appel tant que l'id du compte ne change pas
  // (ex. rafraîchissement de token, qui ne doit surtout pas re-tirer les
  // préférences par-dessus une modification locale toute fraîche).
  const syncedUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || syncedUserIdRef.current === user.id) return;
    syncedUserIdRef.current = user.id;
    getProfile(user.id).then((p) => {
      if (!p) return;
      if (p.theme) {
        storeTheme(p.theme as ThemeSetting);
        setThemeState(p.theme as ThemeSetting);
      }
      if (p.press_duration) {
        const ms = pressDurationFromDb(p.press_duration as string);
        storePressDuration(ms);
        setPressDurationState(ms);
      }
      if (p.show_nutriscore !== null && p.show_nutriscore !== undefined) {
        storeShowNutriscore(p.show_nutriscore as boolean);
        setShowNutriscoreState(p.show_nutriscore as boolean);
      }
      if (p.text_size) {
        storeTextSize(p.text_size as TextSize);
        setTextSizeState(p.text_size as TextSize);
      }
      if (p.hero_treatment) {
        storeHeroTreatment(p.hero_treatment as string);
        setHeroTreatmentState(p.hero_treatment as string);
      }
      if (p.icon_style) {
        storeIconStyle(p.icon_style as IconStyle);
        setIconStyleState(p.icon_style as IconStyle);
      }
    });
  }, [user]);

  // Résolution du statut de tutoriel — effet séparé de celui ci-dessus
  // (utils/onboarding.js, volontairement isolé de utils/profile.js, voir
  // son commentaire de fichier). Gaté sur `authLoading` (pas `user` seul) :
  // sans ça, une session en cours de restauration passerait un bref
  // instant par `user === null`, marquant `onboardingResolved` à tort
  // avant même de savoir si un compte va finalement se connecter. Pas de
  // ref anti-répétition ici (contrairement à `syncedUserIdRef` ci-dessus) :
  // un rafraîchissement de token peut sans risque redéclencher cette
  // lecture, purement idempotente, qui ne fait jamais que CONFIRMER une
  // valeur déjà vraie — jamais régresser un état local plus frais.
  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) { setOnboardingResolved(true); return undefined; }
    let cancelled = false;
    getOnboardingCompletedFromProfile(user.id).then((remote) => {
      if (cancelled) return;
      if (remote === true) {
        storeOnboardingCompleted(true);
        setHasCompletedOnboardingState(true);
      }
      setOnboardingResolved(true);
    });
    return () => { cancelled = true; };
  }, [authLoading, user]);

  // --- Écran à afficher --------------------------------------------------
  // Priorité absolue au cache local : si on a déjà des recettes en
  // mémoire (donc un grimoire déjà ouvert sur cet appareil), on ouvre
  // l'app TOUT DE SUITE — sans attendre la session, sans attendre la
  // résolution du foyer, sans attendre quoi que ce soit du réseau. C'est
  // le coeur du mode hors-ligne : avant ce correctif, ces écrans de
  // chargement étaient gatés sur `authLoading`/`householdId`, qui eux
  // dépendaient du réseau — un utilisateur hors-ligne restait bloqué sur
  // "Ouverture de ton foyer…" indéfiniment, même avec un grimoire complet
  // déjà disponible localement.
  const hasLocalData = Array.isArray(localCache.recipes) && localCache.recipes.length > 0;

  if (!sync.ready) {
    return <LoadingScreen message={translateCurrent("ui.loading.openingGrimoire")} />;
  }

  // Le mode invité (?atelier=1, voir plus haut) contourne complètement
  // cette porte : jamais d'écran de connexion, toujours l'app directement,
  // sur les recettes de démo — aucun impact sur le parcours normal des
  // vrais utilisateurs ci-dessous.
  if (!isGuestMode) {
    if (SUPABASE_READY && !hasLocalData) {
      if (authLoading) return <LoadingScreen message={translateCurrent("ui.loading.checkingSession")} />;
      if (!user) return <LoginScreen signInWithGoogle={signInWithGoogle} showToast={showToast} toast={toast} />;
      if (householdLoading && !householdId) return <LoadingScreen message={translateCurrent("ui.loading.openingHousehold")} />;
    } else if (SUPABASE_READY && hasLocalData && !authLoading && !user) {
      // Vérification en ligne aboutie (pas juste "encore en cours") et
      // réellement concluante : pas de session. On protège quand même le
      // grimoire plutôt que de l'ouvrir avec un cache d'un compte dont la
      // session a expiré ou a été révoquée — mais seulement une fois la
      // vérification terminée, jamais pendant qu'elle est encore en attente
      // du réseau (c'est tout l'intérêt du hasLocalData ci-dessus).
      return <LoginScreen signInWithGoogle={signInWithGoogle} showToast={showToast} toast={toast} />;
    }
  }

  // Regroupées ici pour qu'AppShell.jsx n'ait plus à porter chacune de ces
  // valeurs comme prop séparée (36 props distinctes avant ce regroupement,
  // voir l'audit "God Component") — même principe que recipesApi/pantryApi/
  // mealPlanApi/shoppingApi ci-dessus, juste étendu au reste. Ce sont de
  // simples objets recréés à chaque rendu (pas de useMemo) : AppShell est
  // le seul consommateur, il les déstructure immédiatement en variables
  // locales, donc une nouvelle référence d'objet à chaque rendu de
  // GrimoireDeMorgane ne change rien à ce qui est réellement comparé plus
  // bas dans l'arbre (les valeurs primitives qu'ils contiennent).
  const settingsApi: SettingsApi = {
    theme,
    setTheme,
    pressDuration,
    setPressDuration,
    showNutriscore,
    setShowNutriscore,
    navOpacity,
    setNavOpacity,
    heroTreatment,
    setHeroTreatment,
    iconStyle,
    setIconStyle,
    textSize,
    setTextSize,
    language,
    setLanguage,
    hasCompletedOnboarding,
    setHasCompletedOnboarding,
    onboardingResolved,
  };
  const householdApi: HouseholdApi = {
    user,
    householdId,
    households,
    onSwitchHousehold: switchHousehold,
    // createHousehold (utils/auth.ts) renvoie le nouvel id (utile en
    // interne à useSupabaseAuth pour l'activer aussitôt) — jamais utilisé
    // par les appelants de cette prop, qui n'attendent qu'un Promise<void>.
    onCreateHousehold: async (name: string) => { await createHousehold(name); },
    onRenameHousehold: renameHousehold,
    onDeleteHousehold: deleteHousehold,
    onRequestJoinHousehold: requestJoinHousehold,
    onGetPendingHouseholdRequests: getPendingHouseholdRequests as unknown as (householdId: string) => Promise<HouseholdMemberLike[]>,
    // householdId n'est en pratique jamais null au moment où ces deux
    // actions sont déclenchées (menu "Demandes en attente", visible
    // seulement pour un foyer déjà résolu) — approveHouseholdMember/
    // rejectHouseholdMember (utils/auth.ts) exigent un id non nul,
    // contrairement à la prop SecretSettingsModal/HouseholdManagerModal,
    // volontairement défensive (son propre householdId est bien
    // `string | null`).
    onApproveHouseholdMember: approveHouseholdMember as (householdId: string | null, userId: string) => Promise<void>,
    onRejectHouseholdMember: rejectHouseholdMember as (householdId: string | null, userId: string) => Promise<void>,
    onRefreshHouseholds: refreshHouseholds,
    signOut,
  };
  const syncApi: SyncApi = {
    offlineQueueSize: sync.offlineQueueSize,
    connectionStatus,
    onRetryConnection: recheckConnection,
    pendingImport: sync.pendingImport as PendingImportRecipe | null,
    setPendingImport: sync.setPendingImport as Dispatch<SetStateAction<PendingImportRecipe | null>>,
    pendingHouseholdJoin: sync.pendingHouseholdJoin,
    setPendingHouseholdJoin: sync.setPendingHouseholdJoin,
  };

  return (
    <LanguageProvider language={language}>
      <IconStyleProvider iconStyle={iconStyle}>
        <UnitsProvider unitSettings={unitSettings} setUnitSettings={setUnitSettings}>
        <AppShell
          recipesApi={recipesApi}
          pantryApi={pantryApi}
          mealPlanApi={mealPlanApi}
          // renameShoppingList (useShoppingLists.ts) exige un id non nul —
          // ListsManagerModal.onRename reste défensivement typé
          // `string | null` (son propre état `renamingId` transite par
          // null entre deux renommages), jamais réellement appelé avec
          // null en pratique.
          shoppingApi={shoppingApi as unknown as ShoppingApi}
          settingsApi={settingsApi}
          householdApi={householdApi}
          syncApi={syncApi}
          toast={toast}
          showToast={showToast}
          hideToast={hideToast}
        />
        </UnitsProvider>
      </IconStyleProvider>
    </LanguageProvider>
  );
}
