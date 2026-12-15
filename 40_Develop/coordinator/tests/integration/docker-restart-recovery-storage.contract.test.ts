/**
 * Docker再起動要求と結果を現行の分割保存で確認する。
 * @packageDocumentation
 * @responsibility 未発行・既知失敗・結果不明を区別し、元の回復参照に記録する。
 * @trace ERB-IT-003
 * @trace ERB-IT-014
 * @level IT
 * @boundary 現行の公開入口・分割保存・Docker IsolationとExecutorの代役。実Dockerは起動しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { after, before, mock } from "node:test";
import type { DockerEnvironmentRestartEvent } from "@qual-lab/crdd-docker-isolation";
import {
  inspectWorkDockerRestartScope,
  observeWorkHostRecord,
  readExecutionStorageBinding,
  readWorkAttemptState,
  registerDockerOperation,
  saveWorkDockerRestartCheckpoint,
} from "@qual-lab/crdd-execution-model";
import {
  acquireProviderHomeLock,
  readProviderHomeLockRequest,
} from "@qual-lab/crdd-executor";
import { observeLockGeneration } from "@qual-lab/crdd-lock";
import { createResourceOperationFixture } from "../support/resource-operation.ts";
import {
  acquireHostOperationLock,
  cleanupOwnedOperationDirectories,
  createOwnedOperationDirectories,
  verifyOwnedOperationCleanupOutcome,
} from "../../src/lifecycle/host.ts";
import {
  createHostNamespaceFixture,
  prepareFixtureRecovery,
  useFixtureProviderHomeDirectory,
} from "../support/recovery-repository.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";
import { testEnvironmentOf } from "../support/repository-environment.ts";

let environment: typeof import("../../src/lifecycle/environment.ts");
const attempts: string[] = [];
let restoreSubstitutes: (() => void) | undefined;
let restartFixture:
  | ((request: {
      mode: string;
      input: {
        requestId: string;
        signal: AbortSignal;
        verifyBoundary(): boolean;
        onRequesting(): void;
        onEvent(event: DockerEnvironmentRestartEvent): void;
      };
    }) => Promise<unknown>)
  | undefined;

before(async () => {
  const forbidden = (operation: string) => () => {
    attempts.push(operation);
    throw Error("unexpected_restart_fixture_effect");
  };
  const isolation = await import("@qual-lab/crdd-docker-isolation");
  const environmentSubstitute = mock.module(
    import.meta.resolve("@qual-lab/crdd-docker-isolation"),
    {
      namedExports: {
        ...isolation,
        restartDockerEnvironment: (
          request: Parameters<NonNullable<typeof restartFixture>>[0],
        ) =>
          restartFixture
            ? restartFixture(request)
            : forbidden("restartDockerEnvironment")(),
        startDockerEnvironment: forbidden("startDockerEnvironment"),
      },
    },
  );
  const executorSubstitute = mock.module(
    import.meta.resolve("@qual-lab/crdd-executor"),
    {
      namedExports: {
        cleanupResources: forbidden("cleanupResources"),
        createExecutor: forbidden("createExecutor"),
        inspectResources: forbidden("inspectResources"),
        acquireProviderHomeLock,
        readProviderHomeLockRequest,
        readReleasedAttemptFailureSummary: forbidden(
          "readReleasedAttemptFailureSummary",
        ),
        readReleasedAttemptReviewSummary: forbidden(
          "readReleasedAttemptReviewSummary",
        ),
        verifyAttemptHomeRelease: forbidden("verifyAttemptHomeRelease"),
        verifyAttemptResourcesClosed: forbidden("verifyAttemptResourcesClosed"),
        verifyReleasedAttemptCompletion: forbidden(
          "verifyReleasedAttemptCompletion",
        ),
      },
    },
  );
  restoreSubstitutes = () => {
    executorSubstitute.restore();
    environmentSubstitute.restore();
  };
  environment = await import("../../src/lifecycle/environment.ts");
});

after(() => restoreSubstitutes?.());

test("回復記録がなければ回復と再起動は何も発行しない", async (t) => {
  const { recoverExecution, restartDockerForRecovery } = await import(
    "../../src/api.ts"
  );
  for (const prepared of [false, true]) {
    await t.test(prepared ? "初期化済み" : "未初期化", async (t) => {
      const { root, input } = createHostNamespaceFixture(t);
      const area = path.join(root, ".crdd");
      if (prepared) {
        const storage = prepareFixtureRecovery(input.root);
        assert.ok(storage);
        assert.equal(prepareFixtureWorkStorage(storage).status, "ready");
      }
      const listing = () =>
        [area, path.join(area, "lock"), path.join(area, "recovery")].map(
          (directory) =>
            fs.existsSync(directory) ? fs.readdirSync(directory).sort() : null,
        );
      const before = listing();
      const effects = attempts.length;
      const context = { environment: testEnvironmentOf(input.root) };
      const { signal } = new AbortController();
      const taskId = createResourceOperationFixture().recoveryId;
      for (const recoveryId of [taskId, "host-operation.OP-123456"]) {
        const refused = await recoverExecution({ recoveryId }, context, signal);
        assert.equal(refused.status, "blocked");
        assert.equal(refused.recoveryId, recoveryId);
      }
      const restart = await restartDockerForRecovery(
        { recoveryId: taskId },
        context,
        signal,
      );
      assert.equal(restart.status, "blocked");
      assert.equal(restart.restartCompleted, false);
      assert.equal(attempts.length, effects);
      assert.deepEqual(listing(), before);
    });
  }
});

test("分割保存の再起動入口は実記録を発行前に確定し、再送と途中版回復では発行しない", async (t) => {
  const { restartDockerForRecovery } = await import("../../src/index.ts");
  for (const mode of [
    "success",
    "two-scope-members",
    "unknown",
    "pending",
    "verify_unknown",
    "revoked",
    "cancel_after_stop",
    "confirmed_not_issued",
    "confirmed_issued_failure",
  ] as const) {
    await t.test(mode, async (t) => {
      let sibling: ReturnType<typeof createOwnedOperationDirectories> | null =
        null;
      t.after(() => {
        if (sibling)
          assert.equal(
            verifyOwnedOperationCleanupOutcome(
              cleanupOwnedOperationDirectories(sibling),
              sibling,
            ),
            "completed",
          );
      });
      const { root, input, parent } = createHostNamespaceFixture(t);
      const repository = input.root;
      const storage = prepareFixtureRecovery(repository);
      assert.ok(storage);
      useFixtureProviderHomeDirectory(
        t,
        root,
        environment.providerHomesDirectoryCandidate,
      );
      assert.equal(prepareFixtureWorkStorage(storage).status, "ready");
      const binding = readExecutionStorageBinding(root);
      assert.ok(binding);
      const { identity } = createResourceOperationFixture();
      const operationId = identity.operationId;
      const hostFiles = new Map<string, string[]>();
      const recoveryTaskId = (op: string) =>
        `00000000-0000-4000-8000-${op.slice(3).padStart(12, "0")}`;
      const register = (entry: typeof identity) => {
        const operationId = entry.operationId;
        const hostAccess = {
          root: { directory: root },
          revalidate: (operation: string, target: { operationId: string }) =>
            operation === "operation.record" &&
            target.operationId === operationId,
        };
        const taskId = recoveryTaskId(operationId);
        const attemptId =
          entry.recoveryCorrelationId ?? `fixture-${operationId}`;
        const workspaceId = "direct";
        const launchGeneration = `fixture-${operationId}`;
        const recoveryId = `host-operation.${operationId}`;
        const writeFixtureRecord = (file: string, value: unknown) =>
          fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, {
            flag: "wx",
          });
        // 再起動の前提として、同じ試行に結び付いた保存済みHostを合成する。
        // Hostの発行や予約はこの試験の対象に含めない。
        writeFixtureRecord(
          path.join(root, ".crdd", "works", "tasks", `${taskId}.json`),
          {
            id: taskId,
            title: "回復試験のTask",
            objectiveId: null,
            definition: {
              instruction: "合成の試行",
              acceptanceCriteria: ["確認"],
              allowedPaths: ["result.txt"],
              readPaths: [],
            },
            attempts: [
              {
                id: attemptId,
                workspaceId,
                launchGeneration,
                origin: "task",
                requester: { kind: "local", principalId: "fixture" },
                state: "dispatching",
              },
            ],
          },
        );
        const attempt = readWorkAttemptState(
          { ...storage, principalId: "fixture" },
          taskId,
          attemptId,
        );
        assert.equal(attempt.status, "available", JSON.stringify(attempt));
        const hostFields = {
          kind: "host_operation",
          operationId,
          recoveryId,
          purpose: "task",
          resources: null,
          createdAt: "2026-12-01T00:00:00.000Z",
          cleanup: "not_requested",
        } as const;
        // 操作の作業場所は使い捨ての`.crdd-tmp/tmp/<操作ID>`だけ。
        const hostDirectory = path.join(parent, operationId);
        const observeIdentity = (directory: string) => {
          const { dev, ino, birthtimeNs } = fs.lstatSync(directory, {
            bigint: true,
          });
          return {
            dev: String(dev),
            ino: String(ino),
            birthtimeNs: String(birthtimeNs),
          };
        };
        if (mode === "two-scope-members") {
          fs.mkdirSync(parent, { recursive: true });
          fs.mkdirSync(hostDirectory);
          const marker = path.join(hostDirectory, "fixture.txt");
          fs.writeFileSync(marker, `${operationId}/tmp\n`, { flag: "wx" });
          hostFiles.set(operationId, [hostDirectory, marker]);
        }
        const host = {
          ...hostFields,
          phase: "active",
          tmpIdentity:
            mode === "two-scope-members"
              ? observeIdentity(hostDirectory)
              : { birthtimeNs: "3", dev: "1", ino: "2" },
        };
        writeFixtureRecord(
          path.join(
            root,
            ".crdd",
            "recovery",
            `host-operation.${taskId}.${operationId}.json`,
          ),
          {
            binding,
            revision: 2,
            record: host,
            attempt: { taskId, attemptId, workspaceId, launchGeneration },
          },
        );
        assert.equal(
          observeWorkHostRecord(hostAccess, recoveryId).status,
          "observed",
        );
        const saved = registerDockerOperation(
          {
            observeRepository: () => ({
              ...storage,
              purpose: "execution",
              operationId,
            }),
          },
          `${JSON.stringify({ ...entry, repositoryBinding: binding })}\n`,
        );
        assert.equal(saved.status, "saved", JSON.stringify(saved));
        return saved.record.operation.recoveryId;
      };
      const token = register(identity);
      const otherIdentity = {
        ...identity,
        operationId: "OP-123457",
        operationNonce: "00000000-0000-4000-8000-dddddddddddd",
        recoveryCorrelationId: "task-operation-b",
        stableLogicalHomeBindingHash: "e".repeat(64),
        providerHomeIdentityHash: "9".repeat(64),
        ownershipLabel: "crdd.executor.runtime=0123456789abcdee",
      };
      const otherToken =
        mode === "two-scope-members" ? register(otherIdentity) : null;
      const expectedScope = [
        { recoveryId: token, entry: identity },
        ...(otherToken
          ? [{ recoveryId: otherToken, entry: otherIdentity }]
          : []),
      ];
      const acquireScopeLocks = expectedScope.flatMap(({ entry }) => [
        () =>
          acquireHostOperationLock(
            testEnvironmentOf(repository),
            entry.operationId,
          ),
        () =>
          acquireProviderHomeLock(
            entry.stableLogicalHomeBindingHash,
            environment.providerHomesDirectoryCandidate(),
          ),
      ]);
      function assertScopeLocksReleased() {
        const locks: Extract<
          ReturnType<typeof acquireHostOperationLock>,
          {
            status: "acquired";
          }
        >["lock"][] = [];
        try {
          for (const acquire of acquireScopeLocks) {
            const result = acquire();
            assert.equal(result.status, "acquired");
            locks.push(result.lock);
          }
          assert.ok(locks.every((lock) => lock.assertLive()));
        } finally {
          const releases = locks.reverse().map((lock) => {
            try {
              return lock.release();
            } catch {
              return false;
            }
          });
          assert.ok(
            releases.every(Boolean),
            "保存した試験用ロックを解放できなかった",
          );
        }
      }
      // 再起動対象のDocker記録を持たない兄弟Hostは、生存中でも内容・実体・排他を変えない。
      sibling =
        mode === "success"
          ? createOwnedOperationDirectories({
              ...input,
              root: testEnvironmentOf(input.root),
            })
          : null;
      const siblingFiles = (() => {
        if (!sibling) return [];
        assert.ok(sibling.hostRecoveryId);
        const area = path.join(root, ".crdd");
        return [
          sibling.root,
          ...fs
            .readdirSync(sibling.root)
            .map((name) => path.join(sibling.root, name)),
          path.join(
            area,
            "recovery",
            `host-operation.repository.${path.basename(sibling.root)}.json`,
          ),
          path.join(
            area,
            "lock",
            `coordinator.host-operation.${path.basename(sibling.root)}.lock`,
          ),
        ];
      })();
      function observeFiles(files: readonly string[]) {
        return files.map((file) => {
          const info = fs.lstatSync(file, { bigint: true });
          assert.ok(info.isDirectory() || info.isFile());
          return {
            identity: [info.dev, info.ino, info.birthtimeNs],
            content: info.isDirectory()
              ? fs.readdirSync(file).sort()
              : fs.readFileSync(file),
          };
        });
      }
      const observeSibling = () => observeFiles(siblingFiles);
      const siblingBefore = observeSibling();
      const otherFiles = otherToken
        ? [
            `docker-task.${recoveryTaskId(otherIdentity.operationId)}.${otherIdentity.operationNonce}.${otherIdentity.stableLogicalHomeBindingHash.slice(0, 32)}.json`,
            `host-operation.${recoveryTaskId(otherIdentity.operationId)}.${otherIdentity.operationId}.json`,
          ].map((name) => path.join(root, ".crdd", "recovery", name))
        : [];
      const observeOther = () =>
        observeFiles([
          ...otherFiles,
          ...(hostFiles.get(otherIdentity.operationId) ?? []),
        ]);
      const otherBefore = observeOther();
      const observed = () => inspectWorkDockerRestartScope(storage, token);
      const beforeRestart = observed();
      assert.equal(beforeRestart.status, "observed");
      const checkpointIdentity = {
        requestId: beforeRestart.requestId,
        scopeSha256: beforeRestart.scopeSha256,
      };
      if (mode === "two-scope-members") {
        assert.deepEqual(
          beforeRestart.members.map(({ recoveryId, host, home }) => ({
            recoveryId,
            host,
            home,
          })),
          expectedScope.map(({ recoveryId, entry }) => ({
            recoveryId,
            host: entry.operationId,
            home: entry.stableLogicalHomeBindingHash,
          })),
        );
        assert.equal(acquireScopeLocks.length, 4);
      }
      const execute = (signal = new AbortController().signal) =>
        restartDockerForRecovery(
          { recoveryId: token },
          { environment: testEnvironmentOf(repository) },
          signal,
        );
      const cancellation = new AbortController();
      const marker = path.join(
        root,
        ".crdd",
        "recovery",
        "docker-restart-admission.json",
      );
      let effects = 0;
      let revoked = false;
      restartFixture = async ({ mode: requestedMode, input }) => {
        assert.equal(requestedMode, "restart");
        assert.ok(
          mode === "success" ||
            mode === "two-scope-members" ||
            mode === "unknown" ||
            mode === "verify_unknown" ||
            mode === "revoked" ||
            mode === "cancel_after_stop" ||
            mode === "confirmed_not_issued" ||
            mode === "confirmed_issued_failure",
        );
        if (mode === "verify_unknown") {
          const remove = fs.rmSync;
          const lockRoot = path.join(root, ".crdd", "lock");
          let retained:
            | Readonly<{
                file: string;
                request: Parameters<typeof observeLockGeneration>[0];
                generation: string;
              }>
            | undefined;
          const fault = t.mock.method(
            fs,
            "rmSync",
            (...args: Parameters<typeof remove>) => {
              const file = args[0];
              if (
                typeof file === "string" &&
                path.dirname(file) === lockRoot &&
                path
                  .basename(file)
                  .startsWith("execution-model.docker-admission.")
              ) {
                assert.equal(retained, undefined);
                const name = path.basename(file);
                const request = {
                  directory: lockRoot,
                  name,
                  identity: `${binding}:${name}`,
                };
                const observation = observeLockGeneration(request);
                assert.equal(observation.status, "present");
                retained = {
                  file,
                  request,
                  generation: observation.generation,
                };
                throw Error("synthetic_split_restart_lock_release");
              }
              return remove(...args);
            },
          );
          try {
            assert.equal(input.verifyBoundary(), false);
          } finally {
            fault.mock.restore();
          }
          assert.ok(retained);
          assert.deepEqual(observeLockGeneration(retained.request), {
            status: "present",
            generation: retained.generation,
          });
          // 試験が作った元ロックだけを片付けても、同じ起動要求は許可に戻らない。
          remove(retained.file);
          assert.deepEqual(observeLockGeneration(retained.request), {
            status: "missing",
          });
          assert.equal(input.verifyBoundary(), false);
          assert.throws(
            () => input.onRequesting(),
            /docker_restart_record_unconfirmed/u,
          );
          return null;
        }
        assert.equal(input.verifyBoundary(), true);
        input.onRequesting();
        const before = observed();
        assert.equal(before.status, "observed");
        assert.equal(before.checkpoint?.request, "unknown");
        assert.equal(fs.existsSync(marker), true);
        assert.equal(input.verifyBoundary(), true);
        if (mode === "two-scope-members") {
          assert.equal(input.requestId, checkpointIdentity.requestId);
          assert.deepEqual(before.checkpoint, {
            ...checkpointIdentity,
            request: "unknown",
            cleanup: "pending",
            result: null,
          });
          assert.deepEqual(observeOther(), otherBefore);
          for (const acquire of acquireScopeLocks) {
            const result = acquire();
            if (result.status === "acquired") {
              assert.equal(result.lock.release(), true);
              assert.fail("再起動の発行前にScopeのロックを取得できた");
            }
            assert.equal(result.reason, "lock_exists");
          }
        }
        effects++;
        if (mode === "unknown")
          return {
            requestId: input.requestId,
            request: "unknown",
            status: "blocked",
            reason: "docker_restart_stop_unconfirmed",
            primaryFailure: "docker_restart_stop_unconfirmed",
            stopFailure: null,
            startFailure: null,
            cleanupFailure: null,
            cleanupConfirmed: true,
            restartCompleted: false,
            effectOutcomeUnknown: true,
            startupElapsedMs: null,
            delivery: "unknown",
          };
        if (mode !== "confirmed_not_issued")
          input.onEvent({
            event: "request_accepted",
            requestId: input.requestId,
            request: "issued",
          });
        if (mode === "two-scope-members") {
          const accepted = observed();
          assert.equal(accepted.status, "observed");
          assert.deepEqual(accepted.checkpoint, {
            ...checkpointIdentity,
            request: "issued",
            cleanup: "pending",
            result: null,
          });
        }
        if (
          mode === "confirmed_not_issued" ||
          mode === "confirmed_issued_failure"
        ) {
          const issued = mode === "confirmed_issued_failure";
          const result = {
            requestId: input.requestId,
            request: issued ? ("issued" as const) : ("not_issued" as const),
            status: "blocked" as const,
            reason: issued
              ? "docker_restart_start_unconfirmed"
              : "docker_restart_stop_unconfirmed",
            primaryFailure: issued
              ? "docker_restart_start_unconfirmed"
              : "docker_restart_stop_unconfirmed",
            stopFailure: null,
            startFailure: null,
            cleanupFailure: null,
            cleanupConfirmed: true,
            restartCompleted: false,
            effectOutcomeUnknown: false,
            startupElapsedMs: null,
            delivery: "confirmed" as const,
          };
          input.onEvent({ event: "settled", observation: result });
          return result;
        }
        if (mode === "cancel_after_stop") {
          assert.equal(input.signal, cancellation.signal);
          assert.equal(input.signal.aborted, false);
          const accepted = observed();
          assert.equal(accepted.status, "observed");
          assert.equal(accepted.checkpoint?.request, "issued");
          cancellation.abort();
          assert.equal(input.signal.aborted, true);
          const result = {
            requestId: input.requestId,
            request: "issued" as const,
            status: "blocked" as const,
            reason: "docker_restart_cancelled",
            primaryFailure: "docker_restart_cancelled",
            stopFailure: null,
            startFailure: null,
            cleanupFailure: null,
            cleanupConfirmed: true,
            restartCompleted: false,
            effectOutcomeUnknown: true,
            startupElapsedMs: null,
            delivery: "confirmed" as const,
          };
          input.onEvent({ event: "settled", observation: result });
          return result;
        }
        const technical = {
          requestId: input.requestId,
          request: "confirmed" as const,
          status: "completed" as const,
          reason: "docker_restart_completed",
          primaryFailure: null,
          stopFailure: null,
          startFailure: null,
          cleanupFailure: null,
          cleanupConfirmed: true,
          restartCompleted: true,
          effectOutcomeUnknown: false,
          startupElapsedMs: 0,
          delivery: "confirmed" as const,
        };
        input.onEvent({ event: "settled", observation: technical });
        if (mode === "two-scope-members") {
          const settled = observed();
          assert.equal(settled.status, "observed");
          assert.deepEqual(settled.checkpoint, {
            ...checkpointIdentity,
            request: "confirmed",
            cleanup: "pending",
            result: null,
          });
          assert.deepEqual(observeOther(), otherBefore);
        }
        if (mode === "revoked") revoked = true;
        return technical;
      };
      t.after(() => {
        restartFixture = undefined;
      });
      if (mode === "revoked") {
        const native = fs.realpathSync.native;
        const denied = t.mock.method(
          fs.realpathSync,
          "native",
          (...args: Parameters<typeof native>) =>
            revoked && args[0] === root
              ? path.join(root, "synthetic-root-changed")
              : native(...args),
        );
        try {
          const withheld = await execute();
          assert.equal(withheld.reason, "docker_restart_record_unconfirmed");
          assert.equal(withheld.restartCompleted, false);
          assert.equal(withheld.recoveryId, token);
          for (const key of [
            "requestId",
            "request",
            "delivery",
            "startupElapsedMs",
            "stopFailure",
            "startFailure",
          ])
            assert.equal(Object.hasOwn(withheld, key), false, key);
        } finally {
          denied.mock.restore();
        }
        const previous = observed();
        assert.equal(previous.status, "observed");
        assert.equal(previous.checkpoint?.request, "confirmed");
        assert.equal(previous.checkpoint?.result, null);
        assert.equal(fs.existsSync(marker), true);
        assert.equal(effects, 1);
      } else if (mode === "verify_unknown") {
        const refused = await execute();
        assert.equal(refused.restartCompleted, false);
        assert.equal(refused.cleanupConfirmed, false);
        assert.equal(fs.existsSync(marker), false);
        assert.equal(effects, 0);
        assert.equal(refused.recoveryId, token);
        for (const key of ["locks", "publication", "generation"])
          assert.equal(Object.hasOwn(refused, key), false, key);
        const after = observed();
        assert.equal(after.status, "observed");
        assert.equal(after.requestId, beforeRestart.requestId);
        assert.deepEqual(after.members, beforeRestart.members);
        assert.deepEqual(after.checkpoint, beforeRestart.checkpoint);
      } else if (mode === "pending") {
        const previous = observed();
        assert.equal(previous.status, "observed");
        const rename = fs.renameSync;
        const pause = t.mock.method(
          fs,
          "renameSync",
          (...args: Parameters<typeof rename>) => {
            if (
              String(args[1]).endsWith(
                `.${identity.stableLogicalHomeBindingHash.slice(0, 32)}.json`,
              )
            )
              throw Error("synthetic_split_restart_pending");
            return rename(...args);
          },
        );
        try {
          assert.equal(
            saveWorkDockerRestartCheckpoint(
              storage,
              token,
              previous,
              {
                requestId: previous.requestId,
                scopeSha256: previous.scopeSha256,
                request: "not_issued",
                cleanup: "not_required",
                result: null,
              },
              () => true,
            ).status,
            "unconfirmed",
          );
        } finally {
          pause.mock.restore();
        }
        const recovered = await execute();
        assert.equal(recovered.reason, "docker_restart_record_recovered");
        assert.equal(recovered.restartCompleted, false);
        assert.equal(recovered.taskRecoveryCompleted, false);
        const published = observed();
        assert.equal(published.status, "observed");
        assert.equal(published.checkpoint?.request, "not_issued");
        assert.equal(effects, 0);
      } else if (mode === "unknown" || mode === "cancel_after_stop") {
        const cancelledAfterStop = mode === "cancel_after_stop";
        const report = await execute(
          cancelledAfterStop ? cancellation.signal : undefined,
        );
        assert.equal(report.status, "blocked");
        assert.equal(report.restartCompleted, false);
        assert.equal(report.taskRecoveryCompleted, false);
        assert.ok("recoveryId" in report);
        assert.equal(report.recoveryId, token);
        assert.equal(fs.existsSync(marker), true);
        const outcome = observed();
        assert.equal(outcome.status, "observed");
        if (cancelledAfterStop) {
          assert.equal(report.primaryFailure, "docker_restart_cancelled");
          assert.equal(outcome.checkpoint?.request, "issued");
          assert.equal(outcome.checkpoint?.cleanup, "confirmed");
          assert.deepEqual(outcome.checkpoint?.result, {
            status: "blocked",
            request: "issued",
            effectOutcomeUnknown: true,
            reason: "docker_restart_cancelled",
          });
        }
        const admission = fs.readFileSync(marker);
        const repeated = await execute();
        assert.equal(
          repeated.reason,
          "docker_restart_existing_attempt_requires_recovery",
        );
        assert.equal(repeated.recoveryId, token);
        assert.deepEqual(fs.readFileSync(marker), admission);
        const reread = observed();
        assert.equal(reread.status, "observed");
        assert.deepEqual(reread.checkpoint, outcome.checkpoint);
        assert.equal(effects, 1);
      } else if (
        mode === "confirmed_not_issued" ||
        mode === "confirmed_issued_failure"
      ) {
        const issued = mode === "confirmed_issued_failure";
        const original = observed();
        assert.equal(original.status, "observed");
        const hostFile = path.join(
          root,
          ".crdd",
          "recovery",
          `host-operation.${recoveryTaskId(operationId)}.${operationId}.json`,
        );
        const hostBefore = fs.readFileSync(hostFile);
        const report = await execute();
        assert.equal(report.status, "blocked");
        assert.equal(report.cleanupConfirmed, true);
        assert.equal(report.restartCompleted, false);
        assert.equal(report.taskRecoveryCompleted, false);
        const ended = observed();
        assert.equal(ended.status, "observed");
        assert.equal(ended.unresolved, false);
        assert.equal(fs.existsSync(marker), false);
        assert.deepEqual(ended.checkpoint, {
          requestId: original.requestId,
          scopeSha256: original.scopeSha256,
          request: issued ? "issued" : "unknown",
          cleanup: "confirmed",
          result: {
            status: "blocked",
            request: issued ? "issued" : "not_issued",
            effectOutcomeUnknown: false,
            reason: issued
              ? "docker_restart_start_unconfirmed"
              : "docker_restart_stop_unconfirmed",
          },
        });
        const repeated = await execute();
        assert.equal(
          repeated.reason,
          "docker_restart_existing_attempt_requires_recovery",
        );
        assert.equal(effects, 1);
        const observedAgain = observed();
        assert.equal(observedAgain.status, "observed");
        assert.deepEqual(observedAgain.checkpoint, ended.checkpoint);
        assert.deepEqual(fs.readFileSync(hostFile), hostBefore);
      } else {
        if (mode === "two-scope-members") {
          const busy = acquireProviderHomeLock(
            otherIdentity.stableLogicalHomeBindingHash,
            environment.providerHomesDirectoryCandidate(),
          );
          assert.equal(busy.status, "acquired");
          try {
            const rejected = await execute();
            assert.equal(rejected.status, "blocked");
            assert.equal(
              rejected.reason,
              "docker_restart_home_active_or_unknown",
            );
            assert.equal(rejected.cleanupConfirmed, true);
            assert.equal(effects, 0);
            assert.equal(fs.existsSync(marker), false);
            assert.deepEqual(observed(), beforeRestart);
            assert.equal(busy.lock.assertLive(), true);
          } finally {
            assert.equal(busy.lock.release(), true);
          }
          assertScopeLocksReleased();
        }
        const report = await (async () => {
          if (mode !== "two-scope-members") return execute();
          const target = path.join(
            root,
            ".crdd",
            "recovery",
            `docker-task.${recoveryTaskId(operationId)}.${identity.operationNonce}.${identity.stableLogicalHomeBindingHash.slice(0, 32)}.json`,
          );
          const homeRoot = environment.providerHomesDirectoryCandidate();
          assert.ok(homeRoot);
          const lockFiles = expectedScope.flatMap(({ entry }) => [
            path.join(
              root,
              ".crdd",
              "lock",
              `coordinator.host-operation.${entry.operationId}.lock`,
            ),
            path.join(
              homeRoot,
              `executor.provider-home.${entry.stableLogicalHomeBindingHash}.lock`,
            ),
          ]);
          const rename = fs.renameSync;
          let terminalWrites = 0;
          const witness = t.mock.method(
            fs,
            "renameSync",
            (source: fs.PathLike, destination: fs.PathLike) => {
              if (
                destination === target &&
                JSON.parse(fs.readFileSync(source, "utf8")).operation
                  ?.dockerRestart?.result?.status === "completed"
              ) {
                terminalWrites++;
                for (const lock of lockFiles)
                  assert.throws(() => fs.lstatSync(lock), { code: "ENOENT" });
                assert.deepEqual(observeOther(), otherBefore);
              }
              rename(source, destination);
            },
          );
          try {
            const result = await execute();
            assert.equal(terminalWrites, 1);
            return result;
          } finally {
            witness.mock.restore();
          }
        })();
        assert.equal(report.status, "completed", report.reason);
        assert.equal(report.restartCompleted, true);
        assert.equal(report.taskRecoveryCompleted, false);
        assert.equal(fs.existsSync(marker), false);
        assert.deepEqual(observeSibling(), siblingBefore);
        const ended = observed();
        if (mode === "two-scope-members") {
          assert.equal(ended.status, "observed");
          assert.deepEqual(ended.checkpoint, {
            ...checkpointIdentity,
            request: "confirmed",
            cleanup: "confirmed",
            result: {
              status: "completed",
              request: "confirmed",
              effectOutcomeUnknown: false,
              reason: "docker_restart_completed",
            },
          });
          assert.deepEqual(
            ended.members.filter(({ recoveryId }) => recoveryId !== token),
            beforeRestart.members.filter(
              ({ recoveryId }) => recoveryId !== token,
            ),
          );
          assert.deepEqual(observeOther(), otherBefore);
          assertScopeLocksReleased();
        }
        const second = await execute();
        assert.equal(
          second.reason,
          "docker_restart_existing_attempt_requires_recovery",
        );
        assert.equal(effects, 1);
        assert.deepEqual(observeSibling(), siblingBefore);
        if (mode === "two-scope-members") {
          assert.equal(second.cleanupConfirmed, true);
          assert.deepEqual(observed(), ended);
          assert.deepEqual(observeOther(), otherBefore);
          assertScopeLocksReleased();
        }
      }
    });
  }
});
