/**
 * 新Snapshot形式の認証記録と別Process再入場を確認する。
 * @responsibility 初期Intent・Receipt・元回復参照・Kernel Owner喪失の保存条件を維持する。
 * @trace ERB-IT-017
 * @level IT
 * @scope 通常Caseは新品Repository内の記録だけ。実子Processを使うCaseは `Host Process:` として `test:host` だけで実行する。
 * @boundary 実Docker・実AIは使用しない。Docker Isolationは公開入口の有限代役へ差し替える。
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { LockReference } from "@qual-lab/crdd-lock";
import { installAuthenticationIsolationDouble } from "../support/authentication-isolation.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

// Docker Isolationの公開入口を、CoordinatorとExecutorを読み込む前に有限代役へ差し替える。
await installAuthenticationIsolationDouble();
const {
  authenticationResourceFixture,
  createAuthenticationFixture,
  prepareAuthenticationProjection,
} = await import("../support/authentication.ts");
const { acquireProviderHomeLock } = await import("@qual-lab/crdd-executor");
const {
  runProviderHomeAuthentication,
  beginProviderAuthenticationRecovery,
  createProviderAuthenticationRecoveryRecord,
  readProviderAuthenticationResources,
  recordProviderAuthenticationResource,
  setProviderAuthenticationRecoveryCommandState,
  settleProviderAuthenticationRecovery,
} = await import("../../src/lifecycle/authentication.ts");

test("認証は旧keyの別名記録と版欄付きの正本・途中版を保全して新規Effect前に停止する", () => {
  const root = createRepositoryTestDirectory("provider-auth-old-record-");
  try {
    const hash = "b".repeat(64);
    const home = path.join(root.path, "ProviderHomes", "claude");
    const plan = prepareAuthenticationProjection(
      "claude",
      "status",
      home,
      hash.slice(0, 16),
      null,
    );
    assert.ok(plan);
    const record = createProviderAuthenticationRecoveryRecord(home, hash, plan);
    assert.ok(record);
    const parent = path.dirname(record.recordPath);
    fs.mkdirSync(parent, { recursive: true });
    const old = path.join(parent, `claude.${"a".repeat(64)}.json`);
    fs.writeFileSync(old, "unresolved-old-record");
    assert.equal(beginProviderAuthenticationRecovery(record), "unknown");
    assert.equal(fs.readFileSync(old, "utf8"), "unresolved-old-record");
    assert.equal(fs.existsSync(record.recordPath), false);
    fs.unlinkSync(old);
    fs.writeFileSync(`${old}.pending`, "unresolved-old-pending");
    assert.equal(beginProviderAuthenticationRecovery(record), "unknown");
    assert.equal(
      fs.readFileSync(`${old}.pending`, "utf8"),
      "unresolved-old-pending",
    );
    assert.equal(fs.existsSync(record.recordPath), false);
    fs.unlinkSync(`${old}.pending`);
    const { recordPath, ...payload } = record;
    const pending = `${recordPath}.pending`;
    const oldContent = `${JSON.stringify({
      contract: "crdd-coordinator/provider-authentication-recovery",
      contractRevision: 3,
      ...payload,
    })}\n`;
    for (const target of [recordPath, pending]) {
      const untouched = target === recordPath ? pending : recordPath;
      fs.writeFileSync(target, oldContent, { flag: "wx" });
      assert.equal(beginProviderAuthenticationRecovery(record), "unknown");
      assert.equal(fs.readFileSync(target, "utf8"), oldContent);
      assert.throws(() => fs.lstatSync(untouched), { code: "ENOENT" });
      fs.unlinkSync(target);
    }
    assert.equal(beginProviderAuthenticationRecovery(record), "created");
    assert.deepEqual(JSON.parse(fs.readFileSync(recordPath, "utf8")), payload);
    assert.equal(beginProviderAuthenticationRecovery(record), "existing_idle");
    assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
  } finally {
    root.cleanup();
  }
});

test("認証記録の再入場は旧版の管理領域が残る場合に認識せず停止し中身を保全する", () => {
  const root = createRepositoryTestDirectory(
    "provider-auth-management-record-",
  );
  try {
    const hash = "b".repeat(64);
    const home = path.join(root.path, "ProviderHomes", "claude");
    const plan = prepareAuthenticationProjection(
      "claude",
      "status",
      home,
      hash.slice(0, 16),
      null,
    );
    assert.ok(plan);
    const record = createProviderAuthenticationRecoveryRecord(home, hash, plan);
    assert.ok(record);
    assert.equal(beginProviderAuthenticationRecovery(record), "created");
    const original = fs.readFileSync(record.recordPath);
    const legacy = record.recordPath.replace(/\.json$/u, ".management");
    // 現行は管理領域を作らない。旧版の残存は種別にかかわらず記録外の項目として停止する。
    for (const leftover of [
      legacy,
      `${legacy}-${"a".repeat(32)}`,
      `${legacy}-malformed`,
    ]) {
      fs.mkdirSync(leftover);
      const sentinel = path.join(leftover, "untouched");
      fs.writeFileSync(sentinel, "old management");
      assert.equal(beginProviderAuthenticationRecovery(record), "unknown");
      assert.equal(fs.readFileSync(sentinel, "utf8"), "old management");
      assert.deepEqual(fs.readFileSync(record.recordPath), original);
      assert.equal(fs.existsSync(`${record.recordPath}.pending`), false);
      fs.rmSync(leftover, { recursive: true });
    }
    assert.equal(beginProviderAuthenticationRecovery(record), "existing_idle");
    assert.deepEqual(fs.readFileSync(record.recordPath), original);
  } finally {
    root.cleanup();
  }
});

test("認証記録はactiveの操作を保持しsettled後だけ次操作へ切り替わる", () => {
  const root = createRepositoryTestDirectory("provider-auth-transition-"),
    hash = randomBytes(32).toString("hex"),
    suffix = hash.slice(0, 16),
    token = "b".repeat(64);
  try {
    for (const provider of ["codex", "claude"] as const) {
      const home = path.join(root.path, "ProviderHomes", provider);
      const statusPlan = prepareAuthenticationProjection(
        provider,
        "status",
        home,
        suffix,
        null,
      );
      const loginPlan = prepareAuthenticationProjection(
        provider,
        "login",
        home,
        suffix,
        token,
      );
      assert.ok(statusPlan && loginPlan);
      const status = createProviderAuthenticationRecoveryRecord(
          home,
          hash,
          statusPlan,
        ),
        login = createProviderAuthenticationRecoveryRecord(
          home,
          hash,
          loginPlan,
        );
      assert.ok(status && login);
      assert.equal(status.recordPath, login.recordPath);
      assert.equal(beginProviderAuthenticationRecovery(status), "created");
      const before = fs.readFileSync(status.recordPath, "utf8");
      assert.deepEqual(beginProviderAuthenticationRecovery(login), {
        status: "prior_action_active",
        recoveryId: status.recoveryId,
      });
      assert.equal(fs.readFileSync(status.recordPath, "utf8"), before);
      const material = authenticationResourceFixture(
        provider,
        "status",
        home,
        suffix,
        null,
      );
      assert.equal(
        setProviderAuthenticationRecoveryCommandState(
          status,
          "in_flight",
          "create_probe",
          material,
          "probe",
        ),
        false,
        "Request全体を保存イベントへ混入しない",
      );
      const frame = { snapshot: material.snapshot, cleanup: material.cleanup };
      assert.equal(
        setProviderAuthenticationRecoveryCommandState(
          status,
          "in_flight",
          "create_probe",
          frame,
          "probe",
        ),
        true,
      );
      assert.equal(
        readProviderAuthenticationResources(status),
        null,
        "in-flightをidleの未要求へ丸めない",
      );
      assert.equal(
        recordProviderAuthenticationResource(status, {
          event: "not_issued",
          key: "probe",
        }),
        true,
      );
      assert.equal(settleProviderAuthenticationRecovery(status), true);
      assert.equal(beginProviderAuthenticationRecovery(login), "created");
      assert.equal(readProviderAuthenticationResources(login)?.resources, null);
      assert.equal(readProviderAuthenticationResources(status), null);
    }
  } finally {
    root.cleanup();
  }
});

test("作成Receiptは同じIntentの元Snapshotに保存し別key・別ID・旧版を拒否する", () => {
  const root = createRepositoryTestDirectory("provider-auth-receipt-"),
    hash = randomBytes(32).toString("hex"),
    home = path.join(root.path, "ProviderHomes", "claude");
  try {
    const plan = prepareAuthenticationProjection(
      "claude",
      "login",
      home,
      hash.slice(0, 16),
      "b".repeat(64),
    );
    assert.ok(plan);
    const record = createProviderAuthenticationRecoveryRecord(home, hash, plan);
    assert.ok(record);
    const material = authenticationResourceFixture(
      "claude",
      "login",
      home,
      hash.slice(0, 16),
      "b".repeat(64),
    );
    const frame = { snapshot: material.snapshot, cleanup: material.cleanup };
    const receipt = {
      ...frame,
      snapshot: {
        resources: frame.snapshot.resources.map((r) =>
          r.key === "probe"
            ? {
                ...r,
                request: "issued",
                identity: { ...r.identity, dockerId: "c".repeat(64) },
              }
            : r,
        ),
      },
      event: "receipt",
      key: "probe",
    };
    assert.equal(beginProviderAuthenticationRecovery(record), "created");
    assert.equal(recordProviderAuthenticationResource(record, receipt), false);
    assert.equal(
      setProviderAuthenticationRecoveryCommandState(
        record,
        "in_flight",
        "create_probe",
        frame,
        "probe",
      ),
      true,
    );
    assert.equal(
      recordProviderAuthenticationResource(record, {
        ...receipt,
        key: "login",
      }),
      false,
    );
    assert.equal(recordProviderAuthenticationResource(record, receipt), true);
    assert.equal(
      recordProviderAuthenticationResource(record, {
        ...receipt,
        snapshot: {
          resources: receipt.snapshot.resources.map((r) =>
            r.key === "probe"
              ? { ...r, identity: { ...r.identity, dockerId: "d".repeat(64) } }
              : r,
          ),
        },
      }),
      false,
    );
    assert.equal(
      setProviderAuthenticationRecoveryCommandState(record, "idle", null),
      true,
    );
    assert.equal(
      readProviderAuthenticationResources(
        record,
      )?.resources?.snapshot.resources.find((r) => r.key === "probe")?.identity
        .dockerId,
      "c".repeat(64),
    );
    assert.equal(
      recordProviderAuthenticationResource(record, {
        event: "cleanup",
        snapshot: receipt.snapshot,
        observations: receipt.snapshot.resources.map((r) => ({
          key: r.key,
          observation: r.key === "probe" ? "absent" : "not_requested",
        })),
      }),
      true,
    );
    assert.equal(settleProviderAuthenticationRecovery(record), true);
    assert.equal(beginProviderAuthenticationRecovery(record), "created");
    const previous = JSON.parse(fs.readFileSync(record.recordPath, "utf8"));
    fs.writeFileSync(
      record.recordPath,
      JSON.stringify({ ...previous, contractRevision: 1 }),
    );
    assert.equal(readProviderAuthenticationResources(record), null);
    assert.equal(beginProviderAuthenticationRecovery(record), "unknown");
  } finally {
    root.cleanup();
  }
});

async function waitForFixtureEvent(
  output: () => string,
  event: string,
  timeoutMilliseconds = 10_000,
) {
  const deadline = Date.now() + timeoutMilliseconds;
  while (Date.now() < deadline) {
    for (const line of output().split(/\r?\n/u)) {
      if (!line.trim()) continue;
      try {
        const value = JSON.parse(line) as Record<string, unknown>;
        if (value.event === event) return value;
      } catch {
        // 部分行は次のpollで再評価する。
      }
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`fixture_event_timeout:${event}`);
}

async function waitForFixtureExit(
  child: ReturnType<typeof spawn>,
  stderr: () => string,
  timeoutMilliseconds = 10_000,
) {
  if (child.exitCode !== null) return child.exitCode;
  return await new Promise<number | null>((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`fixture_exit_timeout:${stderr()}`));
    }, timeoutMilliseconds);
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timeout);
      resolve(code);
    });
  });
}

test("Host Process: 認証は初回Intent前のProcess喪失から同じ記録へ再入場する", async (t) => {
  const root = createRepositoryTestDirectory("provider-auth-process-"),
    hash = randomBytes(32).toString("hex"),
    home = path.join(root.path, "ProviderHomes", "claude"),
    token = "b".repeat(64);
  fs.mkdirSync(home, { recursive: true });
  try {
    const fixture = fileURLToPath(
      new URL(
        "../fixtures/provider-authentication-recovery-owner.ts",
        import.meta.url,
      ),
    );
    const child = spawnSync(
      process.execPath,
      [fixture, hash, home, hash.slice(0, 16), token],
      { encoding: "utf8", windowsHide: true, timeout: 15000 },
    );
    assert.equal(child.error, undefined);
    assert.equal(child.signal, null);
    assert.equal(child.status, 0, child.stderr);
    const receipt: LockReference = JSON.parse(child.stdout);
    const homes = path.dirname(home);
    const name = `executor.provider-home.${hash}.lock`;
    const identity = `provider-home:${hash}`;
    assert.equal(receipt.directory, homes);
    assert.equal(receipt.name, name);
    assert.equal(receipt.identity, identity);
    assert.equal(receipt.owner.processId, child.pid);
    const lockPath = path.join(homes, name);
    const observed = fs.lstatSync(lockPath, { bigint: true });
    assert.ok(observed.isFile() && !observed.isSymbolicLink());
    assert.equal(observed.nlink, 1n);
    assert.deepEqual(receipt.fileIdentity, {
      device: observed.dev.toString(),
      inode: observed.ino.toString(),
    });
    const expectedLock = `${JSON.stringify({
      schema: "crdd-lock",
      identity,
      owner: receipt.owner,
      generation: receipt.generation,
    })}\n`;
    assert.equal(fs.readFileSync(lockPath, "utf8"), expectedLock);
    const projection = prepareAuthenticationProjection(
      "claude",
      "login",
      home,
      hash.slice(0, 16),
      token,
    );
    assert.ok(projection);
    const record = createProviderAuthenticationRecoveryRecord(
      home,
      hash,
      projection,
    );
    assert.ok(record);
    const active = fs.readFileSync(record.recordPath);
    assert.equal(JSON.parse(active.toString("utf8")).state, "active");
    const f = await createAuthenticationFixture(t);
    const admissions: ReturnType<typeof beginProviderAuthenticationRecovery>[] =
      [];
    const dependencies = {
      ...f.dependencies,
      randomHex: () => token,
      acquireProviderHomeLock: acquireProviderHomeLock,
      beginRecovery: (candidate: typeof record) => {
        assert.equal(candidate.recoveryId, record.recoveryId);
        assert.equal(candidate.recordPath, record.recordPath);
        const current = fs.readFileSync(candidate.recordPath);
        if (admissions.length === 0) assert.deepEqual(current, active);
        else
          assert.equal(JSON.parse(current.toString("utf8")).state, "settled");
        const state = beginProviderAuthenticationRecovery(candidate);
        admissions.push(state);
        return state;
      },
      setRecoveryCommandState: setProviderAuthenticationRecoveryCommandState,
      recordResource: recordProviderAuthenticationResource,
      readResources: readProviderAuthenticationResources,
      completeRecovery: settleProviderAuthenticationRecovery,
    };
    const before = await runProviderHomeAuthentication(
      "claude",
      "login",
      home,
      hash,
      dependencies,
    );
    assert.equal(before.status, "blocked");
    assert.equal(
      before.reason,
      "provider_authentication_provider_home_active_or_unknown",
    );
    assert.equal(before.providerEffectIssued, false);
    assert.equal(f.f.calls.length, 0);
    assert.deepEqual(admissions, []);
    assert.deepEqual(fs.readFileSync(record.recordPath), active);
    // 終了済み子の同じ試験Fileだけを試験Root内へ退避する。本番の放棄Lock処置ではない。
    const currentHomes = fs.lstatSync(homes, { bigint: true });
    assert.ok(currentHomes.isDirectory() && !currentHomes.isSymbolicLink());
    assert.equal(fs.realpathSync.native(homes), homes);
    assert.deepEqual(receipt.directoryIdentity, {
      device: currentHomes.dev.toString(),
      inode: currentHomes.ino.toString(),
    });
    const current = fs.lstatSync(lockPath, { bigint: true });
    assert.ok(current.isFile() && !current.isSymbolicLink());
    assert.equal(current.dev, observed.dev);
    assert.equal(current.ino, observed.ino);
    assert.equal(current.birthtimeNs, observed.birthtimeNs);
    assert.equal(current.nlink, 1n);
    assert.equal(fs.readFileSync(lockPath, "utf8"), expectedLock);
    const retired = path.join(homes, "exited-owner.lock");
    assert.equal(fs.lstatSync(retired, { throwIfNoEntry: false }), undefined);
    fs.renameSync(lockPath, retired);
    assert.equal(fs.lstatSync(lockPath, { throwIfNoEntry: false }), undefined);
    const result = await runProviderHomeAuthentication(
      "claude",
      "login",
      home,
      hash,
      dependencies,
    );
    assert.equal(result.status, "completed", JSON.stringify(result));
    assert.equal(f.f.ids.size, 0);
    assert.deepEqual(admissions, ["existing_idle", "created"]);
    assert.equal(
      JSON.parse(fs.readFileSync(record.recordPath, "utf8")).state,
      "settled",
    );
  } finally {
    t.mock.restoreAll();
    root.cleanup();
  }
});

test("Host Process: 認証はCommand中のOwner喪失後にfresh Effectを発行しない", async (t) => {
  const root = createRepositoryTestDirectory("provider-auth-owner-"),
    hash = randomBytes(32).toString("hex"),
    home = path.join(root.path, "ProviderHomes", "claude"),
    token = "b".repeat(64);
  fs.mkdirSync(home, { recursive: true });
  let output = "",
    error = "";
  const child = spawn(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      fileURLToPath(
        new URL(
          "../fixtures/provider-authentication-command-owner.ts",
          import.meta.url,
        ),
      ),
      hash,
      home,
      token,
    ],
    { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
  );
  child.stdout?.on("data", (chunk) => {
    output += String(chunk);
  });
  child.stderr?.on("data", (chunk) => {
    error += String(chunk);
  });
  try {
    const started = await waitForFixtureEvent(() => output, "in_flight");
    assert.equal(started.recoveryId, `provider-auth.claude.login.${hash}`);
    child.stdin?.write("LOSE\n");
    await waitForFixtureEvent(() => output, "lock_lost");
    const f = await createAuthenticationFixture(t);
    const result = await runProviderHomeAuthentication(
      "claude",
      "login",
      home,
      hash,
      {
        ...f.dependencies,
        randomHex: () => token,
        acquireProviderHomeLock: acquireProviderHomeLock,
        beginRecovery: beginProviderAuthenticationRecovery,
        setRecoveryCommandState: setProviderAuthenticationRecoveryCommandState,
        recordResource: recordProviderAuthenticationResource,
        readResources: readProviderAuthenticationResources,
        completeRecovery: settleProviderAuthenticationRecovery,
      },
    );
    assert.equal(
      result.reason,
      "provider_authentication_prior_command_in_flight",
    );
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(f.f.calls.length, 0);
    child.stdin?.write("FINISH\n");
    const closed = await waitForFixtureEvent(() => output, "result");
    assert.equal(closed.receiptCallCount, 0);
    assert.equal(closed.recoveryCallCount, 0);
    assert.equal(await waitForFixtureExit(child, () => error), 0);
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await waitForFixtureExit(child, () => error);
    }
    t.mock.restoreAll();
    root.cleanup();
  }
});
