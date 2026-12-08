/**
 * Docker修復一件の保存候補を作る。
 * @responsibility 修復の対象識別、処置条件、結果を固定の保存値へ照合する。
 * @trace ARCH-000008
 * @boundary 記録値の遷移だけを扱う。保存先・排他・認可・技術操作・履歴は所有しない。
 */
import { createHash } from "node:crypto";
import {
  encodeStateValue,
  hasExecutionStateRecordKeys,
  isSha256Hex,
} from "../store/value.ts";
import {
  validateEnvironmentRepairDisposalTransition,
  validRepairRecordTransition,
} from "./transition.ts";
import type { RepairOperationRecord } from "./types.ts";
import {
  createEnvironmentRepairDisposalCheckpoint,
  decodeEnvironmentRepairDisposalCheckpoint,
  isRepairCheckpointSettled,
  prepareEnvironmentRepairSessionCheckpoint,
  repairRetentionMatchesCheckpoint,
  validRepairOperation,
  validRepairRetentionReceipt,
} from "./validation.ts";

/** 一件の修復の固定Identityを作る。重複や資源との競合は保存側が判定する。 */
export function prepareRepairOperationRecord(
  identityJson: unknown,
  binding: unknown,
): RepairOperationRecord | null {
  try {
    if (typeof identityJson !== "string" || !isSha256Hex(binding)) return null;
    const identity = JSON.parse(identityJson);
    const hash = createHash("sha256")
      .update(identityJson, "utf8")
      .digest("hex");
    const record: RepairOperationRecord = {
      kind: "docker_repair",
      identityJson,
      identitySha256: hash,
      recoveryId: `docker-repair.${identity.operationNonce}.${hash}`,
      phase: "repairing",
      checkpoint: null,
      disposition: "not_applicable",
      disposal: null,
      primaryFailure: null,
      outcome: null,
    };
    return validRepairOperation(record, binding) ? record : null;
  } catch {
    return null;
  }
}

/** 検査済みの元記録へ、通常のチェックポイントと処置結果だけを結合する。 */
export function prepareRepairCheckpointRecord(
  prior: RepairOperationRecord,
  update: unknown,
  binding: string,
): RepairOperationRecord | null {
  try {
    const value = JSON.parse(encodeStateValue(update));
    if (
      !hasExecutionStateRecordKeys(value, [
        "phase",
        "checkpoint",
        "disposition",
        "primaryFailure",
        "outcome",
      ])
    )
      return null;
    const next: RepairOperationRecord = { ...prior, ...value };
    return validRepairOperation(next, binding) &&
      validRepairRecordTransition(prior, next, null)
      ? next
      : null;
  } catch {
    return null;
  }
}

/** 同じ修復の新しいセッションを開始するため、旧セッションの回収結果から次を作る。 */
export function prepareRepairSessionRecord(
  prior: RepairOperationRecord,
  binding: string,
): RepairOperationRecord | null {
  if (
    prior.phase !== "repairing" ||
    prior.primaryFailure !== null ||
    prior.outcome !== null
  )
    return null;
  const checkpoint = prepareEnvironmentRepairSessionCheckpoint(
    prior.checkpoint,
  );
  if (checkpoint === null) return null;
  const next = { ...prior, checkpoint };
  return validRepairOperation(next, binding) &&
    validRepairRecordTransition(prior, next, prior.recoveryId)
    ? next
    : null;
}

function canDecideRepairDisposition(prior: RepairOperationRecord) {
  const checkpoint = prior.checkpoint;
  return (
    prior.phase === "awaiting_disposition" &&
    prior.disposition === "pending_human_decision" &&
    prior.disposal === null &&
    prior.outcome?.status === "recovered" &&
    prior.primaryFailure === null &&
    checkpoint?.stale === "retained" &&
    checkpoint.engine === "ready" &&
    checkpoint.hostSafety === "safe" &&
    checkpoint.cleanup === "confirmed" &&
    checkpoint.cleanupFailure === null &&
    isRepairCheckpointSettled(checkpoint)
  );
}

/** 人が決めた保持の受領情報を、同じ回収確認済みの対象にだけ結び付ける。 */
export function prepareRepairRetentionRecord(
  prior: RepairOperationRecord,
  receipt: unknown,
  binding: string,
): RepairOperationRecord | null {
  try {
    const captured = JSON.parse(encodeStateValue(receipt));
    if (
      !canDecideRepairDisposition(prior) ||
      Object.hasOwn(prior, "retention") ||
      !validRepairRetentionReceipt(captured) ||
      !prior.checkpoint ||
      !repairRetentionMatchesCheckpoint(captured, prior.checkpoint)
    )
      return null;
    const next: RepairOperationRecord = {
      ...prior,
      phase: "settling",
      disposition: "retained_by_human_decision",
      retention: captured,
    };
    return validRepairOperation(next, binding) ? next : null;
  } catch {
    return null;
  }
}

/** 回収の判断だけを保存候補にする。この結果は技術処置を許可しない。 */
export function prepareRepairDisposalRecord(
  prior: RepairOperationRecord,
  decidedAt: unknown,
  binding: string,
): RepairOperationRecord | null {
  if (
    typeof decidedAt !== "string" ||
    !Number.isFinite(Date.parse(decidedAt)) ||
    new Date(decidedAt).toISOString() !== decidedAt ||
    !canDecideRepairDisposition(prior)
  )
    return null;
  const next: RepairOperationRecord = {
    ...prior,
    phase: "settling",
    disposition: "discard",
    disposal: {
      decidedAt,
      checkpoint: createEnvironmentRepairDisposalCheckpoint(),
    },
  };
  return validRepairOperation(next, binding) ? next : null;
}

/** 回収済みの他用途を保持し、同じ用途の同値通知なら元記録を返す。 */
export function prepareRepairDisposalProgressRecord(
  prior: RepairOperationRecord,
  purpose: unknown,
  checkpoint: unknown,
  binding: string,
): RepairOperationRecord | null {
  const captured = decodeEnvironmentRepairDisposalCheckpoint(checkpoint);
  if (
    !captured ||
    prior.phase !== "settling" ||
    prior.disposition !== "discard" ||
    !prior.disposal ||
    !validateEnvironmentRepairDisposalTransition(
      prior.disposal.checkpoint,
      captured,
      purpose,
    )
  )
    return null;
  if (
    encodeStateValue(prior.disposal.checkpoint) === encodeStateValue(captured)
  )
    return validRepairOperation(prior, binding) ? prior : null;
  const next: RepairOperationRecord = {
    ...prior,
    disposal: { ...prior.disposal, checkpoint: captured },
  };
  return validRepairOperation(next, binding) ? next : null;
}
