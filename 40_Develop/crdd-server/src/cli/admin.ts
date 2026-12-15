/**
 * Hostの管理CLI。初回管理者の設定・再紐付けと、Coordinatorの診断・認証・回復・保守を扱う。
 * @responsibility 対話用の受付で本人確認を完了し、確認済みの主体を初回設定や再紐付けへ渡す。Coordinatorの管理操作では引数受付・取消・表示・終了を所有し、リポジトリ環境を組み立てて正式APIを一回呼ぶ。
 * @trace ARCH-000004
 * @trace ARCH-000008
 * @trace ARCH-000013
 * @boundary 管理者設定は保存を行わず、ループバックを閉じてからHostへ確認候補だけを渡す。Coordinatorの管理操作はREST・MCPへ公開しない。importだけでは受付・実行しない。
 */
import { randomInt } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { Socket } from "node:net";
import { createInterface } from "node:readline/promises";
import { types } from "node:util";
import {
  initializeAdministratorFromHost,
  readExistingHostRoot,
  readAdministratorFromHost,
  readHostInitializationState,
  resolveHostRootInput,
  linkAccountFromHost,
} from "@qual-lab/crdd-access-management";
import {
  authenticateProvider,
  classifyDoctorOperationInitializationFailure,
  diagnoseEnvironment,
  finishDirectInitialization,
  getAuthenticationStatus,
  PROVIDER_AUTHENTICATION_INPUT_NOTICE,
  type RecoveryObservation,
  readRecovery,
  recoverExecution,
  repairDockerRuntime,
  restartDockerForRecovery,
  retainRepair,
  snapshotPlainArray,
} from "@qual-lab/crdd-coordinator";
import { parseDockerTaskRecoveryId } from "@qual-lab/crdd-execution-model";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import {
  initializeServerIsolation,
  prepareRepositoryEnvironment,
} from "../service/repository.ts";
import {
  type LoginProviderId,
  loginProviderRegistry,
} from "../session/login-providers.ts";
import {
  createLogin,
  isLoginProviderName,
  loginFailure,
  type LoginFlow,
  type PublicLoginProvider,
} from "../session/login.ts";
import { isSupportedNodeVersion } from "./node-version.ts";

export const hostAdministratorCallbackPath = "/api/session/host-admin/callback";
type Proof = Readonly<{
  issuer: string;
  subject: string;
  confirmation: string;
  verifiedAccountLabel?: string;
}>;

function setProofHeaders(response: ServerResponse): void {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'",
  );
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
}

/** 相関した確認コードをブラウザーだけに表示し、一時Listenerを閉じる。 @trace ARCH-000013 */
export async function receiveHostLoginProof(
  origin: URL,
  login: LoginFlow,
  ready: (url: string) => void,
  signal: AbortSignal,
  provider: PublicLoginProvider,
): Promise<Proof | null> {
  if (signal.aborted) return null;
  if (
    origin.protocol !== "http:" ||
    origin.hostname !== "127.0.0.1" ||
    !origin.port ||
    origin.href !== `${origin.origin}/` ||
    !isLoginProviderName(provider.id)
  )
    throw loginFailure("host_login_origin_invalid");
  const cookieName = `crdd-host-${provider.id}`;
  const displayName = provider.displayName
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const stop = new AbortController();
  const closing = AbortSignal.any([signal, stop.signal]);
  const sockets = new Set<Socket>();
  const requests = new Set<Promise<void>>();
  let found: Proof | null = null;
  let finish: (proof: Proof | null) => void = () => {};
  const pending = new Promise<Proof | null>((resolve) => {
    finish = resolve;
  });
  const cancelled = () => finish(null);
  signal.addEventListener("abort", cancelled, { once: true });
  const server = createServer((request, response) => {
    if (closing.aborted) {
      request.destroy();
      return;
    }
    const disconnected = new AbortController();
    const abortRequest = () => disconnected.abort();
    const closeResponse = () => {
      if (!response.writableFinished) abortRequest();
    };
    request.once("aborted", abortRequest);
    response.once("close", closeResponse);
    const active = AbortSignal.any([closing, disconnected.signal]);
    const task = handleRequest(request, response, active)
      .catch(() => {
        if (!active.aborted && !response.destroyed && !response.headersSent)
          reply(response, 500, "本人確認を処理できません。\n");
      })
      .finally(() => {
        request.off("aborted", abortRequest);
        response.off("close", closeResponse);
        requests.delete(task);
      });
    requests.add(task);
  });
  server.on("connection", (socket) => {
    if (closing.aborted) {
      socket.destroy();
      return;
    }
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  });
  function reply(
    response: ServerResponse,
    status: number,
    body: string,
    contentType = "text/plain; charset=utf-8",
  ) {
    setProofHeaders(response);
    response.statusCode = status;
    response.setHeader("Content-Type", contentType);
    response.setHeader("Content-Length", Buffer.byteLength(body));
    response.end(body);
  }
  async function handleRequest(
    request: IncomingMessage,
    response: ServerResponse,
    active: AbortSignal,
  ) {
    const accept = (status: number, body: string) =>
      reply(response, status, body);
    if (active.aborted) return;
    if (
      request.headersDistinct.host?.length !== 1 ||
      request.headers.host !== origin.host
    )
      return accept(403, "接続先が一致しません。\n");
    if (request.url === "/" && request.method === "GET")
      return reply(
        response,
        200,
        `<!doctype html><html lang="ja"><meta charset="utf-8"><title>CRDD 管理者の紐付け</title><h1>CRDD 管理者の紐付け</h1><form method="post"><button>${displayName}で本人確認する</button></form>`,
        "text/html; charset=utf-8",
      );
    if (request.url === "/" && request.method === "POST") {
      if (
        request.headersDistinct.origin?.length !== 1 ||
        request.headers.origin !== origin.origin ||
        found
      )
        return accept(403, "本人確認を開始できません。\n");
      const started = await login.start("/");
      if (active.aborted || response.destroyed) return;
      setProofHeaders(response);
      response.setHeader(
        "Set-Cookie",
        `${cookieName}=${started.browserBinding}; Path=${hostAdministratorCallbackPath}; Max-Age=300; HttpOnly; SameSite=Lax`,
      );
      response.statusCode = 303;
      response.setHeader("Location", started.location.href);
      response.end();
      return;
    }
    if (
      request.method !== "GET" ||
      request.url?.split("?", 1)[0] !== hostAdministratorCallbackPath
    )
      return accept(404, "該当する操作がありません。\n");
    const cookies = (request.headersDistinct.cookie ?? []).flatMap((value) =>
      value
        .split(";")
        .map((field) => field.trim())
        .filter((field) => field.startsWith(`${cookieName}=`)),
    );
    const binding =
      cookies.length === 1
        ? cookies[0]?.slice(cookieName.length + 1)
        : undefined;
    const url = new URL(request.url, origin);
    const result = await login.complete(url.searchParams, binding, active);
    if (active.aborted || response.destroyed) return;
    if (!result || found) return accept(403, "本人確認を確定できません。\n");
    found = {
      ...result.identity,
      confirmation: String(randomInt(100_000_000)).padStart(8, "0"),
      ...(result.verifiedAccountLabel && {
        verifiedAccountLabel: result.verifiedAccountLabel,
      }),
    };
    response.setHeader(
      "Set-Cookie",
      `${cookieName}=; Path=${hostAdministratorCallbackPath}; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
    accept(
      200,
      `Host端末に入力する確認コード: ${found.confirmation}\n端末から確定するまでは保存しません。\n`,
    );
    // 応答の送出を閉じ方に巻き込まない。途中切断では候補を渡さない。
    if (response.writableFinished) finish(found);
    else {
      response.once("finish", () => finish(found));
      response.once("close", () => {
        if (!response.writableFinished) finish(null);
      });
    }
  }
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(Number(origin.port), "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
    if (signal.aborted) return null;
    ready(origin.href);
    return await pending;
  } finally {
    signal.removeEventListener("abort", cancelled);
    stop.abort();
    const closed = server.listening
      ? new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        })
      : Promise.resolve();
    for (const socket of sockets) socket.destroy();
    try {
      await closed;
    } finally {
      await Promise.allSettled([...requests]);
    }
  }
}

/** Hostの明示対話を確認してから、本人確認と保存を順番に行う。 @trace ARCH-000013 */
export async function runHostAdministratorCommand(
  operation: { kind: "initialize" } | { kind: "link"; userId: string },
  provider: LoginProviderId,
  port: number,
  environment: NodeJS.ProcessEnv,
  terminalInput: NodeJS.ReadStream,
  output: NodeJS.WriteStream,
  hostSignal: AbortSignal,
): Promise<number> {
  if (
    !terminalInput.isTTY ||
    !output.isTTY ||
    output.destroyed ||
    !output.writable
  ) {
    output.write("管理者設定はHostの対話端末で実行してください。\n");
    return 2;
  }
  if (hostSignal.aborted) return 2;
  if (!Object.hasOwn(loginProviderRegistry, provider)) return 2;
  const registration = loginProviderRegistry[provider];
  const configured = (() => {
    try {
      return registration.configure(
        registration.readConfiguration(environment),
      );
    } finally {
      for (const name of Object.keys(environment))
        if (registration.environmentNames.includes(name.toUpperCase()))
          delete environment[name];
    }
  })();
  const input = resolveHostRootInput(environment);
  const root = input && readExistingHostRoot(input);
  const target =
    root && operation.kind === "link"
      ? readAdministratorFromHost(root, operation.userId)
      : null;
  if (operation.kind === "link" && (!root || !target))
    throw loginFailure("host_administrator_unavailable");
  if (
    !input ||
    (operation.kind === "initialize" &&
      root &&
      readHostInitializationState(root, { settlePending: false }).status !==
        "fresh")
  )
    throw loginFailure("host_initialization_unavailable");
  const controller = new AbortController();
  const stop = () => controller.abort();
  const signal = AbortSignal.any([
    hostSignal,
    controller.signal,
    AbortSignal.timeout(5 * 60_000),
  ]);
  output.write(
    target
      ? `対象: ${target.username} (${target.userId})\n${registration.displayName}で本人確認し、その発行者の紐付けだけを更新します。ほかの発行者の紐付けは変わりません。\n`
      : `${registration.displayName}で本人確認したアカウントを最初の管理者に設定します。\n`,
  );
  const origin = new URL(`http://127.0.0.1:${port}`);
  const login = await createLogin(configured, {
    callback: new URL(hostAdministratorCallbackPath, origin),
    chooseAccount: true,
    accountLabel: true,
  });
  const proof = await receiveHostLoginProof(
    origin,
    login,
    (url) => {
      output.write(`同じPCのブラウザーで ${url} を開いてください。\n`);
    },
    signal,
    configured,
  );
  if (!proof || signal.aborted) return 2;
  const plain = (value: string) => value.replace(/[^\p{L}\p{N}@._:/+-]/gu, "�");
  output.write(
    `確認したアカウント: ${registration.displayName} / ${
      proof.verifiedAccountLabel
        ? plain(proof.verifiedAccountLabel)
        : `${plain(proof.issuer)} / ${plain(proof.subject)}`
    }\n`,
  );

  const terminal = createInterface({
    input: terminalInput,
    output,
    terminal: true,
  });
  terminal.once("SIGINT", stop);
  terminal.once("close", stop);
  let username: string | undefined;
  try {
    const answer = await terminal.question(
      "確定する場合は、画面に出た8桁の確認コードを入力してください: ",
      { signal },
    );
    if (signal.aborted || answer !== proof.confirmation) return 2;
    if (operation.kind === "initialize")
      username = (
        await terminal.question("最初の管理者の表示名: ", { signal })
      ).trim();
  } catch {
    return 2;
  } finally {
    terminal.removeListener("SIGINT", stop);
    terminal.removeListener("close", stop);
    terminal.close();
  }
  if (signal.aborted) return 2;
  const identity = { issuer: proof.issuer, subject: proof.subject };
  const result =
    operation.kind === "initialize" && username !== undefined
      ? initializeAdministratorFromHost(input, username, identity, signal)
      : root && target
        ? linkAccountFromHost(root, target.userId, identity, target.revision)
        : null;
  if (result?.status !== "completed") {
    output.write(
      "管理者設定の完了を確認できません。やり直す前に保存済み状態を確認してください。\n",
    );
    return 2;
  }
  output.write(
    operation.kind === "initialize"
      ? `最初の管理者を設定しました。共有サーバーで${registration.displayName}ログインを有効にしてください。\n`
      : `${registration.displayName}アカウントの紐付けを確定しました。\n`,
  );
  return 0;
}

/**
 * 管理CLIで使用するCli Signalの値契約を定義する。
 *
 * @responsibility Cli SignalのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape CliSignalが表すProperty、識別子およびRelationを型として固定する。
 * @invariant CliSignalで宣言した値と責務の対応を維持する。
 * @boundary N/A: CliSignalの宣言は外部境界を開かない。
 * @security N/A: CliSignalはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility CliSignalの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type CliSignal = (typeof cliSignals)[number];

/**
 * 管理CLIで使用するCli Signal Listenerの値契約を定義する。
 *
 * @responsibility Cli Signal ListenerのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape CliSignalListenerが表すProperty、識別子およびRelationを型として固定する。
 * @invariant CliSignalListenerで宣言した値と責務の対応を維持する。
 * @boundary N/A: CliSignalListenerの宣言は外部境界を開かない。
 * @security N/A: CliSignalListenerはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility CliSignalListenerの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type CliSignalListener = () => void;

/**
 * 管理CLIで使用するCli Signal Sourceの値契約を定義する。
 *
 * @responsibility Cli Signal SourceのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape CliSignalSourceが表すProperty、識別子およびRelationを型として固定する。
 * @invariant CliSignalSourceで宣言した値と責務の対応を維持する。
 * @boundary N/A: CliSignalSourceの宣言は外部境界を開かない。
 * @security N/A: CliSignalSourceはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility CliSignalSourceの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type CliSignalSource = Readonly<{
  on: (signal: CliSignal, listener: CliSignalListener) => void;
  removeListener: (signal: CliSignal, listener: CliSignalListener) => void;
}>;

/**
 * CLI起動時に観測した実行環境の値を定義する。
 * @responsibility Node版と端末・出力可否をAuthorityと分離する。
 * @trace ARCH-000004
 * @shape Node版、stdin/stdoutのTTY、stdout書込み可否。
 * @invariant 観測値は実行権限を発行しない。
 * @boundary CLI受付内。
 * @security 秘密値・Pathを含まない。
 * @compatibility 正式APIのRequestとは独立したCLI内契約。
 */
type LaunchObservation = Readonly<{
  nodeVersion: string;
  stdinIsTty: boolean;
  stdoutIsTty: boolean;
  stdoutWritable: boolean;
}>;

const MAXIMUM_ARGUMENTS = 16;

const MAXIMUM_ARGUMENT_LENGTH = 4_096;

/**
 * UsageErrorが担う状態と操作を提供する。
 *
 * @responsibility UsageErrorに属する状態と操作の所有境界をまとめる。
 * @trace ARCH-000004
 * @construction UsageErrorの生成に必要な依存と初期状態をConstructor契約で固定する。
 * @lifecycle UsageErrorが所有する状態と資源を生成から終了まで同じInstanceで管理する。
 * @effect N/A: UsageErrorの宣言自体は実行時Effectを発行しない。
 * @failure N/A: UsageErrorの宣言自体は実行時失敗を所有しない。
 * @invariant UsageErrorで宣言した値と責務の対応を維持する。
 * @boundary N/A: UsageErrorの宣言は外部境界を開かない。
 * @security N/A: UsageErrorはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: UsageErrorは共有非同期状態を持たない同期処理である。
 */
export class UsageError extends Error {
  readonly usage = true;
}

const intrinsicPromiseThen = Promise.prototype.then;

const cliSignals = ["SIGINT", "SIGTERM"] as const;

/**
 * responseを決定する。
 *
 * @responsibility responseの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input status: S、reason: string | null、value: T | null、isJsonRequested
 * @returns responseの計算結果を返す。
 * @precondition 「status: S、reason: string | null、value: T | null、isJsonRequested」がresponseの入力契約を満たす。
 * @postcondition responseの責務を完了した結果だけを返す。
 * @effect N/A: responseは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: responseは独自の失敗分岐を所有しない。
 * @invariant responseは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: responseはProcess内の同一Subsystemで完結する。
 * @security N/A: responseはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: responseは共有非同期状態を持たない同期処理である。
 */
function response<const S extends string, T>(
  status: S,
  reason: string | null,
  value: T | null = null,
  isJsonRequested = false,
) {
  return Object.freeze({
    status,
    reason,
    value,
    jsonRequested: isJsonRequested,
  });
}

/**
 * Tokenが有効か判定する。
 *
 * @responsibility Tokenの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がvalidTokenの入力契約を満たす。
 * @postcondition validTokenの責務を完了した結果だけを返す。
 * @effect N/A: validTokenは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validTokenは独自の失敗分岐を所有しない。
 * @invariant validTokenは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validTokenはProcess内の同一Subsystemで完結する。
 * @security N/A: validTokenはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: validTokenは共有非同期状態を持たない同期処理である。
 */
function validToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAXIMUM_ARGUMENT_LENGTH &&
    !/[\u0000-\u001f\u007f]/u.test(value)
  );
}

/**
 * Doctor Argumentsを構造化値へ解析する。
 *
 * @responsibility Doctor Argumentsの入力文法、解析結果、不正文法の拒否境界を所有する。
 * @trace ARCH-000004
 * @input rawArguments: unknown、_environmentRoot: unknown
 * @returns parseDoctorArgumentsの計算結果を返す。
 * @precondition 「rawArguments: unknown、_environmentRoot: unknown」がparseDoctorArgumentsの入力契約を満たす。
 * @postcondition parseDoctorArgumentsの責務を完了した結果だけを返す。
 * @effect N/A: parseDoctorArgumentsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: parseDoctorArgumentsは独自の失敗分岐を所有しない。
 * @invariant parseDoctorArgumentsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: parseDoctorArgumentsはProcess内の同一Subsystemで完結する。
 * @security N/A: parseDoctorArgumentsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: parseDoctorArgumentsは共有非同期状態を持たない同期処理である。
 */
export function parseDoctorArguments(
  rawArguments: unknown,
  _environmentRoot: unknown,
) {
  const snapshot = snapshotPlainArray<string>(rawArguments, MAXIMUM_ARGUMENTS);
  if (
    snapshot.status !== "ok" ||
    snapshot.value.some((value) => !validToken(value))
  )
    return response("blocked", "doctor_arguments_invalid");
  const args = snapshot.value,
    json = args.includes("--json");
  const [target, action, ...tail] = args;
  if (target === "doctor") {
    if (
      args.slice(1).some((flag) => !["--isolation", "--json"].includes(flag)) ||
      new Set(args).size !== args.length
    )
      return response("blocked", "doctor_arguments_invalid", null, json);
    return response(
      "ok",
      null,
      Object.freeze({
        json,
        action: args.includes("--isolation") ? "isolation" : "check",
        recoveryId: null,
      }),
      json,
    );
  }
  let operation:
    | "resume"
    | "inspect"
    | "finish-direct-initialization"
    | "restart-docker"
    | "repair-docker"
    | "retain-repair";
  let recoveryId: string | null = null;
  let flags: readonly string[];
  if (target === "recovery" && action === "finish-direct-initialization") {
    if (tail.length > 1 || (tail.length === 1 && tail[0] !== "--json"))
      return response("blocked", "doctor_arguments_invalid", null, json);
    operation = action;
  } else if (
    target === "recovery" &&
    (action === "resume" || action === "inspect")
  ) {
    recoveryId = tail[0] ?? null;
    flags = tail.slice(1);
    if (
      !recoveryId ||
      recoveryId.startsWith("--") ||
      flags.some(
        (flag) =>
          !(
            action === "inspect" ? ["--json"] : ["--json", "--restart-docker"]
          ).includes(flag),
      ) ||
      new Set(flags).size !== flags.length
    )
      return response("blocked", "doctor_arguments_invalid", null, json);
    operation =
      action === "inspect"
        ? "inspect"
        : flags.includes("--restart-docker")
          ? "restart-docker"
          : "resume";
    if (
      operation === "restart-docker" &&
      !parseDockerTaskRecoveryId(recoveryId)
    )
      return response("blocked", "doctor_arguments_invalid", null, json);
  } else if (target === "maintenance" && action === "repair") {
    const retain = tail[0] === "--retain";
    recoveryId = retain ? (tail[1] ?? null) : null;
    flags = retain ? tail.slice(2) : tail;
    if (
      flags.length > 1 ||
      (flags.length === 1 && flags[0] !== "--json") ||
      (retain &&
        !/^docker-repair\.[a-f0-9]{64}\.[a-f0-9]{64}$/u.test(recoveryId ?? ""))
    )
      return response("blocked", "doctor_arguments_invalid", null, json);
    operation = retain ? "retain-repair" : "repair-docker";
  } else {
    return response("blocked", "doctor_arguments_invalid", null, json);
  }
  return response(
    "ok",
    null,
    Object.freeze({ json, action: operation, recoveryId }),
    json,
  );
}

/**
 * Cli Cancellation Latchを構築する。
 *
 * @responsibility Cli Cancellation Latchの構築入力、生成結果、不正入力の拒否境界を所有する。
 * @trace ARCH-000004
 * @input requestCancellation: () => Promise<unknown>
 * @returns createCliCancellationLatchの計算結果を返す。
 * @precondition 「requestCancellation: () => Promise<unknown>」がcreateCliCancellationLatchの入力契約を満たす。
 * @postcondition createCliCancellationLatchの責務を完了した結果だけを返す。
 * @effect N/A: createCliCancellationLatchは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure createCliCancellationLatchは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant createCliCancellationLatchは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: createCliCancellationLatchはProcess内の同一Subsystemで完結する。
 * @security N/A: createCliCancellationLatchはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency createCliCancellationLatchは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
export function createCliCancellationLatch(
  requestCancellation: () => Promise<unknown>,
) {
  let cancellationPromise: Promise<unknown> | null = null;
  let observerCount = 0;
  const request = () => {
    if (cancellationPromise) return cancellationPromise;
    try {
      const observed = requestCancellation();
      if (
        !observed ||
        typeof observed !== "object" ||
        types.isProxy(observed) ||
        !types.isPromise(observed) ||
        Object.getPrototypeOf(observed) !== Promise.prototype ||
        Object.getOwnPropertyDescriptor(observed, "then") !== undefined
      )
        throw new Error("cli_cancellation_promise_invalid");
      cancellationPromise = observed;
    } catch (error) {
      cancellationPromise = Promise.reject(error);
    }
    observerCount += 1;
    try {
      void intrinsicPromiseThen.call(
        cancellationPromise,
        () => undefined,
        () => undefined,
      );
    } catch {
      cancellationPromise = Promise.reject(
        new Error("cli_cancellation_observer_failed"),
      );
      void intrinsicPromiseThen.call(
        cancellationPromise,
        () => undefined,
        () => undefined,
      );
    }
    return cancellationPromise;
  };
  return Object.freeze({
    request,
    observedPromise: () => cancellationPromise,
    observerCount: () => observerCount,
  });
}

/**
 * Cli Cancellation Signals To SourceをIdentityへ結合する。
 *
 * @responsibility Cli Cancellation Signals To Sourceの結合条件、相関Identity、不一致の拒否境界を所有する。
 * @trace ARCH-000004
 * @input source: CliSignalSource、requestCancellation: () => Promise<unknown>
 * @returns bindCliCancellationSignalsToSourceの計算結果を返す。
 * @precondition 「source: CliSignalSource、requestCancellation: () => Promise<unknown>」がbindCliCancellationSignalsToSourceの入力契約を満たす。
 * @postcondition bindCliCancellationSignalsToSourceの責務を完了した結果だけを返す。
 * @effect 指定Sourceへ同一Listenerを登録し、Signal時に取消を要求する。登録失敗時は登録済みListenerを解除する。
 * @failure 登録・解除の失敗は非成功で返し、取消の同期throw・rejectは既存Latchで観測する。
 * @invariant 重複Signalを一回の取消と同じPromiseへ収束し、解除不明を成功へ畳まない。
 * @boundary CLI Signalの登録先と単発実行の取消境界。
 * @security N/A: bindCliCancellationSignalsToSourceはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency Signal登録中の通知・重複通知・取消待機とfinally解除を同じLatchに結合する。
 */
export function bindCliCancellationSignalsToSource(
  source: CliSignalSource,
  requestCancellation: () => Promise<unknown>,
) {
  const cancellation = createCliCancellationLatch(requestCancellation);
  const cancel = () => void cancellation.request();
  const registered = new Set<CliSignal>();
  let isReleaseAttempted = false;

  const removeRegisteredListeners = () => {
    const failures: CliSignal[] = [];
    for (const signal of cliSignals) {
      if (!registered.has(signal)) continue;
      try {
        source.removeListener(signal, cancel);
        registered.delete(signal);
      } catch {
        failures.push(signal);
      }
    }
    return Object.freeze({
      status:
        failures.length === 0 ? ("released" as const) : ("failed" as const),
      failedSignals: Object.freeze(failures),
    });
  };

  try {
    for (const signal of cliSignals) {
      source.on(signal, cancel);
      registered.add(signal);
    }
  } catch {
    const rollback = removeRegisteredListeners();
    void cancellation.request();
    return Object.freeze({
      status: "binding_failed" as const,
      cancellation,
      listener: cancel,
      rollback,
      unbind: () => {
        if (isReleaseAttempted)
          return Object.freeze({
            status:
              registered.size === 0
                ? ("released" as const)
                : ("failed" as const),
            failedSignals: Object.freeze([...registered]),
          });
        isReleaseAttempted = true;
        return removeRegisteredListeners();
      },
    });
  }

  return Object.freeze({
    status: "bound" as const,
    cancellation,
    listener: cancel,
    rollback: Object.freeze({
      status: "released" as const,
      failedSignals: Object.freeze([] as CliSignal[]),
    }),
    unbind: () => {
      if (isReleaseAttempted)
        return Object.freeze({
          status:
            registered.size === 0 ? ("released" as const) : ("failed" as const),
          failedSignals: Object.freeze([...registered]),
        });
      isReleaseAttempted = true;
      return removeRegisteredListeners();
    },
  });
}

/**
 * Cli Cancellation SignalsをIdentityへ結合する。
 *
 * @responsibility Cli Cancellation Signalsの結合条件、相関Identity、不一致の拒否境界を所有する。
 * @trace ARCH-000004
 * @input requestCancellation: () => Promise<unknown>
 * @returns bindCliCancellationSignalsの計算結果を返す。
 * @precondition 「requestCancellation: () => Promise<unknown>」がbindCliCancellationSignalsの入力契約を満たす。
 * @postcondition bindCliCancellationSignalsの責務を完了した結果だけを返す。
 * @effect bindCliCancellationSignalsは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure N/A: bindCliCancellationSignalsは独自の失敗分岐を所有しない。
 * @invariant bindCliCancellationSignalsは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: bindCliCancellationSignalsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: bindCliCancellationSignalsは共有非同期状態を持たない同期処理である。
 */
export function bindCliCancellationSignals(
  requestCancellation: () => Promise<unknown>,
) {
  return bindCliCancellationSignalsToSource(
    Object.freeze({
      on: (signal, listener) => process.on(signal, listener),
      removeListener: (signal, listener) =>
        process.removeListener(signal, listener),
    }),
    requestCancellation,
  );
}

/**
 * 照会Ownerが生成した保存観測を表示する。
 * @responsibility 記録の有無と実資源の状態を混同させない。
 * @trace ARCH-000004
 * @input 正式readRecoveryの結果とJSON表示指定。
 * @returns 表示文字列と、照会不能時2の終了値。
 * @precondition 外部JSONではなく同じProcessの正式Owner結果である。
 * @postcondition 記録なしを資源不存在・回復完了へ変換しない。
 * @effect 外部Effectなし。
 * @security Ownerが投影した非秘密fieldだけを表示する。
 */
export function renderRecoveryObservation(
  observation: RecoveryObservation,
  json: boolean,
) {
  const label =
    observation.observationState === "recorded"
      ? "現在の保存記録を取得しました。"
      : observation.observationState === "not_recorded"
        ? "現在の保存正本に一致する記録はありません。資源の不存在や回復完了を意味しません。"
        : "現在の保存記録を確認できません。自動再試行せず停止理由を確認してください。";
  const dispatch = observation.dispatch;
  const dispatchLabel =
    dispatch?.status === "matching"
      ? `元の世代が存在します（${dispatch.name}、世代 ${dispatch.generation}）。残存理由や削除可否は判定していません。`
      : dispatch?.status === "missing"
        ? "対象のロックファイルは見つかりません。"
        : dispatch?.status === "different"
          ? "別世代です。元の対象として扱わないでください。"
          : "対象の世代を確認できません。";
  return Object.freeze({
    stdout: json
      ? `${JSON.stringify(observation)}\n`
      : `${label}\n回復ID: ${observation.recoveryId}\n理由: ${observation.reason}\nDocker資源の現在状態は観測していません。保存時点の値: ${JSON.stringify(observation.record)}\n${dispatch ? `実行枠（照会時点）: ${dispatchLabel}\n` : ""}`,
    exitCode: observation.status === "completed" ? 0 : 2,
  });
}

/**
 * Doctor Command 失敗を人間向け表示へ整形する。
 *
 * @responsibility Doctor Command 失敗の入力値、表示規則、機密を含めない出力境界を所有する。
 * @trace ARCH-000004
 * @input error: unknown
 * @returns renderDoctorCommandFailureの計算結果を返す。
 * @precondition 「error: unknown」がrenderDoctorCommandFailureの入力契約を満たす。
 * @postcondition renderDoctorCommandFailureの責務を完了した結果だけを返す。
 * @effect N/A: renderDoctorCommandFailureは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: renderDoctorCommandFailureは独自の失敗分岐を所有しない。
 * @invariant renderDoctorCommandFailureは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: renderDoctorCommandFailureはProcess内の同一Subsystemで完結する。
 * @security N/A: renderDoctorCommandFailureはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: renderDoctorCommandFailureは共有非同期状態を持たない同期処理である。
 */
export function renderDoctorCommandFailure(error: unknown) {
  const doctorCreation = classifyDoctorOperationInitializationFailure(error);
  const message = error instanceof Error ? error.message : null;
  const reason =
    typeof message === "string" && /^[a-z0-9_]+$/u.test(message)
      ? message
      : "diagnostic_failed";
  return Object.freeze({
    exitCode: 2,
    json: `${JSON.stringify(
      doctorCreation
        ? { status: "blocked", ...doctorCreation }
        : { status: "blocked", reason },
    )}\n`,
    human: doctorCreation
      ? `Coordinator診断は停止しました: ${doctorCreation.reason}; 手動回復が必要です; ホスト回復ID: ${doctorCreation.hostRecoveryId ?? "取得できません"}\n`
      : `Coordinator診断に失敗しました: ${reason}\n`,
  });
}

/**
 * 記録をPlain Dataとして検証する。
 *
 * @responsibility 記録の許可Property、入れ子値、拒否境界を所有する。
 * @trace ARCH-000003
 * @input value: unknown
 * @returns Readonly<Record<string, unknown>> | nullを返す。
 * @precondition 「value: unknown」がplainRecordの入力契約を満たす。
 * @postcondition plainRecordの責務を完了した結果だけを返す。
 * @effect N/A: plainRecordは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: plainRecordは独自の失敗分岐を所有しない。
 * @invariant plainRecordは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: plainRecordはProcess内の同一Subsystemで完結する。
 * @security N/A: plainRecordはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: plainRecordは共有非同期状態を持たない同期処理である。
 */
function plainRecord(value: unknown): Readonly<Record<string, unknown>> | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    types.isProxy(value)
  )
    return null;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null
    ? (value as Readonly<Record<string, unknown>>)
    : null;
}

/**
 * ArrayをPlain Dataとして検証する。
 *
 * @responsibility Arrayの許可Property、入れ子値、拒否境界を所有する。
 * @trace ARCH-000003
 * @input value: unknown
 * @returns readonly unknown[]を返す。
 * @precondition 「value: unknown」がplainArrayの入力契約を満たす。
 * @postcondition plainArrayの責務を完了した結果だけを返す。
 * @effect N/A: plainArrayは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: plainArrayは独自の失敗分岐を所有しない。
 * @invariant plainArrayは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: plainArrayはProcess内の同一Subsystemで完結する。
 * @security N/A: plainArrayはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: plainArrayは共有非同期状態を持たない同期処理である。
 */
function isTechnicalExecutionRecoveryId(value: string) {
  return (
    parseDockerTaskRecoveryId(value) !== null ||
    /^host-operation\.OP-[0-9]{6,39}$/u.test(value)
  );
}

function plainArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) && !types.isProxy(value) ? value : [];
}

/** CLIが受け付けたDocker回復・診断の操作の種別。整形と終了コードの選択に使う。 */
type DockerRecoveryDoctorOperation =
  | "repair"
  | "restart-docker"
  | "resume"
  | "diagnosis";

/** 再起動結果を許可した値だけに絞り、成功は今回指定した回復参照に結ぶ。 */
function projectDockerRestartReport(
  report: Readonly<Record<string, unknown>>,
  requestedRecoveryId: string | null,
) {
  const safe: Record<string, string | boolean | number | null> = {};
  for (const key of [
    "status",
    "reason",
    "recoveryId",
    "requestId",
    "request",
    "delivery",
    "primaryFailure",
    "stopFailure",
    "startFailure",
    "cleanupFailure",
    "cleanupConfirmed",
    "restartCompleted",
    "taskRecoveryCompleted",
    "recoveryRequired",
    "effectOutcomeUnknown",
    "startupElapsedMs",
    "cliCleanupConfirmed",
    "cliCleanupReason",
  ] as const) {
    const field = Object.getOwnPropertyDescriptor(report, key);
    if (!field) continue;
    if (!("value" in field)) throw new Error("diagnostic_failed");
    const value: unknown = field.value;
    let accepted = false;
    switch (key) {
      case "recoveryId":
        accepted =
          value === null ||
          (typeof value === "string" &&
            value === requestedRecoveryId &&
            parseDockerTaskRecoveryId(value) !== null);
        break;
      case "requestId":
        accepted = typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
        break;
      case "request":
        accepted =
          value === "not_issued" ||
          value === "unknown" ||
          value === "issued" ||
          value === "confirmed";
        break;
      case "delivery":
        accepted =
          value === "not_requested" ||
          value === "confirmed" ||
          value === "unknown";
        break;
      case "startupElapsedMs":
        accepted =
          value === null ||
          (typeof value === "number" && Number.isFinite(value) && value >= 0);
        break;
      case "cleanupConfirmed":
      case "restartCompleted":
      case "taskRecoveryCompleted":
      case "recoveryRequired":
      case "effectOutcomeUnknown":
      case "cliCleanupConfirmed":
        accepted = typeof value === "boolean";
        break;
      case "status":
        accepted = value === "completed" || value === "blocked";
        break;
      case "reason":
        accepted =
          typeof value === "string" && /^[a-z0-9_]{1,160}$/u.test(value);
        break;
      default:
        accepted =
          value === null ||
          (typeof value === "string" && /^[a-z0-9_]{1,160}$/u.test(value));
    }
    if (!accepted) throw new Error("diagnostic_failed");
    safe[key] = value as (typeof safe)[string];
  }
  if (
    !safe.status ||
    !safe.reason ||
    (typeof safe.recoveryId !== "string" &&
      (safe.status === "completed" ||
        (safe.request !== undefined && safe.request !== "not_issued")))
  )
    throw new Error("diagnostic_failed");
  return safe;
}

/**
 * Docker 回復 Doctor Reportを人間向け表示へ整形する。
 *
 * @responsibility Docker 回復 Doctor Reportの入力値、表示規則、機密を含めない出力境界を所有する。
 * 整形はCLIが受け付けた操作の種別で選ぶ。結果の `contract` 欄では選ばない。
 * @trace ARCH-000003
 * @input report: unknown、shouldOutputJson: boolean、operation: 受け付けた操作の種別（修復・Dockerの再起動・その他）
 * @returns renderDockerRecoveryDoctorReportの計算結果を返す。
 * @precondition 「report: unknown、shouldOutputJson: boolean、operation」がrenderDockerRecoveryDoctorReportの入力契約を満たす。
 * @postcondition renderDockerRecoveryDoctorReportの責務を完了した結果だけを返す。
 * @effect N/A: renderDockerRecoveryDoctorReportは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure renderDockerRecoveryDoctorReportは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant renderDockerRecoveryDoctorReportは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: renderDockerRecoveryDoctorReportはProcess内の同一Subsystemで完結する。
 * @security N/A: renderDockerRecoveryDoctorReportはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: renderDockerRecoveryDoctorReportは共有非同期状態を持たない同期処理である。
 */
export function renderDockerRecoveryDoctorReport(
  report: unknown,
  shouldOutputJson: boolean,
  operation: DockerRecoveryDoctorOperation = "diagnosis",
  requestedRecoveryId: string | null = null,
) {
  const reportValue = plainRecord(report);
  const statusDescriptor =
    reportValue && Object.getOwnPropertyDescriptor(reportValue, "status");
  const contractDescriptor =
    reportValue && Object.getOwnPropertyDescriptor(reportValue, "contract");
  if (
    !reportValue ||
    !statusDescriptor ||
    !("value" in statusDescriptor) ||
    typeof statusDescriptor.value !== "string" ||
    typeof reportValue.status !== "string" ||
    (contractDescriptor && !("value" in contractDescriptor))
  )
    throw new Error("diagnostic_failed");
  if (operation === "repair") {
    const workReference = Object.getOwnPropertyDescriptor(
      reportValue,
      "workRecoveryId",
    );
    if (
      workReference &&
      (!("value" in workReference) ||
        typeof workReference.value !== "string" ||
        !/^work-write\.[a-f0-9]{64}$/u.test(workReference.value))
    )
      throw new Error("diagnostic_failed");
    const fields = [
      "status",
      "reason",
      "recoveryId",
      "finalCheckpointConfirmed",
      "outcomeConfirmed",
      "retentionConfirmed",
      "completionConfirmed",
      "operationCleanupConfirmed",
      "cliCleanupConfirmed",
      "cliCleanupReason",
      "retentionReviewAfter",
    ] as const;
    if (
      fields.some((key) => {
        const descriptor = Object.getOwnPropertyDescriptor(reportValue, key);
        return !descriptor || !("value" in descriptor);
      })
    )
      throw new Error("diagnostic_failed");
    const safe = Object.fromEntries(
      fields.map((key) => [
        key,
        Object.getOwnPropertyDescriptor(reportValue, key)?.value,
      ]),
    );
    const reasons = [
      "docker_repair_recovered",
      "docker_repair_failed_closed",
      "docker_repair_boundary_unavailable",
      "docker_repair_state_unavailable",
      "docker_repair_observation_unknown",
      "docker_repair_effect_unknown",
      "docker_repair_cancelled",
      "docker_repair_cleanup_unknown",
      "docker_repair_cancellation_binding_failed",
    ];
    if (
      !["observed", "blocked"].includes(safe.status) ||
      !reasons.includes(safe.reason) ||
      (workReference &&
        (safe.status !== "blocked" || safe.recoveryId !== null)) ||
      (safe.recoveryId !== null &&
        (typeof safe.recoveryId !== "string" ||
          (requestedRecoveryId !== null &&
            safe.recoveryId !== requestedRecoveryId) ||
          !/^docker-repair\.[a-f0-9]{64}\.[a-f0-9]{64}$/u.test(
            safe.recoveryId,
          ))) ||
      fields.slice(3, 9).some((key) => typeof safe[key] !== "boolean") ||
      (safe.retentionReviewAfter !== null &&
        (typeof safe.retentionReviewAfter !== "string" ||
          !Number.isFinite(Date.parse(safe.retentionReviewAfter)) ||
          new Date(Date.parse(safe.retentionReviewAfter)).toISOString() !==
            safe.retentionReviewAfter)) ||
      safe.retentionConfirmed !== (safe.retentionReviewAfter !== null) ||
      (safe.cliCleanupConfirmed
        ? safe.cliCleanupReason !== null
        : safe.cliCleanupReason !== "docker_repair_cli_cleanup_unconfirmed") ||
      (safe.completionConfirmed &&
        (safe.status !== "observed" ||
          safe.reason !== "docker_repair_recovered" ||
          !safe.outcomeConfirmed ||
          !safe.finalCheckpointConfirmed ||
          !safe.operationCleanupConfirmed ||
          safe.recoveryId === null)) ||
      (safe.retentionConfirmed &&
        !safe.completionConfirmed &&
        safe.status === "observed" &&
        (!safe.outcomeConfirmed ||
          !safe.finalCheckpointConfirmed ||
          !safe.operationCleanupConfirmed))
    )
      throw new Error("diagnostic_failed");
    const recovered =
      safe.status === "observed" &&
      safe.reason === "docker_repair_recovered" &&
      safe.recoveryId !== null;
    const completeState = recovered && safe.completionConfirmed;
    const retained =
      recovered &&
      !safe.completionConfirmed &&
      safe.retentionConfirmed &&
      safe.outcomeConfirmed &&
      safe.finalCheckpointConfirmed &&
      safe.operationCleanupConfirmed;
    const awaitingDisposition =
      recovered &&
      !safe.completionConfirmed &&
      !safe.retentionConfirmed &&
      safe.outcomeConfirmed &&
      safe.finalCheckpointConfirmed &&
      safe.operationCleanupConfirmed;
    const stopped =
      safe.reason !== "docker_repair_recovered" && !safe.completionConfirmed;
    if (!(completeState || retained || awaitingDisposition || stopped))
      throw new Error("diagnostic_failed");
    const completed = completeState && safe.cliCleanupConfirmed;
    return Object.freeze({
      stdout: shouldOutputJson
        ? `${JSON.stringify({ ...safe, ...(workReference && { workRecoveryId: workReference.value }) }, null, 2)}\n`
        : [
            `Coordinator Docker実行環境の修復: ${completed ? (safe.retentionConfirmed ? "保持引渡し完了" : "完了") : awaitingDisposition ? "技術修復済み・保持判断待ち" : retained ? "保持済み・終了整理待ち" : "停止・確認待ち"}`,
            `- 理由: ${safe.reason}`,
            ...(safe.recoveryId === null
              ? []
              : [`- 回復ID: ${safe.recoveryId}`]),
            ...(workReference
              ? [`- 保存領域の回復ID: ${workReference.value}`]
              : []),
            `- 修復記録の完了: ${safe.completionConfirmed ? "確認済み" : "未確認"}`,
            ...(safe.retentionReviewAfter === null
              ? []
              : [
                  `- 保持の見直し期限: ${safe.retentionReviewAfter}`,
                  "- 期限までに保持物の削除または保持延長を判断してください。期限だけで自動削除は行いません。",
                ]),
            `- CLI後片付け: ${safe.cliCleanupConfirmed ? "確認済み" : "未確認"}`,
            ...(safe.cliCleanupReason === null
              ? []
              : [`- CLI後片付けの停止理由: ${safe.cliCleanupReason}`]),
            "",
          ].join("\n"),
      exitCode: completed ? 0 : 2,
    });
  }
  const reason = Object.getOwnPropertyDescriptor(reportValue, "reason")?.value;
  const requestedTechnicalRecovery =
    operation === "resume" &&
    requestedRecoveryId !== null &&
    isTechnicalExecutionRecoveryId(requestedRecoveryId);
  const taskRecovery =
    requestedTechnicalRecovery &&
    requestedRecoveryId.startsWith("docker-task.") &&
    reason === "work_docker_task_recovered";
  if (requestedTechnicalRecovery) {
    const safe: Record<string, string | boolean | null> = {};
    for (const key of [
      "status",
      "reason",
      "recoveryId",
      "workRecoveryId",
      "taskRecoveryReason",
      "hostCleanupCompleted",
      "technicalRecoveryCompleted",
      "taskRecoveryCompleted",
      "cliCleanupConfirmed",
      "cliCleanupReason",
    ] as const) {
      const field = Object.getOwnPropertyDescriptor(reportValue, key);
      if (!field) continue;
      if (!("value" in field)) throw new Error("diagnostic_failed");
      const value: unknown = field.value;
      if (key.endsWith("Confirmed") || key.endsWith("Completed")) {
        if (typeof value !== "boolean") throw new Error("diagnostic_failed");
      } else if (value === null) {
        if (key !== "recoveryId" && key !== "cliCleanupReason")
          throw new Error("diagnostic_failed");
      } else {
        if (typeof value !== "string") throw new Error("diagnostic_failed");
        if (key === "recoveryId" && value !== requestedRecoveryId)
          throw new Error("diagnostic_failed");
        const pattern =
          key === "workRecoveryId"
            ? /^work-write\.[a-f0-9]{64}$/u
            : key === "recoveryId"
              ? null
              : /^[a-z0-9_]{1,160}$/u;
        if (pattern && !pattern.test(value))
          throw new Error("diagnostic_failed");
      }
      safe[key] = value;
    }
    const recovered = safe.status === "recovered";
    const taskCompleted = safe.taskRecoveryCompleted === true;
    const probeRecovered =
      requestedRecoveryId.startsWith("host-operation.") &&
      safe.reason === "host_cleanup_recovered" &&
      safe.recoveryId === null &&
      safe.hostCleanupCompleted === true &&
      !Object.hasOwn(safe, "taskRecoveryCompleted");
    const technicalCompleted =
      safe.technicalRecoveryCompleted === true ||
      probeRecovered ||
      (taskRecovery && taskCompleted);
    if (
      (safe.status !== "blocked" && !recovered) ||
      typeof safe.reason !== "string" ||
      (recovered &&
        (!technicalCompleted ||
          (!probeRecovered &&
            (typeof safe.recoveryId !== "string" ||
              typeof safe.taskRecoveryCompleted !== "boolean")))) ||
      (!recovered && taskCompleted)
    )
      throw new Error("diagnostic_failed");
    const lines = [
      `Coordinator 技術回復: ${technicalCompleted ? "回収済み" : "停止"}`,
      probeRecovered
        ? "診断の資源を回収しました。試行は変更していません。"
        : taskCompleted
          ? taskRecovery
            ? "元の試行の終端を確定しました。Taskは再実行していません。"
            : "元の試行を中断として確定しました。Taskは再実行していません。"
          : "Taskの終了は確認できません。再実行は行っていません。",
      ...(safe.taskRecoveryReason
        ? [`Taskの停止理由: ${safe.taskRecoveryReason}`]
        : []),
      ...(safe.recoveryId ? [`回復ID: ${safe.recoveryId}`] : []),
      ...(safe.workRecoveryId
        ? [`保存領域の回復ID: ${safe.workRecoveryId}`]
        : []),
      `理由: ${safe.reason}`,
      "",
    ];
    return Object.freeze({
      stdout: shouldOutputJson
        ? `${JSON.stringify(safe, null, 2)}\n`
        : lines.join("\n"),
      exitCode: recovered && safe.cliCleanupConfirmed === true ? 0 : 2,
    });
  }
  if (operation === "restart-docker") {
    const safe = projectDockerRestartReport(reportValue, requestedRecoveryId);
    const recordOnly = safe.reason === "docker_restart_record_recovered";
    if (
      recordOnly &&
      (safe.status !== "blocked" ||
        typeof safe.recoveryId !== "string" ||
        safe.cleanupConfirmed !== true ||
        safe.restartCompleted === true ||
        safe.taskRecoveryCompleted === true ||
        (safe.request !== undefined && safe.request !== "not_issued") ||
        (safe.delivery !== undefined && safe.delivery !== "not_requested") ||
        safe.effectOutcomeUnknown === true)
    )
      throw new Error("diagnostic_failed");
    const isCompleted =
      safe.status === "completed" &&
      safe.restartCompleted === true &&
      safe.cleanupConfirmed === true &&
      safe.taskRecoveryCompleted === false &&
      safe.cliCleanupConfirmed !== false;
    if (
      isCompleted &&
      (safe.reason !== "docker_restart_settled" ||
        safe.request !== "confirmed" ||
        safe.effectOutcomeUnknown !== false ||
        safe.delivery === "unknown" ||
        [
          safe.primaryFailure,
          safe.stopFailure,
          safe.startFailure,
          safe.cleanupFailure,
        ].some((failure) => failure !== null && failure !== undefined))
    )
      throw new Error("diagnostic_failed");
    return Object.freeze({
      stdout: shouldOutputJson
        ? `${JSON.stringify(safe, null, 2)}\n`
        : `${[
            `Dockerの検証付き再起動: ${isCompleted ? "完了" : "停止"}`,
            "Taskの復旧・再実行は行っていません。",
            isCompleted
              ? "次の操作: 同じRepositoryで同じ復旧IDを指定して recovery resume を実行してください。作成結果不明は別途停止する場合があります。"
              : recordOnly
                ? "途中の保存だけを回復しました。再起動は発行していません。同じ復旧IDで保存された結果を確認してください。"
                : "次の操作: 保存された停止理由と残存記録を確認してください。再起動を繰り返さないでください。",
            `理由: ${safe.reason}`,
            `資源回収: ${safe.cleanupConfirmed === true ? "確認済み" : "未確認"}`,
          ].join("\n")}\n`,
      exitCode: isCompleted ? 0 : 2,
    });
  }
  if (shouldOutputJson)
    return Object.freeze({
      stdout: `${JSON.stringify(report, null, 2)}\n`,
      exitCode: ["ready", "recovered"].includes(reportValue.status) ? 0 : 2,
    });
  const lines = [`Coordinator環境診断: ${reportValue.status}`];
  if (
    typeof reportValue.reason === "string" &&
    /^[a-z0-9_]{1,128}$/u.test(reportValue.reason)
  )
    lines.push(`- 理由: ${reportValue.reason}`);
  if (
    typeof reportValue.recoveryId === "string" &&
    isTechnicalExecutionRecoveryId(reportValue.recoveryId)
  ) {
    lines.push(`- 回復ID: ${reportValue.recoveryId}`);
    if (reportValue.manualRecoveryRequired === true) {
      lines.push(
        "- 次の操作: 新しいタスクを止め、この回復IDをRuntime運用担当者へ渡してください。名前やラベルだけを根拠に資源を削除しないでください。",
      );
    } else
      lines.push(
        `- 次の操作: crdd-server recovery resume ${reportValue.recoveryId}`,
      );
  }
  if (reportValue.manualRecoveryRequired === true) {
    lines.push("- 回復: 自動回復は停止しました。");
    lines.push(
      reportValue.evidenceState === "preserved"
        ? "- 回復根拠: 保持済み"
        : reportValue.evidenceState === "not_preserved"
          ? "- 回復根拠: 保持されていません"
          : "- 回復根拠: 保持状況は未確認",
    );
    if (typeof reportValue.recoveryId !== "string")
      lines.push(
        "- 次の操作: 新しいタスクを止め、理由と回復根拠の保持状況をRuntime運用担当者へ渡してください。再利用できる回復IDは取得できていません。名前やラベルだけを根拠に資源を削除しないでください。",
      );
  }
  const providers = plainRecord(reportValue.providers);
  for (const [name, providerValue] of Object.entries(providers ?? {})) {
    const provider = plainRecord(providerValue);
    lines.push(
      `- ${name}: ${provider?.located === true ? "実行ファイルを検出" : "実行ファイルが見つかりません"}; 実行による確認は行っていません。`,
    );
  }
  if (reportValue.credentials) lines.push("- 認証情報の値の記録: なし");
  const filesystem = plainRecord(reportValue.filesystem);
  if (typeof filesystem?.enforcement === "string")
    lines.push(`- ファイルシステム制約の強制状態: ${filesystem.enforcement}`);
  const egress = plainRecord(reportValue.egress);
  if (typeof egress?.providerAllowlist === "string")
    lines.push(`- Provider外部送信先の許可リスト: ${egress.providerAllowlist}`);
  const runtimeRootEvaluation = plainRecord(reportValue.runtimeRootEvaluation);
  if (typeof runtimeRootEvaluation?.status === "string")
    lines.push(
      `- Runtimeルートの評価: ${runtimeRootEvaluation.status}; 状態変更は行っていません。`,
    );
  const recovery = plainRecord(reportValue.recovery);
  if (recovery?.manualRecoveryRequired === true) {
    const recoveryReason =
      typeof recovery.reason === "string" ? recovery.reason : "unknown";
    lines.push(
      `- 回復: 自動回復用のIDを取得できません。手動で安全を確認する対応が必要です (${recoveryReason})。`,
    );
  } else if (
    recovery?.required === true &&
    typeof recovery.recoveryId === "string"
  )
    lines.push(
      "- 回復: 返された回復IDを指定して recovery resume を実行してください。",
    );
  const blockers = plainArray(reportValue.blockers);
  lines.push(`- 実行を妨げる事項: ${blockers.length}`);
  for (const blockerValue of blockers) {
    const blocker = plainRecord(blockerValue);
    if (typeof blocker?.id === "string" && typeof blocker.reason === "string")
      lines.push(`  - ${blocker.id}: ${blocker.reason}`);
  }
  return Object.freeze({
    stdout: `${lines.join("\n")}\n`,
    exitCode: ["ready", "recovered"].includes(reportValue.status) ? 0 : 2,
  });
}

/**
 * 共通認証コマンドの文法・端末・取消・表示を接続する。
 * @responsibility 認証の意味・Home選択・回収は正式APIへ委譲する。
 * @trace ARCH-000004
 * @input args: status/login、Provider、statusだけに許可する任意の--json。
 * @returns 表示と終了値の設定。
 * @precondition 一回のCLI受付から呼ぶ。
 * @postcondition 不正入力・端末不足ではAPIを呼ばない。
 * @effect 検査後の正式認証API、Signal登録と出力。
 * @failure 文法は64、操作未完了は2。未知の回収を成功化しない。
 * @invariant 通常Task・Repository・APIキーへ接続しない。
 * @boundary Process端末と正式API。
 * @security loginの生対話は下位がTTYへ直接接続する。
 * @concurrency 一回取消・操作待機後のListener解除を維持する。
 */
export async function runAuthenticationCommand(
  args: readonly string[],
): Promise<void> {
  if (args.length === 1 && ["--help", "help", "-h"].includes(args[0] ?? "")) {
    process.stdout.write(
      "auth status codex|claude [--json] : 通信なしの認証状態確認\nauth login codex|claude : 専用Homeへの公式対話ログイン（--json非対応）\n",
    );
    process.exitCode = 0;
    return;
  }
  const [action, provider, format] = args;
  const invalid =
    args.length < 2 ||
    args.length > 3 ||
    (action !== "status" && action !== "login") ||
    (provider !== "codex" && provider !== "claude") ||
    (format !== undefined && (format !== "--json" || action !== "status"));
  if (
    invalid ||
    !isSupportedNodeVersion(process.versions.node) ||
    (action === "login" &&
      (process.stdin.isTTY !== true || process.stdout.isTTY !== true))
  ) {
    const reason = invalid
      ? "provider_authentication_arguments_invalid"
      : !isSupportedNodeVersion(process.versions.node)
        ? "coordinator_node_version_unsupported"
        : "provider_authentication_interactive_terminal_required";
    process.stderr.write(`${reason}\n`);
    process.exitCode = 64;
    return;
  }
  const controller = new AbortController();
  const binding = bindCliCancellationSignals(async () => controller.abort());
  let result: Readonly<Record<string, unknown>>;
  let signalsReleased = false;
  try {
    if (binding.status !== "bound") {
      result = {
        status: "blocked",
        reason: "provider_authentication_signal_binding_failed",
        cleanupConfirmed: false,
        manualRecoveryRequired: true,
      };
    } else {
      if (action === "login")
        process.stderr.write(
          "表示されたProvider公式手順だけを完了してください。秘密値をチャットへ貼らないでください。\n" +
            PROVIDER_AUTHENTICATION_INPUT_NOTICE +
            "\n",
        );
      result = await (action === "status"
        ? getAuthenticationStatus
        : authenticateProvider)(
        { provider },
        controller.signal,
        initializeServerIsolation(),
      );
    }
  } catch {
    result = {
      status: "blocked",
      reason: "provider_authentication_entry_failed",
      cleanupConfirmed: false,
      manualRecoveryRequired: true,
    };
  } finally {
    try {
      signalsReleased = binding.unbind().status === "released";
    } catch {
      signalsReleased = false;
    }
    if (!signalsReleased) {
      process.stderr.write("provider_authentication_signal_release_failed\n");
      process.exitCode = 2;
    }
  }
  if (!signalsReleased)
    result = {
      ...result,
      status: "blocked",
      cliCleanupConfirmed: false,
      cliReason: "provider_authentication_signal_release_failed",
    };
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (process.exitCode !== 2)
    process.exitCode = result.status === "completed" ? 0 : 2;
}

/**
 * 診断・回復Commandを一回実行し、取消解除後に結果を表示する。
 * @responsibility CLIの接続条件だけを検査し、回復種別の判断と処置は正式APIへ委譲する。
 * @trace ARCH-000004
 * @trace ARCH-000008
 * @input arguments_: 対象、操作、任意のexact参照と--json。
 * @returns 終了値を設定して完了する。
 * @precondition 共通受付でNode版を確認済み。
 * @postcondition 一回の操作を待機しListener解除を確認してから一回表示する。
 * @effect 診断は局所観測用の一時領域を作る場合があり、厳密なEffect 0ではない。
 * @failure 入力拒否64、操作失敗2。解除失敗で一次理由を上書きしない。
 * @invariant 表示失敗による再実行や自動再起動をしない。
 * @boundary 端末と正式API。内部のRoot・Scope・checkpointを追加公開しない。
 * @security Rootは現在Repositoryから検証し、任意Pathを受け取らない。
 * @concurrency 取消を同じSignalへ伝え、finallyでListenerを解除する。
 */
export async function runDoctorCommand(
  arguments_: readonly string[],
): Promise<void> {
  const json = arguments_.includes("--json");
  try {
    const parsed = parseDoctorArguments(arguments_, undefined);
    if (parsed.status !== "ok" || !parsed.value)
      throw new UsageError(parsed.reason ?? "doctor_arguments_invalid");
    const options = parsed.value;
    const isolationSettings =
      options.action === "check" ||
      options.action === "inspect" ||
      options.action === "finish-direct-initialization"
        ? null
        : initializeServerIsolation();
    // 修復の新規開始と隔離診断は保存領域を作り得るため、Coordinatorを呼ぶ前にローカル除外を登録する。
    // 管理CLIは端末のローカル利用者が作業ディレクトリのリポジトリへ実行するため、
    // 書込みの可否は、検証したRootが書込みの直前まで同じ実体であることで確かめる。
    const doctorRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
      process.cwd(),
    );
    const prepared = await prepareRepositoryEnvironment(
      doctorRoot,
      options.action === "isolation" || options.action === "repair-docker"
        ? {
            write: () => {
              try {
                return (
                  resolveVerifiedRepositoryRootFromWorkingDirectory(
                    process.cwd(),
                  ) === doctorRoot
                );
              } catch {
                return false;
              }
            },
          }
        : "read",
      isolationSettings,
    );
    if (!prepared) throw new Error("coordinator_repository_root_not_verified");
    const context = { environment: prepared.environment };
    let report: Readonly<Record<string, unknown>>;
    let operation: DockerRecoveryDoctorOperation = "diagnosis";
    let cliCleanupConfirmed = true;
    if (options.action === "inspect") {
      if (options.recoveryId === null)
        throw new UsageError("doctor_arguments_invalid");
      const observation = readRecovery(
        { recoveryId: options.recoveryId },
        context,
        new AbortController().signal,
      );
      const rendered = renderRecoveryObservation(observation, json);
      process.stdout.write(rendered.stdout);
      process.exitCode = rendered.exitCode;
      return;
    } else if (options.action === "finish-direct-initialization") {
      const controller = new AbortController();
      const binding = bindCliCancellationSignals(async () =>
        controller.abort(),
      );
      if (binding.status !== "bound")
        throw new Error("coordinator_cli_cancellation_binding_failed");
      cliCleanupConfirmed = false;
      let result: ReturnType<typeof finishDirectInitialization>;
      try {
        result = finishDirectInitialization(context, controller.signal);
      } finally {
        cliCleanupConfirmed = binding.unbind().status === "released";
      }
      const rendered = {
        ...result,
        cliCleanupConfirmed,
      };
      process.stdout.write(
        json
          ? `${JSON.stringify(rendered)}\n`
          : `作業領域の回復: ${result.reason}\n`,
      );
      process.exitCode =
        cliCleanupConfirmed && result.status === "recovered" ? 0 : 2;
      return;
    } else if (options.action === "check" || options.action === "isolation") {
      const controller = new AbortController();
      const binding = bindCliCancellationSignals(async () =>
        controller.abort(),
      );
      cliCleanupConfirmed = false;
      try {
        if (binding.status !== "bound")
          throw new Error("coordinator_cli_cancellation_binding_failed");
        report = await diagnoseEnvironment(
          { activeIsolation: options.action === "isolation" },
          context,
          controller.signal,
        );
      } finally {
        try {
          cliCleanupConfirmed = binding.unbind().status === "released";
        } catch {
          cliCleanupConfirmed = false;
        }
      }
    } else {
      const recoveryId = options.recoveryId;
      const repair =
        options.action === "repair-docker" ||
        options.action === "retain-repair" ||
        recoveryId?.startsWith("docker-repair.") === true;
      if (
        ["resume", "restart-docker", "retain-repair"].includes(
          options.action,
        ) &&
        recoveryId === null
      )
        throw new UsageError("doctor_arguments_invalid");
      const controller = new AbortController();
      const binding = bindCliCancellationSignals(async () =>
        controller.abort(),
      );
      let result: Readonly<Record<string, unknown>> = {
        status: "blocked",
        reason: repair
          ? "docker_repair_cancellation_binding_failed"
          : "coordinator_cli_cancellation_binding_failed",
        recoveryId,
        cleanupConfirmed: false,
        restartCompleted: false,
        taskRecoveryCompleted: false,
        ...(repair
          ? {
              finalCheckpointConfirmed: false,
              outcomeConfirmed: false,
              retentionConfirmed: false,
              retentionReviewAfter: null,
              completionConfirmed: false,
              operationCleanupConfirmed: false,
            }
          : {}),
      };
      cliCleanupConfirmed = false;
      try {
        if (binding.status === "bound") {
          if (options.action === "resume" && recoveryId !== null)
            result = await recoverExecution(
              { recoveryId },
              context,
              controller.signal,
            );
          else if (options.action === "restart-docker" && recoveryId !== null)
            result = await restartDockerForRecovery(
              { recoveryId },
              context,
              controller.signal,
            );
          else if (options.action === "retain-repair" && recoveryId !== null)
            result = await retainRepair(
              { recoveryId },
              context,
              controller.signal,
            );
          else
            result = await repairDockerRuntime(
              null,
              context,
              controller.signal,
            );
        }
      } finally {
        try {
          cliCleanupConfirmed = binding.unbind().status === "released";
        } catch {
          cliCleanupConfirmed = false;
        }
      }
      operation = repair
        ? "repair"
        : options.action === "restart-docker"
          ? "restart-docker"
          : options.action === "resume"
            ? "resume"
            : "diagnosis";
      report = {
        ...result,
        cliCleanupConfirmed,
        cliCleanupReason: cliCleanupConfirmed
          ? null
          : repair
            ? "docker_repair_cli_cleanup_unconfirmed"
            : "docker_task_recovery_cli_cleanup_unconfirmed",
      };
    }
    const rendered = renderDockerRecoveryDoctorReport(
      report,
      json,
      operation,
      options.recoveryId,
    );
    process.stdout.write(rendered.stdout);
    process.exitCode = cliCleanupConfirmed ? rendered.exitCode : 2;
  } catch (error) {
    const failure = renderDoctorCommandFailure(error);
    (json ? process.stdout : process.stderr).write(
      json ? failure.json : failure.human,
    );
    process.exitCode = error instanceof UsageError ? 64 : failure.exitCode;
  }
}

/**
 * 通常Commandの文法と端末条件を実行前に確認する。
 * @responsibility 起動モードの別名を持たず、対象・操作を一意に解決する。
 * @trace ARCH-000004
 * @input args: 対象・操作・引数、observation: 現在の実行環境。
 * @returns readyと同じ引数、または有限理由のblocked。
 * @precondition 観測値は呼出し元が現在Processから取得する。
 * @postcondition 不正な文法・Node版・出力条件では操作を配送しない。
 * @effect N/A: 入力値だけの同期検査。
 * @failure 不明・旧モードは拒否する。
 * @invariant CLI受付はAuthorityや送信同意を与えない。
 * @boundary CLI内の純粋な配送判断。
 * @security 引数本文を拒否理由へ複製しない。
 * @concurrency N/A: 共有状態なし。
 */
export function resolveCoordinatorLaunch(
  args: readonly string[],
  observation: LaunchObservation,
) {
  const blocked = (reason: string) =>
    Object.freeze({ status: "blocked" as const, reason });
  if (!isSupportedNodeVersion(observation.nodeVersion))
    return blocked("coordinator_node_version_unsupported");
  if (
    args.length > 16 ||
    args.some(
      (a) =>
        typeof a !== "string" ||
        !a.length ||
        a.length > 4096 ||
        /[\u0000-\u001f\u007f]/u.test(a),
    )
  )
    return blocked("coordinator_launch_arguments_invalid");
  const [target, action] = args;
  if (
    !target ||
    ![
      "doctor",
      "recovery",
      "maintenance",
      "auth",
      "capabilities",
      "help",
      "--help",
      "-h",
    ].includes(target)
  )
    return blocked("coordinator_launch_mode_invalid");
  if (!observation.stdoutWritable)
    return blocked("coordinator_launch_terminal_output_required");
  if (
    target === "auth" &&
    action === "login" &&
    (!observation.stdinIsTty || !observation.stdoutIsTty)
  )
    return blocked("coordinator_launch_terminal_input_required");
  return Object.freeze({
    status: "ready" as const,
    forwardedArgs: Object.freeze([...args]),
  });
}

/**
 * 起動拒否を秘密情報を含まない説明へ変換する。
 * @responsibility 有限理由を短い人間向け案内へ変換する。
 * @trace ARCH-000004
 * @input reason: 受付の有限理由。
 * @returns 人間向け案内。
 * @precondition 秘密本文を渡さない。
 * @postcondition 引数・Pathを出力しない。
 * @effect N/A: 文字列変換のみ。
 * @failure 未知理由は実行・回収未確認とする。
 * @invariant 失敗を成功化しない。
 * @boundary CLI内。
 * @security 秘密値を含まない。
 * @concurrency N/A: 同期処理。
 */
export function coordinatorLaunchFailureMessage(reason: string) {
  if (reason === "coordinator_node_version_unsupported")
    return "対応するNode.jsで起動してください。実処理は開始していません。";
  if (reason === "coordinator_launch_machine_output_required")
    return "機械向け結果はパイプ等へ接続してください。実処理は開始していません。";
  if (reason === "coordinator_launch_terminal_input_required")
    return "公式ログインは入出力を直接接続した端末で行ってください。";
  if (reason.startsWith("coordinator_launch_"))
    return "対象と操作、引数または出力先を確認してください。--helpで一覧を表示できます。";
  return "実行状態と資源回収は未確認です。自動再試行せず記録を確認してください。";
}

/**
 * Server CLIに載せる管理操作とCoordinatorの対象APIを記述する。
 * @responsibility 管理CLIのHelpとJSONに同じ目録を使い、表示と今回の操作許可を区別する。
 * @trace ARCH-000004
 * @input N/A: 外部入力を受けない。
 * @returns 固定の完成操作と管理CLI呼出し形の不変集合。要求・結果の補助受付は含めない。
 * @precondition 固定候補で全操作の接続を検証する。
 * @postcondition 未接続のinspect・候補CLIを一覧へ含めない。
 * @effect N/A: 固定記述の生成のみ。
 * @failure N/A: 観測やI/Oを行わない。
 * @invariant 一覧表示からAuthorityを発行しない。
 * @boundary 管理CLIの表示のみ。Coordinatorの正式APIは呼ばない。
 * @security 秘密・Root・認証状態を含めない。
 * @concurrency 不変の局所値。
 */
function describeManagementCapabilities() {
  return Object.freeze({
    profile: "local_personal",
    commands: Object.freeze(
      [
        "doctor [--isolation] [--json]",
        "recovery resume <id> [--restart-docker] [--json]",
        "recovery finish-direct-initialization [--json]",
        "recovery inspect <id> [--json]",
        "maintenance repair [--retain <id>] [--json]",
        "auth status codex|claude [--json]",
        "auth login codex|claude",
        "capabilities --json",
      ].map((invocation) =>
        Object.freeze({
          command: invocation
            .split(" ")
            .slice(0, /^(capabilities|doctor) /u.test(invocation) ? 1 : 2)
            .join(" "),
          availability: "available",
          invocation,
        }),
      ),
    ),
    operations: Object.freeze([
      "diagnoseEnvironment",
      "recoverExecution",
      "readRecovery",
      "restartDockerForRecovery",
      "repairDockerRuntime",
      "retainRepair",
      "getAuthenticationStatus",
      "authenticateProvider",
    ]),
    executionAuthorityIssued: false,
  });
}

/**
 * 通常CLIを一回配送し、同じ操作の完了を待つ。
 * @responsibility help・能力表示と専門CLIへの有限配送。
 * @trace ARCH-000004
 * @input arguments_: 省略時は現在のProcess引数。
 * @returns 表示と終了値を設定する。
 * @precondition 一回のCLI起動として呼ぶ。
 * @postcondition 専門操作と取消解除を待機する。
 * @effect 専門API、標準入出力。受付拒否では下位操作なし。
 * @failure 受付拒否64、開始後の不明失敗2。
 * @invariant Shell・子Process・cwd・環境を書き換えない。
 * @boundary CLIと専門操作。
 * @security ログイン・機械出力の端末条件を実行前に確認する。
 * @concurrency 一つの操作をawaitし、自動再送しない。
 */
export async function runCoordinatorCommand(
  arguments_: readonly string[] = process.argv.slice(2),
): Promise<void> {
  const args = arguments_.length ? arguments_ : ["help"];
  const plan = resolveCoordinatorLaunch(args, {
    nodeVersion: process.versions.node,
    stdinIsTty: process.stdin.isTTY === true,
    stdoutIsTty: process.stdout.isTTY === true,
    stdoutWritable: !process.stdout.destroyed && process.stdout.writable,
  });
  if (plan.status !== "ready") {
    process.stderr.write(
      `${coordinatorLaunchFailureMessage(plan.reason)}\n${plan.reason}\n`,
    );
    process.exitCode = 64;
    return;
  }
  try {
    const [target, ...rest] = plan.forwardedArgs;
    if (target && ["help", "--help", "-h"].includes(target)) {
      if (rest.length) {
        process.exitCode = 64;
        return;
      }
      process.stdout.write(
        "Coordinator — 対象と操作\n" +
          describeManagementCapabilities()
            .commands.map((c) => `  crdd-server ${c.invocation}`)
            .join("\n") +
          "\n",
      );
      process.exitCode = 0;
    } else if (target === "capabilities") {
      if (rest.length !== 1 || rest[0] !== "--json") {
        process.stderr.write("Usage: crdd-server capabilities --json\n");
        process.exitCode = 64;
        return;
      }
      process.stdout.write(
        `${JSON.stringify(describeManagementCapabilities())}\n`,
      );
      process.exitCode = 0;
    } else if (target === "auth") await runAuthenticationCommand(rest);
    else await runDoctorCommand(plan.forwardedArgs);
  } catch {
    process.stderr.write(
      coordinatorLaunchFailureMessage("entry_failed") +
        "\ncoordinator_launch_entry_failed\n",
    );
    process.exitCode = 2;
  }
}
