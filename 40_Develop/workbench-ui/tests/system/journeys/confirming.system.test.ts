/**
 * @packageDocumentation
 * @responsibility 利用者の登録と取消・外部への送信・ステージの解除と置換の確認を実際に操作し、取消と Esc で何も変わらず入力が残ること、二度押しても一度だけ進むこと、確定した後の続きを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの利用者管理・外部送信・ソース管理の見本
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import {
  clean,
  repository,
} from "../../../../design-system-builder/tests/support/area.ts";
import {
  browserPath,
  shareBrowser,
} from "../../../../design-system-builder/tests/support/browser.ts";
import { operating } from "../../ui/support/operate.ts";

describe("確認に答えるまでと、答えた後", {
  concurrency: 3,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("confirming-profile");
  after(async () => {
    await browser.close();
    clean();
  });
  const opened = operating(browser, join(repository, "04_UI/Design_System"));
  type Opened = Awaited<ReturnType<typeof opened>>;
  const has = async (t: Opened, x: string) =>
      (await t.run<string>("h.text()")).includes(x),
    /** 入力欄の値。取消の後に、書いた内容が残ることを見る。 */
    inputs = (t: Opened) =>
      t.run<string>(
        "[...document.querySelectorAll('input,textarea')].filter(e=>e.checkVisibility()).map(e=>e.value+(e.checked??'')).join('|')",
      );
  /** 名前・見本・確認までの操作・確認を出す操作・確認の全文・確定する操作・確定した後の見え方。 */
  const cases: readonly {
    name: string;
    screen: string;
    state?: string;
    until: readonly (readonly [string, ...string[]])[];
    ask: string;
    text: string;
    confirm: string;
    result: (t: Opened) => Promise<void>;
  }[] = [
    {
      name: "管理担当の登録",
      screen: "SCR-000032",
      until: [
        ["press", "利用者を登録"],
        ["type", "表示名", "新しい人"],
        ["type", "Google アカウント", "new@example.com"],
        ["pick", "開発者"],
        ["row", "管理担当"],
      ],
      ask: "登録する",
      text: "新しい人",
      confirm: "登録する",
      result: async (t) => {
        // 見本は、この入力への応答を持たない。頼んだ内容を一度だけ示し、入力を残す。
        const told = (await t.run<string[]>("h.told()")).filter((m) =>
          m.includes("executeUsers"),
        );
        assert.equal(told.length, 1);
        assert.ok(
          told[0]?.includes(
            '{"do":"register","name":"新しい人","address":"new@example.com","role":"Manager"}',
          ),
          told[0],
        );
        assert.match(await inputs(t), /新しい人.*new@example\.com/);
      },
    },
    {
      name: "初回ログイン前の登録の取消",
      screen: "SCR-000032",
      until: [
        ["press", "AK"],
        ["press", "登録とログイン"],
      ],
      ask: "登録を取り消す",
      text: "Aki",
      confirm: "登録を取り消す",
      result: async (t) => {
        assert.ok(await has(t, "7 / 7 件"), "一人だけ減る");
        assert.ok(!(await has(t, "aki@example.com")));
      },
    },
    {
      name: "外部への送信",
      screen: "SCR-000050",
      until: [],
      ask: "外部へ送る",
      text: "社外レビューの窓口 へ送りますか 送る内容：性能の計測結果、実行の記録。送り先での保持：30日。送った後は取り消せません。 キャンセル 外部へ送る",
      confirm: "外部へ送る",
      result: async (t) => {
        await assert.rejects(
          t.act("press", "外部へ送る"),
          "送った後は、もう一度は送れない",
        );
        assert.equal(
          (await t.run<string>("h.text()")).split("依頼 R-").length - 1,
          1,
          "送った依頼は一件だけ",
        );
      },
    },
    {
      name: "ステージの解除",
      screen: "SCR-000021",
      state: "tree",
      until: [["press", "M変更変更src/diff/render.ts"]],
      ask: "− ステージ解除",
      text: "ステージを解除しますか？ 1件：src/diff/render.ts。src/diff/render.ts のステージだけの編集は失われます。作業中の内容は残ります。 キャンセル ステージ解除",
      confirm: "ステージ解除",
      result: async (t) => {
        assert.ok(await has(t, "/ 8 件選択"), "一件だけ減る");
      },
    },
    {
      name: "ステージの置換",
      screen: "SCR-000021",
      state: "tree",
      until: [],
      ask: "＋ ステージ",
      text: "ステージ済みの内容を置き換えますか？ 1件：src/diff/render.ts。src/diff/render.ts のステージだけの編集は失われます。作業中の内容は残ります。 キャンセル 置き換える",
      confirm: "置き換える",
      result: async (t) => {
        assert.ok(await has(t, "/ 9 件選択"), "未ステージが一件だけ減る");
        assert.ok(!(await has(t, "/ 10 件選択")), "置き換える前の数が残る");
      },
    },
  ];
  for (const x of cases)
    test(`${x.name}：取消と、Esc が起こす閉じる要求では何も変えず、二度押しても一度だけ進む`, async () => {
      const t = await opened(
        `Screens/${x.screen}/index.html`,
        `?mode=preview&brand=crdd&theme=default${x.state ? `&state=${x.state}` : ""}`,
      );
      for (const [kind, ...args] of x.until) await t.act(kind, ...args);
      const seen = async () => [
          await t.run<string>("h.text()"),
          await inputs(t),
        ],
        kept = await seen();
      for (const stop of ["answer", "escape"]) {
        await t.act("press", x.ask);
        const asked = await t.asked();
        assert.ok(asked.includes(x.text), asked);
        await t.act(stop, ...(stop === "answer" ? ["キャンセル"] : []));
        assert.equal(await t.asked(), "", stop);
        assert.deepEqual(await seen(), kept, stop);
        assert.ok(
          (await t.run<string>("h.focus()")).includes(x.ask),
          `${stop} の後の焦点`,
        );
      }
      await t.act("press", x.ask);
      await t.act("twice", x.confirm);
      assert.equal(await t.asked(), "");
      await x.result(t);
      assert.deepEqual([t.errors, t.requests], [[], []]);
    });
});
