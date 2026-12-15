/**
 * 自動破棄判断の保存失敗と、同じ修復の明示保持を実ファイルで確認する。
 * @responsibility 修復後の片付けが確定しない場合に、対象資源と元の回復IDを保つことを確認する。
 * @trace ERB-IT-014
 * @level IT
 * @boundary 修復セッションは公開入口の固定筋書き代役、分割保存と自己生成の退避物は実ファイル。修復Machineの遷移はDocker Isolationの試験が所有する。実Docker・外部通信・実AppDataは使わない。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as isolation from "@qual-lab/crdd-docker-isolation";
import * as model from "@qual-lab/crdd-execution-model";
import * as executor from "@qual-lab/crdd-executor";
import { getTestRepository } from "../support/git-repository.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";
import { testEnvironmentOf } from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

type RepairRequest = isolation.DockerEnvironmentRequest<"repair">;
type RepairCheckpoint = model.RepairCheckpoint;
type DirectoryInspectionTarget = Extract<
  executor.ResourceTarget,
  { kind: "docker_runtime_directory"; input: { canObserve: unknown } }
>;

const repairActions = [
  "stop_runtime",
  "stop_backend",
  "retain_runtime",
  "start_runtime",
  "stop_failed_runtime",
  "retain_failed_runtime",
  "retain_auxiliary_runtime",
  "restart_runtime",
] as const;

/**
 * 新規修復で旧Runtimeだけを退避する一回分の修復セッションを公開入口の固定筋書きで再生する。
 * @responsibility 通知の順序と退避の実施時点だけを再現し、修復Machineの判定・遷移検査は再現しない。
 * @trace ERB-IT-014
 * @input input: Coordinatorが渡した修復入力。session: 観測・退避・開閉の試験側処置。
 * @returns Docker Isolationの修復結果と同形の固定結果。
 * @effect session.retainが行う自己生成Directoryの改名だけ。
 * @failure 通知の拒否・実行許可の喪失は退避前に停止し、失敗結果を返す。
 * @boundary 遷移の正しさはDocker Isolationのdesktop-repair試験が所有する。
 */
async function replayRetainOnlyRepair(
  input: RepairRequest["input"],
  session: Readonly<{
    open: () => void;
    close: () => void;
    observe: (checkpoint: RepairCheckpoint) => RepairCheckpoint;
    retain: () => void;
  }>,
): Promise<isolation.DockerEnvironmentResult<"repair">> {
  const unobserved = { state: "unobserved", identity: null } as const;
  const emptyDirectory = {
    expected: null,
    source: unobserved,
    retained: unobserved,
  } as const;
  let checkpoint: RepairCheckpoint = {
    actions: Object.fromEntries(
      repairActions.map((name) => [
        name,
        { intent: "not_saved", request: "not_issued", result: "unobserved" },
      ]),
    ) as RepairCheckpoint["actions"],
    directories: {
      primary: emptyDirectory,
      failed: emptyDirectory,
      auxiliary: emptyDirectory,
    },
    engine: "unobserved",
    stale: "unknown",
    hostSafety: "unknown",
    cleanup: "pending",
    cleanupFailure: null,
  };
  const notify = (next: RepairCheckpoint) => {
    checkpoint = next;
    if (
      input.canIssueEffect() !== true ||
      input.onCheckpoint(next) !== undefined
    )
      throw Error("repair_checkpoint_unconfirmed");
  };
  const action = (
    name: (typeof repairActions)[number],
    value: RepairCheckpoint["actions"][(typeof repairActions)[number]],
    observed = checkpoint,
  ) => notify({ ...observed, actions: { ...observed.actions, [name]: value } });
  const notRequired = {
    intent: "not_saved",
    request: "not_issued",
    result: "not_required",
  } as const;
  let failure: "execution_failed" | null = null;
  let completed = false;
  session.open();
  try {
    if (
      input.canIssueEffect() !== true ||
      input.onPrepared(checkpoint) !== undefined
    )
      throw Error("repair_preparation_unconfirmed");
    notify(session.observe(checkpoint));
    action("stop_runtime", notRequired);
    action("stop_backend", notRequired);
    action("retain_runtime", {
      intent: "saved",
      request: "not_issued",
      result: "unobserved",
    });
    if (input.canIssueEffect() !== true) throw Error("repair_effect_refused");
    session.retain();
    action(
      "retain_runtime",
      { intent: "saved", request: "issued", result: "unobserved" },
      session.observe(checkpoint),
    );
    action("retain_runtime", {
      intent: "saved",
      request: "issued",
      result: "confirmed",
    });
    for (const name of repairActions.slice(3)) action(name, notRequired);
    completed = true;
  } catch {
    failure = "execution_failed";
  } finally {
    session.close();
  }
  return Object.freeze({
    preparation: "prepared",
    machine: completed
      ? {
          checkpoint,
          checkpointNotificationCompleted: true,
          status: "recovered",
          reason: "docker_repair_recovered",
          primaryFailure: null,
          engineObservation: "ready",
        }
      : null,
    checkpoint: { ...checkpoint, cleanup: "confirmed" },
    finalCheckpointConfirmed: false,
    lifecycle: {
      failure,
      cleanupConfirmed: true,
      observationCleanupFailure: null,
    },
  }) as isolation.DockerEnvironmentResult<"repair">;
}

function directoryIdentity(directory: string) {
  const stat = fs.lstatSync(directory, { bigint: true });
  assert.equal(stat.isDirectory(), true);
  return {
    dev: String(stat.dev),
    ino: String(stat.ino),
    birthtimeNs: String(stat.birthtimeNs),
  };
}

test("自動破棄判断の保存失敗では退避物を残し、元の修復IDで明示保持できる", async (t) => {
  const repository = createRepositoryTestDirectory("split-repair-retention-");
  t.after(repository.cleanup);
  const root = { directory: repository.path };
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root.directory,
    windowsHide: true,
  });
  assert.equal(
    prepareFixtureWorkStorage({ root, revalidate: () => true }).status,
    "ready",
  );
  const verified = getTestRepository(root.directory);
  assert.ok(verified.status === "completed");
  const context = { environment: testEnvironmentOf(verified.capability) };
  const access = { root, purpose: "recovery", revalidate: () => true };
  const area = path.join(root.directory, ".crdd");
  const repairFile = path.join(area, "recovery", "docker-repair.json");
  const source = path.join(root.directory, "repair-source");
  const retained = path.join(root.directory, "repair-retained");
  const marker = Buffer.from("fixture-retained-artifact\n");
  fs.mkdirSync(source);
  fs.writeFileSync(path.join(source, "marker"), marker);
  const identity = directoryIdentity(source);
  const assertRetained = () => {
    assert.throws(() => fs.lstatSync(source), { code: "ENOENT" });
    assert.deepEqual(directoryIdentity(retained), identity);
    assert.deepEqual(fs.readFileSync(path.join(retained, "marker")), marker);
  };
  let decisionRefusals = 0;
  let beforeDecision: Buffer | undefined;
  let nonce: string | undefined;
  let preparedRecoveryId: string | undefined;
  const calls = {
    sessions: 0,
    acquisitions: 0,
    closes: 0,
    retained: 0,
    inspections: 0,
    cleanups: 0,
    writes: 0,
  };
  const observe = (
    checkpoint: model.RepairCheckpoint,
  ): model.RepairCheckpoint => {
    const { record } = JSON.parse(fs.readFileSync(repairFile, "utf8"));
    assert.equal(record.phase, "repairing");
    assert.equal(record.checkpoint.cleanup, "pending");
    assert.equal(JSON.parse(record.identityJson).operationNonce, nonce);
    preparedRecoveryId = record.recoveryId;
    const moved = fs.existsSync(retained);
    const absent = { state: "absent", identity: null } as const;
    const present = { state: "present", identity } as const;
    const empty = { expected: null, source: absent, retained: absent } as const;
    return {
      ...checkpoint,
      directories: {
        primary: {
          expected: identity,
          source: moved ? absent : present,
          retained: moved ? present : absent,
        },
        failed: empty,
        auxiliary: empty,
      },
      engine: moved ? "ready" : "unavailable",
      stale: moved ? "retained" : "absent",
      hostSafety: "safe",
    };
  };
  const runSession = (request: RepairRequest) => {
    calls.sessions++;
    assert.equal(request.mode, "repair");
    nonce = request.input.operationNonce;
    return replayRetainOnlyRepair(request.input, {
      open: () => {
        calls.acquisitions++;
      },
      close: () => {
        calls.closes++;
      },
      observe,
      retain: () => {
        calls.retained++;
        fs.renameSync(source, retained);
        assertRetained();
      },
    });
  };
  const mocks = [
    t.mock.module(import.meta.resolve("@qual-lab/crdd-docker-isolation"), {
      namedExports: {
        ...isolation,
        initializeIsolation: () => ({
          windowsDirectory: "C:/Windows",
          userHomeDirectory: "C:/Users/test",
        }),
        restartDockerEnvironment: runSession,
        startDockerEnvironment: () => assert.fail("unexpected_docker_start"),
      },
    }),
    t.mock.module(import.meta.resolve("@qual-lab/crdd-execution-model"), {
      namedExports: {
        ...model,
        saveWorkDockerRepair: (
          ...args: Parameters<typeof model.saveWorkDockerRepair>
        ): ReturnType<typeof model.saveWorkDockerRepair> => {
          calls.writes++;
          const request = args[2] as { change: { kind: string } };
          if (request.change.kind === "disposal_decision") {
            decisionRefusals++;
            beforeDecision = fs.readFileSync(repairFile);
            return model.saveWorkDockerRepair(null, args[1], args[2], args[3]);
          }
          return model.saveWorkDockerRepair(...args);
        },
      },
    }),
    t.mock.module(import.meta.resolve("@qual-lab/crdd-executor"), {
      namedExports: {
        ...executor,
        inspectResources: (target: DirectoryInspectionTarget) => {
          calls.inspections++;
          assert.equal(target.kind, "docker_runtime_directory");
          assert.equal(target.input.operationNonce, nonce);
          assert.equal(target.input.canObserve(), true);
          assertRetained();
          assert.deepEqual(
            target.input.checkpoint.directories.primary.retained,
            { state: "present", identity },
          );
          return {
            primary: directoryIdentity(retained),
            failed: null,
            auxiliary: null,
          };
        },
        cleanupResources: async () => {
          calls.cleanups++;
          throw Error("unexpected_fixture_disposal");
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
  const signal = new AbortController().signal;
  const interrupted = await api.repairDockerRuntime(null, context, signal);
  assert.equal(interrupted.status, "blocked");
  assert.ok(interrupted.recoveryId);
  const recoveryId = interrupted.recoveryId;
  assert.equal(preparedRecoveryId, recoveryId);
  assert.equal(decisionRefusals, 1);
  assert.ok(beforeDecision);
  assert.deepEqual(fs.readFileSync(repairFile), beforeDecision);
  assert.equal(fs.existsSync(`${repairFile}.pending`), false);
  assert.equal(interrupted.outcomeConfirmed, true);
  assert.equal(interrupted.completionConfirmed, false);
  assert.equal(calls.cleanups, 0);
  assert.equal(calls.retained, 1);
  assert.equal(calls.acquisitions, 1);
  assert.equal(calls.closes, 1);
  assertRetained();
  const waiting = model.readWorkDockerRepair(access, recoveryId);
  assert.ok(waiting.status === "observed");
  assert.equal(waiting.completedAt, null);
  assert.equal(waiting.operation.phase, "awaiting_disposition");
  assert.equal(waiting.operation.disposition, "pending_human_decision");
  assert.equal(waiting.operation.disposal, null);
  assert.equal(waiting.operation.retention, undefined);

  const held = await api.retainRepair({ recoveryId }, context, signal);
  assert.equal(held.status, "observed");
  assert.equal(held.recoveryId, recoveryId);
  assert.equal(held.retentionConfirmed, true);
  assert.equal(held.completionConfirmed, true);
  assert.equal(calls.inspections, 1);
  assert.equal(calls.cleanups, 0);
  const completed = model.readWorkDockerRepair(access, recoveryId);
  assert.ok(completed.status === "observed" && completed.completedAt);
  const receipt = completed.operation.retention;
  assert.ok(receipt);
  assert.deepEqual(receipt.targets, {
    primary: identity,
    failed: null,
    auxiliary: null,
  });
  assert.equal(Object.hasOwn(receipt, "reviewAfter"), false);
  const deadline = new Date(
    Date.parse(receipt.decidedAt) + 7 * 24 * 60 * 60 * 1000,
  ).toISOString();
  assert.equal(held.retentionReviewAfter, deadline);
  assertRetained();

  const bytes = fs.readFileSync(repairFile);
  const settledCalls = { ...calls };
  for (const replay of [api.repairDockerRuntime, api.retainRepair]) {
    const result = await replay({ recoveryId }, context, signal);
    assert.equal(result.status, "observed");
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.completionConfirmed, true);
    assert.equal(result.retentionReviewAfter, deadline);
    assert.deepEqual(calls, settledCalls);
    assert.deepEqual(fs.readFileSync(repairFile), bytes);
    assertRetained();
  }
});
