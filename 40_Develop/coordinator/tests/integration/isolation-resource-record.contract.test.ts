/**
 * DI／Executorの技術通知とEM資源記録の接続を検証する。
 * @responsibility 作成Intent・Receipt・元実ID・終了と回収の記録相関を確認する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 有限CLI・Process・Filesystem代役と実モデルの値操作。
 * @boundary 実AI・Docker・過去保持物・耐久保存を扱わない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { IsolationRequest } from "@qual-lab/crdd-docker-isolation";
import {
  applyResourceCleanup,
  applyResourceEvent,
  type OperationResources,
} from "@qual-lab/crdd-execution-model";
import { describeDockerProviderAssets } from "../support/isolation-configuration.ts";
import { createIsolationLifecycleDouble } from "../support/isolation-lifecycle-double.ts";

const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});

/**
 * 単一Containerの作成・実行・回収だけを持つ公開要求。
 * @responsibility 資源記録の接続確認に必要な最小の公開要求を固定する。
 * @trace ERB-IT-004
 */
const SINGLE_CONTAINER_REQUEST: IsolationRequest = {
  resources: [
    {
      kind: "container",
      key: "container",
      name: "crdd-codex-0123456789abcdef",
      ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
      image: describeDockerProviderAssets("codex").fixedImageDigest,
      argv: ["synthetic"],
      environment: { TOKEN: "synthetic-secret" },
      mounts: [],
      network: null,
      networkAlias: null,
      user: "65534:65534",
      workingDirectory: null,
      entrypoint: null,
      tmpfsBytes: null,
      interactive: false,
      tty: false,
      init: false,
      seccomp: null,
    },
  ],
  steps: [
    {
      key: "create",
      action: "create",
      resource: "container",
      timeoutMs: 10_000,
    },
    {
      key: "run",
      action: "run",
      resource: "container",
      mode: "captured",
      stdin: null,
      timeoutMs: 300_000,
      stdoutLimitBytes: 1_048_576,
      stderrLimitBytes: 1_048_576,
      acceptedExitCodes: [0],
      deadlineOrigin: "started",
    },
  ],
  cleanupOrder: ["container"],
  setupTimeoutMs: 10_000,
  unreceiptedAbsence: "retain",
  verifyLabelAbsence: false,
};

/**
 * 作成Receiptを構成検査より先に記録し、失敗・取消でも同じIDを回収まで保持する。
 * @responsibility DIの公開通知が渡すSnapshotを、EMの資源記録が作成・受領・再発見・回収として受理することを確認する。
 * @trace ERB-IT-004
 * @precondition DI公開入口の代役と純粋Domainだけを使用する。作成応答の解析・構成拒否の種類はDocker Isolationの試験が所有する。
 * @stimulus 正常、受領後の構成拒否、通知拒否、応答後取消、作成応答のID欠測。
 * @observation 受領通知時点の構成検査数、保存ID、後続run、回収後Book。
 * @oracle 完全IDを検査前に記録し、検査拒否を成功にせず、Receipt済みBookは回収結果に接続できる。
 * @cleanup 同じ模擬資源の回収完了を待つ。
 * @boundary 実Docker・AI・保持物は使用しない。物理耐久性の証明ではない。
 */
test("作成Receiptは構成検査前に確定し拒否・取消後も回収記録へ接続する", async (t) => {
  for (const mode of [
    "normal",
    "configuration",
    "receipt_throw",
    "receipt_reject",
    "cancel",
    "invalid_id",
  ] as const)
    await t.test(mode, async () => {
      const f = createIsolationLifecycleDouble();
      const prepared = f.exports.prepareIsolation(
        SINGLE_CONTAINER_REQUEST,
        ISOLATION_SETTINGS,
      );
      assert.ok(prepared);
      const cleanup = {
        cleanupOrder: f.request.cleanupOrder,
        setupTimeoutMs: f.request.setupTimeoutMs,
        unreceiptedAbsence: f.request.unreceiptedAbsence,
        verifyLabelAbsence: f.request.verifyLabelAbsence,
      };
      let book: OperationResources | null = null;
      let receipts = 0,
        inspections = 0;
      f.inspectionFailure = () => {
        inspections++;
        return mode === "configuration"
          ? "docker_isolation_root_readonly_mismatch"
          : null;
      };
      f.observationFilter = (call, result) =>
        mode === "invalid_id" && call.action === "create" && result
          ? { ...result, stdout: "invalid-id\n" }
          : result;
      const execution = f.exports.executeIsolation(prepared, {
        onSubmitting: (step) => {
          if (step.action !== "create") return;
          book = applyResourceEvent(book, {
            event: "submission",
            key: step.resource,
            snapshot: prepared.resources,
            cleanup,
          });
          assert.ok(book);
        },
        onObserved: (step) => {
          if (mode === "cancel" && step.action === "create")
            void execution.cancel();
        },
        onCreated: (_step, snapshot) => {
          receipts++;
          assert.equal(inspections, 0);
          const created = f.calls.find((call) => call.action === "create");
          assert.match(created?.dockerId ?? "", /^[0-9a-f]{64}$/u);
          assert.equal(
            snapshot.resources[0]?.identity.dockerId,
            created?.dockerId,
          );
          if (mode === "receipt_throw") throw Error("synthetic_save_failure");
          if (mode === "receipt_reject")
            return Promise.reject(Error("synthetic_save_failure"));
          book = applyResourceEvent(book, {
            event: "receipt",
            key: "container",
            snapshot,
            cleanup,
          });
          assert.ok(book);
          assert.equal(
            book.checkpoints[0]?.receiptSource,
            "docker_create_result",
          );
          assert.equal(book.checkpoints[0]?.observation, "unobserved");
        },
        onResourceIdentified: (key, snapshot) => {
          // 不正create応答から推測せず、既存の再発見通知でだけIDを記録する。
          assert.equal(mode, "invalid_id");
          book = applyResourceEvent(book, {
            event: "identified",
            key,
            snapshot,
            cleanup,
          });
          assert.ok(book);
        },
      });
      const result = await execution.completion;
      assert.equal(receipts, mode === "invalid_id" ? 0 : 1);
      assert.equal(
        f.calls.some((call) => call.action === "run"),
        mode === "normal",
      );
      assert.equal(
        result.failure === null,
        mode === "normal" || mode === "cancel",
      );
      assert.equal(result.cancellationRequested, mode === "cancel");
      assert.equal(result.cleanup.confirmed, true);
      assert.equal(f.ids.size, 0);
      if (!["receipt_throw", "receipt_reject"].includes(mode)) {
        assert.ok(book);
        const closed = applyResourceCleanup(
          book,
          result.resources,
          result.cleanup.observations,
          {
            recoveryId: "exact-recovery",
            previousPayloadSha256: "a".repeat(64),
          },
        );
        assert.ok(closed);
        assert.equal(closed.checkpoints[0]?.observation, "absent");
      }
    });
});

/** 元準備だけを一回実行し、Receipt→結果→回収→Completionを確認する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-IT-004
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-IT-004=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("両Providerの通常Attemptは実ExecutorからDI公開入口の共通Ownerへ接続する", async (t) => {
  const f = createIsolationLifecycleDouble();
  const di = await import("@qual-lab/crdd-docker-isolation");
  let selected: "codex" | "claude" = "codex",
    released = 0;
  t.mock.module(import.meta.resolve("@qual-lab/crdd-lock"), {
    namedExports: {
      ...(await import(import.meta.resolve("@qual-lab/crdd-lock"))),
      acquireLock: () => ({
        status: "acquired",
        lock: {
          release: () => {
            released++;
            return true;
          },
          assertLive: () => true,
        },
      }),
    },
  });
  t.mock.module("@qual-lab/crdd-docker-isolation", {
    namedExports: {
      ...di,
      prepareIsolation: (request: IsolationRequest) => {
        assert.equal(request.proxy?.profile, selected);
        return f.exports.prepareIsolation(request, ISOLATION_SETTINGS);
      },
      executeIsolation: f.exports.executeIsolation,
      cleanupIsolation: f.exports.cleanupIsolation,
      inspectIsolation: f.exports.inspectIsolation,
    },
  });
  const { createExecutor }: typeof import("@qual-lab/crdd-executor") =
    await import(
      new URL(
        `?common-chain=${Math.random()}`,
        import.meta.resolve("@qual-lab/crdd-executor"),
      ).href
    );
  for (const provider of ["codex", "claude"] as const)
    for (const mode of [
      "normal",
      "notice_failure",
      "cancel",
      "configuration_failure",
    ] as const)
      await t.test(`${provider}:${mode}`, async () => {
        selected = provider;
        released = 0;
        const callOffset = f.calls.length;
        let book: OperationResources | null = null;
        let closed = false;
        let diagnostic:
          | import("@qual-lab/crdd-executor").PrimaryFailureDiagnostic
          | null = null;
        // 最初に作成されたContainerの受領後検査だけを拒否する。
        let rejected = false;
        f.inspectionFailure = (resource) => {
          if (
            mode !== "configuration_failure" ||
            rejected ||
            f.request.resources.find(({ key }) => key === resource)?.kind !==
              "container"
          )
            return null;
          rejected = true;
          return "docker_isolation_root_readonly_mismatch";
        };
        const target = {
          provider,
          operationId: "OP-123456",
          workspaceSourcePath: "C:\\fixture\\workspace",
          temporarySourcePath: "C:\\fixture\\tmp",
          providerHomeSourcePath: "C:\\fixture\\home",
          providerHomeIdentityHash: "a".repeat(64),
          stableLogicalHomeBindingHash: "d".repeat(64),
          workspaceProtection: { gitKind: "directory" as const },
        };
        const executor =
          provider === "codex"
            ? createExecutor(
                {
                  kind: "attempt",
                  purpose: "task",
                  target,
                  selection: {
                    provider,
                    modelIdentifier: "gpt-5.5",
                    identifierKind: "exact",
                    reasoningEffort: "low",
                    purpose: "task",
                  },
                  input: "synthetic task input",
                  taskRole: "executor",
                  additionalHosts: [],
                },
                {
                  settings: ISOLATION_SETTINGS,
                  paths: {
                    tmp: target.temporarySourcePath,
                  },
                },
              )
            : createExecutor(
                {
                  kind: "attempt",
                  purpose: "task",
                  target,
                  selection: {
                    provider,
                    modelIdentifier: "opus",
                    identifierKind: "alias",
                    reasoningEffort: "low",
                    purpose: "task",
                  },
                  input: "synthetic task input",
                  taskRole: "executor",
                  additionalHosts: [],
                  taskWorkload: {
                    readPathCount: 1,
                    allowedPathCount: 1,
                    acceptanceCriterionCount: 1,
                    remediationFindingCount: 0,
                  },
                },
                {
                  ...{
                    paths: {
                      tmp: target.temporarySourcePath,
                    },
                  },
                  settings: Object.freeze({
                    windowsDirectory: "C:\\Windows",
                    userHomeDirectory: "C:\\Users\\test",
                  }),
                },
              );
        assert.ok(executor);
        const management = {};
        const started = executor.start({
          managementCapability: management,
          reference: {
            recoveryId: "docker-task.11111111-2222-4333-8444-555555555555",
            homeBinding: "d".repeat(64),
            recoveryCapability: {},
          },
          callbacks: {
            onCommandSubmitting: async (purpose, resources) => {
              if (
                mode === "configuration_failure" &&
                purpose.startsWith("create_")
              ) {
                book = applyResourceEvent(book, {
                  ...resources,
                  event: "submission",
                  key: purpose,
                });
                assert.ok(book);
              }
              if (purpose === "create_provider") {
                if (mode === "notice_failure")
                  throw Error("synthetic_checkpoint_refusal");
                if (mode === "cancel" && started.status === "started")
                  await executor.cancel({
                    controlCapability: started.controlCapability,
                    managementCapability: management,
                  });
              }
            },
            onResourceCreated: (purpose, _id, resources) => {
              if (mode !== "configuration_failure") return;
              book = applyResourceEvent(book, {
                ...resources,
                event: "receipt",
                key: purpose,
              });
              assert.ok(book);
            },
            onCleanupCompleted: (observation) => {
              if (mode !== "configuration_failure") return;
              assert.ok(book);
              const final = applyResourceCleanup(
                book,
                observation.resourceSnapshot,
                observation.resources,
                {
                  recoveryId: observation.recoveryId,
                  previousPayloadSha256: "a".repeat(64),
                },
              );
              assert.ok(final);
              assert.equal(
                final.checkpoints.find(
                  (c) => c.key === "create_subscription_auth_probe",
                )?.observation,
                "absent",
              );
              closed = true;
            },
            onDiagnostic: (notice) => {
              if (notice.event === "coordinator_provider_boundary_settled")
                diagnostic = notice.primaryFailure;
            },
          },
        });
        assert.equal(started.status, "started");
        if (started.status !== "started") return;
        const result = await started.completion;
        assert.equal(
          result.status,
          mode === "normal"
            ? "completed"
            : mode === "cancel"
              ? "cancelled"
              : "blocked",
          JSON.stringify({ provider, mode, reason: result.reason }),
        );
        assert.equal(result.cleanupConfirmed, true);
        assert.equal(result.homeLeaseReleased, true);
        assert.equal(released, 1);
        assert.equal(f.ids.size, 0);
        assert.equal(result.resourceSnapshot?.resources.length, 5);
        assert.equal(result.hostPathReported, true);
        if (mode === "configuration_failure") {
          assert.equal(closed, true);
          assert.ok(diagnostic);
          const captured =
            diagnostic as import("@qual-lab/crdd-executor").PrimaryFailureDiagnostic;
          assert.equal(captured.receiptRecorded, true);
          assert.equal(captured.isolationFailure?.stage, "observation");
          assert.equal(
            captured.isolationFailure?.reason,
            "docker_isolation_root_readonly_mismatch",
          );
          assert.equal(
            f.calls.slice(callOffset).some((call) => call.action === "run"),
            false,
          );
        }
        assert.equal(
          JSON.stringify(result.resourceSnapshot).includes(
            "synthetic task input",
          ),
          false,
        );
        if (provider === "codex" && mode === "normal") {
          assert.ok(f.inputBodies.includes("synthetic task input"));
          const provider = f.request.resources.find(
            ({ key }) => key === "create_provider",
          );
          assert.ok(provider?.kind === "container");
          // フォルダのGitは空の読取り専用tmpfsで覆うよう要求され、検査はDocker Isolationの試験が所有する。
          assert.ok(
            provider.mounts.some(
              (mount) =>
                "kind" in mount &&
                mount.kind === "tmpfs" &&
                mount.target === "/work/.git",
            ),
          );
          assert.notEqual(provider.seccomp, null);
        }
      });
});
