/**
 * @packageDocumentation
 * @responsibility 置いた部品の公開の処理が、同じ部品の別々の配置・繰り返し・条件付きの表示で取り違えずに働くこと、離脱の確認が一度だけ遷移すること、戻る操作がほかの処理の履歴を壊さないこと、同じ画面を単体・複数の UI・同時に二つで表示しても別々に働くことを、実際のブラウザーで確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope 架空の部品・UI・画面の間の呼び出し
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { join } from "node:path";
import { area, built, clean } from "../support/area.ts";
import {
  browserPath,
  launch,
  type Browser,
  type Tab,
} from "../support/browser.ts";
import {
  annex,
  bazaar,
  bench,
  kiosk,
  lone,
  study,
  twin,
  withNested,
} from "../support/methods.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { placedPage } from "../support/page.ts";
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
describe("公開の処理の実行", { skip, concurrency: 3 }, () => {
  let browser: Browser, root: string, placed: string, pair: string;
  before(async () => {
    root = area("methods-view");
    writeDefinitions(root, withNested());
    const done = await Promise.allSettled([
      launch(join(area("methods-profile"), "p")).then((b) => {
        browser = b;
      }),
      built(root),
      placedPage(root, bazaar.id, bench, "methods-page").then((x) => {
        placed = x;
      }),
      placedPage(root, kiosk, twin, "methods-pair").then((x) => {
        pair = x;
      }),
    ]);
    for (const d of done) if (d.status === "rejected") throw d.reason;
  });
  after(async () => {
    await browser?.close();
    clean();
  });
  const opened = async (): Promise<Tab> => {
      const t = await browser.tab();
      await t.open(placed);
      await t.until("document.querySelector('#right button')");
      return t;
    },
    /** 文字の合うボタンを、範囲の中から一つ押す。 */
    press = (t: Tab, scope: string, name: string, shift = false) =>
      t.run<boolean>(
        `(()=>{const all=[...document.querySelectorAll('${scope} button')].filter(b=>b.textContent==='${name}');if(all.length!==1)throw Error('ボタンの数 '+all.length+' ${name}');all[0].dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,shiftKey:${shift}}));return true})()`,
      ),
    focused = (t: Tab) => t.run<string>("document.activeElement.textContent"),
    /** 表示の確定まで待ってから読む。 */
    settled = (t: Tab) =>
      t.run<boolean>(
        "new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))",
      );
  test("同じ部品の別々の配置・繰り返し・複数の所有者を取り違えない", async () => {
    const t = await opened(),
      said = (scope: string) =>
        t.run<string>(
          `[...document.querySelector('${scope}').querySelectorAll('span')].at(-1)?.textContent??''`,
        );
    for (const [scope, name, to] of [
      ["#left", "乙へ", "乙二"],
      ["#right", "甲へ", "甲三"],
      ["#left", "西へ", "西三"],
    ] as const) {
      await press(t, scope, name);
      await settled(t);
      assert.equal(await focused(t), to, name);
      assert.equal(
        await t.run(
          `document.querySelector('${scope}').contains(document.activeElement)`,
        ),
        true,
        name,
      );
    }
    // 繰り返しを持たない側では、同じキーを呼んでも、もう一方の所有者の行へは移らない。
    await press(t, "#right", "西へ");
    await settled(t);
    assert.equal(await focused(t), "西三");
    assert.equal(await said("#right"), "undefined");
    // 対象の行がないことは、戻り値で分かる。
    await press(t, "#left", "ない行");
    await settled(t);
    assert.equal(await said("#left"), "false");
    assert.deepEqual(t.errors, []);
    await t.close();
  });
  test("引数を省いた通知へ、ブラウザーのイベントを渡さない", async () => {
    const t = await opened();
    for (const name of ["領域から選ぶ", "続けて選ぶ", "部品から選ぶ"]) {
      await press(t, "#right", "ない行");
      await settled(t);
      await press(t, "#right", name);
      await settled(t);
      assert.match(
        await t.run<string>("document.querySelector('#right').innerText"),
        /既定\s*$/,
        name,
      );
    }
    assert.deepEqual(t.errors, []);
    await t.close();
  });
  test("表示していない配置・表示の直後・表示し直した後・取り外した後を区別する", async () => {
    const t = await opened(),
      right = () => t.run<string>("document.querySelector('#right').innerText");
    await press(t, "#right", "不在");
    await settled(t);
    assert.match(await right(), /undefined/);
    for (const round of [1, 2]) {
      await press(t, "#right", "開く");
      await settled(t);
      assert.equal(await focused(t), "丙一", `${round}回目`);
      assert.match(await right(), /true/);
      await press(t, "#right", "畳む");
      await settled(t);
      await press(t, "#right", "不在");
      await settled(t);
      assert.match(await right(), /undefined/);
    }
    // 表示の確定後に呼ぶ処理は、予約したときではなく、表示している値を使う。
    for (const seen of ["開", "閉", "開"]) {
      await press(t, "#right", "後で");
      await settled(t);
      assert.match(await right(), new RegExp(`${seen}\\s*$`));
    }
    // 予約した処理は、その前に取り外されたら行わず、残った所有者にも影響しない。
    const told = () => t.run<string[]>("window.told");
    await press(t, "#left", "開く");
    await settled(t);
    assert.deepEqual(await told(), ["開いた"]);
    await press(t, "#left", "開く", true);
    await settled(t);
    assert.deepEqual(await told(), ["開いた"]);
    assert.equal(
      await t.run("document.querySelector('#left').childElementCount"),
      0,
    );
    await press(t, "#right", "乙へ");
    await settled(t);
    assert.equal(await focused(t), "乙二");
    assert.deepEqual(t.errors, []);
    await t.close();
  });
  test("予約した処理は同時に求めた変更の表示の後に働き、対象が替わると同じ更新で入れた値より初期値を使う", async () => {
    const t = await opened(),
      data = (id: string, name: string) =>
        t.run<string>(`document.querySelector('${id}').dataset.${name}`);
    await press(t, "#order", "順序");
    await settled(t);
    assert.equal(await data("#order", "seen"), "後");
    await press(t, "#kept", "入れる");
    await settled(t);
    assert.equal(await data("#kept", "value"), "入力");
    await press(t, "#kept", "替える");
    await settled(t);
    assert.equal(await data("#kept", "value"), "初期2");
    assert.deepEqual(t.errors, []);
    await t.close();
  });
  test("起点と説明の結び付けは、中身の実要素へ付き、元の説明と置いた側の参照を残し、中身が替わると古い要素から外れる", async () => {
    const t = await opened(),
      seen = () =>
        t.run<{ described: string[]; expanded: string | null } | null>(
          `(()=>{const e=document.querySelector('#marks .aim');if(!e)return null;return {described:(e.getAttribute('aria-describedby')??'').split(' ').filter(Boolean).map(id=>document.getElementById(id)?.dataset.mark??id).sort(),expanded:e.getAttribute('aria-expanded')}})()`,
        ),
      act = async (name: string) => {
        await press(t, "#marks", name);
        await settled(t);
      };
    assert.deepEqual(await seen(), {
      described: ["inner", "outer", "own"],
      expanded: "false",
    });
    // 対象が自分の説明を書き直しても、足した説明を失わない。
    await act("書き直す");
    assert.deepEqual((await seen())?.described, ["inner", "outer", "own2"]);
    // 自分の説明だけを外し、開閉の状態は同じ対象へ伝わる。
    await act("説明");
    assert.deepEqual(await seen(), {
      described: ["outer", "own2"],
      expanded: "true",
    });
    await act("説明");
    // 置いた側の参照も、同じ要素に届く。
    await act("焦点");
    assert.equal(await focused(t), "対象");
    await t.run("void(window.old=document.querySelector('#marks .aim'))");
    // 包まれた操作へ替わると、内側の操作だけに付く。
    await act("中身");
    assert.deepEqual((await seen())?.described, ["inner", "outer"]);
    assert.equal(
      await t.run(
        "document.querySelector('#marks .wrap').hasAttribute('aria-describedby')",
      ),
      false,
    );
    assert.deepEqual(
      await t.run(
        "[old.getAttribute('aria-describedby'),old.hasAttribute('aria-expanded'),old.isConnected]",
      ),
      ["own2", false, false],
    );
    // 操作のない中身は、その要素そのものが対象になる。中身がなければ何もしない。
    await act("中身");
    assert.deepEqual((await seen())?.described, ["inner", "outer"]);
    await act("中身");
    assert.equal(await seen(), null);
    await act("中身");
    assert.deepEqual((await seen())?.described, ["inner", "outer", "own2"]);
    assert.deepEqual(t.errors, []);
    await t.close();
  });
  test("離脱の確認は、未保存のときだけ尋ね、続けると一度だけ遷移し、とどまると移動先だけを捨てる", async () => {
    const t = await opened(),
      moves = () => t.run<string[]>("window.moves"),
      asks = () =>
        t.run<number>(
          "[...document.querySelectorAll('button')].filter(b=>b.textContent==='破棄して移る').length",
        );
    await press(t, "#gallery", "西の間");
    await settled(t);
    assert.deepEqual([await moves(), await asks()], [[], 1]);
    // 確認の間に別の移動を求めても、確認は一つのままにする。
    await t.run(
      "[...document.querySelectorAll('button')].find(b=>b.textContent==='東の間').click()",
    );
    await press(t, "#gallery", "西の間");
    await settled(t);
    assert.deepEqual([await moves(), await asks()], [[], 1]);
    await press(t, "#gallery", "とどまる");
    await settled(t);
    assert.deepEqual([await moves(), await asks()], [[], 0]);
    // 取り消した移動先と、確認の間に求め直す前の移動先は、続けても実行しない。
    await t.run(
      "[...document.querySelectorAll('button')].find(b=>b.textContent==='東の間').click()",
    );
    await settled(t);
    await t.run(
      "[...document.querySelectorAll('button')].find(b=>b.textContent==='西の間').click()",
    );
    await settled(t);
    await press(t, "#gallery", "破棄して移る");
    await settled(t);
    assert.deepEqual([await moves(), await asks()], [["b"], 0]);
    await press(t, "#gallery", "未保存");
    await settled(t);
    await press(t, "#gallery", "西の間");
    await settled(t);
    assert.deepEqual([await moves(), await asks()], [["b", "b"], 0]);
    assert.deepEqual(t.errors, []);
    await t.close();
  });
  test("戻る操作で閉じ、進む操作で開き直し、ほかの閉じ方では遷移せず、ほかの処理の状態を残す", async () => {
    const t = await opened(),
      state = () =>
        t.run<{ mine: string; layers: number; length: number }>(
          "({mine:history.state?.mine??'',layers:(history.state?.designLayers??[]).length,length:history.length})",
        ),
      open = (name: string) =>
        t.run<string>(`document.querySelector('#${name}').dataset.open`),
      go = async (n: number) => {
        await t.run(
          `new Promise(done=>{addEventListener('popstate',()=>done(true),{once:true});history.go(${n})})`,
        );
        await settled(t);
      };
    await t.run("history.replaceState({mine:'残す'},'')");
    const start = (await state()).length;
    await press(t, "#one", "開く");
    await settled(t);
    assert.deepEqual(await state(), {
      mine: "残す",
      layers: 1,
      length: start + 1,
    });
    await go(-1);
    assert.deepEqual([await open("one"), (await state()).layers], ["false", 0]);
    await go(1);
    assert.deepEqual([await open("one"), (await state()).layers], ["true", 1]);
    // 重ねて開いたときは、最後に開いたものだけが閉じる。
    await press(t, "#two", "開く");
    await settled(t);
    assert.equal((await state()).layers, 2);
    await go(-1);
    assert.deepEqual([await open("one"), await open("two")], ["true", "false"]);
    // 選択で閉じたときは、履歴を戻らずに印だけを外し、置かれていた状態を残す。
    await press(t, "#one", "選ぶ");
    await settled(t);
    assert.equal(await open("one"), "false");
    assert.deepEqual(
      [(await state()).mine, (await state()).layers],
      ["残す", 0],
    );
    // 閉じる操作は、続けて押しても一つしか戻らない。
    await press(t, "#one", "開く");
    await settled(t);
    await t.run(
      "(()=>{const b=document.querySelector('#one .close');b.click();b.click()})()",
    );
    await t.until("document.querySelector('#one').dataset.open==='false'");
    await settled(t);
    assert.deepEqual(
      [(await state()).mine, (await state()).layers],
      ["残す", 0],
    );
    // 開いたまま取り外しても、印を残さない。
    await press(t, "#one", "開く");
    await settled(t);
    await t.run("document.querySelector('#layer').click()");
    await settled(t);
    assert.deepEqual(
      [(await state()).mine, (await state()).layers],
      ["残す", 0],
    );
    assert.deepEqual(t.errors, []);
    await t.close();
  });
  /** 画面の見本だけを、全画面で開く。 */
  const direct = async (at: string, query = ""): Promise<Tab> => {
    const t = await browser.tab();
    await t.open(
      join(root, "04_UI/Design_System/Screens", at, "index.html"),
      `?theme=dusk&brand=nova&mode=preview${query}`,
    );
    await t.until("document.querySelector('#screen *')");
    return t;
  };
  const read = <T>(t: Tab, code: string) => t.run<T>(code),
    click = (t: Tab, name: string, nth = 0) =>
      t.run(
        `new Promise(done=>{[...document.querySelectorAll('button')].filter(b=>b.textContent==='${name}')[${nth}].click();requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))})`,
      );
  test("同じ画面を、置く UI を含む表示と画面だけの表示で開ける。直接のリンクは、置く UI を含む", async () => {
    const [whole, single] = await Promise.all([
      direct(study),
      direct(study, "&view=single"),
    ]);
    const doors =
      "[...document.querySelectorAll('button')].filter(b=>/^[東西]の間$/.test(b.textContent)).length";
    assert.equal(await read(whole, doors), 3);
    assert.equal(await read(single, doors), 0);
    assert.match(
      await read<string>(single, "document.querySelector('#screen').innerText"),
      /単体/,
    );
    for (const t of [whole, single]) {
      assert.deepEqual(t.errors, []);
      await t.close();
    }
  });
  test("入れ子の UI からは開始値で表示し、条件を決められない経路は、不足を示して止まる", async () => {
    const t = await direct(`${annex}/${study}`);
    assert.equal(
      await read(
        t,
        "[...document.querySelectorAll('button')].filter(b=>b.textContent==='離れ').length",
      ),
      2,
    );
    assert.equal(
      await read(t, "document.querySelectorAll('[role=alert]').length"),
      0,
    );
    assert.deepEqual(t.errors, []);
    await t.close();
    const none = await direct(lone);
    assert.match(
      await read<string>(none, "document.querySelector('#screen').innerText"),
      /控え/,
    );
    assert.deepEqual(none.errors, []);
    await none.close();
    // 「値があるとき」の条件は、値を推測しない。空の画面や成功の表示にもしない。
    const short = await direct(`${annex}/${lone}`);
    const told = await read<string>(
      short,
      "document.querySelector('[role=alert]').textContent",
    );
    assert.match(told, /UI-000903[\s\S]*Spare[\s\S]*不足[\s\S]*starts/);
    await short.close();
    // 置く側は動いていても、対象の画面が出ていなければ、そのことを示す。
    const shut = await direct(`${annex}/${study}`, "&data=b");
    assert.match(
      await read<string>(
        shut,
        "document.querySelector('[role=alert]').textContent",
      ),
      /対象の画面を表示していません[\s\S]*UI-000903[\s\S]*Hall\.Study/,
    );
    await shut.close();
    // ない配置の指定を、別の配置へ読み替えない。
    const gone = await direct(`${annex}/${study}`, "&view=UI-000903.Gone");
    assert.match(
      await read<string>(gone, "document.querySelector('#screen').textContent"),
      /^表示の指定（view=UI-000903\.Gone）に当たる配置がありません[\s\S]*single。$/,
    );
    await gone.close();
  });
  test("同じ画面を同時に二つ置いても、処理・通知・識別子を取り違えず、片方を外しても残りの状態を保つ", async () => {
    const shown = await direct(`${kiosk}/${study}`, "&view=UI-000904.Right");
    assert.equal(
      await read(shown, "document.querySelectorAll('[role=alert]').length"),
      0,
    );
    assert.deepEqual(shown.errors, []);
    await shown.close();
    const t = await browser.tab();
    await t.open(pair);
    await t.until("document.querySelector('#act')");
    const asks = () =>
        read<number>(
          t,
          "[...document.querySelectorAll('button')].filter(b=>b.textContent==='とどまる').length",
        ),
      said = () =>
        read<string>(t, "document.querySelector('#gallery').innerText");
    // 識別子は、二つの画面の間でも重ならない。
    assert.equal(
      await read(
        t,
        "(()=>{const all=[...document.querySelectorAll('#gallery [id]')].map(e=>e.id);return all.length-new Set(all).size})()",
      ),
      0,
    );
    await click(t, "左へ");
    assert.equal(await asks(), 1);
    await click(t, "右へ");
    assert.equal(await asks(), 2);
    // 二つ目（右）だけに答える。左の確認は残る。
    await click(t, "破棄して移る", 1);
    assert.equal(await asks(), 1);
    assert.match(await said(), /右続/);
    // 右の確認を開いたまま左を外しても、右の確認は残る。
    await click(t, "右へ");
    await click(t, "左を外す");
    assert.equal(await asks(), 1);
    await click(t, "とどまる");
    assert.match(await said(), /右止/);
    // 外してから戻した画面は、確認を持ち越さない。
    await click(t, "左を外す");
    assert.equal(await asks(), 0);
    assert.deepEqual(t.errors, []);
    await t.close();
  });
});
