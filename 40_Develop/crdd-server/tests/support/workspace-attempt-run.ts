/**
 * 承認済みの合成Workspace検証で、受付済みの分割試行を一度だけ実行する。
 * @trace ARCH-000015
 * @boundary 検証の起動と同じ試行の終了待ち。外部送信の承認・物理資源の不存在確認・削除は呼出し側が扱う。
 */
import { evaluateWorkspaceHead } from "@qual-lab/crdd-coordinator";
import {
  cancelAuthorizedWorkAttempt,
  readWorkAttemptState,
} from "@qual-lab/crdd-execution-model";
import type { ResolvedWorkAccess } from "../../src/session/access.ts";
import { createObservedTestRepositoryEnvironment } from "./repository-environment.ts";

type TrialTarget = Readonly<{
  taskId: string;
  attemptId: string;
  workspaceId: string;
}>;

const verificationSignals = ["SIGINT", "SIGTERM"] as const;
type VerificationSignal = (typeof verificationSignals)[number];
type VerificationSignalPort = Readonly<{
  on: (signal: VerificationSignal, listener: () => void) => unknown;
  removeListener: (signal: VerificationSignal, listener: () => void) => unknown;
}>;

/** 端末の取消を一つのSignalに束ねる。登録失敗を成功にせず、両方を解除する。 @trace ARCH-000015 */
export function bindWorkspaceVerificationCancellation(
  port: VerificationSignalPort,
) {
  const controller = new AbortController();
  let released: boolean | undefined;
  const cancel = () => {
    if (released === undefined) controller.abort();
  };
  const release = () => {
    if (released !== undefined) return released;
    let confirmed = true;
    for (const signal of verificationSignals) {
      try {
        port.removeListener(signal, cancel);
      } catch {
        confirmed = false;
      }
    }
    released = confirmed;
    return confirmed;
  };
  try {
    for (const signal of verificationSignals) port.on(signal, cancel);
  } catch {
    throw new Error(
      release()
        ? "workspace_verification_cancellation_binding_failed"
        : "workspace_verification_signal_cleanup_unconfirmed",
    );
  }
  return { signal: controller.signal, release };
}

/**
 * 合成・単体用。取消とは独立した読取り／書込み権限を呼出し側で作る。
 * 起動済みなら元の完了を待つ。判断待ち・結果不明では片付けへ進まない。
 */
export async function runWorkspaceTrialAttempt(
  access: ResolvedWorkAccess,
  target: TrialTarget,
  signal: AbortSignal,
  confirmPrincipal: () => boolean | "unknown",
) {
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate: access.authorizeWorkWrite,
  };
  const unknown = { status: "unconfirmed" } as const;
  const readAttempt = () => {
    // 判定不能も本人の確認として扱わない。
    if (confirmPrincipal() !== true) return undefined;
    const result = readWorkAttemptState(
      { ...authority, revalidate: access.authorizeWorkRead },
      target.taskId,
      target.attemptId,
    );
    if (
      result.status === "available" &&
      result.value.taskId === target.taskId &&
      result.value.attemptId === target.attemptId &&
      result.value.workspaceId === target.workspaceId
    )
      return result.value;
    return undefined;
  };
  try {
    // Coordinator内の再確認だけでは、その前の実行枠の確保を止められない。
    if (confirmPrincipal() !== true) return unknown;
    // 合成の作業領域では指定の試行だけが待機行列にある。取り出し役と同じ一回の評価で起動する。
    const launch = signal.aborted
      ? null
      : await evaluateWorkspaceHead(
          authority,
          createObservedTestRepositoryEnvironment(authority.root.directory),
          target.workspaceId,
          signal,
          () => ({ status: "allowed", access: authority, confirmPrincipal }),
        );
    if (
      launch?.status === "started" &&
      (launch.target.taskId !== target.taskId ||
        launch.target.attemptId !== target.attemptId)
    ) {
      await launch.completion.catch(() => {});
      return unknown;
    }
    const completed =
      launch?.status === "started" ? await launch.completion : launch;
    if (completed?.status === "unconfirmed") return completed;
    if (signal.aborted && launch?.status !== "started") {
      // 起動前の後片付けで、Coordinatorが同じ試行の取消を確定することがある。
      if (launch?.status === "blocked") {
        const existing = readAttempt();
        if (existing?.state === "terminal" && existing.outcome === "cancelled")
          return { status: "terminal", attempt: existing } as const;
        if (existing?.state !== "accepted") return launch;
      }
      const waiting = readAttempt();
      if (waiting?.state !== "accepted") return launch ?? unknown;
      const cancelled = cancelAuthorizedWorkAttempt(authority, target);
      if (cancelled.status === "unconfirmed") return cancelled;
      const attempt = readAttempt();
      return attempt?.state === "terminal" && attempt.outcome === "cancelled"
        ? ({ status: "terminal", attempt } as const)
        : cancelled.status === "cancelled"
          ? unknown
          : (launch ?? unknown);
    }
    if (completed?.status !== "settled") return completed ?? unknown;
    const attempt = readAttempt();
    if (attempt?.state === "terminal")
      return { status: "terminal", attempt } as const;
    if (attempt?.state === "paused")
      return { status: "paused", attempt } as const;
    return unknown;
  } catch {
    return unknown;
  }
}
