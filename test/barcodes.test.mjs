import test from "node:test";
import assert from "node:assert/strict";
import { cleanBarcode, onceUntilGone } from "../src/barcodes.js";

test("accepts real barcodes and treats 12 and 13 digits as the same product", () => {
  assert.equal(cleanBarcode("0061362434759"), "0061362434759"); // the tuna in our sources
  assert.equal(cleanBarcode("061362434759"), "0061362434759");
  assert.equal(cleanBarcode(" 0 61362-43475 9 "), "0061362434759");
  assert.equal(cleanBarcode("96385074"), "96385074");
});

test("rejects typing mistakes", () => {
  for (const bad of ["0061362434758", "0061362434795", "123", "", "hello", "00613624347591"]) assert.equal(cleanBarcode(bad), null, bad);
});

test("counts a package once while it stays in view, and again after it leaves", () => {
  const isNew = onceUntilGone(2000);
  assert.equal(isNew("A", 0), true);
  assert.equal(isNew("A", 1500), false);
  assert.equal(isNew("A", 3000), false); // still in view: seen 1.5 seconds ago
  assert.equal(isNew("B", 3100), true);
  assert.equal(isNew("B", 5200), true);
});
