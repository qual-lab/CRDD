/**
 * Objective・Taskの定義を正本ファイルへ登録し、既存の定義本文を更新する。
 * @responsibility 所属とGraphの確定、定義本文の排他的な保存を所有する。
 * @trace ARCH-000008
 * @boundary 実行モデル内部の保存。受付や実行権限を発行しない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { isResourceId } from "../identity/validation.ts";
import {
  isPlainRecord,
  snapshotPlainArray,
  snapshotStateRecord,
} from "../record/values.ts";
import {
  executionStorageRoot,
  observeWorkDefinitionRepository,
  observeWorkRecoveryRepository,
  readExecutionStorageBinding,
} from "../storage/lock.ts";
import {
  absent,
  encodeRecord,
  finishMatchingWorkPublication,
  publish,
  readSettledWorkRecord,
  sameWorkFile,
  workFileIdentity,
} from "./codec.ts";
import { observeOpenWorkDecision } from "./decision.ts";
import { observeWorkAttemptResources } from "./docker-home.ts";
import { hasAcyclicWorkGraph, type WorkGraph } from "./graph.ts";
import type { ObjectiveControlPublication } from "./lifecycle.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDispatchGeneration,
  scopeName,
  workLockIdentity,
  workTopologyLock,
} from "./lock.ts";
import type { ObjectiveDeletion } from "./objective-deletion.ts";
import {
  canPrepareWorkMaintenanceStorage,
  captureWorkGraph,
  captureWorkObjectiveDefinition,
  captureWorkTaskDefinition,
  createWorkWorkspace,
  isWorkMilestoneFilter,
  isWorkspaceDisplayName,
  isWorkspaceId,
  loadObjective,
  loadTask,
  matchesWorkMilestone,
  observePreparedWorkStore,
  observeWorkRecords,
  prepareWorkStorage,
  readIndexedWorkGraph,
  readWorkRecordPage,
  usableRecordId,
} from "./storage.ts";

const taskKeys = new Set(["kind", "id", "objectiveId", "definition"]);
const taskKeysWithDependencies = new Set([...taskKeys, "requires"]);
const objectiveKeys = new Set(["kind", "id", "definition"]);
const objectivePatchKeys = new Set([
  "purpose",
  "acceptanceCriteria",
  "milestoneId",
]);
const taskPatchKeys = new Set([
  "instruction",
  "acceptanceCriteria",
  "allowedPaths",
  "readPaths",
]);

export type WorkTaskPage = Readonly<{
  tasks: readonly Readonly<{ taskId: string; objectiveId: string | null }>[];
  continuation: string | null;
}>;

/** Taskの選択に必要なIDと所属だけを返し、定義本文と試行は公開しない。 @trace ARCH-000008 */
export function listAuthorizedWorkTasks(
  access: unknown,
  {
    limit,
    cursor,
    milestoneId,
  }: Readonly<{ limit: number; cursor?: string; milestoneId?: string }>,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !isWorkMilestoneFilter(milestoneId) ||
    (cursor !== undefined && !usableRecordId(cursor))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    const current = () => authority.revalidate() && store.check();
    if (store.binding !== authority.repositoryBinding || !current())
      return unavailable;
    const objectiveMilestones = new Map<string, string | undefined>();
    const { rows: tasks, continuation } = readWorkRecordPage(
      store.tasks,
      limit,
      cursor,
      (file, id) => {
        const { task } = loadTask(file, id, true);
        if (milestoneId !== undefined) {
          const owner = task.objectiveId;
          if (owner !== null && !objectiveMilestones.has(owner)) {
            const ownerFile = store.objectiveFile(owner);
            const missing = absent(ownerFile);
            const assigned = missing
              ? undefined
              : loadObjective(ownerFile, owner, true).objective.definition
                  .milestoneId;
            if (missing && !absent(ownerFile))
              throw Error("work_objective_unconfirmed");
            objectiveMilestones.set(owner, assigned);
          }
          if (
            !matchesWorkMilestone(
              milestoneId,
              owner === null ? undefined : objectiveMilestones.get(owner),
            )
          )
            return null;
        }
        return { taskId: task.id, objectiveId: task.objectiveId };
      },
    );
    if (!current()) return unavailable;
    const value: WorkTaskPage = { tasks, continuation };
    return { status: "available", value } as const;
  } catch {
    return unavailable;
  }
}

function captureCreation(value: unknown) {
  const task =
    snapshotStateRecord(value, taskKeysWithDependencies) ??
    snapshotStateRecord(value, taskKeys);
  if (
    task?.kind === "task" &&
    usableRecordId(task.id) &&
    (task.objectiveId === null || usableRecordId(task.objectiveId))
  ) {
    const definition = captureWorkTaskDefinition(task.definition);
    const id = task.id;
    const requires = snapshotPlainArray(
      "requires" in task ? task.requires : [],
      Number.MAX_SAFE_INTEGER,
    );
    if (
      definition &&
      requires.status === "ok" &&
      requires.value.every(usableRecordId) &&
      !requires.value.some(
        (dependency) => dependency.toLowerCase() === id.toLowerCase(),
      ) &&
      new Set(requires.value.map((id) => id.toLowerCase())).size ===
        requires.value.length &&
      (task.objectiveId !== null || requires.value.length === 0)
    )
      return Object.freeze({
        kind: "task",
        id: task.id,
        objectiveId: task.objectiveId,
        definition,
        requires: requires.value,
      } as const);
  }
  const objective = snapshotStateRecord(value, objectiveKeys);
  if (objective?.kind !== "objective" || !usableRecordId(objective.id))
    return null;
  const definition = captureWorkObjectiveDefinition(objective.definition);
  return definition
    ? Object.freeze({
        kind: "objective",
        id: objective.id,
        definition,
      } as const)
    : null;
}

function physicalRecordStatus(file: string) {
  const name = path.basename(file).toLowerCase();
  const names = fs
    .readdirSync(path.dirname(file))
    .map((entry) => entry.toLowerCase());
  if (names.includes(`${name}.pending`)) return "pending";
  return names.includes(name) ? "present" : "missing";
}

function existingRecordStatus(file: string) {
  if (!absent(`${file}.pending`)) return "pending";
  return absent(file) ? "missing" : "present";
}

type DefinitionWriteStatus = "created" | "updated" | "deleted";
type DefinitionWriteResult<
  Success extends DefinitionWriteStatus = DefinitionWriteStatus,
> =
  | Readonly<{ status: Success; id: string }>
  | Readonly<{ status: "missing" }>
  | Readonly<{
      status: "blocked";
      reason:
        | "invalid_input"
        | "not_authorized"
        | "definition_not_permitted"
        | "storage_unavailable"
        | "already_exists"
        | "definition_in_use"
        | "definition_referenced"
        | "membership_unconfirmed"
        | "lock_contended";
    }>
  | Readonly<{
      status: "unconfirmed";
      id: string;
      definitionKind: "task" | "objective";
      definitionObjectiveId: string | null;
      definitionWriteGeneration?: string;
      definitionDeletion?: true;
      recoveryId?: string;
      references: readonly LockReference[];
    }>;

/**
 * 作成専用。永続化の認可と既存の機密検査を済ませた呼出し側だけに供する。
 * @trace ARCH-000008
 * @invariant 依存の追加は削除と同じ参照排他を取る。所属付TaskはObjective、次に物理Task IDを取る。
 * @effect 既存の所属Objectiveの索引を先に保存してからTaskを作る。Queue、Git、実行先を変更しない。
 */
function inspectWorkCreation(
  input: unknown,
  inspectDefinition?: (value: WorkDefinitionContent) => boolean,
) {
  const requested = captureCreation(input);
  if (!requested)
    return { status: "blocked", reason: "invalid_input" } as const;
  if (inspectDefinition) {
    try {
      const content =
        requested.kind === "objective"
          ? { ...requested, taskIds: [], dependencies: [] }
          : requested;
      if (inspectDefinition(content) !== true)
        return {
          status: "blocked",
          reason: "definition_not_permitted",
        } as const;
    } catch {
      return { status: "blocked", reason: "definition_not_permitted" } as const;
    }
  }
  return { requested } as const;
}

function openDefinitionWorkStore(root: string) {
  try {
    return observePreparedWorkStore(root);
  } catch {
    return null;
  }
}

export function createWorkDefinition(
  root: string,
  input: unknown,
  revalidate: () => boolean = () => true,
  inspectDefinition?: (value: WorkDefinitionContent) => boolean,
  recordPublicationUncertainty?: ConfirmDefinitionRecovery,
): DefinitionWriteResult<"created"> {
  const checked = inspectWorkCreation(input, inspectDefinition);
  if (checked.status === "blocked") return checked;
  const store = openDefinitionWorkStore(root);
  return store
    ? saveNewWorkDefinition(
        store,
        checked.requested,
        revalidate,
        recordPublicationUncertainty,
      )
    : { status: "blocked", reason: "storage_unavailable" };
}

function saveNewWorkDefinition(
  store: ReturnType<typeof observePreparedWorkStore>,
  requested: NonNullable<ReturnType<typeof captureCreation>>,
  revalidate: () => boolean,
  recordPublicationUncertainty?: ConfirmDefinitionRecovery,
): DefinitionWriteResult<"created"> {
  const { id, kind, definition } = requested;
  const file =
    kind === "objective" ? store.objectiveFile(id) : store.taskFile(id);
  const names = [
    ...(kind === "task" && requested.requires.length ? [workTopologyLock] : []),
    ...(kind === "task" && requested.objectiveId !== null
      ? [scopeName("objective", requested.objectiveId)]
      : []),
    scopeName(kind, id),
  ];
  return withDefinitionWriteLocks<"created">(
    store,
    names,
    { id, kind, objectiveId: kind === "task" ? requested.objectiveId : null },
    revalidate,
    (check, preserve) => {
      if (!check() || !store.directIsCurrent())
        return { status: "blocked", reason: "storage_unavailable" } as const;
      const current = physicalRecordStatus(file);
      if (current === "pending") return preserve();
      const alreadyExists = {
        status: "blocked",
        reason: "already_exists",
      } as const;
      if (current === "present") return alreadyExists;
      const membershipUnconfirmed = {
        status: "blocked",
        reason: "membership_unconfirmed",
      } as const;
      const otherOwnerReserves = (
        objective: ReturnType<typeof loadObjective>["objective"],
      ) =>
        requested.kind === "task" &&
        objective.id !== requested.objectiveId &&
        objective.taskIds.some(
          (taskId) => taskId.toLowerCase() === id.toLowerCase(),
        );
      // 削除はObjectiveへ先に印を保存し、最後にObjectiveを消す。Taskの不存在を
      // 観測した後なら、まだ中断中の元所有者の印を検査できる。通常のTask登録を
      // リポジトリ全体の参照ロックへ追加しない。
      if (
        requested.kind === "task" &&
        current === "missing" &&
        referencesDefinition(
          store.objectives,
          (candidate, ownerId) => {
            const { objective } = loadObjective(candidate, ownerId, true);
            return (
              (objective.deleting !== undefined &&
                (ownerId.toLowerCase() ===
                  requested.objectiveId?.toLowerCase() ||
                  objective.deleting.taskIds.some(
                    (taskId) => taskId.toLowerCase() === id.toLowerCase(),
                  ))) ||
              otherOwnerReserves(objective)
            );
          },
          {
            committedOnly: true,
            matchPending: (candidate, ownerId) => {
              if (ownerId === requested.objectiveId) return false;
              try {
                return otherOwnerReserves(
                  loadObjective(candidate, ownerId, true).objective,
                );
              } catch (error) {
                // 未完成のJSONはそのまま確定できない。観測そのものの失敗とは区別する。
                if (error instanceof SyntaxError) return false;
                if (
                  error instanceof Error &&
                  "code" in error &&
                  error.code === "ENOENT" &&
                  absent(candidate)
                ) {
                  const settled = store.objectiveFile(ownerId);
                  return (
                    !absent(settled) &&
                    otherOwnerReserves(
                      loadObjective(settled, ownerId, true).objective,
                    )
                  );
                }
                throw error;
              }
            },
          },
        )
      )
        return { status: "blocked", reason: "definition_in_use" } as const;
      let record: unknown;
      if (requested.kind === "task") {
        const task = {
          id,
          objectiveId: requested.objectiveId,
          definition,
          attempts: [],
        };
        if (task.objectiveId !== null) {
          const ownerFile = store.objectiveFile(task.objectiveId);
          const ownerStatus = physicalRecordStatus(ownerFile);
          if (ownerStatus === "missing") return membershipUnconfirmed;
          if (absent(ownerFile)) return preserve();
          const owner = loadObjective(ownerFile, task.objectiveId, true);
          if (
            owner.objective.deleting ||
            isOpenObjective(owner.objective.state)
          )
            return definitionInUse;
          const member = owner.objective.taskIds.find(
            (taskId) => taskId.toLowerCase() === id.toLowerCase(),
          );
          if (member !== undefined) {
            const saved = (owner.objective.dependencies ?? [])
              .filter((edge) => edge.taskId === id)
              .map((edge) => edge.requires);
            const required = new Set(requested.requires);
            if (
              ownerStatus === "pending" ||
              member !== id ||
              saved.length !== required.size ||
              !saved.every((dependency) => required.has(dependency))
            )
              return membershipUnconfirmed;
          }
          for (const dependency of requested.requires) {
            const dependencyFile = store.taskFile(dependency);
            if (existingRecordStatus(dependencyFile) !== "present")
              return membershipUnconfirmed;
            loadTask(dependencyFile, dependency);
          }
          if (member === undefined) {
            const graph = captureWorkGraph(
              [...owner.objective.taskIds, id],
              [
                ...(owner.objective.dependencies ?? []),
                ...requested.requires.map((requires) => ({
                  taskId: id,
                  requires,
                })),
              ],
            );
            if (!graph || !hasAcyclicWorkGraph(graph))
              return membershipUnconfirmed;
            const next = { ...owner.objective, ...graph };
            if (ownerStatus === "pending")
              finishMatchingWorkPublication(
                ownerFile,
                owner.bytes,
                next,
                check,
                () => preserve("create"),
              );
            else
              publish(ownerFile, owner.bytes, next, check, () =>
                preserve("create"),
              );
          }
        }
        record = task;
      } else {
        record = {
          id,
          definition,
          taskIds: [],
          dependencies: [],
          state: "idle",
        };
      }
      publish(file, null, record, check, () => preserve("create"));
      return { status: "created", id } as const;
    },
    recordPublicationUncertainty,
  );
}

const definitionUnavailable = {
  status: "blocked",
  reason: "storage_unavailable",
} as const;

type DefinitionUnconfirmed = Extract<
  DefinitionWriteResult,
  { status: "unconfirmed" }
>;
type ConfirmDefinitionRecovery = (
  result: DefinitionUnconfirmed,
) => string | undefined;

function withDefinitionWriteLocks<Success extends DefinitionWriteStatus>(
  store: ReturnType<typeof observeWorkRecords>,
  names: readonly string[],
  subject: Readonly<{
    id: string;
    kind: "task" | "objective";
    objectiveId: string | null;
    deletion?: true;
  }>,
  revalidate: () => boolean,
  write: (
    check: () => boolean,
    preserve: (
      write?: "create" | "update" | "delete",
    ) => typeof definitionUnavailable,
  ) => DefinitionWriteResult<Success>,
  recordPublicationUncertainty?: ConfirmDefinitionRecovery,
): DefinitionWriteResult<Success> {
  const held: Lock[] = [];
  const references: LockReference[] = [];
  let unconfirmed = false;
  let definitionWriteGeneration: string | undefined;
  let writeStarted = false;
  let preReleaseRecovery: string | undefined;
  let result: DefinitionWriteResult<Success> = definitionUnavailable;
  const uncertainty = (): DefinitionUnconfirmed => ({
    status: "unconfirmed",
    id: subject.id,
    definitionKind: subject.kind,
    definitionObjectiveId: subject.objectiveId,
    ...(definitionWriteGeneration && { definitionWriteGeneration }),
    ...(subject.deletion && { definitionDeletion: true as const }),
    references,
  });
  const check = () =>
    revalidate() && store.check() && held.every((lock) => lock.assertLive());
  try {
    for (const name of names) {
      if (!check()) break;
      const acquired = acquireWorkLock(store, name);
      if (acquired.status !== "acquired") {
        result = {
          status: "blocked",
          reason: isWorkLockContention(acquired)
            ? "lock_contended"
            : "storage_unavailable",
        };
        unconfirmed = !acquired.cleanupConfirmed || !acquired.descriptorClosed;
        if (unconfirmed && acquired.reference)
          references.push(acquired.reference);
        break;
      }
      held.push(acquired.lock);
    }
    const targetLock = held.at(-1);
    if (targetLock && held.length === names.length) {
      result = write(check, (publication) => {
        unconfirmed = true;
        if (publication) writeStarted = true;
        if (publication === "update" || publication === "delete")
          definitionWriteGeneration = targetLock.reference.generation;
        return definitionUnavailable;
      });
      if (
        result.status === "created" ||
        result.status === "updated" ||
        result.status === "deleted"
      )
        unconfirmed = false;
    }
  } catch {
    // 出版を始めたか否かを保持し、途中ファイルを消したり上書きしたりしない。
  } finally {
    if (unconfirmed && writeStarted && recordPublicationUncertainty) {
      try {
        preReleaseRecovery = recordPublicationUncertainty(uncertainty());
      } catch {
        // 回復記録の確定を確認できなければ、元のロックを保全する。
      }
    }
    const retain =
      unconfirmed &&
      writeStarted &&
      !!recordPublicationUncertainty &&
      !preReleaseRecovery;
    for (const lock of held.reverse()) {
      const finished = finishWorkLock(lock, retain ? "retain" : "release");
      if (finished.status === "released") continue;
      unconfirmed = true;
      references.push(finished.reference);
    }
  }
  return unconfirmed
    ? {
        ...uncertainty(),
        ...(preReleaseRecovery && { recoveryId: preReleaseRecovery }),
      }
    : result;
}

function isOpenObjective(
  state: ReturnType<typeof loadObjective>["objective"]["state"],
) {
  return state !== "idle" && state !== "ended";
}

/** 参照の不存在は、途中版や同じ物理名を別表記で含む一覧からは確定しない。 */
function referencesDefinition(
  directory: string,
  matches: (file: string, id: string) => boolean,
  {
    committedOnly = false,
    matchPending,
  }: {
    committedOnly?: boolean;
    matchPending?: (file: string, id: string) => boolean;
  } = {},
): boolean {
  const seen = new Set<string>();
  for (const name of fs.readdirSync(directory)) {
    // 削除中の印の確認は、確定済みのObjectiveだけに依存する。未確定の版では削除を始めない。
    if (
      committedOnly &&
      name.endsWith(".json.pending") &&
      usableRecordId(name.slice(0, -13))
    ) {
      if (matchPending?.(path.join(directory, name), name.slice(0, -13)))
        return true;
      continue;
    }
    const id = name.slice(0, -5);
    if (
      !name.endsWith(".json") ||
      !usableRecordId(id) ||
      seen.has(id.toLowerCase())
    )
      throw Error("work_references_unconfirmed");
    seen.add(id.toLowerCase());
    const file = path.join(directory, name);
    if (!committedOnly && !absent(`${file}.pending`))
      throw Error("work_references_unconfirmed");
    if (matches(file, id)) return true;
  }
  return false;
}

function deletionRecordStatus(file: string) {
  const name = path.basename(file);
  const folded = name.toLowerCase();
  const names = fs.readdirSync(path.dirname(file));
  if (names.some((entry) => entry.toLowerCase() === `${folded}.pending`))
    return "unconfirmed";
  const records = names.filter((entry) => entry.toLowerCase() === folded);
  if (records.length === 0) return "missing";
  return records.length === 1 && records[0] === name
    ? "present"
    : "unconfirmed";
}

/** Taskが既にない再送では、残っている所属索引だけを対象にする。 */
function findIndexedTaskOwner(store: DefinitionStore, id: string) {
  let owner: string | null = null;
  const folded = id.toLowerCase();
  referencesDefinition(
    store.objectives,
    (file, candidate) => {
      const { objective } = loadObjective(file, candidate, true);
      const member = objective.taskIds.find(
        (entry) => entry.toLowerCase() === folded,
      );
      if (member !== undefined) {
        if (member !== id || owner !== null)
          throw Error("work_membership_unconfirmed");
        owner = candidate;
      }
      return false;
    },
    { committedOnly: true },
  );
  return owner;
}

type DefinitionStore = ReturnType<typeof observeWorkRecords>;
type SavedTask = ReturnType<typeof loadTask>["task"];
const definitionInUse = {
  status: "blocked",
  reason: "definition_in_use",
} as const;

function checkTaskDeletion(
  store: DefinitionStore,
  authority: WorkWriteAuthority,
  task: SavedTask,
) {
  if (task.attempts.some(({ state }) => state !== "terminal"))
    return definitionInUse;
  if (task.attempts.length === 0) return null;
  const dispatch = observeAttemptDispatch(store, task.attempts);
  if (dispatch !== "none")
    return dispatch === "open" ? definitionInUse : definitionUnavailable;
  const write = observeAttemptWriteRecovery(authority, task.id, task.attempts);
  if (write !== "none")
    return write === "open" ? definitionInUse : definitionUnavailable;
  const resources = observeWorkAttemptResources(
    authority.repositoryRoot,
    authority.repositoryBinding,
    task.id,
    task.attempts,
  );
  return resources === "none"
    ? null
    : resources === "open"
      ? definitionInUse
      : definitionUnavailable;
}

function deleteObjectiveAndTasks(
  store: DefinitionStore,
  authority: WorkWriteAuthority,
  id: string,
  check: () => boolean,
  markUnconfirmed: (publication?: "delete") => typeof definitionUnavailable,
  decision: (
    kind: "objective" | "task",
    id: string,
  ) => "open" | "none" | "unconfirmed",
) {
  const objectiveFile = store.objectiveFile(id);
  const objectiveStatus = deletionRecordStatus(objectiveFile);
  if (objectiveStatus === "unconfirmed") return definitionUnavailable;
  if (objectiveStatus === "missing") return { status: "missing" } as const;
  const { bytes, objective: definition } = loadObjective(
    objectiveFile,
    id,
    true,
  );
  const existing = definition.deleting;
  if (existing) markUnconfirmed("delete");
  if (isOpenObjective(definition.state)) return definitionInUse;
  const owned = new Map<
    string,
    ReturnType<typeof loadTask> & { file: string }
  >();
  referencesDefinition(store.tasks, (file, taskId) => {
    const loaded = loadTask(file, taskId, true);
    if (loaded.task.objectiveId?.toLowerCase() === id.toLowerCase()) {
      if (loaded.task.objectiveId !== id)
        throw Error("work_membership_unconfirmed");
      owned.set(taskId, { ...loaded, file });
    }
    return false;
  });
  const taskIds = new Set(existing ? existing.taskIds : owned.keys());
  if (
    [...owned.keys()].some((taskId) => !taskIds.has(taskId)) ||
    definition.taskIds.some(
      (taskId) =>
        !taskIds.has(taskId) &&
        deletionRecordStatus(store.taskFile(taskId)) !== "missing",
    )
  )
    return definitionUnavailable;
  const foldedIds = new Set([...taskIds].map((taskId) => taskId.toLowerCase()));
  if (
    !existing &&
    referencesDefinition(store.objectives, (file, otherId) => {
      if (otherId === id) return false;
      const { objective } = loadObjective(file, otherId, true);
      return (
        objective.taskIds.some((member) =>
          foldedIds.has(member.toLowerCase()),
        ) ||
        objective.dependencies?.some(({ requires }) =>
          foldedIds.has(requires.toLowerCase()),
        ) === true
      );
    })
  )
    return definitionInUse;
  if (!existing) {
    let answer = decision("objective", id);
    if (answer !== "none")
      return answer === "open" ? definitionInUse : definitionUnavailable;
    for (const [taskId, { task }] of owned) {
      const blocked = checkTaskDeletion(store, authority, task);
      if (blocked) return blocked;
      answer = decision("task", taskId);
      if (answer !== "none")
        return answer === "open" ? definitionInUse : definitionUnavailable;
    }
  }
  const deletion: ObjectiveDeletion = existing ?? {
    taskIds: [...owned.keys()].sort(),
  };
  if (!existing)
    publish(
      objectiveFile,
      bytes,
      { ...definition, deleting: deletion },
      check,
      () => markUnconfirmed("delete"),
    );
  for (const taskId of deletion.taskIds) {
    const target = owned.get(taskId);
    if (!target) {
      if (
        !existing ||
        deletionRecordStatus(store.taskFile(taskId)) !== "missing"
      )
        return definitionUnavailable;
      continue;
    }
    if (!check()) return definitionUnavailable;
    fs.unlinkSync(target.file);
  }
  const remainingNames = new Set(
    fs.readdirSync(store.tasks).map((name) => name.toLowerCase()),
  );
  if (
    !check() ||
    deletion.taskIds.some((taskId) => {
      const name = `${taskId.toLowerCase()}.json`;
      return remainingNames.has(name) || remainingNames.has(`${name}.pending`);
    })
  )
    return definitionUnavailable;
  try {
    fs.unlinkSync(objectiveFile);
  } catch {
    // 削除済みなのに完了通知だけ失った場合、元のロック内で不存在を確定する。
    // 存在や観測不能なら成功にはせず、回復記録へつなぐ。
  }
  if (!check() || deletionRecordStatus(objectiveFile) !== "missing")
    return definitionUnavailable;
  return { status: "deleted", id } as const;
}

/**
 * 他の定義や未完了の処置を変えず、参照されていない正本だけを削除する。
 * @trace ARCH-000008
 * @invariant 判断の確認は、判断Writerが使う対象ロックを保持している間に行う。
 */
export function deleteAuthorizedWorkDefinition(
  access: unknown,
  kind: "task" | "objective",
  id: unknown,
) {
  return deleteWorkDefinition(access, kind, id);
}

/** 削除の正本処理。判断観測の差し替えは結合試験の故障注入に限る。 */
export function deleteWorkDefinition(
  access: unknown,
  kind: "task" | "objective",
  id: unknown,
  observeOpenDecision?: (
    target: Readonly<{ kind: "task" | "objective"; id: string }>,
  ) => "open" | "none" | "unconfirmed",
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if ((kind !== "task" && kind !== "objective") || !usableRecordId(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  const busy = { status: "blocked", reason: "definition_in_use" } as const;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    const current = () => store.check() && authority.revalidate();
    if (store.binding !== authority.repositoryBinding || !current())
      return definitionUnavailable;
    const file = kind === "task" ? store.taskFile(id) : store.objectiveFile(id);
    const initial = kind === "task" ? deletionRecordStatus(file) : null;
    const objectiveId =
      initial === "present"
        ? loadTask(file, id).task.objectiveId
        : initial === "missing"
          ? findIndexedTaskOwner(store, id)
          : null;
    const locks = [
      workTopologyLock,
      ...(objectiveId === null ? [] : [scopeName("objective", objectiveId)]),
      scopeName(kind, id),
    ];
    const preserve = captureWorkWriteRecovery(authority);
    const folded = id.toLowerCase();
    const result = withDefinitionWriteLocks<"deleted">(
      store,
      locks,
      { id, kind, objectiveId, deletion: true },
      current,
      (check, markUnconfirmed) => {
        const decision = (kind: "objective" | "task", id: string) =>
          observeOpenDecision
            ? observeOpenDecision({ kind, id })
            : observeOpenWorkDecision(authority.repositoryRoot, { kind, id });
        if (kind === "objective")
          return deleteObjectiveAndTasks(
            store,
            authority,
            id,
            check,
            markUnconfirmed,
            decision,
          );
        const status = deletionRecordStatus(file);
        if (status === "unconfirmed") return definitionUnavailable;
        if (status === "missing" && objectiveId === null)
          return { status: "missing" } as const;
        const identity = status === "present" ? workFileIdentity(file) : null;
        const record = status === "present" ? loadTask(file, id, true) : null;
        if (record && record.task.objectiveId !== objectiveId)
          return definitionUnavailable;
        const ownerFile =
          objectiveId === null ? null : store.objectiveFile(objectiveId);
        const owner =
          ownerFile && objectiveId !== null
            ? loadObjective(ownerFile, objectiveId, true)
            : null;
        const member = owner?.objective.taskIds.find(
          (entry) => entry.toLowerCase() === folded,
        );
        if (member !== undefined && member !== id) return definitionUnavailable;
        if (
          owner?.objective.deleting ||
          owner?.objective.state === "running" ||
          owner?.objective.state === "paused" ||
          (owner?.objective.state === "waiting" &&
            owner.objective.first.taskId === id)
        )
          return busy;
        if (
          ownerFile &&
          record &&
          deletionRecordStatus(ownerFile) !== "present"
        )
          return definitionUnavailable;
        if (
          referencesDefinition(
            store.objectives,
            (candidate, candidateId) => {
              const objective =
                candidateId === objectiveId && owner
                  ? owner.objective
                  : loadObjective(candidate, candidateId, true).objective;
              return (
                (candidateId !== objectiveId &&
                  objective.taskIds.some(
                    (member) => member.toLowerCase() === folded,
                  )) ||
                objective.dependencies?.some(
                  ({ requires }) => requires.toLowerCase() === folded,
                ) === true
              );
            },
            { committedOnly: status === "missing" },
          )
        )
          return {
            status: "blocked",
            reason: "definition_referenced",
          } as const;
        if (record && identity) {
          const blocked = checkTaskDeletion(store, authority, record.task);
          if (blocked) return blocked;
          const answer = decision(kind, id);
          if (answer === "open") return busy;
          if (
            answer !== "none" ||
            !check() ||
            deletionRecordStatus(file) !== "present" ||
            !sameWorkFile(file, identity, record.bytes)
          )
            return definitionUnavailable;
          markUnconfirmed("delete");
          fs.unlinkSync(file);
        }
        if (!check() || deletionRecordStatus(file) !== "missing")
          return definitionUnavailable;
        if (ownerFile && owner) {
          if (member !== undefined) {
            const next = {
              ...owner.objective,
              taskIds: owner.objective.taskIds.filter((entry) => entry !== id),
              ...(owner.objective.dependencies && {
                dependencies: owner.objective.dependencies.filter(
                  ({ taskId }) => taskId !== id,
                ),
              }),
            };
            if (physicalRecordStatus(ownerFile) === "pending")
              finishMatchingWorkPublication(
                ownerFile,
                owner.bytes,
                next,
                check,
                () => markUnconfirmed("delete"),
              );
            else
              publish(ownerFile, owner.bytes, next, check, () =>
                markUnconfirmed("delete"),
              );
          } else if (!record) return { status: "missing" } as const;
        }
        return { status: "deleted", id } as const;
      },
      (result) => preserve?.(result, undefined, "confirmed"),
    );
    return presentAuthorizedDefinitionWrite(authority, result, preserve);
  } catch {
    return definitionUnavailable;
  }
}

/** 所属・Graph・試行を変えず、現在使っていない定義本文だけを部分更新する。 @trace ARCH-000008 */
export function updateAuthorizedWorkDefinition(
  access: unknown,
  kind: "task" | "objective",
  id: unknown,
  patch: unknown,
  inspectDefinition: (value: WorkDefinitionContent) => boolean,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority || typeof inspectDefinition !== "function")
    return { status: "blocked", reason: "not_authorized" } as const;
  const invalid = { status: "blocked", reason: "invalid_input" } as const;
  if (
    (kind !== "task" && kind !== "objective") ||
    !usableRecordId(id) ||
    !isPlainRecord(patch)
  )
    return invalid;
  const allowed = kind === "task" ? taskPatchKeys : objectivePatchKeys;
  const keys = Object.keys(patch);
  if (!keys.length || keys.some((key) => !allowed.has(key))) return invalid;
  const fields = snapshotStateRecord(patch, new Set(keys));
  if (!fields) return invalid;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    const current = () => store.check() && authority.revalidate();
    if (store.binding !== authority.repositoryBinding || !current())
      return definitionUnavailable;
    const file = kind === "task" ? store.taskFile(id) : store.objectiveFile(id);
    const initial = existingRecordStatus(file);
    const objectiveId =
      kind === "task" && initial === "present"
        ? loadTask(file, id).task.objectiveId
        : null;
    const names =
      objectiveId === null
        ? [scopeName(kind, id)]
        : [scopeName("objective", objectiveId), scopeName("task", id)];
    const captureRecovery = captureWorkWriteRecovery(authority);
    const permitted = (value: WorkDefinitionContent) => {
      try {
        return inspectDefinition(value) === true;
      } catch {
        return false;
      }
    };
    const busy = { status: "blocked", reason: "definition_in_use" } as const;
    const prohibited = {
      status: "blocked",
      reason: "definition_not_permitted",
    } as const;
    const result = withDefinitionWriteLocks<"updated">(
      store,
      names,
      { id, kind, objectiveId },
      current,
      (check, preserve) => {
        const status = existingRecordStatus(file);
        if (status === "pending") return definitionUnavailable;
        if (status === "missing") return { status: "missing" } as const;
        if (kind === "objective") {
          const { bytes, objective } = loadObjective(file, id);
          if (isOpenObjective(objective.state)) return busy;
          const definition = captureWorkObjectiveDefinition({
            ...objective.definition,
            ...fields,
          });
          if (!definition) return invalid;
          if (
            !permitted({
              kind,
              id,
              definition,
              taskIds: objective.taskIds,
              dependencies: objective.dependencies ?? [],
            })
          )
            return prohibited;
          publish(file, bytes, { ...objective, definition }, check, () =>
            preserve("update"),
          );
        } else {
          const { bytes, task } = loadTask(file, id);
          if (task.objectiveId !== objectiveId) return definitionUnavailable;
          if (task.attempts.some((attempt) => attempt.state !== "terminal"))
            return busy;
          if (objectiveId !== null) {
            const ownerFile = store.objectiveFile(objectiveId);
            const owner = existingRecordStatus(ownerFile);
            if (owner === "pending") return definitionUnavailable;
            if (
              owner === "present" &&
              isOpenObjective(
                loadObjective(ownerFile, objectiveId).objective.state,
              )
            )
              return busy;
          }
          const definition = captureWorkTaskDefinition({
            ...task.definition,
            ...fields,
          });
          if (!definition) return invalid;
          if (!permitted({ kind, id, objectiveId, definition }))
            return prohibited;
          publish(file, bytes, { ...task, definition }, check, () =>
            preserve("update"),
          );
        }
        return { status: "updated", id } as const;
      },
      (result) => captureRecovery?.(result, undefined, "confirmed"),
    );
    return presentAuthorizedDefinitionWrite(authority, result, captureRecovery);
  } catch {
    return definitionUnavailable;
  }
}

type WorkCreation = NonNullable<ReturnType<typeof captureCreation>>;

/** 検査側には捕捉済みの定義だけを渡す。公開読取りのGraphと作成時の依存指定は区別する。 */
export type WorkDefinitionContent =
  | (Omit<Extract<WorkCreation, { kind: "task" }>, "requires"> &
      Partial<Pick<Extract<WorkCreation, { kind: "task" }>, "requires">>)
  | (Extract<WorkCreation, { kind: "objective" }> & Required<WorkGraph>);

/** 選択先Workspaceに依存しない、Task側の新規試行の条件を確認する。 @trace ARCH-000008 */
function canStartNewWorkAttempt(
  store: ReturnType<typeof observeWorkRecords>,
  task: ReturnType<typeof loadTask>["task"],
): boolean {
  try {
    if (
      !absent(`${store.taskFile(task.id)}.pending`) ||
      task.attempts.some((attempt) => attempt.state !== "terminal")
    )
      return false;
    if (task.objectiveId === null) return true;
    const file = store.objectiveFile(task.objectiveId);
    if (!absent(`${file}.pending`)) return false;
    const { objective } = loadObjective(file, task.objectiveId);
    return (
      (objective.state === "idle" || objective.state === "ended") &&
      objective.taskIds.includes(task.id)
    );
  } catch {
    return false;
  }
}

/** 元の定義と、要求された場合だけTask側の開始案内を返す。 @trace ARCH-000008 */
export function readAuthorizedWorkDefinition(
  access: unknown,
  kind: "task" | "objective",
  id: unknown,
  inspectDefinition: (value: WorkDefinitionContent) => boolean,
  canOfferTaskStart?: () => boolean,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority || typeof inspectDefinition !== "function")
    return { status: "blocked", reason: "not_authorized" } as const;
  if ((kind !== "task" && kind !== "objective") || !usableRecordId(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    const check = () => store.check() && authority.revalidate();
    if (!check())
      return { status: "blocked", reason: "storage_unavailable" } as const;
    const file = kind === "task" ? store.taskFile(id) : store.objectiveFile(id);
    if (absent(file) && check() && absent(file))
      return { status: "missing" } as const;
    let value: WorkDefinitionContent;
    let task: ReturnType<typeof loadTask>["task"] | undefined;
    if (kind === "task") {
      task = loadTask(file, id).task;
      value = Object.freeze({
        kind,
        id,
        objectiveId: task.objectiveId,
        definition: task.definition,
      });
    } else {
      const { objective } = loadObjective(file, id);
      value = Object.freeze({
        kind,
        id,
        definition: objective.definition,
        ...readIndexedWorkGraph(store, objective, "definition").graph,
      });
    }
    if (inspectDefinition(value) !== true)
      return { status: "blocked", reason: "definition_not_permitted" } as const;
    const availableActions: readonly "start"[] | undefined =
      task && canOfferTaskStart
        ? canOfferTaskStart() && canStartNewWorkAttempt(store, task)
          ? ["start"]
          : []
        : undefined;
    if (!check())
      return { status: "blocked", reason: "storage_unavailable" } as const;
    return {
      status: "available",
      value:
        availableActions === undefined ? value : { ...value, availableActions },
    } as const;
  } catch {
    return { status: "blocked", reason: "storage_unavailable" } as const;
  }
}

type WorkWriteAuthority = NonNullable<
  ReturnType<typeof observeWorkDefinitionRepository>
>;

function workWriteRecoveryId(
  binding: string,
  references: unknown,
  preparation: unknown,
  source?: WorkWriteRecoverySource | WorkDefinitionRecovery,
) {
  const hash = createHash("sha256")
    .update(
      JSON.stringify([
        binding,
        references,
        preparation,
        ...(source ? [source] : []),
      ]),
    )
    .digest("hex");
  return `work-write.${hash}`;
}

const workWriteFields = new Set([
  "id",
  "repositoryBinding",
  "source",
  "locks",
  "preparation",
]);
const recoveryLockFields = new Set([
  "name",
  "identity",
  "generation",
  "owner",
  "directoryIdentity",
  "fileIdentity",
]);
const recoveryOwnerFields = new Set(["processId", "processIdentity"]);
const entityFields = new Set(["device", "inode"]);
const sourceKind = new Set(["kind"]);
const sourceDefinition = new Set([
  "kind",
  "definitionKind",
  "id",
  "objectiveId",
]);
const sourceDefinitionUpdate = new Set([
  ...sourceDefinition,
  "writeGeneration",
]);
const sourceDefinitionDelete = new Set([...sourceDefinition, "deletion"]);
const sourceDefinitionDeleteWrite = new Set([
  ...sourceDefinitionUpdate,
  "deletion",
]);
const sourceAttempt = new Set(["kind", "taskId", "attemptId", "workspaceId"]);
const sourceAttemptWithDecision = new Set([
  ...sourceAttempt,
  "decisionApplicationId",
]);
const sourceAttemptWithControl = new Set([
  ...sourceAttempt,
  "objectiveControl",
]);
const sourceAttemptWithControlDecision = new Set([
  ...sourceAttemptWithControl,
  "decisionApplicationId",
]);
const sourceObjectiveAdmission = new Set([
  "kind",
  "objectiveId",
  "workspaceId",
]);

type WorkDefinitionRecovery = Readonly<{
  kind: "definition";
  definitionKind: "task" | "objective";
  id: string;
  objectiveId: string | null;
  writeGeneration?: string;
  deletion?: true;
}>;

function readDefinitionRecoverySource(
  value: unknown,
): WorkDefinitionRecovery | null {
  const deletionStarted = snapshotStateRecord(
    value,
    sourceDefinitionDeleteWrite,
  );
  const deletion =
    deletionStarted ?? snapshotStateRecord(value, sourceDefinitionDelete);
  const write =
    deletionStarted ?? snapshotStateRecord(value, sourceDefinitionUpdate);
  const source =
    deletion ?? write ?? snapshotStateRecord(value, sourceDefinition);
  return source?.kind === "definition" &&
    (source.definitionKind === "task" ||
      source.definitionKind === "objective") &&
    (source.objectiveId === null ||
      (source.definitionKind === "task" &&
        usableRecordId(source.objectiveId))) &&
    usableRecordId(source.id) &&
    (!deletion || deletion.deletion === true) &&
    (!write ||
      (typeof write.writeGeneration === "string" &&
        savedUuid.test(write.writeGeneration)))
    ? {
        kind: source.kind,
        definitionKind: source.definitionKind,
        id: source.id,
        objectiveId: source.objectiveId,
        ...(write &&
          typeof write.writeGeneration === "string" && {
            writeGeneration: write.writeGeneration,
          }),
        ...(deletion && { deletion: true as const }),
      }
    : null;
}

type WorkAttemptRecovery = Readonly<{
  kind: "attempt";
  taskId: string;
  attemptId: string;
  workspaceId: string;
  objectiveControl?: WorkObjectiveControlRecovery;
  decisionApplicationId?: string;
}>;
type WorkObjectiveAdmissionRecovery = Readonly<{
  kind: "objective-admission";
  objectiveId: string;
  workspaceId: string;
}>;
type WorkspaceAdmissionRecovery = Readonly<{
  kind: "workspace-admission";
  taskId: string;
  workspaceId: string;
}>;
type WorkObjectiveControlRecovery = Readonly<{
  kind: "objective-control";
  objectiveId: string;
  publication?: ObjectiveControlPublication;
  workspaceId?: string;
}>;
const sourceObjectiveControl = new Set(["kind", "objectiveId"]);
const sourceObjectiveControlWithPublication = new Set([
  "kind",
  "objectiveId",
  "publication",
]);
const sourceObjectiveControlWithWorkspace = new Set([
  "kind",
  "objectiveId",
  "workspaceId",
]);
const controlPublicationFields = new Set([
  "workspaceId",
  "first",
  "state",
  "generation",
]);
const controlPublicationWithOuterLocks = new Set([
  ...controlPublicationFields,
  "outerWorkspaceLocks",
]);
const controlFirstFields = new Set(["taskId", "attemptId"]);

function readObjectiveControlRecoverySource(
  value: unknown,
): WorkObjectiveControlRecovery | null {
  const source =
    snapshotStateRecord(value, sourceObjectiveControlWithPublication) ??
    snapshotStateRecord(value, sourceObjectiveControlWithWorkspace) ??
    snapshotStateRecord(value, sourceObjectiveControl);
  if (
    source?.kind !== "objective-control" ||
    !usableRecordId(source.objectiveId)
  )
    return null;
  if ("workspaceId" in source)
    return isWorkspaceId(source.workspaceId)
      ? {
          kind: source.kind,
          objectiveId: source.objectiveId,
          workspaceId: source.workspaceId,
        }
      : null;
  if (!("publication" in source))
    return { kind: source.kind, objectiveId: source.objectiveId };
  const publication =
    snapshotStateRecord(source.publication, controlPublicationWithOuterLocks) ??
    snapshotStateRecord(source.publication, controlPublicationFields);
  const first = snapshotStateRecord(publication?.first, controlFirstFields);
  if (
    !publication ||
    !isWorkspaceId(publication.workspaceId) ||
    !usableRecordId(first?.taskId) ||
    !isResourceId(first?.attemptId) ||
    (publication.state !== "paused" &&
      publication.state !== "running" &&
      publication.state !== "ended") ||
    typeof publication.generation !== "string" ||
    !savedUuid.test(publication.generation) ||
    ("outerWorkspaceLocks" in publication &&
      (publication.outerWorkspaceLocks !== true ||
        publication.state !== "running"))
  )
    return null;
  return {
    kind: source.kind,
    objectiveId: source.objectiveId,
    publication: {
      workspaceId: publication.workspaceId,
      first: { taskId: first.taskId, attemptId: first.attemptId },
      state: publication.state,
      generation: publication.generation,
      ...("outerWorkspaceLocks" in publication && {
        outerWorkspaceLocks: true,
      }),
    },
  };
}

export type WorkWriteRecoverySource =
  | WorkAttemptRecovery
  | WorkObjectiveAdmissionRecovery
  | WorkObjectiveControlRecovery
  | WorkspaceAdmissionRecovery;

const workspaceAdmissionSourceKeys = new Set(["kind", "taskId", "workspaceId"]);

function readWorkspaceAdmissionRecoverySource(
  value: unknown,
): WorkspaceAdmissionRecovery | null {
  const source = snapshotStateRecord(value, workspaceAdmissionSourceKeys);
  return source?.kind === "workspace-admission" &&
    usableRecordId(source.taskId) &&
    isWorkspaceId(source.workspaceId)
    ? {
        kind: source.kind,
        taskId: source.taskId,
        workspaceId: source.workspaceId,
      }
    : null;
}

function readObjectiveAdmissionRecoverySource(
  value: unknown,
): WorkObjectiveAdmissionRecovery | null {
  const source = snapshotStateRecord(value, sourceObjectiveAdmission);
  return source?.kind === "objective-admission" &&
    usableRecordId(source.objectiveId) &&
    isWorkspaceId(source.workspaceId)
    ? {
        kind: source.kind,
        objectiveId: source.objectiveId,
        workspaceId: source.workspaceId,
      }
    : null;
}

function readAttemptRecoverySource(value: unknown): WorkAttemptRecovery | null {
  const source =
    snapshotStateRecord(value, sourceAttemptWithControlDecision) ??
    snapshotStateRecord(value, sourceAttemptWithControl) ??
    snapshotStateRecord(value, sourceAttemptWithDecision) ??
    snapshotStateRecord(value, sourceAttempt);
  if (
    source?.kind !== "attempt" ||
    !usableRecordId(source.taskId) ||
    !isResourceId(source.attemptId) ||
    !isWorkspaceId(source.workspaceId)
  )
    return null;
  const base = {
    kind: source.kind,
    taskId: source.taskId,
    attemptId: source.attemptId,
    workspaceId: source.workspaceId,
  } as const;
  const decisionApplicationId =
    "decisionApplicationId" in source
      ? source.decisionApplicationId
      : undefined;
  if (
    "decisionApplicationId" in source &&
    (typeof decisionApplicationId !== "string" ||
      !savedUuid.test(decisionApplicationId))
  )
    return null;
  const objectiveControl =
    "objectiveControl" in source
      ? readObjectiveControlRecoverySource(source.objectiveControl)
      : undefined;
  if (
    "objectiveControl" in source &&
    (!objectiveControl?.publication?.outerWorkspaceLocks ||
      objectiveControl.publication.workspaceId !== source.workspaceId)
  )
    return null;
  return {
    ...base,
    ...(objectiveControl && { objectiveControl }),
    ...(typeof decisionApplicationId === "string" && { decisionApplicationId }),
  };
}
const recoveryPreparationFields = new Set([
  "reason",
  "effectIssued",
  "effectStateUnknown",
  "cleanupConfirmed",
  "retryAllowed",
  "recoveryReference",
]);
const savedUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
const integerText = /^-?[0-9]{1,24}$/u;

function validRecoveryEntity(value: unknown) {
  const record = snapshotStateRecord(value, entityFields);
  return (
    typeof record?.device === "string" &&
    integerText.test(record.device) &&
    typeof record.inode === "string" &&
    integerText.test(record.inode)
  );
}

function validWorkWriteLock(
  value: unknown,
  binding: string,
  initial: boolean,
  attempt: WorkAttemptRecovery | null,
  objectiveAdmission: WorkObjectiveAdmissionRecovery | null,
  objectiveControl: WorkObjectiveControlRecovery | null,
  definition: WorkDefinitionRecovery | null,
  workspaceAdmission: WorkspaceAdmissionRecovery | null,
) {
  const lock = snapshotStateRecord(value, recoveryLockFields);
  if (!lock || typeof lock.name !== "string") return false;
  const publication = objectiveControl?.publication;
  const controlWorkspace =
    objectiveControl?.workspaceId ??
    (publication?.state === "ended" || publication?.outerWorkspaceLocks
      ? publication.workspaceId
      : undefined);
  const controlOuterLock =
    controlWorkspace !== undefined &&
    (lock.name === scopeName("dispatch", controlWorkspace) ||
      lock.name === scopeName("workspace-admission", controlWorkspace) ||
      (attempt?.objectiveControl &&
        lock.name === scopeName("queue", controlWorkspace)));
  const topologyLock =
    (definition?.deletion === true ||
      (definition?.definitionKind === "task" &&
        definition.objectiveId !== null &&
        definition.writeGeneration === undefined)) &&
    lock.name === workTopologyLock;
  const admissionLock =
    workspaceAdmission &&
    [
      scopeName("dispatch", workspaceAdmission.workspaceId),
      scopeName("workspace-admission", workspaceAdmission.workspaceId),
      scopeName("task", workspaceAdmission.taskId),
    ].includes(lock.name);
  if (
    initial
      ? lock.name !== "execution-model.state.lock" ||
        lock.identity !== `current-state:${binding}`
      : lock.identity !== workLockIdentity(binding, lock.name) ||
        (!controlOuterLock &&
          !topologyLock &&
          !admissionLock &&
          !(
            attempt && lock.name === scopeName("dispatch", attempt.workspaceId)
          ) &&
          !(
            attempt || objectiveAdmission
              ? /^execution-model\.(?:task|objective|queue|workspace-admission)\.[a-f0-9]{64}\.lock$/u
              : /^execution-model\.(?:task|objective)\.[a-f0-9]{64}\.lock$/u
          ).test(lock.name))
  )
    return false;
  if (workspaceAdmission && !admissionLock) return false;
  if (
    objectiveControl &&
    !controlOuterLock &&
    (lock.name !== scopeName("objective", objectiveControl.objectiveId) ||
      (objectiveControl.publication &&
        objectiveControl.publication.generation !== lock.generation))
  )
    return false;
  if (
    objectiveAdmission &&
    lock.name !== scopeName("objective", objectiveAdmission.objectiveId) &&
    lock.name !==
      scopeName("workspace-admission", objectiveAdmission.workspaceId)
  )
    return false;
  if (
    definition &&
    !topologyLock &&
    lock.name !== scopeName(definition.definitionKind, definition.id) &&
    !(
      definition.objectiveId &&
      lock.name === scopeName("objective", definition.objectiveId)
    )
  )
    return false;
  if (
    definition?.deletion &&
    definition.writeGeneration !== undefined &&
    lock.name === scopeName(definition.definitionKind, definition.id) &&
    lock.generation !== definition.writeGeneration
  )
    return false;
  const owner = snapshotStateRecord(lock.owner, recoveryOwnerFields);
  return (
    typeof lock.generation === "string" &&
    savedUuid.test(lock.generation) &&
    typeof owner?.processId === "number" &&
    Number.isSafeInteger(owner.processId) &&
    owner.processId > 0 &&
    typeof owner.processIdentity === "string" &&
    savedUuid.test(owner.processIdentity) &&
    validRecoveryEntity(lock.directoryIdentity) &&
    (lock.fileIdentity === null || validRecoveryEntity(lock.fileIdentity))
  );
}

function recoveryDirectoryIdentity(directory: string) {
  const stat = fs.lstatSync(directory, { bigint: true });
  if (!stat.isDirectory() || stat.isSymbolicLink())
    throw new Error("work_recovery_area_unconfirmed");
  return `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
}

/** 当初の技術回復記録の観測だけを行う。回復やロック削除の許可は発行しない。 @trace ARCH-000008 */
function readWorkWriteRecoveryRecord(
  authority: Pick<
    WorkWriteAuthority,
    "repositoryRoot" | "repositoryBinding" | "revalidate"
  >,
  id: string,
) {
  const unknown = { status: "unconfirmed" } as const;
  if (!/^work-write\.[a-f0-9]{64}$/u.test(id)) return unknown;
  try {
    const root = executionStorageRoot(authority.repositoryRoot);
    const area = path.join(root, "recovery");
    const parent = recoveryDirectoryIdentity(root);
    const directory = recoveryDirectoryIdentity(area);
    const current = () =>
      authority.revalidate() &&
      fs.realpathSync.native(area) === area &&
      recoveryDirectoryIdentity(root) === parent &&
      recoveryDirectoryIdentity(area) === directory;
    if (!current()) return unknown;
    const file = path.join(area, `${id}.json`);
    const saved = readSettledWorkRecord(file, current);
    if (saved.status === "unconfirmed") return unknown;
    if (saved.status === "missing") return { status: "missing" } as const;
    const { value } = saved;
    if (!value || typeof value !== "object") return unknown;
    const record = snapshotStateRecord(
      { preparation: null, ...value },
      workWriteFields,
    );
    if (
      !record ||
      record.id !== id ||
      record.repositoryBinding !== authority.repositoryBinding ||
      !Array.isArray(record.locks)
    )
      return unknown;
    const initial =
      snapshotStateRecord(record.source, sourceKind)?.kind === "initialize";
    const definition = readDefinitionRecoverySource(record.source);
    const attempt = readAttemptRecoverySource(record.source);
    const workspaceAdmission = readWorkspaceAdmissionRecoverySource(
      record.source,
    );
    const objectiveAdmission = readObjectiveAdmissionRecoverySource(
      record.source,
    );
    const objectiveControl =
      attempt?.objectiveControl ??
      readObjectiveControlRecoverySource(record.source);
    if (
      !initial &&
      !attempt &&
      !objectiveAdmission &&
      !objectiveControl &&
      !definition &&
      !workspaceAdmission
    )
      return unknown;
    const dispatchName = attempt && scopeName("dispatch", attempt.workspaceId);
    const lockNames = record.locks.map(
      (lock) => snapshotStateRecord(lock, recoveryLockFields)?.name,
    );
    if (
      new Set(lockNames).size !== lockNames.length ||
      record.locks.length >
        (initial
          ? 1
          : workspaceAdmission ||
              objectiveControl?.publication?.state === "ended" ||
              objectiveControl?.publication?.outerWorkspaceLocks ||
              objectiveControl?.workspaceId !== undefined ||
              (definition?.definitionKind === "task" &&
                definition.objectiveId !== null &&
                lockNames.includes(workTopologyLock)) ||
              (dispatchName && lockNames.includes(dispatchName))
            ? 3
            : 2) ||
      !record.locks.every((lock) =>
        validWorkWriteLock(
          lock,
          authority.repositoryBinding,
          initial,
          attempt,
          objectiveAdmission,
          objectiveControl,
          definition,
          workspaceAdmission,
        ),
      )
    )
      return unknown;
    const preparation = snapshotStateRecord(
      record.preparation,
      recoveryPreparationFields,
    );
    if (
      record.preparation !== null &&
      (!initial ||
        preparation?.reason !==
          "repository_runtime_data_ignore_registration_blocked" ||
        typeof preparation.effectIssued !== "boolean" ||
        typeof preparation.effectStateUnknown !== "boolean" ||
        typeof preparation.cleanupConfirmed !== "boolean" ||
        typeof preparation.retryAllowed !== "boolean")
    )
      return unknown;
    const reference = preparation?.recoveryReference ?? null;
    if (
      (reference !== null &&
        (typeof reference !== "string" ||
          !/^repository-local-ignore\.[a-f0-9]{64}$/u.test(reference))) ||
      (record.locks.length === 0 &&
        reference === null &&
        !attempt &&
        !definition &&
        !objectiveControl?.publication) ||
      workWriteRecoveryId(
        authority.repositoryBinding,
        record.locks,
        reference,
        attempt ??
          objectiveAdmission ??
          objectiveControl ??
          definition ??
          workspaceAdmission ??
          undefined,
      ) !== id ||
      !absent(`${file}.pending`) ||
      !current()
    )
      return unknown;
    return {
      status: "recorded",
      lockCount: record.locks.length,
      gitIgnoreRecoveryRequired: reference !== null,
      ...(workspaceAdmission && { workspaceAdmission }),
      ...(definition && {
        definition: {
          kind: definition.kind,
          definitionKind: definition.definitionKind,
          id: definition.id,
          ...(definition.deletion && { operation: "delete" as const }),
        },
      }),
      ...(attempt && {
        attempt: {
          kind: attempt.kind,
          taskId: attempt.taskId,
          attemptId: attempt.attemptId,
          workspaceId: attempt.workspaceId,
          ...(attempt.decisionApplicationId && {
            decisionApplicationId: attempt.decisionApplicationId,
          }),
        },
      }),
      ...(objectiveAdmission && { objectiveAdmission }),
      ...(objectiveControl && { objectiveControl }),
    } as const;
  } catch {
    return unknown;
  }
}

/** 終端保存から回収確定まで残る、削除対象の元の実行枠だけを観測する。 */
export function observeAttemptDispatch(
  store: ReturnType<typeof observeWorkRecords>,
  attempts: ReturnType<typeof loadTask>["task"]["attempts"],
): "open" | "none" | "unconfirmed" {
  const generations = new Map<string, Set<string>>();
  for (const { workspaceId, launchGeneration } of attempts) {
    if (!launchGeneration) continue;
    const expected = generations.get(workspaceId) ?? new Set<string>();
    expected.add(launchGeneration);
    generations.set(workspaceId, expected);
  }
  for (const [workspaceId, expected] of generations) {
    const { observation: observed } = observeWorkDispatchGeneration(
      store,
      workspaceId,
    );
    if (observed.status === "missing") continue;
    if (observed.status !== "present") return "unconfirmed";
    if (expected.has(observed.generation)) return "open";
  }
  return "none";
}

/** 対象Taskの保存済み試行に、未解決の書込み回復が結び付いていないかを観測する。 */
export function observeAttemptWriteRecovery(
  authority: Pick<
    WorkWriteAuthority,
    "repositoryRoot" | "repositoryBinding" | "revalidate"
  >,
  taskId: string,
  attempts: readonly Readonly<{ id: string; workspaceId: string }>[],
  captureRecoveryId?: (id: string) => void,
): "open" | "none" | "unconfirmed" {
  try {
    const root = executionStorageRoot(authority.repositoryRoot);
    const area = path.join(root, "recovery");
    const parent = recoveryDirectoryIdentity(root);
    const rootIsCurrent = () =>
      authority.revalidate() && recoveryDirectoryIdentity(root) === parent;
    if (absent(area)) return rootIsCurrent() ? "none" : "unconfirmed";
    const directory = recoveryDirectoryIdentity(area);
    const names = fs
      .readdirSync(area)
      .filter((name) =>
        /^work-write\.[a-f0-9]{64}\.json(?:\.pending)?$/u.test(name),
      );
    let open = false;
    let unconfirmed = false;
    for (const name of names) {
      if (name.endsWith(".pending")) {
        unconfirmed = true;
        continue;
      }
      const id = name.slice(0, -5);
      const record = readWorkWriteRecoveryRecord(authority, id);
      if (record.status !== "recorded") {
        unconfirmed = true;
        continue;
      }
      const attempt = record.attempt;
      if (
        attempt?.taskId === taskId &&
        attempts.some(
          ({ id, workspaceId }) =>
            id === attempt.attemptId && workspaceId === attempt.workspaceId,
        )
      ) {
        open = true;
        captureRecoveryId?.(id);
      }
    }
    if (!rootIsCurrent() || recoveryDirectoryIdentity(area) !== directory)
      return "unconfirmed";
    return open ? "open" : unconfirmed ? "unconfirmed" : "none";
  } catch {
    return "unconfirmed";
  }
}

/** 判断の内部適用IDを公開回復照会へ投影しない。 @trace ARCH-000008 */
export function readWorkWriteRecovery(access: unknown, id: string) {
  const authority = observeWorkRecoveryRepository(access);
  if (!authority) return { status: "unconfirmed" } as const;
  const record = readWorkWriteRecoveryRecord(authority, id);
  if (record.status !== "recorded") return record;
  const { attempt, ...rest } = record;
  return {
    ...rest,
    ...(attempt && {
      attempt: {
        kind: attempt.kind,
        taskId: attempt.taskId,
        attemptId: attempt.attemptId,
        workspaceId: attempt.workspaceId,
      },
    }),
  };
}

/** 適用を繰り返さず、同じ処理・試行に結び付いた耐久回復参照だけを探す。 */
export function findWorkDecisionApplicationRecovery(
  access: unknown,
  source: Readonly<{
    taskId: string;
    attemptId: string;
    workspaceId: string;
    decisionApplicationId: string;
  }>,
) {
  const authority = observeWorkRecoveryRepository(access);
  if (!authority?.revalidate()) return;
  try {
    const area = path.join(
      executionStorageRoot(authority.repositoryRoot),
      "recovery",
    );
    const directory = recoveryDirectoryIdentity(area);
    let found: string | undefined;
    for (const name of fs.readdirSync(area)) {
      if (!/^work-write\.[a-f0-9]{64}\.json$/u.test(name)) continue;
      const id = name.slice(0, -5);
      const record = readWorkWriteRecoveryRecord(authority, id);
      if (
        record.status !== "recorded" ||
        !record.attempt ||
        record.attempt.decisionApplicationId !== source.decisionApplicationId ||
        record.attempt.taskId !== source.taskId ||
        record.attempt.attemptId !== source.attemptId ||
        record.attempt.workspaceId !== source.workspaceId
      )
        continue;
      if (found) return;
      found = id;
    }
    return authority.revalidate() &&
      recoveryDirectoryIdentity(area) === directory
      ? found
      : undefined;
  } catch {
    return;
  }
}
function redactUnauthorizedWrite(
  status: "ready" | DefinitionWriteResult["status"],
) {
  return status === "blocked"
    ? ({ status: "blocked", reason: "not_authorized" } as const)
    : ({ status: "unconfirmed" } as const);
}

/** 認可して開始した保存が不明の場合だけ、元の回復参照を元の実体に残す。 @trace ARCH-000008 */
export function captureWorkWriteRecovery(
  authority: Pick<WorkWriteAuthority, "repositoryRoot" | "repositoryBinding">,
  observedParent?: string,
  storageIsCurrent?: () => boolean,
  captureCurrent?: (current: () => boolean) => void,
) {
  type Unconfirmed = Extract<
    ReturnType<typeof prepareWorkStorage> | DefinitionWriteResult,
    { status: "unconfirmed" }
  >;
  const root = authority.repositoryRoot;
  const area = executionStorageRoot(root);
  const recovery = path.join(area, "recovery");
  let parent: string;
  try {
    parent = recoveryDirectoryIdentity(area);
  } catch {
    return null;
  }
  if (observedParent !== undefined && parent !== observedParent) return null;
  const current = () =>
    (storageIsCurrent?.() ?? true) &&
    readExecutionStorageBinding(root, authority.repositoryBinding) ===
      authority.repositoryBinding &&
    recoveryDirectoryIdentity(area) === parent &&
    fs.realpathSync.native(area) === area;
  captureCurrent?.(current);
  return (
    result:
      | Unconfirmed
      | Readonly<{
          status: "unconfirmed";
          references: readonly LockReference[];
        }>
      | Readonly<{ status: "unconfirmed"; reference?: LockReference | null }>,
    admission?: WorkWriteRecoverySource,
    require?: "confirmed",
  ) => {
    const locks =
      "references" in result
        ? result.references
        : result.reference
          ? [result.reference]
          : [];
    const preparation =
      "preparation" in result ? result.preparation : undefined;
    const definition =
      "definitionKind" in result
        ? ({
            kind: "definition",
            definitionKind: result.definitionKind,
            id: result.id,
            objectiveId: result.definitionObjectiveId,
            ...(result.definitionWriteGeneration && {
              writeGeneration: result.definitionWriteGeneration,
            }),
            ...(result.definitionDeletion && { deletion: true as const }),
          } as const)
        : undefined;
    if (
      !locks.length &&
      !preparation?.recoveryReference &&
      !definition &&
      admission?.kind !== "attempt" &&
      !(admission?.kind === "objective-control" && admission.publication)
    )
      return;
    const references = locks.map(
      ({ directory: _directory, ...reference }) => reference,
    );
    const id = workWriteRecoveryId(
      authority.repositoryBinding,
      references,
      preparation?.recoveryReference ?? null,
      admission ?? definition,
    );
    try {
      // 受付時の実体に限る技術後処理。認可失効後にWork・Gitを書き足さない。
      if (!current()) return;
      if (absent(recovery)) {
        try {
          fs.mkdirSync(recovery, { mode: 0o700 });
        } catch (error) {
          if (
            !(error instanceof Error) ||
            !("code" in error) ||
            error.code !== "EEXIST"
          )
            throw error;
        }
      }
      const directory = recoveryDirectoryIdentity(recovery);
      const file = path.join(recovery, `${id}.json`);
      const recoveryIsCurrent = () =>
        current() &&
        recoveryDirectoryIdentity(recovery) === directory &&
        fs.realpathSync.native(recovery) === recovery;
      const record = {
        id,
        repositoryBinding: authority.repositoryBinding,
        source: admission ?? definition ?? { kind: "initialize" },
        locks: references,
        preparation: preparation ?? null,
      };
      if (!absent(file) || !absent(`${file}.pending`)) {
        if (require !== "confirmed") return id;
        const existing = readSettledWorkRecord(file, recoveryIsCurrent);
        return existing.status === "recorded" &&
          existing.bytes.equals(encodeRecord(record)) &&
          recoveryIsCurrent()
          ? id
          : undefined;
      }
      publish(file, null, record, recoveryIsCurrent);
    } catch {
      // 元のLockとpendingを回収せず、不明を成功としない。
      if (require === "confirmed") return;
    }
    return id;
  };
}

function prepareAuthorizedWorkStorageForFirstWrite(
  repository: Pick<
    WorkWriteAuthority,
    "repositoryRoot" | "repositoryBinding" | "revalidate"
  >,
  prepareDirectory: () => boolean,
  confirmFirstPlacement?: (held: boolean) => boolean,
  confirmRecoveryPresentation?: () => boolean,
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
      );
    },
    "first_write",
    confirmFirstPlacement,
  );
  const recoveryId =
    result.status === "unconfirmed" ? preserve?.(result) : undefined;
  if (!repository.revalidate()) return redactUnauthorizedWrite(result.status);
  if (recoveryId && confirmRecoveryPresentation) {
    try {
      if (!confirmRecoveryPresentation() || !areaIsCurrent?.())
        return { status: "unconfirmed", recoveryHidden: true } as const;
    } catch {
      return { status: "unconfirmed", recoveryHidden: true } as const;
    }
  }
  return recoveryId ? { ...result, recoveryId } : result;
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
  let store = openDefinitionWorkStore(directory);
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
      const preparation = prepareAuthorizedWorkStorageForFirstWrite(
        repository,
        prepare.prepareDirectory,
      );
      if (preparation.status === "unconfirmed")
        return { ...preparation, started: false } as const;
      if (!repository.revalidate())
        return { status: "blocked", reason: "not_authorized" } as const;
      store = openDefinitionWorkStore(directory);
    }
  }
  if (!store) return { status: "unconfirmed", started: false } as const;
  return createWorkWorkspace(
    directory,
    workspaceId,
    name,
    authorized,
    create,
    store.directIsCurrent,
  );
}

/** 同じ認可で定義を登録し、所属索引を更新する。認可失効後は内部回復参照を公開しない。 @trace ARCH-000008 */
export function createAuthorizedWorkDefinition(
  access: unknown,
  input: unknown,
  inspectDefinition: (value: WorkDefinitionContent) => boolean,
  prepareDirectory?: () => boolean,
) {
  const repository = observeWorkDefinitionRepository(access);
  if (!repository || typeof inspectDefinition !== "function")
    return { status: "blocked", reason: "not_authorized" } as const;
  const checked = inspectWorkCreation(input, inspectDefinition);
  if (checked.status === "blocked") return checked;
  let store = openDefinitionWorkStore(repository.repositoryRoot);
  const canBeFirst =
    checked.requested.kind === "objective" ||
    checked.requested.objectiveId === null;
  if (!store && canBeFirst && typeof prepareDirectory === "function") {
    const preparation = prepareAuthorizedWorkStorageForFirstWrite(
      repository,
      prepareDirectory,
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
    // 同時に初回準備が完了した場合も、定義の保存は通常のロックで行う。
    store = openDefinitionWorkStore(repository.repositoryRoot);
  }
  if (!store)
    return { status: "blocked", reason: "storage_unavailable" } as const;
  const preserve = captureWorkWriteRecovery(repository);
  const result = saveNewWorkDefinition(
    store,
    checked.requested,
    repository.revalidate,
    (result) => preserve?.(result, undefined, "confirmed"),
  );
  return presentAuthorizedDefinitionWrite(repository, result, preserve);
}

function presentAuthorizedDefinitionWrite<
  Success extends DefinitionWriteStatus,
>(
  repository: Pick<WorkWriteAuthority, "revalidate">,
  result: DefinitionWriteResult<Success>,
  preserve: ReturnType<typeof captureWorkWriteRecovery>,
) {
  const additionalRecovery =
    isDefinitionUnconfirmed(result) &&
    (result.references.length !== 0 || !result.recoveryId)
      ? preserve?.(result)
      : undefined;
  if (!repository.revalidate()) return redactUnauthorizedWrite(result.status);
  if (!isDefinitionUnconfirmed(result)) return result;
  const recoveryId = result.recoveryId ?? additionalRecovery;
  return {
    status: result.status,
    id: result.id,
    references: result.references,
    ...(recoveryId && { recoveryId }),
  } as const;
}

function isDefinitionUnconfirmed(
  result: DefinitionWriteResult,
): result is DefinitionUnconfirmed {
  return result.status === "unconfirmed";
}
