import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Activity, BookOpen, BookPlus, ChevronLeft, ChevronRight, Compass, Home, LogOut, Palette, Pencil, Save, Scale, SlidersHorizontal, Sparkles, Trash2, UserCircle2 } from "lucide-react";
import { triggerHaptic } from "../../utils/helpers";
import { getCachedProfile, getProfile } from "../../utils/profile";
import type { ProfileRow } from "../../utils/profile";
import { useTranslation } from "../../contexts/LanguageContext";
import { MODAL_BACKDROP_MOTION, MODAL_SHEET_MOTION } from "../../constants/motion";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useFocusTrap from "../../hooks/useFocusTrap";
import useMediaQuery from "../../hooks/useMediaQuery";
import useLongPress from "../../hooks/useLongPress";
import useDismissibleSheet from "../../hooks/useDismissibleSheet";
import Flourish from "./Flourish";
import Seal from "./Seal";
import ProfileEditor from "./ProfileEditor";
import AppearanceSettingsModal from "./AppearanceSettingsModal";
import AccessibilitySettingsModal from "./AccessibilitySettingsModal";
import DataBackupModal from "./DataBackupModal";
import RecipeImportPanel from "./RecipeImportPanel";
import UnitsSettingsModal from "./UnitsSettingsModal";
import TrashModal from "./TrashModal";
import NutritionBatchModal from "./NutritionBatchModal";
import type { Recipe } from "../../hooks/useRecipes";
import type { SaveRecipeFn } from "../../utils/nutritionBatch";
import HouseholdManagerModal from "./HouseholdManagerModal";
import type { Household } from "../../utils/auth";
import HapticTap from "./HapticTap";
import CloseButton from "./CloseButton";

// Ordinateur ou tablette : menu et réglage côte à côte (settingsDesktop.css).
// La hauteur minimale écarte les téléphones couchés.
const DESKTOP_SETTINGS_QUERY = "(min-width: 860px) and (min-height: 501px)";

type SettingsView = "main" | "appearance" | "accessibility" | "units" | "import" | "backup" | "household" | "nutrition" | "trash";

interface SecretSettingsModalUser {
  id: string;
  email?: string;
}

interface HouseholdMemberLike {
  user_id: string;
  role: string;
  display_name?: string;
  email?: string;
  avatar_url?: string;
}

interface SecretSettingsModalProps {
  recipeSort: string;
  onSetRecipeSort: (value: string) => void;
  onClose: () => void;
  connectionStatus: string;
  onExport: () => void;
  onImportFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onImportTextRecipe: () => void;
  onImportLink: () => void;
  onImportDrive?: () => void;
  pressDuration: number;
  onSetPressDuration: (value: number) => void;
  theme: string;
  onSetTheme: (value: string) => void;
  language: string;
  onSetLanguage: (value: string) => void;
  showNutriscore: boolean;
  onSetShowNutriscore: (value: boolean) => void;
  navOpacity: number;
  onSetNavOpacity: (value: number) => void;
  heroTreatment: string;
  onSetHeroTreatment: (value: string) => void;
  iconStyle: string;
  onSetIconStyle: (value: string) => void;
  textSize: string;
  onSetTextSize: (value: string) => void;
  user: SecretSettingsModalUser | null;
  householdId: string | null;
  households: Household[];
  onSwitchHousehold: (id: string) => void;
  onCreateHousehold: (name: string) => Promise<void>;
  onRenameHousehold: (id: string, name: string) => Promise<void>;
  onDeleteHousehold: (id: string) => Promise<void>;
  onRequestJoinHousehold: (id: string) => Promise<void>;
  onGetPendingHouseholdRequests: (householdId: string) => Promise<HouseholdMemberLike[]>;
  onApproveHouseholdMember: (householdId: string | null, userId: string) => Promise<void>;
  onRejectHouseholdMember: (householdId: string | null, userId: string) => Promise<void>;
  onRefreshHouseholds?: () => void;
  showToast?: (msg: string) => void;
  onSignOut: () => void;
  onReplayOnboarding: () => void;
  onReplayRecipeTour: () => void;
  onOpenCookbookBuilder: () => void;
  onOpenDiagnostics: () => void;
  recipes: Recipe[];
  onSaveRecipe: SaveRecipeFn<Recipe>;
  onRestoreRecipe: (recipe: Recipe) => Promise<boolean>;
}

/* ------------------------------------------------------------------ */
/*  RÉGLAGES SECRETS DU GRIMOIRE — liste groupée façon iOS (HIG)         */
/*  Sur ordinateur : UNE fenêtre à deux volets (isDesktop). Sur téléphone :  */
/*                                                                        */
/*  DEUX modales empilées, jamais une seule coquille dont le CONTENU        */
/*  change : la modale principale (liste "Réglages du grimoire") reste       */
/*  TOUJOURS montée tant que ce composant existe, et une sous-vue             */
/*  (Apparence, Accessibilité, Sauvegarde, Foyer) — quand `activeView` en       */
/*  choisit une — se monte PAR-DESSUS comme sa propre modale indépendante        */
/*  (son propre fond, sa propre coquille, son propre geste de tirage), sans       */
/*  jamais démonter ni ranimer la modale principale en dessous. Même            */
/*  principe déjà en place pour RecipeDetail + RecipeForm dans AppShell.jsx :      */
/*  la modale du dessous reste visible (assombrie par le fond opaque de           */
/*  celle du dessus), donc "déjà ouverte" quand on referme la sous-vue —           */
/*  jamais une réanimation d'ouverture perçue à tort comme "elle se referme         */
/*  puis se rouvre" (signalé quand une version antérieure de ce fichier             */
/*  swappait le CONTENU d'une coquille unique plutôt que d'empiler deux              */
/*  modales distinctes). Les composants AppearanceSettingsModal/                     */
/*  AccessibilitySettingsModal/DataBackupModal/HouseholdManagerModal ne              */
/*  rendent toujours qu'un CONTENU (titre + corps), jamais leur propre                */
/*  fond/bordure/bouton de retour — portés ici par la coquille de la sous-vue.         */
/* ------------------------------------------------------------------ */
export default function SecretSettingsModal({
  recipeSort,
  onSetRecipeSort,
  onClose,
  connectionStatus,
  onExport,
  onImportFile,
  onImportTextRecipe,
  onImportLink,
  onImportDrive,
  pressDuration,
  onSetPressDuration,
  theme,
  onSetTheme,
  language,
  onSetLanguage,
  showNutriscore,
  onSetShowNutriscore,
  navOpacity,
  onSetNavOpacity,
  heroTreatment,
  onSetHeroTreatment,
  iconStyle,
  onSetIconStyle,
  textSize,
  onSetTextSize,
  user,
  householdId,
  households,
  onSwitchHousehold,
  onCreateHousehold,
  onRenameHousehold,
  onDeleteHousehold,
  onRequestJoinHousehold,
  onGetPendingHouseholdRequests,
  onApproveHouseholdMember,
  onRejectHouseholdMember,
  onRefreshHouseholds,
  showToast,
  onSignOut,
  onReplayOnboarding,
  onReplayRecipeTour,
  onOpenCookbookBuilder,
  onOpenDiagnostics,
  recipes,
  onSaveRecipe,
  onRestoreRecipe,
}: SecretSettingsModalProps) {
  const { t } = useTranslation();
  const [activeView, setActiveView] = useState<SettingsView>("main");
  const isDesktop = useMediaQuery(DESKTOP_SETTINGS_QUERY);
  // Sur ordinateur, le volet de droite n'est jamais vide.
  const desktopView: SettingsView = activeView === "main" ? "appearance" : activeView;
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  // Cache-first (voir utils/profile.js) : la carte de profil s'affiche
  // instantanément avec la dernière valeur connue, même hors ligne, puis
  // se rafraîchit dès que le réseau répond.
  const [profile, setProfile] = useState<ProfileRow | null>(() => getCachedProfile());

  // Fige le <body> tant que ce menu est ouvert — UNE SEULE fois ici,
  // quelle que soit la vue active (les sous-vues ne l'appellent plus
  // elles-mêmes, voir le commentaire de fichier ci-dessus).
  useBodyScrollLock(true);

  // Retour à l'écran principal des Réglages depuis une sous-vue — définie
  // ici (avant le hook de swipe juste en dessous) pour que le geste de
  // tirage puisse s'en servir lui aussi.
  const goToMain = () => { triggerHaptic(10); setActiveView("main"); };

  // "Tirer pour fermer" du panneau principal — celui de la sous-vue vit
  // dans SettingsSubPanel (composant à part, voir plus bas dans ce
  // fichier) : useFocusTrap/useDismissibleSheet s'initialisent une seule
  // fois, AU MONTAGE du composant qui les appelle (effet à deps `[]`) —
  // les appeler ICI pour la sous-vue n'aurait fonctionné qu'à l'ouverture
  // de la toute première sous-vue jamais visitée : ce composant-ci reste
  // monté en permanence pendant que les Réglages sont ouverts (voir le
  // commentaire de fichier en tête), donc son effet seule-fois se serait
  // déjà consommé avant même qu'une sous-vue n'existe — sans jamais se
  // redéclencher aux ouvertures suivantes (repéré : Échap fermait TOUT le
  // module au lieu de revenir au seul écran principal). Un vrai composant
  // séparé, qui se démonte pour de bon au retour à "main" et se remonte à
  // chaque nouvelle ouverture (comme RecipeForm dans AppShell.jsx), refait
  // tourner ces effets à chaque fois, au bon moment.
  //
  // Fermeture animée nativement par AnimatePresence (voir son appelant,
  // AppShell.jsx) — plus besoin de retarder le démontage à la main comme
  // l'ancien hooks/useAnimatedClose.js (retiré) : `onClose` peut être
  // appelé directement, l'exit (MODAL_SHEET_MOTION) joue avant le vrai
  // démontage. Désactivé pendant que ProfileEditor (une autre feuille,
  // rendue comme descendant DOM de ce panneau) est ouvert par-dessus, pour
  // ne pas lui voler le geste.
  const mainPanelRef = useRef<HTMLDivElement | null>(null);
  const mainSheet = useDismissibleSheet(onClose, {
    scrollRef: mainPanelRef,
    disabled: showProfileEditor || isDesktop,
  });
  const mainFocusTrapRef = useFocusTrap<HTMLDivElement>(onClose);
  const setMainPanelRef = (node: HTMLDivElement | null) => {
    mainPanelRef.current = node;
    mainFocusTrapRef.current = node;
  };

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    getProfile(user.id).then((p) => {
      if (!cancelled && p) setProfile(p);
    });
    return () => { cancelled = true; };
  }, [user]);

  // Deux instances plutôt qu'une seule partagée entre l'avatar et le nom :
  // useLongPress.js n'attache plus ses écouteurs tactiles que sur UN seul
  // noeud à la fois (ref native, voir hooks/useLongPress.js) — un hook
  // unique posé sur deux boutons distincts perdrait le suivi de l'appui
  // long sur le second. Chacun ne connaît alors que son propre geste, ce
  // qui est de toute façon plus correct : un clic sur un bouton ne peut
  // provenir que d'un appui commencé SUR ce même bouton.
  const avatarLongPress = useLongPress<HTMLButtonElement>(() => { triggerHaptic(20); setShowProfileEditor(true); }, pressDuration);
  const nameLongPress = useLongPress<HTMLButtonElement>(() => { triggerHaptic(20); setShowProfileEditor(true); }, pressDuration);
  const openProfileEditor = (longPress: typeof avatarLongPress) => () => {
    if (!longPress.wasLongPress()) { triggerHaptic(15); setShowProfileEditor(true); }
  };

  const avatarUrl = profile && (profile.avatar_url as string | undefined);
  const displayName = (profile && ((profile.username as string | undefined) || (profile.display_name as string | undefined)))
    || [profile && (profile.first_name as string | undefined), profile && (profile.last_name as string | undefined)].filter(Boolean).join(" ").trim()
    || (user && user.email)
    || "";

  // Referme tout l'empilement des Réglages — réservé aux actions
  // "terminales" (import réussi, déconnexion) plutôt qu'au simple retour
  // à l'écran principal.
  const closeAll = () => { setActiveView("main"); onClose(); };

  const renderView = (view: SettingsView) => (
    <>
      {view === "appearance" && (
        <AppearanceSettingsModal
          theme={theme}
          onSetTheme={onSetTheme}
          language={language}
          onSetLanguage={onSetLanguage}
          showNutriscore={showNutriscore}
          onSetShowNutriscore={onSetShowNutriscore}
          navOpacity={navOpacity}
          onSetNavOpacity={onSetNavOpacity}
          heroTreatment={heroTreatment}
          onSetHeroTreatment={onSetHeroTreatment}
          iconStyle={iconStyle}
          onSetIconStyle={onSetIconStyle}
          recipeSort={recipeSort}
          onSetRecipeSort={onSetRecipeSort}
        />
      )}
      {view === "accessibility" && (
        <AccessibilitySettingsModal
          pressDuration={pressDuration}
          onSetPressDuration={onSetPressDuration}
          textSize={textSize}
          onSetTextSize={onSetTextSize}
        />
      )}
      {view === "units" && <UnitsSettingsModal />}
      {view === "backup" && (
        <DataBackupModal
          onExport={onExport}
          onImportFile={(e) => { onImportFile(e); closeAll(); }}
        />
      )}
      {view === "import" && (
        <RecipeImportPanel
          onImportFile={(e) => { onImportFile(e); closeAll(); }}
          onImportTextRecipe={() => { onImportTextRecipe(); closeAll(); }}
          onImportLink={() => { onImportLink(); closeAll(); }}
          onImportDrive={onImportDrive && (() => { onImportDrive(); closeAll(); })}
        />
      )}
      {view === "nutrition" && (
        <NutritionBatchModal recipes={recipes} onSaveRecipe={onSaveRecipe} connectionStatus={connectionStatus} onClose={goToMain} />
      )}
      {view === "trash" && <TrashModal householdId={householdId} recipes={recipes} onSaveRecipe={onSaveRecipe} onRestoreRecipe={onRestoreRecipe} showToast={showToast} />}
      {view === "household" && (
        <HouseholdManagerModal
          user={user}
          householdId={householdId}
          households={households}
          pressDuration={pressDuration}
          onSwitchHousehold={onSwitchHousehold}
          onCreateHousehold={onCreateHousehold}
          onRenameHousehold={onRenameHousehold}
          onDeleteHousehold={onDeleteHousehold}
          onRequestJoinHousehold={onRequestJoinHousehold}
          onGetPendingHouseholdRequests={onGetPendingHouseholdRequests}
          onApproveHouseholdMember={onApproveHouseholdMember}
          onRejectHouseholdMember={onRejectHouseholdMember}
          onRefreshHouseholds={onRefreshHouseholds}
          showToast={showToast}
        />
      )}
    </>
  );
  const rowProps = (view: SettingsView) => ({
    onClick: () => { triggerHaptic(15); setActiveView(view); },
    "aria-current": isDesktop && desktopView === view ? ("page" as const) : undefined,
  });

  return (
    <>
      <motion.div className={`modal-backdrop${isDesktop ? " settings-desktop-backdrop" : ""}`} onClick={onClose} {...MODAL_BACKDROP_MOTION}>
        <motion.div
          ref={setMainPanelRef}
          className={`modal grimoire-page ios-settings-modal ${isDesktop ? "settings-desktop" : "modal-swipeable"}`}
          aria-label={t("settings.title")}
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          {...MODAL_SHEET_MOTION}
          {...mainSheet.panHandlers}
        >
          <CloseButton onClick={onClose} aria-label={t("common.close")} />

          {/* Estompe tout le contenu (pas la feuille/son fond) pendant le
              tirage — voir useDismissibleSheet.js pour pourquoi la feuille
              entière ne peut plus le faire elle-même comme avant
              (fade: true, ancien hook). */}
          <div className={isDesktop ? "settings-desktop-nav" : undefined}>
          <motion.div style={mainSheet.contentStyle}>
          <h2 className="dropcap-title">{t("settings.title")}</h2>
          <Flourish />

          {user && (
            <div className="profile-card">
              <div className="profile-card-avatar-wrap">
                <button
                  type="button"
                  ref={avatarLongPress.ref}
                  className="profile-card-avatar"
                  onClick={openProfileEditor(avatarLongPress)}
                  title={t("settings.editProfile")}
                  aria-label={t("settings.editProfile")}
                  {...avatarLongPress.handlers}
                >
                  {avatarUrl ? <img src={avatarUrl} alt="" loading="lazy" decoding="async" /> : <UserCircle2 size={44} />}
                </button>
                <span
                  className={`connection-status-dot connection-status-${connectionStatus || "checking"}`}
                  title={
                    connectionStatus === "offline"
                      ? t("settings.statusOffline")
                      : connectionStatus === "checking"
                        ? t("settings.statusChecking")
                        : t("settings.statusOnline")
                  }
                  aria-hidden="true"
                />
              </div>
              <button
                type="button"
                ref={nameLongPress.ref}
                className="profile-card-name"
                onClick={openProfileEditor(nameLongPress)}
                {...nameLongPress.handlers}
              >
                {displayName}
              </button>
              {user.email && <p className="profile-card-email">{user.email}</p>}
              <div className="profile-card-edit-btn">
                <Seal tone="gold" onClick={() => setShowProfileEditor(true)}>
                  <Pencil size={15} /> {t("settings.editProfile")}
                </Seal>
              </div>
            </div>
          )}

          <p className="ios-group-title">{t("settings.settingsSection")}</p>
          <div className="ios-group">
            <button type="button" className="ios-row" {...rowProps("appearance")}>
              <span className="ios-row-icon" style={{ background: "var(--plum)" }}><Palette size={16} /></span>
              <span className="ios-row-title">{t("settings.appearanceLanguage")}</span>
              <ChevronRight size={18} className="ios-chevron" />
              <HapticTap />
            </button>
            <button type="button" className="ios-row" {...rowProps("accessibility")}>
              <span className="ios-row-icon" style={{ background: "var(--wine)" }}><SlidersHorizontal size={16} /></span>
              <span className="ios-row-title">{t("settings.accessibility")}</span>
              <ChevronRight size={18} className="ios-chevron" />
              <HapticTap />
            </button>
            <button type="button" className="ios-row" {...rowProps("units")}>
              <span className="ios-row-icon" style={{ background: "var(--forest)" }}><Scale size={16} /></span>
              <span className="ios-row-title">{t("unitsSettings.settingsRow")}</span>
              <ChevronRight size={18} className="ios-chevron" />
              <HapticTap />
            </button>
          </div>

          <p className="ios-group-title">{t("settings.dataHousehold")}</p>
          <div className="ios-group">
            <button type="button" className="ios-row" {...rowProps("import")}>
              <span className="ios-row-icon" style={{ background: "var(--gold)" }}><BookPlus size={16} /></span>
              <span className="ios-row-title">{t("recipeImport.title")}</span>
              <ChevronRight size={18} className="ios-chevron" />
              <HapticTap />
            </button>
            <button type="button" className="ios-row" {...rowProps("backup")}>
              <span className="ios-row-icon" style={{ background: "var(--forest)" }}><Save size={16} /></span>
              <span className="ios-row-title">{t("settings.backup")}</span>
              <ChevronRight size={18} className="ios-chevron" />
              <HapticTap />
            </button>
            <button type="button" className="ios-row" {...rowProps("nutrition")}>
              <span className="ios-row-icon" style={{ background: "var(--plum)" }}><Sparkles size={16} /></span>
              <span className="ios-row-title">{t("nutritionBatch.settingsRow")}</span>
              <ChevronRight size={18} className="ios-chevron" />
              <HapticTap />
            </button>
            {user && (
              <button type="button" className="ios-row" {...rowProps("trash")}>
                <span className="ios-row-icon" style={{ background: "var(--wine)" }}><Trash2 size={16} /></span>
                <span className="ios-row-title">{t("trash.title")}</span>
                <ChevronRight size={18} className="ios-chevron" />
                <HapticTap />
              </button>
            )}
            {user && (
              <button type="button" className="ios-row" {...rowProps("household")}>
                <span className="ios-row-icon" style={{ background: "var(--gold)" }}><Home size={16} /></span>
                <span className="ios-row-title">{t("settings.household")}</span>
                <ChevronRight size={18} className="ios-chevron" />
                <HapticTap />
              </button>
            )}
          </div>

          <p className="ios-group-title">{t("settings.exportPrintSection")}</p>
          <div className="ios-group">
            {/* Ferme les Réglages avant d'ouvrir le livre de cuisine — même
                raisonnement que "Revoir le tutoriel" juste en dessous : cet
                éditeur est sa propre modale plein écran, jamais une sous-vue
                empilée de plus dans SettingsSubPanel. */}
            <button type="button" className="ios-row" onClick={() => { triggerHaptic(15); onOpenCookbookBuilder(); }}>
              <span className="ios-row-icon" style={{ background: "var(--wine)" }}><BookOpen size={16} /></span>
              <span className="ios-row-title">{t("settings.createCookbook")}</span>
              <HapticTap />
            </button>
          </div>

          <p className="ios-group-title">{t("settings.helpSection")}</p>
          <div className="ios-group">
            {/* N'ouvre pas de sous-vue (pas de ChevronRight, contrairement aux
                rows ci-dessus) : ferme directement les Réglages et relance le
                tuto par-dessus l'écran principal (voir AppShell.jsx,
                replayOnboarding — le tuto a besoin des VRAIS boutons de nav
                pour son spotlight, jamais accessibles depuis l'intérieur
                d'une modale de Réglages empilée par-dessus). */}
            <button type="button" className="ios-row" onClick={() => { triggerHaptic(15); onReplayOnboarding(); }}>
              <span className="ios-row-icon" style={{ background: "var(--gold-light)" }}><Compass size={16} /></span>
              <span className="ios-row-title">{t("settings.replayTutorial")}</span>
              <HapticTap />
            </button>
            {/* Même principe : ferme les Réglages puis ouvre un formulaire de
                recette vide, avec le tuto « Modifier une recette » par-dessus. */}
            <button type="button" className="ios-row" onClick={() => { triggerHaptic(15); onReplayRecipeTour(); }}>
              <span className="ios-row-icon" style={{ background: "var(--gold-light)" }}><Pencil size={16} /></span>
              <span className="ios-row-title">{t("settings.replayRecipeTour")}</span>
              <HapticTap />
            </button>
          </div>

          <p className="ios-group-title">{t("settings.developerSection")}</p>
          <div className="ios-group">
            {/* Même raisonnement que "Créer un livre de cuisine" ci-dessus :
                sa propre modale plein écran, jamais une sous-vue empilée. */}
            <button type="button" className="ios-row" onClick={() => { triggerHaptic(15); onOpenDiagnostics(); }}>
              <span className="ios-row-icon" style={{ background: "var(--forest)" }}><Activity size={16} /></span>
              <span className="ios-row-title">{t("settings.openDiagnostics")}</span>
              <HapticTap />
            </button>
          </div>

          {user && (
            <>
              <p className="ios-group-title">{t("settings.account")}</p>
              <p className="hint" style={{ fontStyle: "normal", margin: "0 6px 8px" }}>
                {t("settings.connectedAs", { email: user.email })}
              </p>
              <div className="ios-group">
                <button
                  type="button"
                  className="ios-row ios-row-danger"
                  onClick={() => { triggerHaptic(15); onSignOut(); onClose(); }}
                >
                  <LogOut size={16} /> {t("settings.signOut")}
                  <HapticTap />
                </button>
              </div>
            </>
          )}
          </motion.div>
          </div>

          {isDesktop && (
            // key : chaque réglage s'ouvre en haut, pas au défilement du précédent.
            <section key={desktopView} className="settings-desktop-pane">{renderView(desktopView)}</section>
          )}

          <AnimatePresence>
            {showProfileEditor && user && (
              <ProfileEditor
                user={user}
                profile={profile}
                onClose={() => setShowProfileEditor(false)}
                onSaved={(patch) => setProfile((prev) => ({ ...(prev || {}), ...patch }))}
                showToast={showToast}
              />
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>

      <AnimatePresence>
      {!isDesktop && activeView !== "main" && (
        <SettingsSubPanel onBack={goToMain}>
          {renderView(activeView)}
        </SettingsSubPanel>
      )}
      </AnimatePresence>
    </>
  );
}

interface SettingsSubPanelProps {
  onBack: () => void;
  children: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  SOUS-VUE EMPILÉE — vrai composant à part (comme RecipeForm dans        */
/*  AppShell.jsx), PAS des hooks appelés depuis SecretSettingsModal :       */
/*  useFocusTrap/useDismissibleSheet ne s'initialisent qu'UNE FOIS, au       */
/*  montage du composant qui les appelle (effet à deps `[]`) — appelés       */
/*  depuis SecretSettingsModal, qui reste monté en permanence tant que les    */
/*  Réglages sont ouverts, cet effet se serait consommé avant même qu'une      */
/*  sous-vue n'existe, sans jamais se redéclencher aux ouvertures suivantes.    */
/*  Se démonter/remonter pour de vrai à chaque aller-retour "main" <-> sous-     */
/*  vue (voir son rendu conditionnel dans SecretSettingsModal) fait tourner       */
/*  ces effets au bon moment, à chaque fois.                                      */
/* ------------------------------------------------------------------ */
function SettingsSubPanel({ onBack, children }: SettingsSubPanelProps) {
  const { t } = useTranslation();
  const panelRef = useRef<HTMLDivElement | null>(null);
  // Fermeture (retour au panneau principal) animée nativement par
  // AnimatePresence (voir son appelant, SecretSettingsModal ci-dessus) —
  // `onBack` peut être appelé directement, plus besoin de l'ancien
  // hooks/useAnimatedClose.js.
  const sheet = useDismissibleSheet(onBack, { scrollRef: panelRef });
  const focusTrapRef = useFocusTrap<HTMLDivElement>(onBack);
  const setPanelRef = (node: HTMLDivElement | null) => {
    panelRef.current = node;
    focusTrapRef.current = node;
  };

  return (
    <motion.div className="modal-backdrop" onClick={onBack} {...MODAL_BACKDROP_MOTION}>
      <motion.div
        ref={setPanelRef}
        className="modal grimoire-page ios-settings-modal modal-swipeable"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        {...MODAL_SHEET_MOTION}
        {...sheet.panHandlers}
      >
        <button className="modal-back" onClick={onBack}><ChevronLeft size={20} /> {t("settings.back")}<HapticTap /></button>
        {/* contentStyle (pas sheet.panHandlers.style, qui ne porte que la
            position "y") : estompe le CONTENU sur le fond plein de ce
            panneau (background: var(--parchment), toujours opaque sur
            l'élément .modal parent, jamais touché ici), au lieu de rendre
            toute la feuille translucide — donne la même sensation de fondu
            au tirage que le panneau principal, sans laisser transparaître
            celui-ci à travers (voir useDismissibleSheet.js). */}
        <motion.div style={sheet.contentStyle}>
          {children}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
