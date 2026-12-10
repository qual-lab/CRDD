/**
 * Coordinatorの正式操作・公開DTOだけを提供するPackage入口。
 * @packageDocumentation
 * @responsibility 正式操作とDomain所有の公開値契約を明示的に公開する。
 * @trace ARCH-000004
 * @boundary Workbench・MCP等の利用側と正式API。
 * @security 内部Storage・Authority・Factoryを公開しない。
 */

export {
  type AuthenticationRequest,
  type AuthenticationResult,
  authenticateProvider,
  createRepositoryWorkDefinition,
  type DockerRepairResult,
  deleteRepositoryWorkDefinition,
  diagnoseEnvironment,
  evaluateWorkspaceHead,
  type EnvironmentRequest,
  type EnvironmentResult,
  type ExecutionContext,
  type ExecutionSelection,
  executeRepositoryWorkDecision,
  getAuthenticationStatus,
  getCapabilities,
  getRepositoryWorkDefinition,
  getRepositoryWorkObjectiveDetail,
  observeExecutionProcess,
  queryActivity,
  type RecoveryObservation,
  type RecoveryRequest,
  type RecoveryResult,
  readRecovery,
  readRepositoryNetworkHosts,
  recoverExecution,
  recoverInterruptedWorkResources,
  repairDockerRuntime,
  restartDockerForRecovery,
  retainRepair,
  updateRepositoryWorkDefinition,
  type WorkAttemptStartResult,
  type WorkAttemptTarget,
  type WorkDecisionOperation,
  type WorkspaceEvaluation,
  type WorkspaceRequesterAuthority,
  type WorkspaceRequesterUnit,
} from "./api.ts";
export {
  resolveExecutionStorageDirectory,
  resolveRepositoryExecutionDataPaths,
} from "./lifecycle/host.ts";
export { parseExecutionActivityObservation } from "./lifecycle/query.ts";
export type {
  ActivityRepository,
  ActivitySource,
  ExecutionActivityEvent,
  ExecutionActivityObservation,
  ExecutionActivityRequest,
} from "./lifecycle/types.ts";
export {
  containsRecognizedSecretMaterial,
  containsRecognizedSecretText,
  deriveCoordinatorRepositoryBindingId,
  snapshotPlainArray,
  snapshotPlainRecord,
  validIdentity,
} from "./lifecycle/validation.ts";
