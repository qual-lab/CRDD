/**
 * Workspaceの登録・改名・破棄と待ち行列の搬送を扱う。
 * @responsibility 対象Workspaceと保全条件を照合し、外側のGit処置と記録の更新を取り次ぐ。
 * @trace ARCH-000008
 * @boundary 認可・排他・対象の再確認を行い、Git処置は呼出し側から受ける。
 */
import fs from "node:fs";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { loadObjective } from "../objective/record.ts";
import { withWorkRecordRead } from "../store/access.ts";
import {
  absent,
  publish,
  readWorkRecord,
  sameWorkFile,
  trackWorkPublication,
  workFileIdentity,
} from "../store/codec.ts";
import {
  executionStorageRoot,
  isWorkspaceId,
  usableRecordId,
} from "../store/layout.ts";
import {
  acquireWorkLock,
  acquireWorkScopeLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDefinitionRepository,
  readExecutionStorageBinding,
  scopeName,
  withWorkScope,
} from "../store/lock.ts";
import {
  directoryIdentity,
  isWorkRecordFileName,
  observeWorkPreparationDirectories,
  observeWorkRecords,
  observeWorkStorageArea,
  observeWorkStorageLayout,
} from "../store/observation.ts";
import {
  blocked,
  busy,
  done,
  type Outcome,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import { isIncompleteTaskAttempt, loadTask } from "../task/record.ts";
import { findQueueItemMatch, type QueueItem } from "./identity.ts";
import {
  isEmptyUnpreparedWorkStorage,
  observeReadyWorkspaceStorage,
  prepareBoundWorkStorage,
} from "./prepare.ts";
import { readQueue } from "./queue.ts";

type WorkspaceAdmission<T> = Outcome<
  T,
  "lock_contended",
  "storage_unavailable",
  Unconfirmed<"workspace_admission_unconfirmed", T | undefined>
>;

export function observeWorkStore(root: string, workspaceId: string) {
  const area = executionStorageRoot(root);
  const workspaces = path.join(area, "workspaces");
  const workspace = path.join(workspaces, workspaceId);
  return {
    ...observeWorkRecords(root, [
      workspaces,
      workspace,
      path.join(area, "recovery"),
    ]),
    repositoryRoot: root,
    workspaceId,
    queueFile: path.join(workspace, "queue.json"),
    isDeleting: () => workspaceIsDeleting(workspace),
    canUseRegistration: () => {
      const file = path.join(workspace, "workspace.json");
      return (
        absent(`${file}.pending`) &&
        (absent(file)
          ? workspaceId === "direct"
          : !readWorkspaceName(workspace).deleting)
      );
    },
  };
}

/** 保存・HTTP・MCPで同じ表示名を受け付ける。 @trace ARCH-000008 */
export function isWorkspaceDisplayName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value === value.trim() &&
    value.length > 0 &&
    [...value].length <= 128 &&
    !/[\p{Cc}\p{Cs}]/u.test(value)
  );
}

function readWorkspaceName(directory: string) {
  const file = path.join(directory, "workspace.json");
  if (!absent(`${file}.pending`)) throw Error("workspace_name_unconfirmed");
  const identity = workFileIdentity(file);
  const { bytes, value } = readWorkRecord(file);
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !("name" in value) ||
    Object.keys(value).some((key) => key !== "name" && key !== "deleting") ||
    (Object.hasOwn(value, "deleting") &&
      (!("deleting" in value) || value.deleting !== true)) ||
    !isWorkspaceDisplayName(value.name) ||
    !sameWorkFile(file, identity, bytes) ||
    !absent(`${file}.pending`)
  )
    throw Error("workspace_name_unconfirmed");
  return {
    file,
    identity,
    bytes,
    name: value.name,
    deleting: "deleting" in value && value.deleting === true,
  };
}

function workspaceIsDeleting(directory: string): boolean {
  const file = path.join(directory, "workspace.json");
  return (
    !absent(`${file}.pending`) ||
    (!absent(file) && readWorkspaceName(directory).deleting)
  );
}

function registrationStamp(file: string) {
  const state = fs.lstatSync(file, { bigint: true });
  if (!state.isFile() || state.nlink !== 1n)
    throw Error("workspace_name_unconfirmed");
  return `${state.dev}:${state.ino}:${state.birthtimeNs}:${state.mtimeNs}:${state.ctimeNs}:${state.size}`;
}

function observeRegisteredWorkspace(parent: string, id: string) {
  const directory = path.join(parent, id);
  const identity = directoryIdentity(directory);
  const queue = path.join(directory, "queue.json");
  const registrationExists = () =>
    !absent(queue) && !workspaceIsDeleting(directory);
  if (!registrationExists()) return null;
  workFileIdentity(queue);
  const file = path.join(directory, "workspace.json");
  const missingName = () => absent(file) && absent(`${file}.pending`);
  const useDefaultName = id === "direct" && missingName();
  if (!useDefaultName && missingName()) return null;
  const metadata = useDefaultName ? null : readWorkspaceName(directory);
  if (metadata?.deleting) return null;
  const stamp = metadata ? registrationStamp(file) : null;
  const projectionIsCurrent = () => {
    if (directoryIdentity(directory) !== identity || absent(queue))
      return false;
    // Queueの通常更新は作業領域の登録状態を変えない。
    workFileIdentity(queue);
    return metadata === null
      ? missingName()
      : absent(`${file}.pending`) && registrationStamp(file) === stamp;
  };
  const current = () =>
    projectionIsCurrent() &&
    (metadata === null ||
      sameWorkFile(metadata.file, metadata.identity, metadata.bytes)) &&
    projectionIsCurrent();
  return { name: metadata?.name ?? "Direct", current, projectionIsCurrent };
}

function observeWorkspaceRegistry(root: string) {
  const parent = path.join(executionStorageRoot(root), "workspaces");
  return { ...observeWorkStorageArea(root, [parent]), parent };
}

/** 指定したWorkspaceだけの登録を借り、応答前の再照合を同じ実体へ結び付ける。 @trace ARCH-000008 */
export function observeAuthorizedWorkspaceRegistration(
  access: unknown,
  id: string,
) {
  const authority = observeWorkDefinitionRepository(access);
  const unauthorized = { status: "blocked", reason: "not_authorized" } as const;
  if (!authority) return unauthorized;
  if (!isWorkspaceId(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  // Directはリポジトリの作業ツリーそのものなので、保存先を準備する前から存在する。
  if (id === "direct") {
    const direct = observeUnpreparedDirect(authority);
    if (direct === "denied") return unauthorized;
    if (direct) return direct;
  }
  let projectionIsCurrent: (() => boolean) | undefined;
  return withWorkRecordRead(
    authority,
    observeWorkspaceRegistry,
    ({ parent }, canDisclose) => {
      const directory = path.join(parent, id);
      if (absent(directory)) {
        projectionIsCurrent = () => absent(directory);
        if (!authority.revalidate()) return unauthorized;
        return projectionIsCurrent()
          ? ({ status: "missing" } as const)
          : unavailable;
      }
      const registered = observeRegisteredWorkspace(parent, id);
      if (!registered) return unavailable;
      projectionIsCurrent = registered.projectionIsCurrent;
      const current = () => {
        try {
          return (
            canDisclose() &&
            registered.current() &&
            canDisclose() &&
            registered.projectionIsCurrent()
          );
        } catch {
          return false;
        }
      };
      return current()
        ? ({ status: "available", name: registered.name, current } as const)
        : unavailable;
    },
    { projectionIsCurrent: () => projectionIsCurrent?.() ?? true },
  );
}

/**
 * 保存先が未準備で空と確認できる場合に限り、既定のDirectを返す。
 * 確認の間に権限を失えば `denied`、準備済みまたは確認できなければnull。
 */
function observeUnpreparedDirect(
  authority: NonNullable<ReturnType<typeof observeWorkDefinitionRepository>>,
) {
  const area = executionStorageRoot(authority.repositoryRoot);
  try {
    for (let check = 0; check < 3; check += 1) {
      if (!isEmptyUnpreparedWorkStorage(area)) return null;
      if (!authority.revalidate()) return "denied" as const;
    }
  } catch {
    return null;
  }
  return {
    status: "available",
    name: "Direct",
    current: () => {
      try {
        return authority.revalidate() && isEmptyUnpreparedWorkStorage(area);
      } catch {
        return false;
      }
    },
  } as const;
}

/** 登録済みWorkspaceのIDと表示名を返す。実行可否やQueueの中身は投影しない。 @trace ARCH-000008 */
export function listAuthorizedWorkspaces(
  access: unknown,
  page: Readonly<{ limit: number; cursor?: string }>,
) {
  const authority = observeWorkDefinitionRepository(access);
  const unauthorized = { status: "blocked", reason: "not_authorized" } as const;
  if (!authority) return unauthorized;
  const { limit, cursor } = page;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (cursor !== undefined && !isWorkspaceId(cursor))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  try {
    const direct = observeUnpreparedDirect(authority);
    if (direct === "denied") return unauthorized;
    if (direct)
      return {
        status: "available",
        value: {
          // 保存先を準備する前も、Directだけは作業領域として存在する。
          workspaces:
            cursor === undefined
              ? [{ workspaceId: "direct", name: direct.name }]
              : [],
          continuation: null,
        },
      } as const;
    let projectionIsCurrent: (() => boolean) | undefined;
    return withWorkRecordRead(
      authority,
      observeWorkspaceRegistry,
      ({ parent: workspaces }) => {
        if (!absent(path.join(workspaces, "direct.pending")))
          return unavailable;
        const direct = observeRegisteredWorkspace(workspaces, "direct");
        if (!direct) return unavailable;
        const registered: { workspaceId: string; name: string }[] = [];
        const observations = [direct];
        for (const id of fs
          .readdirSync(workspaces)
          .filter(isWorkspaceId)
          .sort()) {
          if (cursor !== undefined && id <= cursor) continue;
          const registeredWorkspace =
            id === "direct"
              ? direct
              : observeRegisteredWorkspace(workspaces, id);
          if (!registeredWorkspace) continue;
          if (id !== "direct") observations.push(registeredWorkspace);
          registered.push({ workspaceId: id, name: registeredWorkspace.name });
          if (registered.length > limit) break;
        }
        if (!authority.revalidate()) return unauthorized;
        if (
          !absent(path.join(workspaces, "direct.pending")) ||
          !observations.every((observation) => observation.current())
        )
          return unavailable;
        const page = registered.slice(0, limit);
        projectionIsCurrent = () =>
          absent(path.join(workspaces, "direct.pending")) &&
          observations.every((observation) =>
            observation.projectionIsCurrent(),
          );
        return {
          status: "available",
          value: {
            workspaces: page,
            continuation:
              registered.length > limit
                ? (page.at(-1)?.workspaceId ?? null)
                : null,
          },
        } as const;
      },
      { projectionIsCurrent: () => projectionIsCurrent?.() ?? true },
    );
  } catch {
    return unavailable;
  }
}

/** 実行と作業領域変更が共有する、Workspaceごとの排他。待機しない。 @trace ARCH-000008 */
export function acquireWorkWorkspaceLock(
  store: Pick<
    ReturnType<typeof observeWorkRecords>,
    "binding" | "lockDirectory"
  >,
  workspaceId: string,
) {
  return acquireWorkScopeLock(store, "dispatch", workspaceId);
}

/** Workspaceの論理所有者だけを、同じ保存領域の現在値から読む。 @trace ARCH-000008 */
export function readWorkspaceObjectiveOwner(
  store: Pick<
    ReturnType<typeof observeWorkStore>,
    "objectives" | "objectiveFile"
  >,
  workspaceId: string,
  canRescan = true,
): Readonly<{ id: string; paused: boolean; first: QueueItem }> | undefined {
  let owner:
    | Readonly<{ id: string; paused: boolean; first: QueueItem }>
    | undefined;
  for (const file of fs.readdirSync(store.objectives)) {
    if (!isWorkRecordFileName(file)) continue;
    if (file.endsWith(".json.pending")) {
      const id = path.basename(file, ".json.pending");
      if (!usableRecordId(id)) throw new Error("objective_record_unconfirmed");
      const pending = path.join(store.objectives, file);
      let objective: ReturnType<typeof loadObjective>["objective"];
      try {
        ({ objective } = loadObjective(pending, id, true));
      } catch (error) {
        // 一覧の後で確定版へ置き換わったときは、現在の一覧で判定し直す。
        if (canRescan && absent(pending))
          return readWorkspaceObjectiveOwner(store, workspaceId, false);
        throw error;
      }
      // 未割当の新規定義は所有権を持たない。確定済みの版は別に照合する。
      if ("workspaceId" in objective && objective.workspaceId === workspaceId)
        throw new Error("workspace_owner_unconfirmed");
      continue;
    }
    if (!file.endsWith(".json"))
      throw new Error("objective_record_unconfirmed");
    const id = path.basename(file, ".json");
    if (!usableRecordId(id)) throw new Error("objective_record_unconfirmed");
    const present = store.objectiveFile(id);
    let objective: ReturnType<typeof loadObjective>["objective"];
    try {
      ({ objective } = loadObjective(present, id, true));
    } catch (error) {
      // 一覧取得後に削除されたことを確認できた場合だけ、一覧から一度やり直す。
      if (canRescan && absent(present) && absent(`${present}.pending`))
        return readWorkspaceObjectiveOwner(store, workspaceId, false);
      throw error;
    }
    if (
      (objective.state === "running" || objective.state === "paused") &&
      objective.workspaceId === workspaceId
    ) {
      if (owner) throw new Error("workspace_owner_unconfirmed");
      owner = {
        id,
        paused: objective.state === "paused",
        first: objective.first,
      };
    }
  }
  return owner;
}

/** 受付からQueue搬送までを、同じWorkspaceの退役から保護する。実行枠は取らない。 @trace ARCH-000008 */
export function withWorkWorkspaceAdmission<T>(
  store: ReturnType<typeof observeWorkStore>,
  workspaceId: string,
  revalidate: () => boolean,
  run: (check: () => boolean, admissionLive: () => boolean) => T,
  mode?: "review_resume",
) {
  return withWorkWorkspaceAdmissionLock(
    store,
    workspaceId,
    revalidate,
    () =>
      !absent(store.queueFile) &&
      (mode === "review_resume" || absent(`${store.queueFile}.pending`)) &&
      store.canUseRegistration(),
    run,
  );
}

function withWorkWorkspaceAdmissionLock<T>(
  store: ReturnType<typeof observeWorkRecords>,
  workspaceId: string,
  revalidate: () => boolean,
  ready: () => boolean,
  run: (check: () => boolean, admissionLive: () => boolean) => T,
): WorkspaceAdmission<T> {
  const current = () => revalidate() && store.check();
  if (!current()) return blocked("storage_unavailable");
  let invoked = false;
  const scope = withWorkScope(
    store,
    scopeName("workspace-admission", workspaceId),
    (admissionLive) => {
      const check = () => current() && admissionLive();
      if (!check() || !ready()) return null;
      invoked = true;
      return { value: run(check, admissionLive) };
    },
  );
  if (scope.status === "busy") return scope;
  const uncertainty = (
    locks: readonly LockReference[],
    value?: T,
  ): WorkspaceAdmission<T> =>
    unconfirmed(
      "workspace_admission_unconfirmed",
      {
        locks,
        // ロックの結果だけでは、処置側の保存が確定したとは言えない。
        publication: invoked ? "unconfirmed" : "not_issued",
      },
      value,
    );
  if (scope.status === "blocked" || scope.value === null)
    return uncertainty(
      scope.status === "unconfirmed" ? scope.retained.locks : [],
    );
  const performed = scope.value;
  const relatedReferences =
    performed.status === "threw" &&
    performed.error instanceof WorkspaceMutationLockUnconfirmed
      ? performed.error.references
      : [];
  const result = performed.status === "returned" ? performed.value : null;
  if (scope.status === "unconfirmed")
    return uncertainty(
      [...scope.retained.locks, ...relatedReferences],
      result?.value,
    );
  if (result) return done(result.value);
  return performed.status === "returned"
    ? blocked("storage_unavailable")
    : uncertainty(relatedReferences);
}

type WorkspaceMutation<T> =
  | Readonly<{ status: "completed"; value: T }>
  | Readonly<{ status: "blocked"; reason: "workspace_busy" | "not_authorized" }>
  | Readonly<{ status: "unconfirmed"; started: boolean }>;

type WorkspaceWriteOutcome<T> = Outcome<
  T,
  "workspace_busy",
  "not_authorized",
  Unconfirmed<"workspace_unconfirmed", boolean>
>;

function unconfirmedWorkspaceWrite(
  started: boolean,
  locks: readonly LockReference[] = [],
) {
  return unconfirmed(
    "workspace_unconfirmed",
    { locks, publication: started ? "unconfirmed" : "not_issued" },
    started,
  );
}

function toPublicWorkspaceMutation<T>(
  result: WorkspaceWriteOutcome<T>,
): WorkspaceMutation<T> {
  if (result.status === "done")
    return { status: "completed", value: result.value };
  if (result.status === "unconfirmed")
    return Object.freeze({ status: "unconfirmed", started: result.value });
  return { status: "blocked", reason: result.reason };
}

class WorkspaceMutationLockUnconfirmed extends Error {
  readonly references: readonly LockReference[];
  constructor(
    reference: LockReference | null,
    relatedReferences: readonly LockReference[] = [],
  ) {
    super("workspace_mutation_lock_unconfirmed");
    this.references = reference
      ? [reference, ...relatedReferences]
      : relatedReferences;
  }
}

/** 作業領域変更を同じ実行枠で排他する。短期保存ロックを取得しない。 @trace ARCH-000008 */
function writeInWorkspace<T>(
  directory: string,
  workspaceId: string,
  authorized: () => boolean,
  mutate: (isCurrent: () => boolean) => T,
  preparedStoreIsCurrent?: () => boolean,
  includeRegistration = false,
): WorkspaceWriteOutcome<T> {
  let lock: Lock | undefined;
  let registrationLock: Lock | undefined;
  let started = false;
  let publishable: (() => boolean) | undefined;
  let deferredReferences: readonly LockReference[] = [];
  const failed = (outer?: LockReference | null) =>
    unconfirmedWorkspaceWrite(
      started,
      outer ? [outer, ...deferredReferences] : deferredReferences,
    );
  let result: WorkspaceWriteOutcome<T>;
  try {
    if (!isWorkspaceId(workspaceId) || authorized() !== true)
      return blocked("not_authorized");
    const binding = readExecutionStorageBinding(directory);
    if (!binding) return failed();
    const current = () =>
      authorized() === true &&
      readExecutionStorageBinding(directory, binding) === binding;
    const layoutInput = { repositoryRoot: directory, revalidate: current };
    const layout = observeWorkStorageLayout(layoutInput);
    if (authorized() !== true) return blocked("not_authorized");
    if (layout === "unknown") return failed();
    if (
      preparedStoreIsCurrent &&
      (layout !== "work" || !preparedStoreIsCurrent())
    )
      return failed();
    let storageCurrent: () => boolean = () =>
      observeWorkStorageLayout(layoutInput) === "uninitialized";
    if (layout === "work") {
      const store = observeWorkRecords(directory);
      if (store.binding !== binding || !store.check()) return failed();
      if (authorized() !== true) return blocked("not_authorized");
      if (preparedStoreIsCurrent && !preparedStoreIsCurrent()) return failed();
      const acquired = acquireWorkWorkspaceLock(store, workspaceId);
      if (acquired.status !== "acquired") {
        if (!isWorkLockContention(acquired)) return failed(acquired.reference);
        if (authorized() !== true) return blocked("not_authorized");
        return store.check() ? busy("workspace_busy") : failed();
      }
      lock = acquired.lock;
      if (includeRegistration) {
        // 実行枠→登録の順で取り、Isolationの作成・破棄と排他する。待たない。
        const registration = acquireWorkScopeLock(
          store,
          "workspace-registration",
          "repository",
        );
        if (registration.status !== "acquired") {
          const finished = finishWorkLock(lock);
          lock = undefined;
          const contended = isWorkLockContention(registration);
          // 実行枠の解放と登録の取得のどちらも確かめられない場合は、両方の参照を返す（R5）。
          const references = [
            ...(finished.status !== "released" ? [finished.reference] : []),
            ...(!contended && registration.reference
              ? [registration.reference]
              : []),
          ];
          if (finished.status !== "released" || !contended)
            return unconfirmedWorkspaceWrite(started, [
              ...references,
              ...deferredReferences,
            ]);
          if (authorized() !== true) return blocked("not_authorized");
          return store.check() ? busy("workspace_busy") : failed();
        }
        registrationLock = registration.lock;
      }
      storageCurrent = preparedStoreIsCurrent
        ? () => store.check() && preparedStoreIsCurrent()
        : store.check;
    }
    publishable = () => current() && storageCurrent();
    const held = () =>
      (!lock || lock.assertLive()) &&
      (!registrationLock || registrationLock.assertLive());
    if (!current()) result = blocked("not_authorized");
    else if (!storageCurrent() || !held()) result = failed();
    else {
      started = true;
      const value = mutate(() => publishable?.() === true && held());
      result = publishable() && held() ? done(value) : failed();
    }
  } catch (error) {
    if (error instanceof WorkspaceMutationLockUnconfirmed)
      deferredReferences = error.references;
    result = failed();
  }
  // 登録→実行枠の順に解放を試み、解放を確かめられなかった全てのロックの参照を返す（R5）。
  const unreleased: LockReference[] = [];
  for (const held of [registrationLock, lock]) {
    if (!held) continue;
    const finished = finishWorkLock(held);
    if (finished.status !== "released") unreleased.push(finished.reference);
  }
  if (unreleased.length > 0)
    return unconfirmedWorkspaceWrite(started, [
      ...unreleased,
      ...deferredReferences,
    ]);
  if (result.status === "done") {
    try {
      if (!publishable?.()) return failed();
    } catch {
      return failed();
    }
  }
  return result;
}

/** 書込み側の利用元には、ロック参照を含まない従来の結果を渡す。 @trace ARCH-000008 */
export function runAuthorizedWorkWorkspaceMutation<T>(
  directory: string,
  workspaceId: string,
  authorized: () => boolean,
  mutate: (isCurrent: () => boolean) => T,
  options?: Readonly<{
    /**
     * 実行枠に続けて、Isolationの作成・破棄と同じ登録の排他（workspace-registration）も待たずに取る。
     * Directの手元のコピー（子の管理領域）を変える操作が使う。保存の準備前は登録が起こり得ないため取らない。
     */
    includeRegistration?: boolean;
  }>,
): WorkspaceMutation<T> {
  return toPublicWorkspaceMutation(
    writeInWorkspace(
      directory,
      workspaceId,
      authorized,
      mutate,
      undefined,
      options?.includeRegistration === true,
    ),
  );
}

/** 実行枠と同じ排他の下で名前のみをCAS更新する。GitやQueueは変更しない。 @trace ARCH-000008 */
export function renameAuthorizedWorkWorkspace(
  directory: string,
  workspaceId: string,
  name: string,
  authorized: () => boolean,
) {
  if (!isWorkspaceId(workspaceId) || !isWorkspaceDisplayName(name))
    return { status: "blocked", reason: "invalid_input" } as const;
  return runAuthorizedWorkWorkspaceMutation(
    directory,
    workspaceId,
    authorized,
    (allowed) => {
      const workspaces = path.join(
        executionStorageRoot(directory),
        "workspaces",
      );
      const parent = path.join(workspaces, workspaceId);
      const store = observeWorkRecords(directory, [workspaces]);
      const current = () => allowed() && store.check();
      if (!current()) throw Error("workspace_name_unconfirmed");
      if (workspaceIsDeleting(parent))
        return {
          status: "blocked",
          reason: "workspace_discard_pending",
        } as const;
      if (absent(parent)) return { status: "missing" } as const;
      const observed = observeRegisteredWorkspace(workspaces, workspaceId);
      if (!observed?.current()) throw Error("workspace_name_unconfirmed");
      if (observed.name !== name) {
        const identity = directoryIdentity(parent);
        const file = path.join(parent, "workspace.json");
        const queue = path.join(parent, "queue.json");
        const prior =
          workspaceId === "direct" && absent(file)
            ? null
            : readWorkspaceName(parent);
        if (!observed.current()) throw Error("workspace_name_unconfirmed");
        publish(file, prior?.bytes ?? null, { name }, () => {
          if (
            !current() ||
            directoryIdentity(parent) !== identity ||
            absent(queue)
          )
            return false;
          // 状態の通常書換えは許すが、登録を示す正規ファイルの消失は許さない。
          workFileIdentity(queue);
          return true;
        });
      }
      return { status: "renamed", workspace: { workspaceId, name } } as const;
    },
  );
}

/** Gitで確定したIsolationだけに空のQueueを公開する。途中の親は再利用しない。 @trace ARCH-000008 */
export function createWorkWorkspace<
  T extends Readonly<{
    status: "completed" | "blocked";
    effectIssued: boolean;
  }>,
>(
  directory: string,
  workspaceId: string,
  workspaceName: string,
  authorized: () => boolean,
  create: (isCurrent: () => boolean) => T,
  preparedStoreIsCurrent: () => boolean,
) {
  const publication: { current?: () => boolean } = {};
  const result = writeInWorkspace(
    directory,
    workspaceId,
    authorized,
    (isCurrent) => {
      const parent = path.join(executionStorageRoot(directory), "workspaces");
      const destination = path.join(parent, workspaceId);
      const store = observeWorkRecords(directory, [parent]);
      const current = () => isCurrent() && store.check();
      if (!current()) throw Error("workspace_creation_unconfirmed");
      if (!absent(destination) && workspaceIsDeleting(destination))
        return {
          status: "blocked",
          reason: "workspace_discard_pending",
        } as const;
      if (!absent(destination))
        return { status: "blocked", reason: "workspace_exists" } as const;
      const name = scopeName("workspace-registration", "repository");
      if (!current()) throw Error("workspace_creation_unconfirmed");
      const registration = acquireWorkLock(store, name);
      if (registration.status !== "acquired") {
        if (isWorkLockContention(registration) && current())
          return { status: "blocked", reason: "lock_contended" } as const;
        throw new WorkspaceMutationLockUnconfirmed(registration.reference);
      }
      let created: T | undefined;
      let failure: { error: unknown } | undefined;
      let owner: string | undefined;
      const worktree = path.join(destination, "worktree");
      const metadataFile = path.join(destination, "workspace.json");
      let metadata: Buffer | undefined;
      let metadataIdentity: string | undefined;
      let identity: string | undefined;
      const checkParent = () =>
        !!owner && current() && directoryIdentity(destination) === owner;
      const checkRegistration = () =>
        checkParent() && registration.lock.assertLive();
      const metadataCurrent = () =>
        metadata !== undefined &&
        metadataIdentity !== undefined &&
        sameWorkFile(metadataFile, metadataIdentity, metadata) &&
        absent(`${metadataFile}.pending`);
      try {
        if (
          !current() ||
          !registration.lock.assertLive() ||
          !absent(destination)
        )
          throw Error("workspace_creation_unconfirmed");
        fs.mkdirSync(destination, { mode: 0o700 });
        owner = directoryIdentity(destination);
        // Gitへ発行する前に名前を確定する。正式Queueがない間は登録済みとしない。
        metadata = publish(
          metadataFile,
          null,
          { name: workspaceName },
          checkRegistration,
          undefined,
          (identity) => {
            metadataIdentity = identity;
          },
        );
        const canIssue = () => checkRegistration() && metadataCurrent();
        if (!canIssue()) throw Error("workspace_creation_unconfirmed");
        created = create(canIssue);
        if (created.status === "completed") {
          if (!checkRegistration())
            throw Error("workspace_creation_unconfirmed");
          identity = directoryIdentity(worktree);
        }
        if (created.status === "blocked" && !created.effectIssued) {
          if (
            !checkRegistration() ||
            !metadataCurrent() ||
            fs
              .readdirSync(destination)
              .some((name) => name !== "workspace.json") ||
            !checkRegistration()
          )
            throw Error("workspace_creation_unconfirmed");
          fs.unlinkSync(metadataFile);
          fs.rmdirSync(destination);
        }
      } catch (error) {
        failure = { error };
      }
      const finished = finishWorkLock(registration.lock);
      if (finished.status !== "released")
        throw new WorkspaceMutationLockUnconfirmed(finished.reference);
      if (failure) throw failure.error;
      if (!created) throw Error("workspace_creation_unconfirmed");
      if (created.status === "completed") {
        const workspace = observeWorkStore(directory, workspaceId);
        const sameWorkspace = () =>
          store.check() &&
          preparedStoreIsCurrent() &&
          workspace.check() &&
          directoryIdentity(destination) === owner &&
          directoryIdentity(worktree) === identity;
        const sameRegistration = () => sameWorkspace() && metadataCurrent();
        publish(
          workspace.queueFile,
          null,
          [],
          () => isCurrent() && sameRegistration(),
        );
        publication.current = () => {
          if (!sameRegistration()) return false;
          readQueue(workspace.queueFile);
          return authorized() === true && sameRegistration();
        };
      }
      return { status: "observed", git: created } as const;
    },
    preparedStoreIsCurrent,
  );
  if (
    result.status === "done" &&
    result.value.status === "observed" &&
    result.value.git.status === "completed"
  ) {
    try {
      if (authorized() === true && publication.current?.())
        return toPublicWorkspaceMutation(result);
    } catch {
      // 作成後の観測不能は成功にしない。
    }
    return toPublicWorkspaceMutation<never>(unconfirmedWorkspaceWrite(true));
  }
  return toPublicWorkspaceMutation(result);
}

function workspaceHasUnfinishedWork(
  store: ReturnType<typeof observeWorkRecords>,
  workspaceId: string,
) {
  for (const [directory, occupied] of [
    [
      store.tasks,
      (file: string, id: string) =>
        loadTask(file, id, "include_deleting").task.attempts.some(
          (a) => a.workspaceId === workspaceId && isIncompleteTaskAttempt(a),
        ),
    ],
    [
      store.objectives,
      (file: string, id: string) => {
        const { objective } = loadObjective(file, id, true);
        return (
          objective.state !== "idle" &&
          objective.state !== "ended" &&
          objective.workspaceId === workspaceId
        );
      },
    ],
  ] as const) {
    for (const name of fs.readdirSync(directory)) {
      if (!isWorkRecordFileName(name)) continue;
      const pending = name.endsWith(".json.pending");
      const suffix = pending ? ".json.pending" : ".json";
      const id = path.basename(name, suffix);
      if (!name.endsWith(suffix) || !usableRecordId(id))
        throw Error("workspace_work_unconfirmed");
      if (!occupied(path.join(directory, name), id)) continue;
      // 未出版の記録は、そのWorkspaceと結び付くときだけ退役を止める。
      if (pending) throw Error("workspace_work_unconfirmed");
      return true;
    }
  }
  return false;
}

/** 調停・受付・実行の残りがないIsolationだけを退役させる。 @trace ARCH-000008 */
export function deleteAuthorizedWorkWorkspace<
  T extends Readonly<{
    status: "completed" | "blocked";
    effectIssued: boolean;
    worktreeRemoved: boolean | null;
    branchRemoved: boolean | null;
  }>,
>(
  directory: string,
  workspaceId: string,
  authorized: () => boolean,
  prepare: (phase: "initial" | "incomplete" | "deleting" | "empty") =>
    | {
        status: "ready";
        metadataOnly?: true;
        remove: (isCurrent: () => boolean) => T;
      }
    | { status: "blocked"; reason: string },
) {
  if (workspaceId === "direct" || !isWorkspaceId(workspaceId))
    return { status: "blocked", reason: "invalid_workspace" } as const;
  const workspaces = path.join(executionStorageRoot(directory), "workspaces");
  const parent = path.join(workspaces, workspaceId);
  const mutation = writeInWorkspace(
    directory,
    workspaceId,
    authorized,
    (dispatchCurrent) => {
      const store = observeWorkRecords(directory, [workspaces]);
      const guarded = withWorkWorkspaceAdmissionLock(
        store,
        workspaceId,
        dispatchCurrent,
        () => true,
        (current) => {
          if (absent(parent))
            return { status: "blocked", reason: "workspace_missing" } as const;
          const identity = directoryIdentity(parent);
          const file = path.join(parent, "workspace.json");
          const namePending = `${file}.pending`;
          const queueFile = path.join(parent, "queue.json");
          const queuePending = `${queueFile}.pending`;
          const namePendingExists = !absent(namePending);
          const nameExists = !absent(file);
          if (nameExists && namePendingExists)
            throw Error("workspace_discard_unconfirmed");
          const metadata = nameExists ? readWorkspaceName(parent) : null;
          const children = fs.readdirSync(parent);
          const queuePendingExists = children.includes("queue.json.pending");
          const savedFiles = ["queue.json", "workspace.json"];
          if (namePendingExists) savedFiles.push("workspace.json.pending");
          if (queuePendingExists) savedFiles.push("queue.json.pending");
          if (
            (!metadata &&
              children.some((name) => name !== "workspace.json.pending")) ||
            children.some(
              (name) => name !== "worktree" && !savedFiles.includes(name),
            )
          )
            return {
              status: "blocked",
              reason: "workspace_materials_retained",
            } as const;
          const queue = absent(queueFile)
            ? null
            : {
                identity: workFileIdentity(queueFile),
                ...readQueue(queueFile),
              };
          const pendingRecords = [
            {
              file: namePending,
              identity: namePendingExists
                ? workFileIdentity(namePending)
                : null,
            },
            {
              file: queuePending,
              identity: queuePendingExists
                ? workFileIdentity(queuePending)
                : null,
            },
          ];
          // 表示名だけが確定した登録では、空Queueの公開前に処理が止まっている。
          // 正式Queueがある場合は、後続書込みの途中版と区別できないため保全する。
          if (queue && (!metadata || queuePendingExists))
            throw Error("workspace_discard_unconfirmed");
          if (
            queue?.queue.length ||
            workspaceHasUnfinishedWork(store, workspaceId)
          )
            return { status: "blocked", reason: "workspace_busy" } as const;
          const registration = acquireWorkScopeLock(
            store,
            "workspace-registration",
            "repository",
          );
          if (registration.status !== "acquired") {
            if (isWorkLockContention(registration) && current())
              return {
                status: "blocked",
                reason: "lock_contended",
              } as const;
            throw new WorkspaceMutationLockUnconfirmed(registration.reference);
          }
          const check = () =>
            current() &&
            registration.lock.assertLive() &&
            directoryIdentity(parent) === identity;
          const incomplete =
            queue === null && (metadata !== null || namePendingExists);
          const canDiscard = () =>
            check() &&
            (!incomplete ||
              (absent(queueFile) &&
                (metadata !== null || absent(file)) &&
                pendingRecords.every(({ file, identity }) =>
                  identity === null
                    ? absent(file)
                    : workFileIdentity(file) === identity,
                ) &&
                fs
                  .readdirSync(parent)
                  .every(
                    (name) => name === "worktree" || savedFiles.includes(name),
                  )));
          const discard = () => {
            if (!check()) throw Error("workspace_discard_unconfirmed");
            const phase = !metadata
              ? "empty"
              : metadata.deleting
                ? "deleting"
                : !queue
                  ? "incomplete"
                  : "initial";
            const target = prepare(phase);
            if (target.status === "blocked") return target;
            if (incomplete && !canDiscard())
              throw Error("workspace_discard_unconfirmed");
            if (metadata && workFileIdentity(file) !== metadata.identity)
              throw Error("workspace_discard_unconfirmed");
            let discardNameIdentity = metadata?.identity;
            const marker =
              metadata &&
              !metadata.deleting &&
              !target.metadataOnly &&
              publish(
                file,
                metadata.bytes,
                { name: metadata.name, deleting: true },
                check,
                undefined,
                (identity) => {
                  discardNameIdentity = identity;
                },
              );
            const sameDiscardName = () =>
              metadata !== null &&
              discardNameIdentity !== undefined &&
              absent(namePending) &&
              sameWorkFile(file, discardNameIdentity, marker || metadata.bytes);
            const canIssue = () =>
              canDiscard() && (metadata === null || sameDiscardName());
            if (!canIssue()) throw Error("workspace_discard_unconfirmed");
            const git = target.remove(canIssue);
            if (git.status === "blocked") {
              if (!git.effectIssued && marker && metadata) {
                if (!check() || !sameDiscardName())
                  throw Error("workspace_discard_unconfirmed");
                publish(file, marker, { name: metadata.name }, check);
              }
              return { status: "observed", git } as const;
            }
            if (
              !git.worktreeRemoved ||
              !git.branchRemoved ||
              !canDiscard() ||
              fs.readdirSync(parent).some((name) => !savedFiles.includes(name))
            )
              throw Error("workspace_discard_unconfirmed");
            if (queue) {
              if (!sameWorkFile(queueFile, queue.identity, queue.bytes))
                throw Error("workspace_discard_unconfirmed");
              fs.unlinkSync(queueFile);
            }
            for (const pending of pendingRecords) {
              if (pending.identity === null) continue;
              if (
                !check() ||
                workFileIdentity(pending.file) !== pending.identity
              )
                throw Error("workspace_discard_unconfirmed");
              fs.unlinkSync(pending.file);
            }
            if (metadata) {
              if (!check() || !sameDiscardName())
                throw Error("workspace_discard_unconfirmed");
              fs.unlinkSync(file);
            }
            fs.rmdirSync(parent);
            return { status: "observed", git } as const;
          };
          let outcome:
            | { status: "returned"; value: ReturnType<typeof discard> }
            | { status: "threw"; error: unknown };
          try {
            outcome = { status: "returned", value: discard() };
          } catch (error) {
            outcome = { status: "threw", error };
          }
          const released = finishWorkLock(registration.lock);
          if (released.status !== "released")
            throw new WorkspaceMutationLockUnconfirmed(released.reference);
          if (outcome.status === "threw") throw outcome.error;
          return outcome.value;
        },
      );
      if (guarded.status === "unconfirmed") {
        const [reference, ...related] = guarded.retained.locks;
        throw new WorkspaceMutationLockUnconfirmed(reference ?? null, related);
      }
      if (guarded.status === "done") return guarded.value;
      return { status: "blocked", reason: guarded.reason } as const;
    },
  );
  if (
    mutation.status === "done" &&
    mutation.value.status === "observed" &&
    mutation.value.git.status === "completed"
  ) {
    try {
      if (absent(parent) && authorized())
        return toPublicWorkspaceMutation(mutation);
    } catch {
      // 破棄の応答は認可と対象の不存在を確認できた場合だけ公開する。
    }
    return toPublicWorkspaceMutation<never>(unconfirmedWorkspaceWrite(true));
  }
  return toPublicWorkspaceMutation(mutation);
}

/** Work短期排他の解放後に、現在も受付済みの同じAttemptだけを搬送する。 @trace ARCH-000008 */
export function registerWaitingAttempt(
  store: ReturnType<typeof observeWorkStore>,
  workspaceId: string,
  item: QueueItem,
  origin: "task" | "objective",
  revalidate: () => boolean,
  generation?: Readonly<{ expected: string | undefined }>,
  reviewDecisionId?: string,
  publication = trackWorkPublication(),
) {
  const name = scopeName("queue", workspaceId);
  const uncertainty = (locks: readonly LockReference[] = []) =>
    unconfirmed(
      locks.length ? "lock_unconfirmed" : "queue_unconfirmed",
      { locks, item: { ...item, workspaceId }, publication: publication.state },
      undefined,
    );
  try {
    if (!revalidate() || !store.check()) return uncertainty();
  } catch {
    return uncertainty();
  }
  const scope = withWorkScope(store, name, (assertLive) => {
    const check = () => revalidate() && store.check() && assertLive();
    const file = store.taskFile(item.taskId);
    if (
      !check() ||
      (reviewDecisionId === undefined &&
        !absent(`${store.queueFile}.pending`)) ||
      !absent(`${file}.pending`)
    )
      throw new Error("work_or_queue_pending");
    const current = loadTask(file, item.taskId, store).task.attempts.find(
      (a) => a.id === item.attemptId,
    );
    if (
      current?.state !== "accepted" ||
      current.workspaceId !== workspaceId ||
      current.origin !== origin ||
      (reviewDecisionId !== undefined &&
        (!current.reviewResume?.ready ||
          current.reviewResume.wait.decisionId !== reviewDecisionId)) ||
      (generation && current.launchGeneration !== generation.expected)
    )
      return "taken" as const;
    const { bytes, queue } = readQueue(store.queueFile);
    const match = findQueueItemMatch(queue, item);
    if (match.status === "alias") throw new Error("queue_identity_unconfirmed");
    if (!absent(`${store.queueFile}.pending`)) {
      if (reviewDecisionId === undefined || match.status !== "missing")
        throw new Error("workspace_queue_pending");
      publication.finish(store.queueFile, bytes, [...queue, item], check);
    } else if (match.status === "missing") {
      publication.write(store.queueFile, bytes, [...queue, item], check);
    }
    return "queued" as const;
  });
  if (scope.status === "busy") return scope;
  if (scope.status === "blocked") return uncertainty();
  if (scope.status === "unconfirmed") return uncertainty(scope.retained.locks);
  return scope.value.status === "returned"
    ? done(scope.value.value)
    : uncertainty();
}

/** 独立作業領域を最初に登録する場合も、定義を追加せず同じ初回準備を通す。 @trace ARCH-000008 */
export function createAuthorizedWorkWorkspace<
  T extends Readonly<{
    status: "completed" | "blocked";
    effectIssued: boolean;
  }>,
>(
  directory: string,
  workspaceId: string,
  name: string,
  authorized: () => boolean,
  create: (isCurrent: () => boolean) => T,
  prepare?: Readonly<{ principalId: string; prepareDirectory: () => boolean }>,
) {
  if (
    workspaceId === "direct" ||
    !isWorkspaceId(workspaceId) ||
    !isWorkspaceDisplayName(name)
  )
    return { status: "blocked", reason: "invalid_workspace" } as const;
  if (!authorized())
    return { status: "blocked", reason: "not_authorized" } as const;
  let store = observeReadyWorkspaceStorage(directory);
  if (prepare) {
    const repository = observeWorkDefinitionRepository({
      root: { directory },
      principalId: prepare.principalId,
      revalidate: authorized,
    });
    if (!repository)
      return authorized()
        ? ({ status: "unconfirmed", started: false } as const)
        : ({ status: "blocked", reason: "not_authorized" } as const);
    if (!store) {
      const initial = observeWorkPreparationDirectories(directory);
      if (!initial) return { status: "unconfirmed", started: false } as const;
      const preparation = prepareBoundWorkStorage(
        repository,
        initial,
        prepare.prepareDirectory,
      );
      if (preparation.status === "unconfirmed")
        return { ...preparation, started: false } as const;
      if (!repository.revalidate())
        return { status: "blocked", reason: "not_authorized" } as const;
      if (preparation.status === "ready") store = preparation.store;
    }
  }
  if (!store) return { status: "unconfirmed", started: false } as const;
  const preparedStore = store;
  return createWorkWorkspace(
    directory,
    workspaceId,
    name,
    authorized,
    create,
    () => preparedStore.check() && preparedStore.directIsCurrent(),
  );
}
