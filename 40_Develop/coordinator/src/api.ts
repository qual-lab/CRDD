/**
 * Coordinatorの正式操作を利用側へ接続する。
 * @packageDocumentation
 * @responsibility 公開要求を既存Ownerへ接続し、状態・保存・再試行を追加しない。
 * @trace ARCH-000004
 * @boundary CLI／Workbench／MCP等と内部実行Owner。
 * @security Provider Homeの所在・認証情報を公開要求や結果へ含めない。
 */

import type { IsolationSettings } from "@qual-lab/crdd-docker-isolation";
import {
  answerAuthorizedWorkDecision,
  applyAuthorizedWorkDecision,
  type CaptureWorkAttemptProcess,
  type CaptureWorkRecoveryReference,
  closeAuthorizedWorkDecision,
  containsRecognizedSecretScope,
  containsRecognizedSecretText,
  createAuthorizedWorkDefinition,
  deleteAuthorizedWorkDefinition,
  endAuthorizedWorkObjective,
  listAuthorizedWorkDecisions,
  listAuthorizedWorkObjectives,
  listAuthorizedWorkTasks,
  type OwnedWorkLaunch,
  prepareAuthorizedWorkObjectiveResume,
  readAuthorizedWorkDecision,
  readAuthorizedWorkDefinition,
  readAuthorizedWorkObjectiveDetail,
  readAuthorizedWorkObjectiveProgress,
  recoverDirectWorkInitialization,
  registerAuthorizedWorkDecision,
  setAuthorizedWorkObjectivePaused,
  updateAuthorizedWorkDefinition,
  type WorkDecision,
  type WorkDecisionListQuery,
  type WorkDecisionResume,
  type WorkDefinitionContent,
  type WorkRequester,
} from "@qual-lab/crdd-execution-model";
import {
  type AuthenticationRequest,
  runProviderAuthenticationRequest,
} from "./lifecycle/authentication.ts";
import {
  observeEnvironmentRoot,
  readRepositoryEnvironment,
} from "./lifecycle/capability.ts";
import {
  closeWorkAttemptAiHistory,
  type DockerRepairResult,
  type DoctorReport,
  executeDockerRepair,
  executeDockerRestartForRecovery,
  inspectWorkStorageAdmission,
  projectDockerRepairObservation,
  type RecoveryResult,
  resumeWorkRecovery,
  runDoctor,
  type WorkStorageAdmission,
} from "./lifecycle/environment.ts";
import {
  borrowCoordinatorRecoveryRepository,
  recoveryStorageInput,
} from "./lifecycle/host.ts";
import {
  type RecoveryObservation,
  readRecordedRecovery,
} from "./lifecycle/query.ts";
import type { RepositoryEnvironment } from "./lifecycle/types.ts";
import {
  readExecutionCancellation,
  snapshotPlainRecord,
} from "./lifecycle/validation.ts";

export type { AuthenticationRequest } from "./lifecycle/authentication.ts";

type WorkDefinitionPageInput = Readonly<{
  limit: number;
  cursor?: string;
  milestoneId?: string;
}>;

const workDefinitionNotPermitted = {
  status: "blocked",
  reason: "definition_not_permitted",
} as const;

/** Task・Objectiveの公開投影で見せる表示名だけを検査する。 @trace ARCH-000008 */
function containsProtectedWorkTitle({ title }: Readonly<{ title: string }>) {
  return containsRecognizedSecretText(title);
}

/**
 * 現在認可されたWork定義を、既存の機密検査に通してから保存する。
 * Taskの所属先と依存はExecution Modelが受付・読取りでUUID形式を確認するため検査しない。
 * Objectiveの所属・依存は保存済みの定義から読み、読取りでは資源ID形式（英数字と「._-」、128字まで）しか確認しない。
 * この形式はトークン形の値（例：英数字と「_」だけのアクセストークン）を排除できないため、開示前の検査を残す。
 * @trace ARCH-000008
 */
function permitsWorkDefinition(work: WorkDefinitionContent) {
  if (containsProtectedWorkTitle(work)) return false;
  if (work.kind === "task") {
    const { instruction, acceptanceCriteria, allowedPaths, readPaths } =
      work.definition;
    return !containsRecognizedSecretScope(
      instruction,
      acceptanceCriteria,
      allowedPaths,
      readPaths,
    );
  }
  const { purpose, acceptanceCriteria } = work.definition;
  return (
    !containsRecognizedSecretScope(purpose, acceptanceCriteria, [], []) &&
    !work.taskIds.some(containsRecognizedSecretText) &&
    !work.dependencies.some(
      ({ taskId, requires }) =>
        containsRecognizedSecretText(taskId) ||
        containsRecognizedSecretText(requires),
    )
  );
}

export function createRepositoryWorkDefinition(
  access: unknown,
  input: unknown,
  prepareDirectory?: () => boolean,
) {
  return createAuthorizedWorkDefinition(
    access,
    input,
    permitsWorkDefinition,
    prepareDirectory,
  );
}

/** 部分更新した定義にも作成と同じ機密検査を使う。 @trace ARCH-000008 */
export function updateRepositoryWorkDefinition(
  access: unknown,
  kind: "task" | "objective",
  id: unknown,
  definition: unknown,
) {
  return updateAuthorizedWorkDefinition(
    access,
    kind,
    id,
    definition,
    permitsWorkDefinition,
  );
}

/** 分割保存の対象定義だけを既存の削除条件で処置する。 @trace ARCH-000008 */
export function deleteRepositoryWorkDefinition(
  access: unknown,
  kind: "task" | "objective",
  id: unknown,
) {
  return deleteAuthorizedWorkDefinition(access, kind, id);
}

/** 認可済みのTask一覧のうち、公開する表示名を検査する。 @trace ARCH-000008 */
export function listRepositoryWorkTasks(
  access: unknown,
  page: WorkDefinitionPageInput,
) {
  const result = listAuthorizedWorkTasks(access, page);
  return result.status === "available" &&
    result.value.tasks.some(containsProtectedWorkTitle)
    ? workDefinitionNotPermitted
    : result;
}

/** 認可済みのObjective一覧のうち、公開する表示名を検査する。 @trace ARCH-000008 */
export function listRepositoryWorkObjectives(
  access: unknown,
  page: WorkDefinitionPageInput,
  mayDiscoverDeletion?: () => boolean,
) {
  const result = listAuthorizedWorkObjectives(
    access,
    page,
    mayDiscoverDeletion,
  );
  return result.status === "available" &&
    result.value.objectives.some(containsProtectedWorkTitle)
    ? workDefinitionNotPermitted
    : result;
}

/** 保存済み定義の読取りにも同じ機密検査を適用する。 @trace ARCH-000008 */
export function getRepositoryWorkDefinition(
  access: unknown,
  kind: "task" | "objective",
  id: unknown,
  canOfferTaskActions?: () => boolean,
  hasExecutionOwner = true,
) {
  return readAuthorizedWorkDefinition(
    access,
    kind,
    id,
    permitsWorkDefinition,
    canOfferTaskActions,
    hasExecutionOwner,
  );
}

/** Objective個別取得でも定義の機密検査を維持する。 @trace ARCH-000008 */
export function getRepositoryWorkObjectiveDetail(
  access: unknown,
  id: string,
  canOfferActions: () => boolean,
  hasExecutionOwner: boolean,
) {
  return readAuthorizedWorkObjectiveDetail(
    access,
    id,
    permitsWorkDefinition,
    canOfferActions,
    hasExecutionOwner,
  );
}

/** Objective進捗にも、Task題名へ定義と同じ機密検査を適用する。 @trace ARCH-000008 */
export function getRepositoryWorkObjectiveProgress(
  access: unknown,
  objectiveId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
  ownerUnconfirmed?: (launch: OwnedWorkLaunch) => boolean,
  captureReference?: CaptureWorkRecoveryReference,
) {
  const result = readAuthorizedWorkObjectiveProgress(
    access,
    objectiveId,
    canOfferActions,
    hasExecutionOwner,
    captureProcess,
    ownerUnconfirmed,
    captureReference,
  );
  return result.status === "available" &&
    result.value.tasks.some(containsProtectedWorkTitle)
    ? workDefinitionNotPermitted
    : result;
}

/**
 * 終端済みの調停の明示終了を、公開する結果の形で返す。
 * 終了の確定だけを保存済みとし、後続の受付・継続へ進んだ場合は終了を確認できないものとする。
 * @trace ARCH-000008
 */
export function endRepositoryWorkObjective(
  access: unknown,
  objectiveId: string,
) {
  const result = endAuthorizedWorkObjective(access, objectiveId);
  return result.status === "ended"
    ? ({ status: "saved", state: "ended" } as const)
    : result.status === "queued" || result.status === "continued"
      ? ({ status: "unconfirmed" } as const)
      : result;
}

/** 調停の一時停止を、公開する結果の形で返す。 @trace ARCH-000008 */
export function pauseRepositoryWorkObjective(
  access: unknown,
  objectiveId: string,
) {
  const result = setAuthorizedWorkObjectivePaused(access, objectiveId, true);
  return result.status === "saved"
    ? ({ status: "saved", state: "paused" } as const)
    : result;
}

/**
 * 調停の再開対象を下見する。再開の実行で終了へ進んだ場合は、再開を確認できないものとして返す。
 * 作業領域の配置確認と後続の起動は利用側が行う。
 * @trace ARCH-000008
 */
export function prepareRepositoryWorkObjectiveResume(
  access: unknown,
  objectiveId: string,
) {
  const target = prepareAuthorizedWorkObjectiveResume(access, objectiveId);
  if (target.status !== "available") return target;
  const { resume } = target.value;
  return {
    ...target,
    value: {
      ...target.value,
      resume(canWrite: () => boolean, requester?: WorkRequester) {
        const result = resume(canWrite, requester);
        return result.status === "ended"
          ? ({ status: "unconfirmed" } as const)
          : result;
      },
    },
  };
}

export type WorkDecisionOperation =
  | Readonly<{ kind: "list"; query: WorkDecisionListQuery }>
  | Readonly<{ kind: "read" | "apply"; id: string }>
  | Readonly<{ kind: "request"; input: unknown }>
  | Readonly<{ kind: "answer"; id: string; input: unknown }>
  | Readonly<{ kind: "close"; id: string; reason: unknown }>;

const decisionContentNotPermitted = {
  status: "blocked",
  reason: "decision_content_not_permitted",
} as const;

function permitDecisionText(text: string) {
  return !containsRecognizedSecretText(text);
}

function projectRepositoryDecision(decision: WorkDecision) {
  if (!permitDecisionContent(decision)) return null;
  return {
    id: decision.id,
    kind: decision.kind,
    target: decision.target,
    basis: decision.basis,
    question: decision.question,
    status: decision.status,
    requestedAt: decision.requestedAt,
    ...("answer" in decision && { answer: decision.answer }),
    ...("appliedAt" in decision &&
      decision.appliedAt && { appliedAt: decision.appliedAt }),
    ...(decision.status === "closed" && {
      closedAt: decision.closedAt,
      closeReason: decision.closeReason,
    }),
  };
}

function permitDecisionContent(decision: WorkDecision) {
  const answer = "answer" in decision ? decision.answer : null;
  return [
    decision.question,
    decision.target.id,
    decision.basis.taskId,
    decision.basis.attemptId,
    ...(answer?.comment ? [answer.comment] : []),
    ...(answer?.evidence?.flatMap(({ evidenceId, taskId, attemptId }) => [
      evidenceId,
      taskId,
      attemptId,
    ]) ?? []),
    ...(decision.status === "closed" ? [decision.closeReason] : []),
  ].every(permitDecisionText);
}

/**
 * RESTとMCPへ同じ判断・公開射影・機密検査を供する。
 * 照会はリポジトリの読取り権限、要求・回答・適用・閉鎖は書込み権限で行い、判断を求めた本人に限らない（D-R7）。
 * @trace ARCH-000008
 * @input resumeOwner.requester: 適用（apply）に必須の適用者。上位が認可済みの本人から組み立てた開始者の形で、
 *   accessの本人と一致すること。再開では試行の開始者をこの適用者へ置き換える。
 * @input resumeOwner.environment: 適用で試行が終端した場合に、そのAI履歴のGroupを閉じるための元Repository。
 */
export function executeRepositoryWorkDecision(
  access: unknown,
  operation: WorkDecisionOperation,
  resumeOwner?: Readonly<{
    canQueue: boolean;
    onQueued: (receipt: WorkDecisionResume) => void;
    captureObservation?: NonNullable<
      Parameters<typeof applyAuthorizedWorkDecision>[5]
    >;
    requester?: WorkRequester;
    environment?: RepositoryEnvironment;
  }>,
) {
  const outcome = (() => {
    switch (operation.kind) {
      case "list":
        return listAuthorizedWorkDecisions(access, operation.query);
      case "read":
        return readAuthorizedWorkDecision(access, operation.id, "display");
      case "request":
        return registerAuthorizedWorkDecision(
          access,
          operation.input,
          permitDecisionText,
        );
      case "answer":
        return answerAuthorizedWorkDecision(
          access,
          operation.id,
          operation.input,
          permitDecisionText,
          permitDecisionContent,
        );
      case "close":
        return closeAuthorizedWorkDecision(
          access,
          operation.id,
          operation.reason,
          permitDecisionText,
          permitDecisionContent,
        );
      case "apply":
        return applyAuthorizedWorkDecision(
          access,
          operation.id,
          resumeOwner?.requester,
          permitDecisionContent,
          resumeOwner,
          resumeOwner?.captureObservation,
        );
    }
  })();
  // 継続判断の適用で試行が終端した場合（取消・レビュー上限での停止）は、AI履歴のGroupも同じ分類で閉じる。
  if (
    operation.kind === "apply" &&
    outcome.status === "applied" &&
    resumeOwner?.environment &&
    "decision" in outcome &&
    outcome.decision.kind === "continuation" &&
    outcome.decision.answer.selectedOption === "cancel"
  )
    closeWorkAttemptAiHistory(
      resumeOwner.environment,
      outcome.decision.basis.attemptId,
      outcome.decision.continuation?.reviewLimit ? "failed" : "cancelled",
    );
  if (outcome.status === "unconfirmed")
    return {
      status: "unconfirmed",
      ...("decisionId" in outcome && typeof outcome.decisionId === "string"
        ? { decisionId: outcome.decisionId }
        : {}),
      ...("recoveryId" in outcome && typeof outcome.recoveryId === "string"
        ? { recoveryId: outcome.recoveryId }
        : {}),
    } as const;
  if ("decision" in outcome) {
    const decision = projectRepositoryDecision(outcome.decision);
    return decision
      ? { status: outcome.status, decision }
      : decisionContentNotPermitted;
  }
  if ("value" in outcome) {
    const decisions = outcome.value.decisions.map(projectRepositoryDecision);
    if (!decisions.every((decision) => decision !== null))
      return decisionContentNotPermitted;
    return {
      status: "available",
      value: { decisions, continuation: outcome.value.continuation },
    } as const;
  }
  return outcome;
}

/**
 * Providerの現在認証状態を隔離環境で確認する。
 * @responsibility 状態確認要求を既存の非対話Lifecycleへ渡す。
 * @trace ARCH-000004
 * @input request: Provider、signal: 取消、isolationSettings: 呼出し側が初期化した隔離設定。欠測は実行準備を拒否する。
 * @returns 認証済み・未認証・不明と回収結果。
 * @precondition 固定Imageと検証済みHomeが利用可能。
 * @postcondition ログイン・外部通信・認証情報の変更を行わない。
 * @effect 既存Home観測と読取り専用の使い捨てContainerを使用する。
 * @failure 観測不能を未認証へ丸めない。
 * @invariant 状態確認からログインを自動実行しない。
 * @boundary 公開APIと認証実行Owner。
 * @security 認証本文・生出力・Pathを返さない。
 * @concurrency 同じHomeの既存排他へ従う。
 */
export function getAuthenticationStatus(
  request: AuthenticationRequest,
  signal?: AbortSignal,
  isolationSettings?: IsolationSettings | null,
) {
  return runProviderAuthenticationRequest(
    "status",
    request,
    signal,
    isolationSettings,
  );
}

/**
 * Providerの公式対話認証を明示実行する。
 * @responsibility ログイン要求を既存の対話Lifecycleへ渡す。
 * @trace ARCH-000004
 * @input request: Provider、signal: 取消、isolationSettings: 呼出し側が初期化した隔離設定。欠測は実行準備を拒否する。
 * @returns 認証確認と回収を区別した操作結果。
 * @precondition 呼出し元が対話端末と人間の明示操作を確保する。
 * @postcondition 完了には認証確認・Process終了・資源不存在・保存・Lock解放が必要。
 * @effect 公式認証通信と専用HomeのOAuth更新を既存Ownerへ委譲する。
 * @failure 失敗を再試行せず同じ回復参照を返す。
 * @invariant APIキー・別Offeringへfallbackしない。
 * @boundary 公開APIと認証実行Owner。
 * @security 秘密入力を取得・記録・再表示しない。
 * @concurrency 同じHomeの既存排他へ従う。
 */
export function authenticateProvider(
  request: AuthenticationRequest,
  signal?: AbortSignal,
  isolationSettings?: IsolationSettings | null,
) {
  return runProviderAuthenticationRequest(
    "login",
    request,
    signal,
    isolationSettings,
  );
}

export type { ExecutionSelection } from "@qual-lab/crdd-execution-model";
export { createRepositoryEnvironment } from "./lifecycle/environment.ts";
export { observeExecutionProcess } from "./lifecycle/execution-process.ts";
export { closeWorkAttemptAiHistory } from "./lifecycle/environment.ts";
export { getAiHistory, listAiHistory } from "./lifecycle/query.ts";
export type {
  AiSelectionChoice,
  AiSelectionConfig,
  AiSelectionRead,
  AiSelectionRole,
  AiSelectionSnapshot,
  CoordinatorConfig,
  CoordinatorDiagnosticReporter,
  CoordinatorDiagnosticSink,
  ExecutionIntelligenceSettings,
  RepositoryEnvironment,
  RepositoryEnvironmentOperations,
  RepositoryLocation,
  RepositoryManifestRead,
  RepositoryNetworkPolicyRead,
  RepositoryPlacement,
  RepositoryRevision,
  RepositorySnapshot,
  RepositoryToolSettingsRead,
  RepositoryWorkspaceAssessment,
} from "./lifecycle/types.ts";
export {
  evaluateWorkspaceHead,
  type WorkAttemptStartResult,
  type WorkAttemptTarget,
  type WorkspaceEvaluation,
  type WorkspaceRequesterAuthority,
  type WorkspaceRequesterUnit,
} from "./lifecycle/workspace.ts";

/**
 * 信頼したHost入口が渡す実行対象。
 * @responsibility 任意Pathでなく、利用側が組み立てたリポジトリ環境を既存Ownerへ結合する。
 * @trace ARCH-000004
 * @shape リポジトリ環境だけ。
 * @invariant JSONから環境を生成しない。
 * @boundary 正式Package操作とローカル実行Owner。
 * @security 内部Pathや資格を結果へ返さない。
 * @compatibility 保存契約とは別のProcess-local Context。
 */
export type ExecutionContext = Readonly<{
  environment: RepositoryEnvironment;
}>;

/**
 * 明示回復する元参照を指定する。
 * @responsibility 対象の作成・回復Authorityを要求値から発行しない。
 * @trace ARCH-000004
 * @shape recoveryId一項目。
 * @invariant 別参照や名前推測へ切り替えない。
 * @boundary 公開回復操作とexact対象確認。
 * @security 参照は非Authorityであり現在Rootとの照合を必要とする。
 * @compatibility 旧参照を自動変換しない。
 */
export type RecoveryRequest = Readonly<{ recoveryId: string }>;

/**
 * 回復参照に結合した現在の保存記録を取得する。
 * @responsibility 公開要求を読取り専用Ownerへ接続する。
 * @trace ARCH-000004
 * @input 元回復参照、現在Root、取消Signal。
 * @returns 保存記録の有無又は観測不能。実資源の不存在は表さない。
 * @precondition 入口が現在Repositoryの読取りを許可済み。
 * @postcondition 回復・再起動・初期化を発行しない。
 * @effect 既存の読取りと短期排他だけ。
 * @failure 不正要求・Root・Signalは既存の公開拒否。
 * @security 内部の保存本文・Path・Authorityを返さない。
 */
export function readRecovery(
  request: RecoveryRequest,
  context: ExecutionContext,
  signal: AbortSignal,
): RecoveryObservation {
  const id = recoveryReference(request);
  const { environment } = context;
  const directory = executionRoot({ environment });
  return readRecordedRecovery(
    id,
    environment,
    executionSignal(signal),
    directory,
  );
}

/** 現在の保存記録の照会結果。実資源の観測・回復完了とは独立している。 */
export type { RecoveryObservation } from "./lifecycle/query.ts";

/**
 * 診断だけか、明示した隔離確認を含むかを指定する。
 * @responsibility 修復・再起動・認証・AI依頼を診断へ混入しない。
 * @trace ARCH-000004
 * @shape 任意のactiveIsolationだけ。
 * @invariant 診断成功を実Providerの利用可能性とみなさない。
 * @boundary 正式操作と既存診断Owner。
 * @security Rootは別の検証済みContextで渡す。
 * @compatibility 既存診断の意味と結果を維持する。
 */
export type EnvironmentRequest = Readonly<{ activeIsolation?: boolean }>;

/**
 * 公開回復要求から参照だけを安全に取り出す。
 * @responsibility accessor・Proxy・余分なfieldを実処置より前に拒否する。
 * @trace ARCH-000004
 * @input request: 未信頼要求。
 * @returns boundedな元参照。
 * @precondition 対象所有権は後続Ownerが再確認する。
 * @postcondition 入力のgetterを呼ばない。
 * @effect N/A: 値検査だけ。
 * @failure 不正要求は固定Errorで停止。
 * @invariant 形式受理を回復権限としない。
 * @boundary 公開DTOと既存回復Owner。
 * @security 本文やPathを解釈しない。
 * @concurrency 同期処理。
 */
function recoveryReference(request: RecoveryRequest): string {
  const value = snapshotPlainRecord(request, new Set(["recoveryId"]));
  if (
    !value ||
    typeof value.recoveryId !== "string" ||
    value.recoveryId.length === 0 ||
    value.recoveryId.length > 4096 ||
    /[\u0000-\u001f\u007f]/u.test(value.recoveryId)
  )
    throw new Error("coordinator_recovery_request_invalid");
  return value.recoveryId;
}

/**
 * 呼出し元が渡した検証済みRootを確認する。
 * @responsibility Source側の権限型を任意Path入力へ置き換えない。
 * @trace ARCH-000004
 * @input context: 信頼したSurfaceのContext。
 * @returns 現在の検証済みRoot。
 * @precondition Context自体はHTTP／JSONから生成しない。
 * @postcondition 不明な権限を後続へ渡さない。
 * @effect 既存Root検証だけ。
 * @failure 不明は固定Errorで停止。
 * @invariant 新しいAuthorityを生成しない。
 * @boundary 正式APIとリポジトリ環境。
 * @security Rootは内部接続だけに使用し結果へ含めない。
 * @concurrency 実処置前後の再検査は実Ownerが維持する。
 */
function executionRoot(context: ExecutionContext): string {
  const root = observeEnvironmentRoot(context.environment);
  if (root === null) throw new Error("coordinator_execution_context_invalid");
  return root;
}

/**
 * 実効果を発行する前に組込み取消Signalのbrandを確認する。
 * @responsibility 偽Signalとaccessorを未取消へ丸めない。
 * @trace ARCH-000004
 * @input signal: 呼出し元の取消Signal。
 * @returns 同じSignal。
 * @precondition 取消済みの処置は実Ownerが既存の結果へ投影する。
 * @postcondition 不正Signalでは下位を呼ばない。
 * @effect N/A: 値検査だけ。
 * @failure 不正は固定Errorで停止。
 * @invariant 新しい取消Ownerを作らない。
 * @boundary 公開APIと既存実行Owner。
 * @security getter／Proxyを実行しない。
 * @concurrency 同じ組込みSignalを後続へ渡す。
 */
function executionSignal(signal: AbortSignal): AbortSignal {
  if (signal === undefined || readExecutionCancellation(signal) === null)
    throw new Error("coordinator_execution_signal_invalid");
  return signal;
}

/**
 * 現在Rootの診断と分割保存の準備状態を観測する。
 * @responsibility 診断と分割保存の観測を同じRootへ結合する。
 * @trace ARCH-000004
 * @input request: 隔離確認の明示指定、context: 検証済みRoot。
 * @returns 既存診断と分割保存の準備状態。個別Taskの受付・資源の不存在は保証しない。
 * @precondition activeIsolationは別途許可された場合だけtrueにする。
 * @postcondition 診断だけで修復・再起動・Provider依頼を発行しない。
 * @effect 一時Operation領域とCommand／Git観測。隔離指定時だけ既存の限定試験。
 * @failure 不正要求・Root不明は開始前停止。清掃不明は既存報告に保持する。
 * @invariant passive診断を厳密なEffect 0と表示しない。
 * @boundary 正式操作と既存診断／受付観測Owner。
 * @security 秘密値を取得・複製しない。
 * @concurrency 同じ診断Ownerの完了と終了整理を待機してから結果を返す。
 */
export async function diagnoseEnvironment(
  request: EnvironmentRequest,
  context: ExecutionContext,
  signal?: AbortSignal,
): EnvironmentResult {
  const value =
    snapshotPlainRecord(request, new Set(["activeIsolation"])) ??
    snapshotPlainRecord(request, new Set());
  if (
    !value ||
    (value.activeIsolation !== undefined &&
      typeof value.activeIsolation !== "boolean")
  )
    throw new Error("doctor_options_invalid");
  const root = executionRoot(context);
  if (signal !== undefined) executionSignal(signal);
  const repository = borrowCoordinatorRecoveryRepository(
    context.environment,
    root,
  );
  return Object.freeze({
    ...(await runDoctor(
      {
        activeIsolation: value.activeIsolation ?? false,
        cwd: root,
      },
      context.environment,
      signal,
    )),
    dockerTaskRecovery: inspectWorkStorageAdmission(repository),
  });
}

/**
 * 元参照と現在Rootに限定して正式回復を再入場する。
 * @responsibility 種類別の対象・処置判断を既存実行Ownerへ渡す。
 * @trace ARCH-000004
 * @input request: 元参照、context: 現在Root、signal: 取消。
 * @returns 元参照を保持した回復結果。
 * @precondition 呼出し元が今回の回復を明示許可している。
 * @postcondition 新しいTaskやProvider依頼を作らない。
 * @effect 既存回復の観測・保存・exact対象回収だけ。
 * @failure 相関不明・取消・回収不明は既存結果に保持する。
 * @invariant 再起動を通常回復へ暗黙追加しない。
 * @boundary 正式APIと既存回復Owner。
 * @security 内部の相関Rootを公開しない。
 * @concurrency 同じSignalと元Ownerのjoinを維持する。
 */
export function recoverExecution(
  request: RecoveryRequest,
  context: ExecutionContext,
  signal: AbortSignal,
): Promise<RecoveryResult> {
  const id = recoveryReference(request);
  const { environment } = context;
  const directory = executionRoot({ environment });
  return resumeWorkRecovery(
    id,
    environment,
    executionSignal(signal),
    directory,
  );
}

/** 直接作業領域の途中初期化だけを、現在のローカル回復先で処置する。 @trace ARCH-000004 */
export function finishDirectInitialization(
  context: ExecutionContext,
  signal: AbortSignal,
) {
  executionSignal(signal);
  const { environment } = context;
  const directory = executionRoot({ environment });
  const operations = readRepositoryEnvironment(environment);
  const placement =
    operations?.directory === directory ? operations.observePlacement() : null;
  const input =
    placement !== null &&
    placement.directory === directory &&
    !placement.linked &&
    recoveryStorageInput(
      borrowCoordinatorRecoveryRepository(environment, directory),
    );
  const recovered = recoverDirectWorkInitialization(
    input && {
      ...input,
      revalidate: () =>
        readExecutionCancellation(signal) === false && input.revalidate(),
    },
  );
  return {
    status: recovered.status === "ready" ? "recovered" : recovered.status,
    ...(recovered.status === "unconfirmed" &&
      recovered.reference && {
        lockGeneration: recovered.reference.generation,
      }),
    reason:
      recovered.status === "ready"
        ? "direct_initialization_recovered"
        : recovered.status === "blocked"
          ? "direct_initialization_not_recoverable"
          : "direct_initialization_unconfirmed",
  } as const;
}

/**
 * 元Task回復参照へ結合したDocker再起動を明示実行する。
 * @responsibility 既存の範囲照合・再起動・settleを同じOwnerへ渡す。
 * @trace ARCH-000004
 * @input request: exact参照、context: 現在Root、signal: 取消。
 * @returns 再起動とTask回復の完了を分離した既存結果。
 * @precondition 他Docker作業への影響を含め今回の再起動が許可済みである。
 * @postcondition 新しいProvider依頼や永続データ削除を追加しない。
 * @effect 既存の検証付きDocker再起動と記録。
 * @failure 対象・範囲・取消・終了不明は元結果に保持する。
 * @invariant 再起動成功をTask回復成功と同一視しない。
 * @boundary 正式操作と既存再起動Owner。
 * @security Rootや再起動Authorityを結果へ公開しない。
 * @concurrency 同じSignalと既存の排他を維持する。
 */
export function restartDockerForRecovery(
  request: RecoveryRequest,
  context: ExecutionContext,
  signal: AbortSignal,
) {
  const id = recoveryReference(request);
  const { environment } = context;
  const directory = executionRoot({ environment });
  return executeDockerRestartForRecovery(
    id,
    executionSignal(signal),
    environment,
    directory,
  );
}

/**
 * 明示したDocker Runtime修復を既存Ownerで実行する。
 * @responsibility 新規又は元参照の修復を固定purposeで接続する。
 * @trace ARCH-000004
 * @input request: 元参照又は新規null、context: 現在Root、signal: 取消。
 * @returns 修復・保存・回収を分離した既存結果。
 * @precondition 今回の修復が明示許可済みである。
 * @postcondition 通常Taskへ自動修復を追加しない。
 * @effect 既存の使い捨てRuntime修復と記録だけ。
 * @failure 観測不能・処置不明は元参照を保持する。
 * @invariant 保持判断へpurposeを暗黙切替しない。
 * @boundary 正式操作と修復Owner。
 * @security 内部Root・checkpointを新たに公開しない。
 * @concurrency 既存排他と同じSignalを用いる。
 */
export async function repairDockerRuntime(
  request: RecoveryRequest | null,
  context: ExecutionContext,
  signal: AbortSignal,
): Promise<DockerRepairResult> {
  const id = request === null ? null : recoveryReference(request);
  const { environment } = context;
  const directory = executionRoot({ environment });
  return projectDockerRepairObservation(
    await executeDockerRepair(
      environment,
      executionSignal(signal),
      id,
      "repair",
      directory,
    ),
    id,
  );
}

/**
 * 元の修復退避物を調査用に明示保持する。
 * @responsibility 保持を回収完了や削除許可と区別する。
 * @trace ARCH-000004
 * @input request: 元修復参照、context: 現在Root、signal: 取消。
 * @returns 期限と保存・完了を分離した既存結果。
 * @precondition 今回の保持判断が明示済みである。
 * @postcondition 新規の修復・新しい保持Registryを作らない。
 * @effect 同じ修復Ownerの既存保持記録だけ。
 * @failure 不正・別参照・観測不能ではOwnerが停止する。
 * @invariant 既定7日と既存の再確認条件を変更しない。
 * @boundary 正式操作と既存保持Owner。
 * @security 保持物の内部Pathを新たに公開しない。
 * @concurrency 同じSignalと保存排他を維持する。
 */
export async function retainRepair(
  request: RecoveryRequest,
  context: ExecutionContext,
  signal: AbortSignal,
) {
  const id = recoveryReference(request);
  const { environment } = context;
  const directory = executionRoot({ environment });
  return projectDockerRepairObservation(
    await executeDockerRepair(
      environment,
      executionSignal(signal),
      id,
      "retain",
      directory,
    ),
    id,
  );
}

/**
 * 正式認証操作の完了・不明・回収を識別する結果。
 * @responsibility 実Ownerの固定結果を新しい万能Envelopeへ変換しない。
 * @trace ARCH-000004
 * @shape 認証状態、固定理由と回収確認。
 * @invariant 表示・認証確認・cleanupを同一視しない。
 * @boundary 正式認証APIと利用側。
 * @security 秘密値・Provider Homeを含めない。
 * @compatibility 保存・通信Schemaから独立した公開型。
 */
export type { AuthenticationResult } from "./lifecycle/authentication.ts";
export { PROVIDER_AUTHENTICATION_INPUT_NOTICE } from "./lifecycle/authentication.ts";
export {
  classifyDoctorOperationInitializationFailure,
  createCoordinatorDiagnosticSink,
  recoverInterruptedWorkResources,
} from "./lifecycle/environment.ts";

/**
 * 公開診断の既存観測結果。
 * @responsibility 現在診断と回復受付を同じ型で提供する。
 * @trace ARCH-000004
 * @shape 診断報告と分割保存の準備状態を合わせた読取り専用の結果。
 * @invariant 診断結果から修復・実行Authorityを生成しない。
 * @boundary 診断表示と実行Owner。
 * @security 生出力・秘密値を含めない。
 * @compatibility 内部の保存型は公開しない。
 */
export type EnvironmentResult = Promise<
  Readonly<DoctorReport & { dockerTaskRecovery: WorkStorageAdmission }>
>;

/**
 * 公開回復の元参照と処置結果。
 * @responsibility 種類別の完了条件を一つのsuccessへ畳まない。
 * @trace ARCH-000004
 * @shape 元参照・固定理由と各Ownerの確認値。
 * @invariant 回収不明を成功化しない。
 * @boundary 回復Ownerと利用側。
 * @security Root・Authorityを含めない。
 * @compatibility 旧参照の意味を変更しない。
 */
/**
 * 公開修復の縮約した観測結果。
 * @responsibility 内部publication等を公開せず既存確認値を保持する。
 * @trace ARCH-000004
 * @shape 状態・元参照・保持期限・保存・回収確認。
 * @invariant 修復、保持、保存、回収の共同条件を省略しない。
 * @boundary 修復Ownerと利用側。
 * @security 内部Rootやcheckpointを含めない。
 * @compatibility CLIと同じ固定fieldだけ。
 */
export type {
  DockerRepairResult,
  RecoveryResult,
} from "./lifecycle/environment.ts";
