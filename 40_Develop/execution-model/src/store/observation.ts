/**
 * 分割保存の所在・実体・初回準備の条件を読み取る。
 * @responsibility ディレクトリの実体・準備結果・読取り不能を区別する。
 * @trace ARCH-000008
 * @boundary 物理的な観測だけ。初期化・後片付け・認可を行わない。
 */
import fs from "node:fs";
import path from "node:path";
import type { WorkLaunchIdentity } from "../workspace/identity.ts";
import { absent, workFileIdentity } from "./codec.ts";
import {
  executionStorageRoot,
  operationTemporaryDirectory,
  workDefinitionLocations,
} from "./layout.ts";
import {
  observeWorkDispatchGeneration,
  observeWorkRecoveryRepository,
  readExecutionStorageBinding,
  workPreparationLockName,
} from "./lock.ts";
import {
  readDockerRecordName,
  readHostRecordName,
  readWriteRecoveryRecordName,
  readWriteRecoveryRecordOwner,
} from "./recovery-record-name.ts";

/** 現行の正規ディレクトリの実体だけを返す。 */
export function directoryIdentity(directory: string) {
  const current = fs.lstatSync(directory, { bigint: true });
  if (!current.isDirectory() || fs.realpathSync.native(directory) !== directory)
    throw new Error("work_directory_unconfirmed");
  return `${current.dev}:${current.ino}:${current.birthtimeNs}`;
}

/**
 * 操作の一時領域（`.crdd-tmp/tmp/<操作ID>`）が確かにないかを、親の実体と合わせて観測する。
 * 親（`.crdd-tmp`・`.crdd-tmp/tmp`）がない場合は一時領域もないとする（丸ごと消せる使い捨ての領域）。
 * 親がリンク・別種・正規でない場合と、観測の前後で親の実体が変わった場合は例外とし、
 * 不正な親の下の`ENOENT`を不存在に畳まない。一時領域が残る場合はfalse（実体の照合は呼出し側）。
 */
export function operationTemporaryAbsent(
  repositoryRoot: string,
  operationId: string,
): boolean {
  const target = operationTemporaryDirectory(repositoryRoot, operationId);
  const parents = [path.dirname(path.dirname(target)), path.dirname(target)];
  const observeParents = () => {
    const identities: string[] = [];
    for (const parent of parents) {
      if (absent(parent)) return null;
      identities.push(directoryIdentity(parent));
    }
    return identities.join("\0");
  };
  const before = observeParents();
  if (before === null) return true;
  const missing = absent(target);
  if (observeParents() !== before)
    throw new Error("work_operation_temporary_unconfirmed");
  return missing;
}

const workRecordDirectoryNames = new Set(["tasks", "objectives", "decisions"]);

/**
 * 導入ひな型が置く空の印（`.gitkeep`）か。保存の記録ではないため、一覧と空判定の対象から外す。
 * 通常File・単一リンク・空の実体だけを印とし、それ以外の`.gitkeep`は保存側の内容として扱う。
 */
export function isStoragePlaceholder(directory: string, name: string) {
  if (name !== ".gitkeep") return false;
  const marker = fs.lstatSync(path.join(directory, name));
  return marker.isFile() && marker.nlink === 1 && marker.size === 0;
}

/** 空の印を除いた子の名前。 */
export function readStorageNames(directory: string) {
  return fs
    .readdirSync(directory)
    .filter((name) => !isStoragePlaceholder(directory, name));
}

/** 定義の記録・途中版の名前（`<id>.json`・`<id>.json.pending`）か。それ以外の名前は無関係として一覧しない。 */
export function isWorkRecordFileName(name: string) {
  const key = name.toLowerCase();
  return key.endsWith(".json") || key.endsWith(".json.pending");
}

/**
 * 正規の子領域だけを観測する。既知の名前に当たらない項目（空の印等）は読まず変更しない。
 * 大文字小文字だけが違う既知の名前は、別名の疑いとして止める。
 */
export function readWorkRecordDirectories(works: string) {
  directoryIdentity(works);
  return fs.readdirSync(works).flatMap((name) => {
    if (!workRecordDirectoryNames.has(name)) {
      if (workRecordDirectoryNames.has(name.toLowerCase()))
        throw Error("work_storage_layout_unconfirmed");
      return [];
    }
    const directory = path.join(works, name);
    directoryIdentity(directory);
    return [directory];
  });
}

/**
 * `works/`が未作成か、ひな型どおり既知の子領域と空の印だけを持つか（記録・途中版がない）。
 * Directの有無は呼出し側が確認する。
 */
export function isUnpreparedWorks(area: string) {
  const works = path.join(area, "works");
  if (absent(works)) return true;
  // 一覧では読まない未知の名前も、未使用の判定では残存する内容として扱う。
  return (
    readWorkRecordDirectories(works).every(
      (directory) => readStorageNames(directory).length === 0,
    ) &&
    readStorageNames(works).every((name) => workRecordDirectoryNames.has(name))
  );
}

/** 台帳本文は読まず、既知の種類に所属不明の名前がないことを観測する。 */
function confirmTechnicalRecordNames(directory: string, prepared: boolean) {
  for (const name of fs.readdirSync(directory)) {
    const prefix = name.toLowerCase();
    if (prefix.startsWith("host-operation.")) readHostRecordName(name);
    if (prefix.startsWith("docker-task.")) readDockerRecordName(name);
    if (prefix.startsWith("work-write.")) {
      if (prepared) {
        const { taskId, objectiveId } = readWriteRecoveryRecordOwner(name);
        if (taskId || objectiveId) continue;
      }
      readWriteRecoveryRecordName(name);
    }
  }
}

/** 初回準備と既存の作業データを区別し、不明な配置は触らない。 */
export function isWorkStorageUnconfirmed(root: string) {
  const area = executionStorageRoot(root);
  const works = path.join(area, "works");
  try {
    let prepared = false;
    if (!absent(works)) {
      const directories = readWorkRecordDirectories(works);
      const direct = path.join(area, "workspaces", "direct");
      prepared =
        directories.includes(path.join(works, "tasks")) &&
        directories.includes(path.join(works, "objectives")) &&
        !absent(direct);
      if (prepared) observeInitialDirectQueue(direct);
      else if (directories.some((item) => readStorageNames(item).length > 0))
        return true;
    }
    const recovery = path.join(area, "recovery");
    if (!absent(recovery)) {
      directoryIdentity(recovery);
      confirmTechnicalRecordNames(recovery, prepared);
      if (
        !prepared &&
        readStorageNames(recovery).some((name) => {
          if (!name.startsWith("work-write.")) return true;
          const { taskId, objectiveId, pending } =
            readWriteRecoveryRecordName(name);
          return taskId !== undefined || objectiveId !== undefined || pending;
        })
      )
        return true;
    }
    return false;
  } catch {
    return true;
  }
}

/** 初回準備の前に、既存の定義保存先と確認済みの不存在を捕捉する。 */
export function observeWorkPreparationDirectories(root: string) {
  const area = executionStorageRoot(root);
  const works = path.join(area, "works");
  const workspaces = path.join(area, "workspaces");
  const directories = [
    area,
    path.join(area, "lock"),
    works,
    path.join(works, "objectives"),
    path.join(works, "tasks"),
    workspaces,
    path.join(workspaces, "direct"),
  ];
  try {
    const identities = directories.map((directory) =>
      absent(directory) ? null : directoryIdentity(directory),
    );
    const check = (allowPreparedDirectories: boolean) => {
      try {
        return directories.every((directory, index) => {
          const identity = identities[index];
          return identity === null
            ? allowPreparedDirectories || absent(directory)
            : directoryIdentity(directory) === identity;
        });
      } catch {
        return false;
      }
    };
    return {
      check,
      // 開き直せるのは、初回ロックの外でも同じと照合できる既存の領域だけ。
      canReopen: () => identities[0] !== null && check(true),
    };
  } catch {
    return null;
  }
}

/** 現在の作業保存の存在、不存在、観測不能を区別する。 @trace ARCH-000008 */
export function observeWorkStorageLayout(
  repository: Readonly<{
    repositoryRoot: string;
    revalidate: () => boolean;
  }>,
) {
  try {
    const area = executionStorageRoot(repository.repositoryRoot);
    if (absent(area))
      return repository.revalidate() && absent(area)
        ? "uninitialized"
        : "unknown";
    const identity = directoryIdentity(area);
    const works = path.join(area, "works");
    const direct = path.join(area, "workspaces", "direct");
    // ひな型の空の子領域・印だけでDirectもなければ、未作成と同じく初回準備の前とみなす。
    const unprepared = () =>
      isUnpreparedWorks(area) && absent(direct) && absent(`${direct}.pending`);
    if (!absent(works) && !unprepared()) {
      readWorkRecordDirectories(works);
      directoryIdentity(path.join(works, "tasks"));
      directoryIdentity(path.join(works, "objectives"));
      observeInitialDirectQueue(direct);
      const recovery = path.join(area, "recovery");
      directoryIdentity(recovery);
      confirmTechnicalRecordNames(recovery, true);
      return repository.revalidate() && directoryIdentity(area) === identity
        ? "work"
        : "unknown";
    }
    return repository.revalidate() &&
      directoryIdentity(area) === identity &&
      unprepared()
      ? "uninitialized"
      : "unknown";
  } catch {
    return "unknown";
  }
}

/** 現行の技術記録だけが残った保存先を新品とみなさない。 @trace ARCH-000008 */
export function observeWorkTechnicalRecoveryLayout(
  repository: Parameters<typeof observeWorkStorageLayout>[0],
) {
  const layout = observeWorkStorageLayout(repository);
  if (layout !== "uninitialized") return layout;
  const directory = path.join(
    executionStorageRoot(repository.repositoryRoot),
    "recovery",
  );
  const technicalRecordsAbsent = () => {
    if (absent(directory)) return true;
    const before = directoryIdentity(directory);
    return (
      !fs.readdirSync(directory).some((name) => {
        const key = name.toLowerCase();
        return (
          key.startsWith("docker-repair.") ||
          key.startsWith("docker-task.") ||
          key.startsWith("host-operation.") ||
          key === "docker-restart-admission.json" ||
          key === "docker-restart-admission.json.pending"
        );
      }) && directoryIdentity(directory) === before
    );
  };
  try {
    return technicalRecordsAbsent() &&
      observeWorkStorageLayout(repository) === "uninitialized" &&
      technicalRecordsAbsent()
      ? "uninitialized"
      : "unknown";
  } catch {
    return "unknown";
  }
}

/** 同じ初回準備条件を、読取り診断と準備Writerから使う。 @trace ARCH-000008 */
export function canPrepareWorkMaintenanceStorage(
  root: string,
  lockHeld: boolean,
) {
  const area = executionStorageRoot(root);
  const recovery = path.join(area, "recovery");
  const onlyPreparationFiles = (directory: string, mayContainLock: boolean) => {
    if (absent(directory)) return true;
    directoryIdentity(directory);
    return readStorageNames(directory).every(
      (entry) => mayContainLock && entry === workPreparationLockName,
    );
  };
  try {
    const initial = absent(area) ? null : directoryIdentity(area);
    return (
      isUnpreparedWorks(area) &&
      (absent(recovery) ||
        (!!directoryIdentity(recovery) &&
          readStorageNames(recovery).length === 0)) &&
      onlyPreparationFiles(path.join(area, "workspaces"), false) &&
      onlyPreparationFiles(path.join(area, "lock"), lockHeld) &&
      (initial === null ? absent(area) : directoryIdentity(area) === initial)
    );
  } catch {
    return false;
  }
}

/** 診断や修復の新規発行に使用可能な分割保存かを観測する。 @trace ARCH-000008 */
export function observeWorkMaintenanceStorage(access: unknown) {
  const repository = observeWorkRecoveryRepository(access);
  if (!repository) return "unknown";
  const layout = observeWorkTechnicalRecoveryLayout(repository);
  if (layout === "unknown") return layout;
  try {
    const root = executionStorageRoot(repository.repositoryRoot);
    if (layout === "uninitialized") {
      return canPrepareWorkMaintenanceStorage(
        repository.repositoryRoot,
        false,
      ) && repository.revalidate()
        ? "empty"
        : "unknown";
    }
    const area = observePreparedWorkStore(repository.repositoryRoot, [
      path.join(root, "recovery"),
    ]);
    if (
      area.binding === repository.repositoryBinding &&
      repository.revalidate() &&
      area.check() &&
      area.directIsCurrent() &&
      absent(path.join(root, "lock", workPreparationLockName))
    )
      return "work";
  } catch {
    return "unknown";
  }
  return "unknown";
}

/** 新保存の固定Pathと保存実体を借りる。通常操作で初回の共通排他は取得しない。 @trace ARCH-000008 */
export function observeWorkStorageArea(
  root: string,
  directories: readonly string[],
) {
  const area = executionStorageRoot(root);
  const works = path.join(area, "works");
  const binding = readExecutionStorageBinding(root);
  if (!binding) throw new Error("work_storage_unavailable");
  const owned = [
    ...new Set([
      area,
      works,
      path.join(works, "objectives"),
      path.join(works, "tasks"),
      ...directories,
    ]),
  ];
  const identities = owned.map(directoryIdentity);
  readWorkRecordDirectories(works);
  const check = () =>
    readExecutionStorageBinding(root, binding) === binding &&
    owned.every(
      (directory, index) => directoryIdentity(directory) === identities[index],
    );
  return { binding, check };
}

/** 直接読み書きする作業記録の配置と保存先の照合。 */
export type WorkRecordLocations = {
  repositoryRoot: string;
  binding: string;
  check: () => boolean;
  lockDirectory: string;
  objectives: string;
  tasks: string;
  taskFile: (id: string) => string;
  objectiveFile: (id: string) => string;
};

export function observeWorkRecords(
  root: string,
  directories: readonly string[] = [],
): WorkRecordLocations {
  const candidate = executionStorageRoot(root);
  const locations = workDefinitionLocations(root);
  const lockDirectory = path.join(candidate, "lock");
  return {
    ...observeWorkStorageArea(root, [
      candidate,
      locations.tasks,
      locations.objectives,
      lockDirectory,
      ...directories,
    ]),
    repositoryRoot: root,
    lockDirectory,
    ...locations,
  };
}

export type WorkDispatchLockObservation =
  | Readonly<{ status: "matching"; name: string; generation: string }>
  | Readonly<{ status: "missing" | "different" | "unconfirmed" }>;

/** 保存済みの元起動に限って、照会時点の実行枠を観測する。解除権限は発行しない。 @trace ARCH-000008 */
export function observeWorkRecoveryDispatch(
  repository: NonNullable<ReturnType<typeof observeWorkRecoveryRepository>>,
  attempt: WorkLaunchIdentity,
  checkVersion: () => boolean,
): WorkDispatchLockObservation {
  const unknown = { status: "unconfirmed" } as const;
  try {
    const store = observeWorkRecords(repository.repositoryRoot);
    if (
      store.binding !== repository.repositoryBinding ||
      !store.check() ||
      !repository.revalidate()
    )
      return unknown;
    const { name, observation } = observeWorkDispatchGeneration(
      store,
      attempt.workspaceId,
    );
    if (!checkVersion() || !store.check() || !repository.revalidate())
      return unknown;
    if (observation.status !== "present") return { status: observation.status };
    return observation.generation === attempt.launchGeneration
      ? { status: "matching", name, generation: attempt.launchGeneration }
      : { status: "different" };
  } catch {
    return unknown;
  }
}

function observeInitialDirectQueue(direct: string) {
  if (!absent(`${direct}.pending`))
    throw Error("work_direct_queue_unconfirmed");
  const identity = directoryIdentity(direct);
  workFileIdentity(path.join(direct, "queue.json"));
  return identity;
}

/** Directの初回出版だけを確認する。通常のQueue本文や通常更新の途中版は読まない。 */
export function observePreparedWorkStore(
  root: string,
  directories: readonly string[] = [],
) {
  const area = executionStorageRoot(root);
  const workspaces = path.join(area, "workspaces");
  const store = observeWorkRecords(root, [workspaces, ...directories]);
  const direct = path.join(workspaces, "direct");
  const observeDirect = () => observeInitialDirectQueue(direct);
  const initial = observeDirect();
  if (isWorkStorageUnconfirmed(root))
    throw Error("work_storage_layout_unconfirmed");
  return {
    ...store,
    directIsCurrent: () => {
      try {
        return observeDirect() === initial;
      } catch {
        return false;
      }
    },
  };
}
