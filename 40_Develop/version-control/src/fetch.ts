/**
 * 上流と子（サブモジュール）の取得、および子の取得先URLの解決を所有する。取得したコミットの取り込み（プル）はpull.tsが所有する。
 * @responsibility 宣言されたURLを受け付ける形の絶対URLへ一意に解決し、取得先・資格・通信方式を起動の直前に確かめ、取得した参照を読み戻して確定する。認可と排他は上位が所有する。
 * @trace ARCH-000009
 * @boundary ローカルGitと、Gitが行う外部通信（https・ssh）。URLの解決は文字列検査だけで通信しない。共有で資格を当てる可否は呼出し元の照合関数が決める。
 * @security URL・トークン・Gitの出力を応答と例外へ含めない。トークンは起動の環境変数だけで渡す。
 */
import fs from "node:fs";
import path from "node:path";
import {
  type ConfirmedGitRemote,
  executeGit,
  type GitTransportPolicy,
} from "./execute.ts";
import { isCommitId } from "./read.ts";
import {
  isPathAbsent,
  childPath,
  localSource,
  isSafeSubmodulePath,
} from "./checkout.ts";
import { resolveRepositoryGitLayout } from "./layout.ts";
import type { Repository } from "./location.ts";
import {
  canUseTrustedHttpsConfiguration,
  classifyRemoteFailure,
  confirmGitRemote,
  currentDestination,
  isCredentialFreeHttps,
  localTransportPolicy,
  readCurrentRemoteTarget,
  type RemoteRun,
  selectRemoteWorktree,
} from "./remote.ts";

/** 取得の資格の扱い。sharedは連携済みホストのHTTPSだけ、localはhttps・ssh。 */
type SubmoduleUrlMode = "shared" | "local";

/** 解決したURLと通信方式。 */
type ResolvedSubmoduleUrl = Readonly<{
  address: string;
  transport: "https" | "ssh";
}>;

type ParsedRemote = Readonly<{
  transport: "https" | "ssh";
  /** パスの前までの表記。scp形式は "user@host:"、URL形式は "scheme://authority/"。 */
  prefix: string;
  host: string;
  port: string;
  user: string;
  segments: readonly string[];
  scp: boolean;
}>;

/**
 * 取得に使う資格。
 * sharedは共有の本人の資格で、登録済みoriginのHTTPS URL（address）と、連携済みホストかの照合、URLごとの本人トークンの読込みを渡す。
 * localは単体で、リポジトリのGit設定（SSH鍵・資格ヘルパー等）を使う。
 */
export type GitRetrievalCredential =
  | Readonly<{
      kind: "shared";
      address: string;
      acceptsAddress: (address: string) => boolean;
      readAccessToken: (address: string) => string | null;
    }>
  | Readonly<{ kind: "local" }>;

/** 取得を止めた理由。 */
export type RetrievalBlockReason =
  | "retrieval_input_invalid"
  | "retrieval_target_unavailable"
  | "retrieval_upstream_not_configured"
  | "retrieval_url_unsupported"
  | "retrieval_not_authorized"
  | "retrieval_revision_unavailable"
  | "retrieval_rejected"
  | "remote_host_unverified"
  | "remote_authentication_failed";

/** 取得の結果。blockedは取得していないか、取得先が拒否した。unconfirmedは手元の参照の更新を確かめられない。 */
export type RetrievalFailure =
  | Readonly<{ status: "blocked"; reason: RetrievalBlockReason }>
  | Readonly<{ status: "unconfirmed"; reason: "retrieval_outcome_unknown" }>;

/** 上流の取得の結果。revisionは取得後に読み戻した上流ブランチの先端。 */
export type WorkspaceFetchResult =
  | Readonly<{ status: "fetched"; branch: string; revision: string }>
  | RetrievalFailure;

/** 子の取得の結果。revisionは手元のコピーで観測したコミット。 */
export type SubmoduleRetrievalResult =
  | Readonly<{ status: "fetched"; revision: string }>
  | RetrievalFailure;

/** 資格ごとの通信条件。sharedは本人トークンをURL限定で付け、localはGit設定を使い入力を求めない。 */
type Channel = Readonly<{
  confirmed: ConfirmedGitRemote;
  configuration: "isolated" | "repository";
  transport: GitTransportPolicy;
  /** 使用後も同じ資格・信頼できる設定のままか。 */
  stillCurrent: () => boolean;
}>;

/** Gitの1回の取得ごとの期限（Q11・a）。他の操作は既存の30秒。 */
const RETRIEVAL_TIMEOUT_MS = 120_000;

const fetchSafety = [
  "-c",
  "transfer.fsckObjects=true",
  "-c",
  "fetch.fsckObjects=true",
  "-c",
  "gc.auto=0",
  "-c",
  "protocol.version=2",
];
const fetchFlags = [
  "--quiet",
  "--no-tags",
  "--no-recurse-submodules",
  "--no-write-fetch-head",
  "--no-auto-maintenance",
];
const outcomeUnknown = Object.freeze({
  status: "unconfirmed",
  reason: "retrieval_outcome_unknown",
}) as RetrievalFailure;

/** 子の手元のコピーで使ってよい設定（取得・checkoutで外部コマンドや別の取得元を使わないもの）。 */
const allowedChildConfiguration =
  /^(?:core\.(?:repositoryformatversion|filemode|bare|logallrefupdates|symlinks|ignorecase|precomposeunicode|worktree)|remote\.origin\.(?:url|fetch)|branch\.[^\0]+\.(?:remote|merge))$/u;
const segment = /^[A-Za-z0-9_.~-]+$/u;
const hostName =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/u;

const blocked = (reason: RetrievalBlockReason) =>
  Object.freeze({ status: "blocked", reason }) as RetrievalFailure;

function unsafeText(value: string) {
  return (
    value.length === 0 ||
    value.startsWith("-") ||
    value.includes("\\") ||
    /%2e|%2f|%5c/iu.test(value) ||
    /[\s\p{Cc}]/u.test(value) ||
    /^ext::/iu.test(value)
  );
}

function safeSegments(parts: readonly string[]) {
  return (
    parts.length > 0 &&
    parts.every(
      (part) =>
        part !== "" &&
        part !== "." &&
        part !== ".." &&
        !part.startsWith("-") &&
        segment.test(part),
    )
  );
}

/** https・ssh・scp形式の絶対URLを、利用者情報・クエリ・断片・不正な区切りなしで分解する。 */
function parseRemote(value: string): ParsedRemote | null {
  if (unsafeText(value)) return null;
  const url =
    /^(https|ssh):\/\/(?:([A-Za-z0-9._-]+)@)?([^/:@?#]+)(?::(\d{1,5}))?\/([^?#]*)$/u.exec(
      value,
    );
  if (url) {
    const [, scheme = "", user = "", host = "", port = "", rest = ""] = url;
    const lowered = host.toLowerCase();
    if (lowered !== host || !hostName.test(host)) return null;
    if (scheme === "https" && user !== "") return null;
    // sshへ選択肢として渡り得る、"-"で始まる利用者名を拒否する（L8）。
    if (user.startsWith("-")) return null;
    if (port !== "" && (Number(port) < 1 || Number(port) > 65535)) return null;
    const parts = rest.replace(/\/$/u, "").split("/");
    if (!safeSegments(parts)) return null;
    return {
      transport: scheme === "https" ? "https" : "ssh",
      prefix: `${scheme}://${user ? `${user}@` : ""}${host}${port ? `:${port}` : ""}/`,
      host,
      port,
      user,
      segments: parts,
      scp: false,
    };
  }
  // scp形式（user@host:path）。Gitと同じく最初の":"の前に"/"がないものだけ。
  const scp = /^(?:([A-Za-z0-9._-]+)@)?([^/:@]+):([^/][^:]*)$/u.exec(value);
  if (!scp) return null;
  const [, user = "", host = "", rest = ""] = scp;
  if (user.startsWith("-")) return null;
  if (host.toLowerCase() !== host || !hostName.test(host) || host.length < 2)
    return null;
  const parts = rest.replace(/\/$/u, "").split("/");
  if (!safeSegments(parts)) return null;
  return {
    transport: "ssh",
    prefix: `${user ? `${user}@` : ""}${host}:`,
    host,
    port: "",
    user,
    segments: parts,
    scp: true,
  };
}

function format(parsed: ParsedRemote, segments: readonly string[]) {
  return `${parsed.prefix}${segments.join("/")}`;
}

/**
 * 共有で受け付ける厳密なHTTPS URL（ポート・利用者情報・クエリ・断片なし、所有者と名前の2段）か。
 * @trace ARCH-000009
 */
function sharedForm(parsed: ParsedRemote) {
  return (
    parsed.transport === "https" &&
    !parsed.scp &&
    parsed.port === "" &&
    parsed.user === "" &&
    parsed.segments.length === 2 &&
    /^[A-Za-z0-9-]+$/u.test(parsed.segments[0] ?? "") &&
    /^[A-Za-z0-9_.-]+$/u.test(parsed.segments[1] ?? "") &&
    !["", ".", ".."].includes((parsed.segments[1] ?? "").replace(/\.git$/u, ""))
  );
}

/**
 * 宣言されたURLを、親のoriginを基準に絶対URLへ解決し、受け付ける形かを確かめる。
 * @responsibility Gitの相対URL解決を、パスの深さを越えない範囲だけに限ってCRDDの中で行う。
 * @trace ARCH-000009
 * @input declared: 宣言されたURL。base: 親のoriginのURL（ない場合はnull）。mode: 共有か単体か。
 * @returns 受け付けるURLとその通信方式。受け付けない場合はnull。
 * @effect N/A: 文字列の検査だけ。
 * @security file・ローカルパス・ext::・http・利用者情報付きのhttps・共有でのssh・パスの深さを越える相対URLを拒否する。
 * @invariant 相対URLは"./"・"../"で始まるものだけ。"../"の数は基準のパスの深さ以内。
 */
export function resolveSubmoduleUrl(
  declared: string,
  base: string | null,
  mode: SubmoduleUrlMode,
): ResolvedSubmoduleUrl | null {
  if (typeof declared !== "string" || unsafeText(declared)) return null;
  let resolved: ParsedRemote | null;
  if (declared.startsWith("./") || declared.startsWith("../")) {
    if (base === null) return null;
    const parsedBase = parseRemote(base);
    if (!parsedBase) return null;
    const parts = declared.split("/");
    let up = 0;
    let index = 0;
    while (parts[index] === "." || parts[index] === "..") {
      if (parts[index] === "..") up++;
      index++;
    }
    const rest = parts.slice(index);
    if (!safeSegments(rest) || up > parsedBase.segments.length) return null;
    const segments = [
      ...parsedBase.segments.slice(0, parsedBase.segments.length - up),
      ...rest,
    ];
    resolved = parseRemote(format(parsedBase, segments));
    if (
      mode === "shared" &&
      !((up === 1 && rest.length === 1) || (up === 2 && rest.length === 2))
    )
      return null;
  } else resolved = parseRemote(declared);
  if (!resolved) return null;
  if (mode === "shared" && !sharedForm(resolved)) return null;
  return Object.freeze({
    address: format(resolved, resolved.segments),
    transport: resolved.transport,
  });
}

/**
 * 共有の登録済みoriginを、子の相対URLの基準として受け付ける形か確かめる。
 * @trace ARCH-000009
 */
function isSharedRepositoryAddress(address: string) {
  const parsed = parseRemote(address);
  return (
    parsed !== null &&
    sharedForm(parsed) &&
    format(parsed, parsed.segments) === address
  );
}

/** 失敗の終了値を、既知の文言だけでホスト未確認・認証失敗に分ける。未知はretrieval_rejected。 */
function failureOf(result: ReturnType<typeof executeGit>): RetrievalFailure {
  if (result.error || result.signal) return outcomeUnknown;
  return blocked(classifyRemoteFailure(result.stderr) ?? "retrieval_rejected");
}

/**
 * 解決済みのURLに対する通信の条件を作る。共有では連携済みホストと本人トークンを確かめる。
 * @returns 作れない場合は拒否の理由。
 */
function openChannel(
  address: string,
  transport: "https" | "ssh",
  credential: GitRetrievalCredential,
  run: RemoteRun,
): Channel | RetrievalBlockReason {
  if (credential.kind === "shared") {
    if (
      transport !== "https" ||
      !isCredentialFreeHttps(address) ||
      !credential.acceptsAddress(address)
    )
      return "retrieval_not_authorized";
    const transportConfig = () =>
      run(
        [
          "config",
          "--no-includes",
          "--name-only",
          "--get-regexp",
          "^(include(if)?\\.|http\\.|credential\\.|url\\.)",
        ],
        undefined,
        "isolated",
      );
    if (!canUseTrustedHttpsConfiguration(transportConfig()))
      return "retrieval_not_authorized";
    const token = credential.readAccessToken(address);
    if (!token) return "retrieval_not_authorized";
    return {
      confirmed: confirmGitRemote(address, token),
      configuration: "isolated",
      transport: { protocols: "https" },
      // トークンで失敗しても匿名の取得へ切り替えない。使用後も同じトークンかを確かめる。
      stillCurrent: () =>
        credential.readAccessToken(address) === token &&
        canUseTrustedHttpsConfiguration(transportConfig()),
    };
  }
  const policy = localTransportPolicy(run, "https:ssh");
  if (!policy) return "retrieval_target_unavailable";
  return {
    confirmed: confirmGitRemote(address),
    configuration: "repository",
    transport: policy,
    stillCurrent: () => true,
  };
}

/** 設定から一つだけのURLを読む。未設定・複数・読めない場合はnull。 */
function singleRemoteUrl(run: RemoteRun, remote: string) {
  const result = run(["remote", "get-url", "--all", remote]);
  if (result.error || result.signal || result.status !== 0) return null;
  try {
    const lines = new TextDecoder("utf-8", { fatal: true })
      .decode(result.stdout)
      .split(/\r?\n/u)
      .filter(Boolean);
    return lines.length === 1 && lines[0] ? lines[0] : null;
  } catch {
    return null;
  }
}

/**
 * 上流を取得し、取得後の参照を読み戻す。check・runは同じ作業領域の配置。
 * パッケージ内部の取得処理で、上流の取得とプル（pull.ts）が共有する。公開境界からは出さない。
 * @trace ARCH-000009
 * @returns fetchedには取得した作業領域の配置（directory・run）を含める。
 * @precondition 上位が同じ作業領域のGit書込みと排他している。
 * @effect 上流の追跡参照とオブジェクトを書き込む。外部と通信する（1回120秒）。
 */
export function fetchUpstream(
  repository: Repository,
  workspaceId: string,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
):
  | (Readonly<{ status: "fetched"; branch: string; revision: string }> & {
      directory: string;
      run: RemoteRun;
    })
  | RetrievalFailure {
  let selected: ReturnType<typeof selectRemoteWorktree>;
  try {
    selected = selectRemoteWorktree(repository, workspaceId);
  } catch {
    return blocked("retrieval_target_unavailable");
  }
  const { check, run } = selected;
  const target = readCurrentRemoteTarget(run, false);
  if (target.status === "unknown")
    return blocked("retrieval_target_unavailable");
  // 上流ブランチ名とローカルブランチ名が同じ場合だけ取得する（段階7の送信の条件と同じ、Q4）。
  if (
    target.status !== "available" ||
    target.destination === null ||
    target.destination === "." ||
    target.branch === null ||
    target.branch !== target.localBranch
  )
    return blocked("retrieval_upstream_not_configured");
  const remote = target.destination;
  const branch = target.branch;
  let address: string | null;
  let transport: "https" | "ssh";
  if (credential.kind === "shared") {
    if (remote !== "origin") return blocked("retrieval_not_authorized");
    address = currentDestination(run, "origin");
    if (
      !address ||
      address !== credential.address ||
      !isCredentialFreeHttps(address)
    )
      return blocked("retrieval_not_authorized");
    transport = "https";
  } else {
    const configured = singleRemoteUrl(run, remote);
    const resolved =
      configured === null
        ? null
        : resolveSubmoduleUrl(configured, null, "local");
    if (!resolved || resolved.address !== configured)
      return blocked("retrieval_url_unsupported");
    address = resolved.address;
    transport = resolved.transport;
  }
  if (!authorize()) return blocked("retrieval_not_authorized");
  const channel = openChannel(address, transport, credential, run);
  if (typeof channel === "string") return blocked(channel);
  try {
    check();
  } catch {
    return blocked("retrieval_target_unavailable");
  }
  if (!authorize()) return blocked("retrieval_not_authorized");
  const tracking = `refs/remotes/${remote}/${branch}`;
  const fetched = run(
    [
      ...fetchSafety,
      "fetch",
      ...fetchFlags,
      channel.confirmed.name,
      `+refs/heads/${branch}:${tracking}`,
    ],
    channel.confirmed,
    channel.configuration,
    { transport: channel.transport, timeout: RETRIEVAL_TIMEOUT_MS },
  );
  if (fetched.error || fetched.signal || fetched.status !== 0)
    return failureOf(fetched);
  if (!channel.stillCurrent()) return outcomeUnknown;
  try {
    check();
  } catch {
    return outcomeUnknown;
  }
  const readBack = run(["rev-parse", "--verify", `${tracking}^{commit}`]);
  const revision = readBack.stdout.toString("ascii").trim();
  if (
    readBack.error ||
    readBack.signal ||
    readBack.status !== 0 ||
    !isCommitId(revision)
  )
    return outcomeUnknown;
  return {
    status: "fetched",
    branch,
    revision,
    directory: selected.directory,
    run,
  };
}

/**
 * 作業領域の上流（同名の上流ブランチ）を取得する。マージはしない。
 * @responsibility 上流の条件・取得先・資格を起動の直前に確かめ、明示したブランチだけを取得して先端を読み戻す。
 * @trace ARCH-000009
 * @input workspaceId: 作業領域（"direct"またはIsolationのID）。credential: 共有の本人の資格か単体のGit設定。authorize: 書込みの直前の認可。
 * @returns fetched（branch・revision）、blocked、unconfirmed。
 *   blockedの理由: retrieval_target_unavailable・retrieval_upstream_not_configured（同名の上流がない）・retrieval_url_unsupported・
 *   retrieval_not_authorized・retrieval_rejected・remote_host_unverified・remote_authentication_failed。
 * @precondition 上位が同じ作業領域のGit書込みと排他している。
 * @effect 上流の追跡参照（refs/remotes/<remote>/<branch>）とオブジェクトを書き込む。タグ・子・FETCH_HEADは書かない。外部と通信する（1回120秒）。
 * @failure 起動の失敗・期限切れ・取得後の資格や配置の変化はunconfirmed。
 * @security 共有ではhttpsの登録済みoriginだけ、本人トークンをURL限定で付け、匿名の取得へ切り替えない。単体はhttps・sshだけで入力を求めない。
 */
export function fetchWorkspaceUpstream(
  repository: Repository,
  request: Readonly<{ workspaceId: string }>,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
): WorkspaceFetchResult {
  if (typeof request?.workspaceId !== "string")
    return blocked("retrieval_input_invalid");
  const result = fetchUpstream(
    repository,
    request.workspaceId,
    credential,
    authorize,
  );
  return result.status === "fetched"
    ? Object.freeze({
        status: "fetched",
        branch: result.branch,
        revision: result.revision,
      })
    : result;
}

/** 手元のコピーの`core.worktree`を読む。未設定はnull。観測できない場合は例外。 */
function readBoundWorktree(directRoot: string, admin: string) {
  const observed = executeGit(
    directRoot,
    [
      "config",
      "--local",
      "--no-includes",
      "--null",
      "--get-all",
      "core.worktree",
    ],
    { gitDirectory: admin },
  );
  if (observed.error || observed.signal) throw Error("retrieval_local_failed");
  if (observed.status === 1 && observed.stdout.length === 0) return null;
  if (observed.status !== 0) throw Error("retrieval_local_failed");
  return observed.stdout.toString("utf8");
}

/** 子の手元のコピーの設定が許可した項目だけか。 */
function childConfigurationAllowed(directRoot: string, admin: string) {
  const listed = executeGit(
    directRoot,
    ["config", "--local", "--no-includes", "--null", "--name-only", "--list"],
    { gitDirectory: admin },
  );
  if (listed.error || listed.signal || listed.status !== 0) return false;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      listed.stdout,
    );
    if (text !== "" && !text.endsWith("\0")) return false;
    return text
      .split("\0")
      .filter(Boolean)
      .every((key) => allowedChildConfiguration.test(key));
  } catch {
    return false;
  }
}

/** 単体で相対URLの基準にする、Directのoriginの設定値。未設定・複数はnull。 */
function readOriginBase(directRoot: string) {
  const observed = executeGit(directRoot, [
    "config",
    "--local",
    "--no-includes",
    "--null",
    "--get-all",
    "remote.origin.url",
  ]);
  if (observed.error || observed.signal || observed.status !== 0) return null;
  const value = observed.stdout.toString("utf8");
  return /^[^\0]+\0$/u.test(value) ? value.slice(0, -1) : null;
}

/** 作業ツリーの`.gitmodules`に宣言されたURLを、資格の種類に応じて受け付ける絶対URLへ解決する。 @trace ARCH-000009 */
export function resolveDeclaredSubmoduleUrl(
  directRoot: string,
  declaredUrl: string,
  credential: GitRetrievalCredential,
) {
  if (credential.kind === "shared")
    return isSharedRepositoryAddress(credential.address)
      ? resolveSubmoduleUrl(declaredUrl, credential.address, "shared")
      : null;
  return resolveSubmoduleUrl(declaredUrl, readOriginBase(directRoot), "local");
}

/**
 * Directの子の手元のコピー（`.git/modules/<name>`）へ、指定した版を取得する。Isolationはここから取り込む。
 * @responsibility URL（Q1）・資格・手元のコピーの設定を取得の前後に確かめ、必要なコミットだけを取得して到達可能な参照を残す。
 * @trace ARCH-000009
 * @input name: 子の宣言名。declaredUrl: 作業ツリーの宣言のURL（N2）。revision: 完全なコミットIDかリモートのブランチ名（Q17）。
 * @returns fetched（取得後に観測したコミット）、blocked、unconfirmed。既に手元にある版は通信せずにfetched。
 * @precondition 上位がDirectの手元のコピーを変える操作どうしを排他している。
 * @effect Directの`.git/modules/<name>`を必要なら作成し、オブジェクトと参照 refs/crdd/fetched/<oid> を書き込む。外部と通信する（1回120秒）。
 * @security file・ローカルパス・ext::・http・共有でのssh・連携していないホストを拒否する。子の作業ツリー・親のIndexは変えない。
 */
export function retrieveSubmoduleSource(
  directRoot: string,
  request: Readonly<{ name: string; declaredUrl: string; revision: string }>,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
): SubmoduleRetrievalResult {
  try {
    const { name, declaredUrl, revision } = request;
    if (
      !isSafeSubmodulePath(name) ||
      typeof revision !== "string" ||
      !(
        /^[0-9a-f]{40}$/u.test(revision) ||
        (/^[A-Za-z0-9][A-Za-z0-9._/-]*$/u.test(revision) &&
          !/\.\.|\/\/|\.lock$|\/$|\.$/u.test(revision))
      )
    )
      return blocked("retrieval_input_invalid");
    const direct = resolveRepositoryGitLayout(directRoot);
    if (
      direct.kind !== "normal_worktree" ||
      direct.gitDirectory.realPath !== path.join(directRoot, ".git")
    )
      return blocked("retrieval_target_unavailable");
    const resolved = resolveDeclaredSubmoduleUrl(
      directRoot,
      declaredUrl,
      credential,
    );
    if (!resolved) return blocked("retrieval_url_unsupported");
    if (!authorize()) return blocked("retrieval_not_authorized");
    const admin = childPath(
      path.join(directRoot, ".git"),
      `modules/${name}`,
      true,
    );
    const run: RemoteRun = (args, confirmed, configuration, extra) =>
      executeGit(directRoot, args, {
        gitDirectory: admin,
        ...(configuration && { configuration }),
        ...(confirmed && { confirmedRemote: confirmed }),
        ...(extra?.transport && { transport: extra.transport }),
        ...(extra?.timeout !== undefined && { timeout: extra.timeout }),
      });
    const must = (args: readonly string[]) => {
      const result = run(args);
      if (result.error || result.signal || result.status !== 0)
        throw Error("retrieval_local_failed");
      return result.stdout;
    };
    if (isPathAbsent(admin)) {
      // 手元のコピーを新しく作る。作業ツリーとは結び付けない（展開は別の操作）。
      // 起動の作業ツリー指定で書かれる core.worktree を残さない（L7）。途中で止まれば作った手元のコピーを戻す。
      must(["init", "--quiet", "--template=", "--object-format=sha1"]);
      try {
        const unset = run([
          "config",
          "--local",
          "--unset-all",
          "core.worktree",
        ]);
        if (
          unset.error ||
          unset.signal ||
          (unset.status !== 0 && unset.status !== 5) ||
          readBoundWorktree(directRoot, admin) !== null
        )
          throw Error("retrieval_local_failed");
        must(["config", "--local", "remote.origin.url", resolved.address]);
        must([
          "config",
          "--local",
          "remote.origin.fetch",
          "+refs/heads/*:refs/remotes/origin/*",
        ]);
      } catch (error) {
        fs.rmSync(admin, { recursive: true, force: true });
        throw error;
      }
    }
    // 取得元の不正（別のオブジェクト置き場・部分取得・外部コマンドを起動し得る設定）を取得の前に止める。
    const source = localSource(directRoot, name);
    if (!source.current() || !childConfigurationAllowed(directRoot, admin))
      return blocked("retrieval_target_unavailable");
    const fixed = /^[0-9a-f]{40}$/u.test(revision);
    const present = (oid: string) => {
      const observed = run([
        "rev-parse",
        "--quiet",
        "--verify",
        `${oid}^{commit}`,
      ]);
      if (observed.error || observed.signal) throw Error("retrieval_unknown");
      return (
        observed.status === 0 &&
        observed.stdout.toString("ascii").trim() === oid
      );
    };
    // 版が手元にあれば通信路を開かない（L5）。
    if (fixed && present(revision)) {
      if (!source.current() || !childConfigurationAllowed(directRoot, admin))
        return outcomeUnknown;
      must(["update-ref", `refs/crdd/fetched/${revision}`, revision]);
      return Object.freeze({ status: "fetched", revision });
    }
    const channel = openChannel(
      resolved.address,
      resolved.transport,
      credential,
      run,
    );
    if (typeof channel === "string") return blocked(channel);
    let oid = revision;
    if (!fixed) {
      // ブランチ名は、取得の前に上流でコミットIDを確定する（Q17）。
      if (!authorize()) return blocked("retrieval_not_authorized");
      const listed = run(
        [
          "ls-remote",
          "--refs",
          channel.confirmed.name,
          `refs/heads/${revision}`,
        ],
        channel.confirmed,
        channel.configuration,
        { transport: channel.transport, timeout: RETRIEVAL_TIMEOUT_MS },
      );
      if (listed.error || listed.signal || listed.status !== 0)
        return failureOf(listed);
      const lines = listed.stdout
        .toString("utf8")
        .split(/\r?\n/u)
        .filter(Boolean);
      const match = /^([0-9a-f]{40})\t(.+)$/u.exec(lines[0] ?? "");
      if (
        lines.length !== 1 ||
        !match?.[1] ||
        match[2] !== `refs/heads/${revision}`
      )
        return blocked("retrieval_revision_unavailable");
      oid = match[1];
    }
    // 取得した版をgcから守る参照（手元のコピーと一緒に消える）。
    const retained = `refs/crdd/fetched/${oid}`;
    if (!present(oid)) {
      if (!authorize()) return blocked("retrieval_not_authorized");
      const exact = run(
        [
          ...fetchSafety,
          "fetch",
          ...fetchFlags,
          channel.confirmed.name,
          `${oid}:${retained}`,
        ],
        channel.confirmed,
        channel.configuration,
        { transport: channel.transport, timeout: RETRIEVAL_TIMEOUT_MS },
      );
      if (exact.error || exact.signal) return outcomeUnknown;
      if (exact.status !== 0) {
        const known = classifyRemoteFailure(exact.stderr);
        if (known) return blocked(known);
        // 取得先がコミットIDの指定を受けない場合は、ブランチを取得してから版を確かめる。
        if (!authorize()) return blocked("retrieval_not_authorized");
        const heads = run(
          [
            ...fetchSafety,
            "fetch",
            ...fetchFlags,
            channel.confirmed.name,
            "+refs/heads/*:refs/remotes/origin/*",
          ],
          channel.confirmed,
          channel.configuration,
          { transport: channel.transport, timeout: RETRIEVAL_TIMEOUT_MS },
        );
        if (heads.error || heads.signal || heads.status !== 0)
          return failureOf(heads);
      }
      if (!channel.stillCurrent()) return outcomeUnknown;
    }
    if (!source.current() || !childConfigurationAllowed(directRoot, admin))
      return outcomeUnknown;
    if (!present(oid)) return blocked("retrieval_revision_unavailable");
    // gcで消えないよう、取得した版へ到達できる参照を残す。
    must(["update-ref", retained, oid]);
    return Object.freeze({ status: "fetched", revision: oid });
  } catch {
    return outcomeUnknown;
  }
}
