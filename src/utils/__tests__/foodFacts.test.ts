import { expect, it } from "vitest";
import { foodGrams, foodItems, lookupFood, nutriGrade, sumFoods } from "../foodFacts";

const grade = (...rows: [number, string, string][]) => {
  const items = foodItems(rows.map(([qty, unit, name]) => ({ qty, unit, name })));
  return nutriGrade(sumFoods(items, items.map((i) => lookupFood(i.name))));
};

it("ne confond pas deux aliments dont le nom se ressemble", () => {
  expect(lookupFood("chocolat au lait")).not.toBe(lookupFood("lait"));
  expect(lookupFood("Pommes de terre")!.energy).toBe(77);
  expect(lookupFood("d’eau tiède")!.energy).toBe(1);
  expect(lookupFood("beurre demi-sel (coupé en petits dés)")!.fat).toBe(82);
  expect(lookupFood("blancs d’œufs")!.energy).toBe(52);
  expect(lookupFood("licorne")).toBeNull();
  expect(lookupFood("lait entier")!.energy).toBe(65);
  expect(lookupFood("patate douce")!.energy).toBe(86);
  expect(lookupFood("bouillon de volaille")!.energy).toBe(5);
  expect(lookupFood("cube de bouillon")!.energy).toBe(200);
  expect(lookupFood("chocolat noir 70%")!.fat).toBe(42);
});

it("comprend une mesure écrite dans le nom", () => {
  expect(foodGrams({ qty: 1, unit: "", name: "cc de sel" })).toBe(5);
  expect(foodGrams({ qty: 2, unit: "", name: "càs de crème" })).toBe(30);
  expect(foodGrams({ qty: 1, unit: "", name: "pincée de sel" })).toBe(1);
  expect(foodGrams({ qty: 1, unit: "", name: "filet d'huile d'olive" })).toBe(10);
  expect(foodGrams({ qty: 1, unit: "", name: "noix de beurre" })).toBe(10);
  expect(foodGrams({ qty: 2, unit: "tasse", name: "sucre" })).toBe(400);
});

it("note du plus sain au plus riche", () => {
  expect(grade([500, "g", "courgettes"], [200, "g", "tomates"])).toBe("A");
  expect(grade([300, "g", "Skyr"], [210, "g", "Farine"], [6, "", "Oeufs"], [1, "", "Sachet de levure"])).toBe("B");
  expect(grade([200, "g", "chocolat"], [150, "g", "beurre"], [200, "g", "sucre"], [3, "", "œufs"])).toBe("E");
});

it("la viande compte (samoussas notés A avant)", () => {
  expect(grade([10, "", "feuilles de brick"], [380, "g", "viande hachée"], [2, "", "carottes"], [7, "c. à café", "sauce soja sucrée"])).toBe("C");
});
