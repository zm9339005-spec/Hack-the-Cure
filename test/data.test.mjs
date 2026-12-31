import test from "node:test";
import assert from "node:assert/strict";
import { foods } from "../data/foods.js";
import { targets } from "../data/targets.js";

test("every food has every nutrient, a weight and a source", () => {
  assert.ok(foods.length >= 50);
  assert.equal(new Set(foods.map((f) => f.id)).size, foods.length);
  for (const f of foods) {
    for (const n of ["kcal", "protein", "fibre", "calcium", "iron", "vitaminC", "sodium"]) assert.equal(typeof f.per100g[n], "number", `${f.name} ${n}`);
    assert.ok(f.grams > 0 && f.sizeNote && f.sizeSource.startsWith("https://") && f.nutrientSource.startsWith("https://"));
  }
});

test("label sizes convert to edible grams", () => {
  const food = (name) => foods.find((f) => f.name === name);
  for (const f of foods) assert.equal(Math.round(f.labelSize * f.gramsPerUnit), f.grams, f.name);
  const shown = (name) => `${food(name).labelSize} ${food(name).unit}`;
  assert.equal(shown("Pasta sauce"), "650 mL");
  assert.equal(shown("Canned light tuna"), "170 g");
  assert.equal(shown("Carrots"), "1360 g");
  assert.equal(shown("Eggs, dozen large"), "12 eggs");
  assert.equal(food("Pasta sauce").grams, 687);
  assert.equal(food("Canned light tuna").grams, 120); // drained
});

// Copied by hand from the published tables, so a page layout change cannot slip through.
test("targets match values read from the published tables", () => {
  const row = (label) => targets.find((t) => t.label === label);
  assert.deepEqual(row("1 to 3"), { label: "1 to 3", kcal: 1350, protein: 13, fibre: 19, calcium: 700, iron: 7, vitaminC: 15, sodiumLimit: 1200, sodiumLower: 800 });
  assert.deepEqual(row("19 to 30"), { label: "19 to 30", kcal: 2700, protein: 56, fibre: 38, calcium: 1000, iron: 18, vitaminC: 90, sodiumLimit: 2300, sodiumLower: 1500 });
  assert.deepEqual(row("71 or older"), { label: "71 or older", kcal: 2200, protein: 56, fibre: 30, calcium: 1200, iron: 8, vitaminC: 90, sodiumLimit: 2300, sodiumLower: 1500 });
});
