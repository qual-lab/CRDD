/**
 * 分割保存の書込み回復記録を、元の対象・ロック・保存版へ結び付ける。
 * @responsibility 回復参照の組立て、保全と正本の観測を所有する。定義の変更や調停は行わない。
 * @trace ARCH-000008
 * @boundary 認可後の保存で観測した回復参照だけを保持する。回復の実行権限は発行しない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { WorkAttempt } from "../attempt/types.ts";
import type { WorkPreparationFailure } from "../store/blocked-error.ts";
import {
  absent,
  encodeRecord,
  publish,
  readSettledWorkRecord,
  readWorkRecordWithIdentity,
  sameWorkFile,
  workFileIdentity,
} from "../store/codec.ts";
import {
  executionStorageArea,
  executionStorageRoot,
  isWorkspaceId,
  isWorkUuid,
  usableRecordId,
} from "../store/layout.ts";
import {
  observeWorkDispatchGeneration,
  observeWorkRecoveryRepository,
  readExecutionStorageBinding,
  scopeName,
  workLockIdentity,
  workTopologyLock,
} from "../store/lock.ts";
import type { IdentifiedRecoveryRecord, Retained } from "../store/outcome.ts";
import { isResourceId, snapshotStateRecord } from "../store/value.ts";
import type { QueueItem } from "../workspace/identity.ts";
import {
  findWorkWriteRecordFile,
  readWriteRecoveryRecordName,
  readWriteRecoveryRecordOwner,
  type WriteRecordOwners,
  writeRecoveryRecordName,
} from "../store/recovery-record-name.ts";

type WorkWriteAuthority = NonNullable<
  ReturnType<typeof observeWorkRecoveryRepository>
>;

function writeRecordOwners(
  source: WorkWriteRecoverySource | undefined,
): WriteRecordOwners {
  switch (source?.kind) {
    case "definition":
      return source.definitionKind === "task"
        ? {
            taskId: source.id,
            ...(source.objectiveId !== null && {
              objectiveId: source.objectiveId,
            }),
            ...(source.memberCreation && { memberCreation: true }),
          }
        : { objectiveId: source.id };
    case "attempt": {
      const objectiveId =
        source.objectiveControl?.objectiveId ?? source.objectiveId;
      return {
        taskId: source.taskId,
        ...(objectiveId && { objectiveId }),
      };
    }
    case "workspace-admission":
      return { taskId: source.taskId };
    case "objective-admission":
    case "objective-control":
      return { objectiveId: source.objectiveId };
    case undefined:
      return {};
  }
}

export type ObjectiveControlPublication = Readonly<{
  workspaceId: string;
  first: QueueItem;
  state: "paused" | "running" | "ended";
  generation: string;
  outerWorkspaceLocks?: true;
}>;

/** 観測した記録だけを再確認する。出版や回復の権限を持たない。 */
export type ObservedWorkWriteRecovery = IdentifiedRecoveryRecord &
  Readonly<{ isCurrent: (confirmAfterRead?: () => boolean) => boolean }>;

/** 公開入口の現在認可で回復記録を読み戻す。失効と記録の不一致は区別する。 */
export function observeDisclosableWorkRecovery(
  record: ObservedWorkWriteRecovery | undefined,
  canDisclose: () => boolean,
) {
  const hidden = { status: "hidden" } as const;
  const unavailable = { status: "unconfirmed" } as const;
  const disclosureAllowed = () => {
    try {
      return canDisclose() === true;
    } catch {
      return false;
    }
  };
  if (!disclosureAllowed()) return hidden;
  if (!record) return unavailable;
  let authorized: boolean | undefined;
  const confirmed = record.isCurrent(() => {
    authorized = disclosureAllowed();
    return authorized;
  });
  if (!(authorized ?? disclosureAllowed())) return hidden;
  return confirmed
    ? ({ status: "current", id: record.id } as const)
    : unavailable;
}

function workWriteRecoveryId(
  binding: string,
  references: unknown,
  preparation: unknown,
  source?: WorkWriteRecoverySource,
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
const sourceMemberCreation = new Set([...sourceDefinition, "memberCreation"]);
const memberCreationFields = new Set([
  "beforeIndexSha256",
  "afterIndexSha256",
  "taskSha256",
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
const sourceAttemptWithObjective = new Set([...sourceAttempt, "objectiveId"]);
const sourceAttemptWithObjectiveDecision = new Set([
  ...sourceAttemptWithDecision,
  "objectiveId",
]);
const sourceObjectiveAdmission = new Set([
  "kind",
  "objectiveId",
  "workspaceId",
]);

/** 定義の回復記録に保存する元の対象。利用者へは直接返さない。 */
export type WorkDefinitionRecovery = Readonly<{
  kind: "definition";
  definitionKind: "task" | "objective";
  id: string;
  objectiveId: string | null;
  writeGeneration?: string;
  deletion?: true;
  memberCreation?: MemberCreationDigests;
}>;

export type MemberCreationDigests = Readonly<{
  beforeIndexSha256: string;
  afterIndexSha256: string;
  taskSha256: string;
}>;

/** 所属先の排他を持つ書込みだけが、作成中の一件を観測・終了する。 */
export function observeWorkMemberCreation(
  store: Readonly<{ repositoryRoot: string; binding: string }>,
  objectiveId: string,
  canWrite: () => boolean,
) {
  if (!isWorkUuid(objectiveId)) throw Error("member_creation_unconfirmed");
  const area = executionStorageArea(store.repositoryRoot, "recovery");
  if (absent(area)) return null;
  const directory = recoveryDirectoryIdentity(area);
  const owner = `+o-${objectiveId}+member.`;
  const entries = fs.readdirSync(area);
  const names = entries.filter(
    (name) =>
      name.toLowerCase().startsWith("work-write.") &&
      name.toLowerCase().includes(owner),
  );
  const draftPrefix = `member-draft.${objectiveId}.`;
  const drafts = entries.filter((name) =>
    name.toLowerCase().startsWith(draftPrefix),
  );
  const current = () =>
    canWrite() && recoveryDirectoryIdentity(area) === directory;
  if (names.length === 0 && drafts.length === 0) return null;
  if (!current()) throw Error("member_creation_unconfirmed");
  const name = names[0];
  if (names.length !== 1 || !name) throw Error("member_creation_unconfirmed");
  const candidate = readWriteRecoveryRecordName(name);
  const { taskId } = candidate;
  const draft = `${draftPrefix}${taskId}.json`;
  if (
    candidate.pending ||
    !taskId ||
    candidate.objectiveId !== objectiveId ||
    !candidate.memberCreation ||
    drafts.some((name) => name !== draft && name !== `${draft}.pending`)
  )
    throw Error("member_creation_unconfirmed");
  const file = path.join(area, name);
  const observed = readWorkRecordWithIdentity(file);
  const record = snapshotStateRecord(observed.value, workWriteFields);
  const source = record && readDefinitionRecoverySource(record.source);
  const digests = source?.memberCreation;
  const verify = () =>
    current() &&
    findWorkWriteRecordFile(area, candidate.recoveryId, {
      taskId,
      objectiveId,
    }) === file &&
    absent(`${file}.pending`) &&
    sameWorkFile(file, observed.identity, observed.bytes) &&
    current();
  if (
    !record ||
    !source ||
    !digests ||
    source.id !== taskId ||
    source.objectiveId !== objectiveId ||
    record.repositoryBinding !== store.binding ||
    record.id !== candidate.recoveryId ||
    record.preparation !== null ||
    !Array.isArray(record.locks) ||
    record.locks.length !== 0 ||
    workWriteRecoveryId(store.binding, [], null, source) !== record.id ||
    !verify()
  )
    throw Error("member_creation_unconfirmed");
  return {
    id: candidate.recoveryId,
    taskId: source.id,
    digests,
    verify,
    close() {
      if (!verify()) throw Error("member_creation_unconfirmed");
      fs.unlinkSync(file);
      if (!absent(file) || !absent(`${file}.pending`) || !current())
        throw Error("member_creation_unconfirmed");
    },
  };
}

function readMemberCreationDigests(
  value: unknown,
): MemberCreationDigests | null {
  const record = snapshotStateRecord(value, memberCreationFields);
  if (!record) return null;
  const { beforeIndexSha256, afterIndexSha256, taskSha256 } = record;
  const digest = (part: unknown): part is string =>
    typeof part === "string" && /^[a-f0-9]{64}$/u.test(part);
  return digest(beforeIndexSha256) &&
    digest(afterIndexSha256) &&
    beforeIndexSha256 !== afterIndexSha256 &&
    digest(taskSha256)
    ? { beforeIndexSha256, afterIndexSha256, taskSha256 }
    : null;
}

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
  const creation = snapshotStateRecord(value, sourceMemberCreation);
  const digests =
    creation && readMemberCreationDigests(creation.memberCreation);
  const source =
    deletion ??
    write ??
    creation ??
    snapshotStateRecord(value, sourceDefinition);
  return source?.kind === "definition" &&
    (source.definitionKind === "task" ||
      source.definitionKind === "objective") &&
    (source.objectiveId === null ||
      (source.definitionKind === "task" &&
        usableRecordId(source.objectiveId))) &&
    usableRecordId(source.id) &&
    (!deletion || deletion.deletion === true) &&
    (!creation ||
      (digests &&
        source.definitionKind === "task" &&
        isWorkUuid(source.id) &&
        isWorkUuid(source.objectiveId))) &&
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
        ...(digests && { memberCreation: digests }),
      }
    : null;
}

type WorkAttemptRecovery = Readonly<{
  kind: "attempt";
  taskId: string;
  attemptId: string;
  workspaceId: string;
  objectiveControl?: WorkObjectiveControlRecovery;
  objectiveId?: string;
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
  | WorkDefinitionRecovery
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
    snapshotStateRecord(value, sourceAttemptWithObjectiveDecision) ??
    snapshotStateRecord(value, sourceAttemptWithObjective) ??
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
  const objectiveId = "objectiveId" in source ? source.objectiveId : undefined;
  if ("objectiveId" in source && !isWorkUuid(objectiveId)) return null;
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
    ...(typeof objectiveId === "string" && { objectiveId }),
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
  capture?: (record: ObservedWorkWriteRecovery) => void,
  scope?: WriteRecordOwners,
) {
  const unknown = { status: "unconfirmed" } as const;
  if (!/^work-write\.[a-f0-9]{64}$/u.test(id)) return unknown;
  try {
    const root = executionStorageRoot(authority.repositoryRoot);
    const area = path.join(root, "recovery");
    const parent = recoveryDirectoryIdentity(root);
    const directory = recoveryDirectoryIdentity(area);
    const areaIsCurrent = () =>
      fs.realpathSync.native(area) === area &&
      recoveryDirectoryIdentity(root) === parent &&
      recoveryDirectoryIdentity(area) === directory;
    const current = () => authority.revalidate() && areaIsCurrent();
    if (!current()) return unknown;
    const file = findWorkWriteRecordFile(area, id, scope);
    if (!file) return current() ? ({ status: "missing" } as const) : unknown;
    const pending = `${file}.pending`;
    const identity = absent(file) ? undefined : workFileIdentity(file);
    const saved = readSettledWorkRecord(file, current);
    if (saved.status === "unconfirmed") return unknown;
    if (saved.status === "missing") return { status: "missing" } as const;
    const isCurrent = (confirmAfterRead?: () => boolean) => {
      try {
        const scopeIsCurrent = () => areaIsCurrent() && absent(pending);
        if (!identity || !scopeIsCurrent()) return false;
        return confirmAfterRead
          ? sameWorkFile(
              file,
              identity,
              saved.bytes,
              () => scopeIsCurrent() && confirmAfterRead(),
            )
          : sameWorkFile(file, identity, saved.bytes) && scopeIsCurrent();
      } catch {
        return false;
      }
    };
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
    const source =
      attempt ??
      objectiveAdmission ??
      objectiveControl ??
      definition ??
      workspaceAdmission ??
      undefined;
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
        source,
      ) !== id ||
      path.basename(file) !==
        writeRecoveryRecordName(id, writeRecordOwners(source)) ||
      !current() ||
      !isCurrent(authority.revalidate)
    )
      return unknown;
    capture?.({ id, status: "confirmed", isCurrent });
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
  store: Parameters<typeof observeWorkDispatchGeneration>[0],
  attempts: readonly Pick<WorkAttempt, "workspaceId" | "launchGeneration">[],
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
  captureRecovery?: (record: ObservedWorkWriteRecovery) => void,
  deletion?: Readonly<{
    objectiveId: string | null;
    isSiblingDeletionComplete: (siblingTaskId: string) => boolean;
  }>,
): "open" | "none" | "unconfirmed" {
  try {
    const root = executionStorageRoot(authority.repositoryRoot);
    const area = path.join(root, "recovery");
    const parent = recoveryDirectoryIdentity(root);
    const rootIsCurrent = () =>
      authority.revalidate() && recoveryDirectoryIdentity(root) === parent;
    if (absent(area)) return rootIsCurrent() ? "none" : "unconfirmed";
    const directory = recoveryDirectoryIdentity(area);
    const names = fs.readdirSync(area);
    let open = false;
    let unconfirmed = false;
    for (const name of names) {
      if (!name.toLowerCase().startsWith("work-write.")) continue;
      const owner = readWriteRecoveryRecordOwner(name);
      const repositoryWide =
        owner.taskId === undefined && owner.objectiveId === undefined;
      const related =
        owner.taskId === taskId ||
        (deletion !== undefined &&
          owner.objectiveId !== undefined &&
          owner.objectiveId === deletion.objectiveId);
      if (!related && !repositoryWide) continue;
      const candidate = readWriteRecoveryRecordName(name);
      if (candidate.pending) {
        unconfirmed = true;
        continue;
      }
      const id = candidate.recoveryId;
      let observation: ObservedWorkWriteRecovery | undefined;
      const record = readWorkWriteRecoveryRecord(
        authority,
        id,
        (observed) => {
          observation = observed;
        },
        {
          taskId,
          ...(deletion?.objectiveId && { objectiveId: deletion.objectiveId }),
        },
      );
      if (record.status !== "recorded") {
        unconfirmed = true;
        continue;
      }
      // 同じObjectiveの別Taskは、途中の削除が所属索引にも影響する。
      // 同じDELETEで本体・索引の削除が確定済みと観測できた記録だけは妨げにしない。
      if (
        deletion &&
        candidate.taskId &&
        candidate.taskId !== taskId &&
        record.definition?.definitionKind === "task" &&
        record.definition.id === candidate.taskId &&
        record.definition.operation === "delete" &&
        record.lockCount === 0 &&
        deletion.isSiblingDeletionComplete(candidate.taskId)
      )
        continue;
      const attempt = record.attempt;
      if (
        (deletion !== undefined && (related || repositoryWide)) ||
        (attempt?.taskId === taskId &&
          attempts.some(
            ({ id, workspaceId }) =>
              id === attempt.attemptId && workspaceId === attempt.workspaceId,
          ))
      ) {
        open = true;
        if (observation) captureRecovery?.(observation);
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
    let found: ObservedWorkWriteRecovery | undefined;
    for (const name of fs.readdirSync(area)) {
      if (!name.toLowerCase().startsWith("work-write.")) continue;
      if (readWriteRecoveryRecordOwner(name).taskId !== source.taskId) continue;
      const candidate = readWriteRecoveryRecordName(name);
      if (candidate.pending) continue;
      const id = candidate.recoveryId;
      let observation: ObservedWorkWriteRecovery | undefined;
      const record = readWorkWriteRecoveryRecord(
        authority,
        id,
        (observed) => {
          observation = observed;
        },
        { taskId: source.taskId },
      );
      if (
        !observation ||
        record.status !== "recorded" ||
        !record.attempt ||
        record.attempt.decisionApplicationId !== source.decisionApplicationId ||
        record.attempt.taskId !== source.taskId ||
        record.attempt.attemptId !== source.attemptId ||
        record.attempt.workspaceId !== source.workspaceId
      )
        continue;
      if (found) return;
      found = observation;
    }
    return authority.revalidate() &&
      recoveryDirectoryIdentity(area) === directory
      ? found
      : undefined;
  } catch {
    return;
  }
}
/** 元の内容と同じ確定版・途中版だけを識別する。処置や上書きはしない。 */
function identifyWorkWriteRecovery(
  file: string,
  id: string,
  expected: Buffer,
  current: () => boolean,
): ObservedWorkWriteRecovery | undefined {
  try {
    if (!current()) return;
    const pending = `${file}.pending`;
    const committed = absent(pending);
    const [name, other] = committed ? [file, pending] : [pending, file];
    if (!absent(other)) return;
    const observed = readWorkRecordWithIdentity(name);
    if (!observed.bytes.equals(expected)) return;
    const isCurrent = (confirmAfterRead?: () => boolean) => {
      try {
        const scopeIsCurrent = () => current() && absent(other);
        if (!scopeIsCurrent()) return false;
        return confirmAfterRead
          ? sameWorkFile(
              name,
              observed.identity,
              expected,
              () => scopeIsCurrent() && confirmAfterRead(),
            )
          : sameWorkFile(name, observed.identity, expected) && scopeIsCurrent();
      } catch {
        return false;
      }
    };
    return isCurrent()
      ? {
          id,
          status: committed ? "confirmed" : "identified_pending",
          isCurrent,
        }
      : undefined;
  } catch {
    // 観測できない場合は採番だけで参照を作らない。
  }
}

/** 認可して開始した保存が不明の場合だけ、元の回復参照を元の実体に残す。 @trace ARCH-000008 */
export function captureWorkWriteRecovery(
  authority: Pick<WorkWriteAuthority, "repositoryRoot" | "repositoryBinding">,
  observedParent?: string,
  storageIsCurrent?: () => boolean,
  captureCurrent?: (current: () => boolean) => void,
  mode: "existing" | "first_write" = "existing",
) {
  const root = authority.repositoryRoot;
  const area = executionStorageRoot(root);
  const recovery = path.join(area, "recovery");
  let parent: string;
  let originalRecovery: string | null;
  try {
    parent = recoveryDirectoryIdentity(area);
    originalRecovery = absent(recovery)
      ? null
      : recoveryDirectoryIdentity(recovery);
  } catch {
    return null;
  }
  if (originalRecovery === null && mode !== "first_write") return null;
  if (observedParent !== undefined && parent !== observedParent) return null;
  const current = () => {
    try {
      return (
        (storageIsCurrent?.() ?? true) &&
        readExecutionStorageBinding(root, authority.repositoryBinding) ===
          authority.repositoryBinding &&
        recoveryDirectoryIdentity(area) === parent &&
        (originalRecovery === null ||
          recoveryDirectoryIdentity(recovery) === originalRecovery) &&
        fs.realpathSync.native(area) === area
      );
    } catch {
      return false;
    }
  };
  captureCurrent?.(current);
  function preserve(
    { locks }: Retained,
    source?: WorkWriteRecoverySource,
    require: "confirmed" | "identified" = "identified",
    preparation?: WorkPreparationFailure,
  ): ObservedWorkWriteRecovery | undefined {
    if (
      !locks.length &&
      !preparation?.recoveryReference &&
      source?.kind !== "definition" &&
      source?.kind !== "attempt" &&
      !(source?.kind === "objective-control" && source.publication)
    )
      return;
    const references = locks.map(
      ({ directory: _directory, ...reference }) => reference,
    );
    const id = workWriteRecoveryId(
      authority.repositoryBinding,
      references,
      preparation?.recoveryReference ?? null,
      source,
    );
    let identify: (() => ObservedWorkWriteRecovery | undefined) | undefined;
    const verified = () => {
      const record = identify?.();
      if (!record || (require === "confirmed" && record.status !== "confirmed"))
        return;
      return record;
    };
    let issued = false;
    try {
      // 受付時の実体に限る技術後処理。認可失効後にWork・Gitを書き足さない。
      if (!current()) return;
      if (absent(recovery)) {
        if (mode !== "first_write" || originalRecovery !== null) return;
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
      const owners = writeRecordOwners(source);
      const file = path.join(recovery, writeRecoveryRecordName(id, owners));
      const existingFile = findWorkWriteRecordFile(recovery, id, owners);
      if (existingFile !== undefined && existingFile !== file) return;
      const recoveryIsCurrent = () =>
        current() &&
        recoveryDirectoryIdentity(recovery) === directory &&
        fs.realpathSync.native(recovery) === recovery;
      const record = {
        id,
        repositoryBinding: authority.repositoryBinding,
        source: source ?? { kind: "initialize" },
        locks: references,
        preparation: preparation ?? null,
      };
      const expected = encodeRecord(record);
      identify = () =>
        identifyWorkWriteRecovery(file, id, expected, recoveryIsCurrent);
      if (!absent(file) || !absent(`${file}.pending`)) return verified();
      publish(file, null, record, recoveryIsCurrent, () => {
        issued = true;
      });
    } catch {
      // 元のLockとpendingを回収せず、不明を成功としない。
      if (!issued || require === "confirmed") return;
    }
    // 置換の通知が成功でも、途中版の再出現を含め保存先で同じ結果を確認する。
    return verified();
  }
  return preserve;
}
