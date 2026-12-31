/**
 * 試験の実行。試験を持つパッケージが、自分の試験の一覧を渡して呼ぶ。
 *
 * @responsibility 選んだ範囲の試験を、決めた並列度で動かし、終わり・失敗・中断のどれでも、試験のプロセスと作業領域を残さない。同じ機器で二つの実行を重ねない。
 * @trace ARCH-000003
 */
import { spawn } from "node:child_process";
import { existsSync, globSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { interrupted } from "../src/build/interrupt.ts";
import { ownerOf, workBase } from "../src/build/work-area.ts";
import { testBase as base, repository } from "../tests/support/area.ts";
import { limits, tryEnter } from "../tests/support/slots.ts";
import { affected } from "./affected.ts";
import { processes, type Running, stateOf } from "./leftovers.ts";

/**
 * 同時に動かす試験ファイルの数。
 * 重いブラウザーと子プロセスの数は、ここではなく、試験全体の枠（tests/support/slots.ts）が決める。
 */
const together = 6;
/** 試験を持つパッケージが渡す、試験の一覧。 */
export type Suite = {
  /** パッケージのフォルダー。 */
  home: string;
  /** 「対象:レベル」と、その試験ファイル。 */
  groups: Readonly<Record<string, readonly string[]>>;
  /** どれかの区分に入るべき試験ファイル。 */
  all: readonly string[];
};
const builder = resolve(import.meta.dirname, ".."),
  began = Date.now();

/** フォルダーが作られた時刻。調べている間に消えたものは、残っていないものとして扱う。 */
const bornOf = (path: string): number => {
  try {
    return statSync(path).birthtimeMs;
  } catch {
    return 0;
  }
};
const slash = (p: string) => p.replaceAll("\\", "/").toLowerCase();
/**
 * 持ち主の終わった試験の領域を消し、試験の場所に残ったものを返す。
 * 持ち主の分からないものと、使用中のものには触れない。
 */
function recover(): {
  left: string[];
  others: string[];
  running: Running[] | undefined;
} {
  // 持ち主を読んでから、動いているプロセスを調べる。逆の順だと、間に始まった実行を、終わったものと取り違える。
  const found = [base, workBase(repository)]
      .filter((at) => existsSync(at))
      .flatMap((at) =>
        readdirSync(at, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => join(at, e.name)),
      )
      .map((path) => ({ path, owner: ownerOf(path) })),
    running = processes(),
    left: string[] = [],
    others: string[] = [];
  for (const { path, owner } of found) {
    let state = stateOf(path, owner, running);
    if (state === "回収可能")
      try {
        rmSync(path, { recursive: true, force: true, maxRetries: 5 });
        console.log(`終わった実行の作業領域を消した ${path}`);
        continue;
      } catch {
        state = "消せない";
      }
    // 記録を書く前に落ちた試験の領域は、作られた時刻で見分ける。
    if ((owner?.started ?? bornOf(path)) < began) continue;
    if (path.startsWith(base)) left.push(`作業領域 ${state} ${path}`);
    // 生成の作業領域は、試験の外の生成も使うため、失敗とはせず、所在だけを知らせる。
    else others.push(`${state} ${path}`);
  }
  return { left, others, running };
}
/** 残りの確かめを、やり直す回数と、やり直しを始める期限（ミリ秒）。終わりの遅れるプロセスと、一時的に調べられないときのため。 */
const turns = 10,
  limit = 120_000;
/** この実行が残したもの。unsure なら、動いているプロセスを調べられず、残りがないとは言えない。 */
async function leftovers(): Promise<{ left: string[]; unsure: boolean }> {
  const until = Date.now() + limit;
  for (let turn = 0; ; turn++) {
    const { left, others, running } = recover();
    for (const p of running ?? [])
      if (p.started >= began && slash(p.command).includes(slash(base)))
        left.push(`プロセス ${p.pid} ${p.command.slice(0, 160)}`);
    if ((running && !left.length) || turn === turns || Date.now() > until) {
      if (others.length)
        console.log(
          `この実行の間に始まった生成の作業領域がある。ほかの生成でなければ確かめる\n${others.join("\n")}`,
        );
      return { left, unsure: !running };
    }
    await wait(1000);
  }
}
/** 名前で選んだ区分。対象だけ・レベルだけ・「対象:レベル」のどれでも選べる。 */
const groupsOf = (groups: Suite["groups"], name: string): readonly string[] =>
  Object.keys(groups).filter((k) => k === name || k.split(":").includes(name));
/** 引数は、区分の名前・試験ファイル・定義の ID・node --test へそのまま渡す指定（--test-name-pattern など）。 */
export async function runTests(
  { home, groups, all }: Suite,
  args: readonly string[],
): Promise<number> {
  const cut = args.findIndex((a) => a.startsWith("-")),
    picked = cut < 0 ? args : args.slice(0, cut),
    options = cut < 0 ? [] : args.slice(cut),
    chosen = picked.filter((a) => a.endsWith(".ts")),
    ids = picked.filter((a) => /^[A-Z]+-\d{6}$/.test(a)),
    named = picked.filter((a) => !chosen.includes(a) && !ids.includes(a)),
    unknown = named.filter((n) => !groupsOf(groups, n).length);
  if (unknown.length) {
    console.error(
      `区分がない ${unknown.join(" ")}。使えるのは ${Object.keys(groups).join("・")}（: の片側だけでもよい）と、試験ファイル、定義の ID`,
    );
    return 2;
  }
  // 新しい置き場所の試験が、どの区分にも入らず、黙って外れることを防ぐ。
  const known = new Set(
      Object.values(groups).flatMap((g) => globSync(g, { cwd: home })),
    ),
    lost = globSync(all, { cwd: home }).filter((f) => !known.has(f));
  if (lost.length) {
    console.error(`どの区分にも入らない試験がある ${lost.join(" ")}`);
    return 2;
  }
  const names = named.length
      ? [...new Set(named.flatMap((n) => groupsOf(groups, n)))]
      : chosen.length
        ? []
        : Object.keys(groups),
    listed = names.flatMap((n) => globSync(groups[n] ?? [], { cwd: home }));
  let files = [...new Set([...listed, ...chosen])];
  if (ids.length) {
    const { touched, why } = await affected(ids, home, files);
    console.log(why);
    files = touched;
  }
  if (!files.length) {
    console.error("選んだ範囲に試験がない");
    return 2;
  }
  const leave = await tryEnter("suite");
  if (!leave) {
    console.error(
      "ほかの試験が動いているため、始めない。重ねると、両方が遅くなり、結果も不安定になる",
    );
    return 2;
  }
  let stopped = false;
  // 入口との接続が切れると、試験のプロセスは自分で終わる。枠は、後始末が済むまで返さない。
  const stop = () => {
      stopped = true;
      leave.cut();
    },
    signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  for (const s of signals) process.on(s, stop);
  recover();
  const from = performance.now(),
    code = await new Promise<number>((r) => {
      const p = spawn(
        process.execPath,
        [
          `--import=${pathToFileURL(join(builder, "tests/support/alive.ts")).href}`,
          "--test",
          `--test-concurrency=${together}`,
          ...options,
          ...files,
        ],
        { cwd: home, stdio: "inherit", windowsHide: true },
      );
      p.once("error", (e) => {
        console.error(e.message);
        r(1);
      });
      p.once("close", (c) => r(c ?? 1));
    }),
    seconds = ((performance.now() - from) / 1000).toFixed(1);
  leave.cut();
  const { left, unsure } = await leftovers();
  await leave();
  const bad = [
      ...(code ? ["試験の失敗"] : []),
      ...(left.length ? ["残りがある"] : []),
      ...(unsure ? ["残りを確かめられない"] : []),
    ],
    verdict = stopped ? "中断" : bad.length ? "失敗" : "成功";
  console.log(
    `\n${[...ids, ...names, ...chosen].join("・")} ${verdict}${bad.length ? `（${bad.join("・")}）` : ""} ${seconds} 秒（同時の上限 試験ファイル ${together}・ブラウザー ${limits.browser}・子プロセス ${limits.child}（実物の生成 ${limits.product}））`,
  );
  if (left.length) console.error(`残っているもの\n${left.join("\n")}`);
  if (unsure)
    console.error(
      `動いているプロセスを調べられず、残りがないことを確かめられない。${base} と、動いている node・ブラウザーを確かめる`,
    );
  if (stopped) return interrupted;
  return bad.length ? 1 : 0;
}
