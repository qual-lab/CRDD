/**
 * 確認済みRemoteの観測と、取得・送信が共有する通信条件を所有する。
 * @responsibility originのURL・上流・送信先の観測と検査、一回の起動だけの送り先、資格・通信方式の条件、既知の失敗の分類。送信と取得の実行はpush.ts・fetch.tsが所有し、採用と認可は所有しない。
 * @trace ARCH-000009
 */
import type { SpawnSyncReturns } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  type ConfirmedGitRemote,
  executeGit,
  type GitTransportPolicy,
} from "./execute.ts";
import { observeWorkspaceGitTarget } from "./worktree.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "./location.ts";
import type { RemoteTarget } from "./types.ts";

/** Git子Processの出力・終了・起動失敗の観測値。 */
export type ProcessResult = Pick<
  SpawnSyncReturns<Buffer>,
  "error" | "signal" | "status" | "stdout"
>;
/** 通信を伴う起動だけに付ける条件。 */
type RemoteRunOptions = Readonly<{
  transport?: GitTransportPolicy;
  timeout?: number;
}>;
/** 作業領域のGit管理場所で固定Git操作を発行する接続。 */
export type RemoteRun = (
  args: readonly string[],
  confirmedRemote?: ConfirmedGitRemote,
  configuration?: "repository" | "isolated",
  extra?: RemoteRunOptions,
) => SpawnSyncReturns<Buffer>;
/** Repository設定を使う固定Git操作を既存の期限で発行する。 */
function runGit(
  root: string,
  args: readonly string[],
  gitDirectory?: string,
  confirmedRemote?: ConfirmedGitRemote,
  configuration: "repository" | "isolated" = "repository",
  extra: RemoteRunOptions = {},
) {
  return executeGit(root, args, {
    configuration,
    ...(gitDirectory && { gitDirectory }),
    ...(confirmedRemote && { confirmedRemote }),
    ...(extra.transport && { transport: extra.transport }),
    ...(extra.timeout !== undefined && { timeout: extra.timeout }),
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

/**
 * 作業領域の作業ツリーとGit管理場所を選び、同じ配置への再確認とGit起動を返す。
 * @trace ARCH-000009
 * @failure 作業領域を確かめられない場合は例外。
 */
export function selectRemoteWorktree(
  repository: Repository,
  workspaceId: string,
): Readonly<{ check: () => void; run: RemoteRun; directory: string }> {
  if (workspaceId !== "direct") {
    const target = observeWorkspaceGitTarget(repository, workspaceId);
    return {
      check: target.check,
      directory: target.directory,
      run: (args, confirmedRemote, configuration, extra) =>
        runGit(
          target.directory,
          args,
          target.gitDirectory,
          confirmedRemote,
          configuration,
          extra,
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
    directory: target.root,
    run: (args, confirmedRemote, configuration, extra) =>
      runGit(
        target.root,
        args,
        target.layout.gitDirectory.realPath,
        confirmedRemote,
        configuration,
        extra,
      ),
  };
}

/** 現在ブランチの上流を観測する。URLは返さない。 @trace ARCH-000009 */
export function readCurrentRemoteTarget(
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

/** 送信と読戻しの両方で、Git設定から認証とTLSの信頼を置き換えさせない。 @trace ARCH-000009 */
export function canUseTrustedHttpsConfiguration(
  result: ProcessResult,
): boolean {
  return (
    !result.error &&
    !result.signal &&
    result.status === 1 &&
    result.stdout.length === 0
  );
}

/** 利用者情報・クエリ・断片を含まないHTTPS URLか。 @trace ARCH-000009 */
export function isCredentialFreeHttps(address: string): boolean {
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

/** 起動の直前に確かめたURLを、一回の起動だけの名前で渡す。 @trace ARCH-000009 */
export function confirmGitRemote(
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

function readPushUrl(
  run: (args: readonly string[]) => ProcessResult,
  remote: string,
) {
  return singleLineValue(run(["remote", "get-url", "--push", "--all", remote]));
}

/** 送り先URLの識別値（SHA-256）。URL自体は応答へ含めない。 @trace ARCH-000009 */
export function remoteDestinationIdentity(url: string) {
  return createHash("sha256").update(url).digest("hex");
}

/** fetchとpushの送り先が同じ一つのURLである場合だけ返す。 @trace ARCH-000009 */
export function currentDestination(
  run: (args: readonly string[]) => ProcessResult,
  remote: string,
) {
  const fetch = singleLineValue(run(["remote", "get-url", "--all", remote]));
  const push = readPushUrl(run, remote);
  return fetch !== null && fetch === push ? fetch : null;
}

/**
 * ssh・https の失敗を、表示言語をCに固定した既知の文言だけで分類する。
 * @trace ARCH-000009
 * @returns ホスト未確認・認証失敗のいずれか。未知の失敗はnull（呼出し元の従来の規則に従う）。
 * @security 文言は分類にだけ使い、応答・例外へ含めない。
 */
export function classifyRemoteFailure(
  stderr: Buffer | undefined,
): "remote_host_unverified" | "remote_authentication_failed" | null {
  if (!stderr) return null;
  const text = stderr.toString("utf8");
  if (
    /^Host key verification failed\.$/mu.test(text) ||
    /^No [A-Z0-9-]+ host key is known for /mu.test(text) ||
    /REMOTE HOST IDENTIFICATION HAS CHANGED/u.test(text)
  )
    return "remote_host_unverified";
  if (
    /^[^\r\n]*Permission denied \((?:publickey|password|keyboard-interactive|gssapi-[a-z-]+|hostbased)[^)]*\)\.$/mu.test(
      text,
    ) ||
    /^fatal: Authentication failed for /mu.test(text) ||
    /^fatal: could not read (?:Username|Password) for /mu.test(text)
  )
    return "remote_authentication_failed";
  return null;
}

/**
 * 利用者の ssh の起動指定を壊さず、入力を求めない形（BatchMode）を加えた指定を返す。
 * @trace ARCH-000009
 * @input configured: 有効な core.sshCommand（未設定はnull）。
 * @returns OpenSSHなら "-o BatchMode=yes"、plinkなら "-batch" をプログラム名の直後に加える（利用者の指定より先に置き、優先させる）。
 *   判別できない指定は変えずに返す。
 * @security ホストの自動承認（accept-new）は加えない。
 */
export function batchSshCommand(configured: string | null) {
  if (configured === null) return "ssh -o BatchMode=yes";
  const first = /^\s*(?:"([^"]+)"|'([^']+)'|(\S+))/u.exec(configured);
  const program = (first?.[1] ?? first?.[2] ?? first?.[3] ?? "")
    .split(/[\\/]/u)
    .at(-1)
    ?.toLowerCase();
  // シェルの区切り・注釈を含む指定へ足すと意味が変わるため、そのままにする。
  if (!first || /[;&|#`\n\r]|\\$/u.test(configured)) return configured;
  const head = configured.slice(0, first[0].length);
  const rest = configured.slice(first[0].length);
  // OpenSSHは同じ設定の最初の指定を使うため、利用者の指定より先に置く（L4）。
  if (program === "ssh" || program === "ssh.exe")
    return `${head} -o BatchMode=yes${rest}`;
  if (program === "plink" || program === "plink.exe")
    return `${head} -batch${rest}`;
  return configured;
}

/**
 * 単体の通信に使う条件を、その時点の有効な core.sshCommand から作る。
 * @trace ARCH-000009
 * @returns 観測できない場合はnull。
 */
export function localTransportPolicy(
  run: RemoteRun,
  protocols?: "https:ssh",
): GitTransportPolicy | null {
  const observed = run(
    ["config", "--null", "--get", "core.sshCommand"],
    undefined,
    "repository",
  );
  if (observed.error || observed.signal) return null;
  if (observed.status === 1 && observed.stdout.length === 0)
    return {
      ...(protocols && { protocols }),
      sshCommand: batchSshCommand(null),
    };
  const value = observed.stdout.toString("utf8");
  if (observed.status !== 0 || !/^[^\0]+\0$/u.test(value)) return null;
  return {
    ...(protocols && { protocols }),
    sshCommand: batchSshCommand(value.slice(0, -1)),
  };
}
