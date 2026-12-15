/**
 * 認可済みリポジトリのAI履歴（試行と各段）を読む。
 * @packageDocumentation
 * @responsibility 現在の対象と認可を確認し、同じ対象の一リポジトリだけをCoordinatorの履歴Readerへ渡す。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @trace ARCH-000012
 */

import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type {
  AiHistoryAttempt,
  AiHistoryPage,
  AiHistoryQuery,
  RepositoryEnvironment,
} from "@qual-lab/crdd-coordinator";
import {
  getRepository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  observeLocalContentAccess,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
} from "../session/access.ts";
import { prepareRepositoryEnvironment } from "./repository.ts";

/** 単体と共有のAI履歴Readerに渡す配置。 @trace ARCH-000012 */
export type AiHistorySource =
  | { scope: "local"; repositoryRoot: string }
  | {
      scope: "shared";
      credentials: {
        root: FilesystemStoreRoot;
        hosted: SharedAccessSession;
      };
    };

/** AI履歴の照会。一覧か、一試行の詳細か。 */
export type AiHistoryRequest =
  | Readonly<{ kind: "list"; query: AiHistoryQuery }>
  | Readonly<{ kind: "read"; attemptId: string }>;

/** 結果。照会の種類ごとに対象リポジトリIDを添える。 */
export type AiHistoryResult =
  | (AiHistoryPage & { repositoryId: string })
  | (AiHistoryAttempt & { repositoryId: string })
  | null;

/**
 * 指定Repositoryだけのリポジトリ読取りを現在認可で確認し、AI履歴を読む。
 * @trace ARCH-000012
 * @returns 対象が無い・認可が無い・詳細の記録が無い場合はnull。
 * @failure 条件不正は`ai_history_query_invalid`、観測不能・認可の途中失効は`ai_history_unavailable`。
 * @security 遅延読込み後と読取り後に現在認可と対象Rootを再確認し、資格・管理情報をReaderへ渡さない。
 * @concurrency 取消済みではReaderを開始しない。複数リポジトリを合成しない。
 */
export async function readAiHistory(
  repositoryId: string | undefined,
  request: AiHistoryRequest,
  configuration: AiHistorySource,
  signal: AbortSignal,
): Promise<AiHistoryResult> {
  if (signal.aborted) return null;
  const target = await (async () => {
    if (configuration.scope === "local") {
      const root = configuration.repositoryRoot;
      const verified = getRepository(root);
      if (verified.status !== "completed")
        throw new Error("ai_history_unavailable");
      const observed = observeLocalContentAccess(
        verified.capability,
        repositoryId,
        signal,
      );
      if (observed.status === "unavailable")
        throw new Error("ai_history_unavailable");
      if (observed.status !== "ready") return null;
      if (observed.ownerRoot !== root)
        throw new Error("ai_history_unavailable");
      return observed;
    }
    if (repositoryId === undefined) return null;
    const credentials = configuration.credentials;
    const access = await resolveSharedDevelopmentAccess(
      credentials.root,
      credentials.hosted,
      repositoryId,
      false,
      signal,
      { reuseOriginConfiguration: true },
    );
    return access === null ? null : { ...access, repositoryId };
  })();
  if (!target || signal.aborted) return null;
  const { ownerRoot, repositoryId: targetRepositoryId } = target;
  const authorize = () =>
    !signal.aborted &&
    !(
      configuration.scope === "shared" &&
      configuration.credentials.hosted.isCurrent?.() === false
    ) &&
    target.authorize() &&
    !signal.aborted;
  const { getAiHistory, listAiHistory } = await import(
    "@qual-lab/crdd-coordinator"
  );
  if (signal.aborted || !authorize()) throw new Error("ai_history_unavailable");
  // 履歴の照会は読取りだけで、ローカル除外を登録しない。
  const built = await prepareRepositoryEnvironment(ownerRoot, "read");
  if (signal.aborted || !built) throw new Error("ai_history_unavailable");
  if (configuration.scope === "local" && !authorize())
    throw new Error("ai_history_unavailable");
  const environment: RepositoryEnvironment = built.environment;
  const observed =
    request.kind === "list"
      ? listAiHistory(environment, request.query, signal)
      : getAiHistory(environment, request.attemptId, signal);
  // 同期読取り中に届いた切断通知を処理する機会を置いてから、公開可否を確定する。
  await waitForWorkTimer(0);
  if (
    signal.aborted ||
    resolveVerifiedRepositoryRoot(built.repository) !== ownerRoot ||
    !authorize()
  )
    throw new Error("ai_history_unavailable");
  return observed === null
    ? null
    : { repositoryId: targetRepositoryId, ...observed };
}
