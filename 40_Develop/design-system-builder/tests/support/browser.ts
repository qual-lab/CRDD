/**
 * @packageDocumentation
 * @responsibility 出力を実際のブラウザーで動かす試験の補助。通信はすべて遮断し、file: で開く。
 * @trace ERB-ST-050
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { must } from "../../src/contracts/must.ts";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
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
  size: (w: number, h: number) => Promise<void>;
  shot: (file: string) => Promise<void>;
  /** 次に読むページの本文より先に動かす。戻り値を呼ぶと外れる。 */
  inject: (code: string) => Promise<() => Promise<void>>;
  key: (name: string, code: number) => Promise<void>;
  /** 利用者の、動きを減らす設定。 */
  calm: (on: boolean) => Promise<void>;
  errors: string[];
  requests: string[];
  close: () => Promise<void>;
};
export type Browser = {
  tab: (w?: number, h?: number) => Promise<Tab>;
  close: () => Promise<void>;
};
/** profile は、試験ごとの空のフォルダー。終わったら呼ぶ側が消す。 */
export async function launch(profile: string): Promise<Browser> {
  const path = browserPath();
  if (!path) throw Error("ブラウザーがない（CRDD_BROWSER で指定できる）");
  mkdirSync(profile, { recursive: true });
  const p = spawn(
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
      "--hide-scrollbars",
      "about:blank",
    ],
    {
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  const input = p.stdio[3] as NodeJS.WritableStream,
    output = p.stdio[4] as NodeJS.ReadableStream,
    waiting = new Map<
      number,
      { done: (r: Record<string, unknown>) => void; fail: (e: Error) => void }
    >(),
    listeners = new Set<(m: Message) => void>(),
    gone = new Promise<void>((r) => p.once("close", () => r()));
  let seq = 0,
    rest = Buffer.alloc(0);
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
    for (const w of waiting.values()) w.fail(Error("ブラウザーが終了した"));
  });
  const send = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((done, fail) => {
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
    async tab(w = 1440, h = 900) {
      const { targetId } = (await send("Target.createTarget", {
          url: "about:blank",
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
      listeners.add((m) => {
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
      });
      await Promise.all(
        ["Page.enable", "Runtime.enable", "Network.enable"].map((m) => call(m)),
      );
      const size = async (width: number, height: number) => {
        await call("Emulation.setDeviceMetricsOverride", {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: false,
        });
      };
      await size(w, h);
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
        async calm(on) {
          await call("Emulation.setEmulatedMedia", {
            features: [
              { name: "prefers-reduced-motion", value: on ? "reduce" : "" },
            ],
          });
        },
        async key(name, code) {
          for (const type of ["keyDown", "keyUp"])
            await call("Input.dispatchKeyEvent", {
              type,
              key: name,
              code: name,
              windowsVirtualKeyCode: code,
              // 標準の操作の要素は、文字を伴う Enter だけを押したこととして扱う。
              ...(name === "Enter" ? { text: "\r" } : {}),
            });
        },
        async close() {
          await send("Target.closeTarget", { targetId });
        },
      };
    },
    async close() {
      await send("Browser.close").catch(() => {});
      const ended = () =>
        Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]);
      await ended();
      // 終わる前に消すと、ブラウザーが使用中のファイルで失敗する。
      if (p.exitCode === null) {
        p.kill();
        await ended();
      }
      rmSync(profile, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      });
    },
  };
}
