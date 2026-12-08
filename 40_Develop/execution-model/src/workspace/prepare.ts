/**
 * 現行の分割保存とDirectの最初の待ち行列を準備する。
 * @responsibility 初回のロックと配置を確認し、Directの空Queueを先に確定する。
 * @trace ARCH-000008
 * @boundary 元の初回排他と所在を照合する。既存の他方式は読まない。
 */
import fs from "node:fs";
import path from "node:path";
import type { LockReference } from "@qual-lab/crdd-lock";
import { readWriteRecoveryRecordName } from "../store/recovery-record-name.ts";
import { captureWorkWriteRecovery } from "../recovery/work-write.ts";
import {
  ExecutionStorageBlockedError,
  type WorkPreparationFailure,
} from "../store/blocked-error.ts";
import {
  absent,
  encodeRecord,
  finishMatchingWorkPublication,
  publish,
  sameWorkFile,
  workFileIdentity,
} from "../store/codec.ts";
import { executionStorageRoot } from "../store/layout.ts";
import {
  acquireWorkPreparationLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkRecoveryRepository,
  readExecutionStorageBinding,
  workPreparationLockName,
} from "../store/lock.ts";
import {
  canPrepareWorkMaintenanceStorage,
  confirmWorkFormat,
  directoryIdentity,
  isWorkCutoverUnconfirmed,
  observePreparedWorkStore,
  observeWorkPreparationDirectories,
  workFormat,
  workFormatName,
} from "../store/observation.ts";
import {
  type Blocked,
  blocked,
  busy,
  done,
  type Outcome,
  redactUnauthorizedWrite,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import { readQueue } from "./queue.ts";

type PreparationOutcome =
  | Outcome<
      null,
      "lock_contended",
      "storage_unavailable",
      Unconfirmed<
        "work_storage_unconfirmed",
        WorkPreparationFailure | undefined
      >
    >
  | (Blocked<"storage_unavailable"> &
      Readonly<{ preparation: WorkPreparationFailure }>);

type WorkStoragePreparation = Readonly<
  | { status: "ready" }
  | { status: "blocked"; preparation?: WorkPreparationFailure }
  | {
      status: "unconfirmed";
      reference?: LockReference;
      preparation?: WorkPreparationFailure;
    }
>;

function toPublicWorkPreparation(
  result: PreparationOutcome,
):
  | WorkStoragePreparation
  | (Extract<WorkStoragePreparation, { status: "unconfirmed" }> &
      Readonly<{ recoveryId: string }>) {
  switch (result.status) {
    case "done":
      return { status: "ready" } as const;
    case "busy":
      return { status: "blocked" } as const;
    case "blocked":
      return {
        status: "blocked",
        ...("preparation" in result && { preparation: result.preparation }),
      } as const;
    case "unconfirmed": {
      const { locks, recoveryId } = result.retained;
      const publicResult = {
        status: "unconfirmed" as const,
        ...(locks[0] && { reference: locks[0] }),
        ...(result.value && { preparation: result.value }),
      };
      return recoveryId ? { ...publicResult, recoveryId } : publicResult;
    }
  }
}

/** 導入ひな型の空ファイルは保存状態ではない。既知のDirect以外は処置しない。 */
function workspacePreparationHasOnly(
  workspaces: string,
  expected: "direct" | "direct.pending",
) {
  return fs.readdirSync(workspaces).every((name) => {
    if (name === expected) return true;
    if (name !== ".gitkeep") return false;
    const marker = fs.lstatSync(path.join(workspaces, name));
    return marker.isFile() && marker.nlink === 1 && marker.size === 0;
  });
}

/** 初回作成は空の準備途中だけを補完する。作業・途中版・観測不能を空とみなさない。 */
function canPrepareFirstWorkWrite(
  area: string,
  works: string,
  workspaces: string,
  direct: string,
  allowFormatCandidate = false,
) {
  try {
    if (!absent(area)) directoryIdentity(area);
    const recovery = path.join(area, "recovery");
    if (!absent(recovery)) {
      directoryIdentity(recovery);
      if (
        fs.readdirSync(recovery).some((name) => {
          if (!name.startsWith("work-write.")) return true;
          const owners = readWriteRecoveryRecordName(name);
          return !!owners.taskId || !!owners.objectiveId || owners.pending;
        })
      )
        return false;
    }
    const workDirectories = new Set(["tasks", "objectives", "decisions"]);
    if (!absent(works)) {
      directoryIdentity(works);
      for (const entry of fs.readdirSync(works)) {
        if (entry === workFormatName) {
          confirmWorkFormat(works);
          continue;
        }
        if (allowFormatCandidate && entry === `${workFormatName}.pending`) {
          if (!absent(path.join(works, workFormatName))) return false;
          continue;
        }
        if (!workDirectories.has(entry)) return false;
        const directory = path.join(works, entry);
        directoryIdentity(directory);
        if (fs.readdirSync(directory).length !== 0) return false;
      }
    }
    if (!absent(workspaces)) {
      directoryIdentity(workspaces);
      if (!workspacePreparationHasOnly(workspaces, "direct")) return false;
    }
    if (absent(direct)) return true;
    directoryIdentity(direct);
    const files = fs.readdirSync(direct);
    return (
      files.length === 1 &&
      files[0] === "queue.json" &&
      readQueue(path.join(direct, "queue.json")).queue.length === 0
    );
  } catch {
    return false;
  }
}

/** 初回にだけ生じる標準形式の途中版を、通常受付と分けて明示回復する。 */
function observeInitialFormatPublication(
  area: string,
  works: string,
  workspaces: string,
  direct: string,
) {
  const file = path.join(works, workFormatName);
  const pending = `${file}.pending`;
  if (absent(pending) || !absent(file)) return null;
  const markIdentity = workFileIdentity(pending);
  const identities = [area, works].map(directoryIdentity);
  const optional = [workspaces, path.join(area, "recovery")].map(
    (item) => [item, absent(item) ? null : directoryIdentity(item)] as const,
  );
  const canFinish = () =>
    directoryIdentity(area) === identities[0] &&
    directoryIdentity(works) === identities[1] &&
    optional.every(([item, identity]) =>
      identity === null ? absent(item) : directoryIdentity(item) === identity,
    ) &&
    absent(direct) &&
    absent(`${direct}.pending`) &&
    fs
      .readdirSync(works)
      .every(
        (name) =>
          name === workFormatName || name === `${workFormatName}.pending`,
      ) &&
    canPrepareFirstWorkWrite(area, works, workspaces, direct, true);
  return canFinish() &&
    sameWorkFile(pending, markIdentity, encodeRecord(workFormat))
    ? { file, markIdentity, canFinish }
    : null;
}

/**
 * 既存の初期化排他の下で、新しい保存領域の所有を確定する。
 * @trace ARCH-000008
 * @precondition 起動側が対象Repositoryと初期化許可を確定し、過去版の書込みを停止済み。
 * @postcondition 中断後は同じ領域だけを再確認し、他方式の読込み・削除・移行を行わない。
 */
export function prepareWorkStorage(
  root: string,
  revalidate: () => boolean,
  prepareDirectory?: () => boolean,
  observeArea?: (identity: string) => void,
  mode: "initialize" | "first_write" | "recover_direct" = "initialize",
  confirmFirstPlacement?: (held: boolean) => boolean,
  capturePreparedStore?: (
    store: ReturnType<typeof observePreparedWorkStore>,
  ) => void,
): PreparationOutcome {
  const binding = readExecutionStorageBinding(root);
  if (!binding || typeof revalidate !== "function" || revalidate() !== true)
    return blocked("storage_unavailable");
  const area = executionStorageRoot(root);
  const works = path.join(area, "works");
  const workspaces = path.join(area, "workspaces");
  const direct = path.join(workspaces, "direct");
  const pending = `${direct}.pending`;
  if (
    mode === "first_write" &&
    (!canPrepareFirstWorkWrite(area, works, workspaces, direct) ||
      confirmFirstPlacement?.(false) === false)
  )
    return blocked("storage_unavailable");
  let formatPublication: ReturnType<typeof observeInitialFormatPublication> =
    null;
  if (mode === "recover_direct") {
    try {
      for (const directory of [area, path.join(area, "lock"), works])
        directoryIdentity(directory);
      formatPublication = observeInitialFormatPublication(
        area,
        works,
        workspaces,
        direct,
      );
      if (!formatPublication) {
        directoryIdentity(workspaces);
        directoryIdentity(pending);
        confirmWorkFormat(works);
        if (isWorkCutoverUnconfirmed(root) || !absent(direct))
          return blocked("storage_unavailable");
      }
    } catch {
      return blocked("storage_unavailable");
    }
  }
  const held = acquireWorkPreparationLock(
    binding,
    root,
    observeArea,
    mode !== "recover_direct",
  );
  if (held.status !== "acquired") {
    if (isWorkLockContention(held)) return busy("lock_contended");
    if (held.cleanupConfirmed && held.descriptorClosed)
      return blocked("storage_unavailable");
    return unconfirmed(
      "work_storage_unconfirmed",
      {
        locks: held.reference ? [held.reference] : [],
        publication: "not_issued",
      },
      undefined,
    );
  }
  const { lock } = held;
  let preparedLayout = false;
  let effectIssued = false;
  let preparation: WorkPreparationFailure | undefined;
  try {
    const areaIdentity = directoryIdentity(area);
    const assertCurrent = () => {
      if (
        !lock.assertLive() ||
        !revalidate() ||
        directoryIdentity(area) !== areaIdentity ||
        !readExecutionStorageBinding(root, binding)
      )
        throw new Error("work_storage_ownership_unconfirmed");
    };
    assertCurrent();
    if (
      mode === "first_write" &&
      (!canPrepareFirstWorkWrite(area, works, workspaces, direct) ||
        confirmFirstPlacement?.(true) === false)
    )
      throw new Error("work_storage_already_used");
    const recoverQueue = mode === "recover_direct" && !formatPublication;
    if (
      recoverQueue &&
      (absent(works) ||
        !absent(direct) ||
        absent(pending) ||
        isWorkCutoverUnconfirmed(root))
    )
      throw new Error("work_direct_queue_unconfirmed");
    if (mode !== "recover_direct" && absent(works)) {
      if (prepareDirectory) {
        const placement =
          mode === "first_write"
            ? observeWorkPreparationDirectories(root)
            : null;
        if (mode === "first_write" && !placement?.check(false))
          throw new Error("work_storage_ownership_unconfirmed");
        // 初回だけ、Gitプロセスを起動しない既存の除外ファイル準備を行う。
        effectIssued = true;
        if (prepareDirectory() !== true)
          throw new Error("work_directory_preparation_unconfirmed");
        if (placement && !placement.check(false))
          throw new Error("work_storage_ownership_unconfirmed");
      }
      assertCurrent();
      effectIssued = true;
      fs.mkdirSync(works, { mode: 0o700 });
    }
    const ownership = directoryIdentity(works);
    const formatFile = path.join(works, workFormatName);
    if (formatPublication) {
      const format = formatPublication;
      finishMatchingWorkPublication(
        format.file,
        null,
        workFormat,
        () => {
          assertCurrent();
          return format.canFinish();
        },
        () => {
          effectIssued = true;
        },
        { before: null, pending: format.markIdentity },
      );
    } else if (mode !== "recover_direct" && absent(formatFile)) {
      const canPublish = () => {
        assertCurrent();
        return directoryIdentity(works) === ownership;
      };
      effectIssued = true;
      publish(formatFile, null, workFormat, canPublish);
    }
    confirmWorkFormat(works);
    if (absent(direct)) {
      assertCurrent();
      const tasks = path.join(works, "tasks");
      const objectives = path.join(works, "objectives");
      const decisions = path.join(works, "decisions");
      if (!recoverQueue && !absent(tasks)) {
        directoryIdentity(tasks);
        if (fs.readdirSync(tasks).length !== 0)
          throw new Error("work_direct_queue_unconfirmed");
      }
      if (!recoverQueue && absent(workspaces)) {
        effectIssued = true;
        fs.mkdirSync(workspaces, { mode: 0o700 });
      }
      const parent = directoryIdentity(workspaces);
      const recovery = path.join(area, "recovery");
      const recoveryIdentity =
        recoverQueue && !absent(recovery) ? directoryIdentity(recovery) : null;
      if (!recoverQueue) {
        effectIssued = true;
        fs.mkdirSync(pending, { mode: 0o700 });
      }
      const preparedDirect = directoryIdentity(pending);
      const check = () => {
        assertCurrent();
        return (
          directoryIdentity(works) === ownership &&
          directoryIdentity(workspaces) === parent &&
          directoryIdentity(pending) === preparedDirect &&
          absent(direct) &&
          (!recoverQueue ||
            (absent(tasks) &&
              absent(objectives) &&
              absent(decisions) &&
              (recoveryIdentity === null
                ? absent(recovery)
                : directoryIdentity(recovery) === recoveryIdentity)))
        );
      };
      const queue = path.join(pending, "queue.json");
      if (recoverQueue) {
        const version = workFileIdentity(queue);
        const empty = encodeRecord([]);
        const contents = fs.readdirSync(pending);
        if (
          !workspacePreparationHasOnly(workspaces, "direct.pending") ||
          contents.length !== 1 ||
          contents[0] !== "queue.json" ||
          !sameWorkFile(queue, version, empty) ||
          !check()
        )
          throw new Error("work_direct_queue_unconfirmed");
        effectIssued = true;
        fs.renameSync(pending, direct);
        if (
          directoryIdentity(direct) !== preparedDirect ||
          !sameWorkFile(path.join(direct, "queue.json"), version, empty)
        )
          throw new Error("work_direct_queue_unconfirmed");
      } else {
        publish(queue, null, [], check);
        if (!check()) throw new Error("work_direct_queue_unconfirmed");
        fs.renameSync(pending, direct);
      }
    }
    if (mode === "recover_direct" && !effectIssued)
      throw new Error("work_direct_queue_unconfirmed");
    const directIdentity = directoryIdentity(direct);
    if (
      !absent(`${direct}.pending`) ||
      !absent(path.join(direct, "queue.json.pending"))
    )
      throw new Error("work_direct_queue_unconfirmed");
    readQueue(path.join(direct, "queue.json"));
    // Workの子領域が見える前に、Directの待機行列を確定する。
    const prepared = new Map<string, string>();
    for (const directory of [
      path.join(area, "recovery"),
      path.join(works, "objectives"),
      path.join(works, "tasks"),
      path.join(works, "decisions"),
    ]) {
      if (absent(directory)) {
        assertCurrent();
        if (directoryIdentity(works) !== ownership)
          throw new Error("work_storage_ownership_unconfirmed");
        effectIssued = true;
        fs.mkdirSync(directory, { mode: 0o700 });
      }
      prepared.set(directory, directoryIdentity(directory));
    }
    assertCurrent();
    const matchesPreparedDirectories = () =>
      directoryIdentity(works) === ownership &&
      directoryIdentity(direct) === directIdentity &&
      [...prepared].every(
        ([directory, identity]) => directoryIdentity(directory) === identity,
      );
    if (matchesPreparedDirectories()) {
      confirmWorkFormat(works);
      if (capturePreparedStore) {
        const store = observePreparedWorkStore(root);
        assertCurrent();
        if (
          store.binding !== binding ||
          !store.check() ||
          !store.directIsCurrent() ||
          !matchesPreparedDirectories()
        )
          throw new Error("work_storage_ownership_unconfirmed");
        capturePreparedStore(store);
      }
      preparedLayout = true;
    }
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) {
      preparation = Object.freeze({
        reason: error.reason,
        effectIssued: error.effectIssued,
        effectStateUnknown: error.effectStateUnknown,
        cleanupConfirmed: error.cleanupConfirmed,
        retryAllowed: error.retryAllowed,
        recoveryReference: error.recoveryReference,
      });
    }
  }
  const lockFinish = finishWorkLock(lock);
  const preparationNotIssued =
    preparation !== undefined &&
    !preparation.effectIssued &&
    !preparation.effectStateUnknown &&
    preparation.cleanupConfirmed &&
    preparation.recoveryReference === null;
  if (lockFinish.status === "released" && preparationNotIssued)
    return { ...blocked("storage_unavailable"), preparation };
  if (lockFinish.status === "released" && !preparation) {
    if (preparedLayout && revalidate()) return done(null);
    if (!preparedLayout && !effectIssued) return blocked("storage_unavailable");
  }
  return unconfirmed(
    "work_storage_unconfirmed",
    {
      locks: lockFinish.status === "released" ? [] : [lockFinish.reference],
      publication: preparedLayout
        ? "confirmed"
        : preparationNotIssued || (!effectIssued && !preparation)
          ? "not_issued"
          : "unconfirmed",
    },
    preparation,
  );
}

/** 現在観測した標準形式の空Queueだけを明示回復で公開する。 @trace ARCH-000008 */
export function recoverDirectWorkInitialization(
  access: unknown,
): WorkStoragePreparation {
  const authority = observeWorkRecoveryRepository(access);
  if (!authority) return { status: "blocked" } as const;
  const result = prepareWorkStorage(
    authority.repositoryRoot,
    authority.revalidate,
    undefined,
    undefined,
    "recover_direct",
  );
  if (
    result.status === "unconfirmed" &&
    result.retained.locks.length > 0 &&
    !authority.revalidate()
  )
    return { status: "unconfirmed" };
  return toPublicWorkPreparation(result);
}

/** 現行保存が始まっていないことを確認する。現行の途中データは空とみなさない。 */
export function isEmptyUnpreparedWorkStorage(area: string) {
  const works = path.join(area, "works");
  const workspaces = path.join(area, "workspaces");
  const direct = path.join(workspaces, "direct");
  const recovery = path.join(area, "recovery");
  const locks = path.join(area, "lock");
  if (
    !absent(works) ||
    !absent(direct) ||
    !absent(recovery) ||
    !canPrepareFirstWorkWrite(area, works, workspaces, direct)
  )
    return false;
  if (absent(locks)) return true;
  directoryIdentity(locks);
  return absent(path.join(locks, workPreparationLockName));
}

export function observeReadyWorkspaceStorage(root: string) {
  try {
    return observePreparedWorkStore(root);
  } catch {
    return null;
  }
}

/** 初回準備を確定した同じ保存先だけを、定義・作業領域の初回書込みへ渡す。 */
export function prepareBoundWorkStorage(
  repository: Parameters<typeof prepareAuthorizedWorkStorageForFirstWrite>[0],
  initial: NonNullable<ReturnType<typeof observeWorkPreparationDirectories>>,
  prepareDirectory: () => boolean,
) {
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  if (!initial.check(false)) return unavailable;
  let prepared: ReturnType<typeof observePreparedWorkStore> | undefined;
  const preparation = prepareAuthorizedWorkStorageForFirstWrite(
    repository,
    prepareDirectory,
    initial.check,
    undefined,
    (store) => {
      prepared = store;
    },
  );
  if (preparation.status === "unconfirmed") return preparation;
  if ("reason" in preparation && preparation.reason === "not_authorized")
    return preparation;
  if (
    preparation.status === "blocked" &&
    "preparation" in preparation &&
    preparation.preparation
  )
    return { ...preparation, reason: "storage_unavailable" } as const;
  if (preparation.status === "ready") {
    try {
      if (
        initial.check(true) &&
        prepared?.check() &&
        prepared.directIsCurrent()
      )
        return { status: "ready", store: prepared } as const;
    } catch {
      // 初回準備が発行済みのため、未発行には読み替えない。
    }
    return { status: "unconfirmed" } as const;
  }
  if (!initial.canReopen()) return unavailable;
  // 先行要求が準備を確定した場合、元から存在する同じ保存先だけを開く。
  const store = observeReadyWorkspaceStorage(repository.repositoryRoot);
  return store && initial.canReopen()
    ? ({ status: "ready", store } as const)
    : unavailable;
}

function prepareAuthorizedWorkStorageForFirstWrite(
  repository: Pick<
    NonNullable<ReturnType<typeof observeWorkRecoveryRepository>>,
    "repositoryRoot" | "repositoryBinding" | "revalidate"
  >,
  prepareDirectory: () => boolean,
  confirmFirstPlacement?: (held: boolean) => boolean,
  confirmRecoveryPresentation?: () => boolean,
  capturePreparedStore?: (
    store: ReturnType<typeof observePreparedWorkStore>,
  ) => void,
) {
  let areaIsCurrent: (() => boolean) | undefined;
  const captureCurrent = (current: () => boolean) => {
    areaIsCurrent = current;
  };
  let preserve = captureWorkWriteRecovery(
    repository,
    undefined,
    undefined,
    captureCurrent,
    "first_write",
  );
  const result = prepareWorkStorage(
    repository.repositoryRoot,
    repository.revalidate,
    prepareDirectory,
    (observedParent) => {
      preserve ??= captureWorkWriteRecovery(
        repository,
        observedParent,
        undefined,
        captureCurrent,
        "first_write",
      );
    },
    "first_write",
    confirmFirstPlacement,
    capturePreparedStore,
  );
  const recovery =
    result.status === "unconfirmed"
      ? preserve?.(result.retained, undefined, "identified", result.value)
      : undefined;
  if (!repository.revalidate())
    return redactUnauthorizedWrite(
      result.status === "blocked" || result.status === "busy",
    );
  const mayPresent = () => {
    try {
      return (
        !confirmRecoveryPresentation ||
        (confirmRecoveryPresentation() && areaIsCurrent?.() === true)
      );
    } catch {
      return false;
    }
  };
  if (result.status === "unconfirmed" && recovery) {
    const mayRead = mayPresent();
    const confirmed = mayRead && recovery.isCurrent();
    const mayDisclose = mayRead && mayPresent();
    if (!repository.revalidate()) return redactUnauthorizedWrite(false);
    if (!mayDisclose)
      return { status: "unconfirmed", recoveryHidden: true } as const;
    if (confirmed)
      return toPublicWorkPreparation(
        unconfirmed(result.reason, result.retained, result.value, recovery),
      );
  }
  return toPublicWorkPreparation(result);
}

/**
 * 空のRepositoryでの明示診断・修復に、既存の初回準備と回復記録を使う。
 * @trace ARCH-000008
 * @invariant 取消は新規準備だけを止め、未確定の回復参照の公開は現在認可で判断する。
 */
export function prepareWorkMaintenanceStorage(
  access: unknown,
  prepareDirectory: () => boolean,
  mayInitialize: () => boolean,
  confirmRecoveryPresentation?: () => boolean,
) {
  const repository = observeWorkRecoveryRepository(access);
  if (
    !repository ||
    typeof prepareDirectory !== "function" ||
    typeof mayInitialize !== "function"
  )
    return { status: "blocked" } as const;
  const canInitialize = (held: boolean) => {
    try {
      return (
        canPrepareWorkMaintenanceStorage(repository.repositoryRoot, held) &&
        repository.revalidate() &&
        mayInitialize() === true
      );
    } catch {
      return false;
    }
  };
  return prepareAuthorizedWorkStorageForFirstWrite(
    repository,
    () =>
      canInitialize(true) && prepareDirectory() === true && canInitialize(true),
    canInitialize,
    confirmRecoveryPresentation,
  );
}
