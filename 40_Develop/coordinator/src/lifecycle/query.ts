/**
 * 回復記録とAI履歴の読取り専用照会を所有する。
 *
 * @responsibility 認可を確認した対象を回復記録または独立した履歴の読取りへ接続する。
 * @trace ARCH-000004
 * @trace ARCH-000005
 * @trace ARCH-000008
 */

import { types } from "node:util";
import {
  type Execution,
  getGroup,
  listExecutions,
} from "@qual-lab/crdd-execution-intelligence";
import {
  isResourceId,
  observeWorkMaintenanceStorage,
  parseDockerTaskRecoveryId,
  readWorkDockerRecovery,
  readWorkDockerRepairRecovery,
  readWorkHostRecovery,
  readWorkWriteRecovery,
} from "@qual-lab/crdd-execution-model";
import { observeEnvironmentRoot } from "./capability.ts";
import {
  borrowCoordinatorRecoveryRepository,
  getExecutionIntelligenceStore,
  recoveryStorageInput,
} from "./host.ts";
import type {
  AiHistoryAttempt,
  AiHistoryPage,
  AiHistoryQuery,
  AiHistoryStage,
  RepositoryEnvironment,
} from "./types.ts";
import {
  readExecutionCancellation,
  snapshotPlainRecord,
} from "./validation.ts";

/**
 * 現在の回復記録を非秘密の保存観測へ投影する。
 * @responsibility 保存時点の状態だけを選び、実資源の現在性を推測しない。
 * @trace ARCH-000008
 * @input 既存Readerが検査した操作記録。
 * @returns Path・Identity本文を含まない保存観測。
 * @effect 外部Effectなし。
 * @security 資源ID、Mount、環境値、内部Hashを公開しない。
 */
type DockerTaskObservation = Extract<
  ReturnType<typeof readWorkDockerRecovery>,
  { status: "recorded" }
>;
type DockerRepairObservation = Extract<
  ReturnType<typeof readWorkDockerRepairRecovery>,
  { status: "recorded" }
>["record"];
type HostObservation = Extract<
  ReturnType<typeof readWorkHostRecovery>,
  { status: "recorded" }
>["record"];

type WorkRecoveryReadObservation =
  | ReturnType<typeof readWorkHostRecovery>
  | ReturnType<typeof readWorkDockerRecovery>
  | ReturnType<typeof readWorkDockerRepairRecovery>;
type RecoveryReadRetention = Pick<
  Extract<WorkRecoveryReadObservation, { status: "unconfirmed" }>,
  "discloseReadRetention"
>;

/** 現在の保存記録の照会結果。実資源の存在確認や回復完了とは独立する。 */
export type RecoveryObservation = {
  readonly status: "blocked" | "completed";
  readonly reason: string;
  readonly recoveryId: string;
  readonly observationState: "not_recorded" | "recorded" | "unknown";
  readonly record:
    | Readonly<{
        kind: "host_operation";
        phase: "active" | "preparing" | "terminal";
        hostCleanup: "confirmed" | "not_requested" | "pending" | "unknown";
        outcome: null;
        attempt?: { taskId: string; attemptId: string; workspaceId: string };
        resources:
          | readonly Readonly<{
              key: string;
              submission: "intent_saved" | "none" | "not_issued";
              observation: "absent" | "present" | "unknown" | "unobserved";
            }>[]
          | null;
      }>
    | Readonly<{
        phase:
          | "awaiting_disposition"
          | "executing"
          | "repairing"
          | "settling"
          | "terminal";
        outcome: Readonly<{
          status: "blocked" | "cancelled" | "completed" | "recovered";
          cleanupConfirmed: boolean;
        }> | null;
        kind: "docker_repair";
        disposition:
          | "discard"
          | "not_applicable"
          | "pending_human_decision"
          | "retained_by_human_decision";
        resources: null;
      }>
    | Readonly<{
        phase:
          | "awaiting_disposition"
          | "executing"
          | "repairing"
          | "settling"
          | "terminal";
        outcome: Readonly<{
          status: "blocked" | "cancelled" | "completed" | "recovered";
          cleanupConfirmed: boolean;
        }> | null;
        kind: "docker_task";
        lease: "held" | "released";
        attempt?: { taskId: string; attemptId: string; workspaceId: string };
        hostCleanup: "confirmed" | "not_requested" | "pending" | "unknown";
        resources:
          | readonly Readonly<{
              key: string;
              submission: "intent_saved" | "none" | "not_issued";
              observation: "absent" | "present" | "unknown" | "unobserved";
            }>[]
          | null;
      }>
    | Readonly<{
        kind: "work_write";
        lockCount: number;
        gitIgnoreRecoveryRequired: boolean;
        definition?: Readonly<{
          kind: "definition";
          definitionKind: "objective" | "task";
          id: string;
        }>;
        attempt?: Readonly<{
          kind: "attempt";
          taskId: string;
          attemptId: string;
          workspaceId: string;
        }>;
        objectiveAdmission?: Readonly<{
          objectiveId: string;
          workspaceId: string;
        }>;
        workspaceAdmission?: Readonly<{
          kind: "workspace-admission";
          taskId: string;
          workspaceId: string;
        }>;
        objectiveControl?: Readonly<{
          objectiveId: string;
          workspaceId?: string;
          intendedState?: "ended" | "paused" | "running";
        }>;
      }>
    | null;
  readonly dispatch?: DockerTaskObservation["dispatch"];
  readonly dockerResourcesObserved: false;
  readonly lockReleased: boolean;
} & RecoveryReadRetention;

/**
 * 短期読取りが不明なら、元の対象と同じ結果を持つ同一プロセスの利用側が再照合できるようにする。
 * 開示には現在の認可が必要。非列挙メソッドのためJSONやCLIの搬送には含めない。
 */
export function withRecoveryReadRetention<T extends object>(
  result: T,
  observation: WorkRecoveryReadObservation,
): T & RecoveryReadRetention {
  if (
    observation.status !== "unconfirmed" ||
    !observation.discloseReadRetention
  )
    return result;
  const disclose = observation.discloseReadRetention;
  const outcome = Object.defineProperty(
    { ...result },
    "discloseReadRetention",
    {
      value(this: unknown, root: unknown) {
        if (this !== outcome) return null;
        const repository = borrowCoordinatorRecoveryRepository(root);
        return Reflect.apply(disclose, observation, [
          recoveryStorageInput(repository),
        ]);
      },
    },
  );
  return Object.isFrozen(result) ? Object.freeze(outcome) : outcome;
}

function projectRecoveryRecord(
  operation:
    | HostObservation
    | DockerTaskObservation["record"]
    | DockerRepairObservation,
  hostCleanup?: DockerTaskObservation["hostCleanup"],
  workAttempt?: Readonly<{
    taskId: string;
    attemptId: string;
    workspaceId: string;
  }>,
) {
  const attempt = workAttempt && {
    taskId: workAttempt.taskId,
    attemptId: workAttempt.attemptId,
    workspaceId: workAttempt.workspaceId,
  };
  if (operation.kind === "host_operation")
    return Object.freeze({
      kind: operation.kind,
      phase: operation.phase,
      hostCleanup: operation.cleanup,
      outcome: null,
      ...(attempt && { attempt }),
      resources:
        operation.resources === null
          ? null
          : Object.freeze(
              operation.resources.checkpoints.map((item) =>
                Object.freeze({
                  key: item.key,
                  submission: item.submission,
                  observation: item.observation,
                }),
              ),
            ),
    });
  const common = {
    phase: operation.phase,
    outcome:
      operation.outcome === null
        ? null
        : Object.freeze({
            status: operation.outcome.status,
            cleanupConfirmed: operation.outcome.cleanupConfirmed,
          }),
  };
  if (operation.kind === "docker_repair")
    return Object.freeze({
      ...common,
      kind: operation.kind,
      disposition: operation.disposition,
      resources: null,
    });
  return Object.freeze({
    ...common,
    kind: operation.kind,
    lease: operation.lease,
    ...(attempt && { attempt }),
    hostCleanup: hostCleanup ?? "unknown",
    resources:
      operation.resources === null
        ? null
        : Object.freeze(
            operation.resources.checkpoints.map((item) =>
              Object.freeze({
                key: item.key,
                submission: item.submission,
                observation: item.observation,
              }),
            ),
          ),
  });
}

/**
 * 元の回復参照に一致する現在の保存記録だけを照会する。
 * @responsibility 不一致、観測不能、保存時点の観測を分離する。
 * @trace ARCH-000008
 * @input exact回復ID、現在Repositoryのリポジトリ環境、取消Signal。
 * @returns recorded／not_recorded／unknown。Docker資源の現在状態は観測しない。
 * @precondition 信頼した入口が現在Repositoryの読取りを許可している。
 * @postcondition 照会から回復・再起動・初期化・清掃を発行しない。
 * @effect 既存Readerの短期Lockと、Probeの元記録の読取りだけ。
 * @failure 不正ID、破損、途中保存、解放不明、取消は固定理由で停止する。
 * @invariant not_recordedを資源不存在又は再実行許可へ読み替えない。
 * @boundary 保存正本と公開照会。
 * @security 記録全体、Path、資格情報、生例外を返さない。
 * @concurrency 同じReader断面で相関し、Lock解放確認後だけ記録を公開する。
 */
export function readRecordedRecovery(
  recoveryId: string,
  rootCapability: unknown,
  signal: AbortSignal,
  confirmedDirectory?: string,
): RecoveryObservation {
  const result = (
    observationState: "recorded" | "not_recorded" | "unknown",
    reason: string,
    lockReleased: boolean,
    record:
      | ReturnType<typeof projectRecoveryRecord>
      | Readonly<{
          kind: "work_write";
          lockCount: number;
          gitIgnoreRecoveryRequired: boolean;
          definition?: Readonly<{
            kind: "definition";
            definitionKind: "task" | "objective";
            id: string;
          }>;
          attempt?: Readonly<{
            kind: "attempt";
            taskId: string;
            attemptId: string;
            workspaceId: string;
          }>;
          objectiveAdmission?: Readonly<{
            objectiveId: string;
            workspaceId: string;
          }>;
          workspaceAdmission?: Readonly<{
            kind: "workspace-admission";
            taskId: string;
            workspaceId: string;
          }>;
          objectiveControl?: Readonly<{
            objectiveId: string;
            workspaceId?: string;
            intendedState?: "paused" | "running" | "ended";
          }>;
        }>
      | null = null,
    dispatch?: DockerTaskObservation["dispatch"],
  ) => {
    const observation = {
      status:
        observationState === "unknown"
          ? ("blocked" as const)
          : ("completed" as const),
      reason,
      recoveryId,
      observationState,
      record,
      ...(dispatch && { dispatch }),
      dockerResourcesObserved: false as const,
      lockReleased,
    };
    return Object.freeze<typeof observation & RecoveryReadRetention>(
      observation,
    );
  };
  const cancellation = readExecutionCancellation(signal);
  if (cancellation !== false)
    return result(
      "unknown",
      cancellation === true
        ? "coordinator_recovery_observation_cancelled"
        : "coordinator_recovery_signal_invalid",
      true,
    );
  if (/^work-write\.[a-f0-9]{64}$/u.test(recoveryId)) {
    try {
      const repository = borrowCoordinatorRecoveryRepository(
        rootCapability,
        confirmedDirectory,
      );
      const observed = readWorkWriteRecovery(
        recoveryStorageInput(repository),
        recoveryId,
      );
      if (readExecutionCancellation(signal) !== false)
        return result(
          "unknown",
          "coordinator_recovery_observation_cancelled",
          true,
        );
      if (observed.status === "recorded")
        return result("recorded", "coordinator_recovery_recorded", true, {
          kind: "work_write",
          lockCount: observed.lockCount,
          gitIgnoreRecoveryRequired: observed.gitIgnoreRecoveryRequired,
          ...("definition" in observed &&
            observed.definition && { definition: observed.definition }),
          ...("attempt" in observed &&
            observed.attempt && { attempt: observed.attempt }),
          ...(observed.workspaceAdmission && {
            workspaceAdmission: observed.workspaceAdmission,
          }),
          ...(observed.objectiveAdmission && {
            objectiveAdmission: {
              objectiveId: observed.objectiveAdmission.objectiveId,
              workspaceId: observed.objectiveAdmission.workspaceId,
            },
          }),
          ...(observed.objectiveControl && {
            objectiveControl: {
              objectiveId: observed.objectiveControl.objectiveId,
              ...(observed.objectiveControl.workspaceId && {
                workspaceId: observed.objectiveControl.workspaceId,
              }),
              ...(observed.objectiveControl.publication && {
                workspaceId: observed.objectiveControl.publication.workspaceId,
                intendedState: observed.objectiveControl.publication.state,
              }),
            },
          }),
        });
      if (observed.status === "missing")
        return result(
          "not_recorded",
          "coordinator_recovery_not_recorded",
          true,
        );
    } catch {
      // 保存実体の観測不能を不存在にしない。
    }
    return result("unknown", "coordinator_recovery_observation_unknown", true);
  }
  try {
    if (recoveryId.startsWith("docker-task.")) {
      if (!parseDockerTaskRecoveryId(recoveryId)) throw Error();
    } else if (recoveryId.startsWith("docker-repair.")) {
      if (!/^docker-repair\.[a-f0-9]{64}\.[a-f0-9]{64}$/u.test(recoveryId))
        throw Error();
    } else if (recoveryId.startsWith("host-operation.")) {
      if (!/^host-operation\.OP-[0-9]{6,}$/u.test(recoveryId)) throw Error();
    } else throw Error();
  } catch {
    return result("unknown", "coordinator_recovery_id_invalid", true);
  }
  let lockReleased = false;
  try {
    const repository = borrowCoordinatorRecoveryRepository(
      rootCapability,
      confirmedDirectory,
    );
    const storage = recoveryStorageInput(repository);
    const workRecord = recoveryId.startsWith("host-operation.")
      ? readWorkHostRecovery(storage, recoveryId, true)
      : recoveryId.startsWith("docker-task.")
        ? readWorkDockerRecovery(storage, recoveryId, true)
        : recoveryId.startsWith("docker-repair.")
          ? readWorkDockerRepairRecovery(storage, recoveryId)
          : null;
    if (workRecord && workRecord.status !== "not_work_storage") {
      lockReleased =
        workRecord.status !== "unconfirmed" || workRecord.lockReleased;
      if (readExecutionCancellation(signal) !== false)
        return withRecoveryReadRetention(
          result(
            "unknown",
            "coordinator_recovery_observation_cancelled",
            lockReleased,
          ),
          workRecord,
        );
      if (workRecord.status === "recorded")
        return result(
          "recorded",
          "coordinator_recovery_recorded",
          true,
          projectRecoveryRecord(
            workRecord.record,
            "hostCleanup" in workRecord ? workRecord.hostCleanup : undefined,
            "attempt" in workRecord ? workRecord.attempt : undefined,
          ),
          "dispatch" in workRecord ? workRecord.dispatch : undefined,
        );
      if (workRecord.status === "missing")
        return result(
          "not_recorded",
          "coordinator_recovery_not_recorded",
          true,
        );
      return withRecoveryReadRetention(
        result(
          "unknown",
          "coordinator_recovery_observation_unknown",
          lockReleased,
        ),
        workRecord,
      );
    }
    // 現行の途中準備や孤立記録を、真正な未初期化と区別する。
    const layout = observeWorkMaintenanceStorage(storage);
    lockReleased = true;
    if (readExecutionCancellation(signal) !== false)
      return result(
        "unknown",
        "coordinator_recovery_observation_cancelled",
        lockReleased,
      );
    if (layout === "empty")
      return result("not_recorded", "coordinator_recovery_not_recorded", true);
    return result("unknown", "coordinator_recovery_observation_unknown", true);
  } catch {
    return result(
      "unknown",
      "coordinator_recovery_observation_unknown",
      lockReleased,
    );
  }
}

const AI_HISTORY_EARLIEST = "0001-01-01T00:00:00.000Z";
const AI_HISTORY_LATEST = "9999-12-31T23:59:59.999Z";
const CODE = /^[a-z][a-z0-9_]{0,127}$/u;
const LABEL = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,255}$/u;

function observedText(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const observation = value as { state?: unknown; value?: unknown };
  return observation.state === "observed" &&
    typeof observation.value === "string" &&
    LABEL.test(observation.value)
    ? observation.value
    : null;
}
function observedCount(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  const observation = value as { state?: unknown; value?: unknown };
  return observation.state === "observed" &&
    typeof observation.value === "number" &&
    Number.isSafeInteger(observation.value) &&
    observation.value >= 0
    ? observation.value
    : null;
}

/**
 * EIの実行一件をAI履歴の一段へ投影する。分類済みの値・ID・数値以外を捨てる。
 * @trace ARCH-000004
 * @failure Coordinatorが記録した形でない場合は例外。読取り側は観測不能として返す。
 * @security 自由記述の診断・理由文・Path・資格を返さない。
 */
function projectAiHistoryStage(execution: Execution): AiHistoryStage {
  const metadata = execution.metadata;
  const role = execution.role;
  if (
    !metadata ||
    (role !== "executor" && role !== "reviewer") ||
    typeof metadata.attemptId !== "string" ||
    !isResourceId(metadata.attemptId) ||
    execution.groupId !== metadata.attemptId ||
    typeof metadata.taskId !== "string" ||
    !isResourceId(metadata.taskId) ||
    (metadata.objectiveId !== null &&
      (typeof metadata.objectiveId !== "string" ||
        !isResourceId(metadata.objectiveId))) ||
    typeof metadata.round !== "number" ||
    !Number.isSafeInteger(metadata.round) ||
    metadata.round < 0
  )
    throw new Error("ai_history_record_invalid");
  const completion = execution.completion;
  const cost = completion?.usage?.cost;
  const failureCategory = completion?.outcome.failureCategory;
  return Object.freeze({
    stageId: execution.executionId,
    attemptId: metadata.attemptId,
    taskId: metadata.taskId,
    objectiveId: metadata.objectiveId,
    role,
    round: metadata.round,
    provider: observedText(execution.configuration?.provider),
    model: observedText(execution.configuration?.model),
    reasoningEffort: observedText(execution.configuration?.reasoningEffort),
    startedAt: execution.startedAt,
    endedAt: completion?.endedAt ?? null,
    elapsedMs: observedCount(completion?.elapsedMs),
    status: completion ? completion.outcome.status : "open",
    failureCategory:
      typeof failureCategory === "string" && CODE.test(failureCategory)
        ? failureCategory
        : null,
    inputTokens: observedCount(completion?.usage?.inputTokens),
    outputTokens: observedCount(completion?.usage?.outputTokens),
    cacheReadTokens: observedCount(completion?.usage?.cacheReadTokens),
    cacheWriteTokens: observedCount(completion?.usage?.cacheWriteTokens),
    providerDurationMs: observedCount(completion?.providerDurationMs),
    cost:
      cost?.state === "observed" && LABEL.test(cost.value.unit)
        ? Object.freeze({
            amount: cost.value.amount,
            unit: cost.value.unit,
            kind: cost.value.kind,
            source: cost.value.source,
          })
        : null,
  });
}

/** 取消を確認し、Rootと記録先を観測する。記録先が未作成なら`null`。 */
function readAiHistoryStore(
  repository: RepositoryEnvironment,
  signal: AbortSignal | undefined,
) {
  const cancellation = readExecutionCancellation(signal);
  if (cancellation === null)
    throw new Error("coordinator_execution_signal_invalid");
  if (cancellation) throw new Error("ai_history_cancelled");
  if (observeEnvironmentRoot(repository) === null)
    throw new Error("ai_history_unavailable");
  try {
    return getExecutionIntelligenceStore(repository, false);
  } catch {
    throw new Error("ai_history_unavailable");
  }
}

/** 一覧の条件をI/O前に固定する。未知の項目・不正な値は拒否し、全件へ広げない。 */
function inspectAiHistoryQuery(input: AiHistoryQuery): AiHistoryQuery {
  if (!input || typeof input !== "object" || types.isProxy(input))
    throw new Error("ai_history_query_invalid");
  const keys = [
    "limit",
    "cursor",
    "status",
    "provider",
    "model",
    "role",
    "from",
    "to",
  ];
  const record = snapshotPlainRecord(
    input,
    new Set(keys.filter((key) => Object.hasOwn(input, key))),
  );
  const text = (value: unknown) =>
    value === undefined || (typeof value === "string" && LABEL.test(value));
  const time = (value: unknown) =>
    value === undefined ||
    (typeof value === "string" &&
      /^\d{4}-\d\d-\d\dT/u.test(value) &&
      Number.isFinite(Date.parse(value)));
  if (
    !record ||
    !Number.isSafeInteger(record.limit) ||
    Number(record.limit) < 1 ||
    Number(record.limit) > 100 ||
    !(
      record.cursor === undefined ||
      (typeof record.cursor === "string" &&
        /^[A-Za-z0-9_-]{1,1024}$/u.test(record.cursor))
    ) ||
    !(
      record.status === undefined ||
      [
        "open",
        "completed",
        "failed",
        "blocked",
        "cancelled",
        "unknown",
      ].includes(record.status as string)
    ) ||
    !(
      record.role === undefined ||
      record.role === "executor" ||
      record.role === "reviewer"
    ) ||
    !text(record.provider) ||
    !text(record.model) ||
    !time(record.from) ||
    !time(record.to) ||
    (record.from !== undefined &&
      record.to !== undefined &&
      Date.parse(record.from as string) >= Date.parse(record.to as string))
  )
    throw new Error("ai_history_query_invalid");
  return record as AiHistoryQuery;
}

/**
 * 一リポジトリのAI履歴（AIの各段）を新しい順に一頁読む。
 * @responsibility EIの記録を分類済みの値へ投影し、続きの位置を返す。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @input 呼出側が現在の読取り認可を確認したリポジトリ環境と一覧の条件。
 * @returns 一頁と続きの位置。記録先が未作成なら空の一頁。
 * @precondition 呼出側が今回要求の内容認可を済ませた同ProcessのConsumerである。
 * @effect 記録の読取りだけ。保存領域を作らず、記録を変更しない。
 * @failure 条件・cursorの不正は`ai_history_query_invalid`、取消は`ai_history_cancelled`、観測不能は`ai_history_unavailable`。
 * @invariant 複数リポジトリを合成しない。記録された情報は現在の実行を許可しない。
 * @security 自由記述の診断・Path・資格を返さない。
 * @concurrency 一要求の観測だけを返し、共有Cacheを作らない。
 */
export function listAiHistory(
  repository: RepositoryEnvironment,
  input: AiHistoryQuery,
  signal?: AbortSignal,
): AiHistoryPage {
  const query = inspectAiHistoryQuery(input);
  const store = readAiHistoryStore(repository, signal);
  if (!store) return Object.freeze({ stages: [], nextCursor: null });
  const found = listExecutions(store, {
    application: "CRDD",
    operation: "task_stage",
    limit: query.limit,
    ...(query.cursor !== undefined && { cursor: query.cursor }),
    ...(query.status !== undefined && { status: query.status }),
    ...(query.provider !== undefined && { provider: query.provider }),
    ...(query.model !== undefined && { model: query.model }),
    ...(query.role !== undefined && { role: query.role }),
    ...((query.from !== undefined || query.to !== undefined) && {
      period: {
        fromInclusive: query.from ?? AI_HISTORY_EARLIEST,
        toExclusive: query.to ?? AI_HISTORY_LATEST,
      },
    }),
  });
  if (found.status !== "completed")
    throw new Error(
      found.reason === "query_invalid"
        ? "ai_history_query_invalid"
        : "ai_history_unavailable",
    );
  try {
    return Object.freeze({
      stages: Object.freeze(found.value.executions.map(projectAiHistoryStage)),
      nextCursor: found.value.nextCursor,
    });
  } catch {
    throw new Error("ai_history_unavailable");
  }
}

/**
 * 一試行のAI履歴（Groupと全段）を読む。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @returns 記録が無ければnull。段は開始時刻の古い順。
 * @effect 記録の読取りだけ。
 * @failure IDの不正は`ai_history_query_invalid`、観測不能は`ai_history_unavailable`。
 * @security 分類済みの値・ID・数値だけを返す。
 */
export function getAiHistory(
  repository: RepositoryEnvironment,
  attemptId: string,
  signal?: AbortSignal,
): AiHistoryAttempt | null {
  if (typeof attemptId !== "string" || !isResourceId(attemptId))
    throw new Error("ai_history_query_invalid");
  const store = readAiHistoryStore(repository, signal);
  if (!store) return null;
  const group = getGroup(store, attemptId);
  if (group.status !== "completed") throw new Error("ai_history_unavailable");
  if (group.value === null) return null;
  const stages: AiHistoryStage[] = [];
  let cursor: string | null = null;
  try {
    const metadata = group.value.metadata;
    if (
      group.value.application !== "CRDD" ||
      group.value.operation !== "task_attempt" ||
      !metadata ||
      metadata.attemptId !== attemptId ||
      typeof metadata.taskId !== "string" ||
      !isResourceId(metadata.taskId) ||
      (metadata.objectiveId !== null &&
        (typeof metadata.objectiveId !== "string" ||
          !isResourceId(metadata.objectiveId)))
    )
      throw new Error("ai_history_record_invalid");
    do {
      const page = listExecutions(store, {
        groupId: attemptId,
        application: "CRDD",
        operation: "task_stage",
        limit: 100,
        ...(cursor !== null && { cursor }),
      });
      if (page.status !== "completed")
        throw new Error("ai_history_unavailable");
      stages.push(...page.value.executions.map(projectAiHistoryStage));
      cursor = page.value.nextCursor;
    } while (cursor !== null);
    return Object.freeze({
      attemptId,
      taskId: metadata.taskId,
      objectiveId: metadata.objectiveId,
      startedAt: group.value.startedAt,
      endedAt: group.value.completion?.endedAt ?? null,
      status: group.value.completion?.status ?? "open",
      stages: Object.freeze(stages.reverse()),
    });
  } catch {
    throw new Error("ai_history_unavailable");
  }
}
