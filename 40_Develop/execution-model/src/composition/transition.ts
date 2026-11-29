/**
 * 統合実行Stateの解析・候補組込み・遷移検査・同版投影を所有する。
 * @responsibility 局所モデルの意味計算を各Ownerへ委譲し、同版の改訂・参照・対象外保全を検査する。
 * @trace ARCH-000008
 */
import { createHash } from "node:crypto";
import { types } from "node:util";
import {
  applyResourceCleanup,
  applyResourceEvent,
} from "../attempt/transition.ts";
import { validateResourceBookTransition } from "../attempt/validation.ts";
import type {
  ExecutionOperationRecord,
  HostOperationRecord,
  OperationResources,
  RepairOperationRecord,
} from "../attempt/types.ts";
import {
  areTaskResourcesSettled,
  indexOperationHosts,
  inspectExecutionState,
  readOperationHost,
  authenticationClosureEvidence,
  createEnvironmentRepairDisposalCheckpoint,
  decodeEnvironmentRepairDisposalCheckpoint,
  decodeHostOperation,
  isDockerRestartCheckpointSettled,
  isRepairCheckpointSettled,
  operationNonce,
  parseDockerTaskRecoveryId,
  prepareEnvironmentRepairSessionCheckpoint,
  repairCanComplete,
  repairCanSummarize,
  repairRetentionMatchesCheckpoint,
  validRepairOperation,
  validRepairRetentionReceipt,
} from "../attempt/validation.ts";
import {
  validHostOperationTransition,
  validateEnvironmentRepairDisposalTransition,
  validateOperationTransitions,
} from "../attempt/transition.ts";
import {
  blockerAppliesToQueue,
  projectDecisionHistory,
  validateDecisionCollections,
  validateDecisionRetirement,
  validateDecisionSnapshotTransition,
} from "../decision/validation.ts";
import {
  prepareHistorySummary,
  operationHistoryLine,
  copyHistoryBytes,
  historyLineBytes,
  operationSummaryBytes,
  prepareHistoryPublication,
  repairHistoryLineBytes,
  repairSummaryBytes,
  retainHistoryRows,
} from "../history/records.ts";
import type { HistoryRetentionReferences } from "../history/types.ts";
import { decodeHistoryRows, historyRow } from "../history/validation.ts";
import {
  hashExecutionPlanDefinition,
  hashExecutionProjectDefinition,
  projectPlanDefinition,
  inspectCompletePlanDefinition,
  inspectExecutionProjectDefinition,
} from "../objective/validation.ts";
import type {
  ProjectTaskRecord,
  ProjectTaskRecoveryObligation,
} from "../task/types.ts";
import { validQueueEntry, validState } from "../task/validation.ts";
import { associateTaskOperations } from "../task/transition.ts";
import {
  retainsWorkspaceMergeReceipts,
  validWorkspaceMergeReceiptRecord,
  validWorkspace,
} from "../workspace/validation.ts";
import type {
  ExecutionStateSnapshot,
  ExecutionPlanVersion,
  ExecutionStoredManagedProject,
  ProjectDefinition,
  ProjectExecutionState,
  Snapshot,
  StoredTask,
  ManagedExecution,
  TaskSettlementFact,
} from "./types.ts";
import type { LeaseEvidenceEnvelope } from "../lease/types.ts";
import {
  validLeaseEvidence,
  hashStateText,
  leaseAcquisitionRecoveryId,
  encodeStateValue,
  hasExecutionStateRecordKeys,
  isSha256Hex,
  validId,
  isStateObject,
  hasStateKeys,
  HASH,
} from "./validation.ts";
import { PROJECT_SNAPSHOT_SCHEMA, STORAGE_CONTRACT } from "./types.ts";
/**
 * 保存Bufferを一意なJSON値として安全に復号する。
 * @responsibility intrinsic Buffer境界、UTF-8、深度と正規encodingを検査する。
 * @trace ARCH-000008
 * @input input: 未信頼のBuffer候補。
 * @returns 不変JSON値と本文Hash、又はnull。意味Schemaは呼出し側が検査する。
 * @precondition N/A: 任意の入力を拒否可能な境界として扱う。
 * @postcondition Proxyや入力側のlength Getterを評価せず一意byte形式だけを受理する。
 * @effect N/A: メモリ内の復号だけ。
 * @failure 不正Buffer、UTF-8、JSON、深度超過、非正規encodingはnull。
 * @invariant Propertyの重複や順序差を黙って正規化しない。
 * @boundary Buffer byte列と意味検証前のJSON値。
 * @security 本文を実資源不存在、所有権または処置許可へ昇格しない。
 * @concurrency N/A: 保存や共有状態更新を行わない。
 */
export function decodeExecutionStateBytes(input: unknown) {
  try {
    if (types.isProxy(input) || !Buffer.isBuffer(input)) return null;
    const intrinsic = Object.getPrototypeOf(Uint8Array.prototype);
    const length = Object.getOwnPropertyDescriptor(
      intrinsic,
      "byteLength",
    )?.get?.call(input);
    if (!Number.isSafeInteger(length) || length === 0) return null;
    const buffer = Object.getOwnPropertyDescriptor(
      intrinsic,
      "buffer",
    )?.get?.call(input);
    const offset = Object.getOwnPropertyDescriptor(
      intrinsic,
      "byteOffset",
    )?.get?.call(input);
    const bytes = Buffer.from(new Uint8Array(buffer, offset, length));
    const text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    const parsed = JSON.parse(text, (_key, value) =>
      value && typeof value === "object" ? Object.freeze(value) : value,
    );
    if (`${encodeStateValue(parsed)}\n` !== text) return null;
    return Object.freeze({
      value: parsed as unknown,
      payloadSha256: createHash("sha256").update(bytes).digest("hex"),
    });
  } catch {
    return null;
  }
}

/**
 * 検証済みSnapshotからProjectの現在値だけを投影する。
 * @responsibility 既存のSchema・ID共同検査と不存在のnullを維持する。
 * @trace ARCH-000004、ARCH-000008
 * @input current: 同じ保存Ownerが読み直したSnapshot、projectId: 照会ID。
 * @returns 既存結果封筒の変更候補又は投影、拒否時は元の固定理由。
 * @precondition 同じ短期保存Ownerがfresh SnapshotとRepository結合を検証している。
 * @postcondition 入力と対象外区画を変更しない。
 * @effect N/A: メモリ内の値操作だけ。
 * @failure 不正Schemaを先に拒否し、有効Schemaの不正IDはID不正理由を返す。
 * @invariant 候補のcompletedを耐久保存・認可・実資源終了の証明へ読み替えない。
 * @boundary Coordinator専用メモリ投影と、別Ownerが持つ単一Writer。
 * @security 値はAuthorityではなく、保存Ownerや任意callbackを公開しない。
 * @concurrency 保存CASと現在Owner再確認・解放は既存Writerが行う。
 */

export function projectCurrentState(
  current: Snapshot,
  projectId: string,
  queueId?: string,
) {
  if (
    current.schema !== PROJECT_SNAPSHOT_SCHEMA ||
    !validId(projectId) ||
    (queueId !== undefined && !validId(queueId))
  )
    return Object.freeze({
      status: "blocked" as const,
      reason:
        current.schema !== PROJECT_SNAPSHOT_SCHEMA
          ? "coordinator_snapshot_schema_invalid"
          : "coordinator_state_identity_invalid",
      value: null,
      manualRecoveryRequired: false,
      recoveryId: null,
    });
  const matching = current.projects.filter(
    (item) =>
      item.projectId === projectId &&
      (queueId === undefined || item.queueId === queueId),
  );
  if (matching.length > 1)
    return Object.freeze({
      status: "blocked" as const,
      reason: "coordinator_state_identity_invalid" as const,
      value: null,
      manualRecoveryRequired: false,
      recoveryId: null,
    });
  return Object.freeze({
    status: "completed" as const,
    reason: "coordinator_state_observed",
    value: {
      next: null,
      value: matching[0] ?? null,
    },
  });
}

/**
 * 二組四観測を同じauth unknownへだけ保存する候補を導出する。
 * @responsibility 元結果・他資源・他操作を保持し、専用Writerの固定候補を作る。
 * @trace ARCH-000008
 * @input currentBytes、recoveryId、observationsValue、repositoryBinding: 元本文と専用観測。
 * @returns 専用次版、同値本文、または不正入力のnull。
 * @precondition 呼出し側が実観測と生成源の終端を確認している。
 * @postcondition 候補だけでは保存や限定終了を許可しない。
 * @effect N/A: 同期値変換だけ。
 * @failure 欠測・一回観測・観測不明・限定条件差はnull。
 * @invariant 過去request unknown・一次失敗・元結果を保持する。
 * @boundary 専用回収Ownerと物理Writer。
 * @security 通常resource／cleanup候補からこの辺を生成しない。
 * @concurrency 元版Hashは既存previousとCASへ結合する。
 */
export function prepareAuthenticationUnknownClosureSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  observationsValue: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    if (
      !current ||
      typeof recoveryId !== "string" ||
      encodeStateValue(observationsValue) !==
        encodeStateValue([
          { round: 1, name: "absent", name_label: "absent" },
          { round: 2, name: "absent", name_label: "absent" },
        ])
    )
      return null;
    const operation = current.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    if (!operation) return null;
    const hash = authenticationClosureEvidence(operation);
    if (!hash) return null;
    if (areTaskResourcesSettled(operation))
      return Buffer.from(currentBytes as Buffer);
    const next = {
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
      operations: current.snapshot.operations.map((item) =>
        item !== operation
          ? item
          : {
              ...operation,
              resources: operation.resources && {
                ...operation.resources,
                checkpoints: operation.resources.checkpoints.map((resource) =>
                  resource.key !== "create_subscription_auth_probe"
                    ? resource
                    : {
                        ...resource,
                        observation: "absent",
                        absenceEvidenceSha256: hash,
                      },
                ),
              },
            },
      ),
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(currentBytes, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 一回確定した操作Identityを最新Snapshotの次版へ追加する。
 * @responsibility 初回checkpointと元版Hashを構成し、既存操作・回復・搬送を保持する。
 * @trace ARCH-000008
 * @input currentBytes: 確認済み元本文または初回null、identityJson: 確定基本情報、repositoryBinding: 検証済み結合。
 * @returns 構造と遷移を検査した次版のbyte列、またはnull。
 * @precondition 呼出し元がHome Leaseを保持し、初期Hostと操作Ownerを確認している。
 * @postcondition 同じIdentityを再追加せず、他操作の現在値を変更しない。
 * @effect N/A: メモリ内の候補構築だけ。保存・Host遷移・Docker要求は発行しない。
 * @failure 不正本文、重複Identity、上限または元版不一致はnull。
 * @invariant null元版は初回Authorityを意味せず、Writerで新品領域を別確認する。
 * @boundary 固定Operation情報とRepository現在Snapshot。
 * @security JSONからAuthorityを発行せず、秘密や追加Pathを生成しない。
 * @concurrency 元版Hashを保持し、競合時に盲目的な再試行をしない。
 */
export function prepareStateOperationSnapshot(
  currentBytes: unknown,
  identityJson: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    if (typeof identityJson !== "string" || !isSha256Hex(repositoryBinding))
      return null;
    const current =
      currentBytes === null
        ? null
        : decodeStateSnapshot(currentBytes, repositoryBinding);
    if (currentBytes !== null && !current) return null;
    const identity = JSON.parse(identityJson);
    const identitySha256 = createHash("sha256")
      .update(identityJson, "utf8")
      .digest("hex");
    const recoveryId = `docker-task.${identity.stableLogicalHomeBindingHash}.${identity.operationNonce}.${identitySha256}`;
    const operation: ExecutionOperationRecord = {
      kind: "docker_task",
      dockerRestart: null,
      identityJson,
      identitySha256,
      recoveryId,
      phase: "executing",
      resources: null,
      lease: "held",
      execution: {
        providerStart: "not_started",
        externalSend: "not_issued",
        sharedWrite: "not_issued",
        ownerEffect: "active",
        workspaceReusable: false,
      },
      primaryFailure: null,
      outcome: null,
      summarySha256: null,
      history: null,
    };
    if (
      current?.snapshot.operations.some(
        (item) => item.kind === "docker_repair" && item.phase !== "terminal",
      )
    )
      return null;
    const operations = [...(current?.snapshot.operations ?? []), operation];
    operations.sort((left, right) => {
      const a = operationNonce(left);
      const b = operationNonce(right);
      return a < b ? -1 : a > b ? 1 : 0;
    });
    const next: ExecutionStateSnapshot = {
      ...(current?.snapshot ?? EMPTY_EXECUTION_TASK_SECTIONS),
      schema: EXECUTION_STATE_SCHEMA,
      revision: (current?.snapshot.revision ?? 0) + 1,
      previous: current
        ? {
            revision: current.snapshot.revision,
            payloadSha256: current.payloadSha256,
          }
        : null,
      repositoryBinding,
      operations,
      projects: current?.snapshot.projects ?? [],
      managedExecutions: current
        ? associateTaskOperations(current.snapshot, operations)
        : [],
      unresolvedRecoveries: current?.snapshot.unresolvedRecoveries ?? [],
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(currentBytes, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * Hostの一操作だけを既存Stateへ組み込む候補を作る。
 * @responsibility 初回Intent・同値再送・単調なReceipt更新と対象外保全を接続する。
 * @trace ARCH-000008
 * @boundary 候補は保存・実作成・回収許可ではなく、物理Writerが元本文を再照合する。
 */
export function prepareStateHostOperationSnapshot(
  before: Buffer | null,
  value: unknown,
  repositoryBinding: string,
): Buffer | null {
  try {
    if (!isSha256Hex(repositoryBinding)) return null;
    const operation = decodeHostOperation(value);
    const current =
      before === null ? null : decodeStateSnapshot(before, repositoryBinding);
    if (!operation || (before !== null && !current)) return null;
    const prior = current?.snapshot.operations.find(
      (item) => item.recoveryId === operation.recoveryId,
    );
    if (!validHostOperationTransition(prior ?? null, operation)) return null;
    if (prior && encodeStateValue(prior) === encodeStateValue(operation))
      return Buffer.from(before as Buffer);
    const operations = [
      ...(current?.snapshot.operations.filter(
        (item) => item.recoveryId !== operation.recoveryId,
      ) ?? []),
      operation,
    ];
    operations.sort((a, b) =>
      operationNonce(a) < operationNonce(b)
        ? -1
        : operationNonce(a) > operationNonce(b)
          ? 1
          : 0,
    );
    const next = {
      ...(current?.snapshot ?? EMPTY_EXECUTION_TASK_SECTIONS),
      schema: EXECUTION_STATE_SCHEMA,
      revision: (current?.snapshot.revision ?? 0) + 1,
      previous: current
        ? {
            revision: current.snapshot.revision,
            payloadSha256: current.payloadSha256,
          }
        : null,
      repositoryBinding,
      operations,
      projects: current?.snapshot.projects ?? [],
      managedExecutions: current?.snapshot.managedExecutions ?? [],
      unresolvedRecoveries: current?.snapshot.unresolvedRecoveries ?? [],
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(before, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 修復Identityを同じ現在状態へ追加する候補を構成する。
 * @responsibility Task fieldを作らず、既存全操作と参照を保存する。
 * @trace ARCH-000008
 * @input currentBytes: 元版または初回null、identityJson: 修復固定情報、repositoryBinding: 現在結合。
 * @returns 最新v2の次版、またはnull。
 * @precondition 物理Ownerが現在Root・利用者・操作Scopeを別に確認する。
 * @postcondition 同じRepository内の未終了修復は一つだけ。
 * @effect N/A: 候補生成のみ。
 * @failure 旧Schema、Identity不正、衝突、重複修復はnull。
 * @invariant 候補から処置・排他Authorityを生成しない。
 * @boundary 修復の不変情報と現在Snapshot。
 * @security Provider・Home・任意Pathを補完しない。
 * @concurrency 元版Hashへ結合し、保存側で競合照合する。
 */
export function prepareStateRepairSnapshot(
  currentBytes: unknown,
  identityJson: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    if (typeof identityJson !== "string" || !isSha256Hex(repositoryBinding))
      return null;
    const current =
      currentBytes === null
        ? null
        : decodeStateSnapshot(currentBytes, repositoryBinding);
    if (currentBytes !== null && !current) return null;
    const identity = JSON.parse(identityJson);
    const hash = createHash("sha256")
      .update(identityJson, "utf8")
      .digest("hex");
    const operation: RepairOperationRecord = {
      kind: "docker_repair",
      identityJson,
      identitySha256: hash,
      recoveryId: `docker-repair.${identity.operationNonce}.${hash}`,
      phase: "repairing",
      checkpoint: null,
      disposition: "not_applicable",
      disposal: null,
      primaryFailure: null,
      outcome: null,
      summarySha256: null,
      history: null,
    };
    if (!validRepairOperation(operation, repositoryBinding as string))
      return null;
    const operations = [
      ...(current?.snapshot.operations ?? []),
      operation,
    ].sort((a, b) =>
      operationNonce(a) < operationNonce(b)
        ? -1
        : operationNonce(a) > operationNonce(b)
          ? 1
          : 0,
    );
    const next = {
      ...(current?.snapshot ?? EMPTY_EXECUTION_TASK_SECTIONS),
      schema: EXECUTION_STATE_SCHEMA,
      revision: (current?.snapshot.revision ?? 0) + 1,
      previous: current
        ? {
            revision: current.snapshot.revision,
            payloadSha256: current.payloadSha256,
          }
        : null,
      repositoryBinding,
      operations,
      unresolvedRecoveries: current?.snapshot.unresolvedRecoveries ?? [],
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(currentBytes, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 一修復の技術値と上位状態だけを元版へ結合する。
 * @responsibility 他Task／修復・履歴・配送を変更しない。
 * @trace ARCH-000008
 * @input currentBytes: 元版、recoveryId: exact参照、update: 修復可変五field、repositoryBinding: 現在結合。
 * @returns 検査済み次版、またはnull。
 * @precondition 実Writerが観測・保持判断の根拠を確認する。
 * @postcondition Identity・回復ID・対象外全文を保持する。
 * @effect N/A: 値検査と候補生成だけ。
 * @failure 余剰field、別kind、巻戻し・順序違反はnull。
 * @invariant 保存候補は実処置や人間判断の証明ではない。
 * @boundary 技術通知と現在状態の更新。
 * @security 任意SnapshotやTask fieldの更新を受け付けない。
 * @concurrency 元版・revision・Hashを固定する。
 */
export function prepareStateRepairCheckpointSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  update: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    if (!current) return null;
    const value = JSON.parse(encodeStateValue(update));
    if (
      !hasExecutionStateRecordKeys(value, [
        "phase",
        "checkpoint",
        "disposition",
        "primaryFailure",
        "outcome",
      ])
    )
      return null;
    const target = current.snapshot.operations.find(
      (item): item is RepairOperationRecord =>
        item.kind === "docker_repair" && item.recoveryId === recoveryId,
    );
    if (!target) return null;
    const next = {
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
      operations: current.snapshot.operations.map((item) =>
        item === target ? { ...item, ...value } : item,
      ),
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(currentBytes, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 同じ未終端修復の新しい補助子取得を次版へ結合する。
 * @responsibility 回収済みの旧呼出しと新呼出しの回収義務を分ける。
 * @trace ARCH-000008
 * @input currentBytes: 元版、recoveryId: exact修復参照、repositoryBinding: 現在結合。
 * @returns cleanupだけpendingへ変えた次版、またはnull。
 * @precondition 実Ownerが同じ主体・Scopeと新Native子の取得を別途確認する。
 * @postcondition 元の一次失敗・確定結果・他操作を変更しない。
 * @effect N/A: 純粋な保存候補生成。
 * @failure 未回収、回収失敗、終端済み、一次失敗あり、別IDはnull。
 * @invariant unknownを新取得で成功へ変えず、通常遷移を緩めない。
 * @boundary 値候補と物理Writer／実Native Session。
 * @security 戻り値は取得・処置・保存の許可ではない。
 * @concurrency 元版HashとRevisionを維持し、Writerで再照合する。
 */
export function prepareStateRepairSessionSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    if (!current || typeof recoveryId !== "string") return null;
    const target = current.snapshot.operations.find(
      (item): item is RepairOperationRecord =>
        item.kind === "docker_repair" && item.recoveryId === recoveryId,
    );
    if (
      target?.phase !== "repairing" ||
      target.primaryFailure !== null ||
      target.outcome !== null
    )
      return null;
    const checkpoint = prepareEnvironmentRepairSessionCheckpoint(
      target.checkpoint,
    );
    if (checkpoint === null) return null;
    const next = {
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
      operations: current.snapshot.operations.map((item) =>
        item === target ? { ...item, checkpoint } : item,
      ),
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransitionValue(
      currentBytes,
      bytes,
      repositoryBinding,
      recoveryId,
    )
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 未出版の保持判断待ちへ期限と用途別照合値を一度だけ結合する。
 * @responsibility 期限付き引渡し候補だけを専用保存から導入する。
 * @trace ARCH-000008
 * @input currentBytes: 正規元版、recoveryId: exact参照、receipt: 時刻と三用途、repositoryBinding: 現在結合。
 * @returns 一改訂の完全候補、または拒否のnull。
 * @precondition fresh読取り・明示保持・物理Ownerは呼出し元が確認する。
 * @postcondition 元結果・技術checkpoint・他操作・参照・配送は全文維持する。
 * @effect N/A: 純粋値だけ。物理保存は既存専用Writerが所有する。
 * @failure 既出版・既保持・時刻不正・用途差・非正規元版はnull。
 * @invariant 新しい保持期限を再入場や現在時計から補完しない。
 * @boundary 純粋引渡し候補と既存専用Writer。
 * @security 一般更新の許可集合を拡張しない。
 * @concurrency 元本文と版は物理保存時に別に再確認する。
 */
export function prepareStateRepairRetentionHandoffSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  receipt: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    const target = current?.snapshot.operations.find(
      (operation): operation is RepairOperationRecord =>
        operation.kind === "docker_repair" &&
        operation.recoveryId === recoveryId,
    );
    const captured = JSON.parse(encodeStateValue(receipt));
    if (
      !current ||
      !target ||
      !Buffer.isBuffer(currentBytes) ||
      !currentBytes.equals(
        Buffer.from(`${encodeStateValue(current.snapshot)}\n`),
      ) ||
      target.summarySha256 !== null ||
      target.history !== null ||
      target.phase !== "awaiting_disposition" ||
      target.disposition !== "pending_human_decision" ||
      target.disposal !== null ||
      target.outcome?.status !== "recovered" ||
      target.primaryFailure !== null ||
      Object.hasOwn(target, "retention") ||
      !validRepairRetentionReceipt(captured) ||
      !target.checkpoint ||
      target.checkpoint.stale !== "retained" ||
      target.checkpoint.engine !== "ready" ||
      target.checkpoint.hostSafety !== "safe" ||
      target.checkpoint.cleanup !== "confirmed" ||
      target.checkpoint.cleanupFailure !== null ||
      !isRepairCheckpointSettled(target.checkpoint) ||
      !repairRetentionMatchesCheckpoint(captured, target.checkpoint)
    )
      return null;
    const bytes = Buffer.from(
      `${encodeStateValue({
        ...current.snapshot,
        revision: current.snapshot.revision + 1,
        previous: {
          revision: current.snapshot.revision,
          payloadSha256: current.payloadSha256,
        },
        operations: current.snapshot.operations.map((operation) =>
          operation.recoveryId === recoveryId
            ? {
                ...operation,
                phase: "settling",
                disposition: "retained_by_human_decision",
                retention: captured,
              }
            : operation,
        ),
      })}\n`,
    );
    return decodeStateSnapshot(bytes, repositoryBinding) ? bytes : null;
  } catch {
    return null;
  }
}

/**
 * 保持引渡し候補を元版から全文再導出する。
 * @responsibility 専用候補へ他操作や余剰更新を混入させない。
 * @trace ARCH-000008
 * @input currentBytes: 元版、nextBytes: 候補、recoveryId: exact参照、repositoryBinding: 結合。
 * @returns 元版から同じreceiptを再導出した完全一致だけtrue。
 * @precondition fresh読取り・Owner・物理保存は別の責務。
 * @postcondition 一般Writerからのreceipt導入を許可しない。
 * @effect N/A: 同期の値検査だけ。
 * @failure 別ID・余剰変更・非正規本文・既出版はfalse。
 * @invariant trueを実保存・引渡し・削除許可と同一視しない。
 * @boundary 専用純粋候補と既存専用Writer境界。
 * @security 保存JSONから人間承認を復元しない。
 * @concurrency 元版の再観測は物理Writerが所有する。
 */
export function validateStateRepairRetentionHandoffTransition(
  currentBytes: unknown,
  nextBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): boolean {
  const next = decodeStateSnapshot(nextBytes, repositoryBinding);
  const target = next?.snapshot.operations.find(
    (operation): operation is RepairOperationRecord =>
      operation.kind === "docker_repair" && operation.recoveryId === recoveryId,
  );
  if (!target?.retention || !Buffer.isBuffer(nextBytes)) return false;
  return (
    prepareStateRepairRetentionHandoffSnapshot(
      currentBytes,
      recoveryId,
      target.retention,
      repositoryBinding,
    )?.equals(nextBytes) === true
  );
}

/**
 * fresh再入場の完全候補を元版から独立に再導出して照合する。
 * @responsibility 専用更新へ他field変更を混入させない。
 * @trace ARCH-000008
 * @input currentBytes: 元版、nextBytes: 保存候補、recoveryId: exact参照、repositoryBinding: 結合。
 * @returns 再導出したcanonical bytesと一致する場合だけtrue。
 * @precondition Writerが真正Ownerと現在Native取得を別途確認する。
 * @postcondition 通常Writerの更新許可を拡大しない。
 * @effect N/A: メモリ検査のみ。
 * @failure 不正元版、別ID、余分変更、非canonical候補はfalse。
 * @invariant cleanup以外の操作内容・参照・結果を保全する。
 * @boundary 専用候補と物理保存。
 * @security trueはAuthorityや実Session取得の証明ではない。
 * @concurrency N/A: 排他・元版再観測は保存Owner。
 */
export function validateStateRepairSessionTransition(
  currentBytes: unknown,
  nextBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): boolean {
  const expected = prepareStateRepairSessionSnapshot(
    currentBytes,
    recoveryId,
    repositoryBinding,
  );
  return (
    expected !== null &&
    Buffer.isBuffer(nextBytes) &&
    expected.equals(nextBytes)
  );
}

/**
 * 未出版の保持判断待ちから通常回収の判断だけを確定する。
 * @responsibility 元修復結果を変更せず、後続進捗の初期値を同じ操作へ結合する。
 * @trace ARCH-000008
 * @input currentBytes: 正規元版、recoveryId: exact対象、decidedAt: UTC判断時刻、repositoryBinding: 現在結合。
 * @returns 判断と初期進捗だけを追加した次版、またはnull。
 * @precondition 実Ownerと採用済み回収方針は保存側で確認する。
 * @postcondition 元checkpoint・結果・失敗・他操作・参照・配送を全文保持する。
 * @effect N/A: 純粋な候補生成だけ。
 * @failure 未完了、既保持、既出版、別ID、非正規元版・時刻はnull。
 * @invariant 各用途の削除意図はまだ未保存であり、物理処置を許可しない。
 * @boundary 上位の回収判断と専用Writerへ渡す値候補。
 * @security 通常checkpoint更新からこの判断を偽装できない。
 * @concurrency 元版Hash・改訂を固定し、物理保存は別途CASする。
 */
export function prepareStateRepairDisposalDecisionSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  decidedAt: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  if (
    !current ||
    !Buffer.isBuffer(currentBytes) ||
    !currentBytes.equals(
      Buffer.from(`${encodeStateValue(current.snapshot)}\n`),
    ) ||
    typeof recoveryId !== "string" ||
    typeof decidedAt !== "string" ||
    !Number.isFinite(Date.parse(decidedAt)) ||
    new Date(decidedAt).toISOString() !== decidedAt
  )
    return null;
  const targets = current.snapshot.operations.filter(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  const target = targets[0];
  if (
    targets.length !== 1 ||
    !target ||
    target.phase !== "awaiting_disposition" ||
    target.disposition !== "pending_human_decision" ||
    target.disposal !== null ||
    target.summarySha256 !== null ||
    target.history !== null ||
    target.outcome?.status !== "recovered" ||
    target.primaryFailure !== null ||
    target.checkpoint?.stale !== "retained" ||
    target.checkpoint.engine !== "ready" ||
    target.checkpoint.hostSafety !== "safe" ||
    target.checkpoint.cleanup !== "confirmed" ||
    target.checkpoint.cleanupFailure !== null ||
    !isRepairCheckpointSettled(target.checkpoint)
  )
    return null;
  const next = {
    ...current.snapshot,
    revision: current.snapshot.revision + 1,
    previous: {
      revision: current.snapshot.revision,
      payloadSha256: current.payloadSha256,
    },
    operations: current.snapshot.operations.map((item) =>
      item === target
        ? {
            ...item,
            phase: "settling",
            disposition: "discard",
            disposal: {
              decidedAt,
              checkpoint: createEnvironmentRepairDisposalCheckpoint(),
            },
          }
        : item,
    ),
  };
  const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
  return decodeStateSnapshot(bytes, repositoryBinding) ? bytes : null;
}

/**
 * 同じ回収判断の一用途だけに単調な技術進捗を結合する。
 * @responsibility 元修復・判断時刻・履歴と別用途を変更しない。
 * @trace ARCH-000008
 * @input currentBytes: 正規元版、recoveryId: exact対象、purpose: 固定用途、checkpoint: 次の回収値、repositoryBinding: 結合。
 * @returns 検査済み次版。同値なら改訂しない元版bytes、拒否時null。
 * @precondition 実体・Owner・保存確認と処置順序はDriver／Writerが所有する。
 * @postcondition 要約確定後は同値も拒否し、元結果は全文維持する。
 * @effect N/A: メモリ内の候補生成だけ。
 * @failure 判断前、別ID、用途外変更、巻戻し、後続出版済みはnull。
 * @invariant 候補生成や同値返却は保存・不存在・Effect 0の実証ではない。
 * @boundary DIの値検査と既存現在状態。
 * @security 通常更新の許可集合を広げない。
 * @concurrency 元版CASと同値時の無書込み確認は物理Writerへ接続する。
 */
export function prepareStateRepairDisposalProgressSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  purpose: unknown,
  checkpoint: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const captured = decodeEnvironmentRepairDisposalCheckpoint(checkpoint);
  if (
    !current ||
    !captured ||
    !Buffer.isBuffer(currentBytes) ||
    !currentBytes.equals(
      Buffer.from(`${encodeStateValue(current.snapshot)}\n`),
    ) ||
    typeof recoveryId !== "string"
  )
    return null;
  const targets = current.snapshot.operations.filter(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  const target = targets[0];
  if (
    targets.length !== 1 ||
    !target ||
    target.phase !== "settling" ||
    target.disposition !== "discard" ||
    !target.disposal ||
    target.summarySha256 !== null ||
    target.history !== null ||
    !validateEnvironmentRepairDisposalTransition(
      target.disposal.checkpoint,
      captured,
      purpose,
    )
  )
    return null;
  if (
    encodeStateValue(target.disposal.checkpoint) === encodeStateValue(captured)
  )
    return Buffer.from(currentBytes);
  const next = {
    ...current.snapshot,
    revision: current.snapshot.revision + 1,
    previous: {
      revision: current.snapshot.revision,
      payloadSha256: current.payloadSha256,
    },
    operations: current.snapshot.operations.map((item) =>
      item === target
        ? {
            ...item,
            disposal: { ...target.disposal, checkpoint: captured },
          }
        : item,
    ),
  };
  const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
  return decodeStateSnapshot(bytes, repositoryBinding) ? bytes : null;
}

/**
 * 専用回収候補を元版から再導出して全文照合する。
 * @responsibility decisionと一用途progressを通常保存・任意Snapshotから分離する。
 * @trace ARCH-000008
 * @input currentBytes: 元版、nextBytes: 候補、recoveryId: exact参照、purpose: decisionまたは固定用途、repositoryBinding: 結合。
 * @returns 専用候補と正規bytesが完全一致する場合だけtrue。
 * @precondition 物理Owner・CAS・purposeと保存入口の結合はWriterが別に確認する。
 * @postcondition 候補に含まれる時刻以外の新しい判断情報を推測しない。
 * @effect N/A: メモリ内の値再導出だけ。
 * @failure 別対象、別用途、他field差、非正規候補はfalse。
 * @invariant 同値progressは元版bytesだけを許し、改訂を増やさない。
 * @boundary 専用候補と物理Writer／保存再入場。
 * @security trueは処置・実保存の許可ではない。
 * @concurrency 元版・候補の複製と再観測は物理保存側の責務。
 */
export function validateStateRepairDisposalTransition(
  currentBytes: unknown,
  nextBytes: unknown,
  recoveryId: unknown,
  purpose: unknown,
  repositoryBinding: unknown,
): boolean {
  const next = decodeStateSnapshot(nextBytes, repositoryBinding);
  const target = next?.snapshot.operations.find(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  if (!target?.disposal || !Buffer.isBuffer(nextBytes)) return false;
  const expected =
    purpose === "decision"
      ? prepareStateRepairDisposalDecisionSnapshot(
          currentBytes,
          recoveryId,
          target.disposal.decidedAt,
          repositoryBinding,
        )
      : prepareStateRepairDisposalProgressSnapshot(
          currentBytes,
          recoveryId,
          purpose,
          target.disposal.checkpoint,
          repositoryBinding,
        );
  return expected?.equals(nextBytes) === true;
}

/**
 * exact修復の保存途中本文を既存候補から再導出する。
 * @responsibility 出版可能なmetadataと技術再開の許可を分離する。
 * @trace ARCH-000008
 * @input currentBytes: 明示不存在または元版、pendingBytes: 短命候補、recoveryId: exact参照、repositoryBinding: 現在結合。
 * @returns 一意な出版種別と元版・候補の複製、またはnull。
 * @precondition 物理OwnerがRoot・実体・排他・markerを別に確認する。
 * @postcondition 新しい観測・処置・人間判断を生成しない。
 * @effect N/A: メモリ内の再導出だけ。
 * @failure 非canonical・別対象・非対象変更・複数解釈はnull。
 * @invariant 初回は単一の空Repairだけ、既出版同値は改訂不変。
 * @boundary pending metadataと物理Writer。
 * @security 結果はNative・Dockerの実行許可ではない。
 * @concurrency 元版と実体の再照合はWriterが行う。
 */
export function classifyRepairPublication(
  currentBytes: unknown,
  pendingBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
) {
  if (!Buffer.isBuffer(pendingBytes) || typeof recoveryId !== "string")
    return null;
  const next = decodeStateSnapshot(pendingBytes, repositoryBinding);
  const before =
    currentBytes === null
      ? null
      : decodeStateSnapshot(currentBytes, repositoryBinding);
  if (
    !next ||
    (currentBytes !== null && !before) ||
    !pendingBytes.equals(Buffer.from(`${encodeStateValue(next.snapshot)}\n`)) ||
    (before &&
      (!Buffer.isBuffer(currentBytes) ||
        !currentBytes.equals(
          Buffer.from(`${encodeStateValue(before.snapshot)}\n`),
        )))
  )
    return null;
  const targets = next.snapshot.operations.filter(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  if (targets.length !== 1) return null;
  const target = targets[0];
  if (!target) return null;
  const modes: (
    | "initial_publication"
    | "identity"
    | "checkpoint"
    | "session_begin"
    | "retention_handoff"
    | "disposal_decision"
    | "disposal_primary"
    | "disposal_failed"
    | "disposal_auxiliary"
    | "remove_pending"
  )[] = [];
  if (Buffer.isBuffer(currentBytes) && pendingBytes.equals(currentBytes))
    modes.push("remove_pending");
  else {
    const prior = before?.snapshot.operations.find(
      (item) => item.recoveryId === recoveryId,
    );
    if (!prior) {
      const expected = prepareStateRepairSnapshot(
        currentBytes,
        target.identityJson,
        repositoryBinding,
      );
      if (
        expected?.equals(pendingBytes) &&
        (before !== null ||
          (next.snapshot.operations.length === 1 &&
            next.snapshot.unresolvedRecoveries.length === 0))
      )
        modes.push(before ? "identity" : "initial_publication");
    } else if (prior.kind === "docker_repair") {
      const expected = prepareStateRepairCheckpointSnapshot(
        currentBytes,
        recoveryId,
        {
          phase: target.phase,
          checkpoint: target.checkpoint,
          disposition: target.disposition,
          primaryFailure: target.primaryFailure,
          outcome: target.outcome,
        },
        repositoryBinding,
      );
      if (expected?.equals(pendingBytes)) modes.push("checkpoint");
      if (
        validateStateRepairRetentionHandoffTransition(
          currentBytes,
          pendingBytes,
          recoveryId,
          repositoryBinding,
        )
      )
        modes.push("retention_handoff");
      if (
        prepareStateRepairSessionSnapshot(
          currentBytes,
          recoveryId,
          repositoryBinding,
        )?.equals(pendingBytes)
      )
        modes.push("session_begin");
      for (const purpose of [
        "decision",
        "primary",
        "failed",
        "auxiliary",
      ] as const) {
        if (
          validateStateRepairDisposalTransition(
            currentBytes,
            pendingBytes,
            recoveryId,
            purpose,
            repositoryBinding,
          )
        )
          modes.push(`disposal_${purpose}`);
      }
    }
  }
  if (modes.length !== 1 || !modes[0]) return null;
  return Object.freeze({
    mode: modes[0],
    before: Buffer.isBuffer(currentBytes) ? Buffer.from(currentBytes) : null,
    candidate: Buffer.from(pendingBytes),
  });
}

/**
 * 同じ回復参照の指定checkpointだけを次のSnapshotへ接続する。
 *
 * @responsibility 要求前・発行後・作成結果と現在観測の構造的な遷移を保存候補へ搬送する。
 * @trace ARCH-000008
 * @input currentBytes: 現在本文。recoveryId: exact参照。resourceValue: 完全評価。repositoryBinding: 検証済み結合。kind: 資源・Host・実行終端の固定種別。
 * @returns 遷移検査済みの次版byte列、またはnull。
 * @precondition 現在観測と要求の発行事実は呼出し側の実行境界で取得する。
 * @postcondition 指定したcheckpoint以外を保持し、一次失敗・確定結果の不許可更新を拒否する。
 * @effect N/A: 純粋な値変換だけ。保存やDocker要求を発行しない。
 * @failure 不正値・別参照・不正遷移・改訂上限をnullで拒否する。
 * @invariant unknownを成功や再発行許可に変換せず、既知の作成Identityを置換しない。
 * @boundary 実行境界の観測値と固定Snapshotの間。
 * @security 保存値から実資源不存在やAuthorityを推定しない。
 * @concurrency 元版相関を保持し、Writerで競合確認と排他を行う。
 */
function prepareStateOperationCheckpoint(
  currentBytes: unknown,
  recoveryId: unknown,
  resourceValue: unknown,
  repositoryBinding: unknown,
  kind: "resource" | "lifecycle" | "restart",
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    if (!current || typeof recoveryId !== "string") return null;
    const resource = JSON.parse(encodeStateValue(resourceValue));
    const operation = current.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    if (
      !operation ||
      (kind === "resource" &&
        !validateResourceBookTransition(operation.resources, resource)) ||
      (kind === "lifecycle" &&
        !hasExecutionStateRecordKeys(resource, [
          "phase",
          "lease",
          "execution",
          "primaryFailure",
          "outcome",
          "summarySha256",
        ]))
    )
      return null;
    if (
      kind === "lifecycle" &&
      resource.summarySha256 !== operation.summarySha256
    )
      return null;
    const next = {
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
      operations: current.snapshot.operations.map((item) =>
        item.kind !== "docker_task" || item !== operation
          ? item
          : {
              ...item,
              dockerRestart: kind === "restart" ? resource : item.dockerRestart,
              ...(kind === "lifecycle" ? resource : {}),
              resources: kind !== "resource" ? item.resources : resource,
            },
      ),
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(currentBytes, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 一資源の評価だけを次版へ搬送する。
 *
 * @responsibility 固定資源purposeと現在操作のcheckpointを相関する。
 * @trace ARCH-000008
 * @input currentBytes: 元本文。recoveryId: exact参照。resourceValue: 一資源評価。repositoryBinding: 現在結合。
 * @returns 遷移検査済みの次版、またはnull。
 * @precondition 評価は実行Ownerが取得する。
 * @postcondition 他資源とHost・結果は変更しない。
 * @effect N/A: 純粋な値変換だけ。
 * @failure 不正値、別参照・結合と不許可遷移を拒否する。
 * @invariant ID・要求の既知事実を消さない。
 * @boundary 実行評価と保存候補。
 * @security 値変換を資源観測やAuthorityへ昇格しない。
 * @concurrency 元版Hashを保持し、Writerで競合照合する。
 */
export function prepareStateResourceSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  resourceValue: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    const operation = current?.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    if (!operation) return null;
    const book = applyResourceEvent(operation.resources, resourceValue);
    return book
      ? prepareStateOperationCheckpoint(
          currentBytes,
          recoveryId,
          book,
          repositoryBinding,
          "resource",
        )
      : null;
  } catch {
    return null;
  }
}

/**
 * 実行・Lease・一次失敗・最終結果の現在評価を次版へ搬送する。
 *
 * @responsibility 実行checkpointの閉じたfield集合を更新し、固定Identity・資源・Hostを保持する。
 * @trace ARCH-000008
 * @input currentBytes: 元本文。recoveryId: exact参照。lifecycleValue: 固定六fieldの現在評価。repositoryBinding: 現在結合。
 * @returns 既知事実保持と改訂遷移を検査した次版、またはnull。
 * @precondition 実行とLeaseの現在事実は各Ownerが取得している。
 * @postcondition 一次失敗・確定結果・要約Hashの上書きと既知Effectの未発行化を拒否する。
 * @effect N/A: 値変換だけ。Provider実行・Lease操作・保存は行わない。
 * @failure 未評価field、不正値、別結合と不許可遷移はnull。
 * @invariant 過去unknownを未発行へ戻さず、後続回収で最初の失敗を消さない。
 * @boundary 実行Ownerの現在評価とSnapshot保存候補。
 * @security 保存結果を資源不存在、Authority失効やLease解放の実証にしない。
 * @concurrency 元版Hashへ結合し、Writerの排他とfresh照合を要求する。
 */
export function prepareStateLifecycleSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  lifecycleValue: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  return prepareStateOperationCheckpoint(
    currentBytes,
    recoveryId,
    lifecycleValue,
    repositoryBinding,
    "lifecycle",
  );
}

/**
 * 同じ操作の単一再起動checkpointを次版へ搬送する。
 * @responsibility 固定要求ID・Scopeと許容組合せを他の操作から分離する。
 * @trace ARCH-000008
 * @input currentBytes、recoveryId、checkpoint、repositoryBinding: 元版とexact対象。
 * @returns 遷移確認済みの次版、またはnull。
 * @precondition 実行許可・同Owner観測・Host排他は呼出し側が別に確認する。
 * @postcondition Task一次失敗・結果・他操作を変更しない。
 * @effect N/A: 保存候補の値変換だけ。
 * @failure 別要求・不正組合せ・元版不一致はnull。
 * @invariant 一操作一要求。保存値から要求を再発行しない。
 * @boundary 再起動Ownerの観測と現在Snapshot。
 * @security Hash・保存成功を操作Authorityにしない。
 * @concurrency 元版相関と既存Writer排他を要求する。
 */
export function prepareStateRestartSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  checkpoint: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  return prepareStateOperationCheckpoint(
    currentBytes,
    recoveryId,
    checkpoint,
    repositoryBinding,
    "restart",
  );
}

/**
 * 五資源の回収観測を同じ改訂版へまとめる。
 *
 * @responsibility 未要求、exact IDの不存在と観測不能を区別して保存候補へ接続する。
 * @trace ARCH-000008
 * @input currentBytes: 元本文。recoveryId: exact参照。observationsValue: 固定五資源の回収結果。repositoryBinding: 現在結合。
 * @returns 全資源の相関と遷移が成立する次版、またはnull。
 * @precondition 呼出し側が現在の回収結果を実行Ownerから取得している。
 * @postcondition 全五資源を一回の改訂で更新し、他操作とHost・実行結果を保持する。
 * @effect N/A: 値変換だけ。資源削除や保存は行わない。
 * @failure 欠測、重複、別名・別ID、未要求の偽装と不正遷移を拒否する。
 * @invariant ID未確定の不存在を通常回収の成立へ昇格しない。
 * @boundary 回収Ownerの観測と現在状態の保存候補。
 * @security 観測のHashは相関用であり、実不存在やAuthorityの証明ではない。
 * @concurrency 全結果を同じ元版へ結合し、物理Writerの競合照合を要求する。
 */
export function prepareStateCleanupSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  observationsValue: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    if (!current || typeof recoveryId !== "string") return null;
    const payload = JSON.parse(encodeStateValue(observationsValue));
    if (!hasExecutionStateRecordKeys(payload, ["snapshot", "observations"]))
      return null;
    const observations = payload.observations;
    const snapshot = payload.snapshot as OperationResources["snapshot"] | null;
    const operation = current.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    if (!operation || !Array.isArray(observations)) return null;
    if (!operation.resources) {
      if (
        snapshot !== null ||
        operation.execution.providerStart !== "not_started" ||
        operation.execution.externalSend !== "not_issued" ||
        operation.execution.sharedWrite !== "not_issued" ||
        observations.length === 0 ||
        new Set(observations.map((item: { key: string }) => item.key)).size !==
          observations.length ||
        observations.some(
          (item: { observation: string }) =>
            !hasExecutionStateRecordKeys(item, ["key", "observation"]) ||
            item.observation !== "not_requested",
        )
      )
        return null;
      return Buffer.from(currentBytes as Buffer);
    }
    if (
      !snapshot ||
      observations.length !== operation.resources.checkpoints.length
    )
      return null;
    const resources = applyResourceCleanup(
      operation.resources,
      snapshot,
      observations,
      { recoveryId, previousPayloadSha256: current.payloadSha256 },
    );
    if (!resources) return null;
    const next = {
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
      operations: current.snapshot.operations.map((item) =>
        item === operation ? { ...item, resources } : item,
      ),
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(currentBytes, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 同じ操作の回収義務と結果受理checkpointを次版へ搬送する。
 *
 * @responsibility 他操作を保持し、exact回復参照と結果Identityを現在集合へ結合する。
 * @trace ARCH-000008
 * @input currentBytes: 元本文。recoveryId: exact参照。referencesValue: 回復義務。repositoryBinding: 現在結合。
 * @returns 構造・相関・遷移を確認した次版、またはnull。
 * @precondition 義務と耐久受理根拠は各Ownerが取得する。
 * @postcondition 同じ操作の参照だけを更新し、未確定の削除と受理Hashの巻戻しを拒否する。
 * @effect N/A: 純粋な値変換。搬送・受理・削除は発行しない。
 * @failure 不正入力、他操作参照、既知結果変更と不許可除去はnull。
 * @invariant 受理記録の存在を実受理へ読み替えず、未解決義務を期限で消さない。
 * @boundary 終端・Consumer Ownerと現在状態の参照集合。
 * @security 回復参照を新Authorityや外部への開示許可にしない。
 * @concurrency 元版Hashに結合し、Writerの競合確認を要求する。
 */
export function prepareStateReferencesSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  referencesValue: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    if (!current || typeof recoveryId !== "string") return null;
    const operation = current.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    const nonce = parseDockerTaskRecoveryId(recoveryId)?.operationNonce;
    const references = JSON.parse(encodeStateValue(referencesValue));
    if (
      !operation ||
      !nonce ||
      !hasExecutionStateRecordKeys(references, ["recovery"])
    )
      return null;
    const recovery = references.recovery;
    if (
      recovery !== null &&
      (recovery.operationNonce !== nonce || recovery.recoveryId !== recoveryId)
    )
      return null;
    const next = {
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
      unresolvedRecoveries: [
        ...current.snapshot.unresolvedRecoveries.filter(
          (item) => item.operationNonce !== nonce,
        ),
        ...(recovery === null ? [] : [recovery]),
      ].sort((a, b) =>
        a.operationNonce < b.operationNonce
          ? -1
          : a.operationNonce > b.operationNonce
            ? 1
            : 0,
      ),
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    return validateStateTransition(currentBytes, bytes, repositoryBinding)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 保存済み操作から終了要約の候補内容だけを導出する。
 * @responsibility 相関、一次失敗、最終結果と清掃状態を上書きせず要約へ分離する。
 * @trace ARCH-000008
 * @input currentBytes: 正規Snapshot、recoveryId: exact対象、repositoryBinding: 検証済み結合。
 * @returns 正規要約本文、要約Hashと導出元Hash、またはnull。
 * @precondition 対象は実行中でなく最終結果が保存されている。
 * @postcondition 元Snapshotを変更せず、固定・履歴保存の許可を発行しない。
 * @effect N/A: メモリ内の導出だけ。
 * @failure 不正Snapshot、別対象、未確定結果、確定要約との不一致はnull。
 * @invariant 一次失敗と清掃不明を保持し、返却値を要約固定・保存・操作除去の許可にしない。
 * @boundary 現在状態から非Authorityの終了履歴内容。
 * @security 任意要約、任意Path、外部出力や回復権限を受けない。
 * @concurrency 導出元Hashを返し、物理Writerで元版の再照合を要求する。
 */
export function prepareStateHistorySummary(
  currentBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): Readonly<{
  summaryBytes: Buffer;
  summarySha256: string;
  sourcePayloadSha256: string;
}> | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    if (!current || typeof recoveryId !== "string") return null;
    const operation = current.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    return stateHistorySummary(operation, current.payloadSha256);
  } catch {
    return null;
  }
}

/**
 * 検証済み修復の非Authority要約と導出元Hashを返す。
 * @responsibility Task用要約関数へ修復を渡さない。
 * @trace ARCH-000008
 * @input currentBytes: 現在本文、recoveryId: exact修復、repositoryBinding: 現在結合。
 * @returns 要約bytes・Hashと導出元Hash、またはnull。
 * @precondition 物理Owner・実修復は別に確認する。
 * @postcondition 固定済み要約との不一致を拒否する。
 * @effect N/A: メモリ内導出。
 * @failure 未終端・保持未決・別対象・Hash差はnull。
 * @invariant 要約生成は保存や操作除去の許可ではない。
 * @boundary 現在状態から履歴投影。
 * @security 任意要約やPathを入力に持たない。
 * @concurrency 導出元Hashを物理Writerで再照合する。
 */
export function prepareRepairHistorySummary(
  currentBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
) {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const operation = current?.snapshot.operations.find(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  return current
    ? repairHistorySummary(operation, current.payloadSha256)
    : null;
}

/**
 * 修復の初回時刻と両Hashを固定する候補を生成する。
 * @responsibility 未確認から確認済みへの専用遷移だけを作る。
 * @trace ARCH-000008
 * @input currentBytes、recoveryId、occurredAt、confirmed、repositoryBinding: 固定元版・対象・時刻・確認値・結合。
 * @returns 次版または同じ確認状態の元版、拒否時null。
 * @precondition 実保存読戻しは専用物理Ownerが確認する。
 * @postcondition 技術値・時刻・Hash・他操作を変更しない。
 * @effect N/A: 値候補生成のみ。
 * @failure 初回true、時刻差、巻戻し、未終端はnull。
 * @invariant true候補は実保存の根拠ではない。
 * @boundary 修復終了と単一状態の履歴相関。
 * @security Task配送や架空資源情報を作らない。
 * @concurrency 元版全文は既存Writer内で再確認する。
 */
export function prepareRepairHistorySnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  occurredAt: unknown,
  confirmed: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const operation = current?.snapshot.operations.find(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  return current
    ? repairHistorySnapshot(
        currentBytes,
        current,
        operation,
        occurredAt,
        confirmed,
        repositoryBinding,
      )
    : null;
}

/**
 * 修復の固定済み相関から同じ履歴行を導出する。
 * @responsibility 再入場でも初回時刻と行Hashを維持する。
 * @trace ARCH-000008
 * @input currentBytes: 現在本文、recoveryId: exact修復、repositoryBinding: 結合。
 * @returns 固定したLF付き行、またはnull。
 * @precondition 初回時刻とHashが現在状態へ保存済み。
 * @postcondition confirmedの前後で同じ行を返す。
 * @effect N/A: メモリ内導出。
 * @failure 未固定・別対象・不正相関はnull。
 * @invariant 行の存在・実保存を主張しない。
 * @boundary 現在状態と履歴Writer。
 * @security 任意本文・時刻を受け付けない。
 * @concurrency 物理照合は既存Writerが行う。
 */
export function prepareRepairHistoryLine(
  currentBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const operation = current?.snapshot.operations.find(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  return operation?.history
    ? repairHistoryLineBytes(operation, operation.history.occurredAt)
    : null;
}

/**
 * 修復の未確認行と保存途中全文から専用出版候補を再導出する。
 * @responsibility 固定時刻・内容と期間整理を同じ元版へ結合する。
 * @trace ARCH-000008
 * @input currentBytes、recoveryId、historyBytes、pendingBytes、retentionDays、repositoryBinding: 現在状態・対象・履歴・短命候補・日数・結合。
 * @returns 確認次版とcanonical履歴候補、またはnull。
 * @precondition 実体・Owner・設定と読戻しは専用物理Writerが確認する。
 * @postcondition 同じ行の重複追記・時刻変更を行わない。
 * @effect N/A: 独立Bufferの値導出だけ。
 * @failure 不正行、同ID異内容、重複、pending全文差、設定不正はnull。
 * @invariant 確認済み欠測を新たな出版成功へ変換しない。
 * @boundary 修復の固定履歴相関と共通JSONL保存。
 * @security Task管理資格・任意Pathを合成しない。
 * @concurrency 元版・設定・全文の再照合は既存物理Writerが行う。
 */
export function prepareRepairHistoryPublication(
  currentBytes: unknown,
  recoveryId: unknown,
  historyBytes: unknown,
  pendingBytes: unknown,
  retentionDays: unknown,
  repositoryBinding: unknown,
) {
  const canonical = copyHistoryBytes(historyBytes);
  const pending = pendingBytes === null ? null : copyHistoryBytes(pendingBytes);
  if (!canonical || (pendingBytes !== null && !pending)) return null;
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const operation = current?.snapshot.operations.find(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  if (!current || !operation?.history || operation.history.confirmed)
    return null;
  const line = repairHistoryLineBytes(operation, operation.history.occurredAt);
  const snapshotBytes = repairHistorySnapshot(
    currentBytes,
    current,
    operation,
    operation.history.occurredAt,
    true,
    repositoryBinding,
  );
  const rows = decodeHistoryRows(canonical);
  if (!line || !snapshotBytes || !rows) return null;
  const lineRows = decodeHistoryRows(line);
  const references = projectHistoryRetentionReferences(current.snapshot);
  if (lineRows?.length !== 1 || !lineRows[0] || !references) return null;
  const publication = prepareHistoryPublication({
    canonical,
    pending,
    rows,
    line: lineRows[0],
    recoveryId: operation.recoveryId,
    references,
    occurredAt: operation.history.occurredAt,
    retentionDays,
  });
  if (!publication) return null;
  const candidateHistory = publication.historyBytes;
  return Object.freeze({
    snapshotBytes,
    historyBytes: candidateHistory,
    historyChanged: publication.historyChanged,
  });
}

/**
 * 現在終端の履歴出版候補を固定時刻と全文から再導出する。
 * @responsibility Process内の過去試行情報を復元せず、同じ行・保持設定・pendingを照合する。
 * @trace ARCH-000008
 * @input currentBytes、recoveryId、historyBytes、pendingBytes、retentionDays、repositoryBinding: 現在状態と固定履歴入力。observedは同じLock内で検査済みの本文だけを渡す。
 * @returns 確認済みSnapshotと履歴全文の候補、またはnull。
 * @precondition 実終端、Root、File実体、排他と現在設定は保存Ownerが別に確認する。
 * @postcondition 固定時刻・行内容を変えず、同じIDの行を再追加しない。
 * @effect N/A: 純粋な候補導出だけ。保存・削除・処置許可の発行なし。
 * @failure 不正履歴、同ID異内容、重複、pending全文差、設定差による再導出不一致はnull。
 * @invariant JSONやHashの一致を実終端やWriter Authorityへ昇格しない。
 * @boundary 現在終端の固定行と通常履歴の保存途中全文。
 * @security 未知本文を相関情報や履歴へ追加しない。
 * @concurrency 元Snapshotと全履歴・設定を実Writer内でも再照合する。
 */
export function prepareRecoveredHistoryPublication(
  currentBytes: unknown,
  recoveryId: unknown,
  historyBytes: unknown,
  pendingBytes: unknown,
  retentionDays: unknown,
  repositoryBinding: unknown,
  observed?: Readonly<{
    current: TaskHistorySnapshot;
    candidate?: TaskHistorySnapshot;
  }>,
) {
  try {
    const canonical = copyHistoryBytes(historyBytes);
    const pending =
      pendingBytes === null ? null : copyHistoryBytes(pendingBytes);
    if (!canonical || (pendingBytes !== null && !pending)) return null;
    const source = observed ? null : copyHistoryBytes(currentBytes);
    if (!observed && !source) return null;
    if (
      observed &&
      (!Buffer.isBuffer(currentBytes) ||
        !observed.current.bytes.equals(currentBytes) ||
        observed.current.decoded.snapshot.repositoryBinding !==
          repositoryBinding)
    )
      return null;
    const current =
      observed?.current.decoded ??
      decodeStateSnapshot(source, repositoryBinding);
    const operation = current?.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    if (!current || !operation?.history || operation.history.confirmed)
      return null;
    const line = operationHistoryLine(operation);
    const snapshot = prepareTaskHistorySnapshot(
      current,
      recoveryId,
      operation.history.occurredAt,
      true,
      repositoryBinding,
      observed?.candidate,
    );
    const rows = decodeHistoryRows(canonical);
    if (
      !line ||
      !snapshot ||
      !rows ||
      (source && !copyHistoryBytes(currentBytes)?.equals(source))
    )
      return null;
    const lineRows = decodeHistoryRows(line);
    const references = projectHistoryRetentionReferences(current.snapshot);
    if (lineRows?.length !== 1 || !lineRows[0] || !references) return null;
    const publication = prepareHistoryPublication({
      canonical,
      pending,
      rows,
      line: lineRows[0],
      recoveryId: operation.recoveryId,
      references,
      occurredAt: operation.history.occurredAt,
      retentionDays,
    });
    if (!publication) return null;
    const candidateHistory = publication.historyBytes;
    return Object.freeze({
      snapshotBytes: snapshot.bytes,
      decoded: snapshot.decoded,
      historyBytes: Buffer.from(candidateHistory),
      historyChanged: publication.historyChanged,
    });
  } catch {
    return null;
  }
}

/**
 * 履歴の初回固定または保存確認の候補を同じ操作へ結合する。
 * @responsibility 最初の時刻と行Hashを固定し、確認状態の巻戻しを拒否する。
 * @trace ARCH-000008
 * @input currentBytes: 元Snapshot、recoveryId: 対象、occurredAt: 固定時刻、confirmed: 保存確認候補、repositoryBinding: 現在結合。
 * @returns 改訂相関を含む候補Snapshot、またはnull。
 * @precondition 実終端と保存読戻しの根拠は物理Writerで別途確認する。
 * @postcondition 他操作・資源・参照を変更しない。
 * @effect N/A: メモリ内の候補生成。
 * @failure 未終端評価、時刻不正、初回true、既存内容差はnull。
 * @invariant 候補生成を実終端・保存・除去の許可にしない。
 * @boundary 終端Ownerと単一Snapshotの短命な履歴相関。
 * @security 一般Writerは実保存根拠なしの履歴変更を拒否する。
 * @concurrency 元版Hashへ結合して物理Writerで再照合する。
 */
export function prepareStateHistorySnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  occurredAt: unknown,
  confirmed: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  try {
    const source = copyHistoryBytes(currentBytes);
    if (!source) return null;
    const current = decodeStateSnapshot(source, repositoryBinding);
    const candidate = current
      ? prepareTaskHistorySnapshot(
          current,
          recoveryId,
          occurredAt,
          confirmed,
          repositoryBinding,
        )
      : null;
    return candidate && copyHistoryBytes(currentBytes)?.equals(source)
      ? candidate.bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 終端・履歴確認・全搬送受理を満たす一操作だけの終了候補を作る。
 * @responsibility 操作と同じ回復・搬送参照を一改訂で取り除く値契約を所有する。
 * @trace ARCH-000008
 * @input currentBytes: 元Snapshot、recoveryId: exact対象、repositoryBinding: 現在結合。
 * @returns 固定対象だけを除去した次Snapshot、またはnull。
 * @precondition 物理Ownerが実終端と固定利用側に必要な耐久受理根拠を別途照合する。
 * @postcondition 他操作・他参照と元版相関を保持する。
 * @effect N/A: メモリ内の候補生成だけ。
 * @failure 実行中、清掃・Lease・履歴未確認、搬送未受理または不正入力はnull。
 * @invariant 候補を実終端・受理・除去Authorityへ昇格せず、一般更新の除去拒否を維持する。
 * @boundary 現在操作の閉集合と通常履歴。
 * @security unknown Createや不明Effectを成功へ丸めない。
 * @concurrency 元版と真正根拠の同時照合は物理Writerの責務。
 */
export function prepareStateCompletionSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const operation = current?.snapshot.operations.find(
    (value): value is ExecutionOperationRecord =>
      value.kind === "docker_task" && value.recoveryId === recoveryId,
  );
  if (
    !current ||
    !operation ||
    current.snapshot.managedExecutions.some((p) =>
      p.tasks.some(
        (t) =>
          t.settlement.kind === "operations" &&
          t.settlement.recoveryIds.includes(String(recoveryId)),
      ),
    ) ||
    operation.phase === "executing" ||
    operation.outcome?.cleanupConfirmed !== true ||
    readOperationHost(current.snapshot.operations, operation)?.cleanup !==
      "confirmed" ||
    operation.lease !== "released" ||
    operation.execution.ownerEffect !== "disabled" ||
    operation.history?.confirmed !== true ||
    !prepareStateHistorySummary(currentBytes, recoveryId, repositoryBinding) ||
    !areTaskResourcesSettled(operation)
  )
    return null;
  const next = {
    ...current.snapshot,
    revision: current.snapshot.revision + 1,
    previous: {
      revision: current.snapshot.revision,
      payloadSha256: current.payloadSha256,
    },
    operations: current.snapshot.operations.filter(
      (value) => value.recoveryId !== recoveryId,
    ),
    unresolvedRecoveries: current.snapshot.unresolvedRecoveries.filter(
      (value) => value.recoveryId !== recoveryId,
    ),
  };
  const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
  return decodeStateSnapshot(bytes, repositoryBinding) ? bytes : null;
}

/**
 * 修復専用の終端条件を満たした対象だけの除去候補を作る。
 * @responsibility 共通終端検査を再利用し、Taskの受領条件で修復を代用しない。
 * @trace ARCH-000008
 * @input currentBytes: 元本文、recoveryId: exact対象、repositoryBinding: 現在結合。
 * @returns 対象だけを除去した次本文、又はnull。
 * @precondition 物理Writerが実処置と履歴出版を別途確認する。
 * @postcondition 他操作と版相関を保全する。
 * @effect N/A: 値候補の生成だけ。
 * @failure 未確定処置、未解決保持、履歴未確認、別対象はnull。
 * @invariant 値の一致から実削除や保存成功を推定しない。
 * @boundary 現在状態の修復variant。
 * @security 保存候補は回復Authorityではない。
 * @concurrency 元版と実排他の照合はWriterが所有する。
 */
export function prepareStateRepairCompletionSnapshot(
  currentBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const operation = current?.snapshot.operations.find(
    (item): item is RepairOperationRecord =>
      item.kind === "docker_repair" && item.recoveryId === recoveryId,
  );
  if (
    !current ||
    !operation ||
    !repairCanComplete(operation, current.snapshot) ||
    !prepareRepairHistorySummary(currentBytes, recoveryId, repositoryBinding)
  )
    return null;
  const next = {
    ...current.snapshot,
    revision: current.snapshot.revision + 1,
    previous: {
      revision: current.snapshot.revision,
      payloadSha256: current.payloadSha256,
    },
    operations: current.snapshot.operations.filter(
      (item) => item.recoveryId !== recoveryId,
    ),
  };
  const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
  return decodeStateSnapshot(bytes, repositoryBinding) ? bytes : null;
}

/**
 * 初期化候補の全操作と回復義務が元の単一操作に属することを確認する。
 * @trace ARCH-000008
 * @precondition 初期化候補はState codecを通過している。初期化資格・排他・実体はWriterが確認する。
 */
export function initialStateOperationsMatch(
  snapshot: ExecutionStateSnapshot,
  operationId: string | undefined,
): boolean {
  return (
    !snapshot.operations.some(
      (operation) =>
        (operation.kind === "host_operation"
          ? operation.operationId
          : JSON.parse(operation.identityJson).operationId) !== operationId,
    ) &&
    !snapshot.unresolvedRecoveries.some((item) => {
      const operation = snapshot.operations.find(
        (value): value is ExecutionOperationRecord =>
          value.kind === "docker_task" && value.recoveryId === item.recoveryId,
      );
      return (
        !operation ||
        JSON.parse(operation.identityJson).operationId !== operationId
      );
    })
  );
}

/**
 * 同じRepositoryの現在状態更新で既知事実を保全する。
 * @responsibility exact元本文、固定Identity、確定資源と一次結果の保持を検査する。
 * @trace ARCH-000008
 * @input currentBytes: 元本文または初回のnull、nextBytes: 次本文、repositoryBinding: 現在結合。
 * @returns 許可された内容遷移だけtrue。
 * @precondition 物理Ownerが元Fileの観測と初回Root条件を確認する。
 * @postcondition 不変情報と未終了集合の暗黙除去を拒否する。
 * @effect N/A: メモリ内の比較のみ。
 * @failure 復号・改訂・遷移不一致はfalse。
 * @invariant unknownを既知事実の消去や再実行許可へ用いない。
 * @boundary 保存候補の構造と実処置前の検証。
 * @security trueは資源終端・Authority・保存確定の証明ではない。
 * @concurrency N/A: 排他とfresh観測は物理Writerの責務。
 */
export function validateStateTransition(
  currentBytes: unknown,
  nextBytes: unknown,
  repositoryBinding: unknown,
): boolean {
  return validateStateTransitionValue(
    currentBytes,
    nextBytes,
    repositoryBinding,
    null,
  );
}

/**
 * 中断した単一資源の作成Receipt保存を完全本文から再導出する。
 * @responsibility exact対象・一資源差分と既出版同本文を区別する。
 * @trace ARCH-000008
 * @input currentBytes、pendingBytes: 正規本文、recoveryId: exact参照、repositoryBinding: 現在Repository結合。
 * @returns publish_pending／remove_pending、または拒否のnull。
 * @precondition 呼出し側が実体、旧Owner失効と排他を別途確認する。
 * @postcondition 他操作・状態・Authorityを変える候補を受理しない。
 * @effect N/A: メモリ内の復号・完全再導出だけ。
 * @failure 不正本文、対象差、資源差分複数、版・前版Hash不整合はnull。
 * @invariant ID受領記録を実資源の現在存在・回収証明へ昇格しない。
 * @boundary 保存候補の意味検査。物理出版と実資源処置は別Owner。
 * @security 保存本文から処置Authorityを生成しない。
 * @concurrency N/A: 物理的な元版一致と排他は保存Ownerが担当する。
 */
export function classifyResourcePublication(
  currentBytes: unknown,
  pendingBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): "publish_pending" | "remove_pending" | null {
  try {
    if (!Buffer.isBuffer(currentBytes) || !Buffer.isBuffer(pendingBytes))
      return null;
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    const pending = decodeStateSnapshot(pendingBytes, repositoryBinding);
    if (
      !current ||
      !pending ||
      !currentBytes.equals(
        Buffer.from(`${encodeStateValue(current.snapshot)}\n`),
      ) ||
      !pendingBytes.equals(
        Buffer.from(`${encodeStateValue(pending.snapshot)}\n`),
      )
    )
      return null;
    const prior = current.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    const next = pending.snapshot.operations.find(
      (item): item is ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    if (!prior || !next || prior.identityJson !== next.identityJson)
      return null;
    if (currentBytes.equals(pendingBytes)) return "remove_pending";
    if (!prior.resources || !next.resources) return null;
    const changed = next.resources.checkpoints.filter(
      (resource) =>
        encodeStateValue(resource) !==
        encodeStateValue(
          prior.resources?.checkpoints.find(
            (item) => item.key === resource.key,
          ),
        ),
    );
    const resource = changed[0];
    const previous = prior.resources.checkpoints.find(
      (item) => item.key === resource?.key,
    );
    if (
      changed.length !== 1 ||
      !resource ||
      previous?.submission !== "intent_saved" ||
      resource.submission !== "intent_saved" ||
      resource.receiptSource !== "docker_create_result" ||
      next.resources.snapshot.resources.find(
        (item) => item.key === resource.key,
      )?.identity.dockerId == null
    )
      return null;
    const derived = prepareStateResourceSnapshot(
      currentBytes,
      recoveryId,
      {
        event: "receipt",
        key: resource.key,
        snapshot: next.resources.snapshot,
        cleanup: next.resources.cleanup,
      },
      repositoryBinding,
    );
    return derived?.equals(pendingBytes) ? "publish_pending" : null;
  } catch {
    return null;
  }
}

/**
 * 通常更新と用途限定の修復再入場を共通の全状態検査へ通す。
 * @responsibility 再入場対象だけ専用技術遷移を使い、他の保全条件を維持する。
 * @trace ARCH-000008
 * @input currentBytes: 元版、nextBytes: 候補、repositoryBinding: 結合、repairSessionId: 専用対象またはnull。
 * @returns 全状態と遷移が共同成立する場合だけtrue。
 * @precondition 専用呼出し側が再導出した完全候補を照合する。
 * @postcondition 通常入口ではcleanup巻戻しを許可しない。
 * @effect N/A: メモリ内の値検査だけ。
 * @failure 不正値・別対象・不正遷移はfalse。
 * @invariant Task、他修復、一次失敗と確定結果を保全する。
 * @boundary 保存値の検査。実Native取得や保存とは別。
 * @security trueを実処置Authorityへ昇格しない。
 * @concurrency N/A: 物理排他はWriterが所有。
 */
function validateStateTransitionValue(
  currentBytes: unknown,
  nextBytes: unknown,
  repositoryBinding: unknown,
  repairSessionId: string | null,
): boolean {
  try {
    const next = decodeStateSnapshot(nextBytes, repositoryBinding);
    const current =
      currentBytes === null
        ? null
        : decodeStateSnapshot(currentBytes, repositoryBinding);
    if (!next || (currentBytes !== null && !current)) return false;
    return validateDecodedStateTransition(current, next, repairSessionId);
  } catch {
    return false;
  }
}

/** 同じ排他内で復号済みの元版・候補に通常と同じ遷移規則を適用する。 @trace ARCH-000008 */
export function validateDecodedStateTransition(
  current: ReturnType<typeof decodeStateSnapshot>,
  next: NonNullable<ReturnType<typeof decodeStateSnapshot>>,
  repairSessionId: string | null = null,
): boolean {
  try {
    if (current) {
      const expectedProjects = associateTaskOperations(
        current.snapshot,
        next.snapshot.operations,
      );
      const businessKeys = [
        "repositoryBindingId",
        "planVersions",
        "queueEntries",
        "workspaces",
        "leaseEvidence",
        "leaseIntents",
        "results",
        "historyPending",
        "decisions",
        "blockers",
      ] as const;
      if (
        businessKeys.some(
          (key) =>
            encodeStateValue(current.snapshot[key]) !==
            encodeStateValue(next.snapshot[key]),
        ) ||
        encodeStateValue(expectedProjects) !==
          encodeStateValue(next.snapshot.managedExecutions) ||
        encodeStateValue(current.snapshot.projects) !==
          encodeStateValue(next.snapshot.projects)
      )
        return false;
    } else if (
      next.snapshot.repositoryBindingId !== null ||
      next.snapshot.projects.length !== 0 ||
      next.snapshot.planVersions.length !== 0 ||
      next.snapshot.managedExecutions.length !== 0
    )
      return false;
    if (!current) {
      if (next.snapshot.revision !== 1 || next.snapshot.previous !== null)
        return false;
    } else if (
      next.snapshot.revision !== current.snapshot.revision + 1 ||
      next.snapshot.previous?.revision !== current.snapshot.revision ||
      next.snapshot.previous.payloadSha256 !== current.payloadSha256
    )
      return false;
    return validateOperationTransitions(current, next, repairSessionId);
  } catch {
    return false;
  }
}

const EMPTY_EXECUTION_TASK_SECTIONS = {
  repositoryBindingId: null,
  projects: [],
  planVersions: [],
  managedExecutions: [],
  queueEntries: [],
  workspaces: [],
  leaseEvidence: [],
  leaseIntents: [],
  results: [],
  historyPending: [],
  decisions: [],
  blockers: [],
} as const;

/**
 * 単一保存の改訂、受領不変性と操作除去の同更新を検査する。
 * @responsibility 部分ACK、旧受領の付替え、参照だけ残る操作除去を拒否する。
 * @trace ARCH-000004、ARCH-000008
 * @input currentBytes: 現在本文又は初回null、nextBytes: 次本文、repositoryBinding: 物理結合。
 * @returns 共通保存遷移の必要条件が成立する場合だけtrue。
 * @precondition 操作固有の許可、実資源、Task業務遷移は別途既存Ownerが検証する。
 * @postcondition 初回受領世代と固定本文を維持し、除去と参照置換を一候補で照合する。
 * @effect N/A: メモリ内の比較だけ。
 * @failure 改訂不一致、受領差替え、履歴・終端未確認、部分更新はfalse。
 * @invariant 本検査だけで任意の業務・技術更新を許可しない。
 * @boundary 単一Writerの共通CAS候補。Writerへの本番接続は別処置。
 * @security 保存値から実資源不存在やAuthority失効を推定しない。
 * @concurrency 実排他・fresh読取り・保存確定は既存Writerが所有する。
 */
export function validateUnifiedTransition(
  currentBytes: unknown,
  nextBytes: unknown,
  repositoryBinding: unknown,
): boolean {
  const next = decodeStateSnapshot(nextBytes, repositoryBinding);
  if (!next) return false;
  const current =
    currentBytes === null
      ? null
      : decodeStateSnapshot(currentBytes, repositoryBinding);
  return (
    (currentBytes === null || current !== null) &&
    validateDecodedUnifiedTransition(current, next)
  );
}

/** 同じ保存段階で検査済みの元版・候補に共通遷移を適用する。 @trace ARCH-000008 */
export function validateDecodedUnifiedTransition(
  current: DecodedExecutionState | null,
  next: DecodedExecutionState,
): boolean {
  try {
    if (current === null)
      return (
        next.snapshot.revision === 1 &&
        next.snapshot.previous === null &&
        next.snapshot.decisions.length === 0 &&
        next.snapshot.blockers.length === 0 &&
        !next.snapshot.managedExecutions.some((p) =>
          p.tasks.some((t) =>
            t.recoveryObligations.some(
              (o) => o.kind === "docker" && o.phase === "settled",
            ),
          ),
        )
      );
    if (
      next.snapshot.repositoryBinding !== current.snapshot.repositoryBinding ||
      next.snapshot.revision !== current.snapshot.revision + 1 ||
      next.snapshot.previous?.revision !== current.snapshot.revision ||
      next.snapshot.previous.payloadSha256 !== current.payloadSha256 ||
      (current.snapshot.repositoryBindingId !== null &&
        next.snapshot.repositoryBindingId !==
          current.snapshot.repositoryBindingId)
    )
      return false;
    if (
      !retainsWorkspaceMergeReceipts(
        current.snapshot.results,
        next.snapshot.results,
      )
    )
      return false;
    const nextExecutionByQueue = new Map(
      next.snapshot.managedExecutions.map((execution) => [
        execution.queueId === null
          ? `project:${execution.projectId}`
          : `queue:${execution.queueId}`,
        execution,
      ]),
    );
    for (const old of current.snapshot.managedExecutions) {
      if (old.queueId === null) continue;
      const successor = nextExecutionByQueue.get(`queue:${old.queueId}`);
      if (
        !successor ||
        old.projectId !== successor.projectId ||
        old.milestoneId !== successor.milestoneId ||
        old.repositoryRevision !== successor.repositoryRevision
      )
        return false;
    }
    for (const project of next.snapshot.managedExecutions)
      for (const task of project.tasks) {
        const prior = current.snapshot.managedExecutions
          .find(
            (p) =>
              p.projectId === project.projectId &&
              p.queueId === project.queueId,
          )
          ?.tasks.find((t) => t.taskId === task.taskId);
        for (const obligation of task.recoveryObligations) {
          if (
            obligation.kind !== "docker" ||
            obligation.phase !== "settled" ||
            next.snapshot.operations.some(
              (o) => o.recoveryId === obligation.recoveryId,
            )
          )
            continue;
          if (!prior) return false;
          if (
            prior.recoveryObligations.some(
              (o) =>
                o.kind === "docker" &&
                o.recoveryId === obligation.recoveryId &&
                o.phase === "settled",
            )
          ) {
            if (
              prior.attemptId === task.attemptId &&
              prior.operationId === task.operationId
            )
              continue;
            const beforeTask = current.projects
              .find(
                (p) =>
                  p.projectId === project.projectId &&
                  (p.queueId ?? null) === project.queueId,
              )
              ?.tasks.find((t) => t.definition.id === task.taskId);
            const retry =
              prior.state === "recovery_required" &&
              task.state === "ready" &&
              task.attemptId === null &&
              task.operationId === null &&
              task.authorityBindingId === null &&
              task.startPhase === "none" &&
              task.retryCount === prior.retryCount + 1 &&
              beforeTask?.cleanupConfirmed === true &&
              !beforeTask.recoveryUnresolved &&
              prior.recoveryObligations.every((o) => o.phase === "settled") &&
              encodeStateValue(prior.recoveryObligations) ===
                encodeStateValue(task.recoveryObligations);
            if (!retry) return false;
            continue;
          }
          if (
            prior.attemptId !== task.attemptId ||
            prior.operationId !== task.operationId
          )
            return false;
          if (
            prior.settlement.kind !== "operations" ||
            !prior.settlement.recoveryIds.includes(obligation.recoveryId)
          )
            return false;
          const terminal = projectTaskSettlement(
            {
              kind: "operations",
              recoveryIds: [obligation.recoveryId],
              resultUnresolved: false,
            },
            current.snapshot,
          );
          const operation = current.snapshot.operations.find(
            (o) => o.recoveryId === obligation.recoveryId,
          );
          if (
            !terminal?.cleanupConfirmed ||
            operation?.kind !== "docker_task" ||
            !operation?.history?.confirmed ||
            current.snapshot.unresolvedRecoveries.some(
              (r) => r.recoveryId === obligation.recoveryId,
            )
          )
            return false;
        }
      }
    const beforeDecisions = { ...current.snapshot, projects: current.projects };
    const afterDecisions = { ...next.snapshot, projects: next.projects };
    if (
      !validateDecisionSnapshotTransition(beforeDecisions, afterDecisions) &&
      !validateDecisionRetirement(beforeDecisions, afterDecisions)
    )
      return false;
    // 新規実行の保存点だけを止める。結果受領・取消・回復・解放の保存は止めない。
    for (const queue of next.snapshot.queueEntries) {
      const previous = current.snapshot.queueEntries.find(
        (item) => item.queueId === queue.queueId,
      );
      // 正式回復の完了記録は開始許可ではない。対象外fieldも元値のままに限る。
      const recoverySettlement =
        previous?.state === "recovery_required" &&
        previous.ownerGeneration === null &&
        previous.resumeCondition === "exact_recovery" &&
        previous.resultReference !== null &&
        encodeStateValue(queue) ===
          encodeStateValue({
            ...previous,
            state: "queued",
            generation: previous.generation + 1,
            resumeCondition: "exact_recovery_settled",
          });
      if (
        previous?.state !== queue.state &&
        ["queued", "leased", "running"].includes(queue.state) &&
        !recoverySettlement &&
        current.snapshot.blockers.some(
          (blocker) =>
            blocker.status === "active" &&
            blockerAppliesToQueue(current.snapshot.decisions, blocker, queue),
        )
      )
        return false;
    }
    for (const project of next.projects) {
      const previous = current.projects.find(
        (item) =>
          item.projectId === project.projectId &&
          item.queueId === project.queueId,
      );
      for (const task of project.tasks) {
        if (!["reserved", "handoff_prepared"].includes(task.startPhase))
          continue;
        const old = previous?.tasks.find(
          (item) => item.definition.id === task.definition.id,
        );
        if (
          old?.startPhase === task.startPhase &&
          old.attemptId === task.attemptId &&
          old.operationId === task.operationId
        )
          continue;
        if (
          current.snapshot.blockers.some(
            (blocker) =>
              blocker.status === "active" &&
              blockerAppliesToQueue(
                current.snapshot.decisions,
                blocker,
                project,
              ) &&
              (blocker.target.kind === "milestone" ||
                (blocker.target.kind === "objective" &&
                  blocker.target.id === task.definition.objectiveId) ||
                (blocker.target.kind === "task" &&
                  blocker.target.id === task.definition.id)),
          )
        )
          return false;
      }
    }
    return validateSettlementTransition(current, next);
  } catch {
    return false;
  }
}

/**
 * 復号済みのTask受領と技術操作の同時遷移を照合する。
 * @responsibility 受領本文・固定選定・終端操作とTask投影の相関を保全する。
 * @trace ARCH-000004、ARCH-000008
 * @input current／next: 同じ保存結合の検査済み値とTask投影。
 * @returns 既存の区画間遷移条件が全て成立した場合だけtrue。
 * @precondition codec・保存改訂・元HashはStorageが先に照合する。
 * @postcondition 受領を捏造せず、対象外の固定値を保全する。
 * @effect N/A: 復号済み値の同期検査だけ。
 * @failure 不整合・解釈不能ではfalse。
 * @invariant Taskの受領と技術操作の終了を別保存へ分離しない。
 * @boundary 単一Writerの物理CASと区画間の意味判断。
 * @security 既知の値だけで実資源不存在を証明しない。
 * @concurrency 同じfresh元版と候補へ適用する。
 */
function validateSettlementTransition(
  current: NonNullable<ReturnType<typeof decodeStateSnapshot>>,
  next: NonNullable<ReturnType<typeof decodeStateSnapshot>>,
): boolean {
  try {
    for (const old of current.snapshot.managedExecutions) {
      const replacement = next.snapshot.managedExecutions.find(
        (project) =>
          project.projectId === old.projectId &&
          project.queueId === old.queueId,
      );
      if (
        replacement &&
        replacement.milestoneId === old.milestoneId &&
        encodeStateValue(replacement.taskExecutionSelections) !==
          encodeStateValue(old.taskExecutionSelections)
      )
        return false;
    }
    for (const operation of current.snapshot.operations) {
      if (
        next.snapshot.operations.some(
          (entry) => entry.recoveryId === operation.recoveryId,
        )
      )
        continue;
      if (operation.kind === "docker_repair") {
        if (!repairCanComplete(operation, current.snapshot)) return false;
        continue;
      }
      if (operation.kind === "host_operation") {
        if (
          operation.phase !== "terminal" ||
          operation.cleanup !== "confirmed" ||
          current.snapshot.unresolvedRecoveries.some(
            (value) => value.recoveryId === operation.recoveryId,
          )
        )
          return false;
        continue;
      }
      if (
        operation.phase === "executing" ||
        operation.history?.confirmed !== true ||
        !operationHistoryLine(operation) ||
        projectTaskSettlement(
          {
            kind: "operations",
            recoveryIds: [operation.recoveryId],
            resultUnresolved: false,
          },
          current.snapshot,
        )?.cleanupConfirmed !== true ||
        current.snapshot.unresolvedRecoveries.some(
          (recovery) => recovery.recoveryId === operation.recoveryId,
        ) ||
        next.snapshot.unresolvedRecoveries.some(
          (recovery) => recovery.recoveryId === operation.recoveryId,
        )
      )
        return false;
      for (const project of current.snapshot.managedExecutions)
        for (const task of project.tasks) {
          if (
            task.settlement.kind !== "operations" ||
            !task.settlement.recoveryIds.includes(operation.recoveryId)
          )
            continue;
          const replacement = next.snapshot.managedExecutions
            .find(
              (entry) =>
                entry.projectId === project.projectId &&
                entry.queueId === project.queueId,
            )
            ?.tasks.find((entry) => entry.taskId === task.taskId);
          if (
            !replacement ||
            replacement.attemptId !== task.attemptId ||
            replacement.operationId !== task.operationId ||
            (replacement.settlement.kind !== "executor_result" &&
              (task.state !== "recovery_required" ||
                replacement.state !== "recovery_required" ||
                replacement.settlement.kind !== "operations" ||
                replacement.settlement.recoveryIds.includes(
                  operation.recoveryId,
                )))
          )
            return false;
          const before = projectTaskSettlement(
            task.settlement,
            current.snapshot,
          );
          const after = projectTaskSettlement(
            replacement.settlement,
            next.snapshot,
          );
          if (
            !before ||
            !after ||
            encodeStateValue(before) !== encodeStateValue(after)
          )
            return false;
        }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 発行時の受付結合を現在の保存値へ照合する。
 * @responsibility 新規開始と保存済み依頼の同内容再開を区別する。
 * @trace ARCH-000004
 * @input current: 保存値、intake: 操作区分と実行ID・依頼結合。
 * @returns 受付可能ならtrue。
 * @precondition currentは検証済み。
 * @postcondition 未知IDの再開を新規開始へ変換しない。
 * @effect N/A: 値比較のみ。
 * @failure 異内容、異結合、未知IDの再開はfalse。
 * @invariant 同じProject名だけで再入場を許可しない。
 * @boundary Requestと保存契約。
 * @security 保存された要求結合は実行Authorityではない。
 * @concurrency 同Ownerで保存直前にも使用する。
 */
export function snapshotRequestMatches(
  current: Snapshot,
  intake: Readonly<{
    operation: "start" | "resume";
    queueId: string;
    requestHash: string;
    projectId: string;
    milestoneId: string;
  }>,
): boolean {
  if (
    !["start", "resume"].includes(intake.operation) ||
    !validId(intake.queueId) ||
    !isSha256Hex(intake.requestHash) ||
    !validId(intake.projectId) ||
    !validId(intake.milestoneId)
  )
    return false;
  const queue = current.queueEntries.find(
    (item) => item.queueId === intake.queueId,
  );
  if (!queue) return intake.operation === "start";
  return (
    queue.requestHash === intake.requestHash &&
    queue.projectId === intake.projectId &&
    queue.milestoneId === intake.milestoneId
  );
}

/**
 * 保存済みcheckpointから同じ終了履歴行を導出する。
 * @responsibility 要約・初回時刻とexact行Hashの共通符号化を履歴Writerへ渡す。
 * @trace ARCH-000008
 * @input currentBytes: 現在状態、recoveryId: 対象、repositoryBinding: 検証済み結合。
 * @returns 正規UTF-8行と末尾LF、またはnull。
 * @precondition 対象の要約と初回時刻がcheckpointへ固定済みである。
 * @postcondition 確認状態を行へ含めず、初回と確認済みで同じ本文を返す。
 * @effect N/A: メモリ内の検証と符号化だけ。
 * @failure 未固定、別対象、不正状態や行Hash不一致はnull。
 * @invariant 行の導出を物理保存、終端確認、削除許可にしない。
 * @boundary 現在状態の固定相関と履歴保存の値境界。
 * @security 任意の履歴本文、Path、秘密値を受けない。
 * @concurrency 保存と元版の再照合は物理Writerが所有する。
 */
export function prepareStateHistoryLine(
  currentBytes: unknown,
  recoveryId: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  const operation = current?.snapshot.operations.find(
    (value): value is ExecutionOperationRecord =>
      value.kind === "docker_task" && value.recoveryId === recoveryId,
  );
  return operationHistoryLine(operation);
}

/**
 * Core定義と管理実行参照を分離した新形式だけを復号する。
 * @responsibility 完全な区画検査・単一定義・管理行の一対一参照と既存の終端相関を保持する。
 * @trace ARCH-000004、ARCH-000008
 * @input input: 正規byte列、repositoryBinding: 対象Repository結合。
 * @returns 正本、管理実行のメモリ投影、本文Hash。拒否時null。
 * @precondition N/A: 未信頼byte列を拒否可能。
 * @postcondition Coreのみの対象に架空のOwner・Selection・Taskを生成しない。
 * @effect N/A: 値検査・メモリ投影だけ。
 * @failure 旧Schema、欠測、重複、孤立、定義Hash差、技術相関差はnull。
 * @invariant 管理投影は保存正本ではなく、Task定義はprojectsだけに保存する。
 * @boundary 新Schemaのcodec。保存先切替・Writer確定とは別。
 * @security unknown・元参照を保ち、現在Authorityを復元しない。
 * @concurrency N/A: 同期の値検査。
 */
export function decodeStateSnapshot(
  input: unknown,
  repositoryBinding: unknown,
): Readonly<{
  snapshot: ExecutionStateSnapshot;
  projects: readonly ProjectExecutionState[];
  payloadSha256: string;
}> | null {
  try {
    if (!isSha256Hex(repositoryBinding)) return null;
    const decoded = decodeExecutionStateBytes(input);
    const value = decoded?.value;
    if (
      !decoded ||
      !hasExecutionStateRecordKeys(value, [
        "schema",
        "revision",
        "previous",
        "repositoryBinding",
        "operations",
        "unresolvedRecoveries",
        "repositoryBindingId",
        "projects",
        "planVersions",
        "managedExecutions",
        "queueEntries",
        "workspaces",
        "leaseEvidence",
        "leaseIntents",
        "results",
        "historyPending",
        "decisions",
        "blockers",
      ])
    )
      return null;
    const snapshot = value as ExecutionStateSnapshot;
    if (
      snapshot.schema !== EXECUTION_STATE_SCHEMA ||
      snapshot.repositoryBinding !== repositoryBinding ||
      !Number.isSafeInteger(snapshot.revision) ||
      snapshot.revision < 1 ||
      (snapshot.revision === 1
        ? snapshot.previous !== null
        : !hasExecutionStateRecordKeys(snapshot.previous, [
            "revision",
            "payloadSha256",
          ]) ||
          snapshot.previous?.revision !== snapshot.revision - 1 ||
          !isSha256Hex(snapshot.previous?.payloadSha256)) ||
      !Array.isArray(snapshot.projects) ||
      !Array.isArray(snapshot.planVersions) ||
      !Array.isArray(snapshot.queueEntries) ||
      !Array.isArray(snapshot.managedExecutions)
    )
      return null;
    const operationReferences = inspectExecutionState(
      snapshot,
      repositoryBinding,
    );
    if (!operationReferences) return null;
    const definitions: ProjectDefinition[] = [];
    const definitionsByProjectId = new Map<string, ProjectDefinition>();
    for (const raw of snapshot.projects) {
      const definition = inspectExecutionProjectDefinition(raw);
      if (!definition || definitionsByProjectId.has(definition.projectId))
        return null;
      definitionsByProjectId.set(definition.projectId, definition);
      definitions.push(definition);
    }
    if (
      snapshot.repositoryBindingId === null &&
      (definitions.length > 0 || snapshot.managedExecutions.length > 0)
    )
      return null;
    const projects: ExecutionStoredManagedProject[] = [];
    const seen = new Set<string>();
    const queues = new Map(
      snapshot.queueEntries.map((queue) => [queue.queueId, queue]),
    );
    const planVersions = new Map<string, ExecutionPlanVersion>();
    for (const row of snapshot.planVersions) {
      if (
        !hasExecutionStateRecordKeys(row, [
          "projectId",
          "milestoneId",
          "definitionHash",
          "definition",
        ]) ||
        !validId(row.projectId) ||
        !validId(row.milestoneId) ||
        !isSha256Hex(row.definitionHash) ||
        planVersions.has(row.definitionHash) ||
        !inspectCompletePlanDefinition(row.definition) ||
        row.definitionHash !==
          hashExecutionPlanDefinition(
            row.projectId,
            row.milestoneId,
            row.definition,
          )
      )
        return null;
      planVersions.set(row.definitionHash, row);
    }
    const referencedPlans = new Set<string>();
    for (const execution of snapshot.managedExecutions) {
      if (
        !hasExecutionStateRecordKeys(execution, [
          "projectId",
          "milestoneId",
          "queueId",
          "definitionHash",
          "repositoryRevision",
          "generation",
          "decisionApplicationId",
          "milestone",
          "objectives",
          "taskExecutionSelections",
          "ownerGeneration",
          "maximumConcurrency",
          "tasks",
        ]) ||
        !validId(execution.projectId) ||
        !(execution.queueId === null || validId(execution.queueId)) ||
        !hasExecutionStateRecordKeys(execution.milestone, [
          "state",
          "criterionEvidenceIds",
        ]) ||
        !Array.isArray(execution.objectives) ||
        !Array.isArray(execution.tasks)
      )
        return null;
      const scope =
        execution.queueId === null
          ? `project:${execution.projectId}`
          : `queue:${execution.queueId}`;
      if (seen.has(scope)) return null;
      const definition = definitionsByProjectId.get(execution.projectId);
      const version = planVersions.get(execution.definitionHash);
      const queue =
        execution.queueId === null ? null : queues.get(execution.queueId);
      if (
        !definition ||
        definition.milestoneId !== execution.milestoneId ||
        (execution.queueId !== null &&
          (!validId(execution.queueId) ||
            !queue ||
            queue.projectId !== execution.projectId ||
            queue.milestoneId !== execution.milestoneId ||
            queue.repositoryRevision !== execution.repositoryRevision ||
            queue.singleTask !== undefined)) ||
        !version ||
        version.projectId !== execution.projectId ||
        version.milestoneId !== execution.milestoneId
      )
        return null;
      const plan = version.definition;
      if (
        (execution.queueId === null &&
          execution.definitionHash !==
            hashExecutionProjectDefinition(definition)) ||
        execution.objectives.length !== plan.objectives.length ||
        execution.tasks.length !== plan.tasks.length
      )
        return null;
      referencedPlans.add(execution.definitionHash);
      const taskIds = new Set<string>();
      const tasks: StoredTask[] = [];
      for (const task of execution.tasks) {
        if (
          !hasExecutionStateRecordKeys(task, [
            "taskId",
            "state",
            "attemptId",
            "operationId",
            "authorityBindingId",
            "startPhase",
            "settlement",
            "recoveryObligations",
            "retryCount",
            "supersededBy",
          ]) ||
          taskIds.has(task.taskId)
        )
          return null;
        const taskDefinition = plan.tasks[tasks.length];
        if (!taskDefinition || taskDefinition.id !== task.taskId) return null;
        taskIds.add(task.taskId);
        const { taskId: _taskId, ...record } = task;
        tasks.push(Object.freeze({ ...record, definition: taskDefinition }));
      }
      const objectives: ProjectExecutionState["objectives"][number][] = [];
      for (const objective of execution.objectives) {
        const objectiveDefinition = plan.objectives[objectives.length];
        if (
          !hasExecutionStateRecordKeys(objective, [
            "objectiveId",
            "state",
            "criterionEvidenceIds",
          ]) ||
          !objectiveDefinition ||
          objectiveDefinition.id !== objective.objectiveId
        )
          return null;
        objectives.push({
          definition: objectiveDefinition,
          state: objective.state,
          criterionEvidenceIds: objective.criterionEvidenceIds,
        });
      }
      if (
        execution.queueId === null &&
        (execution.repositoryRevision !== definition.repositoryRevision ||
          execution.generation !== definition.generation ||
          execution.decisionApplicationId !==
            definition.decisionApplicationId ||
          execution.milestone.state !== definition.milestone.state ||
          encodeStateValue(execution.milestone.criterionEvidenceIds) !==
            encodeStateValue(definition.milestone.criterionEvidenceIds) ||
          encodeStateValue(objectives) !==
            encodeStateValue(definition.objectives))
      )
        return null;
      seen.add(scope);
      projects.push(
        Object.freeze({
          contract: "crdd-execution-model/project-state/v3",
          projectId: execution.projectId,
          milestoneId: execution.milestoneId,
          repositoryRevision: execution.repositoryRevision,
          generation: execution.generation,
          decisionApplicationId: execution.decisionApplicationId,
          milestone: {
            id: execution.milestoneId,
            acceptanceCriteria: plan.milestoneAcceptanceCriteria,
            ...execution.milestone,
          },
          objectives,
          ...(execution.queueId === null ? {} : { queueId: execution.queueId }),
          taskExecutionSelections: execution.taskExecutionSelections,
          ownerGeneration: execution.ownerGeneration,
          maximumConcurrency: execution.maximumConcurrency,
          tasks: Object.freeze(tasks),
        }),
      );
    }
    if (
      referencedPlans.size !== planVersions.size ||
      projects.some(
        (project) =>
          project.queueId !== undefined &&
          seen.has(`project:${project.projectId}`),
      )
    )
      return null;
    const projection = projectExecutionSnapshotSections(
      snapshot,
      Object.freeze(projects),
      decoded.payloadSha256,
      definitions,
      operationReferences,
    );
    return projection
      ? Object.freeze({
          snapshot,
          projects: projection.projects,
          payloadSha256: decoded.payloadSha256,
        })
      : null;
  } catch {
    return null;
  }
}

/**
 * Task固有の元事実と参照した技術記録から状態を投影する。
 * @responsibility cleanupと結果不明を別に導出し、欠落参照を成功へ畳まない。
 * @trace ARCH-000004、ARCH-000008
 * @input input: Task境界の元事実、snapshot: codecで検証済みの技術現在区画。
 * @returns 二つの公開状態、又は元事実・参照が不正な場合のnull。
 * @precondition 呼出し元がTask／Attemptと参照集合の結合を検証する。
 * @postcondition OperationのないExecutorの観測とDockerの資源観測を混同しない。
 * @effect N/A: メモリ内の同期投影だけ。
 * @failure 未知kind、欠落・重複・別種の回復参照はnull。
 * @invariant 参照中Operationを履歴だけへ移した状態を受理しない。
 * @boundary 単一保存codecの内部値と既存Task状態。
 * @security 保存値だけで実資源を観測したとは扱わない。
 * @concurrency N/A: Writer、Lock、外部Readerを呼び出さない。
 */
export function projectTaskSettlement(
  input: unknown,
  snapshot: Pick<ExecutionStateSnapshot, "operations" | "unresolvedRecoveries">,
  taskReferences?: NonNullable<
    ReturnType<typeof inspectExecutionState>
  >["tasks"],
): Readonly<{ cleanupConfirmed: boolean; recoveryUnresolved: boolean }> | null {
  try {
    const fact: unknown = JSON.parse(encodeStateValue(input));
    if (!isStateObject(fact) || types.isProxy(fact)) return null;
    if (fact.kind === "pending" || fact.kind === "unissued") {
      if (!hasStateKeys(fact, ["kind"])) return null;
      return Object.freeze({
        cleanupConfirmed: fact.kind === "unissued",
        recoveryUnresolved: false,
      });
    }
    if (fact.kind === "executor_result") {
      if (
        !hasStateKeys(fact, [
          "kind",
          "cleanupConfirmed",
          "recoveryUnresolved",
        ]) ||
        typeof fact.cleanupConfirmed !== "boolean" ||
        typeof fact.recoveryUnresolved !== "boolean"
      )
        return null;
      return Object.freeze({
        cleanupConfirmed: fact.cleanupConfirmed,
        recoveryUnresolved: fact.recoveryUnresolved,
      });
    }
    if (
      fact.kind !== "operations" ||
      !hasStateKeys(fact, ["kind", "recoveryIds", "resultUnresolved"]) ||
      typeof fact.resultUnresolved !== "boolean" ||
      !Array.isArray(fact.recoveryIds) ||
      fact.recoveryIds.length === 0 ||
      !fact.recoveryIds.every((id) => typeof id === "string") ||
      new Set(fact.recoveryIds).size !== fact.recoveryIds.length
    )
      return null;
    const recoveryIds = fact.recoveryIds as readonly string[];
    const byId =
      !taskReferences && recoveryIds.length > 1
        ? new Map<string, ExecutionStateSnapshot["operations"][number]>()
        : null;
    if (byId)
      for (const operation of snapshot.operations)
        if (!byId.has(operation.recoveryId))
          byId.set(operation.recoveryId, operation);
    const operations = recoveryIds.map((id) =>
      taskReferences
        ? taskReferences.get(id)?.operation
        : byId
          ? byId.get(id)
          : snapshot.operations.find(
              (operation) => operation.recoveryId === id,
            ),
    );
    if (operations.some((operation) => operation?.kind !== "docker_task"))
      return null;
    const hosts =
      byId && !fact.resultUnresolved
        ? indexOperationHosts(snapshot.operations)
        : null;
    return Object.freeze({
      cleanupConfirmed:
        !fact.resultUnresolved &&
        operations.every(
          (operation) =>
            operation?.kind === "docker_task" &&
            operation.phase !== "executing" &&
            operation.outcome?.cleanupConfirmed === true &&
            (taskReferences
              ? taskReferences.get(operation.recoveryId)?.host
              : hosts
                ? hosts.get(JSON.parse(operation.identityJson).operationId)
                : readOperationHost(snapshot.operations, operation)
            )?.cleanup === "confirmed" &&
            operation.lease === "released" &&
            operation.execution.ownerEffect === "disabled" &&
            (operation.dockerRestart === null ||
              isDockerRestartCheckpointSettled(operation.dockerRestart)) &&
            areTaskResourcesSettled(operation),
        ),
      recoveryUnresolved: fact.resultUnresolved,
    });
  } catch {
    return null;
  }
}

/**
 * Task現在区画を保存改訂と物理Envelopeから独立して検証する。
 * @responsibility Task、Queue、Workspace、Lease、判断、統合結果と履歴参照の相関を所有する。
 * @trace ARCH-000004
 * @input snapshot: 復号済み現在区画、binding: 期待する業務Repository結合。
 * @returns 全区画と相互参照が有効な場合だけtrue。
 * @precondition JSON入力とRoot情報は呼出し側で検証する。
 * @postcondition 旧形式の欠落を補完せず、孤立した参照を拒否する。
 * @effect N/A: 同期の値検査だけ。
 * @failure 不正構造と相関不一致はfalse。
 * @invariant 業務世代、実行IDと保存改訂を混同しない。
 * @boundary 保存EnvelopeとTask現在モデル。
 * @security 記録から実効LeaseやAuthorityを復元しない。
 * @concurrency N/A: 保存・排他取得を行わない。
 */
export function validTaskState(
  snapshot: Omit<
    Snapshot,
    "schema" | "schemaRevision" | "repositoryRootHash" | "snapshotRevision"
  >,
  binding: string,
): boolean {
  if (!Array.isArray(snapshot.projects) || !snapshot.projects.every(validState))
    return false;
  const queues = new Map(
    snapshot.queueEntries.map((queue) => [queue.queueId, queue]),
  );
  const projects = new Map<string, { projectId: string }>();
  const graphs = new Set<string>();
  for (const project of snapshot.projects) {
    const queue =
      project.queueId === undefined ? undefined : queues.get(project.queueId);
    const key =
      project.queueId === undefined
        ? `project:${project.projectId}`
        : `queue:${project.queueId}`;
    if (
      graphs.has(key) ||
      (project.queueId !== undefined &&
        (!queue ||
          queue.singleTask !== undefined ||
          queue.projectId !== project.projectId ||
          queue.milestoneId !== project.milestoneId ||
          queue.repositoryRevision !== project.repositoryRevision))
    )
      return false;
    graphs.add(key);
    projects.set(project.projectId, project);
  }
  if (
    snapshot.projects.some(
      (project) =>
        project.queueId !== undefined &&
        graphs.has(`project:${project.projectId}`),
    )
  )
    return false;
  return validExecutionTaskReferences(
    { ...snapshot, projects: [...projects.values()] },
    binding,
  );
}

/**
 * 定義の存在と受付・判断・Lease等の共通参照を同じSnapshotで検査する。
 * @responsibility CoreのみのProjectも正本の対象集合へ含め、技術状態を補完しない。
 * @trace ARCH-000004、ARCH-000008
 * @input snapshot: 個別モデルの検査後の共通区画、binding: Repository結合。
 * @returns 参照相関をすべて満たす場合true。
 * @precondition 区画は正規JSONの復号結果であり、Project値は呼出し側が検査済み。
 * @postcondition 定義対象の不存在と不正な参照を区別せず成功へ補完しない。
 * @effect N/A: 値検査だけ。
 * @failure 不正・重複・孤立参照はfalse。
 * @invariant Projectの値検査は呼出し側のCore／管理実行Ownerが行う。
 * @boundary 定義と管理実行の共通保存内参照。
 * @security 記録を現在の権限や実資源不存在の証拠にしない。
 * @concurrency N/A: 同期の局所処理。
 */
function validExecutionTaskReferences(
  snapshot: Omit<
    Snapshot,
    | "schema"
    | "schemaRevision"
    | "repositoryRootHash"
    | "snapshotRevision"
    | "projects"
  > &
    Readonly<{ projects: readonly Readonly<{ projectId: string }>[] }>,
  binding: string,
): boolean {
  if (
    !validateDecisionCollections(
      snapshot.decisions,
      snapshot.blockers,
      snapshot.projects.map((project) => project.projectId),
      snapshot.queueEntries,
    )
  )
    return false;
  for (const key of [
    "projects",
    "queueEntries",
    "leaseEvidence",
    "leaseIntents",
    "results",
    "historyPending",
  ] as const)
    if (!Array.isArray(snapshot[key])) return false;
  if (!(snapshot.queueEntries as unknown[]).every(validQueueEntry))
    return false;
  if (
    !Array.isArray(snapshot.workspaces) ||
    !snapshot.workspaces.every(validWorkspace) ||
    new Set(snapshot.workspaces.map((item) => item.workspaceId)).size !==
      snapshot.workspaces.length
  )
    return false;
  if (
    snapshot.queueEntries.some(
      (entry) =>
        !entry.historySettled &&
        entry.workspaceId != null &&
        !snapshot.workspaces.some(
          (workspace) => workspace.workspaceId === entry.workspaceId,
        ),
    )
  )
    return false;
  const projects = new Set(snapshot.projects.map((item) => item.projectId));
  const queues = new Map(
    snapshot.queueEntries.map((item) => [item.queueId, item]),
  );
  if (
    projects.size !== snapshot.projects.length ||
    queues.size !== snapshot.queueEntries.length ||
    snapshot.queueEntries.some(
      (item) => !item.singleTask && !projects.has(item.projectId),
    )
  )
    return false;
  const evidenceGroups = new Map<string, LeaseEvidenceEnvelope[]>();
  for (const record of snapshot.leaseEvidence) {
    if (
      !isStateObject(record) ||
      !hasStateKeys(record, [
        "schema",
        "schemaRevision",
        "recordKind",
        "repositoryBindingId",
        "projectId",
        "createdGeneration",
        "updatedGeneration",
        "contentHash",
        "content",
      ]) ||
      record.schema !== STORAGE_CONTRACT ||
      record.schemaRevision !== 1 ||
      record.recordKind !== "lease-evidence" ||
      record.repositoryBindingId !== binding ||
      !validId(record.projectId) ||
      !validLeaseEvidence(record.content) ||
      record.createdGeneration !== 1 ||
      record.updatedGeneration !==
        (record.content.disposition === "acquired" ? 1 : 2) ||
      record.contentHash !== hashStateText(encodeStateValue(record.content)) ||
      queues.get(record.content.queueId)?.projectId !== record.projectId
    )
      return false;
    const key = `${record.content.queueId}\0${record.content.ownerGeneration}`;
    const groups = evidenceGroups.get(key) ?? [];
    groups.push(record);
    evidenceGroups.set(key, groups);
  }
  for (const groups of evidenceGroups.values()) {
    const acquired = groups.find(
      (item) => item.content.disposition === "acquired",
    );
    if (
      (!acquired &&
        !(
          groups.length === 1 &&
          groups[0]?.content.disposition === "acquisition_unknown_closed"
        )) ||
      groups.length > 2 ||
      new Set(groups.map((item) => item.content.disposition)).size !==
        groups.length ||
      groups.some(
        (item) =>
          item.projectId !== groups[0]?.projectId ||
          item.content.queueId !== groups[0]?.content.queueId ||
          item.content.ownerProcessId !== groups[0]?.content.ownerProcessId ||
          (acquired &&
            item.content.disposition === "acquisition_unknown_closed"),
      )
    )
      return false;
  }
  const intents = new Set<string>();
  const intentOwners = new Map<string, string>();
  for (const item of snapshot.leaseIntents) {
    if (
      !isStateObject(item) ||
      !hasStateKeys(item, [
        "projectId",
        "queueId",
        "kind",
        "ownerGeneration",
        "ownerProcessId",
        "recoveryId",
        "phase",
        "physicalIdentity",
        ...(Object.hasOwn(item, "recoveryGeneration")
          ? ["recoveryGeneration"]
          : []),
      ]) ||
      (Object.hasOwn(item, "recoveryGeneration") &&
        (!Number.isSafeInteger(item.recoveryGeneration) ||
          Number(item.recoveryGeneration) < 1 ||
          !queues.get(item.queueId)?.singleTask)) ||
      !validId(item.projectId) ||
      queues.get(item.queueId)?.projectId !== item.projectId ||
      item.kind !== "project-operation" ||
      !validId(item.ownerGeneration) ||
      !Number.isSafeInteger(item.ownerProcessId) ||
      item.ownerProcessId < 1 ||
      item.recoveryId !==
        leaseAcquisitionRecoveryId(
          binding,
          item.projectId,
          item.queueId,
          item.kind,
        ) ||
      ![
        "acquisition_pending",
        "acquisition_reserved",
        "lock_owned",
        "release_pending",
        "recovery_pending",
      ].includes(item.phase)
    )
      return false;
    if (
      !(
        ((item.phase === "acquisition_pending" ||
          item.phase === "acquisition_reserved" ||
          item.phase === "recovery_pending") &&
          item.physicalIdentity === null) ||
        (item.phase !== "acquisition_pending" &&
          item.phase !== "acquisition_reserved" &&
          typeof item.physicalIdentity === "string" &&
          HASH.test(item.physicalIdentity))
      )
    )
      return false;
    const leaseKey = item.queueId;
    const key = `${leaseKey}\0${item.ownerGeneration}\0${item.phase}`;
    const ownerKey = `${item.ownerGeneration}\0${item.ownerProcessId}\0${item.queueId}\0${item.projectId}\0${item.recoveryGeneration ?? ""}`;
    const evidence = evidenceGroups.get(`${leaseKey}\0${item.ownerGeneration}`);
    if (
      evidence?.some(
        (record) =>
          record.projectId !== item.projectId ||
          record.content.queueId !== item.queueId ||
          record.content.ownerProcessId !== item.ownerProcessId,
      )
    )
      return false;
    if (intentOwners.has(leaseKey) && intentOwners.get(leaseKey) !== ownerKey)
      return false;
    intentOwners.set(leaseKey, ownerKey);
    if (intents.has(key)) return false;
    intents.add(key);
  }
  const activeScopes = new Set<string | null>();
  for (const queue of snapshot.queueEntries) {
    if (!intentOwners.has(queue.queueId) && queue.ownerGeneration === null)
      continue;
    const scope = queue.workspaceId ?? null;
    if (
      activeScopes.has(null) ||
      activeScopes.has(scope) ||
      (scope === null && activeScopes.size > 0)
    )
      return false;
    activeScopes.add(scope);
  }
  const results = new Set<string>();
  for (const item of snapshot.results) {
    if (
      !validWorkspaceMergeReceiptRecord(item) ||
      item.repositoryBindingId !== binding ||
      (queues.has(item.queueId) &&
        (queues.get(item.queueId)?.projectId !== item.projectId ||
          queues.get(item.queueId)?.milestoneId !== item.milestoneId))
    )
      return false;
    const key = `${item.projectId}\0${item.identity}`;
    if (results.has(key)) return false;
    results.add(key);
  }
  const history = new Set<string>();
  for (const item of snapshot.historyPending) {
    historyRow(item, Date.now());
    if (history.has(item.id)) return false;
    history.add(item.id);
  }
  for (const groups of evidenceGroups.values()) {
    const acquired = groups.find(
      (item) => item.content.disposition === "acquired",
    );
    if (
      groups.length === 1 &&
      acquired &&
      !snapshot.leaseIntents.some(
        (item) =>
          item.projectId === acquired.projectId &&
          item.queueId === acquired.content.queueId &&
          item.kind === acquired.content.kind &&
          item.ownerGeneration === acquired.content.ownerGeneration &&
          item.ownerProcessId === acquired.content.ownerProcessId &&
          item.phase === "lock_owned",
      )
    )
      return false;
  }
  return true;
}

/**
 * CoordinatorのTaskと技術実行を閉じた保存形式として検証する。
 * @responsibility Task・Queue・Workspaceと固定操作情報、現在資源、未解決回復、受領、履歴の構造・相関を所有する。
 * @trace ARCH-000004、ARCH-000008
 */

export const EXECUTION_STATE_SCHEMA = "crdd-execution-model/state/v12";

// Queue results may carry an exact opaque result or recovery reference.
// These references use the same closed character set as stable IDs, but can
// exceed the 128-character limit of ordinary project-local identifiers.

/**
 * 技術記録を完全な値へ投影し、定義集合との相関を検査する。
 * @responsibility 受領本文・終端導出・exact操作参照を一度だけ実装する。
 * @trace ARCH-000004、ARCH-000008
 * @input snapshot: 共通区画と管理Task値、Repository結合、本文Hash、定義対象集合。
 * @returns 検査済み投影、又はnull。
 * @precondition 正規JSONから得た共通区画と検査済み定義対象を受け取る。
 * @postcondition 同じ受領を別Task・別世代へ流用しない。
 * @effect N/A: 局所の値検査だけ。
 * @failure 欠測・不一致・孤立参照はnull。
 * @invariant Coreだけの対象に偽のTask・Selection・Ownerを作らない。
 * @boundary 正本と管理実行用のメモリ投影。旧形式Readerではない。
 * @security 成功から保存確定・実資源不存在・現在Authorityを推定しない。
 * @concurrency N/A: 同期の局所処理。
 */
function projectExecutionSnapshotSections(
  snapshot: ExecutionStateSnapshot,
  managedProjects: readonly ExecutionStoredManagedProject[],
  payloadSha256: string,
  definitionProjects: readonly Readonly<{ projectId: string }>[],
  operationReferences: NonNullable<ReturnType<typeof inspectExecutionState>>,
) {
  const claimedOperations = new Set<string>();
  const projects: ProjectExecutionState[] = [];
  for (const project of managedProjects) {
    if (!Array.isArray(project.tasks)) return null;
    const tasks: ProjectTaskRecord[] = [];
    for (const task of project.tasks) {
      if (
        !hasExecutionStateRecordKeys(task, [
          "definition",
          "state",
          "attemptId",
          "operationId",
          "authorityBindingId",
          "startPhase",
          "settlement",
          "recoveryObligations",
          "retryCount",
          "supersededBy",
        ]) ||
        !Array.isArray(task.recoveryObligations)
      )
        return null;
      const settlement = projectTaskSettlement(
        task.settlement,
        snapshot,
        operationReferences.tasks,
      );
      if (!settlement) return null;
      const matching =
        task.operationId === null
          ? []
          : (operationReferences.recoveryIdsByTask.get(task.operationId) ?? []);
      const referenced =
        task.settlement.kind === "operations"
          ? task.settlement.recoveryIds
          : [];
      const referencedIds = new Set(referenced);
      if (
        matching.length !== referenced.length ||
        matching.some((id) => !referencedIds.has(id)) ||
        referenced.some((id: string) => claimedOperations.has(id))
      )
        return null;
      for (const id of referenced) claimedOperations.add(id);
      const recoveryObligations: ProjectTaskRecoveryObligation[] = [];
      for (const obligation of task.recoveryObligations) {
        if (obligation.kind !== "docker") {
          if (
            !hasExecutionStateRecordKeys(obligation, [
              "kind",
              "recoveryId",
              "phase",
            ])
          )
            return null;
          recoveryObligations.push(obligation);
          continue;
        }
        if (
          !hasExecutionStateRecordKeys(obligation, [
            "kind",
            "recoveryId",
            "phase",
          ])
        )
          return null;
        const observed = projectTaskSettlement(
          {
            kind: "operations",
            recoveryIds: [obligation.recoveryId],
            resultUnresolved: false,
          },
          snapshot,
          operationReferences.tasks,
        );
        if (
          (!observed && obligation.phase !== "settled") ||
          (observed &&
            !observed.cleanupConfirmed &&
            obligation.phase === "settled")
        )
          return null;
        recoveryObligations.push({
          ...obligation,
          phase: observed
            ? observed.cleanupConfirmed
              ? "settled"
              : obligation.phase
            : "settled",
        });
      }
      const {
        settlement: _settlement,
        recoveryObligations: _obligations,
        ...record
      } = task;
      tasks.push(
        Object.freeze({
          ...record,
          ...settlement,
          recoveryObligations,
        }),
      );
    }
    projects.push(Object.freeze({ ...project, tasks: Object.freeze(tasks) }));
  }
  const taskSections = {
    ...snapshot,
    repositoryBindingId: snapshot.repositoryBindingId ?? "",
    projects,
  };
  if (snapshot.repositoryBindingId === null) {
    if (
      snapshot.repositoryBindingId !== null ||
      [
        "projects",
        "queueEntries",
        "workspaces",
        "leaseEvidence",
        "leaseIntents",
        "results",
        "historyPending",
        "decisions",
        "blockers",
      ].some(
        (key) =>
          !Array.isArray(
            (snapshot as unknown as Record<string, unknown>)[key],
          ) ||
          ((snapshot as unknown as Record<string, unknown[]>)[key]?.length ??
            -1) !== 0,
      )
    )
      return null;
  } else if (
    !validId(snapshot.repositoryBindingId) ||
    !projects.every(validState) ||
    !validExecutionTaskReferences(
      { ...taskSections, projects: definitionProjects },
      snapshot.repositoryBindingId,
    )
  )
    return null;
  return Object.freeze({
    snapshot,
    projects: Object.freeze(projects),
    payloadSha256,
  });
}

/**
 * 現在状態の全区画と既存結合を検証する。
 * @responsibility 部分codecを完全保存形式として受理しない。
 * @trace ARCH-000004
 * @input value: JSON値、binding: 期待Repository結合、rootHash: 取得済みRoot結合。
 * @returns 閉じたSnapshotとして有効か。
 * @precondition JSON値だけを渡す。
 * @postcondition 参照、証拠、受付結合、結果と終了要約を検証する。
 * @effect N/A: 値検証のみ。
 * @failure 不正形状・未知区画・孤立参照はfalse。
 * @invariant Owner状態や清掃を推定しない。
 * @boundary JSONから保存契約。
 * @security 既存保護情報を新規発行しない。
 * @concurrency N/A: 同期検証。
 */
export function validSnapshot(
  value: unknown,
  binding: string,
  rootHash: string,
): value is Snapshot {
  try {
    if (
      !isStateObject(value) ||
      !hasStateKeys(value, [
        "schema",
        "schemaRevision",
        "repositoryRootHash",
        "repositoryBindingId",
        "snapshotRevision",
        "projects",
        "queueEntries",
        "leaseEvidence",
        "leaseIntents",
        "results",
        "historyPending",
        "decisions",
        "blockers",
        "workspaces",
      ]) ||
      value.schema !== PROJECT_SNAPSHOT_SCHEMA ||
      value.schemaRevision !== 9 ||
      value.repositoryBindingId !== binding ||
      value.repositoryRootHash !== rootHash ||
      !validId(binding) ||
      !isSha256Hex(rootHash) ||
      !Number.isSafeInteger(value.snapshotRevision) ||
      Number(value.snapshotRevision) < 1
    )
      return false;
    return validTaskState(value as unknown as Snapshot, binding);
  } catch {
    return false;
  }
}

/**
 * 修復の保存用途を同じ純粋な候補検査へ明示的に接続する。
 * @responsibility 外側・Kernel内で同じ用途別の完全再導出を行う。
 * @trace ARCH-000008
 * @input before、candidate: 元版と候補、recoveryId: exact参照、purpose: 閉じた保存用途、binding: Repository結合。
 * @returns 用途固有の検査が成立する場合だけtrue。
 * @precondition 保存Ownerと物理元版は呼出し側が再確認する。
 * @postcondition 通常更新へ専用変更をfallbackしない。
 * @effect N/A: メモリ検査だけ。
 * @failure 未知用途・不正候補・用途違いはfalse。
 * @invariant 同値進捗の純粋成立を物理保存完了と同一視しない。
 * @boundary 専用保存入口と既存値モデル。
 * @security 用途も保存値も実資源処置を許可しない。
 * @concurrency 元版CASと排他の保証は既存物理Writerが所有する。
 */
export function validateRepairWriteCandidate(
  before: unknown,
  candidate: unknown,
  recoveryId: string,
  purpose: unknown,
  binding: string,
): boolean {
  switch (purpose) {
    case "checkpoint":
      return validateStateTransition(before, candidate, binding);
    case "session_begin":
      return validateStateRepairSessionTransition(
        before,
        candidate,
        recoveryId,
        binding,
      );
    case "retention_handoff":
      return validateStateRepairRetentionHandoffTransition(
        before,
        candidate,
        recoveryId,
        binding,
      );
    case "disposal_decision":
    case "disposal_primary":
    case "disposal_failed":
    case "disposal_auxiliary":
      return validateStateRepairDisposalTransition(
        before,
        candidate,
        recoveryId,
        purpose.slice("disposal_".length),
        binding,
      );
    default:
      return false;
  }
}

/**
 * 検査済みStateの保持参照と必須行の相関を一つの元版から投影する。
 * @responsibility 判断・未搬送・未解決・現在操作の参照をHistoryへ渡す。
 * @trace ARCH-000008
 * @input snapshot: 全体Codec検査済みの同じ現在State。
 * @returns 保持参照と必須Hash、又は判断投影不正のnull。
 * @precondition 呼出側がStateを同じ結合で復号する。
 * @postcondition 行の存在や保存確定は推定しない。
 * @effect N/A: メモリ内投影だけ。
 * @failure 判断イベントの相関不正はnull。
 * @invariant 全参照のHashを投影し、別操作の追記でだけ未出版Task行の欠測を許す。
 * @boundary Stateの参照整合とHistoryの選別。
 * @security 保存・退役Authorityを生成しない。
 * @concurrency 外部読取りや時点の追加取得をしない。
 */
function projectHistoryRetentionReferences(
  snapshot: ExecutionStateSnapshot,
): HistoryRetentionReferences | null {
  const protectedRecoveries = new Set<string>();
  const requiredRows: HistoryRetentionReferences["requiredRows"][number][] = [];
  for (const decision of snapshot.decisions) {
    const events = projectDecisionHistory(decision);
    if (!events) return null;
    for (const event of events)
      protectedRecoveries.add(`decision-history.${event.eventId}`);
  }
  for (const row of snapshot.historyPending)
    protectedRecoveries.add(`task-history.${row.id}`);
  for (const recovery of snapshot.unresolvedRecoveries)
    protectedRecoveries.add(recovery.recoveryId);
  for (const operation of snapshot.operations) {
    if (operation.kind === "host_operation") continue;
    if (!operation.history) continue;
    protectedRecoveries.add(operation.recoveryId);
    requiredRows.push({
      recoveryId: operation.recoveryId,
      lineSha256: operation.history.lineSha256,
      summarySha256: operation.summarySha256,
      ...(operation.kind === "docker_task" && !operation.history.confirmed
        ? { unpublishedTask: true as const }
        : {}),
    });
  }
  return { protectedRecoveries, requiredRows };
}

/**
 * 検査済み終了履歴から保持期間内・保持期限前・未終了参照の行を残す候補を作る。
 * @responsibility 期間整理と保存確認の順序を現在状態へ結合する。
 * @trace ARCH-000008
 * @input currentBytes: 現在Snapshot、historyBytes: 履歴本文、now: 固定UTC時刻、retentionDays: 設定日数、repositoryBinding: 現在結合。
 * @returns 元の行順と本文を維持した候補、またはnull。
 * @precondition 更新排他内の元File実体・版・設定を物理Writerが再照合する。
 * @postcondition 未確認行は期限外でも保持し、確認済みの欠落行を再追加しない。
 * @effect N/A: メモリ内の候補生成だけ。
 * @failure 全行検査失敗、設定不正、必須行欠落または相関不一致はnull。追記時だけ別Taskの未出版は許容。
 * @invariant 件数・容量を理由に削除せず、状態の操作・搬送を変更しない。
 * @boundary 現在状態と通常履歴の保持期間。
 * @security 候補生成は実保存・読戻し・操作除去のAuthorityを発行しない。
 * @concurrency 判定時刻・設定と元本文への結合を保存側が保持する。
 */
export function prepareHistoryRetention(
  currentBytes: unknown,
  historyBytes: unknown,
  now: unknown,
  retentionDays: unknown,
  repositoryBinding: unknown,
  publishingRecoveryId?: string,
): Buffer | null {
  const current = decodeStateSnapshot(currentBytes, repositoryBinding);
  return current
    ? retainHistoryFromSnapshot(
        current.snapshot,
        historyBytes,
        now,
        retentionDays,
        publishingRecoveryId,
      )
    : null;
}

/** 検査済みStateから、履歴保持に必要な参照だけを導出する。 @trace ARCH-000008 */
export function retainHistoryFromSnapshot(
  snapshot: ExecutionStateSnapshot,
  historyBytes: unknown,
  now: unknown,
  retentionDays: unknown,
  publishingRecoveryId?: string,
): Buffer | null {
  const rows = decodeHistoryRows(historyBytes);
  if (!rows) return null;
  const references = projectHistoryRetentionReferences(snapshot);
  return references
    ? retainHistoryRows(
        rows,
        references,
        now,
        retentionDays,
        publishingRecoveryId,
      )
    : null;
}

/**
 * 要約可能なTask操作の履歴要約を、導出元StateのHashへ結合する。
 * @responsibility 非executing・outcome存在を保ち、要約Hash計算はHistoryへ委譲する。
 * @trace ARCH-000008
 * @input operation: 同版の検査済みTask操作、sourcePayloadSha256: Decoderが得た元本文Hash。
 * @returns 履歴要約・両Hash、未終端・固定Hash差はnull。
 * @precondition 呼出し元がState本文とRepository結合を検査済み。
 * @postcondition 一次失敗・不明値を変換せず、元Hashをそのまま付加する。
 * @effect N/A: 保存しない同期の値計算。
 * @failure 意味計算の例外は既存Task入口のcatchに委ねる。
 * @invariant sourcePayloadSha256の付加はHistory自身のState検証ではない。
 * @boundary Taskの要約条件と同版State。
 * @security 値やHashを保存・操作Authorityへ昇格しない。
 * @concurrency 同じ同期呼出し内だけで利用し、Writerのfresh照合を維持する。
 */
function stateHistorySummary(
  operation: ExecutionOperationRecord | undefined,
  sourcePayloadSha256: string,
) {
  if (!operation || operation.phase === "executing" || !operation.outcome)
    return null;
  const summary = prepareHistorySummary(
    operationSummaryBytes(operation),
    operation.summarySha256,
  );
  return summary ? Object.freeze({ ...summary, sourcePayloadSha256 }) : null;
}

/**
 * 要約可能なRepair操作の履歴要約を、導出元StateのHashへ結合する。
 * @responsibility AttemptのrepairCanSummarizeを先に適用し、HistoryへAttempt検査の依存を追加しない。
 * @trace ARCH-000008
 * @input operation: 同版の検査済みRepair操作、sourcePayloadSha256: 元本文Hash。
 * @returns 修復要約・両Hash、要約不能・固定Hash差はnull。
 * @precondition 呼出し元がState本文とRepository結合を検査済み。
 * @postcondition 保持／廃棄・失敗の既存要約条件を維持する。
 * @effect N/A: 保存しない同期の値計算。
 * @failure Attempt／Historyの例外を握り潰さずRepair入口へ伝播する。
 * @invariant 元StateのHashと履歴要約Hashを同じ根拠と扱わない。
 * @boundary Repairの要約条件と同版State。
 * @security 値やHashを保存・操作Authorityへ昇格しない。
 * @concurrency 同じ同期呼出し内だけで利用し、Writerのfresh照合を維持する。
 */
function repairHistorySummary(
  operation: RepairOperationRecord | undefined,
  sourcePayloadSha256: string,
) {
  if (!operation || !repairCanSummarize(operation)) return null;
  const summary = prepareHistorySummary(
    repairSummaryBytes(operation),
    operation.summarySha256,
  );
  return summary ? Object.freeze({ ...summary, sourcePayloadSha256 }) : null;
}

export type DecodedExecutionState = NonNullable<
  ReturnType<typeof decodeStateSnapshot>
>;

export type TaskHistorySnapshot = Readonly<{
  bytes: Buffer;
  decoded: DecodedExecutionState;
}>;

/**
 * Task履歴を同じ元Snapshotへ結合し、全体遷移を検査する。
 * @responsibility Host清掃・Lease解放・Owner無効化・資源終端と初回falseを共同確認する。
 * @trace ARCH-000008
 * @input current: 検査済み元版、recoveryId/occurredAt/confirmed: 固定対象と履歴値、repositoryBinding: 結合、observedCandidate: 同じLock内で検査済みの候補。
 * @returns 固定条件を満たすSnapshot候補、またはnull。
 * @precondition 呼出し元の検査済みStateと元本文が同一の同期呼出しに属する。
 * @postcondition 対象Operationの履歴相関とSnapshotの改訂・previousだけを更新し、対象外操作を保持する。
 * @effect N/A: 保存しない同期の値計算。
 * @failure 未終端・不正時刻・初回true・不許可遷移はnull。
 * @invariant 候補成功を実保存・Process終了・Cleanup成立と扱わない。
 * @boundary History相関と全State改訂。
 * @security 値やHashを保存・操作Authorityへ昇格しない。
 * @concurrency 候補の完全一致時だけ検査結果を再利用し、遷移検査とWriterのfresh照合を維持する。
 */
export function prepareTaskHistorySnapshot(
  current: DecodedExecutionState,
  recoveryId: unknown,
  occurredAt: unknown,
  confirmed: unknown,
  repositoryBinding: unknown,
  observedCandidate?: TaskHistorySnapshot,
): TaskHistorySnapshot | null {
  if (
    typeof recoveryId !== "string" ||
    typeof occurredAt !== "string" ||
    typeof confirmed !== "boolean"
  )
    return null;
  const time = Date.parse(occurredAt);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== occurredAt)
    return null;
  const operation = current.snapshot.operations.find(
    (item): item is ExecutionOperationRecord =>
      item.kind === "docker_task" && item.recoveryId === recoveryId,
  );
  if (
    !operation ||
    operation.phase === "executing" ||
    !operation.outcome?.cleanupConfirmed ||
    readOperationHost(current.snapshot.operations, operation)?.cleanup !==
      "confirmed" ||
    operation.lease !== "released" ||
    operation.execution.ownerEffect !== "disabled" ||
    !areTaskResourcesSettled(operation)
  )
    return null;
  if (!operation.history && confirmed) return null;
  const fixed = fixTaskHistory(
    operation,
    current.payloadSha256,
    occurredAt,
    confirmed,
  );
  if (!fixed) return null;
  const next = {
    ...current.snapshot,
    revision: current.snapshot.revision + 1,
    previous: {
      revision: current.snapshot.revision,
      payloadSha256: current.payloadSha256,
    },
    operations: current.snapshot.operations.map((item) =>
      item !== operation ? item : fixed,
    ),
  };
  const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
  if (
    observedCandidate &&
    (!observedCandidate.bytes.equals(bytes) ||
      observedCandidate.decoded.snapshot.repositoryBinding !==
        repositoryBinding)
  )
    return null;
  const decoded =
    observedCandidate?.decoded ?? decodeStateSnapshot(bytes, repositoryBinding);
  return decoded && validateDecodedStateTransition(current, decoded)
    ? { bytes, decoded }
    : null;
}

function fixTaskHistory(
  operation: ExecutionOperationRecord,
  sourcePayloadSha256: string,
  occurredAt: string,
  confirmed: boolean,
): ExecutionOperationRecord | null {
  const summary = stateHistorySummary(operation, sourcePayloadSha256);
  if (!summary) return null;
  return {
    ...operation,
    summarySha256: summary.summarySha256,
    history: {
      occurredAt,
      lineSha256: createHash("sha256")
        .update(historyLineBytes(operation, occurredAt))
        .digest("hex"),
      confirmed,
    },
  };
}

/**
 * 回復時、実行Ownerが無効で資源が終端したTaskだけを一改訂で終了・履歴固定する。
 * @responsibility 既存の終了保存と初回履歴固定を同じ元版へ結合する。
 * @trace ARCH-000008
 * @input current: 検査済み元版、recoveryId/operationId: 正確な対象、occurredAt: 固定UTC時刻。
 * @returns 正規候補、更新不要、または対象外・不整合ならnull。
 * @precondition Writerは別途現在Owner、元版、遷移、CASを照合する。
 * @postcondition 対象Task以外を変更せず、履歴は未確認のまま固定する。
 * @effect N/A: 値計算のみ。
 * @failure 回収未完了や既に終了保存済みなら候補を作らない。
 * @invariant 履歴未掲載を確認済みにしない。
 * @boundary Task回復終端と履歴固定。
 * @security 時刻やHashから保存権限を導出しない。
 * @concurrency 元版と候補の対応をWriterの排他内で再導出する。
 */
export function prepareRecoveryTerminalSnapshot(
  current: NonNullable<ReturnType<typeof decodeStateSnapshot>>,
  recoveryId: string,
  operationId: string | undefined,
  occurredAt: string,
): { status: "unchanged" } | { status: "prepared"; bytes: Buffer } | null {
  const { snapshot, payloadSha256 } = current;
  const operation = snapshot.operations.find(
    (item): item is ExecutionOperationRecord =>
      item.kind === "docker_task" && item.recoveryId === recoveryId,
  );
  if (
    !operation ||
    (operationId !== undefined &&
      JSON.parse(operation.identityJson).operationId !== operationId) ||
    operation.phase === "terminal" ||
    operation.execution.ownerEffect !== "disabled" ||
    readOperationHost(snapshot.operations, operation)?.cleanup !==
      "confirmed" ||
    !areTaskResourcesSettled(operation) ||
    !isDockerRestartCheckpointSettled(operation.dockerRestart)
  )
    return null;
  if (operation.lease === "released" && operation.outcome?.cleanupConfirmed)
    return { status: "unchanged" };
  const time = Date.parse(occurredAt);
  if (
    operation.history !== null ||
    !Number.isFinite(time) ||
    new Date(time).toISOString() !== occurredAt
  )
    return null;
  const fixed = fixTaskHistory(
    {
      ...operation,
      phase: "settling",
      lease: "released",
      outcome: operation.outcome
        ? { ...operation.outcome, cleanupConfirmed: true }
        : {
            status: "blocked",
            reason: "docker_process_controller_execution_failed_closed",
            cleanupConfirmed: true,
          },
    },
    payloadSha256,
    occurredAt,
    false,
  );
  return fixed
    ? {
        status: "prepared",
        bytes: Buffer.from(
          `${encodeStateValue({
            ...snapshot,
            revision: snapshot.revision + 1,
            previous: { revision: snapshot.revision, payloadSha256 },
            operations: snapshot.operations.map((item) =>
              item === operation ? fixed : item,
            ),
          })}\n`,
        ),
      }
    : null;
}

/**
 * Repair履歴の固定時刻と確認状態を同じ元Snapshotへ結合する。
 * @responsibility 保持判断時刻との一致、初回false、確認巻戻し拒否をTaskとは別に維持する。
 * @trace ARCH-000008
 * @input currentBytes/current: 同じ元版、operation: exact Repair、occurredAt/confirmed: 固定履歴値、repositoryBinding: 結合。
 * @returns 固定条件を満たすSnapshot候補、またはnull。
 * @precondition 呼出し元の検査済みStateと元本文が同一の同期呼出しに属する。
 * @postcondition 同じ確認状態なら元版を返し、確認を進める場合だけ改訂を更新する。
 * @effect N/A: 保存しない同期の値計算。
 * @failure 時刻差・初回true・確認巻戻し・要約不能はnull、意味計算の例外は伝播する。
 * @invariant 候補成功を実保存・Process終了・Cleanup成立と扱わない。
 * @boundary History相関と全State改訂。
 * @security 値やHashを保存・操作Authorityへ昇格しない。
 * @concurrency 最終遷移検査には元のcurrentBytesを渡し、Writerのfresh照合を維持する。
 */
function repairHistorySnapshot(
  currentBytes: unknown,
  current: NonNullable<ReturnType<typeof decodeStateSnapshot>>,
  operation: RepairOperationRecord | undefined,
  occurredAt: unknown,
  confirmed: unknown,
  repositoryBinding: unknown,
): Buffer | null {
  const summary = repairHistorySummary(operation, current.payloadSha256);
  if (
    !operation ||
    !summary ||
    typeof occurredAt !== "string" ||
    !Number.isFinite(Date.parse(occurredAt)) ||
    new Date(occurredAt).toISOString() !== occurredAt ||
    typeof confirmed !== "boolean" ||
    (operation.retention !== undefined &&
      occurredAt !== operation.retention.decidedAt)
  )
    return null;
  if (operation.history) {
    if (
      operation.history.occurredAt !== occurredAt ||
      (operation.history.confirmed && !confirmed)
    )
      return null;
    if (operation.history.confirmed === confirmed)
      return Buffer.from(`${encodeStateValue(current.snapshot)}\n`);
  } else if (confirmed) return null;
  const history = {
    occurredAt,
    lineSha256: createHash("sha256")
      .update(repairHistoryLineBytes(operation, occurredAt))
      .digest("hex"),
    confirmed,
  };
  const candidate = Buffer.from(
    `${encodeStateValue({
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
      operations: current.snapshot.operations.map((item) =>
        item === operation
          ? { ...item, summarySha256: summary.summarySha256, history }
          : item,
      ),
    })}\n`,
  );
  return validateStateTransition(currentBytes, candidate, repositoryBinding)
    ? candidate
    : null;
}

/**
 * Taskの確定済み業務更新を単一保存の一改訂へ組み込む。
 * @responsibility 受領本文を一度保持し、同じ更新で配送待ち・終端操作・参照を整理する。
 * @trace ARCH-000004、ARCH-000008
 * @input currentBytes: 元本文、stateValue: 業務更新済み公開State、expectedGeneration: 元業務世代、repositoryBinding: 物理結合、resultFacts: 同じAttemptで新たに得たTask結果の不明事実。
 * @returns 既存区画を保持した次本文、又はnull。
 * @precondition Task Ownerが受付・Lease・業務遷移を既存境界で検証する。
 * @postcondition 投影した公開Stateが指定更新と完全一致する場合だけ候補を返す。
 * @effect N/A: メモリ内の候補生成だけ。保存・回収・Provider要求なし。
 * @failure 世代競合、受領差替え、不足参照、未確認終端、導出状態不一致はnull。
 * @invariant Root未初期化を暗黙初期化せず、旧受領と他Projectを保持する。
 * @boundary Task更新と単一Writerに渡す正規候補。
 * @security 候補生成は実受領・実回収・保存Authorityではない。
 * @concurrency 元本文と実排他は同じWriter Owner内で再照合する。
 */
export function prepareUnifiedTaskSnapshot(
  currentBytes: unknown,
  stateValue: unknown,
  expectedGeneration: unknown,
  repositoryBinding: unknown,
  resultFacts: unknown = [],
): Buffer | null {
  try {
    const current = decodeStateSnapshot(currentBytes, repositoryBinding);
    const state: unknown = JSON.parse(encodeStateValue(stateValue));
    const facts: unknown = JSON.parse(encodeStateValue(resultFacts));
    if (
      !current ||
      current.snapshot.repositoryBindingId === null ||
      !validState(state) ||
      !Number.isSafeInteger(expectedGeneration) ||
      Number(expectedGeneration) < 0 ||
      state.generation !== Number(expectedGeneration) + 1 ||
      (current.projects.find(
        (p) => p.projectId === state.projectId && p.queueId === state.queueId,
      )?.generation ??
        (state.queueId === undefined
          ? current.snapshot.projects.find(
              (p) => p.projectId === state.projectId,
            )?.generation
          : undefined) ??
        0) !== expectedGeneration ||
      !Array.isArray(facts) ||
      !facts.every((f) =>
        hasExecutionStateRecordKeys(f, [
          "taskId",
          "attemptId",
          "operationId",
          "recoveryUnresolved",
        ]),
      )
    )
      return null;
    const prior = current.projects.find(
      (p) => p.projectId === state.projectId && p.queueId === state.queueId,
    );
    const states = prior
      ? current.projects.map((p) => (p === prior ? state : p))
      : [...current.projects, state];
    const sections = normalizeTaskProjects(
      current,
      states,
      facts.map((f) => ({
        ...f,
        projectId: state.projectId,
        ...(state.queueId === undefined ? {} : { queueId: state.queueId }),
      })),
    );
    if (!sections) return null;
    const next = {
      ...current.snapshot,
      ...sections,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    const decoded = decodeStateSnapshot(bytes, repositoryBinding);
    return decoded &&
      validateDecodedUnifiedTransition(current, decoded) &&
      encodeStateValue(
        decoded.projects.find(
          (p) => p.projectId === state.projectId && p.queueId === state.queueId,
        ),
      ) === encodeStateValue(state)
      ? bytes
      : null;
  } catch {
    return null;
  }
}

/**
 * 同じ更新内のTask結果・受領と操作参照を正規化する。
 * @responsibility 元受領の不変性と同じAttemptへの結果結合を保持する。
 * @trace ARCH-000004、ARCH-000008
 * @input current: 検査済み元版、states: 更新後Task投影、facts: 同じAttemptの観測。
 * @returns 単一保存の更新区画、又はnull。
 * @precondition 元版と新しいTask値は既存の値契約を満たす。
 * @postcondition 受領本文を一度だけ保持し、他操作の未解決事実を保全する。
 * @effect N/A: メモリ内の候補生成のみ。
 * @failure 相関・固定受領差替え・状態不正はnull。
 * @invariant 結果や回復参照の欠測を成功へ補完しない。
 * @boundary Task Ownerと共通保存の値境界。
 * @security 候補を保存・受領・cleanupのAuthorityにしない。
 * @concurrency 元版のfresh確認はWriterが行う。
 */
export function normalizeTaskProjects(
  current: NonNullable<ReturnType<typeof decodeStateSnapshot>>,
  states: readonly ProjectExecutionState[],
  facts: unknown,
) {
  if (
    !states.every(validState) ||
    !Array.isArray(facts) ||
    !facts.every(
      (f, i) =>
        isStateObject(f) &&
        hasExecutionStateRecordKeys(f, [
          "projectId",
          "taskId",
          "attemptId",
          "operationId",
          "recoveryUnresolved",
          ...(Object.hasOwn(f, "queueId") ? ["queueId"] : []),
        ]) &&
        (!Object.hasOwn(f, "queueId") || validId(f.queueId)) &&
        typeof f.recoveryUnresolved === "boolean" &&
        !facts
          .slice(0, i)
          .some(
            (p) =>
              p.projectId === f.projectId &&
              p.queueId === f.queueId &&
              p.taskId === f.taskId,
          ) &&
        states.some(
          (p) =>
            p.projectId === f.projectId &&
            p.queueId === f.queueId &&
            p.tasks.some(
              (t) =>
                t.definition.id === f.taskId &&
                t.attemptId !== null &&
                t.attemptId === f.attemptId &&
                t.operationId !== null &&
                t.operationId === f.operationId,
            ),
        ),
    )
  )
    return null;
  const hosts = indexOperationHosts(current.snapshot.operations);
  const taskReferences = new Map<
    string,
    {
      operation: ExecutionOperationRecord;
      host: HostOperationRecord;
      taskId: string;
    }
  >();
  const recoveryIdsByTask = new Map<string, string[]>();
  for (const operation of current.snapshot.operations) {
    if (operation.kind !== "docker_task") continue;
    const identity = JSON.parse(operation.identityJson);
    const host = hosts.get(identity.operationId);
    if (!host) return null;
    const taskId = identity.recoveryCorrelationId ?? identity.operationId;
    taskReferences.set(operation.recoveryId, { operation, host, taskId });
    const ids = recoveryIdsByTask.get(taskId);
    if (ids) ids.push(operation.recoveryId);
    else recoveryIdsByTask.set(taskId, [operation.recoveryId]);
  }
  const unresolvedIds = new Set(
    current.snapshot.unresolvedRecoveries.map((item) => item.recoveryId),
  );
  const completed = new Set<string>();
  for (const priorProject of current.snapshot.managedExecutions) {
    const project = states.find(
      (p) =>
        p.projectId === priorProject.projectId &&
        (p.queueId ?? null) === priorProject.queueId,
    );
    const priorGeneration = current.projects.find(
      (p) =>
        p.projectId === priorProject.projectId &&
        (p.queueId ?? null) === priorProject.queueId,
    )?.generation;
    if (
      !project ||
      priorGeneration === undefined ||
      project.generation !== priorGeneration + 1
    )
      continue;
    for (const prior of priorProject.tasks) {
      if (prior.settlement.kind !== "operations") continue;
      const task = project.tasks.find((t) => t.definition.id === prior.taskId);
      if (
        !task ||
        task.attemptId !== prior.attemptId ||
        task.operationId !== prior.operationId
      )
        return null;
      if (
        task.startPhase !== "settled" ||
        !task.cleanupConfirmed ||
        task.recoveryUnresolved ||
        task.recoveryObligations.some((o) => o.phase !== "settled")
      )
        continue;
      // 未解決参照が残るTaskは、同じ状態を保存してもOperation除去へ進めない。
      if (prior.settlement.recoveryIds.some((id) => unresolvedIds.has(id)))
        continue;
      for (const id of prior.settlement.recoveryIds) {
        const reference = taskReferences.get(id);
        const terminal = projectTaskSettlement(
          { kind: "operations", recoveryIds: [id], resultUnresolved: false },
          current.snapshot,
          taskReferences,
        );
        if (
          !reference ||
          reference.taskId !== task.operationId ||
          reference.operation.history?.confirmed !== true ||
          !terminal?.cleanupConfirmed ||
          unresolvedIds.has(id)
        )
          return null;
        completed.add(id);
      }
    }
  }
  const operations = current.snapshot.operations.filter(
    (o) => !completed.has(o.recoveryId),
  );
  const projects: ExecutionStoredManagedProject[] = [];
  for (const state of states) {
    const tasks: StoredTask[] = [];
    for (const task of state.tasks) {
      const previous = current.snapshot.managedExecutions
        .find(
          (p) =>
            p.projectId === state.projectId &&
            p.queueId === (state.queueId ?? null),
        )
        ?.tasks.find(
          (t) =>
            t.taskId === task.definition.id &&
            t.attemptId === task.attemptId &&
            t.operationId === task.operationId,
        )?.settlement;
      const explicit = facts.find(
        (f) =>
          f.projectId === state.projectId &&
          f.queueId === state.queueId &&
          f.taskId === task.definition.id,
      );
      const resultUnresolved =
        explicit?.recoveryUnresolved ??
        (previous?.kind === "operations"
          ? previous.resultUnresolved
          : previous?.kind === "executor_result"
            ? previous.recoveryUnresolved
            : false);
      const matching =
        task.operationId === null
          ? []
          : (recoveryIdsByTask.get(task.operationId) ?? []).filter(
              (id) => !completed.has(id),
            );
      const settlement: TaskSettlementFact = matching.length
        ? { kind: "operations", recoveryIds: matching, resultUnresolved }
        : task.startPhase === "none" &&
            !task.cleanupConfirmed &&
            !task.recoveryUnresolved
          ? { kind: "pending" }
          : {
              kind: "executor_result",
              cleanupConfirmed: task.cleanupConfirmed,
              recoveryUnresolved: resultUnresolved,
            };
      const {
        cleanupConfirmed: _cleanup,
        recoveryUnresolved: _unresolved,
        recoveryObligations: _obligations,
        ...record
      } = task;
      const recoveryObligations = task.recoveryObligations;
      tasks.push({
        ...record,
        settlement,
        recoveryObligations,
      });
    }
    projects.push({ ...state, tasks });
  }
  const definitions = projects.map(
    ({
      taskExecutionSelections: _selection,
      ownerGeneration: _owner,
      maximumConcurrency: _maximum,
      queueId: _queueId,
      tasks,
      contract: _contract,
      ...core
    }) => ({
      ...core,
      contract: "crdd-domain/project-state/v1" as const,
      tasks: tasks.map((task) => task.definition),
    }),
  );
  const acceptedPlans = new Map(
    current.snapshot.planVersions.map((version) => [
      version.definitionHash,
      version,
    ]),
  );
  const planVersions = new Map<string, ExecutionPlanVersion>();
  const canonicalDefinitions = new Map(
    current.snapshot.projects.map((project) => [project.projectId, project]),
  );
  const managedExecutions: ManagedExecution[] = projects.map(
    (project, index) => {
      const definition = definitions[index];
      if (!definition) throw new Error("definition");
      if (
        project.queueId === undefined ||
        !canonicalDefinitions.has(project.projectId)
      )
        canonicalDefinitions.set(project.projectId, definition);
      const plan = projectPlanDefinition(definition);
      const definitionHash = hashExecutionPlanDefinition(
        definition.projectId,
        definition.milestoneId,
        plan,
      );
      planVersions.set(
        definitionHash,
        acceptedPlans.get(definitionHash) ?? {
          projectId: definition.projectId,
          milestoneId: definition.milestoneId,
          definitionHash,
          definition: plan,
        },
      );
      return {
        projectId: project.projectId,
        milestoneId: project.milestoneId,
        queueId: project.queueId ?? null,
        definitionHash,
        repositoryRevision: project.repositoryRevision,
        generation: project.generation,
        decisionApplicationId: project.decisionApplicationId,
        milestone: {
          state: project.milestone.state,
          criterionEvidenceIds: project.milestone.criterionEvidenceIds,
        },
        objectives: project.objectives.map(({ definition, ...progress }) => ({
          ...progress,
          objectiveId: definition.id,
        })),
        taskExecutionSelections: project.taskExecutionSelections,
        ownerGeneration: project.ownerGeneration,
        maximumConcurrency: project.maximumConcurrency,
        tasks: project.tasks.map(({ definition: taskDefinition, ...task }) => ({
          ...task,
          taskId: taskDefinition.id,
        })),
      };
    },
  );
  return {
    projects: [...canonicalDefinitions.values()],
    managedExecutions,
    planVersions: [...planVersions.values()],
    operations,
    unresolvedRecoveries: current.snapshot.unresolvedRecoveries.filter(
      (r) => !completed.has(r.recoveryId),
    ),
  };
}

/**
 * 単一保存からTask利用側のメモリViewだけを投影する。
 * @responsibility 保存改訂を一つの値として公開し、旧物理Envelopeを生成しない。
 * @trace ARCH-000004、ARCH-000008
 * @input decoded: 統一codec結果、repositoryRootHash: 呼出し側が確認したRoot Hash。
 * @returns 初期化済みTask View、又はnull。
 * @precondition 物理Rootの実確認は保存Ownerが担当する。
 * @postcondition 技術区画をTask Viewへ複製しない。
 * @effect N/A: 同期投影のみ。
 * @failure 業務初期化前はnull。
 * @invariant このViewを別Fileへ保存しない。
 * @boundary 単一保存と業務操作。
 * @security Viewは保存・実行Authorityではない。
 * @concurrency N/A: 元版と保存CASは呼出し側が照合する。
 */
export function projectTaskSnapshot(
  decoded: NonNullable<ReturnType<typeof decodeStateSnapshot>>,
  repositoryRootHash: string,
): Snapshot | null {
  const s = decoded.snapshot;
  if (s.repositoryBindingId === null) return null;
  return {
    schema: PROJECT_SNAPSHOT_SCHEMA,
    schemaRevision: 9,
    repositoryRootHash,
    repositoryBindingId: s.repositoryBindingId,
    snapshotRevision: s.revision,
    projects: decoded.projects,
    queueEntries: s.queueEntries,
    workspaces: s.workspaces,
    leaseEvidence: s.leaseEvidence,
    leaseIntents: s.leaseIntents,
    results: s.results,
    historyPending: s.historyPending,
    decisions: s.decisions,
    blockers: s.blockers,
  };
}

/**
 * Task・Queue・Workspaceの業務更新を一改訂の保存候補へ接続する。
 * @responsibility 全業務区画と受領・技術参照を同じ本文で確定可能にする。
 * @trace ARCH-000004、ARCH-000008
 * @input current: 同じ段階で検査済みの元版、viewValue: 業務View候補、rootHash: 確認済みRoot Hash、facts: 明示結果事実。
 * @returns 正規保存候補、又はnull。
 * @precondition 同Owner内で既存業務遷移・Lease・履歴検査を完了する。
 * @postcondition 技術区画・受領と業務更新の片側だけを保存しない。
 * @effect N/A: 候補作成のみ。
 * @failure 元版・結合・参照・投影不一致はnull。
 * @invariant 旧Snapshotを内包せず単一の改訂と前Hashを使う。
 * @boundary 業務Viewから単一Writer。
 * @security 候補自体は書込み資格ではない。
 * @concurrency 保存Ownerが現在本文とCASを再照合する。
 */
export function prepareUnifiedTaskSections(
  current: DecodedExecutionState,
  viewValue: unknown,
  rootHash: string,
  factsValue: unknown = [],
): Buffer | null {
  return (
    prepareUnifiedTaskCandidate(current, viewValue, rootHash, factsValue)
      ?.bytes ?? null
  );
}

/** 同じ候補の検査済み値と正規本文を一緒に物理Writerへ渡す。 @trace ARCH-000008 */
export function prepareUnifiedTaskCandidate(
  current: DecodedExecutionState,
  viewValue: unknown,
  rootHash: string,
  factsValue: unknown,
): TaskHistorySnapshot | null {
  try {
    const view: unknown = JSON.parse(encodeStateValue(viewValue));
    const facts: unknown = JSON.parse(encodeStateValue(factsValue));
    if (
      !isStateObject(view) ||
      !validSnapshot(view, String(view.repositoryBindingId), rootHash) ||
      view.snapshotRevision !== current.snapshot.revision + 1
    )
      return null;
    const sections = normalizeTaskProjects(current, view.projects, facts);
    if (!sections) return null;
    const {
      schema: _schema,
      schemaRevision: _schemaRevision,
      snapshotRevision: _revision,
      repositoryRootHash: _rootHash,
      projects: _projects,
      ...taskSections
    } = view;
    const sharedProjects = projectAppliedAcceptance(
      current,
      view,
      sections.projects,
    );
    if (!sharedProjects) return null;
    const next = {
      ...current.snapshot,
      ...taskSections,
      ...sections,
      projects: sharedProjects,
      revision: current.snapshot.revision + 1,
      previous: {
        revision: current.snapshot.revision,
        payloadSha256: current.payloadSha256,
      },
    };
    const bytes = Buffer.from(`${encodeStateValue(next)}\n`);
    const decoded = decodeStateSnapshot(
      bytes,
      current.snapshot.repositoryBinding,
    );
    return decoded &&
      validateDecodedUnifiedTransition(current, decoded) &&
      encodeStateValue(projectTaskSnapshot(decoded, rootHash)) ===
        encodeStateValue(view)
      ? { bytes, decoded }
      : null;
  } catch {
    return null;
  }
}

/** 正式な受入で確定した進捗だけを共有定義へ反映する。計画本文と通常の実行進捗は更新しない。 @trace ARCH-000004 */
function projectAppliedAcceptance(
  current: DecodedExecutionState,
  view: Snapshot,
  definitions: readonly ProjectDefinition[],
): readonly ProjectDefinition[] | null {
  const alreadyApplied = new Set(
    current.snapshot.decisions
      .filter((entry) => entry.status === "applied")
      .map((entry) => entry.decisionId),
  );
  const changes = new Map<string, ProjectDefinition>();
  for (const decision of view.decisions) {
    if (
      decision.kind !== "acceptance" ||
      decision.status !== "applied" ||
      alreadyApplied.has(decision.decisionId)
    )
      continue;
    const application = decision.result.application;
    if (application.beforeGeneration === application.afterGeneration) continue;
    const { target } = decision;
    const rows = current.projects.filter(
      (project) =>
        project.projectId === target.projectId &&
        project.milestoneId === target.milestoneId &&
        (target.queueId === undefined || project.queueId === target.queueId),
    );
    if (rows.length !== 1) return null;
    const previous = rows[0];
    if (previous?.queueId === undefined) continue;
    const graph = view.projects.find(
      (project) =>
        project.projectId === previous.projectId &&
        project.queueId === previous.queueId,
    );
    const definition =
      changes.get(target.projectId) ??
      definitions.find((project) => project.projectId === target.projectId);
    if (
      !definition ||
      !graph ||
      previous.generation !== application.beforeGeneration ||
      graph.generation !== application.afterGeneration
    )
      return null;
    const next = { ...definition, generation: definition.generation + 1 };
    if (target.kind === "milestone") {
      if (
        definition.milestone.state === "accepted" ||
        graph.milestone.state !== application.nextState ||
        encodeStateValue(graph.milestone.acceptanceCriteria) !==
          encodeStateValue(definition.milestone.acceptanceCriteria)
      )
        return null;
      next.milestone = {
        ...definition.milestone,
        state: graph.milestone.state,
        criterionEvidenceIds: graph.milestone.criterionEvidenceIds,
      };
    } else if (target.kind === "objective") {
      const accepted = graph.objectives.find(
        (item) => item.definition.id === target.id,
      );
      const shared = definition.objectives.find(
        (item) => item.definition.id === target.id,
      );
      if (
        !accepted ||
        !shared ||
        shared.state === "accepted" ||
        accepted.state !== application.nextState ||
        encodeStateValue(shared.definition) !==
          encodeStateValue(accepted.definition)
      )
        return null;
      next.objectives = definition.objectives.map((item) =>
        item === shared
          ? {
              ...item,
              state: accepted.state,
              criterionEvidenceIds: accepted.criterionEvidenceIds,
            }
          : item,
      );
      if (
        next.objectives.every((item) => item.state === "accepted") &&
        graph.milestone.state === "integrating"
      )
        next.milestone = { ...definition.milestone, state: "integrating" };
    } else return null;
    // 同じ適用に複数の賛同記録が結合する場合も、共有行の世代は一度だけ進める。
    changes.set(
      target.projectId,
      changes.has(target.projectId)
        ? { ...next, generation: definition.generation }
        : next,
    );
  }
  return changes.size === 0
    ? definitions
    : definitions.map((project) => changes.get(project.projectId) ?? project);
}
