/**
 * @packageDocumentation
 * @responsibility 日付・時刻・日時の入力と、標準の見た目を出さない入力の部品を、キーとマウスで実際に操作し、確定・取消・焦点・幅の違いを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの Date Field・Calendar・Time Picker・Checkbox・Radio Button・Text Field の見本と、日付を入力する画面
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
import { operating } from "../support/operate.ts";

/** 確かめるために押すキーと、その番号。 */
const codes = {
  Enter: 13,
  Escape: 27,
  End: 35,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  PageDown: 34,
} as const;
/** 見本の中の入力欄の値と、開いている重ね表示の数。 */
const state =
  "(()=>{const s=document.querySelector('.system');return [s.querySelector('input').value,document.querySelectorAll(':popover-open:not([role=tooltip])').length,document.querySelectorAll('dialog[open]').length]})()";

describe("日付と時刻の入力", {
  concurrency: 3,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("dates-profile");
  after(async () => {
    await browser.close();
    clean();
  });
  const opened = operating(browser, join(repository, "04_UI/Design_System"));
  type Opened = Awaited<ReturnType<typeof opened>>;
  const part = async (
      name: string,
      file: string,
      choices: readonly string[] = [],
      width = 1440,
      theme = "default",
    ) => {
      const t = await opened(
        `Products/Workbench/Components/${name}/${file}.html`,
        `?brand=crdd&theme=${theme}`,
        undefined,
        width,
      );
      for (const x of choices) {
        await t.run(
          `(()=>{const o=[...document.querySelectorAll('select option')].find(o=>o.text===${JSON.stringify(x)});o.parentElement.value=o.value;o.parentElement.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`,
        );
        await t.until("document.querySelector('.system button,.system input')");
      }
      await settled(t);
      return t;
    },
    settled = (t: Opened) =>
      t.run(
        "new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r(1)),80)))",
      ),
    key = async (t: Opened, name: keyof typeof codes) => {
      await t.key(name, codes[name]);
      await settled(t);
    },
    focus = (t: Opened) => t.run<string>("h.focus()");

  test("日付は、開くと選んだ日から始まり、選ぶと一度で決まって元の操作へ戻る", async () => {
    const t = await part("DateField", "date_field");
    await t.act("press", "提出期限の日付を選ぶ");
    assert.match(await focus(t), /^2026年4月15日/);
    await key(t, "ArrowDown");
    await key(t, "ArrowRight");
    assert.match(await focus(t), /^2026年4月23日/);
    assert.deepEqual(await t.run(state), ["2026-04-15", 1, 0]);
    await key(t, "Escape");
    assert.deepEqual(await t.run(state), ["2026-04-15", 0, 0]);
    assert.equal(await focus(t), "提出期限の日付を選ぶ");
    // 前の選びかけは残らない。
    await t.act("press", "提出期限の日付を選ぶ");
    assert.match(await focus(t), /^2026年4月15日/);
    await key(t, "PageDown");
    await t.act("press", "2026年5月3日");
    assert.deepEqual(await t.run(state), ["2026-05-03", 0, 0]);
    assert.equal(await focus(t), "提出期限の日付を選ぶ");
    // 選んでいる日をもう一度押しても、月の外の日を押しても閉じ、焦点は元の操作へ戻る。
    for (const [day, value] of [
      ["2026年5月3日", "2026-05-03"],
      ["2026年6月1日", "2026-06-01"],
    ] as const) {
      await t.act("press", "提出期限の日付を選ぶ");
      await t.act("press", day);
      assert.deepEqual(await t.run(state), [value, 0, 0], day);
      assert.equal(await focus(t), "提出期限の日付を選ぶ", day);
    }
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
  test("年月を選ぶ一覧の Esc は一覧だけを閉じ、月を替えても日付は決まらない", async () => {
    const t = await part("DateField", "date_field");
    await t.act("press", "提出期限の日付を選ぶ");
    await t.act("press", "月");
    assert.deepEqual(await t.run(state), ["2026-04-15", 2, 0]);
    await key(t, "Escape");
    assert.deepEqual(await t.run(state), ["2026-04-15", 1, 0]);
    await t.act("press", "次の月");
    assert.ok((await t.run<string>("h.text()")).includes("2026年5月"));
    assert.deepEqual(await t.run(state), ["2026-04-15", 1, 0]);
  });
  test("日時は、確定まで値を変えず、範囲の外では確定できない", async () => {
    const t = await part("DateField", "date_field", ["DateTime"]),
      name = "会議の開始を選ぶ";
    const pick = async (side: string, n: string) => {
        await t.run(
          `([...document.querySelectorAll('[role=group][aria-label="${side}"] button')].find(e=>e.textContent===${JSON.stringify(n)}).click(),1)`,
        );
        await settled(t);
      },
      at = () =>
        t.run<[string, boolean]>(
          "(()=>{const all=[...document.querySelectorAll('button')].filter(e=>e.checkVisibility()),b=all.find(e=>e.textContent==='確定');return [[...document.querySelectorAll('[role=status]')].map(e=>e.textContent).find(x=>x.startsWith('選択中')),b.disabled||b.ariaDisabled==='true']})()",
        );
    await t.act("press", name);
    await t.act("press", "2026年4月2日");
    await pick("時", "09");
    assert.deepEqual(await at(), ["選択中：2026-04-02 HH:mm", true]);
    await pick("分", "30");
    assert.deepEqual(await at(), ["選択中：2026-04-02 09:30", false]);
    // 範囲の外の時刻は決められず、日付を戻して選べるようになると、見えている時刻で決められる。
    await pick("時", "10");
    await pick("分", "00");
    await pick("時", "09");
    assert.deepEqual(await at(), ["選択中：2026-04-02 HH:mm", true]);
    await t.act("press", "2026年4月3日");
    assert.deepEqual(await at(), ["選択中：2026-04-03 09:00", false]);
    // 月の外の日を選ぶと、焦点も選んだ日へ移る。
    await t.act("press", "次の月");
    await t.act("press", "2026年4月28日");
    assert.match(await focus(t), /^2026年4月28日/);
    // 読めない時刻を書くと、前の時刻のまま決めず、書いた文字を残す。
    await t.run(
      `(()=>{const e=[...document.querySelectorAll(':popover-open input')].at(-1);e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'25:00');e.dispatchEvent(new Event('input',{bubbles:true}));e.blur();return 1})()`,
    );
    await settled(t);
    assert.deepEqual(await at(), ["選択中：2026-04-28 HH:mm", true]);
    assert.equal(
      await t.run(
        "[...document.querySelectorAll(':popover-open input')].at(-1).value",
      ),
      "25:00",
    );
    for (const stop of ["cancel", "escape", "outside"]) {
      assert.equal(
        (await t.run<readonly [string, number, number]>(state))[0],
        "2026-04-03 10:00",
        stop,
      );
      if (stop === "cancel") await t.act("press", "キャンセル");
      else if (stop === "escape") await key(t, "Escape");
      else
        for (const type of ["mousePressed", "mouseReleased"])
          await t.input("Mouse", {
            type,
            x: 1400,
            y: 980,
            button: "left",
            clickCount: 1,
          });
      await settled(t);
      assert.deepEqual(await t.run(state), ["2026-04-03 10:00", 0, 0], stop);
      await t.act("press", name);
      assert.deepEqual(await at(), ["選択中：2026-04-03 10:00", false]);
      await t.act("press", "2026年4月2日");
    }
    await t.act("press", "確定");
    assert.deepEqual(await t.run(state), ["2026-04-02 10:00", 0, 0]);
    assert.equal(await focus(t), name);
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
  test("日付と時刻は、見出し・行・下のボタンが同じ段に並ぶ", async () => {
    for (const theme of ["default", "onyx"]) {
      const t = await part(
        "DateField",
        "date_field",
        ["DateTime"],
        1440,
        theme,
      );
      await t.act("press", "会議の開始を選ぶ");
      const pairs = await t.run<Record<string, [number, number][]>>(
        `(()=>{const seen=q=>[...document.querySelectorAll(q)].filter(e=>e.checkVisibility()),at=e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.height)]},button=n=>seen('button').find(e=>e.textContent===n),side=n=>seen('[role=group][aria-label="'+n+'"]')[0],first=n=>[...side(n).querySelectorAll('button')].find(e=>e.getBoundingClientRect().top>=side(n).getBoundingClientRect().top-1);
        return {見出し:[seen('[role=columnheader]')[0],side('時').previousElementSibling,side('分').previousElementSibling].map(at),行:[seen('[role=cell]')[0],first('時'),first('分')].map(at),ボタン:[button('今日を表示'),button('現在時刻')].map(at)}})()`,
      );
      for (const [name, list] of Object.entries(pairs))
        for (const one of list)
          assert.deepEqual(one, list[0], `${theme} ${name}`);
      assert.deepEqual([t.errors, t.requests], [[], []]);
    }
  });
  test("時刻の一覧は、キーで移り、ホイールでは値が変わらない", async () => {
    const t = await part("DateField", "date_field", ["Time"]);
    await t.act("press", "開始時刻の時刻を選ぶ");
    assert.equal(await focus(t), "10");
    await key(t, "ArrowDown");
    assert.equal(await focus(t), "11");
    const q = await t.run<{ x: number; y: number }>(
        "(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(document.activeElement.getBoundingClientRect())",
      ),
      top = () =>
        t.run<number>(
          "(e=>{while(e&&getComputedStyle(e).overflowY==='visible')e=e.parentElement;return e.scrollTop})(document.activeElement.parentElement)",
        ),
      before = await top(),
      shown = () =>
        t.run<string>(
          "[...document.querySelectorAll('[role=status]')].map(e=>e.textContent).find(x=>x.startsWith('選択中'))",
        );
    await t.input("Mouse", { type: "mouseWheel", ...q, deltaX: 0, deltaY: 90 });
    await settled(t);
    await settled(t);
    assert.ok((await top()) > before, "一覧は送られる");
    assert.equal(await shown(), "選択中：10:00");
    await key(t, "Enter");
    assert.equal(await shown(), "選択中：11:00");
    await t.act("press", "確定");
    assert.equal(
      (await t.run<readonly [string, number, number]>(state))[0],
      "11:00",
    );
  });
  test("狭い幅では対話で開き、キャンセルで元の値と操作へ戻る", async () => {
    const t = await part("DateField", "date_field", [], 390);
    await t.act("press", "提出期限の日付を選ぶ");
    assert.deepEqual(await t.run(state), ["2026-04-15", 0, 1]);
    assert.match(await focus(t), /^2026年4月15日/);
    await t.act("answer", "キャンセル");
    assert.deepEqual(await t.run(state), ["2026-04-15", 0, 0]);
    assert.equal(await focus(t), "提出期限の日付を選ぶ");
    await t.act("press", "提出期限の日付を選ぶ");
    await t.act("answer", "2026年4月20日");
    assert.deepEqual(await t.run(state), ["2026-04-20", 0, 0]);
  });
  test("直接の入力は、離れたときにそろえ、読めない文字は元へ戻して示す", async () => {
    const t = await part("DateField", "date_field");
    const write = (v: string) =>
      t.run(
        `(()=>{const e=document.querySelector('.system input');e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(v)});e.dispatchEvent(new Event('input',{bubbles:true}));e.blur();return 1})()`,
      );
    await write("2026/5/1");
    await settled(t);
    assert.equal(
      (await t.run<readonly [string, number, number]>(state))[0],
      "2026-05-01",
    );
    await write("2026-02-30");
    await settled(t);
    assert.equal(
      (await t.run<readonly [string, number, number]>(state))[0],
      "2026-05-01",
    );
    assert.match(
      await t.run<string>("document.querySelector('.system').textContent"),
      /2026-02-30/,
    );
  });
  test("読取専用と無効では、選ぶ面を開けない", async () => {
    for (const [choice, count] of [
      ["読取専用", 0],
      ["無効", 1],
    ] as const) {
      const t = await part("DateField", "date_field", [choice]);
      const buttons = await t.run<boolean[]>(
        "[...document.querySelector('.system').querySelectorAll('button')].map(b=>b.disabled)",
      );
      assert.deepEqual(buttons, Array(count).fill(true), choice);
    }
  });
  test("開閉をくり返しても、残る要素が増えない", async () => {
    const t = await part("DateField", "date_field", ["DateTime"], 1440, "onyx"),
      count = () => t.run<number>("document.querySelectorAll('*').length"),
      turn = async (n: number) => {
        for (let i = 0; i < n; i++) {
          await t.act("press", "会議の開始を選ぶ");
          await key(t, "Escape");
        }
      };
    await turn(2);
    const first = await count();
    await turn(10);
    assert.equal(await count(), first);
  });
  test("配色を環境が決める表示でも、選んだ日と時刻・今日・チェックとラジオの印が、面に溶けない", async () => {
    const t = await opened(
      "Screens/SCR-000036/index.html",
      "?mode=preview&brand=crdd&theme=onyx&scope=ui",
    );
    await t.forced(true);
    await t.act("press", "開催日時を選ぶ");
    await settled(t);
    // 印ごとの、線・面・図柄の色と、その後ろの面の色。
    const seen = await t.run<Record<string, [number, string, string]>>(
      `(()=>{const all=q=>[...document.querySelectorAll('dialog[open] '+q)].filter(e=>e.offsetWidth||e.getBoundingClientRect().width),behind=e=>{for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p).backgroundColor;if(!/^rgba\\(.*, 0\\)$/.test(c))return c}return ''},o={};
      const put=(name,es,of)=>{o[name]=[es.length,es.length?getComputedStyle(es[0])[of]:'',es.length?behind(es[0]):'']};
      put('日',all('button[aria-pressed=true]').filter(e=>/^2026年12月23日/.test(e.ariaLabel)),'borderTopColor');
      put('時刻',all('.time-picker-hour-chosen,.time-picker-minute-chosen'),'borderTopColor');
      put('今日',all('.calendar-today-mark'),'backgroundColor');
      put('印',all('input:checked+svg'),'color');
      return o})()`,
    );
    for (const [name, [count, color, canvas]] of Object.entries(seen)) {
      assert.ok(count > 0, name);
      assert.notEqual(color, canvas, name);
    }
    await t.forced(false);
  });
  test("検索の消去は、値があるときだけ示し、消した後は入力欄へ戻る", async () => {
    const t = await part("TextField", "text_field", ["Search"]);
    await t.run(
      "(()=>{const e=document.querySelector('.system input');e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'abc');e.dispatchEvent(new Event('input',{bubbles:true}));return 1})()",
    );
    await settled(t);
    // 標準の消去は、製品の書式で出さない。
    assert.match(
      readFileSync(
        join(repository, "04_UI/Design_System/Products/Workbench/themes.css"),
        "utf8",
      ),
      /search-cancel-button\s*\{\s*display:\s*none/,
    );
    await t.run(
      "(document.querySelector('.system button').focus(),document.querySelector('.system button').click(),1)",
    );
    await settled(t);
    assert.deepEqual(
      await t.run(
        "(s=>[s.querySelector('input').value,document.activeElement===s.querySelector('input'),s.querySelectorAll('button').length])(document.querySelector('.system'))",
      ),
      ["", true, 0],
    );
  });
  test("チェックとラジオは、標準の入力のまま働き、印は定義の面で描く", async () => {
    for (const [name, file, kind] of [
      ["Checkbox", "checkbox", "checkbox"],
      ["RadioButton", "radio_button", "radio"],
    ] as const) {
      const t = await part(name, file),
        seen = () =>
          t.run<[boolean, number, number, number]>(
            `(()=>{const e=[...document.querySelector('.system').querySelectorAll('input[type=${kind}]')].at(-1),r=e.getBoundingClientRect();return [e.checked,Number(getComputedStyle(e).opacity),Math.round(r.width),e.parentElement.querySelectorAll('svg').length]})()`,
          );
      assert.deepEqual(await seen(), [false, 0, 14, 0], name);
      await t.run(
        `([...document.querySelector('.system').querySelectorAll('input[type=${kind}]')].at(-1).labels[0].click(),1)`,
      );
      await settled(t);
      assert.deepEqual(await seen(), [true, 0, 14, 1], name);
    }
  });
});
