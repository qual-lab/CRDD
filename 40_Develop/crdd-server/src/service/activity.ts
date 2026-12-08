/**
 * 認可済みリポジトリの実行活動を観測する。
 * @packageDocumentation
 * @responsibility 現在の対象と認可から活動を観測し、同じ対象の結果だけを返す。
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @trace ARCH-000012
 */

import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import type {
  AuthorizedRepository,
  FilesystemStoreRoot,
} from "@qual-lab/crdd-access-management";
import type {
  ExecutionActivityObservation,
  ExecutionActivityRequest,
} from "@qual-lab/crdd-coordinator";
import {
  getRepository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
} from "../session/access.ts";
import { readLocalManifestBinding } from "./scope.ts";

/** 単体と共有の活動Readerに渡す配置。 @trace ARCH-000012 */
export type ExecutionActivitySource =
  | { scope: "local"; repositoryRoot: string }
  | {
      scope: "shared";
      credentials: {
        root: FilesystemStoreRoot;
        hosted: SharedAccessSession;
      };
    };

/**
 * 現在許可された活動対象を同じCoordinator Readerへ渡す。
 * @trace ARCH-000012
 * @boundary 通信入口で確定した対象と、活動の実保存観測。
 * @security 遅延読込み後に現在認可を再確認し、資格・管理情報をReaderへ渡さない。
 * @concurrency 取消済みではReaderを開始せず、開始後はReaderの完了を待つ。
 */
async function readActivityForTargets(
  query: Omit<ExecutionActivityRequest, "repositories">,
  selected: readonly (Pick<AuthorizedRepository, "root" | "repositoryId"> & {
    manifest: Pick<AuthorizedRepository["manifest"], "projectId">;
  })[],
  authorize: () => boolean,
  signal: AbortSignal,
): Promise<ExecutionActivityObservation> {
  const { queryActivity } = await import("@qual-lab/crdd-coordinator");
  if (signal.aborted || !authorize())
    throw new Error("runtime_activity_unavailable");
  const repositories = selected.map((entry) => {
    const repository = getRepository(entry.root);
    if (signal.aborted || repository.status !== "completed")
      throw new Error("runtime_activity_unavailable");
    return {
      projectId: entry.manifest.projectId,
      repositoryId: entry.repositoryId,
      root: repository.capability,
    };
  });
  const observation = await queryActivity(
    {
      ...query,
      repositories,
    },
    signal,
  );
  // 同期読取り中に届いた切断通知を処理する機会を置いてから、公開可否を確定する。
  await waitForWorkTimer(0);
  if (
    signal.aborted ||
    repositories.some(
      (repository, index) =>
        resolveVerifiedRepositoryRoot(repository.root) !==
        selected[index]?.root,
    )
  )
    throw new Error("runtime_activity_unavailable");
  return observation;
}

/** 指定Repositoryだけの活動を現在認可で読み、同じ対象の結果だけを返す。 @trace ARCH-000012 */
export async function readExecutionActivity(
  repositoryId: string | undefined,
  page: Pick<ExecutionActivityRequest, "cursor" | "limit">,
  configuration: ExecutionActivitySource,
  signal: AbortSignal,
) {
  if (signal.aborted) return null;
  const target = await (async () => {
    if (configuration.scope === "local") {
      const root = configuration.repositoryRoot;
      const manifest = readLocalManifestBinding(root, repositoryId);
      if (manifest.status === "blocked")
        throw new Error("execution_activity_unavailable");
      if (manifest.status !== "ready") return null;
      return {
        ownerRoot: root,
        repositoryId: manifest.manifest.repositoryId,
        projectId: manifest.manifest.projectId,
        authorize: manifest.isCurrent,
      };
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
  const { ownerRoot, projectId, repositoryId: targetRepositoryId } = target;
  const authorize = () =>
    !signal.aborted &&
    !(
      configuration.scope === "shared" &&
      configuration.credentials.hosted.isCurrent?.() === false
    ) &&
    target.authorize() &&
    !signal.aborted;
  const observation = await readActivityForTargets(
    { ...page, projectId },
    [
      {
        root: ownerRoot,
        repositoryId: targetRepositoryId,
        manifest: { projectId },
      },
    ],
    authorize,
    signal,
  );
  // Coordinatorが閉じた形式へ確定した結果を使う。ここでは要求した対象と現在認可を照合する。
  if (
    observation.projectId !== projectId ||
    observation.sources.length !== 1 ||
    observation.sources[0]?.repositoryId !== targetRepositoryId ||
    !authorize()
  )
    throw new Error("execution_activity_unavailable");
  return observation;
}
