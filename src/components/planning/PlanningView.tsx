import { useState } from "react";
import BodyPortal from "../common/BodyPortal";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, ChevronLeft, ChevronRight, Plus, User, Users } from "lucide-react";
import { getWeekStart, addWeeks, getWeekDays, toISODate, isSameDay, formatWeekRange, formatDayLabel, MEAL_TYPES, COURSE_TYPES, courseTypeInfo, courseTypeOrder } from "../../utils/planning";
import { triggerHaptic } from "../../utils/haptics";
import { getStoredPlanningScope, storePlanningScope } from "../../utils/localSettings";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { useTranslation } from "../../contexts/LanguageContext";
import { useIsAnyModalOpen } from "../../hooks/useBodyScrollLock";
import useHorizontalSwipe from "../../hooks/useHorizontalSwipe";
import Seal from "../common/Seal";
import SegmentedControl from "../common/SegmentedControl";
import AddMealModal from "./AddMealModal";
import PlanningMealGroup from "./PlanningMealGroup";
import MoveMealModal from "./MoveMealModal";
import PlanningCalendarModal from "./PlanningCalendarModal";
import DayOptionsModal from "./DayOptionsModal";
import LongPressButton from "./LongPressButton";
import { DROP_DATE_ATTR, PlanningMoveContext, buildMoveUpdates, parseISODateLocal, resolveMoveTarget, type MealSlot, type PlanningMoveApi } from "./planningMove";
import type { Recipe } from "../../hooks/useRecipes";
import type { MealPlanEntry } from "../../hooks/useMealPlan";
import type { ViewScope } from "../../utils/localSettings";
import type { MealEntryLike } from "./PlanningMealItem";
import { EASE_OUT, SCOPE_SWITCH_DURATION_S, SCOPE_SWITCH_SLIDE_PX } from "../../constants/motion";
import HapticTap from "../common/HapticTap";

/* ------------------------------------------------------------------ */
/*  PLANIFICATION — vue chronologique par semaine, un jour par bloc,      */
/*  chaque repas rattaché à une recette existante.                        */
/*                                                                          */
/*  Deux façons d'ajouter un repas :                                       */
/*   - le "+" d'un jour précis pré-remplit la date (étape calendrier         */
/*     sautée dans AddMealModal.jsx) ;                                       */
/*   - le bouton flottant "+" (FAB, coin bas-droit — voir .fab, déjà          */
/*     positionné correctement au-dessus de la nav basse pour RecipesView)   */
/*     ouvre le même assistant SANS date pré-choisie : sa première étape      */
/*     est alors un calendrier mensuel complet (CalendarPicker.jsx).          */
/*  Dans les deux cas, valider redirige automatiquement la vue sur la          */
/*  semaine du jour choisi — utile surtout depuis le FAB, où n'importe         */
/*  quel jour de l'année est possible, pas seulement ceux de la semaine        */
/*  actuellement affichée.                                                     */
/* ------------------------------------------------------------------ */

interface PlanningViewProps {
  recipes: Recipe[];
  mealPlan: MealPlanEntry[];
  onAddMeal: (date: string, mealType: string, recipeId: string | null, customTitle: string | null, scope: "household" | "personal", userId: string | null, courseType: string | null) => void;
  onRemoveMeal: (id: string) => void;
  onRemoveMeals: (ids: string[]) => void;
  onUpdateMeal: (id: string, updates: Partial<MealPlanEntry>) => void;
  onReorderMeals: (orderedIds: string[]) => void;
  onMoveMealSection: (entryIds: string[], newMealType: string) => void;
  onSendToShoppingList: (recipeIds: string[]) => void;
  showToast: (msg: string) => void;
  user: { id: string } | null;
}

export default function PlanningView({ recipes, mealPlan, onAddMeal, onRemoveMeal, onRemoveMeals, onUpdateMeal, onReorderMeals, onMoveMealSection, onSendToShoppingList, showToast, user }: PlanningViewProps) {
  const { t, language } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const [weekStart, setWeekStart] = useState(() => getWeekStart());
  // Mode réorganisation (voir PlanningMealItem.jsx, poignée ⋮⋮) : masqué par
  // défaut pour ne pas encombrer la vue normale, affiché sur tous les jours
  // à la fois une fois activé plutôt que par jour — une seule bascule
  // globale, plus simple à retenir qu'un état par jour. Se bascule depuis le
  // menu d'appui long d'un titre de moment/sous-catégorie (voir
  // MealSectionOptionsModal.jsx/CourseOptionsModal.jsx) plutôt que via un
  // bouton permanent dans l'en-tête de la vue, pour ne rien ajouter à
  // l'affichage tant qu'on n'a pas fait ce geste.
  const [reorderMode, setReorderMode] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addModalDate, setAddModalDate] = useState<string | null>(null); // date ISO pré-remplie ("YYYY-MM-DD") | null (FAB, calendrier libre)
  // Moment/type de plat prérempli pour le "+" ouvert depuis le menu d'un
  // en-tête de sous-catégorie (voir PlanningCourseGroup.jsx) — null pour le
  // FAB ou le "+" d'un jour, qui démarrent tous deux sans rien de préréglé.
  const [addModalMealType, setAddModalMealType] = useState<string | null>(null);
  const [addModalCourseType, setAddModalCourseType] = useState<string | null>(null);
  // Entrée en cours de modification (menu "Modifier", voir
  // PlanningMealItem.jsx/MealOptionsModal.jsx) — sa date et son moment
  // restent fixes, seuls la recette/le type de plat peuvent changer (voir
  // AddMealModal.jsx, prop `editEntry`).
  const [editingEntry, setEditingEntry] = useState<MealPlanEntry | null>(null);
  // Entrée en cours de déplacement via « Déplacer… » (menu d'appui long,
  // voir MoveMealModal.tsx/planningMove.ts) — null quand la feuille est fermée.
  const [movingEntry, setMovingEntry] = useState<MealPlanEntry | null>(null);
  // Calendrier du plan (appui long sur le titre) et menu d'un jour (appui
  // long sur ce jour, date ISO) — voir PlanningCalendarModal/DayOptionsModal.
  const [showCalendar, setShowCalendar] = useState(false);
  const [optionsDay, setOptionsDay] = useState<string | null>(null);
  // Jours dépliés/repliés (voir isDayExpanded plus bas) — seuls les
  // BASCULEMENTS explicites de l'utilisateur sont mémorisés ici, par date
  // ISO (persiste donc d'une semaine à l'autre pour cette même date) ;
  // l'état par défaut (aujourd'hui déplié, le reste replié) n'a pas besoin
  // d'être stocké puisqu'il est recalculable à tout moment.
  const [expandedOverrides, setExpandedOverrides] = useState<Map<string, boolean>>(() => new Map());
  // Portée affichée ("household" | "personal") — préférence locale à
  // l'appareil (voir utils/localSettings.js), pas une donnée de foyer :
  // chaque membre peut avoir son propre onglet de départ.
  const [scope, setScope] = useState<ViewScope>(() => getStoredPlanningScope());
  const changeScope = (next: string) => {
    setScope(next as ViewScope);
    storePlanningScope(next as ViewScope);
  };

  const days = getWeekDays(weekStart);
  const today = new Date();
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  // "household" couvre aussi les entrées créées avant l'existence de ce
  // champ (scope absent, voir hooks/useMealPlan.js) — jamais traitées comme
  // "personal" par défaut. Une entrée "personal" n'est visible que pour
  // SON propriétaire (userId) : stockée dans le même app_state.meal_plan
  // partagé du foyer (donc techniquement lisible par les autres membres
  // au niveau des données, les RLS restant au niveau du foyer), ce filtre
  // ne garantit qu'une séparation d'AFFICHAGE, pas une confidentialité
  // stricte entre membres du même foyer.
  const scopedMealPlan = mealPlan.filter((e) => (
    scope === "personal" ? (e.scope === "personal" && e.userId === (user && user.id)) : e.scope !== "personal"
  ));
  const entriesForDay = (isoDate: string) => scopedMealPlan.filter((e) => e.date === isoDate);
  const weekEntries = days.flatMap((d) => entriesForDay(toISODate(d)));
  // Regroupe les entrées d'un jour par moment (un seul bloc "DÉJEUNER" plutôt
  // qu'une carte par plat) et trie chaque groupe dans l'ordre gastronomique
  // (voir courseTypeOrder) plutôt que dans l'ordre d'ajout au planning.
  const groupEntriesByMealType = (dayEntries: MealPlanEntry[]) =>
    MEAL_TYPES
      .map((m) => ({
        mealType: m,
        entries: dayEntries
          .filter((e) => e.mealType === m.key)
          .slice()
          .sort((a, b) => courseTypeOrder(a.courseType) - courseTypeOrder(b.courseType)),
      }))
      .filter((g) => g.entries.length > 0);
  // Sous-regroupe les plats d'un même moment par TYPE DE PLAT (Apéro/Entrée/
  // Plat/Dessert) — un seul en-tête "Entrées" plutôt qu'une ligne "Entrée"
  // répétée pour chaque recette de ce type. `entries` (celles d'un groupe
  // ci-dessus) est déjà trié dans l'ordre gastronomique, donc les entrées
  // d'un même type y sont déjà contiguës : un simple filtre par type, dans
  // l'ordre de COURSE_TYPES, suffit à les répartir sans perdre cet ordre.
  const groupEntriesByCourse = (entries: MealEntryLike[]) => {
    const typed = entries as MealPlanEntry[];
    return COURSE_TYPES
      .map((c) => ({
        course: c,
        entries: typed.filter((e) => courseTypeInfo(e.courseType || "").key === c.key),
      }))
      .filter((g) => g.entries.length > 0);
  };
  // Recette liée, repas personnalisé (texte libre, voir AddMealModal.jsx) ou
  // recette depuis effacée : voir le commentaire détaillé plus bas où cette
  // même logique était répétée pour chaque entrée avant l'ajout du sous-
  // regroupement par type de plat.
  const labelForEntry = (entryLike: MealEntryLike) => {
    const entry = entryLike as MealPlanEntry;
    const recipe = entry.recipeId ? recipeById.get(entry.recipeId) : null;
    return entry.customTitle || (recipe ? translateRecipeText(recipe.title, language) : t("planning.recipeDeletedLabel"));
  };

  const mealCounts = new Map<string, number>();
  if (showCalendar) scopedMealPlan.forEach((e) => mealCounts.set(e.date, (mealCounts.get(e.date) ?? 0) + 1));

  const goCurrentWeek = () => { triggerHaptic(10); setWeekStart(getWeekStart()); };
  // Jour choisi dans le calendrier : sa semaine s'affiche, ce jour déplié.
  const goToDay = (date: Date) => {
    setExpandedOverrides((prev) => new Map(prev).set(toISODate(date), true));
    setWeekStart(getWeekStart(date));
    setShowCalendar(false);
  };
  const goPrevWeek = () => { triggerHaptic(10); setWeekStart((w) => addWeeks(w, -1)); };
  const goNextWeek = () => { triggerHaptic(10); setWeekStart((w) => addWeeks(w, 1)); };
  // Glisser à gauche = avancer d'une semaine (comme tourner une page vers
  // l'avant), glisser à droite = reculer — mêmes seuils/verrouillage d'axe
  // que le swipe de filtres déjà en place ailleurs dans l'app, jamais de
  // preventDefault() donc aucun risque pour le défilement vertical.
  const weekSwipe = useHorizontalSwipe(goNextWeek, goPrevWeek);
  // Coupé tant qu'une modale/feuille est ouverte (voir useIsAnyModalOpen,
  // hooks/useBodyScrollLock.js — un seul compteur partagé par TOUTES les
  // modales de l'app, y compris celles ouvertes plusieurs niveaux plus bas
  // dans l'arbre comme les menus d'options de PlanningMealItem.jsx) OU en
  // mode réorganisation (voir `reorderMode` — le glissement d'un plat pour
  // le réordonner ne doit jamais être interprété comme un changement de
  // semaine, les deux gestes partageant le même axe horizontal). Ne pas
  // attacher les gestionnaires du tout dans ces cas plutôt que les laisser
  // en place et les neutraliser à l'intérieur : plus sûr vis-à-vis des
  // événements tactiles synthétiques de React, qui suivent l'arbre de
  // composants JSX (donc "traversent" un portail comme si la modale restait
  // nichée dans .planning-days) plutôt que la vraie position DOM.
  const anyModalOpen = useIsAnyModalOpen();
  const weekSwipeActive = !anyModalOpen && !reorderMode;

  const openAddForDay = (iso: string) => {
    triggerHaptic(15);
    setAddModalDate(iso);
    setAddModalMealType(null);
    setAddModalCourseType(null);
    setShowAddModal(true);
  };
  const openAddFab = () => {
    triggerHaptic(15);
    setAddModalDate(null);
    setAddModalMealType(null);
    setAddModalCourseType(null);
    setShowAddModal(true);
  };
  // "Ajouter un plat" du menu d'un en-tête de sous-catégorie (voir
  // PlanningCourseGroup.jsx) : même assistant que les deux ci-dessus, mais
  // moment ET type de plat démarrent déjà préremplis sur cette catégorie
  // (voir AddMealModal.jsx, props initialMealType/initialCourseType) —
  // l'étape recette s'affiche donc directement.
  const openAddForCourse = (iso: string, mealTypeKey: string, courseKey: string) => {
    triggerHaptic(15);
    setAddModalDate(iso);
    setAddModalMealType(mealTypeKey);
    setAddModalCourseType(courseKey);
    setShowAddModal(true);
  };
  // "Ajouter un plat" du menu d'un en-tête de MOMENT complet (voir
  // PlanningMealGroup.jsx/MealSectionOptionsModal.jsx) — même assistant que
  // ci-dessus, mais sans présélectionner de type de plat précis :
  // AddMealModal.jsx retombe alors sur son propre défaut ("Plat",
  // DEFAULT_COURSE_TYPE) pour Déjeuner/Dîner, tout en laissant son
  // sélecteur d'en-tête (Apéro/Entrée/Plat/Dessert) accessible pour le
  // changer avant de choisir la recette.
  const openAddForMealSection = (iso: string, mealTypeKey: string) => {
    triggerHaptic(15);
    setAddModalDate(iso);
    setAddModalMealType(mealTypeKey);
    setAddModalCourseType(null);
    setShowAddModal(true);
  };

  const handleAdd = (dateISO: string, mealType: string, recipeId: string | null, customTitle: string | null, courseType: string | null) => {
    // Le nouveau repas hérite automatiquement de la portée actuellement
    // affichée (voir hooks/useMealPlan.js pour la forme exacte de l'entrée).
    onAddMeal(dateISO, mealType, recipeId, customTitle, scope as "household" | "personal", user && user.id, courseType);
    setShowAddModal(false);
    setWeekStart(getWeekStart(new Date(dateISO)));
  };

  const handleSaveEdit = (entryId: string, recipeId: string | null, customTitle: string | null, courseType: string | null) => {
    onUpdateMeal(entryId, {
      recipeId: recipeId || null,
      customTitle: customTitle || null,
      courseType,
    });
    setEditingEntry(null);
  };

  // "Supprimer la section Déjeuner" du menu d'un en-tête de moment (voir
  // PlanningMealGroup.jsx/MealSectionOptionsModal.jsx) — vide TOUT le
  // moment d'un coup (toutes ses entrées, tous types de plat confondus),
  // via la même suppression groupée que "Tout supprimer" d'une sous-
  // catégorie (voir onRemoveMeals, hooks/useMealPlan.js).
  const handleDeleteSection = (entries: MealPlanEntry[]) => onRemoveMeals(entries.map((e) => e.id));

  // "Changer le moment du repas" du même menu — reclasse TOUTE la section
  // vers `newMealTypeKey` (voir MoveMealSectionModal.jsx, hooks/useMealPlan
  // .js pour l'ajustement du courseType selon le moment d'arrivée).
  const handleMoveSection = (entries: MealPlanEntry[], newMealTypeKey: string) => onMoveMealSection(entries.map((e) => e.id), newMealTypeKey);

  // Déplacement d'UN plat vers un autre jour et/ou moment — commun au
  // glisser-déposer (poignée ⋮⋮ lâchée sur un autre jour/moment, voir
  // PlanningMealItem.tsx) et à « Déplacer… » (MoveMealModal.tsx). Une simple
  // mise à jour de l'entrée (date + moment + type de plat ajusté, voir
  // buildMoveUpdates) : son id, sa recette et sa portée ne changent pas. Le
  // jour d'arrivée est déplié (sinon le plat semblerait avoir disparu) et la
  // vue suit la semaine d'arrivée si elle diffère (cas du calendrier).
  const moveEntryTo = (entry: MealPlanEntry, slot: MealSlot) => {
    onUpdateMeal(entry.id, buildMoveUpdates(entry, slot));
    setExpandedOverrides((prev) => new Map(prev).set(slot.date, true));
    const targetWeek = getWeekStart(parseISODateLocal(slot.date));
    if (toISODate(targetWeek) !== toISODate(weekStart)) setWeekStart(targetWeek);
    showToast(t("planningMove.movedToast", {
      label: labelForEntry(entry),
      day: formatDayLabel(parseISODateLocal(slot.date), language),
      meal: t(`mealTypes.${slot.mealType}`),
    }));
  };
  const moveApi: PlanningMoveApi = {
    canDrop: (entryLike, target) => {
      const entry = mealPlan.find((e) => e.id === entryLike.id);
      return Boolean(entry && resolveMoveTarget(entry, target));
    },
    dropEntry: (entryLike, target) => {
      const entry = mealPlan.find((e) => e.id === entryLike.id);
      if (!entry) return false;
      const slot = resolveMoveTarget(entry, target);
      if (!slot) return false;
      moveEntryTo(entry, slot);
      return true;
    },
    requestMove: (entryLike) => {
      const entry = mealPlan.find((e) => e.id === entryLike.id);
      if (entry) setMovingEntry(entry);
    },
  };

  const toggleReorderMode = () => {
    triggerHaptic(15);
    setReorderMode((v) => !v);
  };

  // Accordéon par jour : seuls les basculements EXPLICITES sont mémorisés
  // (par date ISO, voir expandedOverrides ci-dessus) — sans override, un
  // jour est déplié par défaut UNIQUEMENT s'il s'agit d'aujourd'hui, replié
  // sinon (y compris pour une semaine sans "aujourd'hui" du tout, passée ou
  // future : tous ses jours démarrent alors repliés).
  const isDayExpanded = (iso: string, isToday: boolean) => (expandedOverrides.has(iso) ? expandedOverrides.get(iso) : isToday);
  const toggleDay = (iso: string, isToday: boolean) => {
    triggerHaptic(10);
    setExpandedOverrides((prev) => {
      const next = new Map(prev);
      next.set(iso, !isDayExpanded(iso, isToday));
      return next;
    });
  };

  const sendEntries = (entries: MealPlanEntry[], emptyMessage: string) => {
    setOptionsDay(null);
    const recipeIds = entries.map((e) => e.recipeId).filter((id): id is string => Boolean(id));
    if (!recipeIds.length) {
      showToast(emptyMessage);
      return;
    }
    onSendToShoppingList(recipeIds);
  };

  return (
    <PlanningMoveContext.Provider value={moveApi}>
    <div className="view">
      <div className="planning-header">
        <h2 className="dropcap-title" style={{ margin: 0, textAlign: "center" }}>
          <LongPressButton className="planning-title-btn" title={t("planning.titleHint")} onTap={goCurrentWeek} onLongPress={() => setShowCalendar(true)}>
            {t("planning.title")}
          </LongPressButton>
        </h2>
        {/* Semaine + portée sur une seule ligne : le toggle reste collé au
            bord droit (flex-shrink: 0), tout le reste de la largeur va au
            groupe flèches+date (.planning-week-date-group, flex: 1) — les
            flèches s'écartent jusqu'aux bords de cet espace restant (voir
            justify-content: space-between en CSS) et la date, elle-même en
            flex: 1 entre les deux, se centre dans tout ce qu'il reste. */}
        <div className="planning-week-nav">
          <div className="planning-week-date-group">
            <button type="button" className="planning-week-arrow" onClick={goPrevWeek} aria-label={t("planning.prevWeek")}>
              <ChevronLeft size={18} />
              <HapticTap />
            </button>
            <span className="planning-week-range">{formatWeekRange(weekStart, language)}</span>
            <button type="button" className="planning-week-arrow" onClick={goNextWeek} aria-label={t("planning.nextWeek")}>
              <ChevronRight size={18} />
              <HapticTap />
            </button>
          </div>
          <SegmentedControl
            compact
            ariaLabel={t("planning.scopeToggleLabel")}
            value={scope}
            onChange={changeScope}
            options={[
              { value: "household", label: "", icon: Users, ariaLabel: t("planning.scopeHousehold") },
              { value: "personal", label: "", icon: User, ariaLabel: t("planning.scopePersonal") },
            ]}
          />
        </div>
      </div>

      <div className="planning-days" {...(weekSwipeActive ? weekSwipe : {})}>
        {/* Fondu/glissement léger à chaque bascule Foyer <-> Personnel (voir
            `scope` plus haut) — avant, le contenu changeait instantanément
            d'un état à l'autre (signalé comme trop sec). `mode="wait"` :
            l'ancienne portée finit de sortir avant que la nouvelle ne
            commence à entrer, pour éviter tout chevauchement/saut de mise en
            page pendant la transition (le nombre de jours dépliés/de repas
            affichés diffère souvent d'une portée à l'autre, donc leurs
            hauteurs aussi). `key={scope}` (pas la semaine ni les entrées) :
            seule cette bascule précise doit rejouer l'animation, jamais un
            simple changement de semaine ou l'ajout/suppression d'un repas
            dans la portée déjà affichée. */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={scope}
            // Même display:flex column + gap que .planning-days (voir
            // planning.css), SANS sa marge (déjà portée par le
            // conteneur parent ci-dessus, elle doublerait sinon) : ce
            // wrapper devient le nouveau parent direct des blocs
            // `.planning-day`, qui perdraient sinon leur espacement (`gap`
            // ne s'applique qu'aux enfants DIRECTS d'un conteneur flex/grid).
            className="planning-days-scope"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: scope === "personal" ? SCOPE_SWITCH_SLIDE_PX : -SCOPE_SWITCH_SLIDE_PX }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: scope === "personal" ? -SCOPE_SWITCH_SLIDE_PX : SCOPE_SWITCH_SLIDE_PX }}
            transition={{ duration: SCOPE_SWITCH_DURATION_S, ease: EASE_OUT }}
          >
            {days.map((d) => {
              const iso = toISODate(d);
              const dayEntries = entriesForDay(iso);
              const todayFlag = isSameDay(d, today);
              const dayLabel = formatDayLabel(d, language);
              const expanded = isDayExpanded(iso, todayFlag);
              return (
                // Carte du jour = zone de dépôt « ce jour, même moment » pour le
                // glisser-déposer (voir planningMove.ts) — y compris repliée, ce
                // qui permet de viser n'importe quel jour de la semaine sans
                // avoir à les déplier tous.
                <div className={`planning-day ${todayFlag ? "today" : ""}`} key={iso} {...{ [DROP_DATE_ATTR]: iso }}>
                  <div className="planning-day-header">
                    <LongPressButton
                      className="planning-day-toggle"
                      onTap={() => toggleDay(iso, todayFlag)}
                      onLongPress={() => setOptionsDay(iso)}
                      aria-expanded={expanded}
                    >
                      <ChevronDown size={16} className={`planning-day-chevron ${expanded ? "expanded" : ""}`} aria-hidden="true" />
                      <span className="planning-day-label">
                        {todayFlag && <span className="planning-today-badge">{t("planning.today")}</span>}
                        {dayLabel}
                      </span>
                      {/* Nombre de repas visible même replié : garde le jour
                          "scannable" d'un coup d'œil sans avoir à le déplier
                          juste pour savoir s'il contient déjà quelque chose. */}
                      {!expanded && dayEntries.length > 0 && (
                        <span className="planning-day-count" aria-label={t("planning.dayMealCountLabel", { count: dayEntries.length })}>
                          {dayEntries.length}
                        </span>
                      )}
                    </LongPressButton>
                    <button
                      type="button"
                      className="planning-add-btn"
                      onClick={(e) => { e.stopPropagation(); openAddForDay(iso); }}
                      aria-label={t("planning.addMealLabel", { day: dayLabel })}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  {expanded && dayEntries.length > 0 && (
                    <div className="planning-meals">
                      {groupEntriesByMealType(dayEntries).map((group) => (
                        <PlanningMealGroup
                          key={group.mealType.key}
                          dropDate={iso}
                          mealType={group.mealType}
                          entries={group.entries}
                          groupEntriesByCourse={groupEntriesByCourse}
                          labelForEntry={labelForEntry}
                          reorderMode={reorderMode}
                          onToggleReorder={toggleReorderMode}
                          onReorder={onReorderMeals}
                          onEdit={(entry) => setEditingEntry(entry as MealPlanEntry)}
                          onDelete={(e) => onRemoveMeal((e as MealPlanEntry).id)}
                          onAddMeal={() => openAddForMealSection(iso, group.mealType.key)}
                          onMoveSection={(entries, newMealTypeKey) => handleMoveSection(entries as MealPlanEntry[], newMealTypeKey)}
                          onDeleteSection={(entries) => handleDeleteSection(entries as MealPlanEntry[])}
                          onAddToCourse={(courseKey) => openAddForCourse(iso, group.mealType.key, courseKey)}
                          onDeleteAllCourse={(groupEntries) => onRemoveMeals((groupEntries as MealPlanEntry[]).map((e) => e.id))}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Masqué en mode réorganisation (voir bannière ci-dessous) : ajouter un
          repas n'a pas de sens pendant qu'on réordonne, et son coin bas-droit
          chevaucherait de toute façon la bannière. */}
      {!reorderMode && (
        <BodyPortal>
          <button type="button" className="fab" onClick={openAddFab} aria-label={t("planning.addMealFab")}>
            <Plus size={22} />
            <HapticTap />
          </button>
        </BodyPortal>
      )}

      {/* Bannière fixe de validation du mode réorganisation (voir
          `reorderMode`/`toggleReorderMode` plus haut) — "Terminer" valide le
          nouvel ordre (déjà enregistré au relâchement de chaque glissement,
          voir PlanningMealItem.jsx/hooks/useMealPlan.js) et referme
          simplement ce mode, rien à enregistrer en plus à ce moment précis. */}
      {reorderMode && (
        <div className="planning-reorder-banner">
          <span className="planning-reorder-banner-label">{t("planningMove.reorderBannerLabel")}</span>
          <Seal tone="gold" onClick={toggleReorderMode}>{t("planning.reorderBannerConfirm")}</Seal>
        </div>
      )}

      <AnimatePresence>
        {showCalendar && (
          <PlanningCalendarModal
            weekStart={weekStart}
            mealCounts={mealCounts}
            onClose={() => setShowCalendar(false)}
            onSelectDate={goToDay}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {optionsDay && (
          <DayOptionsModal
            dayLabel={formatDayLabel(parseISODateLocal(optionsDay), language)}
            onClose={() => setOptionsDay(null)}
            onSendDay={() => sendEntries(entriesForDay(optionsDay), t("planning.noMealsThisDay"))}
            onSendWeek={() => sendEntries(weekEntries, t("planning.noMealsThisWeek"))}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAddModal && (
          <AddMealModal
            recipes={recipes}
            initialDate={addModalDate}
            initialMealType={addModalMealType}
            initialCourseType={addModalCourseType}
            onAdd={handleAdd}
            onClose={() => setShowAddModal(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editingEntry && (
          <AddMealModal
            recipes={recipes}
            editEntry={editingEntry}
            onSave={handleSaveEdit}
            onClose={() => setEditingEntry(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {movingEntry && (
          <MoveMealModal
            label={labelForEntry(movingEntry)}
            current={{ date: movingEntry.date, mealType: movingEntry.mealType }}
            onClose={() => setMovingEntry(null)}
            onConfirm={(slot) => {
              moveEntryTo(movingEntry, slot);
              setMovingEntry(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
    </PlanningMoveContext.Provider>
  );
}
