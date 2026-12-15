/**
 * ai-adapter:unit:claude-structured-resultの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility Provider結果Envelopeの前段となる共通JSON解析の曖昧入力拒否を検証する。
 * @trace ERB-UT-032
 * @level UT
 * @scope claude、structured、result
 * @boundary ERB-UT-032=N/A: Provider結果の純粋解析・変換であり外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import test from "node:test";

import { parseUnambiguousJsonDocument } from "../../../src/provider/json.ts";

/**
 * 共通JSON解析の移管後も曖昧な入力を拒否することを検証する。
 *
 * @responsibility Provider固有Envelopeに依存しない構文拒否条件を固定する。
 * @trace ERB-UT-032
 * @precondition 入力は未信頼なJSON文字列である。
 * @stimulus 正常な入れ子と重複key、escape同値key、末尾データ、不正文法を渡す。
 * @observation 解析された値またはnullを観測する。
 * @oracle 正常値は保持し、曖昧・不正入力はnullとなる。
 * @cleanup N/A: 純粋解析で外部資源を作らない。
 * @boundary ERB-UT-032=N/A: AI Adapter内の純粋解析・変換。
 */
test("共通JSON解析はProviderに依存せず曖昧な構文を拒否する", () => {
  assert.deepEqual(
    parseUnambiguousJsonDocument(' {"items":[{"value":1},true,"x"]} \n'),
    { items: [{ value: 1 }, true, "x"] },
  );
  for (const raw of [
    '{"key":1,"key":2}',
    '{"key":1,"\\u006bey":2}',
    '{"nested":[{"key":1,"key":2}]}',
    '{"ok":true} trailing',
    '{"ok":true}{"other":false}',
    '{"key":1,}',
    "[1,]",
    '\uFEFF{"ok":true}',
    "",
  ]) {
    assert.equal(parseUnambiguousJsonDocument(raw), null);
  }
});

/**
 * 共通JSON解析が全JSON型・escapeを走査し、入れ子の重複keyと不完全tokenを拒否する。
 *
 * @responsibility 旧Probe解析経由で確認していたJSON構文条件を、解析関数そのものへ移して保持する。
 * @trace ERB-UT-032
 * @precondition 入力は未信頼なJSON文字列である。
 * @stimulus 全型・escape・Unicodeを含む文書、入れ子の重複key、不完全なstring・array・object・数値tokenを渡す。
 * @observation 解析された値またはnullと例外の有無。
 * @oracle 正常文書は値を保持し、入れ子重複と不完全tokenは例外なくnullとなる。
 * @cleanup N/A: 純粋解析で外部資源を作らない。
 * @boundary ERB-UT-032=N/A: AI Adapter内の純粋解析・変換。
 */
test("共通JSON解析は全型とescapeを走査し入れ子重複と不完全tokenを拒否する", () => {
  const document = {
    metadata: {
      emptyObject: {},
      values: [
        true,
        false,
        null,
        0,
        -125.5e2,
        [],
        "escaped\nvalue",
        "unicode-あ",
      ],
    },
    structured_output: { status: true },
  };
  assert.deepEqual(
    parseUnambiguousJsonDocument(JSON.stringify(document)),
    document,
  );
  assert.equal(
    parseUnambiguousJsonDocument('{"metadata":{"x":1,"x":2},"status":true}'),
    null,
  );
  for (const raw of [
    '"unterminated',
    '"bad\\q"',
    '"bad\\u12xz"',
    "[",
    "[1",
    "[1;2]",
    "{",
    "{x:1}",
    '{"x" 1}',
    '{"x":}',
    '{"x":1;"y":2}',
    '{"x":1',
    "-",
    ".1",
    "not-json",
  ]) {
    assert.doesNotThrow(() => parseUnambiguousJsonDocument(raw));
    assert.equal(parseUnambiguousJsonDocument(raw), null, raw);
  }
});

/**
 * 入れ子が深い文書でも例外を投げず、不正な文書として返すことを検証する。
 *
 * @responsibility 再帰走査の呼出しスタック超過を解析失敗へ閉じる。
 * @trace ERB-UT-032
 * @precondition 入力は未信頼なJSON文字列である。
 * @stimulus 呼出しスタックを超える深さの配列とobjectを渡す。
 * @observation 例外の有無と戻り値を観測する。
 * @oracle 例外を投げずnullを返す。
 * @cleanup N/A: 純粋解析で外部資源を作らない。
 * @boundary ERB-UT-032=N/A: AI Adapter内の純粋解析・変換。
 */
test("共通JSON解析は呼出しスタックを超える入れ子を例外にせず拒否する", () => {
  const depth = 200_000;
  for (const raw of [
    `${"[".repeat(depth)}${"]".repeat(depth)}`,
    `${'{"a":'.repeat(depth)}1${"}".repeat(depth)}`,
  ]) {
    assert.doesNotThrow(() => parseUnambiguousJsonDocument(raw));
    assert.equal(parseUnambiguousJsonDocument(raw), null);
  }
});
