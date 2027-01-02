// The three screens. All the maths is in hamper.js.
import { foods } from "../data/foods.js";
import { targets, sources } from "../data/targets.js";
import { buildHamper, askDonorsFor } from "./hamper.js";
import { cleanBarcode, onceUntilGone, startCamera } from "./barcodes.js";
import { lookUp, suggestFood, sizeFor, displayName } from "./lookup.js";

const $ = (id) => document.getElementById(id);
const GROUP_NAMES = { vegfruit: "Vegetables and fruit", grain: "Grains", protein: "Protein foods", other: "Soups and fats" };

// Only the shelf and matched barcodes are saved, and only on this device. Family details are never stored.
const saved = JSON.parse(localStorage.getItem("shelf") || "{}");
const shelf = { stock: saved.stock || {}, labelSizes: saved.labelSizes || {}, barcodes: saved.barcodes || {} };
const saveShelf = () => localStorage.setItem("shelf", JSON.stringify(shelf));

const newFamily = () => ({ people: {}, days: 3, familiesWaiting: 5, lowerSodium: false, avoidTags: [], avoidFoods: [] });
let family = newFamily();
let hamper = null;

// Sizes are shown the way the label prints them (mL, g or eggs). Volunteers can correct them.
const labelSize = (food) => shelf.labelSizes[food.id] || food.labelSize;
// The nutrition data is per 100 g, so the hamper builder needs edible grams.
const shelfFoods = () => foods.map((f) => ({ ...f, grams: labelSize(f) * f.gramsPerUnit }));

// Small helper: el("button", { onclick }, "text", child...)
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// ---------- shelf ----------

function changeStock(id, by) {
  shelf.stock[id] = Math.max(0, (shelf.stock[id] || 0) + by);
  saveShelf();
  drawShelf();
}

function foodRow(food) {
  const count = shelf.stock[food.id] || 0;
  const add = el("button", { className: "add", id: `add-${food.id}`, onclick: () => changeStock(food.id, 1) },
    el("span", {}, food.name), el("b", { ariaLabel: `${count} on shelf` }, String(count)));
  const minus = el("button", { className: "minus", id: `minus-${food.id}`, ariaLabel: `Remove one ${food.name}`, disabled: !count, onclick: () => changeStock(food.id, -1) }, "−");
  const size = el("input", { type: "number", min: 1, id: `size-${food.id}`, value: labelSize(food) });
  size.onchange = () => {
    if (size.value > 0) shelf.labelSizes[food.id] = Number(size.value);
    else delete shelf.labelSizes[food.id];
    saveShelf();
    drawShelf();
  };
  return el("li", { className: count ? "stocked" : "" }, add, minus, el("label", { className: "size" }, size, ` ${food.unit} per package`));
}

function drawShelf() {
  const focused = document.activeElement?.id;
  const find = $("search").value.trim().toLowerCase();
  const groups = Object.entries(GROUP_NAMES).map(([group, name]) => {
    const rows = foods.filter((f) => f.group === group && f.name.toLowerCase().includes(find)).map(foodRow);
    return rows.length ? [el("h3", {}, name), el("ul", { className: "foods" }, ...rows)] : [];
  });
  $("shelf-list").replaceChildren(...groups.flat());
  const total = Object.values(shelf.stock).reduce((a, b) => a + b, 0);
  $("example").disabled = total > 0; // never overwrite a real count
  $("clear").disabled = total === 0;
  $("shelf-total").textContent = `${total} package${total === 1 ? "" : "s"} in stock.`;
  if (focused) $(focused)?.focus(); // keep keyboard users in place after a redraw
}

$("search").oninput = drawShelf;
$("clear").onclick = () => {
  if (!confirm("Set every count on the shelf to zero?")) return;
  shelf.stock = {};
  shelf.labelSizes = {};
  saveShelf();
  drawShelf();
};
$("example").onclick = () => {
  // Made-up stock counts for trying the app. The nutrition data is still real.
  shelf.stock = Object.fromEntries(foods.map((f, i) => [f.id, (i * 7) % 13]));
  saveShelf();
  drawShelf();
};

// ---------- barcode scanning ----------

let camera = null; // the running camera, if any
let scanning = false;
let currentCode = null; // the last barcode read
let isNewPackage = onceUntilGone();
let product = null; // what Open Food Facts said about the barcode being matched
let lookups = 0; // so a slow answer for an earlier barcode is ignored
const say = (text) => { $("scan-message").textContent = text; };

function useBarcode(code) {
  currentCode = code;
  const food = foods.find((f) => f.id === shelf.barcodes[code]);
  if (!food) return askWhichFood();
  changeStock(food.id, 1);
  $("wrong-food").hidden = false;
  say(`Added 1 ${food.name}. Now ${shelf.stock[food.id]} on the shelf. Package size: ${labelSize(food)} ${food.unit}.`);
}

function askWhichFood() {
  $("match-food").replaceChildren(el("option", { value: "" }, "Choose a food"),
    ...[...foods].sort((a, b) => a.name.localeCompare(b.name)).map((f) => el("option", { value: f.id }, f.name)));
  product = null;
  drawSizeOffer();
  $("match").hidden = false;
  $("wrong-food").hidden = true;
  say(`New barcode: ${currentCode}. Looking it up...`);
  suggestFromLookup();
}

// The volunteer can choose a food straight away. The lookup only fills in a suggestion.
async function suggestFromLookup() {
  const mine = ++lookups;
  const found = await lookUp(currentCode);
  if (mine !== lookups || $("match").hidden) return; // they have already moved on
  if (!found) return say(`New barcode: ${currentCode}. No product details found.`);
  product = found;
  const food = suggestFood(found, foods);
  if (food && !$("match-food").value) $("match-food").value = food.id;
  const size = found.size ? `, ${Math.round(found.size)} ${found.unit}` : "";
  say(`Found: ${displayName(found, food)}${size}. ${food ? "Check that the food below is right." : "Choose the closest food."}`);
  drawSizeOffer();
}

// Offers the looked-up size if it is different. One size is kept per food, so if some
// are already on the shelf the box starts unticked and says what would change.
function drawSizeOffer() {
  const food = foods.find((f) => f.id === Number($("match-food").value));
  const size = food && product && sizeFor(product, food);
  const offer = Boolean(size) && size !== labelSize(food);
  const count = food ? shelf.stock[food.id] || 0 : 0;
  $("match-size-row").hidden = !offer;
  $("match-size").checked = offer && count === 0;
  $("match-size").value = offer ? size : "";
  $("match-size-text").textContent = offer
    ? `Set the package size to ${size} ${food.unit} (now ${labelSize(food)}).${count ? ` This also changes the ${count} already on the shelf.` : ""}` : "";
}
$("match-food").onchange = drawSizeOffer;

$("match").onsubmit = (e) => {
  e.preventDefault();
  const id = Number($("match-food").value);
  shelf.barcodes[currentCode] = id;
  if ($("match-size").checked) shelf.labelSizes[id] = Number($("match-size").value);
  $("match").hidden = true;
  useBarcode(currentCode);
};
$("match-cancel").onclick = () => { $("match").hidden = true; say("Skipped. Ready for the next package."); };

// Undo the last scan and ask again.
$("wrong-food").onclick = () => {
  changeStock(shelf.barcodes[currentCode], -1);
  delete shelf.barcodes[currentCode];
  saveShelf();
  askWhichFood();
};

$("type-code").onsubmit = (e) => {
  e.preventDefault();
  const code = cleanBarcode($("code").value);
  if (!code) return say("That number doesn't look right. Check it and try again.");
  $("code").value = "";
  $("match").hidden = true;
  useBarcode(code);
};

$("scan").onclick = async () => {
  scanning = true;
  $("scanner").hidden = false;
  $("scan").hidden = true;
  $("camera").hidden = false;
  isNewPackage = onceUntilGone();
  say("Starting the camera...");
  try {
    const started = await startCamera($("camera"), (code) => {
      // Always note what is in view, but wait while the volunteer is choosing a food.
      if (isNewPackage(code) && scanning && $("match").hidden) useBarcode(code);
    });
    if (!scanning) return started.stop(); // stopped before the camera was ready
    camera = started;
    if (!currentCode) say("Hold a barcode in front of the camera.");
  } catch {
    $("camera").hidden = true;
    say("The camera isn't available. Allow camera access, or type the number instead.");
  }
};

function stopScanning() {
  scanning = false;
  camera?.stop();
  camera = null;
  currentCode = null;
  $("scanner").hidden = $("match").hidden = $("wrong-food").hidden = true;
  $("scan").hidden = false;
}
$("scan-stop").onclick = stopScanning;

// ---------- family ----------

function stepper(id, label, value, min, change) {
  const step = (by) => () => { change(Math.max(min, value + by)); drawFamily(); };
  return el("div", { className: "stepper" }, el("span", {}, label),
    el("button", { id: `${id}-less`, ariaLabel: `Less: ${label}`, disabled: value <= min, onclick: step(-1) }, "−"),
    el("b", {}, String(value)),
    el("button", { id: `${id}-more`, ariaLabel: `More: ${label}`, onclick: step(1) }, "+"));
}

const toggle = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

function drawFamily() {
  const focused = document.activeElement?.id;
  $("ages").replaceChildren(...targets.map((t, i) =>
    stepper(`age-${i}`, `Age ${t.label}`, family.people[t.label] || 0, 0, (n) => { family.people[t.label] = n; })));
  $("amounts").replaceChildren(
    stepper("days", "Days of food", family.days, 1, (n) => { family.days = n; }),
    stepper("waiting", "Other families still to serve", family.familiesWaiting, 0, (n) => { family.familiesWaiting = n; }));
  $("lower-sodium").checked = family.lowerSodium;

  const tags = [...new Set(foods.flatMap((f) => f.tags))].sort();
  $("avoid-tags").replaceChildren(...tags.map((tag) =>
    el("button", { id: `tag-${tag}`, ariaPressed: String(family.avoidTags.includes(tag)), onclick: () => { family.avoidTags = toggle(family.avoidTags, tag); drawFamily(); } }, tag)));
  $("avoid-food").replaceChildren(el("option", { value: "" }, "Choose a food"),
    ...foods.filter((f) => !family.avoidFoods.includes(f.id)).map((f) => el("option", { value: f.id }, f.name)));
  $("avoid-foods").replaceChildren(...family.avoidFoods.map((id) =>
    el("button", { ariaPressed: "true", onclick: () => { family.avoidFoods = toggle(family.avoidFoods, id); drawFamily(); } }, `${foods.find((f) => f.id === id).name} ×`)));
  if (focused) $(focused)?.focus();
}

$("lower-sodium").onchange = (e) => { family.lowerSodium = e.target.checked; };
$("avoid-food").onchange = (e) => { if (e.target.value) family.avoidFoods.push(Number(e.target.value)); drawFamily(); };

// ---------- hamper ----------

// The three foods, of those this family eats, with the most of a nutrient per package.
function bestSources(nutrient) {
  const amount = (f) => f.per100g[nutrient] * f.grams;
  return shelfFoods()
    .filter((f) => !family.avoidFoods.includes(f.id) && !f.tags.some((t) => family.avoidTags.includes(t)))
    .sort((a, b) => amount(b) - amount(a)).slice(0, 3).map((f) => f.name.toLowerCase()).join(", ");
}

function bar(label, percent, detail, bad) {
  const fill = el("i");
  fill.style.width = `${Math.min(100, percent)}%`;
  return el("li", { className: bad ? "bad" : "" }, el("span", {}, label), el("span", { className: "track" }, fill), el("span", {}, detail));
}

// Suggests one food to ask donors for. Only shown when this hamper is short of something.
function donorCard(options) {
  const names = (list) => list.map((n) => n.label).join(", ");
  const heading = el("h3", {}, "Ask donors for this");
  const ask = askDonorsFor(options, hamper);
  if (!ask) return el("div", { className: "donors" }, heading, el("p", {}, "No single food would fix a shortage for this family."));

  const { food, packages, fixes, stillShort } = ask;
  const amount = `${packages} package${packages === 1 ? "" : "s"} of ${food.name.toLowerCase()}`;
  // The message says nothing about the family.
  const message = `Hello! Could you help our food bank with ${amount} (about ${labelSize(food)} ${food.unit} each)? It would help us pack more balanced hampers. Any amount helps. Thank you!`;
  const copied = el("p", { className: "note", role: "status" });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      copied.textContent = "Copied. Paste it into an email, text or post.";
    } catch {
      copied.textContent = "Copying isn't available here. Select the message above and copy it.";
    }
  };
  return el("div", { className: "donors" }, heading,
    el("p", {}, el("b", {}, amount)),
    el("p", {}, `Fixes for this family: ${names(fixes)}.`),
    el("p", {}, stillShort.length ? `Still short: ${names(stillShort)}.` : "Nothing would still be short."),
    el("p", { className: "note" }, "That is one for this family and one for each family still waiting. We don't know what the other families need."),
    el("blockquote", {}, message),
    el("button", { id: "copy-message", onclick: copy }, "Copy message"), copied);
}

function drawHamper() {
  const options = { ...family, foods: shelfFoods(), stock: shelf.stock, targets };
  hamper = buildHamper(options);
  if (hamper.problem) {
    $("result").replaceChildren(el("h2", {}, "No hamper yet"), el("p", {}, hamper.problem));
    return;
  }
  const oneDecimal = (n) => (Math.floor(n * 10 + 0.05) / 10).toString();
  const { items, daysCovered, nutrients, short, sodium } = hamper;
  const whole = (n) => Math.round(n).toLocaleString("en-CA");

  $("result").replaceChildren(
    el("div", { className: "answer" },
      el("p", { className: "days" }, el("b", {}, oneDecimal(daysCovered)), " days of food"),
      el("p", {}, `You asked for ${family.days}. Based on calories for everyone in the family.`)),
    el("div", { className: "columns" },
      el("div", {},
        el("h3", {}, "Pack these"),
        el("ul", { className: "pack" }, ...items.map(({ food, count }) =>
          el("li", {}, el("label", {}, el("input", { type: "checkbox" }), el("b", {}, `${count} ×`), ` ${food.name}`)))),
        el("button", { id: "packed", className: "next", onclick: packed }, "Packed: take off the shelf")),
      el("div", {},
        el("h3", {}, short.length ? `Short on ${short.map((n) => n.label.toLowerCase()).join(", ")}` : "Nothing is short"),
        el("ul", { className: "bars" }, ...nutrients.map((n) => {
          const percent = (100 * n.amount) / n.need;
          return bar(n.label, percent, n.short ? `${Math.floor(percent)}% of ${family.days} days` : "Covered", n.short);
        })),
        ...short.map((n) => el("p", { className: "note" }, `For ${n.label.toLowerCase()}, look for: ${bestSources(n.id)}.`)),
        el("p", { className: sodium.over ? "warning" : "note" },
          `Sodium: ${whole(sodium.perDay)} mg a day for the family. ${sodium.over ? "Over" : "Within"} the ${family.lowerSodium ? "lower sodium target" : "limit"} of ${whole(sodium.limit)} mg.`),
        ...(short.length ? [donorCard(options)] : []))));
}

function packed() {
  for (const { food, count } of hamper.items) shelf.stock[food.id] -= count;
  saveShelf();
  family = { ...newFamily(), days: family.days, familiesWaiting: Math.max(0, family.familiesWaiting - 1) };
  drawFamily();
  drawShelf();
  location.hash = "family";
}

// ---------- sources and navigation ----------

const link = (text, href) => el("a", { href, target: "_blank", rel: "noopener" }, text);
$("sources").replaceChildren(...Object.values(sources).map(([name, url]) => el("li", {}, link(name, url))));
$("food-sources").replaceChildren(el("ul", {}, ...foods.map((f) =>
  el("li", {}, `${f.name}: `, link(`nutrients (food ${f.id})`, f.nutrientSource), ", ", link("package size", f.sizeSource), `, ${f.sizeNote}`))));

function showScreen() {
  const name = location.hash.slice(1) || "shelf";
  for (const s of document.querySelectorAll("[data-screen]")) s.hidden = s.dataset.screen !== name;
  for (const a of document.querySelectorAll("nav a")) a.toggleAttribute("aria-current", a.hash === `#${name}`);
  if (name === "hamper") drawHamper();
  if (name !== "shelf") stopScanning();
  scrollTo(0, 0);
}
addEventListener("hashchange", showScreen);
drawShelf();
drawFamily();
showScreen();
