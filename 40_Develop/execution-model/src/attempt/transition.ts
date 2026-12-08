/**
 * Task試行の状態遷移と書込み候補を所有する。
 * @responsibility 観測済みの値から次の試行を組み立てる。認可・排他・I/Oは呼出し側で行う。
 * @trace ARCH-000008
 * @boundary 永続化、時刻取得、ID発行、実行の引渡しは行わない。
 */
import type {
  QueueItem,
  WorkLaunchIdentity,
  WorkProcessIdentity,
  WorkProcessObservation,
} from "../workspace/identity.ts";
import type {
  WorkAttempt,
  WorkAttemptOutcome,
  WorkAttemptReview,
  WorkReviewDetails,
  WorkReviewResume,
  WorkReviewStop,
  WorkReviewWait,
} from "./types.ts";

export type SavedDeliveryMode = "resume" | "redeliver" | "continue";

const positiveTicks = /^[1-9][0-9]{0,18}$/u;

export function isWorkProcessTick(value: string) {
  return positiveTicks.test(value);
}

/** 観測不能・別Hostと、同じHostでの元プロセスの消失を区別する。 */
export function classifyWorkProcess(
  expected: WorkProcessIdentity,
  observed: WorkProcessObservation | null,
) {
  if (
    !observed ||
    observed.pid !== expected.pid ||
    observed.host !== expected.host ||
    !isWorkProcessTick(observed.boot) ||
    BigInt(observed.boot) < BigInt(expected.boot)
  )
    return "unconfirmed";
  if (observed.started === null) return "interrupted";
  if (
    !isWorkProcessTick(observed.started) ||
    BigInt(observed.started) < BigInt(observed.boot)
  )
    return "unconfirmed";
  if (observed.started === expected.started)
    return observed.boot === expected.boot ? "alive" : "unconfirmed";
  return BigInt(observed.started) > BigInt(expected.started)
    ? "interrupted"
    : "unconfirmed";
}

/** 照合済みTaskにある元の引渡し世代だけを取り出す。 */
export function findSavedWorkLaunch(
  attempts: readonly WorkAttempt[],
  launch: WorkLaunchIdentity,
) {
  return attempts.find(
    (item) =>
      item.id === launch.attemptId &&
      item.workspaceId === launch.workspaceId &&
      item.launchGeneration === launch.launchGeneration,
  );
}

export function isInitialDelivery(
  attempt: WorkAttempt,
  mode: SavedDeliveryMode,
) {
  return (
    mode === "redeliver" ||
    (mode === "continue" && attempt.launchGeneration === undefined)
  );
}

/** 正本の試行を再搬送できる保存状態か判定する。排他や作業領域の再確認は処置時に行う。 @trace ARCH-000008 */
export function canDeliverSavedWorkAttempt(
  attempt: WorkAttempt,
  mode: SavedDeliveryMode,
): boolean {
  return isInitialDelivery(attempt, mode)
    ? attempt.launchGeneration === undefined && attempt.state === "accepted"
    : Boolean(attempt.launchGeneration) &&
        (attempt.state === "paused" || attempt.state === "accepted");
}

/** 保存だけで取り消せる試行を判定する。実行中の停止通知と取消済みの再送は別に扱う。 @trace ARCH-000008 */
export function canCancelSavedWorkAttempt(
  attempt: Pick<WorkAttempt, "origin" | "state" | "reviewWait">,
): boolean {
  return (
    (attempt.origin === "task" &&
      (attempt.state === "accepted" || attempt.state === "paused")) ||
    (attempt.state === "paused" && attempt.reviewWait !== undefined)
  );
}

export function createAcceptedWorkAttempt(
  id: string,
  workspaceId: string,
  coordination?: QueueItem,
  predecessor?: QueueItem,
): WorkAttempt {
  // 途中版との本文比較があるため、後続受付の既存の項目順も維持する。
  if (coordination && predecessor)
    return {
      id,
      workspaceId,
      origin: "objective",
      coordination,
      predecessor,
      state: "accepted",
    };
  return {
    id,
    workspaceId,
    state: "accepted",
    ...(coordination
      ? { origin: "objective", coordination }
      : { origin: "task" }),
  };
}

export function claimWorkAttempt(
  attempt: WorkAttempt,
  launchGeneration: string,
  launchProcess: WorkProcessIdentity | undefined,
) {
  return { ...attempt, state: "dispatching", launchGeneration, launchProcess };
}

type WorkAttemptSettlement =
  | Readonly<{ outcome: "paused"; reviewWait?: WorkReviewWait }>
  | Readonly<{
      outcome: Exclude<WorkAttemptOutcome, "interrupted">;
      review?: WorkAttemptReview;
      reviewDetails?: WorkReviewDetails;
      reviewRejected?: true;
    }>;

export function settleWorkAttempt(
  attempt: WorkAttempt,
  settlement: WorkAttemptSettlement,
) {
  // 前回の再開許可は、新しい判断待ちにも通常終端にも持ち越さない。
  const { reviewResume: _reviewResume, ...base } = attempt;
  return settlement.outcome === "paused"
    ? {
        ...base,
        state: "paused" as const,
        ...(settlement.reviewWait && { reviewWait: settlement.reviewWait }),
      }
    : {
        ...base,
        state: "terminal" as const,
        outcome: settlement.outcome,
        ...(settlement.review && { review: settlement.review }),
        ...(settlement.reviewDetails && {
          reviewDetails: settlement.reviewDetails,
        }),
        ...(settlement.reviewRejected && {
          reviewRejected: settlement.reviewRejected,
        }),
      };
}

export function settleRecoveredWorkAttempt(
  attempt: WorkAttempt,
  outcome: WorkAttemptOutcome,
): WorkAttempt {
  const { reviewResume: _reviewResume, ...interrupted } = attempt;
  return {
    ...(outcome === "interrupted" ? interrupted : attempt),
    state: "terminal",
    outcome,
  };
}

export function resumeWorkAttempt(
  attempt: WorkAttempt,
  reviewResume?: WorkReviewResume,
): WorkAttempt {
  if (!reviewResume) return { ...attempt, state: "accepted" };
  const { reviewWait: _reviewWait, ...base } = attempt;
  return { ...base, state: "accepted", reviewResume };
}

function terminalReview(wait: WorkReviewWait | undefined) {
  return {
    ...(wait && { review: wait.review }),
    ...(wait?.reviewSummary !== undefined && {
      reviewDetails: { summary: wait.reviewSummary, findings: wait.findings },
    }),
  };
}

export function cancelWorkAttempt(attempt: WorkAttempt): WorkAttempt {
  const { reviewWait, reviewResume, ...base } = attempt;
  return {
    ...base,
    state: "terminal",
    outcome: "cancelled",
    ...terminalReview(reviewWait ?? reviewResume?.wait),
  };
}

export function stopWorkAttemptReview(
  attempt: WorkAttempt,
  wait: WorkReviewWait,
  reviewStop: WorkReviewStop,
): WorkAttempt {
  const { reviewWait: _reviewWait, ...base } = attempt;
  return {
    ...base,
    state: "terminal",
    outcome: "failed",
    ...terminalReview(wait),
    reviewStop,
  };
}
