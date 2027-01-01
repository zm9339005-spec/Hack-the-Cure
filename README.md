# Hamper Builder

**[Open the live app](https://zm9339005-spec.github.io/Hack-the-Cure/)**

A free web app that helps food bank volunteers pack balanced hampers from whatever is on the shelf.
Made for HackTheCure, Nutrition and Food Security track.

1. **Shelf:** tap a food to add a package, or scan its barcode. Correct the package size from the label if it differs.
2. **Family:** choose how many people are in each age group, lower sodium, and foods they won't eat.
3. **Hamper:** see what to pack, how many days it covers, and which nutrients are short.

It has no server, login, paid AI or tracking. The shelf count and matched barcodes are saved in the browser. Family details are never saved.

## Run it

    npm start      # then open http://localhost:8000
    npm test       # needs Node.js
    npm run data   # downloads the nutrition data again

There is nothing to install or build.

## How it works

The app solves a small linear program (`src/hamper.js`). For each food it chooses a whole number of packages.

- **Goals:** cover the family's calories, protein, fibre, calcium, iron and vitamin C for the days asked, and include foods from each group.
- **Limits:** never pack more than this family's fair share of the stock. While other families are waiting, the last package of a food stays on the shelf.
- **Penalties:** missing a goal, too much sodium, too much food and repeats all cost points. The solver finds the hamper with the fewest points. Because goals can be missed at a cost, a thin shelf still gives an answer.

The penalty weights, food group goals and stock-sharing rule are design choices, not nutrition data. They are at the top of `src/hamper.js`.

## Barcode scanning

The first time a barcode is scanned, the volunteer picks the matching food. That device remembers it, so the next scan adds a package straight away. Barcodes are never sent anywhere. If there is no camera, the number can be typed.

A barcode says which food it is, not its size. If a brand's package is a different size, correct the size on the shelf.

## Where the numbers come from

`scripts/build-data.mjs` downloads the numbers and stops if one is missing. The app lists a source for every food.

| Numbers | Source |
| --- | --- |
| Nutrients, weight per volume, peel and core waste | Health Canada, Canadian Nutrient File |
| Package sizes | Statistics Canada, Table 18-10-0245-01 |
| Drained weight of a can of tuna | Open Food Facts, barcode 0061362434759 |
| Nutrient and sodium targets | Health Canada, Dietary Reference Intakes |
| Calories by age ("low active") | Nova Scotia 811 |

Package sizes are shown the way labels print them, in mL, g or eggs. The nutrition data is per 100 g of food, so the app converts behind the scenes. For example, 650 mL of pasta sauce weighs about 687 g. Peel, cores and the water in canned tuna are left out.

## Limits

- **Not an allergy check.** Food types such as "wheat" were assigned by hand from food names, not ingredient lists.
- Not medical advice, and not for babies under 1. It does not adjust for pregnancy or breastfeeding.
- We don't ask anyone's sex, so targets use the higher of the male and female values. Real hampers may last a little longer than shown.
- The calorie table starts at age 2, so age 1 uses the values for ages 2 to 3. Where it has several rows inside one of our age groups, we use the highest.
- Health Canada's current calorie equations need height and weight, which we chose not to ask for.
- Package sizes are typical ones. Some are for a product type, such as "Cereal, 400 grams", so check the label.

## How it changed

Testing and previewing the app led to these changes:

1. **More variety.** Early hampers met the nutrition targets but were mostly dried beans, flour and potatoes. We added goals for each food group and a penalty for repeats.
2. **Safer stock counts.** Loading the example shelf could have replaced a real count. It now works only when the shelf is empty, and emptying the shelf asks first.
3. **Fix: units that match the label.** While previewing the app, the project's author noticed that pasta sauce is sold in mL but was shown in grams. Typing the label's number would have been counted as grams, giving slightly wrong nutrition. The shelf now shows mL, g or eggs, and the app converts to grams itself. A new test covers this.

## How AI was used

This project was built with Claude Code (Claude Opus 5.6). The project's author set the problem, features, data sources and rules.
Claude found the data tables and wrote the code, tests and this README from those instructions.
The app itself does not use AI: its answers come from the linear program and the published data.

## Credits

Solver: [jsLPSolver](https://github.com/JWally/jsLPSolver) 1.2.0 (Unlicense), and [ZXing Browser](https://github.com/zxing-js/browser) 0.2.1 (MIT) for reading barcodes. Both are copied into `vendor/`.
