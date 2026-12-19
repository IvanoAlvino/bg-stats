import test from "node:test";
import assert from "node:assert/strict";
import { sortRows, startsDescending } from "../src/domain/sort.ts";

const rows = [
  { name: "b", n: 2 },
  { name: "a", n: undefined },
  { name: "C", n: 10 },
  { name: "d", n: 2 },
];
const names = (list) => list.map((r) => r.name).join("");

test("numbers sort by value and a row without a value is last in both orders", () => {
  assert.equal(names(sortRows(rows, (r) => r.n, false)), "bdCa");
  assert.equal(names(sortRows(rows, (r) => r.n, true)), "Cbda");
});
test("text sorts without case, and equal values keep their order", () => {
  assert.equal(names(sortRows(rows, (r) => r.name, false)), "abCd");
  assert.equal(names(sortRows(rows, (r) => r.name, true)), "dCba");
  assert.equal(names(sortRows(rows, () => 1, true)), "baCd");
});
test("text with numbers sorts in the natural order", () => {
  const seats = ["Seat 10", "Seat 2", "Seat 1"];
  assert.deepEqual(
    sortRows(seats, (s) => s, false),
    ["Seat 1", "Seat 2", "Seat 10"],
  );
});
test("a number column starts with the highest value, a text column with A", () => {
  assert.equal(
    startsDescending(rows, (r) => r.n),
    true,
  );
  assert.equal(
    startsDescending(rows, (r) => r.name),
    false,
  );
  assert.equal(
    startsDescending([{ n: undefined }], (r) => r.n),
    false,
  );
});
test("the source rows do not change", () => {
  sortRows(rows, (r) => r.n, true);
  assert.equal(names(rows), "baCd");
});
