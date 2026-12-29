/**
 * @packageDocumentation
 * @responsibility 正式な閲覧画面を実際のブラウザーで開き、描画の確定を待って操作する補助。
 * @trace ERB-ST-052
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域。通信は使わない
 */
import assert from "node:assert/strict";
import { shareBrowser } from "./browser.ts";
import type { Free } from "./official.ts";
/** 同時に開く窓の数。確認の件数が増えても、窓は増やさずに順に進める。 */
const windows = 3;
/** 一つのブラウザーを使い回す確認の場。確認ごとに窓を分け、保存した値も分ける。ページを開くたびに、画面の誤りと通信がないことを確かめる。 */
export function viewing(name: string, viewer: string) {
  const browser = shareBrowser(name);
  let free = windows;
  const waiting: (() => void)[] = [];
  const session = async (body: (at: Free) => Promise<void>): Promise<void> => {
    if (free) free--;
    else await new Promise<void>((r) => waiting.push(r));
    try {
      await visit(body);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
  const visit = async (body: (at: Free) => Promise<void>): Promise<void> => {
    const tab = await browser.tab();
    const run = (fn: Free, ...args: unknown[]): Promise<Free> =>
      tab.run(`(${fn})(...${JSON.stringify(args)})`);
    const paint = () =>
      run(async () => {
        await document.fonts.ready;
        await new Promise((ok) =>
          requestAnimationFrame(() => requestAnimationFrame(ok)),
        );
      });
    const open = async (file = viewer) => {
      const [, path = "", rest = ""] = /^([^?#]*)(.*)$/.exec(file) ?? [];
      await tab.open(path, rest);
      await paint();
      await paint();
      assert.deepEqual([tab.errors, tab.requests], [[], []], file);
    };
    const waitFor = async (fn: Free, ...args: unknown[]) =>
      tab.until(`(${fn})(...${JSON.stringify(args)})`);
    const sel = async (name: string, v: string) => {
      await run(
        (k: string, v: string) => {
          const el = document.querySelector<HTMLSelectElement>(
            `.trialPanel [name=${k}]`,
          );
          if (!el) throw Error(`${k} not found`);
          el.value = v;
          if (el.value !== v) throw Error(`unknown ${v}`);
          el.dispatchEvent(new Event("change", { bubbles: true }));
        },
        name,
        v,
      );
      await paint();
    };
    const press = async (name: string, i = 0) => {
      await run(
        (n: string, i: number) => {
          const b = [
            ...document.querySelectorAll<HTMLElement>(".trialPanel button"),
          ].filter((x) => x.textContent === n)[i];
          if (!b) throw Error(n);
          b.click();
        },
        name,
        i,
      );
      await paint();
    };
    try {
      await body({ tab, run, paint, open, waitFor, sel, press });
    } finally {
      await tab.close();
    }
  };
  return { session, close: browser.close };
}
