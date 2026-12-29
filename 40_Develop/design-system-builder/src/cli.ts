/**
 * コマンドの入口。
 *
 * @responsibility 引数を読み、生成または問い合わせを実行して結果を示す。
 * @trace ARCH-000003
 */
import { rmdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const usage =
  "使い方：crdd-design-system-builder build [--ui <UI-ID>] [--root <対象>] [--out <出力先>]\n　　　　crdd-design-system-builder describe --ui <UI-ID> [--root <対象>] [<ID> | <部品.Variant> [<ブランド/テーマ> [narrow] [coarse]]]";
export async function main(argv: readonly string[]): Promise<number> {
  const read = () =>
    parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        ui: { type: "string" },
        root: { type: "string" },
        out: { type: "string" },
      },
    });
  let parsed: ReturnType<typeof read>;
  try {
    parsed = read();
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n${usage}\n`);
    return 2;
  }
  const {
    positionals,
    values: { ui, root = process.cwd(), out },
  } = parsed;
  const [task, ...rest] = positionals;
  if (
    (ui !== undefined && !/^UI-\d{6}$/.test(ui)) ||
    !(task === "build" ? !rest.length : ui && !out && task === "describe")
  ) {
    process.stderr.write(`${usage}\n`);
    return 2;
  }
  if (task !== "build" && ui) {
    const at = resolve(root),
      area = join(
        at,
        ".crdd-tmp/tmp/design-system-builder/describe",
        String(process.pid),
      );
    try {
      const { definitionsOf } = await import("./registry/collect.ts");
      const { describeDesign } = await import("./build/describe.ts"),
        found = await describeDesign(definitionsOf(at), ui, area, rest);
      process.stdout.write(`${JSON.stringify(found, null, 1)}\n`);
      return 0;
    } catch (e) {
      process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
      return 1;
    } finally {
      rmSync(area, { recursive: true, force: true });
      // 同時に動くほかの実行が使っている間は、操作ごとのフォルダーを残す。
      try {
        rmdirSync(dirname(area));
      } catch (e) {
        if (
          !["ENOENT", "ENOTEMPTY", "EEXIST", "EBUSY", "EPERM"].includes(
            String((e as NodeJS.ErrnoException).code),
          )
        )
          process.stderr.write(`${String(e)}\n`);
      }
    }
  }
  const start = Date.now();
  try {
    const { buildDesign } = await import("./build/run.ts"),
      { warningText } = await import("./contracts/notice.ts"),
      done = await buildDesign({
        root: resolve(root),
        ...(ui ? { ui } : {}),
        ...(out ? { out: resolve(out) } : {}),
      });
    process.stdout.write(
      "生成 " +
        done.products.join("・") +
        " → " +
        done.out +
        "（" +
        ((Date.now() - start) / 1000).toFixed(1) +
        " 秒）\n" +
        (done.warnings.length
          ? `確かめたい点 ${done.warnings.length} 件（生成は続けた）\n${done.warnings.map((w) => `　${warningText(w)}\n`).join("")}`
          : ""),
    );
    return 0;
  } catch (e) {
    process.stderr.write(
      "生成に失敗（前回の出力はそのまま）\n" +
        (e instanceof Error ? e.message : String(e)) +
        "\n",
    );
    return 1;
  }
}
