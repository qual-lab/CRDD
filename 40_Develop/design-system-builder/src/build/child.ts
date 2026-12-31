/**
 * 製品ごとの子プロセスの入口。
 *
 * @responsibility 一つの製品の組立と生成だけを実行し、失敗した UI-ID と理由を親へ伝える。製品の間でモジュールを共有しない。
 * @trace ARCH-000003
 */
import { writeFileSync } from "node:fs";
import { must } from "../contracts/must.ts";
import { noticesOf, warnings, warningText } from "../contracts/notice.ts";
import { produceLibrary } from "./library.ts";
import { failed } from "./process.ts";
import { buildProduct, compose } from "./product.ts";

const [task, root, id, area, out] = process.argv.slice(2);
try {
  if (task === "product")
    writeFileSync(
      noticesOf(must(area), must(id)),
      JSON.stringify(
        await buildProduct(must(root), must(id), must(area), must(out)),
      ),
    );
  else if (task === "compose") {
    await compose(must(root), must(id), must(area));
    for (const w of warnings()) process.stderr.write(`${warningText(w)}\n`);
  } else if (task === "library")
    await produceLibrary(must(root), must(id), must(area), must(out));
  else throw Error(`子プロセスの指定が不正 ${task}`);
} catch (e) {
  process.stderr.write(
    failed(id ?? "") +
      (e instanceof Error ? (e.stack ?? e.message) : String(e)) +
      "\n",
  );
  process.exitCode = 1;
}
