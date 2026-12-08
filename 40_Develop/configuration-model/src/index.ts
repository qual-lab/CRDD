/**
 * configuration-modelの完成操作と値契約を公開する。
 * @packageDocumentation
 * @responsibility モデル固有の責務だけを公開し、他モデルを再exportしない。
 * @trace ARCH-000008
 * @boundary 他モデルへの直接依存を持たないPackage境界。
 */

export {
  readRepositoryAiSelection,
  saveRepositoryAiSelection,
} from "./ai-selection/crud.ts";
export type {
  AiSelectionCatalog,
  AiSelectionChoice,
  AiSelectionConfig,
  AiSelectionConfigResult,
  AiSelectionReadResult,
  AiSelectionRole,
  AiSelectionSaveResult,
  AiSelectionSnapshot,
} from "./ai-selection/types.ts";
export {
  inspectAiSelectionChoice,
  validateAiSelectionConfig,
} from "./ai-selection/validation.ts";
export {
  EXTERNAL_SEND_POLICY_RELATIVE_PATH,
  REPOSITORY_MANIFEST_RELATIVE_PATH,
  readRepositoryManifest,
} from "./manifest/crud.ts";
export type {
  RepositoryManifest,
  RepositoryManifestReadResult,
} from "./manifest/types.ts";
export { readNetworkPolicy } from "./network-policy/crud.ts";
export type {
  NetworkPolicy,
  NetworkPolicyReadResult,
} from "./network-policy/types.ts";
export {
  readCoordinatorConfig,
  readExecutionIntelligenceConfig,
} from "./tool-settings/crud.ts";
export type {
  CoordinatorConfig,
  ExecutionIntelligenceConfig,
  ToolSettingsReadResult,
} from "./tool-settings/types.ts";
