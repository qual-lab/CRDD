/**
 * CRDD Serverの公開起動オプションとProcessの寿命を所有する。
 * @responsibility 起動設定から提供する通信経路を選び、待受の開始と終了を管理する。
 * @packageDocumentation
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @boundary 採用Repository、HTTP待受、MCP通信と端末診断。Coordinatorの管理操作は管理CLIへ配送する。
 * @security 外部Bind、共有から単体への切替、認証省略を行わない。
 */

import {
  readExistingHostRoot,
  readHostInitializationState,
  resolveHostRootInput,
} from "@qual-lab/crdd-access-management";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import { startCrddServer, startWorkbench } from "../app.ts";
import { readGitHostConfigurationFailure } from "../git-host/host.ts";
import {
  createWorkAttemptRuns,
  type WorkAttemptRuns,
} from "../service/attempt.ts";
import { readWorkbenchServerConfiguration } from "../service/configuration.ts";
import { UUID_V4 } from "../transport/parse-json.ts";
import { readLocalProjectPortfolio } from "../service/project-context.ts";
import { createLocalRecordOperations } from "../session/access.ts";
import {
  configureLoginProviders,
  isLoginProviderId,
  type LoginProviderId,
  loginProviderRegistry,
} from "../session/login-providers.ts";
import { loginFailure, readLoginFailure } from "../session/login.ts";
import type {
  WorkbenchAssetLocation,
  WorkbenchHandle,
} from "../transport/http.ts";
import {
  createMcpServerFactory,
  type McpServerDependencies,
  readMcpServerConfiguration,
} from "../transport/mcp.ts";
import { runMcpStdio } from "../transport/mcp-stdio.ts";
import {
  consumeOAuthEnvironment,
  consumeWorkbenchAssetEnvironment,
  type SharedOAuthConfiguration,
} from "./environment.ts";
import { isSupportedNodeVersion } from "./node-version.ts";

const usage = [
  "使い方: crdd-server [--shared | --mcp-stdio] [--port <0-65535>] [--docs]",
  "        crdd-server --initialize --provider <提供元> --port <固定ポート>",
  "        crdd-server --link-admin <管理者UUID> --provider <提供元> --port <固定ポート>",
  `--provider: ${Object.keys(loginProviderRegistry).join(", ")}`,
  "        crdd-server --help",
  "        crdd-server doctor|recovery|maintenance|auth|capabilities|help ...",
  "HTTP API・Workbench UIは127.0.0.1のみ。ポート省略または0で自動割当て。",
  "--shared: 既存Hostの管理状態と共有OAuth設定を使用します。--docs・--mcp-stdioと併用できません。",
  "--mcp-stdio: 単体でMCPを標準入出力に追加。HTTP APIとUIは引き続き起動します。",
  "--docs: 単体にOpenAPIとSwagger UIを追加します。",
  "--initialize・--link-admin: Hostの対話端末で管理者を初期設定・再紐付けします。通常のServerは起動しません。",
  "doctor・recovery・maintenance・auth・capabilities: Coordinatorの診断・回復・保守・認証の管理操作です。通常のServerは起動しません。一覧は crdd-server help。",
  "",
].join("\n");

/** Coordinatorの管理操作として受け付ける先頭の語。Serverの起動オプションとは重ならない。 */
const managementCommands = new Set([
  "doctor",
  "recovery",
  "maintenance",
  "auth",
  "capabilities",
  "help",
]);

type ServerOptions = Readonly<{
  kind: "serve";
  shared: boolean;
  mcpStdio: boolean;
  documentation: boolean;
  port: number;
}>;
type AdminOptions = Readonly<{
  operation: { kind: "initialize" } | { kind: "link"; userId: string };
  provider: LoginProviderId;
  port: number;
}>;

/** 重複・未知・排他的な指定を、Repositoryや待受の観測前に拒否する。 @trace ARCH-000012 */
function readOptions(
  args: readonly string[],
): ServerOptions | AdminOptions | "help" | null {
  if (args.length === 1 && args[0] === "--help") return "help";
  const seen = new Set<string>();
  let port = 0;
  let provider: LoginProviderId | undefined;
  let userId: string | undefined;
  for (let index = 0; index < args.length; index++) {
    const option = args[index] ?? "";
    if (
      ![
        "--shared",
        "--mcp-stdio",
        "--port",
        "--docs",
        "--initialize",
        "--link-admin",
        "--provider",
      ].includes(option) ||
      seen.has(option)
    )
      return null;
    seen.add(option);
    if (option === "--port") {
      const text = args[++index];
      if (text === undefined || !/^[0-9]{1,5}$/u.test(text)) return null;
      port = Number(text);
      if (port > 65535) return null;
    } else if (option === "--provider") {
      const requested = args[++index];
      if (!isLoginProviderId(requested)) return null;
      provider = requested;
    } else if (option === "--link-admin") {
      userId = args[++index];
      if (!userId || !UUID_V4.test(userId)) return null;
    }
  }
  const shared = seen.has("--shared");
  const mcpStdio = seen.has("--mcp-stdio");
  const documentation = seen.has("--docs");
  const initialize = seen.has("--initialize");
  if (initialize || userId) {
    if (
      (initialize && userId) ||
      shared ||
      mcpStdio ||
      documentation ||
      provider === undefined ||
      port < 1
    )
      return null;
    return {
      operation: userId ? { kind: "link", userId } : { kind: "initialize" },
      provider,
      port,
    };
  }
  if (provider !== undefined) return null;
  if (shared && (mcpStdio || documentation)) return null;
  return {
    kind: "serve",
    shared,
    mcpStdio,
    documentation,
    port,
  };
}

/**
 * MCP Application全体の依存を構成する。
 *
 * @responsibility CoordinatorとRepository Project Contextの依存を分離して合成する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @input N/A: Rootは現在Repositoryだけ。
 * @returns 合成MCP Applicationの依存集合を返す。
 * @precondition CLI文法・Runtime版・Transport条件を検証済みである。
 * @postcondition Runtime操作とContext読取りが別の専門依存に保持される。
 * @effect 起動時はRootを検証し、Coordinatorは実行系Toolの呼出し時まで読み込まない。
 * @failure Root不明は起動前に、Coordinator不明は当該Toolの呼出しで停止する。
 * @invariant Project ContextをCoordinator状態へ変換しない。
 * @boundary MCP CLI Composition Rootと専門Adapter群の境界。
 * @security Repository単体利用ではCredentialを要求せず、現在Repositoryだけを読む。
 * @concurrency 各呼出しが独立したSnapshotを取得する。
 */
async function createLocalMcpDependencies(
  repositoryRoot: string,
  workAttemptRuns: WorkAttemptRuns,
): Promise<McpServerDependencies> {
  return {
    workAttempts: {
      runs: workAttemptRuns,
      repository: { kind: "local", directory: repositoryRoot },
    },
    aiHistory: { repository: { scope: "local", repositoryRoot } },
    projectContext: {
      readPortfolio: (target, signal) =>
        readLocalProjectPortfolio(
          repositoryRoot,
          signal ?? new AbortController().signal,
          target,
        ),
    },
    topicMeeting: (signal) =>
      createLocalRecordOperations(repositoryRoot, undefined, signal),
  };
}

/** 共有Hostの既存認証を両通信へ接続する。単体fallbackは行わない。 @trace ARCH-000012 @trace ARCH-000013 */
async function startShared(
  repositoryRoot: string,
  workbenchAssets: WorkbenchAssetLocation,
  port: number,
  oauth: SharedOAuthConfiguration | undefined,
  onListenerLost: () => void,
): Promise<WorkbenchHandle> {
  const configuration = await readWorkbenchServerConfiguration(repositoryRoot);
  const { publicOrigin: mcpPublicOrigin } =
    await readMcpServerConfiguration(repositoryRoot);
  const input = resolveHostRootInput(process.env);
  const root = input && readExistingHostRoot(input);
  if (!root) throw new Error("workbench_host_configuration_unavailable");
  if (!oauth) throw new Error("mcp_oauth_configuration_required");
  const loginProviders = configureLoginProviders(oauth.loginProviders);
  const initialization = readHostInitializationState(root, {
    acceptsAdministratorIssuer: (issuer) =>
      loginProviders.some((provider) => provider.acceptsIssuer(issuer)),
  });
  if (initialization.status === "fresh" || initialization.status === "unknown")
    throw new Error("workbench_host_initialization_unavailable");
  if (
    initialization.status !== "existing" ||
    initialization.administratorLinked !== true
  )
    throw loginFailure("host_administrator_unavailable");
  return startCrddServer(
    {
      workingDirectory: repositoryRoot,
      workbenchAssets,
      port,
      diagnosticOutput: process.stderr,
      sharedAccessRoot: root,
      ...configuration,
      ...oauth,
      ...(mcpPublicOrigin === undefined ? {} : { mcpPublicOrigin }),
    },
    { onListenerLost },
  );
}

/**
 * 同じProcessのHTTP待受と、選択されたMCP搬送の終了を所有する。
 * @trace ARCH-000012
 * @boundary stdio EOF・通信故障・Process Signalと既存Server close。
 * @security stdio時の標準出力はMCP専用。起動URLと固定診断は標準エラーへ出す。
 */
export async function runCrddServerCommand(): Promise<void> {
  // 起動側が渡した画面配布物の所在は、管理操作の子プロセスへも引き継がない。
  const workbenchAssets = consumeWorkbenchAssetEnvironment(process.env);
  const args = process.argv.slice(2);
  if (managementCommands.has(args[0] ?? "")) {
    // Coordinatorの管理操作。Serverは起動せず、引数・終了値は従来の管理CLIと同じ。
    // 通常起動やMCPの一覧取得では管理CLIのCoordinator／Executorを読み込まない。
    const { runCoordinatorCommand } = await import("./admin.ts");
    await runCoordinatorCommand(args);
    return;
  }
  const options = readOptions(args);
  if (options === "help") {
    process.stdout.write(usage);
    return;
  }
  if (options === null) {
    process.stderr.write(usage);
    process.exitCode = 64;
    return;
  }
  if (!isSupportedNodeVersion(process.versions.node)) {
    process.stderr.write(
      "CRDD Serverには検証済みのNode.js 24.12.0以降が必要です。\n",
    );
    process.exitCode = 2;
    return;
  }
  if ("operation" in options) {
    const stop = new AbortController();
    const cancel = () => stop.abort();
    process.on("SIGINT", cancel);
    process.on("SIGTERM", cancel);
    try {
      const { runHostAdministratorCommand } = await import("./admin.ts");
      process.exitCode = await runHostAdministratorCommand(
        options.operation,
        options.provider,
        options.port,
        process.env,
        process.stdin,
        process.stdout,
        stop.signal,
      );
    } catch (error) {
      const reason = readLoginFailure(error);
      process.stderr.write(
        `管理者設定を確認できませんでした。${reason ? ` 理由: ${reason}` : ""}\n`,
      );
      if (reason === "host_initialization_unavailable")
        process.stderr.write(
          "旧形式の管理状態は上書きしません。旧データがある場合は、Serverを停止して保存領域を退避し、新しい領域で初回設定を行ってください。\n",
        );
      process.exitCode = 2;
    } finally {
      process.removeListener("SIGINT", cancel);
      process.removeListener("SIGTERM", cancel);
    }
    return;
  }
  try {
    const oauth = consumeOAuthEnvironment(process.env, options.shared);
    // 所在は起動側の入力。Serverは配布物の場所を推測しない。
    if (!workbenchAssets)
      throw new Error("workbench_asset_location_unavailable");
    const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
      process.cwd(),
    );
    // 共有Serverは起動境界で自身の実行管理を作る。単体のHTTPとstdioだけで共有する。
    const workAttemptRuns = options.shared
      ? undefined
      : createWorkAttemptRuns({ diagnosticOutput: process.stderr });
    const mcp =
      options.mcpStdio && workAttemptRuns
        ? createMcpServerFactory(
            await createLocalMcpDependencies(repositoryRoot, workAttemptRuns),
          )
        : null;
    const local = {
      workingDirectory: repositoryRoot,
      workbenchAssets,
      port: options.port,
      ...(options.documentation && { apiDocumentation: true as const }),
    };
    const stop = new AbortController();
    let stdioRun: ReturnType<typeof runMcpStdio> | undefined;
    let stdioEnding = false;
    let stdioDeliveryAbandoned = false;
    let listenerIsCurrent = () => false;
    const stopStdio = () => {
      if (stop.signal.aborted) return;
      stop.abort();
      if (process.stdout.writableLength > 0) {
        // Nodeのstdoutはdestroy後もOSの記述子を所有する。送信未確認は終了時に明示する。
        stdioDeliveryAbandoned = true;
        process.stdout.destroy();
      }
    };
    const onListenerLost = () => {
      // 待受を失ったCLIは、新しい作用を出さず終了する。すでに発行した処置の回収済みを意味しない。
      process.exit(2);
    };
    const handle = options.shared
      ? await startShared(
          repositoryRoot,
          workbenchAssets,
          options.port,
          oauth,
          onListenerLost,
        )
      : await startWorkbench(local, workAttemptRuns, {
          bindListener: (isCurrent) => {
            listenerIsCurrent = isCurrent;
          },
          onListenerLost,
          stopStdio: async () => {
            // stdinのEOFと入出力の故障はstdio自身に渡し、管理停止に置き換えない。
            if (!stdioEnding) stopStdio();
            await stdioRun;
          },
        });
    let resolveShutdown!: () => void;
    let rejectShutdown!: (reason: unknown) => void;
    const shutdown = new Promise<void>((resolve, reject) => {
      resolveShutdown = resolve;
      rejectShutdown = reject;
    });
    let shutdownKeepAlive: ReturnType<typeof setInterval> | undefined;
    let closing = false;
    // 既存OwnerとListenerの終了を待つ間はProcessを維持する。
    const close = () => {
      if (closing) return;
      closing = true;
      shutdownKeepAlive = setInterval(() => {}, 60_000);
      void handle.close().then(resolveShutdown, rejectShutdown);
    };
    const closeOnSignal = () => {
      close();
      // EOF処理が先に始まっていても、後からの管理停止は送信待ちに届ける。
      if (mcp !== null) stopStdio();
    };
    // stdioのjoin中にHTTP側だけ先に失敗しても未処理拒否にしない。
    void shutdown.catch(() => {});
    process.on("SIGINT", closeOnSignal);
    process.on("SIGTERM", closeOnSignal);
    const diagnostic = options.mcpStdio ? process.stderr : process.stdout;
    try {
      diagnostic.write(`CRDD Server: ${handle.publicUrl}\n`);
      if (mcp !== null) {
        const inputEvents = ["end", "close", "error"] as const;
        const outputEvents = ["close", "error"] as const;
        const closeAfterStdioEnd = () => {
          stdioEnding = true;
          close();
        };
        for (const event of inputEvents)
          process.stdin.once(event, closeAfterStdioEnd);
        for (const event of outputEvents)
          process.stdout.once(event, closeAfterStdioEnd);
        try {
          stdioRun = runMcpStdio(
            {
              createServer(...args) {
                if (!listenerIsCurrent())
                  throw Error("workbench_listener_lost");
                return mcp.createServer(...args);
              },
            },
            process.stdin,
            process.stdout,
            stop.signal,
          );
          const result = await stdioRun;
          stdioEnding = true;
          if (result.status !== "completed" || !result.cleanupConfirmed)
            process.exitCode = 2;
        } finally {
          for (const event of inputEvents)
            process.stdin.removeListener(event, closeAfterStdioEnd);
          for (const event of outputEvents)
            process.stdout.removeListener(event, closeAfterStdioEnd);
          process.stdin.pause();
        }
      } else {
        await shutdown;
      }
    } finally {
      close();
      try {
        await shutdown;
      } finally {
        clearInterval(shutdownKeepAlive);
        process.removeListener("SIGINT", closeOnSignal);
        process.removeListener("SIGTERM", closeOnSignal);
        // アプリケーションの終了待ちの後に、未確認のstdoutでProcessを残さない。
        if (stdioDeliveryAbandoned) process.exit(2);
      }
    }
  } catch (error) {
    const reason =
      readLoginFailure(error) ??
      readGitHostConfigurationFailure(error) ??
      (error instanceof Error &&
      [
        "workbench_host_configuration_unavailable",
        "workbench_host_initialization_unavailable",
        "workbench_server_configuration_invalid",
        "workbench_public_origin_invalid",
        "mcp_http_configuration_invalid",
        "mcp_server_configuration_invalid",
        "mcp_oauth_configuration_invalid",
        "mcp_oauth_configuration_required",
        "crdd_server_public_origin_mismatch",
        "crdd_api_documentation_requires_local_mode",
        "workbench_shared_access_required",
        "shared_server_lock_occupied",
        "shared_server_lock_unavailable",
        "shared_server_lock_cleanup_unconfirmed",
        "shared_server_startup_cleanup_unconfirmed",
        "shared_repository_roots_invalid",
        "shared_session_limits_invalid",
        "workbench_asset_location_unavailable",
        "workbench_official_logo_unavailable",
        "workbench_client_asset_unavailable",
        "workbench_repository_root_invalid",
        "repository_working_directory_invalid",
      ].includes(error.message)
        ? error.message
        : "crdd_server_startup_unavailable");
    process.stderr.write(
      `CRDD Serverの起動または終了を確認できません。${options.shared ? "単体へ切り替えず停止しました。" : ""}理由: ${reason}${reason === "shared_repository_roots_invalid" ? " (CRDD_SHARED_REPOSITORY_ROOTS)" : ""}\n`,
    );
    if (reason === "workbench_host_initialization_unavailable")
      process.stderr.write(
        "現行の管理状態が必要です。未設定なら初回設定を行ってください。旧形式の場合は、Serverを停止して保存領域を退避してから初回設定を行ってください。\n",
      );
    process.exitCode = 2;
  }
}
