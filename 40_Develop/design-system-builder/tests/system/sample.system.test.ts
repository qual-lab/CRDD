/**
 * @packageDocumentation
 * @responsibility 見本の置き方と中身：余分なファイルと書き間違いを一つずつ与え、生成と型検査の入口が所有者とパスを示して止まり、設計情報の解決は見本に左右されないこと、応答例の前提に合わない操作と、置いた側では試せない候補を対象外として示すことを、架空の製品で確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope Samples/sample.json の構造・参照・応答例・比較
 * @boundary 子プロセスとリポジトリ内の一時領域。通信は使わない
 */
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { checkSampleFolders } from "../../src/build/sample-folder.ts";
import { caseOption } from "../../src/contracts/sample.ts";
import {
  area,
  builder,
  built,
  clean,
  cli,
  generate,
  run,
} from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";
import { withNested } from "../support/methods.ts";
import { child, minimal, writeDefinitions } from "../support/minimal.ts";
const own = {
    id: "UI-000902",
    namespace: "Bazaar",
    udc: "UDC-000901",
    key: "Placard",
    scr: "SCR-000901",
  },
  json = (v: unknown) => `${JSON.stringify(v, null, 1)}\n`,
  at = (id: string) => `${id}/Samples/sample.json`;
type Files = Record<string, string>;
const base = (): Files => ({ ...minimal(), ...child(own) });
/** 見本の一部を足す。 */
const more = (id: string, extra: object, files: Files = base()): Files => ({
  ...files,
  [at(id)]: json({ ...JSON.parse(files[at(id)] ?? "{}"), ...extra }),
});
const describing = (root: string) =>
  run([cli, "describe", "--ui", own.id, "--root", root, own.scr]);
after(() => clean());
describe("見本の置き方", { concurrency: 3 }, () => {
  const added =
      (path: string, body = "{}\n") =>
      (): Files => ({
        ...base(),
        [path]: body,
      }),
    renamed = (from: string, to: string) => (): Files => {
      const { [from]: body = "", ...rest } = base();
      return { ...rest, [to]: body };
    };
  const faults: readonly [string, () => Files, string, string?][] = [
    [
      "参照されない JSON",
      added("CMP-000903/Samples/extra.json"),
      "CMP-000903/Samples/extra.json",
    ],
    [
      "以前の page.json",
      added("CMP-000901/Samples/page.json"),
      "CMP-000901/Samples/page.json",
    ],
    [
      "CSS",
      added("UI-000901/Samples/extra.css", ".x{color:red}\n"),
      "UI-000901/Samples/extra.css",
    ],
    [
      "TS",
      added("UDC-000901/Samples/extra.ts", "export const a=1\n"),
      "UDC-000901/Samples/extra.ts",
    ],
    [
      "TSX",
      added("SCR-000901/Samples/screen.tsx", "export const a=1\n"),
      "SCR-000901/Samples/screen.tsx",
    ],
    [
      "サブフォルダー",
      added("CMP-000903/Samples/more/sample.json"),
      "CMP-000903/Samples/more",
    ],
    [
      "ファイル名の大小文字違い",
      renamed(at("CMP-000902"), "CMP-000902/Samples/Sample.json"),
      "CMP-000902/Samples/Sample.json",
    ],
    [
      "フォルダー名の大小文字違い",
      renamed(at("CMP-000902"), "CMP-000902/samples/sample.json"),
      "CMP-000902/samples",
    ],
    ["空のフォルダー", base, "UI-000902/Samples/（空）", "UI-000902/Samples"],
  ];
  for (const [i, [name, files, path, folder]] of faults.entries())
    test(`${name}は、直接の検査・生成・型検査の入口が、所有者とパスを示して止める`, async () => {
      const root = area(`place-${i}`),
        definitions = join(root, "04_UI/Definitions"),
        copied = join(root, "40_Develop/design-system-builder"),
        message = `見本は Samples/sample.json 一つだけに書く ${path}`;
      writeDefinitions(root, files());
      if (folder) mkdirSync(join(definitions, folder));
      assert.throws(() => checkSampleFolders(definitions), { message });
      // 型検査の入口は、置いた場所のリポジトリを調べる。
      for (const d of ["src", "scripts", "package.json"])
        cpSync(join(builder, d), join(copied, d), { recursive: true });
      const [make, types, tell] = await Promise.all([
        generate(root),
        run([join(copied, "scripts/typecheck.ts")]),
        describing(root),
      ]);
      for (const [entry, r] of [
        ["生成", make],
        ["型検査", types],
      ] as const) {
        assert.equal(r.code, 1, entry);
        // 理由の行の終わりまで一致し、ほかの違反を含まない。
        assert.ok(
          r.error.split(/\r?\n/).some((x) => x.endsWith(message)),
          `${entry} ${r.error}`,
        );
      }
      assert.equal(tell.code, 0, tell.error);
      assert.equal(JSON.parse(tell.out).id, own.scr);
    });
  test("取り込んだ CRDD の共通の定義も、同じ検査で止める", async () => {
    const root = area("place-imported"),
      files = Object.entries(base()),
      of = (own: boolean) =>
        Object.fromEntries(
          files.filter(([p]) => /^(?:UI-000901|CMP-)/.test(p) !== own),
        );
    writeDefinitions(root, of(true));
    writeDefinitions(join(root, "00_CRDD"), of(false));
    const ok = await generate(root);
    assert.equal(ok.code, 0, ok.error);
    writeDefinitions(join(root, "00_CRDD"), {
      "CMP-000901/Samples/extra.json": "{}",
    });
    const r = await generate(root);
    assert.equal(r.code, 1);
    assert.match(r.error, /CMP-000901\/Samples\/extra\.json/);
  });
  test("二つの違反は、一度にすべて示す", () => {
    const root = area("place-many");
    writeDefinitions(root, {
      ...base(),
      "CMP-000901/Samples/a.json": "{}",
      "SCR-000901/Samples/b.css": "",
    });
    assert.throws(() => checkSampleFolders(join(root, "04_UI/Definitions")), {
      message:
        "見本は Samples/sample.json 一つだけに書く CMP-000901/Samples/a.json・SCR-000901/Samples/b.css",
    });
  });
  test("画面の配置にない名前の開始値は、使える名前を示して止まる", async () => {
    const root = area("start-name"),
      files = withNested(),
      path = "UI-000903/Samples/sample.json",
      made = JSON.parse(files[path] ?? "");
    writeDefinitions(root, {
      ...files,
      [path]: json({ ...made, starts: { Study: made.starts["Hall.Study"] } }),
    });
    const r = await generate(root);
    assert.equal(r.code, 1, r.out);
    assert.match(
      r.error,
      /UI-000903\/Samples starts：画面の配置にない名前 Study（使える名前：.*Hall\.Study/,
    );
  });
});
const sample = (path: string) => ({ $: "sample", path });
/** 答えを求める通知を持つ画面。答えを受け取った後に、内部の回数を一つ足す。 */
const asking = (extra: object): Files => ({
  ...base(),
  "SCR-000901/definition.ts":
    "import {bind,event,type ScreenDefinition} from '@crdd/design'\nimport type {ShelfMethods as Methods,ShelfScope as Scope} from '@ui/Bazaar/screens/SCR-000901'\n" +
    "export default {id:'SCR-000901',name:'Shelf',properties:{name:'text',items:'text[]',count:{type:'number',state:true,default:0},line:{type:'text',get:({count}:Scope)=>'回数'+count}},events:{ask:{args:['text'],returns:'boolean'}},methods:{tap:{args:['text'],run:({ask,setCount}:Methods,x:string)=>{ask(x);setCount(n=>n+1)}}},composition:{part:'Board',of:'Placard.Primary',props:{label:bind('name'),items:bind('items'),onOpen:event('tap')},children:[{value:bind('line')}]}} satisfies ScreenDefinition\n",
  [at(own.scr)]: json({ properties: { name: "甲", items: ["一"] }, ...extra }),
});
const replies = (...ask: object[]) => asking({ events: { ask } });
/** 並びを受け取る画面。要素のある例とない例を持ち、応答は要素 a の数を替える。 */
const listing = (from: object): Files => {
  const files = asking({
      properties: { name: "甲", items: ["一"], rows: [{ id: "a", n: 1 }] },
      options: { 行: { あり: {}, なし: { rows: [] } } },
      events: {
        ask: [
          {
            args: ["甲"],
            from,
            returns: true,
            set: {
              rows: {
                $: "change",
                to: { $: "items", key: "id", change: { a: { n: 2 } } },
              },
            },
          },
        ],
      },
    }),
    path = "SCR-000901/definition.ts";
  return {
    ...files,
    [path]: String(files[path])
      .replace(
        "properties:{",
        "types:{Row:{id:'text',n:'number'}},properties:{rows:{type:'Row[]',default:[]},",
      )
      .replace(
        "({count}:Scope)=>'回数'+count",
        "({count,rows}:Scope)=>'回数'+count+rows.length",
      ),
  };
};
describe("見本の中身", { concurrency: 4 }, () => {
  const linked = (path: string) => () =>
    more(own.scr, { data: { a: sample(path) } });
  const faults: readonly [string, () => Files, RegExp][] = [
    [
      "JSON ではない見本",
      () => ({ ...base(), [at("CMP-000903")]: "{" }),
      /JSON を読めない .*CMP-000903[\\/]Samples[\\/]sample\.json/,
    ],
    [
      "知らない項目",
      () => more(own.scr, { example: {} }),
      /SCR-000901.*example/,
    ],
    [
      "以前の書き方の参照",
      linked("SCR-000901/page.properties"),
      /見本の参照が不正 SCR-000901\/page\.properties（見本の参照は sample から始める/,
    ],
    [
      "ない所有者への参照",
      linked("CMP-000999/sample.data.a"),
      /見本の参照が不正 CMP-000999\/sample\.data\.a（所有者がない/,
    ],
    [
      "見本を持たない所有者への参照",
      linked("UI-000902/sample.data.a"),
      /見本の参照が不正 UI-000902\/sample\.data\.a（所有者に見本がない/,
    ],
    [
      "ない項目への参照",
      linked("SCR-000901/sample.data.gone"),
      /見本の参照が不正 SCR-000901\/sample\.data\.gone（項目がない gone/,
    ],
    [
      "参照の余分な項目",
      () =>
        more(own.scr, {
          data: { a: { ...sample("SCR-000901/sample.data.b"), at: 0 }, b: {} },
        }),
      /見本の参照が不正 SCR-000901\/sample\.data\.b（余分な項目 at/,
    ],
    [
      "参照の循環",
      () =>
        more(own.scr, {
          data: {
            a: sample("SCR-000901/sample.data.b"),
            b: sample("SCR-000901/sample.data.a"),
          },
        }),
      /見本の参照が不正 SCR-000901\/sample\.data\.[ab]（参照の循環/,
    ],
    [
      "継承元ではない所有者への参照",
      () =>
        more("CMP-000903", {
          data: { a: sample("UDC-000901/sample.properties") },
        }),
      /見本の参照が不正 UDC-000901\/sample\.properties（継承元ではない所有者の見本を読んでいる/,
    ],
    [
      "型の違う値",
      () => more(own.scr, { properties: { name: "架空", items: "一" } }),
      /SCR-000901.*properties.*items/,
    ],
    [
      "前提に当てはまる値のない応答例",
      () => replies({ args: ["甲"], from: { items: ["九"] }, returns: true }),
      /SCR-000901.*events\.ask\[0\]：前提に当てはまる見本の値がない items/,
    ],
    [
      "前提を書かずに値を入れ替える応答例",
      () => replies({ args: ["甲"], returns: true, set: { items: ["二"] } }),
      /SCR-000901.*events\.ask\[0\]：答えと一緒に値を入れ替える例に、前提（from）がない/,
    ],
    [
      "同時に当てはまる応答例",
      () =>
        replies(
          { args: ["甲"], from: { items: ["一"] }, returns: true },
          { args: ["甲"], from: { name: "甲" }, returns: false },
        ),
      /SCR-000901.*events\.ask\[1\]：同じ通知に当てはまる応答が二つある/,
    ],
    [
      "戻り値の型が違う応答例",
      () => replies({ args: ["甲"], returns: "はい" }),
      /SCR-000901.*events\.ask\[0\]：.*戻り値/,
    ],
    [
      "引数のほかに書いた、どの値でもよい印",
      () =>
        replies({ args: ["甲"], from: { name: { $: "any" } }, returns: true }),
      /SCR-000901.*events\.ask\[0\]：どの値でもよい印は、応答例の引数にだけ書く name/,
    ],
    [
      "前提に合う例の一つにだけ要素がない、一部だけの変更",
      () => listing({}),
      /SCR-000901.*events\.ask\[0\]\.rows ：今の並びにない id a/,
    ],
  ];
  for (const [i, [name, files, expected]] of faults.entries())
    test(`${name}は、所有者を示して生成を止め、設計情報の解決は止めない`, async () => {
      const root = area(`body-${i}`);
      writeDefinitions(root, files());
      const [make, tell] = await Promise.all([
        generate(root),
        describing(root),
      ]);
      assert.equal(make.code, 1, make.out);
      assert.match(make.error, expected);
      assert.equal(tell.code, 0, tell.error);
    });
  test("要素があることを前提に書いた、一部だけの変更は、要素のない例があっても生成できる", async () => {
    const root = area("body-part");
    writeDefinitions(
      root,
      listing({ rows: { $: "items", key: "id", has: { a: {} } } }),
    );
    await built(root);
  });
  test("同じファイル・共有元・部品どうしの参照と、共有データだけの UI、見本を持たない UI は、そのまま生成できる", async () => {
    const root = area("body-fine");
    let files = more("UI-000901", {
      data: { words: { shared: "共有元の札" } },
    });
    files = more(
      "CMP-000902",
      {
        data: { own: { children: "文字の見本" } },
        properties: sample("CMP-000902/sample.data.own"),
      },
      files,
    );
    files = more(
      "CMP-000903",
      { properties: sample("CMP-000902/sample.data.own") },
      files,
    );
    files = more(
      own.udc,
      { properties: { label: sample("UI-000901/sample.data.words.shared") } },
      files,
    );
    writeDefinitions(root, files);
    const out = await built(root),
      made = readFileSync(join(out, "Products/Bazaar/gallery.js"), "utf8");
    assert.ok(made.includes("共有元の札"));
    assert.ok(made.split("文字の見本").length > 2);
    assert.ok(!Object.hasOwn(files, at(own.id)));
  });
});
/** 画面を置く UI。name は固定の値を渡し、items と ask だけを外へつなぐ。 */
const placing = (files: Files): Files => ({
  ...files,
  "UI-000902/definition.ts":
    "import {bind,event,type UIDefinition} from '@crdd/design'\n" +
    "export default {id:'UI-000902',namespace:'Bazaar',inherits:'UI-000901',name:'Shop',surface:{brand:bind('brand'),theme:bind('theme'),narrow:bind('narrow')},properties:{brand:'text',theme:'text',narrow:{type:'boolean',condition:'Narrow'},rows:'text[]'},events:{onAsk:{args:['text'],returns:'boolean'}},composition:{part:'Area',of:'Slab.Core',children:[{part:'Shelf',of:'SCR-000901',props:{name:'甲',items:bind('rows'),ask:event('onAsk')}}]}} satisfies UIDefinition\n",
  [at(own.id)]: json({
    with: ["SCR-000901"],
    properties: {
      brand: { $: "viewing", path: "brand" },
      theme: { $: "viewing", path: "theme" },
    },
  }),
});
describe("見本の画面", {
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("live-profile");
  let t: Tab,
    page = "",
    part = "";
  const frame = "mode=preview",
    press =
      "[...document.querySelectorAll('button')].find(b=>b.textContent==='開く').click()",
    text = "document.querySelector('.system').innerText",
    lacks =
      "[...document.querySelectorAll('*')].filter(e=>!e.children.length&&e.textContent.includes('見本の対象外')&&e.checkVisibility()).map(e=>e.textContent).join()",
    shows = (x: string) =>
      t.until(
        `document.querySelector('.system')&&${text}.includes('${x}')`,
        frame,
      );
  before(async () => {
    const root = area("live");
    writeDefinitions(
      root,
      more(
        own.udc,
        {
          properties: { children: "見本" },
          options: {
            組: {
              甲: { label: "甲札", items: ["一行目"] },
              乙: { label: "乙札" },
            },
          },
          comparison: {
            columns: "組",
          },
        },
        placing(
          asking({
            options: { 名: { 甲: { name: "甲" }, 丙: { name: "丙" } } },
            events: {
              ask: [
                {
                  args: ["甲"],
                  from: { items: ["一"] },
                  returns: true,
                  set: { items: ["二"] },
                },
              ],
            },
            cases: {
              受理: {},
              拒否: {
                ask: [{ args: ["甲"], from: { name: "甲" }, returns: false }],
              },
            },
            view: {
              address: { 名: "name", [caseOption]: "answer" },
              begin: ["名"],
            },
          }),
        ),
      ),
    );
    const out = await built(root);
    page = join(out, "Screens/SCR-000901/index.html");
    part = join(out, "Products/Bazaar/Components/Placard/index.html");
    t = await browser.tab();
  });
  after(() => browser.close());
  for (const [name, view] of [
    ["画面だけの表示", "?view=single"],
    ["UI に置いた表示", ""],
  ] as const)
    test(`${name}で、前提の合う操作だけが値を替え、合わなくなった操作は対象外と知らせて、その先の処理と値を止める`, async () => {
      await t.open(page, view);
      await shows("回数0");
      await t.run(press, frame);
      await shows("回数1");
      await shows("二");
      assert.equal(await t.run(lacks), "");
      // 値が替わったので、同じ操作でも同じ例は使えない。
      await t.run(press, frame);
      await t.until(`${lacks}.includes('いまの表示データでは使えません')`);
      const now = await t.run<string>(text, frame);
      assert.match(now, /回数1/);
      assert.match(now, /二/);
      assert.deepEqual(t.errors, []);
    });
  test("例のない操作は、成功にも失敗にもせず、対象外と知らせる", async () => {
    await t.open(page, "?view=single&name=v1");
    await shows("丙");
    await t.run(press, frame);
    await t.until(`${lacks}.includes('応答例はありません')`);
    assert.match(await t.run<string>(text, frame), /回数0/);
    assert.deepEqual(t.errors, []);
  });
  test("置く側がつないでいない値を変える候補は、選択肢に残したまま、この表示では試せないと知らせる。画面だけの表示では試せる", async () => {
    await t.open(page, "?name=v1");
    await t.until(`${lacks}.includes('名「丙」は、この表示では試せません')`);
    assert.match(await t.run<string>(text, frame), /甲/);
    assert.doesNotMatch(await t.run<string>(text, frame), /丙/);
    await t.open(page, "?view=single&name=v1");
    await shows("丙");
    assert.equal(await t.run(lacks), "");
    assert.deepEqual(t.errors, []);
  });
  test("選んだ応答条件の例を、置く側の表示で使えないときは、共通の例の答えに替えず、画面だけの表示を案内する", async () => {
    await t.open(page, "?answer=v1");
    await shows("回数0");
    await t.run(press, frame);
    await t.until(`${lacks}.includes('「画面だけ」の表示で試せます')`);
    assert.match(await t.run<string>(text, frame), /回数0/);
    await t.open(page, "?view=single&answer=v1");
    await shows("回数0");
    await t.run(press, frame);
    await shows("回数1");
    assert.equal(await t.run(lacks), "");
    assert.deepEqual(t.errors, []);
  });
  /** 画面を別に作り、「開く」を押した後の表示と知らせを読む。 */
  const pressed = async (
    name: string,
    line: string,
    run: string,
    extra: object,
    query: string,
    more = "",
    // 操作のほかに、描いた後の処理からも呼ぶときの、見本を置く定義の書き足し。
    child = "",
  ) => {
    const root = area(name),
      files = asking(extra),
      file = "SCR-000901/definition.ts",
      asks = (line + run + more).includes("look(");
    writeDefinitions(root, {
      ...files,
      [file]: (files[file] ?? "")
        .replace("({count}:Scope)=>'回数'+count", line)
        .replace("ask(x);setCount(n=>n+1)", run)
        .replace("({ask,", asks ? "({ask,look,setGot," : "({ask,setGot,")
        .replace("count:{", "got:{type:'text',state:true,default:'-'},count:{")
        .replace(
          "returns:'boolean'}}",
          `returns:'boolean'}${asks ? ",look:{args:['text'],returns:'text'}" : ""}}`,
        )
        .replace("methods:{", `methods:{${more}`)
        .replace("children:[", `children:[${child}`),
    });
    const out = await built(root);
    await t.open(
      join(out, "Screens/SCR-000901/index.html"),
      `?view=single${query}`,
    );
    await shows("回数0");
    await t.run(press, frame);
    await t.until(`${lacks}.includes('見本の対象外')`);
    assert.deepEqual(t.errors, []);
    return {
      shown: await t.run<string>(text, frame),
      told: await t.run<string>(lacks),
    };
  };
  const line = "({count,got}:Scope)=>'回数'+count+got",
    from = (item: string) => ({ from: { items: [item] } });
  test("操作の後に初めて描画から呼ばれる問い合わせに例がなくても、画面を消さずに知らせる", async () => {
    const { shown, told } = await pressed(
      "live-late",
      "({count,look}:Scope)=>'回数'+count+(count?look('先'):'')",
      "ask(x);setGot('');setCount(n=>n+1)",
      { events: { ask: [{ args: ["甲"], returns: true }] } },
      "",
    );
    assert.match(shown, /回数1/);
    assert.match(told, /look（先） への応答例はありません/);
  });
  test("描画からの例のない問い合わせが二通りあっても、描き直しを繰り返さない", async () => {
    const { told } = await pressed(
      "live-calm",
      "({count,items,look}:Scope)=>{const g=globalThis as {drawn?:number};g.drawn=(g.drawn??0)+1;return '回数'+count+look(items[0]??'')+look('次')}",
      "ask(x);setCount(n=>n+1)",
      {
        events: {
          ask: [{ args: ["甲"], returns: true }],
        },
      },
      "",
    );
    assert.match(told, /look（次）/);
    const drawn = () => t.run<number>("globalThis.drawn", frame),
      was = await drawn();
    await new Promise((done) => setTimeout(done, 500));
    assert.equal(await drawn(), was);
  });
  for (const [kind, name, child] of [
    [
      "実寸の知らせ",
      "live-measured",
      "{part:'Gauge',of:'@Region',props:{onMeasure:event('sized')},children:[{value:'測'}]},",
    ],
    [
      "描き終わりの知らせ",
      "live-settled",
      "{part:'Gauge',of:'@Region',props:{watch:bind('items'),onSettled:event('sized')},children:[{value:'測'}]},",
    ],
    [
      "表示位置の知らせ",
      "live-moved",
      "{part:'Gauge',of:'@Region',props:{role:'Canvas',label:bind('name'),contentWidth:80,contentHeight:40,onView:event('sized')},children:[{value:'測'}]},",
    ],
  ] as const)
    test(`${kind}からの例のない問い合わせも、画面を消さず、処理を繰り返さずに知らせる`, async () => {
      const { shown, told } = await pressed(
        name,
        line,
        "setCount(n=>n+1);ask(x)",
        { events: { ask: [{ args: ["甲"], returns: true }] } },
        "",
        "sized:{run:({look}:Methods)=>{const g=globalThis as {sized?:number};g.sized=(g.sized??0)+1;look('測')}},",
        child,
      );
      assert.match(shown, /回数1-/);
      assert.match(told, /look（測） への応答例はありません/);
      const sized = () => t.run<number>("globalThis.sized", frame),
        was = await sized();
      assert.ok(was > 0);
      await new Promise((done) => setTimeout(done, 500));
      assert.equal(await sized(), was);
    });
  test("描画で呼ばれたことのある問い合わせも、操作から例なしで呼べば、その先の処理を止める", async () => {
    const { shown, told } = await pressed(
      "live-both",
      "({count,got,look}:Scope)=>'回数'+count+got+look('初')",
      "setGot(look('後'));setCount(n=>n+1);ask(x)",
      { events: { look: [{ args: ["初"], returns: "済" }] } },
      "",
    );
    assert.match(shown, /回数0-済/);
    assert.match(told, /look（後）/);
  });
  test("一つの操作で続けて要求しても、二つ目は、一つ目の応答で変わった値に照らす", async () => {
    const { shown, told } = await pressed(
      "live-twice",
      line,
      "const a=ask(x),b=ask('乙');setGot(a+'/'+b);setCount(n=>n+1)",
      {
        events: {
          ask: [
            {
              args: ["甲"],
              ...from("一"),
              returns: true,
              set: { items: ["二"] },
            },
            {
              args: ["乙"],
              ...from("一"),
              returns: true,
              set: { items: ["三"] },
            },
          ],
        },
      },
      "",
    );
    assert.match(shown, /回数0-/);
    assert.match(shown, /二/);
    assert.doesNotMatch(shown, /三/);
    assert.match(
      told,
      /ask（乙） への応答例は、いまの表示データでは使えません/,
    );
  });
  test("選んだ応答条件の前提が合わないときは、共通の例の答えに替えず、対象外と知らせる", async () => {
    const { shown, told } = await pressed(
      "live-case",
      line,
      "setGot(String(ask(x)));setCount(n=>n+1)",
      {
        properties: { name: "甲", items: ["二"] },
        options: { 名: { あ: { items: ["二"] }, い: { items: ["一"] } } },
        events: { ask: [{ args: ["甲"], ...from("二"), returns: true }] },
        cases: {
          受理: {},
          拒否: { ask: [{ args: ["甲"], ...from("一"), returns: false }] },
        },
        view: { address: { [caseOption]: "answer" }, begin: [caseOption] },
      },
      "&answer=v1",
    );
    assert.match(shown, /回数0-/);
    assert.match(told, /いまの表示データでは使えません/);
  });
  test("最初の接続の合図を枠の中が受け取れなくても、待ち始めの合図でつなぎ直し、知らせを失わない", async () => {
    // 窓口の用意が枠の読込みより後になった場合を、最初の合図を一度だけ捨てて作る。
    const undo = await t.inject(
      "if(window!==parent){let lost=false;addEventListener('message',e=>{if(e.data==='visual-design:connect'&&!lost){lost=true;window.dropped=true;e.stopImmediatePropagation()}},true)}",
    );
    await t.open(page, "?name=v1");
    await t.until("window.dropped", frame);
    await t.until(`${lacks}.includes('この表示では試せません')`);
    await undo();
  });
  test("選択肢を軸にした比較は、列ごとに選んだ姿を描き、最初の候補の値をほかの列へ残さない", async () => {
    await t.open(part);
    const cells =
      "[...document.querySelectorAll('#gallery *')].filter(e=>e.checkVisibility()&&/^(甲札|乙札|一行目)$/.test(e.textContent.trim())&&!e.children.length).map(e=>e.textContent.trim())";
    await t.until(`${cells}.includes('乙札')`);
    const seen = await t.run<string[]>(cells);
    // 上の見本（甲）と比較の甲の列だけが、一行目を持つ。
    assert.equal(
      seen.filter((x) => x === "一行目").length,
      seen.filter((x) => x === "甲札").length,
      seen.join(),
    );
    assert.deepEqual(t.errors, []);
  });
});
