/**
 * 資源記録のイベント適用と遷移検査を純粋な値操作として所有する。
 * @responsibility Intent・Receipt・観測の相関を検証し、保存や実資源操作を行わない。
 * @trace ARCH-000008
 */

import { createHash } from "node:crypto";
import {
  encodeStateValue,
  hasExecutionStateRecordKeys,
  isSha256Hex,
} from "../record/values.ts";
import type {
  ExecutionOperationRecord,
  HostOperationRecord,
  OperationResources,
  RepairOperationRecord,
} from "./types.ts";
import {
  areTaskResourcesSettled,
  authenticationClosureEvidence,
  decodeDockerRestartCheckpoint,
  decodeEnvironmentRepairCheckpoint,
  decodeEnvironmentRepairDisposalCheckpoint,
  decodeHostOperation,
  isDockerRestartCheckpointSettled,
  prepareEnvironmentRepairSessionCheckpoint,
  REPAIR_ACTIONS,
  REPAIR_DIRECTORIES,
  validateOperationIdentity,
  validateResourceBook,
  validateResourceBookTransition,
} from "./validation.ts";

/**
 * 初期Snapshotと最初のIntent、又は同じ資源の後続観測を適用する。
 * @responsibility 通知の保存断面だけを扱い、ID欠測や成功から未発行を推測しない。
 * @trace ARCH-000008
 * @input previous: 元資源記録。value: 発行前・Receipt・発見・正式未発行のイベント。
 * @returns 検査済み次値、又はnull。nullは更新拒否であり不存在ではない。
 * @effect N/A: 値変換だけ。
 */
export function applyResourceEvent(
  previous: OperationResources | null,
  value: unknown,
): OperationResources | null {
  try {
    const event = JSON.parse(encodeStateValue(value));
    if (
      !validateResourceBook(previous) ||
      typeof event.key !== "string" ||
      !["submission", "receipt", "identified", "not_issued"].includes(
        event.event,
      ) ||
      !hasExecutionStateRecordKeys(
        event,
        event.event === "not_issued"
          ? ["event", "key"]
          : ["event", "key", "snapshot", "cleanup"],
      )
    )
      return null;
    if (!previous && event.event !== "submission") return null;
    const snapshot =
      event.event === "not_issued" ? previous?.snapshot : event.snapshot;
    const cleanup =
      event.event === "not_issued" ? previous?.cleanup : event.cleanup;
    if (!snapshot || !Array.isArray(snapshot.resources)) return null;
    const checkpoints =
      previous?.checkpoints ??
      snapshot.resources.map((item: { key: string }) => ({
        key: item.key,
        submission: "none",
        receiptSource: null,
        observation: "unobserved",
        absenceEvidenceSha256: null,
      }));
    const prior = checkpoints.find(
      (item: { key: string }) => item.key === event.key,
    );
    const resource = snapshot.resources.find(
      (item: { key: string }) => item.key === event.key,
    );
    if (!prior || !resource) return null;
    let checkpoint: OperationResources["checkpoints"][number];
    if (event.event === "submission") {
      if (prior.submission !== "none" || resource.identity.dockerId !== null)
        return null;
      checkpoint = { ...prior, submission: "intent_saved" };
    } else if (event.event === "not_issued") {
      if (
        prior.submission !== "intent_saved" ||
        resource.identity.dockerId !== null ||
        resource.request !== "not_issued"
      )
        return null;
      checkpoint = { ...prior, submission: "not_issued" };
    } else {
      if (
        prior.submission !== "intent_saved" ||
        !isSha256Hex(resource.identity.dockerId)
      )
        return null;
      checkpoint = {
        ...prior,
        receiptSource:
          event.event === "receipt"
            ? "docker_create_result"
            : "docker_observation",
        observation:
          event.event === "identified" ? "present" : prior.observation,
        absenceEvidenceSha256: null,
      };
    }
    const book = {
      snapshot,
      cleanup,
      checkpoints: checkpoints.map((item: { key: string }) =>
        item.key === event.key ? checkpoint : item,
      ),
    };
    return validateResourceBookTransition(previous, book) ? book : null;
  } catch {
    return null;
  }
}

/**
 * 元Snapshotとkey別の終了観測を同じ記録へ結合する。
 * @responsibility 観測の相関だけを保存値にし、物理的不存在の観測を実行しない。
 * @trace ARCH-000008
 * @input previous: 元記録。snapshotValue・observationsValue: 同じ技術Ownerの元結果。evidence: 元版と回復参照。
 * @returns 次の資源記録、又は相関不成立のnull。
 * @effect N/A: 値と相関Hashの構築だけ。
 * @invariant IDの差替えを拒否するが現在構成の更新は許可する。
 */
export function applyResourceCleanup(
  previous: OperationResources,
  snapshotValue: unknown,
  observationsValue: unknown,
  evidence: Readonly<{ recoveryId: string; previousPayloadSha256: string }>,
): OperationResources | null {
  try {
    const snapshot = JSON.parse(
      encodeStateValue(snapshotValue),
    ) as OperationResources["snapshot"];
    const observations = JSON.parse(encodeStateValue(observationsValue));
    if (
      !validateResourceBook(previous) ||
      !snapshot ||
      !Array.isArray(snapshot.resources) ||
      !Array.isArray(observations) ||
      observations.length !== previous.checkpoints.length ||
      new Set(observations.map((item: { key: unknown }) => item.key)).size !==
        previous.checkpoints.length
    )
      return null;
    const checkpoints = previous.checkpoints.map((checkpoint) => {
      const observed = observations.find(
        (item: { key: unknown }) => item.key === checkpoint.key,
      );
      const resource = snapshot.resources.find(
        (item) => item.key === checkpoint.key,
      );
      if (
        !hasExecutionStateRecordKeys(observed, ["key", "observation"]) ||
        !resource ||
        !["not_requested", "absent", "unknown"].includes(observed.observation)
      )
        throw Error("resource_observation_invalid");
      const original = previous.snapshot.resources.find(
        (item) => item.key === checkpoint.key,
      );
      if (
        !original ||
        original.identity.dockerId !== resource.identity.dockerId
      )
        throw Error("resource_receipt_required");
      if (observed.observation === "not_requested") {
        if (
          resource.identity.dockerId !== null ||
          resource.request !== "not_issued" ||
          checkpoint.submission === "intent_saved"
        )
          throw Error("resource_observation_invalid");
        return checkpoint;
      }
      if (checkpoint.submission !== "intent_saved")
        throw Error("resource_observation_invalid");
      return {
        ...checkpoint,
        receiptSource: checkpoint.receiptSource,
        observation: observed.observation,
        absenceEvidenceSha256:
          observed.observation === "absent"
            ? checkpoint.observation === "absent" &&
              checkpoint.absenceEvidenceSha256 !== null
              ? checkpoint.absenceEvidenceSha256
              : createHash("sha256")
                  .update(
                    encodeStateValue({
                      ...evidence,
                      observation: observed,
                    }),
                  )
                  .digest("hex")
            : null,
      };
    });
    const book = { ...previous, snapshot, checkpoints };
    return validateResourceBookTransition(previous, book) ? book : null;
  } catch {
    return null;
  }
}

/** 元の保存版と、対象操作の回収観測を同じ資源記録へ結び付ける。 @trace ARCH-000008 */
export function prepareDockerCleanupResources(
  operation: ExecutionOperationRecord,
  input: unknown,
  previousPayloadSha256: string,
): Readonly<{ resources: OperationResources | null }> | null {
  try {
    const payload = JSON.parse(encodeStateValue(input));
    if (!hasExecutionStateRecordKeys(payload, ["snapshot", "observations"]))
      return null;
    const { snapshot, observations } = payload;
    if (!Array.isArray(observations)) return null;
    if (!operation.resources) {
      if (
        snapshot !== null ||
        operation.execution.providerStart !== "not_started" ||
        operation.execution.externalSend !== "not_issued" ||
        operation.execution.sharedWrite !== "not_issued" ||
        observations.length === 0 ||
        new Set(observations.map((item: { key: string }) => item.key)).size !==
          observations.length ||
        observations.some(
          (item: { observation: string }) =>
            !hasExecutionStateRecordKeys(item, ["key", "observation"]) ||
            item.observation !== "not_requested",
        )
      )
        return null;
      return { resources: null };
    }
    if (
      !snapshot ||
      observations.length !== operation.resources.checkpoints.length
    )
      return null;
    const resources = applyResourceCleanup(
      operation.resources,
      snapshot,
      observations,
      {
        recoveryId: operation.recoveryId,
        previousPayloadSha256,
      },
    );
    return resources ? { resources } : null;
  } catch {
    return null;
  }
}

const authenticationAbsenceObservations = Object.freeze([
  Object.freeze({ round: 1, name: "absent", name_label: "absent" }),
  Object.freeze({ round: 2, name: "absent", name_label: "absent" }),
]);

/**
 * 同じ認証資源の二組四観測だけを専用の不存在記録へ変換する。
 * @trace ARCH-000008
 * @boundary 物理観測や発行権限は作らない。元版との照合は回復Writerが行う。
 */
export function prepareDockerAuthenticationClosure(
  operation: ExecutionOperationRecord,
  observations: unknown,
): ExecutionOperationRecord | null {
  if (
    !operation.resources ||
    encodeStateValue(observations) !==
      encodeStateValue(authenticationAbsenceObservations)
  )
    return null;
  const hash = authenticationClosureEvidence(operation);
  if (!hash) return null;
  if (areTaskResourcesSettled(operation)) return operation;
  const resources: OperationResources = {
    ...operation.resources,
    checkpoints: operation.resources.checkpoints.map((checkpoint) =>
      checkpoint.key !== "create_subscription_auth_probe"
        ? checkpoint
        : { ...checkpoint, observation: "absent", absenceEvidenceSha256: hash },
    ),
  };
  return validateResourceBookTransition(operation.resources, resources)
    ? { ...operation, resources }
    : null;
}

function isAuthenticationUnknownAbsence(
  resource: OperationResources["checkpoints"][number],
): boolean {
  return (
    resource.submission === "intent_saved" &&
    resource.receiptSource === null &&
    resource.observation === "absent"
  );
}

/** 受領なしの不存在観測を通常の資源更新から分離する。 @trace ARCH-000008 */
export function dockerAuthenticationAbsenceChanged(
  before: OperationResources | null,
  after: OperationResources | null,
) {
  return (after?.checkpoints ?? []).some((resource) => {
    if (!isAuthenticationUnknownAbsence(resource)) return false;
    const prior = before?.checkpoints.find((item) => item.key === resource.key);
    return !prior || encodeStateValue(prior) !== encodeStateValue(resource);
  });
}

/**
 * 一用途だけの回収進捗で既知事実の巻戻しを拒否する。
 * @responsibility 意図前の発行・観測飛越しと確定後の追加要求を防ぐ。
 * @trace ARCH-000008
 * @input beforeValue、afterValue: 前後値、purpose: 更新する固定用途。
 * @returns 正規な同値または単調な一用途遷移だけtrue。
 * @precondition 実Driverは各要求前にfreshな実体・Scope・非使用・Ownerを確認する。
 * @postcondition 他用途と過去の要求不明を保全する。
 * @effect N/A: 純粋な値比較だけ。
 * @failure 不正用途・飛越し・巻戻し・確定後変更はfalse。
 * @invariant 過去の観測不明だけで将来のfresh確認に基づく要求を永久拒否しない。
 * @boundary 値遷移だけ。保存前要求0と真正観測は後続Driver／Writerの責務。
 * @security trueは削除許可ではない。同値候補のWriterはno-op／Effect 0とする。
 * @concurrency N/A: 元版CAS・排他・実観測は外側で確認する。
 */
export function validateEnvironmentRepairDisposalTransition(
  beforeValue: unknown,
  afterValue: unknown,
  purpose: unknown,
): boolean {
  const before = decodeEnvironmentRepairDisposalCheckpoint(beforeValue);
  const after = decodeEnvironmentRepairDisposalCheckpoint(afterValue);
  if (
    !before ||
    !after ||
    !REPAIR_DIRECTORIES.includes(purpose as (typeof REPAIR_DIRECTORIES)[number])
  )
    return false;
  for (const key of REPAIR_DIRECTORIES) {
    const a = before.directories[key];
    const b = after.directories[key];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    if (key !== purpose || b.intent !== "saved") return false;
    if (a.intent === "not_saved") {
      if (b.request !== "not_issued" || b.absence !== "unobserved")
        return false;
      continue;
    }
    if (
      a.absence === "confirmed_absent" ||
      (a.request !== "not_issued" && a.request !== b.request) ||
      (a.absence === "unknown" && b.absence === "unobserved")
    )
      return false;
  }
  return true;
}

/**
 * fresh準備の一変更だけを通常checkpointと別に検査する。
 * @responsibility 同じ補助子内の巻戻しと新しい補助子の準備を混同しない。
 * @trace ARCH-000008
 * @input beforeValue: 前呼出しの回収済み状態、afterValue: 新準備候補。
 * @returns 下位が再導出した完全候補と一致する場合だけtrue。
 * @precondition 上位がfresh準備の用途と現在Ownerを照合する。
 * @postcondition 通常遷移の許可集合を拡大しない。
 * @effect N/A: 純粋な値検査だけ。
 * @failure 余剰・欠測・別技術値・不正前状態はfalse。
 * @invariant cleanup以外の変更を一つも許さない。
 * @boundary 新Session準備の値契約。
 * @security trueは実補助子の取得や現在許可を証明しない。
 * @concurrency N/A: 共有状態なし。
 */
export function validateEnvironmentRepairSessionCheckpoint(
  beforeValue: unknown,
  afterValue: unknown,
): boolean {
  const expected = prepareEnvironmentRepairSessionCheckpoint(beforeValue);
  const after = decodeEnvironmentRepairCheckpoint(afterValue);
  return (
    expected !== null &&
    after !== null &&
    JSON.stringify(expected) === JSON.stringify(after)
  );
}

/**
 * 同じ技術操作のcheckpoint間で既知事実と処置順序を保持する。
 * @responsibility unknown・発行済み・確定済みの巻戻しと実体置換を拒否する。
 * @trace ARCH-000008
 * @input beforeValue、afterValue: 前後の技術checkpoint。
 * @returns 両値が妥当で有限遷移を守る場合だけtrue。
 * @precondition 保存Ownerが元版・exact操作を別に照合する。
 * @postcondition 技術値の検査から別操作・人間判断へ拡張しない。
 * @effect N/A: 値の比較のみ。
 * @failure 不正値・飛越・巻戻し・実体差はfalse。
 * @invariant 回収成功の後着で最初の回収失敗を消さない。
 * @boundary Machineの局所遷移と保存Ownerの元版検査。
 * @security trueは実処置や現在許可を保証しない。
 * @concurrency N/A: 共有状態なし。
 */
export function validateEnvironmentRepairCheckpointTransition(
  beforeValue: unknown,
  afterValue: unknown,
): boolean {
  const before = decodeEnvironmentRepairCheckpoint(beforeValue);
  const after = decodeEnvironmentRepairCheckpoint(afterValue);
  if (!before || !after) return false;
  for (const key of REPAIR_ACTIONS) {
    const a = before.actions[key];
    const b = after.actions[key];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    const transition = `${a.intent}:${a.request}:${a.result}>${b.intent}:${b.request}:${b.result}`;
    if (
      ![
        "not_saved:not_issued:unobserved>not_saved:not_issued:not_required",
        "not_saved:not_issued:unobserved>saved:not_issued:unobserved",
        "saved:not_issued:unobserved>saved:not_issued:not_required",
        "saved:not_issued:unobserved>saved:issued:unobserved",
        "saved:not_issued:unobserved>saved:unknown:unknown",
        "saved:issued:unobserved>saved:issued:confirmed",
        "saved:issued:unobserved>saved:issued:unknown",
      ].includes(transition)
    )
      return false;
  }
  for (const key of REPAIR_DIRECTORIES) {
    const a = before.directories[key];
    const b = after.directories[key];
    if (
      a.expected !== null &&
      JSON.stringify(a.expected) !== JSON.stringify(b.expected)
    )
      return false;
    if (
      a.retained.state === "present" &&
      JSON.stringify(a.retained) !== JSON.stringify(b.retained)
    )
      return false;
  }
  if (
    before.cleanupFailure !== null &&
    after.cleanupFailure !== before.cleanupFailure
  )
    return false;
  const cleanupTransitions = {
    not_requested: ["not_requested", "pending", "confirmed", "unknown"],
    pending: ["pending", "confirmed", "unknown"],
    unknown: ["unknown", "confirmed"],
    confirmed: ["confirmed"],
  };
  if (!cleanupTransitions[before.cleanup].includes(after.cleanup)) return false;
  if (before.stale === "retained" && after.stale !== "retained") return false;
  return true;
}

/**
 * 一操作のHost IntentからReceipt・回収候補への単調な更新を検査する。
 * @responsibility IDと用途の差替え、Receipt喪失、終端の再開を拒否する。
 * @trace ARCH-000008
 * @boundary 値の遷移だけで物理削除・再実行を許可しない。
 */
export function validHostOperationTransition(
  before: unknown,
  after: unknown,
): boolean {
  const next = decodeHostOperation(after);
  if (!next) return false;
  if (before === null)
    return (
      next.phase === "preparing" &&
      next.rootIdentity === null &&
      Object.keys(next.childIdentities).length === 0 &&
      next.resources === null &&
      next.cleanup === "not_requested"
    );
  const prior = decodeHostOperation(before);
  if (!prior) return false;
  const priorResource = prior.resources?.snapshot.resources[0];
  const nextResource = next.resources?.snapshot.resources[0];
  if (
    priorResource &&
    priorResource.request !== "not_issued" &&
    nextResource?.request === "not_issued"
  )
    return false;
  return (
    prior.operationId === next.operationId &&
    prior.purpose === next.purpose &&
    prior.createdAt === next.createdAt &&
    validateResourceBookTransition(prior.resources, next.resources) &&
    !(
      prior.phase === "terminal" &&
      encodeStateValue(prior) !== encodeStateValue(next)
    ) &&
    !(prior.phase === "active" && next.phase === "preparing") &&
    (prior.rootIdentity === null ||
      encodeStateValue(prior.rootIdentity) ===
        encodeStateValue(next.rootIdentity)) &&
    Object.entries(prior.childIdentities).every(
      ([name, identity]) =>
        Object.hasOwn(next.childIdentities, name) &&
        encodeStateValue(identity) ===
          encodeStateValue(
            next.childIdentities[name as keyof typeof next.childIdentities],
          ),
    ) &&
    !(prior.cleanup !== "not_requested" && next.cleanup === "not_requested")
  );
}

/**
 * 現行Identityを実行開始前のDocker技術記録へ組み立てる。
 * @trace ARCH-000008
 * @boundary 値だけ。Repository・Host・Homeの現在性と書込みはWriterが照合する。
 */
export function prepareDockerOperationRecord(
  identityJson: unknown,
  repositoryBinding: string,
  expectedOperationId?: string,
): ExecutionOperationRecord | null {
  try {
    if (typeof identityJson !== "string" || !isSha256Hex(repositoryBinding))
      return null;
    const identity = JSON.parse(identityJson);
    if (
      identity === null ||
      typeof identity !== "object" ||
      `${JSON.stringify(identity)}\n` !== identityJson ||
      !isSha256Hex(identity.operationNonce) ||
      (expectedOperationId !== undefined &&
        identity.operationId !== expectedOperationId) ||
      !validateOperationIdentity(
        identity,
        identity.operationNonce,
        repositoryBinding,
      )
    )
      return null;
    const identitySha256 = createHash("sha256")
      .update(identityJson, "utf8")
      .digest("hex");
    return {
      kind: "docker_task",
      dockerRestart: null,
      identityJson,
      identitySha256,
      recoveryId: `docker-task.${identity.stableLogicalHomeBindingHash}.${identity.operationNonce}.${identitySha256}`,
      phase: "executing",
      resources: null,
      lease: "held",
      execution: {
        providerStart: "not_started",
        externalSend: "not_issued",
        sharedWrite: "not_issued",
        ownerEffect: "active",
        workspaceReusable: false,
      },
      primaryFailure: null,
      outcome: null,
    };
  } catch {
    return null;
  }
}

type DockerHomePeer = Readonly<{
  previous: ExecutionOperationRecord | undefined;
  current: ExecutionOperationRecord;
  previousHost: HostOperationRecord | null | undefined;
  currentHost: HostOperationRecord | null | undefined;
  unresolved: boolean;
  technicallyClosed?: boolean;
}>;

/**
 * Hostと同一Homeの元記録が新しいDocker開始を妨げるかを判定する。
 * @trace ARCH-000008
 * @precondition Writerが同一Home全件、対応するHost、未解決回復、修復の現在値を同じ保存境界で捕捉済み。
 * @boundary 保存形式を読まず、値だけではDocker要求やLeaseのAuthorityを発行しない。
 */
export function canRegisterDockerOperation(
  operation: ExecutionOperationRecord,
  host: HostOperationRecord | null | undefined,
  peers: readonly DockerHomePeer[],
  repairActive: boolean,
) {
  const identity = JSON.parse(operation.identityJson);
  if (
    repairActive ||
    !host ||
    host.operationId !== identity.operationId ||
    host.purpose === "isolation_probe" ||
    host.phase !== "active" ||
    host.cleanup !== "not_requested" ||
    operation.phase !== "executing" ||
    operation.resources !== null ||
    operation.lease !== "held" ||
    operation.execution.providerStart !== "not_started" ||
    operation.execution.externalSend !== "not_issued" ||
    operation.execution.sharedWrite !== "not_issued" ||
    operation.execution.ownerEffect !== "active" ||
    operation.primaryFailure !== null ||
    operation.outcome !== null ||
    operation.dockerRestart !== null
  )
    return false;

  return peers.every(
    ({
      previous,
      current,
      previousHost,
      currentHost,
      unresolved,
      technicallyClosed,
    }) => {
      if (!previous || previous.recoveryId !== current.recoveryId || unresolved)
        return false;
      const previousIdentity = JSON.parse(previous.identityJson);
      const currentIdentity = JSON.parse(current.identityJson);
      if (
        !previousHost ||
        previousHost.operationId !== previousIdentity.operationId ||
        !currentHost ||
        currentHost.operationId !== currentIdentity.operationId ||
        previousIdentity.stableLogicalHomeBindingHash !==
          identity.stableLogicalHomeBindingHash ||
        currentIdentity.stableLogicalHomeBindingHash !==
          identity.stableLogicalHomeBindingHash
      )
        return false;
      const sameHostContinuation =
        previousIdentity.operationId === identity.operationId &&
        previousIdentity.recoveryCorrelationId ===
          identity.recoveryCorrelationId &&
        encodeStateValue(previous) === encodeStateValue(current);
      return (
        [
          [previous, previousHost],
          [current, currentHost],
        ] as const
      ).every(([value, peerHost]) => {
        const hostCleanupComplete =
          value.phase !== "executing" &&
          (value.outcome?.cleanupConfirmed === true ||
            (technicallyClosed === true && peerHost?.phase === "terminal")) &&
          peerHost?.cleanup === "confirmed";
        // 過去のTaskの効果は推定し直さない。確認済みの技術回収でもHomeの再使用は可能。
        const previousCleanupConfirmed =
          hostCleanupComplete &&
          peerHost?.phase === "terminal" &&
          (technicallyClosed === true ||
            (value.phase === "terminal" &&
              (value.outcome?.status === "completed" ||
                value.outcome?.status === "cancelled"))) &&
          isDockerRestartCheckpointSettled(value.dockerRestart);
        // 同じHostの連続stageは、元のHostの物理清掃を二重に要求しない。
        const hostCleanupDeferred =
          sameHostContinuation &&
          value.phase === "settling" &&
          value.outcome === null &&
          value.primaryFailure === null &&
          value.dockerRestart === null &&
          value.execution.workspaceReusable === false &&
          peerHost?.cleanup === "not_requested";
        return (
          (hostCleanupComplete || hostCleanupDeferred) &&
          value.lease === "released" &&
          value.execution.ownerEffect === "disabled" &&
          (hostCleanupDeferred ||
            previousCleanupConfirmed ||
            (value.execution.providerStart !== "unknown" &&
              value.execution.externalSend !== "unknown" &&
              value.execution.sharedWrite !== "unknown")) &&
          areTaskResourcesSettled(value)
        );
      });
    },
  );
}

/**
 * 一操作の技術状態だけを元版から更新できるか判定する。
 * @trace ARCH-000008
 * @boundary 物理保存、cleanupの実観測、他操作との競合はWriterと元Ownerの契約。
 */
export function canUpdateDockerOperation(
  prior: ExecutionOperationRecord,
  operation: ExecutionOperationRecord,
) {
  const phases = ["executing", "settling", "terminal"];
  if (
    !validateDockerRestartCheckpointTransition(
      prior.dockerRestart,
      operation.dockerRestart,
    )
  )
    return false;
  if (
    operation.identityJson !== prior.identityJson ||
    operation.identitySha256 !== prior.identitySha256 ||
    operation.recoveryId !== prior.recoveryId ||
    phases.indexOf(operation.phase) < phases.indexOf(prior.phase)
  )
    return false;
  if (
    prior.dockerRestart === null &&
    operation.dockerRestart !== null &&
    encodeStateValue(operation.resources) !== encodeStateValue(prior.resources)
  )
    return false;
  if (
    prior.dockerRestart !== null &&
    operation.resources?.checkpoints.some(
      (checkpoint) =>
        checkpoint.submission === "intent_saved" &&
        prior.resources?.checkpoints.find(
          (before) => before.key === checkpoint.key,
        )?.submission !== "intent_saved",
    )
  )
    return false;
  if (!validateResourceBookTransition(prior.resources, operation.resources))
    return false;
  if (
    prior.primaryFailure !== null &&
    encodeStateValue(operation.primaryFailure) !==
      encodeStateValue(prior.primaryFailure)
  )
    return false;
  if (
    prior.outcome !== null &&
    (operation.outcome === null ||
      operation.outcome.status !== prior.outcome.status ||
      operation.outcome.reason !== prior.outcome.reason ||
      (prior.outcome.cleanupConfirmed && !operation.outcome.cleanupConfirmed))
  )
    return false;
  for (const [field, known] of [
    ["providerStart", "started"],
    ["externalSend", "issued"],
    ["sharedWrite", "possible"],
    ["ownerEffect", "disabled"],
  ] as const) {
    if (
      prior.execution[field] === known &&
      operation.execution[field] !== known
    )
      return false;
    if (
      prior.execution[field] === "unknown" &&
      operation.execution[field] !== "unknown" &&
      operation.execution[field] !== known
    )
      return false;
  }
  if (prior.lease === "released" && operation.lease !== "released")
    return false;
  return true;
}

/**
 * 一件の修復記録の遷移を検査する。
 * @trace ARCH-000008
 * @boundary 検査済みの記録値だけ。全体の一意性、認可、保存、処置は呼出し側が所有する。
 */
export function validRepairRecordTransition(
  prior: RepairOperationRecord | null,
  operation: RepairOperationRecord,
  repairSessionId: string | null,
): boolean {
  if (prior === null) {
    if (
      operation.phase !== "repairing" ||
      operation.checkpoint !== null ||
      operation.disposition !== "not_applicable" ||
      operation.disposal !== null ||
      operation.primaryFailure !== null ||
      operation.outcome !== null
    )
      return false;
  } else {
    if (
      operation.identityJson !== prior.identityJson ||
      operation.identitySha256 !== prior.identitySha256 ||
      operation.recoveryId !== prior.recoveryId
    )
      return false;
    // 回収進捗は専用の完全再導出だけ。通常保存で判断・技術値を更新しない。
    if (
      encodeStateValue(operation.retention ?? null) !==
        encodeStateValue(prior.retention ?? null) ||
      encodeStateValue(operation.disposal) !==
        encodeStateValue(prior.disposal) ||
      (prior.disposal !== null &&
        encodeStateValue(operation) !== encodeStateValue(prior))
    )
      return false;
    if (
      prior.disposition === "pending_human_decision" &&
      operation.disposition !== prior.disposition
    )
      return false;
    if (
      operation.phase !== prior.phase &&
      !(
        (prior.phase === "repairing" &&
          ["settling", "awaiting_disposition"].includes(operation.phase)) ||
        (prior.phase === "settling" && operation.phase === "terminal")
      )
    )
      return false;
    if (
      prior.checkpoint !== null
        ? !(operation.recoveryId === repairSessionId
            ? validateEnvironmentRepairSessionCheckpoint(
                prior.checkpoint,
                operation.checkpoint,
              )
            : validateEnvironmentRepairCheckpointTransition(
                prior.checkpoint,
                operation.checkpoint,
              ))
        : operation.checkpoint !== null &&
          (Object.values(operation.checkpoint.actions).some(
            (action) =>
              action.intent !== "not_saved" ||
              action.request !== "not_issued" ||
              action.result !== "unobserved",
          ) ||
            Object.values(operation.checkpoint.directories).some(
              (pair) =>
                pair.expected !== null ||
                pair.source.state !== "unobserved" ||
                pair.retained.state !== "unobserved",
            ))
    )
      return false;
    if (
      prior.primaryFailure !== null &&
      encodeStateValue(prior.primaryFailure) !==
        encodeStateValue(operation.primaryFailure)
    )
      return false;
    if (
      prior.outcome !== null &&
      (operation.outcome === null ||
        encodeStateValue(operation.primaryFailure) !==
          encodeStateValue(prior.primaryFailure) ||
        encodeStateValue(operation.checkpoint?.actions ?? null) !==
          encodeStateValue(prior.checkpoint?.actions ?? null) ||
        operation.outcome.status !== prior.outcome.status ||
        operation.outcome.reason !== prior.outcome.reason ||
        (prior.outcome.cleanupConfirmed && !operation.outcome.cleanupConfirmed))
    )
      return false;
    if (
      operation.disposition === "retained_by_human_decision" &&
      prior.disposition === "not_applicable"
    )
      return false;
    if (
      prior.disposition === "retained_by_human_decision" &&
      operation.disposition !== prior.disposition
    )
      return false;
  }
  return true;
}

/**
 * 一度だけの要求と単調な結果・回収更新を検査する。
 * @responsibility 要求置換、terminal書換え、未知値の未発行化を拒否する。
 * @trace ARCH-000008
 * @input beforeValue、afterValue: 元版と次版の単一checkpoint。
 * @returns 許可された構造的な遷移だけtrue。
 * @precondition 同じOwnerの受付観測とfresh権限は保存利用側が別に確認する。
 * @postcondition blocked後は結果不変で回収だけ進行できる。
 * @effect N/A: 値の比較だけ。
 * @failure 不正構造・別要求・逆行・二度目の要求はfalse。
 * @invariant trueは再発行許可、回収実証やWriter成功ではない。
 * @boundary 元保存値と次版候補。
 * @security 保存から生Ownerを復元しない。
 * @concurrency N/A: 元版照合と排他はWriterが所有する。
 */
export function validateDockerRestartCheckpointTransition(
  beforeValue: unknown,
  afterValue: unknown,
): boolean {
  if (beforeValue === null && afterValue === null) return true;
  const after = decodeDockerRestartCheckpoint(afterValue);
  if (!after) return false;
  if (beforeValue === null)
    return (
      after.request === "not_issued" &&
      after.cleanup === "not_required" &&
      after.result === null
    );
  const before = decodeDockerRestartCheckpoint(beforeValue);
  if (
    !before ||
    before.requestId !== after.requestId ||
    before.scopeSha256 !== after.scopeSha256 ||
    (before.result !== null &&
      (after.result?.status !== before.result.status ||
        after.result.reason !== before.result.reason ||
        after.result.request !== before.result.request ||
        after.result.effectOutcomeUnknown !==
          before.result.effectOutcomeUnknown ||
        after.request !== before.request))
  )
    return false;
  if (
    before.request !== after.request &&
    ![
      "not_issued:unknown",
      "unknown:issued",
      "unknown:confirmed",
      "issued:confirmed",
    ].includes(`${before.request}:${after.request}`)
  )
    return false;
  return (
    before.cleanup === after.cleanup ||
    ["not_required:pending", "pending:confirmed", "pending:unknown"].includes(
      `${before.cleanup}:${after.cleanup}`,
    )
  );
}
