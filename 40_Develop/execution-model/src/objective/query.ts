/**
 * Objectiveの定義・進捗に、同じ保存断面の操作案内を加える。
 * @responsibility 操作案内に使う観測と調停の読み取りを接続する。
 * @trace ARCH-000008
 * @boundary 読み取りのみ。実行・定義の変更は行わない。
 */
import type { CaptureWorkRecoveryReference } from "../attempt/observation.ts";
import { readObjectiveDefinitionActions } from "../definition/actions.ts";
import type { WorkDefinitionContent } from "../definition/types.ts";
import type {
  CaptureWorkAttemptProcess,
  OwnedWorkLaunch,
} from "../workspace/identity.ts";
import {
  readWorkObjectiveDetailSnapshot,
  readWorkObjectiveProgressSnapshot,
} from "./coordination.ts";

/** 認可された定義と同じ保存断面から操作案内を返す。 */
export function readAuthorizedWorkObjectiveDetail(
  access: unknown,
  objectiveId: string,
  inspectDefinition: (value: WorkDefinitionContent) => boolean,
  canOfferActions: () => boolean,
  hasExecutionOwner = false,
) {
  return readWorkObjectiveDetailSnapshot(
    access,
    objectiveId,
    inspectDefinition,
    canOfferActions,
    hasExecutionOwner,
    readObjectiveDefinitionActions,
  );
}

/** 進捗にも個別取得と同じ操作案内を適用する。 */
export function readAuthorizedWorkObjectiveProgress(
  access: unknown,
  objectiveId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
  ownerUnconfirmed?: (launch: OwnedWorkLaunch) => boolean,
  captureReference?: CaptureWorkRecoveryReference,
) {
  return readWorkObjectiveProgressSnapshot(
    access,
    objectiveId,
    canOfferActions,
    hasExecutionOwner,
    captureProcess,
    readObjectiveDefinitionActions,
    ownerUnconfirmed,
    captureReference,
  );
}
