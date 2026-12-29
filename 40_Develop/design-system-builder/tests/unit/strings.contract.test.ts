/**
 * @packageDocumentation
 * @responsibility 文言の解決の順・翻訳の数え方・引数・翻訳用の一覧を、製品の定義なしで確かめる。
 * @trace ERB-UT-055
 * @level UT
 * @scope contracts/strings と registry/string-index
 * @boundary 同じプロセスの中だけ。ファイル・ブラウザーは使わない
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  type Dictionary,
  fillString,
  resolveString,
  type StringEntry,
  type Strings,
  stringState,
  textWrong,
} from "../../src/contracts/strings.ts";
import { translationSheet } from "../../src/registry/string-index.ts";
const entry = (
    owner: string,
    draft: string,
    parameters: StringEntry["parameters"] = {},
  ): StringEntry => ({
    owner,
    namespace: owner,
    file: `${owner}.json`,
    draft,
    description: `${draft}の意味`,
    parameters,
  }),
  words = (
    owner: string,
    locale: string,
    texts: Record<string, string>,
    brand = "nova",
  ): Dictionary => ({
    owner,
    namespace: owner,
    brand,
    locale,
    file: `${owner}/${brand}/${locale}`,
    texts,
  }),
  made = (dictionaries: readonly Dictionary[]): Strings => ({
    owner: "Shop",
    entries: {
      "Base.Close": entry("Base", "閉じる"),
      "Shop.Buy": entry("Shop", "買う"),
      "Shop.Left": entry("Shop", "残り {count} 個", {
        count: { type: "number" },
      }),
    },
    dictionaries,
    locales: { nova: ["ja-JP", "en-US"] },
    defaultLocale: "ja-JP",
  }),
  ja = { brand: "nova", locale: "ja-JP" };
describe("解決の順", () => {
  const all = made([
    words("Base", "ja-JP", { "Base.Close": "とじる" }),
    words("Base", "en-US", { "Base.Close": "Close" }),
    words("Shop", "ja-JP", { "Shop.Buy": "購入" }),
  ]);
  test("直接・継承・仮文言を区別し、ほかのロケールの訳を通らない", () => {
    assert.deepEqual(
      ["Shop.Buy", "Base.Close", "Shop.Left"].map((id) => {
        const { text, source } = resolveString(all, ja, id);
        return [text, source];
      }),
      [
        ["購入", "Direct"],
        ["とじる", "Inherited"],
        ["残り {count} 個", "Draft"],
      ],
    );
    assert.deepEqual(
      resolveString(all, { brand: "nova", locale: "fr-FR" }, "Base.Close"),
      { text: "閉じる", source: "Draft" },
    );
    assert.equal(
      resolveString(all, { ...ja, brand: "other" }, "Shop.Buy").source,
      "Draft",
    );
  });
  test("製品の上書きは同じロケールだけに効き、外すと継承へ戻る", () => {
    const own = made([
      ...all.dictionaries,
      words("Shop", "ja-JP", { "Base.Close": "終える" }),
    ]);
    assert.deepEqual(
      [ja, { brand: "nova", locale: "en-US" }].map((at) => {
        const { text, source } = resolveString(own, at, "Base.Close");
        return [text, source];
      }),
      [
        ["終える", "Override"],
        ["Close", "Inherited"],
      ],
    );
    assert.equal(resolveString(all, ja, "Base.Close").source, "Inherited");
  });
  test("定義のない意味 ID は止める", () => {
    for (const id of ["Shop.None", "constructor"])
      assert.throws(() => resolveString(all, ja, id), /意味 ID の定義がない/);
  });
  test("意味 ID を一度だけ数え、仮文言と同じ文の登録も翻訳済みにする", () => {
    assert.deepEqual(stringState(all, ja), {
      total: 3,
      translated: 2,
      untranslated: ["Shop.Left"],
    });
    const same = made([
      ...all.dictionaries,
      words("Shop", "ja-JP", {
        "Shop.Left": "残り {count} 個",
        "Base.Close": "終える",
      }),
    ]);
    assert.equal(stringState(same, ja).translated, 3);
    assert.deepEqual(stringState(all, ja, []), {
      total: 0,
      translated: 0,
      untranslated: [],
    });
  });
});
describe("引数", () => {
  test("数・文字・並びを埋め、値を文の一部として読み直さない", () => {
    assert.equal(
      fillString("{a}／{b}", { a: "{b}", b: 12000 }, "ja-JP"),
      "{b}／12000",
    );
    for (const [locale, text] of [
      ["ja-JP", "甲、乙、丙"],
      ["en-US", "甲, 乙, and 丙"],
    ] as const)
      assert.equal(fillString("{x}", { x: ["甲", "乙", "丙"] }, locale), text);
  });
  test("過不足・空白・波括弧の書き間違いを示す", () => {
    for (const [text, why] of [
      ["残り", /使っていない引数 count/],
      ["{count} {size}", /宣言のない引数 size/],
      ["  ", /空白だけ/],
      ["{ count }", /波括弧/],
      [3, /文字で書く/],
    ] as const)
      assert.match(textWrong(text, { count: 1 }) ?? "", why);
    assert.equal(textWrong("残り {count}", { count: 1 }), undefined);
  });
});
test("翻訳用の一覧は、式として読まれる書き出しと区切りを文字のまま渡す", () => {
  const strings = made([words("Shop", "ja-JP", { "Shop.Buy": '=1,"2"' })]),
    sheet = translationSheet(
      {
        strings,
        names: { "SCR-1": "棚" },
        rows: Object.entries(strings.entries).map(([id, e]) => ({
          ...e,
          id,
          routes: [],
          uses:
            id === "Shop.Buy"
              ? [
                  {
                    owner: "SCR-1",
                    at: "Buy label",
                    kind: "composition",
                    when: "open",
                  },
                ]
              : [],
        })),
        review: { unused: [], same: [], near: [], literals: [] },
      },
      ja,
    ).split("\r\n");
  assert.equal(sheet.length, 5);
  assert.match(
    sheet[2] ?? "",
    /^"Shop\.Buy","Shop","買う","'=1,""2""","翻訳済み（直接）".*"SCR-1 棚 Buy label（open）"$/,
  );
  assert.match(sheet[3] ?? "", /"","未翻訳（仮文言）"/);
});
