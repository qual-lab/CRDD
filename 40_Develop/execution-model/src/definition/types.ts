/**
 * ObjectiveとTaskの定義操作が使用する共通入出力。
 * @responsibility 対象種別ごとの作成入力、公開する定義本文、書込み結果と回復処置の型を定める。
 * @trace ARCH-000008
 * @boundary 型だけを定義し、認可・書込みは行わない。
 */
import type { WorkGraph } from "../objective/graph.ts";
import type { WorkObjectiveDefinition } from "../objective/record.ts";
import type {
  ObservedWorkWriteRecovery,
  WorkDefinitionRecovery,
} from "../recovery/work-write.ts";
import type { Outcome, Unconfirmed } from "../store/outcome.ts";
import type { WorkTaskDefinition } from "../task/record.ts";

export type DefinitionWriteSuccess = "created" | "updated" | "deleted";

export type DefinitionWriteOutcome<
  Success extends DefinitionWriteSuccess = DefinitionWriteSuccess,
> = Outcome<
  Readonly<{ kind: Success; id: string }> | Readonly<{ kind: "missing" }>,
  "lock_contended",
  | "invalid_input"
  | "not_authorized"
  | "definition_not_permitted"
  | "storage_unavailable"
  | "already_exists"
  | "definition_in_use"
  | "definition_referenced"
  | "membership_unconfirmed",
  DefinitionUnconfirmed
>;

/** 未確認の定義を、同じ対象と解放前に確定した記録へ結び付ける。 */
export type DefinitionUnconfirmed = Unconfirmed<
  "definition_write_unconfirmed",
  Readonly<{
    source: WorkDefinitionRecovery;
    confirmedBeforeRelease?: ObservedWorkWriteRecovery;
  }>
>;

export type ConfirmDefinitionRecovery = (
  result: DefinitionUnconfirmed,
  require?: "confirmed" | "identified",
) => ObservedWorkWriteRecovery | undefined;

export type DefinitionPublication = "create" | "update" | "delete";
export type MarkDefinitionUnconfirmed = {
  (): DefinitionUnconfirmed;
  (publication: DefinitionPublication): void;
};
export type ObserveDefinitionDecision = (
  kind: "objective" | "task",
  id: string,
) => "open" | "none" | "unconfirmed";
export type ObserveTaskDeletionRecovery = (
  taskId: string,
  objectiveId: string | null,
  attempts: readonly Readonly<{
    id: string;
    workspaceId: string;
    launchGeneration?: string;
  }>[],
) => "open" | "none" | "unconfirmed";

export type TaskCreation = Readonly<{
  kind: "task";
  title: string;
  objectiveId: string | null;
  definition: WorkTaskDefinition;
  requires: readonly string[];
}>;
export type ObjectiveCreation = Readonly<{
  kind: "objective";
  title: string;
  definition: WorkObjectiveDefinition;
}>;
export type WorkCreation = TaskCreation | ObjectiveCreation;

export type WorkDefinitionPatch = Readonly<{
  title?: string;
  definition?: Readonly<Record<string, unknown>>;
}>;

export type WorkDefinitionAction = "rename" | "update" | "delete";

/** 検査側には捕捉済みの定義だけを渡す。公開読取りのGraphと作成時の依存指定は区別する。 */
export type WorkDefinitionContent =
  | (Omit<TaskCreation, "requires"> &
      Partial<Pick<TaskCreation, "requires">> &
      Readonly<{ id: string }>)
  | (ObjectiveCreation & Required<WorkGraph> & Readonly<{ id: string }>);
