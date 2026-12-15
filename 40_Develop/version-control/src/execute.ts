/**
 * Git Processの技術的な起動条件を共有する。
 * @responsibility 固定Git配置、親環境の分離、用途別期限と終了結果を所有する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @boundary Package内部専用。任意Commandを公開するAPIではない。
 */
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { devNull } from "node:os";
import path from "node:path";

/** Windowsではホスト管理のGit for Windowsだけを選び、作業場所とPATHを検索しない。 */
function findWindowsGit(): string | null {
  for (const directory of [
    process.env.ProgramW6432,
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
  ]) {
    if (!directory || !/^[A-Za-z]:[\\/]/u.test(directory)) continue;
    const candidate = path.win32.resolve(directory, "Git", "cmd", "git.exe");
    try {
      const canonical = realpathSync.native(candidate);
      if (
        canonical.toLowerCase() === candidate.toLowerCase() &&
        statSync(canonical).isFile()
      )
        return canonical;
    } catch {
      // 管理対象の別の標準配置だけを確認する。
    }
  }
  return null;
}

const gitExecutable = process.platform === "win32" ? findWindowsGit() : "git";

/** 固定した送信先をGitの設定へ渡す内部入力。 */
export type ConfirmedGitRemote = Readonly<{
  name: string;
  selector: string;
  address: string;
  accessToken?: string;
}>;

/**
 * 外部と通信する取得・送信で、入力待ちを作らず通信方式を限る条件。
 * protocolsはGitが使ってよい通信方式（省略時は制限しない）、sshCommandは入力を求めない形へ調整した起動指定（ない場合は変更しない）。
 */
export type GitTransportPolicy = Readonly<{
  protocols?: "https" | "https:ssh";
  sshCommand?: string;
}>;

/** 固定Git実行の期限・入力・Indexと設定分離を指定する。 */
export type GitExecutionOptions = Readonly<{
  timeout?: number;
  input?: string | Buffer;
  indexFile?: string;
  gitDirectory?: string;
  configuration?: "isolated" | "repository";
  commitIdentity?: Readonly<{ name: string; email: string }>;
  confirmedRemote?: ConfirmedGitRemote;
  /** Gitの表示言語を固定し、既知の文言だけを照合できるようにする。 */
  locale?: "C";
  transport?: GitTransportPolicy;
}>;

/** 同じ有効設定範囲でFilterの設定名だけを観測する。値は公開しない。 */
export function inspectGitExternalFilters(
  root: string,
  options: GitExecutionOptions,
  includeCheckout = false,
): SpawnSyncReturns<Buffer> {
  return executeGit(
    root,
    [
      "config",
      "--includes",
      "--null",
      "--name-only",
      "--get-regexp",
      includeCheckout
        ? "^filter\\..*\\.(clean|smudge|process)$"
        : "^filter\\..*\\.(clean|process)$",
    ],
    options,
  );
}

/**
 * 呼出し元が構成した固定Git操作を、指定Worktreeの管理領域へ送る。
 * @responsibility Linkedの.git FileをDirectoryと誤認せず、HEADとIndexの対象を固定する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @input 検証済みRoot、内部固定引数、既存の期限・一時Index条件。
 * @returns 子Processの元の終了値・error・出力bytes。
 * @precondition 呼出し元がRoot・Git配置・操作入力と発行許可を検証済み。管理先が渡された場合は再解決しない。
 * @postcondition Shell・親GIT_*・hook・fsmonitor・置換Objectを使わない。
 * @effect 指定されたローカルGit操作。送信はRemote操作Ownerだけが要求する。
 * @failure 子の非0・配置拒否・期限・I/O失敗は元結果で返す。
 * @invariant Repository設定が必要な操作だけ明示的に既存設定を読む。
 * @security 絶対Path・生出力を公開結果に変換する責務は持たない。
 * @concurrency 同期子の終了まで待つ。共有Lockや自動再試行は追加しない。
 */
export function executeGit(
  root: string,
  args: readonly string[],
  options: GitExecutionOptions = {},
): SpawnSyncReturns<Buffer> {
  if (gitExecutable === null)
    return {
      pid: 0,
      output: [],
      stdout: Buffer.alloc(0),
      stderr: Buffer.alloc(0),
      status: null,
      signal: null,
      error: Object.assign(new Error("git_executable_unavailable"), {
        code: "ENOENT",
      }),
    };
  const empty = process.platform === "win32" ? "NUL" : devNull;
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
  );
  const remote = options.confirmedRemote;
  const transport = options.transport;
  const transportConfiguration = transport
    ? [
        ["credential.interactive", "false"],
        ...(transport.sshCommand === undefined
          ? []
          : [["core.sshCommand", transport.sshCommand]]),
      ]
    : [];
  const remoteConfiguration = [
    ...transportConfiguration,
    ...(remote
      ? [
          [`url.${remote.address}.insteadOf`, remote.selector],
          [`remote.${remote.name}.url`, remote.selector],
          // pushInsteadOfを適用させない。
          [`remote.${remote.name}.pushurl`, remote.selector],
          ...(remote.accessToken === undefined
            ? []
            : [
                ["credential.helper", ""],
                ["http.extraHeader", ""],
                [`http.${remote.address}.extraHeader`, ""],
                [
                  `http.${remote.address}.extraHeader`,
                  `Authorization: Basic ${Buffer.from(`x-access-token:${remote.accessToken}`).toString("base64")}`,
                ],
                [`http.${remote.address}.sslVerify`, "true"],
                [`http.${remote.address}.followRedirects`, "false"],
              ]),
        ]
      : []),
  ];
  return spawnSync(
    gitExecutable,
    [
      "--no-pager",
      "--no-optional-locks",
      ...(args[0] === "check-ignore" ? [] : ["--literal-pathspecs"]),
      "--no-replace-objects",
      `--git-dir=${options.gitDirectory ?? path.join(root, ".git")}`,
      `--work-tree=${root}`,
      "-c",
      "core.bare=false",
      "-c",
      "core.fsmonitor=false",
      "-c",
      `core.hooksPath=${empty}`,
      "-c",
      "commit.gpgSign=false",
      "-c",
      "merge.autoStash=false",
      ...args,
    ],
    {
      cwd: root,
      env: {
        ...environment,
        ...(options.configuration === "repository" &&
        remote?.accessToken === undefined
          ? {}
          : {
              GIT_CONFIG_GLOBAL: empty,
              GIT_CONFIG_SYSTEM: empty,
            }),
        GIT_TERMINAL_PROMPT: "0",
        GIT_NO_LAZY_FETCH: "1",
        ...(options.locale && { LC_ALL: options.locale, LANGUAGE: "" }),
        ...(transport && {
          ...(transport.protocols && {
            GIT_ALLOW_PROTOCOL: transport.protocols,
            GIT_PROTOCOL_FROM_USER: "0",
          }),
          // 資格の入力を求める画面・端末へつながない（N4）。
          GIT_ASKPASS: empty,
          SSH_ASKPASS_REQUIRE: "never",
          GCM_INTERACTIVE: "never",
          LC_ALL: "C",
          LANGUAGE: "",
        }),
        ...(remote?.accessToken !== undefined && {
          GIT_ALLOW_PROTOCOL: "https",
          // 本人資格で失敗したときにOSの資格や対話へ代替しない。
          GIT_ASKPASS: empty,
        }),
        ...(remoteConfiguration.length > 0 && {
          GIT_CONFIG_COUNT: String(remoteConfiguration.length),
          ...Object.fromEntries(
            remoteConfiguration.flatMap(([key, value], index) => [
              [`GIT_CONFIG_KEY_${index}`, key],
              [`GIT_CONFIG_VALUE_${index}`, value],
            ]),
          ),
        }),
        ...(options.commitIdentity && {
          GIT_AUTHOR_NAME: options.commitIdentity.name,
          GIT_AUTHOR_EMAIL: options.commitIdentity.email,
          GIT_COMMITTER_NAME: options.commitIdentity.name,
          GIT_COMMITTER_EMAIL: options.commitIdentity.email,
        }),
        ...(options.indexFile ? { GIT_INDEX_FILE: options.indexFile } : {}),
      },
      ...(options.input === undefined
        ? transport
          ? { input: "" }
          : {}
        : { input: options.input }),
      encoding: "buffer",
      windowsHide: true,
      shell: false,
      timeout: options.timeout ?? 30_000,
      maxBuffer: Infinity,
    },
  );
}
