import { useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { ingredientKey } from "../../utils/helpers";
import { triggerHaptic } from "../../utils/haptics";
import { translateRecipeText } from "../../utils/recipeTranslation";
import { useTranslation } from "../../contexts/LanguageContext";
import { collectPantryOptions, missingIngredients, normalizeIngredientLabel, FRIDGE_CATEGORIES } from "./pantryUtils";
import type { PantryOption } from "./pantryUtils";
import DishArt from "../art/DishArt";
import SwipeFlourish from "../shopping/SwipeFlourish";
import CategoryIcon from "../common/CategoryIcon";
import type { Recipe } from "../../hooks/useRecipes";
import { compareFr } from "../../utils/intlCache";
import HapticTap from "../common/HapticTap";

// Icône des "basiques" (sel/poivre/huile...) — pas une vraie catégorie
// FRIDGE_CATEGORIES, mais la même famille que "epices" (voir pantryUtils.js).
const BASICS_VECTOR_ICON = FRIDGE_CATEGORIES.find((c) => c.key === "epices")?.vectorIcon;

// Au-delà de ce nombre d'ingrédients manquants, une recette est reléguée
// hors de la liste par défaut (voir le bouton "Afficher aussi..." plus
// bas pour la faire quand même apparaître) — sinon "Réalisable avec ton
// frigo" redevenait le même nuage illisible que celui qu'on corrige ici,
// juste déplacé un peu plus bas dans l'écran.
const MAX_MISSING_SHOWN = 4;
// Seuil "presque prêt" : le détail des ingrédients manquants n'est
// affiché en clair que jusqu'à ce nombre — au-delà, juste le compte,
// pour ne pas allonger la carte inutilement.
const DETAIL_MISSING_THRESHOLD = 2;

interface FridgeViewProps {
  recipes: Recipe[];
  pantry: string[];
  setPantry: Dispatch<SetStateAction<string[]>>;
  basics: string[];
  search: string;
  onMoveBasicToVariable: (name: string) => void;
  onRemoveBasic: (name: string) => void;
  onResetPantry: () => void;
  onOpen: (recipe: Recipe) => void;
}

export default function FridgeView({ recipes, pantry, setPantry, basics, search, onMoveBasicToVariable, onRemoveBasic, onResetPantry, onOpen }: FridgeViewProps) {
  const { t, dict, language } = useTranslation();
  const q = search.trim().toLowerCase();
  const [openCategories, setOpenCategories] = useState<Set<string>>(() => new Set());
  const [showAllRecipes, setShowAllRecipes] = useState(false);
  const [showBasics, setShowBasics] = useState(true);

  const basicKeys = useMemo(() => basics.map((b) => ingredientKey(normalizeIngredientLabel(b))), [basics]);
  // Le calcul le plus coûteux de cette vue : collectPantryOptions parcourt
  // TOUS les ingrédients de TOUTES les recettes. Ne recalculé que quand
  // recettes/frigo/basiques changent réellement — jamais à chaque frappe
  // dans la recherche (voir filteredOptions juste en dessous, qui lui se
  // contente de filtrer cette liste déjà construite).
  const options = useMemo(() => {
    const baseOptions = collectPantryOptions(recipes).filter((opt) => !basicKeys.includes(opt.key));
    const extraFromPantry: PantryOption[] = pantry
      .filter((key) => !baseOptions.some((o) => o.key === key) && !basicKeys.includes(key))
      .map((key) => ({ key, label: key.charAt(0).toUpperCase() + key.slice(1), category: "epicerie" }));
    return [...baseOptions, ...extraFromPantry];
  }, [recipes, pantry, basicKeys]);
  const filteredOptions = q ? options.filter((opt) => opt.label.toLowerCase().includes(q)) : options;

  const pantrySet = useMemo(() => new Set(pantry), [pantry]);
  const ownedSet = useMemo(() => new Set([...pantry, ...basicKeys]), [pantry, basicKeys]);
  const totalOwned = pantry.length + basics.length;

  const toggle = (key: string) => {
    triggerHaptic(12);
    setPantry((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };
  const toggleCategory = (key: string) => {
    triggerHaptic(10);
    setOpenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const showQuickAdd = q.length > 0 && filteredOptions.length === 0;
  const handleQuickAdd = () => {
    const label = normalizeIngredientLabel(search);
    const key = ingredientKey(label);
    if (!key) return;
    triggerHaptic(15);
    setPantry((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const grouped = FRIDGE_CATEGORIES.reduce<Record<string, PantryOption[]>>((acc, cat) => { acc[cat.key] = []; return acc; }, {});
  filteredOptions.forEach((opt) => { (grouped[opt.category] || grouped.epicerie).push(opt); });

  const sortedBasics = useMemo(() => [...basics].sort((a, b) => compareFr(a, b)), [basics]);
  const filteredBasics = q ? sortedBasics.filter((name) => name.toLowerCase().includes(q)) : sortedBasics;

  // Deuxième calcul coûteux de la vue : missingIngredients tourne une fois
  // par recette. Recalculé seulement quand recettes/possédés changent —
  // jamais à chaque frappe ni à chaque bascule de "Afficher aussi..." (voir
  // visibleRanked, qui lui ne fait QUE filtrer ce classement déjà calculé).
  const ranked = useMemo(() => {
    return recipes
      .map((r) => ({ recipe: r, missing: missingIngredients(r, ownedSet) }))
      .sort((a, b) => a.missing.length - b.missing.length || compareFr(a.recipe.title, b.recipe.title));
  }, [recipes, ownedSet]);
  const visibleRanked = showAllRecipes ? ranked : ranked.filter(({ missing }) => missing.length <= MAX_MISSING_SHOWN);
  const hiddenCount = ranked.length - visibleRanked.length;

  return (
    <div className="view">
      <div className="fridge-counter">
        {t("fridge.counter", { count: totalOwned, plural: totalOwned > 1 ? "s" : "" })}
      </div>

      <button
        type="button"
        className="basics-title basics-title-toggle"
        onClick={() => { triggerHaptic(10); setShowBasics((v) => !v); }}
      >
        <span>
          <CategoryIcon emoji="🧂" icon={BASICS_VECTOR_ICON} /> {t("fridge.basicsTitle")}{" "}
          <span className="hint-inline">{t("fridge.basicsHint")}</span>
        </span>
        <ChevronDown size={16} className={`fridge-category-chevron ${showBasics ? "open" : ""}`} />
        <HapticTap />
      </button>
      {showBasics && (
        <div className="basics-grid">
          {filteredBasics.map((name) => (
            <div className="basic-chip" key={name}>
              <span>{translateRecipeText(name, language)}</span>
              <button
                type="button"
                className="basic-action"
                onClick={() => onMoveBasicToVariable(name)}
                aria-label={t("fridge.toggleBasicAria", { name: translateRecipeText(name, language) })}
                title={t("fridge.toggleBasicTitle")}
              >
                ⇄
              </button>
              <button
                type="button"
                className="basic-action basic-action-remove"
                onClick={() => onRemoveBasic(name)}
                aria-label={t("fridge.removeBasicAria", { name: translateRecipeText(name, language) })}
                title={t("fridge.removeBasicTitle")}
              >
                ✕
              </button>
            </div>
          ))}
          {filteredBasics.length === 0 && (
            <p className="hint" style={{ margin: 0 }}>
              {q ? t("fridge.noBasicsMatch") : t("fridge.noBasicsYet")}
            </p>
          )}
        </div>
      )}

      <p className="hint">{t("fridge.checkHint")}</p>

      {showQuickAdd && (
        <button type="button" className="fridge-quick-add" onClick={handleQuickAdd}>
          <Plus size={14} /> {t("fridge.quickAdd", { term: search.trim() })}
          <HapticTap />
        </button>
      )}

      {filteredOptions.length === 0 && !showQuickAdd ? (
        <p className="hint">{q ? t("fridge.noIngredientMatch") : t("fridge.addRecipesHint")}</p>
      ) : (
        <div className="fridge-categories">
          {FRIDGE_CATEGORIES.map((cat) => {
            const items = grouped[cat.key];
            if (!items.length) return null;
            const isOpen = q ? true : openCategories.has(cat.key);
            const ownedInCategory = items.filter((opt) => pantrySet.has(opt.key)).length;
            return (
              <div className="fridge-category" key={cat.key}>
                <button type="button" className="fridge-category-header" onClick={() => toggleCategory(cat.key)}>
                  <CategoryIcon className="fridge-category-icon" emoji={cat.icon} icon={cat.vectorIcon} />
                  <span className="fridge-category-label">{(dict.labels as Record<string, string>)[cat.label] || cat.label}</span>
                  <span className="fridge-category-count">{ownedInCategory}/{items.length}</span>
                  <ChevronDown size={16} className={`fridge-category-chevron ${isOpen ? "open" : ""}`} />
                  <HapticTap />
                </button>
                {isOpen && (
                  <div className="pantry-grid">
                    {items.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        className={`pantry-chip ${pantrySet.has(opt.key) ? "active" : ""}`}
                        onClick={() => toggle(opt.key)}
                      >
                        {pantrySet.has(opt.key) && <Check size={12} />} {translateRecipeText(opt.label, language)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <SwipeFlourish onSwipeLeft={onResetPantry} onSwipeRight={() => {}} />
      <h4>{t("fridge.feasibleTitle")}</h4>
      {visibleRanked.length === 0 ? (
        <p className="hint">{t("fridge.noFeasible")}</p>
      ) : (
        <div className="fridge-results">
          {visibleRanked.map(({ recipe, missing }, i) => {
            const tier = missing.length === 0 ? "ready" : missing.length <= DETAIL_MISSING_THRESHOLD ? "almost" : "far";
            return (
              <div
                className={`card fridge-row card-enter fridge-row-${tier}`}
                style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                key={recipe.id}
                onClick={() => onOpen(recipe)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(recipe); } }}
                role="button"
                tabIndex={0}
              >
                <div className="fridge-thumb"><DishArt recipe={recipe} size="thumb" /></div>
                <div className="fridge-row-body">
                  <h5>{translateRecipeText(recipe.title, language)}</h5>
                  {tier === "ready" ? (
                    <span className="fridge-badge fridge-badge-ready"><Check size={12} /> {t("fridge.ready")}</span>
                  ) : tier === "almost" ? (
                    <span className="fridge-missing">{t("fridge.missingPrefix")}{missing.map((m) => translateRecipeText(m.name, language)).join(", ")}</span>
                  ) : (
                    <span className="fridge-missing fridge-missing-far">{t("fridge.missingCount", { count: missing.length })}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!showAllRecipes && hiddenCount > 0 && (
        <button type="button" className="link-btn fridge-show-more" onClick={() => setShowAllRecipes(true)}>
          {t("fridge.showMore", { count: hiddenCount })}
        </button>
      )}
    </div>
  );
}
