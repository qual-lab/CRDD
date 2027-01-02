/**
 * @packageDocumentation
 * @responsibility 大文字・小文字をそろえても文字の数が変わらず、数の変わる文字を含む文でも、ほかの文字が見つかり、位置が元の文と合うことを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 照合のための文字のそろえ方
 * @boundary 純粋な関数
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { foldCase } from "../../src/contracts/fold.ts";

test("大文字・小文字をそろえ、二度そろえても変わらない", () => {
  for (const text of ["", "Foo BAR", "ＡＢＣ 行", "ΣΑΣ", "𐐀x", "İSTANBUL"])
    assert.equal(foldCase(foldCase(text)), foldCase(text), text);
  assert.equal(foldCase("Foo BAR"), "foo bar");
  assert.ok(foldCase("ΟΔΟΣΑ").includes(foldCase("ΟΔΟΣ")));
});
test("小文字にすると数の変わる文字があっても、行の全体を探せて、位置が元の文と合う", () => {
  const text = "const İl = İD + Foo";
  assert.notEqual(text.toLowerCase().length, text.length);
  assert.equal(foldCase(text).length, text.length);
  for (const word of ["foo", "İd", "İ"]) {
    const at = foldCase(text).indexOf(foldCase(word));
    assert.equal(
      foldCase(text.slice(at, at + word.length)),
      foldCase(word),
      word,
    );
    assert.ok(at >= 0, word);
  }
});
