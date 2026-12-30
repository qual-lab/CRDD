/**
 * @packageDocumentation
 * @responsibility 置いた部品の公開の処理（Methods）だけを、置いた側が呼べること。書き間違い・実装の漏れ・ない配置を、所有者と配置の名前を示して生成と型検査が止めることを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 架空の部品・UI・画面の間の呼び出し
 * @boundary リポジトリ内の一時領域と子プロセス
 */
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { area, builder, clean, generate, run, walk } from "../support/area.ts";
import {
  annex,
  bazaar,
  console_,
  hall,
  kiosk,
  lone,
  roster,
  study,
  withMethods,
  withNested,
} from "../support/methods.ts";
import { writeDefinitions } from "../support/minimal.ts";
after(() => clean());
type Edit = readonly [file: string, from: string, to: string];
const at = (id: string) => `${id}/definition.ts`;
/** 足した通知を、処理から出す。 */
const asks: Edit = [
  at(roster),
  "run({items,children}:Methods,index:number=0){",
  "run({items,children,onAsk}:Methods,index:number=0){void onAsk?.();",
];
/** 架空の定義の一部を変える。変わらない指定は、試験の誤りとして止める。 */
function edited(edits: readonly Edit[]): Record<string, string> {
  const files = withMethods();
  for (const [file, from, to] of edits) {
    const old = files[file] ?? "",
      next = old.replace(from, () => to);
    assert.notEqual(next, old, `${file} ${from}`);
    files[file] = next;
  }
  return files;
}
const second = "setSaid(String(children.Second.focus(1)))",
  first = "call('First.focus',2)";
describe("公開の処理の書き間違いは、生成が止める", { concurrency: 4 }, () => {
  const cases: readonly (readonly [
    name: string,
    edits: readonly Edit[],
    expected: RegExp,
  ])[] = [
    [
      "存在しない配置を処理から呼ぶ",
      [[at(console_), second, "setSaid(String(children.Third.focus(1)))"]],
      /UDC-000903[\s\S]*Third/,
    ],
    [
      "未定義の処理を呼ぶ",
      [[at(console_), second, "children.Second.jump()"]],
      /UDC-000903[\s\S]*Second[\s\S]*jump/,
    ],
    [
      "公開していない処理を呼ぶ",
      [
        [
          at(roster),
          "focus:{public:true,args:['number?'],returns:'boolean'",
          "focus:{args:['number?'],returns:'boolean'",
        ],
      ],
      /Roster[\s\S]*focus/,
    ],
    [
      "答えを求める通知へ、答えない処理をつなぐ",
      [
        [
          at(roster),
          "\nmethods:{focus",
          "\nevents:{onAsk:{optional:true,returns:'boolean'}},\nmethods:{focus",
        ],
        asks,
        [
          at(console_),
          "{label:'乙',items:bind('items')}",
          "{label:'乙',items:bind('items'),onAsk:call('First.step',1)}",
        ],
      ],
      /UDC-000903[\s\S]*First\.step：値を返さない/,
    ],
    [
      "答えを省ける通知へ、答えない処理をつなぐ",
      [
        [
          at(roster),
          "\nmethods:{focus",
          "\nevents:{onAsk:{optional:true,returns:'boolean?'}},\nmethods:{focus",
        ],
        asks,
        [
          at(console_),
          "{label:'乙',items:bind('items')}",
          "{label:'乙',items:bind('items'),onAsk:call('First.step',1)}",
        ],
      ],
      /UDC-000903[\s\S]*First\.step：値を返さない/,
    ],
    [
      "存在しない配置を構成から直接呼ぶ",
      [[at(console_), first, "call('Third.focus',2)"]],
      /UDC-000903[\s\S]*Third/,
    ],
    [
      "未定義の処理を構成から直接呼ぶ",
      [[at(console_), first, "call('First.jump')"]],
      /UDC-000903[\s\S]*First[\s\S]*jump/,
    ],
    [
      "引数の型が違う",
      [[at(console_), first, "call('First.focus','二')"]],
      /UDC-000903[\s\S]*First\.focus/,
    ],
    [
      "引数が多い",
      [[at(console_), first, "call('First.focus',2,3)"]],
      /UDC-000903[\s\S]*First\.focus/,
    ],
    [
      "必要な引数がない",
      [[at(console_), "call('First.step',1)", "call('First.step')"]],
      /UDC-000903[\s\S]*First\.step/,
    ],
    [
      "繰り返す配置を、キーなしに構成から呼ぶ",
      [[at(console_), first, "call('Each.focus')"]],
      /UDC-000903[\s\S]*Each/,
    ],
    [
      "差し込み口が求める公開の処理を、画面が持たない",
      [[at(study), " ask:{public:true,run(", " ask:{run("]],
      /UI-000902 Study[\s\S]*ask（外から呼ぶ処理には public: true を書く）/,
    ],
    [
      "差し込み口が求める処理を、画面が自分だけで使う",
      [
        [at(study), " ask:{public:true,run(", " ask:{run("],
        [
          at(study),
          "answer:{args:['boolean'],run({setAsking,decide}:Methods,go:boolean){",
          "answer:{args:['boolean'],run({ask,setAsking,decide}:Methods,go:boolean){ask();",
        ],
      ],
      /UI-000902 Study[\s\S]*Parting の処理を公開していない ask/,
    ],
    [
      "契約の処理の戻り値が違う",
      [
        [
          at(study),
          "unsaved:{public:true,returns:'boolean',run:({dirty}:Methods)=>dirty}",
          "unsaved:{public:true,returns:'text',run:({dirty}:Methods)=>String(dirty)}",
        ],
      ],
      /UI-000902 Study[\s\S]*unsaved：戻り値が合わない/,
    ],
    [
      "画面が、宣言した通知を起こさない",
      [
        [
          at(study),
          "run({setAsking,decide}:Methods,go:boolean){setAsking(false);decide(go)}",
          "run({setAsking}:Methods,_:boolean){setAsking(false)}",
        ],
      ],
      /SCR-000901：未接続の入力・操作 decide/,
    ],
    [
      "画面へ渡す値の型が違う",
      [[at(hall), "items:bind('items')", "items:'一'"]],
      /UI-000902[\s\S]*items/,
    ],
    [
      "画面の必須の入力を渡さない",
      [[at(hall), "room:bind('room'),", ""]],
      /UI-000902[\s\S]*必須の入力がない[\s\S]*room/,
    ],
    [
      "画面を名前で置く",
      [[at(hall), "of:'SCR-000901'", "of:'Study'"]],
      /名前ではなく ID で置く Study → SCR-000901/,
    ],
    [
      "登録のない画面",
      [[at(hall), "of:'SCR-000901'", "of:'SCR-000909'"]],
      /UI-000902[\s\S]*SCR-000909/,
    ],
    [
      "共通の UI が、製品の画面を置く",
      [
        [
          "UI-000901/definition.ts",
          '"id":"UI-000901",',
          '"id":"UI-000901",name:"Yard",composition:{part:"Study",of:"SCR-000901"},',
        ],
      ],
      /UI-000901[\s\S]*SCR-000901/,
    ],
    [
      "画面が、自分を置く UI を置く",
      [
        [
          at(study),
          "composition:{group:[",
          "composition:{group:[{part:'Back',of:'UI-000902',props:{current:'b',rooms:[],dirty:false,items:[],enter:event('took')}},",
        ],
        [
          at(study),
          "methods:{\n",
          "methods:{\n took:{args:['text'],run(_:Methods,_to:string){}},\n",
        ],
      ],
      /(?=[\s\S]*UI-000902)(?=[\s\S]*SCR-000901)[\s\S]*循環/,
    ],
    [
      "画面が置く側を選ぶ、以前の書き方",
      [
        [
          at(study),
          "name:'Study',",
          "name:'Study',frame:{use:'UI-000902',into:'children'},",
        ],
      ],
      /SCR-000901[\s\S]*frame（→ /,
    ],
    [
      "UI が共通枠を分けて書く、以前の書き方",
      [[at(hall), "name:'Hall',", "name:'Hall',frame:{name:'Hall'},"]],
      /UI-000902[\s\S]*frame（→ /,
    ],
    [
      "契約の処理を持つ画面を置いて、対応を書き忘れる",
      [[at(hall), "supports:['Parting'],", ""]],
      /UI-000902 Study：Study は契約 Parting の unsaved・ask・decide を持つのに、配置の supports に Parting がない/,
    ],
    [
      "ほかの配置には書き、もう一つに書き忘れる",
      [
        [
          at(hall),
          "decide:event('decide')}},",
          "decide:event('decide')}},{part:'Annex',of:'SCR-000901',props:{dirty:false,items:[],room:bind('room'),decide:event('decide')}},",
        ],
      ],
      /UI-000902 Annex：Study は契約 Parting の [\s\S]*supports に Parting がない/,
    ],
    [
      "契約の一部だけを持つ画面を置いて、対応を書かない",
      [
        [at(study), " ask:{public:true,run(", " ask:{run("],
        [at(hall), "supports:['Parting'],", ""],
      ],
      /UI-000902[\s\S]*Study は契約 Parting の unsaved・decide を持つのに/,
    ],
    [
      "契約の処理も通知も持たない画面に、対応を書く",
      [
        [
          at(hall),
          "composition:{group:[",
          "composition:{group:[{part:'Lone',of:'SCR-000902',supports:['Parting'],props:{note:'控え'}},",
        ],
      ],
      /UI-000902 Lone：Lone は、supports に書いた契約 Parting の処理も通知も持たない/,
    ],
    [
      "ない契約の一覧を読む",
      [
        [
          at(hall),
          "if(!children.Study?.unsaved())",
          "if(!children.Study?.unsaved()&&!supporters.Leaving.length)",
        ],
        [
          at(hall),
          "run({children,setGoing",
          "run({children,supporters,setGoing",
        ],
      ],
      /契約がない UI-000902[\s\S]*supporters\.Leaving/,
    ],
    [
      "登録のない契約への対応",
      [[at(hall), "supports:['Parting']", "supports:['Leaving']"]],
      /UI-000902[\s\S]*Leaving/,
    ],
    [
      "以前の、起動する側の印",
      [[at(hall), "rooms:'Room[]'", "rooms:{type:'Room[]',by:'Host'}"]],
      /UI-000902[\s\S]*rooms[\s\S]*by（→ /,
    ],
    [
      "型の項目に直に書いた候補の一覧",
      [
        [
          at(console_),
          "kind:'Components',owner:'Console'",
          "types:{Note:{tone:['Calm']}},kind:'Components',owner:'Console'",
        ],
      ],
      /型の項目は型の名前で書く Console[\s\S]*Note\.tone/,
    ],
    [
      "描画先を示す以前の印",
      [
        [
          at(console_),
          "kind:'Components',owner:'Console'",
          "web:true,kind:'Components',owner:'Console'",
        ],
      ],
      /Console web/,
    ],
    [
      "配置の名前の重複",
      [[at(console_), "{part:'Second',of", "{part:'First',of"]],
      /Console[\s\S]*First/,
    ],
  ];
  cases.forEach(([name, edits, expected], i) => {
    test(name, async () => {
      const root = area(`wrong-${i}`);
      writeDefinitions(root, edited(edits));
      const r = await generate(root, ["--ui", bazaar.id]);
      assert.equal(r.code, 1, r.out);
      assert.match(r.error, expected);
    });
  });
  test("定義につながらない固有の処理のファイルが残っている", async () => {
    const root = area("left");
    writeDefinitions(root, {
      ...withMethods(),
      [`${console_}/useConsole.ts`]: "export const useConsole=()=>({})\n",
    });
    const r = await generate(root, ["--ui", bazaar.id]);
    assert.equal(r.code, 1);
    assert.match(
      r.error,
      /設計の定義は definition\.ts だけに書く[\s\S]*UDC-000903\/useConsole\.ts/,
    );
  });
});
/** 型検査で分かる誤り。生成した型だけを使い、計算の本文を検査する。 */
describe("公開の処理の型", { concurrency: 3 }, () => {
  const checked = async (name: string, edits: readonly Edit[]) => {
    const root = area(name),
      work = join(root, "work");
    writeDefinitions(root, edited(edits));
    mkdirSync(work, { recursive: true });
    const made = await run([
      join(builder, "src/build/child.ts"),
      "compose",
      join(root, "04_UI/Definitions"),
      hall,
      work,
    ]);
    assert.equal(made.code, 0, made.error);
    const config = walk(work).find((f) => f.endsWith("tsconfig.json"));
    assert.ok(config);
    const r = await run([
      join(builder, "node_modules/typescript/bin/tsc"),
      "-p",
      config,
    ]);
    return { out: r.out, work };
  };
  test("正しい定義は通り、公開した処理だけが型の候補になる", async () => {
    const { out, work } = await checked("right", []);
    assert.equal(out, "");
    const made = readFileSync(
      walk(work).find((f) => /generated[\\/]Console\.tsx$/.test(f)) ?? "",
      "utf8",
    );
    const places = /export type ConsolePlaces=\{([\s\S]*?)\n\}/.exec(made)?.[1];
    assert.ok(places);
    // 条件付きは undefined を含み、繰り返しはキーで引き、公開の処理のない部品は現れない。
    assert.match(places, /First:/);
    assert.match(places, /Extra:[^\n]*undefined/);
    assert.match(places, /Each:[^\n]*\(key:[^\n]*undefined/);
    assert.doesNotMatch(places, /items|label|Knob/);
  });
  /** 算出値を足し、名前へ示す。 */
  const counted = (get: string): Edit[] => [
    [
      at(roster),
      "properties:{items:'text[]',label:'text'}",
      `properties:{items:'text[]',label:'text',count:{type:'number',get:${get}}}`,
    ],
    [at(roster), "label:bind('label')}", "label:concat(bind('count'))}"],
  ];
  test("算出値は、読む入力と戻り値を、定義の型で確かめる", async () => {
    const { out } = await checked(
      "derive",
      counted("({items}:{items:readonly string[]})=>items.length"),
    );
    assert.equal(out, "");
  });
  for (const [name, get] of [
    [
      "算出値が読む入力の型",
      "({items}:{items:readonly number[]})=>items.length",
    ],
    ["算出値の戻り値の型", "({items}:{items:readonly string[]})=>items"],
  ] as const)
    test(`${name}の違いは、型検査で分かる`, async () => {
      const { out } = await checked(`derive-${name}`, counted(get));
      assert.match(out, /not assignable/);
    });
  test("置いた部品の処理を、答えを求める通知へつなぐと、答えがそのまま返る", async () => {
    const { out } = await checked("answer", [
      [
        at(roster),
        "\nmethods:{focus",
        "\nevents:{onAsk:{optional:true,returns:'boolean'}},\nmethods:{focus",
      ],
      asks,
      [
        at(console_),
        "{label:'乙',items:bind('items')}",
        "{label:'乙',items:bind('items'),onAsk:call('First.focus',2)}",
      ],
    ]);
    assert.equal(out, "");
  });
  test("置いた部品の一覧を別の名前で受けても、呼ぶ配置に入口が付く", async () => {
    const { out, work } = await checked("alias", [
      [
        at(console_),
        "second({children,setSaid}:Methods){setSaid(String(children.Second.focus(1)))}",
        "second({children:kids,setSaid}:Methods){setSaid(String(kids.Second.focus(1)))}",
      ],
    ]);
    assert.equal(out, "");
    const made = readFileSync(
      walk(work).find((f) => /generated[\\/]Console\.tsx$/.test(f)) ?? "",
      "utf8",
    );
    assert.match(made, /ref\(["']Second["']/);
  });
  for (const [name, edit, expected] of [
    [
      "引数の型",
      [at(console_), second, "children.Second.focus('一')"],
      /not assignable/,
    ],
    [
      "戻り値の型",
      [at(console_), second, "setSaid(children.Second.focus(1))"],
      /boolean[\s\S]*not assignable|not assignable[\s\S]*boolean/,
    ],
    [
      "表示していないことのある配置",
      [
        at(console_),
        "String(children.Extra?.focus())",
        "String(children.Extra.focus())",
      ],
      /possibly 'undefined'/,
    ],
    [
      "処理の実装と、定義の約束",
      [
        at(roster),
        "if(x===undefined)return false;",
        "if(x===undefined)return 0;",
      ],
      /not assignable/,
    ],
  ] as const)
    test(`${name}の違いは、型検査で分かる`, async () => {
      const { out } = await checked(`type-${name}`, [edit]);
      assert.match(out, expected);
    });
  test("UI は画面・別の UI を ID で置き、同じ画面を複数の UI が、同時に二つでも置ける", async () => {
    const root = area("nested");
    writeDefinitions(root, withNested());
    const made = await generate(root);
    assert.equal(made.code, 0, made.error);
    const out = join(root, "04_UI/Design_System"),
      page = (at: string) => readFileSync(join(out, at), "utf8"),
      views = (at: string) =>
        JSON.parse(
          (/data-view-choices="([^"]+)"/.exec(page(at))?.[1] ?? "").replaceAll(
            "&quot;",
            '"',
          ),
        );
    assert.deepEqual(Object.keys(views(`Screens/${study}/index.html`)), [
      "UI-000902.Study",
      "single",
    ]);
    // 置かれた製品の中のページは、所属する製品のページと分ける。経路が複数なら、配置を選べる。
    assert.deepEqual(
      Object.keys(views(`Screens/${annex}/${study}/index.html`)),
      ["UI-000903.Hall.Study", "single"],
    );
    assert.deepEqual(
      Object.keys(views(`Screens/${kiosk}/${study}/index.html`)),
      ["UI-000904.Left", "UI-000904.Right", "single"],
    );
    // 置く UI のない画面も、画面だけで表示できる。
    assert.deepEqual(Object.keys(views(`Screens/${lone}/index.html`)), [
      "single",
    ]);
    // 所属する製品のページから、ほかの製品が置いた表示へ移れる。
    assert.match(
      page(`Screens/${study}/index.html`),
      new RegExp(`data-elsewhere="[^"]*${annex}[^"]*${kiosk}`),
    );
  });
  test("別の製品の画面を置いても、その画面の部品を、名前で直には使えない", async () => {
    const root = area("far"),
      files = withNested(),
      file = at(kiosk);
    files[file] = (files[file] ?? "").replace(
      "composition:{group:[",
      "composition:{group:[{part:'Far',of:'Roster.Primary',props:{items:[],label:'x'}},",
    );
    writeDefinitions(root, files);
    const r = await generate(root, ["--ui", kiosk]);
    assert.equal(r.code, 1);
    assert.match(r.error, /ほかの製品の部品は使えない UI-000904 → Roster/);
  });
  test("途中の UI が、置く画面の契約の変更を受けると、置く側の型検査で分かる", async () => {
    const root = area("nested-wrong");
    writeDefinitions(root, {
      ...withNested(),
      ...edited([[at(study), "room:'Place',", "room:'Place',depth:'number',"]]),
    });
    const r = await generate(root, ["--ui", annex]);
    assert.equal(r.code, 1);
    assert.match(r.error, /必須の入力がない[\s\S]*depth/);
  });
  test("契約に関わらない公開の処理を足しても適合は変わらず、公開の入力・処理・通知の変更は、型と閲覧画面へ届く", async () => {
    // 部品・画面のどちらも、定義だけを変える。一覧・閲覧画面・生成の側には手を入れない。
    const edits: readonly Edit[] = [
      [
        at(study),
        "methods:{\n",
        "methods:{\n refresh:{public:true,run(){}},\n",
      ],
      [
        at(console_),
        "groups:'text[]?'",
        "groups:'text[]?',mark:{type:'text?',note:'足した入力'}",
      ],
      [
        at(console_),
        "{part:'Said',of:'@Text',children:[{value:bind('said')}]}",
        "{part:'Said',of:'@Text',children:[{value:bind('said')}]},{part:'Mark',of:'@Text',when:present('mark'),children:[{value:bind('mark')}]}",
      ],
      [
        at(console_),
        "events:{onTold:{optional:true,args:['text']}}",
        "events:{onTold:{optional:true,args:['text','number?']},onMark:{optional:true}}",
      ],
      [
        at(console_),
        "focusFirst:{public:true",
        "remark:{public:true,args:['text'],run({onMark}:Methods,_:string){onMark?.()}},\n focusFirst:{public:true",
      ],
      [
        at(console_),
        "attr('Said','Fill',solid('Base.Ground.Ink.Color'))",
        "attr('Said','Fill',solid('Base.Ground.Ink.Color')),attr('Mark','Fill',solid('Base.Ground.Ink.Color'))",
      ],
    ];
    const root = area("shown");
    writeDefinitions(root, edited(edits));
    const [{ out, work }, r] = await Promise.all([
      checked("changed", edits),
      generate(root, ["--ui", bazaar.id]),
    ]);
    assert.equal(out, "");
    assert.equal(r.code, 0, r.error);
    const typed = readFileSync(
      walk(work).find((f) => /generated[\\/]Console\.tsx$/.test(f)) ?? "",
      "utf8",
    );
    assert.match(typed, /mark\?:string/);
    assert.match(typed, /onMark\?:/);
    assert.match(typed, /ConsoleHandle=\{[\s\S]*?remark/);
    const shown = JSON.parse(
      readFileSync(
        join(root, "04_UI/Design_System/Products/Bazaar/product.json"),
        "utf8",
      ),
    ) as { pages: { id: string; contract?: Record<string, object> }[] };
    const own = shown.pages.find((p) => p.id === "Console")?.contract as Record<
      string,
      Record<string, unknown>
    >;
    assert.deepEqual(own.properties?.mark, {
      type: "text?",
      note: "足した入力",
    });
    assert.ok(own.events?.onMark);
    assert.deepEqual(own.methods?.remark, { args: ["text"] });
    assert.deepEqual(Object.keys(own.methods ?? {}).sort(), [
      "focusFirst",
      "remark",
    ]);
    // 状態と、公開していない処理は、閲覧画面へ出さない。
    assert.doesNotMatch(JSON.stringify(own), /second|reveal|"said"|"open"/);
    // 描画のどこにもつながらない公開入力は、定義の検査で分かる。
    const alone = area("lost");
    writeDefinitions(
      alone,
      edited([[at(roster), "label:'text'}", "label:'text',mark:'text?'}"]]),
    );
    const lost = await generate(alone, ["--ui", bazaar.id]);
    assert.equal(lost.code, 1);
    assert.match(lost.error, /UDC-000902：未接続の入力・操作 mark/);
  });
});
