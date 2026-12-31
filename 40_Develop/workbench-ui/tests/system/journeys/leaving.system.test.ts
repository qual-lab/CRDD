/**
 * @packageDocumentation
 * @responsibility 共通枠の未保存の確認が、画面の配置に書いた対応（supports）だけから対象を決め、ソース管理のほかの編集画面・同時に置いた複数の編集画面でも、一つずつ一度だけ確かめて、断られたときと移れなかったときに、どの入力も失わないことを確かめる。書き忘れは、生成が止める。
 * @trace ERB-ST-052
 * @level ST
 * @scope 正式な UI-000021 の写しに、架空の編集画面（Memo）を置いた一時の生成物。共通枠の処理は変えない
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import {
  area,
  built,
  clean,
  copyDefinitions,
  generate,
} from "../../../../design-system-builder/tests/support/area.ts";
import {
  browserPath,
  shareBrowser,
} from "../../../../design-system-builder/tests/support/browser.ts";
import { screenDocument } from "../../../../design-system-builder/tests/support/minimal.ts";

const ui = "UI-000021",
  memo = "SCR-000901",
  before_ = "  {part:'Vacancy',of:'MainContent.Base'",
  wired = "supports:['LeaveGuard'],props:{decideLeave:event('decideLeave')";
/** 確認を、対話ではなく同じ場所に示す編集画面。確認の間も、ほかの操作を試せる。 */
const screen = `import {bind,event,present,type ScreenDefinition} from '@crdd/design'
import type {MemoMethods as Methods} from '@ui/Workbench/screens/${memo}'
export default {id:'${memo}',name:'Memo',
 properties:{name:'text',text:{type:'text',state:true,default:'空'},turn:{type:'text?',state:true}},
 events:{decideLeave:{args:['text','boolean']}},
 methods:{
  unsaved:{public:true,returns:'boolean',run:({text}:Methods)=>text!=='空'},
  confirmLeave:{public:true,args:['text'],run({setTurn}:Methods,turn:string){setTurn(turn)}},
  write({setText}:Methods){setText('書いた')},
  reply:{args:['boolean'],run({turn,setTurn,decideLeave}:Methods,go:boolean){if(!turn)return;setTurn(undefined);decideLeave(turn,go);decideLeave(turn,go)}}
 },
 composition:{group:[
  {part:'Write',of:'Button.Secondary',props:{onClick:event('write')},children:[{value:bind('name')},{value:'を書く'}]},
  {part:'Now',of:'Text.BodyMedium',children:[{value:bind('name')},{value:'＝'},{value:bind('text')}]},
  {group:[
   {part:'Drop',of:'Button.Secondary',props:{onClick:event('reply',true)},children:[{value:bind('name')},{value:'を捨てる'}]},
   {part:'Stay',of:'Button.Secondary',props:{onClick:event('reply',false)},children:[{value:bind('name')},{value:'を残す'}]}
  ],when:present('turn')}
 ]}
} satisfies ScreenDefinition
`;
/** 編集画面を、ソース管理の隣と、「ファイル」での繰り返しに置く。足すのは配置だけ。 */
function prepared(name: string, supports = wired): string {
  const root = area(name),
    at = (...x: string[]) => join(root, "04_UI/Definitions", ...x),
    file = at(ui, "definition.ts");
  copyDefinitions(root, () => true);
  mkdirSync(at(memo, "Samples"), { recursive: true });
  writeFileSync(at(memo, "definition.ts"), screen);
  writeFileSync(
    at(memo, "screen_definition.md"),
    screenDocument(memo, ui, "メモ"),
  );
  writeFileSync(
    at(memo, "Samples/sample.json"),
    '{"properties":{"name":"覚え"}}\n',
  );
  const old = readFileSync(file, "utf8"),
    next = old.replace(
      before_,
      () => `  {part:'Beside',of:'${memo}',when:all(working,equals('current','git')),${supports},name:'横'}},
  {part:'Sheet',of:'${memo}',when:equals('current','files'),each:{of:bind('workspaces'),as:'x',key:bind('x.id')},${wired},name:bind('x.name')}},
${before_}`,
    );
  assert.notEqual(next, old);
  // 組み込む側から届く失効を、通信の代わりに起こす通知。プロフィールの一つの操作に、この写しでだけ結び付ける。
  const opening = "openPersonal:event('openPersonal')",
    events = "\n events:{\n";
  assert.ok(next.includes(opening) && next.includes(events));
  writeFileSync(
    file,
    next
      .replace(opening, "openPersonal:event('lapse')")
      .replace(
        events,
        () =>
          `${events}  lapse:{returns:'text?',note:'失効が届いたことにする'},\n`,
      ),
  );
  const sample = at(ui, "Samples/sample.json"),
    made = JSON.parse(readFileSync(sample, "utf8"));
  made.events.lapse = [
    // 確認の途中で、組み込む側が使用先を確かめ直す。画面は残る。
    {
      from: { current: "files" },
      set: { access: { ...made.data.first, scope: "s10" } },
    },
    // 管理の画面を開いている間に、その資格だけを失う。
    {
      from: { current: "users" },
      set: {
        permitted: {
          repositories: true,
          workspaces: true,
          users: false,
          procedures: false,
          settings: true,
        },
      },
    },
    {
      from: { current: "git" },
      set: {
        access: {
          stage: "SignIn",
          session: "p9",
          scope: "s9",
          signIn: { status: "Ready", ended: "Expired" },
        },
        current: "start",
      },
    },
  ];
  made.events.detach = [
    {
      from: {},
      set: {
        permitted: {
          repositories: false,
          workspaces: false,
          users: false,
          procedures: false,
          settings: false,
        },
      },
    },
  ];
  // 連携を始めた後、結果が届くまでの間。
  for (const x of made.events.connectHost)
    x.set.profile = {
      id: "yk",
      name: "山田 香織",
      initials: "YK",
      role: "Developer",
      link: { status: "Working" },
    };
  made.events.signOut = [{ from: {}, set: { signingOut: true } }];
  // 結果を待ったままにするので、ログアウトした後のログインの例は、届かない場面になる。
  made.events.signIn = made.events.signIn.filter(
    (x: { from: { access: { scope: string } } }) =>
      x.from.access.scope !== "s8",
  );
  writeFileSync(sample, `${JSON.stringify(made, null, 1)}\n`);
  return root;
}
test("対応を書き忘れた編集画面は、確認の対象から黙って外れず、生成が止まる", async () => {
  const left = await generate(
    prepared("leaving-lack", wired.replace("supports:['LeaveGuard'],", "")),
  );
  assert.notEqual(left.code, 0);
  assert.match(
    left.error + left.out,
    /UI-000021 Beside：Memo は契約 LeaveGuard の unsaved・confirmLeave・decideLeave を持つのに、配置の supports に LeaveGuard がない/,
  );
});
describe("複数の編集画面の、未保存の確認", {
  concurrency: 2,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("leaving-profile");
  let out = "";
  before(async () => {
    out = await built(prepared("leaving"));
  });
  after(async () => {
    await browser.close();
    clean();
  });
  const opened = async (query = "state=tree") => {
    const t = await browser.tab(1440, 1000);
    after(() => t.close());
    await t.open(
      join(out, "Screens/SCR-000021/index.html"),
      `?mode=preview&brand=crdd&theme=default&${query}`,
    );
    await t.until("document.querySelector('.system button')");
    const named = "(e)=>(e.getAttribute('aria-label')??e.textContent).trim()",
      seen =
        "[...document.querySelectorAll('button,[role=option],[role=menuitemradio]')].filter(e=>e.checkVisibility())",
      press = async (n: string) => {
        await t.run(
          `(()=>{const e=${seen}.filter(e=>(${named})(e).includes(${JSON.stringify(n)})).at(-1);if(!e)throw Error('ない ${n}／'+${seen}.map(${named}).join('｜'));e.focus();e.click();return 1})()`,
        );
        await t.run(
          "new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r(1)),60)))",
        );
      };
    return Object.assign(t, {
      press,
      /** 左の機能の入口を押す。画面の中にも、同じ語を含む操作がある。 */
      go: (n: string) =>
        t.run(
          `(()=>{const e=[...document.querySelectorAll('nav button')].filter(e=>e.checkVisibility()).find(e=>(${named})(e)===${JSON.stringify(n)});if(!e)throw Error('入口がない ${n}');e.focus();e.click();return new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r(1)),60)))})()`,
        ),
      draft: async () => {
        await press("コミット ⌃");
        await t.run(
          "(()=>{const e=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'書きかけ');e.dispatchEvent(new Event('input',{bubbles:true}));return 1})()",
        );
      },
      /** 対話の数・メモの確認・残っている入力・現在地。 */
      now: () =>
        t.run<unknown>(
          `(()=>{const text=document.body.innerText;return {
dialogs:document.querySelectorAll('dialog[open]').length,
asks:${seen}.map(${named}).filter(x=>x.endsWith('を捨てる')),
draft:document.querySelector('textarea')?.value,
memos:text.match(/\\S+＝\\S+/g)??[],
at:[...new Set([...document.querySelectorAll('nav [aria-current]')].filter(e=>e.checkVisibility()).map(${named}))].join()}})()`,
        ),
    });
  };
  const both = { draft: "書きかけ", memos: ["横＝書いた"], at: "ソース管理" },
    quiet = { dialogs: 0, asks: [] };
  test("ソース管理のほかの編集画面も、配置を足しただけで対象になり、取り消すと残り、同意すると一度で移る", async () => {
    const t = await opened();
    await t.press("横を書く");
    await t.press("計画と作業");
    const asking = {
      dialogs: 0,
      asks: ["横を捨てる"],
      memos: ["横＝書いた"],
      at: "ソース管理",
    };
    assert.deepEqual(await t.now(), asking);
    await t.press("横を残す");
    assert.deepEqual(await t.now(), { ...asking, asks: [] });
    // 確認の間に別の移動を求めても、確認は一つのままで、後の移動だけが成立する。
    await t.press("計画と作業");
    await t.press("トピック");
    assert.deepEqual(await t.now(), asking);
    await t.press("横を捨てる");
    assert.deepEqual(await t.now(), {
      ...quiet,
      memos: [],
      // 着いた画面は、詳細の節の現在地も示す。
      at: "トピック,概要",
    });
    assert.deepEqual(t.errors, []);
  });
  test("同時に置いた編集画面は、置いた順に一つずつ確かめ、一つでも断れば移らず、どの入力も残す", async () => {
    const t = await opened();
    await t.draft();
    await t.press("横を書く");
    for (const stop of ["キャンセル", "横を残す"]) {
      await t.press("計画と作業");
      assert.deepEqual(await t.now(), { ...both, dialogs: 1, asks: [] });
      if (stop !== "キャンセル") {
        await t.press("破棄して移る");
        assert.deepEqual(await t.now(), {
          ...both,
          dialogs: 0,
          asks: ["横を捨てる"],
        });
      }
      await t.press(stop);
      assert.deepEqual(await t.now(), { ...both, ...quiet }, stop);
    }
    // すべてに同意しても、行き先に断られたら、どの入力も残る。
    await t.press("作業領域：");
    await t.press("spec-draft");
    await t.press("破棄して移る");
    await t.press("横を捨てる");
    assert.deepEqual(await t.now(), { ...both, ...quiet });
    assert.match(
      await t.run<string>("document.body.innerText"),
      /作業先は変えていません/,
    );
    await t.press("計画と作業");
    await t.press("破棄して移る");
    await t.press("横を捨てる");
    assert.deepEqual(await t.now(), {
      ...quiet,
      memos: [],
      // 着いた画面は、詳細の節の現在地も示す。
      at: "計画と作業,概要",
    });
    assert.deepEqual(t.errors, []);
  });
  test("管理の資格だけを失うと、管理の入口だけを閉じて作業は続き、本人の確認を失うと、重ねた表示も入力も閉じて入口へ移る", async () => {
    const t = await opened(),
      text = () => t.run<string>("document.body.innerText");
    await t.draft();
    await t.press("横を書く");
    const managed = () =>
      t.run<string[]>(
        "[...document.querySelectorAll('nav button')].filter(e=>e.checkVisibility()).map(e=>e.getAttribute('aria-label')??e.textContent.trim()).filter(x=>x==='ユーザー管理'||x==='設定')",
      );
    assert.deepEqual(await managed(), ["ユーザー管理", "設定"]);
    await t.press("別タブ");
    assert.deepEqual(await managed(), []);
    assert.deepEqual(await t.now(), { ...both, ...quiet });
    await t.press("リポジトリ：");
    assert.doesNotMatch(await text(), /リポジトリを管理/);
    await t.press("リポジトリ：");
    await t.press("プロフィール");
    await t.press("自分のデータと依頼");
    const left = await text();
    assert.match(left, /Google でログイン/);
    assert.doesNotMatch(left, /Atlas|山田|横＝|ソース管理/);
    assert.equal(
      await t.run("document.activeElement.textContent.trim()"),
      "Google でログイン",
      "消えた画面の代わりに、入口の操作へ焦点を移す",
    );
    assert.equal(
      await t.run("document.querySelectorAll('dialog[open],textarea').length"),
      0,
    );
    assert.deepEqual(t.errors, []);
  });
  test("開いている管理の資格を失うと、内容の代わりに理由と戻る所を示し、作業は続けられる", async () => {
    const t = await opened(),
      text = () => t.run<string>("document.body.innerText");
    await t.press("ユーザー管理");
    await t.press("プロフィール");
    await t.press("自分のデータと依頼");
    assert.match(await text(), /ユーザー管理は、今の権限では開けません/);
    await t.press("閉じる");
    await t.press("ソース管理へ戻る");
    assert.equal(((await t.now()) as { at: string }).at, "ソース管理");
    assert.deepEqual(t.errors, []);
  });
  test("確認の途中で使用先が外から替わったら、待っていた移動を捨て、残った確認への答えでは移らない", async () => {
    const t = await opened();
    await t.go("ファイル");
    await t.press("ui-perfを書く");
    await t.press("会議");
    const asked = (await t.now()) as { asks: string[]; at: string };
    assert.deepEqual(asked.asks, ["ui-perfを捨てる"]);
    await t.press("プロフィール");
    await t.press("自分のデータと依頼");
    await t.press("閉じる");
    await t.press("ui-perfを捨てる");
    assert.equal(((await t.now()) as { at: string }).at, asked.at);
    // 改めて移れば、改めて確かめる。
    await t.press("会議");
    await t.press("ui-perfを捨てる");
    assert.equal(((await t.now()) as { at: string }).at, "会議,要約");
    assert.deepEqual(t.errors, []);
  });
  test("連携とログアウトの結果を待つ間は、焦点を残したまま、もう一度は受けない", async () => {
    const t = await opened(),
      held = () =>
        t.run(
          "(e=>[e.textContent.trim(),e.getAttribute('aria-disabled')])(document.activeElement)",
        );
    await t.press("プロフィール");
    await t.press("ログアウト");
    assert.deepEqual(await held(), ["ログアウトしています", "true"]);
    const link = await opened("entry=unlinked");
    await link.press("プロフィール");
    await link.press("連携する");
    assert.deepEqual(
      await link.run(
        "(e=>[e.textContent.trim(),e.getAttribute('aria-disabled')])(document.activeElement)",
      ),
      ["処理しています", "true"],
    );
    assert.deepEqual([t.errors, link.errors], [[], []]);
  });
  test("繰り返して置いた編集画面も、書いたものだけを、それぞれ一度ずつ確かめる", async () => {
    const t = await opened();
    await t.go("ファイル");
    const names = ((await t.now()) as { memos: string[] }).memos.map(
      (x) => x.split("＝")[0],
    );
    assert.ok(names.length > 2);
    const [first, , third] = names;
    await t.press(`${third}を書く`);
    await t.press(`${first}を書く`);
    await t.press("会議");
    const asks = async () => ((await t.now()) as { asks: string[] }).asks;
    assert.deepEqual(await asks(), [`${first}を捨てる`]);
    await t.press(`${first}を捨てる`);
    assert.deepEqual(await asks(), [`${third}を捨てる`]);
    await t.press(`${third}を捨てる`);
    assert.deepEqual(await t.now(), {
      ...quiet,
      memos: [],
      at: "会議,要約",
    });
    assert.deepEqual(t.errors, []);
  });
});
