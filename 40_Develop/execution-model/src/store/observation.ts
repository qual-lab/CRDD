/**
 * 分割保存の所在・実体・初回準備の条件を読み取る。
 * @responsibility ディレクトリの実体・準備結果・読取り不能を区別する。
 * @trace ARCH-000008
 * @boundary 物理的な観測だけ。初期化・後片付け・認可を行わない。
 */
import fs from "node:fs";
import path from "node:path";
import type { WorkLaunchIdentity } from "../workspace/identity.ts";
import { absent, readWorkRecord, workFileIdentity } from "./codec.ts";
import { executionStorageRoot } from "./layout.ts";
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

export const workFormatName = "format.json";
export const workFormat = "uuid-title/v1";

/** 旧版にもUUIDの名前は存在し得るため、配置を公開した版と区別する。 */
export function confirmWorkFormat(works: string) {
  const file = path.join(works, workFormatName);
  if (!absent(`${file}.pending`) || readWorkRecord(file).value !== workFormat)
    throw Error("work_storage_format_unconfirmed");
}

/** 台帳本文は読まず、既知の種類に所属不明の名前がないことを観測する。 */
function confirmTechnicalRecordNames(
  directory: string,
  formatConfirmed: boolean,
) {
  for (const name of fs.readdirSync(directory)) {
    const prefix = name.toLowerCase();
    if (prefix.startsWith("host-operation.")) readHostRecordName(name);
    if (prefix.startsWith("docker-task.")) readDockerRecordName(name);
    if (prefix.startsWith("work-write.")) {
      if (formatConfirmed) {
        const { taskId, objectiveId } = readWriteRecoveryRecordOwner(name);
        if (taskId || objectiveId) continue;
      }
      readWriteRecoveryRecordName(name);
    }
  }
}

/** 形式不明の既存保存に、初回の形式識別子を付けてはならない。 */
export function isWorkCutoverUnconfirmed(root: string) {
  const area = executionStorageRoot(root);
  const works = path.join(area, "works");
  try {
    let formatConfirmed = false;
    if (!absent(works)) {
      directoryIdentity(works);
      const marker = path.join(works, workFormatName);
      if (!absent(marker) || !absent(`${marker}.pending`)) {
        confirmWorkFormat(works);
        formatConfirmed = true;
      } else {
        for (const name of ["tasks", "objectives", "decisions"]) {
          const directory = path.join(works, name);
          if (absent(directory)) continue;
          directoryIdentity(directory);
          if (fs.readdirSync(directory).length) return true;
        }
      }
    }
    const recovery = path.join(area, "recovery");
    if (!absent(recovery)) {
      directoryIdentity(recovery);
      confirmTechnicalRecordNames(recovery, formatConfirmed);
      if (
        !formatConfirmed &&
        fs.readdirSync(recovery).some((name) => {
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
    if (!absent(works)) {
      directoryIdentity(works);
      confirmWorkFormat(works);
      const recovery = path.join(area, "recovery");
      directoryIdentity(recovery);
      confirmTechnicalRecordNames(recovery, true);
      return repository.revalidate() && directoryIdentity(area) === identity
        ? "work"
        : "unknown";
    }
    return repository.revalidate() &&
      directoryIdentity(area) === identity &&
      absent(works)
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
    return fs.readdirSync(directory).every((entry) => {
      if (mayContainLock && entry === workPreparationLockName) return true;
      if (entry !== ".gitkeep") return false;
      const marker = fs.lstatSync(path.join(directory, entry));
      return marker.isFile() && marker.nlink === 1 && marker.size === 0;
    });
  };
  try {
    const initial = absent(area) ? null : directoryIdentity(area);
    return (
      absent(path.join(area, "works")) &&
      (absent(recovery) ||
        (!!directoryIdentity(recovery) &&
          fs.readdirSync(recovery).length === 0)) &&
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
  confirmWorkFormat(works);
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
  const tasks = path.join(candidate, "works", "tasks");
  const objectives = path.join(candidate, "works", "objectives");
  const lockDirectory = path.join(candidate, "lock");
  return {
    ...observeWorkStorageArea(root, [
      candidate,
      tasks,
      objectives,
      lockDirectory,
      ...directories,
    ]),
    repositoryRoot: root,
    lockDirectory,
    objectives,
    tasks,
    taskFile: (id: string) => path.join(tasks, `${id}.json`),
    objectiveFile: (id: string) => path.join(objectives, `${id}.json`),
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

/** Directの初回出版だけを確認する。通常のQueue本文や通常更新の途中版は読まない。 */
export function observePreparedWorkStore(
  root: string,
  directories: readonly string[] = [],
) {
  const area = executionStorageRoot(root);
  const workspaces = path.join(area, "workspaces");
  const store = observeWorkRecords(root, [workspaces, ...directories]);
  const direct = path.join(workspaces, "direct");
  const observeDirect = () => {
    if (!absent(`${direct}.pending`))
      throw Error("work_direct_queue_unconfirmed");
    const identity = directoryIdentity(direct);
    workFileIdentity(path.join(direct, "queue.json"));
    return identity;
  };
  const initial = observeDirect();
  if (isWorkCutoverUnconfirmed(root))
    throw Error("work_storage_format_unconfirmed");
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
