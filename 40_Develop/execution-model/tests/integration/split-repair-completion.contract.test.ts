/**
 * 分割修復の終端記録を実ファイルで確認する。
 * @responsibility 履歴を使わず、確定した結果・元版・回復参照の組だけを保存する。
 * @trace PRL-IT-013
 * @level IT
 * @boundary 一時リポジトリ内の記録と同一の排他。実Dockerや既存保持物を操作しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  REPAIR_ACTIONS,
  REPAIR_DIRECTORIES,
} from "../../src/attempt/validation.ts";
import {
  observeWorkDockerRepairUncertainty,
  resumeWorkDockerRepair,
} from "../../src/work/docker-repair.ts";
import {
  confirmRepairFixtureOwner as owner,
  createRepairCompletionFixture as setup,
} from "../support/repair-completion.ts";

function waitingForDisposition(t: test.TestContext) {
  const f = setup(t, "retain");
  const { retention, ...record } = f.body.record;
  assert.ok(retention);
  f.write(f.file, {
    ...f.body,
    record: {
      ...record,
      phase: "awaiting_disposition",
      disposition: "pending_human_decision",
    },
  });
  const observed = f.read();
  assert.ok(observed.status === "observed");
  return { f, observed, retention };
}

test("分割修復の保持判断は同じ三用途と正確な期限だけを一度保存する", (t) => {
  const { f, observed, retention } = waitingForDisposition(t);
  const original = fs.readFileSync(f.file);
  assert.notDeepEqual(retention.targets.primary, retention.targets.failed);
  for (const receipt of [
    { ...retention, reviewAfter: "2026-10-24T00:00:00.001Z" },
    { ...retention, reviewAfter: "2026-10-23T23:59:59.999Z" },
    { ...retention, targets: { primary: null, failed: null, auxiliary: null } },
    {
      ...retention,
      targets: { ...retention.targets, primary: retention.targets.failed },
    },
  ]) {
    assert.equal(
      f.save(observed.version, { kind: "retention_handoff", receipt }).status,
      "blocked",
    );
    assert.deepEqual(fs.readFileSync(f.file), original);
    assert.equal(fs.existsSync(f.pending), false);
  }
  const { checkpoint, primaryFailure, outcome } = observed.operation;
  assert.equal(
    f.save(observed.version, {
      kind: "checkpoint",
      update: {
        phase: "settling",
        checkpoint,
        primaryFailure,
        outcome,
        disposition: "retained_by_human_decision",
      },
    }).status,
    "blocked",
  );
  const saved = f.save(observed.version, {
    kind: "retention_handoff",
    receipt: retention,
  });
  assert.ok(saved.status === "saved");
  assert.deepEqual(saved.operation, {
    ...observed.operation,
    phase: "settling",
    disposition: "retained_by_human_decision",
    retention,
  });
  const committed = fs.readFileSync(f.file);
  assert.equal(
    f.save(saved.version, { kind: "retention_handoff", receipt: retention })
      .status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(f.file), committed);
  assert.equal(fs.existsSync(f.pending), false);
});

test("分割修復の回収進捗は決定時刻や別用途を変更しない", (t) => {
  const { f, observed, retention } = waitingForDisposition(t);
  const decision = f.save(observed.version, {
    kind: "disposal_decision",
    decidedAt: retention.decidedAt,
  });
  assert.ok(decision.status === "saved" && decision.operation.disposal);
  const original = fs.readFileSync(f.file);
  const checkpoint = decision.operation.disposal.checkpoint;
  const intent = {
    intent: "saved",
    request: "not_issued",
    absence: "unobserved",
  };
  const primary = {
    ...checkpoint,
    directories: { ...checkpoint.directories, primary: intent },
  };
  const unrelated = {
    ...primary,
    directories: { ...primary.directories, failed: intent },
  };
  for (const change of [
    { kind: "disposal_decision", decidedAt: "2026-10-18T00:00:00.000Z" },
    { kind: "disposal_progress", purpose: "primary", checkpoint: unrelated },
    {
      kind: "disposal_progress",
      purpose: "primary",
      checkpoint: primary,
      outcome: null,
    },
  ]) {
    assert.equal(f.save(decision.version, change).status, "blocked");
    assert.deepEqual(fs.readFileSync(f.file), original);
    assert.equal(fs.existsSync(f.pending), false);
  }
  const advanced = f.save(decision.version, {
    kind: "disposal_progress",
    purpose: "primary",
    checkpoint: primary,
  });
  assert.ok(advanced.status === "saved");
  assert.deepEqual(advanced.operation, {
    ...decision.operation,
    disposal: { ...decision.operation.disposal, checkpoint: primary },
  });
});

test("分割修復の後続清掃は元の失敗を保ち、回収の確認だけを進める", (t) => {
  const f = setup(t, "normal");
  const failed = {
    ...f.body.record,
    checkpoint: {
      ...f.body.record.checkpoint,
      actions: Object.fromEntries(
        REPAIR_ACTIONS.map((key) => [
          key,
          { intent: "not_saved", request: "not_issued", result: "unobserved" },
        ]),
      ),
      directories: Object.fromEntries(
        REPAIR_DIRECTORIES.map((key) => [
          key,
          {
            expected: null,
            source: { state: "unobserved", identity: null },
            retained: { state: "unobserved", identity: null },
          },
        ]),
      ),
      engine: "unobserved",
      stale: "unknown",
      hostSafety: "unknown",
      cleanup: "unknown",
      cleanupFailure: "operation_cleanup_unknown",
    },
    primaryFailure: {
      stage: "repair",
      reason: "docker_repair_cleanup_unknown",
    },
    outcome: {
      status: "blocked",
      reason: "docker_repair_cleanup_unknown",
      cleanupConfirmed: false,
    },
  };
  f.write(f.file, { ...f.body, record: failed });
  const observed = f.read();
  assert.ok(observed.status === "observed");
  const original = fs.readFileSync(f.file);
  const update = {
    phase: failed.phase,
    checkpoint: failed.checkpoint,
    disposition: failed.disposition,
    primaryFailure: failed.primaryFailure,
    outcome: failed.outcome,
  };
  const confirmed = {
    ...update,
    checkpoint: { ...failed.checkpoint, cleanup: "confirmed" },
    outcome: { ...failed.outcome, cleanupConfirmed: true },
  };
  assert.equal(
    f.save(observed.version, {
      kind: "checkpoint",
      update: {
        ...update,
        checkpoint: {
          ...failed.checkpoint,
          actions: {
            ...failed.checkpoint.actions,
            stop_runtime: {
              intent: "saved",
              request: "not_issued",
              result: "unobserved",
            },
          },
        },
      },
    }).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(f.file), original);
  const saved = f.save(observed.version, {
    kind: "checkpoint",
    update: confirmed,
  });
  assert.ok(saved.status === "saved");
  assert.deepEqual(saved.operation, { ...observed.operation, ...confirmed });
  const committed = fs.readFileSync(f.file);
  for (const invalid of [
    update,
    {
      ...confirmed,
      outcome: { ...confirmed.outcome, reason: "docker_repair_failed_closed" },
    },
  ]) {
    assert.equal(
      f.save(saved.version, { kind: "checkpoint", update: invalid }).status,
      "blocked",
    );
    assert.deepEqual(fs.readFileSync(f.file), committed);
    assert.equal(fs.existsSync(f.pending), false);
  }
  const withoutPrimary = { ...failed, primaryFailure: null };
  f.write(f.file, { ...f.body, record: withoutPrimary });
  const noPrimary = f.read();
  assert.ok(noPrimary.status === "observed");
  const unchanged = fs.readFileSync(f.file);
  assert.equal(
    f.save(noPrimary.version, {
      kind: "checkpoint",
      update: confirmed,
    }).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(f.file), unchanged);
  assert.equal(fs.existsSync(f.pending), false);
});

test("分割修復の回収確定は同じ元版の新セッション開始だけで開き直せる", (t) => {
  const f = setup(t, "normal");
  f.write(f.file, {
    ...f.body,
    record: { ...f.body.record, phase: "repairing", outcome: null },
  });
  const current = f.read();
  assert.ok(current.status === "observed");
  assert.equal(current.operation.checkpoint?.cleanup, "confirmed");
  const original = fs.readFileSync(f.file);
  const checkpoint = { ...current.operation.checkpoint, cleanup: "pending" };
  const ordinary = f.save(current.version, {
    kind: "checkpoint",
    update: {
      phase: "repairing",
      checkpoint,
      disposition: "not_applicable",
      primaryFailure: null,
      outcome: null,
    },
  });
  assert.equal(ordinary.status, "blocked");
  assert.deepEqual(fs.readFileSync(f.file), original);
  assert.equal(fs.existsSync(f.pending), false);

  const begin = { kind: "session_begin", checkpoint };
  const saved = f.save(current.version, begin);
  assert.ok(saved.status === "saved");
  assert.equal(saved.version.revision, current.version.revision + 1);
  assert.equal(saved.operation.recoveryId, current.operation.recoveryId);
  assert.deepEqual(saved.operation.checkpoint, checkpoint);
  const committed = fs.readFileSync(f.file);
  assert.equal(f.save(current.version, begin).status, "blocked");
  assert.deepEqual(fs.readFileSync(f.file), committed);
  assert.equal(fs.existsSync(f.pending), false);
  assert.deepEqual(f.read(), { ...saved, status: "observed" });
});

test("分割修復は通常回収・保持引渡し・全用途回収を終端にする", async (t) => {
  for (const disposition of ["normal", "retain", "discard"] as const) {
    await t.test(disposition, (local) => {
      const f = setup(local, disposition);
      const before = f.read();
      assert.ok(before.status === "observed");
      assert.equal(before.completedAt, null);
      assert.deepEqual(f.admit(f.nonce), {
        status: "blocked",
        reason: "repair_active",
      });
      const saved = f.save(before.version);
      assert.ok(saved.status === "saved" && saved.completedAt);
      assert.equal(saved.version.revision, before.version.revision + 1);
      const stored = JSON.parse(fs.readFileSync(f.file, "utf8"));
      assert.deepEqual(stored.record, f.body.record);
      assert.deepEqual(stored.previous, before.version);
      assert.equal(stored.completedAt, saved.completedAt);
      assert.deepEqual(f.save(saved.version), saved);
      assert.equal(f.save(before.version).status, "blocked");
      assert.deepEqual(f.read(), { ...saved, status: "observed" });
      const projected = f.publicRead();
      assert.ok(projected.status === "recorded");
      assert.equal(projected.record.phase, "terminal");
      assert.deepEqual(f.admit(f.nonce), {
        status: "blocked",
        reason: "already_exists",
      });
      // 別nonceは修復の入口を通り、Hostの検査まで進む。Docker要求は発行しない。
      assert.deepEqual(f.admit("f".repeat(64)), {
        status: "blocked",
        reason: "host_unavailable",
      });
      assert.deepEqual(fs.readdirSync(f.lock), []);
    });
  }
});

test("確定した分割修復記録の不正な項目は回収済みにも不存在にもせず、上書きしない", (t) => {
  const f = setup(t, "retain");
  const before = f.read();
  assert.ok(before.status === "observed");
  const saved = f.save(before.version);
  assert.ok(saved.status === "saved" && saved.completedAt);
  assert.equal(f.publicRead().status, "recorded");

  const completed = JSON.parse(fs.readFileSync(f.file, "utf8"));
  f.write(f.file, {
    ...completed,
    record: { ...completed.record, extraCompletionProof: "unrecognized" },
  });
  const malformed = fs.readFileSync(f.file);
  assert.equal(f.read().status, "unconfirmed");
  assert.equal(f.publicRead().status, "unconfirmed");
  assert.equal(f.save(saved.version).status, "unconfirmed");
  assert.deepEqual(fs.readFileSync(f.file), malformed);
  assert.equal(fs.existsSync(f.pending), false);
  assert.deepEqual(fs.readdirSync(f.lock), []);
});

test("分割修復は未回収と取消を終端にせず、通常更新からも終端にできない", async (t) => {
  for (const disposition of ["unconfirmed", "cancelled"] as const) {
    await t.test(disposition, (local) => {
      const f = setup(local, disposition);
      const before = f.read();
      assert.ok(before.status === "observed");
      assert.deepEqual(f.save(before.version), {
        status: "blocked",
        reason: "invalid_input",
      });
      assert.deepEqual(f.read(), before);
      assert.equal(fs.existsSync(f.pending), false);
      const forged = {
        ...f.body,
        revision: 3,
        previous: before.version,
        completedAt: "2026-10-18T00:00:00.000Z",
      };
      f.write(f.file, forged);
      const bytes = fs.readFileSync(f.file);
      assert.equal(f.publicRead().status, "unconfirmed");
      assert.deepEqual(f.admit("f".repeat(64)), {
        status: "blocked",
        reason: "storage_unavailable",
      });
      assert.deepEqual(fs.readFileSync(f.file), bytes);
    });
  }
  const f = setup(t, "normal");
  const before = f.read();
  assert.ok(before.status === "observed");
  const { checkpoint, disposition, primaryFailure, outcome } = before.operation;
  assert.deepEqual(
    f.save(before.version, {
      kind: "checkpoint",
      update: {
        phase: "terminal",
        checkpoint,
        disposition,
        primaryFailure,
        outcome,
      },
    }),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.deepEqual(f.read(), before);
});

test("中断した修復終端は同じ元版・本文・時刻の候補だけを再入場で確定する", (t) => {
  const f = setup(t, "retain");
  const before = f.read();
  assert.ok(before.status === "observed");
  const initial = fs.readFileSync(f.file);
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (source: fs.PathLike, target: fs.PathLike) => {
      if (source === f.pending && target === f.file)
        throw Error("fixture_publication_stopped");
      return rename(source, target);
    },
  );
  try {
    assert.equal(f.save(before.version).status, "unconfirmed");
  } finally {
    fault.mock.restore();
  }
  const candidate = fs.readFileSync(f.pending);
  const raw = JSON.parse(candidate.toString());
  const badBase = {
    ...raw,
    previous: { ...raw.previous, payloadSha256: "0".repeat(64) },
  };
  assert.deepEqual(fs.readFileSync(f.file), initial);
  assert.equal(f.publicRead().status, "unconfirmed");
  assert.deepEqual(f.admit("f".repeat(64)), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  f.write(f.pending, badBase);
  assert.equal(
    resumeWorkDockerRepair(f.access, f.id, owner).status,
    "unconfirmed",
  );
  assert.deepEqual(fs.readFileSync(f.file), initial);
  const differentRetention = {
    ...raw,
    record: {
      ...raw.record,
      retention: {
        ...raw.record.retention,
        decidedAt: "2026-10-18T00:00:00.000Z",
        reviewAfter: "2026-10-25T00:00:00.000Z",
      },
    },
  };
  // 期限と判断時刻は相関しているため、変更後の値も正本としては復号できる。
  fs.unlinkSync(f.pending);
  f.write(f.file, differentRetention);
  assert.equal(f.read().status, "observed");
  fs.writeFileSync(f.file, initial);
  f.write(f.pending, differentRetention);
  const altered = fs.readFileSync(f.pending);
  assert.equal(f.publicRead().status, "unconfirmed");
  assert.equal(
    resumeWorkDockerRepair(f.access, f.id, owner).status,
    "unconfirmed",
  );
  assert.deepEqual(fs.readFileSync(f.file), initial);
  assert.deepEqual(fs.readFileSync(f.pending), altered);
  fs.writeFileSync(f.pending, candidate);
  const saved = resumeWorkDockerRepair(f.access, f.id, owner);
  assert.ok(saved.status === "saved");
  assert.equal(saved.completedAt, raw.completedAt);
  assert.deepEqual(fs.readFileSync(f.file), candidate);
  assert.equal(fs.existsSync(f.pending), false);
});

test("初回の途中版では復号できるチェックポイントも受け付けない", (t) => {
  const f = setup(t, "normal");
  assert.equal(f.read().status, "observed");
  const initialWithCheckpoint = { ...f.body, revision: 1, previous: null };
  // 正本として読める値で、初回の出版条件だけを反証する。
  f.write(f.file, initialWithCheckpoint);
  assert.equal(f.read().status, "observed");
  fs.renameSync(f.file, f.pending);
  const before = fs.readFileSync(f.pending);
  assert.equal(
    resumeWorkDockerRepair(f.access, f.id, owner).status,
    "unconfirmed",
  );
  assert.equal(fs.existsSync(f.file), false);
  assert.deepEqual(fs.readFileSync(f.pending), before);
});

test("修復の途中版確定は同じ内容の別実体に差し替えられたら成功しない", async (t) => {
  for (const cut of ["pending", "base", "after_rename"] as const) {
    await t.test(cut, (local) => {
      const f = setup(local, "normal");
      const before = f.read();
      assert.ok(before.status === "observed");
      const rename = fs.renameSync;
      const stop = local.mock.method(
        fs,
        "renameSync",
        (source: fs.PathLike, target: fs.PathLike) => {
          if (source === f.pending && target === f.file)
            throw Error("fixture_publication_stopped");
          return rename(source, target);
        },
      );
      try {
        assert.equal(f.save(before.version).status, "unconfirmed");
      } finally {
        stop.mock.restore();
      }
      const initial = fs.readFileSync(f.file);
      const candidate = fs.readFileSync(f.pending);
      const replaced = cut === "pending" ? f.pending : f.file;
      const replacedBytes = cut === "base" ? initial : candidate;
      const held = path.join(f.access.root.directory, "fixture-replaced.json");
      let replacedFile = false;
      const replace = () => {
        rename(replaced, held);
        fs.writeFileSync(replaced, replacedBytes, { flag: "wx" });
        replacedFile = true;
      };
      const open = fs.openSync;
      const close = fs.closeSync;
      let readHandle: number | undefined;
      let renames = 0;
      const opening = local.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          const descriptor = open(...args);
          if (
            cut !== "after_rename" &&
            args[0] === replaced &&
            args[1] === "r" &&
            !replacedFile
          )
            readHandle = descriptor;
          return descriptor;
        },
      );
      const closing = local.mock.method(
        fs,
        "closeSync",
        (descriptor: number) => {
          close(descriptor);
          if (readHandle === descriptor) {
            readHandle = undefined;
            replace();
          }
        },
      );
      const publishing = local.mock.method(
        fs,
        "renameSync",
        (source: fs.PathLike, target: fs.PathLike) => {
          if (source === f.pending && target === f.file) {
            renames++;
            rename(source, target);
            if (cut === "after_rename") replace();
          } else rename(source, target);
        },
      );
      const result = (() => {
        try {
          return resumeWorkDockerRepair(f.access, f.id, owner);
        } finally {
          publishing.mock.restore();
          closing.mock.restore();
          opening.mock.restore();
        }
      })();
      assert.equal(replacedFile, true);
      assert.equal(result.status, "unconfirmed");
      assert.deepEqual(result, {
        status: "unconfirmed",
        publication: cut === "after_rename" ? "unconfirmed" : "not_issued",
        recoveryId: f.id,
      });
      assert.notEqual(
        fs.lstatSync(held, { bigint: true }).ino,
        fs.lstatSync(replaced, { bigint: true }).ino,
      );
      assert.deepEqual(fs.readFileSync(held), replacedBytes);
      assert.deepEqual(fs.readFileSync(replaced), replacedBytes);
      if (cut === "after_rename") {
        assert.equal(renames, 1);
        assert.equal(fs.existsSync(f.pending), false);
      } else {
        assert.equal(renames, 0);
        assert.deepEqual(fs.readFileSync(f.file), initial);
        assert.deepEqual(fs.readFileSync(f.pending), candidate);
      }
    });
  }
});

test("別修復は完了した元記録を期限前でも無上書きで退避して開始できる", (t) => {
  const f = setup(t, "retain");
  const before = f.read();
  assert.ok(before.status === "observed");
  const other = f.newRepair("f".repeat(64));
  assert.equal(other.create().status, "blocked");
  assert.equal(fs.existsSync(f.archive), false);
  const completed = f.save(before.version);
  assert.ok(completed.status === "saved" && completed.completedAt);
  const old = fs.readFileSync(f.file);
  assert.equal(f.newRepair(f.nonce).create().status, "blocked");
  assert.equal(fs.existsSync(f.archive), false);
  const accepted = other.create();
  assert.ok(accepted.status === "saved");
  assert.equal(accepted.operation.recoveryId, other.id);
  assert.equal(accepted.version.revision, 1);
  assert.equal(accepted.completedAt, null);
  assert.deepEqual(fs.readFileSync(f.archive), old);
  assert.equal(fs.lstatSync(f.archive).nlink, 1);
  assert.deepEqual(f.read(), { ...completed, status: "observed" });
  assert.deepEqual(resumeWorkDockerRepair(f.access, f.id, owner), {
    ...completed,
    status: "observed",
  });
  assert.equal(f.newRepair(f.nonce).observe().status, "missing");
  assert.equal(f.newRepair(f.nonce).create().status, "blocked");
  assert.equal(other.observe().status, "recorded");
  assert.equal(f.admit(f.nonce).status, "blocked");
  const works = path.join(path.dirname(path.dirname(f.file)), "works");
  fs.renameSync(works, `${works}.fixture`);
  fs.unlinkSync(f.file); // 退避記録だけ残った構成は、旧Snapshotの根拠にしない。
  assert.equal(f.publicRead().status, "unconfirmed");
  assert.deepEqual(fs.readFileSync(f.archive), old);
  assert.deepEqual(fs.readdirSync(f.lock), []);
});

test("退避先が先に作られても上書きせず、同値でも別実体なら退避を再開しない", (t) => {
  const f = setup(t, "normal");
  const initial = f.read();
  assert.ok(initial.status === "observed");
  assert.equal(f.save(initial.version).status, "saved");
  const original = fs.readFileSync(f.file);
  const other = f.newRepair("f".repeat(64));
  const link = fs.linkSync;
  const intervening = t.mock.method(
    fs,
    "linkSync",
    (source: fs.PathLike, target: fs.PathLike) => {
      if (source === f.file && target === f.archive)
        fs.writeFileSync(target, original, { flag: "wx" });
      return link(source, target);
    },
  );
  try {
    assert.deepEqual(other.create(), {
      status: "unconfirmed",
      publication: "unconfirmed",
      recoveryId: f.id,
    });
  } finally {
    intervening.mock.restore();
  }
  assert.equal(other.create().status, "unconfirmed");
  assert.equal(fs.existsSync(f.pending), false);
  for (const name of [f.file, f.archive]) {
    assert.deepEqual(fs.readFileSync(name), original);
    assert.equal(fs.lstatSync(name).nlink, 1);
  }
});

test("退避の途中停止後も旧記録を失わず、新しい修復を未受付から再開できる", async (t) => {
  for (const [timing, exactResume] of [
    ["before_unlink", false],
    ["before_unlink", true],
    ["after_unlink", false],
  ] as const) {
    await t.test(
      `${timing}:${exactResume ? "old_id" : "new_repair"}`,
      (local) => {
        const f = setup(local, "discard");
        const before = f.read();
        assert.ok(before.status === "observed");
        const completed = f.save(before.version);
        assert.ok(completed.status === "saved");
        const original = fs.readFileSync(f.file);
        const other = f.newRepair("f".repeat(64));
        const unlink = fs.unlinkSync;
        const stop = local.mock.method(
          fs,
          "unlinkSync",
          (target: fs.PathLike) => {
            if (target !== f.file) return unlink(target);
            if (timing === "after_unlink") unlink(target);
            throw Error("fixture_archive_interruption");
          },
        );
        try {
          assert.deepEqual(other.create(), {
            status: "unconfirmed",
            publication: "unconfirmed",
            recoveryId: f.id,
          });
        } finally {
          stop.mock.restore();
        }
        assert.deepEqual(fs.readFileSync(f.archive), original);
        assert.equal(fs.existsSync(f.pending), false);
        assert.equal(
          other.observe().status,
          timing === "before_unlink" ? "unconfirmed" : "missing",
        );
        if (timing === "before_unlink") {
          assert.equal(f.publicRead().status, "unconfirmed");
          assert.equal(fs.lstatSync(f.file).nlink, 2);
          assert.deepEqual(f.admit("f".repeat(64)), {
            status: "blocked",
            reason: "storage_unavailable",
          });
        } else {
          assert.deepEqual(f.read(), { ...completed, status: "observed" });
          assert.deepEqual(f.admit(f.nonce), {
            status: "blocked",
            reason: "already_exists",
          });
        }
        if (exactResume) {
          assert.deepEqual(resumeWorkDockerRepair(f.access, f.id, owner), {
            ...completed,
            status: "observed",
          });
          assert.equal(fs.existsSync(f.file), false);
          assert.equal(fs.existsSync(f.pending), false);
          assert.equal(other.observe().status, "missing");
        }
        const rename = fs.renameSync;
        const stopNew = local.mock.method(
          fs,
          "renameSync",
          (source: fs.PathLike, target: fs.PathLike) => {
            if (source === f.pending && target === f.file)
              throw Error("fixture_new_repair_interruption");
            return rename(source, target);
          },
        );
        try {
          const waiting = other.create();
          assert.ok(waiting.status === "unconfirmed");
          assert.equal(waiting.recoveryId, other.id);
        } finally {
          stopNew.mock.restore();
        }
        assert.deepEqual(f.read(), { ...completed, status: "observed" });
        assert.deepEqual(fs.readFileSync(f.archive), original);
        assert.equal(other.observe().status, "unconfirmed");
        assert.deepEqual(f.admit("f".repeat(64)), {
          status: "blocked",
          reason: "storage_unavailable",
        });
        const accepted = resumeWorkDockerRepair(f.access, other.id, owner);
        assert.ok(
          accepted.status === "saved" && accepted.version.revision === 1,
        );
        assert.equal(fs.existsSync(f.pending), false);
        assert.equal(fs.lstatSync(f.archive).nlink, 1);
        assert.deepEqual(f.read(), { ...completed, status: "observed" });
        assert.deepEqual(fs.readdirSync(f.lock), []);
      },
    );
  }
});

test("所有者確認中に固定名が差し替わってもどちらの記録も消さない", (t) => {
  const f = setup(t, "normal");
  const initial = f.read();
  assert.ok(initial.status === "observed");
  assert.equal(f.save(initial.version).status, "saved");
  const original = fs.readFileSync(f.file);
  const moved = `${f.file}.fixture-displaced`;
  let swapped = false;
  const other = f.newRepair("f".repeat(64));
  const interrupted = other.create(() => {
    if (!swapped && fs.existsSync(f.archive)) {
      swapped = true;
      fs.renameSync(f.file, moved);
      fs.writeFileSync(f.file, "fixture_wrong_file\n", { flag: "wx" });
    }
    return true;
  });
  assert.equal(swapped, true);
  assert.deepEqual(interrupted, {
    status: "unconfirmed",
    publication: "unconfirmed",
    recoveryId: f.id,
  });
  assert.equal(fs.readFileSync(f.file, "utf8"), "fixture_wrong_file\n");
  assert.deepEqual(fs.readFileSync(f.archive), original);
  assert.deepEqual(fs.readFileSync(moved), original);
  assert.equal(fs.existsSync(f.pending), false);
});

test("退避確定後に新規書込み前の認可を失っても退避元の参照を保全する", (t) => {
  const f = setup(t, "normal");
  const initial = f.read();
  assert.ok(initial.status === "observed");
  const completed = f.save(initial.version);
  assert.ok(completed.status === "saved");
  const original = fs.readFileSync(f.file);
  const other = f.newRepair("f".repeat(64));
  let postMoveChecks = 0;
  const interrupted = other.create(() =>
    fs.existsSync(f.archive) && !fs.existsSync(f.file)
      ? ++postMoveChecks < 2
      : true,
  );
  assert.deepEqual(interrupted, { status: "unconfirmed" });
  const evidence = observeWorkDockerRepairUncertainty(f.access, interrupted);
  assert.equal(evidence?.publication, "confirmed");
  assert.equal(evidence?.recoveryId, f.id);
  assert.equal(
    observeWorkDockerRepairUncertainty(f.access, { ...interrupted }),
    null,
  );
  assert.deepEqual(fs.readFileSync(f.archive), original);
  assert.equal(fs.existsSync(f.file), false);
  assert.equal(fs.existsSync(f.pending), false);
  assert.equal(other.observe().status, "missing");
  assert.deepEqual(f.read(), { ...completed, status: "observed" });
});
