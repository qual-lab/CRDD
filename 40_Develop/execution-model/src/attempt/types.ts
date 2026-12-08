/**
 * 分割保存におけるTask試行と独立レビューの値契約。
 * @responsibility 試行の状態とレビューの再入場に必要な保存値を定義する。
 * @trace ARCH-000008
 */
import type { TaskExecutionSelections } from "../task/selection.ts";
import type { QueueItem, WorkProcessIdentity } from "../workspace/identity.ts";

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

export type WorkAttempt = Readonly<{
  id: string;
  workspaceId: string;
  state: "accepted" | "dispatching" | "paused" | "terminal";
  launchGeneration?: string;
  launchProcess?: WorkProcessIdentity;
  outcome?: WorkAttemptOutcome;
  review?: WorkAttemptReview;
  reviewDetails?: WorkReviewDetails;
  reviewWait?: WorkReviewWait;
  reviewStop?: WorkReviewStop;
  reviewRejected?: true;
  reviewResume?: WorkReviewResume;
}> &
  (
    | Readonly<{ origin: "task"; coordination?: never; predecessor?: never }>
    | Readonly<{
        origin: "objective";
        coordination: QueueItem;
        predecessor?: QueueItem;
      }>
  );
