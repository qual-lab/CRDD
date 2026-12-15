/**
 * ブラウザーセッション・管理セッションとGit連携の状態遷移を所有する。
 * @responsibility セッションの受付、期限切れ、終了、本人の連携資格との相関を管理する。
 * @trace ARCH-000012
 * @boundary HTTP、Cookie、OAuthの往復は扱わず、確認済みの本人と操作だけを受ける。
 */
import { createHash, randomBytes } from "node:crypto";
import {
  type AccessRole,
  type AccountAccessPrincipal,
  type AccountBinding,
  evaluateManagementPermission,
  type FilesystemStoreRoot,
  updateGitHubAccountLink,
} from "@qual-lab/crdd-access-management";
import type {
  ApprovedGitHostConnection,
  GitHostConnections,
  ReadGitHost,
} from "../git-host/host.ts";
import type { RepositoryScope } from "../service/scope.ts";
import { createSharedAccessSession } from "./access.ts";
import { matchesSecret } from "./secret.ts";

export type VerifiedIdentity = Readonly<{ issuer: string; subject: string }>;
export type InvitationProof = Readonly<{
  digest: string;
  email: string;
  emailVerified: true;
}>;
export type AccountObservation =
  | {
      status: "completed";
      account: AccountBinding & { username: string; role: AccessRole };
    }
  | { status: "rejected" }
  | { status: "unavailable" };

export type ManagementSessionObservation = Readonly<{
  principal: AccountAccessPrincipal;
  formToken: string;
  readGitHost: ReadGitHost;
  readHostToken: (host: string) => string | null;
}>;

export type ManagementSessionChange =
  | { status: "opened"; id: string }
  | {
      status:
        | "closed"
        | "no_session"
        | "cancelled"
        | "rejected"
        | "unavailable";
    };

export type SessionGitHost = Readonly<{
  host: string;
  cancelPending: (id: string) => void;
  links: GitHostConnections;
}>;

export const digestInvitation = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const managementSessionLifetimeSeconds = 5 * 60;
export const clientSessionLifetimeSeconds = 30 * 60;
export interface SharedSessionLimits {
  readonly total: number;
  readonly perAccount: number;
}

export const defaultSharedSessionLimits: SharedSessionLimits = Object.freeze({
  total: 128,
  perAccount: 4,
});

interface ManagementSession {
  readonly id: string;
  readonly formToken: string;
  readonly expiresAt: number;
}

/** 現在の管理権限と元セッションの期限から短命の管理セッションを発行する。 */
function openManagementSession(
  role: AccessRole,
  sessionExpiresAt: number,
): ManagementSession | null {
  if (
    evaluateManagementPermission(role, {
      operation: "openManagementSession",
    }) !== "allowed"
  )
    return null;
  return {
    id: randomBytes(32).toString("base64url"),
    formToken: randomBytes(32).toString("base64url"),
    expiresAt: Math.min(
      sessionExpiresAt,
      Date.now() + managementSessionLifetimeSeconds * 1_000,
    ),
  };
}

type ClientSession = {
  identity: Readonly<{ issuer: string; subject: string }>;
  binding: Readonly<{ userId: string; accountBindingId: string }>;
  expiresAt: number;
  management?: ManagementSession;
  gitHostReferences: Map<string, string>;
};

/** 入口のCookieに依存せず、本人ごとの容量・期限と接続の置換を管理する。 */
function createClientSessions(
  limits: SharedSessionLimits,
  onRemove: (id: string, discarded?: ClientSession) => void,
) {
  const sessions = new Map<string, ClientSession>();
  const remove = (id: string, reason: "ended" | "removed" = "removed") => {
    onRemove(id, reason === "removed" ? sessions.get(id) : undefined);
    sessions.delete(id);
  };
  const read = (id: string) => {
    const session = sessions.get(id);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      remove(id, "ended");
      return null;
    }
    return { token: id, session };
  };
  const hasCapacity = (now = Date.now()) => {
    for (const [key, session] of sessions)
      if (session.expiresAt <= now) remove(key, "ended");
    return sessions.size < limits.total;
  };
  const start = (
    id: string,
    identity: ClientSession["identity"],
    { userId, accountBindingId }: ClientSession["binding"],
    previous?: string,
  ) => {
    const now = Date.now();
    const capacity = hasCapacity(now);
    const owned = [...sessions].filter(
      ([, session]) =>
        session.binding.userId === userId &&
        session.binding.accountBindingId === accountBindingId,
    );
    const replace = owned.find(([key]) => key === previous)?.[0];
    const remaining = owned.filter(([key]) => key !== replace);
    const excess = remaining.slice(
      0,
      Math.max(0, remaining.length - limits.perAccount + 1),
    );
    if (!capacity && !replace && excess.length === 0) return false;
    sessions.set(id, {
      identity,
      binding: { userId, accountBindingId },
      expiresAt: now + clientSessionLifetimeSeconds * 1_000,
      gitHostReferences: new Map(),
    });
    if (replace) remove(replace);
    for (const [key] of excess) remove(key, "ended");
    return true;
  };
  return {
    sessions: sessions as ReadonlyMap<string, ClientSession>,
    read,
    hasCapacity,
    start,
    remove,
  };
}

export function createBrowserSessions({
  readAccount,
  acceptInvitation,
  invalidateMcpAccount,
  readGitHost,
  repositoryScope,
  gitHosts,
  accessRoot,
  limits = defaultSharedSessionLimits,
}: Readonly<{
  readAccount: (
    identity: VerifiedIdentity,
    session?: AccountBinding,
  ) => AccountObservation;
  acceptInvitation:
    | ((
        identity: VerifiedIdentity,
        proof: InvitationProof,
      ) => AccountObservation)
    | undefined;
  invalidateMcpAccount: ((userId: string) => void) | undefined;
  readGitHost: ReadGitHost;
  repositoryScope: RepositoryScope;
  gitHosts: ReadonlyMap<string, SessionGitHost>;
  accessRoot?: FilesystemStoreRoot;
  limits?: SharedSessionLimits;
}>) {
  const {
    sessions,
    read,
    hasCapacity,
    start,
    remove: removeSession,
  } = createClientSessions(limits, (id) => {
    for (const host of gitHosts.values()) host.cancelPending(id);
  });

  const readSession = (token: string | undefined) =>
    token ? read(token) : null;
  // ログイン前に未確認の利用者へ他人の枠を割り当てない。
  const canBeginLogin = (token?: string, invitation = false) => {
    if (hasCapacity()) return true;
    if (invitation) return false;
    const entry = readSession(token);
    return (
      entry !== null &&
      readAccount(entry.session.identity, entry.session.binding).status ===
        "completed"
    );
  };
  const readManagement = (
    token: string | undefined,
    managementId: string | null | undefined,
  ): ManagementSessionObservation | null => {
    const entry = readSession(token);
    const management = entry?.session.management;
    if (
      !entry ||
      !management ||
      management.expiresAt <= Date.now() ||
      !matchesSecret(managementId, management.id)
    )
      return null;
    const references = new Map(entry.session.gitHostReferences);
    return {
      principal: {
        kind: "account",
        ...entry.session.binding,
        expiresAt: management.expiresAt,
      },
      formToken: management.formToken,
      readGitHost,
      readHostToken: (host) =>
        sessions.get(entry.token) === entry.session &&
        entry.session.management === management &&
        management.expiresAt > Date.now() &&
        references.has(host) &&
        entry.session.gitHostReferences.get(host) === references.get(host)
          ? activeHostToken(entry.session, host)
          : null,
    };
  };
  const changeManagement = (
    token: string | undefined,
    operation: "open" | "close",
    isActive: () => boolean,
  ): ManagementSessionChange => {
    const entry = readSession(token);
    if (!entry) return { status: "no_session" } as const;
    if (operation === "close") {
      if (!isActive()) return { status: "cancelled" } as const;
      delete entry.session.management;
      return { status: "closed" } as const;
    }
    const current = readAccount(entry.session.identity, entry.session.binding);
    if (current.status !== "completed") return current;
    if (!isActive()) return { status: "cancelled" } as const;
    const management = openManagementSession(
      current.account.role,
      entry.session.expiresAt,
    );
    if (!management) return { status: "rejected" } as const;
    entry.session.management = management;
    return { status: "opened", id: management.id } as const;
  };
  const readCurrent = (
    token: string | undefined,
    discardRejectedSession = true,
  ): AccountObservation => {
    const entry = readSession(token);
    if (!entry) return { status: "rejected" };
    const { token: sessionId, session } = entry;
    const current = readAccount(session.identity, session.binding);
    if (current.status === "rejected" && discardRejectedSession)
      removeSession(sessionId);
    return current;
  };
  const activeHostToken = (
    session: NonNullable<ReturnType<typeof sessions.get>>,
    host: string,
  ) => {
    const reference = session.gitHostReferences.get(host);
    const gitHost = gitHosts.get(host);
    return session.expiresAt > Date.now() && reference && gitHost
      ? gitHost.links.read(reference, session.binding)
      : null;
  };
  const readSharedAccessSession = (token: string | undefined) => {
    const entry = readSession(token);
    if (!entry) return null;
    const references = new Map(entry.session.gitHostReferences);
    const isCurrent = () =>
      sessions.get(entry.token) === entry.session &&
      entry.session.expiresAt > Date.now();
    return createSharedAccessSession({
      principal: {
        kind: "account" as const,
        ...entry.session.binding,
        expiresAt: entry.session.expiresAt,
      },
      browserSessionKey: entry.session,
      isCurrent,
      readGitHost,
      repositoryScope,
      readReference: (host) => {
        const reference = references.get(host);
        return entry.session.gitHostReferences.get(host) === reference
          ? reference
          : null;
      },
      readToken: (host) => activeHostToken(entry.session, host),
      readCommitIdentity: (host, reference) =>
        gitHosts
          .get(host)
          ?.links.readCommitIdentity(reference, entry.session.binding) ?? null,
    });
  };
  const readMcpReferences = (token: string | undefined) => {
    const entry = readSession(token);
    const references = new Map<string, string>();
    if (entry)
      for (const [host, reference] of entry.session.gitHostReferences)
        if (activeHostToken(entry.session, host))
          references.set(host, reference);
    return references;
  };

  function completeLogin(
    identity: VerifiedIdentity,
    invitation: InvitationProof | undefined,
    token: string | undefined,
  ) {
    const id = randomBytes(32).toString("base64url");
    if (sessions.has(id)) return { status: "unavailable" } as const;
    if (invitation && !hasCapacity())
      return { status: "capacity_unavailable" } as const;
    const account = invitation
      ? acceptInvitation?.(identity, invitation)
      : readAccount(identity);
    if (!account) return { status: "rejected" } as const;
    if (account.status !== "completed") return account;
    if (!start(id, identity, account.account, token))
      return { status: "capacity_unavailable" } as const;

    return { status: "started", id } as const;
  }
  async function signOut(token: string | undefined) {
    const entry = readSession(token);
    if (token) removeSession(token, "ended");
    const account = entry
      ? readAccount(entry.session.identity, entry.session.binding)
      : { status: "rejected" as const };
    if (account.status === "unavailable") return account.status;
    const revocations: Promise<boolean>[] = [];
    if (account.status === "completed") {
      invalidateMcpAccount?.(account.account.userId);
      for (const gitHost of gitHosts.values()) {
        for (const [id, session] of sessions)
          if (session.binding.userId === account.account.userId) {
            gitHost.cancelPending(id);
            session.gitHostReferences.delete(gitHost.host);
          }
        revocations.push(gitHost.links.signOut(account.account.userId));
      }
    }
    return (await Promise.all(revocations)).every(Boolean)
      ? account.status
      : "revocation_unavailable";
  }
  function readGitAccount(token: string | undefined) {
    const account = readCurrent(token);
    if (account.status !== "completed") return account;
    const session = token && sessions.get(token);
    if (!token || !session) return { status: "rejected" } as const;
    const isLive = () =>
      sessions.get(token) === session && session.expiresAt > Date.now();
    const isCurrent = () =>
      isLive() && readCurrent(token).status === "completed" && isLive();
    const principal: AccountAccessPrincipal = {
      kind: "account",
      ...session.binding,
      expiresAt: session.expiresAt,
    };
    return {
      status: "completed" as const,
      id: token,
      connected: (host: string) => activeHostToken(session, host) !== null,
      isCurrent,
      save(host: string, approved: ApprovedGitHostConnection | null) {
        const gitHost = gitHosts.get(host);
        if (
          !gitHost ||
          !approved ||
          approved.expiresAt <= Date.now() ||
          !isCurrent() ||
          approved.expiresAt <= Date.now()
        )
          return false;
        let persistenceUnavailable = false;
        const reference = gitHost.links.save(
          session.binding,
          approved,
          () => {
            const active = new Set<string>();
            const now = Date.now();
            for (const [id, other] of sessions) {
              // 更新対象ブラウザーの旧参照は、別連携への切替が成立すれば不要。
              if (id === token || other.expiresAt <= now) continue;
              const reference = other.gitHostReferences.get(gitHost.host);
              if (reference) active.add(reference);
            }
            return active;
          },
          gitHost.host === "github.com" && accessRoot
            ? (reserve) => {
                const durable = updateGitHubAccountLink(
                  accessRoot,
                  principal,
                  { kind: "link", accountId: approved.accountId, reserve },
                  isLive,
                );
                persistenceUnavailable = durable.status === "unavailable";
                return durable.status === "completed"
                  ? durable.gitHubBindingId
                  : null;
              }
            : undefined,
        );
        if (!reference) return persistenceUnavailable ? "unavailable" : false;
        session.gitHostReferences.set(gitHost.host, reference);

        return true;
      },
      async disconnect(host: string) {
        const gitHost = gitHosts.get(host);
        if (!gitHost) return "absent" as const;
        gitHost.cancelPending(token);
        const reference = session.gitHostReferences.get(gitHost.host);
        if (!reference) return "absent" as const;
        if (
          accessRoot &&
          gitHost.host === "github.com" &&
          updateGitHubAccountLink(
            accessRoot,
            principal,
            { kind: "unlink", gitHubBindingId: reference },
            isLive,
          ).status !== "completed"
        )
          return "unavailable" as const;
        const confirmed = await gitHost.links.disconnect(
          reference,
          session.binding,
        );
        if (session.gitHostReferences.get(gitHost.host) === reference)
          session.gitHostReferences.delete(gitHost.host);
        return confirmed;
      },
    };
  }
  const close = () => {
    for (const id of sessions.keys()) removeSession(id);
    for (const host of gitHosts.values()) host.links.close();
  };
  return Object.freeze({
    completeLogin,
    signOut,
    readCurrent,
    readManagement,
    changeManagement,
    readSharedAccessSession,
    readMcpReferences,
    canBeginLogin,
    readGitAccount,
    close,
  });
}
