// Downloads every number the app uses and writes data/foods.js and data/targets.js.
// Run with: npm run data. It stops with an error if any number is missing.
import { writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { foodList } from "./food-list.mjs";

const run = promisify(execFile);

const CNF = "https://food-nutrition.canada.ca/api/canadian-nutrient-file";
const DRI = "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables";
const CALORIES = "https://811.novascotia.ca/health_topics/nutrition-determine-your-calorie-needs/";
const STATCAN = "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501";
const TUNA = "https://world.openfoodfacts.org/product/0061362434759/flaked-light-tuna";

// Our nutrient name -> Canadian Nutrient File nutrient id
const NUTRIENTS = { kcal: 208, protein: 203, fibre: 291, calcium: 301, iron: 303, vitaminC: 401, sodium: 307 };

// Uses curl because canada.ca drops connections from Node's built-in fetch.
async function get(url) {
  const { stdout } = await run("curl", ["-fsSL", "--max-time", "20", "--retry", "2", url], { maxBuffer: 1e8 });
  return stdout;
}
const cnf = async (what, code) => JSON.parse(await get(`${CNF}/${what}/?lang=en&type=json&id=${code}`));

// ---------- foods ----------

// The size printed on the package, its unit, and how many edible grams each unit holds,
// plus a sentence saying how we got there.
function packageGrams(code, product, servings, refuse) {
  if (code === 3081) return [170, "g", 120 / 170, "120 g drained weight of a 170 g can (Open Food Facts, barcode 0061362434759)", TUNA];
  if (product === "Eggs, 1 dozen") {
    const egg = servings.find((s) => s.measure_name === "1 large egg").conversion_factor_value * 100;
    return [12, "eggs", egg, `12 large eggs at ${egg.toFixed(1)} g each (Canadian Nutrient File)`, STATCAN];
  }
  const size = product.split(", ")[1];
  const amount = size === "per kilogram" ? 1 : parseFloat(size);
  if (/gram/.test(size)) {
    const grams = amount * (/kilogram/.test(size) ? 1000 : 1);
    const waste = refuse.find((r) => r.refuse_name === "total refuse")?.refuse_amount ?? 0;
    return [grams, "g", 1 - waste / 100, `${grams} g${waste ? ` minus ${waste}% peel, core or bone` : ""}`, STATCAN];
  }
  const ml = amount * (/millilitre/.test(size) ? 1 : 1000);
  // The nutrient file gives weight per volume as (grams / 100) for a named volume.
  const measure = ["100ml", "250ml"].map((v) => servings.find((s) => s.measure_name.startsWith(v))).find(Boolean);
  const gramsPerMl = (measure.conversion_factor_value * 100) / parseFloat(measure.measure_name);
  return [ml, "mL", gramsPerMl, `${ml} mL at ${gramsPerMl.toFixed(3)} g/mL (Canadian Nutrient File)`, STATCAN];
}

async function buildFood([name, code, group, product, tags]) {
  const [amounts, servings, refuse] = await Promise.all(
    ["nutrientamount", "servingsize", "refuseamount"].map((what) => cnf(what, code)));
  const per100g = {};
  for (const [key, id] of Object.entries(NUTRIENTS)) {
    const row = amounts.find((a) => a.nutrient_name_id === id);
    if (!row) throw new Error(`${name} (${code}) has no value for ${key}`);
    per100g[key] = row.nutrient_value;
  }
  const [labelSize, unit, gramsPerUnit, sizeNote, sizeSource] = packageGrams(code, product, servings, refuse);
  const grams = labelSize * gramsPerUnit;
  if (!(grams > 0)) throw new Error(`No package weight for ${name}`);
  return {
    id: code, name, group, tags, package: product, labelSize, unit, gramsPerUnit, grams: Math.round(grams), sizeNote, sizeSource, per100g,
    nutrientSource: `${CNF}/nutrientamount/?lang=en&type=json&id=${code}`,
  };
}

// ---------- targets ----------

// Every table on a page, as rows of cell text.
const tables = (html) => [...html.matchAll(/<table.*?<\/table>/gs)].map(([table]) =>
  [...table.matchAll(/<tr.*?<\/tr>/gs)].map(([row]) =>
    [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map(([, cell]) =>
      cell.replace(/<[^>]+>/g, " ").replace(/&gt;/g, ">").replace(/&nbsp;|&#160;/g, " ").replace(/&ndash;|–/g, "-").replace(/\s+/g, " ").trim())));

const tableWith = (html, heading) => {
  const found = tables(html).find((t) => t.slice(0, 2).flat().some((c) => c.includes(heading)));
  if (!found) throw new Error(`No table headed ${heading}`);
  return found;
};
const number = (text) => {
  const n = parseFloat(text.replace(/,/g, ""));
  if (Number.isNaN(n)) throw new Error(`Expected a number, got "${text}"`);
  return n;
};
// We do not ask anyone's sex, so take the higher of the male and female values.
// The first two rows for an adult age are male and female; pregnancy rows come later.
function higher(table, age, column) {
  const rows = table.filter((r) => r[0]?.replace(/\s*y$/, "") === age).slice(0, 2);
  if (!rows.length) throw new Error(`No row for age ${age}`);
  return Math.max(...rows.map((r) => number(r[column])));
}

// Our age groups are Health Canada's. The calorie table uses narrower ages, so
// we list which of its rows fall in each group and take the highest.
const AGES = [
  { label: "1 to 3", dri: "1-3", calories: ["2-3"] },
  { label: "4 to 8", dri: "4-8", calories: ["4-5", "6-7", "8-9"] },
  { label: "9 to 13", dri: "9-13", calories: ["8-9", "10-11", "12-13"] },
  { label: "14 to 18", dri: "14-18", calories: ["14-16", "17-18"] },
  { label: "19 to 30", dri: "19-30", calories: ["19-30"] },
  { label: "31 to 50", dri: "31-50", calories: ["31-50"] },
  { label: "51 to 70", dri: "51-70", calories: ["51-70"] },
  { label: "71 or older", dri: ">70", calories: ["71+"] },
];

async function buildTargets() {
  const [macro, elements, vitamins, calories] = await Promise.all([
    get(`${DRI}/reference-values-macronutrients.html`), get(`${DRI}/reference-values-elements.html`),
    get(`${DRI}/reference-values-vitamins.html`), get(CALORIES)]);
  const t = {
    macro: tableWith(macro, "Total Fibre"), calcium: tableWith(elements, "Calcium"), iron: tableWith(elements, "Iron"),
    sodium: tableWith(elements, "Sodium"), c: tableWith(vitamins, "Vitamin C"),
  };
  const calorieRows = tables(calories).flat();
  // Column numbers count from 0 (the age). They are checked against known values in test/data.test.mjs.
  return AGES.map(({ label, dri, calories: rows }) => ({
    label,
    kcal: Math.max(...rows.map((age) => higher(calorieRows, age, 2))), // "low active" column
    protein: higher(t.macro, dri, 6),
    fibre: higher(t.macro, dri, 14),
    calcium: higher(t.calcium, dri, 6),
    iron: higher(t.iron, dri, 2),
    vitaminC: higher(t.c, dri, 2),
    sodiumLimit: higher(t.sodium, dri, 16), // chronic disease risk reduction intake
    sodiumLower: higher(t.sodium, dri, 14), // adequate intake
  }));
}

// ---------- run ----------

const foods = [];
const targetsPromise = buildTargets();
for (let i = 0; i < foodList.length; i += 4) foods.push(...await Promise.all(foodList.slice(i, i + 4).map(buildFood)));
const targets = await targetsPromise;

const sources = {
  nutrients: ["Health Canada, Canadian Nutrient File", "https://food-nutrition.canada.ca/cnf-fce/"],
  packages: ["Statistics Canada, Table 18-10-0245-01", STATCAN],
  tuna: ["Open Food Facts, drained weight of tuna", TUNA],
  products: ["Open Food Facts, names and sizes of scanned products (Open Database Licence)", "https://world.openfoodfacts.org/"],
  targets: ["Health Canada, Dietary Reference Intakes", `${DRI}.html`],
  calories: ["Nova Scotia 811, daily calorie needs (low active)", CALORIES],
};
const today = new Date().toISOString().slice(0, 10);
const file = (body) => `// Made by scripts/build-data.mjs on ${today}. Do not edit by hand.\n${body}`;
await writeFile("data/foods.js", file(`export const foods = [\n${foods.map((f) => "  " + JSON.stringify(f)).join(",\n")}\n];\n`));
await writeFile("data/targets.js", file(`export const targets = ${JSON.stringify(targets, null, 2)};\n\nexport const sources = ${JSON.stringify(sources, null, 2)};\n`));
console.log(`Wrote ${foods.length} foods and ${targets.length} age groups.`);
