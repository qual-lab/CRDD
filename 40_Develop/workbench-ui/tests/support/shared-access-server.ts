/**
 * 実Browser試験のServerを公開CLI入口から同じProcessで起動し、共有アクセスの保存状態を準備する。
 * @packageDocumentation
 * @responsibility AMの公開入口で合成Host保存先・管理状態・管理者の連携を準備し、`@qual-lab/crdd-server/cli`へ引数・環境・作業Directoryを渡して起動・停止する。
 * @trace RFD-ST-016
 * @level ST
 * @scope 共有アクセスの実Browser試験が使うServer起動と管理状態の観測。
 * @boundary crdd-serverは公開CLI入口だけ、アクセス管理は公開入口だけを使う。保存形式の検査規則はアクセス管理自身の試験が所有し、ここでは現行の形を写す。
 * @effect 起動中だけprocess.argv・process.env・process.cwd・process.exitCodeを差し替え、起動確認後に元へ戻す。停止はCLIが登録したSIGTERMの処理だけを呼ぶ。
 */
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import fs from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  type GitHostRepositoryReference,
  linkAccountFromHost,
  readExistingHostRoot,
  readFilesystemStoreDirectory,
  resolveHostRootInput,
} from "@qual-lab/crdd-access-management";

/** アクセス管理の役割。保存形式の写し。 */
type AccessRole = "administrator" | "manager" | "developer";

/** 単一改訂の管理状態の写し。保存形式の正本はアクセス管理。 */
type AccessManagementState = {
  contract: "crdd-access-management/state";
  revision: number;
  operationId: string;
  users: {
    userId: string;
    username: string;
    role: AccessRole;
    accountLinks?: {
      issuer: string;
      subject: string;
      accountBindingId: string;
    }[];
  }[];
  registeredRepositories: {
    repositoryId: string;
    repositoryRoot: string;
    repositoryBindingId: string;
    repositoryRegistrationId: string;
    hostedRepository: GitHostRepositoryReference;
  }[];
  initialization: {
    stage: "completed";
    attemptId: string;
    initialUserId: string;
    connection: "account_confirmed";
  };
};

/** Host保存先の所在を決める環境変数。起動中だけ合成保存先へ向ける。 */
const hostEnvironmentNames = [
  "LOCALAPPDATA",
  "HOME",
  "XDG_STATE_HOME",
  "XDG_CONFIG_HOME",
  "XDG_RUNTIME_DIR",
] as const;

/** 所有済みの試験領域を合成Hostの保存先にする環境値。 */
function hostEnvironment(ownedDirectory: string) {
  return {
    LOCALAPPDATA: ownedDirectory,
    HOME: ownedDirectory,
    XDG_STATE_HOME: ownedDirectory,
  };
}

/**
 * Repository IDとRootから登録Bindingの識別子を計算する（アクセス管理の式の写し）。
 * @trace RFD-ST-016
 */
function deriveRepositoryBindingId(
  repositoryId: string,
  repositoryRoot: string,
): string {
  const normalizedRoot = path.resolve(repositoryRoot).replace(/[\\/]+$/u, "");
  const bindingRoot =
    process.platform === "win32"
      ? normalizedRoot.toLowerCase()
      : normalizedRoot;
  return `binding-${createHash("sha256").update(`${repositoryId}\n${bindingRoot}`, "utf8").digest("hex").slice(0, 32)}`;
}

/**
 * 合成の共有ブラウザー試験用に、保存値と故障条件を準備する。
 * @trace RFD-ST-016
 * @input directory: 試験が作った専用ディレクトリ。role: 操作者の役割。
 * @returns 登録の追加・初期化・観測・差替えと、合成Host保存先の環境値。
 */
export function prepareSharedAccessBrowserFixture(
  directory: string,
  role: AccessRole,
) {
  const ownedDirectory = fs.realpathSync.native(directory);
  const input = resolveHostRootInput(hostEnvironment(ownedDirectory));
  assert.ok(input);
  const storeDirectory = path.join(ownedDirectory, "qual-lab", "crdd-server");
  fs.mkdirSync(path.dirname(storeDirectory), { recursive: true });
  fs.mkdirSync(storeDirectory);
  const root = readExistingHostRoot(input);
  assert.ok(root);
  assert.equal(readFilesystemStoreDirectory(root), storeDirectory);
  const adminId = "00000000-0000-4000-8000-000000000003";
  const current = path.join(storeDirectory, "access-management.json");
  const state: AccessManagementState = {
    contract: "crdd-access-management/state",
    revision: 2,
    operationId: "00000000-0000-4000-8000-000000000001",
    users: [
      { userId: adminId, username: "管理者", role },
      {
        userId: "00000000-0000-4000-8000-000000000004",
        username: "開発者",
        role: "developer",
      },
    ],
    registeredRepositories: [],
    initialization: {
      stage: "completed",
      attemptId: "00000000-0000-4000-8000-000000000002",
      initialUserId: adminId,
      connection: "account_confirmed",
    },
  };
  if (role !== "administrator")
    state.users.push({
      userId: "00000000-0000-4000-8000-000000000005",
      username: "別管理者",
      role: "administrator",
    });
  const baseline = () => readFile(current);
  const decode = (bytes: Buffer) =>
    JSON.parse(bytes.toString("utf8")) as AccessManagementState;
  return {
    /** 起動側のCLIが同じHost保存先を解決するための環境値。 */
    hostEnvironment: hostEnvironment(ownedDirectory),
    addRepository(
      repositoryId: string,
      repositoryRoot: string,
      hostedRepository: GitHostRepositoryReference,
    ) {
      state.registeredRepositories.push({
        repositoryId,
        repositoryRoot,
        repositoryBindingId: deriveRepositoryBindingId(
          repositoryId,
          repositoryRoot,
        ),
        repositoryRegistrationId: randomUUID(),
        hostedRepository,
      });
    },
    async initialize(account?: Readonly<{ issuer: string; subject: string }>) {
      await writeFile(current, JSON.stringify(state), { flag: "wx" });
      if (account)
        assert.equal(
          linkAccountFromHost(root, adminId, account, state.revision).status,
          "completed",
        );
    },
    baseline,
    async registrations() {
      const observed = decode(await baseline());
      return {
        revision: observed.revision,
        repositories: observed.registeredRepositories.map(
          ({ repositoryId, hostedRepository }) => ({
            repositoryId,
            hostedRepository,
          }),
        ),
      };
    },
    users: async () =>
      decode(await baseline()).users.map(({ userId, username, role }) => ({
        userId,
        username,
        role,
      })),
    async setObservation(
      bytes: Buffer,
      variant: "unchanged" | "developer" | "unlinked",
    ) {
      if (variant === "unchanged") return writeFile(current, bytes);
      const synthetic = decode(bytes);
      const actor = synthetic.users.find(({ userId }) => userId === adminId);
      assert.ok(actor?.accountLinks);
      if (variant === "developer") actor.role = "developer";
      else delete actor.accountLinks;
      await writeFile(current, JSON.stringify(synthetic));
    },
  };
}

/** 公開CLIから起動したServerのURLと停止操作。 */
export type CliServerHandle = Readonly<{
  baseUrl: string;
  close: () => Promise<void>;
}>;

/** 共有起動で起動側が環境から渡す設定。値は合成で、実提供元へ接続しない。 */
export type SharedCliConfiguration = Readonly<{
  port: number;
  hostEnvironment: Readonly<Record<string, string>>;
  google: Readonly<{ clientId: string; clientSecret: string }>;
  gitHub: Readonly<{ clientId: string; clientSecret: string }>;
  sharedRepositoryRoots: readonly string[];
  mcpClients: readonly Readonly<{ id: string; redirects: readonly string[] }>[];
}>;

let cliEvaluation = 0;

/**
 * `@qual-lab/crdd-server/cli`を同じProcessで評価し、起動URLの出力まで待つ。
 * @trace RFD-ST-016
 * @input workingDirectory: 採用Repository。assets: 起動側が渡す配布物の所在。shared: 共有起動の設定（省略時は単体）。
 * @returns 起動URLと、CLIの停止処理を呼んでCLIの終了まで待つ操作。
 * @failure CLIが起動前に終了した場合は標準エラーと終了値を添えて拒否する。
 * @effect 起動の間だけ引数・環境・作業Directoryを差し替え、起動確認後に戻す。
 */
export async function startServerFromCli(
  workingDirectory: string,
  assets: Readonly<{ clientDirectory: string; logoFile: string }>,
  shared?: SharedCliConfiguration,
): Promise<CliServerHandle> {
  const environment: Record<string, string | undefined> = {
    CRDD_WORKBENCH_CLIENT_DIRECTORY: assets.clientDirectory,
    CRDD_WORKBENCH_LOGO_FILE: assets.logoFile,
  };
  const args = shared
    ? ["--shared", "--port", String(shared.port)]
    : ["--port", "0"];
  if (shared) {
    for (const name of hostEnvironmentNames) environment[name] = undefined;
    Object.assign(environment, shared.hostEnvironment, {
      CRDD_LOGIN_PROVIDERS: JSON.stringify(["google"]),
      CRDD_GOOGLE_CLIENT_ID: shared.google.clientId,
      CRDD_GOOGLE_CLIENT_SECRET: shared.google.clientSecret,
      CRDD_GIT_HOSTS: JSON.stringify([
        {
          provider: "github",
          host: "github.com",
          providerData: {
            clientIdEnv: "CRDD_GITHUB_CLIENT_ID",
            clientSecretEnv: "CRDD_GITHUB_CLIENT_SECRET",
          },
        },
      ]),
      CRDD_GITHUB_CLIENT_ID: shared.gitHub.clientId,
      CRDD_GITHUB_CLIENT_SECRET: shared.gitHub.clientSecret,
      CRDD_SHARED_REPOSITORY_ROOTS: JSON.stringify(
        shared.sharedRepositoryRoots,
      ),
      CRDD_MCP_OAUTH_CLIENTS: JSON.stringify(shared.mcpClients),
      CRDD_MCP_OAUTH_SIGNING_KEY: generateKeyPairSync("rsa", {
        modulusLength: 2048,
      })
        .privateKey.export({ format: "pem", type: "pkcs8" })
        .toString(),
    });
  }
  const savedEnvironment = new Map(
    Object.keys(environment).map((name) => [name, process.env[name]]),
  );
  const savedArgv = process.argv;
  const savedCwd = process.cwd;
  const savedExitCode = process.exitCode;
  const savedWrite = process.stdout.write;
  const signalsBefore = new Set(process.listeners("SIGTERM"));
  const announcement = /^CRDD Server: (http:\/\/127\.0\.0\.1:[0-9]+)\n$/u;
  let reportUrl: (url: string) => void = () => {};
  const announced = new Promise<string>((resolve) => {
    reportUrl = resolve;
  });
  const stderr: string[] = [];
  const savedErrorWrite = process.stderr.write;
  const restore = () => {
    for (const [name, value] of savedEnvironment)
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    process.argv = savedArgv;
    process.cwd = savedCwd;
    process.stdout.write = savedWrite;
    process.stderr.write = savedErrorWrite;
  };
  for (const [name, value] of Object.entries(environment))
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  process.argv = [savedArgv[0] ?? process.execPath, "crdd-server", ...args];
  process.cwd = () => workingDirectory;
  process.stdout.write = ((chunk: unknown, ...rest: unknown[]) => {
    const text = typeof chunk === "string" ? chunk : String(chunk);
    const matched = announcement.exec(text);
    if (matched?.[1]) {
      reportUrl(matched[1]);
      return true;
    }
    return (savedWrite as (...input: unknown[]) => boolean).call(
      process.stdout,
      chunk,
      ...rest,
    );
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: unknown, ...rest: unknown[]) => {
    stderr.push(typeof chunk === "string" ? chunk : String(chunk));
    return (savedErrorWrite as (...input: unknown[]) => boolean).call(
      process.stderr,
      chunk,
      ...rest,
    );
  }) as typeof process.stderr.write;
  // 同じCLI Moduleを起動ごとに評価し直す。公開入口の解決結果だけを使う。
  const entry = `${import.meta.resolve("@qual-lab/crdd-server/cli")}?evaluation=${++cliEvaluation}`;
  let baseUrl: string;
  let finished: Promise<unknown>;
  try {
    finished = import(entry).then(
      () => "finished",
      (error: unknown) => error,
    );
    const outcome = await Promise.race([announced, finished]);
    if (typeof outcome !== "string" || outcome === "finished") {
      const exitCode = process.exitCode;
      process.exitCode = savedExitCode;
      throw new Error(
        `crdd_server_cli_start_failed exitCode=${String(exitCode)} ${stderr.join("").trim()}`,
      );
    }
    baseUrl = outcome;
  } finally {
    restore();
  }
  const [stop] = process
    .listeners("SIGTERM")
    .filter((listener) => !signalsBefore.has(listener));
  assert.ok(stop, "crdd_server_cli_signal_unavailable");
  let closed: Promise<void> | undefined;
  return {
    baseUrl,
    close() {
      closed ??= (async () => {
        (stop as () => void)();
        const outcome = await finished;
        const exitCode = process.exitCode;
        process.exitCode = savedExitCode;
        if (outcome !== "finished") throw outcome;
        assert.equal(exitCode ?? 0, 0, "crdd_server_cli_close_failed");
      })();
      return closed;
    },
  };
}
