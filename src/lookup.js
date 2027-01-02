// Looks up an unknown barcode in Open Food Facts, a free public product database.
// Only the barcode is sent. The result is a suggestion: the volunteer always confirms it.

// Checked from top to bottom, and the first match wins. So "pasta sauce" comes before "spaghetti".
const CLUES = [
  [/peanut butter/, "Peanut butter"],
  [/tomato soup/, "Tomato soup"],
  [/chicken noodle/, "Chicken noodle soup"],
  [/vegetable beef/, "Vegetable beef soup"],
  [/\bsoups?\b|chocolate|cookies?\b|biscuits?\b|\bbars?\b|\bchips\b|crisps/, null], // not in our list
  [/pasta sauce|spaghetti sauce|marinara/, "Pasta sauce"],
  [/apple juice/, "Apple juice, vitamin C added"],
  [/orange juice/, "Orange juice"],
  [/\bsoy (milk|beverage|drink)|soy based drink/, "Soy beverage, enriched"],
  [/(almond|oat|coconut|rice|cashew) (milk|beverage|drink|based drink)|evaporated|condensed/, null],
  [/baked beans|beans in tomato sauce|beans with pork/, "Baked beans, vegetarian"],
  [/(?=.*(chick ?pea|garbanzo))(?=.*(\bcanned|\bml\b))/, "Canned chickpeas"],
  [/(?=.*kidney bean)(?=.*(\bcanned|\bml\b))/, "Canned kidney beans"],
  [/(?=.*black bean)(?=.*(\bcanned|\bml\b))/, "Canned black beans"],
  [/(?=.*(chick ?pea|garbanzo))(?=.*dried)/, "Dried chickpeas"],
  [/(?=.*pinto bean)(?=.*dried)/, "Dried pinto beans"],
  [/split pea/, "Dried split peas"],
  [/^(?=.*lentil)(?!.*(\bcanned|\bml\b))/, "Dried lentils"],
  [/\btunas?\b/, "Canned light tuna"],
  [/(?=.*salmon)(?=.*canned)/, "Canned pink salmon"],
  [/whole (wheat|grain) spaghetti/, "Whole wheat spaghetti"],
  [/spaghetti/, "Spaghetti"],
  [/macaroni and cheese|mac (and|&) cheese|kraft dinner/, null],
  [/macaroni/, "Macaroni"],
  [/brown rice/, "Brown rice"],
  [/white rice|long grain rice|basmati|jasmine rice/, "White rice"],
  [/cheerios/, "Oat ring cereal (Cheerios)"],
  [/corn ?flakes/, "Corn flakes"],
  [/bran flakes/, "Bran flakes"],
  [/soda cracker|saltine/, "Soda crackers"],
  [/all purpose flour/, "All-purpose flour"],
  [/white bread/, "White bread"],
  [/(?=.*\bcorn\b)(?=.*(\bcanned|\bml\b))/, "Canned corn"],
  [/^(?=.*ma[iï]s)(?=.*(grains|crème|creme))(?!.*(souffl|surgel|congel|clater|frozen))/, "Canned corn"], // French label
  [/(?=.*tomatoes)(?=.*(\bcanned|\bml\b))/, "Canned tomatoes"],
  [/(?=.*peach)(?=.*(\bcanned|\bml\b))/, "Canned peaches"],
  [/(?=.*\bpears?\b)(?=.*(\bcanned|\bml\b))/, "Canned pears"],
  [/frozen (green )?peas|frozen garden peas/, "Frozen peas"],
  [/frozen mixed vegetables/, "Frozen mixed vegetables"],
  [/cheddar/, "Cheddar cheese"],
  [/plain yogh?urt/, "Plain yogurt"],
  [/\btofu\b/, "Tofu, firm"],
  [/canola oil/, "Canola oil"],
  [/margarine/, "Margarine"],
  [/partly skimmed milk|2% milk/, "Milk, 2%"],
];

// Returns the food that best fits the product, or null if none clearly does.
export function suggestFood(product, foods) {
  const text = [product.name, ...product.categories, product.unit || ""].join(" ").toLowerCase().replace(/[-,]/g, " ");
  const match = CLUES.find(([clue]) => clue.test(text));
  return (match && foods.find((f) => f.name === match[1])) || null;
}

// The package size in the unit our app uses for this food, or null if we can't be sure.
export function sizeFor(product, food) {
  if (!product.size) return null;
  if (product.unit === food.unit) return Math.round(product.size);
  // For foods sold by volume, gramsPerUnit is the weight of 1 mL.
  if (product.unit === "g" && food.unit === "mL") return Math.round(product.size / food.gramsPerUnit);
  return null;
}

// Canadian products are often listed in French, sometimes even in the English name field.
const FRENCH = /[àâçéèêëîïôûùœ]|\b(mais|au|aux|avec|de|des|du|entiers?|et|pâtes|sauce aux)\b/i;
export const looksFrench = (name) => FRENCH.test(name);

// What to call the product on screen. If the listed name is French and we know the food, use our name.
export function displayName(product, food) {
  return food && looksFrench(product.name) ? `${food.name} (listed in French)` : product.name;
}

// Tidies an Open Food Facts answer. Returns null if it has no product name.
export function readProduct(data) {
  const p = data?.product;
  const tidy = (text) => (typeof text === "string" ? text.trim().slice(0, 80) : "");
  const name = tidy(p?.product_name_en) || tidy(p?.product_name); // English first
  if (!name) return null;
  const unit = { g: "g", ml: "mL" }[String(p.product_quantity_unit || "").toLowerCase()] || null;
  const size = unit && Number(p.product_quantity) > 0 ? Number(p.product_quantity) : null;
  // Broad groups such as "cereals-and-potatoes" would mislead the clues, so they are left out.
  const categories = (Array.isArray(p.categories_tags) ? p.categories_tags : [])
    .filter((c) => c.startsWith("en:") && !c.includes("-and-")).map((c) => c.slice(3));
  return { name, size, unit, categories };
}

// Returns null if the product isn't found, there is no internet, or it takes over 4 seconds.
export async function lookUp(code, get = fetch) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en,product_quantity,product_quantity_unit,categories_tags`;
  try {
    const answer = await get(url, { signal: AbortSignal.timeout(4000) });
    return answer.ok ? readProduct(await answer.json()) : null;
  } catch {
    return null;
  }
}
