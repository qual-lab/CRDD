/**
 * 実行保存領域の初期化が停止した事実を利用側へ伝える。
 * @responsibility 発行済みEffect、不明状態、清掃・再試行の観測結果を保持する。
 * @trace ARCH-000011
 * @invariant 原因と回復参照を保持し、失敗を未実施や成功へ読み替えない。
 */
export type WorkPreparationFailure = Readonly<{
  reason: string;
  effectIssued: boolean;
  effectStateUnknown: boolean;
  cleanupConfirmed: boolean;
  retryAllowed: boolean;
  recoveryReference: string | null;
}>;

export class ExecutionStorageBlockedError
  extends Error
  implements WorkPreparationFailure
{
  readonly reason: string;
  readonly effectIssued: boolean;
  readonly effectStateUnknown: boolean;
  readonly cleanupConfirmed: boolean;
  readonly retryAllowed: boolean;
  readonly recoveryReference: string | null;
  readonly repositoryPathReported = false as const;

  constructor(
    result: Readonly<{
      status: "blocked";
      reason: "repository_runtime_data_ignore_registration_blocked";
      effectIssued: boolean;
      effectStateUnknown: boolean;
      effectConfirmation: "not_issued" | "unknown";
      cleanupConfirmed: boolean;
      retryAllowed: boolean;
      recoveryReference: string | null;
      repositoryPathReported: false;
    }>,
  ) {
    super(result.reason);
    this.name = "ExecutionStorageBlockedError";
    this.reason = result.reason;
    this.effectIssued = result.effectIssued;
    this.effectStateUnknown = result.effectStateUnknown;
    this.cleanupConfirmed = result.cleanupConfirmed;
    this.retryAllowed = result.retryAllowed;
    this.recoveryReference = result.recoveryReference;
  }
}
