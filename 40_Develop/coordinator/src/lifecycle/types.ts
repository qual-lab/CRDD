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
import type { IsolationSettings } from "@qual-lab/crdd-docker-isolation";
import type { ExecutionSelection } from "@qual-lab/crdd-execution-model";
import type {
  Executor,
  ExecutorRequest,
  RecordProjection,
} from "@qual-lab/crdd-executor";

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
 * Coordinatorが受け取るリポジトリ環境の参照。
 * @responsibility 利用側がVersion Controlから組み立てた観測・読取り操作を、発行元で照合できる不透明な参照として表す。
 * @trace ARCH-000004
 * @shape 中身を持たない参照。操作は発行元の照合を通して読む。
 * @invariant 参照の保持は内容認可や実行Authorityを生成しない。
 * @boundary 利用側の環境準備とCoordinatorの実行・回復・照会。
 * @security 偽造した参照からは操作を取得できない。Root・秘密値を公開しない。
 * @compatibility 旧Version Control参照の直接受取りとは互換がない。
 */
export type RepositoryEnvironment = Readonly<{
  readonly [repositoryEnvironmentBrand]: true;
}>;

declare const repositoryEnvironmentBrand: unique symbol;

/**
 * 正規ディレクトリと連結区分。
 * @responsibility 配置観測の最小の結果を表す。
 * @trace ARCH-000004
 * @shape 正規ディレクトリと、linked worktreeかどうか。
 * @invariant 観測は後続操作の許可にならない。
 * @boundary 環境の観測操作とCoordinator。
 * @security 結果をRepository外へ公開しない。
 * @compatibility Version Controlの配置観測と同じ値を受け取る。
 */
export type RepositoryLocation = Readonly<{
  directory: string;
  linked: boolean;
}>;

/**
 * 配置実体と現在HEADを含む観測。
 * @responsibility 同じ配置から読んだ実体Identityを前後比較できる形で表す。
 * @trace ARCH-000004
 * @shape 配置、実体Identity、HEAD。
 * @invariant 前後比較は呼出し側が各時点で行う。
 * @boundary 環境の観測操作とCoordinator。
 * @security 結果をRepository外へ公開しない。
 * @compatibility Version Controlの配置観測と同じ値を受け取る。
 */
export type RepositoryPlacement = RepositoryLocation &
  Readonly<{
    instanceIdentity: string;
    commonIdentity: string;
    gitDirectoryIdentity: string;
    head: string | null;
  }>;

/**
 * 現在HEADと技術的Identityの観測。
 * @responsibility CoordinatorがRepository結合の固定に使う改訂観測を表す。
 * @trace ARCH-000004
 * @shape Repository Identity、配置形態、HEAD、Object形式。
 * @invariant 観測は実行許可にならない。
 * @boundary 環境の読取り操作とCoordinator。
 * @security Pathを含まない。
 * @compatibility Version Controlの改訂観測と同じ値を受け取る。
 */
export type RepositoryRevision = Readonly<{
  repositoryIdentity: string;
  repositoryInstanceIdentity: string;
  repositoryForm: "primary" | "linked" | "embedded";
  revisionIdentity: string;
  objectFormat: "sha1" | "sha256";
}>;

/**
 * 現在Commit・Treeの完成観測。
 * @responsibility 診断が表示するCommitとTreeのIdentityを表す。
 * @trace ARCH-000004
 * @shape 観測状態、Commit、Tree。
 * @invariant 観測は実行許可にならない。
 * @boundary 環境の読取り操作とCoordinatorの診断。
 * @security Pathを含まない。
 * @compatibility Version Controlの固定改訂観測と同じ値を受け取る。
 */
export type RepositorySnapshot = Readonly<{
  status: "observed";
  revisionIdentity: string;
  snapshotIdentity: string;
}>;

/**
 * 作業領域を使えるかの判定。
 * @responsibility 受付・引渡し・起動直前で同じ配置条件を表す。
 * @trace ARCH-000004
 * @shape 使える配置と再確認操作、又は使えない理由。
 * @invariant 判定は実行許可にならない。再確認は起動直前に呼出し側が行う。
 * @boundary 環境の観測操作とCoordinatorの試行。
 * @security Pathを公開結果へ含めない。
 * @compatibility Version Controlの作業領域配置判定と同じ値を受け取る。
 */
export type RepositoryWorkspaceAssessment =
  | Readonly<{
      status: "ready";
      placement: Readonly<{
        placement: RepositoryPlacement & Readonly<{ head: string }>;
        directoryIsCurrent: () => boolean;
        mergeConflictPaths: readonly string[] | null;
        submodules: readonly Readonly<{
          relativePath: string;
          gitKind: "file" | "directory";
          gitlinkMatches: boolean;
        }>[];
        canStillAdmit: () => boolean;
        canStillLaunch: () => boolean;
      }>;
    }>
  | Readonly<{ status: "blocked"; reason: string }>;

/**
 * Repository Manifestの読取り結果のうち、Coordinatorが使う値。
 * @responsibility 同じ読取りのProject IDと内容Identity、真正不存在、不正・観測不能を区別する。
 * @trace ARCH-000004
 * @shape readyはprojectIdとidentity、missing／blockedは固定reasonだけ。
 * @invariant 観測不能を不存在へ畳まない。読取り成功を実行許可にしない。
 * @boundary 利用側が設定モデルで読み・検査した値とCoordinatorの活動記録。
 * @security Path・生本文・例外を含めない。identityはAuthorityではない。
 * @compatibility 設定モデルのManifest読取りと同じ状態・理由を受け取る。
 */
export type RepositoryManifestRead =
  | Readonly<{ status: "ready"; projectId: string; identity: string }>
  | Readonly<{ status: "missing"; reason: "repository_manifest_missing" }>
  | Readonly<{
      status: "blocked";
      reason: "repository_manifest_invalid" | "repository_manifest_unavailable";
    }>;

/**
 * Repositoryが宣言する追加通信先の読取り結果。
 * @responsibility 有効な追加Hostと、不正・観測不能を区別する。
 * @trace ARCH-000015
 * @shape readyは追加Hostの不変配列、blockedは固定reasonだけ。
 * @invariant 設定Fileの不存在は空配列のreadyとして受け取る。不正を既定値へ畳まない。
 * @boundary 利用側が設定モデルで読み・検査した値とCoordinatorのTask Packet。
 * @security 追加Hostは通信許可ではない。Path・本文を含めない。
 * @compatibility 設定モデルの通信設定読取りと同じ状態・理由を受け取る。
 */
export type RepositoryNetworkPolicyRead =
  | Readonly<{ status: "ready"; allowedHosts: readonly string[] }>
  | Readonly<{
      status: "blocked";
      reason: "network_policy_invalid" | "network_policy_unavailable";
    }>;

/**
 * v0.22の固定した二つの作業上の役割（Taskの編集と独立レビュー）。
 * @responsibility アクセス管理のロールとは異なるAIの担当を表す。
 * @trace ARCH-000004
 * @shape 二つのliteralの和。
 * @invariant ユーザー定義の作業分類を役割へ昇格しない。
 * @boundary Repository設定とTask計画。
 * @security 権限・認証・Tool許可ではない。
 * @compatibility 設定モデルの役割と同じ値を受け取る。
 */
export type AiSelectionRole = "executor" | "independent_reviewer";

/**
 * Repositoryが希望する一つのModelとEffort。
 * @responsibility 技術カタログを参照する値だけを保持する。
 * @trace ARCH-000004
 * @shape Provider、Model識別子、Effort。
 * @invariant 既定値やfallbackを内部に持たない。
 * @boundary 検査済み設定と選定。
 * @security CLI引数・Path・Secretを持たない。
 * @compatibility 設定モデルの選択値と同じ値を受け取る。
 */
export type AiSelectionChoice = Readonly<{
  provider: "codex" | "claude";
  model: string;
  effort: "low" | "medium" | "high" | "xhigh" | "max";
}>;

/**
 * 二役割の既定値と任意分類・分類別上書き。
 * @responsibility 選定が参照する検査済み設定の形を表す。
 * @trace ARCH-000004
 * @shape 役割既定値、分類辞書、部分上書き辞書。版の欄は持たない。
 * @invariant 選定では版の欄を参照しない。
 * @boundary 検査済み設定と選定。
 * @security Authority・認証・外部送信同意を含めない。
 * @compatibility 設定モデルの検査済み設定と同じ値を受け取る。
 */
export type AiSelectionConfig = Readonly<{
  roleDefaults: Readonly<Record<AiSelectionRole, AiSelectionChoice>>;
  workTypes: Readonly<Record<string, Readonly<{ label: string }>>>;
  overrides: Readonly<
    Partial<
      Record<AiSelectionRole, Readonly<Record<string, AiSelectionChoice>>>
    >
  >;
}>;

/**
 * 内容Identityとともに検査済みのRepository設定。
 * @responsibility 二役割の選定が共有する同じ設定断面を表す。
 * @trace ARCH-000004
 * @shape 不変設定と正規化本文SHA-256。
 * @invariant 選定では再検査しない。元入力の後発変更を含めない。
 * @boundary 利用側の設定検査と選定。
 * @security Hashは認可又は署名ではない。
 * @compatibility 設定モデルの検査済み断面と同じ値を受け取る。
 */
export type AiSelectionSnapshot = Readonly<{
  config: AiSelectionConfig;
  identity: string;
}>;

/**
 * AI選択設定の読取り結果。
 * @responsibility 検査済み設定、真正不存在、拒否を区別する。
 * @trace ARCH-000004
 * @shape 状態で絞り込む閉じた結果。
 * @invariant availableだけが設定値を持つ。観測不能を空設定へ変換しない。
 * @boundary 利用側が設定モデルで読み・技術カタログで検査した値と選定。
 * @security Host Path・秘密値なし。
 * @compatibility 設定モデルの読取りと同じ状態・理由を受け取る。
 */
export type AiSelectionRead = Readonly<
  | { status: "available"; snapshot: AiSelectionSnapshot; reason: null }
  | { status: "missing"; snapshot: null; reason: "ai_selection_not_configured" }
  | {
      status: "blocked";
      snapshot: null;
      reason:
        | "ai_selection_boundary_unconfirmed"
        | "ai_selection_file_invalid"
        | "ai_selection_config_invalid"
        | "ai_selection_read_unconfirmed";
    }
>;

/**
 * Execution Intelligenceの履歴保持設定のうち、Coordinatorが使う値。
 * @responsibility 履歴の保持日数だけを表す。
 * @trace ARCH-000004
 * @shape 正の安全な整数の保持日数。
 * @invariant 不正設定を既定値へ畳まない。
 * @boundary 利用側が設定モデルで読んだ値と活動履歴の保存。
 * @security AuthorityやPathを含めない。
 * @compatibility 設定モデルのExecution Intelligence設定と同じ値を受け取る。
 */
export type ExecutionIntelligenceSettings = Readonly<{
  historyRetentionDays: number;
}>;

/**
 * Coordinator独自設定のうち、試行の独立レビューが使う値。
 * @responsibility 一度に許可する是正・再レビューの周回数を表す。
 * @trace ARCH-000004
 * @shape 周回上限。
 * @invariant 試行開始時に一度だけ固定する。
 * @boundary 利用側が設定モデルで読んだ値と試行の独立レビュー。
 * @security AuthorityやPathを含めない。
 * @compatibility 設定モデルのCoordinator設定と同じ値を受け取る。
 */
export type CoordinatorConfig = Readonly<{
  independentReviewRoundLimit: number;
}>;

/**
 * Repository固有のツール設定の読取り結果。
 * @responsibility 設定の観測成功と停止を区別する。
 * @trace ARCH-000004
 * @shape readyはconfig、blockedは固定reason。
 * @invariant blockedは設定値を返さない。不存在だけが既定値を使う。
 * @boundary 利用側が設定モデルで読んだ値とCoordinator。
 * @security 設定本文とPathを失敗理由へ複製しない。
 * @compatibility 設定モデルのツール設定読取りと同じ状態・理由を受け取る。
 */
export type RepositoryToolSettingsRead<Config> =
  | Readonly<{ status: "ready"; config: Config }>
  | Readonly<{ status: "blocked"; reason: "tool_runtime_config_invalid" }>;

/**
 * 利用側が所有する試行の診断先。実行結果や認可を返さない。
 * @responsibility 実行段階と活動記録失敗の通知を区別する。
 * @trace ARCH-000004
 */
export type CoordinatorDiagnosticSink = Readonly<{
  /** 既に機密情報を除いた実行段階の通知を受け取る。 */
  lifecycle(notice: Readonly<Record<string, unknown>>): Promise<unknown>;
  /** 任意の活動記録の失敗だけを受け取る。 */
  activity(notice: Readonly<Record<string, unknown>>): Promise<unknown>;
}>;

/**
 * 出力先を閉じず、所有者が設置した活動記録の監視だけを解除できる通知先。
 * @responsibility 一つの試行取出し役が共有する診断の寿命を明示する。
 * @trace ARCH-000004
 */
export type CoordinatorDiagnosticReporter = Readonly<{
  sink: CoordinatorDiagnosticSink;
  dispose(): void;
}>;

/**
 * リポジトリ環境の観測・読取り操作と任意の診断先。
 * @responsibility 利用側がVersion Controlと設定モデルから組み立てる操作の形を固定する。Version Control・設定モデルの差替え層ではない。
 * @trace ARCH-000004
 * @shape 組立て時の正規ディレクトリと、呼出しごとに現在を観測する操作。
 * @invariant 各操作は呼出しの都度観測し、結果を保持しない。書込み・除外登録を含めない。設定の読取りは渡したRootを読み、検査済みの値を返す。
 * @boundary 利用側の環境準備とCoordinator。
 * @security 操作は対象Repositoryに限定する。
 * @compatibility 診断の配置観測契約名は従来の値を維持する。
 */
export type RepositoryEnvironmentOperations = Readonly<{
  /** 組み立てに使った正規ディレクトリ。照合用であり、検証済みRootではない。 */
  directory: string;
  /** 呼出し側が所有する通知先。無指定では通知を出さない。 */
  diagnostics?: CoordinatorDiagnosticSink;
  /** 呼出し側が初期化したHost所在。欠測はDocker資源の処置を許可しない。 */
  isolationSettings?: IsolationSettings | null;
  /** 現在の検証済みRoot。観測できない場合はnull。 */
  observeRoot: () => string | null;
  /** 現在の配置。正規のRepositoryとして観測できない場合はnull。 */
  observePlacement: () => RepositoryLocation | null;
  /** 現在HEADの改訂観測。 */
  readRevision: () => RepositoryRevision | null;
  /** 現在Commit・Treeの完成観測。 */
  readSnapshot: () => RepositorySnapshot | null;
  /** 指定ディレクトリの配置。modeを指定した場合は実体IdentityとHEADを含む。 */
  readLocation: {
    (directory: string): RepositoryLocation | null;
    (
      directory: string,
      mode: "placement" | "placement_and_head",
    ): RepositoryPlacement | null;
  };
  /** 独立作業領域の作業ツリーのRoot相対Path。 */
  workspaceTreeDirectory: (workspaceId: string) => string;
  /** 作業領域を使えるかの判定。 */
  assessWorkspace: (
    workspaceId: string,
    purpose: "coordination" | "standalone_task",
  ) => RepositoryWorkspaceAssessment;
  /** 指定RootのRepository Manifest。呼出しごとに読む。 */
  readManifest: (repositoryRoot: string | null) => RepositoryManifestRead;
  /** 指定Rootの追加通信先。呼出しごとに読む。 */
  readNetworkPolicy: (
    repositoryRoot: string | null,
  ) => RepositoryNetworkPolicyRead;
  /** 指定RootのAI選択設定。呼出しごとに読み、技術カタログで検査する。 */
  readAiSelection: (repositoryRoot: string | null) => AiSelectionRead;
  /** 指定RootのExecution Intelligence設定。呼出しごとに読む。 */
  readExecutionIntelligenceConfig: (
    repositoryRoot: string | null,
  ) => RepositoryToolSettingsRead<ExecutionIntelligenceSettings>;
  /** 指定ディレクトリのCoordinator設定。呼出しごとに読む。 */
  readCoordinatorConfig: (
    repositoryRoot: string | null,
  ) => RepositoryToolSettingsRead<CoordinatorConfig>;
}>;

/**
 * AI履歴の一覧の条件。絞り込みは完全一致と開始時刻の半開区間。
 * @responsibility 一リポジトリのAIの各段を新しい順に一頁読む条件を表す。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @shape cursorは前頁の`nextCursor`。limitは1〜100。
 * @invariant 内容認可や実行Authorityを生成しない。
 * @boundary 履歴Ownerと信頼した同Process Consumer。
 * @security 自由記述・Path・資格を受け付けない。
 * @compatibility 旧活動照会（複数リポジトリの合成と相関Hash）は撤去済み。
 */
export type AiHistoryQuery = Readonly<{
  limit: number;
  cursor?: string;
  status?: AiHistoryStage["status"];
  provider?: string;
  model?: string;
  role?: AiHistoryStage["role"];
  from?: string;
  to?: string;
}>;

/**
 * AI履歴の一段（編集・レビュー・是正の各周）。分類済みの値・ID・数値だけを持つ。
 * @responsibility 段の役割・Provider・Model・推論の強さ・所要時間・結果の分類を表す。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @shape 未観測はnull。トークン・費用はProviderの結果から得られない場合null。
 * @invariant 記録された情報は現在の実行を許可しない。
 * @boundary 履歴Ownerと信頼した同Process Consumer。
 * @security 自由記述の診断・Path・資格を含めない。
 * @compatibility 新設。
 */
export type AiHistoryStage = Readonly<{
  stageId: string;
  attemptId: string;
  taskId: string;
  objectiveId: string | null;
  role: "executor" | "reviewer";
  round: number;
  provider: string | null;
  model: string | null;
  reasoningEffort: string | null;
  startedAt: string;
  endedAt: string | null;
  elapsedMs: number | null;
  status: "open" | "completed" | "failed" | "blocked" | "cancelled" | "unknown";
  failureCategory: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  /** Providerが報告した実行時間（Claudeの`duration_api_ms`）。経過時間`elapsedMs`とは別。 */
  providerDurationMs: number | null;
  cost: Readonly<{
    amount: number;
    unit: string;
    kind: "currency" | "credit";
    source: "reported" | "estimated";
  }> | null;
}>;

/**
 * AI履歴の一頁。続きがある場合だけ`nextCursor`を返す。
 * @trace ARCH-000004
 * @shape 開始時刻の新しい順。
 * @invariant limitで切った残りを黙って捨てない。
 * @boundary 履歴Ownerと信頼した同Process Consumer。
 * @security 分類済みの値・ID・数値だけ。
 * @compatibility 新設。
 */
export type AiHistoryPage = Readonly<{
  stages: readonly AiHistoryStage[];
  nextCursor: string | null;
}>;

/**
 * 一試行（AI履歴のGroup）と、その全段。
 * @trace ARCH-000004
 * @shape 段は開始時刻の古い順。
 * @invariant Groupの終了は子の段の完了・成功を保証しない。
 * @boundary 履歴Ownerと信頼した同Process Consumer。
 * @security 分類済みの値・ID・数値だけ。
 * @compatibility 新設。
 */
export type AiHistoryAttempt = Readonly<{
  attemptId: string;
  taskId: string;
  objectiveId: string | null;
  startedAt: string;
  endedAt: string | null;
  status: "open" | "completed" | "failed" | "blocked" | "cancelled";
  stages: readonly AiHistoryStage[];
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
  /** 借用した作業ツリーがない場合、workspaceはnullで、`/work`をMountしない。 */
  mounts: Readonly<{ workspace: string | null; tmp: string }>;
  /** ルートの`.git`の種別。フォルダは空tmpfs、ファイルは自身を読取り専用で重ねて保護する。 */
  workspaceProtection?: Readonly<{ gitKind: "file" | "directory" }>;
  /** 実行役へ読取り専用で渡す子。空の配列は子がないことを示す。 */
  workspaceSubmodules?: readonly Readonly<{
    relativePath: string;
    gitKind: "file" | "directory";
  }>[];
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
 * Providerで識別する準備済みTask試行計画を定義する。
 *
 * @responsibility 操作・Home・Packet・Modelと実行コマンドの相関を一つの型Ownerへまとめる。
 * @trace ARCH-000015
 * @shape 分割試行の実行計画とProvider別購読種別、Claudeだけの作業量。
 * @invariant CodexへClaude作業量を追加せず、準備成立と実行成功を区別する。
 * @boundary CoordinatorのDocker準備・計画・Lifecycleの型境界。
 * @security Capability、PathとProvider入力を公開・永続化する権限を持たない。
 * @compatibility 既存Provider別のfield有無と具体型を保持する。
 */
export type PreparedAttemptPlan<P extends Provider> = Readonly<
  Omit<RecordProjection<"attempt">, "subscriptionOffering" | "operationMode"> &
    Omit<ExecutorRequest<"attempt">["target"], "provider"> & {
      provider: P;
      operationMode: "isolated_task";
      subscriptionOffering: P extends "codex"
        ? "chatgpt_subscription_oauth"
        : "claude_max";
      executionSelection: ExecutionSelection;
      executor: Executor<"attempt">;
      additionalHosts: readonly string[] | null;
      taskRole: "executor" | "reviewer" | null;
      taskAttempt: number;
      taskPacketRef: string | null;
      taskPacketHash: string | null;
      consumer: "coordinator";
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
