/**
 * 全体の生成。
 *
 * @responsibility 一時の出力先へ作って検査し、すべて成立したときだけ出力フォルダーを入れ替える。途中で失敗したときは、前回の出力を残す。
 * @trace ARCH-000003
 */

import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { must } from "../contracts/must.ts";
import { gather, noticesOf, taken, type Warning } from "../contracts/notice.ts";
import { assetsOf } from "../registry/assets.ts";
import {
  type Collection,
  chainOf,
  collect,
  definitionsOf,
  type UI,
} from "../registry/collect.ts";
import { checkLinks } from "./links.ts";
import { checkSampleFolders } from "./sample-folder.ts";
import { buildViewer } from "./viewer.ts";
export type Options = {
  /** 対象のリポジトリの先頭 */ root: string /** 一つの UI だけを作り直す */;
  ui?: string /** 出力先（既定は 04_UI/Design_System） */;
  out?: string;
};
/** 実際の表記にそろえた場所。Windows では、同じファイルを大文字小文字の違う書き方で読むと別のモジュールになる。まだない場所は、実在する親でそろえる。 */
function actual(at: string): string {
  const full = resolve(at),
    up = dirname(full);
  if (existsSync(full)) return realpathSync.native(full);
  return up === full ? full : join(actual(up), basename(full));
}
const child = join(actual(import.meta.dirname), "child.ts");
function run(args: readonly string[]): Promise<void> {
  return new Promise((done, fail) => {
    const p = spawn(process.execPath, [child, ...args], {
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: true,
      }),
      errors: Buffer[] = [];
    p.stderr.on("data", (x: Buffer) => errors.push(x));
    p.once("error", fail);
    p.once("close", (code) => {
      if (code === 0) done();
      else
        fail(
          Error(
            Buffer.concat(errors).toString("utf8").trim() ||
              `子プロセスの失敗 ${code}`,
          ),
        );
    });
  });
}
/** 製品ごとの索引を一つにまとめる。UI の ID の順で、製品の名前では並べない。 */
function index(out: string): void {
  const products = readdirSync(join(out, "Products"))
    .map(
      (n) =>
        JSON.parse(
          readFileSync(join(out, "Products", n, "product.json"), "utf8"),
        ) as { id: string },
    )
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  writeFileSync(
    join(out, "index.js"),
    `window.visualIndex=${JSON.stringify({ products })};\n`,
  );
}
/** 製品の持ち分だけを消す。共有の素材は、他の製品が使うため残す。 */
function clear(out: string, c: Collection, id: string): void {
  const ui = must(c.uis.find((u) => u.id === id));
  for (const at of [
    `Products/${ui.namespace}`,
    `Trials/${id}`,
    `Screens/${id}`,
    ...c.screens.filter((s) => s.ui === id).map((s) => `Screens/${s.id}`),
  ])
    rmSync(join(out, at), { recursive: true, force: true });
}
/** 素材は製品の間で共有するため、製品ごとの子プロセスではなく、ここで一度だけ写す。 */
function copyAssets(uis: readonly UI[], out: string): void {
  for (const ui of uis)
    for (const a of assetsOf(ui))
      for (const f of [a.file, ...(a.notice ? [a.notice] : [])]) {
        const to = join(out, "Assets", ui.namespace, a.kind, f);
        mkdirSync(dirname(to), { recursive: true });
        cpSync(join(ui.dir, "Assets", a.kind, f), to);
      }
}
const generated = [
    "index.js",
    "Assets",
    "Products",
    "Screens",
    "Trials",
    "Viewer",
  ],
  /** OS がフォルダーに付ける管理用のファイル。内容として数えない。 */
  incidental = ["Thumbs.db", "desktop.ini", ".DS_Store"];
/** 出力先は丸ごと入れ替える。定義や、生成物ではない内容を消さないように、始める前に確かめる。 */
function replaceable(out: string, definitions: string): void {
  const inside = (from: string, to: string) => {
    const at = relative(from, to);
    return !at || !/^(?:\.\.(?:[\\/]|$)|[A-Za-z]:|[\\/])/.test(at);
  };
  if (inside(out, definitions) || inside(definitions, out))
    throw Error(`出力先が定義のフォルダーと重なる ${out}`);
  if (!existsSync(out)) return;
  if (!statSync(out).isDirectory())
    throw Error(`出力先がフォルダーではない ${out}`);
  const found = readdirSync(out).filter((f) => !incidental.includes(f)),
    other = found.filter((f) => !generated.includes(f)),
    made = ["index.js", "Viewer/viewer.js"].every((f) =>
      existsSync(join(out, f)),
    );
  if (other.length || (found.length && !made))
    throw Error(
      `出力先に、生成物ではない内容がある ${out} ${other.join("・") || "（前回の生成物ではない）"}`,
    );
}
export async function buildDesign({
  root: given,
  ui,
  out: to = join(given, "04_UI/Design_System"),
}: Options): Promise<{
  out: string;
  products: readonly string[];
  /** 生成は止めないが、確かめたい点。 */
  warnings: readonly Warning[];
}> {
  const root = actual(given),
    out = actual(to),
    definitions = actual(definitionsOf(root));
  checkSampleFolders(definitions);
  const c = collect(definitions),
    ids = ui ? [ui] : c.uis.map((u) => u.id),
    imported = new Set([...c.uis, ...c.parts].map((x) => dirname(x.dir)));
  imported.delete(definitions);
  for (const dir of imported) checkSampleFolders(dir);
  replaceable(out, definitions);
  if (ui) chainOf(c.uis, ui);
  if (!ids.length)
    throw Error(
      "生成する UI がない " +
        definitions +
        "（definition.ts を持つ UI が必要）",
    );
  const area = join(
      root,
      `.crdd-tmp/tmp/design-system-builder/${process.pid}-${Date.now()}`,
    ),
    next = join(area, "next");
  mkdirSync(next, { recursive: true });
  try {
    const partial = ui !== undefined && existsSync(join(out, "index.js"));
    if (partial) {
      cpSync(out, next, { recursive: true });
      clear(next, c, ui);
    }
    // すべての終了を待ち、失敗は製品の順にまとめて示す（先に終わったものだけを示すと、理由が実行のたびに変わる）。
    const failed = (
      await Promise.allSettled([
        ...(partial && existsSync(join(next, "Viewer/viewer.js"))
          ? []
          : [buildViewer(join(next, "Viewer"))]),
        ...ids.map((id) =>
          run(["product", definitions, id, join(area, "work"), next]),
        ),
      ])
    ).flatMap((r) =>
      r.status === "rejected"
        ? [r.reason instanceof Error ? r.reason.message : String(r.reason)]
        : [],
    );
    if (failed.length) throw Error(failed.join("\n"));
    // 定義を集めるときの注意は、子プロセスの側でも同じものが出る。
    taken();
    for (const id of ids)
      gather(
        JSON.parse(
          readFileSync(noticesOf(join(area, "work"), id), "utf8"),
        ) as readonly Warning[],
      );
    copyAssets([...new Set(ids.flatMap((id) => chainOf(c.uis, id)))], next);
    index(next);
    checkLinks(next, ["Products", "Trials", "Screens"]);
    swap(next, out, area);
    return { out, products: ids, warnings: taken() };
  } finally {
    // 作業領域の削除は成否を変えない。残ったときは、所在を知らせる。
    try {
      rmSync(area, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    } catch {
      process.stderr.write(`作業領域を消せなかった ${area}\n`);
    }
  }
}
function swap(next: string, out: string, area: string): void {
  const old = join(area, "old");
  mkdirSync(dirname(out), { recursive: true });
  if (existsSync(out)) renameSync(out, old);
  try {
    renameSync(next, out);
  } catch (e) {
    if (existsSync(old)) renameSync(old, out);
    throw e;
  }
}
