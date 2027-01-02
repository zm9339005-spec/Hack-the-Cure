// The live example on the home page. It uses the real hamper builder on a made-up shelf.
import { foods } from "../data/foods.js";
import { targets } from "../data/targets.js";
import { buildHamper } from "./hamper.js";

const FAMILIES = {
  "One adult": { "31 to 50": 1 },
  "Couple and toddler": { "19 to 30": 2, "1 to 3": 1 },
  "Family of five": { "31 to 50": 2, "4 to 8": 1, "9 to 13": 1, "14 to 18": 1 },
};
const stock = Object.fromEntries(foods.map((f, i) => [f.id, (i * 7) % 13])); // same as the app's example shelf
const onShelf = Object.values(stock).reduce((a, b) => a + b, 0);

function el(tag, text, className = "") {
  return Object.assign(document.createElement(tag), { textContent: text, className });
}

function show(name) {
  for (const b of document.querySelectorAll("#families button")) b.ariaPressed = String(b.textContent === name);
  const { items, daysCovered, short } = buildHamper({ foods, targets, stock, people: FAMILIES[name], days: 3, familiesWaiting: 5 });
  const packed = items.reduce((sum, i) => sum + i.count, 0);

  const list = el("ul", "");
  for (const { food, count } of items) {
    const row = el("li", "");
    row.append(el("b", count), el("span", food.name));
    list.append(row);
  }
  document.getElementById("slip").replaceChildren(
    el("h3", name),
    el("p", `${daysCovered.toFixed(1)} days of food`, "slip-days"),
    list,
    el("p", short.length ? `Short on ${short.map((n) => n.label).join(", ")}.` : "Meets all six goals: calories, protein, fibre, calcium, iron and vitamin C."),
    el("p", `${packed} packages packed. ${onShelf - packed} stay on the shelf for 5 more families.`));
}

for (const name of Object.keys(FAMILIES)) {
  const button = el("button", name);
  button.onclick = () => show(name);
  document.getElementById("families").append(button);
}
show("Couple and toddler");
