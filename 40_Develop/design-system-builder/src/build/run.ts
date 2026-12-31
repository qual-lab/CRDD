/**
 * 全体の生成。
 *
 * @responsibility 一時の出力先へ作って検査し、すべて成立したときだけ出力フォルダーを入れ替える。途中で失敗したときは、前回の出力を残す。
 * @trace ARCH-000003
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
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
import { checkLibrary } from "./library.ts";
import { limited } from "./limited.ts";
import { checkLinks } from "./links.ts";
import {
  checkRetired,
  incidental,
  replaceOutput,
  retiredOf,
  vacant,
  versionOf,
} from "./output.ts";
import { failed, runNode } from "./process.ts";
import { checkSampleFolders } from "./sample-folder.ts";
import { buildViewer } from "./viewer.ts";
import { openArea, workBase } from "./work-area.ts";

export type Options = {
  /** 対象のリポジトリの先頭 */ root: string /** 一つの UI だけを作り直す */;
  ui?: string /** 出力先（既定は 04_UI/Design_System） */;
  out?: string;
  /** 中止の合図。動いている子プロセスを終わらせ、後始末をしてから失敗を返す。 */
  signal?: AbortSignal;
};
/** 実際の表記にそろえた場所。Windows では、同じファイルを大文字小文字の違う書き方で読むと別のモジュールになる。まだない場所は、実在する親でそろえる。 */
function actual(at: string): string {
  const full = resolve(at),
    up = dirname(full);
  if (existsSync(full)) return realpathSync.native(full);
  return up === full ? full : join(actual(up), basename(full));
}
const child = join(actual(import.meta.dirname), "child.ts");
/** 使い終えた値を片付け始める大きさ（MB）。指定しないと、機器の持つメモリに応じて、不要な値を抱えたまま膨らむ。呼ぶ側が環境変数 NODE_OPTIONS で決めていれば、それに従う。 */
const memory = /--max[-_]old[-_]space[-_]size/.test(
  process.env.NODE_OPTIONS ?? "",
)
  ? []
  : ["--max-old-space-size=1536"];
/** 製品の子プロセスを動かす。理由を伝えずに異常終了したときは、どの製品かと、分かる対処を添える。 */
async function run(
  id: string,
  args: readonly string[],
  signal?: AbortSignal,
): Promise<void> {
  const { code, error } = await runNode(
    [...memory, child, ...args],
    signal ? { signal } : {},
  );
  signal?.throwIfAborted();
  if (!code) return;
  throw Error(
    [
      ...(error.includes(failed(id))
        ? []
        : [`${failed(id)}子プロセスの異常終了（終了値 ${code}）`]),
      // プロセスごと落ちることも、中のスレッドだけが落ちて子が理由を伝えることもある。
      ...(/heap out of memory|ERR_WORKER_OUT_OF_MEMORY/.test(error)
        ? [
            "メモリの上限に達した。環境変数 NODE_OPTIONS=--max-old-space-size=<MB> で上限を増やす",
          ]
        : []),
      error,
    ].join("\n"),
  );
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
/** 作り直すもの（製品の持ち分と閲覧画面）だけを消す。共有の素材は、他の製品が使うため残す。 */
function clear(out: string, c: Collection, id: string): void {
  const ui = must(c.uis.find((u) => u.id === id));
  for (const at of [
    "Viewer",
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
];
/** 同時に動かす、製品と閲覧画面の生成の数。製品の子プロセスは、画面の束をさらに並べて作る。 */
const together = 3;
/** 出力先。指定がなければ、対象のリポジトリの既定の場所。 */
export const outputOf = ({ root, out }: Options): string =>
  actual(out ?? join(root, "04_UI/Design_System"));
/** 出力先は丸ごと入れ替えるため、定義のフォルダーと重ねない。 */
function apart(out: string, definitions: string): void {
  const inside = (from: string, to: string) => {
    const at = relative(from, to);
    return !at || !/^(?:\.\.(?:[\\/]|$)|[A-Za-z]:|[\\/])/.test(at);
  };
  if (inside(out, definitions) || inside(definitions, out))
    throw Error(`出力先が定義のフォルダーと重なる ${out}`);
}
/** 定義や、生成物ではない内容を消さないように、始める前に確かめる。 */
function replaceable(out: string, definitions: string): void {
  apart(out, definitions);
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
export async function buildDesign(options: Options): Promise<{
  out: string;
  products: readonly string[];
  /** 生成は止めないが、確かめたい点。 */
  warnings: readonly Warning[];
}> {
  const { ui, signal } = options,
    root = actual(options.root),
    out = outputOf(options),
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
  checkRetired(out);
  for (const x of retiredOf(out))
    process.stderr.write(
      `以前の差し替えの旧版が残っている。中を確かめ、不要なら消す ${x}\n`,
    );
  const seen = versionOf(out),
    area = openArea(workBase(root), "build"),
    next = join(area.dir, "next"),
    work = join(area.dir, "work");
  try {
    mkdirSync(next);
    // 前回の出力の有無は、控えた版だけで決める。もう一度見に行くと、別の生成の差し替えの途中を「なし」と読み得る。
    const partial = ui !== undefined && seen !== "" && seen !== vacant;
    if (partial) {
      cpSync(out, next, { recursive: true });
      clear(next, c, ui);
    }
    await limited(together, [
      // 閲覧画面は、いまの版で毎回作る。前回のものを残すと、作り直したページと版が食い違う。
      () => buildViewer(join(next, "Viewer")),
      ...ids.map(
        (id) => () => run(id, ["product", definitions, id, work, next], signal),
      ),
    ]);
    signal?.throwIfAborted();
    // 定義を集めるときの注意は、子プロセスの側でも同じものが出る。
    taken();
    for (const id of ids)
      gather(
        JSON.parse(
          readFileSync(noticesOf(work, id), "utf8"),
        ) as readonly Warning[],
      );
    copyAssets([...new Set(ids.flatMap((id) => chainOf(c.uis, id)))], next);
    index(next);
    checkLinks(next, ["Products", "Trials", "Screens"]);
    replaceOutput(next, out, seen);
    return { out, products: ids, warnings: taken() };
  } catch (e) {
    area.protect(e);
    throw e;
  } finally {
    area.close();
  }
}
/** 一つの UI の UI-lib を作り、出力先を入れ替える。出力先は、呼ぶ側が必ず決める。 */
export async function buildLibrary({
  signal,
  ui,
  ...options
}: Required<Pick<Options, "root" | "ui" | "out">> &
  Pick<Options, "signal">): Promise<{ out: string }> {
  const root = actual(options.root),
    out = actual(options.out),
    definitions = actual(definitionsOf(root));
  checkSampleFolders(definitions);
  chainOf(collect(definitions).uis, ui);
  apart(out, definitions);
  checkRetired(out);
  // 版を控えてから中身を確かめる。間に手で変えられたら、差し替えの照合が止める。
  const seen = versionOf(out);
  checkLibrary(out, ui);
  const area = openArea(workBase(root), "library"),
    next = join(area.dir, "next");
  try {
    mkdirSync(next);
    await run(
      ui,
      ["library", definitions, ui, join(area.dir, "work"), next],
      signal,
    );
    signal?.throwIfAborted();
    replaceOutput(next, out, seen);
    return { out };
  } catch (e) {
    area.protect(e);
    throw e;
  } finally {
    area.close();
  }
}
