import assert from "node:assert/strict";
import test from "node:test";
import { draftFields, draftValues } from "./photoDraft.js";

test("draft text preserves whitespace, line breaks and cleared fields", () => {
  const input = { title: "  Unfinished  ", description: "Line 1\n\n", collection: "", metadata: { iso: 400 } };
  const result = draftValues("journal", input);
  assert.deepEqual(result, { title: "  Unfinished  ", collection: "", location: "", description: "Line 1\n\n" });
  assert.equal(input.title, "  Unfinished  ");
  assert.notEqual(result, input);
});

test("recipe drafts retain zero and signs without claiming EXIF provenance", () => {
  const result = draftValues("recipe", { color: "0", wbShift: "+2, -3", source: "exif", gps: "private" });
  assert.equal(result.color, "0");
  assert.equal(result.wbShift, "+2, -3");
  assert.equal(result.source, undefined);
  assert.equal(result.gps, undefined);
});

test("rejects unknown draft kinds and malformed values", () => {
  for (const kind of ["originals", "__proto__", undefined]) assert.throws(() => draftValues(kind, {}));
  for (const values of [null, [], "text", 42]) assert.throws(() => draftValues("journal", values));
});

for (const kind of ["journal", "recipe"]) {
  test(`${kind} validates every field before storage without truncating drafts`, () => {
    for (const { key, maxLength = 80 } of draftFields(kind)) {
      assert.equal(draftValues(kind, { [key]: "a".repeat(maxLength) })[key].length, maxLength);
      assert.throws(() => draftValues(kind, { [key]: "a".repeat(maxLength + 1) }));
      assert.throws(() => draftValues(kind, { [key]: 1 }));
    }
  });
}
