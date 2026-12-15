/**
 * 確認済みRemoteへの通常Pushを所有する。
 * @responsibility 公開先・元Commitを送信の直前に照合して通常Pushを発行し、送信結果をRemoteから読み戻して分類する。採用と認可は所有しない。
 * @trace ARCH-000009
 * @boundary ローカルGitと、Gitが行う外部通信（https・ssh）。送信先の観測・資格・通信条件はremote.tsの共通処理を使う。
 * @security URL・トークン・Gitの出力を応答と例外へ含めない。自動再送・Forceは行わない。
 */
import type { ConfirmedGitRemote } from "./execute.ts";
import type { Repository } from "./location.ts";
import {
  canUseTrustedHttpsConfiguration,
  classifyRemoteFailure,
  confirmGitRemote,
  currentDestination,
  isCredentialFreeHttps,
  localTransportPolicy,
  type ProcessResult,
  readCurrentRemoteTarget,
  remoteDestinationIdentity,
  selectRemoteWorktree,
} from "./remote.ts";
import type { ChangesResult, RepositoryPushRequest } from "./types.ts";

/**
 * 確認済みCommitだけを通常Pushし、Remoteの同じRefを読戻す。自動再送・Forceは行わない。
 * @input authorize: 呼出し側の現在の認可（必須）。送信の発行直前に確かめ、切れていればEffectなしで拒否する。
 */
export function pushRepositoryRevision(
  repository: Repository,
  request: RepositoryPushRequest,
  authorize: () => boolean,
): ChangesResult {
  const { check, run } = selectRemoteWorktree(repository, request.workspaceId);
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
  const observed = readCurrentRemoteTarget(run, false);
  const current = observed.revisionIdentity;
  let status: ChangesResult["status"] = "blocked",
    reason = "publication_revision_changed";
  // 送信先の上流ブランチ名はローカルブランチ名と同じであることを、作業領域の種類によらず求める。
  const exactDestination =
    observed.status === "available" &&
    observed.destination === request.destination &&
    observed.branch === request.branch &&
    observed.branch === observed.localBranch &&
    observed.destination !== "." &&
    resolveConfirmedDestination(
      run,
      request.destination,
      request.destinationIdentity,
    );
  if (observed.status === "unknown") {
    status = "unknown";
    reason = "publication_observation_unknown";
  } else if (!exactDestination) {
    reason = "repository_action_not_authorized";
  } else if (current !== null && current === request.revisionIdentity) {
    check();
    // 送信と読戻しは起動の直前に確かめた送り先を共有する。URLは引数や応答に置かない。
    const confirmedRemote = exactDestination
      ? confirmGitRemote(exactDestination)
      : undefined;
    // 単体の送信も、資格の入力・ホストの確認を待たずに失敗させる（N4）。
    const transport = localTransportPolicy(run);
    if (!transport)
      return publicationResult(
        "unknown",
        "publication_observation_unknown",
        null,
      );
    if (!authorize())
      return publicationResult(
        "blocked",
        "repository_action_not_authorized",
        null,
      );
    return sendGitRevision(
      (args, remote) => run(args, remote, "repository", { transport }),
      confirmedRemote?.name ?? request.destination,
      request.branch,
      current,
      confirmedRemote,
      undefined,
      true,
    );
  }
  return publicationResult(status, reason, null);
}

/**
 * 現在の共有本人資格を、登録済みoriginのHTTPS送信だけに使用する。
 * @input authorize: 呼出し側の現在の認可（必須）。送信の発行直前に確かめ、切れていればEffectなしで拒否する。
 */
export function pushAuthorizedWorkspaceRevision(
  repository: Repository,
  request: Readonly<{ workspaceId: string; revisionIdentity: string }>,
  credential: Readonly<{
    address: string;
    readAccessToken: () => string | null;
  }>,
  authorize: () => boolean,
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
    target.branch !== target.localBranch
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
  const token = authorize() ? credential.readAccessToken() : null;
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

/**
 * 確認済みのRevisionを通常Pushし、Remoteの同じRefを読み戻して結果を分類する。
 * @effect Remoteへ送信する。自動再送・Forceは行わない。
 * @failure 起動の失敗・送信後に読戻しを確かめられない場合はunknown。トークンを付けない送信の拒否はblocked（classify指定時は既知の文言でホスト未確認・認証失敗に分ける）。トークン付きは終了値によらず読み戻して判定する。
 */
function sendGitRevision(
  run: (
    args: readonly string[],
    remote?: ConfirmedGitRemote,
  ) => ProcessResult & { stderr?: Buffer },
  destination: string,
  branch: string,
  revision: string,
  confirmedRemote?: ConfirmedGitRemote,
  canObserve = () => true,
  classify = false,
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
  if (sent.status !== 0 && !confirmedRemote?.accessToken) {
    // 単体では、ホスト未確認と認証失敗を既知の文言だけで区別する。送信は行われていない。
    const known = classify ? classifyRemoteFailure(sent.stderr) : null;
    return known
      ? publicationResult("blocked", known, null)
      : publicationResult("blocked", "publication_rejected", revision);
  }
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
    revisionIdentity,
  });
}

/** 現在の送り先URLが、利用者が確認した送り先の識別値と一致する場合だけ返す。 */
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
