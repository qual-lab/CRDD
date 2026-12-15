/**
 * 起動済みServerの見回りで、現在の対象に対して技術記録の整理と観測を行う。
 * 自動回復候補の元Serverは、同じホストの実際の待受で判定する。
 * @packageDocumentation
 * @responsibility 巡回対象の現在性を処置へ渡し、整理と観測の失敗を切り分ける。元Serverの判定は接続と自分の待受だけを観測し、回復・ロック解除・書込みの権限を発行しない。
 * @trace ARCH-000012
 * @boundary 保存の削除判定は実行モデル、保持日数の読取りと検査は構成モデル、中断の判定と公開は試行サービスが所有する。
 */
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { type AddressInfo, createConnection } from "node:net";
import { promisify } from "node:util";
import { readCoordinatorConfig } from "@qual-lab/crdd-configuration-model";
import type {
  retireCompletedWorkRecords,
  WorkServerOwner,
} from "@qual-lab/crdd-execution-model";
import type { WorkObservationScope } from "./scope.ts";
import { startPeriodicTask } from "./timer.ts";

type WorkCycleScope = NonNullable<ReturnType<WorkObservationScope>>;
type WorkCycleTarget = WorkCycleScope["targets"][number];
type WorkCycleObservation = Readonly<{
  forScope(
    scope: WorkCycleScope,
    signal: AbortSignal,
  ): Readonly<{
    visit(target: WorkCycleTarget): Promise<void>;
    publish(): void;
  }>;
  invalidate(): void;
}>;

export type WorkCycleOptions = Readonly<{
  retire?: typeof retireCompletedWorkRecords;
  intervalMs?: number;
}>;

/**
 * 技術記録の保持日数を、対象のリポジトリの設定から巡回のたびに読む。
 * 起動時の値を使い回さない。読めない・不正な場合はnullとし、実行モデルは何も削除しない。
 */
function readTechnicalRecordRetentionDays(directory: string): number | null {
  try {
    const config = readCoordinatorConfig(directory);
    return config.status === "ready"
      ? config.config.technicalRecordRetentionDays
      : null;
  } catch {
    return null;
  }
}

/** 対象ごとに整理、観測の順で進め、失敗した処置を再実行しない。 */
export function startWorkCycle(
  readScope: WorkObservationScope,
  { retire, intervalMs = 60_000 }: WorkCycleOptions,
  observation?: WorkCycleObservation,
) {
  return startPeriodicTask(intervalMs, async (signal) => {
    try {
      const scope = readScope();
      if (!scope) {
        observation?.invalidate();
        return;
      }
      let pass = observation?.forScope(scope, signal);
      for (const target of scope.targets) {
        const isCurrent = () =>
          !signal.aborted && scope.isCurrent() && target.isCurrent();
        if (!isCurrent()) continue;
        if (retire) {
          try {
            const result = await retire({
              ...target,
              isCurrent,
              retentionDays: readTechnicalRecordRetentionDays(target.directory),
            });
            if (result.unresolvedLocks.length > 0)
              process.emitWarning(
                "技術記録の整理に使ったロックの状態を確認できません。",
                { code: "CRDD_WORK_MAINTENANCE_LOCK_UNCONFIRMED" },
              );
          } catch {
            // 整理結果の例外を成功にせず、他の対象と読み取り観測は止めない。
          }
        }
        if (!pass || !isCurrent()) continue;
        try {
          await pass.visit({ ...target, isCurrent });
        } catch {
          // 一部の中断観測だけを確定せず、残る対象の整理は続ける。
          observation?.invalidate();
          pass = undefined;
        }
      }
      if (!signal.aborted && scope.isCurrent()) pass?.publish();
    } catch (error) {
      observation?.invalidate();
      throw error;
    }
  });
}

const execute = promisify(execFile);
const observationTimeoutMs = 2_000;

let hostIdentity: Promise<string | null> | undefined;

async function readHostIdentity(): Promise<string | null> {
  try {
    if (process.platform === "win32" || process.platform === "linux") {
      // 既存の信頼済みOS観測からMachineGuid・machine-id由来の値だけを使う。
      // PID・起動時刻は接続の判断に渡さない。
      const { observeExecutionProcess } = await import(
        "@qual-lab/crdd-coordinator"
      );
      return (await observeExecutionProcess(process.pid))?.host ?? null;
    }
    const id =
      process.platform === "darwin"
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
