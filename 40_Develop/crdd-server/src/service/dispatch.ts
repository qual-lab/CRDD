/**
 * 作業領域ごとの取り出し役。保存済みの待機行列の先頭を、きっかけごとに評価し直す。
 * @packageDocumentation
 * @responsibility 評価のきっかけを作業領域ごとに一本へまとめ、保存済みの開始者から起動の権限を判定し、起動した試行の取消先を保持する。
 * @trace ARCH-000012
 * @boundary 先頭の選択・引渡し・起動・Objectiveの前進はCoordinatorと実行モデルが所有する。ここは順序ときっかけと開始者の判定だけを持つ。
 * @concurrency 同じプロセスでは作業領域ごとに評価を一つだけ進める。プロセス間の排他は保存済みの実行枠に任せる。
 */

import type { Writable } from "node:stream";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type {
  CoordinatorDiagnosticReporter,
  RepositoryEnvironment,
  WorkspaceEvaluation,
  WorkspaceRequesterAuthority,
} from "@qual-lab/crdd-coordinator";
import type { IsolationSettings } from "@qual-lab/crdd-docker-isolation";
import {
  listAuthorizedWorkspaces,
  readWorkAttemptState,
  type WorkRequester,
  type WorkServerOwner,
} from "@qual-lab/crdd-execution-model";
import {
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  observeLocalWorkAccess,
  openSharedExecutionAccess,
  type SharedExecutionEnvironment,
} from "../session/access.ts";
import { recordWorkHistory, writeWorkHistoryDiagnostics } from "./history.ts";
import { prepareEvaluationEnvironment } from "./repository.ts";
import { observeDirectoryIdentity, observeLocalGitPrincipal } from "./scope.ts";
import { startPeriodicTask } from "./timer.ts";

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

/**
 * 起動済みの試行の取消先。リポジトリの現在の書込み権限者が取り消せる（開始者本人に限らない）。
 * 取消の照合は取消先の参照・保存先の実体・リポジトリID・要求者の現在の書込み権限で行う。
 */
export type WorkAttemptOwner = Readonly<{
  repositoryId: string;
  directory: string;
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
  diagnosticOutput?: Writable;
  isolationSettings?: IsolationSettings | null;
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
  const output = dependencies.diagnosticOutput;
  // 操作の履歴へ記録できなかった操作は、同じ診断出力へ書く。操作の結果は変えない。
  const stopHistoryDiagnostics = output
    ? writeWorkHistoryDiagnostics(output)
    : undefined;
  let diagnostics:
    | Promise<CoordinatorDiagnosticReporter | undefined>
    | undefined;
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
  const shutdown = new AbortController();
  let closing: Promise<void> | undefined;
  let sweeping: ReturnType<typeof startPeriodicTask> | undefined;
  let listenerIsCurrent = () => true;
  let launchOwner: WorkServerOwner | undefined;
  let sharedEnvironment: SharedExecutionEnvironment | undefined;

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
    requester: WorkRequester,
  ): WorkspaceRequesterAuthority {
    // 共有で開始した試行は、単体の本人として起動しない。
    if (requester.kind !== "local") return denied;
    // 単体では、現在のGitのメールを読めることとリポジトリの一致だけを確かめる（開始者のメールとの一致は求めない）。
    // メールを読めない（未設定・形式不正を含む）場合と対象を観測できない場合は判定不能とする。
    const principal = observeLocalGitPrincipal(repository);
    if (principal.status !== "read" || principal.principalId === null)
      return unknown;
    const observed = observeLocalWorkAccess(repository, target.repositoryId);
    if (
      observed.status !== "ready" ||
      observed.access.root.directory !== target.directory
    )
      return unknown;
    const { access } = observed;
    const unchanged = access.localTargetIsUnchanged;
    if (!unchanged) return unknown;
    return {
      status: "allowed",
      access: {
        root: access.root,
        // 試行の名義は保存済みの開始者を維持する。現在のメールは判定にだけ使う。
        principalId: requester.principalId,
        // 保存I/Oの各段は実体の識別とManifestだけを見る。Git配置の全走査は、
        // この判定と引渡し直前、各段の外部作用の前の確認に限る。
        revalidate: () => ownerIsCurrent() && unchanged(),
        ...(launchOwner && { launchOwner }),
      },
      // 引渡し直前も、メールを読めることと書込みの可否だけを確かめる。観測できなければ判定不能。
      confirmPrincipal: () => {
        try {
          const current = observeLocalGitPrincipal(repository);
          if (current.status !== "read" || current.principalId === null)
            return "unknown";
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
    requester: WorkRequester,
    signal: AbortSignal,
  ): Promise<WorkspaceRequesterAuthority> {
    if (requester.kind !== "shared") return denied;
    if (!sharedEnvironment || signal.aborted || !ownerIsCurrent())
      return unknown;
    let opened: ReturnType<typeof openSharedExecutionAccess>;
    try {
      opened = openSharedExecutionAccess(
        root,
        requester,
        target,
        sharedEnvironment,
      );
    } catch {
      return unknown;
    }
    if (opened.status !== "current")
      return opened.status === "revoked" ? denied : unknown;
    const access = opened.access;
    const watch = dependencies.createExecutionScope(
      { accessRoot: root, ...access },
      undefined,
      undefined,
      () => {},
    );
    let observed: Awaited<ReturnType<typeof watch.refresh>>;
    try {
      observed = watch.startWatching()
        ? await watch.refresh(signal)
        : "unavailable";
    } catch {
      observed = "unavailable";
    }
    if (signal.aborted || !ownerIsCurrent() || observed !== "current") {
      await watch.close();
      if (signal.aborted || !ownerIsCurrent()) return unknown;
      return observed === "revoked" || observed === "target_changed"
        ? denied
        : unknown;
    }
    return {
      status: "allowed",
      access: {
        root: { directory: target.directory },
        principalId: requester.principalId,
        // 停止・取消の合図と、現在の本人紐付け・対象・権限の判定は分ける。
        revalidate: () =>
          ownerIsCurrent() &&
          access.observe() === "current" &&
          watch.permissionIsCurrent(),
        ...(launchOwner && { launchOwner }),
      },
      signal: watch.signal,
      release: watch.close,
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
        // 評価ごとに環境を組み立て直し、作業の保存領域を作り得るためローカル除外を登録する。
        // Rootを検証できなくても評価は従来どおり進め、検証が要る段階でCoordinatorが止める。
        // 除外を登録できなければ評価せず、次のきっかけと見回りに任せる。
        let environment: RepositoryEnvironment;
        try {
          if (output) {
            // 受動診断の初期化に失敗しても、試行の評価は続ける。
            diagnostics ??= import("@qual-lab/crdd-coordinator")
              .then(({ createCoordinatorDiagnosticSink }) =>
                createCoordinatorDiagnosticSink(output),
              )
              .catch(() => undefined);
          }
          const reporter = diagnostics && (await diagnostics);
          if (!current()) return;
          // 除外の登録は、取り出し役の評価の権限（Listenerと保存先の実体が現在のもの）の間だけ書く。
          environment = await prepareEvaluationEnvironment(
            target.directory,
            current,
            dependencies.isolationSettings,
            reporter?.sink,
          );
        } catch {
          return;
        }
        if (!current()) return;
        let evaluated: WorkspaceEvaluation;
        try {
          evaluated = await evaluate(
            readerFor(target, entry.identity),
            environment,
            target.workspaceId,
            signal,
            (requester, authorizationSignal) =>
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
          recordSettledAttempt(
            target,
            entry.identity,
            evaluated.target,
            evaluated.principalId,
          );
          continue;
        }
        // 閉じた試行の次の項目を続けて評価する。待機・判定不能・失敗は次のきっかけに任せる。
        if (evaluated.status === "closed") {
          // 起動前に失敗で閉じた試行は、自動の遷移として取り出し役の名義で記録する。
          recordWorkHistory(
            {
              root: { directory: target.directory },
              principalId: dispatcherPrincipal,
            },
            target.repositoryId,
            "attempt.end",
            "failed",
            {
              taskId: evaluated.taskId,
              attemptId: evaluated.attemptId,
              workspaceId: target.workspaceId,
            },
          );
          continue;
        }
        if (evaluated.status === "ended")
          recordWorkHistory(
            {
              root: { directory: target.directory },
              principalId: dispatcherPrincipal,
            },
            target.repositoryId,
            "objective.end",
            "completed",
            { objectiveId: evaluated.objectiveId },
          );
        break;
      }
    }
  }

  /**
   * 終端を保存した試行の結果を読み、開始者の名義で操作の履歴へ記録する。
   * 結果を読めない場合は記録しない（照会・回復は試行の記録が所有する）。
   */
  function recordSettledAttempt(
    target: WorkDispatchTarget,
    identity: string,
    attempt: Readonly<{ taskId: string; attemptId: string }>,
    principalId: string,
  ) {
    let state: ReturnType<typeof readWorkAttemptState>;
    try {
      state = readWorkAttemptState(
        readerFor(target, identity),
        attempt.taskId,
        attempt.attemptId,
      );
    } catch {
      return;
    }
    if (state.status !== "available" || state.value.state !== "terminal")
      return;
    const outcome = "outcome" in state.value ? state.value.outcome : undefined;
    if (
      outcome !== "completed" &&
      outcome !== "failed" &&
      outcome !== "cancelled"
    )
      return;
    recordWorkHistory(
      { root: { directory: target.directory }, principalId },
      target.repositoryId,
      "attempt.end",
      outcome,
      {
        taskId: attempt.taskId,
        attemptId: attempt.attemptId,
        workspaceId: target.workspaceId,
      },
    );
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
    /** 見回りで、待機行列を持ち得る全作業領域を起こし直す。 */
    startSweep(readRepositories: () => readonly WorkDispatchRepository[]) {
      if (closing || sweeping) return;
      sweeping = startPeriodicTask(
        dependencies.sweepIntervalMs ?? 60_000,
        async (signal) => {
          if (!listenerIsCurrent()) return;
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
      const { repositoryId, directory } = owner;
      const identity = observeDirectoryIdentity(directory);
      if (!identity) return null;
      const key = cancellationKey(identity, owner);
      const run = cancellations.get(key);
      if (
        !run?.isCancellable() ||
        (reference !== undefined && run.reference !== reference) ||
        run.target.repositoryId !== repositoryId ||
        run.target.directory !== directory ||
        !revalidate() ||
        observeDirectoryIdentity(directory) !== identity ||
        cancellations.get(key) !== run ||
        !run.isCancellable()
      )
        return null;
      return run;
    },
    bindListener(
      isCurrent: () => boolean,
      owner?: WorkServerOwner,
      environment?: SharedExecutionEnvironment,
    ) {
      listenerIsCurrent = isCurrent;
      launchOwner = owner;
      sharedEnvironment = environment;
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
      closing = Promise.allSettled([sweeping?.close(), ...running]).then(
        async () => {
          (await diagnostics)?.dispose();
        },
      );
      return closing;
    },
    /**
     * 操作の履歴の診断の購読を止める。要求の受付を閉じ、受け付けた追記を待ち終えた後に呼ぶ。
     * 取り出し役の終了より後に確定した要求の記録失敗も、診断へ出すため。
     */
    stopHistoryDiagnostics() {
      stopHistoryDiagnostics?.();
    },
  };
}

type AttemptPair = Pick<WorkAttemptOwner, "taskId" | "attemptId">;

export type WorkDispatcher = ReturnType<typeof createWorkDispatcher>;
