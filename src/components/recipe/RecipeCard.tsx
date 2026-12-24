import { memo, useLayoutEffect, useMemo, useRef, useState, useEffect } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { Clock, Heart, Users, Utensils } from "lucide-react";
import { NUTRI_COLORS, estimateNutriscoreLocal } from "../../utils/nutriscore";
import { categoryLabel, categoryClass } from "../../utils/helpers";
import { triggerHaptic } from "../../utils/haptics";
import { useTranslation } from "../../contexts/LanguageContext";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { unitServingsText } from "../../utils/servingsUnit";
import useLongPress from "../../hooks/useLongPress";
import DishArt from "../art/DishArt";
import { warmFullPhoto } from "../../utils/imageCache";
import RecipeOptionsModal from "../common/RecipeOptionsModal";
import type { Recipe } from "../../hooks/useRecipes";
import type { NutriscoreGrade } from "../../utils/nutriscoreClient";
import HapticTap from "../common/HapticTap";
import { useSealedPulse } from "./form/createAnimations";
import { CARD_ENTER_DURATION_S, CARD_EXIT_DURATION_S, EASE_IN, EASE_OUT, SPRING_SHEET } from "../../constants/motion";

// Aucun déplacement animé de la photo (voir `closing` plus bas).
const NO_MORPH = { type: false } as const;

interface RecipeCardProps {
  recipe: Recipe;
  hidden?: boolean;
  filterGeneration?: number;
  suppressMorph?: boolean;
  exiting?: boolean;
  onOpen: (recipe: Recipe) => void;
  isOpenRecipe?: boolean;
  onToggleFavorite: (id: string) => void;
  onRequestDelete: (recipe: Recipe) => void;
  onUpdateRecipe: (recipe: Recipe) => void;
  onEdit?: (recipe: Recipe) => void;
  enterDelay?: number;
  pressDuration?: number;
  showNutriscore?: boolean;
  householdId: string | null;
  showToast?: (msg: string) => void;
}

function RecipeCard({
  recipe,
  hidden = false,
  filterGeneration = 0,
  suppressMorph = false,
  exiting = false,
  onOpen,
  isOpenRecipe = false,
  onToggleFavorite,
  onRequestDelete,
  onUpdateRecipe,
  onEdit,
  enterDelay = 0,
  pressDuration = 750,
  showNutriscore = true,
  householdId,
  showToast,
}: RecipeCardProps) {
  // Le Nutri-Score est calculé UNE FOIS côté serveur à la création/édition
  // de la recette (voir utils/nutriscoreClient.js + api/nutriscore.js) et
  // stocké dans recipe.nutriscoreGrade — plus aucun appel réseau ici.
  // Le repli local ne sert que pour les recettes qui n'ont pas encore ce
  // champ (démo, recettes créées avant l'ajout de la colonne) — mémorisé :
  // sinon recalculé à chaque rendu de CHAQUE carte (un changement de filtre
  // redessine toute la grille).
  const nutri = useMemo(
    () => (recipe.nutriscoreGrade || estimateNutriscoreLocal(recipe.ingredients, recipe.category)) as NutriscoreGrade,
    [recipe.nutriscoreGrade, recipe.ingredients, recipe.category]
  );
  const { language, dict, t } = useTranslation();
  const unitServings = unitServingsText(t, Number(recipe.servings) || 1, recipe.servingsUnit, language);
  const [showOptions, setShowOptions] = useState(false);

  // Même appui long, au geste près, que celui des membres du foyer, de la
  // navigation, etc. — voir hooks/useLongPress.js. Cette carte portait
  // auparavant sa propre copie de cette logique (minuteries, seuil
  // d'annulation au scroll, retour haptique...), qui pouvait silencieusement
  // diverger de l'original à chaque évolution de l'un sans l'autre. Une
  // seule implémentation partagée élimine ce risque : l'animation
  // d'enfoncement/rebond (voir .press-anim dans styles/index.css) est
  // désormais identique, pas seulement similaire.
  const cardLongPress = useLongPress<HTMLDivElement>(() => setShowOptions(true), pressDuration);
  const prefersReducedMotion = useReducedMotion();
  // Halo doré juste après l'enregistrement de cette recette (cachet de
  // cire, voir form/createAnimations.ts).
  const sealedPulse = useSealedPulse(recipe.id);

  const handleClick = () => {
    if (cardLongPress.wasLongPress()) return;
    triggerHaptic(10);
    onOpen(recipe);
  };

  // Toute la carte réagit au toucher, mais pour le clavier et les lecteurs
  // d'écran le vrai bouton est le titre (.card-open) : une carte
  // role="button" contenait le bouton favori, un bouton dans un bouton. Le
  // clic du titre remonte à la carte (onClick), rien à dupliquer.

  // Fondu/zoom d'entrée — Framer Motion, animate() impératif via useAnimate,
  // posé sur un ENFANT dédié (`.card-fade-wrap`, voir plus bas), jamais sur
  // la carte elle-même : celle-ci ne porte ni `layout` ni `layoutId` (voir
  // `.illus-wrap` plus bas pour l'historique des deux bugs distincts que ces
  // props y ont causés) — ce fondu-ci, purement opacity/transform via WAAPI,
  // n'a jamais été en cause dans ni l'un ni l'autre et reste totalement
  // indépendant du système de layout de Framer.
  //
  // Rejoué à chaque fois que la carte (re)devient visible (recherche texte
  // OU changement de filtre) OU que `filterGeneration` change alors qu'elle
  // restait déjà affichée (ex. Tout -> Salé ne masque aucune carte salée,
  // déjà visibles sous "Tout" : sans ce second déclencheur, la seule chose
  // qui se produit pour elles est un saut instantané de position — perçu
  // comme une absence totale d'animation, signalé par l'utilisateur).
  // `filterGeneration` (fourni par RecipesView, incrémenté à chaque
  // changement de filtre/favoris réel — jamais à la recherche texte) porte
  // ce second cas. Mesuré (voir git log) qu'un burst de dizaines de ces
  // fondus déclenchés en même temps ne coûte rien en performance (0 frame
  // perdue) : rien n'empêche de les rejouer largement.
  //
  // La carte n'est jamais démontée/remontée pour ça (voir `hidden` ->
  // display:none plus bas) : son <img> ne bouge jamais, donc jamais
  // rechargée. `useLayoutEffect` (pas `useEffect`) : s'exécute avant que le
  // navigateur peigne la frame, pour que le "from" de l'animation (opacity
  // 0, léger décalage vers le bas) soit posé sans qu'un flash de la carte
  // déjà pleinement visible ne soit jamais peint entre-temps.
  const prevHiddenRef = useRef(true); // "true" au tout premier rendu : force l'entrée si la carte démarre visible
  const prevGenerationRef = useRef(filterGeneration);
  const [scope, animate] = useAnimate();

  // La photo ne se déplace que pour revenir de SA fiche. Partout ailleurs (retour
  // sur l'onglet Recettes surtout), Framer comparait à une position mesurée quand
  // la recherche et les filtres étaient absents : toutes les photos partaient
  // 105 px trop haut et redescendaient dans leur carte.
  const [closing, setClosing] = useState(false);
  if (isOpenRecipe && !closing) setClosing(true);
  useEffect(() => {
    if (isOpenRecipe || !closing) return undefined;
    const timer = setTimeout(() => setClosing(false), 900);
    return () => clearTimeout(timer);
  }, [isOpenRecipe, closing]);

  // Fondu de SORTIE, déclenché par RecipesView quand le filtre change : la
  // carte (déjà visible) se fond vers le transparent AVANT que la grille ne
  // bascule — l'entrée ci-dessous repart ensuite de opacity 0, sans à-coup.
  // Si la sortie est annulée (l'utilisateur revient sur le filtre déjà
  // appliqué avant la fin du délai : `exiting` retombe à faux SANS que
  // `filterGeneration` ait changé), la carte est ré-affichée ici ; quand la
  // grille bascule vraiment, c'est l'effet d'entrée qui prend le relais.
  const wasExitingRef = useRef(false);
  const exitGenerationRef = useRef(filterGeneration);
  useLayoutEffect(() => {
    const wasExiting = wasExitingRef.current;
    const generationChanged = filterGeneration !== exitGenerationRef.current;
    wasExitingRef.current = exiting;
    exitGenerationRef.current = filterGeneration;
    if (hidden) return;
    if (exiting && !wasExiting) {
      animate(scope.current, { opacity: 0, y: -6, scale: 0.98 }, { duration: CARD_EXIT_DURATION_S, ease: EASE_IN });
    } else if (!exiting && wasExiting && !generationChanged) {
      animate(scope.current, { opacity: 1, y: 0, scale: 1 }, { duration: CARD_ENTER_DURATION_S / 2, ease: EASE_OUT });
    }
  }, [exiting, hidden, filterGeneration, animate, scope]);
  useLayoutEffect(() => {
    const becameVisible = prevHiddenRef.current && !hidden;
    const generationChanged = filterGeneration !== prevGenerationRef.current;
    prevHiddenRef.current = hidden;
    prevGenerationRef.current = filterGeneration;
    if (hidden || (!becameVisible && !generationChanged)) return;
    animate(
      scope.current,
      { opacity: [0, 1], y: [14, 0], scale: [0.97, 1] },
      { duration: CARD_ENTER_DURATION_S, ease: EASE_OUT, delay: enterDelay / 1000 }
    );
  }, [hidden, filterGeneration, enterDelay, animate, scope]);

  return (
    <>
      <div
        ref={cardLongPress.ref}
        className={`card recipe-card press-anim press-${cardLongPress.pressState}${sealedPulse ? " card-sealed" : ""}`}
        data-recipe-id={recipe.id}
        // display: none (pas un retrait du DOM) quand la carte ne correspond
        // plus au filtre actif — voir RecipesView.jsx : elle reste montée,
        // son <img> déjà chargée n'est jamais redémontée/redécodée. Cette
        // carte elle-même n'anime jamais sa POSITION (aucun `layout` Framer,
        // voir l'effet ci-dessus pour l'historique) : elle saute
        // instantanément à sa nouvelle place dans la grille, mais son
        // CONTENU (voir `.card-fade-wrap` plus bas) rejoue un fondu/zoom
        // d'entrée à ce moment précis — assez pour signaler visuellement le
        // changement sans jamais risquer de rejouer les bugs de
        // repositionnement animé rencontrés précédemment.
        style={hidden ? { display: "none" } : undefined}
        onClick={handleClick}
        {...cardLongPress.handlers}
        // Dès le contact du doigt : la photo pleine taille de la fiche
        // commence à se préparer (voir warmFullPhoto) avant même le clic.
        onPointerDown={() => warmFullPhoto(recipe.imageUrl)}
      >
        {/* Enveloppe dédiée au fondu/zoom d'entrée (voir useAnimate plus
            haut), jamais la carte elle-même — un simple <div>, sans
            incidence sur la mise en page (aucun style propre : .illus-wrap/
            .card-body s'empilaient déjà normalement l'un sous l'autre). */}
        <div ref={scope} className="card-fade-wrap">
          <motion.div
            className="illus-wrap"
            // layoutId Framer Motion (remplace l'ancien view-transition-name
            // de l'API navigateur — voir AppShell.jsx pour l'historique) :
            // présent tant que cette recette n'est PAS la fiche actuellement
            // ouverte, absent dès qu'elle l'est — jamais deux éléments montés
            // avec le MÊME layoutId à la fois, la fiche (RecipeDetail.jsx) le
            // récupère alors pile à cet instant, ce qui déclenche le
            // morphing Framer entre les deux (l'effet "aspiré" du clic).
            //
            // ESSAYÉ PUIS ABANDONNÉ : n'armer ce layoutId que ponctuellement,
            // juste avant l'ouverture (via flushSync dans `handleClick`),
            // plutôt qu'en continu — pour éviter que Framer ne suive cette
            // photo pendant un simple changement de filtre qui réorganise la
            // grille sans ouvrir aucune fiche (voir plus bas, `suppressMorph`,
            // qui règle maintenant ce cas précis autrement). Mesuré (traceur
            // de taille du hero pendant l'ouverture) que Framer ne réalise
            // ALORS PLUS AUCUN morphing du tout — la fiche apparaît déjà à sa
            // taille quasi finale dès la première frame, sans jamais grandir
            // depuis la petite photo de la carte (l'effet "aspiré" disparu,
            // signalé par l'utilisateur) — quel que soit le délai ajouté
            // avant d'ouvrir (testé jusqu'à 50ms) : Framer ne semble tout
            // simplement pas traiter un layoutId qui vient tout juste d'être
            // assigné à un composant déjà monté comme une source valide pour
            // un morphing. Une présence CONTINUE (comme ici) reste donc
            // nécessaire au bon fonctionnement du morphing lui-même.
            //
            // Absent aussi pendant `suppressMorph` (voir son commentaire,
            // RecipesView.jsx) — la fenêtre courte d'un changement de filtre
            // réel, où cette carte peut changer de position dans la grille
            // sans qu'aucune fiche ne s'ouvre — et avec "Réduire les
            // animations" système (prefers-reduced-motion).
            layoutId={!isOpenRecipe && !suppressMorph && !prefersReducedMotion ? `recipe-photo-${recipe.id}` : undefined}
            transition={closing ? SPRING_SHEET : NO_MORPH}
          >
            <DishArt recipe={recipe} size="thumb" />
            {/* Vibration de l'iPhone : une zone sur la photo (sous le cœur,
                qui a la sienne) et une sur le texte, pas une seule sur toute
                la carte, qui recouvrirait le cœur. */}
            <HapticTap />
            <button
              type="button"
              className={`fav-btn ${recipe.favorite ? "active" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(recipe.id);
                triggerHaptic(15);
              }}
              aria-label={t(recipe.favorite ? "recipes.removeFavorite" : "recipes.addFavorite")}
              aria-pressed={recipe.favorite}
            >
              <Heart size={16} fill={recipe.favorite ? "currentColor" : "none"} />
              <HapticTap />
            </button>
          </motion.div>
          <div className="card-body">
            <div className="card-top-row">
              <span className={`chip ${categoryClass(recipe)}`}>{(dict.labels as Record<string, string>)[categoryLabel(recipe)] || categoryLabel(recipe)}</span>
              {showNutriscore && (
                <span className="nutri-badge" style={{ background: NUTRI_COLORS[nutri] }}>{nutri}</span>
              )}
            </div>
            <h3><button type="button" className="card-open">{translateRecipeText(recipe.title, language)}</button></h3>
            <div className="card-meta">
              <span><Clock size={13} /> {recipe.time} min</span>
              {/* Personnes : l'icône 👥 et le nombre, comme toujours ; à l'unité :
                  « 20 cookies » en toutes lettres (icône de couverts neutre),
                  tronqué si l'unité est longue. */}
              {unitServings
                ? <span className="card-servings-unit"><Utensils size={13} /> <span>{unitServings}</span></span>
                : <span><Users size={13} /> {recipe.servings}</span>}
            </div>
            <HapticTap />
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showOptions && (
          <RecipeOptionsModal
            recipe={recipe}
            onClose={() => { setShowOptions(false); cardLongPress.resetPressState(); }}
            onUpdateRecipe={onUpdateRecipe}
            onEdit={onEdit}
            onRequestDelete={onRequestDelete}
            householdId={householdId}
            showToast={showToast}
          />
        )}
      </AnimatePresence>
    </>
  );
}

// Chaque frappe dans la barre de recherche ou changement de filtre
// re-render RecipesView, donc potentiellement toutes ses cartes — memo()
// évite qu'une carte dont les props n'ont pas changé ne se re-rende pour
// autant (cf. audit, point 6).
export default memo(RecipeCard);
