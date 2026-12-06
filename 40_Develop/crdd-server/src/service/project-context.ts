/**
 * 共有モードで現在許可されたリポジトリからPortfolioを直接読む。
 * @responsibility Host管理状態と内容Rootを分離し、MCP通信を介さず既存Ownerへ接続する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @trace ARCH-000013
 */

import type { Stats } from "node:fs";
import { lstatSync } from "node:fs";
import { lstat, open, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import type {
  AuthorizedRepository,
  FilesystemStoreRoot,
} from "@qual-lab/crdd-access-management";
import {
  createPortfolioProjection,
  type PortfolioProjection,
  type ProjectContextSource,
  parseRepositoryMilestonesMarkdown,
  parseRepositoryProjectContextMarkdown,
  parseRepositoryReleaseProjectionMarkdown,
  type RepositoryProjectContext,
  type RepositoryReleaseProjection,
  readRepositoryProjectContext,
} from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import {
  getRepository,
  type Repository,
  resolveVerifiedRepositoryRoot,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "@qual-lab/crdd-version-control";
import {
  BrowserPrincipalRejected,
  GitHostLinkRequired,
  observeAuthorizedManifest,
  resolveSharedDevelopmentAccess,
  resolveSharedRepositories,
  type SharedAccessSession,
} from "./access.ts";
import { identifyDirectory } from "./identity.ts";
import { readLocalManifestBinding } from "./repository-scope.ts";

export type ProjectContextTarget = Readonly<{
  repositoryId: string;
  projectId: string;
}>;

type ProjectPortfolioTarget = Readonly<{
  projectId?: string;
  repositoryId?: string;
}>;

/** 起動リポジトリだけのProject ContextをHTTPとMCPで共用する。 @trace ARCH-000012 */
export async function readLocalProjectPortfolio(
  repositoryRoot: string,
  signal: AbortSignal,
  target?: ProjectPortfolioTarget,
  startupIdentity?: Pick<
    RepositoryProjectContext,
    "repositoryId" | "projectId" | "repositoryRole"
  >,
): Promise<PortfolioProjection> {
  if (
    signal.aborted ||
    resolveVerifiedRepositoryRootFromWorkingDirectory(repositoryRoot) !==
      repositoryRoot
  )
    throw new Error("project_context_unavailable");
  const manifest = readLocalManifestBinding(
    repositoryRoot,
    target?.repositoryId,
    target?.projectId,
  );
  if (signal.aborted) throw new Error("project_context_unavailable");
  if (manifest.status === "target_mismatch")
    return createPortfolioProjection([]);
  let identity: Pick<
    RepositoryProjectContext,
    "repositoryId" | "projectId" | "repositoryRole"
  >;
  if (manifest.status === "ready") identity = manifest.manifest;
  else if (manifest.status === "missing" && startupIdentity) {
    if (target?.repositoryId !== startupIdentity.repositoryId)
      return createPortfolioProjection([]);
    identity = startupIdentity;
  } else {
    throw new Error("project_context_unavailable");
  }
  const read = readRepositoryProjectContext(repositoryRoot, identity);
  if (read.status !== "completed" || signal.aborted)
    throw new Error("project_context_unavailable");
  if (!manifest.isCurrent() || signal.aborted)
    throw new Error("project_context_unavailable");
  return createPortfolioProjection([
    {
      projectId: identity.projectId,
      repositoryId: identity.repositoryId,
      state: "complete",
      revision: "repository-current",
      context: read.context,
    },
  ]);
}

type ProjectListResponse = Readonly<{
  retainedAsSourceOfTruth: false;
  projects: readonly Readonly<{
    projectId: string;
    state: PortfolioProjection["projects"][number]["state"];
    sourceCount: number;
    repositoryIds: readonly string[];
    sources: readonly Readonly<
      Pick<ProjectContextSource, "repositoryId" | "state">
    >[];
  }>[];
}>;

/** ページ指定を受けたProject一覧の公開応答。 @trace ARCH-000012 */
export type ProjectPageResponse = ProjectListResponse &
  Readonly<{
    nextCursor: string | null;
    cursorInvalid: boolean;
  }>;

/** 一覧はProjectの要約だけを公開する。 @trace ARCH-000012 */
export function summarizeProjectPortfolio(
  portfolio: PortfolioProjection,
): ProjectListResponse {
  return {
    retainedAsSourceOfTruth: false as const,
    projects: portfolio.projects.map(({ projectId, state, sources }) => ({
      projectId,
      state,
      sourceCount: sources.length,
      repositoryIds: sources.map(({ repositoryId }) => repositoryId),
      sources: sources.map(({ repositoryId, state }) => ({
        repositoryId,
        state,
      })),
    })),
  };
}

/** CRDDとGitホスト双方が許可したProject Contextだけを読む。 */
export async function readSharedProjectPortfolio(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  signal: AbortSignal,
  target?: ProjectPortfolioTarget,
  options?: Readonly<{ rejectRevokedPrincipal?: true }>,
): Promise<PortfolioProjection> {
  return (
    await observeSharedProjectPortfolio(root, session, signal, target, options)
  ).portfolio;
}

/** 対象を指定した取得では、同じ認可観測に基づく操作可否も返す。 @trace ARCH-000012 */
export async function observeSharedProjectPortfolio(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  signal: AbortSignal,
  target?: ProjectPortfolioTarget,
  options?: Readonly<{ rejectRevokedPrincipal?: true; listing?: true }>,
): Promise<
  Readonly<{
    portfolio: PortfolioProjection;
    workspaceAccess?: "read" | "write";
  }>
> {
  const access = await resolveSharedRepositories(
    root,
    session,
    signal,
    target?.repositoryId,
    "read",
    {
      ...options,
      ...(target?.projectId !== undefined &&
        !options?.listing && { individual: true }),
    },
  );
  if (!access) return { portfolio: createPortfolioProjection([]) };
  const repositories =
    target?.projectId !== undefined
      ? access.repositories.filter(
          ({ manifest }) => manifest.projectId === target.projectId,
        )
      : access.repositories;
  const portfolio = readAuthorizedPortfolio(
    repositories,
    access.signal,
    access.assertDirectory,
  );
  if (
    target?.repositoryId !== undefined &&
    repositories.some(
      (repository) => observeAuthorizedManifest(repository) !== "current",
    )
  )
    throw new Error("project_context_unavailable");
  access.assertCurrent(repositories);
  const repositoryId = target?.repositoryId;
  return repositoryId &&
    repositories.some((repository) => repository.repositoryId === repositoryId)
    ? {
        portfolio,
        workspaceAccess: access.canWrite(repositoryId) ? "write" : "read",
      }
    : { portfolio };
}

/**
 * 今回の許可集合から読取り状態を保持してPortfolioを投影する。
 * @responsibility 同じ要求の認可済み集合を変えず、Domain本文だけを読む。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @input 今回AMが確認したRepository集合と所有Signal。指定時は本文直前の同一実体確認も行う。
 * @returns 認可済みの読めた本文と未確認・競合SourceのPortfolio。
 * @precondition 利用側は公開直前に同じ全集合の現在一致を確認する。
 * @postcondition 非complete Sourceに本文・Role・推測版を付けず、全体completeにしない。
 * @effect 許可済みRootの固定Context本文を読む。
 * @failure 取消・Root不成立は固定例外。文書取得・解析不能と識別情報競合は区別して保持する。
 * @invariant この投影は後続要求の認可証明ではない。
 * @boundary 今回のAM集合とDomain本文投影。
 * @security Root・Binding・資格を公開しない。
 * @concurrency AMを再取得せず同じ短命集合を使う。
 */
function readAuthorizedPortfolio(
  repositories: readonly AuthorizedRepository[],
  signal: AbortSignal,
  assertDirectory?: (repository: AuthorizedRepository) => void,
): PortfolioProjection {
  const sources: ProjectContextSource[] = [];
  for (const repository of repositories) {
    if (signal.aborted)
      throw new Error("workbench_local_portfolio_unavailable");
    assertDirectory?.(repository);
    const read = readRepositoryProjectContext(repository.root, {
      projectId: repository.manifest.projectId,
      repositoryId: repository.manifest.repositoryId,
      repositoryRole: repository.manifest.repositoryRole,
    });
    if (read.status === "blocked")
      throw new Error("workbench_local_portfolio_unavailable");
    sources.push(
      read.status === "completed"
        ? {
            projectId: repository.manifest.projectId,
            repositoryId: repository.repositoryId,
            state: "complete",
            revision: read.revision,
            context: read.context,
          }
        : {
            projectId: repository.manifest.projectId,
            repositoryId: repository.repositoryId,
            state:
              read.status === "conflicting" ? "conflicting" : "unavailable",
            revision: null,
            context: null,
          },
    );
  }
  if (signal.aborted) throw new Error("workbench_local_portfolio_unavailable");
  return createPortfolioProjection(sources);
}

const FIXED_OWNER_ARTIFACTS = Object.freeze([
  "99_Roadmap/03_Releases.md",
  "99_Roadmap/01_Roadmap.md",
  "07_Quality/01_Quality_Center.md",
] as const);

/**
 * Workbenchへ公開するOwner Artifact一件の値契約。
 *
 * @responsibility 検証済み相対Path、原文titleおよび表示分類を一つのRead Modelへ閉じる。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @shape relativePath、titleおよびcategoryを表す。
 * @invariant categoryは正本の所有責務を変更せず、Workbench内の表示先だけを決める。
 * @boundary Repository ArtifactとWorkbench Catalogの型境界。
 * @security relativePathはRepository内の通常Markdownだけを指す。
 * @compatibility 新category追加時はNavigationと全表示を再評価する。
 */
type OwnerArtifact = Readonly<{
  relativePath: string;
  title: string;
  category: "release_projection" | "project_plan" | "quality" | "relation";
  origin: "fixed" | "project_context";
  sourceSection: string | null;
}>;

/**
 * Workbench Owner Artifact Catalogの値契約。
 *
 * @responsibility Catalog全体の観測状態、検証済みArtifactおよび失敗理由を同じSnapshotへ閉じる。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @shape state、artifactsおよびreasonを表す。
 * @invariant unknownでは部分Artifactを完全Catalogとして公開しない。
 * @boundary Repository観測とWorkbench表示Modelの型境界。
 * @security artifactは検証済みRepository内相対Pathだけを保持する。
 * @compatibility availableの空配列だけが明示Relation 0件を意味する。
 */
export type OwnerArtifactCatalog = Readonly<{
  state: "available" | "unknown";
  artifacts: readonly OwnerArtifact[];
  reason: "owner_artifact_observation_failed" | null;
}>;

/**
 * Owner Relationと固定Root Artifactから読取りCatalogを構築する。
 *
 * @responsibility Project Contextで明示されたMarkdown Relationだけを検証済みRepository Fileへ解決する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @input repositoryRootと検証済みProject Context Markdownを受け取る。
 * @returns Catalog状態、全件検証済みArtifactおよび観測不能理由を返す。
 * @precondition repositoryRootは検証済みVersion Control Rootである。
 * @postcondition availableでは全PathがRepository内の通常Fileであり、titleを取得済みである。
 * @effect 固定FileとProject Contextが宣言したMarkdown FileのMetadataおよび内容を読取る。
 * @failure 一件でも越境、Link、欠落、読取り・close失敗なら部分Catalogを公開しない。
 * @invariant Project Contextにない一般Repository探索やDirectory列挙を行わない。
 * @boundary Repository FilesystemとWorkbench Documentation Catalogの境界。
 * @security 外部URL、絶対Path、親参照、Symlink／Junction越境を拒否する。
 * @concurrency 独立Artifactを並行読取りし、全件成功時だけSnapshotを公開する。
 */
export async function readOwnerArtifactCatalog(
  repositoryRoot: string,
  projectContextMarkdown: string,
  assertReadable?: () => void,
): Promise<OwnerArtifactCatalog> {
  const { artifactReferences } = parseRepositoryProjectContextMarkdown(
    projectContextMarkdown,
  );
  return observeOwnerArtifactCatalog(
    repositoryRoot,
    artifactReferences,
    assertReadable,
  );
}

/** 合成済みの参照候補を現在の実体で照合し、一覧を作る。 @trace ARCH-000005 */
async function observeOwnerArtifactCatalog(
  repositoryRoot: string,
  references: ReturnType<
    typeof parseRepositoryProjectContextMarkdown
  >["artifactReferences"],
  assertReadable?: () => void,
  assertCurrentDocumentBatch: (() => void) | undefined = assertReadable,
): Promise<OwnerArtifactCatalog> {
  const candidates = new Map<
    string,
    Readonly<{
      origin: "fixed" | "project_context";
      sourceSection: string | null;
    }>
  >();
  for (const relativePath of FIXED_OWNER_ARTIFACTS)
    candidates.set(
      relativePath,
      Object.freeze({ origin: "fixed", sourceSection: null }),
    );
  for (const reference of references)
    if (!candidates.has(reference.relativePath))
      candidates.set(reference.relativePath, {
        origin: "project_context",
        sourceSection: reference.sourceSection,
      });
  try {
    const prepared = await Promise.allSettled(
      [...candidates.entries()]
        .sort()
        .map(async ([relativePath, relation]) => ({
          relativePath,
          relation,
          file: await prepareOwnerArtifact(repositoryRoot, relativePath),
        })),
    );
    if (prepared.some((entry) => entry.status === "rejected"))
      throw new Error("workbench_owner_artifact_observation_failed");
    assertCurrentDocumentBatch?.();
    const observed = await Promise.allSettled(
      prepared.map(async (entry) => {
        if (entry.status !== "fulfilled") throw entry.reason;
        const { relativePath, relation, file } = entry.value;
        const markdown = await readOwnerArtifactForCatalog(file);
        return Object.freeze({
          relativePath,
          title: extractTitle(markdown, relativePath),
          origin: relation.origin,
          sourceSection: relation.sourceSection,
          category:
            relativePath === FIXED_OWNER_ARTIFACTS[0]
              ? ("release_projection" as const)
              : relativePath === FIXED_OWNER_ARTIFACTS[1]
                ? ("project_plan" as const)
                : relativePath === FIXED_OWNER_ARTIFACTS[2]
                  ? ("quality" as const)
                  : ("relation" as const),
        });
      }),
    );
    const artifacts = observed.map((entry) => {
      if (entry.status !== "fulfilled") throw entry.reason;
      return entry.value;
    });
    return Object.freeze({
      state: "available",
      artifacts: Object.freeze(artifacts),
      reason: null,
    });
  } catch {
    return Object.freeze({
      state: "unknown",
      artifacts: Object.freeze([]),
      reason: "owner_artifact_observation_failed",
    });
  }
}

/**
 * Catalogで許可済みのOwner Artifact本文を読取る。
 *
 * @responsibility Browser要求Pathを同じRootから検査したCatalogへ照合してから原文を取得する。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @input repositoryRoot、Catalogおよび要求された相対Pathを受け取る。
 * @returns 許可済みMarkdown本文、未許可または観測不能ではnullを返す。
 * @precondition catalogは同じrepositoryRootから作成されている。
 * @postcondition 非null結果はCatalogに存在する通常Markdown Fileの現在本文である。
 * @effect 許可済みFile一件のMetadataと内容を読取る。
 * @failure Catalog外、変更後越境、Link、欠落または読取り失敗をnullで拒否する。
 * @invariant URL入力だけで新しいFilesystem Authorityを作らない。
 * @boundary localhost Document RouteとRepository Filesystemの境界。
 * @security exact Catalog membershipと実Path境界を再確認する。
 * @concurrency Requestごとの読取りだけを所有する。
 */
export async function readOwnerArtifact(
  repositoryRoot: string,
  catalog: OwnerArtifactCatalog,
  relativePath: string,
  assertReadable?: () => void,
): Promise<string | null> {
  if (
    catalog.state !== "available" ||
    !catalog.artifacts.some(
      (artifact) => artifact.relativePath === relativePath,
    )
  )
    return null;
  return await readVerifiedOwnerArtifact(
    repositoryRoot,
    relativePath,
    assertReadable,
  ).catch(() => null);
}

/**
 * 安定CHG IDから固定Canonical Pathの変更正本を読取る。
 *
 * @responsibility Topic／Meeting Relation Navigationを任意Path入力へ変えず、CHG正本へ接続する。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @input repositoryRootと未信頼なCHG ID候補を受け取る。
 * @returns 同じRepository内の検証済みCHG Markdown、形式不正・欠落・観測失敗ではnullを返す。
 * @precondition repositoryRootは検証済みVersion Control Rootである。
 * @postcondition 非null結果は`99_Roadmap/Changes/<CHG-ID>/change.md`だけから得る。
 * @effect 固定Path一件のMetadata、実Pathおよび内容を読取る。
 * @failure ID不正、Link、越境、欠落または読取り失敗をnullで拒否する。
 * @invariant BrowserからFilesystem Pathを受け取らない。
 * @boundary Topic／Meeting RelationとRoadmap Change正本の読取り境界。
 * @security 六桁CHG IDを固定Pathへ変換し、一般Repository探索を行わない。
 * @concurrency Requestごとの独立読取りだけを所有する。
 */
async function readChangeArtifact(
  repositoryRoot: string,
  changeId: string,
  assertReadable?: () => void,
): Promise<string | null> {
  if (!recordIdPatterns.change.test(changeId)) return null;
  return await readVerifiedOwnerArtifact(
    repositoryRoot,
    `99_Roadmap/Changes/${changeId}/change.md`,
    assertReadable,
  ).catch(() => null);
}

/**
 * Repository内の通常Markdown Fileを検証して全文読取る。
 *
 * @responsibility 相対Path、通常File、実Path境界を再検証し、一覧の実体照合と本文取得を所有する。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @input repositoryRoot、相対Path、一覧用見出しだけを取得するかを受け取る。
 * @returns 検証済みMarkdown本文を返す。
 * @precondition repositoryRootは検証済みVersion Control Rootである。
 * @postcondition 文書の容量だけでは本文・見出しを拒否又は切り詰めない。
 * @effect File Metadata、実Pathおよび内容を読取る。
 * @failure 不正Path、Link、越境、欠落または読取り失敗を例外で拒否する。
 * @invariant Directory列挙、外部Path探索またはFile変更を行わない。
 * @boundary Repository FilesystemとWorkbench Read Modelの境界。
 * @security 一覧は開いた実体と読取り前後を照合する。本文を操作許可として使用しない。
 * @concurrency 一Fileの独立した読取りだけを所有する。
 */
async function readVerifiedOwnerArtifact(
  repositoryRoot: string,
  relativePath: string,
  assertReadable?: () => void,
): Promise<string> {
  const { fileReal } = await prepareOwnerArtifact(repositoryRoot, relativePath);
  assertReadable?.();
  return readFile(fileReal, "utf8");
}

type OwnerArtifactFile = Readonly<{
  absolutePath: string;
  fileReal: string;
  metadata: Stats;
}>;

/** 本文を開かず、同じ読取りバッチに結び付ける実体を確認する。 */
async function prepareOwnerArtifact(
  repositoryRoot: string,
  relativePath: string,
): Promise<OwnerArtifactFile> {
  if (
    relativePath.length === 0 ||
    !relativePath.endsWith(".md") ||
    relativePath.includes("\\") ||
    path.posix.isAbsolute(relativePath) ||
    relativePath
      .split("/")
      .some((segment) => segment === ".." || segment === "")
  )
    throw new Error("workbench_owner_artifact_path_invalid");
  const rootReal = await realpath(repositoryRoot);
  const absolutePath = path.resolve(repositoryRoot, ...relativePath.split("/"));
  const fileLstat = await lstat(absolutePath);
  if (!fileLstat.isFile() || fileLstat.isSymbolicLink())
    throw new Error("workbench_owner_artifact_not_regular");
  const fileReal = await realpath(absolutePath);
  const relativeReal = path.relative(rootReal, fileReal);
  if (
    relativeReal === "" ||
    relativeReal === ".." ||
    relativeReal.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeReal)
  )
    throw new Error("workbench_owner_artifact_boundary_invalid");
  const metadata = await stat(fileReal);
  if (!metadata.isFile())
    throw new Error("workbench_owner_artifact_not_regular");
  return { absolutePath, fileReal, metadata };
}

/** 受付済みの実体だけを読み、終了後に同一性を照合する。 */
async function readOwnerArtifactForCatalog({
  absolutePath,
  fileReal,
  metadata,
}: OwnerArtifactFile) {
  const handle = await open(fileReal, "r");
  try {
    const before = await handle.stat();
    if (
      !before.isFile() ||
      before.dev !== metadata.dev ||
      before.ino !== metadata.ino ||
      before.size !== metadata.size
    )
      throw new Error("workbench_owner_artifact_changed");
    const bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const read = await handle.read(
        bytes,
        offset,
        bytes.length - offset,
        offset,
      );
      if (read.bytesRead === 0)
        throw new Error("workbench_owner_artifact_read_incomplete");
      offset += read.bytesRead;
    }
    const after = await handle.stat();
    const current = await lstat(fileReal);
    if (
      !after.isFile() ||
      !current.isFile() ||
      current.isSymbolicLink() ||
      [after, current].some(
        (value) =>
          value.dev !== before.dev ||
          value.ino !== before.ino ||
          value.size !== before.size ||
          value.mtimeMs !== before.mtimeMs ||
          value.ctimeMs !== before.ctimeMs,
      ) ||
      (await realpath(absolutePath)) !== fileReal
    )
      throw new Error("workbench_owner_artifact_changed");
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } finally {
    await handle.close();
  }
}

/**
 * 観測したMarkdown範囲内の第一H1を表示名へ変換する。
 *
 * @responsibility 文書全体の第一H1をtitleとし、見出しがなければ相対Pathへ戻す。
 * @trace ARCH-000016
 * @input markdown本文と検証済みrelativePathを受け取る。
 * @returns 空でない表示名を返す。
 * @precondition relativePathはCatalog検証済みである。
 * @postcondition H1の内容順を変えず、存在しないtitleを推測しない。
 * @effect N/A: 入力文字列だけを変換する。
 * @failure H1欠落をPath表示へ安全に縮退する。
 * @invariant H2以下をtitleとして採用しない。
 * @boundary Markdown本文とWorkbench表示名の境界。
 * @security titleをHTMLとして信頼せず、BrowserのText escapingを使用する。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function extractTitle(markdown: string, relativePath: string): string {
  const title = markdown
    .split(/\r?\n/u)
    .find((line) => /^#\s+\S/u.test(line))
    ?.replace(/^#\s+/u, "")
    .trim();
  return title === undefined || title.length === 0 ? relativePath : title;
}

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
export async function readRepositoryReleasePlan(
  repositoryRoot: string,
  assertReadable?: () => void,
): Promise<ProjectPlanObservation> {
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

/** 認可済みリポジトリの版一覧または指定版を、REST・MCP共通の結果にする。 */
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
      : readRepositoryReleasePlan(repositoryRoot, assertReadable),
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
      plan: current && plan?.projection?.targetVersion === id ? plan : null,
    },
  } as const;
}

export type MilestoneRepositoryScope =
  | Readonly<{ kind: "local"; directory: string; rootIsCurrent: () => boolean }>
  | Readonly<{
      kind: "shared";
      root: FilesystemStoreRoot;
      session: SharedAccessSession;
    }>;

/** 単体の版照会をServer起動時の実リポジトリに固定する。 @trace ARCH-000012 */
export function bindLocalMilestoneRepository(
  directory: string,
  capability?: Repository,
): Extract<MilestoneRepositoryScope, { kind: "local" }> {
  const repository = capability ?? getRepository(directory).capability;
  const observeDirectory = () => {
    try {
      return identifyDirectory(lstatSync(directory, { bigint: true }));
    } catch {
      return null;
    }
  };
  const identity = observeDirectory();
  return {
    kind: "local",
    directory,
    rootIsCurrent: () =>
      identity !== null &&
      repository !== null &&
      observeDirectory() === identity &&
      resolveVerifiedRepositoryRoot(repository) === directory &&
      observeDirectory() === identity,
  };
}

/** RESTとMCPで同じ起動先・現在認可から、同じロードマップの版だけを読取る。 @trace ARCH-000012 */
export async function readAuthorizedRepositoryMilestone(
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
      const { directory } = scope;
      const assertReadable = () => {
        assertActive();
        if (!scope.rootIsCurrent()) throw new Error("milestone_unavailable");
      };
      assertReadable();
      const binding = readLocalManifestBinding(directory, repositoryId);
      if (binding.status === "target_mismatch") return denied;
      if (binding.status !== "ready" && binding.status !== "missing")
        return unavailable;
      const observeFallbackId = async () =>
        parseProjectContextDocument(
          await readVerifiedOwnerArtifact(
            directory,
            "PROJECT_CONTEXT.md",
            assertReadable,
          ),
        ).repositoryId;
      if (
        binding.status === "missing" &&
        (await observeFallbackId()) !== repositoryId
      )
        return denied;
      const assertCurrent = async () => {
        assertReadable();
        if (
          binding.status === "missing" &&
          (await observeFallbackId()) !== repositoryId
        )
          throw new BrowserPrincipalRejected();
        assertReadable();
        if (!binding.isCurrent()) throw new Error("milestone_unavailable");
      };
      return await readRepositoryMilestoneView(
        directory,
        repositoryId,
        milestoneId,
        assertReadable,
        assertCurrent,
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

function parseProjectContextDocument(markdown: string) {
  const intake = parseRepositoryProjectContextMarkdown(markdown);
  if (intake.result === null)
    throw new Error(
      intake.issues.find(
        ({ kind }) =>
          kind === "artifact.project-context.projection-model-invalid",
      )?.reason ?? "project_context_scene_invalid",
    );
  return intake.result;
}

/** 起動先の文脈だけを読み、計画・品質・Gitの投影は取得しない。 @trace ARCH-000012 */
export async function readLocalProjectContextDocument(repositoryRoot: string) {
  const markdown = await readFile(
    path.join(repositoryRoot, "PROJECT_CONTEXT.md"),
    "utf8",
  );
  return parseProjectContextDocument(markdown);
}

type ArtifactSelection = Readonly<{
  kind: "change" | "owner";
  identity: string;
}>;

/**
 * 本文の種別と識別子を観測前に検査する。
 * @responsibility 種別ごとのID／Pathと今回Repository選択を分離する。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @input リソースで確定した種別と、受信した識別子。
 * @returns 読取り対象。形式不正では返さない。
 * @precondition HTTP側は経路・クエリの重複と余剰を検査済みである。
 * @postcondition 越境入力をReaderへ渡さない。
 * @effect N/A: 同期値検査。
 * @failure 不正Queryは固定例外。
 * @invariant URL入力を認可または物理Rootへ変換しない。
 * @boundary HTTP Queryと用途限定Reader。
 * @security 外部URL・絶対Path・親参照を拒否する。
 * @concurrency N/A: 要求内の同期検査。
 */
export function readArtifactSelection(
  kind: ArtifactSelection["kind"],
  identity: string,
): ArtifactSelection {
  if (
    kind === "change"
      ? !recordIdPatterns.change.test(identity)
      : identity.length === 0 ||
        !identity.endsWith(".md") ||
        identity.startsWith("/") ||
        identity.includes("\\") ||
        identity.includes("\0") ||
        /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(identity) ||
        identity
          .split("/")
          .some((part) => part === ".." || part === "." || part === "")
  )
    throw new Error("workbench_artifact_input_invalid");
  return Object.freeze({ kind, identity });
}

/**
 * 認可済みのRepositoryで選択した本文を一度読む。
 * @responsibility 本文の種別を振り分け、欠測をnullのまま返す。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @boundary 呼出し元が対象を認可し、読取り後の取消・再認可とHTTP応答を所有する。
 */
export function readArtifactMarkdown(
  repositoryRoot: string,
  selection: ArtifactSelection,
  catalog: OwnerArtifactCatalog | null,
  assertReadable?: () => void,
): Promise<string | null> {
  return selection.kind === "change"
    ? readChangeArtifact(repositoryRoot, selection.identity, assertReadable)
    : catalog
      ? readOwnerArtifact(
          repositoryRoot,
          catalog,
          selection.identity,
          assertReadable,
        )
      : Promise.resolve(null);
}

/** 共有の成果物要求では、画面全体を読まず固定Contextから本文の公開候補を決める。 @trace ARCH-000016 */
export async function readAuthorizedOwnerArtifactCatalog(
  repositoryRoot: string,
  expected: Pick<
    RepositoryProjectContext,
    "projectId" | "repositoryId" | "repositoryRole"
  >,
  assertReadable: () => void,
): Promise<OwnerArtifactCatalog> {
  const source = await readVerifiedOwnerArtifact(
    repositoryRoot,
    "PROJECT_CONTEXT.md",
    assertReadable,
  );
  const { result, artifactReferences } =
    parseRepositoryProjectContextMarkdown(source);
  if (
    result === null ||
    result.projectId !== expected.projectId ||
    result.repositoryId !== expected.repositoryId ||
    result.repositoryRole !== expected.repositoryRole
  )
    throw new Error("artifact_access_unavailable");
  return observeOwnerArtifactCatalog(
    repositoryRoot,
    artifactReferences,
    assertReadable,
  );
}

/**
 * Portfolio継続位置を同じ検索・状態条件へ結合する。
 * @responsibility 検索条件と最後のProject IDの組を保持する。
 * @trace ARCH-000012
 * @shape 検索文字・状態・最後のProject IDの三要素。
 * @invariant Cursorだけで認可集合や観測範囲を拡張しない。
 * @boundary 要求QueryとPortfolio表示ページ。
 * @security 非Authorityの継続位置であり、Rootや資格を含めない。
 * @compatibility base64url Cursorは画面URL内だけで使う。検索とRepository範囲を結合する。
 */
type PortfolioCursor = readonly [string, string, string, string];

/**
 * 許可済みPortfolioを同じ検索条件の指定件数へ閉じる。
 * @responsibility 検索・状態条件と継続位置を相関し、未知Cursorを先頭ページへ補完しない。
 * @trace ARCH-000012
 * @input 認可済みPortfolio、検索文字・状態・Cursor・対象Repository・ページ件数。
 * @returns 有界Portfolio、次Cursor、不正Cursorの明示状態。
 * @precondition 入力Portfolioの認可と観測は呼出し側Ownerが完了している。
 * @postcondition 表示件数は指定以下で、次Cursorは同じ検索・状態・Repository範囲へ結合する。
 * @effect N/A: 同期の絞込みと不変値生成。
 * @failure 不正CursorはcursorInvalidと空の当該ページとして返し、正常ページへ丸めない。
 * @invariant Source・不完全性を維持する。
 * @boundary Domain投影と表示用ページ。
 * @security Cursorは表示継続位置であり、Repository認可や物理Rootを表さない。
 * @concurrency N/A: 当該要求の投影だけを同期処理する。
 */
export function createPortfolioPage(
  portfolio: PortfolioProjection,
  query: Readonly<{
    query: string;
    state: string;
    cursor: string;
    repositoryId?: string;
  }>,
  limit = 20,
): Readonly<{
  portfolio: PortfolioProjection;
  nextCursor: string | null;
  cursorInvalid: boolean;
}> {
  const normalizedQuery = query.query.toLocaleLowerCase("ja-JP");
  const filtered = portfolio.projects.filter(
    (project) =>
      (normalizedQuery.length === 0 ||
        project.projectId
          .toLocaleLowerCase("ja-JP")
          .includes(normalizedQuery)) &&
      (query.state.length === 0 || project.state === query.state),
  );
  let cursor: PortfolioCursor | null = null;
  let cursorInvalid = false;
  if (query.cursor.length > 0) {
    try {
      const value: unknown = JSON.parse(
        Buffer.from(query.cursor, "base64url").toString("utf8"),
      );
      if (
        !Array.isArray(value) ||
        value.length !== 4 ||
        !value.every((entry) => typeof entry === "string")
      )
        cursorInvalid = true;
      else {
        const decoded = value as string[];
        if (
          decoded[0] !== query.query ||
          decoded[1] !== query.state ||
          decoded[2] !== (query.repositoryId ?? "") ||
          decoded[3] === undefined ||
          decoded[3].length === 0
        )
          cursorInvalid = true;
        else cursor = Object.freeze(decoded) as PortfolioCursor;
      }
    } catch {
      cursorInvalid = true;
    }
  }
  const start =
    cursor === null
      ? 0
      : filtered.findIndex((project) => project.projectId === cursor?.[3]) + 1;
  if (cursor !== null && start === 0) cursorInvalid = true;
  const projects = cursorInvalid ? [] : filtered.slice(start, start + limit);
  const last = projects.at(-1);
  const nextCursor =
    !cursorInvalid &&
    last !== undefined &&
    start + projects.length < filtered.length
      ? Buffer.from(
          JSON.stringify([
            query.query,
            query.state,
            query.repositoryId ?? "",
            last.projectId,
          ]),
          "utf8",
        ).toString("base64url")
      : null;
  return Object.freeze({
    portfolio: Object.freeze({
      ...portfolio,
      projects: Object.freeze(projects),
    }),
    nextCursor,
    cursorInvalid,
  });
}

/**
 * Workbenchが観測したCurrent Release Projectionを定義する。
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
export type ProjectPlanObservation = Readonly<{
  state: "available" | "not_configured" | "unknown";
  projection: RepositoryReleaseProjection | null;
  reason: "release_projection_invalid" | "observation_failed" | null;
}>;

/**
 * 許可済みPortfolioの一ProjectをSource別に表示するRead Model。
 * @responsibility Project Detailの開示済み値だけを運ぶ。
 * @trace ARCH-000012
 * @shape contract、viewおよびprojectで構成する。
 * @invariant viewはproject-detailである。
 * @boundary Federated PortfolioとProject Detail ScreenのJSON境界。
 * @security Principalに開示されたProject値だけを含む。
 * @compatibility contract `crdd/workbench/view/v1`のproject-detail variantである。
 */
export type ProjectDetailResponse = Readonly<{
  contract: "crdd/workbench/view/v1";
  view: "project-detail";
  project: PortfolioProjection["projects"][number];
}>;

/**
 * 選択RepositoryのOwner成果物原文を表示する閉Model。
 * @responsibility 正本本文と論理出所、戻り先の選択を搬送する。
 * @trace ARCH-000012
 * @trace ARCH-000016
 * @shape repositoryIdは出所、selectedRepositoryIdは共有選択または単体のnull、artifactはkind／identity／markdown。
 * @invariant 共有選択は出所IDと一致し、本文は原文のまま。
 * @boundary 既存ReaderとBrowserのtext表示。
 * @security Root・資格・HTML実行情報を含めない。
 * @compatibility Client Model revision 1のartifact variant。
 */
export type ArtifactViewResponse = Readonly<{
  contract: "crdd/workbench/view/v1";
  view: "artifact";
  repositoryId: string;
  selectedRepositoryId: string | null;
  artifact: Readonly<{
    kind: "change" | "owner";
    identity: string;
    markdown: string;
  }>;
}>;
