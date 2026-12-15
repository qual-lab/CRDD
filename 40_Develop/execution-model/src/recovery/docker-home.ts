/**
 * Dockerの技術記録をlogical Homeごとに保存する。
 * @responsibility 同一Home・Host・修復の照合から、開始記録を一回確定する。
 * @trace ARCH-000008
 * @boundary 分割保存の回復記録。Docker要求と終了Contextを発行しない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { findSavedWorkLaunch } from "../attempt/transition.ts";
import type { WorkAttemptReview } from "../attempt/types.ts";
import {
  captureWorkAttemptReview,
  captureWorkExecutorFailure,
  captureWorkReviewDetails,
  captureWorkReviewFindings,
  workExecutorFailureDigest,
  workReviewDetailsDigest,
  workReviewFindingsDigest,
} from "../attempt/validation.ts";
import {
  absent,
  encodeRecord,
  readWorkRecord,
  readWorkRecordWithIdentity,
  recordVersion,
  captureWorkFileCheck,
  sameWorkFile,
  trackWorkPublication,
  workFileIdentity,
} from "../store/codec.ts";
import {
  executionStorageRoot,
  workDefinitionLocations,
} from "../store/layout.ts";
import {
  acquireWorkLock,
  captureExecutionCleanupVerification,
  captureExecutionCompletionVerification,
  captureExecutionHomeReleaseVerification,
  finishWorkLock,
  isWorkLockContention,
  observeExecutionSettlementStorageAccess,
  observeOperationRepository,
  observeWorkRecoveryRepository,
  scopeName,
  withWorkScope,
} from "../store/lock.ts";
import {
  observeWorkRecoveryDispatch,
  observeWorkStorageArea,
  observeWorkTechnicalRecoveryLayout,
  operationTemporaryAbsent,
} from "../store/observation.ts";
import {
  type PublicationState,
  unconfirmed,
  type Unconfirmed,
} from "../store/outcome.ts";
import {
  withWorkReadRetention,
  workRecoveryReadUnavailable,
} from "../store/read-retention.ts";
import {
  encodeStateValue,
  isSha256Hex,
  type RecordVersion,
  snapshotStateRecord,
} from "../store/value.ts";
import { loadTask } from "../task/record.ts";
import {
  sameWorkLaunch,
  type WorkLaunchIdentity,
} from "../workspace/identity.ts";
import { readDockerRepairSlot } from "./docker-repair.ts";
import {
  dockerRestartAdmissionPath,
  readDockerRestartAdmission,
} from "./docker-restart-admission.ts";
import {
  hasOnlyWorkHostForLaunch,
  loadHostRecord,
  readHostTerminalPublication,
} from "./host-record.ts";
import {
  dockerRecordName,
  findDockerRecordFile,
  findHostRecordFile,
  readDockerRecordName,
  readHostRecordName,
} from "../store/recovery-record-name.ts";
import {
  applyResourceEvent,
  canRegisterDockerOperation,
  canUpdateDockerOperation,
  dockerAuthenticationAbsenceChanged,
  prepareDockerAuthenticationClosure,
  prepareDockerCleanupResources,
  prepareDockerOperationRecord,
} from "./transition.ts";
import type { ExecutionOperationRecord, RestartCheckpoint } from "./types.ts";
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
} from "./validation.ts";

type DockerRecordRepository = NonNullable<
  ReturnType<typeof observeWorkRecoveryRepository>
> &
  Readonly<{ operationId: string }>;
type RecoveryObligation = "docker_resources" | "host_cleanup" | "lease_release";
type HomeEntry = Readonly<{
  operation: ExecutionOperationRecord;
  obligations: readonly RecoveryObligation[];
}>;
type DockerRecordFailureReason =
  | "publication_unconfirmed"
  | "lock_unconfirmed"
  | "authorization_changed";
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
  | DockerOperationUnconfirmed;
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
  kind: "resource" | "resource_observation" | "cleanup" | "provider_submitting";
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

type DockerHomeRelease = Readonly<{
  receipt: unknown;
  expected: RecordVersion;
  attempt: HostAttempt | undefined;
}>;
type DockerTerminalPublication = {
  cleanup: unknown;
  completion: unknown;
  evidence: string;
  version?: RecordVersion;
};
type DockerSettlementPhase =
  | Readonly<{ kind: "prepared" }>
  | Readonly<{ kind: "release_bound"; release: DockerHomeRelease }>
  | Readonly<{
      kind: "released";
      release: DockerHomeRelease;
      releaseVersion: RecordVersion;
    }>
  | Readonly<{
      kind: "terminal_bound";
      release: DockerHomeRelease;
      releaseVersion: RecordVersion;
      terminal: DockerTerminalPublication;
    }>;

type DockerSettlement = {
  access: unknown;
  recoveryId: string;
  consumer: string;
  repository: NonNullable<ReturnType<typeof observeOperationRepository>>;
  verifyRelease: NonNullable<
    ReturnType<typeof captureExecutionHomeReleaseVerification>
  >;
  verifyCleanup: NonNullable<
    ReturnType<typeof captureExecutionCleanupVerification>
  >;
  verifyCompletion: NonNullable<
    ReturnType<typeof captureExecutionCompletionVerification>
  >;
  phase: DockerSettlementPhase;
};

/** 確定したDocker終端の試行・段階・保存版。実行や回収の権限は表さない。 */
type DockerTerminalReceipt = Readonly<{
  binding: string;
  attempt: HostAttempt;
  outcome: "completed" | "failed" | "cancelled";
  operationId: string;
  stage: bigint | null;
  review: WorkAttemptReview | null;
  reviewFindingsHash: string | null;
  reviewDetailsHash: string | null;
  /** 編集段で実行役が失敗を報告した場合だけtrue。レビュー段は常にfalse。 */
  executorFailed: boolean;
  executorFailureHash: string | null;
  docker: Readonly<{ recoveryId: string; payloadSha256: string }>;
}>;

/** 元の回復照会だけを、作業先・Host記録・Docker記録の観測版に結び付ける。 */
class ObservedDockerRecovery {
  readonly #basis: DockerRecoveryBasis;

  /** 観測済みの元の保存先・改訂・引渡し情報を受け取る。 */
  private constructor(basis: DockerRecoveryBasis) {
    this.#basis = basis;
  }

  /** 公開本文や凍結状態を変えず、比較用の版を本文とは別に保持する。 */
  static response<R extends object>(view: R, basis: DockerRecoveryBasis): R {
    const result = Object.assign(new ObservedDockerRecovery(basis), view);
    Object.setPrototypeOf(result, Object.prototype);
    return Object.isFrozen(view) ? Object.freeze(result) : result;
  }

  /** 元の照会以外にはundefinedを返す。現在の保存版や認可は確認しない。 */
  static read(value: unknown) {
    return value !== null && typeof value === "object" && #basis in value
      ? value.#basis
      : undefined;
  }
}

/** 元の終結参照だけが内部の状態を持つ。複製やProxyには移らない。 */
class DockerSettlementContext {
  readonly #settlement: DockerSettlement;

  constructor(settlement: DockerSettlement) {
    this.#settlement = settlement;
    Object.setPrototypeOf(this, Object.prototype);
    Object.freeze(this);
  }

  static read(value: unknown) {
    return value !== null && typeof value === "object" && #settlement in value
      ? value.#settlement
      : undefined;
  }
}

/** 確定したDocker終端の元の応答だけに、試行の段階との照合情報を持たせる。 */
class SavedDockerTerminal {
  readonly #receipt: DockerTerminalReceipt;

  /** 保存とロック解放が確定した呼出し元から照合情報を受け取る。 */
  private constructor(receipt: DockerTerminalReceipt) {
    this.#receipt = receipt;
  }

  /** 応答本文や凍結の有無を変えず、照合情報を公開項目に含めない。 */
  static response<R extends object>(
    view: R,
    receipt: DockerTerminalReceipt,
  ): R {
    const result = Object.assign(new SavedDockerTerminal(receipt), view);
    Object.setPrototypeOf(result, Object.prototype);
    return Object.isFrozen(view) ? Object.freeze(result) : result;
  }

  /** 元の応答にだけ反応し、他の値はundefined。現在の認可は判定しない。 */
  static read(value: unknown) {
    return value !== null && typeof value === "object" && #receipt in value
      ? value.#receipt
      : undefined;
  }
}

/** 保存と解放がどちらも確定した元のDocker終端だけを同じ引渡しへ接続する。 */
export function resolveWorkDockerCompletion(
  saved: object,
  binding: string,
  attempt: HostAttempt,
) {
  const receipt = SavedDockerTerminal.read(saved);
  return receipt?.stage === null &&
    receipt.binding === binding &&
    sameWorkLaunch(receipt.attempt, attempt)
    ? receipt
    : null;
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
  let executorFailed = false;
  let executorFailureHash: string | null = null;
  for (const [index, value] of saved.entries()) {
    const proof = SavedDockerTerminal.read(value);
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
    // 実行役の失敗の報告は、最後の段階が編集段の場合だけ現在の結果として扱う。
    executorFailed = !reviewStage && proof.executorFailed;
    executorFailureHash = executorFailed ? proof.executorFailureHash : null;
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
        executorFailed,
        executorFailureHash,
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
  afterHostCleanup = false,
): bigint | null {
  const { operation } = entry.inspected;
  const closedNormally =
    (operation.phase === "settling" && operation.outcome === null) ||
    (afterHostCleanup &&
      !entry.recoveryWrite &&
      operation.outcome?.status === "completed" &&
      isWorkDockerTerminal(entry));
  if (
    !entry.attempt ||
    entry.recoveryWrite?.kind === "release" ||
    !sameWorkLaunch(entry.attempt, attempt) ||
    workDockerCompletionScope(entry.inspected, attempt) !== "stage" ||
    !closedNormally ||
    operation.lease !== "released" ||
    operation.execution.ownerEffect !== "disabled" ||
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

type RecoveryEvidence = Readonly<{
  identifyRecovery: (current: () => boolean) => string | undefined;
}>;
type DockerFailureTarget = Readonly<{ binding: string }> &
  (
    | Readonly<{ purpose: "execution" | "settlement"; operationId: string }>
    | Readonly<{ purpose: "recovery" }>
  );
type DockerFailureState = Unconfirmed<
  DockerRecordFailureReason,
  RecoveryEvidence
>;
type DockerRetention = Readonly<{
  recoveryId?: string;
  locks: readonly LockReference[];
  publication: PublicationState;
}>;
type DockerOperationUnconfirmed = Readonly<{
  status: "unconfirmed";
  reason: DockerRecordFailureReason;
  recoveryId?: string;
  locks?: readonly LockReference[];
  discloseRetained?: (access: unknown) => DockerRetention | null;
}>;

/** 未確認結果は根拠を直接保持し、記録・対象・現在認可を同じ結果の境界で照合する。 @trace ARCH-000008 */
function toDockerFailure(
  failure: DockerFailureState,
  target: DockerFailureTarget,
  fields: Pick<DockerOperationUnconfirmed, "recoveryId" | "locks"> = {},
): DockerOperationUnconfirmed {
  const result: DockerOperationUnconfirmed = {
    status: "unconfirmed",
    reason: failure.reason,
    ...fields,
  };
  // 現在認可を使う内部の投影を、複製可能な応答本文に含めない。
  Object.defineProperty(result, "discloseRetained", {
    value(this: unknown, access: unknown): DockerRetention | null {
      if (this !== result) return null;
      const repository =
        target.purpose === "recovery"
          ? observeWorkRecoveryRepository(access)
          : target.purpose === "settlement"
            ? observeExecutionSettlementStorageAccess(access)
            : observeOperationRepository(access);
      if (
        repository?.repositoryBinding !== target.binding ||
        (target.purpose !== "recovery" &&
          (!("operationId" in repository) ||
            repository.operationId !== target.operationId)) ||
        !repository.revalidate()
      )
        return null;
      const recoveryId = failure.value.identifyRecovery(repository.revalidate);
      if (!repository.revalidate()) return null;
      return {
        ...(recoveryId && { recoveryId }),
        locks: failure.retained.locks,
        publication: failure.retained.publication,
      };
    },
  });
  return Object.freeze(result);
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
  home: string | undefined,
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
  const name = readDockerRecordName(path.basename(file));
  if (
    !inspected ||
    (home !== undefined &&
      inspected.recovery.stableLogicalHomeBindingHash !== home) ||
    !inspected.recovery.stableLogicalHomeBindingHash.startsWith(
      name.homePrefix,
    ) ||
    inspected.recovery.operationNonce !== nonce ||
    name.operationNonce !== nonce ||
    attempt?.taskId !== name.taskId ||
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
  name: ReturnType<typeof readDockerRecordName>,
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
  const home = decoded.stableLogicalHomeBindingHash as string;
  if (
    decoded.operationNonce !== name.operationNonce ||
    !home.startsWith(name.homePrefix)
  )
    throw Error("docker_record_name_invalid");
  return {
    operationId: decoded.operationId as string,
    home,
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
export function readWorkHostDockerClosure(
  access: unknown,
  operationId: string,
): string | null {
  if (typeof operationId !== "string" || !/^OP-[0-9]{6,39}$/u.test(operationId))
    return null;
  const repository = observeWorkRecoveryRepository(access);
  if (!repository?.revalidate()) return null;
  try {
    const recoveryId = `host-operation.${operationId}`;
    const directory = path.join(
      executionStorageRoot(repository.repositoryRoot),
      "recovery",
    );
    const file = findHostRecordFile(directory, recoveryId);
    if (!file) return null;
    const binding = repository.repositoryBinding;
    const host = absent(`${file}.pending`)
      ? loadHostRecord(file, binding, recoveryId)
      : readHostTerminalPublication(file, binding, recoveryId).current;
    if (!host?.attempt) return null;
    const stages = readBoundDockerStages(
      repository,
      host.attempt,
      operationId,
      host.record.phase === "terminal" && host.record.cleanup === "confirmed"
        ? "read_closed"
        : "recover",
    );
    if (stages === null) return null;
    if (!stages?.length) {
      return hasOnlyExpectedWorkDockerIntent(
        repository.repositoryRoot,
        operationId,
        binding,
      ) && repository.revalidate()
        ? "no_docker"
        : null;
    }
    const observed = readInterruptedWorkDockerReference(
      repository.repositoryRoot,
      binding,
      host.attempt.taskId,
      operationId,
      { ...host.attempt, dockerStages: stages },
    );
    return observed.status === "released" && repository.revalidate()
      ? observed.evidence
      : null;
  } catch {
    return null;
  }
}

/** 起動の正本がない・途中版・別世代を、段階管理を持たない起動へ読み替えない。 */
function readBoundDockerStages(
  repository: DockerRecoveryRepository,
  attempt: WorkLaunchIdentity,
  operationId: string,
  mode: "recover" | "settle" | "read_closed" = "recover",
) {
  const locations = workDefinitionLocations(repository.repositoryRoot);
  const file = locations.taskFile(attempt.taskId);
  try {
    const pending = `${file}.pending`;
    if (!repository.revalidate() || (mode === "recover" && !absent(pending)))
      return null;
    const saved = findSavedWorkLaunch(
      loadTask(file, attempt.taskId, locations).task.attempts,
      attempt,
    );
    if (
      !saved ||
      (mode !== "settle" &&
        !absent(pending) &&
        !(mode === "read_closed" && saved.launchOwner === undefined)) ||
      !repository.revalidate()
    )
      return null;
    if (saved.launchOwner === undefined) return undefined;
    return saved.launchHostOperation === operationId && saved.launchDockerStages
      ? saved.launchDockerStages
      : null;
  } catch {
    return null;
  }
}

/** 技術回復で触れるのは保存済み段階列の末尾、または同じ起動の終了済み記録だけ。 */
export function matchesWorkDockerRecoverySequence(
  repository: DockerRecoveryRepository,
  attempt: WorkLaunchIdentity,
  operationId: string,
  recoveryId: string,
  mode: "recover" | "settle" | "read_closed",
): boolean {
  const stages = readBoundDockerStages(repository, attempt, operationId, mode);
  if (stages === undefined) return true;
  if (!stages || stages.at(-1) !== recoveryId) return false;
  const observed = readInterruptedWorkDockerReference(
    repository.repositoryRoot,
    repository.repositoryBinding,
    attempt.taskId,
    operationId,
    { ...attempt, dockerStages: stages },
  );
  return (
    repository.revalidate() &&
    ((observed.status === "recorded" && observed.recoveryId === recoveryId) ||
      (mode === "settle" && observed.status === "released"))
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
    const names = fs.readdirSync(directory);
    const hostFile = findHostRecordFile(
      directory,
      `host-operation.${operationId}`,
      names,
    );
    const taskId =
      hostFile && readHostRecordName(path.basename(hostFile)).taskId;
    for (const name of names) {
      if (!name.toLowerCase().startsWith("docker-task.")) continue;
      const candidate = readDockerRecordName(name);
      const intent = readDockerIntentIdentity(
        path.join(directory, name),
        binding,
        candidate,
      );
      if (intent.operationId !== operationId) continue;
      // 削除時のTask別走査とは異なり、Hostの不存在証明では
      // 別Task名に置かれた同じHostの記録も未知として扱う。
      if (taskId && taskId !== candidate.taskId) return false;
      // 回復対象自身の元版と途中版は専用の書込み・読取り側で照合する。
      if (intent.recoveryId === excludeTarget) continue;
      if (candidate.pending) {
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
        if (!hash && permitPeer?.(name, candidate.operationNonce, intent.home))
          continue;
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

/**
 * 元の起動に結び付いた段階を順に確認し、前段がすべて解放済みなら最後の回復参照を返す。
 * @trace ARCH-000008
 * @failure 欠落・重複・異なる起動・予定外の途中版を除外して進めない。
 */
export function readInterruptedWorkDockerReference(
  repositoryRoot: string,
  binding: string,
  taskId: string,
  operationId: string,
  expected?: Pick<
    HostAttempt,
    "attemptId" | "launchGeneration" | "workspaceId"
  > &
    Readonly<{ dockerStages?: readonly string[] }>,
  captureLastHome?: (home: string) => void,
  captureReferenceCheck?: (
    check: (atPublication?: () => boolean) => boolean,
  ) => void,
) {
  const unavailable = { status: "unconfirmed" } as const;
  try {
    const directory = path.join(
      executionStorageRoot(repositoryRoot),
      "recovery",
    );
    const area = observeWorkStorageArea(repositoryRoot, [directory]);
    if (area.binding !== binding || !area.check()) return unavailable;
    const files = fs.readdirSync(directory);
    const hostFile = findHostRecordFile(
      directory,
      `host-operation.${operationId}`,
      files,
    );
    if (!hostFile) return unavailable;
    const readHost = (id: string) =>
      id === operationId
        ? absent(`${hostFile}.pending`)
          ? loadHostRecord(hostFile, binding, `host-operation.${operationId}`)
          : readHostTerminalPublication(
              hostFile,
              binding,
              `host-operation.${operationId}`,
            ).current
        : null;
    const host = readHost(operationId);
    if (
      !host?.attempt ||
      host.attempt.taskId !== taskId ||
      (expected && !sameWorkLaunch(host.attempt, { ...expected, taskId }))
    )
      return unavailable;
    const attempt = host.attempt;
    const entries: {
      stage: bigint | null;
      identity: WorkDockerStageIdentity;
      entry: ObservedEntry;
      pending: boolean;
      reference?: Readonly<{ file: string; nonce: string; identity: string }>;
    }[] = [];
    const seenPending = new Set<string>();
    for (const name of files) {
      if (!name.toLowerCase().startsWith("docker-task.")) continue;
      const candidate = readDockerRecordName(name);
      const file = path.join(directory, name);
      const intent = readDockerIntentIdentity(file, binding, candidate);
      if (intent.operationId !== operationId) continue;
      if (candidate.taskId !== taskId) return unavailable;
      if (candidate.pending) {
        seenPending.add(intent.recoveryId);
        continue;
      }
      const physicalIdentity = captureReferenceCheck
        ? workFileIdentity(file)
        : undefined;
      const entry = loadEntry(
        file,
        binding,
        intent.home,
        candidate.operationNonce,
        readHost,
        {
          recoveryId: intent.recoveryId,
          operationId,
          pending: "recovery_predecessor",
        },
      );
      if (!entry?.attempt || !sameWorkLaunch(entry.attempt, attempt))
        return unavailable;
      const identity = JSON.parse(
        entry.inspected.operation.identityJson,
      ) as WorkDockerStageIdentity;
      const scope = workDockerCompletionScope(entry.inspected, attempt);
      if (!scope) return unavailable;
      const stage = scope === "stage" ? workDockerStageIndex(identity) : null;
      if (scope === "stage" && stage === null) return unavailable;
      entries.push({
        entry,
        identity,
        stage,
        pending: !absent(`${file}.pending`),
        ...(physicalIdentity && {
          reference: {
            file,
            nonce: candidate.operationNonce,
            identity: physicalIdentity,
          },
        }),
      });
    }
    entries.sort((left, right) =>
      (left.stage ?? -1n) < (right.stage ?? -1n)
        ? -1
        : left.stage === right.stage
          ? 0
          : 1,
    );
    const last = entries.at(-1);
    const recoveryId = last?.entry.inspected.operation.recoveryId;
    if (
      expected?.dockerStages &&
      (expected.dockerStages.length !== entries.length ||
        entries.some(
          ({ entry }, index) =>
            entry.inspected.operation.recoveryId !==
            expected.dockerStages?.[index],
        ))
    )
      return unavailable;
    if (
      seenPending.size &&
      (seenPending.size !== 1 || !recoveryId || !seenPending.has(recoveryId))
    )
      return unavailable;
    if (
      last &&
      (last.pending !== (seenPending.size !== 0) ||
        entries.some(({ stage, identity, entry, pending }, index) => {
          if (stage === null) return entries.length !== 1;
          if (stage !== 2n * BigInt(host.reviewFirstRound ?? 0) + BigInt(index))
            return true;
          const next = entries[index + 1];
          return (
            !!next &&
            (pending ||
              releasedWorkDockerStageIndex(
                entry,
                attempt,
                next.identity,
                true,
              ) !== stage ||
              identity.recoveryCorrelationId !== attempt.attemptId)
          );
        }))
    )
      return unavailable;
    if (!area.check()) return unavailable;
    const versions = () =>
      new Map(
        entries.map(({ entry }) => [
          entry.inspected.operation.recoveryId,
          recordVersion(entry.revision, entry.bytes).payloadSha256,
        ]),
      );
    if (captureReferenceCheck) {
      if (entries.some(({ pending, reference }) => pending || !reference))
        return unavailable;
      const matched = versions();
      if (matched.size !== entries.length) return unavailable;
      captureReferenceCheck((atPublication) => {
        const observeNames = () =>
          fs
            .readdirSync(directory)
            .filter((name) => name.toLowerCase().startsWith("docker-task."))
            .sort();
        if (!area.check()) return false;
        const names = observeNames();
        const checks = names.map((name) => {
          const file = path.join(directory, name);
          const observed = readWorkRecordWithIdentity(file);
          return captureWorkFileCheck(file, observed.identity, observed.bytes);
        });
        if (
          !matchesWorkDockerIntents(
            repositoryRoot,
            operationId,
            binding,
            entries.length ? matched : undefined,
          )
        )
          return false;
        const selected = entries.map(
          ({ entry, reference }) =>
            reference &&
            findDockerRecordFile(directory, reference.nonce, names) ===
              reference.file &&
            !names.includes(`${path.basename(reference.file)}.pending`) &&
            captureWorkFileCheck(
              reference.file,
              reference.identity,
              entry.bytes,
            ),
        );
        // 新しい段階の途中版も対象になるため、既知のファイルだけでなく名前の集合を囲む。
        const current = () => {
          const observed = observeNames();
          return (
            area.check() &&
            names.length === observed.length &&
            names.every((name, index) => name === observed[index]) &&
            checks.every((check) => !!check && check()) &&
            selected.every((check) => !!check && check())
          );
        };
        return current() && (!atPublication || (atPublication() && current()));
      });
    }
    if (
      last &&
      !last.pending &&
      !last.entry.recoveryWrite &&
      closedRecoveryPeer(last.entry, attempt)
    ) {
      const matched = versions();
      if (
        matched.size !== entries.length ||
        !matchesWorkDockerIntents(repositoryRoot, operationId, binding, matched)
      )
        return unavailable;
      return {
        status: "released",
        evidence: createHash("sha256")
          .update(encodeStateValue([...matched]))
          .digest("hex"),
      } as const;
    }
    if (last && recoveryId) {
      captureLastHome?.(
        last.entry.inspected.recovery.stableLogicalHomeBindingHash,
      );
      return { status: "recorded", recoveryId } as const;
    }
    return { status: "missing" } as const;
  } catch {
    return unavailable;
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
  try {
    const root = executionStorageRoot(repositoryRoot);
    const records = path.join(root, "recovery");
    const area = observeWorkStorageArea(repositoryRoot, [root, records]);
    if (area.binding !== binding || !area.check()) return "unconfirmed";
    const names = fs.readdirSync(records);
    const hosts = names
      .filter((name) => name.toLowerCase().startsWith("host-operation."))
      .map(readHostRecordName);
    const docker = names
      .filter((name) => name.toLowerCase().startsWith("docker-task."))
      .map((name) => ({ name, ...readDockerRecordName(name) }));
    const relatedHosts = new Set<string>();
    for (const host of hosts) {
      if (host.taskId !== taskId) continue;
      if (host.pending) return "unconfirmed";
      const file = findHostRecordFile(records, host.recoveryId, names);
      if (!file) return "unconfirmed";
      const saved = loadHostRecord(file, binding, host.recoveryId);
      const attempt = saved?.attempt;
      if (
        !saved ||
        !attempt ||
        !attempts.some(
          ({ id, workspaceId }) =>
            id === attempt.attemptId && workspaceId === attempt.workspaceId,
        )
      )
        return "unconfirmed";
      if (
        saved.record.phase !== "terminal" ||
        saved.record.cleanup !== "confirmed" ||
        !operationTemporaryAbsent(repositoryRoot, host.operationId)
      )
        return "open";
      relatedHosts.add(host.operationId);
    }
    for (const candidate of docker) {
      if (candidate.taskId !== taskId) continue;
      if (candidate.pending) return "unconfirmed";
      const file = path.join(records, candidate.name);
      const { operationId, recoveryId } = readDockerIntentIdentity(
        file,
        binding,
        candidate,
      );
      if (!relatedHosts.has(operationId)) return "unconfirmed";
      const reference = parseDockerTaskRecoveryId(recoveryId);
      if (!reference) return "unconfirmed";
      const location = locateDockerRecord(repositoryRoot, binding, reference);
      if (
        location.file !== file ||
        location.area.binding !== binding ||
        !location.area.check()
      )
        return "unconfirmed";
      const entry = loadEntry(
        location.file,
        binding,
        location.home,
        reference.operationNonce,
        location.readHost,
        { recoveryId, operationId },
      );
      if (!entry) return "unconfirmed";
      // 技術終了だけでは元の試行と実行枠の回復は済んでいない。
      if (entry.recoveryWrite?.kind === "complete") return "open";
      const { checkTerminal } = terminalWorkEvidence(
        location,
        reference,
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
  expectedBinding: string,
  reference: DockerReference,
  start?: Readonly<{
    operationId: string;
    operation: ExecutionOperationRecord;
  }>,
) {
  const root = executionStorageRoot(repositoryRoot);
  const records = path.join(root, "recovery");
  const lockDirectory = path.join(root, "lock");
  const area = observeWorkStorageArea(repositoryRoot, [
    root,
    records,
    lockDirectory,
  ]);
  if (area.binding !== expectedBinding)
    throw Error("docker_record_binding_changed");
  const readHost: HostReader = (id) => {
    if (!/^OP-[0-9]{6,39}$/u.test(id)) throw Error("docker_host_invalid");
    const hostId = `host-operation.${id}`;
    const hostFile = findHostRecordFile(records, hostId);
    return hostFile ? loadHostRecord(hostFile, area.binding, hostId) : null;
  };
  const existing = findDockerRecordFile(records, reference.operationNonce);
  let home: string;
  let file: string;
  if (start) {
    const inspected = prepareDockerOperationRecord(
      start.operation.identityJson,
      area.binding,
      start.operationId,
    );
    const host = readHost(start.operationId);
    if (!host?.attempt) throw Error("docker_start_host_unavailable");
    const attempt = host.attempt;
    if (
      !inspected ||
      inspected.recoveryId !== reference.token ||
      inspected.identitySha256 !== start.operation.identitySha256
    )
      throw Error("docker_start_identity_unconfirmed");
    home = JSON.parse(inspected.identityJson)
      .stableLogicalHomeBindingHash as string;
    file = path.join(
      records,
      dockerRecordName(attempt.taskId, reference.operationNonce, home),
    );
    if (existing && file !== existing) {
      if (!absent(`${existing}.pending`))
        throw Error("docker_record_unconfirmed");
      throw Error("docker_operation_already_exists");
    }
  } else {
    if (!existing) {
      if (
        !area.check() ||
        findDockerRecordFile(records, reference.operationNonce) ||
        !area.check()
      )
        throw Error("docker_record_unconfirmed");
      throw Error("docker_record_missing");
    }
    file = existing;
    const candidate = readDockerRecordName(path.basename(file));
    const observed = absent(file) ? `${file}.pending` : file;
    const identity = readDockerIntentIdentity(
      observed,
      area.binding,
      candidate,
    );
    if (identity.recoveryId !== reference.token)
      throw Error("docker_record_name_invalid");
    home = identity.home;
  }
  const nameIsCurrent = () => {
    try {
      const current = findDockerRecordFile(records, reference.operationNonce);
      return current === file || (current === undefined && start !== undefined);
    } catch {
      return false;
    }
  };
  return {
    repositoryRoot,
    records,
    lockDirectory,
    home,
    file,
    area,
    readHost,
    nameIsCurrent,
  };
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

function dockerRecoveryConflict(directory: string, binding: string) {
  if (readDockerRestartAdmission(directory, binding).status !== "open")
    return "restart_active" as const;
  const repair = readDockerRepairSlot(directory, binding);
  // Taskの操作UUIDと修復のSHA-256 nonceは別の形式。活動中の修復だけが競合する。
  return repair?.completedAt === null ? ("repair_active" as const) : null;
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
        dockerRecordName(
          anchor.attempt.taskId,
          operationNonce,
          stableLogicalHomeBindingHash,
        )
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
      const candidate = readDockerRecordName(name);
      const file = path.join(records, name);
      const intent = readDockerIntentIdentity(file, area.binding, candidate);
      if (!hosts.has(intent.operationId)) continue;
      if (candidate.pending) return null;
      const entry = loadEntry(
        file,
        area.binding,
        intent.home,
        candidate.operationNonce,
        readHost,
      );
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
          providerStart: "unknown",
          externalSend: "unknown",
          sharedWrite: "unknown",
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

type DockerPublicationBasis = Readonly<{
  before: Buffer | null;
  candidate?: Buffer;
}>;

/** 元の確定版または検査済みの候補だけを照合し、読取りから書込みを再開しない。 */
function matchesDockerPublication(
  file: string,
  basis: DockerPublicationBasis,
  current: () => boolean,
) {
  try {
    if (!current()) return false;
    const pending = `${file}.pending`;
    const { before, candidate } = basis;
    if (absent(pending)) {
      const saved = readWorkRecordWithIdentity(file);
      return (
        (before?.equals(saved.bytes) === true ||
          candidate?.equals(saved.bytes) === true) &&
        sameWorkFile(file, saved.identity, saved.bytes) &&
        absent(pending) &&
        current()
      );
    }
    if (!candidate) return false;
    const staged = readWorkRecordWithIdentity(pending);
    if (!candidate.equals(staged.bytes)) return false;
    const prior = before === null ? null : readWorkRecordWithIdentity(file);
    if (prior && !before?.equals(prior.bytes)) return false;
    const baseIsCurrent = () =>
      prior ? sameWorkFile(file, prior.identity, prior.bytes) : absent(file);
    return (
      baseIsCurrent() &&
      sameWorkFile(pending, staged.identity, candidate) &&
      baseIsCurrent() &&
      current()
    );
  } catch {
    return false;
  }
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
    location = locateDockerRecord(
      repository.repositoryRoot,
      repository.repositoryBinding,
      recovery,
      action.kind === "start"
        ? { operationId: repository.operationId, operation: action.operation }
        : undefined,
    );
  } catch (error) {
    if (repository.revalidate() && error instanceof Error) {
      if (error.message === "docker_record_binding_changed")
        return { status: "blocked", reason: "not_authorized" };
      if (error.message === "docker_start_host_unavailable")
        return { status: "blocked", reason: "host_unavailable" };
      if (error.message === "docker_record_missing" && action.kind === "read")
        return { status: "missing" };
      if (error.message === "docker_operation_already_exists")
        return { status: "blocked", reason: "already_exists" };
    }
    return { status: "blocked", reason: "storage_unavailable" };
  }
  const { area, records, lockDirectory, home, file } = location;
  if (area.binding !== repository.repositoryBinding || !repository.revalidate())
    return { status: "blocked", reason: "not_authorized" };

  const held: Lock[] = [];
  const uncertain: LockReference[] = [];
  const publication = trackWorkPublication();
  let recoveryBasis: DockerPublicationBasis | undefined;
  let lockUnknown = false;
  let readBytes: Buffer | undefined;
  let workCompletion:
    | {
        attempt: HostAttempt;
        stage: bigint | null;
        review: WorkAttemptReview | null;
        reviewFindingsHash: string | null;
        reviewDetailsHash: string | null;
        executorFailed: boolean;
        executorFailureHash: string | null;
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
    location.nameIsCurrent() &&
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
    terminal?: DockerTerminalPublication,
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
        recoveryBasis = { before: prior?.bytes ?? null, candidate: bytes };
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
    if (repair?.completedAt === null)
      return { status: "blocked", reason: "repair_active" };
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
      const candidate = readDockerRecordName(name);
      const { operationNonce: nonce, pending } = candidate;
      if (nonce === recovery.operationNonce) {
        if (pending) throw Error("docker_record_pending");
        return { status: "blocked", reason: "already_exists" };
      }
      if (
        candidate.taskId !== attempt?.taskId &&
        !home.startsWith(candidate.homePrefix)
      )
        continue;
      const entryFile = path.join(records, name);
      const settledFile = pending
        ? entryFile.slice(0, -".pending".length)
        : entryFile;
      const intent = readDockerIntentIdentity(
        pending && absent(settledFile) ? entryFile : settledFile,
        area.binding,
        candidate,
      );
      const sameHost = intent.operationId === repository.operationId;
      const entryHome = intent.home;
      if (pending && (sameHost || entryHome === home))
        throw Error("docker_record_pending");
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
        if (!attempt) return { status: "blocked", reason: "home_not_ready" };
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
      const phase = owner.phase;
      if (
        !prior ||
        !original ||
        !hostEntry ||
        original.record.operation.recoveryId !== owner.recoveryId ||
        !attempt ||
        (phase.kind !== "released" && phase.kind !== "terminal_bound") ||
        !phase.release.attempt ||
        !sameWorkLaunch(phase.release.attempt, attempt) ||
        !version ||
        version.revision !== phase.releaseVersion.revision ||
        version.payloadSha256 !== phase.releaseVersion.payloadSha256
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
      recoveryBasis = { before: entry.bytes };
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
    recoveryBasis = { before: entry.bytes };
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
    const conflict = dockerRecoveryConflict(records, area.binding);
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
    const verifySequence = () =>
      matchesWorkDockerRecoverySequence(
        repository,
        basis.attempt,
        basis.operationId,
        recoveryId,
        "recover",
      );
    if (!verifySequence())
      return { status: "blocked", reason: "settlement_unconfirmed" };
    if (
      action.basis &&
      encodeStateValue(action.basis) !== encodeStateValue(basis)
    )
      return { status: "blocked", reason: "revision_conflict" };
    if (action.basis) recoveryBasis = { before: entry.bytes };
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
      verifySequence() &&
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
        (name, nonce, peerHome) => {
          const peer = loadEntry(
            path.join(records, name),
            area.binding,
            peerHome,
            nonce,
            readHost,
          );
          return typeof request === "string"
            ? releasedPredecessor(peer, entry, basis.attempt)
            : closedRecoveryPeer(peer, basis.attempt);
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
    if (resumed)
      recoveryBasis = { before: entry.bytes, candidate: resumed.bytes };
    const saved = resumed
      ? publication.finish(file, entry.bytes, candidate, check)
      : publication.write(file, entry.bytes, candidate, check, (bytes) => {
          recoveryBasis = { before: entry.bytes, candidate: bytes };
        });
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
    let terminalBinding:
      | Extract<DockerSettlementPhase, { kind: "terminal_bound" }>
      | undefined;
    let terminalReview: Readonly<Omit<WorkAttemptReview, "roundCount">> | null =
      null;
    let terminalReviewFindingsHash: string | null = null;
    let terminalReviewDetailsHash: string | null = null;
    let terminalExecutorFailed = false;
    let terminalExecutorFailureHash: string | null = null;
    const { owner } = step;
    const phase = owner.phase;
    if (step.kind === "home-release") {
      const release = phase.kind === "prepared" ? undefined : phase.release;
      const saved =
        phase.kind === "released" || phase.kind === "terminal_bound"
          ? phase.releaseVersion
          : undefined;
      if (
        JSON.parse(operation.identityJson).consumer !== owner.consumer ||
        host.phase !== "active" ||
        host.cleanup !== "not_requested" ||
        operation.phase === "terminal" ||
        (release &&
          (release.receipt !== step.receipt ||
            (release.attempt
              ? !entry.attempt ||
                !sameWorkLaunch(release.attempt, entry.attempt)
              : !!entry.attempt)))
      )
        return refused;
      const proofVersion = release?.expected ?? version;
      if (
        release &&
        (proofVersion.revision !== version.revision ||
          proofVersion.payloadSha256 !== version.payloadSha256) &&
        (saved?.revision !== version.revision ||
          saved.payloadSha256 !== version.payloadSha256)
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
      if (phase.kind === "prepared")
        owner.phase = {
          kind: "release_bound",
          release: {
            receipt: step.receipt,
            expected: version,
            attempt: entry.attempt,
          },
        };
      candidate = {
        ...operation,
        phase: "settling",
        lease: "released",
        execution: { ...operation.execution, ownerEffect: "disabled" },
      };
    } else {
      const terminal =
        phase.kind === "terminal_bound" ? phase.terminal : undefined;
      const terminalVersion = terminal?.version;
      if (
        (phase.kind !== "released" && phase.kind !== "terminal_bound") ||
        host.phase !== "terminal" ||
        host.cleanup !== "confirmed" ||
        operation.phase === "executing" ||
        operation.lease !== "released" ||
        operation.execution.ownerEffect !== "disabled" ||
        (operation.phase === "terminal"
          ? terminalVersion?.revision !== version.revision ||
            terminalVersion.payloadSha256 !== version.payloadSha256
          : phase.releaseVersion.revision !== version.revision ||
            phase.releaseVersion.payloadSha256 !== version.payloadSha256) ||
        (terminal &&
          (terminal.cleanup !== step.cleanup ||
            terminal.completion !== step.completion))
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
        const {
          reviewFindings,
          reviewDetails,
          executorFailure: reportedFailure,
          ...verified
        } = result;
        const failure = verified.executorFailed
          ? captureWorkExecutorFailure(reportedFailure)
          : null;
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
          executorFailureHash: failure
            ? workExecutorFailureDigest(failure)
            : null,
        };
      };
      const observation = completed();
      if (!observation) return refused;
      const stamp = encodeStateValue(observation);
      if (terminal && terminal.evidence !== stamp) return refused;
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
      terminalBinding =
        phase.kind === "terminal_bound"
          ? phase
          : {
              kind: "terminal_bound",
              release: phase.release,
              releaseVersion: phase.releaseVersion,
              terminal: {
                cleanup: step.cleanup,
                completion: step.completion,
                evidence: stamp,
              },
            };
      terminalReview = result.review;
      terminalReviewFindingsHash = result.reviewFindingsHash;
      terminalReviewDetailsHash = result.reviewDetailsHash;
      terminalExecutorFailed = result.executorFailed;
      terminalExecutorFailureHash = result.executorFailureHash;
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
          executorFailed:
            stage !== null && stage % 2n === 0n && terminalExecutorFailed,
          executorFailureHash:
            stage !== null && stage % 2n === 0n
              ? terminalExecutorFailureHash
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
    if (terminalBinding) owner.phase = terminalBinding;
    const next = startEntry(checked.operation);
    const result: HomeResult =
      encodeStateValue(next) === encodeStateValue(entry.record)
        ? { status: "saved", record: entry.record, version }
        : persist(next, entry, terminalBinding?.terminal);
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
      };
  }
  // 認可を失った間は読まず、再照会では利用側の現在認可でだけ同じ保存先を読む。
  const identifyRecovery = (authorize: () => boolean) =>
    recoveryBasis &&
    matchesDockerPublication(
      file,
      recoveryBasis,
      () => authorize() && area.check() && location.nameIsCurrent(),
    )
      ? recoveryId
      : undefined;
  const retain = (
    reason: DockerRecordFailureReason,
    fields?: Pick<DockerOperationUnconfirmed, "recoveryId" | "locks">,
  ) =>
    toDockerFailure(
      unconfirmed(
        reason,
        { locks: uncertain, publication: publication.state },
        { identifyRecovery },
      ),
      { operationId: repository.operationId, binding: area.binding, purpose },
      fields,
    );
  const withhold = () => retain("authorization_changed");
  if (!repository.revalidate()) {
    if (publication.state === "not_issued" && !lockUnknown)
      return { status: "blocked", reason: "not_authorized" };
    return withhold();
  }
  if (
    !lockUnknown &&
    action.kind === "home-release" &&
    result.status === "saved"
  ) {
    const phase = action.owner.phase;
    if (phase.kind !== "prepared")
      action.owner.phase =
        phase.kind === "terminal_bound"
          ? { ...phase, releaseVersion: result.version }
          : {
              kind: "released",
              release: phase.release,
              releaseVersion: result.version,
            };
  }
  const observed = lockUnknown
    ? ({
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        locks: uncertain,
      } as const)
    : result;
  if (action.kind === "complete" && observed.status === "saved") {
    const outcome = observed.record.operation.outcome;
    if (workCompletion && outcome?.cleanupConfirmed)
      return SavedDockerTerminal.response(observed, {
        binding: area.binding,
        ...workCompletion,
        outcome: outcome.status === "blocked" ? "failed" : outcome.status,
        operationId: repository.operationId,
        docker: { recoveryId, payloadSha256: observed.version.payloadSha256 },
      });
  }
  if (observed.status === "unconfirmed") {
    const identified = identifyRecovery(repository.revalidate);
    if (!repository.revalidate()) return withhold();
    return retain(observed.reason, {
      ...(observed.locks && { locks: observed.locks }),
      ...(identified && { recoveryId: identified }),
    });
  }
  if (action.kind === "read" && observed.status === "observed") {
    try {
      if (
        !area.check() ||
        !location.nameIsCurrent() ||
        !repository.revalidate()
      )
        return { status: "blocked", reason: "storage_unavailable" };
      if (readBytes) {
        const bytes = readBytes;
        // 物理回収直前の版照合。認可を新しく発行せず、製品のcallbackを呼び戻さない。
        action.captureCurrent?.(() => {
          try {
            return (
              area.check() &&
              location.nameIsCurrent() &&
              absent(`${file}.pending`) &&
              readWorkRecord(file).bytes.equals(bytes) &&
              absent(`${file}.pending`) &&
              area.check() &&
              location.nameIsCurrent()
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
  if (observed.status === "unconfirmed")
    return projectDockerRecoveryFailure(repository, observed);
  if (observed.status === "observed")
    return bindDockerRecoveryObservation(
      observed,
      observed,
      repository.repositoryBinding,
      recoveryId,
    );
  return observed;
}

function bindDockerRecoveryObservation<R extends object>(
  projection: R,
  observed: Extract<DockerRecoveryObservation, { status: "observed" }>,
  binding: string,
  recoveryId: string,
) {
  return observed.attempt
    ? ObservedDockerRecovery.response(projection, {
        binding,
        recoveryId,
        operationId: observed.host.operationId,
        host: { ...observed.host.version },
        docker: { ...observed.version },
        attempt: { ...observed.attempt },
      })
    : projection;
}

/** 元記録の明示回復に必要な次の一手を読む。発行や清掃の権限にはしない。 @trace ARCH-000008 */
export function planWorkDockerRecovery(
  access: unknown,
  recoveryId: string,
  mode: "recover" | "settle" = "recover",
) {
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
  if (observed.status === "unconfirmed")
    return projectDockerRecoveryFailure(repository, observed);
  if (observed.status !== "observed" || !observed.plan) return null;
  const plan = observed.plan;
  // 持ち主付きの試行は別入口で終了証跡を照合する。従来の明示回復では、
  // 既に閉じた技術版の再照合だけを、Task終端の途中版があっても許す。
  const sequenceMode =
    mode === "recover" &&
    !plan.pending &&
    (plan.step === "issued_finished" || plan.step === "finished")
      ? "read_closed"
      : mode;
  const verifySequence = () =>
    !!observed.attempt &&
    matchesWorkDockerRecoverySequence(
      repository,
      observed.attempt,
      observed.host.operationId,
      recoveryId,
      sequenceMode,
    );
  if (!verifySequence()) return null;
  const result = Object.freeze({
    status: "ready" as const,
    ...plan,
    ...("checkCurrent" in plan && {
      checkCurrent: () => verifySequence() && plan.checkCurrent(),
    }),
    operationId: observed.host.operationId,
    home: JSON.parse(observed.record.operation.identityJson)
      .stableLogicalHomeBindingHash as string,
    version: observed.version,
    hostVersion: observed.host.version,
  });
  if (!result.pending && result.step !== "host_terminal_pending")
    return bindDockerRecoveryObservation(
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
    const location = locateDockerRecord(
      repository.repositoryRoot,
      repository.repositoryBinding,
      recovery,
    );
    const { area, records, file, home, readHost } = location;
    if (
      area.binding !== repository.repositoryBinding ||
      dockerRecoveryConflict(records, area.binding)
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
      observeRecoveryPeers(location, entry, attempt, true) !== null &&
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
  const basis = ObservedDockerRecovery.read(observed);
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
  const basis = ObservedDockerRecovery.read(observed);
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
/** 保存の比較に使えるのは、元の範囲と同じ再起動操作から得た観測だけ。 */
class ObservedDockerRestartScope {
  readonly #binding: string;
  readonly #token: string;

  /** 観測を元の保存先と再起動の参照に結び付ける。 */
  private constructor(binding: string, token: string) {
    this.#binding = binding;
    this.#token = token;
  }

  /** 凍結された公開本文を返し、照合情報は公開項目へ加えない。 */
  static response(
    view: RestartScope,
    binding: string,
    token: string,
  ): RestartScope {
    const result = Object.assign(
      new ObservedDockerRestartScope(binding, token),
      view,
    );
    Object.setPrototypeOf(result, Object.prototype);
    return Object.freeze(result);
  }

  /** 元の観測・保存先・参照が揃うときだけtrue。現在の認可は判定しない。 */
  static matches(value: unknown, binding: string, token: string) {
    return (
      value !== null &&
      typeof value === "object" &&
      #binding in value &&
      value.#binding === binding &&
      value.#token === token
    );
  }
}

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
  const publication = trackWorkPublication();
  let lockUnconfirmed = false;
  let actionFailed = false;
  let result:
    | Result
    | typeof restartStorageUnavailable
    | typeof restartLockContended = restartStorageUnavailable;
  let location: ReturnType<typeof locateDockerRecord> | undefined;
  try {
    location = locateDockerRecord(
      repository.repositoryRoot,
      repository.repositoryBinding,
      recovery,
    );
    const { area, lockDirectory, nameIsCurrent } = location;
    if (!repository.revalidate()) return denied;
    const check = () =>
      assertOwner() === true &&
      repository.revalidate() &&
      held.every((lock) => lock.assertLive()) &&
      area.check() &&
      nameIsCurrent();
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
      lockUnconfirmed = !isWorkLockContention(received);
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
      lockUnconfirmed = true;
    }
  }
  if (!location) return restartStorageUnavailable;
  let owned = false;
  let authorized = false;
  let current = false;
  try {
    owned = assertOwner() === true;
  } catch {
    // Ownerを確認できなくても、書込み・解放の事実は区別する。
  }
  try {
    authorized = repository.revalidate();
    current =
      owned && authorized && location.area.check() && location.nameIsCurrent();
  } catch {
    // 観測できない場合は、元の書込み・解放を成功に変えない。
  }
  const reason = !authorized
    ? "authorization_changed"
    : lockUnconfirmed
      ? "lock_unconfirmed"
      : publication.state === "unconfirmed" ||
          (publication.state === "confirmed" && (!current || actionFailed))
        ? "publication_unconfirmed"
        : null;
  // publication_unconfirmed は、認可とロック解放を確認できた場合だけ返す。
  if (reason && (publication.state !== "not_issued" || lockUnconfirmed))
    return Object.freeze({ status: "unconfirmed", reason } as const);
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
    const nameParts = readDockerRecordName(name);
    const nonce = nameParts.operationNonce;
    if (nameParts.pending || nonces.has(nonce))
      return restartStorageUnavailable;
    nonces.add(nonce);
    const entry = loadEntry(
      pathName,
      area.binding,
      undefined,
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
    .update("crdd-execution-model/docker-restart-scope\0")
    .update(
      JSON.stringify({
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
  return bindRestartScope(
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

function bindRestartScope(scope: RestartScope, binding: string, token: string) {
  const result = {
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
  };
  return ObservedDockerRestartScope.response(result, binding, token);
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
          !ObservedDockerRestartScope.matches(
            change.expected,
            area.binding,
            token,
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
          admission.identitySha256 !== target.identitySha256 ||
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
          identitySha256: target.identitySha256,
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
            ? bindRestartScope(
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
  if (
    !entry ||
    entry.inspected.host.operationId !== host ||
    entry.inspected.operation.identitySha256 !== mark.identitySha256
  )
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
  onlyPredecessors = false,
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
        !(onlyPredecessors
          ? releasedPredecessor(peer, entry, attempt)
          : closedRecoveryPeer(peer, attempt))
      )
        return false;
      versions[name] = recordVersion(peer.revision, peer.bytes).payloadSha256;
      return true;
    },
    recoveryId,
  );
  return matches ? encodeStateValue(versions) : null;
}

function releasedPredecessor(
  peer: ObservedEntry | null,
  entry: ObservedEntry,
  attempt: HostAttempt,
) {
  if (!peer || workDockerCompletionScope(entry.inspected, attempt) !== "stage")
    return false;
  const identity = JSON.parse(entry.inspected.operation.identityJson);
  const stage = workDockerStageIndex(identity);
  const previous = releasedWorkDockerStageIndex(peer, attempt, identity, true);
  return stage !== null && previous !== null && previous < stage;
}

/** 子資源の終結後に止まった場合だけ、元Hostの終端途中版を回復計画へ結ぶ。 */
function planDockerHostTerminal(
  location: ReturnType<typeof locateDockerRecord>,
  repository: DockerRecoveryRepository,
  entry: ObservedEntry,
  candidate: ReturnType<typeof readHostTerminalPublication>,
): Extract<DockerRecoveryPlan, { step: "host_terminal_pending" }> | null {
  const { area, records, file } = location;
  const { host } = entry.inspected;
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
      unissued,
    );
  const peerIdentity = peers();
  if (peerIdentity === null) return null;
  const checkCurrent = () => {
    try {
      return (
        repository.revalidate() &&
        area.check() &&
        location.nameIsCurrent() &&
        !dockerRecoveryConflict(records, area.binding) &&
        candidate.checkCurrent() &&
        absent(pending) &&
        readWorkRecord(file).bytes.equals(entry.bytes) &&
        peers() === peerIdentity &&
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
        completion: unissued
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

type DockerRecoveryReadFailure = Unconfirmed<
  "lock_unconfirmed" | "authorization_changed",
  Readonly<{
    binding: string;
    identifyRecovery: RecoveryEvidence["identifyRecovery"];
  }>
>;
type AvailableDockerRecoveryObservation = Exclude<
  DockerRecoveryObservation,
  DockerOperationUnconfirmed
>;
type DockerRecoveryRead =
  | AvailableDockerRecoveryObservation
  | DockerRecoveryReadFailure;

function projectDockerRecoveryFailure(
  repository: DockerRecoveryRepository,
  observed: DockerRecoveryReadFailure,
): DockerOperationUnconfirmed {
  const { binding, identifyRecovery } = observed.value;
  const { locks } = observed.retained;
  const canDisclose = () =>
    observed.reason === "lock_unconfirmed" && repository.revalidate();
  const recoveryId = identifyRecovery(canDisclose);
  const authorized = canDisclose();
  return toDockerFailure(
    authorized
      ? observed
      : unconfirmed("authorization_changed", observed.retained, observed.value),
    { purpose: "recovery", binding },
    authorized ? { ...(recoveryId && { recoveryId }), locks } : {},
  );
}

function readDockerRecoveryRecord(
  repository: DockerRecoveryRepository,
  recoveryId: string,
  recovery: DockerReference,
  mode: "observe" | "plan" | "dispatch" = "observe",
): DockerRecoveryRead {
  const inspectRecovery = mode === "plan";
  let location: ReturnType<typeof locateDockerRecord>;
  try {
    location = locateDockerRecord(
      repository.repositoryRoot,
      repository.repositoryBinding,
      recovery,
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "docker_record_missing" &&
      repository.revalidate()
    )
      return { status: "missing" };
    return { status: "blocked", reason: "storage_unavailable" };
  }
  const { area, records, lockDirectory, home, file, readHost } = location;
  if (area.binding !== repository.repositoryBinding || !repository.revalidate())
    return { status: "blocked", reason: "not_authorized" };
  const name = scopeName("docker-home", home);
  let result: AvailableDockerRecoveryObservation = {
    status: "blocked",
    reason: "storage_unavailable",
  };
  let lockUnknown = false;
  const locks: LockReference[] = [];
  let observedBytes: Buffer | undefined;
  try {
    const scope = withWorkScope(
      { lockDirectory, binding: area.binding },
      name,
      (assertLive): AvailableDockerRecoveryObservation => {
        const current = () =>
          repository.revalidate() &&
          area.check() &&
          assertLive() &&
          location.nameIsCurrent();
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
              const hostFile = findHostRecordFile(records, ref);
              if (hostFile && !absent(`${hostFile}.pending`)) {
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
        observedBytes = entry.bytes;
        const { operationId, cleanup } = entry.inspected.host;
        const pendingFile = `${file}.pending`;
        let plan: DockerRecoveryPlan | undefined;
        if (hostPublication.candidate) {
          const terminal = planDockerHostTerminal(
            location,
            repository,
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
            !dockerRecoveryConflict(records, area.binding)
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
                    location.nameIsCurrent() &&
                    !dockerRecoveryConflict(records, area.binding) &&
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
    if (scope.status === "unconfirmed") locks.push(...scope.retained.locks);
    lockUnknown = scope.status === "blocked" || scope.status === "unconfirmed";
    if (
      scope.status === "busy" ||
      scope.status === "blocked" ||
      scope.value === null
    ) {
      result = { status: "blocked", reason: "lock_contended" };
    } else if (scope.value.status === "returned") result = scope.value.value;
  } catch {
    // 途中記録・不正な記録・ファイルを観測できない場合は不在と区別する。
    result = { status: "blocked", reason: "storage_unavailable" };
  }
  const authorized = repository.revalidate();
  if (lockUnknown) {
    const before = observedBytes;
    return unconfirmed(
      authorized ? "lock_unconfirmed" : "authorization_changed",
      { locks, publication: "not_issued" },
      {
        binding: area.binding,
        identifyRecovery: (current: () => boolean) =>
          before &&
          matchesDockerPublication(
            file,
            { before },
            () => current() && area.check() && location.nameIsCurrent(),
          )
            ? recoveryId
            : undefined,
      },
    );
  }
  if (!authorized) return { status: "blocked", reason: "not_authorized" };
  try {
    return area.check() && location.nameIsCurrent() && repository.revalidate()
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
  if (!area.check() || !location.nameIsCurrent() || !hostVersion) return false;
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
    area.check() &&
    location.nameIsCurrent()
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
export function readWorkDockerTerminal(
  access: unknown,
  recoveryId: string,
  purpose: "settlement" | "retirement_after_interruption" = "settlement",
) {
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
    const location = locateDockerRecord(
      repository.repositoryRoot,
      repository.repositoryBinding,
      recovery,
    );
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
    if (
      !saved?.attempt ||
      !area.check() ||
      !location.nameIsCurrent() ||
      !repository.revalidate()
    )
      return unavailable;
    const scope = workDockerCompletionScope(saved.inspected, saved.attempt);
    const recovered = purpose === "retirement_after_interruption";
    if (
      !scope ||
      (!recovered &&
        (saved.recoveryWrite?.kind === "complete" ||
          saved.inspected.operation.outcome?.reason === WORK_DOCKER_NOT_ISSUED))
    )
      return unavailable; // 未発行の技術回収は元の試行全体の終了証拠ではない。
    const { checkTerminal, hostVersion } =
      recovered &&
      saved.inspected.host.phase === "terminal" &&
      saved.inspected.host.cleanup === "confirmed" &&
      closedRecoveryPeer(saved, saved.attempt)
        ? {
            hostVersion: saved.hostVersion,
            checkTerminal: () =>
              isSameWorkDockerVersion(location, recovery, recoveryId, saved),
          }
        : terminalWorkEvidence(location, recovery, recoveryId, saved);
    const outcome = recovered
      ? "interrupted"
      : saved.record.operation.outcome?.status;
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
            home: saved.inspected.recovery.stableLogicalHomeBindingHash,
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

/** Docker回復の確定版を照合する。元プロセスや試行の結果は判定しない。 @trace ARCH-000008 */
export function readWorkDockerCleanupEvidence(
  access: unknown,
  recoveryId: string,
  dockerStages?: readonly string[],
) {
  const unavailable = { status: "unavailable" } as const;
  const repository = observeWorkRecoveryRepository(access);
  const plan =
    repository && planWorkDockerRecovery(access, recoveryId, "settle");
  if (plan?.status === "unconfirmed") return plan;
  if (
    plan?.status !== "ready" ||
    (plan.step !== "issued_finished" && plan.step !== "finished")
  )
    return unavailable;
  const basis = ObservedDockerRecovery.read(plan);
  if (!basis || repository?.repositoryBinding !== basis.binding)
    return unavailable;
  const directory = path.join(
    executionStorageRoot(repository.repositoryRoot),
    "recovery",
  );
  const checkTerminal = () => {
    try {
      if (
        !matchesWorkDockerRecoverySequence(
          repository,
          basis.attempt,
          basis.operationId,
          recoveryId,
          "settle",
        )
      )
        return false;
      if (dockerStages) {
        const sequence = readInterruptedWorkDockerReference(
          repository.repositoryRoot,
          basis.binding,
          basis.attempt.taskId,
          basis.operationId,
          { ...basis.attempt, dockerStages },
        );
        if (
          sequence.status !== "recorded" ||
          sequence.recoveryId !== recoveryId
        )
          return false;
      }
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
  releasedDockerStages?: string;
}>;

/** Host単独の回収時に確認した版だけを再照合する。資源や試行は変更しない。 @trace ARCH-000008 */
export function readWorkHostCleanupEvidence(
  access: unknown,
  recoveryId: string,
  expected: WorkHostRecoveryProof | undefined,
  dockerStages?: readonly string[],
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
  const file = findHostRecordFile(directory, recoveryId);
  if (!file) return unavailable;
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
      const bound = readBoundDockerStages(
        repository,
        attempt,
        operationId,
        "settle",
      );
      if (
        bound === null ||
        (bound !== undefined &&
          (expected.releasedDockerStages === undefined
            ? bound.length !== 0
            : !bound.length ||
              (!!dockerStages &&
                (bound.length !== dockerStages.length ||
                  bound.some((id, index) => id !== dockerStages[index])))))
      )
        return false;
      if (
        !repository.revalidate() ||
        !area.check() ||
        !hasOnlyWorkHostForLaunch(directory, binding, operationId, attempt) ||
        !(expected.releasedDockerStages === undefined
          ? !dockerStages?.length &&
            matchesWorkDockerIntents(
              repository.repositoryRoot,
              operationId,
              binding,
              undefined,
            )
          : (() => {
              const expectedStages = dockerStages ?? bound;
              if (!expectedStages?.length) return false;
              const stages = readInterruptedWorkDockerReference(
                repository.repositoryRoot,
                binding,
                attempt.taskId,
                operationId,
                { ...attempt, dockerStages: expectedStages },
              );
              return (
                stages.status === "released" &&
                stages.evidence === expected.releasedDockerStages
              );
            })())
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
  const unknown = workRecoveryReadUnavailable();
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
  if (observed.status === "unconfirmed")
    return withWorkReadRetention(
      unknown,
      repository.repositoryBinding,
      recoveryId,
      observed.retained.locks,
    );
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
  return workRecoveryReadUnavailable(observed.status === "blocked");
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
    continuation && DockerSettlementContext.read(continuation.settlement);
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

/** 元の実行Ownerが生きている間だけ、清掃後にも使える終結参照を作る。 @trace ARCH-000008 */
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
  return new DockerSettlementContext({
    access,
    recoveryId,
    consumer,
    repository,
    verifyCleanup,
    verifyRelease,
    verifyCompletion,
    phase: { kind: "prepared" },
  });
}

/** 元の回収版へ真正なHome解放を記録し、Host清掃へ進むための状態を保存する。 @trace ARCH-000008 */
export function saveVerifiedDockerHomeRelease(
  context: unknown,
  inputVersion: RecordVersion,
  receipt: unknown,
): HomeResult {
  const owner = DockerSettlementContext.read(context);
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

/** Host清掃後は、清掃前に作った終結参照だけで結果を保存する。 @trace ARCH-000008 */
export function completeDockerOperationRecord(
  context: unknown,
  inputVersion: RecordVersion,
  cleanup: unknown,
  completion: unknown,
): HomeResult {
  const owner = DockerSettlementContext.read(context);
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

/** 通常の実行権限を復活させず、元の終結参照で同じ記録の確定版だけを読む。 @trace ARCH-000008 */
export function observeDockerSettlement(context: unknown): HomeResult {
  const owner = DockerSettlementContext.read(context);
  const recovery = owner && parseDockerTaskRecoveryId(owner.recoveryId);
  if (!owner || !recovery)
    return { status: "blocked", reason: "invalid_input" };
  return accessDockerHome(owner.repository, recovery, owner.recoveryId, {
    kind: "read",
    settlement: true,
  });
}
