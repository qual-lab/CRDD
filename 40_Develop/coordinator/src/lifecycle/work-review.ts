/**
 * 分割試行の独立レビューの周回と継続判断を決める。
 * @responsibility 元の試行で固定した周回上限から次の処置だけを選ぶ。
 * @trace ARCH-000015
 * @boundary 検査済みレビューと技術回収の後。Provider起動・保存・判断の適用は行わない。
 */
import type { CompletionResult } from "@qual-lab/crdd-executor";
import type { CoordinatorConfig } from "./types.ts";
import { isTaskStageRound } from "./validation.ts";

type ReviewResult = Extract<
  NonNullable<CompletionResult<"attempt">["normalizedResult"]>,
  { decision: string }
>;
type ReviewSummary = Readonly<
  Pick<ReviewResult, "decision" | "findingCount"> & { roundCount: number }
>;
type ReviewAllowance = Readonly<{
  roundLimit: number;
  stopAfterRound: number;
}>;

export type WorkReviewStage = Readonly<{
  role: "executor" | "reviewer";
  round: number;
}>;

type ReleasedReviewStage = Readonly<{
  status: "released";
  reference: object;
  outcome: "completed" | "failed" | "cancelled";
  review?: ReviewSummary;
  withheldFileCount: number;
  /** 編集段の実行役が、作業を完了できなかったと報告した。 */
  executorFailed?: true;
}>;

type StartedReviewStage<Result> = Readonly<{
  status: "started";
  completion: Promise<
    ReleasedReviewStage | Readonly<{ status: "unconfirmed"; result: Result }>
  >;
}>;

type NextReviewStage<Result> =
  | StartedReviewStage<Result>
  | Readonly<{ status: "not_started" }>
  | Readonly<{ status: "unconfirmed"; result: Result }>;

/** 元の段階の回収証拠が揃ったときだけ、同じ試行の次の段階へ渡す。 @trace ARCH-000015 */
export function runWorkReview<Result>(
  initial: WorkReviewStage,
  first: StartedReviewStage<Result>,
  allowance: ReviewAllowance,
  signal: AbortSignal,
  start: (
    stage: WorkReviewStage,
  ) => NextReviewStage<Result> | Promise<NextReviewStage<Result>>,
  finish: (
    reference: object,
    outcome: "completed" | "failed" | "cancelled" | "paused",
    roundLimit?: number,
    reviewRejected?: true,
    executorReportedFailure?: true,
  ) => Result | Promise<Result>,
) {
  let ending = false;
  const settle = (
    reference: object,
    outcome: "completed" | "failed" | "cancelled" | "paused",
    roundLimit?: number,
    reviewRejected?: true,
    executorReportedFailure?: true,
  ) => {
    ending = true;
    return finish(
      reference,
      outcome,
      roundLimit,
      reviewRejected,
      executorReportedFailure,
    );
  };
  const complete = async () => {
    let current = initial;
    let running = first;
    try {
      for (;;) {
        const observed = await running.completion;
        if (observed.status === "unconfirmed") return observed.result;
        const { reference, outcome } = observed;
        if (signal.aborted || outcome === "cancelled")
          return settle(reference, "cancelled");
        if (outcome !== "completed") return settle(reference, "failed");

        let next: WorkReviewStage;
        if (current.role === "executor") {
          // 実行役の失敗の報告は是正やレビューの対象にせず、同じ試行を失敗で閉じる。
          if (observed.executorFailed)
            return settle(reference, "failed", undefined, undefined, true);
          next = { role: "reviewer", round: current.round };
        } else {
          const step =
            observed.review?.roundCount === current.round
              ? decideWorkReviewStep(
                  observed.review,
                  observed.withheldFileCount,
                  allowance,
                )
              : null;
          if (!step) return settle(reference, "failed");
          if (step.kind === "fail")
            return settle(reference, "failed", undefined, true);
          if (step.kind === "complete") return settle(reference, "completed");
          if (step.kind === "request_decision")
            return settle(reference, "paused", step.allowance.roundLimit);
          next = { role: "executor", round: step.round };
        }

        const following = await start(next);
        if (following.status === "unconfirmed") return following.result;
        if (following.status === "not_started")
          return settle(reference, signal.aborted ? "cancelled" : "failed");
        current = next;
        running = following;
      }
    } finally {
      ending = true;
    }
  };
  return Object.freeze({
    isCancellable: () => !ending && !signal.aborted,
    completion: complete(),
  });
}

/** 元の解放済みレビュー結果から、永続化できる要約だけを取り出す。 */
export function readWorkReviewSummary(
  completion: CompletionResult<"attempt">,
  roundCount: number,
): ReviewSummary | undefined {
  const result = completion.normalizedResult;
  if (
    completion.status !== "completed" ||
    !result ||
    !("decision" in result) ||
    (result.decision !== "approved" &&
      result.decision !== "changes_requested") ||
    !Number.isSafeInteger(result.findingCount) ||
    result.findingCount < 0 ||
    (result.decision === "approved" && result.findingCount !== 0)
  )
    return undefined;
  return Object.freeze({
    decision: result.decision,
    findingCount: result.findingCount,
    roundCount,
  });
}

/** 試行開始で確定した設定を固定する。初回レビューは予算を使わない。 */
export function beginWorkReview(config: CoordinatorConfig): ReviewAllowance {
  const roundLimit = config.independentReviewRoundLimit;
  return Object.freeze({ roundLimit, stopAfterRound: roundLimit });
}

/** 上限に到達した元の試行への継続判断でだけ、同じ設定値を追加する。 */
export function extendWorkReview(
  current: ReviewAllowance,
  reviewedRound: number,
): ReviewAllowance | null {
  if (current.stopAfterRound !== reviewedRound) return null;
  const stopAfterRound = reviewedRound + current.roundLimit;
  return isTaskStageRound(stopAfterRound)
    ? Object.freeze({ roundLimit: current.roundLimit, stopAfterRound })
    : null;
}

/** 投影を作れなかった場合や取消はここへ渡さず、元の処置で終える。 */
export function decideWorkReviewStep(
  review: ReviewSummary,
  withheldFileCount: number,
  allowance: ReviewAllowance,
) {
  if (review.roundCount > allowance.stopAfterRound) return null;
  if (review.decision === "approved")
    return { kind: "complete", review } as const;
  if (review.findingCount === 0 || withheldFileCount !== 0)
    return {
      kind: "fail",
      reason: "independent_review_not_approved",
      review,
    } as const;
  if (review.roundCount === allowance.stopAfterRound)
    return { kind: "request_decision", review, allowance } as const;
  return { kind: "remediate", round: review.roundCount + 1 } as const;
}
