/**
 * 固定HTTP子を実行したProcess内で、終了時の購読とIPCの残存を観測する。
 * @responsibility Nodeの購読操作をそのまま実行し、件数と終了状態だけを親試験へ渡す。
 * @trace ERB-IT-021
 * @level IT
 * @scope 試験の専用子のみ。通信内容・例外本文・要求情報は保持しない。
 * @boundary 終了時に標準エラーへ固定の合成観測値を一行出す。通常の検証用起動では読み込まない。
 */
import diagnostics from "node:diagnostics_channel";
import { writeSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const channels = ["undici:request:create", "undici:client:sendHeaders"];
const initialMessages = process.listenerCount("message");
const initialDisconnects = process.listenerCount("disconnect");
const originalSubscribe = diagnostics.subscribe;
const originalUnsubscribe = diagnostics.unsubscribe;
const subscriptions = channels.map(() => 0);
const active = channels.map(
  () => new Set<Parameters<typeof diagnostics.subscribe>[1]>(),
);
let unexpectedSubscriptions = 0;
let mismatchedUnsubscriptions = 0;
diagnostics.subscribe = (name, receiver) => {
  originalSubscribe(name, receiver);
  const index = typeof name === "string" ? channels.indexOf(name) : -1;
  if (index === -1) unexpectedSubscriptions++;
  else {
    subscriptions[index] = (subscriptions[index] ?? 0) + 1;
    active[index]?.add(receiver);
  }
};
diagnostics.unsubscribe = (name, receiver) => {
  const result = originalUnsubscribe(name, receiver);
  const index = typeof name === "string" ? channels.indexOf(name) : -1;
  const receivers = active[index];
  if (receivers?.size && (!result || !receivers.delete(receiver))) {
    mismatchedUnsubscriptions++;
  }
  return result;
};
syncBuiltinESMExports();

let readyReported = false;

/** 本体が受領待ちに入った後だけ、親の入力・先行切断を許す。 */
function reportReady(event: string | symbol) {
  if (event !== "message" && event !== "disconnect") return;
  queueMicrotask(() => {
    if (
      readyReported ||
      process.listenerCount("message") <= initialMessages ||
      process.listenerCount("disconnect") <= initialDisconnects
    )
      return;
    readyReported = true;
    process.off("newListener", reportReady);
    process.send?.("client_waiting");
  });
}
process.on("newListener", reportReady);

process.once("exit", () => {
  process.off("newListener", reportReady);
  diagnostics.subscribe = originalSubscribe;
  diagnostics.unsubscribe = originalUnsubscribe;
  syncBuiltinESMExports();
  writeSync(
    2,
    JSON.stringify({
      subscriptions,
      unexpectedSubscriptions,
      mismatchedUnsubscriptions,
      activeSubscriptions: active.reduce(
        (count, receivers) => count + receivers.size,
        0,
      ),
      activeChannels: channels.filter((name) =>
        diagnostics.hasSubscribers(name),
      ).length,
      messageListeners: process.listenerCount("message") - initialMessages,
      disconnectListeners:
        process.listenerCount("disconnect") - initialDisconnects,
      connected: process.connected ?? false,
    }),
  );
});
