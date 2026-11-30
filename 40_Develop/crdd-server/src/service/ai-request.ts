/**
 * WorkbenchのAI依頼と開始後の現在認可を扱う。
 * @packageDocumentation
 * @trace ARCH-000012
 * @trace ARCH-000015
 */

import {
  type AuthorizedRepository,
  type FilesystemStoreRoot,
  onAccessStatePublication,
} from "@qual-lab/crdd-access-management";
import { inspectAiSelectionChoice } from "@qual-lab/crdd-configuration-model";
import type {
  ExecutionSelection,
  SingleTaskCommand,
  WorkspaceResult,
} from "@qual-lab/crdd-coordinator";
import { getRepository, type Repository } from "@qual-lab/crdd-version-control";
import {
  matchesSharedRepositoryTarget,
  openSharedExecutionAccess,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
  type SharedRepositoryTarget,
} from "./access.ts";
import {
  executionAccessCheckIntervalMs,
  executionAccessObservationLifetimeMs,
} from "./execution-access-policy.ts";

/** Workbenchが受け付けるAI依頼の用途区分。 */
export type AiRequestMode = "read_only_advice" | "workspace_edit";

/** AI依頼の入力・対象・実行条件を受け付ける要求。 */
export type AiRequestCommand = SingleTaskCommand;

/** AI依頼の受付結果と追跡参照。 */
export type AiRequestStartResult = Readonly<{
  status: "accepted" | "blocked";
  requestId: string | null;
  reason: string | null;
}>;

/** AI依頼の開始・照会・取消・終了を結ぶWorkbench側の操作契約。 */
export type AiRequests = Readonly<{
  start: (
    request: AiRequestCommand,
    signal?: AbortSignal,
    admissionCurrent?: () => boolean,
  ) => Promise<AiRequestStartResult>;
  observe: (
    requestId: string,
    signal?: AbortSignal,
  ) => Promise<AiRequestSnapshot>;
  cancel: (
    requestId: string,
    signal?: AbortSignal,
  ) => Promise<AiRequestSnapshot>;
  join?: (requestId: string) => Promise<void>;
  close?: () => Promise<void>;
}>;

export type AiSession = {
  owner: AiRequests;
  currentId: string | null;
  authorize: () => boolean;
  canWrite: boolean;
};

export type ObservedAiSelection = Readonly<{
  snapshot: AiRequestSnapshot;
  canPublish: () => boolean;
}>;

export type AiSessionOperation =
  | "read"
  | "view"
  | "select"
  | "cancel"
  | AiRequestMode;

type RetirableAiOwner = {
  tasks: Pick<AiRequests, "close">;
  busy: number;
  lastUsed: number;
  retiring?: Promise<void>;
};

/** 容量の整理では、進行中の仕事や終了が確認できない所有者を外さない。 */
export async function retireIdleAiOwner<T extends RetirableAiOwner>(
  owners: Map<string, T>,
) {
  const oldest = [...owners]
    .filter(([, owner]) => owner.busy === 0 && !owner.retiring)
    .sort((left, right) => left[1].lastUsed - right[1].lastUsed)[0];
  if (!oldest) return false;
  const [key, owner] = oldest;
  owner.retiring = Promise.resolve().then(() => owner.tasks.close?.());
  await owner.retiring;
  if (owners.get(key) === owner) owners.delete(key);
  return true;
}

/** OAuthの要求資格と、開始後も存続する同一本人・対象の実行監視を分離する。 */
export function createSharedAiSessions(
  factory: (
    repository: Repository,
    projectId: string,
    principalId: string,
    authorize: () => boolean,
  ) => AiRequests,
) {
  type Publication = { denied: boolean };
  type AccessObservation = {
    host: string;
    reference: string;
    observedAt: number | null;
    currentTarget: () => boolean;
    runtimeSignal: AbortSignal;
    publication: Publication;
  };
  type Owner = {
    tasks: AiRequests;
    opened: boolean;
    busy: number;
    lastUsed: number;
    retiring?: Promise<void>;
    observations: Map<string, AccessObservation>;
  };
  const owners = new Map<string, Owner>();
  const retain = (owner: Owner) => {
    owner.busy++;
    return () => {
      owner.busy--;
      owner.lastUsed = Date.now();
    };
  };
  const selections = new WeakMap<
    object,
    Map<string, { owner: string; requestId: string; publication?: Publication }>
  >();
  const running = new Set<Promise<void>>();
  let closing = false;
  const ownerKey = (
    session: SharedAccessSession,
    repositoryId: string,
    target: {
      repositoryBindingId: string;
      gitHostRepositoryIdentity: string;
      ownerRoot: string;
      projectId: string;
    },
  ) =>
    JSON.stringify([
      session.principal.userId,
      session.principal.accountBindingId,
      repositoryId,
      target.repositoryBindingId,
      target.gitHostRepositoryIdentity,
      target.ownerRoot,
      target.projectId,
    ]);
  async function open(
    root: FilesystemStoreRoot,
    session: SharedAccessSession,
    repositoryId: string,
    operation: AiSessionOperation,
    signal: AbortSignal,
    observedRequestId?: string,
    expectedTarget?: SharedRepositoryTarget,
  ): Promise<AiSession | null> {
    const browser = session.browserSessionKey;
    if (!browser || closing || signal.aborted) return null;
    if (operation === "view" && !selections.get(browser)?.has(repositoryId))
      return null;
    if (operation === "view" || operation === "read") {
      const selection = selections.get(browser)?.get(repositoryId);
      const requestId =
        operation === "view" ? selection?.requestId : observedRequestId;
      const entry =
        selection && requestId === selection.requestId
          ? owners.get(selection.owner)
          : undefined;
      const observation = requestId
        ? entry?.observations.get(requestId)
        : undefined;
      // 次の照会より先に実行が終了しても、選択に確定した拒否を残す。
      if (selection?.requestId === requestId && selection?.publication?.denied)
        return null;
      if (entry && requestId && observation) {
        const fresh = () =>
          !closing &&
          !entry.retiring &&
          !signal.aborted &&
          !observation.publication.denied &&
          !observation.runtimeSignal.aborted &&
          observation.observedAt !== null &&
          performance.now() - observation.observedAt <
            executionAccessObservationLifetimeMs &&
          selections.get(browser)?.get(repositoryId) === selection &&
          entry.observations.get(requestId) === observation &&
          session.isCurrent?.() !== false &&
          session.readHostReference?.(observation.host) ===
            observation.reference;
        if (!fresh()) return null;
        return {
          owner: {
            ...entry.tasks,
            async observe(id, requestSignal) {
              if (id !== requestId || !fresh())
                throw new Error("workbench_ai_access_unavailable");
              const release = retain(entry);
              try {
                return await entry.tasks.observe(id, requestSignal);
              } finally {
                release();
              }
            },
          },
          currentId: requestId,
          canWrite: false,
          authorize: () => fresh() && observation.currentTarget() && fresh(),
        };
      }
    }
    const start =
      operation === "workspace_edit" || operation === "read_only_advice";
    const admission = start
      ? await openSharedExecutionAccess(
          root,
          session,
          repositoryId,
          {
            projectId: null,
            permission: operation === "workspace_edit" ? "write" : "read",
          },
          signal,
        )
      : null;
    const access = start
      ? null
      : await resolveSharedDevelopmentAccess(
          root,
          session,
          repositoryId,
          false,
          signal,
        );
    let ownedAdmission = admission;
    try {
      const target = admission ?? access;
      const authorizeTarget = () =>
        !closing &&
        !signal.aborted &&
        (admission
          ? admission.authorizeRequest()
          : access?.authorize() === true);
      if (
        !target ||
        !authorizeTarget() ||
        (expectedTarget &&
          !matchesSharedRepositoryTarget(expectedTarget, target))
      )
        return null;
      const key = ownerKey(session, repositoryId, target);
      let owner = owners.get(key);
      if (!owner) {
        if (operation === "view") return null;
        while (!owner && owners.size >= 100) {
          const attempted = await retireIdleAiOwner(owners).catch(() => true);
          if (!authorizeTarget()) return null;
          owner = owners.get(key);
          if (!attempted) break;
        }
      }
      if (!owner) {
        if (owners.size >= 100) return null;
        const repository = getRepository(target.ownerRoot);
        if (repository.status !== "completed" || !authorizeTarget())
          return null;
        const { observeBinding } = target;
        owner = {
          tasks: factory(
            repository.capability,
            target.projectId,
            session.principal.userId,
            () => !closing && observeBinding() === "current",
          ),
          opened: false,
          busy: 0,
          lastUsed: Date.now(),
          observations: new Map(),
        };
        owners.set(key, owner);
      }
      const entry = owner;
      if (entry.retiring || (operation === "view" && !entry.opened))
        return null;
      const mustUseExecutionObservation = () => {
        if (operation !== "read" && operation !== "view") return false;
        const selected = selections.get(browser)?.get(repositoryId);
        if (
          !selected ||
          selected.owner !== key ||
          (operation === "read" && selected.requestId !== observedRequestId)
        )
          return false;
        return (
          selected.publication?.denied === true ||
          entry.observations.has(selected.requestId)
        );
      };
      // 過去の依頼として受け付けた後に同じ依頼が選択されたら、監視側の判断を優先する。
      const authorize = () =>
        !entry.retiring &&
        owners.get(key) === entry &&
        !mustUseExecutionObservation() &&
        authorizeTarget();
      const taskOwner = entry.tasks;
      if (admission && !taskOwner.join) return null;
      if (!selections.get(browser)) selections.set(browser, new Map());
      const selection = selections.get(browser);
      if (!selection) return null;
      if (admission) ownedAdmission = null;
      const releaseUnused = () => admission?.close?.();
      let startedPublication: Publication | undefined;
      if (admission)
        signal.addEventListener("abort", releaseUnused, { once: true });
      return {
        owner: {
          ...taskOwner,
          async observe(requestId, requestSignal) {
            if (!authorize())
              throw new Error("workbench_ai_access_unavailable");
            const release = retain(entry);
            try {
              const result = await taskOwner.observe(requestId, requestSignal);
              if (
                operation !== "read" &&
                operation !== "view" &&
                authorize() &&
                result.requestId === requestId &&
                result.mode !== null
              )
                entry.opened = true;
              return result;
            } finally {
              release();
            }
          },
          async cancel(requestId, requestSignal) {
            if (!authorize())
              throw new Error("workbench_ai_access_unavailable");
            const release = retain(entry);
            try {
              return await taskOwner.cancel(requestId, requestSignal);
            } finally {
              release();
            }
          },
          async start(command, requestSignal) {
            signal.removeEventListener("abort", releaseUnused);
            if (
              !admission ||
              !taskOwner.join ||
              command.mode !== operation ||
              !authorize()
            ) {
              releaseUnused();
              return {
                status: "blocked",
                requestId: null,
                reason: "workbench_ai_access_unavailable",
              };
            }
            const stop = new AbortController();
            const done = new AbortController();
            const runtimeSignal = AbortSignal.any([stop.signal, done.signal]);
            const reference = session.readHostReference?.(admission.host);
            const observation: AccessObservation | undefined = reference
              ? {
                  host: admission.host,
                  reference,
                  observedAt: performance.now(),
                  currentTarget: admission.observeTarget,
                  runtimeSignal,
                  publication: { denied: false },
                }
              : undefined;
            let refresh: Promise<void> | undefined;
            const discard = () => stop.abort();
            requestSignal?.addEventListener("abort", discard, { once: true });
            if (requestSignal?.aborted) discard();
            const revoke = () => {
              if (observation) observation.publication.denied = true;
              discard();
            };
            const stopIfRevoked = (status: string) => {
              if (status === "revoked" || status === "target_changed") revoke();
            };
            const revalidate = () => {
              const status = admission.observe();
              if (observation && status !== "current")
                observation.observedAt = null;
              stopIfRevoked(status);
              return undefined;
            };
            const unsubscribe = onAccessStatePublication(root, revalidate);
            admission.revocationSignal?.addEventListener("abort", revoke, {
              once: true,
            });
            const timer = setInterval(() => {
              if (runtimeSignal.aborted) return;
              revalidate();
              if (runtimeSignal.aborted || refresh) return;
              refresh = admission
                .refresh(runtimeSignal)
                .then(
                  (status) => {
                    if (!runtimeSignal.aborted) {
                      if (observation)
                        observation.observedAt =
                          status === "current" ? performance.now() : null;
                      stopIfRevoked(status);
                    }
                  },
                  () => {
                    if (observation) observation.observedAt = null;
                  },
                )
                .finally(() => {
                  refresh = undefined;
                });
            }, executionAccessCheckIntervalMs).unref();
            const close = async () => {
              clearInterval(timer);
              unsubscribe();
              done.abort();
              if (entry.observations.get(command.requestId) === observation)
                entry.observations.delete(command.requestId);
              admission.revocationSignal?.removeEventListener("abort", revoke);
              await refresh;
              admission.close?.();
            };
            const release = retain(entry);
            let transferred = false;
            try {
              if (!authorize())
                return {
                  status: "blocked",
                  requestId: null,
                  reason: "workbench_ai_access_unavailable",
                };
              const result = await taskOwner.start(
                command,
                stop.signal,
                authorize,
              );
              if (
                result.status === "accepted" &&
                result.requestId === command.requestId
              )
                entry.opened = true;
              if (
                result.status === "accepted" &&
                result.requestId === command.requestId &&
                result.reason === null
              ) {
                if (observation)
                  entry.observations.set(command.requestId, observation);
                startedPublication = observation?.publication;
                const settled = taskOwner
                  .join(command.requestId)
                  .then(close, close)
                  .finally(release);
                running.add(settled);
                void settled.then(
                  () => running.delete(settled),
                  () => running.delete(settled),
                );
                transferred = true;
              }
              return result;
            } finally {
              requestSignal?.removeEventListener("abort", discard);
              if (!transferred)
                try {
                  await close();
                } finally {
                  release();
                }
            }
          },
        },
        get currentId() {
          const selected = selection.get(repositoryId);
          return selected?.owner === key ? selected.requestId : null;
        },
        set currentId(id) {
          if (id === null) selection.delete(repositoryId);
          else {
            const selected = selection.get(repositoryId);
            if (
              !startedPublication &&
              selected?.owner === key &&
              selected.requestId === id
            )
              return;
            const publication =
              entry.observations.get(id)?.publication ?? startedPublication;
            selection.set(repositoryId, {
              owner: key,
              requestId: id,
              ...(publication ? { publication } : {}),
            });
          }
        },
        authorize,
        canWrite: access?.canWrite ?? operation === "workspace_edit",
      };
    } finally {
      ownedAdmission?.close?.();
    }
  }
  return {
    open,
    async observeSelected(
      session: SharedAccessSession,
      target: AuthorizedRepository,
      signal: AbortSignal,
    ): Promise<ObservedAiSelection | null> {
      const browser = session.browserSessionKey;
      if (
        !browser ||
        closing ||
        signal.aborted ||
        session.isCurrent?.() === false
      )
        return null;
      const selection = selections.get(browser);
      const selected = selection?.get(target.repositoryId);
      if (!selected || selected.publication?.denied) return null;
      const key = ownerKey(session, target.repositoryId, {
        repositoryBindingId: target.repositoryBindingId,
        gitHostRepositoryIdentity: JSON.stringify(target.hostedRepository),
        ownerRoot: target.root,
        projectId: target.manifest.projectId,
      });
      const owner = selected.owner === key ? owners.get(key) : undefined;
      if (!owner?.opened || owner.retiring) return null;
      const observation = owner.observations.get(selected.requestId);
      const available = () =>
        !selected.publication?.denied &&
        owner.observations.get(selected.requestId) === observation &&
        (!observation ||
          (!observation.publication.denied &&
            !observation.runtimeSignal.aborted &&
            observation.observedAt !== null &&
            performance.now() - observation.observedAt <
              executionAccessObservationLifetimeMs &&
            session.readHostReference?.(observation.host) ===
              observation.reference));
      if (!available()) return null;
      const release = retain(owner);
      let result: AiRequestSnapshot;
      try {
        result = await owner.tasks.observe(selected.requestId, signal);
      } catch {
        // 概要では選択済みの依頼だけを観測不能とする。個別照会は失敗を伝播する。
        result = {
          requestId: selected.requestId,
          mode: null,
          executionSelection: null,
          status: "unknown",
          resultAvailable: false,
          reason: "observation_failed",
          facts: [],
          sharedAnalysis: [],
          additionalInferences: [],
          nextOptions: [],
        };
      } finally {
        release();
      }
      if (result.requestId !== selected.requestId) return null;
      return {
        snapshot: result,
        canPublish: () =>
          !closing &&
          !signal.aborted &&
          !owner.retiring &&
          owners.get(key) === owner &&
          available() &&
          session.isCurrent?.() !== false &&
          selection?.get(target.repositoryId) === selected,
      };
    },
    async close() {
      closing = true;
      const results = await Promise.allSettled(
        [...owners.values()].map(
          ({ tasks, retiring }) => retiring ?? tasks.close?.(),
        ),
      );
      owners.clear();
      const monitors = await Promise.allSettled(running);
      if (
        [...results, ...monitors].some((result) => result.status === "rejected")
      )
        throw new Error("workbench_ai_close_unconfirmed");
    },
  };
}

/**
 * 単体・共有の開始入力を、既存の実行要求に変換する。
 * @responsibility 明示選定と用途を検査し、単体にだけ適用してきた入力条件を維持する。
 * @trace ARCH-000015
 * @boundary 形式の解析と現在認可は受付側、実行可否はCoordinatorが所有する。
 */
export function prepareAiRequestStart(
  input: Readonly<{
    mode: string | null;
    explicitChoice: unknown;
    requestId: string;
    workType: string | null;
    prompt: string;
    allowedPaths: string;
    workspaceId: string | null;
  }>,
  requestScope: "local" | "shared",
): AiRequestCommand {
  const choice =
    input.explicitChoice === undefined
      ? null
      : inspectAiSelectionChoice(input.explicitChoice);
  if (input.explicitChoice !== undefined && !choice)
    throw new Error("workbench_ai_request_choice_invalid");
  const { mode } = input;
  if (mode !== "read_only_advice" && mode !== "workspace_edit")
    throw new Error("workbench_ai_request_mode_invalid");
  const local = requestScope === "local";
  const prompt = local ? input.prompt.trim() : input.prompt;
  const allowedPaths = input.allowedPaths
    .split(/\r?\n/u)
    .map((line) => {
      const value = line.trim();
      return local ? value.replaceAll("\\", "/") : value;
    })
    .filter(Boolean);
  if (local) {
    if (prompt.length === 0 || prompt.length > 16_000)
      throw new Error("workbench_ai_request_prompt_invalid");
    if (
      allowedPaths.length > 64 ||
      new Set(allowedPaths).size !== allowedPaths.length ||
      allowedPaths.some(
        (value) =>
          value.length > 512 ||
          value.startsWith("/") ||
          /^[A-Za-z]:/u.test(value) ||
          value.split("/").includes(".."),
      ) ||
      (mode === "read_only_advice" && allowedPaths.length !== 0) ||
      (mode === "workspace_edit" && allowedPaths.length === 0)
    )
      throw new Error("workbench_ai_request_allowed_paths_invalid");
  }
  const contextReferences = ["PROJECT_CONTEXT.md"];
  const command: AiRequestCommand = {
    requestId: input.requestId,
    mode,
    workType: input.workType?.trim() || null,
    ...(choice ? { choice } : {}),
    prompt,
    contextReferences: local
      ? Object.freeze(contextReferences)
      : contextReferences,
    allowedPaths: local ? Object.freeze(allowedPaths) : allowedPaths,
    workspaceId: input.workspaceId?.trim() || null,
  };
  return local ? Object.freeze(command) : command;
}
/**
 * AI結果の一項目と、その意味を支える正本参照。
 *
 * @responsibility 結果本文を根拠参照から切り離さずWorkbench表示へ搬送する。
 * @trace ARCH-000015
 * @shape textと一件以上のRepository相対参照を持つ。
 * @invariant 参照のない本文を事実、共有分析または追加推論として扱わない。
 * @boundary 外部AI結果とWorkbench表示Modelの境界。
 * @security 参照は表示用Identityであり、任意Path読取りAuthorityを付与しない。
 * @compatibility 利用側はtextとreferencesだけへ依存する。
 */
export type AiResultItem = Readonly<{
  text: string;
  references: readonly string[];
}>;

/** 同一AI依頼の進行・終端・回復情報の公開投影。 */
export type AiRequestSnapshot = Readonly<{
  requestId: string;
  mode: AiRequestMode | null;
  executionSelection: ExecutionSelection | null;
  status:
    | "accepted"
    | "running"
    | "completed"
    | "blocked"
    | "cancelled"
    | "unknown";
  reason: string | null;
  facts: readonly AiResultItem[];
  resultAvailable: boolean;
  sharedAnalysis: readonly AiResultItem[];
  additionalInferences: readonly AiResultItem[];
  nextOptions: readonly AiResultItem[];
  workspaceResult?: WorkspaceResult | null;
  taskId?: string | null;
  attemptId?: string | null;
  operationId?: string | null;
  executionStatus?: string | null;
  primaryFailure?: string | null;
  cleanupConfirmed?: boolean;
  recoveryIds?: readonly string[];
  secondaryFailures?: readonly string[];
}>;
