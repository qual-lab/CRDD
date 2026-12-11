/**
 * 作業領域ごとの取り出し役。保存済みの待機行列の先頭を、きっかけごとに評価し直す。
 * @packageDocumentation
 * @responsibility 評価のきっかけを作業領域ごとに一本へまとめ、保存済みの開始者から起動の権限を判定し、起動した試行の取消先を保持する。
 * @trace ARCH-000012
 * @boundary 先頭の選択・引渡し・起動・Objectiveの前進はCoordinatorと実行モデルが所有する。ここは順序ときっかけと開始者の判定だけを持つ。
 * @concurrency 同じプロセスでは作業領域ごとに評価を一つだけ進める。プロセス間の排他は保存済みの実行枠に任せる。
 */

import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type {
  WorkspaceEvaluation,
  WorkspaceRequesterAuthority,
  WorkspaceRequesterUnit,
} from "@qual-lab/crdd-coordinator";
import {
  listAuthorizedWorkspaces,
  type WorkRequester,
  type WorkServerOwner,
} from "@qual-lab/crdd-execution-model";
import {
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  GitHostLinkRequired,
  openSharedExecutionAccess,
  type SharedAccessSession,
} from "../session/access.ts";
import { observeDirectoryIdentity, observeLocalGitPrincipal } from "./scope.ts";
import { startPeriodicTask } from "./timer.ts";
import { observeLocalWorkAccess } from "./work-access.ts";

/** 取り出し役が保存先と開始者の判定に使う、リポジトリの入口。 */
export type WorkDispatchSource =
  | Readonly<{ kind: "local"; repository: Repository }>
  | Readonly<{ kind: "shared"; root: FilesystemStoreRoot }>;

/** 評価のきっかけを届ける対象。保存先の実体と作業領域IDの組でまとめる。 */
export type WorkDispatchTarget = Readonly<{
  repositoryId: string;
  directory: string;
  workspaceId: string;
  source: WorkDispatchSource;
}>;

/** 見回りが起こし直す候補。作業領域は保存先から列挙する。 */
export type WorkDispatchRepository = Omit<WorkDispatchTarget, "workspaceId">;

/** 起動済みの試行の取消先。開始者本人だけが取り消せる。 */
export type WorkAttemptOwner = Readonly<{
  repositoryId: string;
  directory: string;
  principalId: string;
  taskId: string;
  attemptId: string;
}>;

type SharedExecutionScopeFactory =
  typeof import("./attempt.ts").createSharedExecutionScope;

type Evaluate =
  typeof import("@qual-lab/crdd-coordinator").evaluateWorkspaceHead;

/** 取り出し役の内部で使う、差し替え可能な依存。 */
export type WorkDispatchDependencies = Readonly<{
  evaluate?: () => Promise<Evaluate>;
  createExecutionScope: SharedExecutionScopeFactory;
  /** 見回りの間隔。試験だけが短くする。 */
  sweepIntervalMs?: number;
}>;

/** 読取り・途中停止の修復だけに使う名義。試行の起動や前進の権限には使わない。 */
const dispatcherPrincipal = "crdd-server-dispatcher";

function dispatchKey(identity: string, workspaceId: string) {
  return JSON.stringify([identity, workspaceId]);
}

function cancellationKey(
  identity: string,
  { taskId, attemptId }: Pick<WorkAttemptOwner, "taskId" | "attemptId">,
) {
  return JSON.stringify([identity, taskId, attemptId]);
}

/** 共有の資格を受け付けた単位（単発Task・Objective）と本人の組を表すキー。 */
function sessionKey(
  unit: WorkspaceRequesterUnit,
  principalId: string,
  accountBindingId: string,
) {
  const scope =
    unit.kind === "task"
      ? `task:${unit.taskId}`
      : `objective:${unit.objectiveId}`;
  return JSON.stringify([scope, principalId, accountBindingId]);
}

const denied = { status: "denied" } as const;
const unknown = { status: "unknown" } as const;

/**
 * 作業領域ごとの評価ループを作る。きっかけは `wake` と見回りから届く。
 * @trace ARCH-000012
 */
export function createWorkDispatcher(dependencies: WorkDispatchDependencies) {
  const evaluateWorkspace =
    dependencies.evaluate ??
    (async () =>
      (await import("@qual-lab/crdd-coordinator")).evaluateWorkspaceHead);
  const entries = new Map<
    string,
    {
      target: WorkDispatchTarget;
      identity: string;
      again: boolean;
      running: Promise<void> | null;
    }
  >();
  const cancellations = new Map<
    string,
    Readonly<{
      target: WorkAttemptOwner;
      reference: object;
      isCancellable: () => boolean;
      cancel: () => boolean;
    }>
  >();
  // 共有の開始者が受付・継続・判断の適用で示した資格を、その単位と本人ごとに一つ保持する。
  // 同じ本人の別の単位の資格では代用しない。Serverの再起動で消え、本人を待たない。
  const sessions = new Map<string, SharedAccessSession>();
  const sessionIsUsable = (session: SharedAccessSession) =>
    session.isCurrent?.() !== false && session.principal.expiresAt > Date.now();
  const shutdown = new AbortController();
  let closing: Promise<void> | undefined;
  let sweeping: ReturnType<typeof startPeriodicTask> | undefined;
  let listenerIsCurrent = () => true;
  let launchOwner: WorkServerOwner | undefined;

  function readerFor(target: WorkDispatchTarget, identity: string) {
    const { directory, source } = target;
    return {
      root: { directory },
      principalId: dispatcherPrincipal,
      revalidate: () =>
        !shutdown.signal.aborted &&
        listenerIsCurrent() &&
        observeDirectoryIdentity(directory) === identity &&
        (source.kind !== "local" ||
          resolveVerifiedRepositoryRoot(source.repository) === directory),
    };
  }

  function authorizeLocal(
    target: WorkDispatchTarget,
    repository: Repository,
    ownerIsCurrent: () => boolean,
    requester: WorkRequester | undefined,
  ): WorkspaceRequesterAuthority {
    // 開始者のない試行と、共有で開始した試行は、単体の本人として起動しない。
    if (requester?.kind !== "local") return denied;
    // 設定を読めない場合だけ判定不能。メールの未設定・形式不正・別のメールは本人ではないため失効にする。
    const principal = observeLocalGitPrincipal(repository);
    if (principal.status !== "read") return unknown;
    if (principal.principalId !== requester.principalId) return denied;
    const observed = observeLocalWorkAccess(repository, target.repositoryId);
    if (
      observed.status !== "ready" ||
      observed.access.root.directory !== target.directory ||
      observed.access.principalId !== requester.principalId
    )
      return unknown;
    const { access } = observed;
    const unchanged = access.localTargetIsUnchanged;
    if (!unchanged) return unknown;
    return {
      status: "allowed",
      access: {
        root: access.root,
        principalId: access.principalId,
        // 保存I/Oの各段は実体の識別とManifestだけを見る。Git配置の全走査は、
        // この判定と引渡し直前、各段の外部作用の前の確認に限る。
        revalidate: () => ownerIsCurrent() && unchanged(),
        ...(launchOwner && { launchOwner }),
      },
      // 読み取れたメールが開始者と違う場合だけ失効。設定や対象を観測できない場合は判定不能。
      confirmPrincipal: () => {
        try {
          const current = observeLocalGitPrincipal(repository);
          if (current.status !== "read") return "unknown";
          if (current.principalId !== requester.principalId) return false;
          return ownerIsCurrent() && access.authorizeWorkWrite()
            ? true
            : "unknown";
        } catch {
          return "unknown";
        }
      },
    };
  }

  async function authorizeShared(
    target: WorkDispatchTarget,
    root: FilesystemStoreRoot,
    ownerIsCurrent: () => boolean,
    requester: WorkRequester | undefined,
    signal: AbortSignal,
    unit: WorkspaceRequesterUnit,
  ): Promise<WorkspaceRequesterAuthority> {
    if (requester?.kind !== "shared") return denied;
    const key = sessionKey(
      unit,
      requester.principalId,
      requester.accountBindingId,
    );
    const session = sessions.get(key);
    // この単位で受け付けた本人の資格がなければ、ログアウト・期限切れ・再起動として失効にする。
    if (!session || !sessionIsUsable(session)) {
      if (session && sessions.get(key) === session) sessions.delete(key);
      return denied;
    }
    let access: Awaited<ReturnType<typeof openSharedExecutionAccess>>;
    let refused = false;
    try {
      access = await openSharedExecutionAccess(
        root,
        session,
        target.repositoryId,
        { projectId: null, permission: "write" },
        signal,
        undefined,
        {
          captureOriginConfiguration: true,
          onRefused: () => {
            refused = true;
          },
        },
      );
    } catch (error) {
      if (!(error instanceof GitHostLinkRequired)) return unknown;
      // 連携が必要と確定した拒否も、判定に使った資格を残さない。
      if (sessions.get(key) === session) sessions.delete(key);
      return denied;
    }
    // 権限・登録・連携の確定した拒否は失効、観測できなかった場合だけ判定不能にする。
    if (!access) {
      if (refused && sessions.get(key) === session) sessions.delete(key);
      return refused ? denied : unknown;
    }
    const opened = access;
    if (
      opened.ownerRoot !== target.directory ||
      opened.principalId !== requester.principalId
    ) {
      opened.close?.();
      return unknown;
    }
    if (opened.repositoryBindingId !== requester.repositoryBindingId) {
      opened.close?.();
      return denied;
    }
    const watch = dependencies.createExecutionScope(
      {
        accessRoot: root,
        observe: opened.observe,
        refresh: opened.refresh,
        revocationSignal: opened.revocationSignal,
      },
      undefined,
      undefined,
      () => {},
    );
    const release = async () => {
      await watch.close();
      opened.close?.();
    };
    let observed: Awaited<ReturnType<typeof watch.refresh>>;
    try {
      observed = watch.startWatching() ? await watch.refresh() : "unavailable";
    } catch {
      observed = "unavailable";
    }
    if (observed !== "current") {
      await release();
      return observed === "revoked" || observed === "target_changed"
        ? denied
        : unknown;
    }
    return {
      status: "allowed",
      access: {
        root: { directory: opened.ownerRoot },
        principalId: opened.principalId,
        // 取消・Server終了は合図で伝え、権限は本人の資格・連携・対象・権限照会だけで判定する。
        revalidate: () =>
          ownerIsCurrent() &&
          opened.authorizedAtAdmission() &&
          opened.observe() === "current" &&
          opened.observeCapturedTarget?.() === true &&
          watch.permissionIsCurrent(),
        ...(launchOwner && { launchOwner }),
      },
      signal: watch.signal,
      release,
    };
  }

  function bindCancellation(
    entry: { target: WorkDispatchTarget; identity: string },
    started: Extract<WorkspaceEvaluation, { status: "started" }>,
    signal: AbortSignal,
    abort: () => void,
  ) {
    const key = cancellationKey(entry.identity, started.target);
    if (cancellations.has(key)) return () => {};
    const delivery = {
      target: {
        repositoryId: entry.target.repositoryId,
        directory: entry.target.directory,
        principalId: started.principalId,
        taskId: started.target.taskId,
        attemptId: started.target.attemptId,
      },
      reference: Object.freeze({}),
      isCancellable: () => !signal.aborted && started.isCancellable(),
      cancel: () => {
        abort();
        return true;
      },
    };
    cancellations.set(key, delivery);
    return () => {
      if (cancellations.get(key) === delivery) cancellations.delete(key);
    };
  }

  async function drive(entry: {
    target: WorkDispatchTarget;
    identity: string;
    again: boolean;
  }) {
    let evaluate: Evaluate;
    try {
      evaluate = await evaluateWorkspace();
    } catch {
      // 評価器を読み込めない場合はこのきっかけを消費する。直ちに再試行すると
      // 失敗が同期に近い連鎖になり照会へ応答できないため、次のきっかけと見回りに任せる。
      entry.again = false;
      return;
    }
    // 本人の権限はListenerと保存先の実体に結び付ける。Serverの終了は取消の合図で伝え、
    // 起動済みの試行の終端保存や引渡し中の保全に要る権限は失効させない。
    const ownerIsCurrent = () =>
      listenerIsCurrent() &&
      observeDirectoryIdentity(entry.target.directory) === entry.identity;
    const current = () =>
      !closing && !shutdown.signal.aborted && ownerIsCurrent();
    let evaluations = 0;
    // 対象が現在のものでなければこのきっかけを消費する。立てたまま戻ると直ちに再実行され、
    // 照会へ応答できなくなる。再開は次のきっかけと見回りに任せる。
    if (!current()) {
      entry.again = false;
      return;
    }
    while (entry.again && current()) {
      entry.again = false;
      for (;;) {
        // 評価は同期のファイル観測を含む。続けて評価する前に一度制御を返し、照会への応答を挟む。
        if (evaluations++ > 0)
          await new Promise<void>((resolve) => setImmediate(resolve));
        if (!current()) return;
        const { target } = entry;
        const { source } = target;
        const cancellation = new AbortController();
        const signal = AbortSignal.any([shutdown.signal, cancellation.signal]);
        let evaluated: WorkspaceEvaluation;
        try {
          evaluated = await evaluate(
            readerFor(target, entry.identity),
            target.workspaceId,
            signal,
            (requester, authorizationSignal, unit) =>
              source.kind === "local"
                ? authorizeLocal(
                    target,
                    source.repository,
                    ownerIsCurrent,
                    requester,
                  )
                : authorizeShared(
                    target,
                    source.root,
                    ownerIsCurrent,
                    requester,
                    authorizationSignal,
                    unit,
                  ),
            { stopSettlement: shutdown.signal },
          );
        } catch {
          // 評価の例外は記録を変えた根拠にしない。次のきっかけと見回りに任せる。
          return;
        }
        if (evaluated.status === "advanced") continue;
        if (evaluated.status === "started") {
          const unbind = bindCancellation(entry, evaluated, signal, () =>
            cancellation.abort(),
          );
          try {
            const settled = await evaluated.completion;
            if (settled.status !== "settled") return;
          } catch {
            return;
          } finally {
            unbind();
          }
          continue;
        }
        // 閉じた試行の次の項目を続けて評価する。待機・判定不能・失敗は次のきっかけに任せる。
        if (evaluated.status === "closed") continue;
        break;
      }
    }
  }

  function wake(target: WorkDispatchTarget) {
    if (closing || shutdown.signal.aborted || !listenerIsCurrent())
      return false;
    const identity = observeDirectoryIdentity(target.directory);
    if (!identity) return false;
    const key = dispatchKey(identity, target.workspaceId);
    const existing = entries.get(key);
    if (existing) {
      existing.target = target;
      existing.again = true;
      return true;
    }
    const entry = {
      target,
      identity,
      again: true,
      running: null as Promise<void> | null,
    };
    entries.set(key, entry);
    const run = (): Promise<void> =>
      drive(entry)
        .catch(() => {})
        .then(() => {
          // 評価中に届いたきっかけは、終了の直前に拾い直す。
          if (entry.again && !closing && !shutdown.signal.aborted) return run();
          if (entries.get(key) === entry) entries.delete(key);
        });
    entry.running = run();
    return true;
  }

  function wakeRepository(
    repository: WorkDispatchRepository,
    signal: AbortSignal,
  ) {
    const identity = observeDirectoryIdentity(repository.directory);
    if (!identity) return;
    const reader = readerFor(
      { ...repository, workspaceId: "direct" },
      identity,
    );
    let cursor: string | undefined;
    for (;;) {
      if (signal.aborted) return;
      const page = listAuthorizedWorkspaces(reader, {
        limit: 50,
        ...(cursor !== undefined && { cursor }),
      });
      if (page.status !== "available") return;
      for (const { workspaceId } of page.value.workspaces)
        wake({ ...repository, workspaceId });
      const next = page.value.continuation;
      if (!next) return;
      cursor = next;
    }
  }

  return {
    wake,
    /** 共有の受付で確認した本人の資格を、その本人の試行の判定に使えるよう保持する。 */
    rememberRequester(
      session: SharedAccessSession,
      unit: WorkspaceRequesterUnit,
    ) {
      if (closing || !sessionIsUsable(session)) return;
      const { userId, accountBindingId } = session.principal;
      sessions.set(sessionKey(unit, userId, accountBindingId), session);
    },
    /** 見回りで、待機行列を持ち得る全作業領域を起こし直す。 */
    startSweep(readRepositories: () => readonly WorkDispatchRepository[]) {
      if (closing || sweeping) return;
      sweeping = startPeriodicTask(
        dependencies.sweepIntervalMs ?? 60_000,
        async (signal) => {
          if (!listenerIsCurrent()) return;
          // 失効・期限切れの資格は参照されなくても見回りで捨てる。
          for (const [key, session] of sessions)
            if (!sessionIsUsable(session)) sessions.delete(key);
          for (const repository of readRepositories()) {
            if (signal.aborted) return;
            try {
              wakeRepository(repository, signal);
            } catch {
              // 一つの保存先の読取り不能で、他の保存先の起こし直しを止めない。
            }
          }
        },
      );
    },
    capture(repositoryId: string, { taskId, attemptId }: AttemptPair) {
      for (const {
        reference,
        target,
        isCancellable,
      } of cancellations.values()) {
        if (
          isCancellable() &&
          target.repositoryId === repositoryId &&
          target.taskId === taskId &&
          target.attemptId === attemptId
        )
          return reference;
      }
      return null;
    },
    matchCancellation(
      owner: WorkAttemptOwner,
      revalidate: () => boolean,
      reference?: object,
    ) {
      const { repositoryId, directory, principalId } = owner;
      const identity = observeDirectoryIdentity(directory);
      if (!identity) return null;
      const key = cancellationKey(identity, owner);
      const run = cancellations.get(key);
      if (
        !run?.isCancellable() ||
        (reference !== undefined && run.reference !== reference) ||
        run.target.repositoryId !== repositoryId ||
        run.target.directory !== directory ||
        run.target.principalId !== principalId ||
        !revalidate() ||
        observeDirectoryIdentity(directory) !== identity ||
        cancellations.get(key) !== run ||
        !run.isCancellable()
      )
        return null;
      return run;
    },
    bindListener(isCurrent: () => boolean, owner?: WorkServerOwner) {
      listenerIsCurrent = isCurrent;
      launchOwner = owner;
    },
    isListenerCurrent() {
      return listenerIsCurrent();
    },
    close() {
      if (closing) return closing;
      const running = [...entries.values()].flatMap(({ running }) =>
        running ? [running] : [],
      );
      shutdown.abort();
      closing = Promise.allSettled([sweeping?.close(), ...running]).then(() => {
        sessions.clear();
      });
      return closing;
    },
  };
}

type AttemptPair = Pick<WorkAttemptOwner, "taskId" | "attemptId">;

export type WorkDispatcher = ReturnType<typeof createWorkDispatcher>;
