/**
 * 画面ごとの、画面遷移の抽出にかかった量と、読み取れなかった所の一覧。
 *
 * @responsibility 生成と同じ抽出を動かし、画面ごとの時間・場面・移動・区分ごとの数と、読めなかった理由を表で示す。生成物は変えない。
 * @trace ARCH-000003
 */
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { flowBook } from "../src/build/flow.ts";
import { prepare } from "../src/build/prepare.ts";
import { openArea, workBase } from "../src/build/work-area.ts";
import { must } from "../src/contracts/must.ts";
import { register } from "../src/registry/hooks.ts";
import { usageOf } from "../src/registry/usage.ts";

const grades = {
  certain: "確定",
  conditional: "条件付き",
  candidate: "候補",
  outside: "外部決定",
  unresolved: "未解決",
} as const;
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
      { definitions } = logical,
      row = (cells: readonly unknown[]) =>
        console.log(`| ${cells.join(" | ")} |`),
      heads = [
        "画面",
        "時間（ミリ秒）",
        "場面",
        "規則",
        "移動",
        ...Object.values(grades),
        "読めなかった所",
      ],
      start = performance.now();
    row(heads);
    row(heads.map(() => "---"));
    flowBook(
      { product, definitions, usage: usageOf(product, definitions), strings },
      ({ flow, seconds }) =>
        row([
          flow.id,
          Math.round(seconds * 1000),
          flow.scenes.length,
          flow.rules.length,
          flow.moves.length,
          ...Object.keys(grades).map(
            (g) => flow.moves.filter((m) => m.grade === g).length,
          ),
          flow.unresolved.map((x) => `${x.at}：${x.reason}`).join("、") ||
            "なし",
        ]),
    );
    console.log(
      `\n合計 ${((performance.now() - start) / 1000).toFixed(2)} 秒、最大メモリ ${Math.round(process.resourceUsage().maxRSS / 1024)} MiB`,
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
