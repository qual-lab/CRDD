/**
 * 実行ごとの作業領域。
 *
 * @responsibility 実行ごとに別のフォルダーを作り、持ち主・用途・始めた時刻を記す。閉じると自分の分だけを消し、ほかの実行の領域には触れない。
 * @trace ARCH-000003
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { Unended } from "./process.ts";

/** 領域の持ち主。プロセスの番号は使い回されるため、始まった時刻と組で見分ける。 */
export type Owner = {
  use: string;
  pid: number;
  /** プロセスが始まった時刻（ミリ秒）。 */
  started: number;
  host: string;
  command: string;
  /** 終わりを確かめられず、まだ領域を使っているかもしれない子プロセス。 */
  left?: readonly { pid: number; started: number }[];
};
export type WorkArea = {
  dir: string;
  close: () => void;
  /** 失敗の理由が、終わりを確かめられない子プロセスなら、領域を消さずに残し、所在を知らせる。 */
  protect: (reason: unknown) => void;
};
export const ownerFile = "owner.json";
/** 生成・問い合わせ・型検査の作業領域を置く場所。 */
export const workBase = (root: string): string =>
  join(root, ".crdd-tmp/tmp/design-system-builder");
const unended = (e: unknown): readonly Unended[] =>
  e instanceof Unended
    ? [e]
    : e instanceof AggregateError
      ? e.errors.flatMap(unended)
      : e instanceof Error
        ? unended(e.cause)
        : [];
export function openArea(base: string, use: string): WorkArea {
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(join(base, `${use}-`)),
    owner: Owner = {
      use,
      pid: process.pid,
      started: Math.round(performance.timeOrigin),
      host: hostname(),
      command: process.argv.slice(1).join(" "),
    };
  const record = (o: Owner) =>
    writeFileSync(join(dir, ownerFile), `${JSON.stringify(o, null, 1)}\n`);
  record(owner);
  let open = true;
  return {
    dir,
    protect(reason) {
      const left = unended(reason);
      if (!left.length) return;
      open = false;
      process.stderr.write(
        `作業領域を残した ${dir}\n${left.map((x) => x.message).join("\n")}\nプロセスの終わりを確かめてから消す\n`,
      );
      // 記録できなくても、はじめの失敗の理由は隠さない。
      try {
        record({
          ...owner,
          left: left.map(({ pid, started }) => ({ pid, started })),
        });
      } catch (e) {
        process.stderr.write(
          `使っている子プロセスを記録できなかった ${e instanceof Error ? e.message : String(e)}\n`,
        );
      }
    },
    close() {
      if (!open) return;
      // 削除は、使った処理の成否を変えない。残ったときは、所在を知らせる。
      try {
        rmSync(dir, {
          recursive: true,
          force: true,
          maxRetries: 10,
          retryDelay: 100,
        });
        open = false;
      } catch (e) {
        process.stderr.write(
          `作業領域を消せなかった ${dir}\n${e instanceof Error ? e.message : String(e)}\n`,
        );
      }
    },
  };
}
/** 領域の持ち主。記録がないか読めないときは undefined（由来不明）。 */
export function ownerOf(dir: string): Owner | undefined {
  const at = join(dir, ownerFile);
  if (!existsSync(at)) return;
  try {
    const o = JSON.parse(readFileSync(at, "utf8")) as Partial<Owner>,
      { left = [] } = o;
    // 使っている子の記録が読めなければ、使用中でないとは言えない。
    return typeof o.use === "string" &&
      typeof o.pid === "number" &&
      typeof o.started === "number" &&
      typeof o.host === "string" &&
      Array.isArray(left) &&
      left.every(
        (x) => typeof x?.pid === "number" && typeof x.started === "number",
      )
      ? {
          ...(o as Owner),
          command: String(o.command ?? ""),
          left,
        }
      : undefined;
  } catch {
    return;
  }
}
