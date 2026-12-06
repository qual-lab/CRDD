/**
 * 検証ToolのHTTP一要求だけを親とは別のevent loopで処理する。
 * @packageDocumentation
 * @responsibility 固定loopback要求、Workspace操作60秒・他15秒の期限、有限結果搬送と自然終了。
 * @trace ERB-IT-021
 * @boundary 一件のIPC入力に限定したactionToken/Formと公開HTTP。Task Ownerは親に残す。
 * @security Provider資格・Root Capability・環境・再送・redirect・子孫生成を持たない。
 * @level IT
 * @scope 検証専用のHTTP搬送・子Process又は受動診断。実Provider／Dockerの成功は主張しない。
 */
import { parseUnambiguousJsonDocument } from "../../src/transport/parse-json.ts";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import {
  projectVerificationTransportFailure,
  isVerificationAttemptRead,
  isVerificationAttemptWrite,
  isVerificationWorkspaceRead,
  requestBounded,
} from "./ai-verification-http.ts";

let startedAt = Date.now();
let headersAt: number | null = null;
let requestCreatedAt: number | null = null;
let headersSendingAt: number | null = null;
let observedRequest: object | null = null;
// 専用一要求Process内だけの観測。本文・Header・socketを保持しない。
/**
 * createdで検証用の要求・観測を搬送する。
 * @responsibility createdで検証用の要求・観測を搬送する。
 * @trace ERB-IT-021
 * @precondition 呼出し元が同じ検証runの入力と終了処理を所有する。
 * @stimulus createdで検証用の要求・観測を搬送する。
 * @observation 要求・診断の搬送結果と、取得・終了の観測値。
 * @oracle 入力の相関・欠測・失敗を保持し、搬送だけからTask成功を生成しない。
 * @cleanup 購読・子Process等の終了はこの関数又は呼出し元の明示的な終了処理で確認する。
 * @boundary 検証Tool内部の技術搬送。Provider実成功や処置許可は返さない。
 */
const created = (message: unknown) => {
  try {
    const request = (message as { request: object }).request;
    if (observedRequest === null && request && typeof request === "object") {
      observedRequest = request;
      requestCreatedAt = Date.now();
    }
  } catch {
    /* 計測故障はHTTP結果を変えない。 */
  }
};
/**
 * sendingで検証用の要求・観測を搬送する。
 * @responsibility sendingで検証用の要求・観測を搬送する。
 * @trace ERB-IT-021
 * @precondition 呼出し元が同じ検証runの入力と終了処理を所有する。
 * @stimulus sendingで検証用の要求・観測を搬送する。
 * @observation 要求・診断の搬送結果と、取得・終了の観測値。
 * @oracle 入力の相関・欠測・失敗を保持し、搬送だけからTask成功を生成しない。
 * @cleanup 購読・子Process等の終了はこの関数又は呼出し元の明示的な終了処理で確認する。
 * @boundary 検証Tool内部の技術搬送。Provider実成功や処置許可は返さない。
 */
const sending = (message: unknown) => {
  try {
    if (
      (message as { request: object }).request === observedRequest &&
      headersSendingAt === null
    )
      headersSendingAt = Date.now();
  } catch {
    /* 計測故障はHTTP結果を変えない。 */
  }
};
try {
  const message = await new Promise<unknown>((resolve, reject) => {
    if (!process.connected || !process.send) {
      reject(Error("input_invalid"));
      return;
    }
    /**
     * disconnectedで検証用の要求・観測を搬送する。
     * @responsibility disconnectedで検証用の要求・観測を搬送する。
     * @trace ERB-IT-021
     * @precondition 呼出し元が同じ検証runの入力と終了処理を所有する。
     * @stimulus disconnectedで検証用の要求・観測を搬送する。
     * @observation 要求・診断の搬送結果と、取得・終了の観測値。
     * @oracle 入力の相関・欠測・失敗を保持し、搬送だけからTask成功を生成しない。
     * @cleanup 購読・子Process等の終了はこの関数又は呼出し元の明示的な終了処理で確認する。
     * @boundary 検証Tool内部の技術搬送。Provider実成功や処置許可は返さない。
     */
    const disconnected = () => {
      process.off("message", receive);
      reject(Error("input_invalid"));
    };
    /**
     * receiveで検証用の要求・観測を搬送する。
     * @responsibility receiveで検証用の要求・観測を搬送する。
     * @trace ERB-IT-021
     * @precondition 呼出し元が同じ検証runの入力と終了処理を所有する。
     * @stimulus receiveで検証用の要求・観測を搬送する。
     * @observation 要求・診断の搬送結果と、取得・終了の観測値。
     * @oracle 入力の相関・欠測・失敗を保持し、搬送だけからTask成功を生成しない。
     * @cleanup 購読・子Process等の終了はこの関数又は呼出し元の明示的な終了処理で確認する。
     * @boundary 検証Tool内部の技術搬送。Provider実成功や処置許可は返さない。
     */
    const receive = (value: unknown) => {
      process.off("disconnect", disconnected);
      try {
        // 一件受領後は、型・JSON拒否やHTTP失敗でもchannelを残さない。
        if (process.connected) process.disconnect();
        resolve(value);
      } catch {
        reject(Error("input_invalid"));
      }
    };
    process.once("disconnect", disconnected);
    process.once("message", receive);
  });
  if (typeof message !== "string") throw Error("input_invalid");
  const bytes = Buffer.from(message, "utf8");
  if (bytes.length > 256 * 1024) throw Error("input_invalid");
  const input = parseUnambiguousJsonDocument(bytes.toString("utf8"));
  if (!input || typeof input !== "object") throw Error("input_invalid");
  const value = input as Record<string, unknown>;
  if (
    Object.keys(value).sort().join(",") !== "baseUrl,route,write" ||
    typeof value.baseUrl !== "string" ||
    typeof value.route !== "string"
  )
    throw Error("input_invalid");
  let write: Parameters<typeof requestBounded>[2];
  if (value.write !== null) {
    if (
      !value.write ||
      typeof value.write !== "object" ||
      Array.isArray(value.write)
    )
      throw Error("input_invalid");
    const input = value.write as Record<string, unknown>;
    if (
      Object.keys(input).sort().join(",") !== "actionToken,body" ||
      typeof input.actionToken !== "string" ||
      !input.actionToken ||
      !input.body ||
      typeof input.body !== "object" ||
      Array.isArray(input.body)
    )
      throw Error("input_invalid");
    write = {
      actionToken: input.actionToken,
      body: input.body as Record<string, unknown>,
    };
  }
  const url = new URL(value.baseUrl);
  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (write === undefined
      ? value.route !== "/api/session" &&
        !isVerificationAttemptRead(value.route) &&
        !isVerificationWorkspaceRead(value.route)
      : !isVerificationAttemptWrite(value.route))
  )
    throw Error("input_invalid");
  subscribe("undici:request:create", created);
  subscribe("undici:client:sendHeaders", sending);
  const response = await requestBounded(
    value.baseUrl,
    value.route,
    write,
    (phase, at) => {
      if (phase === "start") startedAt = at;
      else headersAt = at;
    },
  );
  process.stdout.write(
    JSON.stringify({
      version: 1,
      ...response,
      failure: null,
      timing: {
        startedAt,
        requestCreatedAt,
        headersSendingAt,
        headersAt,
        completedAt: Date.now(),
      },
    }),
  );
} catch (error) {
  const failure = projectVerificationTransportFailure(error);
  process.stdout.write(
    JSON.stringify({
      version: 1,
      status: null,
      location: null,
      body: null,
      failure,
      timing: {
        startedAt,
        requestCreatedAt,
        headersSendingAt,
        headersAt,
        completedAt: Date.now(),
      },
    }),
  );
  process.exitCode = failure ? 2 : 1;
} finally {
  unsubscribe("undici:request:create", created);
  unsubscribe("undici:client:sendHeaders", sending);
  observedRequest = null;
}
