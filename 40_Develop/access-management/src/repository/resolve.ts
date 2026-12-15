/**
 * Gitホストで認可済みの対象と現在の登録・実ディレクトリを照合する。
 * @packageDocumentation
 * @responsibility 既存の操作・認可・保存境界を維持し、この責務の実装を集約する。
 * @trace ARCH-000013
 */

import {
  isUnexpiredAccountPrincipal,
  resolveAccessPrincipal,
} from "../authorization/principal.ts";
import type {
  AccessActor,
  AccountAccessPrincipal,
  AccountBinding,
} from "../authorization/types.ts";
import type { FilesystemStoreRoot } from "../initialization/root.ts";
import { locked } from "../storage/lock.ts";
import {
  PENDING,
  present,
  REPLACE,
  readCurrent,
  readCurrentForObservation,
} from "../storage/store.ts";
import type { AccessManagementState } from "../storage/types.ts";
import {
  findAccountLink,
  resolveAccountBinding,
} from "../user/account-link.ts";
import { deriveRepositoryBindingId } from "./binding.ts";
import type {
  AuthorizedRepository,
  GitHostRepositoryReference,
  RepositoryAccessCollectionResult,
  RepositoryManifestIdentity,
  RepositoryReadResult,
  SharedRepositoryCandidate,
} from "./types.ts";

function copyHostReference(
  reference: GitHostRepositoryReference,
): GitHostRepositoryReference {
  return Object.freeze({
    ...reference,
    providerData: Object.freeze({ ...reference.providerData }),
  });
}

function sameHostReference(
  a: GitHostRepositoryReference,
  b: GitHostRepositoryReference,
) {
  return (
    a.provider === b.provider &&
    a.host === b.host &&
    a.repositoryId === b.repositoryId &&
    Object.keys(a.providerData).length === Object.keys(b.providerData).length &&
    Object.entries(a.providerData).every(
      ([key, value]) =>
        Object.hasOwn(b.providerData, key) && b.providerData[key] === value,
    )
  );
}

type ReadFailure = Extract<
  RepositoryReadResult<never>,
  { status: "unavailable" }
>["reason"];

const REVOKED = Object.freeze({ status: "revoked" as const });

function unavailable(reason: ReadFailure) {
  return Object.freeze({ status: "unavailable" as const, reason });
}

/** 保存ロック内で読み、排他の取得不能・解放未確認・例外を観測不能の理由へ写す。 */
function readLocked<T>(
  root: FilesystemStoreRoot,
  read: () => RepositoryReadResult<T>,
): RepositoryReadResult<T> {
  const result = locked<RepositoryReadResult<T>>(root, () => ({
    status: "completed",
    value: read(),
    revision: null,
    cleanupConfirmed: true,
    publication: "not_attempted",
  }));
  if (result.status === "completed") return result.value;
  if (
    result.secondaryReason ||
    result.reason ===
      "filesystem_store_lock_operation_completed_cleanup_unknown" ||
    result.reason === "state_store_lock_unknown"
  )
    return unavailable("repository_access_release_unknown");
  return unavailable(
    result.reason.startsWith("filesystem_store_lock_")
      ? "repository_access_lock_unavailable"
      : "repository_access_observation_unknown",
  );
}

/** 確認済みの本人に対し、外部権限を照会する登録の識別子だけを取得する。 */
export function readSharedAccessCandidates(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
) {
  if (!isUnexpiredAccountPrincipal(principal)) return REVOKED;
  return readRepositoryCandidatesFromState(root, (state) =>
    resolveAccessPrincipal(principal, state),
  );
}

/** 開始済み実行の元の紐付けと登録を観測する。新規要求の認証・本文公開には使わない。 */
export function observeSharedExecutionBinding(
  root: FilesystemStoreRoot,
  binding: AccountBinding,
) {
  return readRepositoryCandidatesFromState(root, (state) =>
    resolveAccountBinding(state, binding),
  );
}

/** 受付済み試行の元のGitHub連携と登録を、同じ現在状態から観測する。対話を認可しない。 */
export function observeSharedGitHubExecutionTarget(
  root: FilesystemStoreRoot,
  binding: AccountBinding & Readonly<{ gitHubBindingId: string }>,
  repositoryId: string,
) {
  return readLocked(root, () => {
    const { state } = readCurrent(root);
    if (
      present(root, PENDING) ||
      present(root, REPLACE) ||
      state.initialization.stage !== "completed"
    )
      return unavailable("repository_access_observation_unknown");
    if (!resolveAccountBinding(state, binding)) return REVOKED;
    const account = findAccountLink(state, binding)?.gitHubAccounts?.find(
      (entry) => entry.gitHubBindingId === binding.gitHubBindingId,
    );
    const repository = state.registeredRepositories.find(
      (entry) => entry.repositoryId === repositoryId,
    );
    if (!account || !repository) return REVOKED;
    if (
      repository.hostedRepository.provider !== "github" ||
      repository.hostedRepository.host !== "github.com"
    )
      return unavailable("repository_access_observation_unknown");
    return {
      status: "completed" as const,
      value: {
        accountId: account.accountId,
        repositoryBindingId: repository.repositoryBindingId,
        repositoryRegistrationId: repository.repositoryRegistrationId,
        repositoryRoot: repository.repositoryRoot,
        hostedRepository: copyHostReference(repository.hostedRepository),
      },
    };
  });
}

/** 共有Serverの巡回用。利用者への公開や操作の認可には使わない。 @trace ARCH-000013 */
export function readRegisteredWorkObservationTargets(
  root: FilesystemStoreRoot,
) {
  return readRegisteredTargets(root, (registrations) =>
    registrations.flatMap(
      ({ repositoryId, repositoryRoot, workObservationBinding }) =>
        workObservationBinding
          ? [
              {
                repositoryId,
                directory: repositoryRoot,
                workObservationBinding,
              },
            ]
          : [],
    ),
  );
}

/**
 * 取り出し役の起こし直しに使う、登録済みの全リポジトリを読む。作業観測の紐付けの有無を問わない。
 * 認可は与えず、起動の判断は保存済みの開始者から別途行う。
 * @trace ARCH-000012
 */
export function readRegisteredWorkDispatchTargets(root: FilesystemStoreRoot) {
  return readRegisteredTargets(root, (registrations) =>
    registrations.map(({ repositoryId, repositoryRoot }) => ({
      repositoryId,
      directory: repositoryRoot,
    })),
  );
}

/**
 * 巡回・取り出しの両方で、完了済みかつ現在の保存から登録の一覧を投影する。
 * 本人を持たないため失効は返さず、未初期化・保存途中は観測不能、読取り後の差し替えは変化とする。
 */
function readRegisteredTargets<Target>(
  root: FilesystemStoreRoot,
  project: (
    registrations: AccessManagementState["registeredRepositories"],
  ) => Target[],
): RepositoryReadResult<{
  revision: number;
  isCurrent: () => boolean;
  targets: Target[];
}> {
  return readLocked(root, () => {
    const { state, isCurrent } = readCurrentForObservation(root);
    if (
      state.initialization.stage !== "completed" ||
      present(root, PENDING) ||
      present(root, REPLACE)
    )
      return unavailable("repository_access_observation_unknown");
    if (!isCurrent()) return unavailable("repository_access_changed");
    return {
      status: "completed",
      value: {
        revision: state.revision,
        isCurrent,
        targets: project(state.registeredRepositories),
      },
    };
  });
}

function readRepositoryCandidatesFromState(
  root: FilesystemStoreRoot,
  identify: (state: AccessManagementState) => AccessActor | null,
): RepositoryReadResult<{
  managementRevision: number;
  candidates: readonly SharedRepositoryCandidate[];
}> {
  return readLocked(root, () => {
    const { state } = readCurrent(root);
    if (present(root, PENDING) || present(root, REPLACE))
      return unavailable("repository_access_observation_unknown");
    const actor = identify(state);
    if (!actor || state.initialization.stage !== "completed") return REVOKED;
    const candidates: SharedRepositoryCandidate[] =
      state.registeredRepositories.map((entry) => ({
        repositoryId: entry.repositoryId,
        repositoryBindingId: entry.repositoryBindingId,
        repositoryRegistrationId: entry.repositoryRegistrationId,
        hostedRepository: copyHostReference(entry.hostedRepository),
      }));
    return {
      status: "completed",
      value: { managementRevision: state.revision, candidates },
    };
  });
}

type CheckedSharedAccess = Readonly<{
  managementRevision: number;
  candidates: readonly SharedRepositoryCandidate[];
  allowUnrelatedRevision?: true;
}>;

/**
 * 事前確認した対象を、現在の本人・管理改訂・登録と照合して選ぶ。
 * 保存途中は本人の解決より先に観測不能とし、本人の失効と未初期化は失効、改訂・登録の差は変化とする。
 */
function selectCheckedRegistrations(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  checked: CheckedSharedAccess,
):
  | Readonly<{
      status: "completed";
      value: Readonly<{
        state: AccessManagementState;
        selected: AccessManagementState["registeredRepositories"];
      }>;
    }>
  | Exclude<RepositoryReadResult<never>, { status: "completed" }> {
  const { state } = readCurrent(root);
  // 保存途中の材料がある間は、本人の解決結果を確定値として返さない（候補の読取りと同じ順序）。
  if (present(root, PENDING) || present(root, REPLACE))
    return unavailable("repository_access_observation_unknown");
  const actor = resolveAccessPrincipal(principal, state);
  if (!actor || state.initialization.stage !== "completed") return REVOKED;
  if (
    state.revision !== checked.managementRevision &&
    !(
      checked.allowUnrelatedRevision === true && checked.candidates.length === 1
    )
  )
    return unavailable("repository_access_changed");
  const selected = selectSharedRegistrations(state, checked);
  if (selected.length !== checked.candidates.length)
    return unavailable("repository_access_changed");
  return { status: "completed", value: { state, selected } };
}

/** Gitの接続先を先に検査するため、現在許可された登録のパスだけを返す。 */
export function resolveSharedAccessDirectories(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  checked: CheckedSharedAccess,
): RepositoryReadResult<readonly { repositoryId: string; root: string }[]> {
  if (!isUnexpiredAccountPrincipal(principal)) return REVOKED;
  return readLocked(root, () => {
    const current = selectCheckedRegistrations(root, principal, checked);
    if (current.status !== "completed") return current;
    return {
      status: "completed",
      value: current.value.selected.map((registration) => ({
        repositoryId: registration.repositoryId,
        root: registration.repositoryRoot,
      })),
    };
  });
}

/**
 * 登録の結び付きと、呼出し側が読んだManifestの宣言を照合する。
 * 結び付きの不整合・Manifestの欠測は観測不能、宣言されたIDの差は登録後の変化とする。
 */
function observeRegisteredRepository<
  Manifest extends RepositoryManifestIdentity,
>(
  registration: AccessManagementState["registeredRepositories"][number],
  readManifest: (repositoryRoot: string) => Manifest | null,
): RepositoryReadResult<AuthorizedRepository<Manifest>> {
  const root = registration.repositoryRoot;
  if (
    deriveRepositoryBindingId(registration.repositoryId, root) !==
    registration.repositoryBindingId
  )
    return unavailable("repository_access_observation_unknown");
  const manifest = readManifest(root);
  if (manifest === null)
    return unavailable("repository_access_observation_unknown");
  if (manifest.repositoryId !== registration.repositoryId)
    return unavailable("repository_access_changed");
  return {
    status: "completed",
    value: Object.freeze({
      repositoryId: registration.repositoryId,
      repositoryBindingId: registration.repositoryBindingId,
      repositoryRegistrationId: registration.repositoryRegistrationId,
      manifest,
      root,
      hostedRepository: copyHostReference(registration.hostedRepository),
    }),
  };
}

function selectSharedRegistrations(
  state: AccessManagementState,
  checked: CheckedSharedAccess,
) {
  const confirmed = new Map(
    checked.candidates.map((entry) => [entry.repositoryId, entry]),
  );
  return state.registeredRepositories
    .filter((registration) => {
      const target = confirmed.get(registration.repositoryId);
      return Boolean(
        target &&
          registration.repositoryBindingId === target.repositoryBindingId &&
          registration.repositoryRegistrationId ===
            target.repositoryRegistrationId &&
          sameHostReference(
            registration.hostedRepository,
            target.hostedRepository,
          ),
      );
    })
    .sort((a, b) =>
      a.repositoryId < b.repositoryId
        ? -1
        : a.repositoryId > b.repositoryId
          ? 1
          : 0,
    );
}

/**
 * 外部照会済みの対象だけを、保存ロック内で再照合して本文の利用側へ渡す。
 * @trace ARCH-000013
 * @input readManifest: 登録Rootの現在のManifestを呼出しごとに読み・検査した宣言。読めない・不正ならnull。
 */
export function resolveSharedAccessCollection<
  Manifest extends RepositoryManifestIdentity,
>(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  checked: CheckedSharedAccess,
  readManifest: (repositoryRoot: string) => Manifest | null,
): RepositoryAccessCollectionResult<Manifest> {
  if (!isUnexpiredAccountPrincipal(principal)) return REVOKED;
  return readLocked(root, () => {
    const current = selectCheckedRegistrations(root, principal, checked);
    if (current.status !== "completed") return current;
    const repositories: AuthorizedRepository<Manifest>[] = [];
    for (const registration of current.value.selected) {
      const access = observeRegisteredRepository(registration, readManifest);
      if (access.status !== "completed") return access;
      repositories.push(access.value);
    }
    return {
      status: "completed",
      value: Object.freeze({
        managementRevision: current.value.state.revision,
        repositories: Object.freeze(repositories),
      }),
    };
  });
}
