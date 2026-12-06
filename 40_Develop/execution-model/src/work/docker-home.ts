/**
 * Dockerの技術記録をlogical Homeごとに保存する。
 * @responsibility 同一Home・Host・修復の照合から、開始記録を一回確定する。
 * @trace ARCH-000008
 * @boundary 分割保存の内部候補。Docker要求と終了Contextを発行しない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import {
  applyResourceEvent,
  canRegisterDockerOperation,
  canUpdateDockerOperation,
  dockerAuthenticationAbsenceChanged,
  prepareDockerAuthenticationClosure,
  prepareDockerCleanupResources,
  prepareDockerOperationRecord,
} from "../attempt/transition.ts";
import type {
  ExecutionOperationRecord,
  RestartCheckpoint,
} from "../attempt/types.ts";
import {
  areTaskResourcesSettled,
  canCloseUnknownAuthentication,
  createDockerRestartRequestId,
  decodeDockerRestartCheckpoint,
  hasOnlyUnissuedTaskResources,
  inspectDockerOperationRecord,
  isDockerRestartCheckpointSettled,
  parseDockerTaskRecoveryId,
  validateResourceBook,
  WORK_DOCKER_NOT_ISSUED,
  WORK_DOCKER_RESOURCES_RECOVERED,
} from "../attempt/validation.ts";
import type { RecordVersion } from "../record/types.ts";
import {
  encodeStateValue,
  isSha256Hex,
  snapshotStateRecord,
} from "../record/values.ts";
import {
  captureExecutionCleanupVerification,
  captureExecutionCompletionVerification,
  captureExecutionHomeReleaseVerification,
  executionStorageRoot,
  observeExecutionSettlementStorageAccess,
  observeOperationRepository,
  observeWorkRecoveryRepository,
} from "../storage/lock.ts";
import {
  absent,
  encodeRecord,
  readWorkRecord,
  recordVersion,
  trackWorkPublication,
  type WorkPublication,
} from "./codec.ts";
import {
  hasArchivedDockerRepairNonce,
  readDockerRepairSlot,
} from "./docker-repair.ts";
import {
  dockerRestartAdmissionPath,
  readDockerRestartAdmission,
} from "./docker-restart-admission.ts";
import {
  hasOnlyWorkHostForLaunch,
  loadHostRecord,
  readHostTerminalPublication,
  readWorkHostRecordOwner,
} from "./host-record.ts";
import {
  dockerTaskRecordName,
  sameWorkLaunch,
  type WorkLaunchIdentity,
} from "./identity.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  scopeName,
  withWorkScope,
} from "./lock.ts";
import { createWorkEvidence } from "./seal.ts";
import {
  captureWorkAttemptReview,
  captureWorkReviewDetails,
  captureWorkReviewFindings,
  observeWorkRecoveryDispatch,
  observeWorkStorageArea,
  observeWorkTechnicalRecoveryLayout,
  retainWorkRecoveryReadLocks,
  type WorkAttemptReview,
  workReviewDetailsDigest,
  workReviewFindingsDigest,
} from "./storage.ts";

type DockerRecordRepository = NonNullable<
  ReturnType<typeof observeWorkRecoveryRepository>
> &
  Readonly<{ operationId: string }>;
type RecoveryObligation = "docker_resources" | "host_cleanup" | "lease_release";
type HomeEntry = Readonly<{
  operation: ExecutionOperationRecord;
  obligations: readonly RecoveryObligation[];
}>;
type Failure =
  | Readonly<{
      status: "blocked";
      reason:
        | "invalid_input"
        | "not_authorized"
        | "storage_unavailable"
        | "lock_contended"
        | "repair_active"
        | "restart_active"
        | "host_unavailable"
        | "already_exists"
        | "home_not_ready"
        | "revision_conflict"
        | "invalid_checkpoint"
        | "settlement_unconfirmed";
    }>
  | Readonly<{
      status: "unconfirmed";
      reason:
        | "publication_unconfirmed"
        | "lock_unconfirmed"
        | "authorization_changed";
      recoveryId?: string;
      locks?: readonly LockReference[];
    }>;
type HomeResult =
  | Failure
  | Readonly<{ status: "missing" }>
  | Readonly<{
      status: "saved" | "observed";
      record: HomeEntry;
      version: RecordVersion;
    }>;
type Inspected = NonNullable<ReturnType<typeof inspectDockerOperationRecord>>;
type DockerReference = NonNullable<
  ReturnType<typeof parseDockerTaskRecoveryId>
>;
type HostReader = (id: string) => ReturnType<typeof loadHostRecord>;
type HostAttempt = NonNullable<NonNullable<ReturnType<HostReader>>["attempt"]>;
type DockerRecoveryOwner = (
  target: Readonly<{ operationId: string; home: string; binding: string }>,
) => boolean;
type DockerRecoveryBasis = Readonly<{
  binding: string;
  recoveryId: string;
  operationId: string;
  host: RecordVersion;
  docker: RecordVersion;
  attempt: HostAttempt;
}>;
const dockerRecoveryObservations = createWorkEvidence<DockerRecoveryBasis>();
type UnissuedRecoveryChange = "unissued_disable" | "unissued_complete";
type IssuedRecoveryChange =
  | Readonly<{ kind: "disable" }>
  | Readonly<{ kind: "release" }>
  | Readonly<{ kind: "complete" }>
  | Readonly<{ kind: "identified"; key: string; snapshot: unknown }>
  | Readonly<{ kind: "cleanup"; value: unknown }>
  | Readonly<{ kind: "authentication_absence"; observations: unknown }>;
type RecoveryWriteMark = Readonly<{
  kind: UnissuedRecoveryChange | IssuedRecoveryChange["kind"];
  basisSha256: string;
  key?: string;
  closureSha256?: string;
}>;
type ObservedEntry = Readonly<{
  record: HomeEntry;
  inspected: Inspected;
  revision: number;
  bytes: Buffer;
  recoveryWrite: RecoveryWriteMark | null;
  attempt?: HostAttempt;
  hostVersion?: RecordVersion;
}>;
export type DockerOperationCheckpoint = Readonly<{
  kind:
    | "resource"
    | "resource_observation"
    | "cleanup"
    | "lifecycle"
    | "provider_submitting";
  value: unknown;
}>;
type DockerHomeCheckpoint =
  | DockerOperationCheckpoint
  | Readonly<{ kind: "resource_not_issued"; value: string }>;
type HomeAction =
  | Readonly<{
      kind: "read";
      settlement?: true;
      captureCurrent?: (isCurrent: () => boolean) => void;
    }>
  | Readonly<{
      kind: "start";
      operation: ExecutionOperationRecord;
      predecessor?: Readonly<{ owner: DockerSettlement; completion: object }>;
    }>
  | Readonly<{
      kind: "checkpoint";
      expected: RecordVersion;
      request: DockerHomeCheckpoint;
    }>
  | Readonly<{
      kind: "home-release";
      expected: RecordVersion;
      owner: DockerSettlement;
      receipt: unknown;
    }>
  | Readonly<{
      kind: "complete";
      expected: RecordVersion;
      owner: DockerSettlement;
      cleanup: unknown;
      completion: unknown;
    }>
  | Readonly<{
      kind: "recovery";
      request: UnissuedRecoveryChange | IssuedRecoveryChange | "resume_issued";
      basis: DockerRecoveryBasis | null;
      assertOwner: DockerRecoveryOwner;
      authenticationObservations?: unknown;
      confirmResourcesClosed?: () => boolean;
      confirmHostRemoved?: () => string | null;
    }>;

type DockerSettlement = {
  access: unknown;
  recoveryId: string;
  consumer: string;
  repository: NonNullable<ReturnType<typeof observeOperationRepository>>;
  verifyRelease: NonNullable<
    ReturnType<typeof captureExecutionHomeReleaseVerification>
  >;
  release?: {
    receipt: unknown;
    expected: RecordVersion;
    attempt: HostAttempt | undefined;
    saved?: RecordVersion;
  };
  verifyCleanup: NonNullable<
    ReturnType<typeof captureExecutionCleanupVerification>
  >;
  verifyCompletion: NonNullable<
    ReturnType<typeof captureExecutionCompletionVerification>
  >;
  terminal?: {
    cleanup: unknown;
    completion: unknown;
    evidence: string;
    version?: RecordVersion;
  };
};

const dockerSettlements = new WeakMap<object, DockerSettlement>();
const settledWorkDocker =
  createWorkEvidence<
    Readonly<{
      binding: string;
      attempt: HostAttempt;
      outcome: "completed" | "failed" | "cancelled";
      operationId: string;
      stage: bigint | null;
      review: WorkAttemptReview | null;
      reviewFindingsHash: string | null;
      reviewDetailsHash: string | null;
      docker: Readonly<{ recoveryId: string; payloadSha256: string }>;
    }>
  >();

/** 保存と解放がどちらも確定した元のDocker終端だけを同じ引渡しへ接続する。 */
export function resolveWorkDockerCompletion(
  saved: object,
  binding: string,
  attempt: HostAttempt,
) {
  return (
    settledWorkDocker.reveal(saved, (proof) =>
      proof.stage === null &&
      proof.binding === binding &&
      sameWorkLaunch(proof.attempt, attempt)
        ? proof
        : null,
    ) ?? null
  );
}

/** 同じ起動が生成した全段階の確定版を照合し、個別の技術結果とは別に返す。 */
export function resolveWorkReviewClosure(
  saved: readonly object[],
  repositoryRoot: string,
  binding: string,
  attempt: HostAttempt,
  operationId: string,
  stageOffset = 0n,
) {
  const expected = new Map<string, string>();
  let review: WorkAttemptReview | null = null;
  let reviewFindingsHash: string | null = null;
  let reviewDetailsHash: string | null = null;
  let lastWasCompletedReview = false;
  for (const [index, value] of saved.entries()) {
    const proof = settledWorkDocker.reveal(value, (candidate) => candidate);
    if (
      !proof ||
      proof.stage !== stageOffset + BigInt(index) ||
      proof.binding !== binding ||
      proof.operationId !== operationId ||
      !sameWorkLaunch(proof.attempt, attempt)
    )
      return null;
    if (index + 1 < saved.length && proof.outcome !== "completed") return null;
    expected.set(proof.docker.recoveryId, proof.docker.payloadSha256);
    const reviewStage = index % 2 === 1;
    // 次の編集段階を証明できた時点で前回の本文は現在の結果ではない。
    if (!reviewStage) reviewDetailsHash = null;
    lastWasCompletedReview = reviewStage && proof.review !== null;
    if (lastWasCompletedReview) {
      review = proof.review;
      reviewFindingsHash = proof.reviewFindingsHash;
      reviewDetailsHash = proof.reviewDetailsHash;
    }
  }
  if (!expected.size || expected.size !== saved.length) return null;
  const check = () =>
    matchesWorkDockerIntents(repositoryRoot, operationId, binding, expected);
  return check()
    ? {
        check,
        dockerRecords: Array.from(expected, ([recoveryId, payloadSha256]) => ({
          recoveryId,
          payloadSha256,
        })),
        review,
        reviewFindingsHash,
        reviewDetailsHash,
        lastWasCompletedReview,
      }
    : null;
}

function workDockerCompletionScope(
  inspected: Inspected,
  attempt: HostAttempt,
): "attempt" | "stage" | null {
  const { recoveryCorrelationId } = inspected;
  if (recoveryCorrelationId === null) return "attempt";
  return recoveryCorrelationId === attempt.attemptId ? "stage" : null;
}

type WorkDockerStageIdentity = Readonly<{
  operationMode: string;
  workspaceMountMode: string | null;
  recoveryCorrelationId?: string;
  stableLogicalHomeBindingHash: string;
  providerHomeIdentityHash: string;
  taskAttempt: number;
  executionSelection: Readonly<{
    role: string;
    catalogIdentity: string;
    configIdentity: string;
    workType: string | null;
  }>;
}>;

function workDockerStageIndex(identity: WorkDockerStageIdentity) {
  if (identity.operationMode !== "isolated_task") return null;
  const role = identity.executionSelection.role;
  if (role === "executor" && identity.workspaceMountMode === "read_write")
    return BigInt(identity.taskAttempt) * 2n;
  if (
    role === "independent_reviewer" &&
    identity.workspaceMountMode === "read_only"
  )
    return BigInt(identity.taskAttempt) * 2n + 1n;
  return null;
}

function releasedWorkDockerStageIndex(
  entry: ObservedEntry,
  attempt: HostAttempt,
  next: WorkDockerStageIdentity,
): bigint | null {
  const { operation } = entry.inspected;
  if (
    !entry.attempt ||
    entry.recoveryWrite?.kind === "release" ||
    !sameWorkLaunch(entry.attempt, attempt) ||
    workDockerCompletionScope(entry.inspected, attempt) !== "stage" ||
    operation.phase !== "settling" ||
    operation.lease !== "released" ||
    operation.execution.ownerEffect !== "disabled" ||
    operation.outcome !== null ||
    operation.primaryFailure !== null ||
    operation.dockerRestart !== null ||
    entry.record.obligations.length !== 0 ||
    !areTaskResourcesSettled(operation)
  )
    return null;
  const prior = JSON.parse(operation.identityJson) as WorkDockerStageIdentity;
  const { executionSelection: selection } = next;
  const { executionSelection: previous } = prior;
  if (
    previous.configIdentity !== selection.configIdentity ||
    previous.catalogIdentity !== selection.catalogIdentity ||
    previous.workType !== selection.workType ||
    (previous.role === selection.role &&
      (encodeStateValue(previous) !== encodeStateValue(selection) ||
        prior.stableLogicalHomeBindingHash !==
          next.stableLogicalHomeBindingHash ||
        prior.providerHomeIdentityHash !== next.providerHomeIdentityHash))
  )
    return null;
  return workDockerStageIndex(prior);
}

const requiredDockerResources = new Set([
  "create_subscription_auth_probe",
  "create_provider",
  "create_proxy",
  "create_internal_network",
  "create_egress_network",
]);

type Unconfirmed = Extract<Failure, { status: "unconfirmed" }>;
type RecoveryEvidence = Readonly<{
  recoveryId: string;
  locks: readonly LockReference[];
  publication: WorkPublication;
}>;
const uncertainDockerRecords = createWorkEvidence<
  RecoveryEvidence &
    Readonly<{ binding: string }> &
    (
      | Readonly<{ purpose: "execution" | "settlement"; operationId: string }>
      | Readonly<{ purpose: "recovery" }>
    )
>();

/** 元の結果の不確定情報を、同じ実行の現在認可を再取得した回復側だけへ渡す。 @trace ARCH-000008 */
export function observeDockerOperationUncertainty(
  access: unknown,
  result: Unconfirmed,
) {
  return (
    uncertainDockerRecords.reveal(result, (evidence) => {
      const repository =
        evidence.purpose === "recovery"
          ? observeWorkRecoveryRepository(access)
          : evidence.purpose === "settlement"
            ? observeExecutionSettlementStorageAccess(access)
            : observeOperationRepository(access);
      if (
        repository?.repositoryBinding !== evidence.binding ||
        (evidence.purpose !== "recovery" &&
          (!("operationId" in repository) ||
            repository.operationId !== evidence.operationId)) ||
        !repository.revalidate()
      )
        return null;
      return {
        recoveryId: evidence.recoveryId,
        locks: evidence.locks,
        publication: evidence.publication,
      };
    }) ?? null
  );
}

const operationFields = new Set([
  "kind",
  "dockerRestart",
  "identityJson",
  "identitySha256",
  "recoveryId",
  "phase",
  "resources",
  "lease",
  "execution",
  "primaryFailure",
  "outcome",
]);

const dockerHomeFields = new Set([
  "binding",
  "operation",
  "obligations",
  "revision",
]);
const dockerRestartFields = new Set([
  ...dockerHomeFields,
  "restartBeforeSha256",
]);
const dockerRecoveryFields = new Set([...dockerHomeFields, "recoveryWrite"]);

function readRecoveryWriteMark(value: unknown): RecoveryWriteMark | null {
  const mark =
    snapshotStateRecord(value, new Set(["kind", "basisSha256", "key"])) ??
    snapshotStateRecord(
      value,
      new Set(["kind", "basisSha256", "closureSha256"]),
    ) ??
    snapshotStateRecord(value, new Set(["kind", "basisSha256"]));
  if (
    !mark ||
    !isSha256Hex(mark.basisSha256) ||
    (mark.kind === "complete"
      ? !isSha256Hex(mark.closureSha256)
      : Object.hasOwn(mark, "closureSha256")) ||
    (mark.kind === "identified"
      ? typeof mark.key !== "string" || !requiredDockerResources.has(mark.key)
      : typeof mark.kind !== "string" ||
        ![
          "unissued_disable",
          "unissued_complete",
          "disable",
          "release",
          "complete",
          "cleanup",
          "authentication_absence",
        ].includes(mark.kind) ||
        Object.hasOwn(mark, "key"))
  )
    return null;
  return mark as RecoveryWriteMark;
}

function readDockerEnvelope(file: string) {
  const { bytes, value } = readWorkRecord(file);
  const restartWrite =
    value !== null &&
    typeof value === "object" &&
    Object.hasOwn(value, "restartBeforeSha256");
  const recoveryWrite =
    value !== null &&
    typeof value === "object" &&
    Object.hasOwn(value, "recoveryWrite");
  const entry = snapshotStateRecord(
    value,
    restartWrite
      ? dockerRestartFields
      : recoveryWrite
        ? dockerRecoveryFields
        : dockerHomeFields,
  );
  const operation =
    entry && snapshotStateRecord(entry.operation, operationFields);
  if (
    entry &&
    restartWrite &&
    (!isSha256Hex(entry.restartBeforeSha256) || !operation?.dockerRestart)
  )
    throw Error("docker_restart_basis_invalid");
  const mark = recoveryWrite
    ? readRecoveryWriteMark(entry?.recoveryWrite)
    : null;
  if (recoveryWrite && !mark) throw Error("docker_recovery_basis_invalid");
  return { bytes, entry, operation, mark };
}

function isObligation(value: unknown): value is RecoveryObligation {
  return (
    value === "docker_resources" ||
    value === "host_cleanup" ||
    value === "lease_release"
  );
}

function loadEntry(
  file: string,
  binding: string,
  home: string,
  nonce: string,
  readHost: HostReader,
  scope?: Readonly<{
    operationId?: string;
    recoveryId: string;
    pending?: "restart_predecessor" | "recovery_predecessor";
  }>,
): ObservedEntry | null {
  const pending = !absent(`${file}.pending`);
  if (pending && (!scope || absent(file))) throw Error("docker_record_pending");
  if (absent(file)) return null;
  const { bytes, entry, operation, mark } = readDockerEnvelope(file);
  if (scope && operation && entry?.binding === binding) {
    const identity = prepareDockerOperationRecord(
      operation.identityJson,
      binding,
    );
    if (
      !identity ||
      identity.recoveryId !== operation.recoveryId ||
      identity.identitySha256 !== operation.identitySha256
    )
      throw Error("docker_identity_invalid");
    if (
      identity.recoveryId !== scope.recoveryId ||
      (scope.operationId !== undefined &&
        JSON.parse(identity.identityJson).operationId !== scope.operationId)
    )
      return null;
  }
  if (pending && !scope?.pending) throw Error("docker_record_pending");
  if (
    !operation ||
    entry?.binding !== binding ||
    typeof entry.revision !== "number" ||
    !Number.isSafeInteger(entry.revision) ||
    entry.revision < 1 ||
    !Array.isArray(entry.obligations) ||
    !entry.obligations.every(isObligation) ||
    new Set(entry.obligations).size !== entry.obligations.length
  )
    throw Error("docker_home_invalid");
  let attempt: HostAttempt | undefined;
  let hostVersion: RecordVersion | undefined;
  // 閉じた項目で捕捉した結果を、記録検査が受理する通常のデータオブジェクトへ渡す。
  const inspected = inspectDockerOperationRecord(
    { ...operation },
    binding,
    (id) => {
      const host = readHost(id);
      attempt = host?.attempt;
      hostVersion = host?.version;
      return host?.record;
    },
  );
  if (
    !inspected ||
    inspected.recovery.stableLogicalHomeBindingHash !== home ||
    inspected.recovery.operationNonce !== nonce ||
    (inspected.operation.outcome?.reason === WORK_DOCKER_NOT_ISSUED &&
      mark?.kind !== "unissued_complete") ||
    (mark?.kind === "complete") !==
      (inspected.operation.outcome?.reason ===
        WORK_DOCKER_RESOURCES_RECOVERED) ||
    (mark?.kind === "complete" &&
      (!issuedWorkResourceBook(inspected, attempt) ||
        entry.obligations.length !== 0)) ||
    (mark?.kind === "release" &&
      (!issuedWorkResourceBook(inspected, attempt) ||
        entry.obligations.length !== 0 ||
        inspected.operation.phase !== "settling" ||
        inspected.operation.lease !== "released" ||
        inspected.operation.execution.ownerEffect !== "disabled" ||
        !areTaskResourcesSettled(inspected.operation)))
  )
    throw Error("docker_home_invalid");
  return {
    record: {
      operation: inspected.operation,
      obligations: entry.obligations,
    },
    inspected,
    revision: entry.revision,
    bytes,
    recoveryWrite: mark,
    ...(attempt && { attempt }),
    ...(hostVersion && { hostVersion }),
  };
}

function readDockerIntentIdentity(
  file: string,
  binding: string,
  match: RegExpExecArray,
) {
  const { bytes, entry, operation } = readDockerEnvelope(file);
  const identity = prepareDockerOperationRecord(
    operation?.identityJson,
    binding,
  );
  if (
    !identity ||
    entry?.binding !== binding ||
    identity.recoveryId !== operation?.recoveryId ||
    identity.identitySha256 !== operation.identitySha256
  )
    throw Error("docker_identity_invalid");
  const decoded = JSON.parse(identity.identityJson);
  if (
    decoded.operationNonce !== match[1] ||
    decoded.stableLogicalHomeBindingHash !== match[2]
  )
    throw Error("docker_record_name_invalid");
  return {
    operationId: decoded.operationId as string,
    recoveryId: identity.recoveryId,
    bytes,
  };
}

/** 同じHostに結び付くDockerの記録が、指定した確定版以外にないことを確認する。 */
export function hasOnlyExpectedWorkDockerIntent(
  repositoryRoot: string,
  operationId: string,
  binding: string,
  expectedRecoveryId?: string,
) {
  return matchesWorkDockerIntents(
    repositoryRoot,
    operationId,
    binding,
    expectedRecoveryId,
  );
}

/** 認可された回復先と元Hostだけを照合する。処置の発行権限は返さない。 @trace ARCH-000008 */
export function confirmWorkHostWithoutDockerIntent(
  access: unknown,
  operationId: string,
): boolean {
  if (typeof operationId !== "string" || !/^OP-[0-9]{6,39}$/u.test(operationId))
    return false;
  const repository = observeWorkRecoveryRepository(access);
  return (
    !!repository &&
    repository.revalidate() &&
    hasOnlyExpectedWorkDockerIntent(
      repository.repositoryRoot,
      operationId,
      repository.repositoryBinding,
    ) &&
    repository.revalidate()
  );
}

export function matchesWorkDockerIntents(
  repositoryRoot: string,
  operationId: string,
  binding: string,
  expected: string | ReadonlyMap<string, string> | undefined,
  resumed?: Readonly<{ recoveryId: string; bytes: Buffer }>,
  permitPeer?: (name: string, nonce: string, home: string) => boolean,
  excludeTarget?: string,
) {
  try {
    const remaining = typeof expected === "object" ? new Map(expected) : null;
    const directory = path.join(
      executionStorageRoot(repositoryRoot),
      "recovery",
    );
    const area = observeWorkStorageArea(repositoryRoot, [directory]);
    if (area.binding !== binding) return false;
    for (const name of fs.readdirSync(directory)) {
      if (!name.toLowerCase().startsWith("docker-task.")) continue;
      const match = dockerTaskRecordName.exec(name);
      const nonce = match?.[1];
      const home = match?.[2];
      if (!match || !nonce || !home) return false;
      const intent = readDockerIntentIdentity(
        path.join(directory, name),
        binding,
        match,
      );
      if (intent.operationId !== operationId) continue;
      // 回復対象自身の元版と途中版は専用の書込み・読取り側で照合する。
      if (intent.recoveryId === excludeTarget) continue;
      if (match[3]) {
        if (
          intent.recoveryId !== resumed?.recoveryId ||
          !intent.bytes.equals(resumed.bytes)
        )
          return false;
        continue;
      }
      if (!remaining) {
        if (intent.recoveryId !== expected) return false;
      } else {
        const hash = remaining.get(intent.recoveryId);
        if (!hash && permitPeer?.(name, nonce, home)) continue;
        if (
          !hash ||
          createHash("sha256").update(intent.bytes).digest("hex") !== hash
        )
          return false;
        remaining.delete(intent.recoveryId);
      }
    }
    return (!remaining || remaining.size === 0) && area.check();
  } catch {
    return false;
  }
}

/** 終端済みTaskの排他内で、その試行の技術記録だけを回収済みか確認する。 */
export function observeWorkAttemptResources(
  repositoryRoot: string,
  binding: string,
  taskId: string,
  attempts: readonly Readonly<{
    id: string;
    workspaceId: string;
    launchGeneration?: string;
  }>[],
): "open" | "none" | "unconfirmed" {
  if (!attempts.some(({ launchGeneration }) => launchGeneration !== undefined))
    return "none";
  try {
    const root = executionStorageRoot(repositoryRoot);
    const records = path.join(root, "recovery");
    const area = observeWorkStorageArea(repositoryRoot, [root, records]);
    if (area.binding !== binding || !area.check()) return "unconfirmed";
    const names = fs.readdirSync(records);
    const knownHosts = new Set<string>();
    const relatedHosts = new Set<string>();
    for (const name of names) {
      if (!name.toLowerCase().startsWith("host-operation.")) continue;
      const match =
        /^(host-operation\.(OP-[0-9]{6,39}))\.json(?:\.pending)?$/u.exec(name);
      if (!match?.[1] || !match[2]) return "unconfirmed";
      if (knownHosts.has(match[2])) continue;
      const file = path.join(records, `${match[1]}.json`);
      const attempt = readWorkHostRecordOwner(file, binding, match[1]);
      knownHosts.add(match[2]);
      if (
        attempt?.taskId !== taskId ||
        !attempts.some(
          ({ id, workspaceId }) =>
            id === attempt.attemptId && workspaceId === attempt.workspaceId,
        )
      )
        continue;
      const host = loadHostRecord(file, binding, match[1]);
      if (!host) return "unconfirmed";
      if (
        host.record.phase !== "terminal" ||
        host.record.cleanup !== "confirmed" ||
        !absent(path.join(root, "coordinator", match[2]))
      )
        return "open";
      relatedHosts.add(match[2]);
    }
    for (const name of names) {
      if (!name.toLowerCase().startsWith("docker-task.")) continue;
      const match = dockerTaskRecordName.exec(name);
      if (!match) return "unconfirmed";
      const file = path.join(records, name);
      const settled = match[3] ? file.slice(0, -".pending".length) : file;
      const { operationId, recoveryId } = readDockerIntentIdentity(
        match[3] && absent(settled) ? file : settled,
        binding,
        match,
      );
      if (!knownHosts.has(operationId)) return "unconfirmed";
      if (!relatedHosts.has(operationId)) continue;
      if (match[3]) return "unconfirmed";
      const recovery = parseDockerTaskRecoveryId(recoveryId);
      if (!recovery) return "unconfirmed";
      const location = locateDockerRecord(repositoryRoot, recovery);
      if (location.area.binding !== binding || !location.area.check())
        return "unconfirmed";
      const entry = loadEntry(
        location.file,
        binding,
        location.home,
        recovery.operationNonce,
        location.readHost,
        { recoveryId, operationId },
      );
      if (!entry) return "unconfirmed";
      // 技術終了だけでは元の試行と実行枠の回復は済んでいない。
      if (entry.recoveryWrite?.kind === "complete") return "open";
      const { checkTerminal } = terminalWorkEvidence(
        location,
        recovery,
        recoveryId,
        entry,
      );
      if (!checkTerminal) return "open";
      if (!checkTerminal()) return "unconfirmed";
    }
    return area.check() ? "none" : "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}

function locateDockerRecord(
  repositoryRoot: string,
  reference: DockerReference,
) {
  const root = executionStorageRoot(repositoryRoot);
  const records = path.join(root, "recovery");
  const lockDirectory = path.join(root, "lock");
  const home = reference.stableLogicalHomeBindingHash;
  const file = path.join(
    records,
    `docker-task.${reference.operationNonce}.${home}.json`,
  );
  const area = observeWorkStorageArea(repositoryRoot, [
    root,
    records,
    lockDirectory,
  ]);
  const readHost: HostReader = (id) => {
    if (!/^OP-[0-9]{6,39}$/u.test(id)) throw Error("docker_host_invalid");
    const hostId = `host-operation.${id}`;
    return loadHostRecord(
      path.join(records, `${hostId}.json`),
      area.binding,
      hostId,
    );
  };
  return { repositoryRoot, records, lockDirectory, home, file, area, readHost };
}

function startEntry(operation: ExecutionOperationRecord): HomeEntry {
  return { operation, obligations: [] };
}

function unissuedDockerRecords(
  operation: ExecutionOperationRecord,
  host: Inspected["host"],
  binding: string,
) {
  if (
    host.purpose !== "task" ||
    host.resources !== null ||
    !hasOnlyUnissuedTaskResources(operation.resources) ||
    !isDockerRestartCheckpointSettled(operation.dockerRestart)
  )
    return null;
  const prepared = prepareDockerOperationRecord(
    operation.identityJson,
    binding,
    host.operationId,
  );
  if (!prepared) return null;
  // 確定した再起動と未発行の記録は消さず、他の実行状態を開始版と照合する。
  const initial = {
    ...prepared,
    dockerRestart: operation.dockerRestart,
    resources: operation.resources,
  };
  const disabled: ExecutionOperationRecord = {
    ...initial,
    phase: "settling",
    lease: "released",
    execution: { ...initial.execution, ownerEffect: "disabled" },
  };
  const completed: ExecutionOperationRecord = {
    ...disabled,
    phase: "terminal",
    outcome: {
      status: "blocked",
      reason: WORK_DOCKER_NOT_ISSUED,
      cleanupConfirmed: true,
    },
  };
  return { initial, disabled, completed };
}

/** 未発行の開始記録から、別プロセス回復の保存候補だけを組み立てる。 @trace ARCH-000008 */
export function prepareUnissuedWorkDockerTransition(
  operation: ExecutionOperationRecord,
  host: Inspected["host"],
  binding: string,
  step: "disable" | "complete",
): ExecutionOperationRecord | null {
  const records = unissuedDockerRecords(operation, host, binding);
  if (!records) return null;
  const { initial, disabled, completed } = records;
  // executing は開始記録を置いた時点から使う。状態名で発行を判定せず、
  // 発行前の正本と比較して、後から保存された観測や途中値を書き換えない。
  const matches = (expected: ExecutionOperationRecord) =>
    encodeStateValue(operation) === encodeStateValue(expected);
  const next =
    step === "disable"
      ? host.phase === "active" &&
        host.cleanup === "not_requested" &&
        (matches(initial) || matches(disabled))
        ? disabled
        : null
      : step === "complete" &&
          host.phase === "terminal" &&
          host.cleanup === "confirmed" &&
          (matches(disabled) || matches(completed))
        ? completed
        : null;
  if (!next) return null;
  return inspectDockerOperationRecord(next, binding, () => host) &&
    canUpdateDockerOperation(operation, next)
    ? next
    : null;
}

function planUnissuedDockerRecord(entry: ObservedEntry, binding: string) {
  if (!entry.attempt || entry.record.obligations.length) return null;
  const { host, operation } = entry.inspected;
  const records = unissuedDockerRecords(operation, host, binding);
  if (!records) return null;
  const matches = (expected: ExecutionOperationRecord) =>
    encodeStateValue(operation) === encodeStateValue(expected);
  if (host.phase === "active") {
    if (matches(records.disabled)) return "cleanup" as const;
    if (host.cleanup === "not_requested" && matches(records.initial))
      return "disable" as const;
  }
  if (host.phase === "terminal" && host.cleanup === "confirmed") {
    if (matches(records.disabled)) return "complete" as const;
    if (matches(records.completed)) return "finished" as const;
  }
  return null;
}

function dockerRecoveryConflict(
  directory: string,
  binding: string,
  nonce: string,
) {
  if (readDockerRestartAdmission(directory, binding).status !== "open")
    return "restart_active" as const;
  const repair = readDockerRepairSlot(directory, binding);
  return (repair &&
    (repair.completedAt === null ||
      JSON.parse(repair.record.identityJson).operationNonce === nonce)) ||
    hasArchivedDockerRepairNonce(directory, nonce)
    ? ("repair_active" as const)
    : null;
}

function issuedWorkResourceBook(inspected: Inspected, attempt?: HostAttempt) {
  const { host, operation, restartUnsettled } = inspected;
  const book = operation.resources;
  if (
    !attempt ||
    !workDockerCompletionScope(inspected, attempt) ||
    !book ||
    book.checkpoints.length !== requiredDockerResources.size ||
    book.checkpoints.some(({ key }) => !requiredDockerResources.has(key)) ||
    !book.checkpoints.some(({ submission }) => submission === "intent_saved") ||
    restartUnsettled ||
    host.purpose !== "task" ||
    host.resources !== null
  )
    return null;
  return book;
}

function recoveryResourceBook(current: ObservedEntry) {
  const { host, operation } = current.inspected;
  return host.phase === "active" &&
    host.cleanup === "not_requested" &&
    operation.phase !== "terminal"
    ? issuedWorkResourceBook(current.inspected, current.attempt)
    : null;
}

function closedRecoveryPeer(peer: ObservedEntry | null, attempt: HostAttempt) {
  return (
    peer?.attempt !== undefined &&
    sameWorkLaunch(peer.attempt, attempt) &&
    workDockerCompletionScope(peer.inspected, attempt) !== null &&
    peer.record.obligations.length === 0 &&
    peer.inspected.operation.phase !== "executing" &&
    peer.inspected.operation.lease === "released" &&
    peer.inspected.operation.execution.ownerEffect === "disabled" &&
    !peer.inspected.restartUnsettled &&
    areTaskResourcesSettled(peer.inspected.operation)
  );
}

function technicalClosureHash(peers: string, hostVersion: RecordVersion) {
  return createHash("sha256")
    .update(encodeStateValue({ peers, hostVersion }))
    .digest("hex");
}

function observeTechnicalHostCoverage(entries: readonly ObservedEntry[]) {
  const groups = new Map<string, ObservedEntry[]>();
  const covered = new Map<string, string>();
  for (const entry of entries) {
    const host = entry.inspected.host.operationId;
    const group = groups.get(host);
    if (group) group.push(entry);
    else groups.set(host, [entry]);
  }
  for (const group of groups.values()) {
    const closures = group.filter(
      (item) => item.recoveryWrite?.kind === "complete",
    );
    if (!closures.length) continue;
    const anchor = closures[0];
    if (closures.length !== 1 || !anchor?.attempt || !anchor.hostVersion)
      return null;
    const versions: Record<string, string> = {};
    for (const peer of group) {
      if (peer === anchor) continue;
      if (
        !closedRecoveryPeer(peer, anchor.attempt) ||
        peer.hostVersion?.revision !== anchor.hostVersion?.revision ||
        peer.hostVersion?.payloadSha256 !== anchor.hostVersion?.payloadSha256
      )
        return null;
      const { operationNonce, stableLogicalHomeBindingHash } =
        peer.inspected.recovery;
      versions[
        `docker-task.${operationNonce}.${stableLogicalHomeBindingHash}.json`
      ] = recordVersion(peer.revision, peer.bytes).payloadSha256;
    }
    if (
      technicalClosureHash(encodeStateValue(versions), anchor.hostVersion) !==
      anchor.recoveryWrite?.closureSha256
    )
      return null;
    const version = recordVersion(anchor.revision, anchor.bytes).payloadSha256;
    for (const member of group)
      covered.set(member.inspected.operation.recoveryId, version);
  }
  return covered;
}

function readTechnicalHostCoverage(
  { area, records, readHost }: ReturnType<typeof locateDockerRecord>,
  hosts: ReadonlySet<string>,
) {
  const entries: ObservedEntry[] = [];
  if (hosts.size) {
    for (const name of fs.readdirSync(records)) {
      if (!name.toLowerCase().startsWith("docker-task.")) continue;
      const match = dockerTaskRecordName.exec(name);
      const nonce = match?.[1];
      const home = match?.[2];
      if (!nonce || !home) return null;
      const file = path.join(records, name);
      if (
        !hosts.has(
          readDockerIntentIdentity(file, area.binding, match).operationId,
        )
      )
        continue;
      if (match[3]) return null;
      const entry = loadEntry(file, area.binding, home, nonce, readHost);
      if (!entry) return null;
      entries.push(entry);
    }
  }
  return observeTechnicalHostCoverage(entries);
}

function issuedRecoveryStep(
  entry: ObservedEntry,
  pending: IssuedRecoveryChange["kind"] | null,
) {
  const { host } = entry.inspected;
  if (entry.recoveryWrite?.kind === "complete")
    return pending === null ? "issued_finished" : null;
  if (entry.recoveryWrite?.kind === "release") {
    if (host.phase === "terminal" && host.cleanup === "confirmed")
      return pending === null || pending === "complete"
        ? "issued_complete"
        : null;
    return host.phase === "active" && pending === null ? "issued_host" : null;
  }
  return pending !== "complete" && recoveryResourceBook(entry)
    ? "resources"
    : null;
}

function prepareIssuedRecoveryCheckpoint(
  current: ObservedEntry,
  request: IssuedRecoveryChange,
  binding: string,
  version: RecordVersion,
): ExecutionOperationRecord | null {
  const { host, operation } = current.inspected;
  if (request.kind === "complete") {
    if (
      current.recoveryWrite?.kind !== "release" ||
      operation.outcome !== null ||
      host.phase !== "terminal" ||
      host.cleanup !== "confirmed"
    )
      return null;
    const next: ExecutionOperationRecord = {
      ...operation,
      phase: "terminal",
      outcome: {
        status: "blocked",
        reason: WORK_DOCKER_RESOURCES_RECOVERED,
        cleanupConfirmed: true,
      },
    };
    return inspectDockerOperationRecord(next, binding, () => host) &&
      canUpdateDockerOperation(operation, next)
      ? next
      : null;
  }
  const book = recoveryResourceBook(current);
  if (!book) return null;
  let next: ExecutionOperationRecord;
  if (current.recoveryWrite?.kind === "release" && request.kind !== "release")
    return null;
  if (request.kind === "disable") {
    next = {
      ...operation,
      phase: "settling",
      execution: { ...operation.execution, ownerEffect: "disabled" },
    };
  } else {
    if (
      operation.phase !== "settling" ||
      operation.execution.ownerEffect !== "disabled"
    )
      return null;
    if (request.kind === "release") {
      if (!areTaskResourcesSettled(operation)) return null;
      // 解放するのは元の起動の論理Lease。回復Ownerが取得した物理Homeは別に管理する。
      next = { ...operation, lease: "released" };
    } else if (request.kind === "identified") {
      const prior = book.checkpoints.find(({ key }) => key === request.key);
      if (
        prior?.submission !== "intent_saved" ||
        prior.observation === "absent"
      )
        return null;
      const resources = applyResourceEvent(book, {
        event: "identified",
        key: request.key,
        snapshot: request.snapshot,
        cleanup: book.cleanup,
      });
      if (!resources) return null;
      const { resources: rows } = resources.snapshot;
      const found = rows.find(({ key }) => key === request.key);
      if (
        !found ||
        rows.some(
          (row) =>
            row.key !== request.key &&
            (encodeStateValue(row) !==
              encodeStateValue(
                book.snapshot.resources.find(({ key }) => key === row.key),
              ) ||
              (row.identity.kind === found.identity.kind &&
                row.identity.dockerId === found.identity.dockerId)),
        )
      )
        return null;
      next = { ...operation, resources };
    } else if (request.kind === "cleanup") {
      const updated = prepareDockerCleanupResources(
        operation,
        request.value,
        version.payloadSha256,
      );
      if (
        !updated ||
        dockerAuthenticationAbsenceChanged(book, updated.resources) ||
        dockerAuthenticationAbsenceChanged(updated.resources, book)
      )
        return null;
      next = { ...operation, resources: updated.resources };
    } else {
      const closed = prepareDockerAuthenticationClosure(
        operation,
        request.observations,
      );
      if (!closed) return null;
      next = closed;
    }
  }
  return inspectDockerOperationRecord(next, binding, () => host) &&
    canUpdateDockerOperation(operation, next)
    ? next
    : null;
}

function recoverIssuedChange(
  pending: ReturnType<typeof readDockerEnvelope>,
  authenticationObservations: unknown,
): IssuedRecoveryChange | null {
  const { mark, operation } = pending;
  if (!mark) return null;
  if (mark.kind === "disable") return { kind: "disable" };
  if (mark.kind === "release") return { kind: "release" };
  if (mark.kind === "complete") return { kind: "complete" };
  if (mark.kind === "authentication_absence")
    // 保存済み候補のHashを真の観測にしない。同一対象の新しい観測が必要。
    return {
      kind: "authentication_absence",
      observations: authenticationObservations,
    };
  const book = operation?.resources;
  if (!validateResourceBook(book) || !book) return null;
  if (mark.kind === "identified" && mark.key)
    return { kind: "identified", key: mark.key, snapshot: book.snapshot };
  if (mark.kind !== "cleanup") return null;
  return {
    kind: "cleanup",
    value: {
      snapshot: book.snapshot,
      observations: book.checkpoints.map(
        ({ key, submission, observation }) => ({
          key,
          observation:
            submission === "intent_saved" ? observation : "not_requested",
        }),
      ),
    },
  };
}

function prepareCheckpoint(
  current: ObservedEntry,
  request: DockerHomeCheckpoint,
  binding: string,
  payloadSha256: string,
): HomeEntry | null {
  const { operation, host } = current.inspected;
  if (operation.phase === "terminal" || host.phase === "terminal") return null;
  let next: unknown;
  switch (request.kind) {
    case "resource":
    case "resource_observation":
    case "resource_not_issued": {
      const observed =
        request.kind === "resource_observation"
          ? snapshotStateRecord(
              request.value,
              new Set(["key", "event", "snapshot", "cleanup"]),
            )
          : null;
      const notIssued = request.kind === "resource_not_issued";
      if (
        request.kind === "resource_observation" &&
        observed?.event !== "receipt" &&
        observed?.event !== "identified"
      )
        return null;
      const resources = applyResourceEvent(
        operation.resources,
        notIssued
          ? { key: request.value, event: "not_issued" }
          : (observed ?? request.value),
      );
      if (!resources) return null;
      const canStartResource =
        operation.phase === "executing" &&
        operation.execution.ownerEffect === "active" &&
        host.phase === "active" &&
        host.cleanup === "not_requested";
      if (
        resources.checkpoints.some((after) => {
          const before = operation.resources?.checkpoints.find(
            (part) => part.key === after.key,
          );
          return (
            (after.submission === "not_issued" &&
              before?.submission !== "not_issued" &&
              !(
                notIssued &&
                after.key === request.value &&
                before?.submission === "intent_saved"
              )) ||
            (!canStartResource &&
              after.submission === "intent_saved" &&
              before?.submission !== "intent_saved")
          );
        })
      )
        return null;
      next = { ...operation, resources };
      break;
    }
    case "cleanup": {
      const updated = prepareDockerCleanupResources(
        operation,
        request.value,
        payloadSha256,
      );
      if (
        !updated ||
        dockerAuthenticationAbsenceChanged(
          operation.resources,
          updated.resources,
        )
      )
        return null;
      next = { ...operation, resources: updated.resources };
      break;
    }
    case "lifecycle": {
      const update = snapshotStateRecord(
        request.value,
        new Set(["phase", "lease", "execution", "primaryFailure", "outcome"]),
      );
      // 物理解放と結果は専用Ownerが証明する。通常更新では新たに確定しない。
      if (
        !update ||
        update.phase === "terminal" ||
        (update.lease === "released" && operation.lease !== "released") ||
        encodeStateValue(update.outcome) !== encodeStateValue(operation.outcome)
      )
        return null;
      next = { ...operation, ...update };
      break;
    }
    case "provider_submitting": {
      if (
        request.value !== null ||
        operation.phase !== "executing" ||
        operation.execution.ownerEffect !== "active" ||
        operation.outcome !== null
      )
        return null;
      const execution = operation.execution;
      next = {
        ...operation,
        execution: {
          ...execution,
          providerStart:
            execution.providerStart === "not_started"
              ? "unknown"
              : execution.providerStart,
          externalSend:
            execution.externalSend === "not_issued"
              ? "unknown"
              : execution.externalSend,
          sharedWrite:
            execution.sharedWrite === "not_issued"
              ? "unknown"
              : execution.sharedWrite,
        },
      };
      break;
    }
    default:
      return null;
  }
  const checked = inspectDockerOperationRecord(next, binding, () => host);
  if (!checked || !canUpdateDockerOperation(operation, checked.operation))
    return null;
  return {
    ...startEntry(checked.operation),
    obligations: current.record.obligations,
  };
}

function accessDockerHome(
  repository: DockerRecordRepository,
  recovery: DockerReference,
  recoveryId: string,
  action: HomeAction,
): HomeResult {
  if (!/^OP-[0-9]{6,39}$/u.test(repository.operationId))
    return { status: "blocked", reason: "invalid_input" };
  let location: ReturnType<typeof locateDockerRecord>;
  try {
    location = locateDockerRecord(repository.repositoryRoot, recovery);
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
  }
  const { area, records, lockDirectory, home, file } = location;
  if (area.binding !== repository.repositoryBinding || !repository.revalidate())
    return { status: "blocked", reason: "not_authorized" };

  const held: Lock[] = [];
  const uncertain: LockReference[] = [];
  const publication = trackWorkPublication();
  let lockUnknown = false;
  let readBytes: Buffer | undefined;
  let workCompletion:
    | {
        attempt: HostAttempt;
        stage: bigint | null;
        review: WorkAttemptReview | null;
        reviewFindingsHash: string | null;
        reviewDetailsHash: string | null;
      }
    | undefined;
  const purpose =
    action.kind === "recovery"
      ? "recovery"
      : action.kind === "complete" ||
          (action.kind === "read" && action.settlement)
        ? "settlement"
        : "execution";
  const verifyRecoveryOwner = () =>
    action.kind !== "recovery" ||
    action.assertOwner({
      operationId: repository.operationId,
      home,
      binding: area.binding,
    }) === true;
  let verifyEvidence = verifyRecoveryOwner;
  const acquire = (name: string) => {
    const response = acquireWorkLock(
      { lockDirectory, binding: area.binding },
      name,
    );
    if (response.status === "acquired") {
      held.push(response.lock);
      return true;
    }
    lockUnknown = !isWorkLockContention(response);
    if (response.reference) uncertain.push(response.reference);
    return false;
  };
  const check = () =>
    (action.kind === "recovery" || repository.revalidate()) &&
    area.check() &&
    held.every((lock) => lock.assertLive()) &&
    verifyEvidence() &&
    (action.kind !== "recovery" || repository.revalidate());
  const readHosts = new Map<string, ReturnType<typeof loadHostRecord>>();
  const readHost: HostReader = (id) => {
    if (readHosts.has(id)) return readHosts.get(id) ?? null;
    const current = location.readHost(id);
    readHosts.set(id, current);
    return current;
  };
  const observe = () =>
    loadEntry(file, area.binding, home, recovery.operationNonce, readHost, {
      operationId: repository.operationId,
      recoveryId,
      ...(action.kind === "recovery" &&
        !action.basis && { pending: "recovery_predecessor" }),
    });
  const persist = (
    record: HomeEntry,
    prior: ObservedEntry | null,
    terminal?: NonNullable<DockerSettlement["terminal"]>,
  ): HomeResult => {
    const revision = (prior?.revision ?? 0) + 1;
    if (!Number.isSafeInteger(revision))
      return { status: "blocked", reason: "storage_unavailable" };
    const committed = publication.write(
      file,
      prior?.bytes ?? null,
      { binding: area.binding, revision, ...record },
      check,
      (bytes) => {
        if (terminal) {
          const version = recordVersion(revision, bytes);
          if (
            terminal.version &&
            terminal.version.payloadSha256 !== version.payloadSha256
          )
            throw Error("docker_terminal_revision_changed");
          terminal.version ??= version;
        }
      },
    );
    return {
      status: "saved",
      record,
      version: terminal?.version ?? recordVersion(revision, committed),
    };
  };
  const append = ({
    operation,
    predecessor,
  }: Extract<HomeAction, { kind: "start" }>): HomeResult => {
    if (readDockerRestartAdmission(records, area.binding).status !== "open")
      return { status: "blocked", reason: "restart_active" };
    const repair = readDockerRepairSlot(records, area.binding);
    if (repair) {
      if (repair.completedAt === null)
        return { status: "blocked", reason: "repair_active" };
      if (
        JSON.parse(repair.record.identityJson).operationNonce ===
        recovery.operationNonce
      )
        return { status: "blocked", reason: "already_exists" };
    }
    if (hasArchivedDockerRepairNonce(records, recovery.operationNonce))
      return { status: "blocked", reason: "already_exists" };
    const hostEntry = readHost(repository.operationId);
    const host = hostEntry?.record;
    if (
      host?.phase !== "active" ||
      host.cleanup !== "not_requested" ||
      host.purpose === "isolation_probe"
    )
      return { status: "blocked", reason: "host_unavailable" };
    const identity = JSON.parse(
      operation.identityJson,
    ) as WorkDockerStageIdentity;
    const attempt = hostEntry?.attempt;
    const scoped = attempt && identity.recoveryCorrelationId !== undefined;
    const stage = scoped ? workDockerStageIndex(identity) : null;
    const firstStage = 2n * BigInt(hostEntry?.reviewFirstRound ?? 0);
    if (
      (scoped &&
        (identity.recoveryCorrelationId !== attempt.attemptId ||
          stage === null ||
          stage < firstStage)) ||
      (firstStage !== 0n && !scoped) ||
      (stage !== null && stage !== firstStage) !== (predecessor !== undefined)
    )
      return { status: "blocked", reason: "invalid_input" };
    const existing: ObservedEntry[] = [];
    const predecessors = new Map<
      bigint,
      { entry: ObservedEntry; file: string }
    >();
    for (const name of fs.readdirSync(records)) {
      if (!name.toLowerCase().startsWith("docker-task.")) continue;
      const match = dockerTaskRecordName.exec(name);
      const nonce = match?.[1];
      const entryHome = match?.[2];
      if (!nonce || !entryHome || !match)
        throw Error("docker_record_name_invalid");
      const entryFile = path.join(records, name);
      const settledFile = match[3]
        ? entryFile.slice(0, -".pending".length)
        : entryFile;
      const sameHost =
        attempt &&
        readDockerIntentIdentity(
          match[3] && absent(settledFile) ? entryFile : settledFile,
          area.binding,
          match,
        ).operationId === repository.operationId;
      if (
        match[3] &&
        (sameHost || nonce === recovery.operationNonce || entryHome === home)
      )
        throw Error("docker_record_pending");
      if (nonce === recovery.operationNonce)
        return { status: "blocked", reason: "already_exists" };
      if (sameHost && stage === null)
        return { status: "blocked", reason: "home_not_ready" };
      if (entryHome !== home && !sameHost) continue;
      const entry = loadEntry(
        entryFile,
        area.binding,
        entryHome,
        nonce,
        readHost,
      );
      if (!entry) throw Error("docker_record_unconfirmed");
      if (entryHome === home) existing.push(entry);
      if (sameHost) {
        const index = releasedWorkDockerStageIndex(entry, attempt, identity);
        if (
          stage === null ||
          index === null ||
          index < firstStage ||
          index >= stage ||
          predecessors.has(index)
        )
          return { status: "blocked", reason: "home_not_ready" };
        predecessors.set(index, { entry, file: entryFile });
      }
    }
    if (stage !== null && stage - firstStage !== BigInt(predecessors.size))
      return { status: "blocked", reason: "home_not_ready" };
    if (predecessor && stage !== null) {
      const prior = predecessors.get(stage - 1n);
      const original = prior?.entry;
      const { owner, completion } = predecessor;
      const version =
        original && recordVersion(original.revision, original.bytes);
      const saved = owner.release?.saved;
      if (
        !prior ||
        !original ||
        !hostEntry ||
        original.record.operation.recoveryId !== owner.recoveryId ||
        !attempt ||
        !owner.release?.attempt ||
        !sameWorkLaunch(owner.release.attempt, attempt) ||
        !version ||
        version.revision !== saved?.revision ||
        version.payloadSha256 !== saved.payloadSha256
      )
        return { status: "blocked", reason: "home_not_ready" };
      // 元の回収Contextに属する成功だけを使う。記録を読むだけでは次段階を発行できない。
      const confirm = () => {
        const result = owner.verifyCompletion(
          completion,
          repository.operationId,
          owner.recoveryId,
        );
        if (
          result?.outcome.status !== "completed" ||
          !result.observation.homeLeaseReleased ||
          !result.observation.recoveryCompleted ||
          !repository.revalidate() ||
          !area.check()
        )
          return false;
        const freshHost = location.readHost(repository.operationId);
        return (
          freshHost?.bytes.equals(hostEntry.bytes) === true &&
          !absent(prior.file) &&
          absent(`${prior.file}.pending`) &&
          readWorkRecord(prior.file).bytes.equals(original.bytes)
        );
      };
      if (!confirm()) return { status: "blocked", reason: "home_not_ready" };
      verifyEvidence = confirm;
    }
    const terminalHosts = new Set(
      existing
        .filter(
          (entry) =>
            entry.attempt &&
            entry.inspected.host.phase === "terminal" &&
            (entry.recoveryWrite?.kind === "complete" ||
              entry.inspected.operation.phase === "settling"),
        )
        .map((entry) => entry.inspected.host.operationId),
    );
    const readCoverage = () =>
      readTechnicalHostCoverage(location, terminalHosts);
    const coverage = readCoverage();
    if (!coverage) return { status: "blocked", reason: "home_not_ready" };
    const peers = existing.map(({ record, inspected }) => ({
      previous: inspected.operation,
      current: inspected.operation,
      previousHost: inspected.host,
      currentHost: inspected.host,
      unresolved: record.obligations.length > 0,
      technicallyClosed: coverage.has(inspected.operation.recoveryId),
    }));
    if (!canRegisterDockerOperation(operation, host, peers, false))
      return { status: "blocked", reason: "home_not_ready" };
    if (coverage.size) {
      const verifyPredecessor = verifyEvidence;
      verifyEvidence = () => {
        const current = readCoverage();
        return (
          verifyPredecessor() &&
          !!current &&
          current.size === coverage.size &&
          [...coverage].every(([id, hash]) => current.get(id) === hash)
        );
      };
    }
    return persist(startEntry(operation), null);
  };
  const apply = (): HomeResult => {
    if (action.kind === "start") return append(action);
    const entry = observe();
    if (!entry) return { status: "missing" };
    const version = recordVersion(entry.revision, entry.bytes);
    if (action.kind === "read") {
      if (action.captureCurrent) readBytes = entry.bytes;
      return { status: "observed", record: entry.record, version };
    }
    if (action.kind === "recovery")
      return advanceRecovery(entry, version, action);
    if (entry.recoveryWrite?.kind === "release")
      return { status: "blocked", reason: "settlement_unconfirmed" };
    if (
      action.expected.revision !== version.revision ||
      action.expected.payloadSha256 !== version.payloadSha256
    )
      return { status: "blocked", reason: "revision_conflict" };
    if (action.kind === "home-release" || action.kind === "complete")
      return settle(entry, version, action);
    const next = prepareCheckpoint(
      entry,
      action.request,
      area.binding,
      version.payloadSha256,
    );
    if (!next) return { status: "blocked", reason: "invalid_checkpoint" };
    if (encodeStateValue(entry.record) === encodeStateValue(next))
      return { status: "saved", record: entry.record, version };
    return persist(next, entry);
  };
  const advanceRecovery = (
    entry: ObservedEntry,
    version: RecordVersion,
    action: Extract<HomeAction, { kind: "recovery" }>,
  ): HomeResult => {
    const conflict = dockerRecoveryConflict(
      records,
      area.binding,
      recovery.operationNonce,
    );
    if (conflict) return { status: "blocked", reason: conflict };
    if (!entry.attempt || !entry.hostVersion || entry.record.obligations.length)
      return { status: "blocked", reason: "settlement_unconfirmed" };
    const basis: DockerRecoveryBasis = {
      binding: area.binding,
      operationId: repository.operationId,
      recoveryId,
      docker: version,
      host: entry.hostVersion,
      attempt: entry.attempt,
    };
    if (
      action.basis &&
      encodeStateValue(action.basis) !== encodeStateValue(basis)
    )
      return { status: "blocked", reason: "revision_conflict" };
    const resumed = action.basis ? null : readDockerEnvelope(`${file}.pending`);
    const request =
      action.request === "resume_issued" && resumed
        ? recoverIssuedChange(resumed, action.authenticationObservations)
        : action.request;
    if (!request || request === "resume_issued")
      return { status: "blocked", reason: "invalid_checkpoint" };
    const release = typeof request === "object" && request.kind === "release";
    const complete = typeof request === "object" && request.kind === "complete";
    const finalizing = release || complete;
    const peers = finalizing
      ? observeRecoveryPeers(location, entry, basis.attempt)
      : null;
    const hostBoundary = complete ? action.confirmHostRemoved?.() : undefined;
    if ((finalizing && peers === null) || (complete && !hostBoundary))
      return { status: "blocked", reason: "settlement_unconfirmed" };
    const { host, operation } = entry.inspected;
    const next =
      typeof request === "string"
        ? prepareUnissuedWorkDockerTransition(
            operation,
            host,
            area.binding,
            request === "unissued_disable" ? "disable" : "complete",
          )
        : prepareIssuedRecoveryCheckpoint(
            entry,
            request,
            area.binding,
            version,
          );
    if (!next) return { status: "blocked", reason: "settlement_unconfirmed" };
    const hostEntry = readHost(repository.operationId);
    if (!hostEntry) return { status: "blocked", reason: "host_unavailable" };
    verifyEvidence = () =>
      verifyRecoveryOwner() &&
      (!release || action.confirmResourcesClosed?.() === true) &&
      (!complete || action.confirmHostRemoved?.() === hostBoundary) &&
      (!finalizing ||
        peers === observeRecoveryPeers(location, entry, basis.attempt)) &&
      location
        .readHost(repository.operationId)
        ?.bytes.equals(hostEntry.bytes) === true;
    if (!check())
      return { status: "blocked", reason: "settlement_unconfirmed" };
    if (
      !finalizing &&
      !matchesWorkDockerIntents(
        repository.repositoryRoot,
        repository.operationId,
        area.binding,
        new Map([[recoveryId, version.payloadSha256]]),
        resumed ? { recoveryId, bytes: resumed.bytes } : undefined,
        typeof request === "string"
          ? undefined
          : (name, nonce, peerHome) => {
              const peer = loadEntry(
                path.join(records, name),
                area.binding,
                peerHome,
                nonce,
                readHost,
              );
              return closedRecoveryPeer(peer, basis.attempt);
            },
      )
    )
      return { status: "blocked", reason: "settlement_unconfirmed" };
    const record = startEntry(next);
    // 通常段階ですでに書いた論理解放だけでは、別プロセスの回復観測を示さない。
    if (
      (!release || entry.recoveryWrite?.kind === "release") &&
      encodeStateValue(entry.record) === encodeStateValue(record)
    )
      return resumed
        ? { status: "blocked", reason: "revision_conflict" }
        : { status: "saved", record: entry.record, version };
    const revision = entry.revision + 1;
    if (!Number.isSafeInteger(revision))
      return { status: "blocked", reason: "storage_unavailable" };
    const transition =
      typeof request === "string"
        ? { kind: request }
        : request.kind === "identified"
          ? { kind: request.kind, key: request.key }
          : { kind: request.kind };
    const candidate = {
      binding: area.binding,
      revision,
      ...record,
      recoveryWrite: {
        ...transition,
        ...(complete &&
          peers !== null && {
            closureSha256: technicalClosureHash(peers, basis.host),
          }),
        basisSha256: createHash("sha256")
          .update(
            encodeStateValue({
              basis,
              transition,
              ...(peers !== null && { peers }),
              ...(hostBoundary && { hostBoundary }),
            }),
          )
          .digest("hex"),
      } satisfies RecoveryWriteMark,
    };
    if (resumed && !resumed.bytes.equals(encodeRecord(candidate)))
      return { status: "blocked", reason: "revision_conflict" };
    const saved = resumed
      ? publication.finish(file, entry.bytes, candidate, check)
      : publication.write(file, entry.bytes, candidate, check);
    return { status: "saved", record, version: recordVersion(revision, saved) };
  };
  const settle = (
    entry: ObservedEntry,
    version: RecordVersion,
    step: Extract<HomeAction, { kind: "home-release" | "complete" }>,
  ): HomeResult => {
    const { operation, host } = entry.inspected;
    const refused = {
      status: "blocked",
      reason: "settlement_unconfirmed",
    } as const;
    if (
      entry.record.obligations.length > 0 ||
      !operation.resources ||
      operation.resources.snapshot.resources.length !==
        requiredDockerResources.size ||
      operation.resources.snapshot.resources.some(
        ({ key }) => !requiredDockerResources.has(key),
      ) ||
      !areTaskResourcesSettled(operation) ||
      !isDockerRestartCheckpointSettled(operation.dockerRestart)
    )
      return refused;

    let candidate: ExecutionOperationRecord;
    let terminalEvidence: string | undefined;
    let terminalReview: Readonly<Omit<WorkAttemptReview, "roundCount">> | null =
      null;
    let terminalReviewFindingsHash: string | null = null;
    let terminalReviewDetailsHash: string | null = null;
    if (step.kind === "home-release") {
      const owner = step.owner;
      if (
        JSON.parse(operation.identityJson).consumer !== owner.consumer ||
        host.phase !== "active" ||
        host.cleanup !== "not_requested" ||
        operation.phase === "terminal" ||
        (owner.release &&
          (owner.release.receipt !== step.receipt ||
            (owner.release.attempt
              ? !entry.attempt ||
                !sameWorkLaunch(owner.release.attempt, entry.attempt)
              : !!entry.attempt)))
      )
        return refused;
      const proofVersion = owner.release?.expected ?? version;
      if (
        owner.release &&
        (proofVersion.revision !== version.revision ||
          proofVersion.payloadSha256 !== version.payloadSha256) &&
        (owner.release.saved?.revision !== version.revision ||
          owner.release.saved.payloadSha256 !== version.payloadSha256)
      )
        return refused;
      const confirm = () =>
        owner.verifyRelease(
          step.receipt,
          repository.operationId,
          recoveryId,
          proofVersion,
        );
      if (!confirm()) return refused;
      verifyEvidence = confirm;
      owner.release ??= {
        receipt: step.receipt,
        expected: version,
        attempt: entry.attempt,
      };
      candidate = {
        ...operation,
        phase: "settling",
        lease: "released",
        execution: { ...operation.execution, ownerEffect: "disabled" },
      };
    } else {
      const owner = step.owner;
      if (
        !owner.release?.saved ||
        host.phase !== "terminal" ||
        host.cleanup !== "confirmed" ||
        operation.phase === "executing" ||
        operation.lease !== "released" ||
        operation.execution.ownerEffect !== "disabled" ||
        (operation.phase === "terminal"
          ? owner.terminal?.version?.revision !== version.revision ||
            owner.terminal.version.payloadSha256 !== version.payloadSha256
          : owner.release.saved.revision !== version.revision ||
            owner.release.saved.payloadSha256 !== version.payloadSha256) ||
        (owner.terminal &&
          (owner.terminal.cleanup !== step.cleanup ||
            owner.terminal.completion !== step.completion))
      )
        return refused;
      const completed = () => {
        const result = owner.verifyCompletion(
          step.completion,
          repository.operationId,
          recoveryId,
        );
        const cleanup = owner.verifyCleanup(step.cleanup);
        if (
          !(
            result?.observation.homeLeaseReleased &&
            result.observation.recoveryCompleted &&
            (cleanup === "completed" ||
              (cleanup === "protocol_failure_cleanup_confirmed" &&
                result.outcome.status !== "completed"))
          )
        )
          return null;
        const { reviewFindings, reviewDetails, ...verified } = result;
        const findings =
          verified.review?.decision === "changes_requested"
            ? captureWorkReviewFindings(reviewFindings)
            : null;
        const details = captureWorkReviewDetails(reviewDetails);
        const findingsHash =
          findings && findings.length === verified.review?.findingCount
            ? workReviewFindingsDigest(findings)
            : null;
        return {
          ...verified,
          cleanup,
          reviewFindingsHash: findingsHash,
          reviewDetailsHash:
            details &&
            details.findings.length === verified.review?.findingCount &&
            (verified.review?.decision === "approved" ||
              workReviewFindingsDigest(details.findings) === findingsHash)
              ? workReviewDetailsDigest(details)
              : null,
        };
      };
      const observation = completed();
      if (!observation) return refused;
      const stamp = encodeStateValue(observation);
      if (owner.terminal && owner.terminal.evidence !== stamp) return refused;
      const result = JSON.parse(stamp) as typeof observation;
      const resources = prepareDockerCleanupResources(
        operation,
        {
          snapshot: result.observation.resourceSnapshot,
          observations: result.observation.resources,
        },
        version.payloadSha256,
      );
      if (
        !resources ||
        encodeStateValue(resources.resources) !==
          encodeStateValue(operation.resources)
      )
        return refused;
      terminalEvidence = stamp;
      terminalReview = result.review;
      terminalReviewFindingsHash = result.reviewFindingsHash;
      terminalReviewDetailsHash = result.reviewDetailsHash;
      verifyEvidence = () => encodeStateValue(completed()) === stamp;
      candidate = {
        ...operation,
        phase: "terminal",
        primaryFailure: result.observation
          .primaryFailure as ExecutionOperationRecord["primaryFailure"],
        outcome: result.outcome,
      };
    }
    const checked = inspectDockerOperationRecord(
      candidate,
      area.binding,
      () => host,
    );
    if (!checked || !canUpdateDockerOperation(operation, checked.operation))
      return refused;
    if (step.kind === "complete" && entry.attempt) {
      const scope = workDockerCompletionScope(checked, entry.attempt);
      const stage =
        scope === "stage"
          ? workDockerStageIndex(
              JSON.parse(
                checked.operation.identityJson,
              ) as WorkDockerStageIdentity,
            )
          : null;
      if (scope === "attempt" || stage !== null)
        workCompletion = {
          attempt: entry.attempt,
          stage,
          reviewFindingsHash:
            stage !== null && stage % 2n === 1n
              ? terminalReviewFindingsHash
              : null,
          reviewDetailsHash:
            stage !== null && stage % 2n === 1n
              ? terminalReviewDetailsHash
              : null,
          review:
            stage !== null && stage % 2n === 1n && terminalReview
              ? captureWorkAttemptReview({
                  ...terminalReview,
                  roundCount: Number((stage - 1n) / 2n),
                })
              : null,
        };
    }
    if (step.kind === "complete" && terminalEvidence !== undefined)
      step.owner.terminal ??= {
        cleanup: step.cleanup,
        completion: step.completion,
        evidence: terminalEvidence,
      };
    const next = startEntry(checked.operation);
    const result: HomeResult =
      encodeStateValue(next) === encodeStateValue(entry.record)
        ? { status: "saved", record: entry.record, version }
        : persist(
            next,
            entry,
            step.kind === "complete" ? step.owner.terminal : undefined,
          );
    return result;
  };
  let result: HomeResult;
  try {
    if (
      ((action.kind === "start" || action.kind === "recovery") &&
        !acquire(scopeName("docker-admission", "repository"))) ||
      !acquire(scopeName("docker-home", home)) ||
      (action.kind !== "read" &&
        !acquire(scopeName("host-record", repository.operationId)))
    )
      result = { status: "blocked", reason: "lock_contended" };
    else if (!check()) throw Error("docker_home_unconfirmed");
    else {
      result = apply();
      if (!check()) throw Error("docker_home_unconfirmed");
    }
  } catch {
    result =
      publication.state === "not_issued"
        ? { status: "blocked", reason: "storage_unavailable" }
        : {
            status: "unconfirmed",
            reason: "publication_unconfirmed",
            recoveryId,
          };
  } finally {
    for (const lock of held.reverse()) {
      const finished = finishWorkLock(lock);
      if (finished.status === "released") continue;
      uncertain.push(finished.reference);
      lockUnknown = true;
    }
  }
  if (action.kind === "recovery" && result.status === "saved") {
    let ownerCurrent = false;
    try {
      ownerCurrent = area.check() && verifyEvidence();
    } catch {
      // 保存後の外側の排他・Host観測不明を確定結果にしない。
    }
    if (!ownerCurrent)
      result = {
        status: "unconfirmed",
        reason: "publication_unconfirmed",
        recoveryId,
      };
  }
  if (!repository.revalidate()) {
    if (publication.state === "not_issued" && !lockUnknown)
      return { status: "blocked", reason: "not_authorized" };
    const denied = Object.freeze({
      status: "unconfirmed",
      reason: "authorization_changed",
    } as const);
    uncertainDockerRecords.seal(denied, {
      operationId: repository.operationId,
      binding: area.binding,
      purpose,
      recoveryId,
      locks: uncertain,
      publication: publication.state,
    });
    return denied;
  }
  if (
    !lockUnknown &&
    action.kind === "home-release" &&
    result.status === "saved" &&
    action.owner.release
  )
    action.owner.release.saved = result.version;
  const observed = lockUnknown
    ? ({
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        recoveryId,
        locks: uncertain,
      } as const)
    : result;
  if (action.kind === "complete" && observed.status === "saved") {
    const outcome = observed.record.operation.outcome;
    if (workCompletion && outcome?.cleanupConfirmed)
      settledWorkDocker.seal(observed, {
        binding: area.binding,
        ...workCompletion,
        outcome: outcome.status === "blocked" ? "failed" : outcome.status,
        operationId: repository.operationId,
        docker: { recoveryId, payloadSha256: observed.version.payloadSha256 },
      });
  }
  if (observed.status === "unconfirmed")
    uncertainDockerRecords.seal(observed, {
      operationId: repository.operationId,
      binding: area.binding,
      purpose,
      recoveryId,
      locks: uncertain,
      publication: publication.state,
    });
  if (action.kind === "read" && observed.status === "observed") {
    try {
      if (!area.check() || !repository.revalidate())
        return { status: "blocked", reason: "storage_unavailable" };
      if (readBytes) {
        const bytes = readBytes;
        // 物理回収直前の版照合。認可を新しく発行せず、製品のcallbackを呼び戻さない。
        action.captureCurrent?.(() => {
          try {
            return (
              area.check() &&
              absent(`${file}.pending`) &&
              readWorkRecord(file).bytes.equals(bytes) &&
              absent(`${file}.pending`) &&
              area.check()
            );
          } catch {
            return false;
          }
        });
      }
    } catch {
      return { status: "blocked", reason: "storage_unavailable" };
    }
  }
  return observed;
}

/** 元Operationの現在認可で、同じ回復参照の技術記録だけを読む。 @trace ARCH-000008 */
export function observeDockerOperationRecord(
  access: unknown,
  recoveryId: string,
  captureCurrent?: (isCurrent: () => boolean) => void,
): HomeResult {
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  if (!recovery) return { status: "blocked", reason: "invalid_input" };
  const repository = observeOperationRepository(access);
  if (!repository) return { status: "blocked", reason: "not_authorized" };
  return accessDockerHome(repository, recovery, recoveryId, {
    kind: "read",
    ...(captureCurrent && { captureCurrent }),
  });
}

/** 回復用途では指定された記録の観測だけを行い、実行権限を取得しない。 @trace ARCH-000008 */
export function observeDockerRecoveryRecord(
  access: unknown,
  recoveryId: string,
): DockerRecoveryObservation {
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  if (!recovery) return { status: "blocked", reason: "invalid_input" };
  const repository = observeWorkRecoveryRepository(access);
  if (!repository) return { status: "blocked", reason: "not_authorized" };
  const observed = readDockerRecoveryRecord(repository, recoveryId, recovery);
  if (observed.status === "observed")
    sealDockerRecoveryObservation(
      observed,
      observed,
      repository.repositoryBinding,
      recoveryId,
    );
  return observed;
}

function sealDockerRecoveryObservation(
  proof: object,
  observed: Extract<DockerRecoveryObservation, { status: "observed" }>,
  binding: string,
  recoveryId: string,
) {
  if (observed.attempt)
    dockerRecoveryObservations.seal(proof, {
      binding,
      recoveryId,
      operationId: observed.host.operationId,
      host: { ...observed.host.version },
      docker: { ...observed.version },
      attempt: { ...observed.attempt },
    });
}

/** 元記録の明示回復に必要な次の一手を読む。発行や清掃の権限にはしない。 @trace ARCH-000008 */
export function planWorkDockerRecovery(access: unknown, recoveryId: string) {
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  const repository = recovery && observeWorkRecoveryRepository(access);
  if (
    !recovery ||
    !repository ||
    observeWorkTechnicalRecoveryLayout(repository) !== "work"
  )
    return null;
  const observed = readDockerRecoveryRecord(
    repository,
    recoveryId,
    recovery,
    "plan",
  );
  if (observed.status === "unconfirmed") return observed;
  if (observed.status !== "observed" || !observed.plan) return null;
  const result = Object.freeze({
    status: "ready" as const,
    ...observed.plan,
    operationId: observed.host.operationId,
    home: recovery.stableLogicalHomeBindingHash,
    version: observed.version,
    hostVersion: observed.host.version,
  });
  if (!result.pending && result.step !== "host_terminal_pending")
    sealDockerRecoveryObservation(
      result,
      observed,
      repository.repositoryBinding,
      recoveryId,
    );
  return result;
}

/**
 * 元の物理排他下で、単一の無効化済み版がHost回収を許すことを再照合する。
 * @trace ARCH-000008
 * @boundary 短期ロックを取らず、実体の削除は呼出し側だけが担う。
 */
export function confirmWorkDockerUnissuedPhase(
  access: unknown,
  recoveryId: string,
  operationId: string,
  attempt: HostAttempt,
  version: RecordVersion,
  step: "cleanup" | "finished",
) {
  try {
    const recovery = parseDockerTaskRecoveryId(recoveryId);
    const repository = recovery && observeWorkRecoveryRepository(access);
    if (!recovery || !repository) return false;
    const { area, records, file, home, readHost } = locateDockerRecord(
      repository.repositoryRoot,
      recovery,
    );
    if (
      area.binding !== repository.repositoryBinding ||
      dockerRecoveryConflict(records, area.binding, recovery.operationNonce) ||
      !matchesWorkDockerIntents(
        repository.repositoryRoot,
        operationId,
        area.binding,
        new Map([[recoveryId, version.payloadSha256]]),
      )
    )
      return false;
    const entry = loadEntry(
      file,
      area.binding,
      home,
      recovery.operationNonce,
      readHost,
      { operationId, recoveryId },
    );
    return (
      !!entry?.attempt &&
      sameWorkLaunch(entry.attempt, attempt) &&
      entry.revision === version.revision &&
      recordVersion(entry.revision, entry.bytes).payloadSha256 ===
        version.payloadSha256 &&
      planUnissuedDockerRecord(entry, area.binding) === step &&
      area.check() &&
      repository.revalidate()
    );
  } catch {
    return false;
  }
}

/** 同じ起動の観測版を照合して未発行の技術記録だけを書き込む。 @trace ARCH-000008 */
export function saveWorkDockerUnissuedRecovery(
  access: unknown,
  recoveryId: string,
  step: "disable" | "complete",
  observed: object,
  assertOwner: DockerRecoveryOwner,
): HomeResult {
  if (step !== "disable" && step !== "complete")
    return { status: "blocked", reason: "invalid_input" };
  const basis = dockerRecoveryObservations.reveal(observed, (value) => value);
  if (basis?.recoveryId !== recoveryId)
    return { status: "blocked", reason: "revision_conflict" };
  return writeDockerRecovery(
    access,
    recoveryId,
    basis.operationId,
    step === "disable" ? "unissued_disable" : "unissued_complete",
    basis,
    assertOwner,
  );
}

/** Liveな同じ物理排他の下で、再導出できた元の途中版だけを確定する。 @trace ARCH-000008 */
export function resumeWorkDockerUnissuedRecovery(
  access: unknown,
  recoveryId: string,
  operationId: string,
  step: "disable" | "complete",
  assertOwner: DockerRecoveryOwner,
): HomeResult {
  if (step !== "disable" && step !== "complete")
    return { status: "blocked", reason: "invalid_input" };
  return writeDockerRecovery(
    access,
    recoveryId,
    operationId,
    step === "disable" ? "unissued_disable" : "unissued_complete",
    null,
    assertOwner,
  );
}

/** 発行済み資源の元ID、観測と元の論理Leaseの解放を同じDocker・Host版へ保存する。 @trace ARCH-000008 */
export function saveWorkDockerResourceRecovery(
  access: unknown,
  recoveryId: string,
  checkpoint: IssuedRecoveryChange,
  observed: object,
  assertOwner: DockerRecoveryOwner,
  confirmResourcesClosed?: () => boolean,
  confirmHostRemoved?: () => string | null,
): HomeResult {
  const request =
    snapshotStateRecord(checkpoint, new Set(["kind"])) ??
    snapshotStateRecord(checkpoint, new Set(["kind", "key", "snapshot"])) ??
    snapshotStateRecord(checkpoint, new Set(["kind", "value"])) ??
    snapshotStateRecord(checkpoint, new Set(["kind", "observations"]));
  if (
    !request ||
    !(
      ((request.kind === "disable" ||
        request.kind === "release" ||
        request.kind === "complete") &&
        Object.keys(request).length === 1) ||
      (request.kind === "identified" &&
        Object.keys(request).length === 3 &&
        typeof request.key === "string" &&
        requiredDockerResources.has(request.key) &&
        Object.hasOwn(request, "snapshot")) ||
      (request.kind === "cleanup" &&
        Object.keys(request).length === 2 &&
        Object.hasOwn(request, "value")) ||
      (request.kind === "authentication_absence" &&
        Object.keys(request).length === 2 &&
        Object.hasOwn(request, "observations"))
    )
  )
    return { status: "blocked", reason: "invalid_checkpoint" };
  const basis = dockerRecoveryObservations.reveal(observed, (value) => value);
  if (basis?.recoveryId !== recoveryId)
    return { status: "blocked", reason: "revision_conflict" };
  return writeDockerRecovery(
    access,
    recoveryId,
    basis.operationId,
    request as IssuedRecoveryChange,
    basis,
    assertOwner,
    undefined,
    confirmResourcesClosed,
    confirmHostRemoved,
  );
}

/** 別Processでも発行済み回復の元版に限り、同じ途中保存だけを確定する。 @trace ARCH-000008 */
export function resumeWorkDockerResourceRecovery(
  access: unknown,
  recoveryId: string,
  operationId: string,
  assertOwner: DockerRecoveryOwner,
  authenticationObservations?: unknown,
  confirmResourcesClosed?: () => boolean,
  confirmHostRemoved?: () => string | null,
): HomeResult {
  return writeDockerRecovery(
    access,
    recoveryId,
    operationId,
    "resume_issued",
    null,
    assertOwner,
    authenticationObservations,
    confirmResourcesClosed,
    confirmHostRemoved,
  );
}

function writeDockerRecovery(
  access: unknown,
  recoveryId: string,
  operationId: string,
  request: Extract<HomeAction, { kind: "recovery" }>["request"],
  basis: DockerRecoveryBasis | null,
  assertOwner: DockerRecoveryOwner,
  authenticationObservations?: unknown,
  confirmResourcesClosed?: () => boolean,
  confirmHostRemoved?: () => string | null,
): HomeResult {
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  if (!recovery || typeof assertOwner !== "function")
    return { status: "blocked", reason: "invalid_input" };
  const repository = observeWorkRecoveryRepository(access);
  if (!repository || (basis && basis.binding !== repository.repositoryBinding))
    return { status: "blocked", reason: "not_authorized" };
  return accessDockerHome(
    { ...repository, operationId },
    recovery,
    recoveryId,
    {
      kind: "recovery",
      request,
      basis,
      assertOwner,
      authenticationObservations,
      ...(confirmResourcesClosed && { confirmResourcesClosed }),
      ...(confirmHostRemoved && { confirmHostRemoved }),
    },
  );
}

type DockerRecoveryRepository = NonNullable<
  ReturnType<typeof observeWorkRecoveryRepository>
>;
type RestartScopeMember = Readonly<{
  recoveryId: string;
  identitySha256: string;
  home: string;
  host: string;
  version: RecordVersion;
  hostVersion: RecordVersion;
}>;
type RestartScope = Readonly<{
  status: "observed";
  members: readonly RestartScopeMember[];
  unresolved: boolean;
  requestId: string;
  scopeSha256: string;
  checkpoint: RestartCheckpoint | null;
}>;
const restartStorageUnavailable = {
  status: "blocked",
  reason: "storage_unavailable",
} as const;
const restartScopeConflict = {
  status: "blocked",
  reason: "scope_conflict",
} as const;
const restartLockContended = {
  status: "blocked",
  reason: "lock_contended",
} as const;
const restartScopeEvidence =
  createWorkEvidence<Readonly<{ binding: string; token: string }>>();

/**
 * 明示再起動で照合すべきDockerとHostの保存版を観測する。 @trace ARCH-000008
 * これは候補の読取りであり、発行の許可ではない。発行側は物理排他の取得後、
 * 同じ集合・保存版と未結果一件の制約を再確認してから意図を保存する。
 */
export function inspectWorkDockerRestartScope(
  access: unknown,
  token: string,
  mode: "observe" | "prepare" = "observe",
) {
  return accessWorkDockerRestart(
    access,
    token,
    () => true,
    (location, check) => {
      if (mode === "prepare" && check()) {
        const { records, area, file, home, readHost } = location;
        const mark = readDockerRestartAdmission(records, area.binding);
        if (mark.status !== "open" && mark.recoveryId === token) {
          if (mark.status === "pending" || !absent(`${file}.pending`))
            return { status: "recovery_required" } as const;
          const parsed = parseDockerTaskRecoveryId(token);
          const entry =
            parsed &&
            loadEntry(
              file,
              area.binding,
              home,
              parsed.operationNonce,
              readHost,
              { recoveryId: token },
            );
          if (
            entry &&
            (entry.inspected.operation.dockerRestart === null ||
              !entry.inspected.restartUnsettled)
          )
            return { status: "recovery_required" } as const;
        }
      }
      return observeRestartCandidates(location, token, check);
    },
  );
}

function accessWorkDockerRestart<Result>(
  access: unknown,
  token: string,
  assertOwner: () => boolean,
  action: (
    location: ReturnType<typeof locateDockerRecord>,
    check: () => boolean,
    acquire: (name: string) => boolean,
    publication: ReturnType<typeof trackWorkPublication>,
  ) => Result,
) {
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  const recovery = parseDockerTaskRecoveryId(token);
  if (!recovery) return { status: "blocked", reason: "invalid_input" } as const;
  const repository = observeWorkRecoveryRepository(access);
  if (!repository) return denied;
  const held: Lock[] = [];
  const uncertain: LockReference[] = [];
  const publication = trackWorkPublication();
  let lockUnknown = false;
  let actionFailed = false;
  let result:
    | Result
    | typeof restartStorageUnavailable
    | typeof restartLockContended = restartStorageUnavailable;
  let location: ReturnType<typeof locateDockerRecord> | undefined;
  try {
    location = locateDockerRecord(repository.repositoryRoot, recovery);
    const { area, lockDirectory } = location;
    if (!repository.revalidate()) return denied;
    const check = () =>
      assertOwner() === true &&
      repository.revalidate() &&
      held.every((lock) => lock.assertLive()) &&
      area.check();
    if (area.binding !== repository.repositoryBinding || !check())
      return restartStorageUnavailable;
    const acquire = (name: string) => {
      if (!check()) throw Error("docker_restart_owner_unavailable");
      const received = acquireWorkLock(
        { binding: area.binding, lockDirectory },
        name,
      );
      if (received.status === "acquired") {
        held.push(received.lock);
        return true;
      }
      lockUnknown = !isWorkLockContention(received);
      if (lockUnknown && received.reference) uncertain.push(received.reference);
      return false;
    };
    result = acquire(scopeName("docker-admission", "repository"))
      ? action(location, check, acquire, publication)
      : restartLockContended;
  } catch {
    actionFailed = true;
    result = restartStorageUnavailable;
  } finally {
    for (const lock of held.reverse()) {
      const released = finishWorkLock(lock);
      if (released.status === "released") continue;
      lockUnknown = true;
      uncertain.push(released.reference);
    }
  }
  if (!location) return restartStorageUnavailable;
  let owned = false;
  let authorized = false;
  let current = false;
  try {
    owned = assertOwner() === true;
  } catch {
    // Ownerを確認できなくても、現在認可で元の回復参照を照会できる。
  }
  try {
    authorized = repository.revalidate();
    current = owned && authorized && location.area.check();
  } catch {
    // 観測できない場合は、元の書込み・解放を成功に変えない。
  }
  const reason = !authorized
    ? "authorization_changed"
    : lockUnknown
      ? "lock_unconfirmed"
      : publication.state === "unconfirmed" ||
          (publication.state === "confirmed" && (!current || actionFailed))
        ? "publication_unconfirmed"
        : null;
  if (reason && (publication.state !== "not_issued" || lockUnknown)) {
    const unknown = Object.freeze({ status: "unconfirmed", reason } as const);
    uncertainDockerRecords.seal(unknown, {
      purpose: "recovery",
      binding: location.area.binding,
      recoveryId: token,
      locks: uncertain,
      publication: publication.state,
    });
    return unknown;
  }
  return !authorized ? denied : current ? result : restartStorageUnavailable;
}

function observeRestartCandidates(
  { records, area, readHost, file }: ReturnType<typeof locateDockerRecord>,
  token: string,
  current: () => boolean,
  pending?: "restart_predecessor",
):
  | RestartScope
  | typeof restartStorageUnavailable
  | typeof restartScopeConflict {
  if (!current()) return restartStorageUnavailable;
  const admission = readDockerRestartAdmission(records, area.binding);
  if (admission.status !== "open" && admission.recoveryId !== token)
    return restartScopeConflict;
  if (readDockerRepairSlot(records, area.binding)?.completedAt === null)
    return restartScopeConflict;
  const list = () =>
    fs
      .readdirSync(records)
      .filter((name) => name.toLowerCase().startsWith("docker-task."))
      .sort();
  const names = list();
  const nonces = new Set<string>();
  const members: RestartScopeMember[] = [];
  const entries: (ObservedEntry & { hostVersion: RecordVersion })[] = [];
  let unresolved: string | undefined;
  let conflictingRestart = false;
  let target: Inspected["operation"] | undefined;
  for (const name of names) {
    const pathName = path.join(records, name);
    if (pending && pathName === `${file}.pending`) continue;
    const match = dockerTaskRecordName.exec(name);
    const nonce = match?.[1];
    const home = match?.[2];
    if (!nonce || !home || match?.[3] || nonces.has(nonce))
      return restartStorageUnavailable;
    nonces.add(nonce);
    const entry = loadEntry(
      pathName,
      area.binding,
      home,
      nonce,
      readHost,
      pending && pathName === file ? { recoveryId: token, pending } : undefined,
    );
    if (!entry?.hostVersion) return restartStorageUnavailable;
    entries.push({ ...entry, hostVersion: entry.hostVersion });
  }
  const coverage = observeTechnicalHostCoverage(entries);
  if (!coverage) return restartStorageUnavailable;
  for (const entry of entries) {
    const { operation, host, restartUnsettled } = entry.inspected;
    if (restartUnsettled) {
      conflictingRestart ||= unresolved !== undefined;
      unresolved = operation.recoveryId;
    }
    if (coverage.has(operation.recoveryId) || !requiresWorkDockerRestart(entry))
      continue;
    if (operation.recoveryId === token) target = operation;
    members.push({
      recoveryId: operation.recoveryId,
      identitySha256: operation.identitySha256,
      home: entry.inspected.recovery.stableLogicalHomeBindingHash,
      host: host.operationId,
      version: recordVersion(entry.revision, entry.bytes),
      hostVersion: entry.hostVersion,
    });
  }
  if (!current() || encodeStateValue(names) !== encodeStateValue(list()))
    return restartStorageUnavailable;
  if (
    conflictingRestart ||
    (unresolved !== undefined && unresolved !== token) ||
    !target
  )
    return restartScopeConflict;
  members.sort((a, b) => a.recoveryId.localeCompare(b.recoveryId));
  const scopeSha256 = createHash("sha256")
    .update(
      JSON.stringify({
        schema: "crdd-coordinator/docker-restart-scope/v2",
        repositoryBinding: area.binding,
        identities: members.map(
          ({ recoveryId, identitySha256, home, host }) => ({
            recoveryId,
            identitySha256,
            home,
            host,
          }),
        ),
      }),
    )
    .digest("hex");
  const requestId = createDockerRestartRequestId(
    area.binding,
    target.identitySha256,
    token,
    scopeSha256,
  );
  if (!requestId) return restartStorageUnavailable;
  if (
    admission.status !== "open" &&
    (admission.requestId !== requestId || admission.scopeSha256 !== scopeSha256)
  )
    return restartScopeConflict;
  const checkpoint = decodeDockerRestartCheckpoint(target.dockerRestart);
  if (
    checkpoint &&
    (checkpoint.scopeSha256 !== scopeSha256 ||
      checkpoint.requestId !== requestId)
  )
    return restartScopeConflict;
  return sealRestartScope(
    {
      status: "observed",
      members,
      unresolved: unresolved !== undefined,
      requestId,
      scopeSha256,
      checkpoint,
    },
    area.binding,
    token,
  );
}

function sealRestartScope(scope: RestartScope, binding: string, token: string) {
  const result = Object.freeze({
    ...scope,
    members: Object.freeze(
      scope.members.map((member) =>
        Object.freeze({
          ...member,
          version: Object.freeze(member.version),
          hostVersion: Object.freeze(member.hostVersion),
        }),
      ),
    ),
  });
  restartScopeEvidence.seal(result, { binding, token });
  return result;
}

/**
 * 同じ回復参照の再起動欄だけを置換する。出力は発行済み・回収済みを推定しない。
 * @trace ARCH-000008
 */
export function saveWorkDockerRestartCheckpoint(
  access: unknown,
  token: string,
  expected: RestartScope,
  value: unknown,
  assertOwner: () => boolean,
) {
  const next = decodeDockerRestartCheckpoint(value);
  if (!next)
    return { status: "blocked", reason: "invalid_checkpoint" } as const;
  return changeWorkDockerRestart(access, token, assertOwner, {
    kind: "write",
    expected,
    next,
  });
}

/** 同じ永続候補を復元するだけで、再起動の発行や発行済み判定は行わない。 @trace ARCH-000008 */
export function resumeWorkDockerRestartCheckpoint(
  access: unknown,
  token: string,
  assertOwner: () => boolean,
) {
  return changeWorkDockerRestart(access, token, assertOwner, {
    kind: "resume",
  });
}

function changeWorkDockerRestart(
  access: unknown,
  token: string,
  assertOwner: () => boolean,
  change:
    | Readonly<{
        kind: "write";
        expected: RestartScope;
        next: RestartCheckpoint;
      }>
    | Readonly<{ kind: "resume" }>,
) {
  const invalid = { status: "blocked", reason: "invalid_checkpoint" } as const;
  if (typeof assertOwner !== "function") return invalid;
  return accessWorkDockerRestart(
    access,
    token,
    assertOwner,
    (location, check, acquire, publication) => {
      const { area, records, file, home, readHost } = location;
      const pendingFile = `${file}.pending`;
      const pending =
        change.kind === "resume" ? "restart_predecessor" : undefined;
      if (pending && absent(pendingFile))
        return reconcileRestartAdmission(
          location,
          token,
          check,
          acquire,
          publication,
        );
      let expected: RestartScope;
      if (change.kind === "write") {
        if (
          !restartScopeEvidence.reveal(
            change.expected,
            (scope) => scope.binding === area.binding && scope.token === token,
          )
        )
          return restartScopeConflict;
        expected = change.expected;
      } else {
        const observed = observeRestartCandidates(
          location,
          token,
          check,
          pending,
        );
        if (observed.status !== "observed") return observed;
        expected = observed;
      }
      for (const homeId of [
        ...new Set(expected.members.map((member) => member.home)),
      ].sort()) {
        if (!acquire(scopeName("docker-home", homeId)))
          return restartLockContended;
      }
      for (const hostId of [
        ...new Set(expected.members.map((member) => member.host)),
      ].sort()) {
        if (!acquire(scopeName("host-record", hostId)))
          return restartLockContended;
      }
      const current = observeRestartCandidates(location, token, check, pending);
      if (current.status !== "observed") return current;
      if (
        current.scopeSha256 !== expected.scopeSha256 ||
        current.unresolved !== expected.unresolved ||
        encodeStateValue(current.members) !== encodeStateValue(expected.members)
      )
        return restartScopeConflict;
      const resumed = pending ? readDockerEnvelope(pendingFile) : null;
      const next =
        change.kind === "write"
          ? change.next
          : decodeDockerRestartCheckpoint(resumed?.operation?.dockerRestart);
      if (
        !next ||
        next.requestId !== current.requestId ||
        next.scopeSha256 !== current.scopeSha256
      )
        return invalid;
      const recovery = parseDockerTaskRecoveryId(token);
      const target = current.members.find(
        (member) => member.recoveryId === token,
      );
      if (!recovery || !target) return restartScopeConflict;
      const prior = loadEntry(
        file,
        area.binding,
        home,
        recovery.operationNonce,
        readHost,
        { recoveryId: token, ...(pending && { pending }) },
      );
      if (
        !prior?.hostVersion ||
        encodeStateValue(recordVersion(prior.revision, prior.bytes)) !==
          encodeStateValue(target.version) ||
        encodeStateValue(prior.hostVersion) !==
          encodeStateValue(target.hostVersion)
      )
        return restartScopeConflict;
      const before = prior.inspected.operation;
      const operation = { ...before, dockerRestart: next };
      const checked = inspectDockerOperationRecord(
        operation,
        area.binding,
        () => prior.inspected.host,
      );
      if (!checked || !canUpdateDockerOperation(before, checked.operation))
        return invalid;
      const unchanged =
        encodeStateValue(before.dockerRestart) === encodeStateValue(next);
      if (pending && unchanged) return invalid;
      const revision = prior.revision + 1;
      if (!Number.isSafeInteger(revision)) return restartStorageUnavailable;
      const candidate = {
        binding: area.binding,
        revision,
        operation: { ...prior.record.operation, dockerRestart: next },
        obligations: prior.record.obligations,
        restartBeforeSha256: createHash("sha256")
          .update(
            encodeStateValue({
              binding: area.binding,
              token,
              requestId: current.requestId,
              scopeSha256: current.scopeSha256,
              members: current.members,
            }),
          )
          .digest("hex"),
      };
      if (resumed && !resumed.bytes.equals(encodeRecord(candidate)))
        return restartScopeConflict;
      const admission = readDockerRestartAdmission(records, area.binding);
      const closeAdmission = next.result !== null && !checked.restartUnsettled;
      let mark: { file: string; bytes: Buffer } | undefined;
      if (admission.status === "marked") {
        if (
          !matchesRestartAdmission(admission, token, current) ||
          (current.checkpoint === null &&
            !matchesRestartVersion(admission.before, target.version))
        )
          return restartScopeConflict;
        mark = admission;
      } else if (!pending && current.checkpoint === null && !unchanged) {
        const file = dockerRestartAdmissionPath(records);
        const value = {
          binding: area.binding,
          recoveryId: token,
          requestId: current.requestId,
          scopeSha256: current.scopeSha256,
          before: target.version,
        };
        if (
          admission.status === "pending" &&
          !admission.bytes.equals(encodeRecord(value))
        )
          return restartScopeConflict;
        const bytes =
          admission.status === "pending"
            ? publication.finish(file, null, value, check)
            : publication.write(file, null, value, check);
        mark = { file, bytes };
      } else if (admission.status !== "open" || !unchanged || !closeAdmission) {
        return restartScopeConflict;
      }
      const release = (confirmed: Buffer) => {
        if (closeAdmission && mark)
          publication.remove(
            mark.file,
            mark.bytes,
            () =>
              check() &&
              absent(`${mark.file}.pending`) &&
              absent(pendingFile) &&
              readWorkRecord(file).bytes.equals(confirmed),
          );
      };
      if (unchanged) {
        release(prior.bytes);
        return {
          status: "saved",
          version: target.version,
          checkpoint: next,
          scope: next.result === null ? current : null,
        } as const;
      }
      const checkMarked = () => {
        if (!mark || !check()) return false;
        const current = readDockerRestartAdmission(records, area.binding);
        return current.status === "marked" && current.bytes.equals(mark.bytes);
      };
      const bytes = pending
        ? publication.finish(file, prior.bytes, candidate, checkMarked)
        : publication.write(file, prior.bytes, candidate, checkMarked);
      release(bytes);
      const version = recordVersion(revision, bytes);
      return {
        status: "saved",
        version,
        checkpoint: next,
        scope:
          !pending && next.result === null
            ? sealRestartScope(
                {
                  ...current,
                  members: current.members.map((member) =>
                    member === target ? { ...member, version } : member,
                  ),
                  unresolved: checked.restartUnsettled,
                  checkpoint: next,
                },
                area.binding,
                token,
              )
            : null,
      } as const;
    },
  );
}

function matchesRestartAdmission(
  mark: Readonly<{
    recoveryId: string;
    requestId: string;
    scopeSha256: string;
  }>,
  token: string,
  current: Readonly<{ requestId: string; scopeSha256: string }>,
) {
  return (
    mark.recoveryId === token &&
    mark.requestId === current.requestId &&
    mark.scopeSha256 === current.scopeSha256
  );
}

function matchesRestartVersion(left: RecordVersion, right: RecordVersion) {
  return (
    left.revision === right.revision &&
    left.payloadSha256 === right.payloadSha256
  );
}

function reconcileRestartAdmission(
  {
    records,
    area,
    file,
    home,
    readHost,
  }: ReturnType<typeof locateDockerRecord>,
  token: string,
  check: () => boolean,
  acquire: (name: string) => boolean,
  publication: ReturnType<typeof trackWorkPublication>,
) {
  const mark = readDockerRestartAdmission(records, area.binding);
  if (mark.status === "open" || mark.recoveryId !== token)
    return { status: "missing" } as const;
  const recovery = parseDockerTaskRecoveryId(token);
  if (!recovery) return restartScopeConflict;
  if (!acquire(scopeName("docker-home", home))) return restartLockContended;
  const read = () =>
    loadEntry(file, area.binding, home, recovery.operationNonce, readHost, {
      recoveryId: token,
    });
  const first = read();
  if (!first) return restartScopeConflict;
  const host = first.inspected.host.operationId;
  if (!acquire(scopeName("host-record", host))) return restartLockContended;
  const entry = read();
  if (!entry || entry.inspected.host.operationId !== host)
    return restartScopeConflict;
  const checkpoint = entry.inspected.operation.dockerRestart;
  if (
    checkpoint === null &&
    !matchesRestartVersion(
      mark.before,
      recordVersion(entry.revision, entry.bytes),
    )
  )
    return restartScopeConflict;
  if (
    checkpoint !== null &&
    (mark.status === "pending" ||
      !matchesRestartAdmission(mark, token, checkpoint) ||
      checkpoint.result === null ||
      entry.inspected.restartUnsettled)
  )
    return restartScopeConflict;
  const marker = mark.status === "pending" ? `${mark.file}.pending` : mark.file;
  const counterpart =
    mark.status === "pending" ? mark.file : `${mark.file}.pending`;
  publication.remove(
    marker,
    mark.bytes,
    () =>
      check() &&
      absent(counterpart) &&
      absent(`${file}.pending`) &&
      read()?.bytes.equals(entry.bytes) === true,
  );
  return {
    status: "admission_released",
    checkpoint,
  } as const;
}

function requiresWorkDockerRestart(entry: ObservedEntry) {
  const { operation, host, restartUnsettled } = entry.inspected;
  if (restartUnsettled || entry.record.obligations.length > 0) return true;
  if (
    entry.recoveryWrite?.kind === "release" ||
    entry.recoveryWrite?.kind === "complete"
  )
    return false;
  if (
    entry.attempt &&
    (operation.outcome?.status === "completed" ||
      operation.outcome?.status === "cancelled") &&
    isWorkDockerTerminal(entry)
  )
    return false;
  return (
    operation.phase === "executing" ||
    operation.outcome?.cleanupConfirmed !== true ||
    host.cleanup !== "confirmed" ||
    operation.lease !== "released" ||
    operation.execution.ownerEffect !== "disabled" ||
    operation.execution.providerStart === "unknown" ||
    operation.execution.externalSend === "unknown" ||
    operation.execution.sharedWrite === "unknown" ||
    !areTaskResourcesSettled(operation)
  );
}

type DockerRecoveryPlan =
  | Readonly<{
      step: NonNullable<ReturnType<typeof planUnissuedDockerRecord>>;
      pending: boolean;
    }>
  | Readonly<{
      step: "resources";
      pending: IssuedRecoveryChange["kind"] | null;
      operation: ExecutionOperationRecord;
      authenticationClosureAllowed: boolean;
      resourcesSettled: boolean;
      checkCurrent: () => boolean;
    }>
  | Readonly<{
      step: "issued_host" | "issued_complete" | "issued_finished";
      pending: "complete" | null;
      peerIdentity: string;
      checkCurrent: () => boolean;
    }>
  | Readonly<{
      step: "host_terminal_pending";
      pending: false;
      terminalHostVersion: RecordVersion;
      completion:
        | Readonly<{ step: "complete" }>
        | Readonly<{ step: "issued_complete"; peerIdentity: string }>;
      checkCurrent: () => boolean;
    }>;

function observeRecoveryPeers(
  location: ReturnType<typeof locateDockerRecord>,
  entry: ObservedEntry,
  attempt: HostAttempt,
) {
  const { area, records, readHost } = location;
  const recoveryId = entry.inspected.operation.recoveryId;
  const versions: Record<string, string> = {};
  const matches = matchesWorkDockerIntents(
    location.repositoryRoot,
    entry.inspected.host.operationId,
    area.binding,
    new Map(),
    undefined,
    (name, nonce, home) => {
      const peer = loadEntry(
        path.join(records, name),
        area.binding,
        home,
        nonce,
        readHost,
      );
      if (
        !peer ||
        peer.recoveryWrite?.kind === "complete" ||
        !closedRecoveryPeer(peer, attempt)
      )
        return false;
      versions[name] = recordVersion(peer.revision, peer.bytes).payloadSha256;
      return true;
    },
    recoveryId,
  );
  return matches ? encodeStateValue(versions) : null;
}

/** 子資源の終結後に止まった場合だけ、元Hostの終端途中版を回復計画へ結ぶ。 */
function planDockerHostTerminal(
  location: ReturnType<typeof locateDockerRecord>,
  repository: DockerRecoveryRepository,
  recovery: DockerReference,
  entry: ObservedEntry,
  candidate: ReturnType<typeof readHostTerminalPublication>,
): Extract<DockerRecoveryPlan, { step: "host_terminal_pending" }> | null {
  const { area, records, file } = location;
  const { operation, host } = entry.inspected;
  if (!entry.attempt || !sameWorkLaunch(entry.attempt, candidate.attempt))
    return null;
  const attempt = entry.attempt;
  const pending = `${file}.pending`;
  if (!absent(pending)) return null;
  const unissued = planUnissuedDockerRecord(entry, area.binding) === "cleanup";
  const issued = issuedRecoveryStep(entry, null) === "issued_host";
  if (!unissued && !issued) return null;
  const peers = () =>
    observeRecoveryPeers(
      {
        ...location,
        readHost: (id) =>
          id === host.operationId ? candidate.current : location.readHost(id),
      },
      entry,
      attempt,
    );
  const peerIdentity = issued ? peers() : null;
  if (issued && peerIdentity === null) return null;
  const version = recordVersion(entry.revision, entry.bytes);
  const checkCurrent = () => {
    try {
      return (
        repository.revalidate() &&
        area.check() &&
        !dockerRecoveryConflict(
          records,
          area.binding,
          recovery.operationNonce,
        ) &&
        candidate.checkCurrent() &&
        absent(pending) &&
        readWorkRecord(file).bytes.equals(entry.bytes) &&
        (unissued
          ? matchesWorkDockerIntents(
              location.repositoryRoot,
              host.operationId,
              area.binding,
              new Map([[operation.recoveryId, version.payloadSha256]]),
            )
          : peers() === peerIdentity) &&
        area.check() &&
        repository.revalidate()
      );
    } catch {
      return false;
    }
  };
  return checkCurrent()
    ? {
        step: "host_terminal_pending",
        pending: false,
        terminalHostVersion: candidate.terminalVersion,
        completion:
          peerIdentity === null
            ? { step: "complete" }
            : { step: "issued_complete", peerIdentity },
        checkCurrent,
      }
    : null;
}

type DockerRecoveryObservation =
  | Failure
  | Readonly<{ status: "missing" }>
  | Readonly<{
      status: "observed";
      record: HomeEntry;
      version: RecordVersion;
      host: Readonly<{
        operationId: string;
        cleanup: Inspected["host"]["cleanup"];
        version: RecordVersion;
      }>;
      attempt?: HostAttempt;
      plan?: DockerRecoveryPlan;
      checkReadVersion?: () => boolean;
    }>;

function readDockerRecoveryRecord(
  repository: DockerRecoveryRepository,
  recoveryId: string,
  recovery: DockerReference,
  mode: "observe" | "plan" | "dispatch" = "observe",
): DockerRecoveryObservation {
  const inspectRecovery = mode === "plan";
  let location: ReturnType<typeof locateDockerRecord>;
  try {
    location = locateDockerRecord(repository.repositoryRoot, recovery);
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
  }
  const { area, records, lockDirectory, home, file, readHost } = location;
  if (area.binding !== repository.repositoryBinding || !repository.revalidate())
    return { status: "blocked", reason: "not_authorized" };
  const name = scopeName("docker-home", home);
  let result: DockerRecoveryObservation = {
    status: "blocked",
    reason: "storage_unavailable",
  };
  let lockUnknown = false;
  const locks: LockReference[] = [];
  try {
    const scope = withWorkScope(
      { lockDirectory, binding: area.binding },
      name,
      (assertLive): DockerRecoveryObservation => {
        const current = () =>
          repository.revalidate() && area.check() && assertLive();
        const unavailable = {
          status: "blocked",
          reason: "storage_unavailable",
        } as const;
        if (!current()) return unavailable;
        const hostPublication: {
          candidate?: ReturnType<typeof readHostTerminalPublication>;
        } = {};
        const entry = loadEntry(
          file,
          area.binding,
          home,
          recovery.operationNonce,
          (id) => {
            if (inspectRecovery && /^OP-[0-9]{6,39}$/u.test(id)) {
              const ref = `host-operation.${id}`;
              const hostFile = path.join(records, `${ref}.json`);
              if (!absent(`${hostFile}.pending`)) {
                hostPublication.candidate = readHostTerminalPublication(
                  hostFile,
                  area.binding,
                  ref,
                );
                return hostPublication.candidate.current;
              }
            }
            return readHost(id);
          },
          {
            recoveryId,
            ...(inspectRecovery && { pending: "recovery_predecessor" }),
          },
        );
        if (!current()) return unavailable;
        if (!entry) return { status: "missing" };
        if (!entry.hostVersion) return unavailable;
        const { operationId, cleanup } = entry.inspected.host;
        const pendingFile = `${file}.pending`;
        let plan: DockerRecoveryPlan | undefined;
        if (hostPublication.candidate) {
          const terminal = planDockerHostTerminal(
            location,
            repository,
            recovery,
            entry,
            hostPublication.candidate,
          );
          if (!terminal) return unavailable;
          plan = terminal;
        } else if (inspectRecovery) {
          const step = planUnissuedDockerRecord(entry, area.binding);
          const pending = !absent(pendingFile);
          if (step && (!pending || step === "disable" || step === "complete")) {
            plan = { step, pending };
          } else if (
            entry.attempt &&
            !dockerRecoveryConflict(
              records,
              area.binding,
              recovery.operationNonce,
            )
          ) {
            const interrupted = pending
              ? readDockerEnvelope(pendingFile)
              : null;
            const mark = interrupted ? interrupted.mark?.kind : null;
            const stage =
              mark !== undefined &&
              mark !== "unissued_disable" &&
              mark !== "unissued_complete"
                ? issuedRecoveryStep(entry, mark)
                : null;
            if (stage) {
              const { operation } = entry.inspected;
              const hostVersion = entry.hostVersion;
              const attempt = entry.attempt;
              const peerIdentity =
                stage === "resources"
                  ? null
                  : observeRecoveryPeers(location, entry, attempt);
              const checkCurrent = () => {
                try {
                  const owner = readHost(operationId);
                  return (
                    area.check() &&
                    !dockerRecoveryConflict(
                      records,
                      area.binding,
                      recovery.operationNonce,
                    ) &&
                    owner?.version.revision === hostVersion.revision &&
                    owner.version.payloadSha256 === hostVersion.payloadSha256 &&
                    readWorkRecord(file).bytes.equals(entry.bytes) &&
                    (interrupted
                      ? readWorkRecord(pendingFile).bytes.equals(
                          interrupted.bytes,
                        )
                      : absent(pendingFile)) &&
                    (stage === "resources" ||
                      (peerIdentity !== null &&
                        peerIdentity ===
                          observeRecoveryPeers(location, entry, attempt))) &&
                    repository.revalidate()
                  );
                } catch {
                  return false;
                }
              };
              if (
                stage === "resources" &&
                mark !== undefined &&
                mark !== "unissued_disable" &&
                mark !== "unissued_complete" &&
                mark !== "complete"
              ) {
                plan = {
                  step: stage,
                  pending: mark,
                  operation,
                  authenticationClosureAllowed:
                    canCloseUnknownAuthentication(operation),
                  resourcesSettled: areTaskResourcesSettled(operation),
                  checkCurrent,
                };
              } else if (
                stage !== "resources" &&
                peerIdentity !== null &&
                (stage !== "issued_finished" ||
                  technicalClosureHash(peerIdentity, hostVersion) ===
                    entry.recoveryWrite?.closureSha256)
              ) {
                plan = {
                  step: stage,
                  pending: mark === "complete" ? mark : null,
                  peerIdentity,
                  checkCurrent,
                };
              }
            }
          }
        }
        return {
          status: "observed",
          record: entry.record,
          version: recordVersion(entry.revision, entry.bytes),
          host: { operationId, cleanup, version: entry.hostVersion },
          ...(entry.attempt && { attempt: entry.attempt }),
          ...(plan && { plan }),
          ...(mode === "dispatch" &&
            entry.attempt && {
              checkReadVersion: () =>
                isSameWorkDockerVersion(location, recovery, recoveryId, entry),
            }),
        };
      },
    );
    if (!scope.acquired) {
      lockUnknown = !scope.contended;
      if (scope.failure.reference) locks.push(scope.failure.reference);
      result = { status: "blocked", reason: "lock_contended" };
    } else {
      if (scope.result.status === "returned") result = scope.result.value;
      lockUnknown = scope.release.status !== "released";
      if (scope.release.status !== "released")
        locks.push(scope.release.reference);
    }
  } catch {
    // 途中記録・不正な記録・ファイルを観測できない場合は不在と区別する。
    result = { status: "blocked", reason: "storage_unavailable" };
  }
  const authorized = repository.revalidate();
  if (!authorized || lockUnknown) {
    if (!lockUnknown) return { status: "blocked", reason: "not_authorized" };
    const failure = Object.freeze(
      authorized
        ? ({
            status: "unconfirmed",
            reason: "lock_unconfirmed",
            recoveryId,
            locks,
          } as const)
        : ({ status: "unconfirmed", reason: "authorization_changed" } as const),
    );
    uncertainDockerRecords.seal(failure, {
      purpose: "recovery",
      binding: area.binding,
      recoveryId,
      locks,
      publication: "not_issued",
    });
    return failure;
  }
  try {
    return area.check() && repository.revalidate()
      ? result
      : { status: "blocked", reason: "storage_unavailable" };
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
  }
}

function isWorkDockerTerminal(entry: ObservedEntry) {
  const { operation, host } = entry.inspected;
  return (
    host.phase === "terminal" &&
    host.cleanup === "confirmed" &&
    operation.phase === "terminal" &&
    operation.lease === "released" &&
    operation.execution.ownerEffect === "disabled" &&
    operation.outcome?.cleanupConfirmed === true &&
    entry.record.obligations.length === 0 &&
    areTaskResourcesSettled(operation) &&
    isDockerRestartCheckpointSettled(operation.dockerRestart)
  );
}

function isSameWorkDockerVersion(
  location: ReturnType<typeof locateDockerRecord>,
  recovery: DockerReference,
  recoveryId: string,
  entry: ObservedEntry,
) {
  const { file, area, home, readHost } = location;
  const hostVersion = entry.hostVersion;
  if (!area.check() || !hostVersion) return false;
  const current = loadEntry(
    file,
    area.binding,
    home,
    recovery.operationNonce,
    readHost,
    {
      recoveryId,
    },
  );
  return (
    !!current &&
    current.bytes.equals(entry.bytes) &&
    current.hostVersion?.revision === hostVersion.revision &&
    current.hostVersion.payloadSha256 === hostVersion.payloadSha256 &&
    area.check()
  );
}

function terminalWorkEvidence(
  location: ReturnType<typeof locateDockerRecord>,
  recovery: DockerReference,
  recoveryId: string,
  entry: ObservedEntry,
) {
  const hostVersion = entry.hostVersion;
  if (!entry.attempt || !hostVersion || !isWorkDockerTerminal(entry)) return {};
  return {
    hostVersion,
    checkTerminal: () =>
      isSameWorkDockerVersion(location, recovery, recoveryId, entry),
  };
}

/** 永続化された元のDocker終端だけを、別プロセスで同じTaskへ反映する根拠にする。 */
export function readWorkDockerTerminal(access: unknown, recoveryId: string) {
  const unavailable = { status: "unconfirmed" } as const;
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  const repository = recovery && observeWorkRecoveryRepository(access);
  if (!recovery || !repository) return unavailable;
  const layout = observeWorkTechnicalRecoveryLayout(repository);
  if (layout === "uninitialized")
    return { status: "not_work_storage" } as const;
  if (layout !== "work") return unavailable;
  try {
    // 終端記録は更新しない。原子的に確定した版を観測し、Taskの出版前に同じ版を読み直す。
    // Homeロックをここで増やさず、回復そのものが新しいHomeの残存を作らない。
    const location = locateDockerRecord(repository.repositoryRoot, recovery);
    const { area, file, home, readHost } = location;
    if (area.binding !== repository.repositoryBinding || !area.check())
      return unavailable;
    const saved = loadEntry(
      file,
      area.binding,
      home,
      recovery.operationNonce,
      readHost,
      { recoveryId },
    );
    if (!saved?.attempt || !area.check() || !repository.revalidate())
      return unavailable;
    const scope = workDockerCompletionScope(saved.inspected, saved.attempt);
    if (
      !scope ||
      saved.recoveryWrite?.kind === "complete" ||
      saved.inspected.operation.outcome?.reason === WORK_DOCKER_NOT_ISSUED
    )
      return unavailable; // 未発行の技術回収は元の試行全体の終了証拠ではない。
    const { checkTerminal, hostVersion } = terminalWorkEvidence(
      location,
      recovery,
      recoveryId,
      saved,
    );
    const outcome = saved.record.operation.outcome?.status;
    return checkTerminal && hostVersion && outcome
      ? ({
          status: "confirmed",
          repository,
          attempt: saved.attempt,
          scope,
          stageIndex:
            scope === "stage"
              ? workDockerStageIndex(
                  JSON.parse(saved.record.operation.identityJson),
                )
              : null,
          outcome: outcome === "blocked" ? "failed" : outcome,
          operationId: saved.inspected.host.operationId,
          host: {
            createdAt: saved.inspected.host.createdAt,
            payloadSha256: hostVersion.payloadSha256,
          },
          docker: {
            recoveryId,
            payloadSha256: recordVersion(saved.revision, saved.bytes)
              .payloadSha256,
          },
          checkTerminal,
        } as const)
      : unavailable;
  } catch {
    return unavailable;
  }
}

/** 技術終了は元の中断確認に限って使う。通常の試行結果としては返さない。 @trace ARCH-000008 */
export function readWorkDockerInterruption(
  access: unknown,
  recoveryId: string,
) {
  const unavailable = { status: "unavailable" } as const;
  const repository = observeWorkRecoveryRepository(access);
  const plan = repository && planWorkDockerRecovery(access, recoveryId);
  if (plan?.status === "unconfirmed") return plan;
  if (
    plan?.status !== "ready" ||
    (plan.step !== "issued_finished" && plan.step !== "finished")
  )
    return unavailable;
  const basis = dockerRecoveryObservations.reveal(plan, (value) => value);
  if (!basis || repository?.repositoryBinding !== basis.binding)
    return unavailable;
  const directory = path.join(
    executionStorageRoot(repository.repositoryRoot),
    "recovery",
  );
  const checkTerminal = () => {
    try {
      return (
        repository.revalidate() &&
        hasOnlyWorkHostForLaunch(
          directory,
          basis.binding,
          basis.operationId,
          basis.attempt,
        ) &&
        (plan.step === "issued_finished"
          ? plan.checkCurrent()
          : confirmWorkDockerUnissuedPhase(
              access,
              recoveryId,
              basis.operationId,
              basis.attempt,
              plan.version,
              "finished",
            ))
      );
    } catch {
      return false;
    }
  };
  return checkTerminal()
    ? ({
        status: "confirmed",
        repository,
        attempt: basis.attempt,
        operationId: basis.operationId,
        scope: "interruption",
        outcome: "interrupted",
        checkTerminal,
      } as const)
    : unavailable;
}

export type WorkHostRecoveryProof = Readonly<{
  recoveryId: string;
  repositoryBinding: string;
  version: RecordVersion;
  attempt: WorkLaunchIdentity;
  boundaryIdentity: string;
}>;

/** Host単独の回収時に確認した版だけを再照合する。資源や試行は変更しない。 @trace ARCH-000008 */
export function readWorkHostInterruption(
  access: unknown,
  recoveryId: string,
  expected: WorkHostRecoveryProof | undefined,
) {
  const unavailable = { status: "unavailable" } as const;
  const operationId = /^host-operation\.(OP-[0-9]{6,39})$/u.exec(
    recoveryId,
  )?.[1];
  const repository = operationId && observeWorkRecoveryRepository(access);
  if (
    !operationId ||
    !repository ||
    expected?.recoveryId !== recoveryId ||
    expected.repositoryBinding !== repository.repositoryBinding ||
    observeWorkTechnicalRecoveryLayout(repository) !== "work"
  )
    return unavailable;
  const binding = repository.repositoryBinding;
  const directory = path.join(
    executionStorageRoot(repository.repositoryRoot),
    "recovery",
  );
  const area = observeWorkStorageArea(repository.repositoryRoot, [directory]);
  if (area.binding !== binding || !area.check() || !repository.revalidate())
    return unavailable;
  const file = path.join(directory, `${recoveryId}.json`);
  const observed = loadHostRecord(file, binding, recoveryId);
  const attempt = observed?.attempt;
  if (
    !observed ||
    !attempt ||
    !sameWorkLaunch(attempt, expected.attempt) ||
    observed.version.revision !== expected.version.revision ||
    observed.version.payloadSha256 !== expected.version.payloadSha256 ||
    observed.record.purpose !== "task" ||
    observed.record.operationId !== operationId ||
    observed.record.phase !== "terminal" ||
    observed.record.cleanup !== "confirmed" ||
    observed.record.resources !== null
  )
    return unavailable;
  const checkTerminal = () => {
    try {
      if (
        !repository.revalidate() ||
        !area.check() ||
        !hasOnlyWorkHostForLaunch(directory, binding, operationId, attempt) ||
        !matchesWorkDockerIntents(
          repository.repositoryRoot,
          operationId,
          binding,
          undefined,
        )
      )
        return false;
      return (
        loadHostRecord(file, binding, recoveryId)?.bytes.equals(
          observed.bytes,
        ) === true &&
        area.check() &&
        repository.revalidate()
      );
    } catch {
      return false;
    }
  };
  return checkTerminal()
    ? ({
        status: "confirmed",
        repository,
        attempt,
        operationId,
        scope: "interruption",
        outcome: "interrupted",
        checkTerminal,
      } as const)
    : unavailable;
}

/** 分割Docker Task記録を、確定したHost要約と同じ観測から返す。 @trace ARCH-000008 */
export function readWorkDockerRecovery(
  access: unknown,
  recoveryId: string,
  includeDispatch = false,
) {
  const unknown = { status: "unconfirmed", lockReleased: false } as const;
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  const repository = recovery && observeWorkRecoveryRepository(access);
  if (!recovery || !repository) return unknown;
  const layout = observeWorkTechnicalRecoveryLayout(repository);
  if (layout === "uninitialized")
    return { status: "not_work_storage" } as const;
  if (layout !== "work") return unknown;
  const observed = readDockerRecoveryRecord(
    repository,
    recoveryId,
    recovery,
    includeDispatch ? "dispatch" : "observe",
  );
  if (observed.status === "unconfirmed") {
    const locks =
      observed.locks ??
      uncertainDockerRecords.reveal(observed, (evidence) => evidence.locks);
    if (locks?.length)
      return retainWorkRecoveryReadLocks(
        unknown,
        repository.repositoryBinding,
        recoveryId,
        locks,
      );
  }
  if (!repository.revalidate()) return unknown;
  if (observed.status === "observed") {
    const dispatch =
      observed.attempt && observed.checkReadVersion
        ? observeWorkRecoveryDispatch(
            repository,
            observed.attempt,
            observed.checkReadVersion,
          )
        : undefined;
    if (dispatch && !repository.revalidate()) return unknown;
    return {
      status: "recorded",
      record: observed.record.operation,
      hostCleanup: observed.host.cleanup,
      ...(dispatch && { dispatch }),
      ...(observed.attempt && {
        attempt: {
          taskId: observed.attempt.taskId,
          attemptId: observed.attempt.attemptId,
          workspaceId: observed.attempt.workspaceId,
        },
      }),
    } as const;
  }
  if (observed.status === "missing") return { status: "missing" } as const;
  return {
    status: "unconfirmed",
    lockReleased: observed.status === "blocked",
  } as const;
}

/** 開始記録は保存するが、Docker要求と終了Contextはまだ発行しない。 @trace ARCH-000008 */
export function registerDockerOperation(
  access: unknown,
  identityJson: unknown,
  continuation?: Readonly<{ settlement: object; completion: object }>,
): HomeResult {
  const repository = observeOperationRepository(access);
  if (!repository) return { status: "blocked", reason: "not_authorized" };
  const operation = prepareDockerOperationRecord(
    identityJson,
    repository.repositoryBinding,
    repository.operationId,
  );
  const recovery = operation && parseDockerTaskRecoveryId(operation.recoveryId);
  if (!operation || !recovery)
    return { status: "blocked", reason: "invalid_input" };
  const previous =
    continuation && dockerSettlements.get(continuation.settlement);
  if (
    continuation &&
    (!previous ||
      previous.repository.repositoryRoot !== repository.repositoryRoot ||
      previous.repository.repositoryBinding !== repository.repositoryBinding ||
      previous.repository.operationId !== repository.operationId)
  )
    return { status: "blocked", reason: "invalid_input" };
  return accessDockerHome(repository, recovery, operation.recoveryId, {
    kind: "start",
    operation,
    ...(previous &&
      continuation && {
        predecessor: { owner: previous, completion: continuation.completion },
      }),
  });
}

/** exact保存版を持つ元の実行Ownerだけが通常の技術状態を更新する。 @trace ARCH-000008 */
export function saveDockerOperationCheckpoint(
  access: unknown,
  recoveryId: string,
  inputVersion: RecordVersion,
  request: DockerOperationCheckpoint,
): HomeResult {
  const input = snapshotStateRecord(request, new Set(["kind", "value"]));
  switch (input?.kind) {
    case "resource":
    case "resource_observation":
    case "cleanup":
    case "lifecycle":
    case "provider_submitting":
      return saveDockerCheckpoint(access, recoveryId, inputVersion, {
        kind: input.kind,
        value: input.value,
      });
    default:
      return { status: "blocked", reason: "invalid_checkpoint" };
  }
}

/** 元の発行予定を、Executorの専用の未発行通知でだけ確定する。 @trace ARCH-000008 */
export function saveDockerOperationNotIssued(
  access: unknown,
  recoveryId: string,
  inputVersion: RecordVersion,
  purpose: string,
): HomeResult {
  return saveDockerCheckpoint(access, recoveryId, inputVersion, {
    kind: "resource_not_issued",
    value: purpose,
  });
}

function saveDockerCheckpoint(
  access: unknown,
  recoveryId: string,
  inputVersion: RecordVersion,
  request: DockerHomeCheckpoint,
): HomeResult {
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  const expected = captureVersion(inputVersion);
  if (!recovery || !expected)
    return { status: "blocked", reason: "invalid_input" };
  const repository = observeOperationRepository(access);
  if (!repository) return { status: "blocked", reason: "not_authorized" };
  return accessDockerHome(repository, recovery, recoveryId, {
    kind: "checkpoint",
    expected,
    request,
  });
}

function captureVersion(input: unknown): RecordVersion | null {
  const expected = snapshotStateRecord(
    input,
    new Set(["revision", "payloadSha256"]),
  );
  return expected &&
    typeof expected.revision === "number" &&
    Number.isSafeInteger(expected.revision) &&
    expected.revision > 0 &&
    isSha256Hex(expected.payloadSha256)
    ? { revision: expected.revision, payloadSha256: expected.payloadSha256 }
    : null;
}

/** 元の実行Ownerが生きている間だけ、清掃後にも使える終端Contextを登録する。 @trace ARCH-000008 */
export function prepareDockerSettlement(
  access: unknown,
  recoveryId: string,
  consumer: string,
) {
  const live = observeOperationRepository(access);
  const repository = observeExecutionSettlementStorageAccess(access);
  const verifyCleanup = captureExecutionCleanupVerification(access);
  const verifyRelease = captureExecutionHomeReleaseVerification(access);
  const verifyCompletion = captureExecutionCompletionVerification(access);
  const recovery = parseDockerTaskRecoveryId(recoveryId);
  if (
    !live ||
    !repository ||
    !recovery ||
    !verifyCleanup ||
    !verifyRelease ||
    !verifyCompletion ||
    live.operationId !== repository.operationId ||
    live.repositoryRoot !== repository.repositoryRoot ||
    live.repositoryBinding !== repository.repositoryBinding ||
    !repository.revalidate()
  )
    return null;
  const current = accessDockerHome(live, recovery, recoveryId, {
    kind: "read",
  });
  if (
    current.status !== "observed" ||
    current.record.operation.phase === "terminal" ||
    current.record.operation.lease !== "held" ||
    JSON.parse(current.record.operation.identityJson).consumer !== consumer ||
    !repository.revalidate()
  )
    return null;
  const context = Object.freeze({});
  const settlement = {
    access,
    recoveryId,
    consumer,
    repository,
    verifyCleanup,
    verifyRelease,
    verifyCompletion,
  };
  dockerSettlements.set(context, settlement);
  return context;
}

/** 元の回収版へ真正なHome解放を記録し、Host清掃へ進むための状態を保存する。 @trace ARCH-000008 */
export function saveVerifiedDockerHomeRelease(
  context: unknown,
  inputVersion: RecordVersion,
  receipt: unknown,
): HomeResult {
  const owner =
    context && typeof context === "object"
      ? dockerSettlements.get(context)
      : undefined;
  const expected = captureVersion(inputVersion);
  if (!owner || !expected)
    return { status: "blocked", reason: "invalid_input" };
  const live = observeOperationRepository(owner.access);
  if (
    !live ||
    live.repositoryBinding !== owner.repository.repositoryBinding ||
    live.operationId !== owner.repository.operationId ||
    live.repositoryRoot !== owner.repository.repositoryRoot
  )
    return { status: "blocked", reason: "not_authorized" };
  const recovery = parseDockerTaskRecoveryId(owner.recoveryId);
  if (!recovery) return { status: "blocked", reason: "invalid_input" };
  return accessDockerHome(live, recovery, owner.recoveryId, {
    kind: "home-release",
    expected,
    owner,
    receipt,
  });
}

/** Host清掃後は、清掃前に登録した終端用途だけで結果を保存する。 @trace ARCH-000008 */
export function completeDockerOperationRecord(
  context: unknown,
  inputVersion: RecordVersion,
  cleanup: unknown,
  completion: unknown,
): HomeResult {
  const owner =
    context && typeof context === "object"
      ? dockerSettlements.get(context)
      : undefined;
  const expected = captureVersion(inputVersion);
  const recovery = owner && parseDockerTaskRecoveryId(owner.recoveryId);
  if (!owner || !expected || !recovery)
    return { status: "blocked", reason: "invalid_input" };
  return accessDockerHome(owner.repository, recovery, owner.recoveryId, {
    kind: "complete",
    expected,
    owner,
    cleanup,
    completion,
  });
}

/** 通常の実行権限を復活させず、元の終端Contextで同じ記録の確定版だけを読む。 @trace ARCH-000008 */
export function observeDockerSettlement(context: unknown): HomeResult {
  const owner =
    context && typeof context === "object"
      ? dockerSettlements.get(context)
      : undefined;
  const recovery = owner && parseDockerTaskRecoveryId(owner.recoveryId);
  if (!owner || !recovery)
    return { status: "blocked", reason: "invalid_input" };
  return accessDockerHome(owner.repository, recovery, owner.recoveryId, {
    kind: "read",
    settlement: true,
  });
}
