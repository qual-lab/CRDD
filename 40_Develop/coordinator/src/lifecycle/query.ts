/**
 * 回復記録と実行活動の読取り専用照会を所有する。
 *
 * @responsibility 認可を確認した対象を回復記録または独立した履歴の読取りへ接続する。
 * @trace ARCH-000004
 * @trace ARCH-000005
 * @trace ARCH-000008
 */

import { createHash } from "node:crypto";
import { types } from "node:util";
import {
  type Execution,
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
import { resolveVerifiedRepositoryRoot } from "@qual-lab/crdd-version-control";
import {
  borrowCoordinatorRecoveryRepository,
  getExecutionIntelligenceStore,
  recoveryStorageInput,
} from "./host.ts";
import type {
  ActivityRepository,
  ActivitySource,
  ExecutionActivityEvent,
  ExecutionActivityObservation,
  ExecutionActivityRequest,
} from "./types.ts";
import {
  readExecutionCancellation,
  snapshotPlainArray,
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
  readonly contract: "crdd-coordinator/recovery-observation/v2";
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
        lease: "held" | "released" | "unknown";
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
 * @input exact回復ID、現在RepositoryのCapability、取消Signal。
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
      contract: "crdd-coordinator/recovery-observation/v2" as const,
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

/**
 * 今回要求をI/O前に固定する。
 * @responsibility 未知fieldと不正対象を拒否しRoot能力を複製しない。
 * @trace ARCH-000004
 * @input 未信頼の要求。
 * @returns 検査済み要求。
 * @precondition 呼出側が今回要求の内容認可を済ませた同ProcessのConsumerである。
 * @postcondition 観測不能を成功へ変換せず、確認した出所だけを保持する。
 * @effect N/A: 値検査だけ。
 * @failure 不正・重複ID・異Project・空集合は固定例外。
 * @invariant 初期化・Task実行・回復・認可発行を行わない。
 * @boundary 実保存Ownerと活動読取りConsumer。
 * @security 資格、内部Pathと保存Bindingを公開しない。
 * @concurrency 一要求の観測だけを返し、共有Cacheや固定Snapshotを作らない。
 */
function inspectActivityRequest(
  input: ExecutionActivityRequest,
): ExecutionActivityRequest {
  if (!input || typeof input !== "object" || types.isProxy(input))
    throw new Error("runtime_activity_input_invalid");
  const record = snapshotPlainRecord(
    input,
    new Set(
      Object.hasOwn(input, "cursor")
        ? ["projectId", "repositories", "limit", "cursor"]
        : ["projectId", "repositories", "limit"],
    ),
  );
  const entries = snapshotPlainArray(record?.repositories, 10000);
  if (
    !record ||
    typeof record.projectId !== "string" ||
    !isResourceId(record.projectId) ||
    !Number.isInteger(record.limit) ||
    Number(record.limit) < 1 ||
    Number(record.limit) > 50 ||
    entries.status !== "ok" ||
    entries.value.length === 0 ||
    (Object.hasOwn(record, "cursor") &&
      (typeof record.cursor !== "string" ||
        !/^[A-Za-z0-9_-]{1,1024}$/u.test(record.cursor)))
  )
    throw new Error("runtime_activity_input_invalid");
  const repositories: ActivityRepository[] = [];
  const ids = new Set<string>();
  for (const raw of entries.value) {
    const entry = snapshotPlainRecord(
      raw,
      new Set(["projectId", "repositoryId", "root"]),
    );
    if (
      !entry ||
      entry.projectId !== record.projectId ||
      typeof entry.repositoryId !== "string" ||
      !isResourceId(entry.repositoryId) ||
      ids.has(entry.repositoryId) ||
      !entry.root ||
      typeof entry.root !== "object" ||
      types.isProxy(entry.root)
    )
      throw new Error("runtime_activity_input_invalid");
    ids.add(entry.repositoryId);
    repositories.push(
      Object.freeze({
        projectId: record.projectId,
        repositoryId: entry.repositoryId,
        root: entry.root as ActivityRepository["root"],
      }),
    );
  }
  repositories.sort((a, b) =>
    a.repositoryId < b.repositoryId
      ? -1
      : a.repositoryId > b.repositoryId
        ? 1
        : 0,
  );
  return Object.freeze({
    projectId: record.projectId,
    repositories: Object.freeze(repositories),
    limit: Number(record.limit),
    ...(typeof record.cursor === "string" ? { cursor: record.cursor } : {}),
  });
}

/**
 * 実Eventを非秘密の活動要約へ投影する。
 * @responsibility 既存Workbench投影を活動Ownerへ移す。
 * @trace ARCH-000004
 * @input 検査済みEventと認可済みRepository ID。
 * @returns 固定Event要約。
 * @precondition 呼出側が今回要求の内容認可を済ませた同ProcessのConsumerである。
 * @postcondition 観測不能を成功へ変換せず、確認した出所だけを保持する。
 * @effect N/A: メモリ投影だけ。
 * @failure 対象、観測、終端情報の不整合では固定例外。読取り側はその活動一覧を観測不能として返す。
 * @invariant 初期化・Task実行・回復・認可発行を行わない。
 * @boundary 実保存Ownerと活動読取りConsumer。
 * @security 資格、内部Pathと保存Bindingを公開しない。
 * @concurrency 一要求の観測だけを返し、共有Cacheや固定Snapshotを作らない。
 */
function projectActivityEvent(
  event: Execution,
  repositoryId: string,
): ExecutionActivityEvent {
  const metadata = event.metadata;
  if (
    !metadata ||
    (metadata.objectiveId !== null &&
      (typeof metadata.objectiveId !== "string" ||
        !isResourceId(metadata.objectiveId))) ||
    ["taskId", "attemptId"].some(
      (k) =>
        typeof metadata[k] !== "string" || !isResourceId(metadata[k] as string),
    )
  )
    throw Error("activity_execution_context_invalid");
  const completion = event.completion;
  if (
    completion &&
    (typeof completion.diagnostic?.cleanupConfirmed !== "boolean" ||
      typeof completion.diagnostic?.manualRecoveryRequired !== "boolean")
  )
    throw Error("activity_execution_observation_invalid");
  const taskStatus = completion?.diagnostic?.taskStatus;
  const taskReason = completion?.diagnostic?.taskReason;
  if (
    completion &&
    (typeof taskStatus !== "string" ||
      !["completed", "blocked", "cancelled", "unknown"].includes(taskStatus) ||
      typeof taskReason !== "string" ||
      taskReason.length === 0)
  )
    throw Error("activity_task_settlement_not_observed");
  return Object.freeze({
    repositoryId,
    eventId: `execution-${createHash("sha256").update(event.executionId).digest("hex")}`,
    occurredAt: completion?.endedAt ?? event.startedAt,
    objectiveId: metadata.objectiveId,
    taskId: metadata.taskId as string,
    attemptId: metadata.attemptId as string,
    status:
      (taskStatus as
        | "completed"
        | "blocked"
        | "cancelled"
        | "unknown"
        | undefined) ?? "unknown",
    reason:
      typeof taskReason === "string"
        ? taskReason
        : "execution_completion_not_observed",
    cleanupConfirmed: completion?.diagnostic?.cleanupConfirmed === true,
    manualRecoveryRequired:
      completion?.diagnostic?.manualRecoveryRequired === true,
  });
}

/** 履歴はSnapshotとは別の正本から読む。旧状態や現在HEADの版を条件にしない。 */
function readActivityEvents(
  repository: ActivityRepository,
  projectId: string,
): readonly ExecutionActivityEvent[] | null {
  try {
    const store = getExecutionIntelligenceStore(repository.root, false);
    if (!store) return [];
    const history = listExecutions(store, {
      application: "CRDD",
      operation: "task_attempt",
      metadata: { projectId },
      limit: 10_000,
    });
    return history.status === "completed"
      ? history.value.executions.map((event) =>
          projectActivityEvent(event, repository.repositoryId),
        )
      : null;
  } catch {
    return null;
  }
}

/**
 * 認可済みRepositoryの活動を実保存から読む。
 * @responsibility 既存EI履歴を全対象から読み、現在の試行状態は専用照会に委ねる。
 * @trace ARCH-000004
 * @input 内容認可済み短命要求と任意の取消Signal。
 * @returns 閉じた活動観測。
 * @precondition 呼出側が今回要求の内容認可を済ませた同ProcessのConsumerである。
 * @postcondition 観測不能を成功へ変換せず、確認した出所だけを保持する。
 * @effect Root・配置・履歴の読取り。旧状態の読取りや保存・初期化なし。
 * @failure 開始前取消・入力・Cursor不正は例外。観測不能・競合は独立したunknown。
 * @invariant 初期化・Task実行・回復・認可発行を行わない。
 * @boundary 実保存Ownerと活動読取りConsumer。
 * @security 資格、内部Pathと保存Bindingを公開しない。
 * @concurrency 一要求の観測だけを返し、共有Cacheや固定Snapshotを作らない。
 */
export async function queryActivity(
  input: ExecutionActivityRequest,
  signal?: AbortSignal,
): Promise<ExecutionActivityObservation> {
  if (signal?.aborted) throw new Error("runtime_activity_cancelled");
  const request = inspectActivityRequest(input);
  const targets = request.repositories.map((repository) => ({
    repository,
    root: resolveVerifiedRepositoryRoot(repository.root),
  }));
  if (request.cursor !== undefined && targets.some(({ root }) => root === null))
    throw new Error("runtime_activity_cursor_invalid");
  const sourceHash = deriveActivitySourceCorrelation(
    request.projectId,
    request.repositories,
  );
  const cursor = decodeActivityCursor(request.cursor, sourceHash);
  const sources: ActivitySource[] = [];
  let eventUnknown = false;
  const events: ExecutionActivityEvent[] = [];
  for (const { repository, root } of targets) {
    sources.push({ repositoryId: repository.repositoryId });
    if (root === null) {
      eventUnknown = true;
      continue;
    }
    const history = readActivityEvents(repository, request.projectId);
    if (history === null) eventUnknown = true;
    else for (const event of history) events.push(event);
  }
  if (new Set(events.map((event) => event.eventId)).size !== events.length)
    eventUnknown = true;
  const sorted = events.sort(compareActivityEventPositions);
  const after =
    cursor === null
      ? sorted
      : sorted.filter(
          (event) =>
            compareActivityEventPositions(event, {
              occurredAt: cursor[0],
              eventId: cursor[1],
            }) > 0,
        );
  const page = eventUnknown ? [] : after.slice(0, request.limit);
  const last = page.at(-1);
  const result = parseExecutionActivityObservation({
    projectId: request.projectId,
    sources,
    eventState: eventUnknown ? "unknown" : "observed",
    eventReason: eventUnknown
      ? "runtime_activity_events_unknown"
      : "runtime_activity_events_observed",
    events: page,
    eventContinuation:
      !eventUnknown && after.length > page.length && last
        ? encodeActivityCursor(last, sourceHash)
        : null,
  });
  if (result === null) throw new Error("runtime_activity_result_invalid");
  return result;
}

/**
 * Projectと正規Sourceの相関Hashを導出する。
 * @responsibility 同じ認可済み対象集合のIDを一つに結合する。
 * @trace ARCH-000004
 * @input Project IDとRepository ID昇順のSource。
 * @returns 64桁のSHA-256相関値。
 * @precondition 同じ要求の検査済みProjectと正規Source集合を使う。
 * @postcondition 出所・ページ境界を推測せず結合する。
 * @effect N/A: 同期値計算だけ。
 * @failure 不正入力は呼出側の境界検査で拒否する。
 * @invariant Cursorを認可や保存Snapshotにしない。
 * @boundary 活動Readerと結果Validatorの内部共用。
 * @security Root・Path・資格を符号化しない。
 * @concurrency N/A: 局所値だけ。
 */
export function deriveActivitySourceCorrelation(
  projectId: string,
  sources: readonly Pick<ActivitySource, "repositoryId">[],
): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        projectId,
        sources.map(({ repositoryId }) => repositoryId),
      ]),
    )
    .digest("hex");
}

/**
 * 継続位置とSource相関を検査する。
 * @responsibility Source相関を認可へ変換せず不正・変更を明示拒否する。
 * @trace ARCH-000004
 * @input Cursor候補と今回の相関Hash。
 * @returns 時刻とEvent ID、または未指定のnull。
 * @precondition 呼出側が今回要求の内容認可を済ませた同ProcessのConsumerである。
 * @postcondition 観測不能を成功へ変換せず、確認した出所だけを保持する。
 * @effect N/A: 値解析だけ。
 * @failure 不正Cursor・Source不一致は固定例外。
 * @invariant 初期化・Task実行・回復・認可発行を行わない。
 * @boundary 実保存Ownerと活動読取りConsumer。
 * @security 資格、内部Pathと保存Bindingを公開しない。
 * @concurrency 一要求の観測だけを返し、共有Cacheや固定Snapshotを作らない。
 */
export function decodeActivityCursor(
  cursor: string | undefined,
  sourceHash: string,
): readonly [string, string] | null {
  if (cursor === undefined) return null;
  if (typeof cursor !== "string" || !/^[A-Za-z0-9_-]{1,1024}$/u.test(cursor))
    throw new Error("runtime_activity_cursor_invalid");
  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new Error("runtime_activity_cursor_invalid");
  }
  const parsed = snapshotPlainArray(raw, 3);
  if (
    parsed.status !== "ok" ||
    parsed.value.length !== 3 ||
    typeof parsed.value[0] !== "string" ||
    parsed.value[0].length === 0 ||
    parsed.value[0].length > 64 ||
    !Number.isFinite(Date.parse(parsed.value[0])) ||
    typeof parsed.value[1] !== "string" ||
    !/^execution-[0-9a-f]{64}$/u.test(parsed.value[1]) ||
    parsed.value[2] !== sourceHash
  )
    throw new Error("runtime_activity_cursor_invalid");
  return Object.freeze([parsed.value[0], parsed.value[1]]);
}

/**
 * 返却Page末尾を継続位置へ符号化する。
 * @responsibility 公開済み時刻・IDとSource相関を同じCursorへ閉じる。
 * @trace ARCH-000004
 * @input Page末尾Eventと同要求のSource Hash。
 * @returns URL安全な3要素Cursor。
 * @precondition 同じ要求の検査済みProjectと正規Source集合を使う。
 * @postcondition 出所・ページ境界を推測せず結合する。
 * @effect N/A: 同期値計算だけ。
 * @failure 不正入力は呼出側の境界検査で拒否する。
 * @invariant Cursorを認可や保存Snapshotにしない。
 * @boundary 活動Readerと結果Validatorの内部共用。
 * @security Root・Path・資格を符号化しない。
 * @concurrency N/A: 局所値だけ。
 */
export function encodeActivityCursor(
  event: Pick<ExecutionActivityEvent, "occurredAt" | "eventId">,
  sourceHash: string,
): string {
  return Buffer.from(
    JSON.stringify([event.occurredAt, event.eventId, sourceHash]),
    "utf8",
  ).toString("base64url");
}

/**
 * 活動位置を実時刻とEvent IDの降順で比較する。
 * @responsibility 表示順・ページ境界・Validatorへ同じ比較規則を提供する。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @input 検査済みの日時文字列とEvent IDを持つ二位置。
 * @returns leftが先なら負、同instant・同IDなら0、後なら正。
 * @precondition 両日時はDate.parse可能で、Event IDは既存形式である。
 * @postcondition 同instantの場合だけIDを第2キーにする。
 * @effect N/A: 同期値計算だけ。
 * @failure N/A: 検査済みprimitiveを比較する。
 * @invariant 元日時の文字列とEI保存値を変更しない。
 * @boundary 活動Reader・Cursor・Validatorの内部共用。
 * @security Path・資格・Authorityを扱わない。
 * @concurrency N/A: 局所値だけ。
 */
export function compareActivityEventPositions(
  left: Pick<ExecutionActivityEvent, "occurredAt" | "eventId">,
  right: Pick<ExecutionActivityEvent, "occurredAt" | "eventId">,
): number {
  const time = Date.parse(right.occurredAt) - Date.parse(left.occurredAt);
  return (
    time ||
    (left.eventId < right.eventId ? 1 : left.eventId > right.eventId ? -1 : 0)
  );
}

/**
 * 活動観測を所有済みの固定結果へ変換する。
 *
 * @responsibility Reader由来の参照を公開せず、許可した値だけを取得して固定する。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @input value: 未信頼の活動観測。
 * @returns 所有済みの固定観測、契約不正ならnull。
 * @precondition 入力の型・Property取得・列挙を信頼しない。
 * @postcondition 入力の後続変更は返却結果へ影響しない。
 * @effect N/A: Proxyとaccessorを実行せず値を取得する。
 * @failure 不正Property、状態相関、列挙語彙または観測型はnull。
 * @invariant unknownを空成功へ変更しない。
 * @boundary Reader出力とHTTP／MCP公開結果の境界。
 * @security 余剰Property、Proxy、accessorと暗黙文字列化を拒否する。
 * @concurrency 同期取得した所有Snapshotだけを公開する。
 */
export function parseExecutionActivityObservation(
  value: unknown,
): ExecutionActivityObservation | null {
  const record = snapshotPlainRecord(
    value,
    new Set([
      "projectId",
      "eventState",
      "eventReason",
      "events",
      "eventContinuation",
      "sources",
    ]),
  );
  if (
    !record ||
    typeof record.projectId !== "string" ||
    !isResourceId(record.projectId) ||
    (record.eventState !== "observed" && record.eventState !== "unknown") ||
    record.eventReason !== `runtime_activity_events_${record.eventState}` ||
    (record.eventContinuation !== null &&
      (typeof record.eventContinuation !== "string" ||
        !/^[A-Za-z0-9_-]{1,1024}$/u.test(record.eventContinuation))) ||
    (record.eventState === "unknown" && record.eventContinuation !== null)
  )
    return null;
  const sources = parseActivitySources(record.sources);
  if (sources === null) return null;
  const sourceIds = new Set(sources.map((source) => source.repositoryId));
  const rawEvents = snapshotPlainArray(record.events, Number.MAX_SAFE_INTEGER);
  if (rawEvents.status !== "ok") return null;
  if (record.eventState === "unknown" && rawEvents.value.length !== 0)
    return null;
  const events: ExecutionActivityEvent[] = [];
  const eventIds = new Set<string>();
  for (const raw of rawEvents.value) {
    const event = parseExecutionEvent(raw);
    if (
      event === null ||
      !sourceIds.has(event.repositoryId) ||
      eventIds.has(event.eventId)
    )
      return null;
    const previous = events.at(-1);
    if (previous && compareActivityEventPositions(previous, event) > 0)
      return null;
    eventIds.add(event.eventId);
    events.push(event);
  }
  if (record.eventContinuation !== null) {
    const last = events.at(-1);
    if (last === undefined) return null;
    try {
      const correlation = deriveActivitySourceCorrelation(
        record.projectId,
        sources,
      );
      const decoded = decodeActivityCursor(
        record.eventContinuation,
        correlation,
      );
      if (
        decoded === null ||
        decoded[0] !== last.occurredAt ||
        decoded[1] !== last.eventId ||
        record.eventContinuation !== encodeActivityCursor(last, correlation)
      )
        return null;
    } catch {
      return null;
    }
  }
  return Object.freeze({
    projectId: record.projectId,
    sources,
    eventState: record.eventState,
    eventReason: record.eventReason,
    events: Object.freeze(events),
    eventContinuation: record.eventContinuation,
  });
}

/**
 * Runtime Event要約を所有済みの固定値へ変換する。
 *
 * @responsibility Event要約のProperty、Identity、時刻、状態および真偽値を閉じたSchemaで検査する。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @input valueにEvent要約候補を受け取る。
 * @returns 適合する場合は所有済みの固定Event要約、不正ならnull。
 * @precondition valueを信頼済みObjectと仮定しない。
 * @postcondition 余剰Propertyのない安全なEvent要約だけを受理する。
 * @effect N/A: 値を観測するだけである。
 * @failure 不正値はnullで拒否する。
 * @invariant Event時刻と結果を補正しない。
 * @boundary Remote JSONとCoordinator Event投影の境界。
 * @security 任意Objectまたは生Provider情報を透過しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function parseExecutionEvent(value: unknown): ExecutionActivityEvent | null {
  const record = snapshotPlainRecord(
    value,
    new Set([
      "repositoryId",
      "eventId",
      "occurredAt",
      "objectiveId",
      "taskId",
      "attemptId",
      "status",
      "reason",
      "cleanupConfirmed",
      "manualRecoveryRequired",
    ]),
  );
  if (!record) return null;
  const valid =
    typeof record.repositoryId === "string" &&
    isResourceId(record.repositoryId) &&
    typeof record.eventId === "string" &&
    /^execution-[0-9a-f]{64}$/u.test(record.eventId) &&
    typeof record.occurredAt === "string" &&
    record.occurredAt.length > 0 &&
    record.occurredAt.length <= 64 &&
    Number.isFinite(Date.parse(record.occurredAt)) &&
    (record.objectiveId === null ||
      (typeof record.objectiveId === "string" &&
        isResourceId(record.objectiveId))) &&
    ["taskId", "attemptId"].every(
      (key) =>
        typeof record[key] === "string" && isResourceId(record[key] as string),
    ) &&
    typeof record.status === "string" &&
    ["completed", "blocked", "cancelled", "unknown"].includes(record.status) &&
    typeof record.reason === "string" &&
    record.reason.length > 0 &&
    record.reason.length <= 512 &&
    typeof record.cleanupConfirmed === "boolean" &&
    typeof record.manualRecoveryRequired === "boolean";
  return valid
    ? (Object.freeze({ ...record }) as ExecutionActivityEvent)
    : null;
}

/**
 * 観測出所を正規の所有配列へ固定する。
 * @responsibility 一意なRepository ID順とGit改訂の既知・不明を検査する。
 * @trace ARCH-000004
 * @input 未信頼のSource配列。
 * @returns 検査済みSource配列またはnull。
 * @precondition N/A: 任意値を検査する。
 * @postcondition 入力の後続変更が返却値へ影響しない。
 * @effect N/A: 同期値検査のみ。
 * @failure 重複・順序差・余分Property・不正改訂はnull。
 * @invariant null改訂を既知値へ補完しない。
 * @boundary Reader出力と公開観測。
 * @security Root・Path・資格を受理しない。
 * @concurrency N/A: 局所値のみ。
 */
function parseActivitySources(
  value: unknown,
): readonly ActivitySource[] | null {
  const raw = snapshotPlainArray(value, Number.MAX_SAFE_INTEGER);
  if (raw.status !== "ok" || raw.value.length === 0) return null;
  const sources: ActivitySource[] = [];
  for (const entry of raw.value) {
    const previous = sources.at(-1);
    const source = snapshotPlainRecord(entry, new Set(["repositoryId"]));
    if (
      !source ||
      typeof source.repositoryId !== "string" ||
      !isResourceId(source.repositoryId) ||
      (previous !== undefined && previous.repositoryId >= source.repositoryId)
    )
      return null;
    sources.push(Object.freeze({ repositoryId: source.repositoryId }));
  }
  return Object.freeze(sources);
}
