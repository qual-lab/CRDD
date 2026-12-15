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
import { spawn } from "node:child_process";

/**
 * 固定試験子の終了観測。Docker IsolationのCommand結果と同じ非秘密fieldだけを持つ。
 * @responsibility 終了値と出力超過を、成功やProcess不存在と混同せず搬送する。
 * @trace ERB-IT-002
 * @shape status、signal、stdout、stderr、outputExceeded。
 * @invariant 未観測は呼出し元でnullとして扱う。
 * @boundary 試験子Processの終了観測。
 */
type FixtureExecution = Readonly<{
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  outputExceeded: boolean;
}>;

/**
 * 上位Controllerへ渡す所有Handle。Docker Isolationの所有Handleと同じ操作だけを持つ。
 * @responsibility 開始、待機、close、取消要求と終了待機を別の観測として保持する。
 * @trace ERB-IT-002
 * @shape started、wait、closed、terminationRequested、terminateAndWait。
 * @invariant 取消要求の発行を終了観測へ読み替えない。
 * @boundary 試験子Processと上位Controller試験。
 */
export type FixtureOwnedHandle = Readonly<{
  started: (timeoutMs: number) => Promise<boolean>;
  wait: (timeoutMs: number) => Promise<FixtureExecution | null>;
  closed: () => boolean;
  terminationRequested: () => boolean;
  terminateAndWait: (graceMs: number) => Promise<boolean>;
}>;

const READY_LINE = "crdd-owned-attach-ready";
const READY_SOURCE = String.raw`process.stdout.write("crdd-owned-attach-ready\n"+JSON.stringify([process.pid])+"\n");setInterval(()=>undefined,1000);setTimeout(()=>process.exit(99),30000);`;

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
 * @precondition Host Process profileだけで実行する。
 * @stimulus 固定ready_processを開始し取消する。
 * @observation 元Handleと固定元PID。
 * @oracle 元PID不存在と元Handle closeが必要。
 * @cleanup 元Handleの停止をjoinする。
 * @boundary 下位固定診断と上位Controller試験。
 */
export function createOwnedProcessFixture() {
  let attached: ReturnType<typeof startReadyProcess> | null = null;
  let ids: readonly [number] | null = null;
  let owned: FixtureOwnedHandle | null = null;
  return {
    start() {
      assert.equal(attached, null);
      const current = startReadyProcess();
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
 * 固定の試験子を一つ起動し、ready・PID・終了を観測する。
 * @responsibility 子の開始、ready行、PID行、終了とcloseを独立に保持する。
 * @trace ERB-IT-002
 * @precondition 固定Scriptだけを実行し、呼出し元から本文を受け取らない。
 * @stimulus Node実行物で固定Scriptを起動する。
 * @observation started、ready、PID、終了値、close、取消要求回数。
 * @oracle 出力形の不一致はPID未観測として扱う。
 * @cleanup terminateAndWaitで子を停止しcloseを待つ。
 * @boundary 試験自身が起動した単一子Process。Docker・AIを使わない。
 */
function startReadyProcess() {
  const child = spawn(process.execPath, ["-e", READY_SOURCE], {
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    shell: false,
  });
  let stdout = Buffer.alloc(0);
  let stderr = Buffer.alloc(0);
  let outputExceeded = false;
  let observed: readonly [number] | null = null;
  let invalid = false;
  let closed = false;
  let terminationRequests = 0;
  let termination: Promise<FixtureExecution | null> | null = null;
  let settleReady: (value: boolean) => void = () => undefined;
  const ready = new Promise<boolean>((resolve) => {
    settleReady = resolve;
  });
  const started = new Promise<boolean>((resolve) => {
    child.once("spawn", () => resolve(true));
    child.once("error", () => resolve(false));
  });
  child.stdout.on("data", (value: Buffer) => {
    if (stdout.byteLength + value.byteLength > 64 * 1024) {
      outputExceeded = true;
      return;
    }
    stdout = Buffer.concat([stdout, value]);
    if (invalid || observed) return;
    const lines = stdout.toString("utf8").split("\n");
    if (lines[0] === READY_LINE) settleReady(true);
    if (lines.length < 3) return;
    if (lines.length !== 3 || lines[0] !== READY_LINE || lines[2] !== "") {
      invalid = true;
      return;
    }
    try {
      const values: unknown = JSON.parse(lines[1] ?? "");
      if (
        !Array.isArray(values) ||
        values.length !== 1 ||
        !values.every((id) => Number.isSafeInteger(id) && id > 0)
      )
        throw new Error("fixture_pid_tuple_invalid");
      observed = Object.freeze([values[0]]) as readonly [number];
    } catch {
      invalid = true;
    }
  });
  child.stderr.on("data", (value: Buffer) => {
    if (stderr.byteLength + value.byteLength > 64 * 1024) {
      outputExceeded = true;
      return;
    }
    stderr = Buffer.concat([stderr, value]);
  });
  const completion = new Promise<FixtureExecution>((resolve) => {
    child.once("close", (status, signal) => {
      closed = true;
      settleReady(false);
      resolve(
        Object.freeze({
          status,
          signal,
          stdout: stdout.toString("utf8"),
          stderr: stderr.toString("utf8"),
          outputExceeded,
        }),
      );
    });
  });
  return Object.freeze({
    started,
    ready,
    completion,
    terminateAndWait: () => {
      if (termination) return termination;
      terminationRequests += 1;
      if (!closed) child.kill();
      termination = bounded(completion, 5_000);
      return termination;
    },
    isClosed: () => closed,
    getTerminationRequestCount: () => terminationRequests,
    observedProcessIds: () => observed,
  });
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
