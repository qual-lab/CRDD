/**
 * 分割試行の活動記録を実Storeと故障注入で確認する。
 * @packageDocumentation
 * @responsibility 終端のみの記録、観測の欠測、保存先の回復情報と試行結果の分離を検証する。
 * @trace ERP-IT-008
 * @level IT
 * @scope 合成Repository、実Store、保存先の故障。実AI・Dockerは使わない。
 * @boundary Coordinatorの試行記録から実行分析のStoreと診断へ。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { getExecution } from "@qual-lab/crdd-execution-intelligence";
import { ExecutionStorageBlockedError } from "@qual-lab/crdd-execution-model";
import { getRepository, type Repository } from "@qual-lab/crdd-version-control";
import { fixture } from "../../../execution-intelligence/tests/fixtures/store.ts";
import { sourceDeclaration } from "../../../execution-model/tests/support/source-declaration.ts";
import { prepareWorkAttemptActivityRecording } from "../../src/lifecycle/environment.ts";
import {
  getExecutionIntelligenceStore,
  RepositoryDataBlockedError,
} from "../../src/lifecycle/host.ts";

const work = {
  operationId: "OP-000001",
  taskId: "task-fixture",
  attemptId: "attempt-fixture",
  objectiveId: "objective-fixture",
} as const;
const executionId = "execution-work-OP-000001";
const manifest = {
  schema: "crdd/repository-manifest/v2",
  projectId: "project.fixture",
  repositoryId: "repository.fixture",
  displayName: "Fixture repository",
  repositoryRole: "development",
  capabilities: ["domain-model", "mcp-server"],
  contextSurfaces: ["crdd-context"],
  externalSendPolicy: null,
};

function repository(t: test.TestContext) {
  const root = fixture(t).directory;
  execFileSync("git", ["init", "--quiet", root], { windowsHide: true });
  const result = getRepository(root);
  assert.equal(result.status, "completed");
  const config = path.join(root, ".crdd", "config");
  const file = path.join(config, "repository-manifest.json");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(manifest));
  return { root, capability: result.capability, file };
}

for (const outcome of ["completed", "failed", "cancelled"] as const) {
  test(`確定した試行だけ一度記録し、計測していない時間や下位結果を補わない: ${outcome}`, (t) => {
    const { capability } = repository(t);
    const write = prepareWorkAttemptActivityRecording(capability, work);
    assert.ok(write);
    assert.equal(getExecutionIntelligenceStore(capability, false), null);
    write(outcome);
    const store = getExecutionIntelligenceStore(capability, false);
    assert.ok(store);
    const saved = getExecution(store, executionId);
    assert.equal(saved.status, "completed");
    assert.ok(saved.value?.completion);
    assert.deepEqual(
      { ...saved.value.metadata },
      {
        projectId: manifest.projectId,
        taskId: work.taskId,
        attemptId: work.attemptId,
        objectiveId: work.objectiveId,
      },
    );
    assert.equal(saved.value.completion.outcome.status, outcome);
    assert.equal(saved.value.completion.elapsedMs.state, "not_observed");
    assert.equal(saved.value.completion.providerDurationMs, undefined);
    write(outcome === "completed" ? "failed" : "completed");
    assert.deepEqual(getExecution(store, executionId), saved);
  });
}

test("受付時からManifestが変われば別Projectに試行を記録しない", (t) => {
  const { capability, file } = repository(t);
  const write = prepareWorkAttemptActivityRecording(capability, work);
  assert.ok(write);
  fs.writeFileSync(
    file,
    JSON.stringify({ ...manifest, projectId: "project.other" }),
  );
  write("completed");
  assert.equal(getExecutionIntelligenceStore(capability, false), null);
});

function observeFailure(
  cause: unknown,
  writeResult?: Record<string, unknown>,
  report: () => Promise<unknown> = () => {
    throw Error("fixture_diagnostic_unavailable");
  },
) {
  const observed: Array<Record<string, unknown>> = [];
  const source = fs.readFileSync(
    new URL("../../src/lifecycle/environment.ts", import.meta.url),
    "utf8",
  );
  const code = [
    "prepareWorkAttemptActivityRecording",
    "reportWorkActivityStorageFailure",
    "writeWorkActivityDiagnostic",
  ]
    .map((name) => sourceDeclaration(source, name))
    .join("\n");
  let saves = 0;
  let storeRequests = 0;
  const prepare = runInNewContext(
    `${code}\nprepareWorkAttemptActivityRecording`,
    {
      resolveVerifiedRepositoryRoot: () => "fixture",
      readRepositoryManifest: () => ({
        status: "ready",
        identity: "manifest-fixture",
        manifest,
      }),
      getExecutionIntelligenceStore: () => {
        storeRequests++;
        if (writeResult) return {};
        throw cause;
      },
      createExecution: () => {
        saves++;
        return writeResult;
      },
      ExecutionStorageBlockedError,
      RepositoryDataBlockedError,
      productionExecutionIntelligenceDiagnosticReporter: {
        report(event: Record<string, unknown>) {
          observed.push(event);
          return report();
        },
      },
    },
  ) as typeof prepareWorkAttemptActivityRecording;
  const record = prepare({} as Repository, work);
  assert.ok(record);
  assert.doesNotThrow(() => record("completed"));
  record("failed");
  assert.equal(saves, writeResult ? 1 : 0);
  assert.equal(storeRequests, 1);
  assert.equal(observed.length, 1);
  return structuredClone(observed[0]);
}

test("保存先の拒否は書込みを発行せず、同じ活動ID・元の回復参照・失敗の内訳を渡す", () => {
  const cause = new ExecutionStorageBlockedError({
    status: "blocked",
    reason: "repository_runtime_data_ignore_registration_blocked",
    effectIssued: true,
    effectStateUnknown: false,
    effectConfirmation: "unknown",
    cleanupConfirmed: false,
    retryAllowed: true,
    recoveryReference: "fixture-original-recovery",
    repositoryPathReported: false,
  });
  assert.deepEqual(observeFailure(cause), {
    status: "blocked",
    recordId: executionId,
    reason: cause.reason,
    effectState: "settled",
    effectIssued: true,
    effectStateUnknown: false,
    cleanupConfirmed: false,
    retryAllowed: true,
    manualRecoveryRequired: true,
    residualArtifactIds: [],
    recoveryReference: "fixture-original-recovery",
  });
});

test("未知エラーは本文や推測した回復参照を診断に含めない", () => {
  assert.deepEqual(
    observeFailure(Error("fixture private /test/internal/path")),
    {
      status: "unknown",
      reason: "split_work_activity_recording_unavailable",
      recordId: executionId,
      effectState: "unknown",
      cleanupConfirmed: false,
    },
  );
});

test("活動記録の処理は診断を待たずに戻り、即時と後着の診断拒否を隔離する", async () => {
  let rejectLate!: (reason: Error) => void;
  const late = new Promise<void>((_resolve, reject) => {
    rejectLate = reject;
  });
  const unavailable = {
    status: "unknown",
    reason: "split_work_activity_recording_unavailable",
    recordId: executionId,
    effectState: "unknown",
    cleanupConfirmed: false,
  };
  assert.deepEqual(
    observeFailure(Error("fixture"), undefined, () =>
      Promise.reject(Error("fixture_diagnostic_immediate_rejection")),
    ),
    unavailable,
  );
  assert.deepEqual(
    observeFailure(Error("fixture"), undefined, () => late),
    unavailable,
  );
  rejectLate(Error("fixture_diagnostic_late_rejection"));
  await new Promise<void>((resolve) => setImmediate(resolve));
});

test("活動の書込み拒否は元のIDと回復参照を保持し、理由を固定する", () => {
  const rejected = {
    status: "blocked",
    reason: "fixture_private_reason",
    recordId: executionId,
    effectState: "unknown",
    effectIssued: true,
    effectStateUnknown: true,
    cleanupConfirmed: false,
    retryAllowed: false,
    manualRecoveryRequired: true,
    residualArtifactIds: [],
    recoveryReference: "fixture-store-recovery",
  };
  assert.deepEqual(observeFailure(undefined, rejected), {
    ...rejected,
    reason: "split_work_activity_recording_unavailable",
  });
});
