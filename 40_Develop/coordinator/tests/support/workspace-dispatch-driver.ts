/**
 * 試験用に、Serverの取り出し役と同じ順序で作業領域の先頭を評価し続ける。
 * @responsibility 先頭の一回評価を、起動・前進・終了まで繰り返す試験の利用側を提供する。
 * @trace PRL-IT-013
 * @boundary 評価の規則はCoordinatorと実行モデルが持つ。ここはきっかけと順序だけを持つ。
 */
import type {
  evaluateWorkspaceHead,
  WorkAttemptTarget,
  WorkspaceEvaluation,
  WorkspaceRequesterAuthority,
} from "../../src/index.ts";
import { createTestRepositoryEnvironment } from "./repository-environment.ts";

/** 試験がModuleの差替え後に読み込んだ評価関数を渡す。 */
type Evaluate = typeof evaluateWorkspaceHead;
type Access = Parameters<Evaluate>[0];

/** 起動した一試行の観測。取消できる間だけ `cancel` は真を返す。 */
export type ObserveDrivenAttempt = (
  target: WorkAttemptTarget,
  isCancellable: () => boolean,
  cancel: () => boolean,
) => (() => void) | undefined;

export type DrivenWorkspaceResult =
  | Exclude<WorkspaceEvaluation, { status: "started" | "advanced" }>
  | Readonly<{ status: "blocked"; reason: "cancelled" }>;

/**
 * 待機行列が空になるか、待機・判定不能・失敗に達するまで先頭を評価する。
 * `stop` を渡した場合は、実行枠の競合による待機を、取り出し役の次のきっかけと同じく短い間隔で評価し直す。
 */
export async function driveWorkspace(
  evaluate: Evaluate,
  access: Access,
  workspaceId: string,
  signal: AbortSignal,
  options?: Readonly<{
    observe?: ObserveDrivenAttempt;
    authorize?: () => WorkspaceRequesterAuthority;
    stop?: AbortSignal;
  }>,
): Promise<DrivenWorkspaceResult> {
  const cancelled = { status: "blocked", reason: "cancelled" } as const;
  const authorize =
    options?.authorize ??
    ((): WorkspaceRequesterAuthority => ({ status: "allowed", access }));
  for (;;) {
    if (signal.aborted || options?.stop?.aborted) return cancelled;
    const cancellation = new AbortController();
    // 取り出し役と同じく、終了の合図は評価の取消にも届ける。
    const attemptSignal = AbortSignal.any([
      signal,
      cancellation.signal,
      ...(options?.stop ? [options.stop] : []),
    ]);
    const evaluated = await evaluate(
      access,
      createTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      attemptSignal,
      authorize,
      options?.stop ? { stopSettlement: options.stop } : undefined,
    );
    if (evaluated.status === "advanced") continue;
    // 起動しなかった評価の途中で止められた場合は、取り出し役と同じく評価をやめる。
    if (
      evaluated.status !== "started" &&
      (signal.aborted || options?.stop?.aborted)
    )
      return cancelled;
    if (evaluated.status === "started") {
      const isCancellable = () =>
        !attemptSignal.aborted && evaluated.isCancellable();
      let unobserve: (() => void) | undefined;
      let terminal: Awaited<typeof evaluated.completion>;
      try {
        try {
          unobserve = options?.observe?.(
            evaluated.target,
            isCancellable,
            () => {
              if (!isCancellable()) return false;
              cancellation.abort();
              return true;
            },
          );
        } finally {
          terminal = await evaluated.completion;
        }
      } finally {
        unobserve?.();
      }
      if (terminal.status !== "settled") return terminal;
      continue;
    }
    if (
      options?.stop &&
      evaluated.status === "waiting" &&
      evaluated.reason === "workspace_busy"
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      continue;
    }
    return evaluated;
  }
}
