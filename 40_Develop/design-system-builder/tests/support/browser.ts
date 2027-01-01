/**
 * @packageDocumentation
 * @responsibility 出力を実際のブラウザーで動かす試験の補助。通信はすべて遮断し、file: で開く。
 * @trace ERB-ST-050
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { must } from "../../src/contracts/must.ts";
import { area, inUse } from "./area.ts";
import { enter } from "./slots.ts";
type Message = {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  sessionId?: string;
  result?: Record<string, unknown>;
  error?: { message: string };
};
const places = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/microsoft-edge",
];
export const browserPath = (): string | undefined =>
  [process.env.CRDD_BROWSER, ...places].find((p) => p && existsSync(p));
export type Tab = {
  open: (file: string, after?: string) => Promise<void>;
  run: <T>(code: string, frame?: string) => Promise<T>;
  until: (code: string, frame?: string, limit?: number) => Promise<void>;
  /** ratio は、CSS の 1px に当てる画素数。 */
  size: (w: number, h: number, ratio?: number) => Promise<void>;
  shot: (file: string) => Promise<void>;
  /** 次に読むページの本文より先に動かす。戻り値を呼ぶと外れる。 */
  inject: (code: string) => Promise<() => Promise<void>>;
  key: (name: string, code: number) => Promise<void>;
  /** キーを、押すときと離すときに分けて送る。 */
  press: (
    type: "keyDown" | "keyUp",
    name: string,
    code: number,
  ) => Promise<void>;
  /** マウス・ホイール・指の入力。 */
  input: (kind: "Mouse" | "Touch", event: object) => Promise<void>;
  /** 利用者の、動きを減らす設定。 */
  calm: (on: boolean) => Promise<void>;
  /** 配色を環境が決める表示（強制配色）にする。 */
  forced: (on: boolean) => Promise<void>;
  errors: string[];
  requests: string[];
  close: () => Promise<void>;
};
export type Browser = {
  tab: (w?: number, h?: number) => Promise<Tab>;
  pid: number;
  /** 終わりの要求から limit ミリ秒で強制終了へ移る。強制終了の後は、OS が片付けるまで待つ。 */
  close: (limit?: number) => Promise<void>;
};
/** 強制終了から、OS がプロセスを片付けるまでの期限（ミリ秒）。混んでいる機器では数秒を超えるため、止まったと言い切れる長さにする。 */
const reaped = 60_000;
/** 期限まで待つ。先に終わったら、時計を残さない。 */
async function within(limit: number, work: Promise<unknown>): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    work,
    new Promise((r) => {
      timer = setTimeout(r, limit);
    }),
  ]);
  clearTimeout(timer);
}
/** profile は、試験ごとの空のフォルダー。close が、プロセスの終わりを確かめてから消す。 */
export async function launch(profile: string): Promise<Browser> {
  const path = browserPath();
  if (!path) throw Error("ブラウザーがない（CRDD_BROWSER で指定できる）");
  const leave = await enter("browser");
  let p: ChildProcess;
  try {
    mkdirSync(profile, { recursive: true });
    p = spawn(
      path,
      [
        "--headless=new",
        "--remote-debugging-pipe",
        `--user-data-dir=${profile}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-sync",
        "--host-resolver-rules=MAP * ~NOTFOUND",
        "--force-device-scale-factor=1",
        // 窓を並べて使うため、前に出ていない窓の描画とタイマーを間引かせない。
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--disable-background-timer-throttling",
        "--hide-scrollbars",
        "about:blank",
      ],
      {
        stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
        windowsHide: true,
      },
    );
  } catch (e) {
    // 起動そのものを断られたら、終わりの通知は来ない。
    await leave();
    throw e;
  }
  const input = p.stdio[3] as NodeJS.WritableStream,
    output = p.stdio[4] as NodeJS.ReadableStream,
    waiting = new Map<
      number,
      { done: (r: Record<string, unknown>) => void; fail: (e: Error) => void }
    >(),
    listeners = new Set<(m: Message) => void>(),
    // 本体の終わり。入出力の後始末は、遅れて手を離す子プロセスを待つため、判定に使わない。
    gone = new Promise<void>((r) => {
      p.once("exit", () => r());
      // 起動できなかったときは、終わりの通知が来ない。番号があれば、止める要求の失敗で、まだ動いている。
      p.on("error", () => {
        if (p.pid === undefined) r();
      });
    });
  let seq = 0,
    ended: Error | undefined,
    rest = Buffer.alloc(0);
  const stop = () => p.kill();
  inUse.add(profile);
  // 試験のプロセスが先に落ちても、ブラウザーを残さない。
  process.once("exit", stop);
  // 起動の失敗と、終わった後の書込みは、待っている要求の失敗として伝える。
  p.on("error", (e) => {
    if (p.pid === undefined) ended = e;
  });
  input.on("error", () => {});
  output.on("data", (x: Buffer) => {
    rest = Buffer.concat([rest, x]);
    for (let at = rest.indexOf(0); at >= 0; at = rest.indexOf(0)) {
      const m = JSON.parse(rest.subarray(0, at).toString("utf8")) as Message;
      rest = rest.subarray(at + 1);
      const w = m.id === undefined ? undefined : waiting.get(m.id);
      if (w) {
        waiting.delete(must(m.id));
        if (m.error) w.fail(Error(m.error.message));
        else w.done(m.result ?? {});
      } else for (const f of listeners) f(m);
    }
  });
  void gone.then(() => {
    ended ??= Error("ブラウザーが終了した");
    inUse.delete(profile);
    process.off("exit", stop);
    void leave();
    for (const w of waiting.values()) w.fail(ended);
    waiting.clear();
  });
  const send = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((done, fail) => {
      if (ended) {
        fail(ended);
        return;
      }
      const id = ++seq;
      waiting.set(id, { done, fail });
      input.write(
        `${JSON.stringify({
          id,
          method,
          params,
          ...(sessionId ? { sessionId } : {}),
        })}\0`,
      );
    });
  return {
    pid: p.pid ?? 0,
    async tab(w = 1440, h = 900) {
      // 保存した値（localStorage など）を、ほかの窓と分ける。
      const { browserContextId } = (await send(
          "Target.createBrowserContext",
        )) as { browserContextId: string },
        { targetId } = (await send("Target.createTarget", {
          url: "about:blank",
          browserContextId,
          // 背面のタブは描画されず、寸法の通知や描画の待ちが届かないため、別の窓で開く。
          newWindow: true,
        })) as { targetId: string },
        { sessionId } = (await send("Target.attachToTarget", {
          targetId,
          flatten: true,
        })) as { sessionId: string };
      const call = (m: string, o: object = {}) => send(m, o, sessionId),
        errors: string[] = [],
        requests: string[] = [],
        contexts = new Map<number, string>(),
        urls = new Map<string, string>();
      const listen = (m: Message) => {
        if (m.sessionId !== sessionId) return;
        // biome-ignore lint/suspicious/noExplicitAny: 外部の JSON の形は、読んだ後の検査で確かめる
        const q = m.params as Record<string, any>;
        if (
          m.method === "Runtime.executionContextCreated" &&
          q.context.auxData?.isDefault
        )
          contexts.set(q.context.id, q.context.auxData.frameId);
        if (m.method === "Runtime.executionContextDestroyed")
          contexts.delete(q.executionContextId);
        if (m.method === "Runtime.executionContextsCleared") contexts.clear();
        if (m.method === "Runtime.exceptionThrown") {
          const d = q.exceptionDetails,
            at = d.stackTrace?.callFrames[0] ?? d;
          errors.push(
            (d.exception?.description ?? d.text) +
              " (" +
              (at.url ?? "") +
              ":" +
              (at.lineNumber + 1) +
              ":" +
              (at.columnNumber + 1) +
              ")",
          );
        }
        if (m.method === "Runtime.consoleAPICalled" && q.type === "error")
          errors.push(
            // biome-ignore lint/suspicious/noExplicitAny: 外部の JSON の形は、読んだ後の検査で確かめる
            q.args.map((a: any) => a.value ?? a.description).join(" "),
          );
        if (m.method === "Network.requestWillBeSent")
          urls.set(q.requestId, q.request.url);
        if (
          m.method === "Network.requestWillBeSent" &&
          !/^(?:file|data|blob|about):/.test(q.request.url)
        )
          requests.push(q.request.url);
        if (
          m.method === "Network.loadingFailed" &&
          q.type !== "Ping" &&
          !q.canceled
        )
          errors.push(
            "読み込みの失敗 " +
              (urls.get(q.requestId) ?? q.type) +
              " " +
              q.errorText,
          );
      };
      listeners.add(listen);
      await Promise.all(
        ["Page.enable", "Runtime.enable", "Network.enable"].map((m) => call(m)),
      );
      const size = async (width: number, height: number, ratio = 1) => {
        await call("Emulation.setDeviceMetricsOverride", {
          width,
          height,
          deviceScaleFactor: ratio,
          mobile: false,
        });
      };
      await size(w, h);
      // どの窓も、利用者が使っている窓として焦点を持つ。
      await call("Emulation.setFocusEmulationEnabled", { enabled: true });
      /** frame を渡すと、アドレスにその文字を含む枠の中で動かす（表示中の枠を優先する）。 */
      const contextOf = async (frame: string) => {
        const { frameTree } = (await call("Page.getFrameTree")) as {
            // biome-ignore lint/suspicious/noExplicitAny: 外部の JSON の形は、読んだ後の検査で確かめる
            frameTree: any;
          },
          found: string[] = [];
        // biome-ignore lint/suspicious/noExplicitAny: 外部の JSON の形は、読んだ後の検査で確かめる
        const walk = (t: any) => {
          if (t.frame.url.includes(frame) && t.frame.id !== frameTree.frame.id)
            found.push(t.frame.id);
          for (const c of t.childFrames ?? []) walk(c);
        };
        walk(frameTree);
        return [...contexts].find(([, f]) => f === found.at(-1))?.[0];
      };
      const run = async <T>(code: string, frame?: string): Promise<T> => {
        const contextId =
          frame === undefined ? undefined : await contextOf(frame);
        if (frame !== undefined && contextId === undefined)
          throw Error(`枠がない ${frame}`);
        const r = (await call("Runtime.evaluate", {
          expression: code,
          awaitPromise: true,
          returnByValue: true,
          userGesture: true,
          ...(contextId === undefined ? {} : { contextId }),
          // biome-ignore lint/suspicious/noExplicitAny: 外部の JSON の形は、読んだ後の検査で確かめる
        })) as { result: { value: T }; exceptionDetails?: any };
        if (r.exceptionDetails)
          throw Error(
            (r.exceptionDetails.exception?.description ??
              r.exceptionDetails.text) +
              "\n" +
              code.slice(0, 300),
          );
        return r.result.value;
      };
      const until = async (code: string, frame?: string, limit = 10000) => {
        const end = Date.now() + limit;
        let last = "";
        for (;;) {
          try {
            if (await run<boolean>(`!!(${code})`, frame)) return;
          } catch (e) {
            last = (e as Error).message;
          }
          if (Date.now() > end)
            throw Error(
              "待ち切れない " +
                (frame ?? "") +
                " " +
                code +
                " " +
                last +
                " " +
                errors.slice(0, 3).join(" ｜ "),
            );
          await new Promise((r) => setTimeout(r, 25));
        }
      };
      const press: Tab["press"] = async (type, name, code) => {
        await call("Input.dispatchKeyEvent", {
          type,
          key: name,
          code: name === " " ? "Space" : name,
          windowsVirtualKeyCode: code,
          // 標準の操作の要素は、文字を伴う Enter だけを押したこととして扱う。
          ...(type === "keyDown" && name === "Enter" ? { text: "\r" } : {}),
        });
      };
      return {
        run,
        until,
        size,
        errors,
        requests,
        async open(file, after = "") {
          // 同じページの見出し違いでも読み直すため、一度空のページへ移る。
          for (const url of ["about:blank", pathToFileURL(file).href + after]) {
            let end = () => {};
            const loaded = new Promise<void>((done, fail) => {
              const f = (m: Message) => {
                  if (
                    m.sessionId === sessionId &&
                    m.method === "Page.loadEventFired"
                  ) {
                    end();
                    done();
                  }
                },
                timer = setTimeout(() => {
                  end();
                  fail(Error(`読み込みが終わらない ${url}`));
                }, 15000);
              end = () => {
                listeners.delete(f);
                clearTimeout(timer);
              };
              listeners.add(f);
            });
            await call("Page.navigate", { url });
            await loaded;
            if (url === "about:blank") {
              errors.length = 0;
              requests.length = 0;
              // 前のページの中身を、次のページを読む前に回収する。任せると、開いたページの数だけ一つの描画プロセスにたまる。
              await call("HeapProfiler.collectGarbage");
            }
          }
        },
        async shot(file) {
          const { data } = (await call("Page.captureScreenshot", {
            format: "png",
          })) as { data: string };
          mkdirSync(join(file, ".."), { recursive: true });
          writeFileSync(file, Buffer.from(data, "base64"));
        },
        async inject(source) {
          const { identifier } = await call(
            "Page.addScriptToEvaluateOnNewDocument",
            { source },
          );
          return async () => {
            await call("Page.removeScriptToEvaluateOnNewDocument", {
              identifier,
            });
          };
        },
        async input(kind, event) {
          await call(`Input.dispatch${kind}Event`, event);
        },
        async calm(on) {
          await call("Emulation.setEmulatedMedia", {
            features: [
              { name: "prefers-reduced-motion", value: on ? "reduce" : "" },
            ],
          });
        },
        async forced(on) {
          await call("Emulation.setEmulatedMedia", {
            features: [{ name: "forced-colors", value: on ? "active" : "" }],
          });
        },
        press,
        async key(name, code) {
          for (const type of ["keyDown", "keyUp"] as const)
            await press(type, name, code);
        },
        async close() {
          listeners.delete(listen);
          // 窓と、保存した値を、まとめて消す。
          await send("Target.disposeBrowserContext", { browserContextId });
        },
      };
    },
    async close(limit = 5000) {
      // 応答のないブラウザーも、期限までに必ず終わらせる。
      void send("Browser.close").catch(() => {});
      await within(limit, gone);
      if (inUse.has(profile)) {
        p.kill("SIGKILL");
        await within(reaped, gone);
      }
      if (inUse.has(profile))
        throw Error(
          `ブラウザーの終わりを確かめられない。使用中のファイルを壊さないよう残す pid ${p.pid} ${profile}`,
        );
      // 描画などの子プロセスは、本体より少し遅れて手を離す。消せなくても試験の判定は変えず、試験の終わりにもう一度消す。
      await rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      }).catch((e: Error) =>
        process.stderr.write(`まだ消せない ${profile} ${e.message}\n`),
      );
    },
  };
}
/**
 * 試験ファイルの中で使い回す、一つのブラウザー。試験は窓（tab）を分けて使い、終わりに自分の窓を閉じる。
 * 最初の窓を開くまで起動しない。先に起動すると、生成を待つ間もブラウザーの枠を使う。
 */
export function shareBrowser(name: string): {
  tab: Browser["tab"];
  close: () => Promise<void>;
} {
  let opened: Promise<Browser> | undefined;
  return {
    tab: async (w, h) => {
      opened ??= launch(join(area(name), "p"));
      return (await opened).tab(w, h);
    },
    close: async () => {
      await (await opened?.catch(() => undefined))?.close();
    },
  };
}
