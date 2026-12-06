/**
 * 実行依頼・技術準備・回復・保存Context・状態照会の共有型と固定語彙を定義する。
 * @packageDocumentation
 * @responsibility 共有型と副作用のない固定語彙を所有し、保存、資源、技術実行を発行しない。
 * @trace ARCH-000004
 * @trace ARCH-000008
 * @trace ARCH-000015
 * @boundary Coordinator内の実行ライフサイクル。
 */

import type { Provider } from "@qual-lab/crdd-ai-adapter";
import type { AiSelectionChoice } from "@qual-lab/crdd-configuration-model";
import type { ExecutionSelection } from "@qual-lab/crdd-execution-model";
import type {
  Executor,
  ExecutorRequest,
  RecordProjection,
} from "@qual-lab/crdd-executor";
import type { Repository } from "@qual-lab/crdd-version-control";

/**
 * 単発Taskを実行する要求の入力。
 * @responsibility 作業領域とTask定義に変換する要求の形を示す。
 * @trace ARCH-000004
 * @shape 固定Context参照、作業指示、対象Workspaceと編集対象。
 * @invariant 本人とリポジトリの認可は入力とは別に行う。
 * @boundary CLI入力から単発Taskの受付。
 * @security 作業指示を診断出力に含めない。
 * @compatibility 選定の明示指定は分割保存のCLI受付で拒否する。
 */
export type TaskRunRequest = Readonly<{
  requestId: string;
  mode: "workspace_edit";
  workType: string | null;
  choice?: AiSelectionChoice;
  prompt: string;
  contextReferences: readonly string[];
  allowedPaths: readonly string[];
  workspaceId: string | null;
}>;

/**
 * Task Attemptが借用する対象の値を表す。
 * @responsibility 所属Root、実行先、期待改訂を同じ入力として扱う。
 * @trace ARCH-000004
 * @shape Workspace IDは非Authorityの相関値。TreeとGitの同一性は技術入口で検査する。
 * @invariant PathやIDだけでは実行許可にならない。
 * @boundary Coordinator内部のAttempt受付。
 * @security 外部へHost Pathを返さない。
 * @compatibility 旧複製入口とは区別する。
 */
export type BorrowedExecutionTarget = Readonly<{
  workspaceId: string | null;
  ownerRepositoryRoot: string;
  executionTree: string;
  baseCommit: string | null;
  head: string | null;
}>;

/**
 * 一Repositoryの読取り入力。
 * @responsibility 呼出側が今回認可したIdentityと技術的Root能力を保持する。
 * @trace ARCH-000004
 * @shape 宣言したPropertyだけを表す。
 * @invariant 内容認可や実行Authorityを生成しない。
 * @boundary 活動Ownerと信頼した同Process Consumer。
 * @security 公開観測へRoot・秘密値を含めない。
 * @compatibility 移管後の活動契約のみを扱う。
 */
export type ActivityRepository = Readonly<{
  projectId: string;
  repositoryId: string;
  root: Repository;
}>;

/**
 * 一Repositoryの観測出所。
 * @responsibility 対象Projectの保存済み改訂を示す。現在のHEADや実行可否は示さない。
 * @trace ARCH-000004
 * @shape 宣言したPropertyだけを表す。
 * @invariant 内容認可や実行Authorityを生成しない。
 * @boundary 活動Ownerと信頼した同Process Consumer。
 * @security 公開観測へRoot・秘密値を含めない。
 * @compatibility 移管後の活動契約のみを扱う。
 */
export type ActivitySource = Readonly<{
  repositoryId: string;
}>;

/**
 * 活動へ投影する一実行Event。
 * @responsibility Execution Intelligenceの非秘密要約とRepository出所を保持する。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @shape 宣言したPropertyだけを表す。
 * @invariant 内容認可や実行Authorityを生成しない。
 * @boundary 活動Ownerと信頼した同Process Consumer。
 * @security 公開観測へRoot・秘密値を含めない。
 * @compatibility 移管後の活動契約のみを扱う。
 */
export type ExecutionActivityEvent = Readonly<{
  repositoryId: string;
  eventId: string;
  occurredAt: string;
  objectiveId: string | null;
  taskId: string;
  attemptId: string;
  status: "completed" | "blocked" | "cancelled" | "unknown";
  reason: string;
  cleanupConfirmed: boolean;
  manualRecoveryRequired: boolean;
}>;

/**
 * 一要求の閉じた活動観測。
 * @responsibility 履歴の観測結果と出所を固定する。
 * @trace ARCH-000004
 * @shape 宣言したPropertyだけを表す。
 * @invariant 内容認可や実行Authorityを生成しない。
 * @boundary 活動Ownerと信頼した同Process Consumer。
 * @security 公開観測へRoot・秘密値を含めない。
 * @compatibility 移管後の活動契約のみを扱う。
 */
export type ExecutionActivityObservation = Readonly<{
  projectId: string;
  sources: readonly ActivitySource[];
  eventState: "observed" | "unknown";
  eventReason: string;
  events: readonly ExecutionActivityEvent[];
  eventContinuation: string | null;
}>;

/**
 * 認可済み活動取得の入力。
 * @responsibility 同じProjectの全許可対象とページ要求を一回へ結合する。
 * @trace ARCH-000004
 * @shape 宣言したPropertyだけを表す。
 * @invariant 内容認可や実行Authorityを生成しない。
 * @boundary 活動Ownerと信頼した同Process Consumer。
 * @security 公開観測へRoot・秘密値を含めない。
 * @compatibility 移管後の活動契約のみを扱う。
 */
export type ExecutionActivityRequest = Readonly<{
  projectId: string;
  repositories: readonly ActivityRepository[];
  limit: number;
  cursor?: string;
}>;

/**
 * 準備Ownerが照合した操作とMountの値契約。
 *
 * @responsibility 操作Identityと固定Mount対応を保持する。
 * @trace ARCH-000015
 * @shape operationId、workspaceとtmpの借用Path。
 * @invariant 同じ操作へ結合した値だけを後続へ渡す。
 * @boundary Mount照合Ownerと共通準備の間。
 * @security Pathを公開結果へ含めない。
 * @compatibility 既存OperationBindingの形を維持する。
 */
export type AttemptBinding = Readonly<{
  operationId: string;
  mounts: Readonly<{ workspace: string; tmp: string }>;
  workspaceProtection?: Readonly<{
    gitSourcePath: string;
    internalSourcePath: string;
  }>;
}>;

/** 上位のNode観測で確定した非秘密のHome実体。許可tokenではない。 */
export type ProviderHome = Readonly<{
  provider: Provider;
  providerHomeSourcePath: string;
  providerHomeIdentityHash: string;
  stableLogicalHomeBindingHash: string;
}>;

/**
 * Taskの実行準備に必要な入力。
 * @responsibility Taskの実行指示を準備入口へ渡す。Doctorの隔離Probeはここを使わない。
 * @trace ARCH-000015
 * @invariant 不透明参照をAuthorityへ変換せず、元Ownerの検証を維持する。
 */
export type PreparationInput = Readonly<{
  managementCapability: unknown;
  mountCapability: unknown;
  providerHome: ProviderHome;
  taskAttempt: number;
  recoveryCorrelationId: unknown;
  consumer: unknown;
  purpose: "task";
  packetCapability: unknown;
  packetRef: string;
}>;

/**
 * 準備の成功又は拒否を表す。PreparedAttemptは成功部分だけを表す。
 * @responsibility 既存の準備成功型と拒否型を判別可能なunionで再利用する。
 * @trace ARCH-000015
 * @invariant preparedを実行完了へ昇格しない。
 */
export type PreparationResult<P extends Provider = Provider> =
  | PreparedAttempt<P>
  | PreparationFailure;

/**
 * 実行前の準備拒否を表す。
 * @responsibility 未発行の参照とEffectをnull／falseで明示する。
 * @trace ARCH-000015
 * @invariant 拒否結果を実行済みや回収済みの証拠へ変換しない。
 */
export type PreparationFailure = Readonly<{
  status: "blocked";
  reason: string;
  plan: null;
  operationId: null;
  dockerEffectIssued: false;
  filesystemEffectIssued: false;
  networkEffectIssued: false;
  processEffectIssued: false;
  providerRequestIssued: false;
  operationCapabilityIssued: false;
  hostPathReported: false;
  proxyCredentialReported: false;
}>;

/**
 * Providerで識別する準備済みDocker計画を定義する。
 *
 * @responsibility 操作・Home・Packet・Modelと実行コマンドの相関を一つの型Ownerへまとめる。
 * @trace ARCH-000015
 * @shape 共通計画fieldとProvider別購読種別、Claudeだけの作業量。
 * @invariant CodexへClaude作業量を追加せず、準備成立と実行成功を区別する。
 * @boundary CoordinatorのDocker準備・計画・Lifecycleの型境界。
 * @security Capability、PathとProvider入力を公開・永続化する権限を持たない。
 * @compatibility 既存Provider別のfield有無と具体型を保持する。
 */
export type RecoveryPlan = RecordProjection<"attempt"> &
  ExecutorRequest<"attempt">["target"] &
  Readonly<{
    provider: Provider;
    executionSelection: ExecutionSelection;
    executor: Executor<"attempt">;
    additionalHosts: readonly string[] | null;
    taskRole: "executor" | "reviewer" | null;
    taskWorkload?: unknown;
    adviceAllowedReferences?: readonly string[] | null;
    taskAttempt: number;
    taskPacketRef: string | null;
    taskPacketHash: string | null;
    advicePacketRef?: string | null;
    advicePacketHash?: string | null;
    consumer: "coordinator_cli" | "workbench" | "coordinator";
    recoveryCorrelationId?: string | null;
  }>;

/** Mount相関を付加したProvider別の準備済み計画。 */
export type PreparedAttemptPlan<P extends Provider> = Readonly<
  Omit<
    RecoveryPlan,
    | "provider"
    | "subscriptionOffering"
    | "taskWorkload"
    | "recoveryCorrelationId"
    | "advicePacketRef"
    | "advicePacketHash"
    | "adviceAllowedReferences"
  > & {
    provider: P;
    subscriptionOffering: P extends "codex"
      ? "chatgpt_subscription_oauth"
      : "claude_max";
    recoveryCorrelationId: string | null;
  }
> &
  (P extends "claude" ? Readonly<{ taskWorkload: unknown }> : unknown);

/**
 * 共通実行計画へ渡す消費済みTaskの値契約。
 *
 * @responsibility 操作・役割・Packet参照とstdin専用入力を保持する。
 * @trace ARCH-000015
 * @shape 操作ID、Packet参照・Hash、実行役割、Promptと任意のClaude仕事量。
 * @invariant Taskの実行指示を他用途の計画へ変換しない。
 * @boundary Task Packet OwnerとCoordinatorの実行計画構築の間。
 * @security Promptをcommand引数や公開結果へ移さない。
 * @compatibility 既存両Providerの消費済みTaskから使用fieldを受け取る。
 */
export type TaskPacket = Readonly<{
  additionalHosts: readonly string[];
  operationId: string;
  taskPacketRef: string;
  taskRole: "executor" | "reviewer";
  reviewerReadProjection?: Readonly<{
    candidateSnapshotId: string;
    workspaceReview?: true;
  }> | null;
  taskAttempt: number;
  executionSelection: ExecutionSelection;
  taskWorkload?: unknown;
  taskPacketHash: string;
  prompt: string;
  promptTransport: "provider_stdin_only";
}>;

/**
 * Providerごとの消費済みTask Packetを定義する。
 *
 * @responsibility stdin専用本文とProvider固有作業量の既存field有無を保持する。
 * @trace ARCH-000015
 * @shape 共通PacketとClaudeだけに必要なtaskWorkload。
 * @invariant 同じ操作・役割のPacket以外へ付け替えない。
 * @boundary CoordinatorのDocker準備・計画・Lifecycleの型境界。
 * @security Capability、PathとProvider入力を公開・永続化する権限を持たない。
 * @compatibility 既存Provider別のfield有無と具体型を保持する。
 */
export type ConsumedTaskPacket<P extends Provider> = Omit<
  TaskPacket,
  "taskWorkload"
> &
  (P extends "claude" ? Readonly<{ taskWorkload: unknown }> : unknown);

/**
 * 同じCoordinator内の開始Ownerへ渡す準備結果を定義する。
 *
 * @responsibility 準備成立と実行開始・終了を区別する。
 * @trace ARCH-000015
 * @shape 同じ操作・Home・完全選定の計画とEffect前の表示値。Claudeだけに作業量を持つ。
 * @invariant preparedをProvider実行完了へ読み替えない。
 * @boundary 同期準備と既存利用側の結果境界。
 * @security 内部計画を外部の応答や保存診断へ複製しない。
 * @compatibility Provider別結果のfield有無と値を維持する。
 */
export type PreparedAttempt<P extends Provider = Provider> = Readonly<{
  status: "prepared";
  reason: string;
  plan: PreparedAttemptPlan<P>;
  operationId: string;
  dockerEffectIssued: false;
  filesystemEffectIssued: false;
  networkEffectIssued: false;
  processEffectIssued: false;
  providerRequestIssued: false;
  operationCapabilityIssued: false;
  hostPathReported: false;
  proxyCredentialReported: false;
}> &
  (P extends "claude" ? Readonly<{ taskWorkload: unknown }> : unknown);
