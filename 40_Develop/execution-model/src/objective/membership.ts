/**
 * Objectiveの索引と所属Taskの現行記録を照合する。
 * @responsibility 存在するTaskと所属索引から照会・処置に使える所属関係を組み立てる。
 * @trace ARCH-000008
 * @boundary 所属を書き換えず、照会・更新の呼出し側に同じ確定値を返す。
 */
import { absent } from "../store/codec.ts";
import { loadTask } from "../task/record.ts";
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
      loaded = loadTask(file, taskId, true);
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
