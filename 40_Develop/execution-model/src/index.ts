/**
 * execution-modelの完成操作と値契約を公開する。
 * @packageDocumentation
 * @responsibility モデル固有の責務だけを公開し、他モデルを再exportしない。
 * @trace ARCH-000008
 * @boundary 他モデルへの直接依存を持たないPackage境界。
 */

export {
  applyResourceCleanup,
  applyResourceEvent,
} from "./attempt/transition.ts";
export type {
  ExecutionOperationRecord,
  OperationRecord,
  OperationResources,
  RepairCheckpoint,
  RepairOperationRecord,
  RepairSaveRequest,
  RestartCheckpoint,
} from "./attempt/types.ts";
export { dockerProcessControllerPublicCompletionReasons } from "./attempt/types.ts";
export {
  isRepairCheckpointSettled,
  isRepairDisposalSettled,
  parseDockerTaskRecoveryId,
  validateResourceBook,
} from "./attempt/validation.ts";
export {
  createLocalPrincipalId,
  isPrincipalId,
  isResourceId,
} from "./identity/validation.ts";
export type { RecordVersion } from "./record/types.ts";
export type {
  ExecutionSelection,
  TaskExecutionSelections,
} from "./selection.ts";
export { ExecutionStorageBlockedError } from "./storage/blocked-error.ts";
export { readExecutionStorageBinding } from "./storage/lock.ts";
export {
  admitAuthorizedWorkAttempt,
  advanceAuthorizedWorkObjective,
  applyAuthorizedWorkContinuationDecision,
  cancelAuthorizedWorkAttempt,
  endAuthorizedWorkObjective,
  publishPausedWorkReviewDecision,
  readAuthorizedWorkAttempt,
  readAuthorizedWorkAttemptDetail,
  readLatestAuthorizedWorkAttempt,
  readLatestAuthorizedWorkAttemptDetail,
  readLocalTaskRequestAttempt,
  redeliverAuthorizedWorkAttempt,
  registerAuthorizedWorkDecision,
  resumeAuthorizedWorkObjective,
  resumeAuthorizedWorkObjectiveAttempt,
  setAuthorizedWorkObjectivePaused,
  type WorkAttemptRequest,
  type WorkAttemptReviewDetails,
  type WorkDecisionResume,
} from "./work/admission.ts";
export {
  answerAuthorizedWorkDecision,
  applyAuthorizedWorkAcceptanceDecision,
  closeAuthorizedWorkDecision,
  listAuthorizedWorkDecisions,
  readAuthorizedWorkDecision,
  readAuthorizedWorkObjectiveAcceptance,
  type WorkDecision,
  type WorkDecisionListQuery,
} from "./work/decision.ts";
export {
  createAuthorizedWorkDefinition,
  createAuthorizedWorkWorkspace,
  deleteAuthorizedWorkDefinition,
  listAuthorizedWorkTasks,
  prepareWorkMaintenanceStorage,
  readAuthorizedWorkDefinition,
  readWorkWriteRecovery,
  updateAuthorizedWorkDefinition,
  type WorkDefinitionContent,
  type WorkTaskPage,
} from "./work/definition.ts";
export {
  completeDockerOperationRecord,
  confirmWorkDockerUnissuedPhase,
  confirmWorkHostWithoutDockerIntent,
  type DockerOperationCheckpoint,
  inspectWorkDockerRestartScope,
  observeDockerOperationRecord,
  observeDockerOperationUncertainty,
  observeDockerSettlement,
  planWorkDockerRecovery,
  prepareDockerSettlement,
  readWorkDockerRecovery,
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
} from "./work/docker-home.ts";
export {
  observeWorkDockerRepairUncertainty,
  readWorkDockerRepair,
  readWorkDockerRepairRecovery,
  resumeWorkDockerRepair,
  saveWorkDockerRepair,
} from "./work/docker-repair.ts";
export {
  observeWorkHandoffUncertainty,
  prepareAuthorizedWorkHandoff,
  type WorkHandoffAccess,
  type WorkObjectiveTarget,
} from "./work/handoff.ts";
export {
  observeWorkHostRecord,
  observeWorkHostRecordUncertainty,
  readWorkHostRecovery,
  resumeWorkHostTerminalRecord,
  saveWorkHostRecord,
} from "./work/host-record.ts";
export {
  type CaptureWorkAttemptProcess,
  classifyWorkProcess,
  sameWorkAttemptProcess,
  type WorkAttemptProcess,
} from "./work/identity.ts";
export {
  settleInterruptedWorkAttemptRecovery,
  settleWorkDockerRecovery,
} from "./work/lifecycle.ts";
export {
  listAuthorizedWorkObjectives,
  readAuthorizedWorkObjectiveContinuation,
  readAuthorizedWorkObjectiveDetail,
  readAuthorizedWorkObjectiveProgress,
  readAuthorizedWorkObjectiveResumeTarget,
  type WorkAttemptCompletion,
  type WorkObjectiveContinuation,
  type WorkObjectivePage,
  type WorkObjectiveProgress,
} from "./work/objective.ts";
export type { ObjectiveCoordination } from "./work/storage.ts";
export {
  deleteAuthorizedWorkWorkspace,
  isWorkspaceDisplayName,
  listAuthorizedWorkspaces,
  observeAuthorizedWorkspaceRegistration,
  observeWorkMaintenanceStorage,
  observeWorkRecoveryReadLocks,
  observeWorkWorkspaceMutationUncertainty,
  recoverDirectWorkInitialization,
  renameAuthorizedWorkWorkspace,
  runAuthorizedWorkWorkspaceMutation,
  scanWorkAttemptProcesses,
} from "./work/storage.ts";
export { retireCompletedWorkRecords } from "./work/technical-retention.ts";
