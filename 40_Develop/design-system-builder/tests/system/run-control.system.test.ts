/**
 * @packageDocumentation
 * @responsibility 試験の同時実行の枠が、プロセスをまたいで上限を守り、持ち主が落ちても空くこと、試験の入口が、失敗・強制終了でもプロセスと作業領域を残さず、実行を重ねないことを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の同時実行の枠・実行の入口・後始末
 * @boundary 子プロセスとリポジトリ内の一時領域。枠の名前と作業領域を分け、動いている試験の実行には触れない
 */
import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import {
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
import { area, builder, clean } from "../support/area.ts";
import { browserPath } from "../support/browser.ts";
import { inSlot } from "../support/slots.ts";
const support = (name: string) =>
    JSON.stringify(
      pathToFileURL(join(builder, "tests/support", `${name}.ts`)).href,
    ),
  started = new Set<ChildProcess>();
/** 出力をためながら動かす。枠と作業領域は、at の名前と場所で、外側の実行と分ける。 */
function start(
  at: string,
  args: readonly string[],
  env: Record<string, string> = {},
) {
  const p = spawn(process.execPath, args, {
    cwd: builder,
    env: {
      ...process.env,
      // 外側の実行の入口から、試験の子としての印を受け継がない。
      NODE_TEST_CONTEXT: undefined,
      DSB_SLOTS: basename(at) + process.pid,
      DSB_TEST_BASE: join(at, "base"),
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  started.add(p);
  let out = "";
  for (const s of [p.stdout, p.stderr])
    s.on("data", (x: Buffer) => {
      out += x.toString("utf8");
    });
  const code = new Promise<number | null>((r) =>
    p.once("close", (c) => {
      started.delete(p);
      r(c);
    }),
  );
  return { p, code, said: () => out };
}
const until = async (what: string, ok: () => boolean) => {
  for (const end = Date.now() + 60_000; !ok(); await wait(100))
    if (Date.now() > end) assert.fail(`待ち切れない ${what}`);
};
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const entry = (at: string, ...args: string[]) =>
  start(at, ["scripts/test.ts", ...args]);
const left = (at: string) => {
  const base = join(at, "base");
  return existsSync(base) ? readdirSync(base) : [];
};
/** 作業領域・子プロセス・ブラウザーを使い、番号を記してから、body を行う試験ファイル。子プロセスは自分では終わらない。 */
function using(at: string, body: string): { file: string; note: string } {
  const file = join(at, "using.test.ts"),
    note = join(at, "note.json"),
    browser = browserPath()
      ? `const b=await launch(join(area("p"),"q"));await b.tab();const pid=b.pid;`
      : "const pid=0;";
  writeFileSync(
    file,
    `import {test} from "node:test";import {existsSync,readFileSync,writeFileSync} from "node:fs";import {join} from "node:path";
import {area,run} from ${support("area")};import {launch} from ${support("browser")};
test("使う",async()=>{const at=area("held");writeFileSync(at+"/x","x");
void run(["-e","require('fs').writeFileSync(process.argv[1],String(process.pid));setTimeout(()=>{},600000)",at+"/child"]);
${browser}
while(!existsSync(at+"/child")||!readFileSync(at+"/child","utf8"))await new Promise(r=>setTimeout(r,50));
writeFileSync(${JSON.stringify(note)},JSON.stringify([process.pid,Number(readFileSync(at+"/child","utf8")),pid]));
${body}});`,
  );
  return { file, note };
}
/** 終わらない試験。 */
const forever = "await new Promise(r=>setTimeout(r,600000))";
const pids = (note: string) =>
  (JSON.parse(readFileSync(note, "utf8")) as number[]).filter(Boolean);
/** 内側の実行は枠を分けるため、そこで使うブラウザーと子プロセスの分を、外側の枠からも一つずつ取る。 */
const counted = (work: () => Promise<void>) =>
  inSlot("browser", () => inSlot("child", work));
describe("試験の同時実行の枠と後始末", { concurrency: 2 }, () => {
  after(async () => {
    for (const p of started) p.kill("SIGKILL");
    await until("子プロセスの終わり", () => !started.size);
    clean();
  });
  test("プロセスがいくつあっても、同時に使える枠は上限までで、すべて順に進む", async () => {
    // プロセスごとの時計は数ミリ秒ずれるため、時刻ではなく、枠の中にいる間だけ置く印を数える。
    const at = area("slots-many"),
      marks = area("slots-marks"),
      code = `const {inSlot}=await import(${support("slots")});
const {readdirSync,rmSync,writeFileSync}=await import("node:fs");const marks=${JSON.stringify(marks)};
await Promise.all([0,1,2].map(k=>inSlot("child",async()=>{const mine=marks+"/"+process.pid+"-"+k;writeFileSync(mine,"");let most=0;
for(let n=0;n<20;n++){most=Math.max(most,readdirSync(marks).length);await new Promise(r=>setTimeout(r,3))}rmSync(mine);process.stdout.write(most+"\\n")})))`,
      all = Array.from({ length: 5 }, () =>
        start(at, ["--input-type=module", "-e", code], { DSB_CHILDREN: "2" }),
      );
    for (const x of all) assert.equal(await x.code, 0, x.said());
    const seen = all.flatMap((x) => x.said().trim().split("\n").map(Number));
    assert.equal(seen.length, 15);
    assert.equal(Math.max(...seen), 2);
  });
  test("枠を持ったまま強制終了しても、待っている側が枠を受け取る", async () => {
    const at = area("slots-killed"),
      code = (then: string) =>
        `const {enter}=await import(${support("slots")});process.stdout.write("待つ");await enter("child");process.stdout.write("取った");${then}`,
      env = { DSB_CHILDREN: "1" },
      holder = start(
        at,
        ["--input-type=module", "-e", code("setInterval(()=>{},1000)")],
        env,
      );
    await until("最初の枠", () => holder.said().includes("取った"));
    const next = start(at, ["--input-type=module", "-e", code("")], env);
    // 起動が遅いだけの場合と区別する。
    await until("待つ側の起動", () => next.said() !== "");
    await wait(300);
    assert.equal(next.said(), "待つ");
    holder.p.kill("SIGKILL");
    assert.equal(await next.code, 0);
    assert.equal(next.said(), "待つ取った");
  });
  test("使えない枠の数は、待ち続けずに理由を示す", async () => {
    const r = start(
      area("slots-wrong"),
      [
        "--input-type=module",
        "-e",
        `const {enter}=await import(${support("slots")});await enter("child")`,
      ],
      { DSB_CHILDREN: "0" },
    );
    assert.notEqual(await r.code, 0);
    assert.match(r.said(), /枠の数は1以上の整数で指定する child 0/);
  });
  test("失敗した試験の後も、プロセスと作業領域を残さず、失敗として終わる", () =>
    counted(async () => {
      const at = area("run-failed"),
        // 試験の後始末を通らず、途中で落ちる。
        { file, note } = using(at, "process.exit(1)"),
        r = entry(at, file);
      assert.equal(await r.code, 1, r.said());
      assert.deepEqual(pids(note).filter(alive), []);
      assert.deepEqual(left(at), []);
    }));
  test("入口が強制終了されても、試験・子プロセス・ブラウザーは終わり、次の実行が残った領域を消す。動いている間は重ねない", () =>
    counted(async () => {
      const at = area("run-killed"),
        { file, note } = using(at, forever),
        r = entry(at, file);
      await until("試験の準備", () => existsSync(note));
      const second = entry(at, "unit");
      assert.equal(await second.code, 2);
      assert.match(second.said(), /ほかの試験が動いている/);
      const used = pids(note);
      assert.deepEqual(used.filter(alive), used);
      r.p.kill("SIGKILL");
      await until("使っていたプロセスの終わり", () => !used.some(alive));
      const next = entry(at, calm(at));
      assert.equal(await next.code, 0, next.said());
      assert.deepEqual(left(at), []);
    }));
  test("途中で止めると、試験・子プロセス・ブラウザーを終わらせ、領域を消して終了値130で終わる", () =>
    counted(async () => {
      const at = area("run-stopped"),
        { file, note } = using(at, forever),
        // Windows では子へ合図を送れないため、試験の準備ができたら、入口に自分で合図を出させる。
        signal = `--import=data:text/javascript,${encodeURIComponent(
          `import {existsSync} from "node:fs";if(process.argv[1]?.endsWith("test.ts")&&!process.execArgv.includes("--test")){const t=setInterval(()=>{if(existsSync(${JSON.stringify(note)})){clearInterval(t);process.emit("SIGINT")}},50);t.unref()}`,
        )}`,
        r = start(at, [signal, "scripts/test.ts", file]);
      assert.equal(await r.code, 130, r.said());
      assert.deepEqual(pids(note).filter(alive), []);
      assert.deepEqual(left(at), []);
    }));
  test("入口の子孫でないプロセスも、入口が落ちたことを受けて終わる", async () => {
    // 親の終わりとともに OS が子を終わらせる機器でも、待受けの切断だけで終わることを確かめる。
    const at = area("suite-lost"),
      holder = start(at, [
        "--input-type=module",
        "-e",
        `const {enter}=await import(${support("slots")});await enter("suite");process.stdout.write("取った");setInterval(()=>{},1000)`,
      ]);
    await until("実行の枠", () => holder.said() !== "");
    const waits = [
        "-e",
        "process.stdout.write('動く');setInterval(()=>{},1000)",
      ],
      tied = start(at, [
        `--import=${JSON.parse(support("alive")) as string}`,
        ...waits,
      ]),
      free = start(at, waits);
    await until("二つの起動", () => !!tied.said() && !!free.said());
    await wait(300);
    assert.equal(tied.p.exitCode, null);
    holder.p.kill("SIGKILL");
    assert.equal(await tied.code, 1);
    assert.equal(free.p.exitCode, null);
    free.p.kill("SIGKILL");
    await free.code;
  });
  test("終わった後にプロセスが残れば、試験が通っていても失敗とし、所在を示す", async () => {
    const at = area("run-left"),
      file = join(at, "leaves.test.ts"),
      note = join(at, "pid");
    writeFileSync(
      file,
      `import {test} from "node:test";import {spawn} from "node:child_process";import {writeFileSync} from "node:fs";
test("残す",()=>{const p=spawn(process.execPath,["-e","setTimeout(()=>{},120000)",${JSON.stringify(join(at, "base"))}],{detached:true,stdio:"ignore",windowsHide:true});p.unref();writeFileSync(${JSON.stringify(note)},String(p.pid))})`,
    );
    const r = entry(at, file);
    try {
      assert.equal(await r.code, 1, r.said());
      assert.match(r.said(), /残っているもの[\s\S]*プロセス \d+/);
    } finally {
      const pid = Number(readFileSync(note, "utf8"));
      if (alive(pid)) process.kill(pid, "SIGKILL");
      await until("残した子の終わり", () => !alive(pid));
    }
  });
  /** 入口が動いているプロセスを調べる処理を、始めの fails 回だけ失敗させる。 */
  const blind = (fails: number, how: string) =>
    `--import=data:text/javascript,${encodeURIComponent(
      `import cp from "node:child_process";import {syncBuiltinESMExports as sync} from "node:module";if(process.argv[1]?.endsWith("test.ts")&&!process.execArgv.includes("--test")){const run=cp.execFileSync;let n=0;cp.execFileSync=(f,...a)=>{if(++n<=${fails}){${how}}return run(f,...a)};sync()}`,
    )}`;
  const calm = (at: string, body = "") => {
    const file = join(at, "calm.test.ts");
    writeFileSync(
      file,
      `import {test} from "node:test";import {mkdirSync} from "node:fs";test("何もしない",()=>{${body}})`,
    );
    return file;
  };
  test("動いているプロセスを調べられないまま終わるときは、試験が通っていても失敗とし、表示と終了値をそろえる", async () => {
    for (const [name, how] of [
      ["error", 'throw Error("調べられない")'],
      // 自分さえ入っていない一覧は、調べられたことにしない。
      ["empty", 'return process.platform==="win32"?"[]":""'],
    ] as const) {
      const at = area(`run-blind-${name}`),
        kept = join(at, "base", "test-unknown");
      mkdirSync(kept, { recursive: true });
      const r = start(at, [blind(1e9, how), "scripts/test.ts", calm(at)]);
      assert.equal(await r.code, 1, r.said());
      assert.match(r.said(), /失敗（残りを確かめられない）/);
      assert.doesNotMatch(r.said(), /成功/);
      assert.match(r.said(), /残りがないことを確かめられない/);
      assert.ok(existsSync(kept), "持ち主の分からない領域は消さない");
    }
  });
  test("一時的に調べられないだけなら、やり直して確かめ、成功とする", async () => {
    const at = area("run-blind-once"),
      r = start(at, [
        blind(3, 'throw Error("調べられない")'),
        "scripts/test.ts",
        calm(at),
      ]);
    assert.equal(await r.code, 0, r.said());
    assert.match(r.said(), /成功/);
  });
  test("持ち主の記録がないまま残った領域も、この実行の間に作られたものは、残りとして示す", async () => {
    const at = area("run-unowned"),
      made = join(at, "base", "test-halfway"),
      r = entry(
        at,
        calm(at, `mkdirSync(${JSON.stringify(made)},{recursive:true})`),
      );
    assert.equal(await r.code, 1, r.said());
    assert.match(r.said(), /失敗（残りがある）/);
    assert.ok(r.said().includes(made));
    assert.ok(existsSync(made));
  });
  test("ない区分は、使える区分を示して止める", async () => {
    const r = entry(area("run-unknown"), "everything");
    assert.equal(await r.code, 2);
    assert.match(r.said(), /使えるのは generic:unit・generic:integration・/);
  });
});
