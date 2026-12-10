/**
 * RESTとMCPを既存のアクセス管理へ接続する。
 * @packageDocumentation
 * @responsibility アクセス管理操作と現在許可されたRepositoryの実体を接続する。認可の判断・保存はAccess Managementが所有する。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @trace ARCH-000017
 * @boundary 通信受付の当該要求とAccess Management・Version Control。
 */
import { createHash, randomBytes } from "node:crypto";
import {
  type AccountAccessPrincipal,
  type AuthorizedRepository,
  type CurrentAccessOutcome,
  checkSharedRepositoryRegistration,
  type FilesystemStoreRoot,
  type ManagementOperationOutcome,
  type ManagementReadOutcome,
  observeSharedExecutionBinding,
  readCurrentAccess,
  readSharedAccessCandidates,
  registerRepository,
  registerUser,
  renewInvitation,
  resolveSharedAccessCollection,
  resolveSharedAccessDirectories,
  type SharedRepositoryCandidate,
  unregisterRepository,
  updateUserName,
  updateUserRole,
} from "@qual-lab/crdd-access-management";
import { readRepositoryManifest } from "@qual-lab/crdd-configuration-model";
import { readExecutionStorageBinding } from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  readOriginHttpsRemote,
} from "@qual-lab/crdd-version-control";
import type {
  GitHostCommitIdentity,
  GitHostRuntime,
  ReadGitHost,
} from "../git-host/host.ts";
import { UUID_V4_SOURCE } from "../transport/parse-json.ts";
import {
  deriveWorkObservationBinding,
  type RepositoryScope,
  readDirectoryIdentity,
} from "../service/scope.ts";
import type { PublicLoginProvider } from "./login.ts";

const accountSubject = new RegExp(
  `^(${UUID_V4_SOURCE}):(${UUID_V4_SOURCE})$`,
  "u",
);

/** MCP主体の結合を読み取る。発行、トークン照会、認可は行わない。 @trace ARCH-000012 */
export function readMcpAccountSubject(subject: string) {
  const fields = accountSubject.exec(subject);
  return fields?.[1] && fields[2]
    ? {
        userId: fields[1],
        accountBindingId: fields[2],
      }
    : null;
}

/** HTTP／MCPの受付が、要求の主体と対象ホストに対応する連携を確定する。 */
export type SharedAccessSession = Readonly<{
  principal: AccountAccessPrincipal;
  repositoryScope: RepositoryScope;
  browserSessionKey?: object;
  readGitHost: ReadGitHost;
  readHostToken: (host: string) => string | null;
  readHostCommitIdentity?: (host: string) => GitHostCommitIdentity | null;
  readHostReference?: (host: string) => string | null;
  isCurrent?: () => boolean;
  observeClient?: (
    signal: AbortSignal,
  ) => Promise<"current" | "revoked" | "unavailable">;
  openExecution?: (host: string) => SharedExecutionClientAccess | null;
}>;

export type SharedExecutionClientAccess = Readonly<{
  accountId: string;
  observePermission: NonNullable<GitHostRuntime["observePermission"]>;
  close?: () => void;
  revocationSignal?: AbortSignal;
}>;

/** 認可済みの共有Git送信にだけ渡せる、要求内で有効な本人資格。 */
export type SharedPublicationCredential = Readonly<{
  address: string;
  readAccessToken: () => string | null;
}>;

type ReadBoundHostValue<Value> = (host: string, reference: string) => Value;

/** 受付ごとの確定済み連携から、共有操作の要求用接続を構成する。 @trace ARCH-000012 */
export function createSharedAccessSession(
  context: Pick<
    SharedAccessSession,
    | "principal"
    | "repositoryScope"
    | "browserSessionKey"
    | "readGitHost"
    | "observeClient"
  > & {
    isCurrent: () => boolean;
    readReference: (host: string) => string | null | undefined;
    readToken: ReadBoundHostValue<string | null>;
    readCommitIdentity?: ReadBoundHostValue<GitHostCommitIdentity | null>;
    open?: ReadBoundHostValue<SharedExecutionClientAccess | null>;
  },
): SharedAccessSession {
  const { readReference, readToken, readCommitIdentity, open, ...session } =
    context;
  const currentReference = (host: string) =>
    session.isCurrent() ? readReference(host) : null;
  return {
    ...session,
    readHostToken(host) {
      const reference = currentReference(host);
      return reference ? readToken(host, reference) : null;
    },
    ...(readCommitIdentity && {
      readHostCommitIdentity(host: string) {
        const reference = currentReference(host);
        return reference ? readCommitIdentity(host, reference) : null;
      },
    }),
    ...(session.browserSessionKey !== undefined && {
      readHostReference(host: string) {
        const reference = currentReference(host);
        return reference && readToken(host, reference) !== null
          ? reference
          : null;
      },
    }),
    ...(open && {
      openExecution(host: string) {
        const reference = currentReference(host);
        return reference ? open(host, reference) : null;
      },
    }),
  };
}

/** 受付時のManifestと比較し、差し替えと観測不能を区別する。 */
export function observeAuthorizedManifest(
  target: Pick<AuthorizedRepository, "root" | "manifest">,
  expected = JSON.stringify(target.manifest),
): "current" | "target_changed" | "unavailable" {
  const fresh = readRepositoryManifest(target.root);
  if (fresh.status !== "ready") return "unavailable";
  return JSON.stringify(fresh.manifest) === expected
    ? "current"
    : "target_changed";
}

function observeSharedRepositoryDirectory(
  root: string,
  host: GitHostRuntime,
  expectedName: string,
  repositoryScope: RepositoryScope,
  captureOriginConfiguration: boolean,
  readAdmittedOrigin?: () => string | null,
) {
  const initial = readDirectoryIdentity(root);
  if (initial === null) return null;
  const sameDirectory = () => {
    const fresh = readDirectoryIdentity(root);
    return repositoryScope(root) && fresh === initial;
  };
  const location = getRepository(root);
  if (location.status !== "completed") return null;
  const readConfiguredOrigin = () => {
    if (!repositoryScope(root)) return null;
    const remote = readOriginHttpsRemote(location.capability);
    return remote && sameDirectory() ? remote : null;
  };
  const readOrigin = () => {
    const remote = readConfiguredOrigin();
    return remote && host.readRepositoryName(remote) === expectedName
      ? remote
      : null;
  };
  const captureOrigin = () =>
    captureOriginConfiguration && repositoryScope(root)
      ? readOriginHttpsRemote(location.capability, {
          captureConfiguration: true,
        })
      : null;
  const admittedAddress = readAdmittedOrigin?.() ?? null;
  if (readAdmittedOrigin && admittedAddress === null) return null;
  let captured =
    readAdmittedOrigin && admittedAddress !== null
      ? {
          address: admittedAddress,
          configurationIsCurrent: () =>
            readAdmittedOrigin() === admittedAddress,
        }
      : captureOrigin();
  const matchesOrigin = (address: string) =>
    sameDirectory() && host.readRepositoryName(address) === expectedName;
  const matched = captured
    ? matchesOrigin(captured.address)
    : readOrigin() !== null;
  const readCaptured = (snapshot: typeof captured) =>
    snapshot?.configurationIsCurrent() === true && sameDirectory()
      ? snapshot.address
      : null;
  return matched
    ? {
        sameDirectory,
        readOrigin,
        readConfiguredOrigin,
        readCapturedOrigin: () => readCaptured(captured),
        bindCapturedOrigin() {
          const snapshot = captured;
          return () => readCaptured(snapshot);
        },
        recheckOrigin() {
          if (captured?.configurationIsCurrent() === true)
            return sameDirectory();
          const current = captureOrigin();
          if (!current) return readOrigin() !== null;
          if (!matchesOrigin(current.address)) return false;
          captured = current;
          return true;
        },
      }
    : null;
}

/** 同じ要求内で使う、現在のリポジトリ認可と公開前の再照合。 @trace ARCH-000012 */
export interface SharedRepositoryAccess {
  readonly repositories: readonly AuthorizedRepository[];
  readonly signal: AbortSignal;
  readonly requestObservationIsCurrent: () => boolean;
  readonly hostCredentialIsCurrent: (host: string) => boolean;
  readonly canWrite: (repositoryId: string) => boolean;
  readonly sameDirectory: (repository: AuthorizedRepository) => boolean;
  readonly readConfiguredOrigin: (
    repository: AuthorizedRepository,
  ) => string | null;
  readonly readCapturedOrigin?: (
    repository: AuthorizedRepository,
  ) => string | null;
  readonly bindCapturedOrigin?: (
    repository: AuthorizedRepository,
  ) => () => string | null;
  readonly readAuthorizedOrigin: (
    repository: AuthorizedRepository,
  ) => string | null;
  readonly assertDirectory: (repository: AuthorizedRepository) => void;
  readonly assertCurrent: (
    repositories: readonly AuthorizedRepository[],
    reuseOriginConfiguration?: boolean,
  ) => void;
}

/** 現在の本人の拒否を登録の空集合と区別する。 */
export class BrowserPrincipalRejected extends Error {}

/** 対象IDや登録状態とは独立した、現在の本人のGitホスト連携不足。 */
export class GitHostLinkRequired extends Error {
  readonly reason = "git_host_link_required" as const;
}

const configuredGitHost = "github.com";

/** v0.22の共有Gitホスト。対象を読まず、現在の本人に連携がない時だけ理由を確定する。 */
export function readSharedGitHostLink(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  signal: AbortSignal,
): string | null | undefined {
  if (!session.readGitHost(configuredGitHost)) return undefined;
  const token = session.readHostToken(configuredGitHost);
  if (
    token === null &&
    !signal.aborted &&
    session.principal.expiresAt > Date.now() &&
    session.isCurrent?.() !== false
  ) {
    const actor = readCurrentAccess(root, session.principal);
    if (signal.aborted) throw new Error("hosted_repository_access_unavailable");
    if (
      actor.status === "completed" &&
      session.principal.expiresAt > Date.now() &&
      session.isCurrent?.() !== false
    )
      throw new GitHostLinkRequired();
    // 失効や認可ストアの不明は呼出し元の従来の経路で分類する。
  }
  return token;
}

/** 外部ホスト認可を、同じ要求の実ディレクトリと公開前確認へ結ぶ。 */
export async function resolveSharedRepositories(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  signal: AbortSignal,
  repositoryId?: string,
  operation: "read" | "write" = "read",
  options?: Readonly<{
    allowUnrelatedRevision?: true;
    captureOriginConfiguration?: true;
    readAdmittedOrigin?: () => string | null;
    rejectRevokedPrincipal?: true;
    listing?: true;
    individual?: true;
  }>,
): Promise<SharedRepositoryAccess | null> {
  if (signal.aborted) throw new Error("hosted_repository_access_unavailable");
  if (operation !== "read" && repositoryId === undefined)
    throw new Error("hosted_repository_access_unavailable");
  const githubToken =
    (repositoryId !== undefined || options?.individual) && !options?.listing
      ? readSharedGitHostLink(root, session, signal)
      : undefined;
  const targetOnly =
    options?.allowUnrelatedRevision === true &&
    repositoryId !== undefined &&
    operation !== "read";
  const observationTimeMs = 10_000;
  const expiresAt = performance.now() + observationTimeMs;
  const observationTimeout = AbortSignal.timeout(observationTimeMs);
  const deadline = AbortSignal.any([signal, observationTimeout]);
  const before = readSharedAccessCandidates(root, session.principal);
  if (before.status === "unavailable" || deadline.aborted)
    throw new Error("hosted_repository_access_unavailable");
  if (before.status === "revoked") {
    if (options?.rejectRevokedPrincipal) throw new BrowserPrincipalRejected();
    return null;
  }
  // 同期GitやAMの確認中はabort通知が遅れるため、経過時刻も確認する。
  const requestObservationIsCurrent = () =>
    !observationTimeout.aborted && performance.now() < expiresAt;
  const withinDeadline = () => !signal.aborted && requestObservationIsCurrent();
  const credentials = new Map<string, string>();
  const observations = new Map<string, GitHostRuntime["observeAccess"]>();
  const hostCredentialIsCurrent = (host: string) => {
    const token = credentials.get(host);
    return (
      token !== undefined &&
      session.isCurrent?.() !== false &&
      session.readHostToken(host) === token
    );
  };
  const sessionCurrent = () =>
    withinDeadline() &&
    principalIsCurrent() &&
    [...credentials.keys()].every(hostCredentialIsCurrent) &&
    withinDeadline();
  function principalIsCurrent() {
    const current = session.isCurrent?.() !== false;
    if (!current && options?.rejectRevokedPrincipal)
      throw new BrowserPrincipalRejected();
    return current;
  }
  const expected = targetOnly
    ? JSON.stringify(
        before.candidates.find((entry) => entry.repositoryId === repositoryId),
      )
    : undefined;
  const accessCurrent = () => {
    if (!sessionCurrent()) return false;
    const fresh = readSharedAccessCandidates(root, session.principal);
    if (fresh.status === "revoked" && options?.rejectRevokedPrincipal)
      throw new BrowserPrincipalRejected();
    return (
      fresh.status === "current" &&
      (targetOnly
        ? JSON.stringify(
            fresh.candidates.find(
              (entry) => entry.repositoryId === repositoryId,
            ),
          ) === expected
        : fresh.managementRevision === before.managementRevision) &&
      sessionCurrent()
    );
  };
  let firstObservation = true;
  let principalRejectedDuringHostRead = false;
  const beforeHostRequest = () => {
    try {
      if (!firstObservation) return accessCurrent();
      firstObservation = false;
      return sessionCurrent();
    } catch (error) {
      if (!(error instanceof BrowserPrincipalRejected)) throw error;
      principalRejectedDuringHostRead = true;
      return false;
    }
  };
  const checked: SharedRepositoryCandidate[] = [];
  const remoteIdentities = new Map<
    string,
    { host: GitHostRuntime; name: string }
  >();
  const writable = new Set<string>();
  for (const candidate of before.candidates) {
    const reference = candidate.hostedRepository;
    if (repositoryId !== undefined && candidate.repositoryId !== repositoryId)
      continue;
    const host = session.readGitHost(reference.host);
    if (!host?.acceptsReference(reference)) continue;
    const recorded = credentials.get(reference.host);
    const token =
      recorded ??
      (reference.host === configuredGitHost && githubToken !== undefined
        ? githubToken
        : session.readHostToken(reference.host));
    if (!token) continue;
    if (recorded === undefined) credentials.set(reference.host, token);
    let observe = observations.get(reference.host);
    if (!observe) {
      observe = host.createAccessObservation?.(token) ?? host.observeAccess;
      observations.set(reference.host, observe);
    }
    const observed = await observe({
      reference,
      userAccessToken: token,
      signal: deadline,
      isCurrent: beforeHostRequest,
    });
    if (principalRejectedDuringHostRead) throw new BrowserPrincipalRejected();
    if (observed.status === "unavailable")
      throw new Error("hosted_repository_access_unavailable");
    if (
      observed.status !== "allowed" ||
      (operation === "write" && !observed.write)
    )
      continue;
    if (!observed.name) throw new Error("hosted_repository_access_unavailable");
    checked.push(candidate);
    remoteIdentities.set(candidate.repositoryId, {
      host,
      name: observed.name,
    });
    if (observed.write) writable.add(candidate.repositoryId);
  }
  if (!credentials.size) return null;
  if (!sessionCurrent())
    throw new Error("hosted_repository_access_unavailable");
  if (!checked.length) {
    if (!accessCurrent())
      throw new Error("hosted_repository_access_unavailable");
    return null;
  }
  const verified: Parameters<typeof resolveSharedAccessCollection>[2] = {
    managementRevision: before.managementRevision,
    candidates: checked,
    ...(targetOnly && { allowUnrelatedRevision: true as const }),
  };
  const directories = resolveSharedAccessDirectories(
    root,
    session.principal,
    verified,
  );
  if (!directories) throw new Error("hosted_repository_access_unavailable");
  const local = new Map<
    string,
    NonNullable<ReturnType<typeof observeSharedRepositoryDirectory>>
  >();
  const excluded = new Set<string>();
  for (const repository of directories) {
    if (!session.repositoryScope(repository.root)) {
      excluded.add(repository.repositoryId);
      writable.delete(repository.repositoryId);
      continue;
    }
    const remote = remoteIdentities.get(repository.repositoryId);
    if (!remote) throw new Error("hosted_repository_access_unavailable");
    const observation = observeSharedRepositoryDirectory(
      repository.root,
      remote.host,
      remote.name,
      session.repositoryScope,
      options?.captureOriginConfiguration === true,
      options?.readAdmittedOrigin,
    );
    if (!observation) throw new Error("hosted_repository_access_unavailable");
    local.set(repository.root, observation);
  }
  const inScope = checked.filter(
    ({ repositoryId }) => !excluded.has(repositoryId),
  );
  if (!inScope.length) return null;
  if (!sessionCurrent())
    throw new Error("hosted_repository_access_unavailable");
  const access = resolveSharedAccessCollection(root, session.principal, {
    ...verified,
    candidates: inScope,
  });
  if (access.status !== "completed" || !sessionCurrent())
    throw new Error("hosted_repository_access_unavailable");
  return {
    repositories: access.repositories,
    hostCredentialIsCurrent,
    signal: deadline,
    requestObservationIsCurrent,
    canWrite: (repositoryId: string) => writable.has(repositoryId),
    sameDirectory(repository: AuthorizedRepository) {
      return local.get(repository.root)?.sameDirectory() === true;
    },
    readConfiguredOrigin(repository: AuthorizedRepository) {
      return local.get(repository.root)?.readConfiguredOrigin() ?? null;
    },
    readCapturedOrigin(repository: AuthorizedRepository) {
      return local.get(repository.root)?.readCapturedOrigin() ?? null;
    },
    bindCapturedOrigin(repository: AuthorizedRepository) {
      return local.get(repository.root)?.bindCapturedOrigin() ?? (() => null);
    },
    readAuthorizedOrigin(repository: AuthorizedRepository) {
      if (!sessionCurrent()) return null;
      const origin = local.get(repository.root)?.readOrigin();
      return origin && accessCurrent() ? origin : null;
    },
    assertDirectory(repository: AuthorizedRepository) {
      if (!sessionCurrent() || !local.get(repository.root)?.sameDirectory())
        throw new Error("hosted_repository_access_unavailable");
    },
    assertCurrent(
      repositories: readonly AuthorizedRepository[],
      reuseOriginConfiguration = false,
    ) {
      // 接続先が変わった内容は、以前の外部認可で公開しない。
      for (const repository of repositories) {
        const observation = local.get(repository.root);
        if (
          !sessionCurrent() ||
          !observation ||
          !(reuseOriginConfiguration
            ? observation.recheckOrigin()
            : observation.readOrigin())
        )
          throw new Error("hosted_repository_access_unavailable");
      }
      if (!accessCurrent())
        throw new Error("hosted_repository_access_unavailable");
    },
  };
}

/** Workspaceの既存排他へ、外部照会なしで再確認できる要求内の認可を渡す。 */
export async function resolveSharedDevelopmentAccess(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
  options?: Readonly<{
    reuseOriginConfiguration?: true;
    admittedRepository?: SharedRepositoryAccess;
    admitPublication?: true;
    admitCommit?: true;
  }>,
) {
  const current = () => !signal.aborted && session.isCurrent?.() !== false;
  if (!current()) return null;
  const hosted =
    options?.admittedRepository ??
    (await resolveSharedRepositories(
      root,
      session,
      signal,
      repositoryId,
      write ? "write" : "read",
      options?.reuseOriginConfiguration
        ? { captureOriginConfiguration: true }
        : undefined,
    ));
  if (!current()) return null;
  const selected = hosted?.repositories[0];
  if (
    !hosted ||
    selected?.repositoryId !== repositoryId ||
    (write && !hosted.canWrite(repositoryId))
  )
    return null;
  const authorize = () => {
    try {
      hosted.assertDirectory(selected);
      if (observeAuthorizedManifest(selected) !== "current") return false;
      // 同期Manifest観測中の連携失効と照会期限切れも、処置・公開より先に拒否する。
      hosted.assertCurrent([selected], options?.reuseOriginConfiguration);
      return true;
    } catch {
      return false;
    }
  };
  const address =
    write && options?.admitPublication
      ? hosted.readAuthorizedOrigin(selected)
      : null;
  const host = selected.hostedRepository.host;
  return {
    ownerRoot: selected.root,
    repositoryBindingId: selected.repositoryBindingId,
    gitHostRepositoryIdentity: JSON.stringify(selected.hostedRepository),
    projectId: selected.manifest.projectId,
    canWrite: hosted.canWrite(repositoryId),
    readAdmittedOrigin: hosted.bindCapturedOrigin?.(selected),
    observeBinding: bindSharedExecutionTarget(
      root,
      session.principal,
      repositoryId,
      selected,
      () => hosted.sameDirectory(selected),
    ),
    authorize,
    commitIdentity:
      write && options?.admitCommit && hosted.hostCredentialIsCurrent(host)
        ? (session.readHostCommitIdentity?.(host) ?? null)
        : null,
    publication: address
      ? {
          address,
          readAccessToken: () =>
            current() && hosted.hostCredentialIsCurrent(host) && authorize()
              ? session.readHostToken(host)
              : null,
        }
      : null,
  };
}

type SharedExecutionObservation =
  | "current"
  | "revoked"
  | "target_changed"
  | "unavailable";

/** 受付資格とは別に、元の本人・登録対象・ディレクトリ実体を再照合する。 */
function bindSharedExecutionTarget(
  root: FilesystemStoreRoot,
  principal: SharedAccessSession["principal"],
  repositoryId: string,
  selected: AuthorizedRepository,
  sameDirectory: () => boolean,
): () => SharedExecutionObservation {
  const binding = JSON.stringify(selected.hostedRepository);
  return () => {
    try {
      const eligibility = observeSharedExecutionBinding(root, principal);
      if (eligibility.status !== "current") return eligibility.status;
      const candidate = eligibility.candidates.find(
        (entry) => entry.repositoryId === repositoryId,
      );
      if (!candidate) return "revoked";
      return candidate.repositoryBindingId === selected.repositoryBindingId &&
        JSON.stringify(candidate.hostedRepository) === binding &&
        sameDirectory()
        ? "current"
        : "target_changed";
    } catch {
      return "unavailable";
    }
  };
}

/** 開始時の対象を固定し、後続の各外部照会を元の連携と実体に結び付ける。 @trace ARCH-000012 */
export interface SharedExecutionAccess {
  readonly ownerRoot: string;
  readonly projectId: string;
  readonly repositoryBindingId: string;
  readonly gitHostRepositoryIdentity: string;
  readonly principalId: string;
  readonly host: string;
  readonly observeBinding: () => SharedExecutionObservation;
  readonly authorizedAtAdmission: () => boolean;
  readonly authorizeRequest: () => boolean;
  readonly requestObservationIsCurrent: () => boolean;
  readonly observe: () => SharedExecutionObservation;
  readonly observeTarget: () => boolean;
  readonly observeCapturedTarget?: () => boolean;
  readonly refresh: (
    signal: AbortSignal,
  ) => Promise<SharedExecutionObservation>;
  readonly close: (() => void) | undefined;
  readonly revocationSignal: AbortSignal | undefined;
}

/** 本文の受信と配送の間で別の登録先や実体へ読み替えないための結び付け。 */
export type SharedRepositoryTarget = Pick<
  SharedExecutionAccess,
  | "ownerRoot"
  | "projectId"
  | "repositoryBindingId"
  | "gitHostRepositoryIdentity"
>;

/** 今回選択した共有対象を、同じ登録・外部参照・ローカル実体・Projectに限定する。 */
export function matchesSharedRepositoryTarget(
  expected: SharedRepositoryTarget,
  observed: SharedRepositoryTarget,
): boolean {
  return (
    expected.ownerRoot === observed.ownerRoot &&
    expected.projectId === observed.projectId &&
    expected.repositoryBindingId === observed.repositoryBindingId &&
    expected.gitHostRepositoryIdentity === observed.gitHostRepositoryIdentity
  );
}

/** 開始済みの実行へ、本人の対話資格とは別の監視を渡す。 @trace ARCH-000012 */
export async function openSharedExecutionAccess(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  {
    projectId,
    permission,
  }: Readonly<{
    projectId: string | null;
    permission: "read" | "write";
  }>,
  signal: AbortSignal,
  admittedRepository?: SharedRepositoryAccess,
  options?: Readonly<{
    captureOriginConfiguration: true;
    readAdmittedOrigin?: () => string | null;
    /** 本人・権限・登録・連携を確認したうえでの拒否でnullを返す時に呼ぶ。観測できない場合は呼ばない。 */
    onRefused?: () => void;
  }>,
): Promise<SharedExecutionAccess | null> {
  const { onRefused, ...resolution } = options ?? {};
  const refuse = () => {
    onRefused?.();
    return null;
  };
  if ((permission !== "read" && permission !== "write") || signal.aborted)
    return null;
  if (session.isCurrent?.() === false) return refuse();
  const initial =
    admittedRepository ??
    (await resolveSharedRepositories(
      root,
      session,
      signal,
      repositoryId,
      permission,
      { allowUnrelatedRevision: true, ...resolution },
    ));
  // 観測できない場合は例外になる。nullは本人の失効・連携なし・権限なしの確定した結果。
  if (!initial) return refuse();
  const selected = initial.repositories[0];
  if (
    selected?.repositoryId !== repositoryId ||
    (permission === "write" && !initial.canWrite(repositoryId)) ||
    (projectId !== null && selected.manifest.projectId !== projectId)
  )
    return refuse();
  const captured = () => initial.readCapturedOrigin?.(selected) ?? null;
  const readAuthorizedOrigin = options
    ? captured
    : () => initial.readAuthorizedOrigin(selected);
  const address = initial.signal.aborted ? null : readAuthorizedOrigin();
  if (!address) return null;
  const host = selected.hostedRepository;
  const gitHost = session.readGitHost(host.host);
  if (!gitHost?.acceptsReference(host)) return refuse();
  const binding = JSON.stringify(host);
  const admittedManifest = JSON.stringify(selected.manifest);
  const authorizedAtAdmission = () =>
    session.isCurrent?.() !== false &&
    session.principal.expiresAt > Date.now() &&
    initial.hostCredentialIsCurrent(host.host);
  if (
    session.isCurrent?.() === false ||
    session.principal.expiresAt <= Date.now()
  )
    return refuse();
  // 連携のトークンだけが入れ替わった場合は、確定した拒否ではなく判定不能として扱う。
  if (!authorizedAtAdmission()) return null;
  const client = session.openExecution?.(host.host);
  if (!client) return null;
  const observeBinding = bindSharedExecutionTarget(
    root,
    session.principal,
    repositoryId,
    selected,
    () => initial.sameDirectory(selected),
  );
  const observe = (): SharedExecutionObservation => {
    if (client.revocationSignal?.aborted) return "revoked";
    const current = observeBinding();
    return client.revocationSignal?.aborted ? "revoked" : current;
  };
  const observeAdmittedOrigin = (
    readOrigin: () => string | null,
  ): SharedExecutionObservation => {
    const manifest = observeAuthorizedManifest(selected, admittedManifest);
    if (manifest !== "current") return manifest;
    const origin = readOrigin();
    if (!origin) return "unavailable";
    return origin === address ? "current" : "target_changed";
  };
  const readConfiguredOrigin = options
    ? captured
    : () => initial.readConfiguredOrigin(selected);
  const authorizeRequest = () => {
    try {
      if (
        !authorizedAtAdmission() ||
        initial.signal.aborted ||
        observe() !== "current"
      )
        return false;
      return observeAdmittedOrigin(readAuthorizedOrigin) === "current";
    } catch {
      return false;
    }
  };
  const refresh = async (
    scope: AbortSignal,
  ): Promise<SharedExecutionObservation> => {
    try {
      if (scope.aborted) return "unavailable";
      const before = observe();
      if (before !== "current") return before;
      const observed = await client.observePermission({
        reference: host,
        accountId: client.accountId,
        signal: scope,
      });
      if (scope.aborted) return "unavailable";
      const after = observe();
      if (after !== "current") return after;
      if (observed === "unavailable") return "unavailable";
      if (
        observed.permission !== "write" &&
        !(permission === "read" && observed.permission === "read")
      )
        return "revoked";
      const target = observeAdmittedOrigin(readConfiguredOrigin);
      if (target !== "current") return target;
      if (gitHost.readRepositoryName(address) !== observed.repositoryName)
        return "target_changed";
      return observe();
    } catch {
      return "unavailable";
    }
  };
  const observeTarget = () => {
    try {
      if (observe() !== "current") return false;
      return observeAdmittedOrigin(readConfiguredOrigin) === "current";
    } catch {
      return false;
    }
  };
  return {
    ownerRoot: selected.root,
    projectId: selected.manifest.projectId,
    repositoryBindingId: selected.repositoryBindingId,
    gitHostRepositoryIdentity: binding,
    principalId: session.principal.userId,
    observeBinding,
    authorizedAtAdmission,
    authorizeRequest,
    requestObservationIsCurrent: initial.requestObservationIsCurrent,
    observe,
    observeTarget,
    ...(options && { observeCapturedTarget: observeTarget }),
    host: host.host,
    refresh,
    close: client.close,
    revocationSignal: client.revocationSignal,
  };
}

/** 共有Repositoryを、現在の管理主体自身に許可されたホストの対象へ結ぶ。 */
export async function registerSharedRepository(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  request: {
    repositoryId: string;
    directory: string;
    operationId: string;
  },
  readGitHost: ReadGitHost,
  readHostToken: (host: string) => string | null,
  isCurrent: () => boolean,
  signal: AbortSignal,
  repositoryScope: RepositoryScope,
): Promise<ManagementOperationOutcome | null> {
  const rejected = {
    status: "rejected" as const,
    reason: "management_request_rejected" as const,
  };
  if (signal.aborted || !isCurrent()) return rejected;
  const current = checkSharedRepositoryRegistration(root, principal, request);
  if (current === "unavailable" && !signal.aborted && isCurrent()) return null;
  if (current === "conflict")
    return !signal.aborted && isCurrent()
      ? { status: "rejected", reason: "management_revision_conflict" }
      : rejected;
  if (typeof current !== "object" || !repositoryScope(request.directory))
    return rejected;
  const repository = getRepository(request.directory, "placement");
  if (repository.status !== "completed") return rejected;
  const directory = repository.placement.directory;
  if (!repositoryScope(directory)) return rejected;
  const identity = readExecutionStorageBinding(directory);
  const sameDirectory = () =>
    identity !== null &&
    readExecutionStorageBinding(directory, identity) !== null;
  const remote = identity && readOriginHttpsRemote(repository.capability);
  if (!identity || !remote || !isCurrent() || signal.aborted) return rejected;
  const host = URL.parse(remote)?.hostname;
  const gitHost = host ? readGitHost(host) : undefined;
  if (!host || !gitHost?.readRepositoryName(remote)) return rejected;
  const token = readHostToken(host);
  if (!token) return rejected;
  const sameAccount = () =>
    !signal.aborted && isCurrent() && readHostToken(host) === token;
  const hosted = await gitHost.observeBinding({
    remote,
    userAccessToken: token,
    signal,
    isCurrent: sameAccount,
  });
  if (!hosted || !sameAccount()) return rejected;
  return registerRepository(
    root,
    principal,
    current.revision,
    request.operationId,
    request.repositoryId,
    request.directory,
    (candidate) => {
      if (
        candidate !== request.directory ||
        !repositoryScope(directory) ||
        !sameDirectory()
      )
        return null;
      return {
        directory,
        hostedRepository: hosted,
        workObservationBinding: deriveWorkObservationBinding(identity, remote),
        isCurrent: () =>
          sameAccount() &&
          sameDirectory() &&
          readOriginHttpsRemote(repository.capability) === remote,
      };
    },
  );
}

/** 確認済み管理セッションで利用者を事前登録し、一度だけ招待を渡す。 */
export function issueUserInvitation(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  request: {
    email: string;
    operationId: string;
  } & ({ username: string; role: string } | { userId: string }),
) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + 24 * 60 * 60_000;
  const material = {
    email: request.email,
    digest: createHash("sha256").update(token).digest("hex"),
    expiresAt,
  };
  const result =
    "userId" in request
      ? renewInvitation(
          root,
          principal,
          undefined,
          request.operationId,
          request.userId,
          material,
        )
      : registerUser(
          root,
          principal,
          undefined,
          request.operationId,
          request.username,
          request.role,
          material,
        );
  return result.status === "completed"
    ? { result, invitation: { token, expiresAt } }
    : { result };
}

/**
 * 管理readの対象を固定する。
 * @responsibility 本人と他ユーザー管理の種類を混同しない。
 * @trace ARCH-000013
 * @shape current／users／roles／repositories。
 * @invariant 鍵と初回状態を含めない。
 * @boundary 表示GETと管理Reader。
 * @security 任意Pathを対象指定にしない。
 * @compatibility 現行本人と二つの管理一覧だけ。
 */
export type ManagementView = "current" | "users" | "repositories";
/**
 * AM共通結果とTransportだけの未取得を表示へ渡す。
 * @responsibility 意味Ownerの型を再利用し、Transport非提供を成功にしない。
 * @trace ARCH-000013
 * @shape AM三結果Unionと未構成。
 * @invariant Transport理由をAM保存結果へ戻さない。
 * @boundary 非秘密の管理表示。
 * @security 新しい秘密・回復参照なし。
 * @compatibility AM共通結果の現行版だけ。
 */
export type ManagementResult =
  | CurrentAccessOutcome
  | ManagementReadOutcome
  | ManagementOperationOutcome
  | Readonly<{
      status: "unavailable";
      reason: "management_not_configured";
    }>;

type ManagementWriteOperation =
  | "updateUserName"
  | "updateUserRole"
  | "unregisterRepository";

/**
 * 受付済みの操作をAccess Managementへ一回委譲する。
 * @responsibility 相関ID・期待改訂・操作結果を変更せず、通信固有の認可・取消を増減しない。
 * @trace ARCH-000013
 * @boundary Rootと資格は構成元が確定済み。Repository登録を公開する入口はHTTPだけ。
 */
export function executeManagementOperation(
  {
    root,
    principal,
  }: Readonly<{
    root: FilesystemStoreRoot;
    principal: AccountAccessPrincipal;
  }>,
  operation: ManagementWriteOperation,
  args: Readonly<Record<string, unknown>>,
  operationId: string,
): ManagementOperationOutcome {
  switch (operation) {
    case "updateUserName":
      return updateUserName(
        root,
        principal,
        undefined,
        operationId,
        args.userId as string,
        args.username as string,
      );
    case "updateUserRole":
      return updateUserRole(
        root,
        principal,
        undefined,
        operationId,
        args.userId as string,
        args.currentRole,
        args.nextRole,
      );
    case "unregisterRepository":
      return unregisterRepository(
        root,
        principal,
        undefined,
        operationId,
        args.repositoryId,
      );
  }
}

/**
 * 現在の接続と公開可能な表示情報を接続画面へ投影する。
 * @responsibility 観測済みの認証状態と公開可能な表示情報を追加I/Oなしで形にする。
 * @trace ARCH-000012
 * @boundary 渡された接続に限定。資格や認可結果を公開しない。
 */
export function createAccessViewResponse(
  actionToken: string,
  authenticated: boolean,
  loginProviders?: readonly PublicLoginProvider[],
): AccessViewResponse {
  return Object.freeze({
    contract: "crdd/workbench/view/v1",
    view: "access",
    actionToken,
    authenticated,
    ...(loginProviders && { loginProviders }),
  });
}

/**
 * 共有モードの接続と管理だけを表示するModel。
 * @responsibility 未認証や内容未選択を架空のRepository主画面へ変換しない。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @shape access判別子、非秘密接続状態と公開ログイン選択肢。
 * @invariant 認証済みかはauthenticatedで判定し、内容認可は一覧APIで別に判定する。
 * @boundary Workbench接続用JSONとCSR画面。
 * @security 入力済み鍵、Host Root、Verifierを保持しない。
 * @compatibility 現行client-model/v1内の追加variant。
 */
export type AccessViewResponse = Readonly<{
  contract: "crdd/workbench/view/v1";
  view: "access";
  actionToken: string;
  authenticated: boolean;
  loginProviders?: readonly PublicLoginProvider[];
}>;
