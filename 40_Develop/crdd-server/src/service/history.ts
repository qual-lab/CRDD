/**
 * 確定した操作を実行モデルの操作の履歴へ記録し、同じ履歴を照会する。
 * @packageDocumentation
 * @responsibility RESTとMCPが共有する操作の確定点から、分類値とIDだけを追記する。
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @boundary 記録の失敗は操作の結果を変えず、診断へ出す。保存形式・保持・排他は実行モデルが所有する。
 * @concurrency 同じリポジトリの追記はこのProcess内で順に行い、照会は先に受け付けた追記を待ってから読む。
 */

import { channel, subscribe, unsubscribe } from "node:diagnostics_channel";
import type { Writable } from "node:stream";
import { readCoordinatorConfig } from "@qual-lab/crdd-configuration-model";
import {
  appendWorkHistory,
  listAuthorizedWorkHistory,
  type WorkHistoryOperation,
  type WorkHistoryOutcome,
  type WorkHistoryTarget,
} from "@qual-lab/crdd-execution-model";

/** 記録できなかった操作の診断を流す名前。 */
export const WORK_HISTORY_DIAGNOSTIC_CHANNEL = "crdd-server:work-history";
const diagnostics = channel(WORK_HISTORY_DIAGNOSTIC_CHANNEL);
const pending = new Map<string, Promise<void>>();

/** 記録する操作者と保存先。認可は記録の前に操作側で確認済み。 */
export type WorkHistoryActor = Readonly<{
  root: Readonly<{ directory: string }>;
  principalId: string;
}>;

type WorkOperationResult = Readonly<{ status: string; reason?: unknown }>;

/** 認可・入力・資格・実行受付の前提による拒否。操作に到達していないため記録しない。 */
const unissuedReasons: ReadonlySet<unknown> = new Set([
  "not_authorized",
  "invalid_input",
  "attempt_dispatch_unavailable",
  "repository_action_not_authorized",
  "retrieval_not_authorized",
]);

/** 対象の不在と、正式履歴への記録の対象にならない処置前の拒否だけを判定する。 @trace ARCH-000008 */
export function isUnissuedWorkOperation(result: WorkOperationResult): boolean {
  return (
    result.status === "missing" ||
    (result.status === "blocked" && unissuedReasons.has(result.reason))
  );
}

/**
 * 操作の結果を履歴の分類へ写す。操作に到達する前の拒否と対象の不在は記録しない（null）。
 * Gitの結果不明（status: unknown）はunconfirmed、取り込みの競合を作業ツリーに残した結果はconflictedとする。
 * @trace ARCH-000008
 */
export function classifyWorkHistoryOutcome(
  result: WorkOperationResult,
  succeeded: readonly string[],
): WorkHistoryOutcome | null {
  if (succeeded.includes(result.status)) return "completed";
  if (result.status === "unconfirmed" || result.status === "unknown")
    return "unconfirmed";
  if (isUnissuedWorkOperation(result)) return null;
  if (result.status !== "blocked") return null;
  return result.reason === "commit_merge_conflict" ? "conflicted" : "rejected";
}

/** 設定の保持日数を読む。読めない場合は削除せず追記だけを行う。 */
function readRetentionDays(directory: string): number | null {
  try {
    const config = readCoordinatorConfig(directory);
    return config.status === "ready"
      ? config.config.historyRetentionDays
      : null;
  } catch {
    return null;
  }
}

/**
 * 確定した操作を一行追記する。呼出し側の結果と応答を待たせず、失敗は診断へ出す。
 * @trace ARCH-000008
 * @effect 同じリポジトリの先の追記の後に、実行モデルの履歴へ追記する。
 */
export function recordWorkHistory(
  actor: WorkHistoryActor,
  repositoryId: string,
  operation: WorkHistoryOperation,
  outcome: WorkHistoryOutcome | null,
  target: Omit<WorkHistoryTarget, "repositoryId">,
): void {
  if (outcome === null) return;
  const directory = actor.root.directory;
  const previous = pending.get(directory) ?? Promise.resolve();
  const next = previous.then(async () => {
    let reason: string | null = null;
    try {
      const result = await appendWorkHistory(
        {
          root: { directory },
          principalId: actor.principalId,
          retentionDays: readRetentionDays(directory),
        },
        { operation, outcome, target: { repositoryId, ...target } },
      );
      if (result.status !== "recorded") reason = result.reason;
      else if (!result.lockReleased) reason = "lock_release_unconfirmed";
      else if (result.retention === "incomplete")
        reason = "retention_incomplete";
    } catch {
      reason = "write_failed";
    }
    if (reason !== null && diagnostics.hasSubscribers)
      diagnostics.publish({
        event: "work_history_not_settled",
        operation,
        reason,
      });
  });
  pending.set(directory, next);
  void next.finally(() => {
    if (pending.get(directory) === next) pending.delete(directory);
  });
}

const repositoryActionOperation = {
  prepare: "git.stage",
  unprepare: "git.unstage",
  create_commit: "git.commit",
  push_commit: "git.push",
} as const satisfies Record<string, WorkHistoryOperation>;

/**
 * ステージ・解除・コミット・送信を実行し、確定後に操作の履歴へ記録する。結果と例外はそのまま返す。
 * 送信先・ブランチ・パス・メッセージは記録しない。
 * @trace ARCH-000008
 */
export async function runRecordedRepositoryAction<
  T extends Readonly<{ status: string; reason?: unknown }>,
>(
  actor: WorkHistoryActor,
  repositoryId: string,
  request: Readonly<{
    operation: keyof typeof repositoryActionOperation;
    workspaceId: string;
  }>,
  run: () => Promise<T>,
): Promise<T> {
  const record = (outcome: WorkHistoryOutcome | null) =>
    recordWorkHistory(
      actor,
      repositoryId,
      repositoryActionOperation[request.operation],
      outcome,
      { workspaceId: request.workspaceId },
    );
  let result: T;
  try {
    result = await run();
  } catch (error) {
    // 送信・書込みの後に確かめられなかった結果は、結果不明として残す。
    record("unconfirmed");
    throw error;
  }
  record(classifyWorkHistoryOutcome(result, ["completed"]));
  return result;
}

/**
 * 操作の履歴を新しい順に返す。同じProcessで先に受け付けた同じリポジトリの追記を待ってから読む。
 * @trace ARCH-000008
 * @security 認可はリポジトリの読取りと同じ。読み終えた後に認可を確認できなければ内容を返さない。
 */
export async function listRepositoryWorkHistory(
  access: Readonly<{
    root: Readonly<{ directory: string }>;
    principalId: string;
    revalidate: () => boolean;
  }>,
  query: Readonly<{ limit: number; cursor?: string }>,
) {
  await pending.get(access.root.directory);
  return listAuthorizedWorkHistory(access, query);
}

/**
 * 受け付け済みの追記がすべて終わるまで待つ。Serverの終了で、保存先の後片付けより先に追記を終えるために使う。
 * @trace ARCH-000012
 */
export async function waitForWorkHistory(): Promise<void> {
  while (pending.size > 0) await Promise.allSettled([...pending.values()]);
}

/**
 * 記録できなかった操作の診断を、呼出し側の出力へ一行ずつ書く。戻り値で購読を止める。
 * @trace ARCH-000012
 */
export function writeWorkHistoryDiagnostics(output: Writable): () => void {
  const listener = (message: unknown) => {
    try {
      output.write(
        `[CRDD Server operation history] ${JSON.stringify(message)}\n`,
      );
    } catch {
      // 診断の書込み失敗は操作にも履歴にも伝えない。
    }
  };
  subscribe(WORK_HISTORY_DIAGNOSTIC_CHANNEL, listener);
  return () => {
    unsubscribe(WORK_HISTORY_DIAGNOSTIC_CHANNEL, listener);
  };
}
