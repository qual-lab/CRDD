/**
 * Modelの固定公開契約を検証する。
 * @packageDocumentation
 * @responsibility 公開集合と内部境界、用途固有の操作を検査する。
 * @trace RCM-UT-014
 * @trace RCM-UT-016
 * @level UT
 * @scope 公開契約、実行時値、型、Package依存
 * @boundary 同一Processの境界検査。外部Effectなし。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as domainLibrary from "../../src/index.ts";
import {
  purposeResource,
  REPAIR_ACTIONS,
  REPAIR_DIRECTORIES,
} from "../../src/recovery/validation.ts";

/**
 * Sourceのimport・再export・型参照から他モデルへの接続を抽出する。
 * @responsibility 相対PathとPackage名の直接依存を同じ境界で検査する。
 * @trace RCM-UT-014
 * @precondition 検査対象はSource本文とその所在である。
 * @stimulus static／type／dynamic import、再export、requireの参照を調べる。
 * @observation 他モデルへの参照値。
 * @oracle 型だけの依存も許容せず、VC等の専門Packageは妨げない。
 * @cleanup 外部資源なし。
 * @boundary 3ModelのSource／Package境界。
 */
function crossModelReferences(
  source: string,
  file: string,
  owner: string,
  models = ["document-model", "execution-model", "configuration-model"],
) {
  return [
    ...source.matchAll(
      /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*|new\s+URL\(\s*)["']([^"']+)["']/gu,
    ),
  ]
    .map((match) => match[1] ?? "")
    .filter((specifier) => {
      const clean = specifier.replace(/[?#].*$/u, "");
      const target = clean.startsWith(".")
        ? path.resolve(path.dirname(file), clean).replaceAll("\\", "/")
        : clean;
      return models.some(
        (model) =>
          model !== owner &&
          (target.includes(`/${model}/`) ||
            target === `@qual-lab/crdd-${model}` ||
            target.startsWith(`@qual-lab/crdd-${model}/`)),
      );
    });
}

/**
 * EMの依存先をLockだけの閉集合に固定する。
 * @responsibility 実装・型・再export・動的参照とPackage宣言を、Lock以外の全CRDD Packageへ照合する。
 * @trace RCM-UT-014
 * @precondition 現行EM Source・試験とPackage宣言。40_Develop直下のPackage一覧を母集団にする。
 * @stimulus 値／型import・型再export・インライン型の反証と現行Source・試験を検査する。
 * @observation Lock以外のCRDD Packageへの参照とPackage宣言の依存集合。
 * @oracle 参照0、CRDD Packageの依存宣言はLockだけと完全一致する。
 * @cleanup 読取りだけ。実行・保存・資源作成なし。
 * @boundary EM保存契約と他のCRDD Package。
 */
test("EMの本番と試験はLock以外のCRDD Packageへ依存しない", () => {
  const root = path.resolve(import.meta.dirname, "../..");
  const forbidden = fs
    .readdirSync(path.dirname(root), { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        entry.name !== "lock" &&
        entry.name !== "execution-model" &&
        fs.existsSync(
          path.join(path.dirname(root), entry.name, "package.json"),
        ),
    )
    .map((entry) => entry.name);
  assert.ok(forbidden.includes("docker-isolation"));
  const file = path.join(root, "src/recovery/types.ts");
  for (const source of [
    'import type { ModelSelection } from "../../../ai-adapter/src/index.ts";',
    'export type { ResourceSnapshot } from "@qual-lab/crdd-docker-isolation";',
    'type Snapshot = import("../../../docker-isolation/src/index.ts").ResourceSnapshot;',
    'const api = await import("@qual-lab/crdd-ai-adapter");',
    'const api = require("@qual-lab/crdd-docker-isolation/internal");',
    'import type { Repository } from "../../../version-control/src/index.ts";',
    'const api = await import("@qual-lab/crdd-version-control");',
  ])
    assert.equal(
      crossModelReferences(source, file, "execution-model", forbidden).length,
      1,
    );
  for (const source of [
    'import { acquireLock } from "@qual-lab/crdd-lock";',
    'import type { Value } from "@qual-lab/crdd-ai-adapter-other";',
  ])
    assert.deepEqual(
      crossModelReferences(source, file, "execution-model", forbidden),
      [],
    );
  for (const target of [
    ...typescriptFiles(path.join(root, "src")),
    ...typescriptFiles(path.join(root, "tests")).filter(
      (candidate) => candidate !== import.meta.filename,
    ),
  ]) {
    assert.deepEqual(
      crossModelReferences(
        fs.readFileSync(target, "utf8"),
        target,
        "execution-model",
        forbidden,
      ),
      [],
      target,
    );
  }
  const metadata = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const declared = [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ].flatMap((field) =>
    Object.keys(metadata[field] ?? {}).filter((name) =>
      name.startsWith("@qual-lab/"),
    ),
  );
  assert.deepEqual(declared, ["@qual-lab/crdd-lock"]);
});

/**
 * 型を含む明示export名をSourceから観測する。
 * @responsibility 固定期待集合に対する観測値だけを取得する。
 * @trace RCM-UT-014
 * @precondition 相対Pathは試験内で固定する。
 * @stimulus 対象Moduleの公開宣言を列挙する。
 * @observation exportされた名前。
 * @oracle 呼出し元が固定literalと完全一致を確認する。
 * @cleanup 読取りのみ。
 * @boundary Package Rootの型宣言。
 */
function exportedNames(relativePath: string): readonly string[] {
  const source = fs.readFileSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), relativePath),
    "utf8",
  );
  const names = [
    ...[
      ...source.matchAll(/export\s+(?:type\s+)?\{([\s\S]*?)\}\s*from/gu),
    ].flatMap((match) =>
      (match[1] ?? "")
        .split(",")
        .map(
          (entry) =>
            entry
              .trim()
              .replace(/^type\s+/u, "")
              .split(/\s+as\s+/u)
              .at(-1) ?? "",
        )
        .filter((entry) => entry.length > 0),
    ),
    ...[
      ...source.matchAll(
        /export\s+(?:type|interface|const|function|class)\s+([A-Za-z][A-Za-z0-9]*)/gu,
      ),
    ].map((match) => match[1] ?? ""),
  ];
  return names.filter((name) => name.length > 0).sort();
}

/**
 * Module境界の検査対象Sourceを列挙する。
 * @responsibility 依存ライブラリを除き対象RepositoryのSourceだけを読む。
 * @trace RCM-UT-014
 * @precondition Rootは試験内で固定する。
 * @stimulus Sourceと利用側の型付きFileを列挙する。
 * @observation 対象File一覧。
 * @oracle 呼出し元が各Fileの依存を検査する。
 * @cleanup 読取りのみ。
 * @boundary Sourceの静的依存確認。
 */
function typescriptFiles(root: string): readonly string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...typescriptFiles(target));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(target);
  }
  return files;
}

/**
 * 内部の固定検査集合の不変性とRootからの分離を確認する。
 * @responsibility Root非公開化後も固定値自体の不変性を保持する。
 * @trace RCM-UT-014
 * @precondition 固定値は正本Module、公開有無はRootの実Moduleを使用する。
 * @stimulus 固定配列と辞書へのReflect書込みを試みる。
 * @observation 書込み拒否と元値の一致。
 * @oracle 配列要素・長さと辞書の検査条件が変わらない。
 * @cleanup N/A: 不変値への拒否だけを観測する。
 * @boundary 内部検査値とPackage Rootの公開集合。
 */
test("内部の固定検査集合は変更できずRootへ公開しない", () => {
  for (const value of [REPAIR_ACTIONS, REPAIR_DIRECTORIES, purposeResource]) {
    const before = JSON.stringify(value);
    assert.equal(Object.isFrozen(value), true);
    assert.equal(Reflect.set(value, "unexpected", "changed"), false);
    if (Array.isArray(value)) {
      assert.equal(Reflect.set(value, "0", "changed"), false);
      assert.equal(Reflect.set(value, "length", 0), false);
    } else {
      assert.equal(Reflect.set(value, "create_provider", "changed"), false);
    }
    assert.equal(JSON.stringify(value), before);
  }
  for (const name of [
    "REPAIR_ACTIONS",
    "REPAIR_DIRECTORIES",
    "purposeResource",
    "parseAdviceResult",
    "describeAdviceResultSchema",
    "inspectTaskResultContent",
    "finalReasons",
    "WORKSPACE_MERGE_RECEIPT_CONTRACT",
    "repairReasons",
    "nullableId",
    "stringArray",
  ]) {
    assert.equal(Object.hasOwn(domainLibrary, name), false);
  }
});

/**
 * 採用設計の公開集合とPackage入口を固定する。
 * @responsibility 実装から期待集合を生成せず欠落・余剰を拒否する。
 * @trace RCM-UT-014
 * @precondition 採用設計のSymbolをliteralで固定する。
 * @stimulus Rootとpackageの公開集合を取得する。
 * @observation 明示exportと実行値、Subpath。
 * @oracle 固定集合と完全一致する。
 * @cleanup 外部資源なし。
 * @boundary 公開Moduleと型契約。
 */
test("Package Rootは採用済みの固定公開集合だけを提供する", () => {
  assert.deepEqual(Object.keys(domainLibrary).sort(), [
    "ExecutionStorageBlockedError",
    "STORAGE_CONTENTION",
    "WORK_HISTORY_OPERATIONS",
    "WORK_HISTORY_OUTCOMES",
    "admitAuthorizedWorkAttempt",
    "advanceAuthorizedWorkObjective",
    "answerAuthorizedWorkDecision",
    "appendWorkHistory",
    "applyAuthorizedWorkDecision",
    "applyResourceCleanup",
    "applyResourceEvent",
    "cancelAuthorizedWorkAttempt",
    "classifyWorkProcess",
    "closeAuthorizedWorkDecision",
    "completeDockerOperationRecord",
    "confirmWorkDockerUnissuedPhase",
    "containsRecognizedSecretMaterial",
    "containsRecognizedSecretPathSegment",
    "containsRecognizedSecretScope",
    "containsRecognizedSecretText",
    "createAuthorizedWorkDefinition",
    "createAuthorizedWorkWorkspace",
    "createLocalPrincipalId",
    "deleteAuthorizedWorkDefinition",
    "deleteAuthorizedWorkWorkspace",
    "endAuthorizedWorkObjective",
    "inspectWorkDockerRestartScope",
    "isRepairCheckpointSettled",
    "isRepairDisposalSettled",
    "isResourceId",
    "isStorageContention",
    "isWorkAttemptWaitingReason",
    "isWorkspaceDisplayName",
    "listAuthorizedWorkDecisions",
    "listAuthorizedWorkHistory",
    "listAuthorizedWorkObjectives",
    "listAuthorizedWorkTasks",
    "listAuthorizedWorkspaces",
    "observeAuthorizedWorkspaceRegistration",
    "observeDockerOperationRecord",
    "observeDockerSettlement",
    "observeWorkHostRecord",
    "observeWorkMaintenanceStorage",
    "parseDockerTaskRecoveryId",
    "planWorkDockerRecovery",
    "prepareAuthorizedWorkHandoff",
    "prepareAuthorizedWorkObjectiveResume",
    "prepareDockerSettlement",
    "prepareWorkMaintenanceStorage",
    "publishPausedWorkReviewDecision",
    "readAuthorizedWorkDecision",
    "readAuthorizedWorkDefinition",
    "readAuthorizedWorkObjectiveContinuation",
    "readAuthorizedWorkObjectiveDetail",
    "readAuthorizedWorkObjectiveProgress",
    "readExecutionStorageBinding",
    "readInterruptedWorkDockerReference",
    "readWorkAttemptDetail",
    "readWorkAttemptState",
    "readWorkDispatchHead",
    "readWorkDockerRecovery",
    "readWorkDockerRepair",
    "readWorkDockerRepairRecovery",
    "readWorkHostDockerClosure",
    "readWorkHostRecovery",
    "readWorkInterruptionTarget",
    "readWorkWriteRecovery",
    "reconcileInterruptedWorkLaunch",
    "recoverDirectWorkInitialization",
    "registerAuthorizedWorkDecision",
    "registerDockerOperation",
    "renameAuthorizedWorkWorkspace",
    "resumeWorkDockerRepair",
    "resumeWorkDockerResourceRecovery",
    "resumeWorkDockerRestartCheckpoint",
    "resumeWorkDockerUnissuedRecovery",
    "resumeWorkHostTerminalRecord",
    "retireCompletedWorkRecords",
    "retryWhile",
    "runAuthorizedWorkWorkspaceMutation",
    "sameWorkAttemptProcess",
    "saveDockerOperationCheckpoint",
    "saveDockerOperationNotIssued",
    "saveVerifiedDockerHomeRelease",
    "saveWorkDockerRepair",
    "saveWorkDockerResourceRecovery",
    "saveWorkDockerRestartCheckpoint",
    "saveWorkDockerUnissuedRecovery",
    "saveWorkHostRecord",
    "scanOwnedWorkLaunches",
    "scanWorkAttemptProcesses",
    "setAuthorizedWorkObjectivePaused",
    "settleInterruptedWorkAttemptRecovery",
    "settleWorkDockerRecovery",
    "updateAuthorizedWorkDefinition",
    "validateResourceBook",
    "waitForWorkTimer",
    "workAttemptExecutionFailureReasons",
  ]);
  assert.deepEqual(exportedNames("../../src/index.ts"), [
    "CaptureWorkAttemptProcess",
    "CaptureWorkRecoveryReference",
    "DockerOperationCheckpoint",
    "ExecutionOperationRecord",
    "ExecutionSelection",
    "ExecutionStorageBlockedError",
    "ObjectiveCoordination",
    "OperationRecord",
    "OperationResources",
    "OwnedWorkLaunch",
    "RecordVersion",
    "RepairCheckpoint",
    "RepairOperationRecord",
    "RepairSaveRequest",
    "RestartCheckpoint",
    "STORAGE_CONTENTION",
    "TaskExecutionSelections",
    "WORK_HISTORY_OPERATIONS",
    "WORK_HISTORY_OUTCOMES",
    "WorkAttemptCompletion",
    "WorkAttemptProcess",
    "WorkAttemptQueueWait",
    "WorkAttemptRequest",
    "WorkAttemptReviewDetails",
    "WorkAttemptWaitingReason",
    "WorkDecision",
    "WorkDecisionListQuery",
    "WorkDecisionResume",
    "WorkDefinitionContent",
    "WorkDispatchHead",
    "WorkHandoffAccess",
    "WorkHistoryAppendResult",
    "WorkHistoryEntry",
    "WorkHistoryEvent",
    "WorkHistoryOperation",
    "WorkHistoryOutcome",
    "WorkHistoryPage",
    "WorkHistoryTarget",
    "WorkInterruptionCleanup",
    "WorkInterruptionTarget",
    "WorkObjectiveContinuation",
    "WorkObjectivePage",
    "WorkObjectiveProgress",
    "WorkObjectiveTarget",
    "WorkRequester",
    "WorkServerOwner",
    "WorkTaskPage",
    "admitAuthorizedWorkAttempt",
    "advanceAuthorizedWorkObjective",
    "answerAuthorizedWorkDecision",
    "appendWorkHistory",
    "applyAuthorizedWorkDecision",
    "applyResourceCleanup",
    "applyResourceEvent",
    "cancelAuthorizedWorkAttempt",
    "classifyWorkProcess",
    "closeAuthorizedWorkDecision",
    "completeDockerOperationRecord",
    "confirmWorkDockerUnissuedPhase",
    "containsRecognizedSecretMaterial",
    "containsRecognizedSecretPathSegment",
    "containsRecognizedSecretScope",
    "containsRecognizedSecretText",
    "createAuthorizedWorkDefinition",
    "createAuthorizedWorkWorkspace",
    "createLocalPrincipalId",
    "deleteAuthorizedWorkDefinition",
    "deleteAuthorizedWorkWorkspace",
    "endAuthorizedWorkObjective",
    "inspectWorkDockerRestartScope",
    "isRepairCheckpointSettled",
    "isRepairDisposalSettled",
    "isResourceId",
    "isStorageContention",
    "isWorkAttemptWaitingReason",
    "isWorkspaceDisplayName",
    "listAuthorizedWorkDecisions",
    "listAuthorizedWorkHistory",
    "listAuthorizedWorkObjectives",
    "listAuthorizedWorkTasks",
    "listAuthorizedWorkspaces",
    "observeAuthorizedWorkspaceRegistration",
    "observeDockerOperationRecord",
    "observeDockerSettlement",
    "observeWorkHostRecord",
    "observeWorkMaintenanceStorage",
    "parseDockerTaskRecoveryId",
    "planWorkDockerRecovery",
    "prepareAuthorizedWorkHandoff",
    "prepareAuthorizedWorkObjectiveResume",
    "prepareDockerSettlement",
    "prepareWorkMaintenanceStorage",
    "publishPausedWorkReviewDecision",
    "readAuthorizedWorkDecision",
    "readAuthorizedWorkDefinition",
    "readAuthorizedWorkObjectiveContinuation",
    "readAuthorizedWorkObjectiveDetail",
    "readAuthorizedWorkObjectiveProgress",
    "readExecutionStorageBinding",
    "readInterruptedWorkDockerReference",
    "readWorkAttemptDetail",
    "readWorkAttemptState",
    "readWorkDispatchHead",
    "readWorkDockerRecovery",
    "readWorkDockerRepair",
    "readWorkDockerRepairRecovery",
    "readWorkHostDockerClosure",
    "readWorkHostRecovery",
    "readWorkInterruptionTarget",
    "readWorkWriteRecovery",
    "reconcileInterruptedWorkLaunch",
    "recoverDirectWorkInitialization",
    "registerAuthorizedWorkDecision",
    "registerDockerOperation",
    "renameAuthorizedWorkWorkspace",
    "resumeWorkDockerRepair",
    "resumeWorkDockerResourceRecovery",
    "resumeWorkDockerRestartCheckpoint",
    "resumeWorkDockerUnissuedRecovery",
    "resumeWorkHostTerminalRecord",
    "retireCompletedWorkRecords",
    "retryWhile",
    "runAuthorizedWorkWorkspaceMutation",
    "sameWorkAttemptProcess",
    "saveDockerOperationCheckpoint",
    "saveDockerOperationNotIssued",
    "saveVerifiedDockerHomeRelease",
    "saveWorkDockerRepair",
    "saveWorkDockerResourceRecovery",
    "saveWorkDockerRestartCheckpoint",
    "saveWorkDockerUnissuedRecovery",
    "saveWorkHostRecord",
    "scanOwnedWorkLaunches",
    "scanWorkAttemptProcesses",
    "setAuthorizedWorkObjectivePaused",
    "settleInterruptedWorkAttemptRecovery",
    "settleWorkDockerRecovery",
    "updateAuthorizedWorkDefinition",
    "validateResourceBook",
    "waitForWorkTimer",
    "workAttemptExecutionFailureReasons",
  ]);
  const metadata = JSON.parse(
    fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(metadata.exports, { ".": "./src/index.ts" });
});

/**
 * srcのDirectoryはCapability-firstかつ二階層以内に保つを検証する。
 *
 * @responsibility srcのDirectoryはCapability-firstかつ二階層以内に保つの合否判定を所有する。
 * @trace RCM-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus srcのDirectoryはCapability-firstかつ二階層以内に保つの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-014=Direct Boundary: crdd-domain-library Test Source→対象契約
 */
test("srcのDirectoryはCapability-firstかつ二階層以内に保つ", () => {
  const sourceRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../src",
  );
  const prohibitedNames = new Set(["common", "helpers", "internal", "utils"]);
  const violations: string[] = [];
  const files: string[] = [];
  const visit = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      const relativePath = path
        .relative(sourceRoot, target)
        .replaceAll("\\", "/");
      if (!entry.isDirectory()) {
        files.push(relativePath);
        continue;
      }
      const depth = relativePath.split("/").length;
      if (depth > 2 || prohibitedNames.has(entry.name))
        violations.push(relativePath);
      visit(target);
    }
  };
  visit(sourceRoot);
  assert.deepEqual(violations, []);
  const layout = {
    attempt: [
      "continuation",
      "crud",
      "delivery",
      "handoff",
      "interruption",
      "observation",
      "query",
      "settlement",
      "transition",
      "types",
      "validation",
    ],
    decision: ["crud"],
    definition: ["actions", "crud", "types", "write"],
    disclosure: ["secret"],
    history: ["crud", "types", "validation"],
    objective: [
      "control",
      "coordination",
      "crud",
      "deletion",
      "graph",
      "member-creation",
      "membership",
      "query",
      "record",
    ],
    recovery: [
      "completion-reasons",
      "docker-home",
      "docker-repair",
      "docker-restart-admission",
      "host-record",
      "repair",
      "technical-retention",
      "transition",
      "types",
      "validation",
      "work-write",
    ],
    store: [
      "access",
      "blocked-error",
      "capability",
      "codec",
      "layout",
      "lock",
      "observation",
      "outcome",
      "read-retention",
      "records",
      "recovery-record-name",
      "retry",
      "value",
    ],
    task: ["crud", "record", "selection"],
    workspace: ["crud", "identity", "prepare", "queue"],
  };
  assert.deepEqual(
    files.sort(),
    [
      "index.ts",
      ...Object.entries(layout).flatMap(([owner, names]) =>
        names.map((name) => `${owner}/${name}.ts`),
      ),
    ].sort(),
  );
});
