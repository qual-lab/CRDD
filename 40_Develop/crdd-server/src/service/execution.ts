/**
 * Objective・状態照会・判断の実行をCoordinatorへ接続する。
 * @packageDocumentation
 * @responsibility 対象・主体・受付・取消と結果公開の現在性を結合する。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @boundary 通信からCoordinator実行所有者への接続。
 */
import { randomUUID } from "node:crypto";
import { statSync } from "node:fs";
import {
  type FilesystemStoreRoot,
  onAccessStatePublication,
} from "@qual-lab/crdd-access-management";
import type { CoordinatorDecisionFailureReason } from "@qual-lab/crdd-coordinator";
import { isPrincipalId } from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  openSharedExecutionAccess,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
  type SharedExecutionAccess,
  type SharedRepositoryAccess,
} from "./access.ts";
import { executionAccessCheckIntervalMs } from "./execution-access-policy.ts";
import { GIT_OBJECT_ID, RESOURCE_ID, UUID } from "./identity.ts";
import {
  readLocalGitPrincipal,
  readLocalManifestBinding,
} from "./repository-scope.ts";

/** 既存の直接構成で与える実行操作。 @trace ARCH-000012 */
export type CoordinatorExecutionDependencies = Readonly<{
  resolvePrincipalId: () => string | null;
  runObjective: (
    request: Readonly<Record<string, unknown>>,
    signal: AbortSignal,
    authentication: Readonly<{ principalId: string }>,
  ) => Promise<unknown>;
  getProjectState: (
    request: Readonly<Record<string, unknown>>,
    authentication: Readonly<{ principalId: string }>,
  ) => Promise<unknown>;
}>;

const requiredObjectiveFields = [
  "plan",
  "taskInputs",
  "requestId",
  "projectId",
  "milestoneId",
  "repositoryRevision",
  "objective",
  "acceptanceCriteria",
  "allowedPaths",
  "readPaths",
  "maximumConcurrency",
  "maximumReplans",
  "originLane",
] as const;

/** RESTとMCPへ同じObjective要求Schemaを渡す。実際の受付はCoordinatorが意味を検査する。 @trace ARCH-000012 */
export function objectiveRequestSchema(exclude: readonly string[] = []) {
  const id = Object.freeze({
    type: "string",
    pattern: RESOURCE_ID.source,
  });
  const rev = Object.freeze({ type: "string", pattern: GIT_OBJECT_ID.source });
  const list = () =>
    Object.freeze({
      type: "array",
      minItems: 1,
      items: Object.freeze({ type: "string" }),
    });
  const properties = {
    plan: {
      type: "object",
      additionalProperties: false,
      required: ["milestoneAcceptanceCriteria", "objectives", "tasks"],
      properties: {
        milestoneAcceptanceCriteria: list(),
        objectives: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "acceptanceCriteria"],
            properties: { id, acceptanceCriteria: list() },
          },
        },
        tasks: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            additionalProperties: false,
            required: [
              "id",
              "objectiveId",
              "dependencies",
              "allowedPaths",
              "conflictKeys",
            ],
            properties: {
              id,
              objectiveId: id,
              dependencies: { ...list(), minItems: 0 },
              allowedPaths: list(),
              conflictKeys: { ...list(), minItems: 0 },
            },
          },
        },
      },
    },
    taskInputs: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["taskId", "objective", "acceptanceCriteria", "readPaths"],
        properties: {
          taskId: id,
          objective: { type: "string", minLength: 1 },
          acceptanceCriteria: list(),
          readPaths: list(),
        },
      },
    },
    requestId: id,
    projectId: id,
    milestoneId: id,
    repositoryRevision: rev,
    objective: Object.freeze({ type: "string" }),
    acceptanceCriteria: list(),
    allowedPaths: list(),
    readPaths: list(),
    maximumConcurrency: Object.freeze({
      type: "integer",
      minimum: 1,
      maximum: 5,
    }),
    maximumReplans: Object.freeze({
      type: "integer",
      minimum: 0,
      maximum: 32,
    }),
    originLane: Object.freeze({
      enum: Object.freeze(["interactive", "scheduled"]),
    }),
    workType: Object.freeze({
      type: "string",
      pattern: "^[a-z0-9][a-z0-9._-]*$",
    }),
    choice: Object.freeze({
      type: "object",
      additionalProperties: false,
      required: Object.freeze(["provider", "model", "effort"]),
      properties: Object.freeze({
        provider: Object.freeze({
          enum: Object.freeze(["codex", "claude"]),
        }),
        model: Object.freeze({
          type: "string",
          maxLength: 128,
          pattern: "^[a-z0-9][a-z0-9._-]{0,127}$",
        }),
        effort: Object.freeze({
          enum: Object.freeze(["low", "medium", "high", "xhigh", "max"]),
        }),
      }),
    }),
    workspaceId: Object.freeze({
      type: "string",
      pattern: UUID.source,
    }),
  };
  return {
    type: "object" as const,
    additionalProperties: false,
    properties: Object.fromEntries(
      Object.entries(properties).filter(([name]) => !exclude.includes(name)),
    ),
    required: requiredObjectiveFields.filter((name) => !exclude.includes(name)),
  };
}

/** 各入口が使う同じ実行系操作。 @trace ARCH-000012 */
export type CoordinatorExecutionOperation =
  | "objective"
  | "decision"
  | "state"
  | "cancel";

/** 判断の公開操作と各表面に共通する受付項目。意味検査はCoordinatorが所有する。 @trace ARCH-000012 */
export const executionDecisionTools = {
  request: "crdd.request_decision",
  answer: "crdd.answer_decision",
  apply: "crdd.apply_decision",
  close: "crdd.close_decision",
} as const;

export type DecisionAction = keyof typeof executionDecisionTools;

export function decisionRequestSchema(
  action: DecisionAction,
  exclude: readonly string[] = [],
) {
  const id = { type: "string", pattern: RESOURCE_ID.source };
  const decisionText = {
    type: "string",
    minLength: 1,
    pattern:
      "^(?=[\\s\\S]*\\S)[^\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f]*(?![\\s\\S])",
  };
  const variants = {
    request: {
      generation: { type: "integer", minimum: 1 },
      repositoryRevision: { type: "string", pattern: GIT_OBJECT_ID.source },
      blockerId: id,
      queueId: id,
      question: decisionText,
      allowedOptions: {
        type: "array",
        minItems: 1,
        maxItems: 2,
        uniqueItems: true,
        items: { enum: ["resume", "cancel"] },
      },
    },
    answer: {
      selectedOption: { enum: ["resume", "cancel"] },
      comment: {
        type: "string",
        pattern: "^[^\\u0000-\\u001f\\u007f]*(?![\\s\\S])",
      },
    },
    apply: {},
    close: {
      status: { const: "invalidated" },
      reason: decisionText,
    },
  } as const;
  const properties = Object.fromEntries(
    Object.entries({
      decisionId: id,
      projectId: id,
      milestoneId: id,
      ...variants[action],
    }).filter(([name]) => !exclude.includes(name)),
  );
  return {
    type: "object" as const,
    additionalProperties: false,
    properties,
    required: Object.keys(properties).filter((name) => name !== "comment"),
  };
}

type ExecutionWriteAction = "start" | "resume" | DecisionAction;

/** 取消要求を特定の起動に結び付ける。 @trace ARCH-000012 */
export function objectiveCancellationSchema(exclude: readonly string[] = []) {
  const properties = Object.fromEntries(
    Object.entries({
      requestId: { type: "string", pattern: RESOURCE_ID.source },
      projectId: { type: "string", pattern: RESOURCE_ID.source },
      launchId: { type: "string", pattern: UUID.source },
    }).filter(([key]) => !exclude.includes(key)),
  );
  return {
    type: "object" as const,
    additionalProperties: false,
    properties,
    required: Object.keys(properties),
  };
}

type ActiveObjectiveTarget = Readonly<{
  scope: "local" | "shared";
  repositoryId: string | null;
  ownerRoot: string;
  repositoryBindingId?: string | undefined;
  gitHostRepositoryIdentity?: string | undefined;
  principalId: string;
  projectId: string;
  requestId: string;
}>;

function objectiveDirectoryIdentity(root: string): string | null {
  try {
    const directory = statSync(root, { bigint: true });
    return directory.isDirectory() && directory.ino !== 0n
      ? `${directory.dev}:${directory.ino}`
      : null;
  } catch {
    return null;
  }
}

function sameObjectiveTarget(
  a: ActiveObjectiveTarget,
  b: ActiveObjectiveTarget,
) {
  return (
    a.scope === b.scope &&
    a.repositoryId === b.repositoryId &&
    a.ownerRoot === b.ownerRoot &&
    a.repositoryBindingId === b.repositoryBindingId &&
    a.gitHostRepositoryIdentity === b.gitHostRepositoryIdentity &&
    a.principalId === b.principalId &&
    a.projectId === b.projectId &&
    a.requestId === b.requestId
  );
}

/** 起動中の子だけを追跡する。永続状態や実行結果は所有しない。 @trace ARCH-000012 */
export interface ObjectiveRuns {
  attach(target: ActiveObjectiveTarget): Readonly<{
    signal: AbortSignal;
    close(): void;
  }> | null;
  read(target: ActiveObjectiveTarget): string | null;
  cancel(
    launchId: string,
    target: ActiveObjectiveTarget,
    signal: AbortSignal,
  ): boolean;
  stopAll(): void;
}

export function createObjectiveRuns(): ObjectiveRuns {
  let closing = false;
  const active = new Map<
    string,
    Readonly<{
      identity: string;
      target: ActiveObjectiveTarget;
      cancellation: AbortController;
    }>
  >();
  return {
    attach(target: ActiveObjectiveTarget) {
      const identity = objectiveDirectoryIdentity(target.ownerRoot);
      if (
        closing ||
        !identity ||
        [...active.values()].some(({ target: current }) =>
          sameObjectiveTarget(current, target),
        )
      )
        return null;
      const launchId = randomUUID();
      const cancellation = new AbortController();
      active.set(launchId, { identity, target, cancellation });
      return {
        signal: cancellation.signal,
        close: () => active.delete(launchId),
      };
    },
    read(target: ActiveObjectiveTarget) {
      for (const [launchId, entry] of active) {
        if (
          sameObjectiveTarget(entry.target, target) &&
          entry.identity === objectiveDirectoryIdentity(target.ownerRoot)
        )
          return launchId;
      }
      return null;
    },
    cancel(
      launchId: string,
      target: ActiveObjectiveTarget,
      signal: AbortSignal,
    ) {
      const entry = active.get(launchId);
      if (
        !entry ||
        !sameObjectiveTarget(entry.target, target) ||
        entry.identity !== objectiveDirectoryIdentity(target.ownerRoot) ||
        signal.aborted
      )
        return false;
      entry.cancellation.abort();
      return true;
    },
    stopAll() {
      closing = true;
      for (const entry of active.values()) entry.cancellation.abort();
    },
  };
}

/** 起動Repositoryまたは共有の認証資格から現在対象を確定する。 @trace ARCH-000012 */
export type CoordinatorExecutionConfiguration =
  | CoordinatorExecutionDependencies
  | Readonly<{
      scope: "local";
      repositoryRoot: string;
      repositoryId?: string;
      admittedManifest?: LocalExecutionManifest;
      objectiveRuns?: ObjectiveRuns;
    }>
  | Readonly<{
      scope: "shared";
      objectiveRuns?: ObjectiveRuns;
      observeClient?: NonNullable<SharedAccessSession["observeClient"]>;
      credentials: {
        root: FilesystemStoreRoot;
        hosted: SharedAccessSession;
        admittedRepository?: SharedRepositoryAccess;
      };
    }>;

type CoordinatorModule = typeof import("@qual-lab/crdd-coordinator");

/** HTTPが受付中に確定した単体Manifestを、実行と公開の境界で再照合する。 @trace ARCH-000012 */
type LocalExecutionManifest = Readonly<{
  projectId: string;
  isCurrent: () => boolean;
}>;

/** 実行開始・再開・判断が公開する既知の失敗理由。 下位結果の未登録理由に公開上の意味を付与しない。 @trace ARCH-000012 */
export type ExecutionWriteReason =
  | CoordinatorDecisionFailureReason
  | "ai_selection_boundary_unconfirmed"
  | "ai_selection_choice_unsupported"
  | "ai_selection_config_invalid"
  | "ai_selection_file_invalid"
  | "ai_selection_not_configured"
  | "ai_selection_observation_failed"
  | "ai_selection_read_unconfirmed"
  | "ai_selection_request_invalid"
  | "coordinator_acceptance_boundary_unknown"
  | "coordinator_acceptance_decision_duplicate"
  | "coordinator_acceptance_decision_not_applied"
  | "coordinator_acceptance_decision_request_invalid"
  | "coordinator_acceptance_state_saved_history_unconfirmed"
  | "coordinator_binding_not_verified"
  | "coordinator_cancelled_before_task_effect"
  | "coordinator_decision_state_saved_history_unconfirmed"
  | "coordinator_execution_identity_mismatch"
  | "coordinator_execution_input_invalid"
  | "coordinator_execution_observation_unknown"
  | "coordinator_existing_state_identity_mismatch"
  | "coordinator_external_recovery_required"
  | "coordinator_lease_unavailable"
  | "coordinator_objective_already_cancelled"
  | "coordinator_objective_already_running"
  | "coordinator_objective_cancelled_before_start"
  | "coordinator_objective_human_decision_required"
  | "coordinator_objective_leased"
  | "coordinator_objective_preparation_blocked"
  | "coordinator_objective_queued_waiting_foreground"
  | "coordinator_objective_recovery_required"
  | "coordinator_objective_replan_required"
  | "coordinator_objective_request_identity_conflict"
  | "coordinator_objective_request_invalid"
  | "coordinator_objective_request_not_found"
  | "coordinator_objective_request_reused"
  | "coordinator_objective_running"
  | "coordinator_objective_selection_mismatch"
  | "coordinator_objective_waiting_foreground"
  | "coordinator_operation_cancelled"
  | "coordinator_owner_loss_recovery_unresolved"
  | "coordinator_quality_acceptance_required"
  | "coordinator_queue_generation_conflict"
  | "coordinator_queue_identity_conflict"
  | "coordinator_queue_input_invalid"
  | "coordinator_queue_observation_unknown"
  | "coordinator_queue_owner_mismatch"
  | "coordinator_queue_release_not_settled"
  | "coordinator_queue_release_settlement_unconfirmed"
  | "coordinator_queue_settlement_unconfirmed"
  | "coordinator_recovery_result_unresolved"
  | "coordinator_replan_required"
  | "coordinator_snapshot_absent"
  | "coordinator_snapshot_binding_invalid"
  | "coordinator_snapshot_input_invalid"
  | "coordinator_snapshot_invalid_or_unconfirmed"
  | "coordinator_snapshot_lock_contended"
  | "coordinator_snapshot_lock_owner_invalid"
  | "coordinator_snapshot_lock_release_unconfirmed"
  | "coordinator_snapshot_lock_unavailable"
  | "coordinator_snapshot_schema_invalid"
  | "coordinator_state_generation_conflict"
  | "coordinator_state_observation_unknown"
  | "coordinator_state_query_invalid"
  | "coordinator_task_execution_set_invalid"
  | "coordinator_task_recovery_batch_invalid"
  | "coordinator_task_recovery_batch_mismatch"
  | "coordinator_task_recovery_not_settled"
  | "coordinator_task_recovery_required"
  | "coordinator_task_request_invalid"
  | "coordinator_tasks_already_integration_pending"
  | "coordinator_tasks_completed_integration_pending"
  | "coordinator_terminal_replay_mismatch"
  | "coordinator_workspace_git_unavailable"
  | "coordinator_workspace_not_found"
  | "coordinator_workspace_preparation_failed"
  | "coordinator_workspace_state_unavailable"
  | "coordinator_workspace_target_changed"
  | "coordinator_workspace_target_mismatch"
  | "coordinator_workspace_target_observation_unconfirmed"
  | "coordinator_workspace_target_unconfirmed"
  | "decision_answer_conflict"
  | "decision_answer_invalid"
  | "decision_answered_unapplied"
  | "decision_application_conditions_unmet"
  | "decision_application_invalid"
  | "decision_application_not_evaluated"
  | "decision_blocker_reproposal_invalid"
  | "decision_blocker_retired"
  | "decision_closure_conflict"
  | "decision_closure_invalid"
  | "decision_history_observation_unknown"
  | "decision_history_recovery_required"
  | "decision_history_unconfirmed"
  | "decision_identity_conflict"
  | "decision_identity_invalid"
  | "decision_identity_retired"
  | "decision_input_invalid"
  | "decision_not_answered"
  | "decision_not_observed"
  | "decision_not_pending"
  | "decision_observation_time_invalid"
  | "decision_proposal_not_current"
  | "decision_queue_changed"
  | "decision_records_retired"
  | "decision_replay_state_changed"
  | "decision_request_invalid"
  | "decision_result_invalid"
  | "decision_scope_approval_pending"
  | "decision_state_saved_history_unconfirmed"
  | "decision_target_changed"
  | "decision_target_changed_before_save"
  | "decision_target_mismatch"
  | "mcp_execution_access_unavailable";

type ExecutionTarget = Readonly<{
  ownerRoot: string;
  repositoryBindingId?: string | undefined;
  gitHostRepositoryIdentity?: string | undefined;
  principalId: string;
  authorize?: () => boolean;
  authorizeAdmission?: () => boolean;
  watch?: Readonly<{
    accessRoot: FilesystemStoreRoot;
    revocationSignal?: AbortSignal | undefined;
    observe: SharedExecutionAccess["observe"];
  }>;
  refresh?: SharedExecutionAccess["refresh"];
}>;

/** 短い照会・判断を本人のGitホスト権限へ結び付ける。資格はCoordinatorへ渡さない。 @trace ARCH-000012 */
async function resolveSharedExecutionTarget(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  projectId: string,
  write: boolean,
  signal: AbortSignal,
  admittedRepository?: SharedRepositoryAccess,
): Promise<ExecutionTarget | null> {
  const current = () => !signal.aborted && (session.isCurrent?.() ?? true);
  if (!current()) return null;
  const target = await resolveSharedDevelopmentAccess(
    root,
    session,
    repositoryId,
    write,
    signal,
    admittedRepository ? { admittedRepository } : undefined,
  );
  if (!target || target.projectId !== projectId || !current()) return null;
  return {
    ownerRoot: target.ownerRoot,
    repositoryBindingId: target.repositoryBindingId,
    principalId: session.principal.userId,
    gitHostRepositoryIdentity:
      "gitHostRepositoryIdentity" in target
        ? target.gitHostRepositoryIdentity
        : undefined,
    authorize: () => current() && target.authorize() && current(),
  };
}

/** 起動Repositoryと現在のGitローカル主体を照合する。 @trace ARCH-000012 */
function resolveLocalExecutionTarget(
  repositoryRoot: string,
  signal: AbortSignal,
  repositoryId?: string,
  admittedManifest?: LocalExecutionManifest,
): ExecutionTarget | null {
  if (signal.aborted) return null;
  const repository = getRepository(repositoryRoot);
  if (
    repository.status !== "completed" ||
    resolveVerifiedRepositoryRoot(repository.capability) !== repositoryRoot
  )
    return null;
  const binding = admittedManifest
    ? undefined
    : readLocalManifestBinding(repositoryRoot, repositoryId);
  if (
    binding &&
    binding.status !== "ready" &&
    (repositoryId !== undefined || binding.status !== "missing")
  )
    return null;
  const manifestIsCurrent = admittedManifest?.isCurrent ?? binding?.isCurrent;
  if (!manifestIsCurrent) return null;
  const principalId = readLocalGitPrincipal(repository.capability);
  return principalId &&
    !signal.aborted &&
    admittedManifest?.isCurrent() !== false
    ? {
        ownerRoot: repositoryRoot,
        principalId,
        authorize: () =>
          !signal.aborted &&
          manifestIsCurrent() &&
          (admittedManifest !== undefined ||
            binding?.status === "ready" ||
            resolveVerifiedRepositoryRoot(repository.capability) ===
              repositoryRoot),
      }
    : null;
}

/**
 * Coordinator読込み前に引数を独立捕捉する。
 * @responsibility 意味検査はCoordinatorに残し、待機中の参照変更を防ぐ。
 * @trace ARCH-000012
 * @boundary MCP入力からCoordinatorを読み込む非同期境界。
 * @security 待機後に使用する要求値を確定する。循環参照は拒否する。
 */
function captureCoordinatorArguments(value: unknown): unknown {
  const ancestors = new Set<object>();
  const capture = (entry: unknown): unknown => {
    if (
      entry === null ||
      entry === undefined ||
      typeof entry === "string" ||
      typeof entry === "boolean" ||
      typeof entry === "number"
    )
      return entry;
    if (typeof entry !== "object" || ancestors.has(entry))
      throw new Error("mcp_coordinator_input_invalid");
    ancestors.add(entry);
    try {
      if (Array.isArray(entry))
        return Object.freeze(Array.from(entry, capture));
      return Object.freeze(
        Object.fromEntries(
          Object.entries(entry).map(([key, item]) => [key, capture(item)]),
        ),
      );
    } finally {
      ancestors.delete(entry);
    }
  };
  return capture(value);
}

/**
 * 対象Repositoryに対して一つのCoordinator操作を完了させる。
 * @responsibility 結果の意味と公開条件を共通化し、HTTPやJSON-RPCへの変換はしない。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @input 固定操作、未信頼引数、起動または要求に結び付いた対象選択、取消Signal。
 * @returns 検査済みの操作結果、または配送前拒否・結果公開不能の区分。
 * @effect 既存Coordinatorの操作を一度だけ呼ぶ。取消は保存の巻戻しを意味しない。
 * @security 共有では認証・対象・公開前の再照合を省略しない。
 */
export async function executeCoordinatorOperation(
  operation: CoordinatorExecutionOperation,
  raw: unknown,
  configuration: CoordinatorExecutionConfiguration,
  signal: AbortSignal,
  action?: ExecutionWriteAction,
) {
  if (signal.aborted) return { kind: "cancelled" } as const;
  const scope = "scope" in configuration ? configuration.scope : null;
  let captured: unknown;
  let repositoryId: string | null = null;
  try {
    captured = captureCoordinatorArguments(raw);
    if (scope === "shared") {
      if (
        !captured ||
        typeof captured !== "object" ||
        Array.isArray(captured) ||
        !Object.hasOwn(captured, "repositoryId")
      )
        return { kind: "invalid" } as const;
      const target = captured as Readonly<Record<string, unknown>>;
      const { repositoryId: requested, ...input } = target;
      if (typeof requested !== "string" || !RESOURCE_ID.test(requested))
        return { kind: "invalid" } as const;
      repositoryId = requested;
      captured = Object.freeze(input);
    }
    if (action !== undefined) {
      const expected =
        action === "start" || action === "resume" ? "objective" : "decision";
      if (
        operation !== expected ||
        !captured ||
        typeof captured !== "object" ||
        Array.isArray(captured) ||
        Object.hasOwn(captured, "operation")
      )
        return { kind: "invalid" } as const;
      captured = Object.freeze({ ...captured, operation: action });
    }
  } catch {
    return { kind: "invalid" } as const;
  }
  let coordinator: CoordinatorModule;
  try {
    coordinator = await import("@qual-lab/crdd-coordinator");
  } catch {
    return { kind: signal.aborted ? "cancelled" : "unavailable" } as const;
  }
  if (signal.aborted) return { kind: "cancelled" } as const;
  const {
    inspectCoordinatorDecisionRequest,
    inspectCoordinatorObjectiveRequest,
    inspectCoordinatorObjectiveResult,
    inspectCoordinatorStateQuery,
    inspectCoordinatorStateQueryResult,
  } = coordinator;
  if (
    ![
      inspectCoordinatorDecisionRequest,
      inspectCoordinatorObjectiveRequest,
      inspectCoordinatorObjectiveResult,
      inspectCoordinatorStateQuery,
      inspectCoordinatorStateQueryResult,
      ...(scope ? [coordinator.submitDecision, coordinator.queryState] : []),
    ].every((inspect) => typeof inspect === "function")
  )
    return { kind: "unavailable" } as const;
  const resolveLocalTarget = (projectId: string) =>
    "scope" in configuration &&
    configuration.scope === "local" &&
    (!configuration.admittedManifest ||
      configuration.admittedManifest.projectId === projectId)
      ? resolveLocalExecutionTarget(
          configuration.repositoryRoot,
          signal,
          configuration.repositoryId,
          configuration.admittedManifest,
        )
      : null;
  const resolveSharedTarget = (projectId: string, write: boolean) =>
    "scope" in configuration &&
    configuration.scope === "shared" &&
    repositoryId !== null
      ? resolveSharedExecutionTarget(
          configuration.credentials.root,
          configuration.credentials.hosted,
          repositoryId,
          projectId,
          write,
          signal,
          configuration.credentials.admittedRepository,
        )
      : null;
  const id = (value: unknown): value is string =>
    typeof value === "string" && RESOURCE_ID.test(value);
  const runIdentity = (
    target: ExecutionTarget,
    projectId: string,
    requestId: string,
  ) => ({
    scope: scope ?? "local",
    repositoryId,
    ownerRoot: target.ownerRoot,
    repositoryBindingId: target.repositoryBindingId,
    gitHostRepositoryIdentity: target.gitHostRepositoryIdentity,
    principalId: target.principalId,
    projectId,
    requestId,
  });
  const objectiveRuns =
    "scope" in configuration ? configuration.objectiveRuns : undefined;
  const observeClient =
    "scope" in configuration && configuration.scope === "shared"
      ? configuration.observeClient
      : undefined;
  if (operation === "cancel") {
    if (
      !captured ||
      typeof captured !== "object" ||
      !("projectId" in captured && id(captured.projectId)) ||
      !("requestId" in captured && id(captured.requestId)) ||
      !(
        "launchId" in captured &&
        typeof captured.launchId === "string" &&
        UUID.test(captured.launchId)
      )
    )
      return { kind: "invalid" } as const;
    if (!objectiveRuns) return { kind: "unavailable" } as const;
    const { projectId, requestId, launchId } = captured;
    try {
      const target =
        scope === "shared"
          ? await resolveSharedTarget(projectId, true)
          : resolveLocalTarget(projectId);
      if (signal.aborted) return { kind: "cancelled" } as const;
      if (
        target &&
        observeClient &&
        (await observeClient(signal)) !== "current"
      )
        return {
          kind: signal.aborted ? "cancelled" : "access_denied",
        } as const;
      if (
        target &&
        (!target.authorize || target.authorize()) &&
        objectiveRuns.cancel(
          launchId,
          runIdentity(target, projectId, requestId),
          signal,
        )
      )
        return { kind: "cancellation_requested" } as const;
    } catch {
      // 観測不能から取消を発行せず、対象の存在も公開しない。
    }
    return { kind: signal.aborted ? "cancelled" : "access_denied" } as const;
  }
  if (operation === "objective" && scope !== null) {
    // 実行先の選択と監視開始より先に、Coordinatorの正式受付で計画を一度だけ確定する。
    const request = inspectCoordinatorObjectiveRequest(captured);
    if (!request) return { kind: "invalid" } as const;
    let target: ExecutionTarget | null;
    let closeTarget: (() => void) | undefined;
    try {
      if (
        "scope" in configuration &&
        configuration.scope === "shared" &&
        repositoryId !== null
      ) {
        const { root, hosted } = configuration.credentials;
        const admission = await openSharedExecutionAccess(
          root,
          hosted,
          repositoryId,
          { projectId: request.projectId, permission: "write" },
          signal,
          configuration.credentials.admittedRepository,
        );
        closeTarget = admission?.close;
        target = admission && {
          ownerRoot: admission.ownerRoot,
          repositoryBindingId: admission.repositoryBindingId,
          gitHostRepositoryIdentity: admission.gitHostRepositoryIdentity,
          principalId: admission.principalId,
          authorize: () => admission.observe() === "current",
          authorizeAdmission: admission.authorizedAtAdmission,
          watch: {
            accessRoot: root,
            observe: admission.observe,
            revocationSignal: admission.revocationSignal,
          },
          refresh: admission.refresh,
        };
      } else {
        target = resolveLocalTarget(request.projectId);
      }
      if (
        !target ||
        !isPrincipalId(target.principalId) ||
        (scope === "shared" && !target.authorize?.()) ||
        target.authorizeAdmission?.() === false
      )
        target = null;
    } catch {
      target = null;
    }
    try {
      if (signal.aborted) return { kind: "cancelled" } as const;
      if (!target) return { kind: "access_denied" } as const;
      const { authorize, authorizeAdmission, ownerRoot, principalId } = target;
      const active = objectiveRuns?.attach(
        runIdentity(target, request.projectId, request.requestId),
      );
      if (active === null) return { kind: "unavailable" } as const;
      const reception: {
        status: "pending" | "access_denied" | "cancelled" | "accepted";
        workspaceId: string | null;
      } = { status: "pending", workspaceId: null };
      let effectAuthorized = false;
      let firstTaskAuthorized = false;
      let runAccepted = false;
      let publicationBlocked = false;
      const sharedTarget = target.watch;
      const admission = sharedTarget ? new AbortController() : null;
      const disconnect = () => admission?.abort();
      if (admission) {
        signal.addEventListener("abort", disconnect, { once: true });
        if (signal.aborted) disconnect();
      }
      const executionSignal = admission?.signal ?? signal;
      const refusal = (reason: "cancelled" | "access_denied") => {
        if (effectAuthorized) publicationBlocked = true;
        else reception.status = reason;
        return false;
      };
      const canGrant = () => {
        if (publicationBlocked) return false;
        if (active?.signal.aborted) return false;
        if (executionSignal.aborted) return refusal("cancelled");
        try {
          if (
            !(sharedTarget ? firstTaskAuthorized : effectAuthorized) &&
            authorizeAdmission?.() === false
          )
            return refusal("access_denied");
          if (!authorize || authorize()) return true;
        } catch {
          /* 認可の観測不能は拒否する。 */
        }
        return refusal("access_denied");
      };
      let result: unknown;
      let unsubscribe: (() => void) | undefined;
      let accessTimer: ReturnType<typeof setInterval> | undefined;
      const revocation = sharedTarget ? new AbortController() : null;
      const monitoring = new AbortController();
      const monitorSignal = AbortSignal.any([
        executionSignal,
        monitoring.signal,
        ...(revocation ? [revocation.signal] : []),
        ...(active ? [active.signal] : []),
      ]);
      // 開始済み実行は、当該HTTP／MCP要求の資格ではなく対象の現在認可を確認する。
      const refresh = target.refresh;
      let inFlight:
        | ReturnType<NonNullable<ExecutionTarget["refresh"]>>
        | undefined;
      const checkExternal = () => {
        if (!refresh) return undefined;
        if (inFlight) return inFlight;
        const checking = refresh(monitorSignal).finally(() => {
          if (inFlight === checking) inFlight = undefined;
        });
        inFlight = checking;
        return checking;
      };
      const stopOnRevocation = (current: string) => {
        if (current === "revoked" || current === "target_changed") {
          publicationBlocked = true;
          revocation?.abort();
        }
      };
      const grantEffect = (purpose?: "task") => {
        if (sharedTarget && revocation && !unsubscribe) {
          const { accessRoot, observe, revocationSignal } = sharedTarget;
          const recheck = (changesOnly: boolean) => {
            if (!unsubscribe || monitorSignal.aborted) return;
            try {
              stopOnRevocation(observe());
            } catch {
              /* 一時的な観測不能は失効とは区別する。 */
            }
            if (changesOnly && !monitorSignal.aborted)
              void checkExternal()?.then(
                (current) => {
                  if (!monitorSignal.aborted) stopOnRevocation(current);
                },
                () => {},
              );
          };
          const detachAccess = onAccessStatePublication(accessRoot, () => {
            recheck(false);
          });
          const onRevoked = () => stopOnRevocation("revoked");
          revocationSignal?.addEventListener("abort", onRevoked, {
            once: true,
          });
          unsubscribe = () => {
            detachAccess();
            revocationSignal?.removeEventListener("abort", onRevoked);
          };
          if (revocationSignal?.aborted) {
            onRevoked();
            return refusal("access_denied");
          }
          accessTimer = setInterval(
            () => recheck(true),
            executionAccessCheckIntervalMs,
          ).unref();
        }
        effectAuthorized = true;
        // 初回のTask許可後だけ、受付接続から実行を分離する。
        if (sharedTarget && purpose === "task" && !firstTaskAuthorized) {
          firstTaskAuthorized = true;
          signal.removeEventListener("abort", disconnect);
        }
        return true;
      };
      try {
        const { runObjectiveInChild } = await import("./execution-child.ts");
        result = await runObjectiveInChild(
          request,
          AbortSignal.any([
            executionSignal,
            ...(revocation ? [revocation.signal] : []),
            ...(active ? [active.signal] : []),
          ]),
          (observedTarget) => {
            if (!canGrant()) return null;
            reception.status = "accepted";
            reception.workspaceId = observedTarget.workspaceId ?? null;
            return {
              directory: ownerRoot,
              principalId,
              ...(refresh && { confirmBeforeTask: true as const }),
            };
          },
          (purpose) => {
            if (reception.status !== "accepted" || !canGrant()) return false;
            const checking = checkExternal();
            return checking
              ? checking.then(
                  (current) => {
                    if (active?.signal.aborted) return false;
                    if (monitorSignal.aborted)
                      return refusal(
                        executionSignal.aborted ? "cancelled" : "access_denied",
                      );
                    if (current !== "current") {
                      if (effectAuthorized) stopOnRevocation(current);
                      return refusal("access_denied");
                    }
                    return canGrant() && grantEffect(purpose);
                  },
                  () => refusal("access_denied"),
                )
              : grantEffect(purpose);
          },
          () => {
            runAccepted = true;
          },
        );
      } catch {
        // 発行済みEffectはここで不存在とみなさない。
      } finally {
        if (admission) signal.removeEventListener("abort", disconnect);
        active?.close();
        clearInterval(accessTimer);
        unsubscribe?.();
        unsubscribe = undefined;
        monitoring.abort();
        await inFlight?.catch(() => undefined);
      }
      if (reception.status === "pending" && signal.aborted)
        return { kind: "cancelled" } as const;
      if (
        reception.status === "cancelled" ||
        reception.status === "access_denied"
      )
        return { kind: reception.status } as const;
      try {
        if (
          signal.aborted ||
          publicationBlocked ||
          (refresh && (await refresh(signal)) !== "current") ||
          (authorize && !authorize())
        )
          return { kind: "publication_denied" } as const;
      } catch {
        return { kind: "publication_denied" } as const;
      }
      try {
        if (reception.status === "accepted") {
          const value = inspectCoordinatorObjectiveResult(
            result,
            reception.workspaceId,
            {
              repositoryRoot: ownerRoot,
              principalId,
              requestId: request.requestId,
              projectId: request.projectId,
              milestoneId: request.milestoneId,
            },
          );
          if (value) return { kind: "result", value, runAccepted } as const;
        }
      } catch {
        // 結果未確認として返す。
      }
      return { kind: "result_unconfirmed" } as const;
    } finally {
      closeTarget?.();
    }
  }
  const args =
    operation === "objective"
      ? inspectCoordinatorObjectiveRequest(captured)
      : operation === "decision"
        ? inspectCoordinatorDecisionRequest(captured)
        : inspectCoordinatorStateQuery(captured);
  if (!args) return { kind: "invalid" } as const;
  if (operation === "decision" && scope === null)
    return { kind: "unavailable" } as const;
  let principalId: unknown;
  let executionTarget: ExecutionTarget | null = null;
  let ownerRoot: string | undefined;
  let authorize: (() => boolean) | undefined;
  try {
    if ("scope" in configuration) {
      const target =
        scope === "shared"
          ? await resolveSharedTarget(args.projectId, operation === "decision")
          : resolveLocalTarget(args.projectId);
      if (target) {
        executionTarget = target;
        ownerRoot = target.ownerRoot;
        principalId = target.principalId;
        authorize = target.authorize;
      }
    } else {
      principalId = configuration.resolvePrincipalId();
    }
    if (scope === "shared" && !authorize?.()) principalId = undefined;
  } catch {
    principalId = undefined;
  }
  if (signal.aborted) return { kind: "cancelled" } as const;
  if (
    !isPrincipalId(principalId) ||
    (scope !== null && ownerRoot === undefined)
  )
    return { kind: "access_denied" } as const;

  const authentication = Object.freeze({ principalId });
  let result: unknown;
  let decisionResult: ReturnType<CoordinatorModule["submitDecision"]> | null =
    null;
  try {
    if ("scope" in configuration) {
      if (operation === "decision") {
        decisionResult = coordinator.submitDecision(
          args,
          ownerRoot,
          authentication,
        );
      } else {
        result = coordinator.queryState(args, ownerRoot, authentication);
      }
    } else {
      result =
        operation === "objective"
          ? await configuration.runObjective(args, signal, authentication)
          : operation === "state"
            ? await configuration.getProjectState(args, authentication)
            : null;
    }
  } catch {
    result = null;
  }
  try {
    const value =
      operation === "objective"
        ? inspectCoordinatorObjectiveResult(
            result,
            "workspaceId" in args && typeof args.workspaceId === "string"
              ? args.workspaceId
              : null,
          )
        : operation === "decision"
          ? decisionResult?.reason === "coordinator_decision_result_unconfirmed"
            ? null
            : decisionResult
          : inspectCoordinatorStateQueryResult(result);
    if (operation === "state" && !value) {
      if (signal.aborted) return { kind: "cancelled" } as const;
      const refusal = inspectCoordinatorObjectiveResult(result);
      // 対象確定前の拒否には照会IDや観測結果がない。公開結果へ補完しない。
      if (
        refusal?.status === "blocked" &&
        refusal.effectState === "no_effect" &&
        refusal.cleanupConfirmed === true &&
        refusal.manualRecoveryRequired === false
      ) {
        if (refusal.reason === "coordinator_state_query_invalid")
          return { kind: "invalid" } as const;
        if (
          refusal.reason ===
            "coordinator_authenticated_principal_not_verified" ||
          refusal.reason === "coordinator_repository_root_not_verified"
        )
          return { kind: "access_denied" } as const;
      }
    }
    let launchId: string | null = null;
    if (operation === "state" && value) {
      if (
        !("observationState" in value) ||
        !("requestId" in args) ||
        value.requestId !== args.requestId ||
        value.projectId !== args.projectId ||
        value.repositoryRevision !== args.repositoryRevision ||
        value.queueId !== ("queueId" in args ? args.queueId : undefined)
      )
        return { kind: "result_unconfirmed" } as const;
      if (
        executionTarget &&
        objectiveRuns &&
        typeof args.requestId === "string"
      ) {
        launchId = objectiveRuns.read(
          runIdentity(executionTarget, args.projectId, args.requestId),
        );
      }
    }
    if (operation === "state" && signal.aborted)
      return { kind: "cancelled" } as const;
    try {
      if (authorize && !authorize())
        return { kind: "publication_denied" } as const;
    } catch {
      return { kind: "publication_denied" } as const;
    }
    if (operation === "state" && signal.aborted)
      return { kind: "cancelled" } as const;
    if (value && launchId)
      return { kind: "result", value: { ...value, launchId } } as const;
    if (value) return { kind: "result", value } as const;
  } catch {
    // A processing fault is not proof that no effects occurred.
  }
  return { kind: "result_unconfirmed" } as const;
}
