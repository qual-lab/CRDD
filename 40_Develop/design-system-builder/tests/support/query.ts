/**
 * @packageDocumentation
 * @responsibility 新しいプロセスで共通の TypeScript の関数だけを呼び、一覧・全 ID の構成と利用関係と、全 Variant の値の要約を一つの JSON に書く。値は一件ずつ検査し、選んだ件だけを実値で返す。ほかの描画先が同じ情報を直接読むときの、最小の利用例を兼ねる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 共通の問い合わせの利用例
 * @boundary 引数は Definitions のフォルダー・UI の ID・作業用のフォルダー・結果のファイル・実値で返す件
 */
import { writeFileSync } from "node:fs";
import { openDesign } from "../../src/build/describe.ts";
import { must } from "../../src/contracts/must.ts";
import { type Described, flaws, type Summary, summarize } from "./summary.ts";
const [definitions, ui, work, out, ...picked] = process.argv.slice(2),
  // 定義を集めて参照先を登録するのは、ここの一度だけ。続く問い合わせは、同じ収集と利用関係を使う。
  design = await openDesign(must(definitions), must(ui), must(work)),
  wanted = new Set(picked),
  values: Record<string, Described> = {},
  summaries: Record<string, Summary> = {},
  wrong: string[] = [];
for (const { ref, at, narrow, coarse } of design.cases()) {
  const key = [
      ref,
      at,
      ...(narrow ? ["narrow"] : []),
      ...(coarse ? ["coarse"] : []),
    ].join(" "),
    found = design.values(ref, at, { narrow, coarse }) as Described;
  summaries[key] = summarize(found);
  wrong.push(...flaws(key, found));
  if (wanted.has(key)) values[key] = found;
}
const subjects: Record<string, unknown> = {};
for (const id of await design.ids()) subjects[id] = await design.structure(id);
writeFileSync(
  must(out),
  JSON.stringify({
    list: design.list(),
    subjects,
    summaries,
    flaws: wrong,
    values,
    // 画面の下地など、部品の属性ではない共通の Token。環境ごとに解決した値を持つ。
    tokens: design.tokens(),
  }),
);
