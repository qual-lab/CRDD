/**
 * 所属Taskの作成中断を、同じObjectiveの排他下で取り消す。
 * @responsibility 未公開の場合だけ、作成時の索引と専用途中版を照合して取り消す。
 * @trace ARCH-000008
 * @boundary 呼出し側が現在の書込み認可と既存のObjectiveロックを保持する。別のロックは取らない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Lock } from "@qual-lab/crdd-lock";
import {
  type MemberCreationDigests,
  observeWorkMemberCreation,
} from "../recovery/work-write.ts";
import {
  absent,
  encodeRecord,
  finishMatchingWorkPublication,
  publish,
  readWorkRecordWithIdentity,
  sameWorkFile,
} from "../store/codec.ts";
import {
  executionStorageArea,
  isWorkUuid,
  isWorkspaceId,
} from "../store/layout.ts";
import { scopeName, workLockIdentity } from "../store/lock.ts";
import {
  directoryIdentity,
  isWorkRecordFileName,
  type WorkRecordLocations,
} from "../store/observation.ts";
import { readQueue } from "../workspace/queue.ts";
import { loadObjective, type WorkObjectiveRecord } from "./record.ts";

const hashBytes = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

export function describeMemberCreation(
  before: Buffer,
  next: WorkObjectiveRecord,
  task: unknown,
): MemberCreationDigests {
  return {
    beforeIndexSha256: hashBytes(before),
    afterIndexSha256: hashBytes(encodeRecord(next)),
    taskSha256: hashBytes(encodeRecord(task)),
  };
}

function memberDraft(
  store: WorkRecordLocations,
  objectiveId: string,
  taskId: string,
) {
  if (!isWorkUuid(objectiveId) || !isWorkUuid(taskId))
    throw Error("member_creation_unconfirmed");
  return path.join(
    executionStorageArea(store.repositoryRoot, "recovery"),
    `member-draft.${objectiveId}.${taskId}.json`,
  );
}

/** 既存のTaskロックも保持する通常作成からだけ、専用途中版をTask正本へ公開する。 */
export function publishWorkMember(
  store: WorkRecordLocations,
  before: Buffer,
  next: WorkObjectiveRecord,
  task: Readonly<{ id: string }>,
  canWrite: () => boolean,
) {
  const intent = observeWorkMemberCreation(store, next.id, canWrite);
  const expected = describeMemberCreation(before, next, task);
  if (
    !intent ||
    intent.taskId !== task.id ||
    intent.digests.beforeIndexSha256 !== expected.beforeIndexSha256 ||
    intent.digests.afterIndexSha256 !== expected.afterIndexSha256 ||
    intent.digests.taskSha256 !== expected.taskSha256
  )
    throw Error("member_creation_unconfirmed");
  const draft = memberDraft(store, next.id, task.id);
  const objective = store.objectiveFile(next.id);
  const file = store.taskFile(task.id);
  if (!absent(`${file}.pending`)) throw Error("member_creation_unconfirmed");
  publish(draft, null, task, intent.verify);
  publish(objective, before, next, intent.verify);
  const observed = readWorkRecordWithIdentity(draft);
  finishMatchingWorkPublication(
    file,
    null,
    task,
    () => intent.verify() && absent(`${file}.pending`),
    () => {},
    { before: null, pending: observed.identity },
    draft,
  );
  intent.close();
}

function restoreIndex(
  value: WorkObjectiveRecord,
  taskId: string,
  digest: string,
) {
  if (
    !value.taskIds.includes(taskId) ||
    value.dependencies?.some(({ requires }) => requires === taskId)
  )
    throw Error("member_reference_unconfirmed");
  const reverted = {
    ...value,
    taskIds: value.taskIds.filter((id) => id !== taskId),
    ...(value.dependencies && {
      dependencies: value.dependencies.filter((edge) => edge.taskId !== taskId),
    }),
  };
  if (hashBytes(encodeRecord(reverted)) === digest) return reverted;
  if (reverted.dependencies?.length === 0) {
    delete reverted.dependencies;
    if (hashBytes(encodeRecord(reverted)) === digest) return reverted;
  }
  throw Error("member_index_unconfirmed");
}

function confirmNoPublishedReferences(
  store: WorkRecordLocations,
  ownerId: string,
  taskId: string,
) {
  const sameId = (id: string) => id.toLowerCase() === taskId;
  // 通常の新規依存・受付は公開済みTaskを要求する。この走査は既存の異常な参照の対照。
  for (const name of fs.readdirSync(store.objectives)) {
    if (!isWorkRecordFileName(name)) continue;
    const id = name.replace(/\.json(?:\.pending)?$/u, "");
    if (!isWorkUuid(id)) throw Error("member_reference_unconfirmed");
    if (id === ownerId) continue;
    const { objective } = loadObjective(
      path.join(store.objectives, name),
      id,
      true,
    );
    if (
      objective.taskIds.some(sameId) ||
      objective.dependencies?.some(({ requires }) => sameId(requires)) ||
      (objective.state !== "idle" && sameId(objective.first.taskId)) ||
      objective.deleting?.taskIds.some(sameId)
    )
      throw Error("member_reference_unconfirmed");
  }
  const workspaces = executionStorageArea(store.repositoryRoot, "workspaces");
  directoryIdentity(workspaces);
  for (const workspace of fs.readdirSync(workspaces)) {
    if (!isWorkspaceId(workspace)) continue;
    const directory = path.join(workspaces, workspace);
    directoryIdentity(directory);
    const file = path.join(directory, "queue.json");
    if (
      (!absent(file) &&
        readQueue(file).queue.some(({ taskId }) => sameId(taskId))) ||
      (!absent(`${file}.pending`) &&
        readQueue(`${file}.pending`).queue.some(({ taskId }) => sameId(taskId)))
    )
      throw Error("member_reference_unconfirmed");
  }
}

/** 確定名には書き込まず、正確に説明できる作成中断だけを閉じる。 */
export function cancelUnpublishedWorkMember(
  store: WorkRecordLocations,
  objectiveId: string,
  canWrite: () => boolean,
  ownedTaskLock?: Lock,
) {
  const intent = observeWorkMemberCreation(store, objectiveId, canWrite);
  if (!intent) return;
  const { taskId, digests, verify } = intent;
  const objective = store.objectiveFile(objectiveId);
  const pendingIndex = `${objective}.pending`;
  const final = store.taskFile(taskId);
  const draft = memberDraft(store, objectiveId, taskId);
  const taskLock = scopeName("task", taskId);
  const taskIsUncontended = () =>
    ownedTaskLock?.reference.name === taskLock &&
    ownedTaskLock.reference.identity ===
      workLockIdentity(store.binding, taskLock)
      ? ownedTaskLock.assertLive()
      : absent(path.join(store.lockDirectory, taskLock));
  if (!taskIsUncontended()) throw Error("member_creation_unconfirmed");
  const candidate = absent(`${draft}.pending`) ? draft : `${draft}.pending`;
  if ((candidate !== draft && !absent(draft)) || !absent(`${final}.pending`))
    throw Error("member_creation_unconfirmed");
  const read = (file: string) =>
    absent(file) ? null : readWorkRecordWithIdentity(file);
  const taskCandidate = read(candidate);
  if (taskCandidate && hashBytes(taskCandidate.bytes) !== digests.taskSha256)
    throw Error("member_creation_unconfirmed");
  const index = readWorkRecordWithIdentity(objective);
  const indexSha = hashBytes(index.bytes);
  const pending = read(pendingIndex);
  const pendingSha = pending && hashBytes(pending.bytes);
  const published = read(final);
  if (published) {
    if (
      pending ||
      taskCandidate ||
      indexSha !== digests.afterIndexSha256 ||
      hashBytes(published.bytes) !== digests.taskSha256 ||
      !sameWorkFile(final, published.identity, published.bytes) ||
      !taskIsUncontended()
    )
      throw Error("member_creation_unconfirmed");
    intent.close();
    return;
  }
  const confirmedBefore = indexSha === digests.beforeIndexSha256;
  if (
    (!confirmedBefore && indexSha !== digests.afterIndexSha256) ||
    ((!confirmedBefore || pending) &&
      (!taskCandidate || candidate !== draft)) ||
    (pending &&
      pendingSha !==
        (confirmedBefore
          ? digests.afterIndexSha256
          : digests.beforeIndexSha256))
  )
    throw Error("member_creation_unconfirmed");
  const { objective: currentObjective } = loadObjective(objective, objectiveId);
  if (
    (currentObjective.state !== "idle" &&
      currentObjective.first.taskId === taskId) ||
    currentObjective.dependencies?.some(
      ({ requires }) => requires.toLowerCase() === taskId,
    )
  )
    throw Error("member_reference_unconfirmed");
  confirmNoPublishedReferences(store, objectiveId, taskId);
  const canCancel = () =>
    verify() &&
    taskIsUncontended() &&
    absent(final) &&
    absent(`${final}.pending`);
  const remove = (file: string, observed: ReturnType<typeof read>) => {
    if (!observed) return;
    if (!canCancel() || !sameWorkFile(file, observed.identity, observed.bytes))
      throw Error("member_creation_unconfirmed");
    fs.unlinkSync(file);
    if (!absent(file) || !canCancel())
      throw Error("member_creation_unconfirmed");
  };
  if (confirmedBefore) {
    if (!sameWorkFile(objective, index.identity, index.bytes))
      throw Error("member_creation_unconfirmed");
    remove(pendingIndex, pending);
  } else {
    const restored = restoreIndex(
      currentObjective,
      taskId,
      digests.beforeIndexSha256,
    );
    if (!sameWorkFile(objective, index.identity, index.bytes))
      throw Error("member_creation_unconfirmed");
    if (pending)
      finishMatchingWorkPublication(
        objective,
        index.bytes,
        restored,
        canCancel,
        () => {},
        {
          before: index.identity,
          pending: pending.identity,
        },
      );
    else publish(objective, index.bytes, restored, canCancel);
  }
  remove(candidate, taskCandidate);
  if (
    !canCancel() ||
    !absent(pendingIndex) ||
    hashBytes(readWorkRecordWithIdentity(objective).bytes) !==
      digests.beforeIndexSha256
  )
    throw Error("member_creation_unconfirmed");
  intent.close();
}
