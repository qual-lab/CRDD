/**
 * 自動破棄判断の保存失敗と、同じ修復の明示保持を実ファイルで確認する。
 * @responsibility 修復後の片付けが確定しない場合に、対象資源と元の回復IDを保つことを確認する。
 * @trace ERB-IT-014
 * @level IT
 * @boundary 実修復セッション・分割保存と自己生成の退避物。実Docker・外部通信・実AppDataは使わない。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as isolation from "@qual-lab/crdd-docker-isolation";
import * as model from "@qual-lab/crdd-execution-model";
import * as executor from "@qual-lab/crdd-executor";
import { getRepository } from "@qual-lab/crdd-version-control";
import {
  type DirectoryInspectionInput,
  runRepairSessionWithDependencies,
} from "../../../docker-isolation/tests/support/repair-machine.ts";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";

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
  const verified = getRepository(root.directory);
  assert.ok(verified.status === "completed");
  const context = { rootCapability: verified.capability };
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
  const runSession = (request: isolation.DockerEnvironmentRequest) => {
    calls.sessions++;
    assert.equal(request.mode, "repair");
    nonce = request.input.operationNonce;
    return runRepairSessionWithDependencies(request.input, {
      acquire: async () => {
        calls.acquisitions++;
        return {
          cleanupConfirmed: true,
          operations: {
            verify: () => true,
            command: async () => {
              throw Error("unexpected_fixture_docker_command");
            },
            close: async () => {
              calls.closes++;
              return true;
            },
          },
        };
      },
      prepare: async () => ({
        cleanupFailure: () => null,
        technical: {
          observe: async (checkpoint) => observe(checkpoint),
          precondition: async (action) =>
            action === "retain_runtime" ? "proceed" : "not_required",
          execute: async (action, checkpoint) => {
            assert.equal(action, "retain_runtime");
            calls.retained++;
            fs.renameSync(source, retained);
            assertRetained();
            return {
              issued: true,
              confirmation: "confirmed",
              observation: observe(checkpoint),
            };
          },
          awaitEngine: async () => ({ state: "ready", continuation: null }),
        },
      }),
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
        restartDockerEnvironment: runSession,
        inspectResources: (target: {
          kind: string;
          input: DirectoryInspectionInput;
        }) => {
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
  assert.equal(
    Date.parse(receipt.reviewAfter) - Date.parse(receipt.decidedAt),
    7 * 24 * 60 * 60 * 1000,
  );
  assert.equal(held.retentionReviewAfter, receipt.reviewAfter);
  assertRetained();

  const bytes = fs.readFileSync(repairFile);
  const settledCalls = { ...calls };
  for (const replay of [api.repairDockerRuntime, api.retainRepair]) {
    const result = await replay({ recoveryId }, context, signal);
    assert.equal(result.status, "observed");
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.completionConfirmed, true);
    assert.equal(result.retentionReviewAfter, receipt.reviewAfter);
    assert.deepEqual(calls, settledCalls);
    assert.deepEqual(fs.readFileSync(repairFile), bytes);
    assertRetained();
  }
});
