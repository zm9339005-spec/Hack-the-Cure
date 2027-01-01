import test from "node:test";
import assert from "node:assert/strict";
import { foods } from "../data/foods.js";
import { targets } from "../data/targets.js";
import { askDonorsFor, buildHamper, dailyNeeds, fairShare } from "../src/hamper.js";

const fullShelf = Object.fromEntries(foods.map((f) => [f.id, 12]));
const family = { "31 to 50": 2, "4 to 8": 1, "9 to 13": 1 };
const base = { foods, targets, stock: fullShelf, people: family, days: 3, familiesWaiting: 3 };

test("daily needs add up across the family", () => {
  const needs = dailyNeeds(family, targets, false);
  assert.equal(needs.kcal, 2600 * 2 + 1750 + 2250);
  assert.equal(needs.sodium, 2300 * 2 + 1500 + 1800);
  assert.equal(dailyNeeds(family, targets, true).sodium, 1500 * 2 + 1000 + 1200);
});

test("fair share leaves stock for families still waiting", () => {
  assert.equal(fairShare(12, 3, 100), 3);
  assert.equal(fairShare(1, 3, 100), 0); // the last one stays
  assert.equal(fairShare(1, 0, 100), 1); // unless nobody else is waiting
  assert.equal(fairShare(0, 0, 100), 0);
});

test("a full shelf covers the family for the days asked", () => {
  const h = buildHamper(base);
  assert.ok(h.daysCovered >= 2.98, `covers ${h.daysCovered}`);
  assert.deepEqual(h.short, []);
  assert.equal(h.sodium.over, false);
  assert.deepEqual(new Set(["vegfruit", "grain", "protein"].filter((g) => h.items.some((i) => i.food.group === g))).size, 3);
});

test("a full shelf gives variety: several foods from each group", () => {
  const count = (g) => buildHamper(base).items.filter((i) => i.food.group === g).length;
  assert.ok(count("vegfruit") >= 3 && count("grain") >= 2 && count("protein") >= 3);
});

test("packs whole packages and never more than the fair share", () => {
  for (const { food, count } of buildHamper(base).items) {
    assert.ok(Number.isInteger(count));
    assert.ok(count <= fairShare(12, 3, 12), food.name);
  }
});

test("foods and food types they won't eat are never packed", () => {
  const h = buildHamper({ ...base, avoidTags: ["dairy", "wheat"], avoidFoods: [3392] });
  assert.ok(h.items.length > 0);
  assert.ok(h.items.every((i) => i.food.id !== 3392 && !i.food.tags.includes("dairy") && !i.food.tags.includes("wheat")));
});

test("lower sodium stays under the lower limit", () => {
  const h = buildHamper({ ...base, lowerSodium: true });
  assert.ok(h.sodium.perDay <= h.sodium.limit * 1.005);
});

test("a thin shelf still gives a hamper and says what is short", () => {
  const h = buildHamper({ ...base, stock: { 4471: 4, 1121: 8 } }); // rice and tomato soup
  assert.ok(h.items.length > 0);
  assert.ok(h.short.some((n) => n.id === "calcium") && h.short.some((n) => n.id === "vitaminC"));
});

test("an empty shelf or empty family gives a message, not a crash", () => {
  assert.ok(buildHamper({ ...base, stock: {} }).problem);
  assert.ok(buildHamper({ ...base, people: {} }).problem);
});

// ---------- ask donors ----------

const only = (...ids) => foods.filter((f) => ids.includes(f.id));
const idOf = (name) => foods.find((f) => f.name === name).id;
const [rice, oranges, oil] = ["White rice", "Oranges", "Canola oil"].map(idOf);
const thin = { ...base, people: { "31 to 50": 1 }, foods: only(rice, oranges, oil), stock: { [rice]: 8 } };

test("asks for the food that fixes a shortage, with enough for the families waiting", () => {
  const before = buildHamper(thin);
  const ask = askDonorsFor(thin, before);
  assert.ok(before.short.some((n) => n.id === "vitaminC"));
  assert.equal(ask.food.id, oranges);
  assert.equal(ask.packages, 4); // 3 families waiting, plus this one
  assert.ok(ask.fixes.some((n) => n.id === "vitaminC"));
  assert.ok(ask.stillShort.some((n) => n.id === "calcium"));
});

test("no other food would leave fewer shortages, or tie with a lower penalty", () => {
  const options = { ...base, stock: { [rice]: 8, [idOf("Tomato soup")]: 8 } };
  const ask = askDonorsFor(options, buildHamper(options));
  const withExtra = (id) => buildHamper({ ...options, stock: { ...options.stock, [id]: (options.stock[id] || 0) + 4 } });
  const chosen = withExtra(ask.food.id);
  assert.deepEqual(ask.stillShort, chosen.short);
  for (const f of foods) {
    const other = withExtra(f.id);
    assert.ok(other.short.length > chosen.short.length || (other.short.length === chosen.short.length && other.penalty >= chosen.penalty), f.name);
  }
});

test("never asks for a food this family won't eat", () => {
  const byFood = { ...thin, avoidFoods: [oranges] };
  assert.notEqual(askDonorsFor(byFood, buildHamper(byFood))?.food.id, oranges);
  const options = { ...base, stock: { [rice]: 8 }, avoidTags: ["dairy", "wheat"] };
  const ask = askDonorsFor(options, buildHamper(options));
  assert.ok(ask && !ask.food.tags.includes("dairy") && !ask.food.tags.includes("wheat"));
});

test("says nothing helps when no single food fixes a shortage", () => {
  const options = { ...thin, foods: only(rice) };
  assert.equal(askDonorsFor(options, buildHamper(options)), null);
});

test("asking donors does not change the stock", () => {
  askDonorsFor(thin, buildHamper(thin));
  assert.deepEqual(thin.stock, { [rice]: 8 });
});
