/**
 * Objectiveの索引と所属Taskの現行記録を照合する。
 * @responsibility 存在するTaskと所属索引から照会・処置に使える所属関係を組み立てる。
 * @trace ARCH-000008
 * @boundary 所属を書き換えず、照会・更新の呼出し側に同じ確定値を返す。
 */
import { isWorkFailedBeforeLaunch } from "../attempt/transition.ts";
import type { WorkAttempt } from "../attempt/types.ts";
import { absent } from "../store/codec.ts";
import { loadTask } from "../task/record.ts";
import { sameWorkItem } from "../workspace/identity.ts";
import type { WorkObjectiveRecord } from "./record.ts";

export class WorkMembershipChanged extends Error {}

/** 同じ順で所属を読む。表示用以外は、確定していない所属を読み飛ばさない。 */
export function readIndexedWorkGraph(
  store: { taskFile(id: string): string },
  objective: WorkObjectiveRecord,
  purpose: "coordination" | "definition" = "coordination",
  checkedTask?: ReturnType<typeof loadTask>,
) {
  const tasks = objective.taskIds.flatMap((taskId) => {
    // 同じ所属ロックで確認した元のTaskは、その書込みの再入場でも使う。
    let loaded = checkedTask?.task.id === taskId ? checkedTask : undefined;
    if (!loaded) {
      const file = store.taskFile(taskId);
      const missing = absent(file);
      if (purpose !== "definition" && !absent(`${file}.pending`))
        throw Error("task_pending");
      if (missing) {
        if (purpose !== "definition")
          throw Error("task_membership_unconfirmed");
        return [];
      }
      loaded = loadTask(file, taskId, "include_deleting");
    }
    if (loaded.task.objectiveId !== objective.id)
      throw new WorkMembershipChanged();
    return [loaded];
  });
  const taskIds = tasks.map(({ task }) => task.id);
  const present = new Set(taskIds);
  const dependencies = (objective.dependencies ?? []).filter(({ taskId }) =>
    present.has(taskId),
  );
  const indexed = new Set(objective.taskIds);
  if (
    dependencies.some(
      ({ requires }) => indexed.has(requires) && !present.has(requires),
    )
  )
    throw Error("task_dependency_unconfirmed");
  return { tasks, graph: { taskIds, dependencies } };
}

/**
 * 先頭Taskが起動前に失敗し、開始前へ戻す書込みだけが中断した状態。
 * 開始待ちでは引渡し前、実行中・一時停止中では引渡し後の失敗を指す。
 * 次の開始では、開始前と同じく先頭を選び直す。
 */
export function isStrandedWaitingObjective(
  objective: WorkObjectiveRecord,
  indexed: ReturnType<typeof readIndexedWorkGraph> | undefined,
) {
  if (objective.state === "idle" || objective.state === "ended" || !indexed)
    return false;
  const { first } = objective;
  if (objective.state === "waiting") {
    const attempt = indexed.tasks
      .find(({ task }) => task.id === first.taskId)
      ?.task.attempts.find((candidate) => candidate.id === first.attemptId);
    return (
      attempt !== undefined &&
      attempt.launchGeneration === undefined &&
      isWorkFailedBeforeLaunch(attempt)
    );
  }
  // 同じ調停の試行が先頭Taskだけにあり、その最後が起動前の失敗で終わっている。
  let latest: WorkAttempt | undefined;
  for (const { task } of indexed.tasks)
    for (const attempt of task.attempts) {
      if (
        attempt.origin !== "objective" ||
        !sameWorkItem(attempt.coordination, first)
      )
        continue;
      if (task.id !== first.taskId) return false;
      latest = attempt;
    }
  return latest !== undefined && isWorkFailedBeforeLaunch(latest);
}
