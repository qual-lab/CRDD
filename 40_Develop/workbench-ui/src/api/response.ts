/**
 * Workbench UIが受け取るHTTP応答の純粋検査。
 * @packageDocumentation
 * @responsibility 未知の表示JSONを既存の閉じた受理条件で確認する。
 * @trace ARCH-000012
 * @boundary Workbenchの非秘密表示契約とBrowser／Serverの境界。
 * @effect N/A: 純粋な検査だけで通信・保存を行わない。
 * @security 資格・認可Authorityを新設せず、既存の秘密非搬送と受理条件を維持する。
 */

import type {
  AiSelectionReadResult,
  AiSelectionSaveResult,
  AiSelectionSnapshot,
} from "@qual-lab/crdd-configuration-model";
import type {
  FederatedProjectProjection,
  RepositoryMilestone,
  RepositoryProjectContext,
  TopicMeetingListQuery,
  TopicMeetingPage,
} from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import type {
  AiSelectionResourceResponse,
  AiSelectionView,
  AiHistoryPage,
  ManagementResult,
  ManagementView,
  MilestoneReleasePlan,
  OwnerArtifactCatalog,
  ProjectPageResponse,
  RegisteredWorkspaceChanges,
  RegisteredWorkspaceDiff,
  ServerViewResponse,
  WorkAttemptReviewDetails,
  WorkHistoryEntry,
  WorkHistoryPage,
  WorkObjectivePage,
  WorkObjectiveProgress,
  WorkspaceGitStatus,
  WorkTaskPage,
} from "@qual-lab/crdd-server";
import {
  GIT_OBJECT_ID,
  isWorkWorkspaceId,
  RESOURCE_ID,
  UUID_V4,
} from "./path.ts";

const workCoordinationStates = new Set([
  "idle",
  "waiting",
  "running",
  "paused",
  "ended",
]);

const isMilestoneId = (id: unknown): id is string =>
  typeof id === "string" &&
  RESOURCE_ID.test(id) &&
  id !== "current" &&
  id !== "none";

function isWorkObjectiveSummary(
  id: unknown,
  state: unknown,
  workspaceId: unknown,
) {
  return (
    typeof id === "string" &&
    RESOURCE_ID.test(id) &&
    typeof state === "string" &&
    workCoordinationStates.has(state) &&
    (state === "idle" ? workspaceId === null : isWorkWorkspaceId(workspaceId))
  );
}

type WorkWorkspaceEntry = Readonly<{ workspaceId: string; name: string }>;

function isWorkWorkspaceEntry(entry: unknown): entry is WorkWorkspaceEntry {
  return (
    isRecord(entry) &&
    Object.keys(entry).sort().join(",") === "name,workspaceId" &&
    isWorkWorkspaceId(entry.workspaceId) &&
    typeof entry.name === "string" &&
    entry.name.length > 0 &&
    [...entry.name].length <= 128
  );
}

export function validateWorkWorkspacePage(value: unknown, cursor: string) {
  if (
    !isRecord(value) ||
    !Array.isArray(value.workspaces) ||
    value.workspaces.length > 50 ||
    Object.keys(value).sort().join(",") !== "continuation,workspaces" ||
    !value.workspaces.every(isWorkWorkspaceEntry)
  )
    throw new Error("workbench_workspace_page_invalid");
  let previous = cursor;
  for (const { workspaceId } of value.workspaces) {
    if (workspaceId <= previous)
      throw new Error("workbench_workspace_page_invalid");
    previous = workspaceId;
  }
  const continuation = value.continuation;
  if (
    continuation !== null &&
    (value.workspaces.length === 0 || continuation !== previous)
  )
    throw new Error("workbench_workspace_page_invalid");
  return { workspaces: value.workspaces, continuation };
}

function isWorkspaceChangePath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value
      .split("/")
      .every(
        (part) =>
          !!part &&
          part.trim() === part &&
          !/[. ]$/u.test(part) &&
          !/^\.(?:git|crdd)$/iu.test(part) &&
          !/[\\:\x00-\x1f\x7f*?[\]]/u.test(part),
      )
  );
}

export function validateRegisteredWorkspaceChanges(
  value: unknown,
  workspaceId: string,
): RegisteredWorkspaceChanges {
  if (
    !isRecord(value) ||
    value.kind !== "changes" ||
    value.workspaceId !== workspaceId ||
    Object.keys(value).sort().join(",") !==
      "baseCommit,committedPaths,head,kind,stagedPaths,untrackedPaths,workingPaths,workspaceId" ||
    ![value.baseCommit, value.head].every(
      (oid) => typeof oid === "string" && GIT_OBJECT_ID.test(oid),
    ) ||
    ![
      value.committedPaths,
      value.stagedPaths,
      value.untrackedPaths,
      value.workingPaths,
    ].every(
      (paths) => Array.isArray(paths) && paths.every(isWorkspaceChangePath),
    )
  )
    throw new Error("workbench_registered_workspace_changes_invalid");
  return value as RegisteredWorkspaceChanges;
}

export function validateRegisteredWorkspaceDiff(
  value: unknown,
  observed: Pick<
    RegisteredWorkspaceChanges,
    "workspaceId" | "head" | "baseCommit"
  >,
  comparison: RegisteredWorkspaceDiff["comparison"],
  path: string,
): RegisteredWorkspaceDiff {
  if (
    !isRecord(value) ||
    value.kind !== "diff" ||
    value.workspaceId !== observed.workspaceId ||
    Object.keys(value).sort().join(",") !==
      "baseCommit,binary,comparison,head,kind,patch,path,workspaceId" ||
    value.head !== observed.head ||
    value.baseCommit !==
      (comparison === "committed" ? observed.baseCommit : observed.head) ||
    value.path !== path ||
    value.comparison !== comparison ||
    typeof value.binary !== "boolean" ||
    typeof value.patch !== "string"
  )
    throw new Error("workbench_registered_workspace_diff_invalid");
  return value as RegisteredWorkspaceDiff;
}

export function validateWorkObjectivePage(
  value: unknown,
  cursor: string,
): WorkObjectivePage {
  if (
    !isRecord(value) ||
    !Array.isArray(value.objectives) ||
    value.objectives.length > 50 ||
    Object.keys(value).sort().join(",") !== "continuation,objectives"
  )
    throw new Error("workbench_objective_page_invalid");
  let previous = cursor;
  for (const objective of value.objectives) {
    if (
      !isRecord(objective) ||
      typeof objective.objectiveId !== "string" ||
      !UUID_V4.test(objective.objectiveId) ||
      !isWorkTitle(objective.title) ||
      objective.objectiveId <= previous
    )
      throw new Error("workbench_objective_page_invalid");
    const keys = Object.keys(objective).sort().join(",");
    if ("deleting" in objective) {
      if (keys !== "deleting,objectiveId,title" || objective.deleting !== true)
        throw new Error("workbench_objective_page_invalid");
    } else if (
      (keys !== "coordinationState,objectiveId,title,workspaceId" &&
        (keys !==
          "coordinationState,milestoneId,objectiveId,title,workspaceId" ||
          !isMilestoneId(objective.milestoneId))) ||
      !isWorkObjectiveSummary(
        objective.objectiveId,
        objective.coordinationState,
        objective.workspaceId,
      )
    )
      throw new Error("workbench_objective_page_invalid");
    previous = objective.objectiveId;
  }
  if (
    value.continuation !== null &&
    (value.objectives.length === 0 || value.continuation !== previous)
  )
    throw new Error("workbench_objective_page_invalid");
  return value as WorkObjectivePage;
}

/** 許可された同じリポジトリの版一覧だけを表示の照合に使う。 */
export function validateMilestoneIds(
  value: unknown,
  repositoryId: string,
): ReadonlySet<string> {
  if (
    !isRecord(value) ||
    value.repositoryId !== repositoryId ||
    !Array.isArray(value.milestones)
  )
    throw new Error("workbench_milestone_list_invalid");
  const ids = new Set<string>();
  for (const entry of value.milestones) {
    if (
      !isRecord(entry) ||
      !isMilestoneId(entry.milestoneId) ||
      ids.has(entry.milestoneId)
    )
      throw new Error("workbench_milestone_list_invalid");
    ids.add(entry.milestoneId);
  }
  return ids;
}

function isWorkTitle(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !/[\u0000-\u001f\u007f\u2028\u2029]/u.test(value)
  );
}

export function validateWorkTaskPage(
  value: unknown,
  cursor: string,
): WorkTaskPage {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !== "continuation,tasks" ||
    !Array.isArray(value.tasks) ||
    value.tasks.length > 50
  )
    throw Error("workbench_task_page_invalid");
  let previous = cursor;
  for (const task of value.tasks) {
    if (
      !isRecord(task) ||
      Object.keys(task).sort().join(",") !== "objectiveId,taskId,title" ||
      typeof task.taskId !== "string" ||
      !UUID_V4.test(task.taskId) ||
      !isWorkTitle(task.title) ||
      task.taskId <= previous ||
      !(
        task.objectiveId === null ||
        (typeof task.objectiveId === "string" && UUID_V4.test(task.objectiveId))
      )
    )
      throw Error("workbench_task_page_invalid");
    previous = task.taskId;
  }
  if (
    value.continuation !== null &&
    (!value.tasks.length || value.continuation !== previous)
  )
    throw Error("workbench_task_page_invalid");
  return value as WorkTaskPage;
}

type TaskAttemptSummary = NonNullable<
  WorkObjectiveProgress["tasks"][number]["attempt"]
>;

const reviewFindingSeverities = {
  critical: true,
  high: true,
  medium: true,
  low: true,
  info: true,
} satisfies Record<
  WorkAttemptReviewDetails["findings"][number]["severity"],
  true
>;
const reviewFindingCategories = {
  acceptance_criterion_not_met: true,
  implementation_defect: true,
  verification_defect: true,
  security_or_authority_defect: true,
} satisfies Record<
  WorkAttemptReviewDetails["findings"][number]["category"],
  true
>;

function isInterruptedWorkAttempt(value: Record<string, unknown>) {
  return (
    value.state === "dispatching" &&
    (!Object.hasOwn(value, "recoveryId") ||
      (value.executionObservation === "unconfirmed" &&
        typeof value.recoveryId === "string" &&
        /^(?:host-operation\.OP-[0-9]{6,39}|docker-task\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/u.test(
          value.recoveryId,
        ))) &&
    (value.executionObservation === "interrupted" ||
      value.executionObservation === "recovering" ||
      value.executionObservation === "unconfirmed")
  );
}

const workAttemptWaitingReasons = {
  workspace_busy: true,
  attempt_not_next: true,
  objective_paused: true,
} as const;
export type WorkAttemptWaitingReason = keyof typeof workAttemptWaitingReasons;

/** 待ち直している理由は受付済みの試行だけに付く。付いていれば形を検査する。 */
function isWaitingReasonAllowed(value: Record<string, unknown>) {
  return (
    !Object.hasOwn(value, "waitingReason") ||
    (value.state === "accepted" &&
      typeof value.waitingReason === "string" &&
      Object.hasOwn(workAttemptWaitingReasons, value.waitingReason))
  );
}

function keysWithoutWaiting(value: Record<string, unknown>) {
  return Object.keys(value)
    .filter((key) => key !== "waitingReason")
    .sort()
    .join(",");
}

function isTerminalWorkAttempt(
  value: Record<string, unknown>,
  expectedKeys: string,
) {
  const keys = Object.keys(value)
    .filter(
      (key) =>
        key !== "review" &&
        key !== "reason" &&
        key !== "executionEffects" &&
        key !== "failureReason",
    )
    .sort()
    .join(",");
  if (
    keys !== expectedKeys ||
    (Object.hasOwn(value, "failureReason") &&
      (value.outcome !== "failed" ||
        typeof value.failureReason !== "string" ||
        value.failureReason.length > 96 ||
        !/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u.test(value.failureReason))) ||
    (Object.hasOwn(value, "executionEffects") &&
      (value.outcome !== "interrupted" ||
        value.executionEffects !== "unknown")) ||
    !["completed", "failed", "cancelled", "interrupted"].some(
      (outcome) => outcome === value.outcome,
    )
  )
    return false;
  const hasReason = Object.hasOwn(value, "reason");
  // 起動後の停止理由は、起動前の failureReason とは同時に持たない（保存側と同じ排他）。
  if (
    hasReason &&
    ((value.reason !== "independent_review_not_approved" &&
      value.reason !== "executor_reported_failure") ||
      value.outcome !== "failed" ||
      Object.hasOwn(value, "failureReason"))
  )
    return false;
  // 実行役の失敗の報告は、最初の編集段ならレビューを持たない。
  if (!Object.hasOwn(value, "review"))
    return !hasReason || value.reason === "executor_reported_failure";
  const review = value.review;
  return (
    isRecord(review) &&
    Object.keys(review).length === 3 &&
    typeof review.findingCount === "number" &&
    Number.isSafeInteger(review.findingCount) &&
    review.findingCount >= 0 &&
    typeof review.roundCount === "number" &&
    Number.isSafeInteger(review.roundCount) &&
    review.roundCount >= 0 &&
    (!hasReason ||
      (review.decision === "changes_requested" && review.findingCount > 0)) &&
    (review.decision === "approved"
      ? review.findingCount === 0
      : review.decision === "changes_requested" &&
        value.outcome !== "completed")
  );
}

/** 終端の個別照会でだけ、実行役が報告した失敗の理由を受理する。 */
function isWorkAttemptExecutorFailureDetails(value: unknown) {
  return (
    isRecord(value) &&
    Object.keys(value).length === 1 &&
    typeof value.summary === "string" &&
    value.summary.trim() !== ""
  );
}

/** 終端の個別照会でだけ、検査済み最終レビューの本文を受理する。 */
function isWorkAttemptReviewDetails(value: unknown, findingCount: unknown) {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    typeof value.summary === "string" &&
    value.summary.trim() !== "" &&
    Array.isArray(value.findings) &&
    value.findings.length === findingCount &&
    value.findings.every(
      (finding) =>
        isRecord(finding) &&
        Object.keys(finding).length === 5 &&
        typeof finding.severity === "string" &&
        Object.hasOwn(reviewFindingSeverities, finding.severity) &&
        typeof finding.path === "string" &&
        finding.path !== "" &&
        typeof finding.category === "string" &&
        Object.hasOwn(reviewFindingCategories, finding.category) &&
        typeof finding.criterionNumber === "number" &&
        Number.isSafeInteger(finding.criterionNumber) &&
        finding.criterionNumber >= 1 &&
        typeof finding.message === "string" &&
        finding.message.trim() !== "",
    )
  );
}

export function validateWorkTaskAttempt(value: unknown, taskId: string) {
  if (
    !isRecord(value) ||
    value.taskId !== taskId ||
    typeof value.attemptId !== "string" ||
    !RESOURCE_ID.test(value.attemptId) ||
    !isWorkWorkspaceId(value.workspaceId) ||
    !Array.isArray(value.availableActions) ||
    new Set(value.availableActions).size !== value.availableActions.length ||
    (value.state === "terminal" && value.availableActions.length !== 0) ||
    value.availableActions.some((action) => action !== "cancel") ||
    (value.state === "terminal"
      ? !isTerminalWorkAttempt(
          value,
          Object.hasOwn(value, "reviewDetails")
            ? "attemptId,availableActions,outcome,reviewDetails,state,taskId,workspaceId"
            : Object.hasOwn(value, "executorFailureDetails")
              ? "attemptId,availableActions,executorFailureDetails,outcome,state,taskId,workspaceId"
              : "attemptId,availableActions,outcome,state,taskId,workspaceId",
        ) ||
        (Object.hasOwn(value, "reviewDetails") &&
          (!isRecord(value.review) ||
            value.reason === "executor_reported_failure" ||
            !isWorkAttemptReviewDetails(
              value.reviewDetails,
              value.review.findingCount,
            ))) ||
        (Object.hasOwn(value, "executorFailureDetails") &&
          (value.reason !== "executor_reported_failure" ||
            !isWorkAttemptExecutorFailureDetails(value.executorFailureDetails)))
      : Object.hasOwn(value, "executionObservation")
        ? !isInterruptedWorkAttempt(value) ||
          value.availableActions.length !== 0 ||
          Object.keys(value)
            .filter((key) => key !== "recoveryId")
            .sort()
            .join(",") !==
            "attemptId,availableActions,executionObservation,state,taskId,workspaceId"
        : keysWithoutWaiting(value) !==
            "attemptId,availableActions,state,taskId,workspaceId" ||
          !isWaitingReasonAllowed(value) ||
          !["accepted", "dispatching", "paused"].some(
            (state) => state === value.state,
          ))
  )
    throw Error("workbench_task_attempt_invalid");
  return value as TaskAttemptSummary & {
    taskId: string;
    workspaceId: string;
    availableActions: readonly "cancel"[];
    reviewDetails?: WorkAttemptReviewDetails;
    executorFailureDetails?: Readonly<{ summary: string }>;
  };
}

type WorkDefinitionAction = "rename" | "update" | "delete";

export type WorkDefinitionDetail = Readonly<{
  id: string;
  title: string;
}> &
  (
    | Readonly<{
        kind: "task";
        availableActions: readonly (WorkDefinitionAction | "start")[];
        definition: Readonly<{
          instruction: string;
          acceptanceCriteria: readonly string[];
          allowedPaths: readonly string[];
          readPaths: readonly string[];
        }>;
      }>
    | Readonly<{
        kind: "objective";
        availableActions: readonly (
          | WorkDefinitionAction
          | "pause"
          | "end"
          | "resume"
        )[];
        definition: Readonly<{
          purpose: string;
          acceptanceCriteria: readonly string[];
          milestoneId?: string;
        }>;
      }>
  );

function isDefinitionAction(action: unknown): action is WorkDefinitionAction {
  return action === "rename" || action === "update" || action === "delete";
}

function isObjectiveAction(action: unknown) {
  return (
    isDefinitionAction(action) ||
    action === "pause" ||
    action === "end" ||
    action === "resume"
  );
}

function isDefinitionTextList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

export function validateWorkDefinitionDetail(
  value: unknown,
  kind: WorkDefinitionDetail["kind"],
  id: string,
): WorkDefinitionDetail {
  if (
    isRecord(value) &&
    value.id === id &&
    value.kind === kind &&
    typeof value.title === "string" &&
    Array.isArray(value.availableActions) &&
    new Set(value.availableActions).size === value.availableActions.length &&
    isRecord(value.definition) &&
    isDefinitionTextList(value.definition.acceptanceCriteria)
  ) {
    const { definition, title, availableActions } = value;
    if (
      kind === "task" &&
      availableActions.every(
        (action) => action === "start" || isDefinitionAction(action),
      ) &&
      typeof definition.instruction === "string" &&
      isDefinitionTextList(definition.allowedPaths) &&
      isDefinitionTextList(definition.readPaths)
    )
      return {
        kind,
        id,
        title,
        availableActions,
        definition: {
          instruction: definition.instruction,
          acceptanceCriteria: definition.acceptanceCriteria as string[],
          allowedPaths: definition.allowedPaths,
          readPaths: definition.readPaths,
        },
      };
    if (
      kind === "objective" &&
      availableActions.every(isObjectiveAction) &&
      typeof definition.purpose === "string" &&
      (definition.milestoneId === undefined ||
        typeof definition.milestoneId === "string")
    )
      return {
        kind,
        id,
        title,
        availableActions,
        definition: {
          purpose: definition.purpose,
          acceptanceCriteria: definition.acceptanceCriteria as string[],
          ...(definition.milestoneId !== undefined && {
            milestoneId: definition.milestoneId,
          }),
        },
      };
  }
  throw new Error("workbench_work_definition_invalid");
}

export function validateWorkObjectiveProgress(
  value: unknown,
  objectiveId: string,
): WorkObjectiveProgress {
  if (
    !isRecord(value) ||
    value.objectiveId !== objectiveId ||
    !UUID_V4.test(objectiveId) ||
    !Array.isArray(value.tasks) ||
    !Array.isArray(value.availableActions) ||
    new Set(value.availableActions).size !== value.availableActions.length ||
    !value.availableActions.every(isObjectiveAction) ||
    Object.keys(value).sort().join(",") !==
      (Object.hasOwn(value, "pauseReason")
        ? "availableActions,coordinationState,objectiveId,pauseReason,tasks,workspaceId"
        : "availableActions,coordinationState,objectiveId,tasks,workspaceId") ||
    // 一時停止の理由は、取り出し役が開始者の失効で止めた一時停止だけに付く。
    (Object.hasOwn(value, "pauseReason") &&
      (value.coordinationState !== "paused" ||
        value.pauseReason !== "start_authorization_lapsed")) ||
    !isWorkObjectiveSummary(
      value.objectiveId,
      value.coordinationState,
      value.workspaceId,
    )
  )
    throw new Error("workbench_objective_progress_invalid");
  const taskIds = new Set<string>();
  for (const task of value.tasks) {
    if (
      !isRecord(task) ||
      Object.keys(task).sort().join(",") !== "attempt,taskId,title" ||
      typeof task.taskId !== "string" ||
      !UUID_V4.test(task.taskId) ||
      !isWorkTitle(task.title) ||
      taskIds.has(task.taskId)
    )
      throw new Error("workbench_objective_progress_invalid");
    taskIds.add(task.taskId);
    const attempt = task.attempt;
    if (attempt === null) continue;
    if (
      !isRecord(attempt) ||
      typeof attempt.attemptId !== "string" ||
      !RESOURCE_ID.test(attempt.attemptId) ||
      (attempt.state === "terminal"
        ? !isTerminalWorkAttempt(attempt, "attemptId,outcome,state")
        : Object.hasOwn(attempt, "executionObservation")
          ? !isInterruptedWorkAttempt(attempt) ||
            Object.keys(attempt)
              .filter((key) => key !== "recoveryId")
              .sort()
              .join(",") !== "attemptId,executionObservation,state"
          : (Object.hasOwn(attempt, "availableActions")
              ? Object.keys(attempt).sort().join(",") !==
                  "attemptId,availableActions,state" ||
                (attempt.state !== "dispatching" &&
                  attempt.state !== "paused") ||
                !Array.isArray(attempt.availableActions) ||
                attempt.availableActions.length !== 1 ||
                attempt.availableActions[0] !== "cancel"
              : keysWithoutWaiting(attempt) !== "attemptId,state" ||
                !isWaitingReasonAllowed(attempt)) ||
            !["accepted", "dispatching", "paused"].some(
              (state) => state === attempt.state,
            ))
    )
      throw new Error("workbench_objective_progress_invalid");
  }
  return value as WorkObjectiveProgress;
}

/** HTTPエラーの詳細と、成功時の操作結果を同じ検査へ渡す。 */
export async function readOperationResponse(
  response: Response,
  fixedRejection?: (error: string) => unknown,
): Promise<unknown> {
  const payload: unknown = await response.json();
  if (response.ok) return payload;
  if (
    isRecord(payload) &&
    Object.keys(payload).sort().join(",") === "details,error" &&
    typeof payload.error === "string" &&
    /^[a-z][a-z0-9_]*$/u.test(payload.error)
  )
    return payload.details;
  if (
    fixedRejection &&
    isRecord(payload) &&
    Object.keys(payload).join(",") === "error" &&
    typeof payload.error === "string"
  )
    return fixedRejection(payload.error);
  throw new Error("workbench_operation_result_unavailable");
}

/** 他の403や汎用エラーを本人の未連携へ読み替えない。 */
export async function isGitHostLinkRequired(
  response: Response,
): Promise<boolean> {
  if (response.status !== 403) return false;
  try {
    const body: unknown = await response.clone().json();
    return isGitHostLinkRequiredBody(response.status, body);
  } catch {
    return false;
  }
}

/** 既にJSONを読んだ操作でも、処置前に確定した未連携だけを区別する。 */
export function isGitHostLinkRequiredBody(
  status: number,
  body: unknown,
): boolean {
  return (
    status === 403 &&
    isRecord(body) &&
    Object.keys(body).join(",") === "error" &&
    body.error === "git_host_link_required"
  );
}

export type {
  AiSelectionView,
  ManagementResult,
  ManagementView,
  OwnerArtifactCatalog,
} from "@qual-lab/crdd-server";

type MainViewContext = Readonly<{
  contract: "crdd/workbench/view";
  view: "main";
  actionToken: string;
  projectData: Readonly<{ context: RepositoryProjectContext }>;
  portfolioAvailable: boolean;
  connection: Readonly<{ state: "repository" | "portfolio_available" }>;
  selectedRepositoryId: string | null;
  recordActionsConfigured: boolean;
  repositoryActions: readonly (
    | "prepare"
    | "unprepare"
    | "create_commit"
    | "push_commit"
  )[];
  workspaceAccess?: "read" | "write" | "unavailable";
}>;
type RecordCollectionState = Readonly<{
  state: "available" | "not_configured" | "unknown";
  items: TopicMeetingPage["records"];
  reason: "record_invalid" | "observation_failed" | null;
}>;

/** 現在のマイルストーンと、同じID向けの補足リリース計画。 @trace ARCH-000012 */
export type CurrentMilestoneObservation =
  | Readonly<{
      state: "available";
      milestone: RepositoryMilestone;
      releasePlan: MilestoneReleasePlan | null;
    }>
  | Readonly<{ state: "not_configured" | "unknown" }>;

/** ブラウザー内でセッションと専用資源から組み立てる主画面。 */
export type MainViewResponse = Omit<MainViewContext, "projectData"> & {
  projectData: MainViewContext["projectData"] & {
    topics: RecordCollectionState;
    meetings: RecordCollectionState;
    ownerArtifacts: OwnerArtifactCatalog;
    currentMilestone: CurrentMilestoneObservation;
    repository:
      | RepositoryWorktreeView
      | Readonly<{
          state: "unknown";
          reason: "observation_failed";
          changeSet: null;
          publicationTarget: null;
        }>;
  };
  topicPage: TopicMeetingPage;
  meetingPage: TopicMeetingPage;
  topicQuery: TopicMeetingListQuery;
  meetingQuery: TopicMeetingListQuery;
  aiSelection: AiSelectionView | null;
  aiSelectionManagement: {
    allowed: boolean;
    snapshot: NonNullable<AiSelectionView["selection"]["snapshot"]> | null;
    result: AiSelectionSaveResult | null;
  };
};
export type ViewResponse = ServerViewResponse | MainViewResponse;

// 各画面の型は公開された応答から取り出し、別の通信仕様を定義しない。
export type AccessViewResponse = Extract<ViewResponse, { view: "access" }>;
export type GitHostConnectionView = Readonly<{
  id: string;
  host: string;
  displayName: string;
  connected: boolean;
}>;

export function validateGitHostConnections(
  value: unknown,
): readonly GitHostConnectionView[] {
  if (
    !isRecord(value) ||
    Object.keys(value).join(",") !== "hosts" ||
    !Array.isArray(value.hosts) ||
    value.hosts.length > 16
  )
    throw new Error("git_hosts_response_invalid");
  const ids = new Set<string>();
  const hosts = new Set<string>();
  return value.hosts.map((item: unknown) => {
    if (
      !isRecord(item) ||
      Object.keys(item).sort().join(",") !== "connected,displayName,host,id" ||
      typeof item.id !== "string" ||
      !/^[a-z0-9][a-z0-9.-]{0,285}$/u.test(item.id) ||
      ids.has(item.id) ||
      typeof item.host !== "string" ||
      item.host.length > 253 ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(
        item.host,
      ) ||
      hosts.has(item.host) ||
      typeof item.displayName !== "string" ||
      !item.displayName ||
      item.displayName.length > 128 ||
      typeof item.connected !== "boolean"
    )
      throw new Error("git_hosts_response_invalid");
    ids.add(item.id);
    hosts.add(item.host);
    return {
      id: item.id,
      host: item.host,
      displayName: item.displayName,
      connected: item.connected,
    };
  });
}
export type ArtifactViewResponse = Extract<ViewResponse, { view: "artifact" }>;
export type ProjectDetailResponse = Extract<
  ViewResponse,
  { view: "project-detail" }
>;
export type RecordDetailResponse = Extract<
  ViewResponse,
  { view: "record-detail" }
>;
export type RecordDocumentView = RecordDetailResponse["record"];
/** 一件の記録操作を画面に通知する値。Serverの表示応答には含めない。 */
export type RecordActionView = Readonly<{
  status: "completed" | "blocked";
  reason: string;
  relationPaths: readonly string[];
  recordKind: "topic" | "meeting" | null;
}>;
/** 画面が保持する、観測できた作業ツリーの状態。観測できなかった場合と区別する。 */
type RepositoryWorktreeView = Readonly<{
  state: "available";
  reason: null;
  changeSet: WorkspaceGitStatus["changeSet"];
  publicationTarget: WorkspaceGitStatus["publicationTarget"];
}>;

/** 作業ツリー状態を、選択したリポジトリと作業領域の応答だけに結び付ける。 @trace ARCH-000012 */
export function validateWorkspaceGitStatus(
  value: unknown,
  repositoryId: string,
  workspaceId: string,
): RepositoryWorktreeView {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !==
      "changeSet,publicationTarget,repositoryId,workspaceId" ||
    value.repositoryId !== repositoryId ||
    value.workspaceId !== workspaceId
  )
    throw new Error("workbench_repository_observation_unavailable");
  const view = {
    state: "available",
    reason: null,
    changeSet: value.changeSet,
    publicationTarget: value.publicationTarget,
  };
  if (!isRepositoryWorktreeObservation(view))
    throw new Error("workbench_repository_observation_unavailable");
  return view as RepositoryWorktreeView;
}

function isOwnerArtifactCatalog(value: unknown): value is OwnerArtifactCatalog {
  if (!isRecord(value) || !Array.isArray(value.artifacts)) return false;
  if (value.state === "unknown")
    return (
      value.reason === "owner_artifact_observation_failed" &&
      value.artifacts.length === 0
    );
  return (
    value.state === "available" &&
    value.reason === null &&
    value.artifacts.every(
      (artifact) =>
        isRecord(artifact) &&
        typeof artifact.relativePath === "string" &&
        typeof artifact.title === "string" &&
        ["release_projection", "project_plan", "quality", "relation"].includes(
          String(artifact.category),
        ) &&
        ["fixed", "project_context"].includes(String(artifact.origin)) &&
        isNullableString(artifact.sourceSection),
    )
  );
}

/** 一覧の出所と内容を確認し、別リポジトリの成果物を採用しない。 @trace ARCH-000016 */
export function validateOwnerArtifactCatalog(
  value: unknown,
  repositoryId: string,
): OwnerArtifactCatalog {
  if (
    !isRecord(value) ||
    value.repositoryId !== repositoryId ||
    !isOwnerArtifactCatalog(value.catalog)
  )
    throw new Error("workbench_artifact_catalog_unavailable");
  return value.catalog;
}

/** 選択したリポジトリの現行マイルストーンを検査する。 @trace ARCH-000012 */
export function validateCurrentMilestone(
  value: unknown,
  repositoryId: string,
): CurrentMilestoneObservation {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !==
      "milestone,releasePlan,repositoryId" ||
    value.repositoryId !== repositoryId ||
    !isRepositoryMilestone(value.milestone) ||
    (value.releasePlan !== null && !isReleasePlan(value.releasePlan))
  )
    throw new Error("workbench_current_milestone_unavailable");
  return {
    state: "available",
    milestone: value.milestone,
    releasePlan: value.releasePlan,
  };
}

function isRepositoryMilestone(value: unknown): value is RepositoryMilestone {
  return (
    isRecord(value) &&
    isMilestoneId(value.milestoneId) &&
    typeof value.outcome === "string" &&
    typeof value.foundations === "string" &&
    typeof value.outOfScope === "string"
  );
}

function isReleasePlan(value: unknown): value is MilestoneReleasePlan {
  return (
    isRecord(value) &&
    !Object.hasOwn(value, "targetVersion") &&
    typeof value.publishedBaseline === "string" &&
    isNullableString(value.targetReleaseDate) &&
    typeof value.workState === "string" &&
    typeof value.releaseDecision === "string" &&
    typeof value.scheduleRisk === "string" &&
    Array.isArray(value.scope) &&
    value.scope.every(
      (item) =>
        isRecord(item) &&
        typeof item.stage === "string" &&
        typeof item.scope === "string" &&
        typeof item.state === "string" &&
        typeof item.owner === "string",
    ) &&
    Array.isArray(value.dependencies) &&
    value.dependencies.every(
      (item) =>
        isRecord(item) &&
        typeof item.item === "string" &&
        typeof item.state === "string" &&
        typeof item.next === "string",
    )
  );
}

function isCurrentMilestoneObservation(
  value: unknown,
): value is CurrentMilestoneObservation {
  return (
    isRecord(value) &&
    (value.state === "available"
      ? isRepositoryMilestone(value.milestone) &&
        (value.releasePlan === null || isReleasePlan(value.releasePlan))
      : value.state === "not_configured" || value.state === "unknown")
  );
}

function isRepositoryWorktreeObservation(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { changeSet, publicationTarget, reason } = value;
  if (value.state === "unknown")
    return (
      reason === "observation_failed" &&
      changeSet === null &&
      publicationTarget === null
    );
  return (
    value.state === "available" &&
    reason === null &&
    isRecord(changeSet) &&
    Object.keys(changeSet).length === 4 &&
    [
      "revisionChanges",
      "preparedChanges",
      "workingChanges",
      "unregisteredPaths",
    ].every((key) => Object.hasOwn(changeSet, key)) &&
    isStringArray(changeSet.revisionChanges) &&
    isStringArray(changeSet.preparedChanges) &&
    isStringArray(changeSet.workingChanges) &&
    isStringArray(changeSet.unregisteredPaths) &&
    isRecord(publicationTarget) &&
    ["available", "not_configured", "unknown"].includes(
      String(publicationTarget.status),
    ) &&
    typeof publicationTarget.reason === "string" &&
    isNullableString(publicationTarget.destination) &&
    (publicationTarget.destinationIdentity === null ||
      (typeof publicationTarget.destinationIdentity === "string" &&
        /^[0-9a-f]{64}$/u.test(publicationTarget.destinationIdentity))) &&
    isNullableString(publicationTarget.branch) &&
    isNullableString(publicationTarget.localBranch) &&
    isNullableString(publicationTarget.revisionIdentity)
  );
}

/**
 * JSON境界の未知値がWorkbench Client Modelの必須外形を満たすか検査する。
 *
 * @responsibility 不正なDiscriminantや必須構造欠落をReact描画前に拒否する。
 * @trace ARCH-000012
 * @input value: JSON.parse後の未知値。
 * @returns 必須外形を満たす場合だけWorkbench Client Modelを返す。
 * @precondition JSON構文解析が成功している。
 * @postcondition contract、viewおよびView別の必須構造を検査済みである。
 * @effect N/A: 入力を変更しない純粋検査である。
 * @failure 契約不一致ではworkbench_client_model_invalidを送出する。
 * @invariant Browser側で業務状態やAuthorityを推測しない。
 * @boundary 未知JSONとBrowser Presentation Modelの境界。
 * @security Prototypeや任意Functionを信頼せず、必要なOwn Propertyだけを確認する。
 * @concurrency N/A: 同期純粋処理である。
 */
export function validateViewResponse(value: unknown): ViewResponse {
  if (!isRecord(value) || value.contract !== "crdd/workbench/view")
    throw new Error("workbench_client_model_invalid");
  if (value.view === "access") {
    const loginProviders = value.loginProviders;
    if (
      Object.keys(value).sort().join(",") !==
        (loginProviders !== undefined
          ? "actionToken,authenticated,contract,loginProviders,view"
          : "actionToken,authenticated,contract,view") ||
      typeof value.actionToken !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/u.test(value.actionToken) ||
      typeof value.authenticated !== "boolean" ||
      (loginProviders !== undefined &&
        (!Array.isArray(loginProviders) ||
          loginProviders.length === 0 ||
          !loginProviders.every(
            (provider) =>
              isRecord(provider) &&
              Object.keys(provider).sort().join(",") === "displayName,id" &&
              typeof provider.id === "string" &&
              /^[a-z0-9-]{1,32}$/u.test(provider.id) &&
              typeof provider.displayName === "string" &&
              provider.displayName.length > 0 &&
              provider.displayName.length <= 128,
          ) ||
          new Set(loginProviders.map(({ id }) => id)).size !==
            loginProviders.length))
    )
      throw new Error("workbench_client_model_invalid");
    return value as AccessViewResponse;
  }
  if (value.view === "main") {
    if (typeof value.actionToken !== "string" || !isMainViewResponse(value))
      throw new Error("workbench_client_model_invalid");
    return value as MainViewResponse;
  }
  if (value.view === "project-detail") {
    if (!isFederatedProject(value.project))
      throw new Error("workbench_client_model_invalid");
    return value as ProjectDetailResponse;
  }
  if (value.view === "record-detail") {
    if (
      !isNullableString(value.repositoryId) ||
      typeof value.operationRepositoryId !== "string" ||
      !RESOURCE_ID.test(value.operationRepositoryId) ||
      (value.repositoryId !== null &&
        value.repositoryId !== value.operationRepositoryId) ||
      typeof value.recordActionsConfigured !== "boolean" ||
      !isRecordDocumentView(value.record)
    )
      throw new Error("workbench_client_model_invalid");
    return value as RecordDetailResponse;
  }
  if (value.view === "artifact") return validateArtifactResponse(value);
  throw new Error("workbench_client_model_invalid");
}

/** Project一覧の要約と、明示したRepository範囲の一致を検査する。 */
export function validateProjectPage(
  value: unknown,
  repositoryId: string | null,
): ProjectPageResponse {
  // 順序はServerの正本。Browserの言語設定で並べ替えたり拒否したりしない。
  const unique = (ids: readonly unknown[]) => new Set(ids).size === ids.length;
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !==
      "cursorInvalid,nextCursor,projects" ||
    !isNullableString(value.nextCursor) ||
    typeof value.cursorInvalid !== "boolean" ||
    !Array.isArray(value.projects) ||
    value.projects.length > 20 ||
    !value.projects.every((project: unknown) => {
      if (
        !isRecord(project) ||
        Object.keys(project).sort().join(",") !== "projectId,sources,state" ||
        typeof project.projectId !== "string" ||
        !RESOURCE_ID.test(project.projectId) ||
        typeof project.state !== "string" ||
        !["complete", "partial", "conflicting"].includes(project.state) ||
        !Array.isArray(project.sources) ||
        project.sources.length === 0
      )
        return false;
      const validSources = project.sources.every(
        (source: unknown) =>
          isRecord(source) &&
          Object.keys(source).sort().join(",") === "repositoryId,state" &&
          typeof source.repositoryId === "string" &&
          RESOURCE_ID.test(source.repositoryId) &&
          (repositoryId === null || source.repositoryId === repositoryId) &&
          typeof source.state === "string" &&
          ["complete", "missing", "unavailable", "conflicting"].includes(
            source.state,
          ),
      );
      if (
        !validSources ||
        !unique(project.sources.map(({ repositoryId }) => repositoryId))
      )
        return false;
      const states = project.sources.map(({ state }) => state);
      return (
        project.state ===
        (states.includes("conflicting")
          ? "conflicting"
          : states.every((state) => state === "complete")
            ? "complete"
            : "partial")
      );
    }) ||
    !unique(value.projects.map((project) => project.projectId)) ||
    (value.cursorInvalid &&
      (value.nextCursor !== null || value.projects.length !== 0))
  )
    throw new Error("workbench_project_page_invalid");
  return value as ProjectPageResponse;
}

/** 記録リソースを要求対象と照合し、Workbench表示へ投影する。 @trace ARCH-000012 */
export function validateRecordResource(
  value: unknown,
  repositoryId: string,
  kind: "topic" | "meeting",
  id: string,
): ViewResponse {
  if (
    !isRecord(value) ||
    value.status !== "completed" ||
    value.repositoryId !== repositoryId ||
    typeof value.writable !== "boolean" ||
    (value.relationScope !== undefined && value.relationScope !== "repository")
  )
    throw new Error("workbench_client_model_unavailable");
  return validateViewResponse({
    contract: "crdd/workbench/view",
    view: "record-detail",
    repositoryId: value.relationScope === "repository" ? repositoryId : null,
    operationRepositoryId: repositoryId,
    recordActionsConfigured: value.writable,
    record: {
      kind,
      id,
      document: { record: value.record, markdown: value.markdown },
      relations: value.relations,
    },
  });
}

/** セッション応答の確認済み状態だけを起動先または共有の接続画面へ投影する。 @trace ARCH-000012 */
export function validateWorkbenchSession(
  response: unknown,
  status: 200 | 401,
):
  | {
      mode: "single";
      repositoryId: string;
      actionToken: string;
      recordActionsConfigured: boolean;
      repositoryActions: MainViewContext["repositoryActions"];
    }
  | { mode: "shared"; access: AccessViewResponse } {
  if (!isRecord(response)) throw new Error("workbench_session_invalid");
  if (status === 401 && response.error !== "login_required")
    throw new Error("workbench_session_invalid");
  const value = status === 401 ? response.details : response;
  if (!isRecord(value)) throw new Error("workbench_session_invalid");
  if (
    status === 200 &&
    value.mode === "single" &&
    Object.keys(value).sort().join(",") ===
      "actionToken,mode,recordActionsConfigured,repositoryActions,repositoryId" &&
    typeof value.repositoryId === "string" &&
    RESOURCE_ID.test(value.repositoryId) &&
    typeof value.actionToken === "string" &&
    /^[A-Za-z0-9_-]{43}$/u.test(value.actionToken) &&
    typeof value.recordActionsConfigured === "boolean" &&
    Array.isArray(value.repositoryActions) &&
    value.repositoryActions.every((operation) =>
      ["prepare", "unprepare", "create_commit", "push_commit"].includes(
        operation,
      ),
    ) &&
    new Set(value.repositoryActions).size === value.repositoryActions.length
  )
    return {
      mode: "single",
      repositoryId: value.repositoryId,
      actionToken: value.actionToken,
      recordActionsConfigured: value.recordActionsConfigured,
      repositoryActions: value.repositoryActions,
    };
  if (
    value.mode !== "shared" ||
    Object.keys(value).sort().join(",") !== "actionToken,loginProviders,mode"
  )
    throw new Error("workbench_session_invalid");
  const access = validateViewResponse({
    contract: "crdd/workbench/view",
    view: "access",
    actionToken: value.actionToken,
    loginProviders: value.loginProviders,
    authenticated: status === 200,
  });
  if (access.view !== "access") throw new Error("workbench_session_invalid");
  return { mode: "shared", access };
}

/** 成果物リソースの出所と選択を照合し、画面の戻り先を構成する。 @trace ARCH-000016 */
export function validateArtifactResource(
  value: unknown,
  repositoryId: string,
  kind: "change" | "owner",
  identity: string,
): ArtifactViewResponse {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !==
      "identity,kind,markdown,repositoryId,scope" ||
    value.repositoryId !== repositoryId ||
    value.kind !== kind ||
    value.identity !== identity ||
    (value.scope !== "single" && value.scope !== "shared")
  )
    throw new Error("workbench_client_model_unavailable");
  return validateArtifactResponse({
    contract: "crdd/workbench/view",
    view: "artifact",
    repositoryId,
    selectedRepositoryId: value.scope === "shared" ? repositoryId : null,
    artifact: { kind, identity, markdown: value.markdown },
  });
}

/**
 * 原文表示Modelの出所・種別・容量を閉検査する。
 * @responsibility 任意Objectや欠測を成果物本文として描画しない。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @input 未知JSON。
 * @returns 検査済みartifact Model。
 * @precondition HTTP成功をCallerが確認済み。
 * @postcondition 共有選択と出所が一致し、原文を変更しない。
 * @effect N/A: メモリ内検査。
 * @failure 不正外形・種別・Identityは固定例外。
 * @invariant 表示検査をRoot認可やFile安全性の証明へ使わない。
 * @boundary Reader JSONとReact表示。
 * @security Root・Token等の余剰fieldを拒否する。
 * @concurrency N/A: 一Snapshotの同期検査。
 */
function validateArtifactResponse(value: unknown): ArtifactViewResponse {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !==
      "artifact,contract,repositoryId,selectedRepositoryId,view" ||
    value.contract !== "crdd/workbench/view" ||
    value.view !== "artifact" ||
    typeof value.repositoryId !== "string" ||
    !RESOURCE_ID.test(value.repositoryId) ||
    !isNullableString(value.selectedRepositoryId) ||
    (value.selectedRepositoryId !== null &&
      value.selectedRepositoryId !== value.repositoryId) ||
    !isRecord(value.artifact) ||
    Object.keys(value.artifact).sort().join(",") !== "identity,kind,markdown" ||
    typeof value.artifact.identity !== "string" ||
    typeof value.artifact.markdown !== "string"
  )
    throw new Error("workbench_client_model_invalid");
  const artifact = value.artifact;
  if (artifact.kind === "change") {
    if (!recordIdPatterns.change.test(String(artifact.identity)))
      throw new Error("workbench_client_model_invalid");
  } else if (artifact.kind === "owner") {
    const identity = String(artifact.identity);
    if (
      identity.length === 0 ||
      !identity.endsWith(".md") ||
      identity.startsWith("/") ||
      identity.includes("\\") ||
      identity.includes("\0") ||
      /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(identity) ||
      identity.split("/").some((part) => part === ".." || part === "")
    )
      throw new Error("workbench_client_model_invalid");
  } else throw new Error("workbench_client_model_invalid");
  return value as ArtifactViewResponse;
}

/**
 * 未知値が文字列またはnullかを判定する。
 * @responsibility JSON境界の任意文字列をnull許容Fieldと区別する。
 * @trace ARCH-000012
 * @input valueに未知値を受け取る。
 * @returns 文字列またはnullならtrueを返す。
 * @precondition N/A: 任意の未知値を受け取る。
 * @postcondition trueの場合だけ文字列またはnullとして参照できる。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant undefinedをnullとして受理しない。
 * @boundary JSON値とClient Modelの境界。
 * @security 値を評価または実行しない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

/** AI履歴の一段が持つ項目。Serverの公開契約と同じ閉じた集合。 */
const aiHistoryStageKeys = [
  "attemptId",
  "cacheReadTokens",
  "cacheWriteTokens",
  "cost",
  "elapsedMs",
  "endedAt",
  "failureCategory",
  "inputTokens",
  "model",
  "objectiveId",
  "outputTokens",
  "provider",
  "providerDurationMs",
  "reasoningEffort",
  "role",
  "round",
  "stageId",
  "startedAt",
  "status",
  "taskId",
].join(",");
const aiHistoryStageStatuses: readonly unknown[] = [
  "open",
  "completed",
  "failed",
  "blocked",
  "cancelled",
  "unknown",
];
/** 一頁の上限。Serverの一覧の上限（limitの最大値）と同じ。 */
const historyPageLimit = 50;

/** 表示する操作の名前。公開値が増えたときは表示契約も追従させる。 */
export const workHistoryOperationLabels = {
  "task.create": "Taskの作成",
  "task.rename": "Taskの改名",
  "task.update": "Taskの定義変更",
  "task.delete": "Taskの削除",
  "objective.create": "Objectiveの作成",
  "objective.rename": "Objectiveの改名",
  "objective.update": "Objectiveの定義変更",
  "objective.delete": "Objectiveの削除",
  "objective.start": "調停の開始",
  "objective.pause": "調停の一時停止",
  "objective.resume": "調停の継続",
  "objective.end": "調停の終了",
  "attempt.start": "試行の開始",
  "attempt.cancel": "試行の取消",
  "attempt.end": "試行の終了",
  "decision.request": "判断の依頼",
  "decision.answer": "判断への回答",
  "decision.apply": "判断の適用",
  "decision.close": "判断の終了",
  "workspace.create": "作業領域の作成",
  "workspace.rename": "作業領域の改名",
  "workspace.merge": "作業領域の取り込み",
  "workspace.delete": "作業領域の削除",
  "git.stage": "ステージ",
  "git.unstage": "ステージ解除",
  "git.commit": "コミット",
  "git.fetch": "フェッチ",
  "git.pull": "プル",
  "git.push": "プッシュ",
  "submodule.add": "サブモジュールの追加",
  "submodule.update": "サブモジュールの版変更",
  "submodule.remove": "サブモジュールの削除",
  "submodule.fetch": "サブモジュールの取得",
} as const satisfies Record<WorkHistoryEntry["operation"], string>;

/** 操作の結果はAIの各段の実行状態とは別に表示する。 */
export const workHistoryOutcomeLabels = {
  completed: "完了",
  rejected: "拒否",
  conflicted: "競合",
  unconfirmed: "結果不明",
  failed: "失敗",
  cancelled: "取消",
} as const satisfies Record<WorkHistoryEntry["outcome"], string>;

/** 操作の履歴は選択したリポジトリ、公開された分類値、対象IDだけを受理する。 */
export function validateWorkHistoryPage(
  value: unknown,
  repositoryId: string,
): WorkHistoryPage {
  const isUuid = (id: unknown) => typeof id === "string" && UUID_V4.test(id);
  const isTarget = (target: unknown) =>
    isRecord(target) &&
    target.repositoryId === repositoryId &&
    Object.entries(target).every(([key, id]) => {
      switch (key) {
        case "repositoryId":
          return id === repositoryId;
        case "objectiveId":
        case "taskId":
        case "attemptId":
        case "decisionId":
          return isUuid(id);
        case "workspaceId":
        case "sourceWorkspaceId":
          return isWorkWorkspaceId(id);
        default:
          return false;
      }
    });
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !== "continuation,entries" ||
    (value.continuation !== null &&
      (typeof value.continuation !== "string" ||
        !/^\d{4}-\d{2}-\d{2}\.(0|[1-9]\d{0,14})$/u.test(value.continuation))) ||
    !Array.isArray(value.entries) ||
    value.entries.length > historyPageLimit ||
    (value.entries.length === 0 && value.continuation !== null) ||
    !value.entries.every(
      (entry: unknown) =>
        isRecord(entry) &&
        Object.keys(entry).sort().join(",") ===
          "entryId,occurredAt,operation,outcome,principalId,target" &&
        isUuid(entry.entryId) &&
        typeof entry.occurredAt === "string" &&
        Number.isFinite(Date.parse(entry.occurredAt)) &&
        new Date(entry.occurredAt).toISOString() === entry.occurredAt &&
        typeof entry.principalId === "string" &&
        entry.principalId.length > 0 &&
        typeof entry.operation === "string" &&
        Object.hasOwn(workHistoryOperationLabels, entry.operation) &&
        typeof entry.outcome === "string" &&
        Object.hasOwn(workHistoryOutcomeLabels, entry.outcome) &&
        isTarget(entry.target),
    )
  )
    throw new Error("workbench_work_history_response_invalid");
  return value as WorkHistoryPage;
}

/**
 * AI履歴の一覧を、選択したリポジトリに照合する。分類値・ID・数値だけを受理する。
 * 頁・段・費用の項目は閉じた集合で検査し、余剰の項目や欠測を拒否する。
 */
export function validateAiHistoryPage(
  value: unknown,
  repositoryId: string,
): AiHistoryPage {
  const invalid = () => new Error("workbench_activity_response_invalid");
  const count = (field: unknown) =>
    field === null || (Number.isSafeInteger(field) && (field as number) >= 0);
  const validCost = (cost: unknown) =>
    cost === null ||
    (isRecord(cost) &&
      Object.keys(cost).sort().join(",") === "amount,kind,source,unit" &&
      typeof cost.amount === "number" &&
      Number.isFinite(cost.amount) &&
      cost.amount >= 0 &&
      typeof cost.unit === "string" &&
      cost.unit.length > 0 &&
      (cost.kind === "currency" || cost.kind === "credit") &&
      (cost.source === "reported" || cost.source === "estimated"));
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !== "nextCursor,repositoryId,stages" ||
    value.repositoryId !== repositoryId ||
    !isNullableString(value.nextCursor) ||
    !Array.isArray(value.stages) ||
    value.stages.length > historyPageLimit ||
    !value.stages.every(
      (stage: unknown) =>
        isRecord(stage) &&
        Object.keys(stage).sort().join(",") === aiHistoryStageKeys &&
        typeof stage.stageId === "string" &&
        typeof stage.attemptId === "string" &&
        typeof stage.taskId === "string" &&
        isNullableString(stage.objectiveId) &&
        (stage.role === "executor" || stage.role === "reviewer") &&
        Number.isSafeInteger(stage.round) &&
        (stage.round as number) >= 0 &&
        isNullableString(stage.provider) &&
        isNullableString(stage.model) &&
        isNullableString(stage.reasoningEffort) &&
        typeof stage.startedAt === "string" &&
        isNullableString(stage.endedAt) &&
        count(stage.elapsedMs) &&
        aiHistoryStageStatuses.includes(stage.status) &&
        isNullableString(stage.failureCategory) &&
        count(stage.inputTokens) &&
        count(stage.outputTokens) &&
        count(stage.cacheReadTokens) &&
        count(stage.cacheWriteTokens) &&
        count(stage.providerDurationMs) &&
        validCost(stage.cost),
    )
  )
    throw invalid();
  return value as AiHistoryPage;
}

/**
 * 未知値が文字列配列かを判定する。
 * @responsibility Reactが反復する配列にObjectやnullを混入させない。
 * @trace ARCH-000012
 * @input valueに未知値を受け取る。
 * @returns 全要素が文字列の配列ならtrueを返す。
 * @precondition N/A: 任意の未知値を受け取る。
 * @postcondition trueの場合だけ安全に文字列配列を反復できる。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 配列以外を空配列へ補正しない。
 * @boundary JSON配列とReact反復の境界。
 * @security 値を評価または実行しない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isStringArray(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

/**
 * Topic／Meeting Recordの表示必須値を検査する。
 * @responsibility 一覧と詳細が参照する識別子、状態、改訂および表示値を閉じる。
 * @trace ARCH-000012
 * @input valueと期待kindを受け取る。
 * @returns 対応するRecord形状ならtrueを返す。
 * @precondition kindはtopicまたはmeetingである。
 * @postcondition trueでは一覧と詳細の無条件参照が安全である。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 未知状態を既知状態へ畳まない。
 * @boundary Project Operation JSONとReact Record表示の境界。
 * @security 本文やRelationを推測補完しない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isOperationRecord(value: unknown, kind?: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.projectId !== "string" ||
    typeof value.revision !== "number" ||
    typeof value.owner !== "string" ||
    typeof value.title !== "string" ||
    typeof value.summary !== "string"
  )
    return false;
  if (kind === "topic")
    return (
      !("meetingId" in value) &&
      typeof value.topicId === "string" &&
      ["open", "waiting", "promoted", "closed"].includes(String(value.state))
    );
  if (kind === "meeting")
    return (
      !("topicId" in value) &&
      typeof value.meetingId === "string" &&
      ["recorded", "closed", "corrected"].includes(String(value.state)) &&
      typeof value.occurredAt === "string" &&
      typeof value.pendingOutcomeCount === "number"
    );
  return false;
}

/**
 * Topic／Meeting詳細Documentを描画可能な形として検査する。
 * @responsibility 本文、Record IdentityおよびRelation閉集合を一緒に検査する。
 * @trace ARCH-000012
 * @input valueに未知の詳細Document候補を受け取る。
 * @returns 全必須値が成立する場合だけtrueを返す。
 * @precondition N/A: JSON由来の未知値を受け取る。
 * @postcondition trueでは詳細画面の無条件参照が安全である。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant Relation状態と種別は閉集合に限る。
 * @boundary Topic／Meeting JSONと詳細画面の境界。
 * @security MarkdownをHTMLとして評価しない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isRecordDocumentView(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !["topic", "meeting"].includes(String(value.kind)) ||
    typeof value.id !== "string" ||
    !isRecord(value.document) ||
    typeof value.document.markdown !== "string" ||
    !isOperationRecord(value.document.record, value.kind) ||
    !isRecord(value.document.record)
  )
    return false;
  const recordIdentity =
    value.kind === "topic"
      ? value.document.record.topicId
      : value.document.record.meetingId;
  return (
    recordIdentity === value.id &&
    Array.isArray(value.relations) &&
    value.relations.every(
      (relation) =>
        isRecord(relation) &&
        typeof relation.id === "string" &&
        ["topic", "meeting", "change"].includes(String(relation.kind)) &&
        ["available", "not_found", "unavailable", "conflicting"].includes(
          String(relation.state),
        ) &&
        (relation.ownerRepositoryId === undefined ||
          typeof relation.ownerRepositoryId === "string"),
    )
  );
}

const mainViewFields = new Set<string>([
  "contract",
  "view",
  "actionToken",
  "projectData",
  "portfolioAvailable",
  "connection",
  "topicPage",
  "topicQuery",
  "meetingPage",
  "meetingQuery",
  "selectedRepositoryId",
  "recordActionsConfigured",
  "repositoryActions",
  "workspaceAccess",
  "aiSelection",
  "aiSelectionManagement",
] satisfies readonly (keyof MainViewResponse)[]);

/** 専用の記録一覧だけを、種別とページの外形へ照合する。 */
export function validateRecordPage(
  value: unknown,
  kind: "topic" | "meeting",
): TopicMeetingPage {
  if (!isRecordPage(value, kind))
    throw new Error("workbench_client_model_invalid");
  return value;
}

function isRecordPage(
  value: unknown,
  kind: "topic" | "meeting",
): value is TopicMeetingPage {
  return (
    isRecord(value) &&
    Object.keys(value).sort().join(",") === "nextCursor,records,status" &&
    ["available", "not_configured"].includes(String(value.status)) &&
    Array.isArray(value.records) &&
    value.records.every((record) => isOperationRecord(record, kind)) &&
    isNullableString(value.nextCursor) &&
    (value.status !== "not_configured" ||
      (value.records.length === 0 && value.nextCursor === null))
  );
}

/**
 * Main View Modelの全反復対象と無条件参照値を検査する。
 * @responsibility React Main Screenが利用するネスト構造を外形castなしで確定する。
 * @trace ARCH-000012
 * @input valueにcontractとviewを確認済みのRecordを受け取る。
 * @returns Main Screenが初期描画可能な場合だけtrueを返す。
 * @precondition value.viewはmainである。
 * @postcondition trueでは全map対象、状態分岐および必須表示値を安全に参照できる。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 未知状態、配列でない値または欠落を成功Modelへ補正しない。
 * @boundary Main JSON Read ModelとReact Applicationの境界。
 * @security Authorityや秘密値を生成せず、受信形状だけを検査する。
 * @concurrency N/A: 同期純粋処理である。
 */
function isMainViewResponse(value: Record<string, unknown>): boolean {
  if (Object.keys(value).some((field) => !mainViewFields.has(field)))
    return false;
  const projectData = value.projectData;
  const collectionIsValid = (
    candidate: unknown,
    kind: "topic" | "meeting",
  ): boolean =>
    isRecord(candidate) &&
    ["available", "not_configured", "unknown"].includes(
      String(candidate.state),
    ) &&
    Array.isArray(candidate.items) &&
    candidate.items.every((record) => isOperationRecord(record, kind)) &&
    isNullableString(candidate.reason) &&
    ((candidate.state === "available" && candidate.reason === null) ||
      (candidate.state === "not_configured" &&
        candidate.items.length === 0 &&
        candidate.reason === null) ||
      (candidate.state === "unknown" &&
        candidate.items.length === 0 &&
        ["record_invalid", "observation_failed"].includes(
          String(candidate.reason),
        )));
  const recordPageIsValid = (
    page: unknown,
    query: unknown,
    kind: "topic" | "meeting",
  ): boolean =>
    isRecordPage(page, kind) &&
    isRecord(query) &&
    (query.query === undefined || typeof query.query === "string") &&
    (query.states === undefined || isStringArray(query.states)) &&
    (query.owner === undefined || typeof query.owner === "string") &&
    (query.relation === undefined || typeof query.relation === "string") &&
    (query.occurredFrom === undefined ||
      typeof query.occurredFrom === "string") &&
    (query.occurredTo === undefined || typeof query.occurredTo === "string") &&
    (query.pendingOnly === undefined ||
      typeof query.pendingOnly === "boolean") &&
    (query.sort === undefined ||
      ["id_asc", "title_asc", "state_asc", "occurred_desc"].includes(
        String(query.sort),
      ));
  const aiAdministration = value.aiSelectionManagement;
  const snapshot = isRecord(aiAdministration)
    ? aiAdministration.snapshot
    : null;
  return (
    isRecord(projectData) &&
    isProjectContext(projectData.context) &&
    collectionIsValid(projectData.topics, "topic") &&
    collectionIsValid(projectData.meetings, "meeting") &&
    isCurrentMilestoneObservation(projectData.currentMilestone) &&
    isOwnerArtifactCatalog(projectData.ownerArtifacts) &&
    isRepositoryWorktreeObservation(projectData.repository) &&
    recordPageIsValid(value.topicPage, value.topicQuery, "topic") &&
    recordPageIsValid(value.meetingPage, value.meetingQuery, "meeting") &&
    isNullableString(value.selectedRepositoryId) &&
    typeof value.recordActionsConfigured === "boolean" &&
    Array.isArray(value.repositoryActions) &&
    value.repositoryActions.every((operation) =>
      ["prepare", "unprepare", "create_commit", "push_commit"].includes(
        operation,
      ),
    ) &&
    new Set(value.repositoryActions).size === value.repositoryActions.length &&
    (value.workspaceAccess === undefined ||
      ((value.workspaceAccess === "write" ||
        value.repositoryActions.length === 0) &&
        isRecord(value.connection) &&
        value.connection.state === "portfolio_available" &&
        typeof value.selectedRepositoryId === "string" &&
        isRecord(projectData.context) &&
        value.selectedRepositoryId === projectData.context.repositoryId &&
        (value.workspaceAccess === "read" ||
          value.workspaceAccess === "write" ||
          value.workspaceAccess === "unavailable"))) &&
    typeof value.portfolioAvailable === "boolean" &&
    isRecord(value.connection) &&
    Object.keys(value.connection).join(",") === "state" &&
    ["repository", "portfolio_available"].includes(
      String(value.connection.state),
    ) &&
    (value.aiSelection === null ||
      isWorkbenchSelectionSurface(value.aiSelection)) &&
    isRecord(aiAdministration) &&
    typeof aiAdministration.allowed === "boolean" &&
    (snapshot === null || isWorkbenchSelectionSnapshot(snapshot)) &&
    (aiAdministration.result === null ||
      (isRecord(aiAdministration.result) &&
        ["saved", "conflict", "blocked", "unknown"].includes(
          String(aiAdministration.result.status),
        )))
  );
}

/**
 * 未知値がProperty検査可能なRecordかを判定する。
 *
 * @responsibility Client Model検査でnullと配列をObject Recordへ誤認しない。
 * @trace ARCH-000012
 * @input value: 判定する未知値。
 * @returns Recordならtrueを返す。
 * @precondition N/A: 任意の未知値を受け取る。
 * @postcondition trueの場合だけProperty参照が可能である。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 配列をRecordとして受理しない。
 * @boundary JSON値と構造検査の境界。
 * @security Prototypeの内容をAuthorityとして扱わない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 設定Snapshotの表示に必要な閉構造を検査する。
 * @responsibility 意味検証や保存をBrowserで再実装せず、描画対象だけを検査する。
 * @trace ARCH-000012
 * @input JSON由来の未知値。
 * @returns 設定Snapshot又は固定例外。
 * @precondition HTTP成功をCallerが確認済み。
 * @postcondition 二役割・分類辞書の描画が可能。
 * @effect N/A: メモリ値だけ。
 * @failure 不正外形を未設定へ変えない。
 * @invariant Serverの技術Catalog照合・認可を代替しない。
 * @boundary HTTP JSONとBrowser表示。
 * @security 実行・保存・Root解決なし。
 * @concurrency 同期の表示検査。
 */
export function validateAiSelectionSnapshot(
  value: unknown,
): AiSelectionSnapshot {
  const roles = ["executor", "independent_reviewer"];
  const choice = (v: unknown) =>
    isRecord(v) &&
    Object.keys(v).sort().join(",") === "effort,model,provider" &&
    ["codex", "claude"].includes(String(v.provider)) &&
    typeof v.model === "string" &&
    ["low", "medium", "high", "xhigh", "max"].includes(String(v.effort));
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !== "config,identity" ||
    typeof value.identity !== "string" ||
    !/^[a-f0-9]{64}$/u.test(value.identity) ||
    !isRecord(value.config)
  )
    throw new Error("workbench_selection_response_invalid");
  const config = value.config;
  if (
    Object.keys(config).sort().join(",") !==
      "overrides,roleDefaults,workTypes" ||
    !isRecord(config.roleDefaults) ||
    Object.keys(config.roleDefaults).sort().join(",") !==
      roles.toSorted().join(",") ||
    !Object.values(config.roleDefaults).every(choice) ||
    !isRecord(config.workTypes) ||
    !Object.values(config.workTypes).every(
      (v) =>
        isRecord(v) &&
        Object.keys(v).join(",") === "label" &&
        typeof v.label === "string",
    ) ||
    !isRecord(config.overrides) ||
    !Object.entries(config.overrides).every(
      ([role, entries]) =>
        roles.includes(role) &&
        isRecord(entries) &&
        Object.values(entries).every(choice),
    )
  )
    throw new Error("workbench_selection_response_invalid");
  return value as AiSelectionSnapshot;
}

/**
 * 取得結果の不在・拒否・設定値を分けて検査する。
 * @responsibility 未設定と観測不能を混同しない。
 * @trace ARCH-000012
 * @input 未知の取得JSON。
 * @returns 表示用取得結果。
 * @precondition 同Originの専用設定APIから取得する。
 * @postcondition availableだけがSnapshotを持つ。
 * @effect N/A: 値検査のみ。
 * @failure 不正値は固定例外。
 * @invariant fallbackを作らない。
 * @boundary APIと画面。
 * @security 認証・実行許可を生成しない。
 * @concurrency 同期検査。
 */
export function validateAiSelectionResponse(
  value: unknown,
): AiSelectionReadResult {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !== "reason,snapshot,status"
  )
    throw new Error("workbench_selection_response_invalid");
  if (value.status === "available") {
    if (value.reason !== null)
      throw new Error("workbench_selection_response_invalid");
    validateAiSelectionSnapshot(value.snapshot);
  } else if (
    (value.status !== "missing" && value.status !== "blocked") ||
    value.snapshot !== null ||
    typeof value.reason !== "string" ||
    (value.status === "missing" &&
      value.reason !== "ai_selection_not_configured")
  )
    throw new Error("workbench_selection_response_invalid");
  return value as AiSelectionReadResult;
}

function isAdditionalHostList(
  value: unknown,
): value is readonly string[] | null {
  return (
    value === null ||
    (Array.isArray(value) &&
      value.length <= 32 &&
      value.every(
        (host: unknown) => typeof host === "string" && host.length <= 253,
      ))
  );
}

/** 設定と通信先を、認可済みのリポジトリ別GETから受け取る。 @trace ARCH-000012 */
export function validateAiSelectionResource(
  value: unknown,
): AiSelectionResourceResponse {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join(",") !==
      "additionalHosts,canSave,catalog,selection" ||
    typeof value.canSave !== "boolean" ||
    !isWorkbenchModelCatalog(value.catalog) ||
    !isAdditionalHostList(value.additionalHosts)
  )
    throw new Error("workbench_selection_response_invalid");
  return {
    catalog: value.catalog as AiSelectionResourceResponse["catalog"],
    selection: validateAiSelectionResponse(value.selection),
    additionalHosts: value.additionalHosts,
    canSave: value.canSave,
  };
}

/**
 * 未知値がProperty検査可能なRecordかを判定する。
 *
 * @responsibility Client Model検査でnullと配列をObject Recordへ誤認しない。
 * @trace ARCH-000012
 * @input value: 判定する未知値。
 * @returns Recordならtrueを返す。
 * @precondition N/A: 任意の未知値を受け取る。
 * @postcondition trueの場合だけProperty参照が可能である。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 配列をRecordとして受理しない。
 * @boundary JSON値と構造検査の境界。
 * @security Prototypeの内容をAuthorityとして扱わない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isProjectionRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 未知値が文字列またはnullかを判定する。
 * @responsibility JSON境界の任意文字列をnull許容Fieldと区別する。
 * @trace ARCH-000012
 * @input valueに未知値を受け取る。
 * @returns 文字列またはnullならtrueを返す。
 * @precondition N/A: 任意の未知値を受け取る。
 * @postcondition trueの場合だけ文字列またはnullとして参照できる。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant undefinedをnullとして受理しない。
 * @boundary JSON値とClient Modelの境界。
 * @security 値を評価または実行しない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isProjectionNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

/**
 * 未知値が文字列配列かを判定する。
 * @responsibility Reactが反復する配列にObjectやnullを混入させない。
 * @trace ARCH-000012
 * @input valueに未知値を受け取る。
 * @returns 全要素が文字列の配列ならtrueを返す。
 * @precondition N/A: 任意の未知値を受け取る。
 * @postcondition trueの場合だけ安全に文字列配列を反復できる。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 配列以外を空配列へ補正しない。
 * @boundary JSON配列とReact反復の境界。
 * @security 値を評価または実行しない。
 * @concurrency N/A: 同期純粋処理である。
 */
function isProjectionStringArray(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

/**
 * Project Contextの五場面をReactが描画できる構造として検査する。
 * @responsibility 場面、表Headerおよび全Cellの型を描画前に確定する。
 * @trace ARCH-000012
 * @input valueに未知のProject Context候補を受け取る。
 * @returns 描画に必要な全Fieldが成立する場合だけtrueを返す。
 * @precondition N/A: JSON由来の未知値を受け取る。
 * @postcondition trueではscenes、columnsおよびrowsを安全に反復できる。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 未知の場面Keyを受理しない。
 * @boundary Project Context JSONとReact Sceneの境界。
 * @security 表CellをTextとしてのみ検査する。
 * @concurrency N/A: 同期純粋処理である。
 */
function isProjectContext(value: unknown): boolean {
  if (
    !isProjectionRecord(value) ||
    Object.keys(value).sort().join(",") !==
      "projectId,repositoryId,repositoryRole,scenes" ||
    typeof value.projectId !== "string" ||
    typeof value.repositoryId !== "string" ||
    typeof value.repositoryRole !== "string" ||
    !Array.isArray(value.scenes)
  )
    return false;
  const expectedKeys = ["current", "risk", "decision", "reason", "next"];
  if (
    value.scenes.length !== expectedKeys.length ||
    value.scenes.some(
      (scene, index) =>
        !isProjectionRecord(scene) || scene.key !== expectedKeys[index],
    )
  )
    return false;
  return value.scenes.every((scene) => {
    if (
      !isProjectionRecord(scene) ||
      Object.keys(scene).sort().join(",") !== "key,summary,table,title" ||
      !isProjectionRecord(scene.table)
    )
      return false;
    const table = scene.table;
    if (Object.keys(table).sort().join(",") !== "columns,rows") return false;
    if (!isProjectionStringArray(table.columns) || !Array.isArray(table.rows))
      return false;
    const columnCount = table.columns.length;
    return (
      typeof scene.title === "string" &&
      isProjectionNullableString(scene.summary) &&
      table.rows.every(
        (row) => isProjectionStringArray(row) && row.length === columnCount,
      )
    );
  });
}

/**
 * Portfolio内のProjectとSourceを描画可能な形として検査する。
 * @responsibility Source配列、状態、Roleおよび任意Contextの相関を確認する。
 * @trace ARCH-000012
 * @input valueに未知のFederated Project候補を受け取る。
 * @returns Project DetailとPortfolio一覧が安全に描画できる場合だけtrueを返す。
 * @precondition N/A: JSON由来の未知値を受け取る。
 * @postcondition trueではsourcesを安全に反復できる。
 * @effect N/A: 純粋判定である。
 * @failure N/A: 不一致はfalseで返す。
 * @invariant 非complete SourceへContextを補完しない。
 * @boundary Portfolio JSONとServer／Browser表示の境界。
 * @security 非開示Sourceを生成しない。
 * @concurrency N/A: 同期純粋処理である。
 */
export function isFederatedProject(
  value: unknown,
): value is FederatedProjectProjection {
  if (
    !isProjectionRecord(value) ||
    Object.keys(value).sort().join(",") !== "projectId,sources,state" ||
    typeof value.projectId !== "string" ||
    !["complete", "partial", "conflicting"].includes(String(value.state)) ||
    !Array.isArray(value.sources) ||
    value.sources.length === 0
  )
    return false;
  const repositoryIds: string[] = [];
  for (const source of value.sources) {
    if (
      !isProjectionRecord(source) ||
      Object.keys(source).sort().join(",") !==
        "context,repositoryId,repositoryRole,revision,state" ||
      typeof source.repositoryId !== "string" ||
      !isProjectionNullableString(source.revision) ||
      !["complete", "missing", "conflicting", "unavailable"].includes(
        String(source.state),
      ) ||
      !isProjectionNullableString(source.repositoryRole)
    )
      return false;
    repositoryIds.push(source.repositoryId);
    if (source.state === "complete") {
      if (
        typeof source.repositoryRole !== "string" ||
        typeof source.revision !== "string" ||
        !isProjectContext(source.context) ||
        !isProjectionRecord(source.context) ||
        source.context.projectId !== value.projectId ||
        source.context.repositoryId !== source.repositoryId ||
        source.context.repositoryRole !== source.repositoryRole
      )
        return false;
    } else if (
      source.context !== null ||
      source.repositoryRole !== null ||
      source.revision !== null
    ) {
      return false;
    }
  }
  if (
    repositoryIds.some((repositoryId, index) => {
      const sortedRepositoryIds = [...repositoryIds].sort((left, right) =>
        left.localeCompare(right),
      );
      return repositoryId !== sortedRepositoryIds[index];
    }) ||
    new Set(repositoryIds).size !== repositoryIds.length
  )
    return false;
  const derivedState = value.sources.some(
    (source) => isProjectionRecord(source) && source.state === "conflicting",
  )
    ? "conflicting"
    : value.sources.every(
          (source) => isProjectionRecord(source) && source.state === "complete",
        )
      ? "complete"
      : "partial";
  return value.state === derivedState;
}

/**
 * 設定Snapshotの既存Inspectorを表示Modelの真偽判定へ接続する。
 * @responsibility 拒否を欠測の補完へ読み替えない。
 * @trace ARCH-000012
 * @input 未信頼JSON値。
 * @returns 正式Inspectorが受理した場合だけtrue。
 * @precondition 通信の構文解析済み値。
 * @postcondition 値を変更しない。
 * @effect N/A: 純粋検査。
 * @failure 検査例外はfalse。
 * @invariant 既定設定を生成しない。
 * @boundary JSONと描画受付。
 * @security 認可・実行許可を発行しない。
 * @concurrency N/A: 同期局所値のみ。
 */
function isWorkbenchSelectionSnapshot(value: unknown): boolean {
  try {
    validateAiSelectionSnapshot(value);
    return true;
  } catch {
    return false;
  }
}
/**
 * 技術カタログとRepository設定の表示外形を検査する。
 * @responsibility 技術対応と設定の観測状態を別々に受理する。
 * @trace ARCH-000012
 * @input 未信頼の表示Surface。
 * @returns 必須外形と設定Inspectorが成立した場合だけtrue。
 * @precondition Serverが現在認可後に生成したJSON候補。
 * @postcondition Modelの現在利用可能性を推定しない。
 * @effect N/A: 純粋検査。
 * @failure 欠測・外形不正・設定不正はfalse。
 * @invariant 設定Ownerの技術検査を再実装しない。
 * @boundary Server投影とBrowser描画。
 * @security 資格・Host Pathを扱わない。
 * @concurrency N/A: 同期局所値のみ。
 */
function isWorkbenchSelectionSurface(value: unknown): boolean {
  if (!isRecord(value) || !isWorkbenchModelCatalog(value.catalog)) return false;
  try {
    validateAiSelectionResponse(value.selection);
    return true;
  } catch {
    return false;
  }
}

function isWorkbenchModelCatalog(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.identity === "string" &&
    isRecord(value.catalog) &&
    Object.hasOwn(value.catalog, "models") &&
    Object.keys(value.catalog).length === 1 &&
    Array.isArray(value.catalog.models) &&
    value.catalog.models.every(
      (model) =>
        isRecord(model) &&
        typeof model.modelIdentifier === "string" &&
        ["codex", "claude"].includes(String(model.provider)) &&
        isStringArray(model.supportedEfforts) &&
        isStringArray(model.supportedPurposes),
    )
  );
}

/**
 * JSON由来の平坦Objectを実行可能なPropertyから分離する。
 * @responsibility accessor・未知Prototypeを値として受理しない。
 * @trace ARCH-000013
 * @input 任意値。
 * @returns 平坦なown data Objectまたはnull。
 * @precondition N/A: 不信値を受ける。
 * @postcondition getterを評価しない。
 * @effect N/A: 局所検査だけ。
 * @failure 観測不能はnull。
 * @invariant ArrayをObjectへ補完しない。
 * @boundary 不信値と表示値。
 * @security 任意Methodを呼ばない。
 * @concurrency N/A: 同期検査だけ。
 */
function readPlainRecord(value: unknown): Record<string, unknown> | null {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    )
      return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (
      Reflect.ownKeys(descriptors).some(
        (key) =>
          typeof key !== "string" ||
          !Object.hasOwn(descriptors[key] ?? {}, "value"),
      )
    )
      return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * AM共通結果の閉shapeを搬送先で検査する。
 * @responsibility AM共通結果の不信値を部分成功や未知field付き表示へ受理しない。
 * @trace ARCH-000013
 * @input 不信結果と要求したread種別またはmutation。
 * @returns 検査済みAM共通結果。
 * @precondition JSON構文・容量はTransportが確認する。
 * @postcondition 改訂・null／明示空・既知出版・清掃を変換しない。
 * @effect N/A: 値の検査だけ。
 * @failure 不正結果は固定例外。
 * @invariant Roleの実行許可を判定しない。
 * @boundary AM共通結果とBrowser Consumer。
 * @security Path・秘密・自由文字列理由を受理しない。
 * @concurrency 当該結果だけ。別改訂を合成しない。
 */
export function validateManagementResponse(
  value: unknown,
  view: ManagementView | "mutation",
): ManagementResult {
  const result = readPlainRecord(value);
  if (!result) throw new Error("workbench_management_result_invalid");
  const keys = Object.keys(result).sort().join(",");
  /**
   * 改訂の表示値を検査する。
   * @responsibility safeな正整数だけを受理する。
   * @trace ARCH-000013
   * @input 不信な改訂値。
   * @returns 妥当性のboolean。
   * @precondition JSON境界の値を受ける。
   * @postcondition 値を補完・正規化しない。
   * @effect N/A: 値の検査だけ。
   * @failure 不一致はfalse。
   * @invariant 実行認可を判定しない。
   * @boundary 管理JSONと表示値。
   * @security Methodを評価しない。
   * @concurrency N/A: 同期検査だけ。
   */
  const isManagementRevision = (v: unknown) =>
    Number.isSafeInteger(v) && Number(v) > 0;
  /**
   * UUIDの表示値を検査する。
   * @responsibility 小文字UUIDv4だけを受理する。
   * @trace ARCH-000013
   * @input 不信なUUID値。
   * @returns 妥当性のboolean。
   * @precondition JSON境界の値を受ける。
   * @postcondition 値を補完・正規化しない。
   * @effect N/A: 値の検査だけ。
   * @failure 不一致はfalse。
   * @invariant 実行認可を判定しない。
   * @boundary 管理JSONと表示値。
   * @security Methodを評価しない。
   * @concurrency N/A: 同期検査だけ。
   */
  const isManagementUserId = (v: unknown) =>
    typeof v === "string" && UUID_V4.test(v);
  /**
   * ロールの表示値を検査する。
   * @responsibility 採用済み三ロールだけを受理する。
   * @trace ARCH-000013
   * @input 不信なロール値。
   * @returns 妥当性のboolean。
   * @precondition JSON境界の値を受ける。
   * @postcondition 値を補完・正規化しない。
   * @effect N/A: 値の検査だけ。
   * @failure 不一致はfalse。
   * @invariant 実行認可を判定しない。
   * @boundary 管理JSONと表示値。
   * @security Methodを評価しない。
   * @concurrency N/A: 同期検査だけ。
   */
  const isManagementRole = (v: unknown) =>
    v === "developer" || v === "manager" || v === "administrator";
  /**
   * 表示名の表示値を検査する。
   * @responsibility 正規化不要な既存表示名だけを受理する。
   * @trace ARCH-000013
   * @input 不信な表示名値。
   * @returns 妥当性のboolean。
   * @precondition JSON境界の値を受ける。
   * @postcondition 値を補完・正規化しない。
   * @effect N/A: 値の検査だけ。
   * @failure 不一致はfalse。
   * @invariant 実行認可を判定しない。
   * @boundary 管理JSONと表示値。
   * @security Methodを評価しない。
   * @concurrency N/A: 同期検査だけ。
   */
  const isManagementUserName = (v: unknown) =>
    typeof v === "string" &&
    v === v.trim() &&
    v.length <= 256 &&
    [...v].length > 0 &&
    [...v].length <= 128 &&
    !/[\p{Cc}\p{Cs}]/u.test(v);
  /**
   * Repository IDの表示値を検査する。
   * @responsibility 既存128文字以内のIDだけを受理する。
   * @trace ARCH-000013
   * @input 不信なRepository ID値。
   * @returns 妥当性のboolean。
   * @precondition JSON境界の値を受ける。
   * @postcondition 値を補完・正規化しない。
   * @effect N/A: 値の検査だけ。
   * @failure 不一致はfalse。
   * @invariant 実行認可を判定しない。
   * @boundary 管理JSONと表示値。
   * @security Methodを評価しない。
   * @concurrency N/A: 同期検査だけ。
   */
  const isManagementRepositoryId = (v: unknown) =>
    typeof v === "string" && RESOURCE_ID.test(v);
  let valid = false;
  if (keys === "reason,status" && result.status === "unavailable") {
    const permitted =
      view === "current"
        ? [
            "current_access_authentication_rejected",
            "current_access_lock_unavailable",
            "current_access_cleanup_pending",
            "current_access_observation_unknown",
            "current_access_release_unknown",
          ]
        : view === "mutation"
          ? []
          : ["management_read_rejected", "management_read_unavailable"];
    valid = [...permitted, "management_not_configured"].includes(
      result.reason as string,
    );
  } else if (view === "mutation") {
    if (result.status === "rejected")
      valid =
        keys === "reason,status" &&
        (result.reason === "management_request_rejected" ||
          result.reason === "management_revision_conflict");
    else if (result.status === "completed")
      valid =
        ((keys === "expectedRevision,operationId,revision,status,userId" &&
          (result.userId === null || isManagementUserId(result.userId))) ||
          (keys ===
            "expectedRevision,operationId,repositoryId,revision,status" &&
            isManagementRepositoryId(result.repositoryId))) &&
        isManagementUserId(result.operationId) &&
        isManagementRevision(result.expectedRevision) &&
        isManagementRevision(result.revision) &&
        result.revision === Number(result.expectedRevision) + 1;
    else if (result.status === "unavailable")
      valid =
        keys ===
          "cleanupConfirmed,expectedRevision,observedRevision,operationId,primaryFailure,publication,reason,status" &&
        result.reason === "management_operation_unavailable" &&
        isManagementUserId(result.operationId) &&
        isManagementRevision(result.expectedRevision) &&
        (result.observedRevision === null ||
          isManagementRevision(result.observedRevision)) &&
        ["not_attempted", "unconfirmed", "confirmed"].includes(
          result.publication as string,
        ) &&
        typeof result.cleanupConfirmed === "boolean" &&
        [
          "previous_materials_settled",
          "previous_materials_unavailable",
          "identity_generation_failed",
          "candidate_invalid",
          "repository_validation_failed",
          "prepare_failed",
          "publication_failed",
          "readback_failed",
          "cleanup_failed",
          "release_unknown",
          "storage_unavailable",
        ].includes(result.primaryFailure as string);
  } else if (
    result.status === "completed" &&
    isManagementRevision(result.revision)
  ) {
    if (view === "current") {
      const user = readPlainRecord(result.user);
      valid =
        keys === "revision,status,user" &&
        user !== null &&
        Object.keys(user).sort().join(",") === "role,userId,username" &&
        isManagementUserId(user.userId) &&
        isManagementUserName(user.username) &&
        isManagementRole(user.role);
    } else {
      const field = view === "users" ? "users" : "repositories";
      valid =
        keys === ["status", "revision", field].sort().join(",") &&
        Array.isArray(result[field]) &&
        result[field].every((entry: unknown) => {
          const item = readPlainRecord(entry);
          if (!item) return false;
          const fields = Object.keys(item).sort().join(",");
          return view === "users"
            ? fields === "role,userId,username" &&
                isManagementUserId(item.userId) &&
                isManagementUserName(item.username) &&
                isManagementRole(item.role)
            : fields === "repositoryId" &&
                isManagementRepositoryId(item.repositoryId);
        }) &&
        new Set(
          result[field].map(
            (entry: unknown) =>
              readPlainRecord(entry)?.[
                view === "users" ? "userId" : "repositoryId"
              ],
          ),
        ).size === result[field].length;
    }
  }
  if (!valid) throw new Error("workbench_management_result_invalid");
  return value as ManagementResult;
}
