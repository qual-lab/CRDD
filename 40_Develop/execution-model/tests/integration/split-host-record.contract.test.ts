/**
 * 分割Host技術記録の保存、読取り、失敗境界を実ファイルで検証する。
 * @responsibility 同じRepository・操作・改訂だけを確定し、途中記録を不存在にしない。
 * @trace PRL-IT-013
 * @level IT
 * @boundary 外部Host資源、Docker、Providerの要求は発行しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  observeWorkHostRecord,
  readWorkHostRecovery,
  saveWorkHostRecord,
} from "../../src/recovery/host-record.ts";
import { trackWorkPublication } from "../../src/store/codec.ts";
import { scopeName } from "../../src/store/lock.ts";
import { prepareWorkStorage } from "../../src/workspace/prepare.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

function fixture(t: test.TestContext) {
  const directory = createRepositoryTestDirectory("split-host-record-");
  t.after(directory.cleanup);
  const root = path.join(directory.path, ".crdd");
  assert.equal(prepareWorkStorage(directory.path, () => true).status, "done");
  const recovery = path.join(root, "recovery");
  const lock = path.join(root, "lock");
  for (const folder of [recovery, lock])
    assert.equal(fs.statSync(folder).isDirectory(), true);
  const access = (id: string, authorized = () => true) => ({
    root: { directory: directory.path },
    revalidate: (operation: string, target: { operationId: string }) =>
      operation === "operation.record" &&
      target.operationId === id &&
      authorized(),
  });
  return { root, recovery, lock, access };
}

test("技術記録の保存は書込み前の拒否と置換後の照合失敗を区別する", (t) => {
  const { recovery } = fixture(t);
  const deniedPath = path.join(recovery, "publication-denied.json");
  const denied = trackWorkPublication();
  assert.throws(() =>
    denied.write(
      deniedPath,
      null,
      { value: 1 },
      () => true,
      () => {
        throw new Error("test_before_write_denied");
      },
    ),
  );
  assert.equal(denied.state, "not_issued");
  assert.equal(fs.existsSync(deniedPath), false);
  assert.equal(fs.existsSync(`${deniedPath}.pending`), false);

  const replacedPath = path.join(recovery, "publication-replaced.json");
  const replaced = trackWorkPublication();
  assert.throws(() =>
    replaced.write(
      replacedPath,
      null,
      { value: 2 },
      () => !fs.existsSync(replacedPath),
    ),
  );
  assert.equal(replaced.state, "unconfirmed");
  assert.deepEqual(JSON.parse(fs.readFileSync(replacedPath, "utf8")), {
    value: 2,
  });

  const savedPath = path.join(recovery, "publication-saved.json");
  const saved = trackWorkPublication();
  const bytes = saved.write(savedPath, null, { value: 3 }, () => true);
  assert.equal(saved.state, "confirmed");
  assert.deepEqual(fs.readFileSync(savedPath), bytes);
});

function intent(operationId: string) {
  return {
    kind: "host_operation",
    operationId,
    recoveryId: `host-operation.${operationId}`,
    purpose: "task",
    resources: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    phase: "preparing",
    rootIdentity: null,
    childIdentities: {},
    cleanup: "not_requested",
  } as const;
}

test("Host技術記録は操作別の版で確定し、同じ内容は再出版しない", (t) => {
  const { recovery, access } = fixture(t);
  const first = intent("OP-000001");
  const other = intent("OP-000002");
  const firstAccess = access(first.operationId);
  assert.deepEqual(observeWorkHostRecord(firstAccess, first.recoveryId), {
    status: "missing",
  });
  assert.deepEqual(
    saveWorkHostRecord(firstAccess, { ...first, cleanup: "pending" }, null),
    {
      status: "blocked",
      reason: "invalid_transition",
    },
  );
  const original = saveWorkHostRecord(firstAccess, first, null);
  assert.equal(original.status, "saved");
  assert.equal(original.version.revision, 1);
  const file = path.join(
    recovery,
    `host-operation.repository.${first.operationId}.json`,
  );
  const before = fs.statSync(file, {
    bigint: true,
  });
  assert.deepEqual(
    saveWorkHostRecord(firstAccess, first, original.version),
    original,
  );
  assert.equal(
    fs.statSync(file, {
      bigint: true,
    }).ino,
    before.ino,
  );
  assert.deepEqual(saveWorkHostRecord(firstAccess, first, null), {
    status: "blocked",
    reason: "already_exists",
  });
  assert.equal(
    saveWorkHostRecord(access(other.operationId), other, null).status,
    "saved",
  );
  const terminal = { ...first, phase: "terminal", cleanup: "confirmed" };
  const completed = saveWorkHostRecord(firstAccess, terminal, original.version);
  assert.equal(completed.status, "saved");
  assert.equal(completed.version.revision, 2);
  assert.notEqual(
    completed.version.payloadSha256,
    original.version.payloadSha256,
  );
  assert.deepEqual(saveWorkHostRecord(firstAccess, first, original.version), {
    status: "blocked",
    reason: "revision_conflict",
  });
  assert.deepEqual(saveWorkHostRecord(firstAccess, first, completed.version), {
    status: "blocked",
    reason: "invalid_transition",
  });
  assert.deepEqual(observeWorkHostRecord(firstAccess, first.recoveryId), {
    ...completed,
    status: "observed",
  });
  const recovering = {
    purpose: "recovery",
    root: firstAccess.root,
    revalidate: () => true,
  };
  assert.deepEqual(
    readWorkHostRecovery(recovering, completed.record.recoveryId),
    {
      status: "recorded",
      record: completed.record,
    },
  );
  assert.deepEqual(
    readWorkHostRecovery(recovering, "host-operation.OP-000003"),
    {
      status: "missing",
    },
  );
  assert.equal(
    readWorkHostRecovery(firstAccess, completed.record.recoveryId).status,
    "unconfirmed",
  );
});

test("違うRepositoryの本文と途中記録を新品として受理しない", (t) => {
  const source = fixture(t);
  const target = fixture(t);
  const record = intent("OP-000003");
  const first = source.access(record.operationId);
  const second = target.access(record.operationId);
  assert.equal(saveWorkHostRecord(first, record, null).status, "saved");
  const stored = path.join(
    target.recovery,
    `host-operation.repository.${record.operationId}.json`,
  );
  fs.copyFileSync(path.join(source.recovery, path.basename(stored)), stored);
  assert.equal(
    observeWorkHostRecord(second, record.recoveryId).status,
    "blocked",
  );
  assert.equal(saveWorkHostRecord(second, record, null).status, "blocked");
  fs.renameSync(stored, `${stored}.pending`);
  assert.equal(
    observeWorkHostRecord(second, record.recoveryId).status,
    "blocked",
  );
  assert.equal(saveWorkHostRecord(second, record, null).status, "blocked");
  assert.equal(fs.existsSync(stored), false);
  assert.equal(fs.existsSync(`${stored}.pending`), true);
});

test("短期ロック競合と解放不明を区別し、元の回復参照を保持する", (t) => {
  const { lock, access } = fixture(t);
  const record = intent("OP-000004");
  const permitted = access(record.operationId);
  const name = scopeName("host-record", record.operationId);
  const other = acquireLock({ directory: lock, name, identity: "test-owner" });
  assert.equal(other.status, "acquired");
  try {
    assert.deepEqual(saveWorkHostRecord(permitted, record, null), {
      status: "blocked",
      reason: "lock_contended",
    });
  } finally {
    assert.equal(other.lock.release(), true);
  }
  const remove = fs.rmSync;
  fs.rmSync = ((...args: Parameters<typeof fs.rmSync>) => {
    if (String(args[0]) === path.join(lock, name))
      throw new Error("test_release_failure");
    return remove(...args);
  }) as typeof fs.rmSync;
  try {
    const result = saveWorkHostRecord(permitted, record, null);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "lock_unconfirmed");
    assert.equal(result.recoveryId, record.recoveryId);
    assert.ok(result.lockReference);
    assert.equal(result.lockReference.name, name);
    assert.ok(fs.existsSync(path.join(lock, name)));
  } finally {
    fs.rmSync = remove;
  }
});

test("認可失効では書込み前・途中・確定後を区別し本文・参照を返さない", (t) => {
  for (const timing of ["before", "locked", "pending", "after"] as const) {
    const { recovery, lock, access } = fixture(t);
    const record = intent("OP-000005");
    const stored = path.join(
      recovery,
      `host-operation.repository.${record.operationId}.json`,
    );
    let allowed = timing !== "before";
    const permitted = access(record.operationId, () => allowed);
    const open = fs.openSync;
    const rename = fs.renameSync;
    fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
      const result = open(...args);
      if (
        timing === "locked" &&
        path.dirname(String(args[0])) === lock &&
        args[1] === "wx+"
      )
        allowed = false;
      if (
        timing === "pending" &&
        String(args[0]) === `${stored}.pending` &&
        args[1] === "wx"
      )
        allowed = false;
      return result;
    }) as typeof fs.openSync;
    fs.renameSync = ((...args: Parameters<typeof fs.renameSync>) => {
      const result = rename(...args);
      if (String(args[1]) === stored) allowed = false;
      return result;
    }) as typeof fs.renameSync;
    try {
      assert.deepEqual(
        saveWorkHostRecord(permitted, record, null),
        timing === "pending" || timing === "after"
          ? { status: "unconfirmed", reason: "authorization_changed" }
          : { status: "blocked", reason: "not_authorized" },
      );
      assert.equal(fs.existsSync(stored), timing === "after");
      assert.equal(fs.existsSync(`${stored}.pending`), timing === "pending");
      assert.deepEqual(observeWorkHostRecord(permitted, record.recoveryId), {
        status: "blocked",
        reason: "not_authorized",
      });
      if (timing === "after")
        assert.equal(
          observeWorkHostRecord(access(record.operationId), record.recoveryId)
            .status,
          "observed",
        );
    } finally {
      fs.openSync = open;
      fs.renameSync = rename;
    }
  }
});

test("Hostの初回記録を作れない場合はロックを保全し回復IDを返さない", (t) => {
  const { recovery, lock, access } = fixture(t);
  const record = intent("OP-000007");
  const file = path.join(
    recovery,
    `host-operation.repository.${record.operationId}.json`,
  );
  const held = path.join(lock, scopeName("host-record", record.operationId));
  let originalGeneration: string | undefined;
  let failedWrites = 0;
  const open = fs.openSync;
  const remove = fs.rmSync;
  const writeFault = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === `${file}.pending` && args[1] === "wx") {
        failedWrites++;
        throw Error("fixture_host_record_not_written");
      }
      return open(...args);
    },
  );
  const releaseFault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === held) {
        originalGeneration = JSON.parse(
          fs.readFileSync(held, "utf8"),
        ).generation;
        throw Error("fixture_host_record_release_unconfirmed");
      }
      return remove(...args);
    },
  );
  try {
    const result = saveWorkHostRecord(access(record.operationId), record, null);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "lock_unconfirmed");
    assert.equal(failedWrites, 1);
    assert.ok(originalGeneration);
    assert.equal(result.lockReference?.generation, originalGeneration);
    assert.equal(
      JSON.parse(fs.readFileSync(held, "utf8")).generation,
      originalGeneration,
    );
    assert.deepEqual(fs.readdirSync(recovery), []);
    assert.equal(result.recoveryId, undefined);
  } finally {
    writeFault.mock.restore();
    releaseFault.mock.restore();
  }
});

test("Host初回記録の読戻しでは同じIDでも別の確定版を参照として返さない", async (t) => {
  for (const fault of ["replaced", "appeared"] as const)
    await t.test(fault, (t) => {
      const { recovery, access } = fixture(t);
      const record = intent("OP-000008");
      const file = path.join(
        recovery,
        `host-operation.repository.${record.operationId}.json`,
      );
      const pending = `${file}.pending`;
      const rename = fs.renameSync;
      const open = fs.openSync;
      let original: Buffer | undefined;
      let different: Buffer | undefined;
      let pendingReads = 0;
      const publication = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (args[0] !== pending || args[1] !== file) return rename(...args);
          original = fs.readFileSync(pending);
          const body = JSON.parse(original.toString("utf8"));
          body.record.createdAt = "2026-12-02T00:00:00.000Z";
          different = Buffer.from(`${JSON.stringify(body, null, 2)}\n`);
          if (fault === "replaced") {
            rename(...args);
            fs.writeFileSync(file, different);
          }
          throw Error("fixture_host_publication_notification_lost");
        },
      );
      const reread = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (
            fault === "appeared" &&
            different &&
            args[0] === pending &&
            args[1] === "r" &&
            ++pendingReads === 2
          )
            fs.writeFileSync(file, different, { flag: "wx" });
          return open(...args);
        },
      );
      const result = (() => {
        try {
          return saveWorkHostRecord(access(record.operationId), record, null);
        } finally {
          reread.mock.restore();
          publication.mock.restore();
        }
      })();
      assert.ok(original && different);
      assert.deepEqual(fs.readFileSync(file), different);
      if (fault === "appeared") {
        assert.ok(pendingReads >= 2);
        assert.deepEqual(fs.readFileSync(pending), original);
      } else assert.equal(fs.existsSync(pending), false);
      assert.deepEqual(result, {
        status: "unconfirmed",
        reason: "publication_unconfirmed",
      });
    });
});

test("Host初回保存を拒否してロック解放にも失敗した場合は既存IDを返さない", (t) => {
  const { recovery, lock, access } = fixture(t);
  const record = intent("OP-000010");
  const file = path.join(
    recovery,
    `host-operation.repository.${record.operationId}.json`,
  );
  const held = path.join(lock, scopeName("host-record", record.operationId));
  const permitted = access(record.operationId);
  assert.equal(
    saveWorkHostRecord(
      permitted,
      { ...record, purpose: "isolation_probe" },
      null,
    ).status,
    "saved",
  );
  const existing = fs.readFileSync(file);
  const remove = fs.rmSync;
  let originalGeneration: string | undefined;
  const release = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === held) {
        originalGeneration = JSON.parse(
          fs.readFileSync(held, "utf8"),
        ).generation;
        throw Error("fixture_host_record_release_unconfirmed");
      }
      return remove(...args);
    },
  );
  try {
    const result = saveWorkHostRecord(permitted, record, null);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "lock_unconfirmed");
    assert.ok(originalGeneration);
    assert.equal(result.lockReference?.generation, originalGeneration);
    assert.deepEqual(fs.readFileSync(file), existing);
    assert.equal(fs.existsSync(`${file}.pending`), false);
    assert.equal(result.recoveryId, undefined);
  } finally {
    release.mock.restore();
  }
});

test("Host記録の読戻し前に認可を失えば確定ファイルを開かない", (t) => {
  const { recovery, lock, access } = fixture(t);
  const record = intent("OP-000009");
  const file = path.join(
    recovery,
    `host-operation.repository.${record.operationId}.json`,
  );
  const held = path.join(lock, scopeName("host-record", record.operationId));
  const rename = fs.renameSync;
  const open = fs.openSync;
  const remove = fs.rmSync;
  let released = false;
  let checksAfterRelease = 0;
  let opensAfterRelease = 0;
  const publication = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (args[1] === file)
        throw Error("fixture_host_publication_notification_lost");
    },
  );
  const scope = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const result = remove(...args);
      if (args[0] === held) released = true;
      return result;
    },
  );
  const reads = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (released && args[0] === file) opensAfterRelease++;
      return open(...args);
    },
  );
  try {
    const permitted = access(
      record.operationId,
      () => !released || ++checksAfterRelease === 1,
    );
    assert.deepEqual(saveWorkHostRecord(permitted, record, null), {
      status: "unconfirmed",
      reason: "authorization_changed",
    });
    assert.equal(released, true);
    assert.equal(opensAfterRelease, 0);
    assert.equal(fs.existsSync(file), true);
  } finally {
    reads.mock.restore();
    scope.mock.restore();
    publication.mock.restore();
  }
});

test("認可失効とロック解放不明が重なっても公開せずに元の記録と世代を保全する", (t) => {
  const { recovery, lock, access } = fixture(t);
  const other = fixture(t);
  const record = intent("OP-000006");
  const file = path.join(
    recovery,
    `host-operation.repository.${record.operationId}.json`,
  );
  const name = scopeName("host-record", record.operationId);
  const held = path.join(lock, name);
  let allowed = true;
  let published: Buffer | undefined;
  let originalGeneration: string | undefined;
  const rename = fs.renameSync;
  const remove = fs.rmSync;
  fs.renameSync = ((...args: Parameters<typeof fs.renameSync>) => {
    const result = rename(...args);
    if (String(args[1]) === file) {
      published = fs.readFileSync(file);
      allowed = false;
    }
    return result;
  }) as typeof fs.renameSync;
  fs.rmSync = ((...args: Parameters<typeof fs.rmSync>) => {
    if (String(args[0]) === held) {
      originalGeneration = JSON.parse(fs.readFileSync(held, "utf8")).generation;
      throw new Error("test_release_failure");
    }
    return remove(...args);
  }) as typeof fs.rmSync;
  try {
    const denied = access(record.operationId, () => allowed);
    const result = saveWorkHostRecord(denied, record, null);
    assert.equal(result.status, "unconfirmed");
    assert.deepEqual(result, {
      status: "unconfirmed",
      reason: "authorization_changed",
    });
    assert.deepEqual(observeWorkHostRecord(denied, record.recoveryId), {
      status: "blocked",
      reason: "not_authorized",
    });
    assert.deepEqual(
      observeWorkHostRecord(
        other.access(record.operationId),
        record.recoveryId,
      ),
      { status: "missing" },
    );
    assert.ok(published && originalGeneration);
    assert.deepEqual(fs.readFileSync(file), published);
    assert.equal(
      JSON.parse(fs.readFileSync(held, "utf8")).generation,
      originalGeneration,
    );
  } finally {
    fs.renameSync = rename;
    fs.rmSync = remove;
  }
});
