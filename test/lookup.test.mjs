import test from "node:test";
import assert from "node:assert/strict";
import { foods } from "../data/foods.js";
import { displayName, lookUp, readProduct, sizeFor, suggestFood } from "../src/lookup.js";

const byName = (name) => foods.find((f) => f.name === name);
const product = (name, categories = [], size = null, unit = null) => ({ name, categories, size, unit });

// A real answer from Open Food Facts for the tuna in our sources.
const tuna = { status: 1, product: { product_name: "FLAKED LIGHT TUNA LOW SODIUM SKIPJACK in WATER", product_quantity: 170, product_quantity_unit: "g", categories_tags: ["en:seafood", "en:fishes-and-their-products", "en:canned-foods", "en:tunas", "en:canned-tunas"] } };

test("a found product gives a name, a size and a suggested food", async () => {
  let asked;
  const found = await lookUp("0061362434759", async (url) => { asked = url; return { ok: true, json: async () => tuna }; });
  assert.match(asked, /openfoodfacts\.org\/api\/v2\/product\/0061362434759\.json/);
  assert.equal(found.size, 170);
  assert.equal(suggestFood(found, foods).name, "Canned light tuna");
  assert.equal(sizeFor(found, byName("Canned light tuna")), 170);
});

test("not found, offline and unnamed products all give null, so the volunteer just chooses", async () => {
  assert.equal(await lookUp("1", async () => ({ ok: false })), null);
  assert.equal(await lookUp("1", async () => { throw new TypeError("offline"); }), null);
  assert.equal(await lookUp("1", async () => ({ ok: true, json: async () => ({ status: 0 }) })), null);
  assert.equal(readProduct({ product: { product_name: "  " } }), null);
});

test("every clue points to a food in our list, and specific foods win", () => {
  const cases = {
    "Peanut butter": product("Smooth Peanut Butter", ["peanut-butters", "peanuts"]),
    "Pasta sauce": product("Traditional Pasta Sauce", ["pasta-sauces", "tomato-sauces"], 650, "mL"),
    "Spaghetti": product("Spaghetti", ["pastas", "spaghetti"], 900, "g"),
    "Whole wheat spaghetti": product("Whole Wheat Spaghetti", ["pastas"]),
    "Tomato soup": product("Condensed Tomato Soup", ["canned-soups", "tomato-soups"], 284, "mL"),
    "Canned chickpeas": product("Chick Peas", ["chickpeas"], 540, "mL"),
    "Dried chickpeas": product("Chickpeas", ["dried-chickpeas"], 900, "g"),
    "Canned corn": product("Peaches & Cream Corn", ["canned-sweet-corn"], 341, "mL"),
    "Soy beverage, enriched": product("Original Soy Beverage", ["plant-based-milk-alternatives"]),
    "Milk, 2%": product("2% Partly Skimmed Milk", ["milks"]),
  };
  for (const [name, p] of Object.entries(cases)) assert.equal(suggestFood(p, foods)?.name, name);
});

test("doesn't suggest a food when the product isn't one of ours", () => {
  for (const p of [product("Peanut Chocolate Bar"), product("Cream of Mushroom Soup"), product("Almond Milk"), product("Kraft Dinner Macaroni and Cheese"), product("Tortilla Chips", ["corn-chips"]), product("Shampoo")])
    assert.equal(suggestFood(p, foods), null, p.name);
  // Broad groups must not count as clues.
  const cereal = readProduct({ product: { product_name: "Mystery", categories_tags: ["en:cereals-and-potatoes"] } });
  assert.deepEqual(cereal.categories, []);
});

test("sizes are converted only when that is safe", () => {
  const sauce = byName("Pasta sauce");
  assert.equal(sizeFor(product("x", [], 687, "g"), sauce), 650); // 687 g of sauce is 650 mL
  assert.equal(sizeFor(product("x", [], 500, "mL"), byName("Peanut butter")), null);
  assert.equal(sizeFor(product("x", [], 700, "g"), byName("Eggs, dozen large")), null);
  assert.equal(sizeFor(product("x"), sauce), null);
});

test("French listings show an English name", () => {
  const corn = byName("Canned corn");
  // A real listing: the French name is saved in the English field.
  const real = readProduct({ product: { product_name: "Mais a grains entier", product_name_en: "Mais a grains entier", product_quantity: 341, product_quantity_unit: "ml", categories_tags: ["en:canned-foods", "en:corn", "en:canned-corn"] } });
  assert.equal(suggestFood(real, foods), corn);
  assert.equal(displayName(real, corn), "Canned corn (listed in French)");
  // French only, with no categories or size.
  const bare = readProduct({ product: { product_name: "Maïs à grains entiers" } });
  assert.equal(displayName(bare, suggestFood(bare, foods)), "Canned corn (listed in French)");
  // Both names: English wins.
  assert.equal(readProduct({ product: { product_name: "Maïs", product_name_en: "Whole Kernel Corn" } }).name, "Whole Kernel Corn");
  // English names are left alone, and an unknown French product keeps its own name.
  assert.equal(displayName(product("Spaghetti"), byName("Spaghetti")), "Spaghetti");
  assert.equal(displayName(product("Maïs soufflé"), suggestFood(product("Maïs soufflé"), foods)), "Maïs soufflé");
});

test("canned lentils are not mistaken for dried ones", () => {
  assert.equal(suggestFood(product("Canned Lentils", ["canned-lentils"]), foods), null);
  assert.equal(suggestFood(product("Red Lentils"), foods).name, "Dried lentils");
});
