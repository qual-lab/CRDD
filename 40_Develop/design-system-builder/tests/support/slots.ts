/**
 * @packageDocumentation
 * @responsibility 試験全体で同時に動かす数の枠。どのプロセスから使っても同じ枠を数え、使っているプロセスが落ちれば、OS が枠を空ける。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備
 * @boundary 同じ機器の中の名前付きの待受けだけを使う。中身のある通信はせず、ファイルも残さない
 */
import { createServer, type Socket } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
/**
 * 枠の数。試験・画面・部品・テーマがいくつに増えても、同時に動く数はここから増えない。
 * browser はブラウザーの本体、child は生成・型検査などの子プロセス（一つの呼び出しが中で動かす子は数えない）、suite は試験の実行そのもの。
 * product は、child のうち実物の定義の生成。画面が増えるほど一件が重くなるため、同時の数を別に抑える。
 */
export const limits = {
  browser: Number(process.env.DSB_BROWSERS ?? 2),
  child: Number(process.env.DSB_CHILDREN ?? 4),
  product: Number(process.env.DSB_PRODUCTS ?? 2),
  suite: 1,
} as const;
export type Kind = keyof typeof limits;
/** 枠を返す。cut は、枠を持ったまま、つないだ相手だけを切り、その後の接続も断る。 */
export type Release = (() => Promise<void>) & { cut: () => void };
/** 待受けの場所。終わったプロセスの分が残らないものだけを使う。 */
export function place(kind: Kind, n: number) {
  // DSB_SLOTS は、この枠そのものの試験が、外側の実行と枠を分けるために付ける。
  const apart = process.env.DSB_SLOTS ?? "",
    name = `crdd-design-system-builder-test${apart}-${kind}-${n}`;
  if (process.platform === "win32") return { path: `\\\\.\\pipe\\${name}` };
  if (process.platform === "linux") return { path: `\0${name}` };
  // 名前を付けられない OS では、番号で分ける。
  const shift = apart
    ? 1 + [...apart].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 199, 7)
    : 0;
  return {
    host: "127.0.0.1",
    port: 32_310 + shift * 100 + Object.keys(limits).indexOf(kind) * 20 + n,
  };
}
/** 一つの枠を取る。使用中なら undefined。 */
function take(kind: Kind, n: number): Promise<Release | undefined> {
  return new Promise((done, fail) => {
    const open = new Set<Socket>();
    let closed = false;
    const cut = () => {
        closed = true;
        for (const c of open) c.destroy();
      },
      s = createServer((c) => {
        // つないだ側は、切れたことで、枠の持ち主が終わったと知る。
        open.add(c);
        c.unref();
        c.on("error", () => {});
        c.once("close", () => open.delete(c));
        if (closed) c.destroy();
      });
    s.once("error", (e: NodeJS.ErrnoException) =>
      e.code === "EADDRINUSE" ? done(undefined) : fail(e),
    );
    s.listen(place(kind, n), () => {
      // 枠を返し忘れても、プロセスの終わりを妨げない。
      s.unref();
      const release = () =>
        new Promise<void>((r) => {
          s.close(() => r());
          cut();
        });
      done(Object.assign(release, { cut }));
    });
  });
}
/** 空いている枠を、待たずに一つ取る。 */
export async function tryEnter(kind: Kind): Promise<Release | undefined> {
  const most = limits[kind];
  if (!Number.isInteger(most) || most < 1)
    throw Error(`枠の数は1以上の整数で指定する ${kind} ${most}`);
  for (let n = 0; n < most; n++) {
    const release = await take(kind, n);
    if (release) return release;
  }
  return;
}
/** プロセスの中では、先に頼んだ順に待つ。 */
const last = new Map<Kind, Promise<unknown>>();
/** 枠が空くまで待って、一つ取る。使い終えたら、戻り値を呼んで返す。 */
export function enter(kind: Kind): Promise<Release> {
  const mine = (last.get(kind) ?? Promise.resolve()).then(async () => {
    for (;;) {
      const release = await tryEnter(kind);
      if (release) return release;
      await wait(50);
    }
  });
  last.set(
    kind,
    mine.catch(() => {}),
  );
  return mine;
}
/** 枠の中で動かす。成功でも失敗でも、枠を返す。 */
export async function inSlot<T>(kind: Kind, work: () => Promise<T>) {
  const release = await enter(kind);
  try {
    return await work();
  } finally {
    await release();
  }
}
