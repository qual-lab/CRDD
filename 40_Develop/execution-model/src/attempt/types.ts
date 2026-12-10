/**
 * 分割保存におけるTask試行と独立レビューの値契約。
 * @responsibility 試行の状態とレビューの再入場に必要な保存値を定義する。
 * @trace ARCH-000008
 */
import type { TaskExecutionSelections } from "../task/selection.ts";
import type {
  QueueItem,
  WorkProcessIdentity,
  WorkServerOwner,
} from "../workspace/identity.ts";

/**
 * 試行を開始した利用者。引渡しと起動直前に、この利用者が今も書込み可能かを判定する。
 * 共有では、本人の利用者IDに加え、アカウントの紐付けとリポジトリ登録を記録する。
 * 資格情報は含めない。
 */
export type WorkRequester =
  | Readonly<{ kind: "local"; principalId: string }>
  | Readonly<{
      kind: "shared";
      principalId: string;
      accountBindingId: string;
      repositoryBindingId: string;
    }>;

/** 試行の独立レビューを、指摘の本文や実行権限を含めず記録する。 */
export type WorkAttemptReview = Readonly<{
  decision: "approved" | "changes_requested";
  findingCount: number;
  roundCount: number;
}>;

export type WorkReviewFinding = Readonly<{
  severity: "critical" | "high" | "medium" | "low" | "info";
  path: string;
  category:
    | "acceptance_criterion_not_met"
    | "implementation_defect"
    | "verification_defect"
    | "security_or_authority_defect";
  criterionNumber: number;
  message: string;
  messageSha256: string;
}>;

export type WorkReviewDetails = Readonly<{
  summary: string;
  findings: readonly WorkReviewFinding[];
}>;

export type WorkReviewWait = Readonly<{
  decisionId: string;
  respondentPrincipalId: string;
  requestedAt: string;
  review: WorkAttemptReview;
  roundLimit: number;
  selections: TaskExecutionSelections;
  findings: readonly WorkReviewFinding[];
  reviewSummary?: string;
}>;

export type WorkReviewResume = Readonly<{
  wait: WorkReviewWait;
  previousLaunchGeneration: string;
  ready: boolean;
}>;

/** 元の判断だけがTaskの終端と自分の適用結果を結び直せる。 */
export type WorkReviewStop = Readonly<{
  decisionId: string;
  stoppedAt: string;
}>;

export type WorkAttemptOutcome =
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted";

/** 元の取得を照合するための値。絶対パス・資格・処置権限は含まない。 */
export type WorkTechnicalLock = Readonly<{
  generation: string;
  file: string;
  directory: string;
}>;

export type WorkAttempt = Readonly<{
  id: string;
  workspaceId: string;
  /** 開始者。記録がない試行は旧形式として扱い、取り出しで失効として閉じる。 */
  requester?: WorkRequester;
  state: "accepted" | "dispatching" | "paused" | "terminal";
  launchGeneration?: string;
  launchProcess?: WorkProcessIdentity;
  launchOwner?: WorkServerOwner;
  launchDispatch?: Readonly<{ file: string; directory: string }>;
  dockerStartupPending?: true;
  /** Server所有の起動だけで、Hostの最初の処置より前に確定する。 */
  launchHostOperation?: string;
  /** 外部処置を許した段階の順序。現存する技術記録だけから欠落なしと推定しない。 */
  launchDockerStages?: readonly string[];
  technicalLocks?: Readonly<{
    host?: WorkTechnicalLock;
    home?: WorkTechnicalLock & Readonly<{ recoveryId: string }>;
  }>;
  /** launchGenerationを上書きせず、元の起動を閉じた回収世代を保持する。 */
  interruption?: Readonly<{
    generation: string;
    phase: "recovering" | "release_ready" | "unconfirmed" | "settled";
    resourceOwner?: WorkServerOwner;
  }>;
  outcome?: WorkAttemptOutcome;
  review?: WorkAttemptReview;
  reviewDetails?: WorkReviewDetails;
  reviewWait?: WorkReviewWait;
  reviewStop?: WorkReviewStop;
  reviewRejected?: true;
  reviewResume?: WorkReviewResume;
  /**
   * 起動できなかった、又は起動直前に止まった理由のコード。terminal／failedだけに付く。
   * 語彙は利用側が所有し、ここでは形式だけを保証する。
   */
  failureReason?: string;
}> &
  (
    | Readonly<{ origin: "task"; coordination?: never; predecessor?: never }>
    | Readonly<{
        origin: "objective";
        coordination: QueueItem;
        predecessor?: QueueItem;
      }>
  );
