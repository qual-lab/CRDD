/**
 * 公開の定義操作を、対象の認可・排他と各定義の処置へ接続する。
 * @responsibility ObjectiveとTaskで共通の認可・対象解決・定義書込みの順序を維持する。
 * @trace ARCH-000008
 * @boundary 種別共通の入口を維持し、Task・Objectiveそれぞれの記録規則は所有者へ渡す。
 */
import { randomUUID } from "node:crypto";
import { observeOpenWorkDecision } from "../decision/crud.ts";
import {
  captureObjectiveCreation,
  deleteObjectiveAndTasks,
  objectivePatchKeys,
  saveNewObjectiveDefinition,
  updateObjectiveDefinition,
} from "../objective/crud.ts";
import { readIndexedWorkGraph } from "../objective/membership.ts";
import { loadObjective } from "../objective/record.ts";
import { observeWorkAttemptResources } from "../recovery/docker-home.ts";
import { observeAttemptWriteRecovery } from "../recovery/work-write.ts";
import { withWorkRecordRead } from "../store/access.ts";
import { absent } from "../store/codec.ts";
import { isWorkUuid } from "../store/layout.ts";
import {
  observeWorkDefinitionRepository,
  scopeName,
  workTopologyLock,
} from "../store/lock.ts";
import {
  isWorkCutoverUnconfirmed,
  type observePreparedWorkStore,
  observeWorkPreparationDirectories,
  observeWorkRecords,
} from "../store/observation.ts";
import { blocked, done } from "../store/outcome.ts";
import {
  isPlainRecord,
  isWorkTitle,
  snapshotStateRecord,
} from "../store/value.ts";
import {
  canStartNewWorkAttempt,
  captureTaskCreation,
  deleteTaskAndMembership,
  findIndexedTaskOwner,
  saveNewTaskDefinition,
  taskPatchKeys,
  updateTaskDefinition,
} from "../task/crud.ts";
import { loadTask } from "../task/record.ts";
import {
  observeReadyWorkspaceStorage,
  prepareBoundWorkStorage,
} from "../workspace/prepare.ts";
import type {
  ConfirmDefinitionRecovery,
  DefinitionWriteOutcome,
  ObserveTaskDeletionRecovery,
  WorkCreation,
  WorkDefinitionContent,
  WorkDefinitionPatch,
} from "./types.ts";
import {
  definitionUnavailable,
  deletionRecordStatus,
  existingRecordStatus,
  physicalRecordStatus,
  withDefinitionWrite,
  withDefinitionWriteLocks,
} from "./write.ts";

/** 内容検査が例外を返しても、新しく保存する内容を許可しない。 */
function isDefinitionPermitted(
  inspect: (value: WorkDefinitionContent) => boolean,
  value: WorkDefinitionContent,
) {
  try {
    return inspect(value) === true;
  } catch {
    return false;
  }
}

/** 依存の追加は参照排他を取り、所属Taskは索引を確定してから本体を保存する。 */
function saveNewWorkDefinition(
  store: ReturnType<typeof observePreparedWorkStore>,
  requested: WorkCreation & Readonly<{ id: string }>,
  revalidate: () => boolean,
  recordPublicationUncertainty: ConfirmDefinitionRecovery,
): DefinitionWriteOutcome<"created"> {
  const { id, kind } = requested;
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
    (check, preserve, recordMemberCreation) => {
      if (!check() || !store.directIsCurrent()) return definitionUnavailable;
      const current = physicalRecordStatus(file);
      if (current === "pending") return preserve();
      if (current === "present") return blocked("already_exists");
      return requested.kind === "task"
        ? saveNewTaskDefinition(
            store,
            requested,
            file,
            check,
            preserve,
            recordMemberCreation,
          )
        : saveNewObjectiveDefinition(requested, file, check, preserve);
    },
    recordPublicationUncertainty,
  );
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
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if ((kind !== "task" && kind !== "objective") || !isWorkUuid(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  return withDefinitionWrite(
    authority,
    () => observeWorkRecords(authority.repositoryRoot),
    (store, canWrite, recordUncertainty) => {
      const observeRecovery: ObserveTaskDeletionRecovery = (
        taskId,
        objectiveId,
        attempts,
      ) => {
        const write = observeAttemptWriteRecovery(
          authority,
          taskId,
          attempts,
          undefined,
          {
            objectiveId,
            isSiblingDeletionComplete: (siblingId) => {
              if (
                objectiveId === null ||
                deletionRecordStatus(store.taskFile(siblingId)) !== "missing"
              )
                return false;
              const owner = store.objectiveFile(objectiveId);
              if (deletionRecordStatus(owner) !== "present") return false;
              const { objective } = loadObjective(owner, objectiveId);
              return (
                !objective.taskIds.includes(siblingId) &&
                !objective.dependencies?.some(
                  ({ taskId, requires }) =>
                    taskId === siblingId || requires === siblingId,
                )
              );
            },
          },
        );
        return write === "none"
          ? observeWorkAttemptResources(
              authority.repositoryRoot,
              authority.repositoryBinding,
              taskId,
              attempts,
            )
          : write;
      };
      const file =
        kind === "task" ? store.taskFile(id) : store.objectiveFile(id);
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
      return withDefinitionWriteLocks<"deleted">(
        store,
        locks,
        { id, kind, objectiveId, deletion: true },
        canWrite,
        (check, markUnconfirmed) => {
          const decision = (kind: "objective" | "task", id: string) =>
            observeOpenWorkDecision(authority.repositoryRoot, { kind, id });
          if (kind === "objective")
            return deleteObjectiveAndTasks(
              store,
              observeRecovery,
              id,
              check,
              markUnconfirmed,
              decision,
            );
          return deleteTaskAndMembership(
            store,
            observeRecovery,
            id,
            file,
            objectiveId,
            check,
            markUnconfirmed,
            decision,
          );
        },
        recordUncertainty,
      );
    },
  );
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
    !isWorkUuid(id) ||
    !isPlainRecord(patch)
  )
    return invalid;
  const keys = Object.keys(patch);
  if (
    !keys.length ||
    keys.some((key) => key !== "title" && key !== "definition")
  )
    return invalid;
  const input = snapshotStateRecord(patch, new Set(keys));
  if (!input) return invalid;
  const title = input.title;
  if (keys.includes("title") && !isWorkTitle(title)) return invalid;
  let definition: Readonly<Record<string, unknown>> | undefined;
  if (keys.includes("definition")) {
    if (!isPlainRecord(input.definition)) return invalid;
    const allowed = kind === "task" ? taskPatchKeys : objectivePatchKeys;
    const fields = Object.keys(input.definition);
    if (!fields.length || fields.some((key) => !allowed.has(key)))
      return invalid;
    const captured = snapshotStateRecord(input.definition, new Set(fields));
    if (!captured) return invalid;
    definition = captured;
  }
  const change: WorkDefinitionPatch = {
    ...(isWorkTitle(title) && { title }),
    ...(definition && { definition }),
  };
  return withDefinitionWrite(
    authority,
    () => observeWorkRecords(authority.repositoryRoot),
    (store, canWrite, recordUncertainty) => {
      const file =
        kind === "task" ? store.taskFile(id) : store.objectiveFile(id);
      const initial = existingRecordStatus(file);
      const objectiveId =
        kind === "task" && initial === "present"
          ? loadTask(file, id).task.objectiveId
          : null;
      const names =
        objectiveId === null
          ? [scopeName(kind, id)]
          : [scopeName("objective", objectiveId), scopeName("task", id)];
      const permitted = (value: WorkDefinitionContent) =>
        isDefinitionPermitted(inspectDefinition, value);
      return withDefinitionWriteLocks<"updated">(
        store,
        names,
        { id, kind, objectiveId },
        canWrite,
        (check, preserve) => {
          const status = existingRecordStatus(file);
          if (status === "pending") return definitionUnavailable;
          if (status === "missing") return done({ kind: "missing" });
          return kind === "objective"
            ? updateObjectiveDefinition(
                file,
                id,
                change,
                permitted,
                check,
                preserve,
              )
            : updateTaskDefinition(
                store,
                file,
                id,
                objectiveId,
                change,
                permitted,
                check,
                preserve,
              );
        },
        recordUncertainty,
      );
    },
  );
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
  if ((kind !== "task" && kind !== "objective") || !isWorkUuid(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  return withWorkRecordRead(authority, observeWorkRecords, (store, check) => {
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
        title: task.title,
        objectiveId: task.objectiveId,
        definition: task.definition,
      });
    } else {
      const { objective } = loadObjective(file, id);
      value = Object.freeze({
        kind,
        id,
        title: objective.title,
        definition: objective.definition,
        ...readIndexedWorkGraph(store, objective, "definition").graph,
      });
    }
    if (!check()) return definitionUnavailable;
    if (inspectDefinition(value) !== true)
      return { status: "blocked", reason: "definition_not_permitted" } as const;
    const availableActions: readonly "start"[] | undefined =
      task && canOfferTaskStart
        ? canOfferTaskStart() && canStartNewWorkAttempt(store, task)
          ? ["start"]
          : []
        : undefined;
    return {
      status: "available",
      value:
        availableActions === undefined ? value : { ...value, availableActions },
    } as const;
  });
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
  const captured =
    captureTaskCreation(input) ?? captureObjectiveCreation(input);
  if (!captured) return { status: "blocked", reason: "invalid_input" } as const;
  const requested = { ...captured, id: randomUUID() };
  const canBeFirst =
    requested.kind === "objective" || requested.objectiveId === null;
  // 既存の保存先は内容検査の前に捕捉し、検査中に差し替わっても取り直さない。
  let store = observeReadyWorkspaceStorage(repository.repositoryRoot);
  const initialDirectories =
    !store && canBeFirst && typeof prepareDirectory === "function"
      ? observeWorkPreparationDirectories(repository.repositoryRoot)
      : null;
  const permitted = isDefinitionPermitted(
    inspectDefinition,
    requested.kind === "objective"
      ? { ...requested, taskIds: [], dependencies: [] }
      : requested,
  );
  if (!repository.revalidate())
    return { status: "blocked", reason: "not_authorized" } as const;
  if (!permitted)
    return { status: "blocked", reason: "definition_not_permitted" } as const;
  if (!store && isWorkCutoverUnconfirmed(repository.repositoryRoot))
    return { status: "unconfirmed" } as const;
  if (!store && initialDirectories && typeof prepareDirectory === "function") {
    const preparation = prepareBoundWorkStorage(
      repository,
      initialDirectories,
      prepareDirectory,
    );
    if (preparation.status !== "ready") return preparation;
    store = preparation.store;
  }
  if (!store)
    return { status: "blocked", reason: "storage_unavailable" } as const;
  const preparedStore = store;
  return withDefinitionWrite(
    repository,
    () => preparedStore,
    (store, canWrite, recordUncertainty) =>
      saveNewWorkDefinition(store, requested, canWrite, recordUncertainty),
  );
}
