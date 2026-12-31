/**
 * 遷移の抽出を、束の生成と並べて進める。
 *
 * @responsibility 一つの製品の遷移を別のスレッドで求め、結果か失敗を呼んだ側へ返す。抽出は定義だけを読むので、描画の生成を待たない。スレッドは、呼んだ側のプロセスと一緒に終わる。
 * @trace ARCH-000003
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";
import { must } from "../contracts/must.ts";
import type { Strings } from "../contracts/strings.ts";
import { register } from "../registry/hooks.ts";
import { usageOf } from "../registry/usage.ts";
import {
  bookOf,
  exploredScreens,
  type FlowBook,
  type Shell,
  shellsOf,
} from "./flow.ts";
import { prepare } from "./prepare.ts";

type Target = { root: string; id: string; area: string };
type Part = "frame" | "screens";
/** 動いている抽出。使わずに終えるときは、必ず止める。 */
export type Extraction = {
  book: Promise<FlowBook>;
  stop: () => Promise<unknown>;
};
/** 共通の枠と画面を、別々のスレッドで調べる。枠の結果は、画面の側へ渡して結び付ける。 */
export function extractFlows(target: Target): Extraction {
  const start = (part: Part) =>
      new Worker(new URL(import.meta.url), { workerData: { ...target, part } }),
    answer = <T>(worker: Worker) =>
      new Promise<T>((done, fail) => {
        worker.once("message", done);
        worker.once("error", fail);
        worker.once("exit", (code) =>
          fail(
            Error(
              `${target.id} の遷移の抽出が、結果を返さずに終わった（${code}）`,
            ),
          ),
        );
      }),
    [frame, screens] = [start("frame"), start("screens")],
    book = Promise.all([
      answer<readonly Shell[]>(frame).then((x) => screens.postMessage(x)),
      answer<FlowBook>(screens),
    ]).then(([, made]) => made);
  // 先に束の生成が失敗したときも、待たれない失敗でプロセスを落とさない。理由は、待つ側へ同じものが届く。
  book.catch(() => {});
  return {
    book,
    stop: () => Promise.all([frame.terminate(), screens.terminate()]),
  };
}
if (!isMainThread && parentPort) {
  const port = parentPort,
    { root, id, area, part } = workerData as Target & { part: Part },
    // 描画の生成と、作業用のファイルを取り合わない。
    { modules, product } = prepare(root, id, join(area, `flow-${part}`));
  register(modules);
  const { logical } = (await import(
      "../registry/logical.ts"
    )) as typeof import("../registry/logical.ts"),
    { strings } = (await import(
      pathToFileURL(must(modules["@product/strings"])).href
    )) as { strings: Strings },
    { definitions } = logical,
    from = {
      product,
      definitions,
      usage: usageOf(product, definitions),
      strings,
    };
  if (part === "frame") port.postMessage(shellsOf(from));
  else {
    const shells = new Promise<readonly Shell[]>((done) => {
      port.once("message", done);
    });
    const found = exploredScreens(from);
    port.postMessage(bookOf(from, await shells, found));
  }
}
