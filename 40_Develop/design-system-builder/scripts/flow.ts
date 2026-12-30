/**
 * 画面ごとの、画面遷移の抽出にかかった量と、打ち切った理由の一覧。
 *
 * @responsibility 生成と同じ抽出を動かし、画面ごとの時間・状態・構成木の数と、追いきれなかった理由を表で示す。生成物は変えない。
 * @trace ARCH-000003
 */
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { flowBook } from "../src/build/flow.ts";
import { prepare } from "../src/build/prepare.ts";
import { openArea, workBase } from "../src/build/work-area.ts";
import { must } from "../src/contracts/must.ts";
import type { Explored } from "../src/flow/explore.ts";
import { register } from "../src/registry/hooks.ts";
import { usageOf } from "../src/registry/usage.ts";

/** 同じ理由は、件数を付けて一つにまとめる。 */
function reasons({ short, stuck }: Explored): string {
  const count = new Map<string, number>();
  for (const { reason } of stuck)
    count.set(reason, (count.get(reason) ?? 0) + 1);
  return (
    [
      ...(short ? [`画面全体：${short}`] : []),
      ...[...count].map(([x, n]) => `操作 ${n} 件：${x}`),
    ].join("、") || "なし"
  );
}
async function measure(root: string, ui: string): Promise<void> {
  const area = openArea(workBase(root), "flow");
  try {
    const context = prepare(join(root, "04_UI/Definitions"), ui, area.dir);
    register(context.modules);
    const { logical } = await import("../src/registry/logical.ts"),
      { strings } = await import(
        pathToFileURL(must(context.modules["@product/strings"])).href
      ),
      { product } = context,
      { definitions } = logical;
    const row = (cells: readonly unknown[]) =>
      console.log(`| ${cells.join(" | ")} |`);
    row([
      "画面",
      "時間（秒）",
      "状態",
      "操作の結果",
      "構成木の生成",
      "初めからのやり直し",
      "打ち切りの理由",
    ]);
    row(Array(7).fill("---"));
    flowBook(
      product,
      definitions,
      usageOf(product, definitions),
      strings,
      (x) =>
        row([
          x.root.id,
          x.cost.seconds.toFixed(2),
          x.points.length,
          x.steps.length,
          x.cost.trees,
          x.cost.restarted ? "あり" : "なし",
          reasons(x),
        ]),
    );
  } finally {
    area.close();
  }
}
const [ui, ...rest] = process.argv.slice(2);
if (!/^UI-\d{6}$/.test(ui ?? "")) {
  console.error("使い方: npm run flow -- <UI-ID> [--root <リポジトリ>]");
  process.exitCode = 2;
} else
  await measure(
    resolve(
      rest[0] === "--root"
        ? must(rest[1])
        : join(import.meta.dirname, "../../.."),
    ),
    must(ui),
  );
