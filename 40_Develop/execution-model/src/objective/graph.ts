/**
 * 調停対象の依存関係と実行可能なTaskを判定する。
 * @responsibility 調停内と外部の依存を切り分け、与えられた候補の順序を維持する。
 * @trace ARCH-000008
 * @boundary 検証済みのGraphと候補を受け取る。外部依存の成否は受付側が確認する。
 */
import { usableRecordId } from "../store/layout.ts";
import {
  isRecord,
  snapshotPlainArray,
  snapshotStateRecord,
} from "../store/value.ts";

export type WorkGraph = Readonly<{
  taskIds: readonly string[];
  dependencies?: readonly Readonly<{ taskId: string; requires: string }>[];
}>;

/** 調停内の辺が循環していないことを確認する。 @trace ARCH-000008 */
export function hasAcyclicWorkGraph(graph: WorkGraph) {
  const incoming = new Map(graph.taskIds.map((id) => [id, 0]));
  const successors = new Map<string, string[]>();
  for (const { taskId, requires } of graph.dependencies ?? []) {
    if (!incoming.has(requires)) continue;
    incoming.set(taskId, (incoming.get(taskId) ?? 0) + 1);
    const children = successors.get(requires) ?? [];
    children.push(taskId);
    successors.set(requires, children);
  }
  const ready = graph.taskIds.filter((id) => incoming.get(id) === 0);
  for (const parent of ready) {
    for (const child of successors.get(parent) ?? []) {
      const count = (incoming.get(child) ?? 0) - 1;
      incoming.set(child, count);
      if (count === 0) ready.push(child);
    }
  }
  return ready.length === graph.taskIds.length;
}

/** 調停外の参照は正本を読む側へ一件ずつ、既存の辺の順で渡す。 @trace ARCH-000008 */
export function listExternalWorkDependencies(
  graph: WorkGraph,
): readonly string[] {
  const members = new Set(graph.taskIds);
  const external = new Set<string>();
  for (const { requires } of graph.dependencies ?? [])
    if (!members.has(requires)) external.add(requires);
  return [...external];
}

/** 候補の順で、今回の調停の完了だけから実行できる一件を選ぶ。 @trace ARCH-000008 */
export function findReadyWorkTask<T>(
  graph: WorkGraph,
  candidates: readonly T[],
  identify: (candidate: T) => string,
  completed: ReadonlySet<string>,
) {
  const members = new Set(graph.taskIds);
  const blocked = new Set<string>();
  for (const { taskId, requires } of graph.dependencies ?? [])
    if (members.has(requires) && !completed.has(requires)) blocked.add(taskId);
  return candidates.find((candidate) => !blocked.has(identify(candidate)));
}

function isDependency(
  value: unknown,
): value is NonNullable<WorkGraph["dependencies"]>[number] {
  return (
    isRecord(value) &&
    usableRecordId(value.taskId) &&
    usableRecordId(value.requires) &&
    value.taskId.toLowerCase() !== value.requires.toLowerCase()
  );
}

export function captureWorkGraph(taskIds: unknown, dependencies: unknown) {
  const members = snapshotPlainArray(taskIds, Number.MAX_SAFE_INTEGER);
  const edges = snapshotPlainArray(dependencies, Number.MAX_SAFE_INTEGER);
  if (
    members.status !== "ok" ||
    !members.value.every(usableRecordId) ||
    edges.status !== "ok"
  )
    return null;
  const exact = new Set(members.value);
  const folded = new Set(members.value.map((id) => id.toLowerCase()));
  if (members.value.length !== folded.size) return null;
  const pairs = new Set<string>();
  const graph: NonNullable<WorkGraph["dependencies"]>[number][] = [];
  for (const item of edges.value) {
    const edge = snapshotStateRecord(item, dependencyKeys);
    if (
      !isDependency(edge) ||
      !exact.has(edge.taskId) ||
      (!exact.has(edge.requires) && folded.has(edge.requires.toLowerCase()))
    )
      return null;
    const key = `${edge.taskId}\0${edge.requires}`;
    if (pairs.has(key)) return null;
    pairs.add(key);
    graph.push(Object.freeze({ taskId: edge.taskId, requires: edge.requires }));
  }
  return Object.freeze({
    taskIds: members.value,
    dependencies: Object.freeze(graph),
  });
}

const dependencyKeys = new Set(["taskId", "requires"]);
