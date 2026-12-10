/**
 * 自動回復候補を同じホストの実際の待受で判定する。
 * @responsibility 接続と自分の待受だけを観測し、回復・ロック解除・書込みの権限を発行しない。
 * @trace ARCH-000012
 */
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { type AddressInfo, createConnection } from "node:net";
import { promisify } from "node:util";
import type { WorkServerOwner } from "@qual-lab/crdd-execution-model";

const execute = promisify(execFile);
const observationTimeoutMs = 2_000;

let hostIdentity: Promise<string | null> | undefined;

async function readHostIdentity(): Promise<string | null> {
  try {
    if (process.platform === "win32") {
      // 既存の信頼済みOS観測からMachineGuid由来の値だけを使う。
      // PID・起動時刻は接続の判断に渡さない。
      const { observeExecutionProcess } = await import(
        "@qual-lab/crdd-coordinator"
      );
      return (await observeExecutionProcess(process.pid))?.host ?? null;
    }
    const id =
      process.platform === "linux"
        ? (await readFile("/etc/machine-id", "utf8")).trim()
        : process.platform === "darwin"
          ? /"IOPlatformUUID" = "([a-f0-9-]{36})"/iu
              .exec(
                (
                  await execute(
                    "/usr/sbin/ioreg",
                    ["-rd1", "-c", "IOPlatformExpertDevice"],
                    { timeout: observationTimeoutMs },
                  )
                ).stdout,
              )?.[1]
              ?.replaceAll("-", "")
          : undefined;
    return id && /^[0-9a-f]{32}$/iu.test(id) && !/^0+$/u.test(id)
      ? createHash("sha256")
          .update(`${process.platform}:${id.toLowerCase()}`)
          .digest("hex")
      : null;
  } catch {
    return null;
  }
}

/** OSの同一ホスト情報がなければ、名前で代用せず自動処置の対象外にする。 */
export function captureWorkServerHost() {
  hostIdentity ??= readHostIdentity();
  return hostIdentity;
}

export function identifyWorkServer(
  hostId: string | null,
  address: AddressInfo,
): WorkServerOwner | undefined {
  if (
    !hostId ||
    (address.address !== "127.0.0.1" && address.address !== "0.0.0.0") ||
    !address.port
  )
    return undefined;
  return Object.freeze({
    hostId,
    instanceId: randomUUID(),
    address: address.address,
    port: address.port,
  });
}

type ConnectionObservation = "connected" | "refused" | "unknown";

function observeLocalConnection(
  port: number,
  signal: AbortSignal,
): Promise<ConnectionObservation> {
  if (signal.aborted) return Promise.resolve("unknown");
  // 現行の待受はIPv4ループバック。ワイルドカードも同じループバックで照会する。
  // リポジトリの記録からDNS・外部アドレス・要求ヘッダーは取得しない。
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port, family: 4 });
    const settle = (result: ConnectionObservation) => {
      signal.removeEventListener("abort", abort);
      socket.destroy();
      resolve(result);
    };
    const abort = () => settle("unknown");
    socket.once("connect", () => settle("connected"));
    socket.once("error", (error: NodeJS.ErrnoException) =>
      settle(error.code === "ECONNREFUSED" ? "refused" : "unknown"),
    );
    socket.once("close", () => settle("unknown"));
    socket.setTimeout(observationTimeoutMs, abort);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

/** 死亡候補を返すだけ。子プロセスや発行済みの処置が終了した証拠ではない。 */
export async function observeWorkServerOwner(
  stored: WorkServerOwner,
  self: WorkServerOwner,
  selfIsListening: () => boolean,
  signal: AbortSignal,
  connect = observeLocalConnection,
): Promise<"interrupted" | "unknown"> {
  if (
    signal.aborted ||
    !selfIsListening() ||
    stored.hostId !== self.hostId ||
    stored.instanceId === self.instanceId
  )
    return "unknown";
  if (stored.address === self.address && stored.port === self.port)
    return "interrupted";
  try {
    const observed = await connect(stored.port, signal);
    return observed === "refused" && !signal.aborted && selfIsListening()
      ? "interrupted"
      : "unknown";
  } catch {
    return "unknown";
  }
}
