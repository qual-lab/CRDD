/**
 * 実Filesystemで日ごとFileへの追記・日またぎ・保持・不完全行・保存不明・競合を反証する。
 * @packageDocumentation
 * @responsibility 追記のみの保存、旧形式の不読・保全、段階別故障、複数ProcessとCrash残存を検証する。
 * @trace ERP-IT-001
 * @trace ERP-IT-002
 * @trace ERP-IT-003
 * @trace ERP-IT-005
 * @level IT
 * @scope EI公開保存API、共通Lock、Node Filesystemと今回起動する有限試験Process。
 * @boundary 試験生成Storeだけを操作し、失敗注入を復元後に自己生成Rootを回収する。実AI・Dockerは使わない。
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  completeExecution,
  completeGroup,
  createExecution,
  createGroup,
  type ExecutionCreateInput,
  getGroup,
  listExecutions,
} from "../../src/index.ts";
import {
  completion,
  fixture,
  readExecution,
  startedAt,
} from "../fixtures/store.ts";

const today = () => new Date().toISOString().slice(0, 10);
const dayFile = (directory: string, day = today()) =>
  path.join(directory, `${day}.jsonl`);
const groupValue = (s: Parameters<typeof getGroup>[0], id: string) => {
  const r = getGroup(s, id);
  if (r.status !== "completed") throw Error("group_read_failed");
  return r.value;
};
/** 日Fileを書込み用に開いたdescriptorだけを記録し、Lock等の他Fileへの故障注入を避ける。 */
function trackDayFileDescriptors(t: import("node:test").TestContext) {
  const fds = new Set<number>();
  const originalOpen = fs.openSync;
  const open = t.mock.method(
    fs,
    "openSync",
    (file: fs.PathLike, ...args: unknown[]) => {
      const fd = Reflect.apply(originalOpen, fs, [file, ...args]) as number;
      if (/\d{4}-\d\d-\d\d\.jsonl$/u.test(String(file)) && args[0] !== "r")
        fds.add(fd);
      return fd;
    },
  );
  t.after(() => open.mock.restore());
  return fds;
}
const row = (kind: "execution" | "group", value: object) =>
  `${JSON.stringify({ kind, value })}\n`;

/** 同じIDの開始・終了・再送・競合を実履歴で確認し、終了内容の上書きを拒否する。
 * @trace ERP-IT-001
 */
test("開始・終了は同じIDへ一度だけ保存し、同一再送だけを受理する", (t) => {
  const s = fixture(t),
    input = { executionId: "e", startedAt };
  assert.equal(createExecution(s, input).status, "completed");
  assert.equal(createExecution(s, input).reason, "record_already_created");
  assert.equal(
    createExecution(s, { ...input, application: "different" }).reason,
    "record_identity_conflict",
  );
  assert.equal(completeExecution(s, "e", completion()).status, "completed");
  assert.equal(
    completeExecution(s, "e", completion()).reason,
    "record_already_completed",
  );
  assert.equal(createExecution(s, input).reason, "record_already_created");
  assert.equal(
    completeExecution(s, "e", completion({ outcome: { status: "failed" } }))
      .reason,
    "record_completion_conflict",
  );
  const r = readExecution(s, "e");
  assert.equal(r.status, "completed");
  if (r.status === "completed")
    assert.equal(r.value?.completion?.outcome.status, "completed");
  assert.deepEqual(fs.readdirSync(s.directory), [`${today()}.jsonl`]);
  // 開始行と完了行の二行だけを追記し、再送・拒否では行を増やさない。
  const lines = fs.readFileSync(dayFile(s.directory), "utf8").split("\n");
  assert.equal(lines.length, 3);
  assert.equal(JSON.parse(lines[0] ?? "").value.state, "open");
  assert.equal(JSON.parse(lines[1] ?? "").value.state, "closed");
});

/** 確定済みの記録の一行追記と、追記前・追記中の失敗を実ファイルで確認する。 @trace ERP-IT-001 */
test("確定済み実行は開始行を出さず一行で追記し、既存行を書き直さない", (t) => {
  const s = fixture(t);
  const input = { executionId: "closed-directly", startedAt };
  const end = completion();
  assert.equal(createExecution(s, input, end).status, "completed");
  const read = readExecution(s, input.executionId);
  assert.equal(read.status, "completed");
  assert.equal(read.value?.state, "closed");
  assert.deepEqual(JSON.parse(JSON.stringify(read.value?.completion)), end);
  assert.equal(createExecution(s, input, end).reason, "record_already_created");
  assert.equal(
    createExecution(s, input, completion({ outcome: { status: "failed" } }))
      .reason,
    "record_completion_conflict",
  );
  const alreadyOpen = { executionId: "already-open", startedAt };
  assert.equal(createExecution(s, alreadyOpen).status, "completed");
  assert.equal(
    createExecution(s, alreadyOpen, end).reason,
    "record_completion_conflict",
  );
  const file = dayFile(s.directory);
  const original = fs.readFileSync(file);
  assert.equal(original.toString("utf8").split("\n").length, 3);
  const fds = trackDayFileDescriptors(t);
  const originalWrite = fs.writeSync;
  const write = t.mock.method(
    fs,
    "writeSync",
    (fd: number, ...args: unknown[]) => {
      if (fds.has(fd)) throw Error("fixture_append_failed");
      return Reflect.apply(originalWrite, fs, [fd, ...args]);
    },
  );
  let failed: ReturnType<typeof createExecution>;
  try {
    failed = createExecution(
      s,
      { executionId: "failed-append", startedAt },
      end,
    );
  } finally {
    write.mock.restore();
  }
  assert.equal(failed.status, "blocked");
  assert.equal(failed.effectState, "unknown");
  assert.equal(failed.recoveryReference, "failed-append");
  assert.deepEqual(fs.readFileSync(file), original);
  assert.equal(
    createExecution(s, { executionId: "after", startedAt }).status,
    "completed",
  );
  // 既存の行は先頭にそのまま残り、新しい行だけが後ろへ足される。
  assert.deepEqual(
    fs.readFileSync(file).subarray(0, original.length),
    original,
  );
});
/** 開始欠測・未知field・逆行日時を渡し、追記前の拒否を確認する。
 * @trace ERP-IT-001
 */
test("開始のない終了・未知field・逆行時間は追記前に拒否", (t) => {
  const s = fixture(t);
  assert.equal(
    completeExecution(s, "none", completion()).reason,
    "record_not_found",
  );
  assert.equal(
    createExecution(s, {
      executionId: "e",
      startedAt,
      state: "closed",
    } as ExecutionCreateInput).status,
    "blocked",
  );
  assert.equal(
    createExecution(s, { executionId: "e", startedAt }).status,
    "completed",
  );
  assert.equal(
    completeExecution(s, "e", completion({ endedAt: "2025-01-01T00:00:00Z" }))
      .reason,
    "record_time_reversed",
  );
});
/** 旧10,000件の境界を超える履歴を全件読み、続きの位置で末尾まで辿れることを確認する。
 * @responsibility 件数だけの切捨てを撤去し、全行Schema検査と元履歴の保全を対照する。
 * @trace ERP-IT-001
 * @trace ERP-IT-005
 * @precondition 自己生成Storeの当日Fileへ現行Schemaのopen実行を10,001件だけ用意する。
 * @stimulus 新規実行追加、全件ページ、続きの位置、未知fieldの行を与える。
 * @observation 公開API結果・全件数・続きの有無・既存byteの保全。
 * @oracle 黙って切り捨てず、不正Schemaは件数にかかわらず拒否し元byteを保持する。
 * @cleanup fixtureが今回作成したRootだけを回収する。
 * @boundary 実Filesystemの保存・読取り。実AI・Docker・過去履歴は使わない。
 */
test("旧件数上限を超える履歴を切り捨てず読み、続きから辿れる", (t) => {
  const s = fixture(t),
    file = dayFile(s.directory);
  fs.writeFileSync(
    file,
    Array.from({ length: 10_001 }, (_, index) =>
      row("execution", {
        executionId: `capacity-${String(index).padStart(5, "0")}`,
        startedAt,
        state: "open",
        completion: null,
      }),
    ).join(""),
  );
  const before = fs.readFileSync(file);
  assert.equal(
    createExecution(s, {
      executionId: "after-capacity",
      startedAt: "2026-01-02T00:00:00.000Z",
    }).status,
    "completed",
  );
  assert.deepEqual(fs.readFileSync(file).subarray(0, before.length), before);
  const first = listExecutions(s, { limit: 10_001 });
  assert.equal(first.status, "completed");
  if (first.status !== "completed") throw Error("history_read_failed");
  assert.equal(first.value.total, 10_002);
  assert.equal(first.value.executions.length, 10_001);
  assert.equal(first.value.executions[0]?.executionId, "after-capacity");
  assert.notEqual(first.value.nextCursor, null);
  const tail = listExecutions(s, {
    limit: 10,
    cursor: first.value.nextCursor ?? "",
  });
  assert.equal(tail.status, "completed");
  if (tail.status !== "completed") throw Error("history_tail_failed");
  assert.deepEqual(
    tail.value.executions.map((e) => e.executionId),
    ["capacity-00000"],
  );
  assert.equal(tail.value.nextCursor, null);
  const invalid = Buffer.concat([
    fs.readFileSync(file),
    Buffer.from('{"kind":"unknown","value":{}}\n'),
  ]);
  fs.writeFileSync(file, invalid);
  assert.equal(listExecutions(s).status, "blocked");
  assert.deepEqual(fs.readFileSync(file), invalid);
});
/** UTCの日付が変わると次の日Fileへ追記し、最新行を現在値とする。 @trace ERP-IT-001 */
test("日またぎでは新しい日Fileへ追記し、同じIDの最新行を採る", (t) => {
  const s = fixture(t);
  const day1 = Date.parse("2026-03-01T23:59:59.000Z");
  const day2 = Date.parse("2026-03-02T00:00:01.000Z");
  const now = t.mock.method(Date, "now", () => day1);
  assert.equal(
    createExecution(s, { executionId: "across", startedAt }).status,
    "completed",
  );
  now.mock.mockImplementation(() => day2);
  assert.equal(
    completeExecution(s, "across", completion()).status,
    "completed",
  );
  // 時刻が戻っても最新の日Fileより前へは書かない。
  now.mock.mockImplementation(() => day1);
  assert.equal(
    createExecution(s, { executionId: "clock-back", startedAt }).status,
    "completed",
  );
  now.mock.restore();
  assert.deepEqual(fs.readdirSync(s.directory).sort(), [
    "2026-03-01.jsonl",
    "2026-03-02.jsonl",
  ]);
  assert.equal(
    fs.readFileSync(dayFile(s.directory, "2026-03-02"), "utf8").split("\n")
      .length,
    3,
  );
  const r = readExecution(s, "across");
  assert.equal(r.status, "completed");
  assert.equal(r.value?.state, "closed");
});
/**
 * 期限切れの日Fileを丸ごと削除し、未完了・未解決・unknownと参照中Groupだけを当日へ繰り越す。
 * @trace ERP-IT-001
 * @trace ERP-IT-005
 */
test("保持期限を過ぎた日Fileは繰越し後に丸ごと削除する", (t) => {
  const s = { ...fixture(t), retentionDays: 30 };
  const old = "2020-01-01";
  const closed = (id: string, extra: object = {}) => ({
    executionId: id,
    startedAt,
    state: "closed",
    completion: { ...completion(), ...extra },
  });
  fs.writeFileSync(
    dayFile(s.directory, old),
    [
      row("group", {
        groupId: "kept-group",
        startedAt,
        state: "closed",
        completion: { endedAt: startedAt, status: "completed" },
      }),
      row("group", {
        groupId: "dropped-group",
        startedAt,
        state: "closed",
        completion: { endedAt: startedAt, status: "completed" },
      }),
      row("group", {
        groupId: "open-group",
        startedAt,
        state: "open",
        completion: null,
      }),
      row("execution", {
        executionId: "open",
        groupId: "kept-group",
        startedAt,
        state: "open",
        completion: null,
      }),
      row("execution", closed("standard")),
      row("execution", closed("unresolved", { retention: "unresolved" })),
      row("execution", closed("unknown", { outcome: { status: "unknown" } })),
    ].join(""),
  );
  assert.equal(
    createExecution(s, { executionId: "new", startedAt }).status,
    "completed",
  );
  assert.deepEqual(fs.readdirSync(s.directory), [`${today()}.jsonl`]);
  const all = listExecutions(s, { limit: 100 });
  assert.equal(all.status, "completed");
  if (all.status !== "completed") throw Error("history_read_failed");
  assert.deepEqual(all.value.executions.map((e) => e.executionId).sort(), [
    "new",
    "open",
    "unknown",
    "unresolved",
  ]);
  assert.equal(groupValue(s, "kept-group")?.state, "closed");
  assert.equal(groupValue(s, "open-group")?.state, "open");
  assert.equal(groupValue(s, "dropped-group"), null);
  // 繰り越した記録は以降の更新も受ける。
  assert.equal(
    completeGroup(s, "open-group", { endedAt: startedAt, status: "completed" })
      .status,
    "completed",
  );
  assert.equal(
    createGroup(s, { groupId: "g2", startedAt }).status,
    "completed",
  );
});
/**
 * 保持はEMの操作の履歴と同じ「今日を含めN日」。N日目の日Fileは残し、その前日を削除する。
 * @trace ERP-IT-005
 */
test("保持日数は今日を含めN日で、N日より前の日Fileだけを削除する", (t) => {
  const s = { ...fixture(t), retentionDays: 2 };
  const day = (offset: number) =>
    new Date(Date.parse(`${today()}T12:00:00.000Z`) - offset * 86_400_000)
      .toISOString()
      .slice(0, 10);
  const closedRow = (id: string) =>
    row("execution", {
      executionId: id,
      startedAt,
      state: "closed",
      completion: completion(),
    });
  fs.writeFileSync(dayFile(s.directory, day(1)), closedRow("yesterday"));
  fs.writeFileSync(dayFile(s.directory, day(2)), closedRow("two-days-ago"));
  assert.equal(
    createExecution(s, { executionId: "now", startedAt }).status,
    "completed",
  );
  assert.deepEqual(fs.readdirSync(s.directory).sort(), [
    `${day(1)}.jsonl`,
    `${today()}.jsonl`,
  ]);
});
/**
 * 読取り中に日Fileが消えた場合（保持整理との並行）は読み直し、消え続ける場合は観測変化として止める。
 * @trace ERP-IT-005
 */
test("読取り中の日File消失は読み直し、続けばstore_observation_changed", (t) => {
  const s = fixture(t);
  assert.equal(
    createExecution(s, { executionId: "kept", startedAt }).status,
    "completed",
  );
  const originalOpen = fs.openSync;
  let failures = 1;
  const open = t.mock.method(
    fs,
    "openSync",
    (file: fs.PathLike, ...args: unknown[]) => {
      if (
        failures > 0 &&
        args[0] === "r" &&
        /\d{4}-\d\d-\d\d\.jsonl$/u.test(String(file))
      ) {
        failures -= 1;
        throw Object.assign(Error("removed"), { code: "ENOENT" });
      }
      return Reflect.apply(originalOpen, fs, [file, ...args]) as number;
    },
  );
  const reread = readExecution(s, "kept");
  assert.equal(reread.status, "completed");
  assert.equal(reread.value?.executionId, "kept");
  failures = Number.POSITIVE_INFINITY;
  assert.deepEqual(readExecution(s, "kept"), {
    status: "blocked",
    reason: "store_observation_changed",
  });
  open.mock.restore();
});
/** 改行で終わらない末尾は記録として読まず、次の追記で切り詰める。 @trace ERP-IT-005 */
test("不完全な末尾行は読まず、次の追記の前に切り詰める", (t) => {
  const s = fixture(t),
    file = dayFile(s.directory);
  const complete = row("execution", {
    executionId: "complete",
    startedAt,
    state: "open",
    completion: null,
  });
  fs.writeFileSync(file, `${complete}{"kind`);
  const before = listExecutions(s);
  assert.equal(before.status, "completed");
  if (before.status === "completed") assert.equal(before.value.total, 1);
  assert.equal(
    createExecution(s, { executionId: "next", startedAt }).status,
    "completed",
  );
  const lines = fs.readFileSync(file, "utf8").split("\n");
  assert.equal(lines.length, 3);
  assert.equal(`${lines[0]}\n`, complete);
  assert.equal(JSON.parse(lines[1] ?? "").value.executionId, "next");
});

for (const contents of [
  `${JSON.stringify({ contract: "execution-intelligence/history/v4", kind: "execution", value: { executionId: "x", startedAt, state: "open", completion: null } })}\n`,
  `${row("execution", { executionId: "x", startedAt, state: "open", completion: null })}{"contract":"old"}\n`,
  "{broken}\n",
  "\n",
]) {
  /** 旧Schema・混在・破損行を渡し、拒否後も元byteが不変であることを確認する。
   * @trace ERP-IT-005
   */
  test("日Fileの旧形式・混在・破損行を読み飛ばさずbytesを保全", (t) => {
    const s = fixture(t),
      file = dayFile(s.directory);
    fs.writeFileSync(file, contents);
    assert.equal(
      createExecution(s, { executionId: "e", startedAt }).status,
      "blocked",
    );
    assert.equal(listExecutions(s).status, "blocked");
    assert.equal(fs.readFileSync(file, "utf8"), contents);
    assert.deepEqual(fs.readdirSync(s.directory), [`${today()}.jsonl`]);
  });
}
for (const residual of [
  "execution-intelligence.history.lock",
  "execution-intelligence.history.lock.tmp",
  "history.jsonl",
  "2026-13-01.jsonl",
  "2026-01-01.jsonl.tmp",
] as const) {
  /** 未知残存を配置し、通常保存がそれを削除・奪取しないことを確認する。
   * @trace ERP-IT-003
   */
  test(`未所有残存${residual}を削除・奪取しない`, (t) => {
    const s = fixture(t);
    fs.writeFileSync(path.join(s.directory, residual), "owned elsewhere");
    const r = createExecution(s, { executionId: "e", startedAt });
    assert.equal(r.status, "blocked");
    assert.equal(
      fs.readFileSync(path.join(s.directory, residual), "utf8"),
      "owned elsewhere",
    );
    assert.deepEqual(fs.readdirSync(s.directory), [residual]);
  });
}
for (const unrelated of [".gitkeep", "unknown.json", "README"] as const) {
  /** 命名規則に当たらない名前（導入ひな型の空の印等）は無視し、保存を止めず内容も変えない。
   * @trace ERP-IT-003
   */
  test(`命名規則外の${unrelated}は保存を止めず削除・変更しない`, (t) => {
    const s = fixture(t);
    const file = path.join(s.directory, unrelated);
    fs.writeFileSync(file, unrelated === ".gitkeep" ? "" : "owned elsewhere");
    const before = fs.readFileSync(file);
    assert.equal(
      createExecution(s, { executionId: "e", startedAt }).status,
      "completed",
    );
    assert.equal(listExecutions(s).status, "completed");
    assert.deepEqual(fs.readFileSync(file), before);
    assert.deepEqual(
      fs.readdirSync(s.directory).sort(),
      [unrelated, `${today()}.jsonl`].sort(),
    );
  });
}
/** 複数リンクの日Fileは同じ実体と確認できないため読まない。 @trace ERP-IT-003 */
test("複数リンクの日Fileを読まず追記しない", (t) => {
  const s = fixture(t);
  assert.equal(
    createExecution(s, { executionId: "e", startedAt }).status,
    "completed",
  );
  const link = path.join(s.directory, "2000-01-01.jsonl");
  fs.linkSync(dayFile(s.directory), link);
  const before = fs.readFileSync(link);
  assert.equal(listExecutions(s).status, "blocked");
  assert.equal(
    createExecution(s, { executionId: "f", startedAt }).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(link), before);
});
for (const fault of ["fsync", "release"] as const) {
  /** 対象段階へ故障を注入し、Effect分類と回収結果・同じ参照を確認する。差替えは終了hookで復元する。
   * @trace ERP-IT-003
   */
  test(`保存故障${fault}のEffect段階と回収結果を保持`, (t) => {
    const s = fixture(t);
    const originalSync = fs.fsyncSync,
      originalRm = fs.rmSync;
    let faultObserved = false;
    t.after(() => {
      fs.fsyncSync = originalSync;
      fs.rmSync = originalRm;
    });
    const fds = trackDayFileDescriptors(t);
    if (fault === "fsync")
      fs.fsyncSync = (fd) => {
        if (!fds.has(fd)) return originalSync(fd);
        faultObserved = true;
        throw Error("injected_fsync");
      };
    if (fault === "release")
      fs.rmSync = (file, options) => {
        if (String(file).endsWith("execution-intelligence.history.lock")) {
          faultObserved = true;
          throw Error("injected_release");
        }
        return originalRm(file, options);
      };
    const r = createExecution(s, { executionId: "e", startedAt });
    assert.equal(faultObserved, true);
    assert.equal(r.status, "blocked");
    assert.equal(r.recordId, "e");
    assert.equal(r.recoveryReference, "e");
    if (fault === "fsync") assert.equal(r.effectState, "unknown");
    if (fault === "release") {
      assert.equal(r.cleanupConfirmed, false);
      assert.equal(r.effectState, "settled");
    }
  });
}
/** 不存在と不正Store設定を正常空集合へ変えないことを公開結果で確認する。
 * @trace ERP-IT-005
 */
test("Directory不存在と観測不能を正常空履歴へ変換しない", (t) => {
  const s = fixture(t);
  assert.equal(
    listExecutions({ ...s, directory: path.join(s.directory, "missing") })
      .status,
    "blocked",
  );
  assert.equal(listExecutions({ ...s, retentionDays: 0 }).status, "blocked");
});
/** 複数の専用子Processを競合させ、全終了後に一件保存・異内容上書きなしを実履歴で確認する。
 * @trace ERP-IT-002
 */
test("正規Writerの複数Processは一件だけを保存し競合内容を上書きしない", async (t) => {
  const s = fixture(t),
    script = fileURLToPath(
      new URL(
        "../fixtures/execution-intelligence-store-writer.ts",
        import.meta.url,
      ),
    );
  const outcomes = await Promise.all(
    ["app", "app", "different"].map(
      (application) =>
        new Promise<{ status: string; reason: string }>((resolve, reject) => {
          const child = spawn(
            process.execPath,
            [script, s.directory, application],
            { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
          );
          let output = "",
            expired = false;
          const timer = setTimeout(() => {
            expired = true;
            child.kill();
          }, 15000);
          child.stdout.on("data", (b) => {
            if (output.length < 8192) output += String(b);
          });
          child.once("error", reject);
          child.once("close", (code) => {
            clearTimeout(timer);
            if (expired || code !== 0) reject(Error("fixture_child_failed"));
            else {
              try {
                resolve(JSON.parse(output));
              } catch {
                reject(Error("fixture_child_output_invalid"));
              }
            }
          });
        }),
    ),
  );
  assert.ok(outcomes.some((r) => r.status === "completed"));
  for (const outcome of outcomes)
    assert.ok(
      outcome.status === "completed" ||
        ["lock_exists", "record_identity_conflict"].includes(outcome.reason),
    );
  const r = listExecutions(s);
  assert.equal(r.status, "completed");
  if (r.status === "completed") assert.equal(r.value.total, 1);
});
/** readyを確認した今回子Processだけを終了し、Lock残存と再入場拒否を確認後にfixtureを回収する。
 * @trace ERP-IT-002
 */
test("WriterのCrash残存は自動回収せず再入場を拒否する", async (t) => {
  const s = fixture(t),
    script = fileURLToPath(
      new URL(
        "../fixtures/execution-intelligence-store-writer.ts",
        import.meta.url,
      ),
    );
  const child = spawn(process.execPath, [script, s.directory, "hold"], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let ready = false;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => child.kill(), 15000);
    child.stdout.once("data", (b) => {
      ready = String(b).trim() === "ready";
      child.kill();
    });
    child.once("error", reject);
    child.once("close", () => {
      clearTimeout(timer);
      ready ? resolve() : reject(Error("fixture_child_not_ready"));
    });
  });
  const before = fs.readFileSync(
    path.join(s.directory, "execution-intelligence.history.lock"),
  );
  assert.equal(
    createExecution(s, { executionId: "after-crash", startedAt }).status,
    "blocked",
  );
  assert.deepEqual(
    fs.readFileSync(
      path.join(s.directory, "execution-intelligence.history.lock"),
    ),
    before,
  );
});
