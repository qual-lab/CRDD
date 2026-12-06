/**
 * 固定の試験子へ取消を届け、終了と不存在を観測する。
 * @responsibility 試験自身が起動した子プロセスの終了確認を所有する。
 * @trace ERB-IT-002
 * @trace ERB-IT-003
 * @level IT
 * @scope 自己生成した固定子プロセスの取消。実AI・Dockerなし。
 * @boundary 公開された固定診断API。任意Process起動を公開しない。
 */
import assert from "node:assert/strict";
import { createDockerProcessEnvironment } from "../../../docker-isolation/src/docker-cli/environment.ts";
import type { OwnedCommandHandle } from "../../../docker-isolation/src/process/start.ts";
import { startOwnedAttachTerminationFixture } from "../../../docker-isolation/tests/support/probe-process.ts";
import * as homes from "../../src/lifecycle/environment.ts";

/**
 * 観測済みの自己生成PIDについて不存在を確認する。
 * @responsibility ESRCH以外を不存在に畳まない。
 * @trace ERB-IT-002
 * @precondition 固定fixtureが返したPIDだけを渡す。
 * @stimulus PIDへのsignal 0。
 * @observation 存在またはESRCH。
 * @oracle 観測不能は例外。
 * @cleanup N/A: 資源を取得しない。
 * @boundary OS Process観測。
 */
function isPresent(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
    throw error;
  }
}

/**
 * 固定単一Process診断を既存の上位所有Handleへ変換する。
 * @responsibility ready、close、元子不存在を別の事実として保持する。
 * @trace ERB-IT-002
 * @precondition Windows Process制御profileだけで実行する。
 * @stimulus 固定ready_processを開始し取消する。
 * @observation 元Handleと固定元PID。
 * @oracle 元PID不存在と元Handle closeが必要。
 * @cleanup 元Handleの停止をjoinする。
 * @boundary 下位固定診断と上位Controller試験。
 */
export function createOwnedProcessFixture() {
  let attached: ReturnType<
    typeof startOwnedAttachTerminationFixture<"ready_process">
  > | null = null;
  let ids: readonly [number] | null = null;
  let owned: OwnedCommandHandle | null = null;
  return {
    start() {
      assert.equal(attached, null);
      const current = startOwnedAttachTerminationFixture(
        "ready_process",
        createDockerProcessEnvironment(homes.getIsolationSettings()),
      );
      attached = current;
      owned = Object.freeze({
        started: async (timeoutMs: number) =>
          (await bounded(current.started, timeoutMs)) === true,
        wait: (timeoutMs: number) => bounded(current.completion, timeoutMs),
        closed: current.isClosed,
        terminationRequested: () => current.getTerminationRequestCount() > 0,
        terminateAndWait: async (_graceMs: number) =>
          (await current.terminateAndWait()) !== null && current.isClosed(),
      });
      return owned;
    },
    async ready() {
      const startDeadline = Date.now() + 5_000;
      while (!attached) {
        assert.ok(Date.now() < startDeadline, "fixture_start_timeout");
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.equal(await bounded(attached.ready, 5_000), true);
      const deadline = Date.now() + 5_000;
      ids = attached.observedProcessIds();
      while (!ids) {
        assert.ok(Date.now() < deadline, "fixture_pid_observation_timeout");
        await new Promise((resolve) => setTimeout(resolve, 10));
        ids = attached.observedProcessIds();
      }
      assert.ok(ids.every(isPresent));
      return [...ids];
    },
    assertAbsent() {
      assert.ok(ids);
      assert.ok(ids.every((pid) => !isPresent(pid)));
      assert.equal(owned?.closed(), true);
    },
    async dispose() {
      if (!attached) return;
      assert.ok(await attached.terminateAndWait());
      assert.equal(attached.isClosed(), true);
      if (ids) assert.ok(ids.every((pid) => !isPresent(pid)));
    },
  };
}

/**
 * 試験待機を上限付きにし、timeoutをnullとして返す。
 * @responsibility 成功Promiseと期限を混同せずtimerを回収する。
 * @trace ERB-IT-002
 * @precondition 非負の有限期限を渡す。
 * @stimulus 元観測Promiseを待つ。
 * @observation 元結果またはnull。
 * @oracle timeoutは成功ではない。
 * @cleanup timerをfinallyで解除する。
 * @boundary 同一Process内の試験待機。
 */
async function bounded<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
