/**
 * 出力フォルダーの差し替え。
 *
 * @responsibility 新版を置く前に旧版を出力先の隣へ退避し、失敗したら戻す。戻せないときは旧版を残し、場所と戻し方を伝える。生成の途中で別の生成が更新した出力は、差し替えない。
 * @trace ARCH-000003
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

/** OS がフォルダーに付ける管理用のファイル。内容として数えない。 */
export const incidental: readonly string[] = [
  "Thumbs.db",
  "desktop.ini",
  ".DS_Store",
];
/** 差し替えの失敗。outcome は、前回の出力が今どこにあるか。確かめたことだけを書く。 */
export class OutputError extends Error {
  readonly outcome: string;
  constructor(outcome: string, lines: readonly string[]) {
    super(lines.join("\n"));
    this.outcome = outcome;
  }
}
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const vacant = "vacant";
/** 出力の版。中のファイルの名前・大きさ・更新時刻から決まり、フォルダーの名前を変えても替わらない。出力がなければ空、中身のないフォルダーなら vacant。 */
export function versionOf(dir: string): string {
  if (!existsSync(dir)) return "";
  const files = readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => !e.isDirectory() && !incidental.includes(e.name))
    .map((e) => join(e.parentPath, e.name))
    .sort();
  if (!files.length) return vacant;
  const hash = createHash("sha256");
  for (const e of files) {
    const { size, mtimeMs } = statSync(e);
    hash.update(`${e.slice(dir.length)}\n${size} ${mtimeMs}\n`);
  }
  return hash.digest("hex");
}
const mark = ".previous-";
/** 名前の終わりに記した、退避した時刻。先頭はプロセスの番号で、順には使えない。 */
const retiredAt = (name: string) => Number(/-(\d+)$/.exec(name)?.[1] ?? 0);
/** 出力先の隣に残っている旧版。途中で終わった差し替えか、消せなかった旧版である。新しい順に返す。 */
export function retiredOf(out: string): string[] {
  const at = dirname(out);
  return existsSync(at)
    ? readdirSync(at)
        .filter((n) => n.startsWith(basename(out) + mark))
        .sort((a, b) => retiredAt(b) - retiredAt(a))
        .map((n) => join(at, n))
    : [];
}
const recovery = (out: string) =>
  `戻し方：公開先に何もないことを確かめ、退避先のフォルダーの名前を「${basename(out)}」に変える。公開先を開いているプログラムがあれば、先に閉じる`;
/** 公開先に出力がなく、退避した旧版だけがあるときの、場所と戻し方。そうでなければ空。 */
export function placesOf(out: string): string {
  const left = retiredOf(out);
  if (!left.length || existsSync(out)) return "";
  return [
    `公開先 ${out}`,
    ...left.map(
      (x, i) => `退避先${left.length > 1 && !i ? "（最も新しい）" : ""} ${x}`,
    ),
    recovery(out),
    "ほかの生成が差し替えている途中なら、終わってからやり直す",
  ].join("\n");
}
/** 出力がなく、退避した旧版だけがあるときは、作り始める前に止める。一部だけの出力で、旧版の代わりをさせない。 */
export function checkRetired(out: string): void {
  const at = placesOf(out);
  if (at)
    throw new OutputError("公開先に出力がなく、旧版が退避先に残っている", [at]);
}
/** ウイルス対策・索引などが一時的に開いているだけのことがあるため、少し待ってやり直す。 */
function move(from: string, to: string): void {
  for (let turn = 1; ; turn++)
    try {
      renameSync(from, to);
      return;
    } catch (e) {
      const { code } = e as NodeJS.ErrnoException;
      if (turn === 10 || !["EPERM", "EBUSY", "EACCES"].includes(code ?? ""))
        throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
}
const unchanged = "前回の出力はそのまま";
const overtaken = (out: string) =>
  new OutputError("出力は、先に終わった別の生成のもの", [
    `生成している間に、出力を別の生成が先に更新した ${out}`,
    "先の更新を取り消さないよう、差し替えなかった。もう一度実行する",
  ]);
/** seen は、旧版を読む前に versionOf で控えた版。空なら、出力がなかった。 */
export function replaceOutput(next: string, out: string, seen: string): void {
  mkdirSync(dirname(out), { recursive: true });
  if (!seen) {
    // 始めるときになかったのが、別の生成の差し替えの途中だったのかもしれない。
    checkRetired(out);
    if (existsSync(out)) throw overtaken(out);
    move(next, out);
    return;
  }
  const kept = `${out}${mark}${process.pid}-${Date.now()}`;
  try {
    move(out, kept);
  } catch (e) {
    checkRetired(out);
    if (!existsSync(out))
      throw new OutputError("公開先に出力がない", [
        `生成している間に、前回の出力がなくなった ${out}`,
        "差し替えなかった。もう一度実行する",
      ]);
    throw versionOf(out) === seen
      ? new OutputError(unchanged, [`旧版を退避できない ${out}`, said(e)])
      : overtaken(out);
  }
  let why: unknown;
  // 退避した後は、ほかの生成が触れない。照合と差し替えの間に更新が入ることはない。
  try {
    if (versionOf(kept) !== seen) why = overtaken(out);
    else move(next, out);
  } catch (e) {
    why = e;
  }
  if (why === undefined) {
    discard(kept);
    return;
  }
  const late = why instanceof OutputError;
  try {
    move(kept, out);
  } catch (e) {
    throw new OutputError(
      existsSync(kept)
        ? "公開先に戻せなかった。旧版は退避先に残っている"
        : "公開先に戻せなかった。旧版の場所を確かめられない",
      [
        `公開先 ${out}`,
        `退避先 ${kept}`,
        `${late ? "差し替えなかった理由" : "差し替えられない理由"} ${said(why)}`,
        `旧版を戻せない理由 ${said(e)}`,
        recovery(out),
      ],
    );
  }
  if (late) throw why;
  throw new OutputError(unchanged, [`差し替えられない ${out}`, said(why)]);
}
/** 差し替えが済んだ旧版を消す。消せなくても、生成は成立している。 */
function discard(kept: string): void {
  try {
    rmSync(kept, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  } catch (e) {
    process.stderr.write(
      `差し替えた後の旧版を消せなかった。不要なら消す ${kept}\n${said(e)}\n`,
    );
  }
}
