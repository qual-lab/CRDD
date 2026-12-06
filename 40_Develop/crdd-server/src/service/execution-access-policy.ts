/**
 * 共有実行の受付寿命、外部認可の再確認と観測有効期間。
 * @packageDocumentation
 * @trace ARCH-000012
 */

import { setTimeout as delay } from "node:timers/promises";
import {
  type FilesystemStoreRoot,
  onAccessStatePublication,
} from "@qual-lab/crdd-access-management";
import type {
  coordinateWorkspaceObjective,
  startWorkspaceWorkAttempt,
  WorkAttemptStartResult,
  WorkAttemptTarget,
} from "@qual-lab/crdd-coordinator";
import type { SharedExecutionAccess } from "./access.ts";

/** 実行中の現在認可を再確認する間隔。 */
export const executionAccessCheckIntervalMs = 15_000;

/** 対話照会で最後の認可観測を使える上限。 */
export const executionAccessObservationLifetimeMs = 25_000;

async function waitForWorkAdmission<
  T extends { status: string; reason?: string },
>(
  execute: () => T | Promise<T>,
  signal: AbortSignal,
  stillWaiting: (() => boolean) | undefined,
  confirmAfterAttempt = false,
) {
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  while (!signal.aborted && (stillWaiting?.() ?? true)) {
    const pending = execute();
    const result = pending instanceof Promise ? await pending : pending;
    if (
      !stillWaiting ||
      result.status !== "blocked" ||
      (result.reason !== "workspace_busy" &&
        result.reason !== "attempt_not_next" &&
        result.reason !== "objective_paused" &&
        result.reason !== "work_contended") ||
      (confirmAfterAttempt && !stillWaiting())
    )
      return result;
    try {
      await delay(1_000, undefined, { signal });
    } catch {
      return denied;
    }
  }
  return denied;
}

/** 待機を示す結果だけを再確認する。未確定な起動・処置は再発行しない。 @trace ARCH-000012 */
export function takeWaitingWorkAttempt(
  start: (
    notifyStarted: (
      result: Extract<WorkAttemptStartResult, { status: "started" }>,
    ) => void,
  ) => WorkAttemptStartResult | Promise<WorkAttemptStartResult>,
  signal: AbortSignal,
  stillWaiting: (() => boolean) | undefined,
  onStarted: (
    result: Extract<WorkAttemptStartResult, { status: "started" }>,
  ) => void,
) {
  return waitForWorkAdmission(
    async () => {
      let notified = false;
      let notificationFailed = false;
      const notifyStarted: typeof onStarted = (result) => {
        if (notified) return;
        notified = true;
        try {
          onStarted(result);
        } catch {
          notificationFailed = true;
        }
      };
      const pending = start(notifyStarted);
      const result = pending instanceof Promise ? await pending : pending;
      if (result.status === "started") {
        notifyStarted(result);
        if (notificationFailed) {
          await result.completion;
          return { status: "unconfirmed" } as const;
        }
        return result;
      }
      return result;
    },
    signal,
    stillWaiting,
  );
}

/** 未引渡しの先頭だけを待ち直す。調停途中の不明や終端は開始に戻さない。 @trace ARCH-000012 */
export function waitForObjectiveStart(
  execute: () => ReturnType<typeof coordinateWorkspaceObjective>,
  stillWaiting: () => boolean,
  signal: AbortSignal,
) {
  // 調停が先頭を離れた場合は、待機へ戻さず元の結果を返す。
  return waitForWorkAdmission(execute, signal, stillWaiting, true);
}

export type SharedExecutionWatch = Pick<
  SharedExecutionAccess,
  "observe" | "refresh" | "revocationSignal"
> &
  Readonly<{ accessRoot: FilesystemStoreRoot }>;

/** 受付接続と許可済み実行を分け、元の本人・対象に結び付く監視だけを所有する。 @trace ARCH-000012 */
export function createSharedExecutionScope(
  watch: SharedExecutionWatch,
  request: AbortSignal | undefined,
  cancellation: AbortSignal | undefined,
  onRevoked: () => void,
) {
  const {
    accessRoot,
    observe,
    refresh: observePermission,
    revocationSignal,
  } = watch;
  const admission = request && new AbortController();
  const revoked = new AbortController();
  const stopped = new AbortController();
  const authorizationSignal = AbortSignal.any([revoked.signal, stopped.signal]);
  const signal = AbortSignal.any([
    ...(admission ? [admission.signal] : []),
    authorizationSignal,
    ...(cancellation ? [cancellation] : []),
  ]);
  const disconnect = () => admission?.abort();
  request?.addEventListener("abort", disconnect, { once: true });
  if (request?.aborted) disconnect();

  let unsubscribe: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let inFlight: ReturnType<SharedExecutionWatch["refresh"]> | undefined;
  let closing: Promise<void> | undefined;
  let lastObservation:
    | {
        status: Awaited<ReturnType<SharedExecutionWatch["refresh"]>>;
        at: number;
      }
    | undefined;
  const refresh = (observationSignal: AbortSignal) => {
    if (observationSignal.aborted)
      return Promise.resolve("unavailable" as const);
    if (inFlight) return inFlight;
    // 観測側を呼ぶ前に同じ待機を登録し、同期の終了通知でも取り残さない。
    const checking = Promise.resolve()
      .then(async () => {
        // 停止が予約と発行の間に来た場合は、元の観測を上書きしない。
        if (signal.aborted || observationSignal.aborted)
          return "unavailable" as const;
        try {
          const status = await observePermission(observationSignal);
          lastObservation = { status, at: Date.now() };
          return status;
        } catch (error) {
          lastObservation = undefined;
          throw error;
        }
      })
      .finally(() => {
        if (inFlight === checking) inFlight = undefined;
      });
    inFlight = checking;
    return checking;
  };
  const stopOnRevocation = (
    current: Awaited<ReturnType<SharedExecutionWatch["refresh"]>>,
  ) => {
    if (
      (current === "revoked" || current === "target_changed") &&
      !revoked.signal.aborted
    ) {
      onRevoked();
      revoked.abort();
    }
  };
  const detachRequest = () => request?.removeEventListener("abort", disconnect);
  return Object.freeze({
    signal,
    admissionSignal: admission?.signal,
    refresh: () => refresh(signal),
    permissionIsCurrent: () =>
      !authorizationSignal.aborted &&
      lastObservation?.status === "current" &&
      Date.now() - lastObservation.at < executionAccessObservationLifetimeMs,
    stopOnRevocation,
    /** 最初の副作用を許可する時だけ監視を始める。 */
    startWatching() {
      if (signal.aborted) return false;
      if (unsubscribe) return true;
      const recheck = (external: boolean) => {
        if (!unsubscribe || signal.aborted) return;
        try {
          stopOnRevocation(observe());
        } catch {
          // 一時的な観測不能を失効には変換しない。
        }
        // 受付時の照会は要求と一緒に止める。発行済みの定期照会は、実失効か監視終了まで観測を続ける。
        if (external && !signal.aborted)
          void refresh(authorizationSignal).then(
            (current) => {
              if (!authorizationSignal.aborted) stopOnRevocation(current);
            },
            () => {},
          );
      };
      const detachAccess = onAccessStatePublication(accessRoot, () => {
        recheck(false);
        return undefined;
      });
      const onHostRevoked = () => stopOnRevocation("revoked");
      revocationSignal?.addEventListener("abort", onHostRevoked, {
        once: true,
      });
      unsubscribe = () => {
        detachAccess();
        revocationSignal?.removeEventListener("abort", onHostRevoked);
      };
      if (revocationSignal?.aborted) {
        onHostRevoked();
        return false;
      }
      timer = setInterval(
        () => recheck(true),
        executionAccessCheckIntervalMs,
      ).unref();
      return !signal.aborted;
    },
    /** 実行許可の後だけ、通信切断を実行取消の原因から外す。 */
    detachRequest() {
      if (!unsubscribe || signal.aborted) return false;
      detachRequest();
      return true;
    },
    close() {
      if (closing) return closing;
      detachRequest();
      clearInterval(timer);
      unsubscribe?.();
      unsubscribe = undefined;
      const checking = inFlight;
      // 同期のabort受信側がcloseを再呼出ししても同じjoinを返す。
      closing = Promise.resolve(checking).then(
        () => {},
        () => {},
      );
      stopped.abort();
      return closing;
    },
  });
}

/** 同じ受付の主体・登録先に限って実行し、元の終了処置まで待つ。 @trace ARCH-000012 */
export async function runAuthorizedSharedWorkAttempt(
  accessRoot: FilesystemStoreRoot,
  access: SharedExecutionAccess,
  target: WorkAttemptTarget,
  cancellation: AbortSignal | undefined,
  start: (
    ...args: Parameters<typeof startWorkspaceWorkAttempt>
  ) => WorkAttemptStartResult | Promise<WorkAttemptStartResult>,
  bindCancellation?: (isCancellable: () => boolean) => void,
  stillWaiting?: () => boolean,
  ownerIsCurrent: () => boolean = () => true,
): Promise<void> {
  const {
    ownerRoot,
    principalId,
    authorizeRequest,
    authorizedAtAdmission,
    observeTarget,
    refresh,
  } = access;
  const exact = {
    taskId: target.taskId,
    attemptId: target.attemptId,
    workspaceId: target.workspaceId,
  };
  let started = false;
  const scope = createSharedExecutionScope(
    {
      accessRoot,
      observe: access.observe,
      refresh,
      revocationSignal: access.revocationSignal,
    },
    undefined,
    cancellation,
    () => {},
  );
  const executionIsCurrent = () => {
    try {
      return (
        ownerIsCurrent() &&
        scope.permissionIsCurrent() &&
        (started
          ? observeTarget()
          : !scope.signal.aborted &&
            (stillWaiting
              ? authorizedAtAdmission() && observeTarget()
              : authorizeRequest()))
      );
    } catch {
      return false;
    }
  };
  try {
    if (
      !authorizeRequest() ||
      !scope.startWatching() ||
      (await scope.refresh()) !== "current" ||
      !executionIsCurrent()
    )
      return;
    const launch = await takeWaitingWorkAttempt(
      (onStarted) =>
        start(
          {
            root: { directory: ownerRoot },
            principalId,
            revalidate: executionIsCurrent,
          },
          exact,
          scope.signal,
          { onStarted },
        ),
      scope.signal,
      stillWaiting,
      (result) => {
        started = true;
        bindCancellation?.(result.isCancellable);
      },
    );
    if (launch.status === "started") await launch.completion;
  } finally {
    await scope.close();
  }
}
