// The hamper builder. It turns the shelf and the family into a linear program,
// lets the solver choose whole packages, then explains the result.
import solver from "../vendor/lp-solver.mjs";

export const NUTRIENTS = {
  kcal: { label: "Calories", unit: "kcal" },
  protein: { label: "Protein", unit: "g" },
  fibre: { label: "Fibre", unit: "g" },
  calcium: { label: "Calcium", unit: "mg" },
  iron: { label: "Iron", unit: "mg" },
  vitaminC: { label: "Vitamin C", unit: "mg" },
};
// Packages we would like from each food group, so a hamper is meals and not just nutrients.
const GROUP_GOALS = { vegfruit: 3, grain: 2, protein: 3 };

// How much the solver minds each problem. These are our choices, not nutrition data.
const WEIGHTS = { kcal: 5, nutrient: 1, sodium: 2, missingGroup: 0.2, repeat: 0.15, extraFood: 0.3, eachPackage: 0.002 };

const inPackage = (food, nutrient) => (food.per100g[nutrient] * food.grams) / 100;

// Adds up daily targets for everyone. people = { "19 to 30": 2, ... }
export function dailyNeeds(people, targets, lowerSodium) {
  const needs = { kcal: 0, protein: 0, fibre: 0, calcium: 0, iron: 0, vitaminC: 0, sodium: 0 };
  for (const t of targets) {
    const count = people[t.label] || 0;
    for (const n of Object.keys(NUTRIENTS)) needs[n] += count * t[n];
    needs.sodium += count * (lowerSodium ? t.sodiumLower : t.sodiumLimit);
  }
  return needs;
}

// The most packages of one food this family can have.
// Stock is split between families, and one package always stays when there are others waiting.
export function fairShare(stock, familiesWaiting, personDays) {
  const share = Math.max(1, Math.floor(stock / (familiesWaiting + 1)));
  const leave = familiesWaiting > 0 ? 1 : 0;
  const variety = Math.ceil(personDays / 4); // avoids ten cans of the same thing
  return Math.max(0, Math.min(share, stock - leave, variety));
}

export function buildHamper({ foods, stock, people, targets, days, lowerSodium = false, avoidTags = [], avoidFoods = [], familiesWaiting = 0 }) {
  const personCount = Object.values(people).reduce((a, b) => a + b, 0);
  if (!personCount || !(days > 0)) return { items: [], problem: "Add at least one person and one day." };

  const perDay = dailyNeeds(people, targets, lowerSodium);
  const choices = foods
    .filter((f) => !avoidFoods.includes(f.id) && !f.tags.some((t) => avoidTags.includes(t)))
    .map((food) => ({ food, max: fairShare(stock[food.id] || 0, familiesWaiting, personCount * days) }))
    .filter((c) => c.max > 0);
  if (!choices.length) return { items: [], problem: "Nothing on the shelf suits this family." };

  const model = { optimize: "penalty", opType: "min", constraints: {}, variables: {}, ints: {}, options: { timeout: 2000, tolerance: 0.01 } };

  // One whole-number variable per food: how many packages to pack.
  for (const { food, max } of choices) {
    const v = { penalty: WEIGHTS.eachPackage, [`max_${food.id}`]: 1, [`group_${food.group}`]: 1 };
    // Nutrients are counted as a share of what the family needs, so 1 = fully covered.
    for (const n of Object.keys(NUTRIENTS)) v[n] = inPackage(food, n) / (perDay[n] * days);
    v.tooMuch = v.kcal;
    // Sodium is judged per calorie: a big bag of rice lasts longer, so it is allowed more.
    v.sodium = inPackage(food, "sodium") / (perDay.sodium * days) - v.kcal;
    model.variables[`food_${food.id}`] = v;
    model.ints[`food_${food.id}`] = 1;
    model.constraints[`max_${food.id}`] = { max };
    // A second package of the same food is allowed but costs points, which favours variety.
    v[`once_${food.id}`] = 1;
    model.constraints[`once_${food.id}`] = { max: 1 };
    model.variables[`repeat_${food.id}`] = { [`once_${food.id}`]: -1, penalty: WEIGHTS.repeat };
  }

  // Each goal may be missed, but missing it costs penalty points. So there is always an answer.
  for (const n of Object.keys(NUTRIENTS)) {
    model.constraints[n] = { min: 1 };
    model.variables[`short_${n}`] = { [n]: 1, penalty: n === "kcal" ? WEIGHTS.kcal : WEIGHTS.nutrient };
  }
  for (const [g, goal] of Object.entries(GROUP_GOALS)) {
    model.constraints[`group_${g}`] = { min: goal };
    model.variables[`missing_${g}`] = { [`group_${g}`]: 1, penalty: WEIGHTS.missingGroup };
  }
  model.constraints.sodium = { max: 0 };
  model.variables.sodiumOver = { sodium: -1, penalty: WEIGHTS.sodium };
  model.constraints.tooMuch = { max: 1 };
  model.variables.extraFood = { tooMuch: -1, penalty: WEIGHTS.extraFood };

  const answer = solver.Solve(model);
  if (!answer.feasible) return { items: [], problem: "The solver could not find a hamper." };
  const items = choices
    .map(({ food }) => ({ food, count: Math.round(answer[`food_${food.id}`] || 0) }))
    .filter((i) => i.count > 0);
  return { ...describe(items, perDay, days), items, penalty: answer.result };
}

// Works out the results from the packed items themselves, not from the solver's own totals.
export function describe(items, perDay, days) {
  const total = (n) => items.reduce((sum, { food, count }) => sum + count * inPackage(food, n), 0);
  const nutrients = Object.keys(NUTRIENTS).map((id) => {
    const amount = total(id);
    return { id, ...NUTRIENTS[id], amount, need: perDay[id] * days, daysCovered: amount / perDay[id], short: amount < perDay[id] * days * 0.995 };
  });
  const daysCovered = nutrients[0].daysCovered; // calories decide how long the food lasts
  const sodiumPerDay = daysCovered > 0 ? total("sodium") / daysCovered : 0;
  return { daysCovered, nutrients, short: nutrients.filter((n) => n.short), sodium: { perDay: sodiumPerDay, limit: perDay.sodium, over: sodiumPerDay > perDay.sodium * 1.005 } };
}

// Finds the one food worth asking donors for, by trying each food in turn.
// options are the same ones buildHamper takes, and before is the hamper packed from today's shelf.
// Returns null when no single food would fix a shortage.
export function askDonorsFor(options, before) {
  const { foods, stock, avoidTags = [], avoidFoods = [], familiesWaiting = 0 } = options;
  const packages = familiesWaiting + 1; // one for this family and one for each family waiting
  let best = null;
  for (const food of foods) {
    if (avoidFoods.includes(food.id) || food.tags.some((t) => avoidTags.includes(t))) continue;
    const after = buildHamper({ ...options, stock: { ...stock, [food.id]: (stock[food.id] || 0) + packages } });
    if (after.problem) continue;
    const fewer = !best || after.short.length < best.after.short.length;
    const tied = best && after.short.length === best.after.short.length;
    if (fewer || (tied && after.penalty < best.after.penalty)) best = { food, after };
  }
  if (!best || best.after.short.length >= before.short.length) return null;
  const stillShort = best.after.short;
  const fixes = before.short.filter((n) => !stillShort.some((s) => s.id === n.id));
  return { food: best.food, packages, fixes, stillShort };
}
