# Hamper Builder

**[Open the live app](https://zm9339005-spec.github.io/Hack-the-Cure/)**

A free web app that helps food bank volunteers pack balanced hampers from whatever is on the shelf.
Made for HackTheCure, Nutrition and Food Security track.

## The problem

A hamper can look full and still run out early or miss key nutrients.

- In a study of 180 hampers at one large food bank in Southwestern Ontario, 99% did not provide the intended 3 days of nutrients. They held 1.6 days of energy per person. Calcium, vitamin C and zinc were among the nutrients below recommended levels. ([Irwin and others, 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC6975872))
- A 2022 review of 21 studies in developed countries found that food parcels were inconsistent at meeting nutritional needs, and often did not suit people's cultural and health preferences. It also found that food banks improved users' food security and diets. ([Oldroyd and others, 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9790279/))
- Worldwide, about 2.1 billion people were moderately or severely food insecure in 2025, and 2.69 billion could not afford a healthy diet. ([FAO, on the UN's SOFI 2026 report](https://www.fao.org/newsroom/detail/un-report--global-hunger-levels-ease-for-third-consecutive-year-as-regional-disparities-persist/en))

The Ontario study is from 2007 and covers one food bank, so it may not describe food banks today.

## Who benefits

- **Families** get a hamper chosen for their size, ages and the foods they eat.
- **Volunteers** get a packing list without having to do nutrition maths.
- **Food banks** keep stock for the families still waiting, and can ask donors for something specific.

## What works today

1. **Shelf:** tap a food to add a package, or scan its barcode. Correct the package size from the label if it differs.
2. **Family:** choose how many people are in each age group, lower sodium, and foods they won't eat.
3. **Hamper:** see what to pack, how many days it covers, and which nutrients are short. If something is short, the app suggests one food to ask donors for.

It has no server of its own, login, paid AI or tracking. The shelf count and matched barcodes are saved in the browser. When a barcode is new, its number is sent to Open Food Facts to look up the product. Family details are never saved or sent.

## Run it

    npm start      # then open http://localhost:8000
    npm test       # needs Node.js
    npm run data   # downloads the nutrition data again
    node scripts/benchmark.mjs   # runs the simulation below

There is nothing to install or build. `index.html` is the home page and `app.html` is the app.

## How it works

The app solves a small linear program (`src/hamper.js`). For each food it chooses a whole number of packages.

- **Goals:** cover the family's calories, protein, fibre, calcium, iron and vitamin C for the days asked, and include foods from each group.
- **Limits:** never pack more than this family's fair share of the stock. While other families are waiting, the last package of a food stays on the shelf.
- **Penalties:** missing a goal, too much sodium, too much food and repeats all cost points. The solver finds the hamper with the fewest points. Because goals can be missed at a cost, a thin shelf still gives an answer.

The penalty weights, food group goals and stock-sharing rule are design choices, not nutrition data. They are at the top of `src/hamper.js`.

## Ask donors for this

When a hamper is short of something, the app works out which one food would help most (`askDonorsFor` in `src/hamper.js`).

1. It takes each food this family will eat and pretends some extra packages arrived: one for this family and one for each family still waiting.
2. It builds the hamper again with that extra stock.
3. It picks the food that leaves the fewest shortages. Ties go to the lowest penalty.

The screen shows how many packages to ask for, what they fix for this family and what is still short. If no single food fixes a shortage, it says so. **Copy message** copies a short donation request that says nothing about the family. The app never sends it.

The app does not claim to fix other families' shortages, because it doesn't know their needs.

## Simulation

**The shelves are made up. This is not food bank data, and random picks are not a real volunteer.**

`scripts/benchmark.mjs` makes 200 random shelves and packs a 3-day hamper for three families, with 5 other families waiting. It compares the app with random picking. To be fair, the random hamper gets the same number of packages from each food group and follows the same stock-sharing rule.

Hampers that covered all six nutrition goals, out of 200 (each full block is 5 hampers):

```
One adult          App     ███████████████████████████████████████ 193
                   Random  ██████████████ 72

Couple + toddler   App     ██████████████████████████████ 150
                   Random  ▊ 4

Family of five     App     ████ 21
                   Random  ▍ 2
```

| Out of 200 shelves | One adult | Couple + toddler | Family of five |
| --- | --- | --- | --- |
| Covered 3 days of calories: app / random | 200 / 179 | 196 / 66 | 171 / 101 |
| Went over the sodium limit: app / random | 1 / 38 | 2 / 44 | 5 / 16 |
| App covered fewer goals than random | 2 | 2 | 5 |
| Middle (median) days of food: app / random | 3.00 / 4.58 | 3.00 / 2.58 | 3.01 / 2.99 |

**The app does much worse for the family of five.** It covered all six goals on only 21 of 200 shelves, and 29 hampers fell short of 3 days of calories. Its median days of food was about the same as random picking. Random picking also gave one adult more days of food, because the app aims for the days asked and not more.

The script uses a fixed seed, so running it again gives the same numbers.

## Home test

> **TO DO: no results yet.** The project's author will add results here after packing and checking a hamper at home.
>
> - Date:
> - Foods and family size used:
> - What the app said to pack:
> - What matched or didn't match the real packages:
> - What changed because of it:

## What's different

- It chooses whole packages from what is on the shelf now, instead of giving a fixed list.
- It says what is still short instead of hiding it, and turns that into a request for donors.
- It counts the families still waiting.
- It is free, has no login, and never saves family details.
- Every nutrition number has a source, linked in the app.

## How we'd reach food banks

This is a plan. No food bank has used the app yet.

1. Ask one local food bank to let a volunteer try it beside their usual way of packing.
2. Fix what slows them down, then ask whether they would use it again.
3. Share the link with other food banks. It opens in a browser, so there is nothing to buy or install.

## Next steps

- Do the home test, and test barcode scanning on real phones with real packages.
- Get feedback from food bank volunteers, and ask a dietitian to check the targets and goals.
- Improve results for larger families.
- Let volunteers leave out foods that need a lot of cooking.

## Barcode scanning

The first time a barcode is scanned, the app looks it up in [Open Food Facts](https://world.openfoodfacts.org/), a free public database (`src/lookup.js`). It shows the product's name and size and suggests the closest food in our list. **The volunteer always confirms or changes the food before anything is added.** That device then remembers the barcode, so the next scan adds a package straight away without a lookup. If there is no camera, the number can be typed.

- Only the barcode number is sent, and only when it is new.
- The volunteer can pick a food without waiting. If the product isn't found, there is no internet or it takes over 4 seconds, they simply choose from the list.
- If the size is different from ours, the app offers to change it. It keeps one size per food, so changing it also changes the packages already on the shelf.
- The suggestion comes from simple word clues, not AI. It can be wrong, and some products are missing from the database.
- English names are used first. If a product is listed only in French and the app knows the food, it shows our name for it and says so.
- Open Food Facts is used only for the name, size and food suggestion. Nutrition still comes from Health Canada.

## Where the numbers come from

`scripts/build-data.mjs` downloads the numbers and stops if one is missing. The app lists a source for every food.

| Numbers | Source |
| --- | --- |
| Nutrients, weight per volume, peel and core waste | Health Canada, Canadian Nutrient File |
| Package sizes | Statistics Canada, Table 18-10-0245-01 |
| Drained weight of a can of tuna | Open Food Facts, barcode 0061362434759 |
| Names and sizes of scanned products | Open Food Facts |
| Nutrient and sodium targets | Health Canada, Dietary Reference Intakes |
| Calories by age ("low active") | Nova Scotia 811 |

Package sizes are shown the way labels print them, in mL, g or eggs. The nutrition data is per 100 g of food, so the app converts behind the scenes. For example, 650 mL of pasta sauce weighs about 687 g. Peel, cores and the water in canned tuna are left out.

## Limits

- **Not an allergy check.** Food types such as "wheat" were assigned by hand from food names, not ingredient lists.
- Not medical advice, and not for babies under 1. It does not adjust for pregnancy or breastfeeding.
- We don't ask anyone's sex, so targets use the higher of the male and female values. Real hampers may last a little longer than shown.
- The calorie table starts at age 2, so age 1 uses the values for ages 2 to 3. Where it has several rows inside one of our age groups, we use the highest.
- Health Canada's current calorie equations need height and weight, which we chose not to ask for.
- Some hampers include flour or dried beans, which need time and a kitchen. The app doesn't ask whether a family can cook. Its donor suggestion can also be one of these foods.
- Larger families are harder to cover. See the simulation above.
- The donor suggestion tries one food at a time for one family. It can miss a pair of foods that would help more together.
- Package sizes are typical ones. Some are for a product type, such as "Cereal, 400 grams", so check the label.

## How it changed

Testing and previewing the app led to these changes:

1. **More variety.** Early hampers met the nutrition targets but were mostly dried beans, flour and potatoes. We added goals for each food group and a penalty for repeats.
2. **Safer stock counts.** Loading the example shelf could have replaced a real count. It now works only when the shelf is empty, and emptying the shelf asks first.
3. **Fix: units that match the label.** While previewing the app, the project's author noticed that pasta sauce is sold in mL but was shown in grams. Typing the label's number would have been counted as grams, giving slightly wrong nutrition. The shelf now shows mL, g or eggs, and the app converts to grams itself. A new test covers this.
4. **From shortage to request.** The app could say what was short, but not what to do about it. It now suggests one food to ask donors for.
5. **From "which food is this?" to a suggestion.**
   - **What the author noticed:** the app couldn't tell what a new barcode was, and a 500 g box of pasta could be counted at a different size.
   - **What the author asked for:** a way for the app to know what it is scanning. The author chose to add it before the deadline.
   - **What changed:** the app now looks up new barcodes, suggests a food and offers the package size. The volunteer confirms both.
   - **Who did what:** the idea and the decision were the author's. Claude suggested Open Food Facts and wrote the code.
6. **A home page.** The app used to open straight on the shelf, with nothing to say what it was for. The author asked for a home page that explains who it helps and what it does. Its example hamper is packed by the same code as the app.

## How AI was used

This project was built with Claude Code (Claude Opus 5.6). The project's author set the problem, features, data sources and rules.
Claude found the data tables and wrote the app, its tests and this README from those instructions, including "Ask donors for this".
The author supplied the simulation script and the sources to check. Claude ran the script, checked the sources and wrote up the results.
The app itself does not use AI: its answers come from the linear program and the published data.

## Credits

Solver: [jsLPSolver](https://github.com/JWally/jsLPSolver) 1.2.0 (Unlicense), and [ZXing Browser](https://github.com/zxing-js/browser) 0.2.1 (MIT) for reading barcodes. Both are copied into `vendor/`.

Product names and sizes: [Open Food Facts](https://world.openfoodfacts.org/), under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/).
