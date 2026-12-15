/**
 * 実行・Groupの記録遷移と保持対象を決定する。
 * @responsibility 同一IDの再送・競合、Group参照、未解決保持を同じ記録集合へ適用する。
 * @trace ARCH-000018
 * @concurrency 保存OwnerがLock取得後に読んだ専有集合へ同期適用する。自ら排他やI/Oを行わない。
 */
import type { Execution, ExecutionGroup, Records } from "./types.ts";
import {
  requireRecordObject,
  snapshot,
  validateExecution,
  validateGroup,
} from "./validation.ts";

/**
 * 専有集合へ開始・終了を一度適用し、同内容再送と異内容競合を区別する。
 * @precondition 同じLock内のfresh履歴と、snapshotで固定済みの入力だけを受ける。
 * @failure 不正な候補・開始欠測・競合・未知又は終了済みGroupを例外で拒否する。
 * @effect 候補検査後に渡された集合だけを変更する。保存・排他・結果封筒は所有しない。
 */
export function applyRecord(
  records: Records,
  kind: "execution" | "group",
  id: string,
  phase: "create" | "complete",
  data: unknown,
  completion?: unknown,
): "record_already_created" | "record_already_completed" | null {
  const list: (Execution | ExecutionGroup)[] =
    kind === "execution" ? records.executions : records.groups;
  const current = list.find(
    (v) => ("executionId" in v ? v.executionId : v.groupId) === id,
  );
  let candidate: Execution | ExecutionGroup;
  const createClosed = completion !== undefined;
  if (createClosed && (phase !== "create" || kind !== "execution"))
    throw Error("record_fields_invalid");
  if (phase === "create") {
    if (
      Object.hasOwn(requireRecordObject(data), "state") ||
      Object.hasOwn(requireRecordObject(data), "completion")
    )
      throw Error("record_fields_invalid");
    candidate = {
      ...requireRecordObject(data),
      state: createClosed ? "closed" : "open",
      completion: createClosed ? completion : null,
    } as Execution | ExecutionGroup;
    if (
      (kind === "execution" && (candidate as Execution).executionId !== id) ||
      (kind === "group" && (candidate as ExecutionGroup).groupId !== id)
    )
      throw Error("record_identity_invalid");
    if (current) {
      const { state: _state, completion: _completion, ...created } = current;
      if (JSON.stringify(snapshot(created)) !== JSON.stringify(data))
        throw Error("record_identity_conflict");
      if (
        createClosed &&
        (current.state !== "closed" ||
          JSON.stringify(snapshot(current.completion)) !==
            JSON.stringify(completion))
      )
        throw Error("record_completion_conflict");
      return "record_already_created";
    }
  } else {
    if (!current) throw Error("record_not_found");
    if (current.state === "closed") {
      if (JSON.stringify(snapshot(current.completion)) !== JSON.stringify(data))
        throw Error("record_completion_conflict");
      return "record_already_completed";
    }
    candidate = { ...current, state: "closed", completion: data } as
      | Execution
      | ExecutionGroup;
  }
  if (kind === "execution") {
    const execution = candidate as Execution;
    validateExecution(execution);
    if (
      phase === "create" &&
      execution.groupId &&
      !records.groups.some(
        (g) => g.groupId === execution.groupId && g.state === "open",
      )
    )
      throw Error("group_not_open");
    records.executions = records.executions.filter((e) => e.executionId !== id);
    records.executions.push(execution);
  } else {
    validateGroup(candidate as ExecutionGroup);
    records.groups = records.groups.filter((g) => g.groupId !== id);
    records.groups.push(candidate as ExecutionGroup);
  }

  return null;
}

/**
 * 期限切れの日Fileに最新行がある記録のうち、残す必要があるものを選ぶ。
 * 未完了・未解決・unknownの実行と、未完了又は残る実行から参照されるGroupを繰り越す。
 * @precondition 同じLock区間で読んだ最新集合と、各記録の最新行の日を受ける。
 * @returns 当日の日Fileへ再掲する行（今回書く記録自身は含めない）。
 * @effect なし。File削除やGroupの子の終了確定は行わない。
 */
export function selectCarriedRecords(
  records: Records,
  latestDay: ReadonlyMap<string, string>,
  expired: ReadonlySet<string>,
  kind: "execution" | "group",
  id: string,
): (
  | { kind: "execution"; value: Execution }
  | { kind: "group"; value: ExecutionGroup }
)[] {
  const isExpired = (key: string) => {
    const day = latestDay.get(key);
    return day !== undefined && expired.has(day);
  };
  const carried: (
    | { kind: "execution"; value: Execution }
    | { kind: "group"; value: ExecutionGroup }
  )[] = [];
  const surviving = new Set<string | undefined>();
  for (const e of records.executions) {
    const written = kind === "execution" && e.executionId === id;
    if (written || !isExpired(`execution:${e.executionId}`)) {
      surviving.add(e.groupId);
      continue;
    }
    if (
      e.completion === null ||
      e.completion.retention === "unresolved" ||
      e.completion.outcome.status === "unknown"
    ) {
      carried.push({ kind: "execution", value: e });
      surviving.add(e.groupId);
    }
  }
  for (const g of records.groups) {
    if (kind === "group" && g.groupId === id) continue;
    if (!isExpired(`group:${g.groupId}`)) continue;
    if (g.completion === null || surviving.has(g.groupId))
      carried.unshift({ kind: "group", value: g });
  }
  return carried;
}
