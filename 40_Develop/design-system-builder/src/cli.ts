/**
 * コマンドの入口。
 *
 * @responsibility 引数を読み、生成または問い合わせを実行して結果を示す。
 * @trace ARCH-000003
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { interrupted, stoppable } from "./build/interrupt.ts";

const usage =
  "使い方：crdd-design-system-builder build [--ui <UI-ID>] [--root <対象>] [--out <出力先>]\n　　　　crdd-design-system-builder library --ui <UI-ID> --out <製品の中の出力先> [--root <対象>]\n　　　　crdd-design-system-builder describe --ui <UI-ID> [--root <対象>] [<ID> | <部品.Variant> [<ブランド/テーマ> [narrow] [coarse]]]";
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));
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
    !(task === "build"
      ? !rest.length
      : task === "library"
        ? ui && out && !rest.length
        : ui && !out && task === "describe")
  ) {
    process.stderr.write(`${usage}\n`);
    return 2;
  }
  if (task === "describe" && ui) {
    const at = resolve(root),
      { openArea, workBase } = await import("./build/work-area.ts"),
      { signal, release } = stoppable(),
      area = openArea(workBase(at), "describe");
    // 問い合わせは子プロセスを持たず、途中で止める所もないため、領域を消してすぐに終わる。
    signal.addEventListener("abort", () => {
      area.close();
      process.exit(interrupted);
    });
    try {
      const { definitionsOf } = await import("./registry/collect.ts"),
        { openDesign } = await import("./build/describe.ts"),
        design = await openDesign(definitionsOf(at), ui, area.dir);
      process.stdout.write(
        `${JSON.stringify(await design.describe(rest), null, 1)}\n`,
      );
      return 0;
    } catch (e) {
      process.stderr.write(`${said(e)}\n`);
      return 1;
    } finally {
      area.close();
      release();
    }
  }
  const start = Date.now(),
    { buildDesign, buildLibrary, outputOf } = await import("./build/run.ts"),
    { OutputError, placesOf } = await import("./build/output.ts"),
    { warningText } = await import("./contracts/notice.ts"),
    { signal, release } = stoppable(),
    options = {
      root: resolve(root),
      signal,
      ...(ui ? { ui } : {}),
      ...(out ? { out: resolve(out) } : {}),
    };
  try {
    if (task === "library" && ui && out) {
      const made = await buildLibrary({ ...options, ui, out: resolve(out) });
      process.stdout.write(
        `生成 ${ui} の UI-lib → ${made.out}（${((Date.now() - start) / 1000).toFixed(1)} 秒）\n`,
      );
      return 0;
    }
    const done = await buildDesign(options);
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
    // 前回の出力の所在は、確かめられたときだけ伝える。
    const outcome =
        e instanceof OutputError
          ? e.outcome
          : existsSync(outputOf(options))
            ? "前回の出力はそのまま"
            : "",
      places = e instanceof OutputError ? "" : placesOf(outputOf(options));
    process.stderr.write(
      (signal.aborted ? "生成を中止した" : "生成に失敗") +
        (outcome && `（${outcome}）`) +
        (signal.aborted && !(e instanceof OutputError) ? "" : `\n${said(e)}`) +
        (places && `\n${places}`) +
        "\n",
    );
    return signal.aborted ? interrupted : 1;
  } finally {
    release();
  }
}
