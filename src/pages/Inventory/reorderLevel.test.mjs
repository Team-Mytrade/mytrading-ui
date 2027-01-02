import assert from "node:assert/strict";
import test from "node:test";
import { parseReorderLevel } from "./reorderLevel.ts";

for (const [input, expected] of [
  ["", null], ["  ", null], ["0", 0], ["5", 5], [" 007 ", 7],
  ["9007199254740991", Number.MAX_SAFE_INTEGER],
  ["9007199254740992", undefined], ["9007199254740993", undefined],
  ["1.0000000000000001", undefined], ["1.5", undefined],
  ["-1", undefined], ["1e3", undefined], ["abc", undefined],
]) {
  test(`reorder level ${JSON.stringify(input)}`, () => {
    assert.equal(parseReorderLevel(input), expected);
  });
}
