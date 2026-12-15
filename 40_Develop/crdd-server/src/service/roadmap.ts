/**
 * 作業ツリーにあるロードマップから、現在のマイルストーン・個別版・一覧を読む。
 * @packageDocumentation
 * @responsibility RESTとMCPの版照会を同じ資料とリポジトリの現在認可へ結ぶ。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @boundary Repositoryの固定文書を読む。ロードマップと補足のリリース投影を変更しない。
 */
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import {
  parseRepositoryMilestonesMarkdown,
  parseRepositoryReleaseProjectionMarkdown,
  type RepositoryReleaseProjection,
} from "@qual-lab/crdd-document-model";
import {
  getRepository,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  BrowserPrincipalRejected,
  GitHostLinkRequired,
  observeLocalContentAccess,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
} from "../session/access.ts";
import { readVerifiedOwnerArtifact } from "./project-context.ts";
import { observeDirectoryIdentity } from "./scope.ts";

export type MilestoneRepositoryScope =
  | Readonly<{
      kind: "local";
      directory: string;
      repository: Repository | null;
      rootIsCurrent: () => boolean;
    }>
  | Readonly<{
      kind: "shared";
      root: FilesystemStoreRoot;
      session: SharedAccessSession;
    }>;

/**
 * 現在のリリースの補足情報を、観測の状態とともに表す。
 *
 * @responsibility 利用可能、未構成および観測不能をProjection本体と同じ結果へ閉じる。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @shape state、projectionおよびreasonを表す。
 * @invariant 未構成または観測不能を空の計画へ変換しない。
 * @boundary Repository Release ReaderとWorkbench Project Surfaceの型境界。
 * @security reasonは内部Pathを含まない固定値に限る。
 * @compatibility 状態追加時は全表示と試験を再評価する。
 */
type ReleaseProjectionObservation = Readonly<{
  state: "available" | "not_configured" | "unknown";
  projection: RepositoryReleaseProjection | null;
  reason: "release_projection_invalid" | "observation_failed" | null;
}>;

/**
 * 固定Current Release ProjectionをWorkbench向けに観測する。
 *
 * @responsibility Release Projectionの欠落、不正およびFilesystem失敗を別状態として保持する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @input 検証済みRepository Rootと、必要な場合は後続の読取り前に呼ぶ認可確認。
 * @returns 構造化Projectionまたは理由付き状態を返す。
 * @precondition 固定Path以外を探索しない。
 * @postcondition availableではProject Operation共通Readerを通過したProjectionを返す。
 * @effect 99_Roadmap/03_Releases.mdを一回読取る。
 * @failure 欠落はnot_configured、構造不正はrelease_projection_invalid、その他はobservation_failedとする。
 * @invariant 欠落項目を推測補完しない。
 * @boundary Repository FilesystemとProject Operation Release Readerの直接境界。
 * @security 固定Repository内Pathだけを読む。
 * @concurrency 他のSurface観測と独立して実行できる。
 */
export async function readRepositoryReleaseProjection(
  repositoryRoot: string,
  assertReadable?: () => void,
): Promise<ReleaseProjectionObservation> {
  try {
    const markdown = await readVerifiedOwnerArtifact(
      repositoryRoot,
      "99_Roadmap/03_Releases.md",
      assertReadable,
    );
    try {
      return Object.freeze({
        state: "available",
        projection: parseRepositoryReleaseProjectionMarkdown(markdown),
        reason: null,
      });
    } catch {
      return Object.freeze({
        state: "unknown",
        projection: null,
        reason: "release_projection_invalid",
      });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    )
      return Object.freeze({
        state: "not_configured",
        projection: null,
        reason: null,
      });
    return Object.freeze({
      state: "unknown",
      projection: null,
      reason: "observation_failed",
    });
  }
}

/** 未配置だけをnullにし、読めないロードマップを空の一覧にしない。 @trace ARCH-000005 */
async function readRepositoryMilestoneRoadmap(
  repositoryRoot: string,
  assertReadable?: () => void,
) {
  try {
    return parseRepositoryMilestonesMarkdown(
      await readVerifiedOwnerArtifact(
        repositoryRoot,
        "99_Roadmap/01_Roadmap.md",
        assertReadable,
      ),
    );
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return null;
    throw error;
  }
}

/**
 * 現在の版のリリース計画。版はマイルストーンのIDと一致するため、計画の側には持たない。
 * @trace ARCH-000005
 */
export type MilestoneReleasePlan = Omit<
  RepositoryReleaseProjection,
  "targetVersion"
>;

/** 現在の版を指す計画だけを、対象の版を除いて返す。未構成・不正・別の版を指す計画はnull。 */
function readMilestoneReleasePlan(
  plan: ReleaseProjectionObservation | null,
  milestoneId: string,
): MilestoneReleasePlan | null {
  if (plan?.projection?.targetVersion !== milestoneId) return null;
  const { targetVersion: _targetVersion, ...releasePlan } = plan.projection;
  return releasePlan;
}

/**
 * 認可済みリポジトリの版一覧または指定版を、REST・MCP共通の結果にする。
 * currentの指定では対象が常に現在の版のため、stateを返さない。
 */
async function readRepositoryMilestoneView(
  repositoryRoot: string,
  repositoryId: string,
  milestoneId: string | undefined,
  assertReadable: () => void,
  assertCurrent: () => void | Promise<void>,
) {
  const [roadmap, plan] = await Promise.all([
    readRepositoryMilestoneRoadmap(repositoryRoot, assertReadable),
    milestoneId === undefined
      ? null
      : readRepositoryReleaseProjection(repositoryRoot, assertReadable),
  ]);
  await assertCurrent();
  if (milestoneId === undefined)
    return {
      status: "available",
      value: { repositoryId, milestones: roadmap?.milestones ?? [] },
    } as const;
  const currentMilestoneId = roadmap?.currentMilestoneId;
  const id = milestoneId === "current" ? currentMilestoneId : milestoneId;
  const milestone = roadmap?.milestones.find(
    (entry) => entry.milestoneId === id,
  );
  if (!milestone)
    return { status: "missing", reason: "milestone_not_found" } as const;
  const current = id === currentMilestoneId;
  const releasePlan = current
    ? readMilestoneReleasePlan(plan, milestone.milestoneId)
    : null;
  if (milestoneId === "current")
    return {
      status: "available",
      value: { repositoryId, milestone, releasePlan },
    } as const;
  return {
    status: "available",
    value: {
      repositoryId,
      milestone,
      state: current
        ? "current"
        : plan?.projection?.publishedBaseline === id
          ? "published_baseline"
          : "unspecified",
      releasePlan,
    },
  } as const;
}

/** 単体の版照会をServer起動時の実リポジトリに固定する。 @trace ARCH-000012 */
export function bindLocalMilestoneRepository(
  directory: string,
  capability?: Repository,
): Extract<MilestoneRepositoryScope, { kind: "local" }> {
  const repository = capability ?? getRepository(directory).capability;
  const observeDirectory = () => observeDirectoryIdentity(directory);
  const identity = observeDirectory();
  return {
    kind: "local",
    directory,
    repository,
    rootIsCurrent: () =>
      identity !== null &&
      repository !== null &&
      observeDirectory() === identity &&
      resolveVerifiedRepositoryRoot(repository) === directory &&
      observeDirectory() === identity,
  };
}

/** RESTとMCPで同じ起動先・現在認可から、同じロードマップの版だけを読取る。 @trace ARCH-000012 */
export async function readRepositoryMilestones(
  scope: MilestoneRepositoryScope,
  repositoryId: string,
  milestoneId: string | undefined,
  signal: AbortSignal,
) {
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  const unavailable = {
    status: "unavailable",
    reason: "milestone_unavailable",
  } as const;
  const assertActive = () => {
    if (signal.aborted) throw new BrowserPrincipalRejected();
  };
  try {
    assertActive();
    if (scope.kind === "local") {
      const { directory, repository } = scope;
      if (!repository || !scope.rootIsCurrent()) return unavailable;
      const access = observeLocalContentAccess(
        repository,
        repositoryId,
        signal,
      );
      if (access.status === "denied") return denied;
      if (access.status !== "ready" || access.ownerRoot !== directory)
        return unavailable;
      const assertReadable = () => {
        assertActive();
        if (!scope.rootIsCurrent() || !access.authorize())
          throw new Error("milestone_unavailable");
      };
      return await readRepositoryMilestoneView(
        directory,
        repositoryId,
        milestoneId,
        assertReadable,
        assertReadable,
      );
    }
    const access = await resolveSharedDevelopmentAccess(
      scope.root,
      scope.session,
      repositoryId,
      false,
      signal,
      { reuseOriginConfiguration: true },
    );
    assertActive();
    if (!access) return denied;
    const assertReadable = () => {
      assertActive();
      if (scope.session.isCurrent?.() === false)
        throw new BrowserPrincipalRejected();
      const state = access.observeBinding();
      if (state === "revoked" || state === "target_changed")
        throw new BrowserPrincipalRejected();
      if (state === "unavailable") throw new Error("milestone_unavailable");
    };
    const assertCurrent = () => {
      assertReadable();
      if (!access.authorize()) throw new Error("milestone_unavailable");
    };
    return await readRepositoryMilestoneView(
      access.ownerRoot,
      repositoryId,
      milestoneId,
      assertReadable,
      assertCurrent,
    );
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    return error instanceof BrowserPrincipalRejected ? denied : unavailable;
  }
}
