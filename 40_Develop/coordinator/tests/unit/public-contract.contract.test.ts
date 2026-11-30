/**
 * orchestrator:unit:public-contractの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility orchestrator:unit:public-contractが所有する検証責務を実行する。
 * @trace PRL-UT-014
 * @level UT
 * @scope project、runtime、public、contract
 * @boundary PRL-UT-014=N/A: Coordinator Application Portは外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import { isResourceId } from "@qual-lab/crdd-execution-model";
import test from "node:test";
import { withCallerPlan } from "../../../execution-model/tests/fixtures/execution-plan.ts";
import { runObjective } from "../../src/index.ts";
import {
  runObjective as runObjectiveImplementation,
  snapshotSingleTaskResult,
} from "../../src/lifecycle/execution.ts";
import { COORDINATOR_SINGLE_TASK_ADAPTER_CONTRACT } from "../../src/lifecycle/types.ts";
import {
  COORDINATOR_PUBLIC_RUNTIME_CONTRACT,
  inspectCoordinatorObjectiveResult,
  validIdentity,
} from "../../src/lifecycle/validation.ts";

const repositoryRevision = "a".repeat(40);

/** 両パッケージのリソースID境界を同じ判定で守る。 @trace PRL-UT-014 */
test("リソースIDは128文字を受理し129文字を拒否する", () => {
  assert.strictEqual(validIdentity, isResourceId);
  for (const validate of [isResourceId, validIdentity]) {
    assert.equal(validate(`r${"a".repeat(127)}`), true);
    assert.equal(validate(`r${"a".repeat(128)}`), false);
    assert.equal(validate("-resource"), false);
  }
  const recoveryId = `docker-task.${"a".repeat(64)}.${"b".repeat(64)}.${"c".repeat(64)}`;
  assert.equal(isResourceId(recoveryId), false);
  const result = {
    contract: COORDINATOR_PUBLIC_RUNTIME_CONTRACT,
    status: "blocked",
    reason: "coordinator_execution_recovery_required",
    effectState: "unknown",
    cleanupConfirmed: false,
    manualRecoveryRequired: true,
    recoveryIds: [recoveryId],
  };
  assert.deepEqual(inspectCoordinatorObjectiveResult(result), result);
});

/**
 * Package Rootから統合後の受付本体へ直接つなぐ。
 * @trace PRL-UT-014
 * @stimulus 不正要求を既存の公開入口へ渡す。
 * @oracle 同じ実体を公開し、不正入力でEffectを発行しない。
 * @cleanup 局所値のみ。
 */
test("公開Objective入口は配置変更後も同じ受付契約を使う", async () => {
  assert.equal(runObjective, runObjectiveImplementation);
  const result = await runObjective(null, new AbortController().signal);
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "coordinator_objective_request_invalid");
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(result.manualRecoveryRequired, false);
  assert.equal(result.effectState, "no_effect");
});

/**
 * 複数Taskの入力相関を公開要求から検査する。
 * @trace PRL-UT-014
 * @precondition 三層の条件が異なる合成二Taskを用意する。
 * @stimulus 正常値と欠落・余剰・重複・循環・範囲外を渡す。
 * @observation 検査結果と不変Snapshot。
 * @oracle Taskの指示を補完せず、全入力を一対一で保持する。
 * @cleanup 局所値のみ。AI・Docker・Filesystemを使用しない。
 * @boundary 公開要求→Domain値検査。
 */
test("公開GraphはTask別の指示を固定し不正な相関を拒否する", () => {
  const base = objectiveRequest();
  const firstTask = base.plan.tasks[0];
  const firstInput = base.taskInputs[0];
  assert.ok(firstTask && firstInput);
  const secondTask = {
    ...firstTask,
    id: "task-b",
    dependencies: [firstTask.id],
  };
  const secondInput = {
    ...firstInput,
    taskId: "task-b",
    objective: "二番目の指示",
    acceptanceCriteria: ["Task固有条件"],
  };
  const input = {
    ...base,
    plan: { ...base.plan, tasks: [firstTask, secondTask] },
    taskInputs: [firstInput, secondInput],
  };
  const result = inspectCoordinatorObjectiveRequest(input);
  assert.ok(result);
  assert.deepEqual(result.plan, input.plan);
  assert.deepEqual(result.taskInputs[1]?.acceptanceCriteria, ["Task固有条件"]);
  secondInput.objective = "後発変更";
  assert.equal(result.taskInputs[1]?.objective, "二番目の指示");
  assert.ok(Object.isFrozen(result.taskInputs));
  for (const invalid of [
    { ...input, taskInputs: [firstInput] },
    { ...input, taskInputs: [firstInput, firstInput] },
    {
      ...input,
      taskInputs: [firstInput, { ...secondInput, taskId: "unknown" }],
    },
    {
      ...input,
      taskInputs: [firstInput, { ...secondInput, readPaths: ["outside.txt"] }],
    },
    {
      ...input,
      plan: {
        ...input.plan,
        tasks: [firstTask, { ...secondTask, dependencies: ["missing"] }],
      },
    },
    {
      ...input,
      plan: {
        ...input.plan,
        tasks: [{ ...firstTask, dependencies: ["task-b"] }, secondTask],
      },
    },
    { ...input, plan: { ...input.plan, tasks: [firstTask, firstTask] } },
    {
      ...input,
      plan: { ...input.plan, milestoneAcceptanceCriteria: ["別条件"] },
    },
    { ...input, plan: undefined },
    { ...input, taskInputs: undefined },
  ])
    assert.equal(inspectCoordinatorObjectiveRequest(invalid), null);
});

/**
 * 単発結果は既存の固定契約を意味変更せず所有するを検証する。
 *
 * @responsibility 単発結果は既存の固定契約を意味変更せず所有するの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 単発結果は既存の固定契約を意味変更せず所有するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
test("単発結果は既存の固定契約を意味変更せず所有する", () => {
  assert.equal(
    COORDINATOR_SINGLE_TASK_ADAPTER_CONTRACT,
    "crdd-coordinator/single-task-adapter",
  );
});

/**
 * 移管後の単発結果検査は閉形式とRuntime回復の元相関を維持する。
 * @responsibility 正常結果・不整合・自己発行回復参照の拒否を確認する。
 * @trace PRL-UT-014
 * @precondition 下位試行の合成結果を使う。
 * @stimulus 正常値、余剰field、矛盾、Accessorと回復相関差を与える。
 * @observation 受理可否とAccessor実行回数。
 * @oracle 正常値と下位Ownerの回復義務を受理し、Process再起動義務の持込みを拒否する。
 * @cleanup N/A: Process内の局所値だけを用いる。
 * @boundary Task単発結果と上位実行Ownerの検査境界。
 */
test("単発結果検査は閉形式を維持し下位からのProcess再起動義務を拒否する", () => {
  const result = {
    contract: COORDINATOR_SINGLE_TASK_ADAPTER_CONTRACT,
    schemaVersion: 2,
    attemptId: "attempt-a",
    operationId: "operation-a",
    authorityBindingId: "authority-a",
    repositoryRevision,
    status: "completed",
    reason: "completed",
    effectState: "settled",
    cleanupConfirmed: true,
    manualRecoveryRequired: false,
    processRestartRequired: false,
    recoveryIds: [],
  };
  assert.deepEqual(snapshotSingleTaskResult(result), result);
  for (const value of [
    { ...result, extra: true },
    { ...result, contract: "wrong-contract" },
    { ...result, cleanupConfirmed: false },
    { ...result, effectState: "unknown" },
    { ...result, workspaceResult: { workspaceId: "unbound" } },
  ])
    assert.equal(snapshotSingleTaskResult(value), null);
  let reads = 0;
  const accessor = Object.defineProperty({ ...result }, "reason", {
    get() {
      reads += 1;
      return "completed";
    },
    enumerable: true,
  });
  assert.equal(snapshotSingleTaskResult(accessor), null);
  assert.equal(reads, 0);
  const recovery = {
    ...result,
    status: "blocked",
    effectState: "unknown",
    cleanupConfirmed: false,
    manualRecoveryRequired: true,
    processRestartRequired: true,
    recoveryIds: ["runtime-a"],
    recoveryObligations: [
      { kind: "execution_process", recoveryId: "runtime-a" },
    ],
  };
  assert.equal(snapshotSingleTaskResult(recovery), null);
  const paths = ["one.txt"];
  const obligation = { kind: "docker", recoveryId: "runtime-a" };
  const source = {
    ...recovery,
    recoveryObligations: [obligation],
    workspaceResult: {
      workspaceId: null,
      changedPaths: paths,
      canonicalRepositoryChanged: true,
      changeAttribution: "unattributed",
      workspaceDeletionIssued: false,
    },
  };
  const captured = snapshotSingleTaskResult(source);
  assert.deepEqual(captured, source);
  assert.ok(captured);
  source.reason = "changed";
  source.recoveryIds.push("other-recovery");
  obligation.kind = "execution_process";
  paths.push("two.txt");
  assert.equal(captured.reason, "completed");
  assert.deepEqual(captured.recoveryIds, ["runtime-a"]);
  assert.deepEqual(captured.recoveryObligations, [
    { kind: "docker", recoveryId: "runtime-a" },
  ]);
  assert.deepEqual(captured.workspaceResult?.changedPaths, ["one.txt"]);
  const accessorObligation = {
    get kind() {
      reads += 1;
      return "docker";
    },
    recoveryId: "runtime-a",
  };
  assert.equal(
    snapshotSingleTaskResult({
      ...recovery,
      recoveryIds: ["runtime-a"],
      recoveryObligations: [accessorObligation],
    }),
    null,
  );
  assert.equal(
    snapshotSingleTaskResult({
      ...result,
      status: {
        toString: () => {
          reads += 1;
          return "completed";
        },
      },
    }),
    null,
  );
  assert.equal(reads, 0);
});

/**
 * objectiveRequestのTest準備責務を実行する。
 *
 * @responsibility objectiveRequestがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-UT-014
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus objectiveRequestを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
function objectiveRequest() {
  return withCallerPlan({
    operation: "start" as const,
    requestId: "request-1",
    projectId: "project-1",
    milestoneId: "milestone-1",
    repositoryRevision,
    objective: "公開契約を検証する",
    acceptanceCriteria: ["閉じた入力だけを受理する"],
    allowedPaths: ["40_Develop/coordinator"],
    readPaths: ["06_Architecture/orchestrator"],
    maximumConcurrency: 2,
    maximumReplans: 1,
    originLane: "interactive",
  } as const);
}

/**
 * decisionRequestのTest準備責務を実行する。
 *
 * @responsibility decisionRequestがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-UT-014
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus decisionRequestを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
function decisionRequest() {
  return {
    operation: "answer",
    decisionId: "decision-1",
    projectId: "project-1",
    milestoneId: "milestone-1",
    selectedOption: "resume",
    comment: "再開する",
  } as const;
}

/**
 * Objective要求は閉じた公開契約へsnapshotするを検証する。
 *
 * @responsibility Objective要求は閉じた公開契約へsnapshotするの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Objective要求は閉じた公開契約へsnapshotするの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
test("Objective要求は閉じた公開契約へsnapshotする", () => {
  assert.equal(
    COORDINATOR_PUBLIC_RUNTIME_CONTRACT,
    "crdd-coordinator/public-runtime/v2",
  );
  const source = objectiveRequest();
  const inspected = inspectCoordinatorObjectiveRequest(source);
  assert.ok(inspected);
  assert.notEqual(inspected, source);
  assert.ok(Object.isFrozen(inspected));
  assert.ok(Object.isFrozen(inspected.acceptanceCriteria));
  for (const operation of [undefined, "new", "retry", null]) {
    const value: Record<string, unknown> = { ...source, operation };
    if (operation === undefined) delete value.operation;
    assert.equal(inspectCoordinatorObjectiveRequest(value), null);
  }
  assert.equal(
    inspectCoordinatorObjectiveRequest({ ...source, operation: "resume" })
      ?.operation,
    "resume",
  );
});

/**
 * Objectiveの任意三項目を全組合せで固定する。
 *
 * @responsibility 明示選択・分類／Workspaceのexact搬送と省略時の非生成を全八組合せで検証する。
 * @trace PRL-UT-014
 * @precondition 正常なObjectiveと三つの任意入力を使用する。
 * @stimulus 三項目の有無を全八組合せで入力検査へ渡す。
 * @observation Snapshot全体、選択の三項目、所有Propertyと不変性を確認する。
 * @oracle 同じ入力だけが固定され、省略した選択を補完しない。
 * @cleanup N/A: 外部資源を作成しない。
 * @boundary N/A: 純粋な入力検査。
 */
test("Objectiveの任意三項目は全八組合せでexactにsnapshotする", () => {
  const optionalFieldNames = [
    { workType: "coding" },
    { choice: { provider: "codex", model: "gpt-5.5", effort: "high" } },
    { workspaceId: "11111111-1111-1111-1111-111111111111" },
  ];
  for (let mask = 0; mask < 8; mask += 1) {
    const source = Object.assign(
      { ...objectiveRequest() },
      ...optionalFieldNames.filter(
        (_entry, index) => (mask & (1 << index)) !== 0,
      ),
    );
    const inspected = inspectCoordinatorObjectiveRequest(source);
    assert.ok(inspected, `mask=${mask}`);
    assert.deepEqual(inspected, source);
    assert.equal(Object.hasOwn(inspected, "choice"), (mask & 2) !== 0);
    assert.ok(Object.isFrozen(inspected));
  }
  const source = {
    ...objectiveRequest(),
    choice: { provider: "codex", model: "unknown-model", effort: "high" },
  };
  const inspected = inspectCoordinatorObjectiveRequest(source);
  assert.ok(inspected); // 形式受理は登録済み・利用可能の証明ではない。
  source.choice.model = "changed-model";
  assert.equal(inspected.choice?.model, "unknown-model");
});

/**
 * 不正な明示選択と動的入力を評価前に拒否する。
 *
 * @responsibility 明示選択の型・形式・閉じた形と非実行拒否を検証する。
 * @trace PRL-UT-014
 * @precondition 不正値、getterとProxy trapを持つ合成入力を使用する。
 * @stimulus Objective入力検査へ各入力を渡す。
 * @observation 拒否結果とgetter／trap呼出し件数を確認する。
 * @oracle 全件null、getter／trap呼出し0で、未知fieldも拒否する。
 * @cleanup N/A: メモリ内の入力だけを使用する。
 * @boundary N/A: 純粋な入力検査。
 */
test("Objectiveの明示選択は不正形式・Accessor・Proxyを実行せず拒否する", () => {
  for (const choice of [
    undefined,
    null,
    1,
    {},
    "",
    "PROFILE-12345",
    "profile-100001",
    "PROFILE-100001\n",
    "PROFILE-100001/other",
    { provider: "unknown", model: "gpt-5.5", effort: "high" },
    { provider: "codex", model: "gpt-5.5", effort: "automatic" },
    {
      provider: "codex",
      model: "gpt-5.5",
      effort: "high",
      credential: "forbidden",
    },
  ]) {
    assert.equal(
      inspectCoordinatorObjectiveRequest({
        ...objectiveRequest(),
        choice,
      }),
      null,
    );
  }
  let calls = 0;
  const accessor = Object.defineProperty({ ...objectiveRequest() }, "choice", {
    enumerable: true,
    get: () => {
      calls += 1;
      return { provider: "codex", model: "gpt-5.5", effort: "high" };
    },
  });
  const proxy = new Proxy(
    {
      ...objectiveRequest(),
      choice: { provider: "codex", model: "gpt-5.5", effort: "high" },
    },
    {
      ownKeys: () => {
        calls += 1;
        throw new Error("trap must not execute");
      },
      getPrototypeOf: () => {
        calls += 1;
        throw new Error("trap must not execute");
      },
    },
  );
  assert.equal(inspectCoordinatorObjectiveRequest(accessor), null);
  assert.equal(inspectCoordinatorObjectiveRequest(proxy), null);
  const nestedAccessor = Object.defineProperty(
    { provider: "codex", effort: "high" },
    "model",
    {
      enumerable: true,
      get() {
        calls += 1;
        return "gpt-5.5";
      },
    },
  );
  assert.equal(
    inspectCoordinatorObjectiveRequest({
      ...objectiveRequest(),
      choice: nestedAccessor,
    }),
    null,
  );
  assert.equal(
    inspectCoordinatorObjectiveRequest({
      ...objectiveRequest(),
      choice: new Proxy(
        {},
        {
          ownKeys() {
            calls += 1;
            throw Error("must_not_execute");
          },
        },
      ),
    }),
    null,
  );
  assert.equal(calls, 0);
  assert.equal(
    inspectCoordinatorObjectiveRequest({
      ...objectiveRequest(),
      requestedProfileId: "PROFILE-100001",
      selectionGrant: "not-authority",
    }),
    null,
  );
});

import { inspectCoordinatorObjectiveRequest } from "../../src/index.ts";
import {
  COORDINATOR_HUMAN_DECISION_CONTRACT,
  inspectCoordinatorDecisionRequest,
} from "../../src/lifecycle/decision.ts";

/**
 * Objective要求は未知field・accessor・ProxyをEffect前に拒否するを検証する。
 *
 * @responsibility Objective要求は未知field・accessor・ProxyをEffect前に拒否するの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Objective要求は未知field・accessor・ProxyをEffect前に拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
test("Objective要求は未知field・accessor・ProxyをEffect前に拒否する", () => {
  assert.equal(
    inspectCoordinatorObjectiveRequest({ ...objectiveRequest(), extra: 1 }),
    null,
  );
  assert.equal(
    inspectCoordinatorObjectiveRequest(
      Object.defineProperty({ ...objectiveRequest() }, "objective", {
        get: () => "shape-shifting",
        enumerable: true,
      }),
    ),
    null,
  );
  assert.equal(
    inspectCoordinatorObjectiveRequest(new Proxy(objectiveRequest(), {})),
    null,
  );
  const symbolExtended = { ...objectiveRequest() } as Record<
    PropertyKey,
    unknown
  >;
  symbolExtended[Symbol("hidden")] = true;
  assert.equal(inspectCoordinatorObjectiveRequest(symbolExtended), null);
  const nonEnumerableExtended = Object.defineProperty(
    { ...objectiveRequest() },
    "hidden",
    { value: true },
  );
  assert.equal(inspectCoordinatorObjectiveRequest(nonEnumerableExtended), null);
  const alteredCriteria = [...objectiveRequest().acceptanceCriteria];
  Object.setPrototypeOf(alteredCriteria, null);
  assert.equal(
    inspectCoordinatorObjectiveRequest({
      ...objectiveRequest(),
      acceptanceCriteria: alteredCriteria,
    }),
    null,
  );
});

/**
 * Objective要求はRepository外を指すPath表現をEffect前に拒否するを検証する。
 *
 * @responsibility Objective要求はRepository外を指すPath表現をEffect前に拒否するの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Objective要求はRepository外を指すPath表現をEffect前に拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
test("Objective要求はRepository外を指すPath表現をEffect前に拒否する", () => {
  for (const pathValue of [
    "C:\\project\\outside",
    "/absolute/path",
    "../outside",
    "inside/../outside",
    "inside//file",
  ]) {
    assert.equal(
      inspectCoordinatorObjectiveRequest({
        ...objectiveRequest(),
        allowedPaths: [pathValue],
      }),
      null,
    );
    assert.equal(
      inspectCoordinatorObjectiveRequest({
        ...objectiveRequest(),
        readPaths: [pathValue],
      }),
      null,
    );
  }
});

/**
 * 判断要求はTransportに依存しない閉じた公開契約へsnapshotするを検証する。
 *
 * @responsibility 判断要求はTransportに依存しない閉じた公開契約へsnapshotするの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 判断要求はTransportに依存しない閉じた公開契約へsnapshotするの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
test("判断要求はTransportに依存しない閉じた公開契約へsnapshotする", () => {
  assert.equal(
    COORDINATOR_HUMAN_DECISION_CONTRACT,
    "crdd-coordinator/human-decision/v2",
  );
  const source = decisionRequest();
  const inspected = inspectCoordinatorDecisionRequest(source);
  assert.ok(inspected);
  assert.equal(inspected.operation, "answer");
  assert.notEqual(inspected, source);
  assert.ok(Object.isFrozen(inspected));
  assert.equal(
    inspected.operation === "answer" && inspected.selectedOption,
    "resume",
  );
});

/**
 * 判断要求は未知field・改行comment・不正世代をEffect前に拒否するを検証する。
 *
 * @responsibility 判断要求は未知field・改行comment・不正世代をEffect前に拒否するの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 判断要求は未知field・改行comment・不正世代をEffect前に拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: orchestrator Test Source→対象契約
 */
test("判断要求は未知field・改行comment・不正世代をEffect前に拒否する", () => {
  assert.equal(
    inspectCoordinatorDecisionRequest({ ...decisionRequest(), extra: 1 }),
    null,
  );
  assert.equal(
    inspectCoordinatorDecisionRequest({
      ...decisionRequest(),
      comment: "line1\nline2",
    }),
    null,
  );
  assert.equal(
    inspectCoordinatorDecisionRequest({
      ...decisionRequest(),
      generation: 0,
    }),
    null,
  );
});
