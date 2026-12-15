/**
 * 公開修復の開始・回復・保持と分割保存の接続を実ファイルで反証する。
 * @responsibility Dockerの修復を準備し、失敗時にも同じ回復参照を保って再入場できることを確認する。
 * @trace ERB-IT-014
 * @level IT
 * @boundary .crdd-tmp/testsの自己生成Root、実Gitと実Writer。Dockerと資源処置は代役だけ。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as isolation from "@qual-lab/crdd-docker-isolation";
import * as model from "@qual-lab/crdd-execution-model";
import * as executor from "@qual-lab/crdd-executor";
import { workWriteRecoveryFixtureName } from "../support/contract-assertions.ts";
import { getTestRepository } from "../support/git-repository.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";
import { testEnvironmentOf } from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const actions = [
  "stop_runtime",
  "stop_backend",
  "retain_runtime",
  "start_runtime",
  "stop_failed_runtime",
  "retain_failed_runtime",
  "retain_auxiliary_runtime",
  "restart_runtime",
] as const;
const purposes = ["primary", "failed", "auxiliary"] as const;
const empty = { state: "absent", identity: null } as const;
const initial = {
  actions: Object.fromEntries(
    actions.map((key) => [
      key,
      {
        intent: "not_saved",
        request: "not_issued",
        result: "unobserved",
      },
    ]),
  ),
  directories: Object.fromEntries(
    purposes.map((key) => [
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
  cleanup: "pending",
  cleanupFailure: null,
} as model.RepairCheckpoint;
const final = {
  actions: Object.fromEntries(
    actions.map((key) => [
      key,
      {
        intent: "not_saved",
        request: "not_issued",
        result: "not_required",
      },
    ]),
  ),
  directories: Object.fromEntries(
    purposes.map((key) => [
      key,
      {
        expected: null,
        source: empty,
        retained: empty,
      },
    ]),
  ),
  engine: "ready",
  stale: "absent",
  hostSafety: "safe",
  cleanup: "confirmed",
  cleanupFailure: null,
} as model.RepairCheckpoint;

function fixture(
  t: test.TestContext,
  storage: "prepared" | "empty" = "prepared",
) {
  const directory = createRepositoryTestDirectory("split-repair-cli-");
  t.after(directory.cleanup);
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: directory.path,
    windowsHide: true,
  });
  fs.mkdirSync(path.join(directory.path, ".git", "info"), { recursive: true });
  const root = { directory: directory.path };
  if (storage === "prepared")
    assert.equal(
      prepareFixtureWorkStorage({ root, revalidate: () => true }).status,
      "ready",
    );
  const verified = getTestRepository(root.directory);
  assert.ok(verified.status === "completed");
  const area = path.join(root.directory, ".crdd");
  const file = path.join(area, "recovery", "docker-repair.json");
  const access = { root, purpose: "recovery", revalidate: () => true };
  const context = { environment: testEnvironmentOf(verified.capability) };
  return { area, context, file, access, signal: new AbortController().signal };
}

test("修復は初回準備と分割保存で完了し、保持・再入場・準備失敗の結果を区別する", async (t) => {
  let current: ReturnType<typeof fixture> | undefined;
  let restartCalls = 0;
  let started = 0;
  let inspected = 0;
  let disposeCalls = 0;
  let revokeAfterPrepare = false;
  let revoked = false;
  let attemptedEffects = 0;
  let beforeRepairEffect: ((canIssue: () => boolean) => void) | undefined;
  let afterRepairEffect: (() => void) | undefined;
  let expectedResume:
    | { nonce: string; checkpoint: model.RepairCheckpoint }
    | undefined;
  let continuedSessions = 0;
  let knownFailure = false;
  let rejectFailureSettlement = false;
  let rejectDisposalProgress = false;
  let writerCalls = 0;
  let lateCheckpoint:
    | ((checkpoint: model.RepairCheckpoint) => void)
    | undefined;
  const observeLateCheckpoint = () => lateCheckpoint;
  let terminalCase:
    | "close_unknown"
    | "cancel_after"
    | "cancel_before"
    | "failure_and_close_unknown"
    | "boundary_failure"
    | undefined;
  let disposeVariant:
    | ((purpose: "primary" | "failed" | "auxiliary") => {
        request: "unknown" | "not_issued";
        absence: "unknown" | "confirmed_absent";
      })
    | undefined;
  let beforeDispose: (() => void) | undefined;
  const nodeIdentity = { dev: "1", ino: "2", birthtimeNs: "3" };
  const mocks = [
    t.mock.module(import.meta.resolve("@qual-lab/crdd-execution-model"), {
      namedExports: {
        ...model,
        saveWorkDockerRepair: (
          ...args: Parameters<typeof model.saveWorkDockerRepair>
        ): ReturnType<typeof model.saveWorkDockerRepair> => {
          writerCalls++;
          const request = args[2] as {
            change?: {
              kind?: string;
              update?: { outcome?: { reason: string } };
              checkpoint?: { directories: { primary: { absence: string } } };
            };
          };
          if (
            rejectDisposalProgress &&
            request.change?.kind === "disposal_progress" &&
            request.change.checkpoint?.directories.primary.absence ===
              "confirmed_absent"
          ) {
            rejectDisposalProgress = false;
            return { status: "blocked", reason: "revision_conflict" };
          }
          if (
            rejectFailureSettlement &&
            request.change?.update?.outcome?.reason ===
              "docker_repair_effect_unknown"
          ) {
            rejectFailureSettlement = false;
            return { status: "blocked", reason: "revision_conflict" };
          }
          return model.saveWorkDockerRepair(...args);
        },
        readExecutionStorageBinding: (
          ...args: Parameters<typeof model.readExecutionStorageBinding>
        ) => (revoked ? null : model.readExecutionStorageBinding(...args)),
      },
    }),
    t.mock.module(import.meta.resolve("@qual-lab/crdd-docker-isolation"), {
      namedExports: {
        ...isolation,
        initializeIsolation: () => ({
          windowsDirectory: "C:/Windows",
          userHomeDirectory: "C:/Users/test",
        }),
        startDockerEnvironment: () => assert.fail("unexpected_docker_start"),
        restartDockerEnvironment: async (request: {
          mode: string;
          input: {
            operationNonce: string;
            resume: unknown;
            canIssueEffect: () => boolean;
            onPrepared: (point: model.RepairCheckpoint) => void;
            onCheckpoint: (point: model.RepairCheckpoint) => void;
          };
        }) => {
          restartCalls++;
          assert.ok(current);
          assert.equal(request.mode, "repair");
          assert.deepEqual(
            request.input.resume,
            expectedResume?.checkpoint ?? null,
          );
          assert.equal(request.input.canIssueEffect(), true);
          started++;
          if (expectedResume) {
            assert.equal(request.input.operationNonce, expectedResume.nonce);
            request.input.onPrepared({
              ...expectedResume.checkpoint,
              cleanup: "pending",
            });
            continuedSessions++;
          } else request.input.onPrepared(initial);
          lateCheckpoint = request.input.onCheckpoint;
          assert.equal(request.input.canIssueEffect(), true);
          assert.equal(
            JSON.parse(fs.readFileSync(current.file, "utf8")).record.phase,
            "repairing",
          );
          if (revokeAfterPrepare) revoked = true;
          if (beforeRepairEffect) {
            beforeRepairEffect(request.input.canIssueEffect);
            throw Error("fixture_effect_not_authorized");
          }
          if (
            !revokeAfterPrepare &&
            !expectedResume &&
            terminalCase !== "cancel_before" &&
            request.input.canIssueEffect()
          ) {
            attemptedEffects++;
            afterRepairEffect?.();
          }
          const cleanupUnknown =
            terminalCase === "close_unknown" ||
            terminalCase === "failure_and_close_unknown";
          const cancelled =
            terminalCase === "cancel_after" || terminalCase === "cancel_before";
          return {
            preparation: "prepared",
            checkpoint: cleanupUnknown
              ? {
                  ...final,
                  cleanup: "unknown",
                  cleanupFailure: "operation_cleanup_unknown",
                }
              : final,
            lifecycle: {
              cleanupConfirmed: !cleanupUnknown,
              failure: cancelled
                ? "cancelled"
                : terminalCase === "boundary_failure"
                  ? "operations_unavailable"
                  : null,
              observationCleanupFailure: null,
            },
            machine:
              knownFailure || terminalCase === "failure_and_close_unknown"
                ? {
                    status: "blocked",
                    reason: "docker_repair_effect_unknown",
                    primaryFailure: "docker_repair_effect_unknown",
                  }
                : terminalCase === "cancel_before"
                  ? null
                  : {
                      status: "recovered",
                      reason: "docker_repair_recovered",
                      primaryFailure: null,
                    },
            finalCheckpointConfirmed: false,
          };
        },
      },
    }),
    t.mock.module(import.meta.resolve("@qual-lab/crdd-executor"), {
      namedExports: {
        ...executor,
        inspectResources: () => {
          inspected++;
          return { primary: nodeIdentity, failed: null, auxiliary: null };
        },
        cleanupResources: async (target: {
          kind: string;
          input: {
            canIssueEffect: () => boolean;
            purpose: "primary" | "failed" | "auxiliary";
          };
        }) => {
          disposeCalls++;
          assert.equal(target.kind, "docker_runtime_directory");
          assert.equal(target.input.canIssueEffect(), true);
          if (disposeVariant) return disposeVariant(target.input.purpose);
          assert.ok(beforeDispose);
          beforeDispose();
          assert.equal(target.input.canIssueEffect(), false);
          return { request: "not_issued", absence: "unknown" };
        },
      },
    }),
  ];
  let api: typeof import("../../src/api.ts");
  try {
    api = await import("../../src/api.ts");
  } finally {
    for (const item of mocks.reverse()) item.restore();
  }
  const confirmed = async (id: string) => {
    assert.ok(current);
    return api.recoverExecution(
      { recoveryId: id },
      current.context,
      current.signal,
    );
  };
  const seedAwaiting = (f: ReturnType<typeof fixture>) => {
    const binding = model.readExecutionStorageBinding(f.access.root.directory);
    assert.ok(binding);
    const nonce = "a".repeat(64);
    const identityJson = `${JSON.stringify({
      kind: "docker_repair",
      operationNonce: nonce,
      operationId: "OP-123456",
      repositoryBinding: binding,
      consumer: "coordinator_cli",
    })}\n`;
    const identitySha256 = createHash("sha256")
      .update(identityJson)
      .digest("hex");
    const recoveryId = `docker-repair.${nonce}.${identitySha256}`;
    const record = {
      kind: "docker_repair",
      identityJson,
      identitySha256,
      recoveryId,
      phase: "awaiting_disposition",
      disposition: "pending_human_decision",
      checkpoint: {
        ...final,
        stale: "retained",
        actions: {
          ...final.actions,
          retain_runtime: {
            intent: "saved",
            request: "issued",
            result: "confirmed",
          },
        },
        directories: {
          ...final.directories,
          primary: {
            expected: nodeIdentity,
            source: empty,
            retained: { state: "present", identity: nodeIdentity },
          },
        },
      },
      primaryFailure: null,
      disposal: null,
      outcome: {
        status: "recovered",
        reason: "docker_repair_recovered",
        cleanupConfirmed: true,
      },
    };
    fs.writeFileSync(
      f.file,
      `${JSON.stringify({ binding, revision: 1, previous: null, record }, null, 2)}\n`,
    );
    return recoveryId;
  };

  current = fixture(t);
  const completed = await api.repairDockerRuntime(
    null,
    current.context,
    current.signal,
  );
  assert.ok(completed.recoveryId);
  assert.equal(completed.completionConfirmed, true);
  const oldRecord = fs.readFileSync(current.file);
  await t.test(
    "別参照の再入場を拒否し、既存の完了記録を変更せず監視対象の処置を発行しない",
    async () => {
      assert.ok(current && completed.recoveryId);
      const other = `${completed.recoveryId.slice(0, -1)}${completed.recoveryId.endsWith("a") ? "b" : "a"}`;
      const before = {
        started,
        inspected,
        disposeCalls,
        restartCalls,
        writerCalls,
        attemptedEffects,
        continuedSessions,
      };
      const rejected = await confirmed(other);
      assert.equal(rejected.status, "blocked");
      assert.equal(rejected.recoveryId, other);
      assert.ok("retentionConfirmed" in rejected);
      assert.equal(rejected.completionConfirmed, false);
      assert.equal(rejected.retentionConfirmed, false);
      assert.equal(rejected.outcomeConfirmed, false);
      assert.equal(rejected.finalCheckpointConfirmed, false);
      assert.equal(rejected.operationCleanupConfirmed, false);
      assert.equal(rejected.retentionReviewAfter, null);
      assert.equal(
        JSON.stringify(rejected).includes(completed.recoveryId),
        false,
      );
      assert.deepEqual(
        {
          started,
          inspected,
          disposeCalls,
          restartCalls,
          writerCalls,
          attemptedEffects,
          continuedSessions,
        },
        before,
      );
      assert.deepEqual(fs.readFileSync(current.file), oldRecord);
    },
  );
  assert.deepEqual(await confirmed(completed.recoveryId), completed);
  assert.deepEqual(fs.readFileSync(current.file), oldRecord);
  const nextRepair = await api.repairDockerRuntime(
    null,
    current.context,
    current.signal,
  );
  assert.equal(nextRepair.completionConfirmed, true, nextRepair.reason);
  assert.equal(started, 2);
  assert.deepEqual(await confirmed(completed.recoveryId), completed);
  assert.equal(started, 2);
  assert.equal(fs.existsSync(path.join(current.area, "history")), false);

  current = fixture(t);
  const heldId = seedAwaiting(current);
  const held = await api.retainRepair(
    { recoveryId: heldId },
    current.context,
    current.signal,
  );
  assert.equal(held.retentionConfirmed, true);
  assert.equal(held.completionConfirmed, true);
  assert.equal(
    (
      await api.retainRepair(
        { recoveryId: heldId },
        current.context,
        current.signal,
      )
    ).retentionReviewAfter,
    held.retentionReviewAfter,
  );
  assert.equal(inspected, 1);
  assert.equal(started, 2);

  current = fixture(t);
  const toFinish = seedAwaiting(current);
  const heldRecord = model.readWorkDockerRepair(current.access, toFinish);
  assert.ok(heldRecord.status === "observed");
  const reviewAfter = "2026-12-08T00:00:00.000Z";
  assert.equal(
    model.saveWorkDockerRepair(
      current.access,
      toFinish,
      {
        expected: heldRecord.version,
        change: {
          kind: "retention_handoff",
          receipt: {
            decidedAt: "2026-12-01T00:00:00.000Z",
            targets: { primary: nodeIdentity, failed: null, auxiliary: null },
          },
        },
      },
      () => true,
    ).status,
    "saved",
  );
  const finished = await confirmed(toFinish);
  assert.ok("retentionConfirmed" in finished && finished.retentionConfirmed);
  assert.equal(finished.retentionReviewAfter, reviewAfter);
  assert.equal(finished.completionConfirmed, true);
  assert.equal(inspected, 1);
  assert.equal(started, 2);

  current = fixture(t);
  const disposalId = seedAwaiting(current);
  const dispositionRoot = current;
  beforeDispose = () => {
    const before = model.readWorkDockerRepair(
      dispositionRoot.access,
      disposalId,
    );
    assert.ok(before.status === "observed" && before.operation.disposal);
    const prior = before.operation.disposal.checkpoint;
    const result = model.saveWorkDockerRepair(
      dispositionRoot.access,
      disposalId,
      {
        expected: before.version,
        change: {
          kind: "disposal_progress",
          purpose: "primary",
          checkpoint: {
            ...prior,
            directories: {
              ...prior.directories,
              primary: {
                intent: "saved",
                request: "unknown",
                absence: "unknown",
              },
            },
          },
        },
      },
      () => true,
    );
    assert.equal(result.status, "saved");
  };
  const stopped = await confirmed(disposalId);
  assert.equal(stopped.status, "blocked");
  assert.equal(disposeCalls, 1);
  assert.equal(started, 2);

  current = fixture(t);
  revokeAfterPrepare = true;
  const withheld = await api.repairDockerRuntime(
    null,
    current.context,
    current.signal,
  );
  assert.equal(withheld.status, "blocked");
  assert.equal(withheld.reason, "docker_repair_observation_unknown");
  assert.equal(withheld.recoveryId, null);
  assert.equal(withheld.outcomeConfirmed, false);
  assert.equal(withheld.finalCheckpointConfirmed, false);
  assert.equal(withheld.retentionReviewAfter, null);
  revoked = false;
  const unconfirmedRecord = JSON.parse(
    fs.readFileSync(current.file, "utf8"),
  ).record;
  assert.ok(unconfirmedRecord.recoveryId);
  assert.equal(unconfirmedRecord.phase, "repairing");
  assert.equal(
    model.readWorkDockerRepair(current.access, unconfirmedRecord.recoveryId)
      .status,
    "observed",
  );
  current = fixture(t);
  revokeAfterPrepare = false;
  const pending = `${current.file}.pending`;
  const lock = path.join(
    current.area,
    "lock",
    `execution-model.docker-admission.${createHash("sha256").update("repository").digest("hex")}.lock`,
  );
  const rename = fs.renameSync;
  const remove = fs.rmSync;
  let pendingBeforeFailure: Buffer | undefined;
  let lockBeforeFailure: Buffer | undefined;
  const stopPublication = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      if (from === pending && to === current?.file) {
        pendingBeforeFailure = fs.readFileSync(pending);
        revoked = true;
        throw Error("fixture_publication_unknown");
      }
      return rename(from, to);
    },
  );
  const stopRelease = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lock) {
        lockBeforeFailure = fs.readFileSync(lock);
        throw Error("fixture_release_unknown");
      }
      return remove(...args);
    },
  );
  const incomplete = await (async () => {
    try {
      assert.ok(current);
      return await api.repairDockerRuntime(
        null,
        current.context,
        current.signal,
      );
    } finally {
      stopRelease.mock.restore();
      stopPublication.mock.restore();
    }
  })();
  assert.equal(incomplete.status, "blocked");
  assert.equal(incomplete.recoveryId, null);
  assert.doesNotMatch(
    JSON.stringify(incomplete),
    /publication|generation|lockReference/u,
  );
  assert.ok(pendingBeforeFailure && lockBeforeFailure);
  assert.deepEqual(fs.readFileSync(pending), pendingBeforeFailure);
  const pendingId = JSON.parse(pendingBeforeFailure.toString()).record
    .recoveryId;
  assert.match(pendingId, /^docker-repair\./u);
  assert.deepEqual(fs.readFileSync(lock), lockBeforeFailure);
  assert.equal(
    JSON.stringify(incomplete).includes(
      JSON.parse(lockBeforeFailure.toString()).generation,
    ),
    false,
  );
  revoked = false;
  assert.deepEqual(model.readWorkDockerRepair(current.access, pendingId), {
    status: "blocked",
    reason: "work_contended",
  });
  assert.equal(fs.existsSync(current.file), false);

  current = fixture(t);
  const missingPending = `${current.file}.pending`;
  const effectsBeforeMissingRecord = attemptedEffects;
  const openForMissingRecord = fs.openSync;
  let attemptedMissingRecord = false;
  const refuseCreate = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof openForMissingRecord>) => {
      if (args[0] === missingPending && args[1] === "wx") {
        attemptedMissingRecord = true;
        throw Error("fixture_repair_record_not_written");
      }
      return openForMissingRecord(...args);
    },
  );
  try {
    const refused = await api.repairDockerRuntime(
      null,
      current.context,
      current.signal,
    );
    assert.equal(refused.status, "blocked");
    assert.equal(refused.recoveryId, null);
    assert.equal(refused.completionConfirmed, false);
  } finally {
    refuseCreate.mock.restore();
  }
  assert.equal(attemptedMissingRecord, true);
  assert.equal(attemptedEffects, effectsBeforeMissingRecord);
  assert.equal(fs.existsSync(current.file), false);
  assert.equal(fs.existsSync(missingPending), false);

  current = fixture(t, "empty");
  for (const area of ["workspaces", "lock"]) {
    const directory = path.join(current.area, area);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, ".gitkeep"), "");
  }
  const previousStarts = started;
  const fresh = await api.repairDockerRuntime(
    null,
    current.context,
    current.signal,
  );
  assert.equal(fresh.completionConfirmed, true, JSON.stringify(fresh));
  assert.equal(started, previousStarts + 1);
  const root = current.access.root.directory;
  // `/.crdd/`・`/.crdd-tmp/`のローカル除外は環境を組み立てる利用側（Server）が登録する。Coordinatorは登録しない。
  assert.equal(
    fs.existsSync(path.join(root, ".git", "info", "exclude")),
    false,
  );
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(
        path.join(current.area, "workspaces", "direct", "queue.json"),
        "utf8",
      ),
    ),
    [],
  );

  current = fixture(t, "empty");
  const cancelled = new AbortController();
  cancelled.abort();
  assert.equal(
    (await api.repairDockerRuntime(null, current.context, cancelled.signal))
      .status,
    "blocked",
  );
  assert.equal(fs.existsSync(current.area), false);
  assert.equal(started, previousStarts + 1);

  current = fixture(t, "empty");
  const racing = current;
  const racingMark = path.join(
    racing.area,
    "recovery",
    "fixture-unresolved.json",
  );
  const open = fs.openSync;
  const race = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        args[0] ===
          path.join(racing.area, "lock", "execution-model.state.lock") &&
        args[1] === "wx+"
      ) {
        fs.mkdirSync(path.dirname(racingMark), { recursive: true });
        fs.writeFileSync(racingMark, "fixture\n");
      }
      return open(...args);
    },
  );
  try {
    assert.equal(
      (await api.repairDockerRuntime(null, racing.context, racing.signal))
        .status,
      "blocked",
    );
  } finally {
    race.mock.restore();
  }
  assert.equal(fs.readFileSync(racingMark, "utf8"), "fixture\n");
  assert.equal(fs.existsSync(path.join(racing.area, "works")), false);
  assert.equal(
    fs.existsSync(
      path.join(racing.access.root.directory, ".git", "info", "exclude"),
    ),
    false,
  );
  assert.equal(fs.existsSync(racing.file), false);
  assert.equal(started, previousStarts + 1);

  current = fixture(t, "empty");
  const interrupted = current;
  const duringPreparation = new AbortController();
  const initialLock = path.join(
    interrupted.area,
    "lock",
    "execution-model.state.lock",
  );
  const noRelease = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === initialLock) {
        duringPreparation.abort();
        throw Error("fixture_initial_release_unknown");
      }
      return remove(...args);
    },
  );
  const failedPreparation = await (async () => {
    try {
      return await api.repairDockerRuntime(
        null,
        interrupted.context,
        duringPreparation.signal,
      );
    } finally {
      noRelease.mock.restore();
    }
  })();
  assert.equal(failedPreparation.status, "blocked");
  assert.equal(failedPreparation.recoveryId, null);
  assert.ok(
    "workRecoveryId" in failedPreparation && failedPreparation.workRecoveryId,
  );
  const initialRecord = JSON.parse(
    fs.readFileSync(
      path.join(
        interrupted.area,
        "recovery",
        workWriteRecoveryFixtureName(
          failedPreparation.workRecoveryId,
          "repository",
        ),
      ),
      "utf8",
    ),
  );
  assert.equal(
    initialRecord.locks[0].generation,
    JSON.parse(fs.readFileSync(initialLock, "utf8")).generation,
  );
  // 管理CLIの表示がこの回復IDを搬送することは、crdd-serverの表示試験で確認する。
  assert.match(
    String(failedPreparation.workRecoveryId),
    /^work-write\.[a-f0-9]{64}$/u,
  );
  assert.equal(fs.existsSync(interrupted.file), false);
  assert.equal(
    (
      await api.repairDockerRuntime(
        null,
        interrupted.context,
        interrupted.signal,
      )
    ).status,
    "blocked",
  );
  assert.equal(fs.existsSync(interrupted.file), false);
  assert.equal(started, previousStarts + 1);
  current = fixture(t, "empty");
  const unauthorized = current;
  const unauthorizedLock = path.join(
    unauthorized.area,
    "lock",
    "execution-model.state.lock",
  );
  const revokeInitialization = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === unauthorizedLock) {
        revoked = true;
        throw Error("fixture_initial_owner_lost");
      }
      return remove(...args);
    },
  );
  try {
    const result = await api.repairDockerRuntime(
      null,
      unauthorized.context,
      unauthorized.signal,
    );
    assert.equal(result.status, "blocked");
    assert.equal("workRecoveryId" in result, false);
    assert.equal(result.recoveryId, null);
  } finally {
    revokeInitialization.mock.restore();
    revoked = false;
  }
  assert.equal(fs.existsSync(unauthorized.file), false);
  assert.ok(
    fs
      .readdirSync(path.join(unauthorized.area, "recovery"))
      .some((name) =>
        /^work-write\.repository\.[a-f0-9]{64}\.json$/u.test(name),
      ),
  );
  assert.equal(started, previousStarts + 1);

  current = fixture(t);
  fs.unlinkSync(path.join(current.area, "workspaces", "direct", "queue.json"));
  assert.equal(
    (await api.repairDockerRuntime(null, current.context, current.signal))
      .status,
    "blocked",
  );
  assert.equal(fs.existsSync(current.file), false);
  assert.equal(started, previousStarts + 1);

  current = fixture(t, "empty");
  const removedAfterPreparation = current;
  const queue = path.join(
    removedAfterPreparation.area,
    "workspaces",
    "direct",
    "queue.json",
  );
  const removeQueueDuringRelease = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const result = remove(...args);
      if (
        args[0] ===
        path.join(
          removedAfterPreparation.area,
          "lock",
          "execution-model.state.lock",
        )
      )
        fs.unlinkSync(queue);
      return result;
    },
  );
  try {
    assert.equal(
      (
        await api.repairDockerRuntime(
          null,
          removedAfterPreparation.context,
          removedAfterPreparation.signal,
        )
      ).status,
      "blocked",
    );
  } finally {
    removeQueueDuringRelease.mock.restore();
  }
  assert.equal(fs.existsSync(queue), false);
  assert.equal(fs.existsSync(removedAfterPreparation.file), false);
  assert.equal(started, previousStarts + 1);

  await t.test(
    "保存済み一次失敗を同じIDで記録し、Docker処置を発行し直さない",
    async (t) => {
      current = fixture(t);
      knownFailure = true;
      rejectFailureSettlement = true;
      const failed = await api.repairDockerRuntime(
        null,
        current.context,
        current.signal,
      );
      assert.equal(rejectFailureSettlement, false);
      assert.equal(failed.status, "blocked");
      assert.equal(failed.finalCheckpointConfirmed, true);
      assert.equal(failed.outcomeConfirmed, false);
      assert.ok(failed.recoveryId);
      const unsettled = model.readWorkDockerRepair(
        current.access,
        failed.recoveryId,
      );
      assert.equal(unsettled.status, "observed");
      if (unsettled.status !== "observed")
        throw Error("fixture_unsettled_missing");
      assert.equal(
        unsettled.operation.primaryFailure?.reason,
        "docker_repair_effect_unknown",
      );
      assert.equal(unsettled.operation.outcome, null);
      const effectsAfterFailure = attemptedEffects;
      const startsAfterFailure = started;
      const stoppedSignal = new AbortController();
      stoppedSignal.abort();
      const settled = await api.repairDockerRuntime(
        { recoveryId: failed.recoveryId },
        current.context,
        stoppedSignal.signal,
      );
      assert.equal(settled.status, "observed");
      assert.equal(settled.outcomeConfirmed, true);
      assert.equal(settled.reason, "docker_repair_effect_unknown");
      assert.equal(settled.completionConfirmed, false);
      const recorded = model.readWorkDockerRepair(
        current.access,
        failed.recoveryId,
      );
      assert.equal(recorded.status, "observed");
      if (recorded.status !== "observed")
        throw Error("fixture_outcome_missing");
      assert.deepEqual(recorded.operation.outcome, {
        status: "blocked",
        reason: "docker_repair_effect_unknown",
        cleanupConfirmed: true,
      });
      assert.equal(recorded.version.revision, unsettled.version.revision + 1);
      const settledBytes = fs.readFileSync(current.file);
      assert.equal((await confirmed(failed.recoveryId)).status, "observed");
      assert.deepEqual(fs.readFileSync(current.file), settledBytes);
      assert.equal(started, startsAfterFailure);
      assert.equal(attemptedEffects, effectsAfterFailure);
      knownFailure = false;
    },
  );

  for (const change of ["new_version", "cancel", "unconfirmed"] as const) {
    await t.test(`処置の発行直前に ${change} なら発行しない`, async (t) => {
      const target = fixture(t);
      current = target;
      const controller = new AbortController();
      let effectAllowed: boolean | undefined;
      beforeRepairEffect = (canIssue) => {
        const { record } = JSON.parse(fs.readFileSync(target.file, "utf8"));
        if (change === "cancel") controller.abort();
        if (change === "unconfirmed") {
          const pendingFile = `${target.file}.pending`;
          fs.writeFileSync(pendingFile, "incomplete fixture\n", { flag: "wx" });
          assert.equal(
            model.readWorkDockerRepair(target.access, record.recoveryId).status,
            "unconfirmed",
          );
        }
        if (change === "new_version") {
          const repair = model.readWorkDockerRepair(
            target.access,
            record.recoveryId,
          );
          if (repair.status !== "observed")
            throw Error("fixture_repair_missing");
          const updated = model.saveWorkDockerRepair(
            target.access,
            record.recoveryId,
            {
              expected: repair.version,
              change: {
                kind: "checkpoint",
                update: {
                  phase: "repairing",
                  checkpoint: final,
                  disposition: "not_applicable",
                  primaryFailure: null,
                  outcome: null,
                },
              },
            },
            () => true,
          );
          assert.equal(updated.status, "saved");
          if (updated.status !== "saved")
            throw Error("fixture_repair_not_saved");
          assert.equal(updated.version.revision, repair.version.revision + 1);
        }
        effectAllowed = canIssue();
        if (effectAllowed) attemptedEffects++;
      };
      const effectsBefore = attemptedEffects;
      const denied = await api.repairDockerRuntime(
        null,
        target.context,
        controller.signal,
      );
      assert.equal(effectAllowed, false, change);
      assert.equal(denied.status, "blocked", change);
      assert.equal(denied.outcomeConfirmed, false, change);
      assert.equal(denied.completionConfirmed, false, change);
      assert.equal(attemptedEffects, effectsBefore, change);
    });
  }
  beforeRepairEffect = undefined;

  await t.test(
    "三用途の回収は不明で止まり、同じIDから未確認の用途だけを進める",
    async (t) => {
      const target = fixture(t);
      current = target;
      const id = seedAwaiting(target);
      const original = model.readWorkDockerRepair(target.access, id);
      assert.ok(original.status === "observed");
      let halt: "primary" | "failed" | null = "primary";
      const order: string[] = [];
      disposeVariant = (purpose) => {
        order.push(purpose);
        return purpose === halt
          ? { request: "unknown", absence: "unknown" }
          : { request: "not_issued", absence: "confirmed_absent" };
      };
      try {
        const entries = restartCalls;
        assert.equal((await confirmed(id)).status, "blocked");
        assert.deepEqual(order, ["primary"]);
        halt = "failed";
        rejectDisposalProgress = true;
        assert.equal((await confirmed(id)).status, "blocked");
        assert.equal(rejectDisposalProgress, false);
        assert.deepEqual(order, ["primary", "primary"]);
        assert.equal((await confirmed(id)).status, "blocked");
        assert.deepEqual(order, ["primary", "primary", "primary", "failed"]);
        halt = null;
        const finished = await confirmed(id);
        assert.equal(finished.status, "observed");
        assert.ok(
          "completionConfirmed" in finished && finished.completionConfirmed,
        );
        assert.deepEqual(order, [
          "primary",
          "primary",
          "primary",
          "failed",
          "failed",
          "auxiliary",
        ]);
        assert.equal(restartCalls, entries);
        const stored = model.readWorkDockerRepair(target.access, id);
        assert.ok(stored.status === "observed" && stored.completedAt);
        assert.deepEqual(
          stored.operation.checkpoint,
          original.operation.checkpoint,
        );
        assert.deepEqual(stored.operation.outcome, original.operation.outcome);
        const directories = stored.operation.disposal?.checkpoint.directories;
        assert.ok(directories);
        assert.equal(directories.primary.request, "unknown");
        assert.equal(directories.failed.request, "unknown");
        assert.ok(
          Object.values(directories).every(
            ({ absence }) => absence === "confirmed_absent",
          ),
        );
      } finally {
        disposeVariant = undefined;
      }
    },
  );

  for (const [variant, state, reason, clean, complete] of [
    ["close_unknown", "blocked", "docker_repair_cleanup_unknown", false, false],
    ["cancel_after", "recovered", "docker_repair_recovered", true, true],
    ["cancel_before", "cancelled", "docker_repair_cancelled", true, false],
    [
      "failure_and_close_unknown",
      "blocked",
      "docker_repair_effect_unknown",
      false,
      false,
    ],
    [
      "boundary_failure",
      "blocked",
      "docker_repair_boundary_unavailable",
      true,
      false,
    ],
  ] as const) {
    await t.test(`終端の分類 ${variant} と終端後の遅い保存通知`, async (t) => {
      const target = fixture(t);
      current = target;
      terminalCase = variant;
      lateCheckpoint = undefined;
      const effects = attemptedEffects;
      try {
        const result = await api.repairDockerRuntime(
          null,
          target.context,
          target.signal,
        );
        assert.equal(result.reason, reason);
        assert.equal(
          attemptedEffects,
          effects + (variant === "cancel_before" ? 0 : 1),
        );
        assert.equal(result.operationCleanupConfirmed, clean);
        assert.equal(result.finalCheckpointConfirmed, true);
        assert.equal(result.outcomeConfirmed, true);
        assert.equal(result.completionConfirmed, complete);
        assert.ok(result.recoveryId);
        const stored = model.readWorkDockerRepair(
          target.access,
          result.recoveryId,
        );
        assert.ok(stored.status === "observed");
        assert.deepEqual(stored.operation.outcome, {
          status: state,
          reason,
          cleanupConfirmed: clean,
        });
        assert.equal(
          stored.operation.checkpoint?.cleanup,
          clean ? "confirmed" : "unknown",
        );
        assert.deepEqual(
          stored.operation.primaryFailure,
          variant === "failure_and_close_unknown"
            ? { stage: "repair", reason }
            : null,
        );
        const bytes = fs.readFileSync(target.file);
        const writes = writerCalls;
        const notify = observeLateCheckpoint();
        assert.ok(notify);
        assert.throws(() => notify(final), /docker_repair_record_unconfirmed/u);
        assert.equal(writerCalls, writes);
        assert.deepEqual(fs.readFileSync(target.file), bytes);
      } finally {
        terminalCase = undefined;
      }
    });
  }

  await t.test(
    "処置発行直後の保存先失効は元版を変えず結果を公開しない",
    async (t) => {
      const target = fixture(t);
      current = target;
      const effects = attemptedEffects;
      let writesAfterIssue = -1;
      let before: Buffer | undefined;
      afterRepairEffect = () => {
        writesAfterIssue = writerCalls;
        before = fs.readFileSync(target.file);
        revoked = true;
      };
      try {
        const result = await api.repairDockerRuntime(
          null,
          target.context,
          target.signal,
        );
        assert.equal(attemptedEffects, effects + 1);
        assert.equal(result.status, "blocked");
        assert.equal(result.reason, "docker_repair_observation_unknown");
        assert.equal(result.recoveryId, null);
        assert.equal(result.outcomeConfirmed, false);
        assert.equal(result.finalCheckpointConfirmed, false);
        const notify = observeLateCheckpoint();
        assert.ok(notify);
        assert.throws(() => notify(final), /docker_repair_record_unconfirmed/u);
        assert.equal(writerCalls, writesAfterIssue);
        assert.ok(before);
        assert.deepEqual(fs.readFileSync(target.file), before);
      } finally {
        afterRepairEffect = undefined;
        revoked = false;
      }
    },
  );

  await t.test(
    "未確定の最終観測は同じ修復IDだけで確定し、元のチェックポイントを引き継ぐ",
    async (t) => {
      const target = fixture(t);
      current = target;
      const pending = `${target.file}.pending`;
      const rename = fs.renameSync;
      let interrupted = false;
      const stop = t.mock.method(
        fs,
        "renameSync",
        (from: fs.PathLike, to: fs.PathLike) => {
          if (from === pending && to === target.file) {
            const candidate = JSON.parse(fs.readFileSync(pending, "utf8"));
            if (
              candidate.record.checkpoint?.cleanup === "confirmed" &&
              candidate.record.outcome === null
            ) {
              interrupted = true;
              throw Error("fixture_checkpoint_publication_stopped");
            }
          }
          return rename(from, to);
        },
      );
      const first = await (async () => {
        try {
          return await api.repairDockerRuntime(
            null,
            target.context,
            target.signal,
          );
        } finally {
          stop.mock.restore();
        }
      })();
      assert.equal(interrupted, true);
      assert.equal(first.status, "blocked");
      assert.equal(first.finalCheckpointConfirmed, false);
      assert.ok(first.recoveryId);
      const previous = fs.readFileSync(target.file);
      const candidate = fs.readFileSync(pending);
      const calls = started;
      const requests = restartCalls;
      const resourcesBefore = { inspected, disposeCalls };
      const wrongId = `docker-repair.${"0".repeat(64)}.${"1".repeat(64)}`;
      assert.equal((await confirmed(wrongId)).status, "blocked");
      assert.equal(restartCalls, requests);
      assert.equal(started, calls);
      assert.deepEqual({ inspected, disposeCalls }, resourcesBefore);
      assert.deepEqual(fs.readFileSync(target.file), previous);
      assert.deepEqual(fs.readFileSync(pending), candidate);
      const record = JSON.parse(candidate.toString()).record;
      const continuedBefore = continuedSessions;
      const effectsBefore = attemptedEffects;
      const firstId = first.recoveryId;
      expectedResume = {
        nonce: JSON.parse(record.identityJson).operationNonce,
        checkpoint: record.checkpoint,
      };
      const resumed = await (async () => {
        try {
          return await confirmed(firstId);
        } finally {
          expectedResume = undefined;
        }
      })();
      assert.equal(resumed.status, "observed");
      assert.equal(resumed.recoveryId, firstId);
      assert.ok("completionConfirmed" in resumed);
      assert.equal(resumed.completionConfirmed, true);
      assert.equal(continuedSessions, continuedBefore + 1);
      assert.equal(restartCalls, requests + 1);
      assert.equal(started, calls + 1);
      assert.equal(attemptedEffects, effectsBefore);
      assert.equal(fs.existsSync(pending), false);
      const observed = await confirmed(firstId);
      assert.ok("completionConfirmed" in observed);
      assert.equal(observed.completionConfirmed, true);
      assert.equal(restartCalls, requests + 1);
      assert.equal(started, calls + 1);
    },
  );

  await t.test(
    "処置後にHEADが変わっても、同じ保存先で結果を確定する",
    async (t) => {
      const target = fixture(t);
      current = target;
      const git = (args: string[]) =>
        execFileSync("git", args, {
          cwd: target.access.root.directory,
          input: "",
          encoding: "utf8",
          windowsHide: true,
        }).trim();
      const tree = git(["hash-object", "-w", "-t", "tree", "--stdin"]);
      const commit = (message: string) =>
        git([
          "-c",
          "user.name=CRDD Test",
          "-c",
          "user.email=test@example.invalid",
          "-c",
          "commit.gpgSign=false",
          "commit-tree",
          tree,
          "-m",
          message,
        ]);
      const original = commit("original");
      const changed = commit("changed");
      git(["update-ref", "HEAD", original]);
      afterRepairEffect = () => git(["update-ref", "HEAD", changed, original]);
      const effectsBefore = attemptedEffects;
      const repaired = await (async () => {
        try {
          return await api.repairDockerRuntime(
            null,
            target.context,
            target.signal,
          );
        } finally {
          afterRepairEffect = undefined;
        }
      })();
      assert.equal(attemptedEffects, effectsBefore + 1);
      assert.equal(git(["rev-parse", "HEAD"]), changed);
      assert.equal(repaired.status, "observed");
      assert.equal(repaired.completionConfirmed, true);
      assert.ok(repaired.recoveryId);
      const read = model.readWorkDockerRepair(
        target.access,
        repaired.recoveryId,
      );
      assert.equal(read.status, "observed");
      if (read.status !== "observed")
        throw Error("fixture_completed_repair_missing");
      assert.notEqual(read.completedAt, null);
      assert.equal(read.operation.outcome?.status, "recovered");
    },
  );
  await t.test(
    "明示保持の途中版は元IDで同じ期限のまま確定し、資源を読み直さない",
    async (t) => {
      const target = fixture(t);
      current = target;
      const id = seedAwaiting(target);
      const pending = `${target.file}.pending`;
      const rename = fs.renameSync;
      let interrupted = 0;
      const stop = t.mock.method(
        fs,
        "renameSync",
        (from: fs.PathLike, to: fs.PathLike) => {
          if (from === pending && to === target.file) {
            interrupted++;
            throw Error("fixture_retention_publication_stopped");
          }
          return rename(from, to);
        },
      );
      const before = fs.readFileSync(target.file);
      const entries = restartCalls;
      const inspections = inspected;
      const retain = () =>
        api.retainRepair({ recoveryId: id }, target.context, target.signal);
      const stopped = await retain().finally(() => stop.mock.restore());
      assert.equal(interrupted, 1);
      assert.equal(stopped.status, "blocked");
      assert.equal(stopped.retentionConfirmed, false);
      assert.equal(stopped.completionConfirmed, false);
      assert.deepEqual(fs.readFileSync(target.file), before);
      const candidate = JSON.parse(fs.readFileSync(pending, "utf8")).record
        .retention;
      assert.ok(candidate);
      const held = await retain();
      assert.equal(held.retentionConfirmed, true);
      assert.equal(held.completionConfirmed, true);
      assert.equal(
        held.retentionReviewAfter,
        new Date(Date.parse(candidate.decidedAt) + 604800000).toISOString(),
      );
      assert.equal(inspected, inspections + 1);
      assert.equal(restartCalls, entries);
      assert.equal(fs.existsSync(pending), false);
      const read = model.readWorkDockerRepair(target.access, id);
      assert.ok(read.status === "observed" && read.completedAt);
      assert.deepEqual(read.operation.retention, candidate);
    },
  );
});
