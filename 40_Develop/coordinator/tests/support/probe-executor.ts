/**
 * Probeの本番入口を現Executor通知と実資源更新へ接続する。
 * @packageDocumentation
 * @responsibility 各Case独立のBookと通知列を持ち、旧Token・私有Mapを再構成しない。
 * @trace ERB-IT-004
 * @level IT
 * @scope 本番のProbeとメモリ内のHost記録、実行モデルの資源規則。実Docker・AIは使わない。
 * @boundary Coordinator通知受付→EM値更新。技術終了は有限Executor代役。
 */
import assert from "node:assert/strict";
import { mock } from "node:test";
import type { OperationResources } from "@qual-lab/crdd-execution-model";
import type {
  Executor,
  ExecutorRequest,
  IsolationProbeOptions,
} from "@qual-lab/crdd-executor";
import { createResourceBookFixture } from "./resource-operation.ts";

type ProbeFactory = (
  request: ExecutorRequest<"isolation_probe">,
  options: IsolationProbeOptions,
) => Executor<"isolation_probe"> | null;
let nextProbeFixture = 0;

/**
 * 実際の入口を読み込み、記録・Owner・故障・要求列は試験ごとに生成する。
 * @responsibility 現通知による順序と停止を捕捉し、合成結果を実資源不存在の証拠にしない。
 * @trace ERB-IT-004
 * @precondition 外部Effectを発行しない有限Factoryを渡す。
 * @stimulus 必須保存・Host清掃の失敗と技術完了を注入する。
 * @observation 同期通知、実資源Book、Host処置回数と返却値。
 * @oracle 通知保存に失敗したら後続Effectを発行しない。
 * @cleanup メモリのみ。未完了Promiseは呼出し側が必ず完了させる。
 * @boundary 本番の入口と有限Executor。保存の耐久性は別の実保存試験で確認する。
 */
export async function createProbeExecutionFixture(
  failAt: "submission" | "receipt" | "cleanup" | "host" | null = null,
) {
  let book: OperationResources | null = null;
  const events: string[] = [];
  const owned = {};
  const mounts = Object.freeze({ tmp: "tmp" });
  const planned = createResourceBookFixture(
    "crdd.executor.runtime=0123456789abcdef",
    "planned",
    ["probe"],
  );
  const cleanup = { ...planned.cleanup, unreceiptedAbsence: "retain" as const };
  const settings = Object.freeze({
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\Users\\test",
  });
  const record = (next: OperationResources) => {
    const checkpoint = next.checkpoints[0];
    assert.ok(checkpoint);
    const stage =
      checkpoint.observation === "absent"
        ? "cleanup"
        : checkpoint.receiptSource
          ? "receipt"
          : checkpoint.submission === "not_issued"
            ? "not_issued"
            : "submission";
    events.push(stage);
    if (failAt === stage) throw Error("fixture_save_refused");
    book = next;
  };
  const hostOperations = {
    getOwnedHostRecoveryId: (value: unknown) => {
      assert.equal(value, owned);
      return "host-operation.OP-123456";
    },
    canDiscloseWorkProbeRecovery: (value: unknown) => value === owned,
    bindOwnedIsolationProbe: (value: unknown) => {
      assert.equal(value, owned);
      return {
        read: () => ({
          record: { resources: book },
          payloadSha256: "a".repeat(64),
          mounts,
        }),
        record,
      };
    },
    cleanupOwnedOperationDirectories: (value: unknown) => {
      assert.equal(value, owned);
      events.push("host");
      if (failAt === "host") throw Error("fixture_host_failed");
    },
  };
  const hostUrl = new URL("../../src/lifecycle/host.ts", import.meta.url);
  const host = (await import(
    hostUrl.href
  )) as typeof import("../../src/lifecycle/host.ts");
  const environment = new URL(
    "../../src/lifecycle/environment.ts",
    import.meta.url,
  );
  nextProbeFixture++;
  environment.searchParams.set("probe-fixture", String(nextProbeFixture));
  const substitute = mock.module(hostUrl.href, {
    namedExports: { ...host, ...hostOperations },
  });
  let run: typeof import("../../src/lifecycle/environment.ts").runDockerIsolationProbe;
  try {
    ({ runDockerIsolationProbe: run } = (await import(
      environment.href
    )) as typeof import("../../src/lifecycle/environment.ts"));
  } finally {
    substitute.restore();
  }
  return {
    events,
    mounts,
    settings,
    planned,
    cleanup,
    target(snapshot = planned.snapshot) {
      return {
        resources: snapshot,
        previouslyAbsent: [],
        ...cleanup,
      };
    },
    book: () => book,
    run: (factory: ProbeFactory, signal?: AbortSignal) =>
      run(owned, signal, factory, settings),
  };
}
