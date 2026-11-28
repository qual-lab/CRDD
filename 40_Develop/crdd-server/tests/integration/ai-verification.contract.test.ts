/**
 * 読取り助言の試験器を外部AIなしで検証する。
 * @packageDocumentation
 * @responsibility 有限代役と公開HTTPで診断・原失敗・回収の相関を検証する。
 * @trace ERB-IT-021
 * @level IT
 * @scope Docker比較、公開HTTP搬送、一次失敗と終了観測。
 * @boundary 合成inventory／有限Owner→正式試験Source。実Provider成功の根拠ではない。
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { channel } from "node:diagnostics_channel";
import fs from "node:fs";
import { type ClientRequest, request } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import path, { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { readCoordinatorConfig } from "@qual-lab/crdd-configuration-model";
import {
  createLocalPrincipalId,
  retireStateRecords,
} from "@qual-lab/crdd-execution-model";
import { prepareFixtureRecovery } from "../../../coordinator/tests/support/recovery-repository.ts";
import { createTaskRequestsFixture } from "../../../coordinator/tests/support/task-requests.ts";
import { readStoredExecutionFixture } from "../../../execution-model/tests/fixtures/stored-execution.ts";

/**
 * 診断の現在状態・全履歴取得を一つのEM Reader結果へ結合する。
 * @responsibility 履歴の欠測や読取り拒否を診断上の成功へ補完しない。
 * @trace ERB-IT-021
 * @precondition 正式scriptの診断本文と、検査済みReader値の有限代役を使う。
 * @stimulus 全件・空履歴、Root／Reader拒否、解放不明、欠測と解析例外を与える。
 * @observation Query種別・対象cap、現在相関と無関係行を含む履歴参照。
 * @oracle 正常だけ全件を搬送し、不成立では相関と一覧を残さない。
 * @cleanup 外部資源なし。
 * @boundary 利用側の搬送。履歴モデルの全行検査はEMの実Reader試験が確認する。
 */
test("Workspace診断は同じ全履歴Readerの共同成立だけを採用する", () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const marker = source.indexOf("const currentRoot = getRepository(root);");
  const begin = source.lastIndexOf("try {", marker);
  const end = source.indexOf("const task = evidence.task", marker);
  assert.ok(marker >= 0 && begin >= 0 && end > marker);
  const body = stripTypeScriptTypes(source.slice(begin, end));
  assert.doesNotMatch(
    body,
    /\b(?:decodeHistoryRows|readStableFileSnapshot)\b|\bfs\./u,
  );
  for (const mode of [
    "normal",
    "empty",
    "root",
    "reader",
    "unlock",
    "value",
    "history",
    "throw",
    "physical-version-mismatch",
    "malformed",
  ]) {
    const cap = {},
      prepared = {},
      root = "fixture-root";
    let calls = 0;
    const run = runInNewContext(`(dependencies) => {
      const { getRepository, prepareFixtureRecovery, readState, readStoredExecutionFixture, root, acceptedRequestId } = dependencies;
      let correlationId = null;
      const identities = [], historyIdentities = [];
      ${body}
      return { correlationId, identities, historyIdentities };
    }`) as (dependencies: Record<string, unknown>) => {
      correlationId: string | null;
      identities: unknown[];
      historyIdentities: { recoveryId: string }[];
    };
    const result = run({
      root,
      acceptedRequestId: "request-a",
      readStoredExecutionFixture: (fixtureRoot: string, value: string) => {
        assert.equal(fixtureRoot, root);
        if (mode === "physical-version-mismatch")
          throw new Error("fixture_version_changed");
        return JSON.parse(value);
      },
      getRepository: (input: unknown) => {
        assert.equal(input, root);
        return {
          status: mode === "root" ? "blocked" : "completed",
          capability: cap,
        };
      },
      prepareFixtureRecovery: (input: unknown) => {
        assert.equal(input, cap);
        return prepared;
      },
      readState: (input: unknown, request: unknown) => {
        calls++;
        assert.equal(input, prepared);
        assert.equal(
          JSON.stringify(request),
          JSON.stringify({ scope: "recovery", input: { kind: "history" } }),
        );
        if (mode === "throw") throw new Error("unavailable");
        const queueEntries = [
          {
            queueId: "request-a",
            singleTask: { operationId: "correlation-a" },
          },
        ];
        return {
          status: mode === "reader" ? "blocked" : "completed",
          lockReleased: mode !== "unlock",
          value:
            mode === "value"
              ? null
              : {
                  payloadSha256: JSON.stringify({ queueEntries }),
                  snapshot: {
                    operations: [
                      {
                        kind: "docker_task",
                        recoveryId: "current-a",
                        identityJson: JSON.stringify({
                          provider: "codex",
                          taskAttempt: 0,
                          operationId: "operation-a",
                          recoveryCorrelationId: "correlation-a",
                          executionSelection: { role: "executor" },
                        }),
                      },
                    ],
                  },
                },
          historyRows:
            mode === "history"
              ? null
              : mode === "empty"
                ? []
                : [
                    {
                      recoveryId: "past-a",
                      line:
                        mode === "malformed"
                          ? "{"
                          : JSON.stringify({
                              summary: {
                                schema: "crdd-coordinator/operation-summary/v4",
                                operationId: "old-a",
                                recoveryCorrelationId: "correlation-a",
                              },
                            }),
                    },
                    {
                      recoveryId: "unrelated",
                      line: JSON.stringify({
                        summary: {
                          schema: "crdd-coordinator/operation-summary/v4",
                          operationId: "old-b",
                          recoveryCorrelationId: "other-task",
                        },
                      }),
                    },
                    {
                      recoveryId: "task-history",
                      line: JSON.stringify({
                        summary: { schema: "crdd-coordinator/task-summary/v1" },
                      }),
                    },
                  ],
        };
      },
    });
    const expected = mode === "normal" || mode === "empty";
    assert.equal(calls, mode === "root" ? 0 : 1, mode);
    assert.equal(result.correlationId, expected ? "correlation-a" : null, mode);
    assert.equal(result.identities.length, expected ? 1 : 0, mode);
    assert.deepEqual(
      Array.from(result.historyIdentities, (row) => row.recoveryId),
      mode === "normal" ? ["past-a", "unrelated"] : [],
      mode,
    );
  }
});

/**
 * UIを起動せず公開Package API・実Git・Domain保存の事前確認を結合する。
 * @trace ERB-IT-021
 * @precondition Repository-local tests親と固定Node。Docker観測は合成、AI開始は禁止。
 * @stimulus 専用子で正式Toolのpreflightを一回実行する。
 * @observation 両方式の変更・候補固定・二親Merge・回収と子終了。
 * @oracle 両方式成功・Source不変・全清掃Gate成立。HTTP／実AI／実Dockerを呼ばない。
 * @cleanup Gate成立済みの引渡しFileと空親だけを範囲確認後に削除する。
 * @boundary 正式Tool→Coordinator／Domain／Version Control。
 */
test("WorkspaceのPackage直結事前確認はHTTPなしで実GitとDomainまで完了する", () => {
  const repository = path.resolve(import.meta.dirname, "../../../..");
  const output = execFileSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      fileURLToPath(
        new URL("../fixtures/workspace-package-preflight.ts", import.meta.url),
      ),
    ],
    {
      cwd: repository,
      encoding: "utf8",
      windowsHide: true,
      timeout: 180_000,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const report = JSON.parse(output.trim().split(/\r?\n/u).at(-1) ?? "null");
  assert.equal(report.preflightOnly, true);
  assert.equal(report.fixtureRootsRemoved, true);
  assert.equal(report.sourceUnchanged, true);
  assert.equal(report.resources.status, "verified");
  assert.deepEqual(
    report.results.map((r: { mode: string }) => r.mode),
    ["direct", "isolated"],
  );
  for (const result of report.results) {
    for (const key of [
      "limitedProbePassed",
      "runtimeClean",
      "workspaceClean",
      "closeConfirmed",
    ])
      assert.equal(result[key], true);
    assert.equal(result.httpTiming, undefined);
  }
  const root = report.trialRoot;
  assert.equal(path.dirname(root), path.join(repository, ".crdd", "tests"));
  assert.ok(path.basename(root).startsWith("workspace-ai-"));
  assert.equal(fs.realpathSync.native(root), root);
  assert.equal(fs.lstatSync(root).isSymbolicLink(), false);
  assert.deepEqual(fs.readdirSync(root), ["preflight"]);
  const parent = path.join(root, "preflight");
  assert.equal(fs.lstatSync(parent).isSymbolicLink(), false);
  assert.deepEqual(fs.readdirSync(parent), ["result.json"]);
  const resultFile = path.join(parent, "result.json");
  const stat = fs.lstatSync(resultFile);
  assert.equal(stat.isFile(), true);
  assert.equal(stat.isSymbolicLink(), false);
  assert.equal(stat.nlink, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(resultFile, "utf8")), report);
  fs.unlinkSync(resultFile);
  fs.rmdirSync(parent);
  fs.rmdirSync(root);
  assert.equal(fs.existsSync(root), false);
});

import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import { saveRepositoryAiSelection } from "@qual-lab/crdd-configuration-model";
import { readRepositoryNetworkHosts } from "@qual-lab/crdd-coordinator";
import {
  initializeExecutionStore,
  readState,
} from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  getRepositoryFromWorkingDirectory,
  readRepositoryRevision,
} from "@qual-lab/crdd-version-control";
import type { createCoordinatorTaskRequests } from "../../../coordinator/src/lifecycle/execution.ts";
import { deriveCoordinatorRepositoryBindingId } from "../../../coordinator/src/lifecycle/validation.ts";
import {
  executionSelection,
  selectionConfig,
} from "../../../coordinator/tests/fixtures/ai-selection.ts";
import { startWorkbench } from "../../src/app.ts";
import type {
  AiRequestSnapshot,
  AiRequestStartResult,
} from "../../src/service/ai-request.ts";
import { readProjectViewData } from "../../src/service/project-context.ts";
import {
  assessVerificationDockerInventory,
  isVerificationAiWrite,
  isVerificationWorkspaceRead,
  projectVerificationTransportFailure,
  type VerificationDockerInventory,
  type VerificationHttpTiming,
} from "../support/ai-verification-http.ts";
import { createReadonlyVerificationTiming } from "../support/readonly-request-timing.ts";
import {
  createWorkbenchAiVerificationHttpClient,
  readMain,
} from "../support/workbench-ai-client.ts";
import { verifyWorkspaceOutputBytes } from "../support/workspace-output-verification.ts";

/**
 * 正式summaryの計測fieldを閉じた形で検査する。
 * @trace ERB-IT-021
 * @responsibility 型・enum・上限・時刻の相関を照合し、自由文字列を拒否する。
 * @boundary 検証Toolの非秘密summary。実Taskの成功Oracleとは分離する。
 */
function assertReadonlyTiming(input: unknown) {
  const record = (v: unknown, keys: string) => {
    assert.ok(v !== null && typeof v === "object" && !Array.isArray(v));
    const value = v as Record<string, unknown>;
    assert.equal(
      Object.keys(value).sort().join(","),
      keys.split(",").sort().join(","),
    );
    return value;
  };
  const integer = (v: unknown, minimum = 0) => {
    assert.ok(
      typeof v === "number" && Number.isSafeInteger(v) && v >= minimum,
      JSON.stringify({ value: v, minimum }),
    );
    return v as number;
  };
  const value = record(
    input,
    "observationFailures,subscriptionsClosed,loopDelay,clients,servers,owners",
  );
  integer(value.observationFailures);
  assert.equal(value.subscriptionsClosed, true);
  if (value.loopDelay !== null) {
    const delay = record(value.loopDelay, "expectedAt,observedAt,delayMs");
    const expected = integer(delay.expectedAt, 1);
    const observed = integer(delay.observedAt, expected);
    assert.equal(integer(delay.delayMs), observed - expected);
  }
  for (const kind of ["clients", "servers", "owners"] as const) {
    const rows = value[kind];
    assert.ok(Array.isArray(rows));
    for (const row of rows) {
      const r = record(
        row,
        kind === "clients"
          ? "ordinal,stage,routeKind,method,route,startedAt,requestCreatedAt,headersSendingAt,headersAt,completedAt,closedAt"
          : kind === "servers"
            ? "ordinal,stage,route,receivedAt,finishedAt"
            : "ordinal,serverOrdinal,stage,startedAt,completedAt",
      );
      integer(r.ordinal, 1);
      assert.ok(
        ["initial", "start", "observe", "cancel", "close"].includes(
          String(r.stage),
        ),
      );
      if (kind === "clients") {
        assert.ok(["GET", "POST"].includes(String(r.method)));
        assert.ok(["view", "action"].includes(String(r.routeKind)));
        assert.equal(
          r.route,
          r.routeKind === "view"
            ? "/api/workbench/overview"
            : "/api/repositories/{repositoryId}/ai-requests",
        );
        const start = integer(r.startedAt, 1);
        const completed = integer(r.completedAt, start);
        for (const name of ["requestCreatedAt", "headersSendingAt"])
          if (r[name] !== null) assert.ok(integer(r[name], start) <= completed);
        if (r.headersSendingAt !== null) {
          assert.notEqual(r.requestCreatedAt, null);
          assert.ok(Number(r.headersSendingAt) >= Number(r.requestCreatedAt));
        }
        if (r.headersAt !== null) {
          integer(r.headersAt, start);
          assert.ok(Number(r.headersAt) <= completed);
          if (r.headersSendingAt !== null)
            assert.ok(Number(r.headersAt) >= Number(r.headersSendingAt));
        }
        // closedAtだけ親の壁時計。子の時刻との大小でcloseの順序を推定しない。
        integer(r.closedAt, 1);
      } else if (kind === "servers") {
        assert.ok(["view", "action"].includes(String(r.route)));
        const start = integer(r.receivedAt, 1);
        if (r.finishedAt !== null) integer(r.finishedAt, start);
      } else {
        if (r.serverOrdinal !== null) integer(r.serverOrdinal, 1);
        const start = integer(r.startedAt, 1);
        if (r.completedAt !== null) integer(r.completedAt, start);
      }
    }
  }
}

/**
 * 計測summaryの閉じた形を不正値から反証する。
 * @trace ERB-IT-021
 * @stimulus 余分field・未知段階・経路・method、負数・旧容量境界超過・解除未確認。
 * @oracle 正常値と明示的な欠測だけ受理し、自由文字列を拒否する。
 * @cleanup 値だけで実資源なし。
 */
test("読取り計測summaryは閉じた型と欠測を検査し容量で拒否しない", () => {
  const value = {
    observationFailures: 0,
    subscriptionsClosed: true,
    loopDelay: null,
    clients: [
      {
        ordinal: 1,
        stage: "observe",
        routeKind: "view",
        method: "GET",
        route: "/api/workbench/overview",
        startedAt: 1,
        requestCreatedAt: null,
        headersSendingAt: null,
        headersAt: null,
        completedAt: 2,
        closedAt: 3,
      },
    ],
    servers: [
      {
        ordinal: 1,
        stage: "observe",
        route: "view",
        receivedAt: 1,
        finishedAt: null,
      },
    ],
    owners: [
      {
        ordinal: 1,
        serverOrdinal: null,
        stage: "observe",
        startedAt: 1,
        completedAt: null,
      },
    ],
  };
  assertReadonlyTiming(value);
  const parentClockBehind = {
    ...value,
    clients: [{ ...value.clients[0], closedAt: 1 }],
  };
  assertReadonlyTiming(parentClockBehind);
  assert.equal(parentClockBehind.clients[0]?.closedAt, 1);
  assertReadonlyTiming({
    ...value,
    clients: Array(513).fill(value.clients[0]),
  });
  for (const invalid of [
    { ...value, secret: "synthetic-secret" },
    { ...value, observationFailures: -1 },
    { ...value, subscriptionsClosed: false },
    { ...value, loopDelay: { expectedAt: 1, observedAt: 3, delayMs: 1 } },
    {
      ...value,
      loopDelay: {
        expectedAt: 1,
        observedAt: 3,
        delayMs: 2,
        text: "synthetic-secret",
      },
    },
    ...[
      { stage: "synthetic-secret" },
      { method: "synthetic-secret" },
      { route: "synthetic-secret" },
      { startedAt: -1 },
      { headersAt: 4 },
      { requestCreatedAt: -1 },
      { headersSendingAt: 1 },
      { requestCreatedAt: 1, headersSendingAt: 2, headersAt: 1 },
      { closedAt: 0 },
      { secret: "synthetic-secret" },
    ].map((change) => ({
      ...value,
      clients: [{ ...value.clients[0], ...change }],
    })),
    { ...value, servers: [{ ...value.servers[0], route: "synthetic-secret" }] },
    { ...value, owners: [{ ...value.owners[0], completedAt: -1 }] },
  ])
    assert.throws(() => assertReadonlyTiming(invalid));
});

/**
 * 編集試験の失敗後処置を実本文と有限Ownerで確認する。
 * @trace ERB-IT-021
 * @precondition HTTP・AI・Docker・Filesystem書込みを代役へ置く。
 * @stimulus 受付前／受付応答不明、観測失敗、取消成功・未確認・例外、close失敗。
 * @observation 同じIDの取消回数、終了順序、一次診断と回収結果。
 * @oracle Task再送0、取消最大1、取消結果を待ってclose、不明を清掃成功にしない。
 * @cleanup VMのPromiseをすべて完了する。実資源なし。
 * @responsibility 編集試験の失敗後処置を実本文と有限Ownerで確認する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Workspace試験はHTTPなしでOwner終了とDomainを照合し失敗時だけ同ID取消する", async () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  assert.equal(
    /startWorkbench|requestInChild|readMain|createWorkbenchAiVerificationHttpClient/.test(
      source,
    ),
    false,
  );
  const start = source.indexOf("  const workspaceId = randomUUID();");
  const end = source.indexOf("\n  return evidence;", start);
  assert.ok(start > 0 && end > start);
  const body = stripTypeScriptTypes(
    `(async () => { ${source.slice(start, end)}\nreturn evidence; })()`,
  );
  const stateFailures = [
    "state-missing",
    "state-blocked",
    "state-lock",
    "state-nonterminal",
    "state-status",
    "state-reason",
    "state-cleanup",
    "state-recovery",
    "state-owner",
    "state-lease",
    "state-project",
    "state-other-id",
    "state-principal",
    "state-attempt",
    "state-task",
    "state-operation",
  ];
  for (const scenario of [
    "success",
    "before-accept",
    "start-blocked",
    "wait-fails",
    "cancel-clean",
    "cancel-unknown",
    "cancel-throws",
    "cancel-running",
    "cancel-secondary",
    "cancel-secondary-missing",
    "cancel-other-id",
    "close-fails",
    "deadline",
    "deadline-cancel-throws",
    "deadline-cancel-other-id",
    ...stateFailures,
  ]) {
    let starts = 0,
      waits = 0,
      cancels = 0,
      closes = 0,
      cleared = 0;
    let expire = () => {};
    const events: string[] = [];
    const success = scenario === "success" || stateFailures.includes(scenario);
    const snapshot = {
      requestId: "request-synthetic",
      taskId: "task-synthetic",
      attemptId: "attempt-synthetic",
      operationId: "operation-synthetic",
      status: "blocked",
      reason: "synthetic_failure",
      executionStatus: "blocked",
      cleanupConfirmed: true,
      recoveryIds: [] as string[],
      secondaryFailures: [] as string[],
    };
    const complete = {
      ...snapshot,
      status: "completed",
      executionStatus: "completed",
      reason: "coordinator_task_workspace_review_completed",
      primaryFailure: null,
      workspaceResult: { workspaceId: null, changedPaths: ["source.txt"] },
    };
    const cancelResult = () => {
      if (scenario === "cancel-throws" || scenario === "deadline-cancel-throws")
        throw Error("synthetic-secret");
      if (
        scenario === "cancel-other-id" ||
        scenario === "deadline-cancel-other-id"
      )
        return { ...snapshot, requestId: "other" };
      if (scenario === "cancel-unknown")
        return {
          ...snapshot,
          status: "unknown",
          cleanupConfirmed: false,
          recoveryIds: ["recovery-synthetic"],
        };
      if (scenario === "cancel-running")
        return { ...snapshot, status: "running" };
      if (scenario === "cancel-secondary")
        return { ...snapshot, secondaryFailures: ["synthetic_secondary"] };
      if (scenario === "cancel-secondary-missing")
        return { ...snapshot, secondaryFailures: undefined };
      if (scenario === "deadline")
        return {
          ...snapshot,
          status: "cancelled",
          executionStatus: "cancelled",
        };
      return snapshot;
    };
    const result = await runInNewContext(body, {
      Error,
      Buffer,
      AbortController,
      JSON,
      process: { stderr: {} },
      assert,
      path,
      mode: "direct",
      root: "synthetic-root",
      readStoredExecutionFixture: (fixtureRoot: string, value: string) => {
        assert.equal(fixtureRoot, "synthetic-root");
        return JSON.parse(value);
      },
      principalId: "local.email.test@example.invalid",
      parent: "synthetic-parent",
      base: "base",
      preflight: false,
      projectId: "synthetic",
      randomUUID: () => "workspace-id",
      prepareFixtureRecovery: (input: unknown) => input,
      hash: () => "fixed-hash",
      verifyWorkspaceOutputBytes,
      setTimeout: (callback: () => void, ms: number) => {
        assert.equal(ms, 20 * 60_000);
        expire = callback;
        return 1;
      },
      clearTimeout: () => {
        cleared++;
      },
      captureWorkspaceTaskDiagnostic: () => ({
        available: true,
        finish: () => ({ captureStatus: "captured", events: [], closed: true }),
      }),
      verified: { capability: {} },
      getRepository: () => ({ status: "blocked" }),
      readRepositoryNetworkHosts: () => ({
        status: "ready",
        policies: { codex: { policyHash: "a".repeat(64) } },
      }),
      readState: () => {
        if (scenario === "state-blocked") return { status: "blocked" };
        const singleTask = {
          principalId:
            scenario === "state-principal"
              ? "other"
              : "local.email.test@example.invalid",
          taskId: scenario === "state-task" ? "other" : snapshot.taskId,
          attemptId:
            scenario === "state-attempt" ? "other" : snapshot.attemptId,
          operationId:
            scenario === "state-operation" ? "other" : snapshot.operationId,
          phase: scenario === "state-nonterminal" ? "running" : "settled",
          status:
            scenario === "state-status"
              ? "unknown"
              : success
                ? "completed"
                : "cancelled",
          reason:
            scenario === "state-reason"
              ? "other"
              : success
                ? complete.reason
                : snapshot.reason,
          cleanupConfirmed: scenario !== "state-cleanup",
          recoveryIds: scenario === "state-recovery" ? ["other"] : [],
        };
        const queue = {
          queueId: scenario === "state-other-id" ? "other" : snapshot.requestId,
          projectId: scenario === "state-project" ? "other" : "synthetic",
          ownerGeneration: scenario === "state-owner" ? "live" : null,
          singleTask,
        };
        const stored = {
          queueEntries: scenario === "state-missing" ? [] : [queue],
          leaseIntents:
            scenario === "state-lease" ? [{ queueId: snapshot.requestId }] : [],
        };
        return {
          status: "completed",
          lockReleased: scenario !== "state-lock",
          value: {
            payloadSha256: JSON.stringify(stored),
          },
        };
      },
      git: (_root: string, args: string[]) =>
        args[0] === "rev-parse" ? "base" : "staged.txt",
      fs: {
        readFileSync: (file: string, encoding?: string) => {
          const content =
            {
              "source.txt": "DIRECT_OK\n",
              "dirty.txt": "EXISTING_DIRTY\n",
              "staged.txt": "EXISTING_STAGE\n",
              "unselected.txt": "EXISTING_UNTRACKED\n",
            }[path.basename(file)] ?? "index";
          return encoding ? content : Buffer.from(content);
        },
      },
      executeWorkspace: () => {
        throw Error("unexpected_workspace_operation");
      },
      permitted: () => true,
      owner: {
        start: async (_command: unknown, signal: AbortSignal) => {
          starts++;
          assert.equal(signal.aborted, false);
          if (scenario === "before-accept") throw Error("task_start_failed");
          if (scenario === "start-blocked")
            return {
              status: "blocked",
              requestId: null,
              reason: "synthetic_rejected",
            };
          return { status: "accepted", requestId: snapshot.requestId };
        },
        wait: async (id: string) => {
          waits++;
          assert.equal(id, snapshot.requestId);
          events.push("wait");
          if (scenario.startsWith("deadline")) {
            expire();
            if (scenario !== "deadline")
              return {
                ...snapshot,
                status: "cancelled",
                executionStatus: "cancelled",
                reason: "original_terminal",
                recoveryIds: ["same-exact-recovery"],
              };
            return cancelResult();
          }
          if (!success) throw Error("task_wait_failed");
          return complete;
        },
        cancel: async (id: string) => {
          cancels++;
          assert.equal(id, snapshot.requestId);
          events.push("cancel");
          await Promise.resolve();
          events.push("cancel-result");
          return cancelResult();
        },
        close: async () => {
          closes++;
          events.push("close");
          if (scenario === "close-fails") throw Error("synthetic-secret");
        },
      },
    });
    assert.equal(starts, 1, scenario);
    assert.equal(
      waits,
      ["before-accept", "start-blocked"].includes(scenario) ? 0 : 1,
      scenario,
    );
    assert.equal(closes, 1, scenario);
    assert.ok(cleared >= 1, scenario);
    assert.equal(
      cancels,
      success || ["before-accept", "start-blocked"].includes(scenario) ? 0 : 1,
      scenario,
    );
    assert.equal(events.at(-1), "close", scenario);
    if (cancels)
      assert.ok(
        events.indexOf("cancel-result") < events.indexOf("close"),
        scenario,
      );
    assert.equal(result.limitedProbePassed, scenario === "success", scenario);
    assert.equal(
      result.stateVerified,
      scenario === "success" || scenario === "deadline" ? true : undefined,
      scenario,
    );
    assert.equal(result.closeConfirmed, scenario !== "close-fails", scenario);
    if (stateFailures.includes(scenario)) {
      assert.equal(result.task.status, "completed");
      assert.equal(result.failureStep, "verify_state");
    }
    if (scenario.startsWith("deadline")) assert.equal(result.timedOut, true);
    if (scenario.startsWith("deadline-cancel")) {
      assert.equal(result.task.requestId, snapshot.requestId);
      assert.equal(result.task.reason, "original_terminal");
      assert.equal(result.task.cleanupConfirmed, true);
      assert.equal(result.task.recoveryIds[0], "same-exact-recovery");
      assert.equal(result.cancellationResultObserved, false);
    }
    if (scenario === "cancel-unknown")
      assert.equal(result.task.recoveryIds[0], "recovery-synthetic");
    if (scenario === "cancel-secondary")
      assert.equal(result.task.secondaryFailures[0], "synthetic_secondary");
    if (
      [
        "cancel-throws",
        "cancel-other-id",
        "deadline-cancel-throws",
        "deadline-cancel-other-id",
      ].includes(scenario)
    )
      assert.equal(
        result.cancellationFailure,
        "workspace_verification_cancel_unconfirmed",
      );
    assert.equal(JSON.stringify(result).includes("synthetic-secret"), false);
  }
});

/**
 * 通信例外は許可済み分類だけを保持する。
 * @trace ERB-IT-021
 * @precondition 合成例外のみ。外部接続なし。
 * @stimulus 既知／未知code、自由なmessage・cause。
 * @observation 投影JSON。
 * @oracle URL・秘密本文・未知codeを出力しない。
 * @cleanup N/A: 同期判定。
 * @responsibility 通信例外は許可済み分類だけを保持する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("通信診断は未知codeと自由な例外本文を保存しない", () => {
  assert.equal(
    projectVerificationTransportFailure(new Error("synthetic-secret")),
    null,
  );
  const result = projectVerificationTransportFailure(
    new Error("workbench_verification_transport_failed", {
      cause: {
        failureClass: "headers_unobserved",
        timedOut: false,
        transportCode: "synthetic-secret",
        url: "synthetic-secret",
      },
    }),
  );
  assert.equal(result?.transportCode, null);
  assert.equal(result?.failureClass, "headers_unobserved");
  assert.equal(result?.timedOut, false);
  assert.equal(JSON.stringify(result).includes("synthetic-secret"), false);
});

/**
 * 有界HTTPの実本文で期限発火と清掃中断を区別する。
 * @trace ERB-IT-021
 * @precondition fetch・Timer・Readerは有限代役。外部通信なし。
 * @stimulus 接続拒否、期限超過、本文切断、本文上限、Reader回収失敗。
 * @observation 固定診断とReader解放。
 * @oracle 期限発火だけtimedOut=true、本文の清掃abortはfalse。
 * @cleanup Timer解除とReaderのcancel／releaseLockを観測する。
 * @responsibility 有界HTTPの実本文で期限発火と清掃中断を区別する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("HTTP試験器は期限超過と本文清掃のabortを区別する", async () => {
  const source = fs.readFileSync(
    new URL("../support/ai-verification-http.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf("export async function requestBounded(");
  const end = source.indexOf("\n/**", start);
  assert.ok(start > 0 && end > start);
  const body = stripTypeScriptTypes(
    source.slice(start, end).replace("export async", "async"),
  );
  const scenarios = [
    "refused",
    "timeout",
    "read-failed",
    "body-limit",
    "reader-cleanup-failed",
  ];
  for (const { route, scenario } of [
    "/api/repositories/fixture/workspaces?projectId=project&limit=20",
    "/api/repositories/fixture/ai-requests",
    "/api/workbench/overview",
    "/api/repositories/fixture/workspaces/",
  ].flatMap((route) => scenarios.map((scenario) => ({ route, scenario })))) {
    let expire!: () => void;
    let releases = 0;
    let cancels = 0;
    let clears = 0;
    let fetches = 0;
    let aborts = 0;
    const invoke = runInNewContext(`${body}\nrequestBounded`, {
      Error,
      URL,
      AbortController,
      Buffer,
      Object,
      isVerificationWorkspaceRead,
      setTimeout: (callback: () => void, ms: number) => {
        if (ms === (isVerificationWorkspaceRead(route) ? 60_000 : 15_000))
          expire = callback;
        return 1;
      },
      clearTimeout: () => {
        clears++;
      },
      fetch: async (_url: URL, options: { signal: AbortSignal }) => {
        fetches++;
        options.signal.addEventListener(
          "abort",
          () => {
            aborts++;
          },
          { once: true },
        );
        if (scenario === "timeout") expire();
        if (["refused", "timeout"].includes(scenario))
          throw new TypeError("synthetic-secret", {
            cause: Object.assign(new Error("synthetic-secret"), {
              code: "ECONNREFUSED",
            }),
          });
        return {
          body: {
            getReader: () => ({
              read: async () => {
                if (scenario === "body-limit")
                  return { done: false, value: Buffer.alloc(1024 * 1024 + 1) };
                throw new Error("synthetic-secret");
              },
              cancel: async () => {
                cancels++;
                if (scenario === "reader-cleanup-failed")
                  throw new Error("synthetic-secret");
              },
              releaseLock: () => {
                releases++;
              },
            }),
          },
        };
      },
    }) as (url: string, route: string) => Promise<unknown>;
    let error: unknown;
    try {
      await invoke("http://synthetic.invalid", route);
    } catch (caught) {
      error = caught;
    }
    const diagnostic = projectVerificationTransportFailure(error);
    assert.ok(diagnostic, scenario);
    assert.equal(diagnostic.timedOut, scenario === "timeout", scenario);
    assert.equal(
      diagnostic.reason,
      ["refused", "timeout"].includes(scenario)
        ? "workbench_verification_transport_failed"
        : scenario === "reader-cleanup-failed"
          ? "workbench_verification_reader_cleanup_unknown"
          : "workbench_verification_response_incomplete",
    );
    assert.equal(releases, ["refused", "timeout"].includes(scenario) ? 0 : 1);
    assert.equal(cancels, releases);
    assert.equal(fetches, 1);
    assert.equal(aborts, 1);
    assert.ok(clears > 0);
    assert.equal(
      JSON.stringify(diagnostic).includes("synthetic-secret"),
      false,
    );
  }
});

/**
 * 合成編集試験も明示された一回の用途以外を受け付けない。
 * @trace ERB-IT-021
 * @precondition 実AI・Dockerを起動しない不正引数だけを与える。
 * @stimulus 同意なし・追加引数・未知用途。
 * @observation 実CLIの終了値。
 * @oracle 64で外部Effect前に停止する。
 * @cleanup 子Processの終了を待つ。試験Rootは作成されない。
 * @responsibility 合成編集試験も明示された一回の用途以外を受け付けない。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Workspace実AI試験CLIは同意なしと未知引数を起動前に拒否する", () => {
  const entry = fileURLToPath(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
  );
  for (const args of [
    [],
    ["--unknown"],
    ["--external-send-confirmed", "--retry"],
  ]) {
    assert.throws(
      () =>
        execFileSync(process.execPath, [entry, ...args], {
          stdio: "pipe",
          windowsHide: true,
          timeout: 15_000,
        }),
      (error: unknown) =>
        error !== null &&
        typeof error === "object" &&
        "status" in error &&
        error.status === 64,
    );
  }
});

/**
 * 試験器のRoot検査と清掃失敗を実main本文で反証する。
 * @trace ERB-IT-021
 * @precondition Filesystem・Providerは有限代役であり実Effectなし。
 * @stimulus 親のlink、自己生成物削除EPERM、正常終了。
 * @observation 作成件数、元Task結果、保存した清掃失敗、終了値。
 * @oracle linkは書込み0、削除失敗は元結果を保持してexit2。
 * @cleanup N/A: 実資源を作らない。
 * @responsibility 試験器のRoot検査と清掃失敗を実main本文で反証する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Workspace試験mainは作成前のRoot検査と元結果を失わない清掃を行う", async () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const body = source.slice(
    source.indexOf("async function main()"),
    source.lastIndexOf("export const verificationResult"),
  );
  for (const scenario of [
    "success",
    "direct-diagnostic",
    "cleanup-fails",
    "task-failed-clean",
    "linked-parent",
    "source-changed",
    "source-unknown",
    "storage-blocked",
    "unexpected-mode",
    "duplicate-mode",
    "fresh-realpath-mismatch",
    "fresh-root-link",
    "fresh-parent-create-fails",
  ]) {
    let writes = 0;
    let freshRoots = 0;
    let verifyCalls = 0;
    let deletions = 0;
    let consoleReport = "";
    let sourceReads = 0;
    const saved: string[] = [];
    const processState = {
      argv: [
        "node",
        "probe",
        scenario === "direct-diagnostic"
          ? "--external-send-confirmed-direct-diagnostic"
          : "--preflight",
      ],
      cwd: () => path.resolve("fixture"),
      exitCode: 0,
      stderr: { write: () => undefined },
    };
    const execution = runInNewContext(
      stripTypeScriptTypes(`${body}\nmain();`),
      {
        assert,
        path,
        observeServerDevelopmentSource: () => {
          sourceReads++;
          if (sourceReads > 1 && scenario === "source-unknown")
            throw new Error("synthetic_observation_unknown");
          return {
            scope: "crdd-server/development-source-snapshot/v1",
            sourceSha256:
              sourceReads > 1 && scenario === "source-changed"
                ? "different"
                : "same",
            sourceIdentitySha256: "identity",
          };
        },
        process: processState,
        getRepository: () => ({ status: "completed", capability: {} }),
        resolveVerifiedRepositoryRoot: () => processState.cwd(),
        resolveRepositoryRuntimeDataPaths: () => ({
          tests: path.join(processState.cwd(), ".crdd", "tests"),
        }),
        observeRepositoryRuntimeDataArea: () => ({
          status: scenario === "linked-parent" ? "blocked" : "ready",
        }),
        observeVerificationDockerInventory: () => ({
          containers: [],
          networks: [],
        }),
        assessVerificationDockerInventory: () => ({ status: "verified" }),
        assessFixtureRemoval: () => ({
          eligible: scenario !== "storage-blocked",
          reason: "synthetic",
        }),
        verify: async (_parent: string, mode: string) => {
          verifyCalls++;
          return {
            mode:
              scenario === "unexpected-mode"
                ? "../escape"
                : scenario === "duplicate-mode"
                  ? "direct"
                  : mode,
            limitedProbePassed: scenario !== "task-failed-clean",
            runtimeClean: true,
            workspaceClean: true,
            closeConfirmed: true,
            task: { primaryFailure: null },
          };
        },
        fs: {
          mkdtempSync: (prefix: string) => {
            assert.equal(
              prefix,
              path.join(processState.cwd(), ".crdd", "tests", "workspace-ai-"),
            );
            freshRoots++;
            writes++;
            return `${prefix}fresh-${freshRoots}`;
          },
          lstatSync: () => ({
            isDirectory: () => true,
            isSymbolicLink: () =>
              ["linked-parent", "fresh-root-link"].includes(scenario),
          }),
          realpathSync: {
            native: (value: string) =>
              scenario === "fresh-realpath-mismatch"
                ? `${value}-different`
                : value,
          },
          existsSync: () => false,
          mkdirSync: () => {
            if (scenario === "fresh-parent-create-fails")
              throw new Error("synthetic_mkdir_failure");
            writes++;
          },
          rmSync: (value: string) => {
            deletions++;
            if (scenario === "cleanup-fails" && value.endsWith("direct"))
              throw new Error("EPERM");
          },
          writeFileSync: (_file: string, value: string) => {
            writes++;
            saved.push(value);
          },
        },
        console: {
          log: (value: string) => {
            consoleReport = value;
          },
        },
      },
    );
    if (scenario === "linked-parent") {
      await assert.rejects(execution, /verification_parent_invalid/u);
      assert.equal(writes, 0);
      assert.equal(freshRoots, 0);
    } else if (scenario.startsWith("fresh-")) {
      await execution;
      const report = JSON.parse(consoleReport);
      assert.equal(freshRoots, 1);
      assert.equal(verifyCalls, 0);
      assert.equal(deletions, 0);
      assert.equal(saved.length, 0);
      assert.equal(
        report.trialRoot,
        path.join(processState.cwd(), ".crdd", "tests", "workspace-ai-fresh-1"),
      );
      assert.equal(report.fixtureRootsRemoved, false);
      assert.equal(report.preflightFailure, "verification_root_unconfirmed");
      assert.equal(processState.exitCode, 2);
    } else {
      await execution;
      const report = JSON.parse(saved.at(-1) ?? "null");
      assert.equal(freshRoots, 1);
      assert.equal(
        report.trialRoot,
        path.join(processState.cwd(), ".crdd", "tests", "workspace-ai-fresh-1"),
      );
      assert.equal(
        report.results.length,
        scenario === "task-failed-clean" || scenario === "direct-diagnostic"
          ? 1
          : 2,
      );
      assert.equal(report.results[0].task.primaryFailure, null);
      assert.equal(
        report.fixtureRootsRemoved,
        ![
          "cleanup-fails",
          "storage-blocked",
          "task-failed-clean",
          "unexpected-mode",
          "duplicate-mode",
        ].includes(scenario),
      );
      assert.equal(sourceReads, 2);
      assert.equal(report.sourceUnchanged, !scenario.startsWith("source-"));
      assert.equal(
        processState.exitCode,
        scenario === "success" || scenario === "direct-diagnostic" ? 0 : 2,
      );
      if (scenario === "direct-diagnostic") {
        assert.equal(verifyCalls, 1);
        assert.equal(report.results[0].mode, "direct");
        assert.equal(report.instrumentedDiagnostic, true);
        assert.equal(report.fullE2eVerified, false);
      }
      if (scenario === "cleanup-fails")
        assert.deepEqual(report.fixtureCleanupFailures, [
          "direct_fixture_removal_failed",
        ]);
    }
  }
});

/**
 * 合成Root清掃は実行終了だけでなく、保存義務と元fixtureの一致で判断する。
 * @trace ERB-IT-021
 * @precondition 保存・Git・Filesystemは有限代役であり、実AIとDockerは起動しない。
 * @stimulus 保守・Owner・読取り・解放失敗、義務残存、baseline差、Gitとlink差を与える。
 * @observation eligibilityとOwnerの解放回数。
 * @oracle 不明と差異は清掃不可、Directの意図したdirtyは許容する。
 * @cleanup VMだけで完結し、実FileとProcessを作らない。
 * @boundary 正式試験Toolの削除直前Gate。
 */
test("Workspace清掃Gateは保存義務・baseline・Git実体を照合する", () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-workspace-ai.ts", import.meta.url),
    "utf8",
  );
  const body = source.slice(
    source.indexOf("function assessFixtureRemoval("),
    source.indexOf("async function main()"),
  );
  const emptyKeys = [
    "operations",
    "unresolvedRecoveries",
    "pendingDeliveries",
    "historyPending",
    "leaseIntents",
    "workspaces",
    "results",
    "resultReceipts",
    "decisions",
    "blockers",
    "leaseEvidence",
  ];
  for (const scenario of [
    "direct",
    "isolated",
    "transfer",
    "history-config-missing",
    "history-config-changed",
    "history-root-unavailable",
    "owner",
    "read",
    "release",
    "ai-physical-version-mismatch",
    ...emptyKeys,
    "queue-duplicate",
    "generation",
    "task-reference",
    "worktree",
    "ref",
    "canonical",
    "reparse",
    "nested-reparse",
    "unknown-mode",
    "isolated-history-extra",
    "isolated-result-extra",
    "isolated-result-missing",
    "isolated-workspace-mismatch",
    "isolated-lease-evidence-unexpected",
    "isolated-lease-parent-unknown",
    "isolated-lease-parent-not-empty",
    "isolated-transfer-expired",
    "isolated-post-result-loss",
    "isolated-git-parents",
    "ai-direct",
    "isolated-ai",
    "ai-phase",
    "ai-status",
    "ai-cleanup",
    "ai-recovery",
    "ai-request-mismatch",
    "ai-history-missing",
    "ai-lease-missing",
    "ai-lease-duplicate",
    "ai-lease-pair-mismatch",
    "ai-extra-queue",
    "ai-maintain-zero",
    "ai-maintain-blocked",
    "ai-maintain-two",
    "ai-post-task-retained",
    "isolated-ai-post-result-loss",
  ]) {
    const snapshot: Record<string, unknown> = Object.fromEntries(
      emptyKeys
        .filter((k) => !["pendingDeliveries", "resultReceipts"].includes(k))
        .map((k) => [k, []]),
    );
    const queueEntries = ["queue-a", "queue-b"].map((queueId) => ({
      queueId,
      generation: 1,
      state: "queued",
      ownerGeneration: null,
      workspaceId: null,
      resultReference: null,
      resumeCondition: null,
    }));
    const projects = [
      {
        projectId: "project.workspace-verification",
        tasks: [
          {
            definition: { id: "task-a" },
            state: "ready",
            startPhase: "none",
            retryCount: 0,
            attemptId: null,
            authorityBindingId: null,
            candidateId: null,
            operationId: null,
            supersededBy: null,
            recoveryObligations: [],
          },
        ],
      },
    ];
    Object.assign(snapshot, { queueEntries, projects });
    snapshot.managedExecutions = projects.map((project) => ({
      projectId: project.projectId,
      tasks: project.tasks.map((task) =>
        Object.assign(task, { taskId: task.definition.id }),
      ),
    }));
    const firstQueue = queueEntries[0];
    const firstTask = projects[0]?.tasks[0];
    assert.ok(firstQueue && firstTask);
    const isIsolated =
      scenario === "isolated" || scenario.startsWith("isolated-");
    snapshot.repositoryBindingId = "binding";
    if (isIsolated) {
      Object.assign(firstQueue, { generation: 12, state: "cancelled" });
      snapshot.historyPending = [
        {
          id: "workspace-ws",
          outcome: "cancelled",
          cleanup: "confirmed",
          primaryFailure: null,
        },
      ];
      const candidate = {
        kind: "adoption",
        repositoryBindingId: "binding",
        projectId: "project.workspace-verification",
        milestoneId: "milestone-a",
        queueId: "queue-a",
        identity: "workspace-candidate-op",
        value: {
          recordKind: "workspace-candidate",
          request: { workspaceId: "ws", operationId: "op", baseCommit: "base" },
          target: { expectedTargetHead: "base", targetBranch: "main" },
          candidateCommit: "candidate",
          mergeCommit: "merge",
          disposition: "adopted",
          primaryFailure: null,
        },
      };
      const closed = {
        ...candidate,
        identity: "workspace-candidate-close-op",
        value: {
          recordKind: "workspace-candidate-close",
          workspaceId: "ws",
          operationId: "op",
          candidateCommit: "candidate",
          disposition: "adopted",
          refAbsent: true,
          cleanupFailure: null,
        },
      };
      const records = [candidate, closed];
      snapshot.results = records;
      if (scenario === "isolated-lease-evidence-unexpected")
        snapshot.leaseEvidence = ["acquired", "released"].map(
          (disposition) => ({
            repositoryBindingId: "binding",
            projectId: "project.workspace-verification",
            content: {
              kind: "project-operation",
              queueId: "queue-a",
              ownerGeneration: "owner-workspace",
              ownerProcessId: 7,
              disposition,
            },
          }),
        );
      if (scenario === "isolated-history-extra")
        Object.assign(snapshot, {
          historyPending: [...(snapshot.historyPending as unknown[]), {}],
        });
      if (scenario === "isolated-result-extra") records.push(candidate);
      if (scenario === "isolated-result-missing") records.pop();
    }
    const isAi = scenario.startsWith("ai-") || scenario.includes("isolated-ai");
    if (isAi) {
      const singleTask = {
        principalId: "local.email.test@example.invalid",
        mode: "workspace_edit",
        phase: scenario === "ai-phase" ? "running" : "settled",
        status: scenario === "ai-status" ? "blocked" : "completed",
        reason: null,
        cleanupConfirmed: scenario !== "ai-cleanup",
        recoveryIds: scenario === "ai-recovery" ? ["recovery"] : [],
      };
      snapshot.queueEntries = [
        ...queueEntries,
        {
          queueId: "request-abc",
          historySettled: false,
          projectId: "project.workspace-verification",
          milestoneId: null,
          generation: 7,
          state: "completed",
          ownerGeneration: null,
          workspaceId: null,
          resultReference: null,
          resumeCondition: null,
          singleTask,
        },
        ...(scenario === "ai-extra-queue"
          ? [{ queueId: "request-other" }]
          : []),
      ];
      snapshot.historyPending = [
        ...(snapshot.historyPending as unknown[]),
        ...(scenario === "ai-history-missing"
          ? []
          : [
              {
                id: "request-abc",
                outcome: "completed",
                cleanup: "confirmed",
                primaryFailure: null,
              },
            ]),
      ];
      const taskLeases = ["acquired", "released"].map((disposition) => ({
        repositoryBindingId: "binding",
        projectId: "project.workspace-verification",
        content: {
          kind: "project-operation",
          queueId: "request-abc",
          ownerGeneration: "task-owner",
          ownerProcessId: 7,
          disposition,
        },
      }));
      if (scenario === "ai-lease-missing") taskLeases.pop();
      if (scenario === "ai-lease-duplicate") {
        const first = taskLeases[0];
        assert.ok(first);
        taskLeases.push(first);
      }
      if (scenario === "ai-lease-pair-mismatch") {
        const end = taskLeases[1];
        assert.ok(end);
        end.content.ownerGeneration = "other";
      }
      snapshot.leaseEvidence = [
        ...(snapshot.leaseEvidence as unknown[]),
        ...taskLeases,
      ];
    }
    if (emptyKeys.includes(scenario)) snapshot[scenario] = [{}];
    if (scenario === "queue-duplicate") queueEntries.splice(1, 1, firstQueue);
    if (scenario === "generation") Object.assign(firstQueue, { generation: 2 });
    if (scenario === "task-reference")
      Object.assign(firstTask, { operationId: "unexpected" });
    let releases = 0;
    let transferCalls = 0;
    let maintenanceCalls = 0;
    const parentPath = path.resolve("fixture");
    const result = runInNewContext(
      stripTypeScriptTypes(
        `const snapshot=JSON.parse(snapshotJson); const readState=()=>{if(scenario!=='owner')onSnapshotRead();return {status: ['read','owner'].includes(scenario)?'blocked':'completed',lockReleased:scenario!=='release',value:{payloadSha256:JSON.stringify(snapshot)}};}; const readStoredExecutionFixture=(_root,payload)=>{if(scenario==="ai-physical-version-mismatch")throw Error("fixture_version_changed");return JSON.parse(payload);}; let configurationReads=0; const Date={now:()=>123456}; const getRepositoryFromWorkingDirectory=()=>scenario==="history-root-unavailable"?{status:"blocked"}:{status:"completed",capability:{}}; const readCoordinatorConfig=()=>{configurationReads++;return scenario==="history-config-missing"?{status:"blocked"}:{status:"ready",config:{historyRetentionDays:scenario==="history-config-changed"&&configurationReads>1?31:30}};}; const retireStateRecords=(input,binding,now)=>{assert.equal(input.historyRetentionDays,30);assert.equal(input.revalidate(30),true);assert.equal(input.revalidate(31),false);assert.equal(binding,"binding");assert.equal(now,123456);onMaintain();if(scenario==='ai-maintain-blocked')return{status:'blocked',reason:'synthetic_save_failure'};if(scenario!=='ai-post-task-retained'){snapshot.queueEntries=snapshot.queueEntries.map(q=>q.queueId==='request-abc'?{...q,historySettled:true}:q);snapshot.historyPending=snapshot.historyPending.filter(q=>q.id!=='request-abc');snapshot.leaseEvidence=snapshot.leaseEvidence.filter(q=>q.content.queueId!=='request-abc');}if(scenario==='isolated-ai-post-result-loss')snapshot.results=[];return{status:'completed',reason:'coordinator_terminal_records_retired',value:scenario==='ai-maintain-zero'?0:scenario==='ai-maintain-two'?2:1};}; const transferHistory=(input,binding,now)=>{assert.equal(input.historyRetentionDays,30);assert.equal(input.revalidate(30),true);assert.equal(input.revalidate(31),false);assert.equal(binding,"binding");assert.equal(now,123456);onTransfer();snapshot.historyPending=[];if(scenario==='isolated-post-result-loss')snapshot.results=[];return {status:scenario==='transfer'?'blocked':'completed',reason:'coordinator_history_transferred',value:{recorded:isIsolated?1:0,expired:scenario==='isolated-transfer-expired'?1:0}};}; ${body}\nconst mode=scenario==='unknown-mode'?'../escape':isIsolated?'isolated':'direct'; assessFixtureRemoval(parentPath,mode,{mode,preflightOnly:!isAi,requestId:scenario==='ai-request-mismatch'?'request-bad':'request-abc',task:{requestId:'request-abc',status:'completed',reason:null,executionStatus:'completed',cleanupConfirmed:true,primaryFailure:null,recoveryIds:[],secondaryFailures:[]},base:'base',mergeCommit:'merge',candidateCommit:'candidate',workspaceId:scenario==='isolated-workspace-mismatch'?'other':isIsolated?'ws':null});`,
      ),
      {
        assert,
        path,
        parentPath,
        scenario,
        isIsolated,
        isAi,
        onMaintain: () => {
          maintenanceCalls++;
        },
        snapshotJson: JSON.stringify(snapshot),
        projectId: "project.workspace-verification",
        onTransfer: () => {
          transferCalls++;
        },
        deriveCoordinatorRepositoryBindingId: () => "binding",
        onSnapshotRead: () => {
          releases++;
        },
        getRepository: () => ({ status: "completed", capability: {} }),
        prepareFixtureRecovery: (input: unknown) => input,
        resolveRepositoryRuntimeDataPaths: () => ({
          locks: path.join(
            parentPath,
            isIsolated ? "isolated" : "direct",
            ".crdd",
            "lock",
          ),
        }),
        git: (_root: string, args: string[]) =>
          args[0] === "rev-list"
            ? scenario === "isolated-git-parents"
              ? "wrong"
              : "merge base candidate"
            : args[0] === "worktree"
              ? scenario === "worktree"
                ? "worktree root\nworktree other"
                : "worktree root"
              : args[0] === "for-each-ref"
                ? scenario === "ref"
                  ? "unexpected"
                  : ""
                : args[0] === "rev-parse"
                  ? args[1]?.endsWith("^{tree}")
                    ? "tree"
                    : isIsolated
                      ? "merge"
                      : "base"
                  : args[0] === "diff"
                    ? "staged.txt"
                    : "",
        fs: {
          realpathSync: {
            native: (p: string) => (scenario === "canonical" ? "other" : p),
          },
          lstatSync: (p: string) => {
            if (
              scenario === "isolated-lease-parent-unknown" &&
              p.endsWith("lock")
            )
              throw Object.assign(new Error("unobservable"), {
                code: "EACCES",
              });
            return {
              isSymbolicLink: () =>
                scenario === "reparse" ||
                (scenario === "nested-reparse" && p.endsWith("child")),
              isDirectory: () =>
                p.endsWith("lock") ||
                (scenario === "nested-reparse" && !p.endsWith("child")),
            };
          },
          readdirSync: (p: string) =>
            p.endsWith("lock")
              ? scenario === "isolated-lease-parent-not-empty"
                ? ["unexpected"]
                : []
              : ["child"],
          readFileSync: (p: string) =>
            p.endsWith("source.txt")
              ? "DIRECT_OK\n"
              : p.endsWith("dirty.txt")
                ? "EXISTING_DIRTY\n"
                : p.endsWith("staged.txt")
                  ? "EXISTING_STAGE\n"
                  : "EXISTING_UNTRACKED\n",
        },
      },
    );
    assert.equal(
      result.eligible,
      ["direct", "isolated", "ai-direct", "isolated-ai"].includes(scenario),
      scenario,
    );
    assert.equal(
      releases,
      scenario === "ai-request-mismatch"
        ? 0
        : [
              "owner",
              "canonical",
              "reparse",
              "nested-reparse",
              "unknown-mode",
            ].includes(scenario)
          ? 0
          : ["ai-direct", "isolated-ai"].includes(scenario)
            ? 3
            : [
                  "ai-post-task-retained",
                  "isolated-ai-post-result-loss",
                  "direct",
                  "isolated",
                  "isolated-post-result-loss",
                ].includes(scenario)
              ? 2
              : 1,
      scenario,
    );
    if (scenario === "ai-physical-version-mismatch") {
      assert.equal(result.reason, "fixture_cleanup_unconfirmed");
      assert.equal(maintenanceCalls, 0);
    }
    if (
      ["canonical", "reparse", "nested-reparse", "unknown-mode"].includes(
        scenario,
      )
    )
      assert.equal(transferCalls, 0, scenario);
    if (
      ![
        "direct",
        "isolated",
        "transfer",
        "isolated-transfer-expired",
        "isolated-post-result-loss",
        "ai-direct",
        "isolated-ai",
      ].includes(scenario)
    )
      assert.equal(transferCalls, 0, scenario);
  }
});

/**
 * 実inventory Readerは欠測を拒否しIPAMとOptions差を比較へ搬送する。
 * @trace ERB-IT-021
 * @precondition Docker CLI出力だけを有限代役に置き換える。
 * @stimulus 正常inspect、IPAM／Options差、欠測・不正JSON・取得失敗を与える。
 * @observation 実Readerの戻り値とConfiguration Hash。
 * @oracle 不完全観測を空配列へ畳まず、意味上の構成差をHashへ反映する。
 * @cleanup N/A: Docker CLIを実行しない。
 * @responsibility 不完全観測を空配列へ畳まず、意味上の構成差をHashへ反映する。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("実inventory Readerは欠測を拒否しIPAMとOptions差を比較へ搬送する", () => {
  const source = fs.readFileSync(
    new URL("../support/ai-verification-http.ts", import.meta.url),
    "utf8",
  );
  const body = source
    .slice(
      source.indexOf("const digest ="),
      source.indexOf("/**\n * 標準Network"),
    )
    .replaceAll("export function", "function");
  assert.ok(body.includes("function validInventory"));
  /**
   * 構成Hashを比較する独立した合成Docker観測を作る。
   * @responsibility 各反例の前に正常な値を新規生成する。
   * @trace ERB-IT-021
   * @precondition 固定ID関数を使用する。
   * @stimulus 正常Containerと標準Networkを構築する。
   * @observation 独立した合成Object。
   * @oracle 反例間で変異を共有しない。
   * @cleanup N/A: Process内値のみ。
   * @boundary 合成観測から実Reader。
   */
  const raw = () => ({
    containers: [
      {
        Id: id(10),
        Name: "/existing",
        Image: id(20),
        State: { Status: "exited" },
        Config: { User: "1000", WorkingDir: "/work", Cmd: [], Entrypoint: [] },
        HostConfig: {},
        Mounts: [],
      },
    ],
    networks: base.networks.map((n) => ({
      Id: n.id,
      Name: n.name,
      Driver: n.driver,
      Scope: n.scope,
      Internal: false,
      EnableIPv4: true,
      EnableIPv6: false,
      Options: n.defaultBridge
        ? { "com.docker.network.bridge.default_bridge": "true" }
        : {},
      IPAM: { Driver: "default", Config: [], Options: null },
      Labels: null,
      Containers: {},
      Attachable: false,
      Ingress: false,
      ConfigOnly: false,
      ConfigFrom: {},
    })),
  });
  /**
   * 有限CLI出力を実inventory Reader本文へ渡す。
   * @responsibility 取得失敗と構成欠測を観測結果へ搬送する。
   * @trace ERB-IT-021
   * @precondition 合成inventoryと閉じた故障値を指定する。
   * @stimulus VMのCLI代役から一覧とinspect結果を返す。
   * @observation Reader結果又は不明。
   * @oracle 後続assertで差をHashへ反映し欠測を拒否する。
   * @cleanup N/A: VM内で完結し実CLIは発行しない。
   * @boundary 取得代役と本番相当Reader本文。
   */
  const run = (data: ReturnType<typeof raw>, fault = "") =>
    runInNewContext(
      stripTypeScriptTypes(`${body}\nobserveVerificationDockerInventory();`),
      {
        createHash,
        execFileSync: (
          _command: string,
          args: string[],
          options: { maxBuffer: number; timeout: number },
        ) => {
          assert.equal(options.maxBuffer, 1024 * 1024);
          assert.equal(options.timeout, 20_000);
          if (fault === "failure")
            throw new Error("synthetic_capacity_or_transport_failure");
          if (args[0] === "ps")
            return data.containers.map((item) => item.Id).join("\n");
          if (args[0] === "network" && args[1] === "ls")
            return data.networks.map((n) => n.Id).join("\n");
          if (fault === "json") return "{";
          return JSON.stringify(
            args[0] === "container" ? data.containers : data.networks,
          );
        },
      },
    );
  const baseline = run(raw());
  assert.ok(baseline);
  const many = raw();
  const container = many.containers[0];
  const network = many.networks[3];
  assert.ok(container && network);
  many.containers = Array.from({ length: 257 }, (_, index) => ({
    ...container,
    Id: id(1000 + index),
    Name: `/container-${index}`,
  }));
  many.networks = [
    ...many.networks.slice(0, 3),
    ...Array.from({ length: 257 }, (_, index) => ({
      ...network,
      Id: id(2000 + index),
      Name: `network-${index}`,
    })),
  ];
  const all = run(many);
  assert.equal(all?.containers.length, 257);
  assert.equal(all?.networks.length, 260);
  assert.equal(
    assessVerificationDockerInventory(all, all, true).status,
    "verified",
  );
  const changed = raw();
  const bridge = changed.networks[0];
  assert.ok(bridge);
  bridge.IPAM.Driver = "changed";
  assert.notEqual(
    run(changed)?.networks[0]?.configurationHash,
    baseline.networks[0]?.configurationHash,
  );
  bridge.IPAM.Driver = "default";
  Object.assign(bridge.Options, { mtu: "1400" });
  assert.notEqual(
    run(changed)?.networks[0]?.configurationHash,
    baseline.networks[0]?.configurationHash,
  );
  assert.equal(run(raw(), "failure"), null);
  assert.equal(run(raw(), "json"), null);
  for (const [section, fields] of [
    ["container", ["Config", "State", "HostConfig", "Mounts"]],
    ["config", ["User", "WorkingDir", "Cmd", "Entrypoint"]],
    [
      "network",
      [
        "Internal",
        "EnableIPv4",
        "EnableIPv6",
        "IPAM",
        "Containers",
        "Options",
        "Labels",
        "Attachable",
        "Ingress",
        "ConfigOnly",
        "ConfigFrom",
      ],
    ],
    ["ipam", ["Driver", "Config", "Options"]],
  ] as const) {
    for (const field of fields) {
      for (const invalid of [undefined, 42]) {
        const fixture = raw();
        const target =
          section === "container"
            ? fixture.containers[0]
            : section === "config"
              ? fixture.containers[0]?.Config
              : section === "ipam"
                ? fixture.networks[0]?.IPAM
                : fixture.networks[0];
        assert.ok(target);
        if (invalid === undefined) Reflect.deleteProperty(target, field);
        else Reflect.set(target, field, invalid);
        assert.equal(run(fixture), null, `${section}.${field}:${invalid}`);
      }
    }
  }
  for (const field of [
    "IPAM",
    "Containers",
    "Options",
    "Labels",
    "ConfigFrom",
  ]) {
    const fixture = raw();
    assert.ok(fixture.networks[0]);
    Reflect.set(fixture.networks[0], field, []);
    assert.equal(run(fixture), null, field);
  }
  const nullable = raw();
  assert.ok(nullable.containers[0]);
  assert.ok(nullable.networks[0]);
  Object.assign(nullable.containers[0].Config, {
    Cmd: null,
    Entrypoint: null,
  });
  Object.assign(nullable.networks[0].IPAM, { Config: null, Options: null });
  assert.ok(run(nullable));
  Reflect.deleteProperty(bridge, "IPAM");
  assert.equal(run(changed), null);
});

/**
 * 比較反例用の非秘密Docker IDを作る。
 * @responsibility 固定整数から64桁の合成IDを構築する。
 * @trace ERB-IT-021
 * @precondition 試験内の非負整数を使う。
 * @stimulus 16進表現を固定長へ埋める。
 * @observation ID文字列。
 * @oracle 正常IDと構成差を実Dockerなしで区別する。
 * @cleanup N/A: 値変換だけ。
 * @boundary 合成Docker inventory入力。
 */
const id = (n: number) => n.toString(16).padStart(64, "0");
type MutableInventory = {
  containers: [Record<string, unknown>, ...Record<string, unknown>[]];
  networks: [
    Record<string, unknown>,
    Record<string, unknown>,
    Record<string, unknown>,
    Record<string, unknown>,
  ];
};
const base: VerificationDockerInventory = {
  containers: [
    {
      id: id(10),
      name: "/existing",
      image: id(20),
      state: "exited",
      configurationHash: id(30),
    },
  ],
  networks: [
    {
      id: id(1),
      name: "bridge",
      driver: "bridge",
      scope: "local",
      defaultBridge: true,
      configurationHash: id(31),
    },
    {
      id: id(2),
      name: "host",
      driver: "host",
      scope: "local",
      defaultBridge: false,
      configurationHash: id(32),
    },
    {
      id: id(3),
      name: "none",
      driver: "null",
      scope: "local",
      defaultBridge: false,
      configurationHash: id(33),
    },
    {
      id: id(4),
      name: "user",
      driver: "bridge",
      scope: "local",
      defaultBridge: false,
      configurationHash: id(34),
    },
  ],
};

/**
 * Docker比較は標準ID差を区別し不明・構成差・利用者資源差を拒否する。
 * @trace ERB-IT-021
 * @precondition 合成の既存Containerと標準／利用者Networkを用意する。
 * @stimulus ID世代差・属性差・欠測・重複・未回収を与える。
 * @observation 比較status、理由、専用診断と追加／消失ID。
 * @oracle 標準ID差だけを構成不変と分け、他の不明・変更を成功にしない。
 * @cleanup N/A: 値だけの比較。
 * @responsibility 標準ID差だけを構成不変と分け、他の不明・変更を成功にしない。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("Docker比較は標準ID差を区別し不明・構成差・利用者資源差を拒否する", () => {
  assert.equal(
    assessVerificationDockerInventory(base, base, true).status,
    "verified",
  );
  const changed = structuredClone(base);
  const bridge = changed.networks[0];
  assert.ok(bridge);
  (bridge as { id: string }).id = id(101);
  const allowed = assessVerificationDockerInventory(base, changed, true);
  assert.equal(allowed.status, "verified");
  assert.equal(allowed.standardNetworkIdentityChanged, true);
  assert.equal(allowed.reason, "standard_network_identity_changed");
  assert.deepEqual(allowed.addedNetworks, [id(101)]);
  assert.deepEqual(allowed.removedNetworks, [id(1)]);
  assert.equal(
    assessVerificationDockerInventory(base, changed, false).status,
    "blocked",
  );
  for (const change of [
    (v: MutableInventory) => {
      v.networks[0].configurationHash = id(99);
    },
    (v: MutableInventory) => {
      v.networks[3].id = id(99);
    },
    (v: MutableInventory) => {
      v.containers[0].state = "running";
    },
    (v: MutableInventory) => {
      v.containers.push({
        ...v.containers[0],
        id: id(99),
        name: "/unexpected",
      });
    },
    (v: MutableInventory) => {
      v.networks.push({ ...v.networks[3], id: id(99), name: "unexpected" });
    },
  ]) {
    const value = structuredClone(base);
    change(value as unknown as MutableInventory);
    assert.equal(
      assessVerificationDockerInventory(base, value, true).status,
      "blocked",
    );
  }
  for (const change of [
    (v: MutableInventory) => {
      v.networks[0].defaultBridge = false;
    },
    (v: MutableInventory) => {
      v.networks[1].driver = "bridge";
    },
    (v: MutableInventory) => {
      v.networks[2].scope = "swarm";
    },
    (v: MutableInventory) => {
      v.networks.push({ ...v.networks[0] });
    },
    (v: MutableInventory) => {
      v.networks.splice(0, 1);
    },
    (v: MutableInventory) => {
      v.containers[0].configurationHash = null;
    },
  ]) {
    const value = structuredClone(base);
    change(value as unknown as MutableInventory);
    assert.equal(
      assessVerificationDockerInventory(base, value, true).status,
      "unknown",
    );
  }
  for (const value of [
    null,
    {},
    { containers: [], networks: [] },
    { containers: null, networks: base.networks },
  ]) {
    assert.equal(
      assessVerificationDockerInventory(value, base, true).status,
      "unknown",
    );
    assert.equal(
      assessVerificationDockerInventory(base, value, true).status,
      "unknown",
    );
  }
});

/**
 * 実AI試験CLIは明示同意と固定Provider以外を起動前に拒否する。
 * @trace ERB-IT-021
 * @precondition 正式CLIを未同意又は不正引数で起動する。
 * @stimulus 同意なし、未知Provider、余剰引数。
 * @observation exit64と案内だけ。
 * @oracle Server／Docker／Provider要求へ進まない。
 * @cleanup 子Processの終了を待つ。
 * @responsibility Server／Docker／Provider要求へ進まない。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("実AI試験CLIは明示同意と固定Provider以外を起動前に拒否する", () => {
  const script = fileURLToPath(
    new URL("../system/manual/verify-readonly-ai.ts", import.meta.url),
  );
  for (const args of [
    [],
    ["--provider", "claude"],
    ["--provider", "unknown", "--external-send-confirmed"],
    ["--provider", "claude", "--external-send-confirmed", "extra"],
  ]) {
    let status: number | null = null;
    try {
      execFileSync(process.execPath, [script, ...args], {
        timeout: 15_000,
        stdio: "pipe",
      });
    } catch (error) {
      status = (error as { status: number }).status;
    }
    assert.equal(status, 64);
  }
});

/**
 * 読取り試験の実本文で観測失敗後の元Task処置を確認する。
 * @responsibility 一次通信診断、同一IDの取消結果、closeを独立して保持する。
 * @trace ERB-IT-021
 * @precondition HTTP・Task・Docker観測は有限代役であり実Effectを持たない。
 * @stimulus 受付前拒否、HTTP期限・切断、取消失敗・別ID・回復待ち、close失敗。
 * @observation 起動一回・取消最大一回、待機順序、元診断とexact回復参照。
 * @oracle 元失敗を上書きせず、unknownを成功にせず、結果本文を保存しない。
 * @cleanup VMのPromiseを完了する。実AI・Docker・保持領域は使わない。
 * @boundary 正式読取りTool本文と有限代役。
 */
test("読取り試験は元HTTP診断と同じTaskの取消結果を保持して閉じる", async () => {
  const source = fs.readFileSync(
    new URL("../system/manual/verify-readonly-ai.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf("  let primaryFailure:");
  const end = source.indexOf("\n}\nawait main().catch", start);
  assert.ok(start > 0 && end > start);
  const body = stripTypeScriptTypes(
    `(async () => { ${source.slice(start, end)} })()`,
  );
  for (const scenario of [
    "success",
    "before-accept",
    "accept-unknown",
    "http-timeout",
    "connection-reset",
    "cancel-unknown",
    "cancel-throws",
    "cancel-other-id",
    "cancel-secondary",
    "close-fails",
    "deadline-cancel",
    "deadline-cancel-throws",
    "client-close-only",
    "client-and-owner-close",
  ]) {
    let starts = 0;
    let observes = 0;
    let httpCancels = 0;
    let ownerCancels = 0;
    let clockReads = 0;
    const events: string[] = [];
    const output: string[] = [];
    const processState = { exitCode: 0 };
    const snapshot = {
      requestId: "request-synthetic",
      status: "blocked",
      reason: "synthetic_cancelled",
      executionStatus: "cancelled",
      primaryFailure: null,
      cleanupConfirmed: true,
      recoveryIds: [] as string[],
      secondaryFailures: [] as string[],
      facts: [{ text: "synthetic-untrusted-content" }],
      sharedAnalysis: [],
      additionalInferences: [],
      nextOptions: [],
    };
    const transport = new Error("workbench_verification_transport_failed", {
      cause: {
        failureClass: "headers_unobserved",
        timedOut: scenario === "http-timeout",
        transportCode: scenario === "http-timeout" ? "ETIMEDOUT" : "ECONNRESET",
        secret: "synthetic-secret",
      },
    });
    const timing = createReadonlyVerificationTiming();
    await runInNewContext(body, {
      timing,
      Error,
      assert,
      Buffer,
      projectVerificationTransportFailure,
      provider: "claude",
      randomUUID: () => "synthetic",
      choice: { provider: "claude", model: "opus", effort: "medium" },
      permitted: () => true,
      verified: { capability: {} },
      Date: { now: () => (clockReads++ === 0 ? 0 : 600_001) },
      readRepositoryNetworkHosts: () => ({
        status: "ready",
        policies: { claude: { policyHash: "a".repeat(64) } },
      }),
      createWorkbenchAiVerificationHttpClient: async () => ({
        start: async (request: { requestId: string }) => {
          assert.equal(request.requestId, snapshot.requestId);
          starts++;
          if (scenario === "before-accept") throw transport;
          if (scenario === "accept-unknown")
            throw Error("workbench_ai_http_start_outcome_unknown");
          if (scenario.startsWith("client-"))
            throw new Error("workbench_ai_http_start_outcome_unknown", {
              cause: {
                requestId: snapshot.requestId,
                clientCleanupConfirmed: true,
              },
            });
          return { status: "accepted", requestId: snapshot.requestId };
        },
        observe: async () => {
          observes++;
          if (scenario === "success")
            return {
              ...snapshot,
              status: "completed",
              executionStatus: "completed",
            };
          if (scenario.startsWith("deadline-"))
            return { ...snapshot, status: "running" };
          throw transport;
        },
        cancel: async (id: string) => {
          assert.equal(id, snapshot.requestId);
          httpCancels++;
          events.push("http-cancel");
          if (scenario === "deadline-cancel-throws") throw transport;
          return snapshot;
        },
        close: async () => {
          if (scenario.startsWith("client-")) {
            events.push("client-close");
            throw new Error(
              "workbench_verification_client_process_cleanup_unknown",
            );
          }
        },
      }),
      owner: {
        cancel: async (id: string) => {
          assert.equal(id, snapshot.requestId);
          ownerCancels++;
          events.push("owner-cancel");
          await Promise.resolve();
          events.push("cancel-result");
          if (scenario === "cancel-throws") throw Error("synthetic-secret");
          if (scenario === "cancel-other-id")
            return { ...snapshot, requestId: "other-request" };
          if (scenario === "cancel-unknown" || scenario.startsWith("client-"))
            return {
              ...snapshot,
              status: "unknown",
              cleanupConfirmed: false,
              recoveryIds: ["recovery-synthetic"],
            };
          if (scenario === "cancel-secondary")
            return { ...snapshot, secondaryFailures: ["synthetic_secondary"] };
          return snapshot;
        },
      },
      handle: {
        baseUrl: "http://127.0.0.1:1",
        close: async () => {
          events.push("close");
          assert.equal(timing.snapshot().subscriptionsClosed, true);
          if (scenario === "close-fails") {
            return new Promise<void>((_resolve, reject) =>
              queueMicrotask(() => {
                const before = timing.snapshot();
                channel("http.server.request.start").publish({
                  request: {
                    url: "/api/workbench/overview",
                    socket: { localPort: 1, localAddress: "127.0.0.1" },
                  },
                  response: {},
                });
                assert.deepEqual(timing.snapshot(), before);
                reject(Error("synthetic_close"));
              }),
            );
          }
          if (scenario === "client-and-owner-close")
            throw Error("synthetic_close");
        },
      },
      canonical: () => ({ commit: "fixed", context: "fixed" }),
      before: { commit: "fixed", context: "fixed" },
      inventory: { containers: [], networks: [] },
      observeVerificationDockerInventory: () => ({}),
      assessVerificationDockerInventory: (
        _before: unknown,
        _after: unknown,
        clean: boolean,
      ) => ({ status: clean ? "verified" : "blocked" }),
      console: { log: (v: string) => output.push(v) },
      process: processState,
      delay: async () => {
        throw Error("unexpected_wait");
      },
    });
    assert.equal(output.length, 1, scenario);
    const serialized = output[0];
    assert.ok(serialized, scenario);
    const report = JSON.parse(serialized);
    assertReadonlyTiming(report.httpTiming);
    assert.equal(starts, 1, scenario);
    assert.equal(
      observes,
      ["before-accept", "accept-unknown"].includes(scenario) ||
        scenario.startsWith("client-")
        ? 0
        : 1,
      scenario,
    );
    assert.equal(report.limitedProbePassed, scenario === "success", scenario);
    assert.equal(
      processState.exitCode,
      scenario === "success" ? 0 : 2,
      scenario,
    );
    assert.equal(
      ownerCancels,
      [
        "success",
        "before-accept",
        "accept-unknown",
        "deadline-cancel",
        "deadline-cancel-throws",
      ].includes(scenario)
        ? 0
        : 1,
      scenario,
    );
    assert.equal(
      httpCancels,
      scenario.startsWith("deadline-") ? 1 : 0,
      scenario,
    );
    assert.equal(events.at(-1), "close", scenario);
    assert.equal(
      report.acceptedRequestId,
      ["before-accept", "accept-unknown"].includes(scenario)
        ? null
        : snapshot.requestId,
      scenario,
    );
    assert.equal(serialized.includes("synthetic-secret"), false, scenario);
    assert.equal(
      serialized.includes("synthetic-untrusted-content"),
      false,
      scenario,
    );
    if (ownerCancels)
      assert.deepEqual(
        events,
        scenario.startsWith("client-")
          ? ["owner-cancel", "cancel-result", "client-close", "close"]
          : ["owner-cancel", "cancel-result", "close"],
        scenario,
      );
    if (scenario === "http-timeout" || scenario === "connection-reset") {
      assert.equal(
        report.primaryFailure,
        "workbench_verification_transport_failed",
      );
      assert.equal(
        report.transportFailure.timedOut,
        scenario === "http-timeout",
      );
      assert.equal(
        report.transportFailure.transportCode,
        scenario === "http-timeout" ? "ETIMEDOUT" : "ECONNRESET",
      );
      assert.equal(report.timedOut, false);
      assert.equal(report.failureStep, "observe");
      assert.equal(report.cancellationResultObserved, true);
    }
    if (scenario === "cancel-unknown")
      assert.deepEqual(report.result.recoveryIds, ["recovery-synthetic"]);
    if (scenario.startsWith("client-")) {
      assert.equal(
        report.primaryFailure,
        "workbench_ai_http_start_outcome_unknown",
      );
      assert.equal(report.acceptedRequestId, snapshot.requestId);
      assert.equal(report.result.requestId, snapshot.requestId);
      assert.deepEqual(report.result.recoveryIds, ["recovery-synthetic"]);
      assert.equal(
        report.clientCloseFailure,
        "workbench_verification_client_process_cleanup_unknown",
      );
      assert.equal(
        report.closeFailure,
        scenario === "client-and-owner-close" ? "synthetic_close" : null,
      );
      assert.equal(report.closeConfirmed, false);
    }
    if (scenario === "cancel-secondary")
      assert.deepEqual(report.result.secondaryFailures, [
        "synthetic_secondary",
      ]);
    if (
      ["cancel-throws", "cancel-other-id", "deadline-cancel-throws"].includes(
        scenario,
      )
    ) {
      assert.equal(report.cancellationResultObserved, false, scenario);
      assert.equal(
        report.cancellationFailure,
        "readonly_verification_cancel_unconfirmed",
        scenario,
      );
      assert.equal(
        report.primaryFailure,
        "workbench_verification_transport_failed",
        scenario,
      );
    }
    if (scenario === "close-fails") {
      assert.equal(
        report.primaryFailure,
        "workbench_verification_transport_failed",
      );
      assert.equal(report.closeFailure, "synthetic_close");
      assert.equal(report.result.requestId, snapshot.requestId);
    }
  }
});

/**
 * 正式試験mainは公開HTTPで一回だけ依頼し失敗と終了観測を分ける。
 * @trace ERB-IT-021
 * @precondition 正式main本文と公開HTTPを使い、Provider OwnerとCLI観測だけ有限代役へ置く。
 * @stimulus 成功、標準世代差、一次失敗＋close失敗、cleanup不明を与える。
 * @observation start一回、固定Input、最終評価と終了Code。
 * @oracle 外部AIなしで本文搬送を維持し、失敗をclose又は比較成功で消さない。
 * @cleanup 実loopback ServerとSocketをcloseする。
 * @boundary Source本文の結合であり、実AI又は実Docker再実行ではない。
 * @responsibility 外部AIなしで本文搬送を維持し、失敗をclose又は比較成功で消さない。
 */
test("正式試験mainは公開HTTPで一回だけ依頼し失敗と終了観測を分ける", async () => {
  const root = fileURLToPath(new URL("../../../../", import.meta.url));
  const surface = await readProjectViewData(root);
  const source = fs.readFileSync(
    new URL("../system/manual/verify-readonly-ai.ts", import.meta.url),
    "utf8",
  );
  const body = source.slice(
    source.indexOf("async function main()"),
    source.indexOf("\nawait main().catch"),
  );
  assert.ok(body.length > 100);
  for (const scenario of [
    "success",
    "generation",
    "primary-close",
    "cleanup",
    "after-paused",
    "after-restarting",
    "before-paused",
    "before-restarting",
  ] as const) {
    let starts = 0;
    let observation = 0;
    const output: string[] = [];
    const processState = {
      argv: [
        "node",
        "script",
        "--provider",
        "claude",
        "--external-send-confirmed",
      ],
      cwd: () => root,
      stderr: { write: () => true },
      exitCode: 0,
    };
    const snapshot = {
      resultAvailable: true,
      requestId: "synthetic-verification",
      mode: "read_only_advice" as const,
      executionSelection: executionSelection("advice", {
        provider: "claude",
        model: "claude-opus-5-5",
        effort: "medium",
      }),
      status: "completed" as const,
      executionStatus: "completed",
      reason: null,
      cleanupConfirmed: scenario !== "cleanup",
      recoveryIds: [],
      secondaryFailures: [],
      facts: [{ text: "synthetic", references: ["PROJECT_CONTEXT.md"] }],
      sharedAnalysis: [],
      additionalInferences: [],
      nextOptions: [],
      candidate: null,
    };
    const fakeOwner = {
      start: async (input: {
        requestId: string;
        contextReferences: string[];
        mode: string;
        choice: { provider: string; model: string; effort: string };
      }) => {
        starts++;
        snapshot.requestId = input.requestId;
        assert.deepEqual([...input.contextReferences], ["PROJECT_CONTEXT.md"]);
        assert.equal(input.mode, "read_only_advice");
        assert.equal("externalSendConfirmed" in input, false);
        assert.deepEqual(JSON.parse(JSON.stringify(input.choice)), {
          provider: "claude",
          model: "claude-opus-5-5",
          effort: "medium",
        });
        if (scenario === "primary-close") throw new Error("synthetic_primary");
        return {
          status: "accepted" as const,
          requestId: snapshot.requestId,
          reason: null,
        };
      },
      observe: async () => snapshot,
      cancel: async () => snapshot,
      close: async () => {},
    };
    const selection = { config: selectionConfig(), identity: "a".repeat(64) };
    const execution = runInNewContext(
      stripTypeScriptTypes(`${body}\nmain();`),
      {
        assert,
        createHash,
        Buffer,
        join,
        URLSearchParams,
        Error,
        getModelCatalog,
        process: processState,
        randomUUID: () => "synthetic-verification",
        console: { log: (v: string) => output.push(v) },
        execFileSync: () => {
          throw new Error("git_process_forbidden");
        },
        readRepositoryRevision: (
          repository: Parameters<typeof readRepositoryRevision>[0],
        ) => {
          const expected = readRepositoryRevision(repository);
          const previous = process.env.GIT_DIR;
          try {
            process.env.GIT_DIR = join(root, "nonexistent-synthetic-git-dir");
            const actual = readRepositoryRevision(repository);
            assert.deepEqual(actual, expected);
            return actual;
          } finally {
            if (previous === undefined) delete process.env.GIT_DIR;
            else process.env.GIT_DIR = previous;
          }
        },
        readFileSync: () => Buffer.from("synthetic context"),
        readGitUser: () => ({
          status: "completed",
          name: "Fixture",
          email: "test@example.invalid",
        }),
        createLocalPrincipalId,
        getRepository,
        readRepositoryNetworkHosts,
        readRepositoryAiSelection: () => ({
          status: "available",
          reason: null,
          snapshot: selection,
        }),
        readProjectViewData: async () => surface,
        openTaskSession: () => fakeOwner,
        startWorkbench: async (input: Parameters<typeof startWorkbench>[0]) => {
          const handle = await startWorkbench(input);
          return {
            ...handle,
            close: async () => {
              await handle.close();
              if (scenario === "primary-close")
                throw new Error("synthetic_close");
            },
          };
        },
        createWorkbenchAiVerificationHttpClient,
        createReadonlyVerificationTiming,
        projectVerificationTransportFailure,
        assessVerificationDockerInventory,
        observeVerificationDockerInventory: () => {
          const value = structuredClone(base);
          if (scenario === "before-paused")
            (value.containers[0] as { state: string }).state = "paused";
          if (scenario === "before-restarting")
            (value.containers[0] as { state: string }).state = "restarting";
          if (observation++ > 0) {
            if (scenario === "generation")
              (value.networks[0] as { id: string }).id = id(101);
            if (scenario === "after-paused")
              (value.containers[0] as { state: string }).state = "paused";
            if (scenario === "after-restarting")
              (value.containers[0] as { state: string }).state = "restarting";
          }
          return value;
        },
        delay: () => Promise.resolve(),
      },
    );
    if (scenario.startsWith("before-")) {
      await assert.rejects(execution, /docker_preflight_unconfirmed/u);
      assert.equal(starts, 0);
      continue;
    }
    await execution;
    assert.equal(starts, 1, JSON.stringify(output));
    const result = JSON.parse(output.at(-1) ?? "null");
    assertReadonlyTiming(result.httpTiming);
    assert.equal(result.fullE2eVerified, false);
    assert.equal(result.wholeRepositoryUnchangedClaimed, false);
    assert.equal(result.projectContextUnchanged, true);
    assert.equal(result.revisionUnchanged, true);
    assert.equal(
      result.limitedProbePassed,
      scenario === "success" || scenario === "generation",
    );
    assert.equal(
      processState.exitCode,
      scenario === "success" || scenario === "generation" ? 0 : 2,
    );
    if (scenario === "generation")
      assert.equal(result.resources.standardNetworkIdentityChanged, true);
    if (scenario === "primary-close") {
      assert.ok(result.primaryFailure);
      assert.equal(result.closeFailure, "synthetic_close");
    }
  }
});

/**
 * 正常な実Byteだけを受理する。
 * @responsibility UTF-8の長さとHashを本文なしで返すことを確認する。
 * @trace ERB-IT-021
 * @precondition 合成の日本語一行と末尾LF。
 * @stimulus 同じ実Byteを検査する。
 * @observation 長さ、Hash、返却fieldを確認する。
 * @oracle 固定Byteから導いた二値だけを返す。
 * @cleanup N/A: 値のみ。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("成果の実Byte・長さ・SHA-256を一致確認する", () => {
  const bytes = Buffer.from("合成成果\n");
  assert.deepEqual(
    verifyWorkspaceOutputBytes(
      bytes,
      "合成成果\n",
      ["source.txt"],
      "source.txt",
    ),
    {
      byteLength: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    },
  );
});

/**
 * 改行・文字コード・本文の差を正規化せず拒否する。
 * @responsibility Reviewer approvedだけでは実Byte一致にならないことを反証する。
 * @trace ERB-IT-021
 * @precondition 合成の固定一行。
 * @stimulus CRLF、改行不足・過剰、別本文、不正UTF-8、BOMを渡す。
 * @observation 固定拒否理由。
 * @oracle 全てByte不一致。
 * @cleanup N/A: 値のみ。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("改行とUTF-8の差を成功へ丸めない", () => {
  for (const bytes of [
    Buffer.from("OK\r\n"),
    Buffer.from("OK"),
    Buffer.from("OK\n\n"),
    Buffer.from("BASE\n"),
    Buffer.from([0xff, 0x0a]),
    Buffer.from("\ufeffOK\n"),
  ])
    assert.throws(
      () =>
        verifyWorkspaceOutputBytes(bytes, "OK\n", ["source.txt"], "source.txt"),
      /workspace_output_bytes_mismatch/u,
    );
});

/**
 * 未観測・余計な変更・別Pathを拒否する。
 * @responsibility 本文だけ一致する不完全な成果を成功にしない。
 * @trace ERB-IT-021
 * @precondition 正常本文。
 * @stimulus 未観測、空、追加Path、重複Pathを渡す。
 * @observation 固定拒否理由。
 * @oracle 全て変更範囲不一致。
 * @cleanup N/A: 値のみ。
 * @boundary 正式試験器と有限代役の局所境界。実AI・実Dockerなし。
 */
test("本文一致でも変更Pathが不明又は過剰なら拒否する", () => {
  for (const paths of [
    null,
    [],
    ["other.txt"],
    ["source.txt", "other.txt"],
    ["source.txt", "source.txt"],
  ])
    assert.throws(
      () =>
        verifyWorkspaceOutputBytes(
          Buffer.from("OK\n"),
          "OK\n",
          paths,
          "source.txt",
        ),
      /workspace_output_changed_paths_mismatch/u,
    );
});

/**
 * 実Task保存と公開HTTPを接続し耐久受付後も同じOwnerが継続する。
 * @responsibility 通常完了・明示取消・応答喪失を同IDで観測し自動再送しない。
 * @trace ERB-IT-021
 * @trace PRL-IT-013
 * @precondition 自己生成合成Repository、実Writer、loopback HTTPだけを使う。
 * @stimulus 通常受付、取消、accepted直後のClient接続破棄。
 * @observation 実HTTP結果、Task ID、abort、join、保存記録と終了後状態。
 * @oracle 受付は実行完了を待たず、切断では取消されず、明示取消だけが伝播する。
 * @cleanup Server・Task Ownerをjoinし、技術区画0とLease終端後に自己Rootだけ除去。
 * @boundary Workbench公開HTTP→本番Task Owner→実Writer。executeだけ合成、AI／Dockerなし。
 */
for (const transport of ["tool-child-process"] as const) {
  test(`実保存付きHTTPは受付と実行を分離し応答喪失でも同じTaskを継続する ${transport}`, async (t) => {
    const parent = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
    assert.equal(fs.realpathSync.native(parent), parent);
    const root = fs.mkdtempSync(path.join(parent, "http-acceptance-"));
    let handle: Awaited<ReturnType<typeof startWorkbench>> | null = null;
    let owner: ReturnType<typeof createCoordinatorTaskRequests> | null = null;
    let release: (() => void) | null = null;
    let observedStarted: () => void = () => {};
    let currentSignal: AbortSignal | null = null;
    let calls = 0;
    let joined = 0;
    let requests = 0;
    let dropResponse = false;
    let disconnectedRequest: ClientRequest | null = null;
    let droppedSuccessBodies = 0;
    let resolveDisconnect = () => {};
    let rejectDisconnect = (_error: Error) => {};
    const observedDisconnect = new Promise<void>((resolve, reject) => {
      resolveDisconnect = resolve;
      rejectDisconnect = reject;
    });
    let lastRequestId: string | null = null;
    let client: Awaited<
      ReturnType<typeof createWorkbenchAiVerificationHttpClient>
    > | null = null;
    const timings: VerificationHttpTiming[] = [];
    const boundaryTiming = createReadonlyVerificationTiming();
    const serverTimings: {
      receivedAt: number;
      acceptedAt: number | null;
      sentAt: number | null;
    }[] = [];
    const requestChannel = channel("http.server.request.start");
    const onRequest = (message: unknown) => {
      const { request, response } = message as {
        request: import("node:http").IncomingMessage;
        response: import("node:http").ServerResponse;
      };
      if (
        request.method !== "POST" ||
        !isVerificationAiWrite(request.url ?? "") ||
        request.headers.host !==
          new URL(handle?.baseUrl ?? "http://127.0.0.1").host
      )
        return;
      if (dropResponse) {
        const end = response.end;
        t.mock.method(response, "end", (...args: unknown[]) => {
          if (response.statusCode === 201 && args[0] != null)
            droppedSuccessBodies++;
          return Reflect.apply(end, response, args);
        });
      }
      const item = {
        receivedAt: Date.now(),
        acceptedAt: null as number | null,
        sentAt: null as number | null,
      };
      serverTimings.push(item);
      response.once("finish", () => {
        item.sentAt = Date.now();
      });
    };
    requestChannel.subscribe(onRequest);
    t.after(async () => {
      try {
        await client?.close?.();
      } finally {
        boundaryTiming.dispose();
        requestChannel.unsubscribe(onRequest);
        if (handle) await handle.close();
        else await owner?.close();
      }
      const file = path.join(root, ".crdd/execution-model/state.json");
      if (fs.existsSync(file)) {
        const state = JSON.parse(fs.readFileSync(file, "utf8"));
        for (const operation of state.operations) {
          assert.equal(operation.kind, "host_operation");
          assert.equal(operation.phase, "terminal");
          assert.equal(operation.cleanup, "confirmed");
          assert.equal(
            operation.recoveryId,
            `host-operation.${operation.operationId}`,
          );
          assert.throws(
            () =>
              fs.lstatSync(
                path.join(root, ".crdd", "coordinator", operation.operationId),
              ),
            { code: "ENOENT" },
          );
        }
        assert.deepEqual(state.unresolvedRecoveries, []);
        assert.equal(state.schema, "crdd-execution-model/state/v10");
        assert.deepEqual(state.historyPending, []);
        assert.deepEqual(state.leaseIntents, []);
        assert.ok(
          state.queueEntries.every(
            (entry: {
              ownerGeneration: unknown;
              singleTask: { phase: string };
            }) =>
              entry.ownerGeneration === null &&
              entry.singleTask.phase === "settled",
          ),
        );
      }
      assert.equal(path.dirname(fs.realpathSync.native(root)), parent);
      fs.rmSync(root, { recursive: true, force: true });
      assert.equal(fs.existsSync(root), false);
    });
    execFileSync("git", ["init", "--template=", "--initial-branch=main"], {
      cwd: root,
      windowsHide: true,
      stdio: "ignore",
    });
    fs.mkdirSync(path.join(root, ".git/info"));
    fs.writeFileSync(path.join(root, ".git/info/exclude"), ".crdd/\n");
    fs.mkdirSync(path.join(root, ".crdd/config"), { recursive: true });
    fs.mkdirSync(path.join(root, "04_UI/assets/brand"), { recursive: true });
    fs.copyFileSync(
      path.resolve(
        import.meta.dirname,
        "../../../../04_UI/assets/brand/crdd-brand-icon-512x512.jpg",
      ),
      path.join(root, "04_UI/assets/brand/crdd-brand-icon-512x512.jpg"),
    );
    fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\n");
    fs.writeFileSync(
      path.join(root, ".crdd/config/repository-manifest.json"),
      JSON.stringify({
        schema: "crdd/repository-manifest/v2",
        projectId: "project.synthetic-http",
        repositoryId: "repository.synthetic-http",
        displayName: "合成HTTP試験",
        repositoryRole: "development",
        capabilities: [],
        contextSurfaces: [],
        externalSendPolicy: null,
      }),
    );
    fs.writeFileSync(
      path.join(root, ".crdd/config/network-policy.json"),
      JSON.stringify({ version: 1, allowedHosts: [] }),
    );
    fs.writeFileSync(
      path.join(root, "PROJECT_CONTEXT.md"),
      "# Project Context\n\nProject ID: project.synthetic-http\nRepository ID: repository.synthetic-http\nRepository Role: development\n" +
        [
          "今どうなっているか",
          "何が危ない、または止まっているか",
          "今、人間が決めることは何か",
          "なぜこの状態・判断になったか",
          "次に何をすべきか",
        ]
          .map(
            (heading, i) =>
              `\n## ${i + 1}. ${heading}\n\n### 結論\n\n合成情報。\n\n| 項目 | 内容 |\n|---|---|\n| 合成 | 固定 |\n`,
          )
          .join(""),
    );
    execFileSync("git", ["add", "--", ".gitignore", "PROJECT_CONTEXT.md"], {
      cwd: root,
      windowsHide: true,
      stdio: "ignore",
    });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "core.hooksPath=",
        "commit",
        "-m",
        "synthetic",
      ],
      { cwd: root, windowsHide: true, stdio: "ignore" },
    );
    const verified = getRepository(root);
    assert.equal(verified.status, "completed");
    if (verified.status !== "completed") throw Error("fixture_root_required");
    assert.equal(
      saveRepositoryAiSelection(
        root,
        { expectedIdentity: null, config: selectionConfig() },
        () => true,
        getModelCatalog().catalog,
      ).status,
      "saved",
    );
    const binding = deriveCoordinatorRepositoryBindingId(root);
    assert.equal(
      initializeExecutionStore({ directory: root }, binding).status,
      "completed",
    );
    owner = await createTaskRequestsFixture(
      {
        root,
        binding,
        projectId: "project.synthetic-http",
        principalId: "local.email.test@example.invalid",
        authorize: () => true,
        resolveSelection: () => ({
          kind: "advice",
          selection: executionSelection("advice"),
        }),
        observeRevision: () =>
          readRepositoryRevision(getRepository(root).capability)
            ?.revisionIdentity ?? null,
      },
      async (_command, _execution, signal, started, operationCreated) => {
        calls++;
        currentSignal = signal;
        await operationCreated({
          operationId: `OP-SYNTHETIC-${calls}`,
          hostRecoveryId: `host.synthetic-${calls}`,
        });
        await started();
        observedStarted();
        await new Promise<void>((resolve) => {
          const done = () => {
            signal.removeEventListener("abort", done);
            release = null;
            joined++;
            resolve();
          };
          release = done;
          if (signal.aborted) done();
          else signal.addEventListener("abort", done, { once: true });
        });
        return {
          mode: "read_only_advice",
          status: signal.aborted ? "cancelled" : "completed",
          reason: signal.aborted
            ? "synthetic_cancelled"
            : "coordinator_task_workspace_review_completed",
          cleanupConfirmed: true,
          recoveryIds: [],
          advice: signal.aborted
            ? null
            : {
                facts: [
                  { text: "合成回答", references: ["PROJECT_CONTEXT.md"] },
                ],
                sharedAnalysis: [],
                additionalInferences: [],
                nextOptions: [],
              },
          workspaceResult: null,
        };
      },
    );
    const taskOwner = owner;
    handle = await startWorkbench({
      workingDirectory: root,
      port: 0,
      aiRequests: {
        ...taskOwner,
        observe: (requestId) =>
          boundaryTiming.observeOwner(() => taskOwner.observe(requestId)),
        start: async (command, transportSignal) => {
          requests++;
          const result = await taskOwner.start(command);
          const interval = serverTimings.at(-1);
          if (interval) interval.acceptedAt = Date.now();
          lastRequestId = result.requestId;
          if (dropResponse) {
            assert.ok(transportSignal);
            assert.ok(disconnectedRequest);
            const sawAbort = () => {
              clearTimeout(deadline);
              resolveDisconnect();
            };
            const deadline = setTimeout(() => {
              transportSignal.removeEventListener("abort", sawAbort);
              rejectDisconnect(Error("server_did_not_observe_disconnect"));
            }, 5_000);
            if (transportSignal.aborted) sawAbort();
            else
              transportSignal.addEventListener("abort", sawAbort, {
                once: true,
              });
            disconnectedRequest.destroy();
            await observedDisconnect;
          }
          return result;
        },
      },
    });
    const baseUrl = handle.baseUrl;
    boundaryTiming.bind(baseUrl);
    client = await createWorkbenchAiVerificationHttpClient(
      baseUrl,
      (timing) => {
        timings.push(timing);
        boundaryTiming.client(timing);
      },
    );
    const network = readRepositoryNetworkHosts(verified.capability);
    assert.equal(network.status, "ready");
    if (network.status !== "ready") throw Error("fixture_network_required");
    const command = {
      requestId: "request-fixture-94872",
      mode: "read_only_advice" as const,
      workType: null,
      prompt: "合成情報だけを説明",
      contextReferences: ["PROJECT_CONTEXT.md"],
      allowedPaths: [],
      workspaceId: null,
    };
    for (const mode of ["normal", "cancel"] as const) {
      const input = { ...command, requestId: `verification-${mode}` };
      boundaryTiming.setStage("start");
      const started = new Promise<void>((resolve) => {
        observedStarted = resolve;
      });
      const accepted: AiRequestStartResult = await client.start(input);
      assert.equal(accepted.status, "accepted");
      assert.ok(accepted.requestId);
      await started;
      boundaryTiming.setStage("observe");
      assert.equal(
        (await client.observe(accepted.requestId)).status,
        "running",
      );
      if (mode === "normal") {
        const complete = release as (() => void) | null;
        assert.ok(complete);
        const duringSettlement: Promise<AiRequestSnapshot> = client.observe(
          accepted.requestId,
        );
        complete();
        const [, observedDuringSettlement] = await Promise.all([
          taskOwner.wait(accepted.requestId),
          duringSettlement,
        ]);
        assert.equal(observedDuringSettlement.requestId, accepted.requestId);
        assert.ok(
          ["running", "completed"].includes(observedDuringSettlement.status),
        );
      }
      boundaryTiming.setStage(mode === "normal" ? "observe" : "cancel");
      const result: AiRequestSnapshot =
        mode === "normal"
          ? await client.observe(accepted.requestId)
          : await client.cancel(accepted.requestId);
      assert.equal(
        result.status,
        mode === "normal" ? "completed" : "cancelled",
      );
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(
        result.reason,
        mode === "normal"
          ? "coordinator_task_workspace_review_completed"
          : "synthetic_cancelled",
      );
      assert.equal(
        result.primaryFailure,
        mode === "normal" ? null : "synthetic_cancelled",
      );
      assert.deepEqual(result.recoveryIds, []);
      assert.deepEqual(result.secondaryFailures, []);
    }
    const model = await readMain(handle.baseUrl);
    const started = new Promise<void>((resolve) => {
      observedStarted = resolve;
    });
    dropResponse = true;
    boundaryTiming.setStage("start");
    const clientDisconnect = new Promise<void>((resolve, reject) => {
      disconnectedRequest = request(
        new URL(`/api/repositories/${model.repositoryId}/ai-requests`, baseUrl),
        {
          method: "POST",
          headers: {
            origin: new URL(baseUrl).origin,
            "content-type": "application/json",
            "x-crdd-action-token": model.actionToken,
          },
        },
        () => reject(Error("response_should_be_lost")),
      );
      disconnectedRequest.once("error", () => resolve());
      disconnectedRequest.end(
        JSON.stringify({
          requestId: command.requestId,
          mode: command.mode,
          workType: "",
          prompt: command.prompt,
          allowedPaths: "",
          workspaceId: "",
        }),
      );
    });
    await Promise.all([clientDisconnect, observedDisconnect]);
    await started;
    assert.ok(lastRequestId);
    const signal = currentSignal as AbortSignal | null;
    assert.ok(signal);
    assert.equal(signal.aborted, false);
    boundaryTiming.setStage("observe");
    const observed = (await readMain(handle.baseUrl)).aiRequest.snapshot;
    assert.equal(observed?.requestId, lastRequestId);
    assert.equal(observed?.status, "running");
    const currentResponse = await fetch(
      new URL(`/api/repositories/${model.repositoryId}/ai-request`, baseUrl),
    );
    assert.equal(currentResponse.status, 200);
    assert.equal((await currentResponse.json()).requestId, lastRequestId);
    assert.equal(droppedSuccessBodies, 0);
    const complete = release as (() => void) | null;
    assert.ok(complete);
    complete();
    await taskOwner.wait(lastRequestId);
    const finished = (await readMain(handle.baseUrl)).aiRequest.snapshot;
    assert.equal(finished?.requestId, lastRequestId);
    assert.equal(finished?.status, "completed");
    assert.equal(requests, 3);
    assert.equal(calls, 3);
    assert.equal(joined, 3);
    const state = readState(prepareFixtureRecovery(verified.capability), {
      scope: "recovery",
    });
    assert.equal(state.status, "completed");
    if (state.status !== "completed" || !state.value)
      throw Error("snapshot_required");
    const storedBefore = readStoredExecutionFixture(
      root,
      state.value.payloadSha256,
    );
    assert.equal(storedBefore.queueEntries.length, 3);
    assert.deepEqual(storedBefore.leaseIntents, []);
    const retirementNow = Date.now();
    const retirementRepository = getRepositoryFromWorkingDirectory(root);
    assert.equal(retirementRepository.status, "completed");
    if (retirementRepository.status !== "completed")
      throw new Error("coordinator_repository_root_invalid");
    const retirementRoot = { directory: root };
    const retirementConfig = readCoordinatorConfig(root);
    const retired = retireStateRecords(
      {
        root: retirementRoot,
        historyRetentionDays:
          retirementConfig.status === "ready"
            ? retirementConfig.config.historyRetentionDays
            : null,
        revalidate(expectedHistoryRetentionDays?: number) {
          if (expectedHistoryRetentionDays === undefined) return true;
          const fresh = readCoordinatorConfig(root);
          return (
            fresh.status === "ready" &&
            fresh.config.historyRetentionDays === expectedHistoryRetentionDays
          );
        },
      },
      binding,
      retirementNow,
    );
    assert.equal(retired.status, "completed", retired.reason);
    assert.equal(retired.value, 3);
    const afterRetirement = readState(
      prepareFixtureRecovery(verified.capability),
      {
        scope: "recovery",
      },
    );
    assert.equal(afterRetirement.status, "completed");
    assert.ok(afterRetirement.value);
    const storedAfter = readStoredExecutionFixture(
      root,
      afterRetirement.value.payloadSha256,
    );
    assert.equal(storedAfter.queueEntries.length, 3);
    assert.ok(
      storedAfter.queueEntries.every(
        (entry) =>
          entry.historySettled &&
          entry.singleTask?.phase === "settled" &&
          entry.ownerGeneration === null,
      ),
    );
    assert.equal(Object.hasOwn(storedAfter, "intakeBindings"), false);
    for (const key of [
      "historyPending",
      "leaseIntents",
      "leaseEvidence",
    ] as const)
      assert.deepEqual(storedAfter[key], []);
    const posts = timings.filter((item) => item.method === "POST");
    assert.equal(posts.length, 3);
    for (const item of posts) {
      assert.ok(item.headersAt !== null);
      assert.ok(item.headersAt - item.startedAt < 15_000);
      assert.ok(item.completedAt - item.startedAt < 15_000);
    }
    boundaryTiming.dispose();
    const timingSnapshot = boundaryTiming.snapshot();
    assertReadonlyTiming(timingSnapshot);
    assert.ok(timingSnapshot.owners.length > 0);
    assert.ok(timingSnapshot.servers.length > 0);
    assert.ok(
      timingSnapshot.servers.some(
        (row) => row.stage === "start" && row.route === "action",
      ),
    );
    assert.ok(
      timingSnapshot.servers.some(
        (row) => row.stage === "observe" && row.route === "view",
      ),
    );
    t.diagnostic(
      JSON.stringify({
        transport,
        serverIntervals: serverTimings,
        boundaryTiming: timingSnapshot,
      }),
    );
    assert.equal(serverTimings.length, 4);
    for (const item of serverTimings.filter(
      (item) => item.acceptedAt !== null && item.sentAt !== null,
    )) {
      assert.ok(item.acceptedAt !== null && item.sentAt !== null);
      assert.ok(item.receivedAt <= item.acceptedAt);
      assert.ok(item.acceptedAt <= item.sentAt);
    }
  });
}
