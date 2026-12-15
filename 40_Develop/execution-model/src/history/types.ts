/**
 * 操作の履歴の一行と照会結果の値契約を定義する。
 * @responsibility 誰が・いつ・何を・どの対象に・どの結果で行ったかを、分類値とIDだけで表す。
 * @trace ARCH-000008
 * @boundary 自由記述・ファイル内容・差分・パス・機密を持たない。履歴は再実行・回復の許可ではない。
 */

/** 記録する操作の種類。利用側（Serverの操作一覧など）が同じ列挙を参照できるよう凍結して公開する。 */
export const WORK_HISTORY_OPERATIONS = Object.freeze([
  "task.create",
  "task.rename",
  "task.update",
  "task.delete",
  "objective.create",
  "objective.rename",
  "objective.update",
  "objective.delete",
  "objective.start",
  "objective.pause",
  "objective.resume",
  "objective.end",
  "attempt.start",
  "attempt.cancel",
  "attempt.end",
  "decision.request",
  "decision.answer",
  "decision.apply",
  "decision.close",
  "workspace.create",
  "workspace.rename",
  "workspace.merge",
  "workspace.delete",
  "git.stage",
  "git.unstage",
  "git.commit",
  "git.fetch",
  "git.pull",
  "git.push",
  "submodule.add",
  "submodule.update",
  "submodule.remove",
  "submodule.fetch",
] as const);

export type WorkHistoryOperation = (typeof WORK_HISTORY_OPERATIONS)[number];

/**
 * 操作の結果の分類。拒否は既知の理由で処置しなかったこと、unconfirmedは結果を確認できないこと。
 * conflictedは取り込みの競合を取り込み先の作業ツリーに残したこと（拒否と違い、作業ツリーは変わっている）。
 * failed・cancelledは試行の終了だけが使う。
 */
export const WORK_HISTORY_OUTCOMES = Object.freeze([
  "completed",
  "rejected",
  "conflicted",
  "unconfirmed",
  "failed",
  "cancelled",
] as const);

export type WorkHistoryOutcome = (typeof WORK_HISTORY_OUTCOMES)[number];

/** 対象のID。操作に関係するものだけを持つ。 */
export type WorkHistoryTarget = Readonly<{
  repositoryId?: string;
  objectiveId?: string;
  taskId?: string;
  attemptId?: string;
  decisionId?: string;
  workspaceId?: string;
  sourceWorkspaceId?: string;
}>;

/** 追記する操作。時刻と行IDは保存側が付ける。 */
export type WorkHistoryEvent = Readonly<{
  operation: WorkHistoryOperation;
  outcome: WorkHistoryOutcome;
  target: WorkHistoryTarget;
}>;

/** 保存済みの一行。 */
export type WorkHistoryEntry = Readonly<{
  entryId: string;
  occurredAt: string;
  principalId: string;
  operation: WorkHistoryOperation;
  outcome: WorkHistoryOutcome;
  target: WorkHistoryTarget;
}>;

/** 新しい順の一ページ。continuationは続きの位置で、ない場合はnull。 */
export type WorkHistoryPage = Readonly<{
  entries: readonly WorkHistoryEntry[];
  continuation: string | null;
}>;

/**
 * 追記の結果。追記できなくても操作の結果は変えない。
 * retentionは保持期限を過ぎた日ファイルの削除の状況（skippedは日数が渡されなかった）。
 */
export type WorkHistoryAppendResult =
  | Readonly<{
      status: "recorded";
      entryId: string;
      retention: "applied" | "skipped" | "incomplete";
      lockReleased: boolean;
    }>
  | Readonly<{
      status: "not_recorded";
      reason:
        | "invalid_input"
        | "storage_unavailable"
        | "history_contended"
        | "history_lock_retained"
        | "lock_unavailable"
        | "write_failed";
    }>;
