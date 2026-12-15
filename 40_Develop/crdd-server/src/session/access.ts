/**
 * RESTとMCPを既存のアクセス管理へ接続し、確認済みのリポジトリと主体を実行操作へ結び付ける。
 * @packageDocumentation
 * @responsibility アクセス管理操作と現在許可されたRepositoryの実体を接続する。実行操作に共通の保存先と主体を、単体ではManifestとGitのメール、共有では要求ごとの認可から解決する。Topic・Meetingの記録操作も同じ許可集合に結び、書込み前後の再確認と書込み後の不明を区別する。認可の判断・保存はAccess Managementが、処置自体は各操作が所有する。
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @trace ARCH-000017
 * @boundary 通信受付の当該要求とAccess Management・Version Control・Document ModelのTopic／Meeting操作。
 */
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  type AuthorizedRepository as AccessAuthorizedRepository,
  type AccountAccessPrincipal,
  type CurrentAccessOutcome,
  checkSharedRepositoryRegistration,
  type FilesystemStoreRoot,
  type ManagementOperationOutcome,
  type ManagementReadOutcome,
  observeSharedExecutionBinding,
  observeSharedGitHubExecutionTarget,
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
import {
  type RepositoryManifest,
  readRepositoryManifest,
} from "@qual-lab/crdd-configuration-model";
import {
  createMeetingOperations,
  createTopicOperations,
  federateTopicMeetingRelations,
  type MeetingOutcomeCommandResult,
  type ProjectOperationRecord,
  type ProjectOperationRecordKind,
  readTopicMeetingList,
  type TopicMeetingAccess,
  type TopicMeetingListQuery,
  type TopicMeetingListReadResult,
  type TopicMeetingRelation,
  type TopicMeetingWriteResult,
  type TopicPromotionCommandResult,
} from "@qual-lab/crdd-document-model";
import {
  ExecutionStorageBlockedError,
  readExecutionStorageBinding,
  type WorkRequester,
  waitForWorkTimer,
} from "@qual-lab/crdd-execution-model";
import {
  type GitRetrievalCredential,
  getRepository,
  type Repository,
  readOriginHttpsRemote,
  registerRepositoryLocalIgnore,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import type {
  GitHostCommitIdentity,
  GitHostRuntime,
  ReadGitHost,
} from "../git-host/host.ts";
import {
  executeMeetingAction,
  type MeetingTreatment,
} from "../service/meeting.ts";
import {
  deriveWorkObservationBinding,
  observeDirectoryIdentity,
  observeLocalGitPrincipal,
  type RepositoryScope,
  readDirectoryIdentity,
  readLocalManifestBinding,
} from "../service/scope.ts";
import {
  executeTopicAction,
  type TopicPromotionAction,
} from "../service/topic.ts";
import { UUID_V4_SOURCE } from "../transport/parse-json.ts";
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
  readExecutionBindingId?: (host: string) => string | null;
  isCurrent?: () => boolean;
  observeClient?: (
    signal: AbortSignal,
  ) => Promise<"current" | "revoked" | "unavailable">;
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
  },
): SharedAccessSession {
  const { readReference, readToken, readCommitIdentity, ...session } = context;
  const currentReference = (host: string) =>
    session.isCurrent() ? readReference(host) : null;
  return {
    ...session,
    readHostToken(host) {
      const reference = currentReference(host);
      return reference ? readToken(host, reference) : null;
    },
    readExecutionBindingId(host) {
      const reference = currentReference(host);
      return reference && readToken(host, reference) !== null
        ? reference
        : null;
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
  };
}

/**
 * 共有アクセスで確定した対象。Manifestは設定モデルで読み・検査した宣言。
 * @trace ARCH-000013
 */
export type AuthorizedRepository =
  AccessAuthorizedRepository<RepositoryManifest>;

/** 登録Rootの現在のManifestを読み、宣言だけを返す。読めない・不正ならnull。 */
function readRegisteredManifest(root: string): RepositoryManifest | null {
  const read = readRepositoryManifest(root);
  return read.status === "ready" ? read.manifest : null;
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
  expectedName: string | null,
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
  const matchesOrigin = (address: string) => {
    const name = host.readRepositoryName(address);
    return (
      sameDirectory() &&
      name !== null &&
      (expectedName === null || name === expectedName)
    );
  };
  const readOrigin = () => {
    const remote = readConfiguredOrigin();
    return remote && matchesOrigin(remote) ? remote : null;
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
        observeCapturedOrigin(expected: string) {
          // 呼出し側が保存ロックの外にいるときだけ、失効した観測を実Gitで取り直す。
          const current = readCaptured(captured);
          if (current)
            return current === expected ? "current" : "target_changed";
          if (!sameDirectory()) return "unavailable";
          const next = captureOrigin();
          const observed = readCaptured(next);
          if (!observed) return "unavailable";
          if (observed !== expected) return "target_changed";
          captured = next;
          return "current";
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
  const read = readSharedAccessCandidates(root, session.principal);
  if (read.status === "unavailable" || deadline.aborted)
    throw new Error("hosted_repository_access_unavailable");
  if (read.status === "revoked") {
    if (options?.rejectRevokedPrincipal) throw new BrowserPrincipalRejected();
    return null;
  }
  const before = read.value;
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
      fresh.status === "completed" &&
      (targetOnly
        ? JSON.stringify(
            fresh.value.candidates.find(
              (entry) => entry.repositoryId === repositoryId,
            ),
          ) === expected
        : fresh.value.managementRevision === before.managementRevision) &&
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
  const resolved = resolveSharedAccessDirectories(
    root,
    session.principal,
    verified,
  );
  // 失効・変化・観測不能のいずれも、外部照会済みの結果を公開しない。
  if (resolved.status !== "completed")
    throw new Error("hosted_repository_access_unavailable");
  const directories = resolved.value;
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
  const access = resolveSharedAccessCollection(
    root,
    session.principal,
    {
      ...verified,
      candidates: inScope,
    },
    readRegisteredManifest,
  );
  if (access.status !== "completed" || !sessionCurrent())
    throw new Error("hosted_repository_access_unavailable");
  return {
    repositories: access.value.repositories,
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
    admitRetrieval?: true;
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
  const hostRuntime = session.readGitHost(host);
  const retrievalAddress =
    write && options?.admitRetrieval
      ? hosted.readAuthorizedOrigin(selected)
      : null;
  const gitHost = retrievalAddress ? hostRuntime : undefined;
  // 連携済みホストの厳密なHTTPS URL（ポート・利用者情報・クエリ・断片なし）だけを受ける。
  const acceptsAddress = (address: string) => {
    if (typeof address !== "string" || !gitHost) return false;
    const url = URL.parse(address);
    return (
      url?.protocol === "https:" &&
      url.hostname === host &&
      url.port === "" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.href === address &&
      typeof gitHost.readRepositoryName(address) === "string"
    );
  };
  const observeBinding = bindSharedExecutionTarget(
    root,
    session.principal,
    repositoryId,
    selected,
    () => hosted.sameDirectory(selected),
  );
  return {
    ownerRoot: selected.root,
    repositoryBindingId: selected.repositoryBindingId,
    repositoryRegistrationId: selected.repositoryRegistrationId,
    gitHostRepositoryIdentity: JSON.stringify(selected.hostedRepository),
    projectId: selected.manifest.projectId,
    canWrite: hosted.canWrite(repositoryId),
    workDispatchUnavailable:
      !hostRuntime?.observePermission ||
      !hostRuntime.acceptsReference(selected.hostedRepository),
    gitHubBindingId: hosted.hostCredentialIsCurrent(host)
      ? (session.readExecutionBindingId?.(host) ?? null)
      : null,
    readAdmittedOrigin: hosted.bindCapturedOrigin?.(selected),
    observeBinding,
    authorize,
    observeWriteAccess: (): WriteAccessObservation =>
      authorize() ? "ready" : observeSharedWriteRefusal({ observeBinding }),
    commitIdentity:
      write && options?.admitCommit && hosted.hostCredentialIsCurrent(host)
        ? (session.readHostCommitIdentity?.(host) ?? null)
        : null,
    retrieval:
      retrievalAddress && gitHost
        ? ({
            kind: "shared",
            address: retrievalAddress,
            acceptsAddress,
            // 取得のたびに、宛先・現在の認可・連携の資格を確かめてから本人のトークンを返す。
            readAccessToken: (requested: string) =>
              acceptsAddress(requested) &&
              current() &&
              authorize() &&
              hosted.hostCredentialIsCurrent(host)
                ? session.readHostToken(host)
                : null,
          } satisfies GitRetrievalCredential)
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
      if (eligibility.status !== "completed") return eligibility.status;
      const candidate = eligibility.value.candidates.find(
        (entry) => entry.repositoryId === repositoryId,
      );
      if (!candidate) return "revoked";
      return candidate.repositoryBindingId === selected.repositoryBindingId &&
        candidate.repositoryRegistrationId ===
          selected.repositoryRegistrationId &&
        JSON.stringify(candidate.hostedRepository) === binding &&
        sameDirectory()
        ? "current"
        : "target_changed";
    } catch {
      return "unavailable";
    }
  };
}

/** 本文の受信と配送の間で別の登録先や実体へ読み替えないための結び付け。 */
export type SharedRepositoryTarget = Readonly<{
  ownerRoot: string;
  projectId: string;
  repositoryBindingId: string;
  gitHostRepositoryIdentity: string;
}>;

/** 共有Serverが保持する接続先設定。対話資格を持たない。 */
export type SharedExecutionEnvironment = Readonly<{
  readGitHost: ReadGitHost;
  repositoryScope: RepositoryScope;
}>;

/** 受付済み試行を元のGitHub連携と現在の対象に結び付ける監視。 */
export type SharedExecutionAccess = Readonly<{
  observe: () => SharedExecutionObservation;
  refresh: (signal: AbortSignal) => Promise<SharedExecutionObservation>;
}>;

/** 開始済みの実行へ、本人の対話資格とは別の監視を渡す。 @trace ARCH-000012 */
export function openSharedExecutionAccess(
  root: FilesystemStoreRoot,
  requester: Extract<WorkRequester, { kind: "shared" }>,
  {
    repositoryId,
    directory,
  }: Readonly<{ repositoryId: string; directory: string }>,
  { readGitHost, repositoryScope }: SharedExecutionEnvironment,
):
  | { status: "current"; access: SharedExecutionAccess }
  | { status: "revoked" | "unavailable" } {
  const unavailable = { status: "unavailable" } as const;
  const read = () =>
    observeSharedGitHubExecutionTarget(
      root,
      {
        userId: requester.principalId,
        accountBindingId: requester.accountBindingId,
        gitHubBindingId: requester.gitHubBindingId,
      },
      repositoryId,
    );
  const initial = read();
  if (initial.status !== "completed") return initial;
  const {
    accountId,
    hostedRepository: reference,
    repositoryBindingId,
    repositoryRegistrationId,
    repositoryRoot,
  } = initial.value;
  // 同じRepository IDとRootでも、登録解除後に作り直された権限は旧試行に使わない。
  if (
    repositoryBindingId !== requester.repositoryBindingId ||
    repositoryRegistrationId !== requester.repositoryRegistrationId
  )
    return { status: "revoked" };
  if (repositoryRoot !== directory || !repositoryScope(directory))
    return unavailable;
  const host = readGitHost(reference.host);
  const observePermission = host?.observePermission;
  if (!host?.acceptsReference(reference) || !observePermission)
    return unavailable;
  const location = observeSharedRepositoryDirectory(
    directory,
    host,
    null,
    repositoryScope,
    true,
  );
  const origin = location?.readCapturedOrigin();
  const manifest = readRegisteredManifest(directory);
  const repositoryName = origin && host.readRepositoryName(origin);
  if (
    !location ||
    !origin ||
    !repositoryName ||
    manifest?.repositoryId !== repositoryId
  )
    return unavailable;
  const manifestIdentity = JSON.stringify(manifest);
  const target = { root: directory, manifest };
  const referenceIdentity = JSON.stringify(reference);
  const observeTarget = (
    refreshOrigin: boolean,
  ): SharedExecutionObservation => {
    try {
      const current = read();
      if (current.status !== "completed") return current.status;
      if (
        current.value.accountId !== accountId ||
        current.value.repositoryRoot !== directory ||
        current.value.repositoryBindingId !== repositoryBindingId ||
        current.value.repositoryRegistrationId !== repositoryRegistrationId ||
        JSON.stringify(current.value.hostedRepository) !== referenceIdentity
      )
        return "target_changed";
      if (refreshOrigin) {
        const originStatus = location.observeCapturedOrigin(origin);
        if (originStatus !== "current") return originStatus;
      } else if (location.readCapturedOrigin() !== origin) return "unavailable";
      return observeAuthorizedManifest(target, manifestIdentity);
    } catch {
      return "unavailable";
    }
  };
  const observe = () => observeTarget(false);
  const refresh = async (
    scope: AbortSignal,
  ): Promise<SharedExecutionObservation> => {
    try {
      if (scope.aborted) return "unavailable";
      const before = observeTarget(true);
      if (before !== "current") return before;
      const observed = await observePermission({
        reference,
        accountId,
        signal: scope,
      });
      if (scope.aborted) return "unavailable";
      const after = observeTarget(true);
      if (after !== "current") return after;
      if (observed === "unavailable") return "unavailable";
      if (observed.repositoryName !== repositoryName) return "target_changed";
      return observed.permission === "write" ? "current" : "revoked";
    } catch {
      return "unavailable";
    }
  };
  return { status: "current", access: { observe, refresh } };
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
    // 登録はManifestがあり読めて、そのIDが要求と一致することだけをAMが確認する。文書の整合はCheckerが確認する。
    (candidate) =>
      candidate === directory && repositoryScope(directory)
        ? readRegisteredManifest(directory)
        : null,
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
 * 共有モードの接続と管理だけを表示するModel。
 * @responsibility 未認証や内容未選択を架空のRepository主画面へ変換しない。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @shape access判別子、非秘密接続状態と公開ログイン選択肢。
 * @invariant 認証済みかはauthenticatedで判定し、内容認可は一覧APIで別に判定する。
 * @boundary Workbench接続用JSONとCSR画面。
 * @security 入力済み鍵、Host Root、Verifierを保持しない。
 * @compatibility contract `crdd/workbench/view`内の追加variant。
 */
export type AccessViewResponse = Readonly<{
  contract: "crdd/workbench/view";
  view: "access";
  actionToken: string;
  authenticated: boolean;
  loginProviders?: readonly PublicLoginProvider[];
}>;

/** 照合済みの保存先と主体、および初回保存の準備。 @trace ARCH-000012 */
type WorkStorageTarget = Readonly<{
  root: Readonly<{ directory: string }>;
  principalId: string;
  prepareDirectory: () => boolean;
}>;

/** HTTPのURLにないプロジェクトを、照合済みManifestから搬送する。 @trace ARCH-000012 */
export type ResolvedWorkAccess = WorkStorageTarget &
  Readonly<{
    projectId: string;
    /** 受付で試行とObjectiveに保存する開始者。 */
    requester?: WorkRequester;
    /** 共有対象の実行監視が未構成。対話の読み書き権限には使わない。 */
    workDispatchUnavailable?: true;
    sharedTarget?: SharedRepositoryTarget;
    readAdmittedOrigin?: () => string | null;
    publication?: SharedPublicationCredential | null;
    /** 共有の取得（fetch・pull・子の取得）に使う本人の資格。単体では使わない。 */
    retrieval?: GitRetrievalCredential | null;
    commitIdentity?: GitHostCommitIdentity | null;
    localTargetIsCurrent?: () => boolean;
    /**
     * 確認済みのルート・`.git`の実体とManifestが変わっていないことだけを見る軽い確認。
     * Git配置の全走査はしない。保存I/Oの各段で使い、境界では `localTargetIsCurrent` を使う。
     */
    localTargetIsUnchanged?: () => boolean;
    authorizeWorkWrite: () => boolean;
    /** 受付時の対象または主体を明示的に否定できた場合だけ拒否とする。 */
    observeWriteAccess?: () => WriteAccessObservation;
    authorizeWorkRead: () => boolean;
    canOfferWorkActions: () => boolean;
  }>;

/** 書込み再確認で、確定した拒否と確認できなかった状態を区別する。 */
type WriteAccessObservation = "ready" | "denied" | "unavailable";

/** 同じ対象と主体を解決するための入口情報。 @trace ARCH-000012 */
export type WorkRequestScope =
  | Readonly<{ kind: "local"; repository: Repository }>
  | Readonly<{
      kind: "shared";
      root: FilesystemStoreRoot;
      session: SharedAccessSession;
    }>;

/**
 * 確定した保存先とサーバー所有の初回準備を定義操作へ渡す。
 * @trace ARCH-000012
 * @precondition 呼出し元が同じRepositoryの認可と正規ディレクトリを確認する。
 */
export function createWorkStorageTarget(
  repository: Repository,
  directory: string,
  principalId: string,
  authorize: () => boolean,
): WorkStorageTarget {
  return {
    root: { directory },
    principalId,
    prepareDirectory: () =>
      prepareRepositoryWorkDirectory(repository, authorize),
  };
}

/**
 * 管理された`.crdd/`と使い捨ての`.crdd-tmp/`を、この順にRepository Root直下だけに効く行（`/.crdd/`・`/.crdd-tmp/`）としてGitのローカル除外へ登録する。下位の同名Directory（例: `template/.crdd/`）は除外しない。
 * @responsibility Serverが除外登録するRepository直下の領域を一か所で決め、一括登録をVersion Controlの既存操作へ委ねる。
 * @trace ARCH-000012
 * @input authorize: 要求者の現在の書込み可否。除外Fileの置換直前にもVersion Controlが確かめる。
 * @returns 両方の行を対象とする一回の登録結果。
 * @effect `.git/info/exclude`へRoot固定の行が未登録のときだけ追記する。既存行（先頭`/`のない旧形式の行を含む）は保持し、同じ行は重複させない。
 * @failure 発行前拒否・発行後不明・回復参照は、一括登録の結果をそのまま返す。
 * @concurrency 新しい排他を追加しない。両行をVersion Controlの既存排他で一度に確定する。
 */
export function registerRepositoryRuntimeIgnore(
  repository: Repository,
  authorize: () => boolean,
) {
  return registerRepositoryLocalIgnore(
    repository,
    [".crdd/", ".crdd-tmp/"],
    authorize,
  );
}

/**
 * 初回の定義作成と作業領域登録で使う、同じローカルGit除外の準備。
 * authorizeは要求者の現在の書込み可否で、除外Fileの書込み直前にVersion Controlが確かめる。
 * @trace ARCH-000012
 */
export function prepareRepositoryWorkDirectory(
  repository: Repository,
  authorize: () => boolean,
) {
  const ignore = registerRepositoryRuntimeIgnore(repository, authorize);
  if (ignore.status !== "registered")
    throw new ExecutionStorageBlockedError({
      ...ignore,
      reason: "repository_runtime_data_ignore_registration_blocked",
    });
  return true;
}

/** `.git` の実体（ディレクトリまたはworktreeのファイル）を識別する。リンクと観測不能はnull。 */
function observeGitEntryIdentity(root: string): string | null {
  try {
    const entry = fs.lstatSync(path.join(root, ".git"), { bigint: true });
    if (entry.isSymbolicLink() || !(entry.isDirectory() || entry.isFile()))
      return null;
    return [
      entry.isDirectory() ? "directory" : "file",
      entry.dev,
      entry.ino,
      entry.birthtimeNs,
    ].join(":");
  } catch {
    return null;
  }
}

/**
 * 単体で作業領域を使えない理由。ManifestとGitのメールは、CRDDを使う前に利用者が整える。
 * @trace ARCH-000012
 */
export type LocalWorkAccessDenial =
  | "repository_manifest_missing"
  | "git_principal_unavailable";

/** 観測不能と、別の対象または認証できない本人をHTTPで区別する。 */
export function observeLocalWorkAccess(
  repository: Repository,
  repositoryId: string | undefined,
  signal?: AbortSignal,
  options?: Readonly<{ distinguishUnobservableGitPrincipal: true }>,
):
  | { status: "ready"; repositoryId: string; access: ResolvedWorkAccess }
  | { status: "denied"; reason?: LocalWorkAccessDenial }
  | { status: "unavailable" } {
  if (signal?.aborted) return { status: "denied" };
  const root = resolveVerifiedRepositoryRoot(repository);
  if (!root) return { status: "unavailable" };
  const initial = readLocalManifestBinding(root, repositoryId);
  if (initial.status === "missing")
    return { status: "denied", reason: "repository_manifest_missing" };
  if (initial.status !== "ready")
    return { status: initial.status === "blocked" ? "unavailable" : "denied" };
  const principal = observeLocalGitPrincipal(repository);
  if (
    principal.status === "unknown" &&
    options?.distinguishUnobservableGitPrincipal
  )
    return { status: "unavailable" };
  const principalId =
    principal.status === "read" ? principal.principalId : null;
  if (!principalId)
    return { status: "denied", reason: "git_principal_unavailable" };
  const { projectId } = initial.manifest;
  const localTargetIsCurrent = () =>
    resolveVerifiedRepositoryRoot(repository) === root && initial.isCurrent();
  // 識別を確認済みのルートに結び付ける。取れなければ軽い確認は常に失敗する。
  const rootIdentity = observeDirectoryIdentity(root);
  const gitIdentity = observeGitEntryIdentity(root);
  const localTargetIsUnchanged = () =>
    rootIdentity !== null &&
    gitIdentity !== null &&
    observeDirectoryIdentity(root) === rootIdentity &&
    observeGitEntryIdentity(root) === gitIdentity &&
    initial.isCurrent();
  const current = () => !signal?.aborted && localTargetIsCurrent();
  return {
    status: "ready",
    repositoryId: initial.manifest.repositoryId,
    access: {
      ...createWorkStorageTarget(repository, root, principalId, current),
      projectId,
      requester: { kind: "local", principalId },
      localTargetIsCurrent,
      localTargetIsUnchanged,
      authorizeWorkWrite: current,
      observeWriteAccess: () => (current() ? "ready" : "unavailable"),
      authorizeWorkRead: current,
      canOfferWorkActions: current,
    },
  };
}

/** 単体の活動・マイルストーン・記録を、同じManifestとGitの本人へ結び付ける。 @trace ARCH-000012 */
export function observeLocalContentAccess(
  repository: Repository,
  repositoryId: string | undefined,
  signal: AbortSignal,
) {
  const observed = observeLocalWorkAccess(repository, repositoryId, signal, {
    distinguishUnobservableGitPrincipal: true,
  });
  if (observed.status !== "ready") return observed;
  const { access } = observed;
  if (!access.authorizeWorkRead() || access.localTargetIsUnchanged?.() !== true)
    return { status: "unavailable" } as const;
  const observeWriteAccess = (): WriteAccessObservation => {
    if (!access.authorizeWorkRead()) return "unavailable";
    const principal = observeLocalGitPrincipal(repository);
    if (
      principal.status === "unknown" ||
      access.localTargetIsUnchanged?.() !== true ||
      signal.aborted
    )
      return "unavailable";
    return principal.principalId === access.principalId ? "ready" : "denied";
  };
  return {
    status: "ready",
    ownerRoot: access.root.directory,
    repositoryId: observed.repositoryId,
    projectId: access.projectId,
    observeWriteAccess,
    authorize: () => observeWriteAccess() === "ready",
  } as const;
}

/**
 * 共有で要求ごとに受け入れる本人の資格。送信（push）・名義（commit。マージ・プルの名義を含む）・取得（retrieval）。
 * @trace ARCH-000012
 */
export type WorkGitAction = "push" | "commit" | "retrieval";

/** 外部権限の照会は保存ロックの前に完了する。 @trace ARCH-000012 */
export async function resolveSharedWorkAccess(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
  gitActions: readonly WorkGitAction[] = [],
): Promise<ResolvedWorkAccess | null> {
  const push = gitActions.includes("push");
  const commit = gitActions.includes("commit");
  const retrieval = gitActions.includes("retrieval");
  const access = await resolveSharedDevelopmentAccess(
    root,
    session,
    repositoryId,
    write,
    signal,
    {
      reuseOriginConfiguration: true,
      ...(push && { admitPublication: true }),
      ...(commit && { admitCommit: true }),
      ...(retrieval && { admitRetrieval: true }),
    },
  );
  if (!access || signal.aborted) return null;
  const repository = getRepository(access.ownerRoot);
  if (repository.status !== "completed")
    throw new Error("execution_definition_repository_unavailable");
  const current = () =>
    !signal.aborted &&
    resolveVerifiedRepositoryRoot(repository.capability) === access.ownerRoot &&
    access.authorize();
  return {
    ...createWorkStorageTarget(
      repository.capability,
      access.ownerRoot,
      session.principal.userId,
      current,
    ),
    projectId: access.projectId,
    ...(access.workDispatchUnavailable && {
      workDispatchUnavailable: true as const,
    }),
    ...(access.gitHubBindingId && {
      requester: {
        kind: "shared" as const,
        principalId: session.principal.userId,
        accountBindingId: session.principal.accountBindingId,
        gitHubBindingId: access.gitHubBindingId,
        repositoryBindingId: access.repositoryBindingId,
        repositoryRegistrationId: access.repositoryRegistrationId,
      },
    }),
    ...(push && { publication: access.publication }),
    ...(commit && { commitIdentity: access.commitIdentity }),
    ...(retrieval && { retrieval: access.retrieval }),
    ...(access.readAdmittedOrigin && {
      readAdmittedOrigin: access.readAdmittedOrigin,
    }),
    sharedTarget: {
      ownerRoot: access.ownerRoot,
      projectId: access.projectId,
      repositoryBindingId: access.repositoryBindingId,
      gitHostRepositoryIdentity: access.gitHostRepositoryIdentity,
    },
    authorizeWorkWrite: () => write && current(),
    observeWriteAccess: () =>
      !write
        ? "denied"
        : current()
          ? "ready"
          : observeSharedWriteRefusal(access),
    authorizeWorkRead: () => !write && current(),
    // Read requests may display a capability without acquiring write authority.
    canOfferWorkActions: () => access.canWrite && current(),
  };
}

/**
 * ローカルの状態または共有のGitホスト照会から、現在の要求の権限を評価する。
 * 許可・拒否・観測不能を分け、Gitホスト未連携は専用の例外を伝播する。
 * 取消は入口と返す権限の再確認に使う。許可だけで対象を変更しない。
 * @trace ARCH-000012
 */
export async function evaluateWorkRequestPermission(
  scope: WorkRequestScope,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
  gitActions: readonly WorkGitAction[] = [],
  listenerIsCurrent?: () => boolean,
) {
  const bindListener = (access: ResolvedWorkAccess): ResolvedWorkAccess =>
    listenerIsCurrent
      ? {
          ...access,
          authorizeWorkWrite: () =>
            listenerIsCurrent() && access.authorizeWorkWrite(),
          observeWriteAccess: () =>
            listenerIsCurrent()
              ? (access.observeWriteAccess?.() ?? "unavailable")
              : "unavailable",
          authorizeWorkRead: () =>
            listenerIsCurrent() && access.authorizeWorkRead(),
          canOfferWorkActions: () =>
            listenerIsCurrent() && access.canOfferWorkActions(),
        }
      : access;
  if (listenerIsCurrent && !listenerIsCurrent())
    return { status: "denied", reason: undefined } as const;
  if (scope.kind === "local") {
    const observed = observeLocalWorkAccess(
      scope.repository,
      repositoryId,
      signal,
    );
    return observed.status === "ready"
      ? { ...observed, access: bindListener(observed.access) }
      : observed;
  }
  try {
    const access = await resolveSharedWorkAccess(
      scope.root,
      scope.session,
      repositoryId,
      write,
      signal,
      gitActions,
    );
    return access
      ? ({ status: "ready", access: bindListener(access) } as const)
      : ({ status: "denied", reason: undefined } as const);
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    return { status: "unavailable" } as const;
  }
}

/** TopicとMeetingが共用する種別確定済みの書込み入力。 @trace ARCH-000006 */
export type RecordWriteCommand =
  | Readonly<{
      operation: "create";
      input: Parameters<TopicMeetingAccess["topic"]["create"]>[0];
    }>
  | Readonly<{
      operation: "update";
      input: Parameters<TopicMeetingAccess["topic"]["update"]>[0];
    }>
  | Readonly<{
      operation: "delete";
      input: Parameters<TopicMeetingAccess["topic"]["delete"]>[0];
    }>;

export type RecordAction =
  | { kind: ProjectOperationRecordKind; command: RecordWriteCommand }
  | { kind: "topic"; command: TopicPromotionAction }
  | { kind: "meeting"; command: MeetingTreatment };
type RecordReadAccess = Readonly<{
  access: TopicMeetingAccess;
  repositoryId: string;
  writable: boolean;
  verify?: () => void;
  repositoryOnly?: true;
}>;

type RecordWriteResult =
  | TopicMeetingWriteResult
  | TopicPromotionCommandResult
  | MeetingOutcomeCommandResult
  | {
      status: "unavailable";
      reason: "record_publication_unconfirmed";
      effectState: "unknown";
    }
  | null;

/** 通信が渡す一覧の対象、ページと絞込み。 */
type RecordListInput = {
  kind: ProjectOperationRecordKind;
  cursor?: string;
  limit?: number;
  query?: TopicMeetingListQuery;
};

/** 通信から使う、対象決定済みの記録操作。 @trace ARCH-000012 */
export interface RecordOperations {
  write(action: RecordAction): Promise<RecordWriteResult>;
  list(input: RecordListInput): Promise<TopicMeetingListReadResult>;
  get(
    kind: ProjectOperationRecordKind,
    id: string,
    includeAccess?: boolean,
  ): Promise<RecordReadResult | null>;
}

interface RecordReadResult {
  readonly status: "completed" | "not_found";
  readonly record: ProjectOperationRecord | null;
  readonly markdown: string | null;
  readonly relations: readonly TopicMeetingRelation[];
  readonly repositoryId?: string;
  readonly writable?: boolean;
  readonly relationScope?: "repository";
}

function verifySharedRecordAccess(
  hosted: SharedRepositoryAccess,
  selected: AuthorizedRepository,
) {
  if (observeAuthorizedManifest(selected) !== "current")
    throw new Error("topic_meeting_access_unavailable");
  hosted.assertCurrent([selected]);
}

function createRecordOperations(
  signal: AbortSignal,
  prepare: (
    detail: boolean,
  ) => RecordReadAccess | null | Promise<RecordReadAccess | null>,
  write: RecordOperations["write"],
): RecordOperations {
  return {
    write,
    async list(input: RecordListInput) {
      let verify: (() => void) | undefined;
      const result = await readTopicMeetingList(
        input,
        {
          resolve: async () => {
            const chosen = await prepare(false);
            verify = chosen?.verify;
            return chosen?.access ?? null;
          },
        },
        signal,
      );
      if (result.status === "complete") verify?.();
      return result;
    },
    async get(
      kind: ProjectOperationRecordKind,
      id: string,
      includeAccess = false,
    ) {
      const chosen = await prepare(includeAccess);
      if (!chosen || signal.aborted) return null;
      const observed = chosen.access[kind].getDocumentWithRelations(id);
      const document = observed?.document;
      const result = {
        status: document ? ("completed" as const) : ("not_found" as const),
        record: document?.record ?? null,
        markdown: document?.markdown ?? null,
        relations: observed?.relations ?? [],
        ...(includeAccess && {
          repositoryId: chosen.repositoryId,
          writable: chosen.writable,
        }),
        ...(chosen.repositoryOnly
          ? { relationScope: "repository" as const }
          : {}),
      };
      chosen.verify?.();
      return result;
    },
  };
}

/** 固定する記録の書込み先と、受付時の認可を照合し直す入口。 @trace ARCH-000012 */
export type RecordWriteAccess = Readonly<{
  ownerRoot: string;
  projectId: string;
  authorize(): boolean;
  observeWriteAccess(): WriteAccessObservation;
}>;

function observeSharedWriteRefusal(access: {
  observeBinding(): SharedExecutionObservation;
}): WriteAccessObservation {
  const binding = access.observeBinding();
  return binding === "revoked" ? "denied" : "unavailable";
}

/** 起動リポジトリのManifestと本人を一要求に固定する。 @trace ARCH-000012 */
export function resolveLocalRecordAccess(
  root: string,
  repositoryId: string | undefined,
  signal: AbortSignal,
) {
  if (signal.aborted) return { status: "denied" } as const;
  const verified = getRepository(root);
  if (verified.status !== "completed")
    return { status: "unavailable" } as const;
  const access = observeLocalContentAccess(
    verified.capability,
    repositoryId,
    signal,
  );
  return access.status === "ready" && access.ownerRoot !== root
    ? ({ status: "unavailable" } as const)
    : access;
}

function verifyRecordWriteAccess(
  access: RecordWriteAccess,
  signal: AbortSignal,
) {
  if (signal.aborted || !access.authorize())
    throw new Error("topic_meeting_access_unavailable");
}

/** 起動リポジトリの既存文書操作だけに接続する。 @trace ARCH-000012 */
export function createLocalRecordOperations(
  root: string,
  repositoryId: string | undefined,
  signal: AbortSignal,
  admittedWrite?: RecordWriteAccess,
): RecordOperations {
  const resolve = () => {
    const access = resolveLocalRecordAccess(root, repositoryId, signal);
    return access.status === "ready" ? access : null;
  };
  return createRecordOperations(
    signal,
    () => {
      const selected = resolve();
      return (
        selected && {
          access: {
            topic: createTopicOperations(root, selected.projectId),
            meeting: createMeetingOperations(root, selected.projectId),
          },
          verify: () => verifyRecordWriteAccess(selected, signal),
          repositoryId: selected.repositoryId,
          writable: true,
        }
      );
    },
    async (action) => {
      const selected = admittedWrite ?? resolve();
      return selected
        ? writeVerifiedRecord(
            root,
            selected.projectId,
            () => verifyRecordWriteAccess(selected, signal),
            action,
          )
        : null;
    },
  );
}

/** 指定した共有Repositoryの記録操作を、読み書き別の認可に結び付ける。 */
export function createSharedRecordOperations(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  signal: AbortSignal,
  admittedWrite?: RecordWriteAccess,
): RecordOperations {
  const prepare = async () => {
    const hosted = await resolveSharedRepositories(
      root,
      session,
      signal,
      repositoryId,
    );
    if (signal.aborted) return null;
    const selected = hosted?.repositories[0];
    if (!hosted || !selected) return null;
    hosted.assertDirectory(selected);
    const access = resolveTopicMeetingAccess(
      [selected],
      repositoryId,
      hosted.signal,
      "topic_meeting_access_unavailable",
    );
    return access
      ? {
          access,
          repositoryId,
          writable: hosted.canWrite(repositoryId),
          repositoryOnly: true as const,
          verify: () => verifySharedRecordAccess(hosted, selected),
        }
      : null;
  };
  return createRecordOperations(signal, prepare, (action) => {
    if (!admittedWrite)
      return executeSharedRecordWrite(
        root,
        session,
        repositoryId,
        signal,
        action,
      );
    return writeVerifiedRecord(
      admittedWrite.ownerRoot,
      admittedWrite.projectId,
      () => verifyRecordWriteAccess(admittedWrite, signal),
      action,
    );
  });
}

/**
 * 今回の許可集合から指定先のTopic／Meeting操作を構成する。
 * @responsibility Relationと保存Ownerを同じ認可集合へ結合する。
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @input 今回AM確認済み集合、明示ID、所有Signal、既存入口の固定拒否理由。
 * @returns 指定先のDomain操作またはnull。
 * @precondition 各入口が現在の許可集合を得て、用途固有の最終確認を行う。
 * @postcondition Relationは同Projectの今回許可対象だけ。
 * @effect 検証済みRootから既存Domain操作を構成する。
 * @failure 取消・Root不明は固定例外。
 * @invariant 操作構成を次要求の認可証明として保持しない。
 * @boundary 今回のAM集合と既存Domain操作。
 * @security Root・資格を公開結果へ渡さない。
 * @concurrency AMを再取得せず同じ短命集合を使う。
 */
export function resolveTopicMeetingAccess(
  repositories: readonly Pick<
    AuthorizedRepository,
    "repositoryId" | "manifest" | "root"
  >[],
  repositoryId: string,
  signal: AbortSignal,
  unavailableReason:
    | "workbench_local_records_unavailable"
    | "topic_meeting_access_unavailable",
): TopicMeetingAccess | null {
  const selected = repositories.find(
    (entry) => entry.repositoryId === repositoryId,
  );
  if (!selected) return null;
  const sources = repositories
    .filter((entry) => entry.manifest.projectId === selected.manifest.projectId)
    .map((entry) => {
      if (signal.aborted) throw new Error(unavailableReason);
      return {
        repositoryId: entry.repositoryId,
        projectId: entry.manifest.projectId,
        application: {
          topic: createTopicOperations(entry.root, entry.manifest.projectId),
          meeting: createMeetingOperations(
            entry.root,
            entry.manifest.projectId,
          ),
        },
      };
    });
  if (signal.aborted) throw new Error(unavailableReason);
  return federateTopicMeetingRelations(repositoryId, sources);
}

/** 正式な文書操作への一度の配送。 */
export function executeRecordWrite(
  access: TopicMeetingAccess,
  { kind, command }: RecordAction,
) {
  if (command.operation === "promote")
    return executeTopicAction(access.topic, command);
  if (command.operation === "treat-outcome")
    return executeMeetingAction(access.meeting, command);
  return kind === "topic"
    ? executeTopicAction(access.topic, command)
    : executeMeetingAction(access.meeting, command);
}

/** 外部照会はLock外。Lock内で行うのはローカルの現在確認だけ。 */
async function executeSharedRecordWrite(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  signal: AbortSignal,
  action: RecordAction,
) {
  const hosted = await resolveSharedRepositories(
    root,
    session,
    signal,
    repositoryId,
    "write",
  );
  if (signal.aborted) return null;
  const selected = hosted?.repositories[0];
  if (!hosted || !selected) return null;
  const verify = () => verifySharedRecordAccess(hosted, selected);
  hosted.assertDirectory(selected);
  return writeVerifiedRecord(
    selected.root,
    selected.manifest.projectId,
    verify,
    action,
  );
}

async function writeVerifiedRecord(
  root: string,
  projectId: string,
  verify: () => void,
  action: RecordAction,
) {
  let publicationAttempted = false;
  const beforeWrite = (phase: "stage" | "publish") => {
    verify();
    if (phase === "publish") publicationAttempted = true;
  };
  try {
    const access = {
      topic: createTopicOperations(root, projectId, beforeWrite),
      meeting: createMeetingOperations(root, projectId, beforeWrite),
    };
    const result = executeRecordWrite(access, action);
    // 同期保存中に到着した切断を受け、現在の認可を再照合してから結果を公開する。
    if (publicationAttempted) await waitForWorkTimer(0);
    verify();
    return result;
  } catch (error) {
    if (!publicationAttempted && !(error instanceof AggregateError))
      throw error;
    // Effect発行後は、認可を失っても無保存や巻戻しとは扱わない。
    return {
      status: "unavailable" as const,
      reason: "record_publication_unconfirmed" as const,
      effectState: "unknown" as const,
    };
  }
}
