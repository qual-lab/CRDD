/**
 * 定義書込みの短期ロック、元の版の扱いと未確定結果を扱う。
 * @responsibility 定義の書込み中に必要な短期排他を取り、逆順に解放し、結果不明時は元参照を保全する。
 * @trace ARCH-000008
 * @boundary レコードの候補と個別条件は各定義の所有者が決める。
 */
import fs from "node:fs";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { cancelUnpublishedWorkMember } from "../objective/member-creation.ts";
import {
  captureWorkWriteRecovery,
  type MemberCreationDigests,
  observeDisclosableWorkRecovery,
  type ObservedWorkWriteRecovery,
} from "../recovery/work-write.ts";
import { bindWorkRecords, type WorkRecordAccess } from "../store/access.ts";
import { absent } from "../store/codec.ts";
import { usableRecordId } from "../store/layout.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  scopeName,
  type WorkRecordAuthority,
} from "../store/lock.ts";
import {
  isWorkRecordFileName,
  type WorkRecordLocations,
} from "../store/observation.ts";
import {
  blocked,
  busy,
  type PublicationState,
  redactUnauthorizedWrite,
  unconfirmed,
} from "../store/outcome.ts";
import type {
  ConfirmDefinitionRecovery,
  DefinitionPublication,
  DefinitionUnconfirmed,
  DefinitionWriteOutcome,
  DefinitionWriteSuccess,
  MarkDefinitionUnconfirmed,
} from "./types.ts";

export function physicalRecordStatus(file: string) {
  const name = path.basename(file).toLowerCase();
  const names = fs
    .readdirSync(path.dirname(file))
    .map((entry) => entry.toLowerCase());
  if (names.includes(`${name}.pending`)) return "pending";
  return names.includes(name) ? "present" : "missing";
}

export function existingRecordStatus(file: string) {
  if (!absent(`${file}.pending`)) return "pending";
  return absent(file) ? "missing" : "present";
}

export const definitionUnavailable = blocked("storage_unavailable");

/** 作成・更新・削除は同じ保存先への書込みと、処置後の結果開示を分ける。 */
export function withDefinitionWrite<
  Store extends WorkRecordLocations,
  Success extends DefinitionWriteSuccess,
>(
  authority: WorkRecordAuthority,
  openStore: () => Store,
  write: (
    store: Store,
    canWrite: () => boolean,
    recordUncertainty: ConfirmDefinitionRecovery,
  ) => DefinitionWriteOutcome<Success>,
) {
  try {
    const bound = bindWorkRecords(authority, openStore);
    if (!bound) return definitionUnavailable;
    // 回復記録を残せるかは、失効の有無ではなく元の物理保存先で判断する。
    const preserve = captureWorkWriteRecovery(authority);
    const result = write(
      bound.store,
      bound.access.effect,
      (uncertain, require = "confirmed") =>
        preserve?.(uncertain.retained, uncertain.value.source, require),
    );
    return toPublicDefinitionWrite(bound.access, result, preserve);
  } catch {
    return definitionUnavailable;
  }
}

export function withDefinitionWriteLocks<
  Success extends DefinitionWriteSuccess,
>(
  store: WorkRecordLocations,
  names: readonly string[],
  subject: Readonly<{
    id: string;
    kind: "task" | "objective";
    objectiveId: string | null;
    deletion?: true;
  }>,
  canWrite: () => boolean,
  write: (
    check: () => boolean,
    preserve: MarkDefinitionUnconfirmed,
    recordMemberCreation: (digests: MemberCreationDigests) => void,
  ) => DefinitionWriteOutcome<Success>,
  recordPublicationUncertainty: ConfirmDefinitionRecovery,
): DefinitionWriteOutcome<Success> {
  const held: Lock[] = [];
  const references: LockReference[] = [];
  let uncertain = false;
  let definitionWriteGeneration: string | undefined;
  let memberCreation: MemberCreationDigests | undefined;
  const state: { publication: PublicationState } = {
    publication: "not_issued",
  };
  let preReleaseRecovery: ObservedWorkWriteRecovery | undefined;
  let result: DefinitionWriteOutcome<Success> = definitionUnavailable;
  const uncertainty = (
    confirmedBeforeRelease?: ObservedWorkWriteRecovery,
  ): DefinitionUnconfirmed =>
    unconfirmed(
      "definition_write_unconfirmed",
      {
        locks: [...references],
        publication: state.publication,
      },
      {
        source: {
          kind: "definition",
          definitionKind: subject.kind,
          id: subject.id,
          objectiveId: subject.objectiveId,
          ...(definitionWriteGeneration && {
            writeGeneration: definitionWriteGeneration,
          }),
          ...(subject.deletion && { deletion: true as const }),
          ...(memberCreation && { memberCreation }),
        },
        ...(confirmedBeforeRelease && { confirmedBeforeRelease }),
      },
      confirmedBeforeRelease,
    );
  const check = () =>
    canWrite() && store.check() && held.every((lock) => lock.assertLive());
  try {
    for (const name of names) {
      if (!check()) break;
      const acquired = acquireWorkLock(store, name);
      if (acquired.status !== "acquired") {
        result = isWorkLockContention(acquired)
          ? busy("lock_contended")
          : definitionUnavailable;
        uncertain = !acquired.cleanupConfirmed || !acquired.descriptorClosed;
        if (uncertain && acquired.reference)
          references.push(acquired.reference);
        break;
      }
      held.push(acquired.lock);
    }
    const targetLock = held.at(-1);
    if (targetLock && held.length === names.length && check()) {
      const generation = targetLock.reference.generation;
      function markUnconfirmed(): DefinitionUnconfirmed;
      function markUnconfirmed(effect: DefinitionPublication): void;
      function markUnconfirmed(effect?: DefinitionPublication) {
        uncertain = true;
        if (!effect) return uncertainty();
        state.publication = "unconfirmed";
        if (effect === "update" || effect === "delete")
          definitionWriteGeneration = generation;
      }
      const owner =
        subject.kind === "objective" ? subject.id : subject.objectiveId;
      if (owner !== null)
        cancelUnpublishedWorkMember(
          store,
          owner,
          check,
          subject.kind === "task" &&
            targetLock.reference.name === scopeName("task", subject.id)
            ? targetLock
            : undefined,
        );
      result = write(check, markUnconfirmed, (digests) => {
        if (!check() || memberCreation)
          throw Error("member_creation_unconfirmed");
        memberCreation = digests;
        preReleaseRecovery = recordPublicationUncertainty(
          uncertainty(),
          "identified",
        );
        // ここまでは作成中の記録だけ。正本の未確定処置として共通ロックを保全しない。
        if (preReleaseRecovery?.status !== "confirmed") {
          uncertain = preReleaseRecovery !== undefined;
          throw Error("member_creation_unconfirmed");
        }
        markUnconfirmed("create");
      });
      if (result.status === "done" && result.value.kind !== "missing") {
        state.publication = "confirmed";
        uncertain = false;
      }
    }
  } catch {
    // 出版を始めたか否かを保持し、途中ファイルを消したり上書きしたりしない。
  } finally {
    if (
      uncertain &&
      state.publication === "unconfirmed" &&
      !preReleaseRecovery
    ) {
      try {
        preReleaseRecovery = recordPublicationUncertainty(uncertainty());
      } catch {
        // 回復記録の確定を確認できなければ、元のロックを保全する。
      }
    }
    const retain =
      uncertain && state.publication === "unconfirmed" && !preReleaseRecovery;
    for (const lock of held.reverse()) {
      const finished = finishWorkLock(lock, retain ? "retain" : "release");
      if (finished.status === "released") continue;
      uncertain = true;
      references.push(finished.reference);
    }
  }
  return uncertain ? uncertainty(preReleaseRecovery) : result;
}

/** 参照の不存在は、途中版や同じ物理名を別表記で含む一覧からは確定しない。 */
export function referencesDefinition(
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
    // 記録の名前に当たらない項目（空の印等）は参照の対象ではない。
    if (!isWorkRecordFileName(name)) continue;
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

export function deletionRecordStatus(file: string) {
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

export const definitionInUse = blocked("definition_in_use");

function toPublicDefinitionWrite<Success extends DefinitionWriteSuccess>(
  access: WorkRecordAccess,
  result: DefinitionWriteOutcome<Success>,
  preserve: ReturnType<typeof captureWorkWriteRecovery>,
) {
  let additionalRecovery: ObservedWorkWriteRecovery | undefined;
  if (result.status === "unconfirmed") {
    const { memberCreation, ...source } = result.value.source;
    // 作成の意図は一件のままにし、解放不明だけを既存の通常形式で保全する。
    if (
      result.retained.locks.length !== 0 ||
      (!memberCreation && !result.retained.recoveryId)
    )
      additionalRecovery = preserve?.(result.retained, source, "identified");
  }
  const disclosure = access.disclose();
  if (disclosure === "not_authorized")
    return redactUnauthorizedWrite(
      result.status === "blocked" || result.status === "busy",
    );
  if (disclosure !== "allowed")
    return result.status === "blocked" ||
      result.status === "busy" ||
      (result.status === "done" && result.value.kind === "missing")
      ? definitionUnavailable
      : ({ status: "unconfirmed" } as const);
  if (result.status === "blocked" || result.status === "busy")
    return { status: "blocked", reason: result.reason } as const;
  if (result.status === "done")
    return "id" in result.value
      ? ({ status: result.value.kind, id: result.value.id } as const)
      : ({ status: "missing" } as const);
  const earlier = result.value.confirmedBeforeRelease;
  const canDisclose = () => access.disclose() === "allowed";
  const first = observeDisclosableWorkRecovery(earlier, canDisclose);
  const recovery =
    first.status === "unconfirmed" &&
    additionalRecovery &&
    (!result.value.source.memberCreation ||
      result.retained.publication === "confirmed")
      ? observeDisclosableWorkRecovery(additionalRecovery, canDisclose)
      : first;
  if (recovery.status === "hidden") return redactUnauthorizedWrite(false);
  return {
    status: result.status,
    id: result.value.source.id,
    references: result.retained.locks,
    ...(recovery.status === "current" && { recoveryId: recovery.id }),
  } as const;
}
