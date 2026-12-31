/**
 * 子プロセスの起動と停止。
 *
 * @responsibility 終わりを見届けてから返る。中止したときは止め、終わりを確かめられなければ、起動の失敗と区別して伝える。
 * @trace ARCH-000003
 */
import { spawn } from "node:child_process";

/** 止めたが、終わったことを確かめられない子プロセス。使っている作業領域は消せない。 */
export class Unended extends Error {
  readonly pid: number;
  readonly started: number;
  constructor(pid: number, started: number, reason: string) {
    super(`子プロセス ${pid} の終わりを確かめられない${reason}`);
    this.pid = pid;
    this.started = started;
  }
}
/** 製品の生成の失敗の書き出し。子が書き、親は、子が理由を伝えたかを見分ける。 */
export const failed = (id: string): string => `${id} の生成に失敗：`;
/** 止めた後、終わりを待つ長さと、止め直す間隔（ミリ秒）。 */
const patience = 15_000,
  again = 1000;
/** Node の子プロセスを動かし、終了値と、標準エラーの内容（show なら、そのまま表示して空）を返す。標準出力は、keep を付けたときだけ読む。 */
export function runNode(
  args: readonly string[],
  {
    signal,
    show = false,
    keep = false,
  }: { signal?: AbortSignal; show?: boolean; keep?: boolean } = {},
): Promise<{ code: number; error: string; out: string }> {
  return new Promise((done, fail) => {
    signal?.throwIfAborted();
    const started = Date.now(),
      p = spawn(process.execPath, args, {
        stdio: show ? "inherit" : ["ignore", keep ? "pipe" : "ignore", "pipe"],
        windowsHide: true,
      }),
      errors: Buffer[] = [],
      said: Buffer[] = [];
    let refused = "",
      timer: NodeJS.Timeout | undefined;
    const settle = (end: () => void) => {
        clearInterval(timer);
        signal?.removeEventListener("abort", stop);
        end();
      },
      stop = () => {
        const until = Date.now() + patience,
          ask = () =>
            p.kill(Date.now() - until > -patience / 2 ? "SIGKILL" : "SIGTERM");
        ask();
        timer = setInterval(() => {
          if (Date.now() < until) {
            ask();
            return;
          }
          // 終わらない子に、呼んだ側の終わりまで待たせない。
          p.unref();
          p.stdout?.destroy();
          p.stderr?.destroy();
          settle(() =>
            fail(
              new Unended(
                p.pid ?? 0,
                started,
                refused && `（止める要求の失敗 ${refused}）`,
              ),
            ),
          );
        }, again);
      };
    signal?.addEventListener("abort", stop, { once: true });
    p.stdout?.on("data", (x: Buffer) => said.push(x));
    p.stderr?.on("data", (x: Buffer) => errors.push(x));
    p.on("error", (e) => {
      // 番号がなければ、起動していない。あれば、止める要求の失敗で、子はまだ動いている。
      if (p.pid === undefined) settle(() => fail(e));
      else refused = e.message;
    });
    p.once("close", (code) =>
      settle(() =>
        done({
          code: code ?? 1,
          error: Buffer.concat(errors).toString("utf8").trim(),
          out: Buffer.concat(said).toString("utf8").trim(),
        }),
      ),
    );
  });
}
