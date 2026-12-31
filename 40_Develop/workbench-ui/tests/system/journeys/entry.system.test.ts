/**
 * @packageDocumentation
 * @responsibility ログインから、利用開始・連携・ソース管理・プロフィールの開閉・作業先の変更・ログアウトまでを実際に操作し、段階ごとに出す範囲と、入力・焦点・確認の扱いを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの UI-000021 と SCR-000022・SCR-000023・SCR-000034 の見本
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する。応答は見本の例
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

const at = (id: string) => `Screens/${id}/index.html`,
  whole = "?mode=preview&brand=crdd&theme=default",
  work = `${whole}&state=tree`,
  message = "コミットメッセージ";
describe("入口・利用開始・通常の利用", {
  concurrency: 3,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("entry-profile"),
    start = operating(browser, join(repository, "04_UI/Design_System"));
  after(async () => {
    await browser.close();
    clean();
  });
  const opened = async (page: string, query: string, width = 1440) => {
    const t = await start(page, query, undefined, width),
      now = () =>
        t.run<{ title: string; frame: string; draft?: string }>(
          "({title:[...document.querySelectorAll('h1,h2')].filter(e=>e.checkVisibility()&&!e.closest('dialog')).map(e=>e.textContent).join('/'),frame:[...document.querySelectorAll('header,nav')].map(e=>e.innerText.replace(/\\s+/g,' ')).join(' '),draft:document.querySelector('textarea')?.value})",
        );
    return Object.assign(t, {
      now,
      title: async () => (await now()).title.split("/")[0],
      press: async (...names: string[]) => {
        for (const n of names) await t.act("press", n);
      },
      focus: () => t.run<string>("h.focus()"),
      text: () => t.run<string>("h.text()"),
    });
  };
  /** 焦点が、帯やメニューではなく、主領域の中にある。 */
  const inside = async (t: { run: <T>(x: string) => Promise<T> }) =>
    assert.equal(
      await t.run(
        "(()=>{const e=document.activeElement;return e!==document.body&&!e.closest('header,nav')&&!!e.closest('section,main')})()",
      ),
      true,
      "焦点は主領域の中",
    );
  const clear = (t: { errors: unknown; requests: unknown }) =>
    assert.deepEqual([t.errors, t.requests], [[], []]);

  for (const width of [1440, 390])
    test(`幅${width}pxで、ログインから連携・再照会を経てソース管理へ進み、プロフィールを開閉しても入力が残る`, async () => {
      const t = await opened(at("SCR-000022"), whole, width),
        wide = width > 880,
        go = async (n: string) => {
          if (wide) return t.press(n);
          await t.press("機能");
          await t.act("pick", n);
        };
      assert.equal(await t.title(), "ログイン");
      assert.doesNotMatch(
        (await t.now()).frame,
        /Atlas|サマリー|実行モニター|プロフィール/,
      );
      await t.press("Google でログイン");
      assert.match(await t.text(), /ログインできませんでした/);
      await t.press("もう一度 Google でログイン");
      assert.equal(await t.title(), "利用開始");
      assert.doesNotMatch((await t.now()).frame, /Atlas|サマリー|実行モニター/);
      await go("プロフィール");
      await t.press("連携する");
      assert.match(await t.asked(), /連携済み/);
      assert.equal(await t.focus(), "連携を解除");
      await t.act("answer", "閉じる");
      await t.press("もう一度調べる", "Atlas を使う");
      // 通常の最初の画面はサマリー。
      assert.equal(await t.title(), "サマリー");
      assert.match(await t.text(), /判断待ち/);
      await go("ソース管理");
      assert.equal(await t.title(), "ソース管理");
      if (!wide) await t.press("差分・コミットへ");
      await t.press("コミット ⌃");
      await t.act("type", message, "書きかけ");
      await go("プロフィール");
      assert.match(await t.asked(), /^プロフィール/);
      await t.run("(history.back(),1)");
      await t.until("!document.querySelector('dialog[open]')");
      assert.equal((await t.now()).draft, "書きかけ");
      assert.notEqual(await t.focus(), "（なし）");
      await go("計画と作業");
      assert.match(await t.asked(), /入力中の内容を破棄しますか？/);
      await t.act("answer", "キャンセル");
      assert.deepEqual(
        [await t.asked(), await t.title(), (await t.now()).draft],
        ["", "ソース管理", "書きかけ"],
      );
      clear(t);
    });
  test("除外パターンの入力も、プロフィールの開閉と、取り消した移動の後に残る", async () => {
    const t = await opened(at("SCR-000021"), `${whole}&state=ignore`);
    await t.press("＋ パターンを追加");
    await t.act("type", "利用者設定に追加", "tmp/");
    const typed = () =>
      t.run("[...document.querySelectorAll('input')].map(e=>e.value).join()");
    const before = await typed();
    assert.match(String(before), /tmp\//);
    await t.press("プロフィール");
    await t.act("answer", "閉じる");
    assert.equal(await typed(), before);
    assert.equal(await t.focus(), "プロフィール");
    await t.press("ファイル");
    await t.act("escape");
    assert.equal(await typed(), before);
    clear(t);
  });
  test("作業先は、使えないときは確認の前に断り、二度押しても一度だけ頼み、成立したときだけ替わる", async () => {
    const t = await opened(at("SCR-000021"), work),
      choose = async (list: string, name: string) => {
        await t.press(list);
        await t.act("pick", name);
      },
      kept = async () => {
        const { frame, draft } = await t.now();
        assert.match(frame, /Atlas ui-perf/);
        assert.equal(draft, "書きかけ");
      };
    await t.press("コミット ⌃");
    await t.act("type", message, "書きかけ");
    await choose("リポジトリ：", "Cinder");
    assert.equal(await t.asked(), "");
    assert(await t.tells("作業先は変えていません"));
    await kept();
    await choose("作業領域：", "spec-draft");
    await t.act("twice", "破棄して移る");
    assert(await t.tells("spec-draft は削除の途中のため、使用先にできません"));
    await kept();
    await choose("作業領域：", "メイン");
    await t.act("escape");
    await kept();
    await choose("作業領域：", "メイン");
    await t.act("answer", "破棄して移る");
    assert.match((await t.now()).frame, /Atlas メイン Direct/);
    assert.notEqual((await t.now()).draft, "書きかけ");
    clear(t);
  });
  test("実行モニターは開いても何も変えず、実行を選ぶと確認の後に、使用先と行き先が一緒に替わる", async () => {
    const t = await opened(at("SCR-000021"), work);
    await t.press("コミット ⌃");
    await t.act("type", message, "書きかけ");
    await t.press("実行モニター");
    assert.equal(await t.title(), "ソース管理");
    await t.act("pick", "配布物照合");
    assert.equal((await t.now()).draft, "書きかけ");
    await t.act("answer", "破棄して移る");
    assert.equal(await t.title(), "計画と作業");
    assert.match((await t.now()).frame, /メイン Direct/);
    assert.match(await t.text(), /TSK-000231|task-231/);
    clear(t);
  });
  test("ログアウトは、取り消すと画面も入力も残り、成立すると前の本人の内容を閉じる。戻る操作でも復元しない", async () => {
    const t = await opened(at("SCR-000021"), work);
    await t.press("コミット ⌃");
    await t.act("type", message, "書きかけ");
    await t.press("プロフィール", "ログアウト");
    assert.equal(
      await t.asked(),
      "入力中の内容を破棄しますか？ ログアウトすると、コミットメッセージの下書きは失われます。 キャンセル 破棄してログアウト",
    );
    await t.act("answer", "キャンセル");
    assert.match(await t.asked(), /^プロフィール/);
    assert.equal((await t.now()).draft, "書きかけ");
    await t.press("ログアウト");
    await t.act("twice", "破棄してログアウト");
    assert.equal(await t.asked(), "");
    assert.equal(await t.title(), "ログイン");
    assert.match(
      await t.text(),
      /Google アカウントのログイン状態は変えていません/,
    );
    assert.doesNotMatch(await t.text(), /Atlas|山田|書きかけ/);
    assert.equal(await t.focus(), "Google でログイン");
    for (const way of ["back", "forward"]) {
      await t.run(
        `new Promise(r=>{addEventListener('popstate',()=>setTimeout(()=>r(1),80),{once:true});setTimeout(()=>r(1),500);history.${way}()})`,
      );
      assert.equal(await t.title(), "ログイン", way);
      assert.doesNotMatch(await t.text(), /Atlas|山田|書きかけ/, way);
    }
    clear(t);
  });
  test("進む操作で開き直したプロフィールは、その間に書いた入力を失うおそれを伝える", async () => {
    const t = await opened(at("SCR-000021"), work);
    await t.press("プロフィール");
    await t.run("(history.back(),1)");
    await t.until("!document.querySelector('dialog[open]')");
    await t.press("コミット ⌃");
    await t.act("type", message, "書きかけ");
    await t.run("(history.forward(),1)");
    await t.until("document.querySelector('dialog[open]')");
    await t.press("連携を解除");
    assert.match(await t.asked(), /保存していない入力も失われます/);
    clear(t);
  });
  test("利用開始の本文から開いたプロフィールで連携しても、閉じると、開いた操作へ焦点が戻る", async () => {
    const t = await opened(at("SCR-000021"), `${whole}&entry=unlinked`);
    await t.press("プロフィールを開く", "連携する");
    assert.match(await t.asked(), /連携済み/);
    await t.act("answer", "閉じる");
    assert.equal(await t.focus(), "プロフィールを開く");
    clear(t);
  });
  test("使える作業先が一つに決まれば、ログインの後に自動でサマリーへ進み、焦点は現れた内容にある", async () => {
    const t = await opened(at("SCR-000022"), `${whole}&entry=signInOnly`);
    await t.press("Google でログイン");
    assert.equal(await t.title(), "サマリー");
    assert.match((await t.now()).frame, /Beacon/);
    await inside(t);
    clear(t);
  });
  test("行き先を指定して開いたときは、サマリーではなく、その画面へ進む", async () => {
    const t = await opened(at("SCR-000022"), `${whole}&entry=signInGiven`);
    await t.press("Google でログイン");
    assert.equal(await t.title(), "ソース管理");
    assert.match((await t.now()).frame, /Atlas/);
    await inside(t);
    clear(t);
  });
  test("利用開始の中から開いたプロフィールで連携し、開いた操作が消えたら、閉じた後の焦点は内容にある", async () => {
    const t = await opened(at("SCR-000023"), `${whole}&entry=linkOne`);
    await t.press("プロフィールを開く", "連携する");
    await t.act("answer", "閉じる");
    assert.doesNotMatch(await t.text(), /プロフィールを開く/);
    assert.match(await t.text(), /Beacon を使う/);
    await inside(t);
    clear(t);
  });
  test("プロフィールを開いて始めたときは、閉じた後の焦点が内容にある", async () => {
    const t = await opened(at("SCR-000034"), whole);
    assert.match(await t.asked(), /^プロフィール/);
    await t.act("answer", "閉じる");
    assert.equal(await t.title(), "利用開始");
    await inside(t);
    clear(t);
  });
  test("前の作業先を失ったときは、残りが一つでも自動で移らず、選んで初めて替わる", async () => {
    const t = await opened(at("SCR-000023"), `${whole}&entry=lostOne`);
    assert.equal(await t.title(), "利用開始");
    await t.press("もう一度調べる");
    assert.equal(await t.title(), "利用開始");
    await t.press("Beacon を使う");
    assert.equal(await t.title(), "サマリー");
    clear(t);
  });
  test("知らせは、出した画面を離れても見せ、そこで閉じられる", async () => {
    const t = await opened(at("SCR-000021"), `${work}&notice=v1`);
    await t.press("トピック");
    assert.equal(await t.title(), "トピック");
    assert(await t.tells("プッシュ"));
    await t.press("閉じる");
    assert.equal(await t.tells("プッシュ"), false);
    clear(t);
  });
  test("実行モニターから選んだ試行と「戻る」が、どの幅でも見える所にあり、押して戻れる", async () => {
    for (const width of [1440, 390, 320]) {
      const t = await opened(at("SCR-000021"), work, width),
        shown = (words: string) =>
          t.run<boolean>(
            `(()=>{const e=[...document.querySelectorAll('button,p,span,div')].filter(e=>e.checkVisibility()&&e.textContent.includes(${JSON.stringify(words)})).at(-1);if(!e)return false;const r=e.getBoundingClientRect(),x=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return (e.tagName!=='BUTTON'||r.height>=28)&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&!!x&&(e.contains(x)||x.contains(e))})()`,
          );
      await t.press("実行モニター");
      await t.act("pick", "差分の初期描画を短縮");
      assert.equal(await t.title(), "計画と作業", String(width));
      assert(await shown("ATM-000002"), `${width} 選んだ実行`);
      assert(await shown("ソース管理へ戻る"), `${width} 戻る`);
      await t.press("ソース管理へ戻る");
      assert.equal(await t.title(), "ソース管理");
      clear(t);
    }
  });
  test("どの画面の見本から開いても、選んだ始め方が、画面を開くための初めの値より優先される", async () => {
    for (const [page, entry, title] of [
      ["SCR-000022", "git", "ソース管理"],
      ["SCR-000021", "signIn", "ログイン"],
      ["SCR-000034", "manageOnly", "利用開始"],
    ] as const) {
      const t = await opened(at(page), `${whole}&entry=${entry}`);
      assert.equal(await t.title(), title, page);
      clear(t);
    }
  });
  test("管理だけできる本人には業務の内容を出さず、単体利用には共有のログインを求めない", async () => {
    const manage = await opened(at("SCR-000021"), `${whole}&entry=manageOnly`);
    assert.doesNotMatch((await manage.now()).frame, /Atlas|サマリー|実行/);
    assert.match(await manage.text(), /リポジトリ/);
    clear(manage);
    const alone = await opened(at("SCR-000021"), `${work}&entry=standalone`);
    assert.equal(await alone.title(), "ソース管理");
    await alone.press("プロフィール");
    assert.match(await alone.asked(), /単体利用/);
    assert.doesNotMatch(await alone.asked(), /ログアウト|Google/);
    clear(alone);
  });
});
