/**
 * execution-modelの完成操作と値契約を公開する。
 * @packageDocumentation
 * @responsibility モデル固有の責務だけを公開し、他モデルを再exportしない。
 * @trace ARCH-000008
 * @boundary 他モデルへの直接依存を持たないPackage境界。
 */

export {
  applyAuthorizedWorkDecision,
  type WorkDecisionResume,
} from "./attempt/continuation.ts";
export {
  admitAuthorizedWorkAttempt,
  cancelAuthorizedWorkAttempt,
  type WorkAttemptRequest,
} from "./attempt/crud.ts";
export {
  isWorkAttemptWaitingReason,
  prepareAuthorizedWorkHandoff,
  readWorkDispatchHead,
  type WorkAttemptQueueWait,
  type WorkAttemptWaitingReason,
  type WorkDispatchHead,
  type WorkHandoffAccess,
  type WorkObjectiveTarget,
} from "./attempt/handoff.ts";
export {
  readWorkInterruptionTarget,
  reconcileInterruptedWorkLaunch,
  type WorkInterruptionCleanup,
  type WorkInterruptionTarget,
} from "./attempt/interruption.ts";
export {
  type CaptureWorkRecoveryReference,
  scanOwnedWorkLaunches,
  scanWorkAttemptProcesses,
} from "./attempt/observation.ts";
export {
  readWorkAttemptDetail,
  readWorkAttemptState,
  type WorkAttemptReviewDetails,
} from "./attempt/query.ts";
export {
  settleInterruptedWorkAttemptRecovery,
  settleWorkDockerRecovery,
} from "./attempt/settlement.ts";
export { classifyWorkProcess } from "./attempt/transition.ts";
export type { WorkRequester } from "./attempt/types.ts";
export {
  answerAuthorizedWorkDecision,
  closeAuthorizedWorkDecision,
  listAuthorizedWorkDecisions,
  publishPausedWorkReviewDecision,
  readAuthorizedWorkDecision,
  registerAuthorizedWorkDecision,
  type WorkDecision,
  type WorkDecisionListQuery,
} from "./decision/crud.ts";
export {
  createAuthorizedWorkDefinition,
  deleteAuthorizedWorkDefinition,
  readAuthorizedWorkDefinition,
  updateAuthorizedWorkDefinition,
} from "./definition/crud.ts";
export type { WorkDefinitionContent } from "./definition/types.ts";
export {
  containsRecognizedSecretMaterial,
  containsRecognizedSecretPathSegment,
  containsRecognizedSecretScope,
  containsRecognizedSecretText,
} from "./disclosure/secret.ts";
export {
  appendWorkHistory,
  listAuthorizedWorkHistory,
} from "./history/crud.ts";
export {
  WORK_HISTORY_OPERATIONS,
  WORK_HISTORY_OUTCOMES,
} from "./history/types.ts";
export type {
  WorkHistoryAppendResult,
  WorkHistoryEntry,
  WorkHistoryEvent,
  WorkHistoryOperation,
  WorkHistoryOutcome,
  WorkHistoryPage,
  WorkHistoryTarget,
} from "./history/types.ts";
export {
  advanceAuthorizedWorkObjective,
  endAuthorizedWorkObjective,
  prepareAuthorizedWorkObjectiveResume,
  setAuthorizedWorkObjectivePaused,
} from "./objective/control.ts";
export {
  listAuthorizedWorkObjectives,
  readAuthorizedWorkObjectiveContinuation,
  type WorkAttemptCompletion,
  type WorkObjectiveContinuation,
  type WorkObjectivePage,
  type WorkObjectiveProgress,
} from "./objective/coordination.ts";
export {
  readAuthorizedWorkObjectiveDetail,
  readAuthorizedWorkObjectiveProgress,
} from "./objective/query.ts";
export type { ObjectiveCoordination } from "./objective/record.ts";
export { workAttemptExecutionFailureReasons } from "./recovery/completion-reasons.ts";
export {
  completeDockerOperationRecord,
  confirmWorkDockerUnissuedPhase,
  type DockerOperationCheckpoint,
  inspectWorkDockerRestartScope,
  observeDockerOperationRecord,
  observeDockerSettlement,
  planWorkDockerRecovery,
  prepareDockerSettlement,
  readInterruptedWorkDockerReference,
  readWorkDockerRecovery,
  readWorkHostDockerClosure,
  registerDockerOperation,
  resumeWorkDockerResourceRecovery,
  resumeWorkDockerRestartCheckpoint,
  resumeWorkDockerUnissuedRecovery,
  saveDockerOperationCheckpoint,
  saveDockerOperationNotIssued,
  saveVerifiedDockerHomeRelease,
  saveWorkDockerResourceRecovery,
  saveWorkDockerRestartCheckpoint,
  saveWorkDockerUnissuedRecovery,
} from "./recovery/docker-home.ts";
export {
  readWorkDockerRepair,
  readWorkDockerRepairRecovery,
  resumeWorkDockerRepair,
  saveWorkDockerRepair,
} from "./recovery/docker-repair.ts";
export {
  observeWorkHostRecord,
  readWorkHostRecovery,
  resumeWorkHostTerminalRecord,
  saveWorkHostRecord,
} from "./recovery/host-record.ts";
export { retireCompletedWorkRecords } from "./recovery/technical-retention.ts";
export {
  applyResourceCleanup,
  applyResourceEvent,
} from "./recovery/transition.ts";
export type {
  ExecutionOperationRecord,
  OperationRecord,
  OperationResources,
  RepairCheckpoint,
  RepairOperationRecord,
  RepairSaveRequest,
  RestartCheckpoint,
} from "./recovery/types.ts";
export {
  isRepairCheckpointSettled,
  isRepairDisposalSettled,
  parseDockerTaskRecoveryId,
  validateResourceBook,
} from "./recovery/validation.ts";
export { readWorkWriteRecovery } from "./recovery/work-write.ts";
export { ExecutionStorageBlockedError } from "./store/blocked-error.ts";
export { readExecutionStorageBinding } from "./store/lock.ts";
export { observeWorkMaintenanceStorage } from "./store/observation.ts";
export {
  isStorageContention,
  retryWhile,
  STORAGE_CONTENTION,
  waitForWorkTimer,
} from "./store/retry.ts";
export type { RecordVersion } from "./store/value.ts";
export { createLocalPrincipalId, isResourceId } from "./store/value.ts";
export { listAuthorizedWorkTasks, type WorkTaskPage } from "./task/crud.ts";
export type {
  ExecutionSelection,
  TaskExecutionSelections,
} from "./task/selection.ts";
export {
  createAuthorizedWorkWorkspace,
  deleteAuthorizedWorkWorkspace,
  isWorkspaceDisplayName,
  listAuthorizedWorkspaces,
  observeAuthorizedWorkspaceRegistration,
  renameAuthorizedWorkWorkspace,
  runAuthorizedWorkWorkspaceMutation,
} from "./workspace/crud.ts";
export type {
  CaptureWorkAttemptProcess,
  WorkAttemptProcess,
} from "./workspace/identity.ts";
export {
  type OwnedWorkLaunch,
  sameWorkAttemptProcess,
  type WorkServerOwner,
} from "./workspace/identity.ts";
export {
  prepareWorkMaintenanceStorage,
  recoverDirectWorkInitialization,
} from "./workspace/prepare.ts";
