/**
 * Coordinatorの履歴保存試行を実Filesystemで確認する。
 *
 * @packageDocumentation
 * @responsibility 30日保持と保存中断の再入場を反証する。
 * @trace PRL-IT-012
 * @trace PRL-IT-005
 * @level IT
 * @scope Coordinator履歴保存。
 * @boundary PRL-IT-012=Direct Boundary: 履歴Adapter→Repository Filesystem。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { retireStateRecords, transferHistory } from "../../src/index.ts";
import { initializeExecutionStore } from "../../src/composition/crud.ts";
import { encodeStateValue } from "../../src/composition/validation.ts";
import {
  acquireSnapshotPilotLock,
  acquireStorageOwner,
} from "../../src/storage/lock.ts";
import {
  ensurePhysicalExecutionDataArea,
  inspectHistorySettlement,
  readSnapshot,
  updateHistoryOwned,
} from "../../src/storage/store.ts";
import { writeSnapshot } from "../fixtures/snapshot-writer.ts";

const DAY = 24 * 60 * 60 * 1000;
const referenceTime = Date.parse("2026-10-05T00:00:00.000Z");

/** 試験入力を既存の短期保存Owner内で一回処置する。 */
function updateHistoryPilot(
  workingDirectory: Parameters<typeof acquireStorageOwner>[0],
  recordJson: string | null,
  now = Date.now(),
) {
  const acquired = acquireStorageOwner(workingDirectory);
  if (acquired.status !== "completed")
    return {
      status: "blocked" as const,
      reason: acquired.reason,
      manualRecoveryRequired: acquired.manualRecoveryRequired,
      recoveryId: acquired.recoveryId,
    };
  const owner = acquired.value;
  const result = updateHistoryOwned(owner, recordJson, now);
  return owner.release()
    ? result
    : {
        status: "blocked" as const,
        reason: "coordinator_history_owner_release_unknown",
      };
}

/**
 * 履歴確定後も同じ実行の終端を保存し、次回保守と再開で書き換えない。
 * @responsibility 実WriterでID・照合値・終端保全と履歴の一回化を反証する。
 * @trace PRL-IT-005
 * @precondition 自己生成Repositoryに資源を発行していない合成終端だけを保存する。
 * @stimulus 二回の保守と終端変更・削除・履歴確定取消を試みる。
 * @observation 実行記録・履歴行・拒否後の元本文・排他解放を確認する。
 * @oracle 同じIDと終了状態を保持し、履歴は一行、禁止変更は保存されない。
 * @cleanup fixtureの終了hookで今回Rootを回収し不存在を確認する。
 * @boundary 保存Owner・履歴・Filesystem。実AI・Docker・過去保持物は使わない。
 */
test("Host Windows: 履歴確定後も実行IDと終端を保持し二重搬送と再開を拒否する", (t) => {
  const f = fixture(t);
  const current = readSnapshot({ directory: f.root }, "binding-a");
  assert.ok(current.value);
  const queue = {
    queueId: "execution-retained",
    historySettled: false,
    projectId: "project-a",
    milestoneId: null,
    requestHash: "a".repeat(64),
    scopeHash: "b".repeat(64),
    repositoryRevision: "c".repeat(40),
    originLane: "interactive" as const,
    state: "completed" as const,
    generation: 1,
    ownerGeneration: null,
    resumeCondition: null,
    resultReference: null,
    workspaceId: null,
    singleTask: {
      principalId: "principal-a",
      mode: "read_only_advice" as const,
      executionSelection: {
        provider: "codex" as const,
        modelIdentifier: "gpt-5.5",
        identifierKind: "exact" as const,
        reasoningEffort: "medium" as const,
        purpose: "advice" as const,
        catalogIdentity: "a".repeat(64),
        configIdentity: "b".repeat(64),
        role: "advice" as const,
        workType: null,
        source: "role_default" as const,
      },
      taskId: "task-retained",
      attemptId: "attempt-retained",
      operationId: "operation-retained",
      phase: "settled" as const,
      status: "completed" as const,
      reason: null,
      cleanupConfirmed: true,
      recoveryIds: [],
    },
  };
  const leaseEvidence = (["acquired", "released"] as const).map(
    (disposition) => {
      const content = {
        kind: "project-operation" as const,
        queueId: queue.queueId,
        ownerGeneration: "owner-retained",
        ownerProcessId: process.pid,
        disposition,
      };
      return {
        schema: "crdd-execution-model/storage-envelope/v2" as const,
        schemaRevision: 1 as const,
        recordKind: "lease-evidence" as const,
        repositoryBindingId: "binding-a",
        projectId: queue.projectId,
        createdGeneration: 1,
        updatedGeneration: disposition === "acquired" ? 1 : 2,
        contentHash: createHash("sha256")
          .update(encodeStateValue(content))
          .digest("hex"),
        content,
      };
    },
  );
  const seeded = writeSnapshot(
    { directory: f.root },
    "binding-a",
    encodeStateValue({
      ...current.value,
      snapshotRevision: current.value.snapshotRevision + 1,
      queueEntries: [queue],
      leaseEvidence,
    }),
    current.value.snapshotRevision,
  );
  assert.equal(seeded.status, "completed", seeded.reason);
  const initializedQueue = readSnapshot({ directory: f.root }, "binding-a");
  assert.ok(initializedQueue.value);
  const premature = writeSnapshot(
    { directory: f.root },
    "binding-a",
    encodeStateValue({
      ...initializedQueue.value,
      snapshotRevision: initializedQueue.value.snapshotRevision + 1,
      queueEntries: [{ ...queue, historySettled: true, generation: 2 }],
    }),
    initializedQueue.value.snapshotRevision,
  );
  assert.equal(premature.status, "blocked");
  const settled = retireStateRecords(
    historyInput(f.root),
    "binding-a",
    referenceTime,
  );
  assert.equal(settled.status, "completed", settled.reason);
  const saved = readSnapshot({ directory: f.root }, "binding-a");
  assert.ok(saved.value);
  assert.deepEqual(saved.value.queueEntries, [
    { ...queue, historySettled: true, generation: 2 },
  ]);
  assert.deepEqual(saved.value.leaseEvidence, []);
  const history = fs.readFileSync(f.current);
  assert.equal(history.toString("utf8").trimEnd().split("\n").length, 1);
  const repeated = retireStateRecords(
    historyInput(f.root),
    "binding-a",
    referenceTime + 1,
  );
  assert.equal(repeated.status, "completed", repeated.reason);
  assert.deepEqual(fs.readFileSync(f.current), history);
  const before = readSnapshot({ directory: f.root }, "binding-a");
  assert.ok(before.value);
  for (const entries of [
    [],
    [{ ...before.value.queueEntries[0], historySettled: false }],
    [
      {
        ...before.value.queueEntries[0],
        state: "queued",
        historySettled: false,
      },
    ],
    [{ ...before.value.queueEntries[0], requestHash: "d".repeat(64) }],
  ]) {
    const refused = writeSnapshot(
      { directory: f.root },
      "binding-a",
      encodeStateValue({
        ...before.value,
        snapshotRevision: before.value.snapshotRevision + 1,
        queueEntries: entries,
        ...(entries.length ? {} : {}),
      }),
      before.value.snapshotRevision,
    );
    assert.equal(refused.status, "blocked");
    assert.deepEqual(
      readSnapshot({ directory: f.root }, "binding-a").value,
      before.value,
    );
  }
});

/**
 * 通常保守から同じ要約集合を再提示し、個別退役条件を維持する。
 * @responsibility 先行trimが保存途中のbatchを別意図へ置換しないことを確認する。
 * @trace PRL-IT-005
 * @precondition 自己所有Rootに二件の未搬送要約があり、対応Queueの退役条件は成立していない。
 * @stimulus 履歴rename前に一度停止させ、同じ保守入口へ再入場する。
 * @observation 確定履歴の二行、pending不存在、現在要約の保持を確認する。
 * @oracle 二重出版せず、履歴確定だけでQueue等の退役条件を代替しない。
 * @cleanup 注入を復元し、自己生成Rootを終了hookで清掃する。
 * @boundary PRL-IT-005=Direct Boundary: 通常保守→共通保存Owner→履歴再入場。
 */
test("Host Windows: 通常保守も同じ要約batchで再入場し退役条件を維持する", (t) => {
  const f = fixture(t);
  const current = readSnapshot({ directory: f.root }, "binding-a");
  assert.ok(current.value);
  const records = [JSON.parse(row("first")), JSON.parse(row("second"))];
  const saved = writeSnapshot(
    { directory: f.root },
    "binding-a",
    encodeStateValue({
      ...current.value,
      snapshotRevision: current.value.snapshotRevision + 1,
      historyPending: records,
    }),
    current.value.snapshotRevision,
  );
  assert.equal(saved.status, "completed", saved.reason);
  const rename = fs.renameSync;
  let hits = 0;
  const mock = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (String(args[1]) === f.current) {
        hits += 1;
        throw new Error("synthetic_history_rename_failure");
      }
      return Reflect.apply(rename, fs, args);
    },
  );
  try {
    assert.equal(
      retireStateRecords(historyInput(f.root), "binding-a", referenceTime)
        .status,
      "blocked",
    );
    assert.equal(hits, 1);
  } finally {
    mock.mock.restore();
  }
  assert.equal(fs.existsSync(f.pending), true);
  const resumed = retireStateRecords(
    historyInput(f.root),
    "binding-a",
    referenceTime,
  );
  assert.equal(resumed.status, "completed", resumed.reason);
  assert.equal(fs.existsSync(f.pending), false);
  const history = fs
    .readFileSync(f.current, "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line).summary.record.id);
  assert.deepEqual(history, ["first", "second"]);
  assert.deepEqual(
    readSnapshot({ directory: f.root }, "binding-a").value?.historyPending,
    records,
  );
});

/**
 * 設定期間と保存時の期限根拠を確認する。
 * @responsibility 追加、清掃、未搬送証明へ一つの保持方針を接続する。
 * @trace PRL-IT-012
 * @precondition 自己所有Repositoryを使用する。
 * @stimulus 7日、90日への変更と不正設定、旧Headerを与える。
 * @observation JSONL行とsettlement結果を確認する。
 * @oracle 設定変更が過去の期限処置を捏造せず旧形式を拒否する。
 * @cleanup fixtureがexact Rootを回収する。
 * @boundary PRL-IT-012=Direct Boundary: 履歴Adapter→Repository設定とJSONL。
 */
test("Host Windows: 保持期間は設定可能で保存時の期限根拠を維持する", (t) => {
  const f = fixture(t);
  const config = path.join(f.root, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  const file = path.join(config, "coordinator.json");
  fs.writeFileSync(
    path.join(config, "execution-intelligence.json"),
    "invalid_other_tool",
  );
  const policy = {
    schemaRevision: 1,
    historyRetentionDays: 7,
  };
  fs.writeFileSync(file, JSON.stringify(policy));
  assert.equal(
    updateHistoryPilot(
      historyInput(f.root),
      row("eight", referenceTime - 8 * DAY),
      referenceTime,
    ).status,
    "completed",
  );
  assert.equal(
    updateHistoryPilot(
      historyInput(f.root),
      row("seven", referenceTime - 7 * DAY),
      referenceTime,
    ).status,
    "completed",
  );
  let acquired = acquireSnapshotPilotLock(historyInput(f.root));
  if (acquired.status !== "completed") throw new Error("owner");
  try {
    fs.writeFileSync(
      file,
      JSON.stringify({
        ...policy,
        historyRetentionDays: 90,
      }),
    );
    assert.equal(acquired.value.release(), true);
    acquired = acquireSnapshotPilotLock(historyInput(f.root));
    if (acquired.status !== "completed") throw new Error("updated_owner");
    assert.equal(
      inspectHistorySettlement(
        acquired.value,
        JSON.parse(row("eight", referenceTime - 8 * DAY)),
        referenceTime,
      ),
      null,
    );
    assert.equal(
      inspectHistorySettlement(
        acquired.value,
        JSON.parse(row("seven", referenceTime - 7 * DAY)),
        referenceTime,
      ),
      "recorded",
    );
    assert.equal(
      updateHistoryOwned(
        acquired.value,
        row("thirty-one", referenceTime - 31 * DAY),
        referenceTime,
      ).status,
      "completed",
    );
    assert.equal(
      inspectHistorySettlement(
        acquired.value,
        JSON.parse(row("thirty-one", referenceTime - 31 * DAY)),
        referenceTime,
      ),
      "recorded",
    );
    fs.writeFileSync(file, "{}");
    const bytes = fs.readFileSync(f.current, "utf8");
    assert.equal(
      updateHistoryOwned(acquired.value, row("invalid"), referenceTime).status,
      "blocked",
    );
    assert.equal(fs.readFileSync(f.current, "utf8"), bytes);
    assert.equal(
      inspectHistorySettlement(
        acquired.value,
        JSON.parse(row("seven", referenceTime - 7 * DAY)),
        referenceTime,
      ),
      null,
    );
    fs.writeFileSync(file, JSON.stringify(policy));
    const lines = bytes.trimEnd().split("\n");
    const header = JSON.parse(lines[0] ?? "{}");
    delete header.historyRetentionDays;
    header.contract = "crdd-coordinator/history-pilot/v1";
    fs.writeFileSync(
      f.current,
      `${JSON.stringify(header)}\n${lines.slice(1).join("\n")}\n`,
    );
    assert.equal(
      updateHistoryOwned(acquired.value, null, referenceTime).status,
      "blocked",
    );
  } finally {
    if (acquired.status === "completed")
      assert.equal(acquired.value.release(), true);
  }
});

/**
 * 現在状態から履歴への二段確定を確認する。
 * @responsibility 未搬送要約を消さず、確定後の再送を重複させない。
 * @trace PRL-IT-005
 * @precondition 自己所有Repositoryの固定Snapshotを使用する。
 * @stimulus 偽造Owner、未搬送削除、履歴と現在状態の途中置換失敗を与える。
 * @observation 正確な行、pending、現在状態と再送後の件数を確認する。
 * @oracle 履歴確定前には現在値を残し、期限処置と保存済みを区別する。
 * @cleanup exact fixtureを回収する。
 * @boundary PRL-IT-005=Direct Boundary: Snapshot搬送→JSONLと固定pending。
 */
test("Host Windows: 終了要約搬送は同じOwnerで二段確定する", (t) => {
  for (const failure of ["none", "history", "snapshot"] as const) {
    const f = fixture(t);
    const acquired = acquireSnapshotPilotLock(historyInput(f.root));
    assert.equal(acquired.status, "completed");
    if (acquired.status !== "completed")
      throw new Error("owner_fixture_failed");
    const owner = acquired.value;
    assert.equal(
      updateHistoryOwned({ ...owner }, row("forged"), referenceTime).status,
      "blocked",
    );
    assert.equal(owner.release(), true);
    assert.equal(
      updateHistoryOwned(owner, row("released"), referenceTime).status,
      "blocked",
    );
    assert.equal(fs.existsSync(f.directory), true);
    const initial = readSnapshot({ directory: f.root }, "binding-a");
    assert.ok(initial.value);
    const rows = [
      JSON.parse(row("one")),
      JSON.parse(row("boundary", referenceTime - 30 * DAY)),
      JSON.parse(row("expired", referenceTime - 31 * DAY)),
    ];
    const payload = {
      schema: "crdd-execution-model/project-snapshot/v9",
      schemaRevision: 9,
      workspaces: [],
      repositoryRootHash: owner.repositoryRootHash,
      repositoryBindingId: "binding-a",
      snapshotRevision: initial.value.snapshotRevision + 1,
      projects: [],
      queueEntries: [],
      leaseEvidence: [],
      leaseIntents: [],
      results: [],
      historyPending: rows,
      decisions: [],
      blockers: [],
    };
    assert.equal(
      writeSnapshot(
        { directory: f.root },
        "binding-a",
        JSON.stringify(payload),
        initial.value.snapshotRevision,
      ).status,
      "completed",
    );
    const statePath = path.join(f.directory, "state.json");
    const before = fs.readFileSync(statePath, "utf8");
    assert.equal(
      writeSnapshot(
        { directory: f.root },
        "binding-a",
        JSON.stringify({
          ...payload,
          snapshotRevision: payload.snapshotRevision + 1,
          historyPending: [],
        }),
        payload.snapshotRevision,
      ).status,
      "blocked",
    );
    assert.equal(fs.readFileSync(statePath, "utf8"), before);
    const rename = fs.renameSync;
    let historyCalls = 0;
    const mock = t.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof rename>) => {
        if (
          (failure === "history" &&
            String(args[1]) === f.current &&
            ++historyCalls === 1) ||
          (failure === "snapshot" && String(args[1]) === statePath)
        )
          throw new Error("injected_transfer_failure");
        return Reflect.apply(rename, fs, args);
      },
    );
    let transferred: ReturnType<typeof transferHistory>;
    try {
      transferred = transferHistory(
        historyInput(f.root),
        "binding-a",
        referenceTime,
      );
    } finally {
      mock.mock.restore();
    }
    if (failure !== "none") {
      assert.equal(transferred.status, "blocked");
      assert.equal(fs.readFileSync(statePath, "utf8"), before);
      if (failure === "snapshot") {
        assert.equal(
          fs.existsSync(path.join(f.directory, "state.pending.json")),
          true,
        );
        assert.equal(
          writeSnapshot(
            historyInput(f.root),
            "binding-a",
            JSON.stringify({
              ...payload,
              snapshotRevision: payload.snapshotRevision + 1,
              historyPending: [],
            }),
            payload.snapshotRevision,
          ).status,
          "completed",
        );
      }
      transferred = transferHistory(
        historyInput(f.root),
        "binding-a",
        referenceTime,
      );
    }
    assert.equal(
      transferred.status,
      "completed",
      JSON.stringify({ failure, transferred }),
    );
    if (failure === "none")
      assert.deepEqual(transferred.value, { recorded: 3, expired: 0 });
    assert.equal(
      readSnapshot({ directory: f.root }, "binding-a").value?.historyPending
        .length,
      0,
    );
    assert.equal(
      fs.readFileSync(f.current, "utf8").trimEnd().split("\n").length,
      3,
    );
    const check = acquireSnapshotPilotLock(historyInput(f.root));
    if (check.status !== "completed") throw new Error("owner_fixture_failed");
    try {
      assert.equal(
        inspectHistorySettlement(check.value, rows[0], referenceTime),
        "recorded",
      );
      assert.equal(
        inspectHistorySettlement(check.value, rows[2], referenceTime),
        "recorded",
      );
      assert.equal(
        inspectHistorySettlement(
          check.value,
          { ...rows[0], outcome: "failed", primaryFailure: "execution" },
          referenceTime,
        ),
        null,
      );
    } finally {
      assert.equal(check.value.release(), true);
    }
    assert.equal(fs.existsSync(f.pending), false);
    assert.equal(
      fs.existsSync(path.join(f.directory, "state.pending.json")),
      false,
    );
  }
});

/**
 * 履歴試験専用の保存ディレクトリを準備する。
 *
 * @responsibility 親Repository内のexact一時Rootだけを作成・回収する。
 * @trace PRL-IT-012
 * @precondition 親Repositoryが検証できる。
 * @stimulus Gitを作らず、一時ディレクトリへ実行モデルの保存領域を初期化する。
 * @observation Rootと固定履歴Pathを返す。
 * @oracle 終了後にexact Rootが存在しない。
 * @cleanup 検証したRootだけを再帰回収する。
 * @boundary PRL-IT-012=Direct Boundary: fixture→Filesystem。
 */
function fixture(t: test.TestContext) {
  const area = ensurePhysicalExecutionDataArea(
    path.resolve(fileURLToPath(new URL("../../../../", import.meta.url))),
    "tmp",
  );
  assert.ok(area, "fixture_root_invalid");
  const temporary = area.directory;
  const root = fs.mkdtempSync(path.join(temporary, "crdd-project-history-"));
  t.after(() => {
    assert.equal(path.dirname(root), temporary);
    assert.equal(fs.realpathSync.native(root), root);
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  });
  const initialized = initializeExecutionStore(
    { directory: root },
    "binding-a",
  );
  assert.equal(initialized.status, "completed", initialized.reason);
  const directory = path.join(root, ".crdd", "execution-model");
  return {
    root,
    directory,
    current: path.join(directory, "history.jsonl"),
    pending: path.join(directory, "history.pending.jsonl"),
  };
}

/**
 * 固定終了要約を作成する。
 *
 * @responsibility 秘密・自由本文を含まない入力を準備する。
 * @trace PRL-IT-012
 * @precondition IDとUTC終了時刻を指定する。
 * @stimulus 固定分類のJSONを生成する。
 * @observation JSON文字列。
 * @oracle Testが時刻とIdentityを変更できる。
 * @cleanup N/A: 局所値のみ。
 * @boundary PRL-IT-012=Direct Boundary: 入力→履歴Adapter。
 */
function row(id: string, occurredAt = referenceTime) {
  return JSON.stringify({
    id,
    occurredAt: new Date(occurredAt).toISOString(),
    outcome: "completed",
    primaryFailure: null,
    cleanup: "confirmed",
  });
}

/**
 * 保持期間と数量制限がないことを確認する。
 *
 * @responsibility 30日ちょうどを保持し、期限外だけを除く。
 * @trace PRL-IT-012
 * @precondition 旧16MiBを超える100,000行と期限外・境界の行を持つ正規履歴。
 * @stimulus 履歴を更新する。
 * @observation 行数、保持Identity、pending不存在。
 * @oracle 件数で削除せず30日境界を正しく判定する。
 * @cleanup exact fixture Rootを回収する。
 * @boundary PRL-IT-012=Direct Boundary: Adapter→Windows Filesystem。
 */
test("Host Windows: 履歴は30日だけで回収し件数で削除しない", (t) => {
  const f = fixture(t);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), null, referenceTime).status,
    "completed",
  );
  const rows = [
    row("expired", referenceTime - 30 * DAY - 1),
    row("boundary", referenceTime - 30 * DAY),
    ...Array.from({ length: 100_000 }, (_unusedValue, i) => row(`job-${i}`)),
  ];
  const body = rows
    .map((record) => {
      const value = JSON.parse(record);
      return `${encodeStateValue({
        schema: "crdd-execution-model/history-row/v3",
        occurredAt: value.occurredAt,
        summary: { schema: "crdd-coordinator/task-summary/v1", record: value },
      })}\n`;
    })
    .join("");
  assert.ok(Buffer.byteLength(body) > 16 * 1024 * 1024);
  fs.writeFileSync(f.current, body);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), null, referenceTime).status,
    "completed",
  );
  const savedRows = fs
    .readFileSync(f.current, "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line).summary.record);
  assert.equal(savedRows.length, 100_001);
  assert.equal(
    savedRows.some((item) => item.id === "expired"),
    false,
  );
  assert.equal(
    savedRows.some((item) => item.id === "boundary"),
    true,
  );
  assert.equal(fs.existsSync(f.pending), false);
  assert.deepEqual(fs.readdirSync(f.directory).sort(), [
    "history.jsonl",
    "state.json",
  ]);
});

/**
 * 同じ終了Identityの再搬送を確認する。
 *
 * @responsibility 重複を増やさず違う内容を上書きしない。
 * @trace PRL-IT-012
 * @precondition 同じIDの保存済み要約。
 * @stimulus 同一要約と異なる時刻の要約を渡す。
 * @observation 行数と拒否後の内容。
 * @oracle 一行のまま、衝突ではFile不変。
 * @cleanup exact fixture Rootを回収する。
 * @boundary PRL-IT-012=Direct Boundary: 再搬送→履歴保存。
 */
test("Host Windows: 履歴再搬送は重複せず内容衝突を拒否する", (t) => {
  const f = fixture(t);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("one"), referenceTime).status,
    "completed",
  );
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("one"), referenceTime).status,
    "completed",
  );
  const before = fs.readFileSync(f.current, "utf8");
  assert.equal(before.trimEnd().split("\n").length, 1);
  assert.equal(
    updateHistoryPilot(
      historyInput(f.root),
      row("one", referenceTime - 1),
      referenceTime,
    ).status,
    "blocked",
  );
  assert.equal(fs.readFileSync(f.current, "utf8"), before);
});

/**
 * 保存中断の二つの再入場を確認する。
 *
 * @responsibility 変更前一致と候補一致から安全に進む。
 * @trace PRL-IT-012
 * @precondition 正規保存から作った固定候補。
 * @stimulus rename前・後を再現して再入場する。
 * @observation 同じ二行とpending不存在。
 * @oracle 要約を欠落・二重化しない。
 * @cleanup exact fixture Rootを回収する。
 * @boundary PRL-IT-012=Direct Boundary: 保存中断→再入場。
 */
test("Host Windows: 履歴pendingは変更前または候補一致で再入場する", (t) => {
  const f = fixture(t);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("one"), referenceTime).status,
    "completed",
  );
  const base = fs.readFileSync(f.current);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("two"), referenceTime).status,
    "completed",
  );
  const candidate = fs.readFileSync(f.current);
  for (const current of [base, candidate]) {
    fs.writeFileSync(f.current, current);
    fs.writeFileSync(f.pending, candidate);
    assert.equal(
      updateHistoryPilot(historyInput(f.root), row("two"), referenceTime)
        .status,
      "completed",
    );
    assert.equal(
      fs.readFileSync(f.current, "utf8").trimEnd().split("\n").length,
      2,
    );
    assert.equal(fs.existsSync(f.pending), false);
  }
});

/**
 * 保存候補が現在値と不整合な場合を確認する。
 *
 * @responsibility 根拠が一致しない候補を保持する。
 * @trace PRL-IT-012
 * @precondition 別の更新後の履歴と古い候補。
 * @stimulus 再入場する。
 * @observation 両Fileの不変。
 * @oracle 上書きも削除もしない。
 * @cleanup exact fixture Rootを回収する。
 * @boundary PRL-IT-012=Direct Boundary: 不整合→拒否。
 */
test("Host Windows: 履歴pendingの不整合は両方を保持する", (t) => {
  const f = fixture(t);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("one"), referenceTime).status,
    "completed",
  );
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("two"), referenceTime).status,
    "completed",
  );
  const candidate = fs.readFileSync(f.current);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("three"), referenceTime)
      .status,
    "completed",
  );
  const before = fs.readFileSync(f.current);
  fs.writeFileSync(f.pending, candidate);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), null, referenceTime).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(f.current), before);
  assert.deepEqual(fs.readFileSync(f.pending), candidate);
});

/**
 * 期限外の破損と時計逆行を確認する。
 *
 * @responsibility 不正履歴を期限削除で隠さない。
 * @trace PRL-IT-012
 * @precondition 保存済み履歴。
 * @stimulus 破損行、部分行、未来入力、時計逆行を与える。
 * @observation blockedとFile不変。
 * @oracle 削除もpending作成もない。
 * @cleanup exact fixture Rootを回収する。
 * @boundary PRL-IT-012=Direct Boundary: 破損・時刻→拒否。
 */
test("Host Windows: 期限外の破損・部分行・時計逆行を削除へ畳まない", (t) => {
  const f = fixture(t);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("one"), referenceTime).status,
    "completed",
  );
  const valid = fs.readFileSync(f.current, "utf8");
  for (const broken of [
    `${valid}{"occurredAt":"2000-01-01T00:00:00.000Z"}\n`,
    `${valid}{`,
  ]) {
    fs.writeFileSync(f.current, broken);
    assert.equal(
      updateHistoryPilot(historyInput(f.root), null, referenceTime).status,
      "blocked",
    );
    assert.equal(fs.readFileSync(f.current, "utf8"), broken);
    assert.equal(fs.existsSync(f.pending), false);
  }
  fs.writeFileSync(f.current, valid);
  assert.equal(
    updateHistoryPilot(
      historyInput(f.root),
      row("future", referenceTime + 1),
      referenceTime,
    ).status,
    "blocked",
  );
  assert.equal(
    updateHistoryPilot(historyInput(f.root), null, referenceTime - 1).status,
    "blocked",
  );
  assert.equal(fs.readFileSync(f.current, "utf8"), valid);
  fs.writeFileSync(f.pending, "{");
  assert.equal(
    updateHistoryPilot(historyInput(f.root), null, referenceTime).status,
    "blocked",
  );
  assert.equal(fs.readFileSync(f.pending, "utf8"), "{");
});

/**
 * 排他取得後のRoot観測の差し替えを反証する。
 *
 * @responsibility 別Rootの排他で履歴を更新しない。
 * @trace PRL-IT-005
 * @precondition 二つの独立Repositoryに履歴がある。
 * @stimulus 排他取得後のRoot観測を別Rootへ差し替える。
 * @observation 拒否と両履歴・pendingの不変。
 * @oracle 別Rootへの書込み前に停止する。
 * @cleanup mockを戻しexact fixtureを回収する。
 * @boundary PRL-IT-005=Direct Boundary: 保存起点の実体観測→排他結合。
 */
test("Host Windows: 履歴保存先は取得済み排他のRootから変更できない", (t) => {
  const a = fixture(t);
  const b = fixture(t);
  assert.equal(
    updateHistoryPilot(historyInput(a.root), row("a"), referenceTime).status,
    "completed",
  );
  assert.equal(
    updateHistoryPilot(historyInput(b.root), row("b"), referenceTime).status,
    "completed",
  );
  const beforeA = fs.readFileSync(a.current);
  const beforeB = fs.readFileSync(b.current);
  const historyContext = historyInput(a.root);
  const original = fs.realpathSync.native;
  let calls = 0;
  let hasChanged = false;
  const mocked = t.mock.method(
    fs.realpathSync,
    "native",
    (...args: Parameters<typeof original>) => {
      if (String(args[0]) === a.root) {
        calls += 1;
        if (calls >= 3) {
          hasChanged = true;
          return b.root;
        }
      }
      return Reflect.apply(original, fs.realpathSync, args);
    },
  );
  try {
    assert.equal(
      updateHistoryPilot(historyContext, row("new"), referenceTime).status,
      "blocked",
    );
    assert.equal(hasChanged, true);
  } finally {
    mocked.mock.restore();
  }
  assert.deepEqual(fs.readFileSync(a.current), beforeA);
  assert.deepEqual(fs.readFileSync(b.current), beforeB);
  assert.equal(fs.existsSync(a.pending), false);
  assert.equal(fs.existsSync(b.pending), false);
});

/**
 * 保存途中の障害と再入場を反証する。
 *
 * @responsibility fsync・renameの失敗を成功にせず候補を保つ。
 * @trace PRL-IT-012
 * @precondition 正規履歴と次の終了要約。
 * @stimulus 保存境界を一回失敗させて再入場する。
 * @observation 初回停止、旧履歴不変、次回保存とpending不存在。
 * @oracle 内容を失わず同じ候補から再開する。
 * @cleanup mockを戻しexact fixtureを回収する。
 * @boundary PRL-IT-012=Direct Boundary: fsync・rename→再入場。
 */
test("Host Windows: fsyncとrename失敗後も履歴候補から再入場できる", (t) => {
  for (const method of ["fsyncSync", "renameSync"] as const) {
    const f = fixture(t);
    assert.equal(
      updateHistoryPilot(historyInput(f.root), row("one"), referenceTime)
        .status,
      "completed",
    );
    const before = fs.readFileSync(f.current);
    let hits = 0;
    const pendingDescriptors = new Set<number>();
    const open = fs.openSync;
    const close = fs.closeSync;
    const sync = fs.fsyncSync;
    const rename = fs.renameSync;
    const opened = t.mock.method(
      fs,
      "openSync",
      (target: fs.PathLike, flags: fs.OpenMode, mode?: fs.Mode) => {
        const descriptor = open(target, flags, mode);
        if (String(target) === f.pending) pendingDescriptors.add(descriptor);
        return descriptor;
      },
    );
    const closed = t.mock.method(fs, "closeSync", (descriptor: number) => {
      pendingDescriptors.delete(descriptor);
      return close(descriptor);
    });
    const synced = t.mock.method(fs, "fsyncSync", (descriptor: number) => {
      if (method === "fsyncSync" && pendingDescriptors.has(descriptor)) {
        hits += 1;
        throw new Error("injected");
      }
      return sync(descriptor);
    });
    const renamed = t.mock.method(
      fs,
      "renameSync",
      (from: fs.PathLike, to: fs.PathLike) => {
        if (
          method === "renameSync" &&
          String(from) === f.pending &&
          String(to) === f.current
        ) {
          hits += 1;
          throw new Error("injected");
        }
        return rename(from, to);
      },
    );
    try {
      assert.equal(
        updateHistoryPilot(historyInput(f.root), row("two"), referenceTime)
          .status,
        "blocked",
      );
      assert.equal(hits, 1);
    } finally {
      renamed.mock.restore();
      synced.mock.restore();
      closed.mock.restore();
      opened.mock.restore();
    }
    assert.deepEqual(fs.readFileSync(f.current), before);
    assert.equal(fs.existsSync(f.pending), true);
    assert.equal(
      updateHistoryPilot(historyInput(f.root), row("two"), referenceTime)
        .status,
      "completed",
    );
    assert.equal(
      fs.readFileSync(f.current, "utf8").trimEnd().split("\n").length,
      2,
    );
    assert.equal(fs.existsSync(f.pending), false);
  }
});

/**
 * 非単一Fileと観測不能を反証する。
 *
 * @responsibility alias・読取り失敗を不存在へ畳まない。
 * @trace PRL-IT-012
 * @precondition 正規履歴。
 * @stimulus 同じ履歴Fileに複数リンクの観測値とEACCESをそれぞれ注入する。
 * @observation blockedと元File不変。
 * @oracle 不存在として新規履歴へ置換しない。
 * @cleanup mockを戻しexact fixtureを回収する。
 * @boundary PRL-IT-012=Direct Boundary: File観測結果→拒否。OSのリンク作成は対象外。
 */
test("Host Windows: 履歴のaliasと観測不能を不存在へ畳まない", (t) => {
  const f = fixture(t);
  assert.equal(
    updateHistoryPilot(historyInput(f.root), row("one"), referenceTime).status,
    "completed",
  );
  const before = fs.readFileSync(f.current);
  const original = fs.lstatSync;
  for (const fault of ["multiple_links", "EACCES"] as const) {
    let injected = false;
    const mocked = t.mock.method(
      fs,
      "lstatSync",
      (...args: Parameters<typeof original>) => {
        if (String(args[0]) !== f.current)
          return Reflect.apply(original, fs, args);
        if (fault === "EACCES") {
          injected = true;
          throw Object.assign(new Error("injected"), { code: "EACCES" });
        }
        const stats = Reflect.apply(original, fs, args);
        if (!stats) return stats;
        stats.nlink = typeof stats.nlink === "bigint" ? 2n : 2;
        injected = true;
        return stats;
      },
    );
    try {
      assert.equal(
        updateHistoryPilot(historyInput(f.root), null, referenceTime).status,
        "blocked",
        fault,
      );
      assert.equal(injected, true, fault);
    } finally {
      mocked.mock.restore();
    }
    assert.deepEqual(fs.readFileSync(f.current), before, fault);
    assert.equal(fs.existsSync(f.pending), false, fault);
  }
});

/**
 * 上位の保持設定搬送を有限な試験入力で構成する。
 * @responsibility 取得時の日数と再検証時の現在日数を分け、変更・不正を拒否する。
 * @trace PRL-IT-012
 * @boundary 明示Context→EM履歴保存。設定Modelの検証能力は主張しない。
 */
function historyInput(root: string) {
  const readDays = (): number | null => {
    const file = path.join(root, ".crdd", "config", "coordinator.json");
    try {
      const value = JSON.parse(fs.readFileSync(file, "utf8"));
      return value.schemaRevision === 1 &&
        Number.isSafeInteger(value.historyRetentionDays) &&
        value.historyRetentionDays > 0
        ? value.historyRetentionDays
        : null;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "ENOENT" ? 30 : null;
    }
  };
  return Object.freeze({
    root: { directory: root },
    historyRetentionDays: readDays(),
    revalidate: (expected?: number) =>
      expected === undefined || readDays() === expected,
  });
}
