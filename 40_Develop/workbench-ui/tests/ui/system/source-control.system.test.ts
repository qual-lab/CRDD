/**
 * @packageDocumentation
 * @responsibility 正式なソース管理の画面を、画面だけの表示と、置く UI を含む表示の両方で操作し、応答例の前提に合う操作は一貫した表示へ進み、合わない操作は対象外と知らせて、表示中のデータと入力を変えないことを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みのソース管理の画面の見本の操作列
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
  type Tab,
} from "../../../../design-system-builder/tests/support/browser.ts";
const page = join(
    repository,
    "04_UI/Design_System/Screens/SCR-000021/index.html",
  ),
  frame = "mode=preview",
  /** 利用者と同じ、役割と名前での操作。ID・class・部品名には頼らない。 */
  helper = `window.h=(()=>{
const root=()=>document.querySelector('.system'),flat=(e)=>e.innerText.replace(/\\s+/g,' ').trim(),
 name=(e)=>(e.getAttribute('aria-label')??(e.labels?.length?[...e.labels].map(l=>l.textContent).join(' '):e.textContent)).trim(),
 seen=(q,at=root())=>[...at.querySelectorAll(q)].filter(e=>e.checkVisibility()),
 one=(q,n,at)=>{const all=seen(q,at),e=all.find(e=>name(e)===n)??all.find(e=>name(e).startsWith(n));if(!e)throw Error('ない '+n+'／'+all.map(name).join('｜'));return e},
 press=(e)=>{if(e.disabled)throw Error('押せない '+name(e));e.focus();e.click()},
 dialog=()=>[...document.querySelectorAll('dialog[open]')].at(-1),
 field=(n)=>one('input:not([type]),input[type=text],textarea',n);
return {
 press:(n)=>press(one('button,a[href]',n)),
 last:(n)=>press(seen('button').filter(e=>name(e)===n).at(-1)),
 held:(n)=>seen('button').some(e=>name(e).includes(n)),
 answer:(n)=>press(one('button',n,dialog())),
 type:(n,v)=>{const e=field(n),p=e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;e.focus();Object.getOwnPropertyDescriptor(p.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))},
 value:(n)=>field(n).value,
 text:()=>flat(root()),
 focus:()=>document.activeElement===document.body?'（なし）':name(document.activeElement),
 dialog:()=>dialog()?{text:flat(dialog()),buttons:seen('button',dialog()).map(e=>name(e)+(e.disabled?'×':''))}:null,
 state:()=>{const x=flat(root()),at=(r)=>r.exec(x)?.[1]??'';return [at(/HEAD (\\S+)/),at(/ステージ済みの変更 (\\d+ \\/ \\d+)/),at(/未ステージの変更 (\\d+ \\/ \\d+)/)].join('｜')}
}})()`,
  /** 枠の外に示す、対象外の知らせ。 */
  told =
    "[...document.querySelectorAll('*')].filter(e=>!e.children.length&&e.textContent.includes('見本の対象外')&&e.checkVisibility()).map(e=>e.textContent).join()";
const first = "e71bc28｜0 / 9｜1 / 10",
  committed = "f10c5a2｜0 / 0｜0 / 10",
  message = "コミットメッセージ",
  add = "利用者設定に追加",
  judged = "パスの除外判定";
describe("ソース管理の見本の操作列", {
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("source-control-profile");
  after(async () => {
    await browser.close();
    clean();
  });
  /** 見本を開き直してからの、一続きの操作。 */
  const steps = (t: Tab) => {
    const js = JSON.stringify,
      inside = <T>(code: string) => t.run<T>(code, frame),
      act = async (kind: string, ...args: string[]) => {
        await inside(`(h.${kind}(${args.map((a) => js(a)).join()}),1)`);
        // 操作の結果を描き終えるまで待つ。
        await inside(
          "new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r(1)),60)))",
        );
      };
    return {
      act,
      state: (x: string) => t.until(`h.state()===${js(x)}`, frame),
      now: () => inside<string>("h.state()"),
      says: (x: string) => t.until(`h.text().includes(${js(x)})`, frame),
      silent: async (x: string) =>
        assert.ok(!(await inside<string>("h.text()")).includes(x), x),
      value: (n: string) => inside<string>(`h.value(${js(n)})`),
      dialog: () =>
        inside<{ text: string; buttons: string[] } | null>("h.dialog()"),
      /** 知らせは、枠の外に出る。 */
      outside: () => t.run<string>(told),
      refused: (x: string) => t.until(`${told}.includes(${js(x)})`),
      /** 枠の外の選択肢を選ぶ。 */
      pick: async (label: string, v: string) => {
        await t.run(
          `(()=>{const e=[...document.querySelectorAll('label')].find(l=>l.firstChild?.textContent?.trim()===${js(label)}&&l.querySelector('select')).querySelector('select');if(![...e.options].some(o=>o.value===${js(v)}))throw Error('候補がない');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${js(v)});e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
        );
        await new Promise((r) => setTimeout(r, 250));
      },
    };
  };
  type Steps = ReturnType<typeof steps>;
  const commit = async (s: Steps) => {
      await s.act("press", "コミット ⌃");
      await s.act("type", message, "見出し");
      await s.act("press", "コミットする");
    },
    enter = async (s: Steps, pattern: string) => {
      await s.act("press", "＋ パターンを追加");
      await s.act("type", add, pattern);
    },
    judge = async (s: Steps, path: string, expected: string) => {
      await s.act("type", judged, path);
      await s.act("press", "判定");
      await s.says(expected);
    };
  const unusable = "いまの表示データでは使えません",
    absent = "への応答例はありません";
  const cases: readonly [string, (s: Steps) => Promise<void>][] = [
    [
      "コミットした後にステージしても、HEAD と履歴を巻き戻さない",
      async (s) => {
        await commit(s);
        await s.state(committed);
        await s.act("press", "コミット履歴");
        await s.says("5 / 5 件");
        await s.act("press", "作業ツリー");
        await s.act("press", "M変更変更render.tssrc/diff/");
        await s.act("press", "＋ ステージ");
        await s.state("f10c5a2｜0 / 1｜0 / 9");
        assert.equal(await s.outside(), "");
        await s.act("press", "コミット履歴");
        await s.says("5 / 5 件");
        await s.says("見出し");
      },
    ],
    [
      "破棄した変更は、コミットの後も戻らない",
      async (s) => {
        await s.act("press", "変更を破棄");
        assert.match((await s.dialog())?.text ?? "", /src\/diff\/render\.ts/);
        await s.act("answer", "変更を破棄");
        await s.state("e71bc28｜0 / 9｜0 / 9");
        await commit(s);
        await s.state("f10c5a2｜0 / 0｜0 / 9");
        assert.equal(await s.outside(), "");
      },
    ],
    [
      "ステージした後に除外を足してもステージは変わらず、応答例の前提に合わない次の追加は対象外で、入力を保つ",
      async (s) => {
        await s.act("press", "＋ ステージ");
        await s.act("answer", "置き換える");
        await s.state("e71bc28｜0 / 9｜0 / 9");
        await s.act("press", "除外パターン");
        await enter(s, "*.log");
        await s.act("last", "追加");
        assert.equal(await s.outside(), "");
        await enter(s, "dist/");
        await s.act("last", "追加");
        await s.refused(unusable);
        assert.equal(await s.value(add), "dist/");
        await s.act("press", "作業ツリー");
        await s.state("e71bc28｜0 / 9｜0 / 9");
      },
    ],
    [
      "除外の規則を足すと、判定が示す行も一緒に動く",
      async (s) => {
        await s.act("press", "除外パターン");
        await judge(s, ".env", "除外対象 · /.env · CRDD標準 11 行目");
        await enter(s, "*.log");
        await s.act("last", "追加");
        await judge(s, ".env", "除外対象 · /.env · CRDD標準 12 行目");
        assert.equal(await s.outside(), "");
      },
    ],
    [
      "除外の規則を消すと、判定の結果と行が一緒に動く",
      async (s) => {
        await s.act("press", "除外パターン");
        await s.act("press", "**/node_modules/");
        await s.act("press", "削除");
        assert.match((await s.dialog())?.text ?? "", /\*\*\/node_modules\//);
        await s.act("answer", "削除");
        await judge(
          s,
          "node_modules/react/index.js",
          "除外されません · 一致なし",
        );
        await judge(s, ".env", "除外対象 · /.env · CRDD標準 10 行目");
      },
    ],
    [
      "例のない入力は、前の答えを残さず対象外と知らせ、入力を保ち、反映の失敗にはしない",
      async (s) => {
        const why = "再包含しないことが確認できません";
        await s.act("press", "除外パターン");
        await enter(s, "!.git/");
        await s.says(why);
        await s.act("type", add, "!.git/x");
        await s.refused(absent);
        await s.silent(why);
        await s.act("type", add, "vendor/");
        await s.act("last", "追加");
        await s.refused("vendor/");
        assert.equal(await s.value(add), "vendor/");
        await s.silent("反映を確認できません");
      },
    ],
    [
      "取得の失敗から、失敗する応答では理由を保ち、成功する応答では読み直せる",
      async (s) => {
        await s.pick("表示データ", "failure");
        await s.says("変更を取得できません。");
        await s.pick("応答条件", "v1");
        await s.act("press", "更新");
        await s.says("反映を確認できませんでした。");
        await s.says("変更を取得できません。");
        await s.pick("応答条件", "v0");
        await s.act("press", "更新");
        await s.state(first);
      },
    ],
    [
      "失敗したコミットは入力を保ち、応答だけを替えて再試行できる",
      async (s) => {
        await s.pick("応答条件", "v1");
        await commit(s);
        assert.equal(await s.now(), first);
        assert.equal(await s.value(message), "見出し");
        await s.pick("応答条件", "v0");
        assert.equal(await s.value(message), "見出し");
        await s.act("press", "コミットする");
        await s.state(committed);
      },
    ],
    [
      "確認の途中で権限を失うと、理由を示して実行だけを止める",
      async (s) => {
        await s.act("press", "変更を破棄");
        await s.pick("表示データ", "denied");
        const d = await s.dialog();
        assert.match(d?.text ?? "", /この作業領域を読む権限がありません。/);
        assert.deepEqual(d?.buttons, ["キャンセル", "変更を破棄×"]);
        await s.act("answer", "キャンセル");
        assert.equal(await s.dialog(), null);
      },
    ],
    [
      "版が進んだデータからも、次の版へコミットできる",
      async (s) => {
        await s.pick("表示データ", "changed");
        await s.state("e71bc28｜0 / 8｜1 / 10");
        await commit(s);
        await s.state("f10c5a2｜0 / 0｜0 / 10");
      },
    ],
    [
      "入力した後に対象が変わったコミットは、確かめ直した対象だけを確定する",
      async (s) => {
        await s.act("press", "コミット ⌃");
        await s.act("type", message, "見出し");
        await s.pick("表示データ", "changed");
        await s.act("press", "対象を再確認");
        let d = await s.dialog();
        assert.match(d?.text ?? "", /入力後に対象が変わりました 現在の/);
        assert.deepEqual(d?.buttons, ["キャンセル", "この内容で確定"]);
        // 確認の途中で、さらに対象が変わる。
        await s.pick("表示データ", "standard");
        d = await s.dialog();
        assert.match(d?.text ?? "", /最新の対象を確認し直してください。/);
        assert.deepEqual(d?.buttons, ["キャンセル", "この内容で確定×"]);
        await s.act("answer", "キャンセル");
        assert.equal(await s.value(message), "見出し");
        await s.pick("表示データ", "changed");
        await s.act("press", "対象を再確認");
        await s.act("answer", "この内容で確定");
        await s.state("f10c5a2｜0 / 0｜0 / 10");
        await s.silent("対象を再確認");
      },
    ],
  ];
  test("幅390pxでも、対象が変わったコミットは確かめ直してから確定し、焦点が行き場を失わない", async () => {
    const t = await browser.tab(1440, 1000);
    after(() => t.close());
    await t.open(page, "?state=tree");
    await t.until("!!document.querySelector('.system')", frame);
    const s = steps(t),
      focus = () => t.run<string>("h.focus()", frame);
    await s.pick("表示幅", "mobile");
    // 幅が替わってから、狭い幅の配置に描き直すまでに間がある。
    await t.until(
      "innerWidth===390&&[...document.querySelectorAll('button')].some(e=>e.checkVisibility()&&(e.getAttribute('aria-label')??e.textContent).includes('差分・コミットへ'))",
      frame,
    );
    await t.run(helper, frame);
    await s.act("press", "差分・コミットへ");
    await s.act("press", "コミット ⌃");
    await s.act("type", message, "見出し");
    await s.pick("表示データ", "changed");
    await s.act("press", "対象を再確認");
    assert.match(
      (await s.dialog())?.text ?? "",
      /入力後に対象が変わりました 現在の/,
    );
    // 取り消すと、入力を保ち、押した操作へ戻る。
    await s.act("answer", "キャンセル");
    assert.equal(await s.dialog(), null);
    assert.equal(await s.value(message), "見出し");
    assert.equal(await focus(), "対象を再確認");
    await s.act("press", "対象を再確認");
    await s.act("answer", "この内容で確定");
    assert.equal(await s.dialog(), null);
    await s.says("コミットしました");
    await s.silent("対象を再確認");
    assert.equal(await focus(), "差分の内容");
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
  for (const [view, query] of [
    ["画面だけ", "&view=single"],
    ["置く UI を含む表示", ""],
  ] as const)
    describe(view, () => {
      for (const [name, body] of cases)
        test(name, async () => {
          const t = await browser.tab(1440, 1000);
          after(() => t.close());
          await t.open(page, `?state=tree${query}`);
          await t.until("!!document.querySelector('.system')", frame);
          await t.run(helper, frame);
          const s = steps(t);
          await s.state(first);
          await body(s);
          assert.deepEqual([t.errors, t.requests], [[], []]);
        });
    });
});
