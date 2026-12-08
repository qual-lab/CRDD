/**
 * 確認済みRemoteの観測と通常Pushを所有する。
 * @responsibility 公開先・元Commitの照合と送信結果の読戻し。採用と認可は所有しない。
 * @trace ARCH-000009
 */
import type { SpawnSyncReturns } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type ConfirmedGitRemote, executeGit } from "../git/execute.ts";
import { observeWorkspaceGitTarget } from "./worktree-target.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "./location.ts";
import type {
  ChangesResult,
  RemoteTarget,
  RepositoryPushRequest,
} from "./types.ts";

/** Git子Processの出力・終了・起動失敗の観測値。 */
type ProcessResult = Pick<
  SpawnSyncReturns<Buffer>,
  "error" | "signal" | "status" | "stdout"
>;
/** Repository設定を使う固定Git操作を既存の期限で発行する。 */
function runGit(
  root: string,
  args: readonly string[],
  gitDirectory?: string,
  confirmedRemote?: ConfirmedGitRemote,
  configuration: "repository" | "isolated" = "repository",
) {
  return executeGit(root, args, {
    configuration,
    ...(gitDirectory && { gitDirectory }),
    ...(confirmedRemote && { confirmedRemote }),
  });
}
/** 成功応答から単一Revisionを取得し、失敗・不正値はnullにする。 */
function revisionFrom(result: ProcessResult): string | null {
  if (result.error !== undefined || result.signal || result.status !== 0)
    return null;
  try {
    const value = new TextDecoder("utf-8", { fatal: true })
      .decode(result.stdout)
      .trim();
    return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(value) ? value : null;
  } catch {
    return null;
  }
}

/** Remote照会の一行からRevisionを取得し、複数行・失敗・不正値はnullにする。 */
function remoteRevisionFrom(
  result: ProcessResult,
  expectedRef: string,
): string | null {
  if (result.error !== undefined || result.signal || result.status !== 0)
    return null;
  try {
    const lines = new TextDecoder("utf-8", { fatal: true })
      .decode(result.stdout)
      .trim()
      .split(/\r?\n/u)
      .filter(Boolean);
    if (lines.length !== 1) return null;
    const [identity = "", reference, ...extra] = lines[0]?.split("\t") ?? [];
    return reference === expectedRef &&
      extra.length === 0 &&
      /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(identity)
      ? identity
      : null;
  } catch {
    return null;
  }
}

/** 成功応答から制御文字を含まない一行だけを取得し、不明はnullにする。 */
function singleLineValue(result: ProcessResult): string | null {
  if (result.error !== undefined || result.signal || result.status !== 0)
    return null;
  try {
    const value = new TextDecoder("utf-8", { fatal: true })
      .decode(result.stdout)
      .trim();
    return value.length > 0 &&
      !/[\u0000-\u001f\u007f]/u.test(value) &&
      !value.includes("\n") &&
      !value.includes("\r")
      ? value
      : null;
  } catch {
    return null;
  }
}

/**
 * ローカル設定に明示された単一のHTTPS接続先を観測する。送信先の実行許可ではない。
 * 設定の捕捉を指定した場合、正式な読取りと同じ設定を次の観測と照合できる。
 * 照合はGitを起動せず、実体と内容の一致だけを返す。差異と観測不能はどちらもfalse。
 */
export function readOriginHttpsRemote(repository: Repository): string | null;
export function readOriginHttpsRemote(
  repository: Repository,
  options: Readonly<{ captureConfiguration: true }>,
): Readonly<{ address: string; configurationIsCurrent: () => boolean }> | null;
export function readOriginHttpsRemote(
  repository: Repository,
  options?: Readonly<{ captureConfiguration: true }>,
):
  | string
  | Readonly<{ address: string; configurationIsCurrent: () => boolean }>
  | null {
  if (options?.captureConfiguration) {
    const observation = observeVerifiedRepositoryLayout(repository, true);
    const captured = observation?.layout.configSnapshot;
    if (!observation || !captured?.contentSha256) return null;
    const address = readLocalHttpsRemote(observation.root, "url");
    const configurationIsCurrent = () =>
      isDeepStrictEqual(
        captured,
        observeVerifiedRepositoryLayout(repository, true)?.layout
          .configSnapshot,
      );
    // 正式なGit読取りを前後で同じ設定に結び付ける。差や観測不能は再利用しない。
    return address && configurationIsCurrent()
      ? Object.freeze({ address, configurationIsCurrent })
      : null;
  }
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) return null;
  return readLocalHttpsRemote(root, "url") ?? null;
}

/** undefinedは設定なし、nullは設定を一意かつ安全に読めない場合。 */
function readLocalHttpsRemote(
  root: string,
  field: "url" | "pushurl",
): string | undefined | null {
  const result = executeGit(root, [
    "config",
    "--local",
    "--no-includes",
    "--null",
    "--get-all",
    `remote.origin.${field}`,
  ]);
  if (result.error || result.signal) return null;
  if (result.status === 1 && result.stdout.length === 0) return undefined;
  if (result.status !== 0) return null;
  try {
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(result.stdout);
    const [address, end, ...rest] = raw.split("\0");
    if (
      !address ||
      end !== "" ||
      rest.length !== 0 ||
      /[\s\p{Cc}]/u.test(address)
    )
      return null;
    return isCredentialFreeHttps(address) ? address : null;
  } catch {
    return null;
  }
}

/** 現在Branchの上流設定を観測し、URL・Credentialは公開しない。 */
export function readRemoteTarget(
  repository: Repository,
  workspaceId = "direct",
): RemoteTarget {
  return readCurrentRemoteTarget(
    selectRemoteWorktree(repository, workspaceId).run,
  );
}

function selectRemoteWorktree(repository: Repository, workspaceId: string) {
  if (workspaceId !== "direct") {
    const target = observeWorkspaceGitTarget(repository, workspaceId);
    return {
      check: target.check,
      run: (
        args: readonly string[],
        confirmedRemote?: ConfirmedGitRemote,
        configuration?: "repository" | "isolated",
      ) =>
        runGit(
          target.directory,
          args,
          target.gitDirectory,
          confirmedRemote,
          configuration,
        ),
    };
  }
  const target = observeVerifiedRepositoryLayout(repository);
  if (!target) throw Error("verified_repository_root_required");
  return {
    check: () => {
      if (resolveVerifiedRepositoryRoot(repository) !== target.root)
        throw Error("verified_repository_root_required");
    },
    run: (
      args: readonly string[],
      confirmedRemote?: ConfirmedGitRemote,
      configuration?: "repository" | "isolated",
    ) =>
      runGit(
        target.root,
        args,
        target.layout.gitDirectory.realPath,
        confirmedRemote,
        configuration,
      ),
  };
}

function readCurrentRemoteTarget(
  run: (args: readonly string[]) => ProcessResult,
  includeDestination = true,
): RemoteTarget {
  const unknown: RemoteTarget = Object.freeze({
    status: "unknown",
    reason: "publication_target_observation_failed",
    destination: null,
    destinationIdentity: null,
    branch: null,
    localBranch: null,
    revisionIdentity: null,
  });
  const reference = singleLineValue(run(["symbolic-ref", "--quiet", "HEAD"]));
  const revisionIdentity = revisionFrom(run(["rev-parse", "HEAD"]));
  const prefix = "refs/heads/";
  if (
    !reference?.startsWith(prefix) ||
    reference.length === prefix.length ||
    revisionIdentity === null
  )
    return unknown;
  const branch = reference.slice(prefix.length);
  const destinationResult = run(["config", "--get", `branch.${branch}.remote`]);
  const mergeResult = run(["config", "--get", `branch.${branch}.merge`]);
  const destination = singleLineValue(destinationResult);
  const mergeReference = singleLineValue(mergeResult);
  const destinationMissing =
    !destinationResult.error &&
    !destinationResult.signal &&
    destinationResult.status === 1 &&
    destinationResult.stdout.length === 0;
  const mergeMissing =
    !mergeResult.error &&
    !mergeResult.signal &&
    mergeResult.status === 1 &&
    mergeResult.stdout.length === 0;
  // 一方が未設定でも、他方の観測失敗を未設定へ畳まない。
  if (
    (!destinationMissing && destination === null) ||
    (!mergeMissing && mergeReference === null)
  )
    return unknown;
  if (destination === null || mergeReference === null)
    return Object.freeze({
      status: "not_configured",
      reason: "publication_upstream_not_configured",
      destination: null,
      destinationIdentity: null,
      branch,
      localBranch: branch,
      revisionIdentity,
    });
  if (
    !mergeReference.startsWith("refs/heads/") ||
    mergeReference.length === "refs/heads/".length
  )
    return unknown;
  const mergeFormat = run(["check-ref-format", mergeReference]);
  if (mergeFormat.error || mergeFormat.signal || mergeFormat.status !== 0)
    return unknown;
  // "." は同じRepositoryを指すGit標準の特別名。それ以外は設定済みRemote名だけを返す。
  if (destination !== ".") {
    const format = run([
      "check-ref-format",
      `refs/remotes/${destination}/HEAD`,
    ]);
    if (format.error || format.signal || format.status !== 0) return unknown;
    const remotes = run(["remote"]);
    if (remotes.error || remotes.signal || remotes.status !== 0) return unknown;
    try {
      const names = new TextDecoder("utf-8", { fatal: true })
        .decode(remotes.stdout)
        .split(/\r?\n/u)
        .filter(Boolean);
      if (!names.includes(destination)) return unknown;
    } catch {
      return unknown;
    }
  }
  const destinationUrl =
    includeDestination && destination !== "."
      ? readPushUrl(run, destination)
      : null;
  return Object.freeze({
    status: "available",
    reason: "publication_target_observed",
    destination,
    destinationIdentity:
      destinationUrl === null
        ? null
        : remoteDestinationIdentity(destinationUrl),
    branch: mergeReference.slice("refs/heads/".length),
    localBranch: branch,
    revisionIdentity,
  });
}
/** 確認済みCommitだけを通常Pushし、Remoteの同じRefを読戻す。自動再送・Forceは行わない。 */
export function pushRepositoryRevision(
  repository: Repository,
  request: RepositoryPushRequest,
): ChangesResult {
  const { check, run } = selectRemoteWorktree(
    repository,
    request.workspaceId ?? "direct",
  );
  if (
    request.humanConfirmed !== true ||
    [request.destination, request.branch, request.revisionIdentity].some(
      (value) =>
        typeof value !== "string" ||
        value.length === 0 ||
        value.startsWith("-") ||
        /[\u0000-\u0020\u007f]/u.test(value),
    )
  )
    throw Error("change_publication_target_invalid");
  const observed =
    request.workspaceId === undefined
      ? null
      : readCurrentRemoteTarget(run, false);
  const current =
    observed?.revisionIdentity ?? revisionFrom(run(["rev-parse", "HEAD"]));
  let status: ChangesResult["status"] = "blocked",
    reason = "publication_revision_changed";
  const exactDestination =
    observed?.status === "available" &&
    observed.destination === request.destination &&
    observed.branch === request.branch &&
    (request.workspaceId === "direct" ||
      observed.branch === observed.localBranch) &&
    observed.destination !== "." &&
    resolveConfirmedDestination(
      run,
      request.destination,
      request.destinationIdentity,
    );
  if (observed?.status === "unknown") {
    status = "unknown";
    reason = "publication_observation_unknown";
  } else if (observed !== null && !exactDestination) {
    reason = "repository_action_not_authorized";
  } else if (current !== null && current === request.revisionIdentity) {
    check();
    // 送信と読戻しは起動の直前に確かめた送り先を共有する。URLは引数や応答に置かない。
    const confirmedRemote = exactDestination
      ? confirmGitRemote(exactDestination)
      : undefined;
    return sendGitRevision(
      run,
      confirmedRemote?.name ?? request.destination,
      request.branch,
      current,
      confirmedRemote,
    );
  }
  return publicationResult(status, reason, null);
}

/** 現在の共有本人資格を、登録済みoriginのHTTPS送信だけに使用する。 */
export function pushAuthorizedWorkspaceRevision(
  repository: Repository,
  request: Readonly<{ workspaceId: string; revisionIdentity: string }>,
  credential: Readonly<{
    address: string;
    readAccessToken: () => string | null;
  }>,
): ChangesResult {
  const { check, run } = selectRemoteWorktree(repository, request.workspaceId);
  const target = readCurrentRemoteTarget(run, false);
  if (target.status === "unknown")
    return publicationResult(
      "unknown",
      "publication_observation_unknown",
      null,
    );
  if (
    target.status !== "available" ||
    target.destination !== "origin" ||
    target.branch === null ||
    (request.workspaceId !== "direct" && target.branch !== target.localBranch)
  )
    return publicationResult("blocked", "publication_target_unavailable", null);
  if (target.revisionIdentity !== request.revisionIdentity)
    return publicationResult("blocked", "publication_revision_changed", null);
  const address = currentDestination(run, "origin");
  if (
    !address ||
    address !== credential.address ||
    !isCredentialFreeHttps(address)
  )
    return publicationResult(
      "blocked",
      "repository_action_not_authorized",
      null,
    );
  check();
  const transportConfig = () =>
    run(
      [
        "config",
        "--no-includes",
        "--name-only",
        "--get-regexp",
        "^(include(if)?\\.|http\\.|credential\\.)",
      ],
      undefined,
      "isolated",
    );
  const admitted = transportConfig();
  if (
    admitted.error ||
    admitted.signal ||
    (admitted.status !== 0 && admitted.status !== 1)
  )
    return publicationResult(
      "unknown",
      "publication_observation_unknown",
      null,
    );
  if (!canUseTrustedHttpsConfiguration(admitted))
    return publicationResult(
      "blocked",
      "repository_action_not_authorized",
      null,
    );
  const token = credential.readAccessToken();
  if (!token)
    return publicationResult(
      "blocked",
      "repository_action_not_authorized",
      null,
    );
  const confirmed = confirmGitRemote(address, token);
  return sendGitRevision(
    run,
    confirmed.name,
    target.branch,
    target.revisionIdentity,
    confirmed,
    () =>
      credential.readAccessToken() === token &&
      canUseTrustedHttpsConfiguration(transportConfig()),
  );
}

/** 送信と読戻しの両方で、Git設定から認証とTLSの信頼を置き換えさせない。 */
function canUseTrustedHttpsConfiguration(result: ProcessResult): boolean {
  return (
    !result.error &&
    !result.signal &&
    result.status === 1 &&
    result.stdout.length === 0
  );
}

function isCredentialFreeHttps(address: string): boolean {
  try {
    const url = new URL(address);
    return (
      url.protocol === "https:" &&
      url.href === address &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

function confirmGitRemote(
  address: string,
  accessToken?: string,
): ConfirmedGitRemote {
  const name = `crdd-confirmed-${randomUUID()}`;
  return {
    name,
    selector: `crdd-confirmed://${name}`,
    address,
    ...(accessToken !== undefined && { accessToken }),
  };
}

function sendGitRevision(
  run: (args: readonly string[], remote?: ConfirmedGitRemote) => ProcessResult,
  destination: string,
  branch: string,
  revision: string,
  confirmedRemote?: ConfirmedGitRemote,
  canObserve = () => true,
): ChangesResult {
  const reference = `refs/heads/${branch}`;
  const sent = run(
    [
      "push",
      "--porcelain",
      "--no-follow-tags",
      "--recurse-submodules=no",
      destination,
      `${revision}:${reference}`,
    ],
    confirmedRemote,
  );
  if (sent.error || sent.signal)
    return publicationResult("unknown", "publication_result_unknown", revision);
  if (sent.status !== 0 && !confirmedRemote?.accessToken)
    return publicationResult("blocked", "publication_rejected", revision);
  const observed = canObserve()
    ? remoteRevisionFrom(
        run(["ls-remote", "--refs", destination, reference], confirmedRemote),
        reference,
      )
    : null;
  return observed === revision
    ? publicationResult("completed", "publication_confirmed", revision)
    : publicationResult("unknown", "publication_observation_unknown", revision);
}

function publicationResult(
  status: ChangesResult["status"],
  reason: string,
  revisionIdentity: string | null,
): ChangesResult {
  return Object.freeze({
    status,
    reason,
    effectIssued: revisionIdentity !== null,
    effectConfirmed: status === "completed",
    revisionIdentity,
    automaticRetryIssued: false,
    forcePublicationIssued: false,
  });
}

function readPushUrl(
  run: (args: readonly string[]) => ProcessResult,
  remote: string,
) {
  return singleLineValue(run(["remote", "get-url", "--push", "--all", remote]));
}

function remoteDestinationIdentity(url: string) {
  return createHash("sha256").update(url).digest("hex");
}

function resolveConfirmedDestination(
  run: (args: readonly string[]) => ProcessResult,
  remote: string,
  confirmedIdentity: string | undefined,
) {
  const address = currentDestination(run, remote);
  return address !== null &&
    remoteDestinationIdentity(address) === confirmedIdentity
    ? address
    : null;
}

function currentDestination(
  run: (args: readonly string[]) => ProcessResult,
  remote: string,
) {
  const fetch = singleLineValue(run(["remote", "get-url", "--all", remote]));
  const push = readPushUrl(run, remote);
  return fetch !== null && fetch === push ? fetch : null;
}
