/**
 * @packageDocumentation
 * @responsibility 作業領域が実行ごとに分かれ、終わり・失敗・中断のどれでも自分の分だけを片付け、残ったものの持ち主と使用中かどうかを見分けられることを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 作業領域の所有・後始末・一覧、ブラウザーの終了
 * @boundary 子プロセスとリポジトリ内の一時領域。架空の製品だけを使う
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { after, describe, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { limited } from "../../src/build/limited.ts";
import { openArea, ownerOf, workBase } from "../../src/build/work-area.ts";
import { must } from "../../src/contracts/must.ts";
import {
  area,
  builder,
  clean,
  cli,
  inUse,
  repository,
  run,
} from "../support/area.ts";
import { browserPath, launch } from "../support/browser.ts";
import { minimal, writeDefinitions } from "../support/minimal.ts";
const one = "UI-000901",
  left = (root: string) =>
    existsSync(workBase(root)) ? readdirSync(workBase(root)) : [];
/** 作業領域を一つ開いて、合図まで続くプロセス。 */
async function holding(base: string) {
  const p = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const {openArea}=await import(${JSON.stringify(pathToFileURL(join(builder, "src/build/work-area.ts")).href)});const a=openArea(${JSON.stringify(base)},"build");process.stdout.write(a.dir);process.stdin.once("data",()=>{a.close();process.exit(0)})`,
    ],
    { stdio: ["pipe", "pipe", "inherit"], windowsHide: true },
  );
  const dir = String(await new Promise((r) => p.stdout.once("data", r))),
    gone = new Promise<void>((r) => p.once("close", () => r()));
  return { p, dir, gone };
}
const listed = async (root: string) => {
  const r = await run([
    join(builder, "scripts/areas.ts"),
    "--root",
    root,
    "--json",
  ]);
  assert.equal(r.code, 0, r.error);
  return JSON.parse(r.out) as { path: string; state: string; bytes: number }[];
};
describe("作業領域", { concurrency: 4 }, () => {
  after(clean);
  test("同時の問い合わせと生成は、別々の領域を使い、終わりには何も残さない", async () => {
    const root = area("together");
    writeDefinitions(root, minimal());
    const ask = [cli, "describe", "--root", root, "--ui", one],
      all = await Promise.all([
        run(ask),
        run(ask),
        run([...ask, "Tile.Primary"]),
        run([cli, "build", "--root", root]),
        // 失敗した問い合わせも残さない。
        run([...ask, "Tile.Nope"]),
      ]);
    assert.deepEqual(
      all.map((r) => r.code),
      [0, 0, 0, 0, 1],
      all.map((r) => r.error).join("\n"),
    );
    assert.equal(all[0]?.out, all[1]?.out);
    assert.deepEqual(left(root), []);
  });
  test("一つの定義は一度だけ開け、まとめて尋ねた答えは、一件ずつの問い合わせと同じになる", async () => {
    const root = area("bulk"),
      from = join(root, "04_UI/Definitions"),
      href = JSON.stringify(
        pathToFileURL(join(builder, "src/build/describe.ts")).href,
      );
    writeDefinitions(root, minimal());
    const bulk = await run([
      "--input-type=module",
      "-e",
      `const {openDesign}=await import(${href}),a=${JSON.stringify([from, one, join(root, "work")])},d=await openDesign(...a),all={};for(const id of await d.ids())all[id]=await d.describe([id]);let again="";try{await openDesign(...a)}catch(e){again=e.message}process.stdout.write(JSON.stringify({all,again}))`,
    ]);
    assert.equal(bulk.code, 0, bulk.error);
    const { all, again } = JSON.parse(bulk.out) as {
      all: Record<string, unknown>;
      again: string;
    };
    assert.match(again, /一つのプロセスで開ける定義は一つ/);
    assert.ok("CMP-000903" in all);
    await Promise.all(
      Object.entries(all).map(async ([id, want]) => {
        const r = await run([cli, "describe", "--root", root, "--ui", one, id]);
        assert.deepEqual(JSON.parse(r.out), want, id);
      }),
    );
  });
  test("一つの実行を強制終了しても、ほかの実行の領域は残り、使用中・回収可能・復旧用・不明を見分ける", async () => {
    const root = area("owners"),
      base = workBase(root),
      [a, b] = await Promise.all([holding(base), holding(base)]);
    try {
      assert.notEqual(a.dir, b.dir);
      a.p.kill("SIGKILL");
      await a.gone;
      assert.ok(existsSync(join(b.dir, "owner.json")));
      assert.equal(ownerOf(a.dir)?.pid, a.p.pid);
      // 持ち主の記録がないものと、差し替えで残った旧版。
      mkdirSync(join(base, "12345-1700000000000"));
      const kept = join(root, "04_UI/Design_System.previous-1-2");
      mkdirSync(kept, { recursive: true });
      writeFileSync(join(kept, "index.js"), "x");
      // 番号だけが同じ別のプロセスは、持ち主とみなさない。
      const reused = join(base, "build-reused");
      cpSync(b.dir, reused, { recursive: true });
      writeFileSync(
        join(reused, "owner.json"),
        JSON.stringify({ ...ownerOf(b.dir), started: 1 }),
      );
      const ahead = join(base, "build-ahead");
      cpSync(b.dir, ahead, { recursive: true });
      writeFileSync(
        join(ahead, "owner.json"),
        JSON.stringify({ ...ownerOf(b.dir), started: Date.now() + 1e9 }),
      );
      const found = Object.fromEntries(
        (await listed(root)).map((x) => [basename(x.path), x.state]),
      );
      assert.deepEqual(found, {
        [basename(a.dir)]: "回収可能",
        [basename(b.dir)]: "使用中",
        "12345-1700000000000": "不明",
        "build-reused": "回収可能",
        "build-ahead": "不明",
        [basename(kept)]: "復旧用",
      });
    } finally {
      b.p.stdin.write("x");
      await b.gone;
    }
    assert.equal(existsSync(b.dir), false);
    assert.equal(existsSync(a.dir), true);
  });
  test("生成・問い合わせ・型検査は、合図で止めると、自分の領域を消して終了値130で終わる", async () => {
    const root = area("interrupted");
    writeDefinitions(root, minimal());
    // Windows では子へ合図を送れないため、領域の持ち主を書いた直後に、自分へ合図を出させる。
    const signal = `--import=data:text/javascript,${encodeURIComponent(
      `import fs from "node:fs";import {syncBuiltinESMExports as sync} from "node:module";import {basename,dirname} from "node:path";const write=fs.writeFileSync;fs.writeFileSync=(at,x,...r)=>{write(at,x,...r);if(basename(String(at))==="owner.json"){write(${JSON.stringify(`${root.replaceAll("\\", "/")}/at-`)}+JSON.parse(x).use,basename(dirname(at)));queueMicrotask(()=>process.emit("SIGINT"))}};sync();`,
    )}`;
    for (const [use, base, args] of [
      ["build", workBase(root), [cli, "build", "--root", root]],
      [
        "describe",
        workBase(root),
        [cli, "describe", "--root", root, "--ui", "UI-000901"],
      ],
      ["types", workBase(repository), [join(builder, "scripts/typecheck.ts")]],
    ] as const) {
      const r = await run([signal, ...args]);
      assert.equal(r.code, 130, `${use} ${r.error}`);
      const name = readFileSync(join(root, `at-${use}`), "utf8");
      assert.equal(existsSync(join(base, name)), false, use);
    }
  });
  test("閉じる処理は自分の領域だけを消し、二度呼んでも、ほかの領域に触れない", () => {
    const base = join(area("close"), "work"),
      a = openArea(base, "build"),
      b = openArea(base, "build");
    a.close();
    a.close();
    assert.deepEqual(readdirSync(base), [basename(b.dir)]);
    b.close();
    assert.deepEqual(readdirSync(base), []);
  });
  test("同時の数を守り、失敗しても残りの終わりを待ち、渡した順に理由を返す", async () => {
    let now = 0,
      most = 0,
      ended = 0;
    const task = (ms: number, bad?: string) => async () => {
      now++;
      most = Math.max(most, now);
      await wait(ms);
      now--;
      ended++;
      if (bad) throw Error(bad);
      return ms;
    };
    assert.deepEqual(
      await limited(2, [task(30), task(5), task(20), task(1)]),
      [30, 5, 20, 1],
    );
    assert.equal(most, 2);
    ended = 0;
    await assert.rejects(
      limited(2, [
        task(40, "先に渡した失敗"),
        task(1, "先に終わる失敗"),
        task(5),
      ]),
      /^Error: 先に渡した失敗\n先に終わる失敗$/,
    );
    assert.equal(ended, 3);
    assert.deepEqual(await limited(2, []), []);
  });
  test("ブラウザーは、応答しなくても期限までに終わり、終わりを確かめてからプロファイルを消す", {
    skip: browserPath() ? false : "ブラウザーがない",
  }, async () => {
    const profile = join(area("browser"), "profile"),
      browser = await launch(profile);
    await browser.tab();
    assert.ok(inUse.has(profile));
    // 期限を0にすると、終わりの要求の応答を待たずに強制終了へ移る。
    await browser.close(0).catch(() => {});
    await browser.close();
    assert.equal(inUse.has(profile), false);
    assert.throws(() => process.kill(browser.pid, 0));
    assert.equal(existsSync(profile), false);
    await assert.rejects(browser.tab(), /ブラウザーが終了した/);
  });
  test("起動できないブラウザーは、待ち続けず、理由を示す", async () => {
    const file = join(area("no-browser"), "not-a-browser.exe");
    writeFileSync(file, "x");
    const r = await run(
      [
        "--input-type=module",
        "-e",
        `const {launch}=await import(${JSON.stringify(pathToFileURL(join(builder, "tests/support/browser.ts")).href)});try{const b=await launch(${JSON.stringify(join(area("no-browser"), "profile"))});await b.tab();}catch(e){process.stdout.write("理由 "+e.message)}`,
      ],
      // 子プロセスの枠を持ったまま、外側のブラウザーの枠を待つと、互いに待ち合い得る。枠を分ける。
      { env: { CRDD_BROWSER: file, DSB_SLOTS: `no-browser-${process.pid}` } },
    );
    assert.match(must(r.out), /理由 /);
  });
});
