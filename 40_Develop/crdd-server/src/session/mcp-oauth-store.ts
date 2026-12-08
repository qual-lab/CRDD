/**
 * 組込みMCP認可サーバーの記録上限・同意・失効を管理する。
 * @packageDocumentation
 * @responsibility 同じサーバー内で、同意前の記録と有効な認可の寿命・失効を管理する。
 * @trace ARCH-000012
 * @boundary oidc-providerのAdapterと、同一サーバー内の認可状態。HTTPは扱わない。
 */
import { AsyncLocalStorage } from "node:async_hooks";
import {
  type Adapter,
  type AdapterFactory,
  type AdapterPayload,
  errors,
} from "oidc-provider";
import { readMcpAccountSubject } from "./access.ts";

const maximumActive = 2_048;
const maximumActivePerUser = 64;
const maximumIssuedPerUser = 32;
export const maximumPending = 256;
const maximumLifetimeSeconds = 30 * 60;
export const mcpConsentedSessionLifetimeSeconds = maximumLifetimeSeconds;
const pendingSessionLifetimeSeconds = 5 * 60;
const maximumRecordBytes = 32 * 1_024;

/** 組込み認可サーバーの保存部品と、現在の同意を扱う接続。 @trace ARCH-000012 */
export interface McpOAuthStore {
  (name: string): Adapter;
  readonly hasCurrentToken: (token: string, subject: string) => boolean;
  readonly bindGrantHosts: (
    grantId: string,
    subject: string,
    references: ReadonlyMap<string, string>,
  ) => boolean;
  readonly readGrantHostReference: (
    token: string,
    subject: string,
    host: string,
  ) => string | null;
  readonly collectGrantHostReferences: (host: string) => Set<string>;
  readonly observeSubject: (subject: string) => boolean;
  readonly hasPendingInteraction: (id: string) => boolean;
  readonly canStart: () => boolean;
  readonly runRequest: <T>(handle: () => Promise<T>) => Promise<T>;
  readonly invalidateUser: (userId: string) => void;
}

/** 認可途中の枠を分け、確定済みの認可は上限でも追い出さない。 @trace ARCH-000012 */
export function createMcpOAuthStore(): McpOAuthStore {
  type Record = {
    kind: string;
    payload: AdapterPayload;
    expiresAt: number;
    owner?: string;
    hostReferences?: ReadonlyMap<string, string>;
  };
  const state = new Map<string, Record>();
  const pending = new Map<string, Record>();
  const canStart = (now = Date.now()) => {
    if (pending.size >= maximumPending)
      for (const [key, record] of pending)
        if (record.expiresAt <= now) pending.delete(key);
    return pending.size < maximumPending;
  };
  const stored = (key: string) => state.get(key) ?? pending.get(key);
  const forget = (key: string) => {
    state.delete(key);
    pending.delete(key);
  };
  function* records() {
    yield* state;
    yield* pending;
  }
  const isPending = (kind: string, payload: AdapterPayload) =>
    kind === "Interaction" ||
    kind === "PushedAuthorizationRequest" ||
    (kind === "Session" &&
      !Object.entries(payload.authorizations ?? {}).some(
        ([clientId, authorization]) => {
          if (!payload.accountId || !authorization.grantId) return false;
          const grant = state.get(`Grant:${authorization.grantId}`);
          return (
            grant !== undefined &&
            grant.expiresAt > Date.now() &&
            grant.payload.accountId === payload.accountId &&
            grant.payload.clientId === clientId
          );
        },
      ));
  // ログアウトとの競合だけを追跡し、終了した要求の記録は残さない。
  type RequestSubjects = {
    observed: Set<string>;
    revoked: Set<string>;
    pendingRecords: Set<string>;
    pendingSessionKeys: Map<string, string>;
    pendingSessionDeadlines: Map<string, number>;
  };
  const requestSubjects = new AsyncLocalStorage<RequestSubjects>();
  const active = new Set<RequestSubjects>();
  const userIdOf = (subject: unknown) =>
    typeof subject === "string"
      ? readMcpAccountSubject(subject)?.userId
      : undefined;
  const relatedGrants = (payload: AdapterPayload) => [
    payload.grantId,
    payload.result?.consent?.grantId,
    payload.lastSubmission?.consent?.grantId,
  ];
  const directUsers = (payload: AdapterPayload) =>
    [
      payload.accountId,
      payload.session?.accountId,
      payload.result?.login?.accountId,
      payload.lastSubmission?.login?.accountId,
    ].flatMap((subject) => userIdOf(subject) ?? []);
  const activeOwner = (payload: AdapterPayload) => {
    const owners = new Set(directUsers(payload));
    for (const id of relatedGrants(payload)) {
      const grant = id === undefined ? undefined : state.get(`Grant:${id}`);
      if (grant && grant.expiresAt > Date.now()) {
        for (const owner of directUsers(grant.payload)) owners.add(owner);
      }
    }
    if (owners.size > 1) throw new Error("mcp_oauth_state_owner_invalid");
    return owners.values().next().value;
  };
  const issued = (kind: string) =>
    kind === "AccessToken" || kind === "AuthorizationCode";
  const observeUser = (userId: string) => {
    const request = requestSubjects.getStore();
    request?.observed.add(userId);
    return request?.revoked.has(userId) !== true;
  };
  const stillAuthorized = (payload: AdapterPayload, writing = false) => {
    if (!directUsers(payload).every(observeUser)) return false;
    for (const grantId of relatedGrants(payload)) {
      if (grantId === undefined) continue;
      const grant = state.get(`Grant:${grantId}`);
      if (
        writing &&
        requestSubjects.getStore() &&
        (!grant || grant.expiresAt <= Date.now())
      )
        return false;
      if (grant && !directUsers(grant.payload).every(observeUser)) return false;
    }
    return true;
  };
  const adapter: AdapterFactory = (kind) => {
    const key = (id: string) => `${kind}:${id}`;
    const remember = (recordKey: string, payload: AdapterPayload) => {
      const request = requestSubjects.getStore();
      request?.pendingRecords.add(recordKey);
      if (kind === "Session" && payload.uid && request) {
        request.pendingSessionKeys.set(payload.uid, recordKey);
        const deadline = pending.get(recordKey)?.expiresAt;
        if (deadline !== undefined)
          request.pendingSessionDeadlines.set(payload.uid, deadline);
      }
    };
    const lookup = (id: string) => {
      const record = stored(key(id));
      if (!record || record.expiresAt > Date.now()) return record;
      forget(key(id));
      return undefined;
    };
    const findField = (field: "uid" | "userCode", value: string) => {
      const now = Date.now();
      for (const [recordKey, record] of records()) {
        if (
          record.kind === kind &&
          record.expiresAt > now &&
          record.payload[field] === value &&
          stillAuthorized(record.payload)
        ) {
          if (pending.has(recordKey)) remember(recordKey, record.payload);
          return structuredClone(record.payload);
        }
      }
      return undefined;
    };
    return {
      async upsert(id, payload, ttl) {
        if (!stillAuthorized(payload, true))
          throw new Error("mcp_oauth_account_logged_out");
        if (
          typeof ttl !== "number" ||
          !Number.isSafeInteger(ttl) ||
          ttl < 1 ||
          ttl > maximumLifetimeSeconds
        )
          throw new Error("mcp_oauth_state_lifetime_invalid");
        if (Buffer.byteLength(JSON.stringify(payload)) > maximumRecordBytes)
          throw new Error("mcp_oauth_state_record_limit");
        const recordKey = key(id);
        const now = Date.now();
        const previous = lookup(id);
        const request = requestSubjects.getStore();
        const priorSessionKey =
          kind === "Session" && payload.uid
            ? request?.pendingSessionKeys.get(payload.uid)
            : undefined;
        const priorSessionDeadline =
          kind === "Session" && payload.uid
            ? request?.pendingSessionDeadlines.get(payload.uid)
            : undefined;
        if (
          (request?.pendingRecords.has(recordKey) && !previous) ||
          (priorSessionDeadline !== undefined && priorSessionDeadline <= now) ||
          (priorSessionKey &&
            priorSessionKey !== recordKey &&
            (stored(priorSessionKey)?.expiresAt ?? 0) <= now)
        )
          throw new Error("mcp_oauth_interaction_unavailable");
        const beforeConsent = isPending(kind, payload);
        const bucket = beforeConsent ? pending : state;
        const limit = beforeConsent ? maximumPending : maximumActive;
        // 現行のコード・トークン等は、格納時点の本人に結合する。
        // 同意が後で消滅しても、残存レコードを別の本人の枠へ移さない。
        const resolvedOwner = activeOwner(payload);
        const owner = resolvedOwner ?? previous?.owner;
        if (
          resolvedOwner !== undefined &&
          previous?.owner !== undefined &&
          previous.owner !== resolvedOwner
        )
          throw new Error("mcp_oauth_state_owner_invalid");
        let replace: string | undefined;
        const pendingClient =
          kind === "Interaction" ? payload.params?.client_id : undefined;
        const superseded: string[] = [];
        if (
          beforeConsent &&
          resolvedOwner &&
          typeof pendingClient === "string" &&
          pendingClient
        ) {
          for (const [entry, record] of pending)
            if (
              entry !== recordKey &&
              record.kind === "Interaction" &&
              !record.payload.result?.consent &&
              record.owner === resolvedOwner &&
              record.payload.params?.client_id === pendingClient
            )
              superseded.push(entry);
        }
        if (!beforeConsent && owner && !state.has(recordKey)) {
          let count = 0;
          let issuedCount = 0;
          let oldestIssued: string | undefined;
          for (const [entry, record] of state) {
            if (record.owner !== owner || record.expiresAt <= now) continue;
            count++;
            if (!issued(record.kind)) continue;
            issuedCount++;
            oldestIssued ??= entry;
          }
          if (
            count >= maximumActivePerUser ||
            (issued(kind) && issuedCount >= maximumIssuedPerUser)
          ) {
            if (!issued(kind) || oldestIssued === undefined)
              throw new Error("mcp_oauth_state_owner_capacity");
            replace = oldestIssued;
          }
        }
        if (
          beforeConsent &&
          !bucket.has(recordKey) &&
          !canStart(now) &&
          !superseded.some((entry) => pending.has(entry))
        ) {
          const error = new errors.OIDCProviderError(
            503,
            "temporarily_unavailable",
          );
          error.allow_redirect = false;
          throw error;
        }
        if (!beforeConsent && bucket.size >= limit && !bucket.has(recordKey)) {
          for (const [entry, record] of bucket)
            if (record.expiresAt <= now) bucket.delete(entry);
          if (bucket.size >= limit && replace === undefined) {
            throw new Error("mcp_oauth_state_capacity");
          }
        }
        // 認可コード等の消費は同一プロセス内で、awaitを挟まずに確定する。
        if (kind === "ReplayDetection" && previous)
          throw new Error("mcp_oauth_replay");
        const owned = structuredClone(payload);
        if (previous?.payload.consumed)
          owned.consumed = previous.payload.consumed;
        if (replace !== undefined) state.delete(replace);
        for (const entry of superseded) pending.delete(entry);
        (beforeConsent ? state : pending).delete(recordKey);
        bucket.set(recordKey, {
          kind,
          payload: owned,
          expiresAt:
            kind === "Session" && beforeConsent
              ? Math.min(
                  now + Math.min(ttl, pendingSessionLifetimeSeconds) * 1_000,
                  pending.get(recordKey)?.expiresAt ?? Infinity,
                  priorSessionDeadline ?? Infinity,
                )
              : now + ttl * 1_000,
          ...(owner === undefined ? {} : { owner }),
          ...(kind === "Grant" &&
          previous?.payload.accountId === owned.accountId &&
          previous?.payload.clientId === owned.clientId &&
          previous?.hostReferences
            ? { hostReferences: previous.hostReferences }
            : {}),
        });
        if (beforeConsent) remember(recordKey, owned);
      },
      async find(id) {
        const record = lookup(id);
        if (record && pending.has(key(id))) remember(key(id), record.payload);
        return record && stillAuthorized(record.payload)
          ? structuredClone(record.payload)
          : undefined;
      },
      async findByUid(uid) {
        return findField("uid", uid);
      },
      async findByUserCode(userCode) {
        return findField("userCode", userCode);
      },
      async consume(id) {
        const record = lookup(id);
        if (
          !record ||
          !stillAuthorized(record.payload) ||
          record.payload.consumed
        )
          throw new Error("mcp_oauth_state_already_consumed");
        record.payload.consumed = Math.floor(Date.now() / 1_000);
      },
      async destroy(id) {
        if (kind === "Session") {
          const known = lookup(id)?.payload.uid;
          const request = requestSubjects.getStore();
          // oidc-providerが存続中の旧IDを明示破棄する場合だけ、同じUIDのID振替を許す。
          if (known && request?.pendingSessionKeys.get(known) === key(id))
            request.pendingSessionKeys.delete(known);
        }
        forget(key(id));
      },
      async revokeByGrantId(grantId) {
        for (const [recordKey, record] of records())
          if (record.kind === kind && record.payload.grantId === grantId)
            forget(recordKey);
      },
    };
  };
  const currentGrant = (token: string, subject: string) => {
    const userId = userIdOf(subject);
    const now = Date.now();
    const access = state.get(`AccessToken:${token}`);
    const grantId = access?.payload.grantId;
    const grant = grantId && state.get(`Grant:${grantId}`);
    if (
      !userId ||
      !access ||
      access.expiresAt <= now ||
      access.payload.accountId !== subject ||
      !grantId ||
      !grant ||
      grant.expiresAt <= now ||
      grant.payload.accountId !== subject
    )
      return undefined;
    return grant;
  };
  return Object.assign(adapter, {
    canStart,
    hasPendingInteraction(id: string) {
      const record = pending.get(`Interaction:${id}`);
      return record !== undefined && record.expiresAt > Date.now();
    },
    /** 照会済みのトークンと同意が、受付時点でまだ有効か確認する。 */
    hasCurrentToken(token: string, subject: string) {
      return currentGrant(token, subject) !== undefined;
    },
    bindGrantHosts(
      grantId: string,
      subject: string,
      references: ReadonlyMap<string, string>,
    ) {
      const grant = state.get(`Grant:${grantId}`);
      if (
        !grant ||
        grant.expiresAt <= Date.now() ||
        grant.payload.accountId !== subject ||
        grant.hostReferences ||
        !stillAuthorized(grant.payload)
      )
        return false;
      grant.hostReferences = new Map(references);
      return true;
    },
    readGrantHostReference(token: string, subject: string, host: string) {
      return currentGrant(token, subject)?.hostReferences?.get(host) ?? null;
    },
    /** 容量整理のときだけ、未満了の同意で使う参照を返す。 */
    collectGrantHostReferences(host: string) {
      const references = new Set<string>();
      const now = Date.now();
      for (const record of state.values()) {
        if (record.kind !== "Grant" || record.expiresAt <= now) continue;
        const reference = record.hostReferences?.get(host);
        if (reference !== undefined) references.add(reference);
      }
      return references;
    },
    observeSubject(subject: string) {
      const userId = userIdOf(subject);
      return userId !== undefined && observeUser(userId);
    },
    async runRequest<T>(handle: () => Promise<T>): Promise<T> {
      const request = {
        observed: new Set<string>(),
        revoked: new Set<string>(),
        pendingRecords: new Set<string>(),
        pendingSessionKeys: new Map<string, string>(),
        pendingSessionDeadlines: new Map<string, number>(),
      };
      active.add(request);
      try {
        return await requestSubjects.run(request, handle);
      } finally {
        active.delete(request);
      }
    },
    invalidateUser(userId: string) {
      for (const request of active)
        if (request.observed.has(userId)) request.revoked.add(userId);
      const grants = new Set<string>();
      for (const [key, record] of records())
        if (
          record.kind === "Grant" &&
          directUsers(record.payload).includes(userId)
        )
          grants.add(key.slice("Grant:".length));
      for (const [key, record] of records())
        if (
          directUsers(record.payload).includes(userId) ||
          relatedGrants(record.payload).some(
            (id) => id !== undefined && grants.has(id),
          )
        )
          forget(key);
    },
  });
}
