/**
 * @packageDocumentation
 * @responsibility 画面遷移の抽出が、隣で独立に開く領域・外からの操作で閉じる表示・焦点の違い・標準の処理と同じ名前の公開の処理・リンクを落とさず、量の上限に当たった所を黙って省かないことを、架空の画面で確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 画面遷移の抽出の、場面の替わり方と量の上限
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import type { FlowBook, Shown } from "../../src/build/flow.ts";
import { area, clean, run } from "../support/area.ts";
import { harbor, quay, withFlow } from "../support/flow.ts";
import { partFiles, writeDefinitions } from "../support/minimal.ts";

after(clean);
type Screen = {
  properties: string;
  methods: string;
  composition: readonly string[];
  /** 外へ渡す通知。 */
  events?: string;
  /** 定義の外側に書く宣言。 */
  before?: string;
  /** 加えて置く部品のファイル。 */
  parts?: Record<string, string>;
};
const files = (s: Screen): Record<string, string> => ({
  ...withFlow(),
  // 標準の処理と同じ名前の処理を公開する部品。
  ...partFiles({
    ui: quay,
    namespace: "Quay",
    id: "UDC-000931",
    key: "Finder",
    before:
      "import {attr,bind,solid,type Definition} from '@crdd/design'\nimport type {FinderMethods as Methods} from '@ui/Quay/Finder'\n",
    definition: `{kind:'Components',owner:'Finder',properties:{children:'slot?'},events:{onFound:{args:['text']}},methods:{${[
      "search",
      "find",
      "match",
      "at",
      "link",
      "test",
      "concat",
      "clear",
      "filter",
      "map",
    ]
      .map((k) => `${k}:{public:true,run({onFound}:Methods){onFound('${k}')}}`)
      .join(
        ",",
      )}},composition:{part:'Container',of:'@Region',children:[{value:bind('children')}]},styles:{Primary:{tokens:[attr('Background','Fill',solid('Base.Ground.Sheet.Color'))]}}}`,
    sample: { properties: { children: "探す" } },
  }),
  [`${quay}/definition.ts`]: `import {type UIDefinition} from '@crdd/design'
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',
 composition:{part:'Harbor',of:'${harbor}'}
} satisfies UIDefinition
`,
  [`${harbor}/definition.ts`]: `import {any,bind,choose,equals,event,not,raised,type ScreenDefinition} from '@crdd/design'
import type {HarborMethods as Methods} from '@ui/Quay/screens/${harbor}'
${s.before ?? ""}
export default {id:'${harbor}',name:'Harbor',types:{Look:{v:'text?'}},
 properties:{${s.properties}},
 events:{${s.events ?? ""}},
 methods:{${s.methods}},
 composition:{group:[
  ${s.composition.join(",\n  ")}
 ]}
} satisfies ScreenDefinition
`,
  ...s.parts,
});
let made = 0;
async function extract(s: Screen): Promise<Shown> {
  const root = area(`scenes-${++made}`),
    at = area(`scenes-${made}-out`);
  writeDefinitions(root, files(s));
  const r = await run([
    join(import.meta.dirname, "../support/flow-of.ts"),
    join(root, "04_UI/Definitions"),
    quay,
    at,
  ]);
  assert.equal(r.code, 0, r.error);
  const { book } = JSON.parse(readFileSync(join(at, "flow.json"), "utf8")) as {
      book: FlowBook;
    },
    f = book.flows.find((x) => x.id === harbor);
  assert.ok(f);
  return f;
}
const big = (x: string) => x.charAt(0).toUpperCase() + x.slice(1),
  short = (id: string) => id.replace(`${harbor}/`, ""),
  rows = (f: Shown) =>
    f.moves
      .map((m) =>
        [
          short(m.by.at),
          `${m.by.event}${m.by.cause ? `〈${m.by.cause}〉` : ""}`,
          `${short(m.from)}→${short(m.to)}`,
          m.kind,
          m.grade,
          ...(m.also ?? []).map((x) => `ほか ${x.event} ${x.value}`),
        ].join(" "),
      )
      .sort(),
  button = (id: string, act: string, more = "") =>
    `{part:'${id}',of:'@Region',props:{role:'Button',onPress:${act}${more}},children:[{value:'${id}'}]}`,
  area_ = (id: string, when: string) =>
    `{part:'${id}',of:'@Region',appearance:{Visibility:choose(${when},'Visible','Collapsed')},children:[{value:'${id}'}]}`,
  setter = (name: string, state: string) =>
    `${name}:{args:['text'],run({set${state}}:Methods,to:string){set${state}(to)}}`;

test("隣に独立して開く領域があっても、一つずつ見せる領域を段とし、条件だけで替わる中身は、場面にしないことを示す", async () => {
  const f = await extract({
    properties:
      "step:{type:'text',state:true,default:'one'},side:{type:'text',state:true,default:''},kind:{type:'text',state:true,default:'a'}",
    methods: [
      setter("go", "Step"),
      setter("open", "Side"),
      setter("pick", "Kind"),
    ].join(","),
    composition: [
      area_("One", "equals('step','one')"),
      area_("Note", "equals('side','on')"),
      area_("Two", "equals('step','two')"),
      "{part:'ForA',of:'@Region',when:equals('kind','a'),children:[{value:'甲'}]}",
      "{part:'ForB',of:'@Region',when:equals('kind','b'),children:[{value:'乙'}]}",
      button("ToTwo", "event('go','two')"),
      button("Aside", "event('open','on')"),
      button("PickB", "event('pick','b')"),
    ],
  });
  assert.deepEqual(
    f.scenes.filter((x) => x.kind === "stage").map((x) => short(x.id)),
    ["One", "Two"],
  );
  assert.deepEqual(rows(f), [`ToTwo onPress ${harbor}→Two go certain`]);
  assert.deepEqual(
    f.swaps.map((x) => [x.on, ...x.parts]),
    [["kind", "ForA", "ForB"]],
  );
});
test("重ねた表示の外の操作と、時間の経過で閉じることを示し、対話の下の操作では閉じるとしない", async () => {
  const popup =
      "{part:'Menu',of:'@Region',when:equals('open','menu'),props:{role:'Popup',label:'一覧',anchor:'Anchor'},children:[{value:'一覧の説明'}]}",
    dialog =
      "{part:'Sheet',of:'@Region',when:equals('sheet','on'),props:{role:'Dialog',label:'対話',open:true},children:[{value:'対話の説明'}]}",
    f = await extract({
      properties:
        "open:{type:'text',state:true,default:''},sheet:{type:'text',state:true,default:''}",
      methods: [setter("menu", "Open"), setter("show", "Sheet")].join(","),
      composition: [
        popup,
        dialog,
        button("Anchor", "event('menu','menu')"),
        button("Away", "event('menu','')"),
        button("Begin", "event('show','on')"),
        button("End", "event('show','')"),
        "{part:'Clock',of:'@Region',props:{role:'Status',duration:900,onElapsed:event('show','')},children:[{value:'待つ'}]}",
      ],
    });
  assert.deepEqual(rows(f), [
    `Anchor onPress ${harbor}→Menu open certain`,
    "Away onPress Menu→origin close certain",
    `Begin onPress ${harbor}→Sheet open certain`,
    "Clock onElapsed〈Time〉 Sheet→origin close certain",
  ]);
});
test("同じ表示を開いても、焦点の移し先が違う操作は分け、押した要素へ移すキーはまとめる", async () => {
  const f = await extract({
    properties: "sheet:{type:'text',state:true,default:''}",
    methods: `${setter("show", "Sheet")},
 far:{args:['text'],returns:'boolean',run({show,children}:Methods,key:string){if(key==='Enter'){show('on');children.Other?.focus()};return false}},
 near:{args:['text'],returns:'boolean',run({show,children}:Methods,key:string){if(key==='Enter'){show('on');children.Own?.focus()};return false}}`,
    composition: [
      button("Own", "event('show','on')", ",onKey:event('near',raised(0))"),
      button("Other", "event('show','on')", ",onKey:event('near',raised(0))"),
      button("Third", "event('show','on')", ",onKey:event('far',raised(0))"),
      "{part:'Sheet',of:'@Region',when:equals('sheet','on'),props:{role:'Dialog',label:'対話',open:true},children:[{value:'対話の説明'}]}",
    ],
  });
  assert.deepEqual(rows(f), [
    `Other onPress ${harbor}→Sheet open certain ほか onKey Enter`,
    `Own onPress ${harbor}→Sheet open certain ほか onKey Enter ほか onKey Enter`,
    `Third onPress ${harbor}→Sheet open certain`,
  ]);
});
test("標準の処理と同じ名前の公開の処理を、読み飛ばさない", async () => {
  const names = [
      "search",
      "find",
      "match",
      "at",
      "link",
      "test",
      "concat",
      "clear",
      "filter",
      "map",
    ],
    f = await extract({
      properties: "sheet:{type:'text',state:true,default:''}",
      methods: [
        setter("show", "Sheet"),
        ...names.map(
          (k) =>
            `${k}It({children}:Methods){children.Finder?.${k}()}, ${k}Of({children}:Methods){const f=children.Finder;if(f)f.${k}()}`,
        ),
      ].join(","),
      composition: [
        "{part:'Finder',of:'Finder.Primary',props:{onFound:event('show',raised(0))}}",
        ...names.flatMap((k) => [
          button(big(`${k}It`), `event('${k}It')`),
          button(big(`${k}Of`), `event('${k}Of')`),
        ]),
        ...names.map(
          (k) =>
            `{part:'Sheet${big(k)}',of:'@Region',when:equals('sheet','${k}'),props:{role:'Dialog',label:'${k}',open:true},children:[{value:'${k} の説明'}]}`,
        ),
      ],
    });
  assert.deepEqual(
    rows(f),
    names
      .flatMap((k) => [
        `${big(k)}It onPress ${harbor}→Sheet${big(k)} open certain`,
        `${big(k)}Of onPress ${harbor}→Sheet${big(k)} open certain`,
      ])
      .sort(),
  );
  assert.deepEqual(f.unresolved, []);
});
test("リンクと、リンクを開く処理の移る先を、外が決める移動として示す", async () => {
  const f = await extract({
    properties: "page:'text?'",
    methods:
      "go({children}:Methods){children.Trail?.visit('guide.html')},take:{returns:'boolean?',run(_:Methods){return true}}",
    composition: [
      "{part:'Trail',of:'@Region',props:{role:'Navigation',label:'道'},children:[{part:'Fixed',of:'@Region',props:{role:'Link',to:'help.html'},children:[{value:'手引き'}]},{part:'Given',of:'@Region',props:{role:'Link',to:bind('page')},children:[{value:'頁'}]}]}",
      button("Go", "event('go')"),
    ],
  });
  assert.deepEqual(
    f.moves.map((m) => [
      short(m.by.at),
      m.args,
      m.kind,
      m.grade,
      ...m.when.flat(),
    ]),
    [
      ["Fixed", ['"help.html"'], "go", "outside"],
      ["Given", ["page"], "go", "outside", "page がある"],
      ["Go", ['"guide.html"'], "go", "outside"],
    ],
  );
});
test("一つずつ見せる領域は、置いた順によらず同じ並びにし、入らない領域と、算出値で分けた中身も示す", async () => {
  const bar = area_("Bar", "not(equals('step','one'))"),
    stages = ["one", "two", "three"].map((k) =>
      area_(big(k), `equals('step','${k}')`),
    );
  for (const at of [0, 1, 3]) {
    const f = await extract({
      properties:
        "step:{type:'text',state:true,default:'one'},kind:{type:'text',state:true,default:'a'},isA:{type:'boolean',get:({kind}:Methods)=>kind==='a'},isB:{type:'boolean',get:({kind}:Methods)=>kind==='b'}",
      methods: [setter("go", "Step"), setter("pick", "Kind")].join(","),
      composition: [
        ...stages.toSpliced(at, 0, bar),
        "{part:'ForA',of:'@Region',when:bind('isA'),children:[{value:'甲'}]}",
        "{part:'ForB',of:'@Region',when:bind('isB'),children:[{value:'乙'}]}",
        button("ToTwo", "event('go','two')"),
        button("PickB", "event('pick','b')"),
      ],
    });
    assert.deepEqual(
      f.scenes.filter((x) => x.kind === "stage").map((x) => short(x.id)),
      ["One", "Two", "Three"],
    );
    assert.deepEqual(rows(f), [`ToTwo onPress ${harbor}→Two go certain`]);
    assert.deepEqual(f.swaps.map((x) => x.parts.toSorted()).toSorted(), [
      ["Bar", "One"],
      ["ForA", "ForB"],
    ]);
  }
});
test("段の中がいつも次の段のどれかに分かれるなら、外側だけの場面を作らず、一つの並びの段として示す", async () => {
  const inside = (third: string) =>
      `{part:'Lists',of:'@Region',appearance:{Visibility:choose(${third},'Visible','Collapsed')},children:[${area_("Log", "equals('step','one')")},${area_("Files", "equals('step','two')")}]}`,
    extracted = async (third: string) => {
      const f = await extract({
        properties: "step:{type:'text',state:true,default:'one'}",
        methods: setter("go", "Step"),
        composition: [
          inside(third),
          area_("Detail", "equals('step','three')"),
          button("ToFiles", "event('go','two')"),
          button("ToDetail", "event('go','three')"),
        ],
      });
      return f.scenes
        .filter((x) => x.kind === "stage")
        .map((x) => [short(x.id), x.up === harbor]);
    };
  assert.deepEqual(
    await extracted("any(equals('step','one'),equals('step','two'))"),
    [
      ["Log", true],
      ["Files", true],
      ["Detail", true],
    ],
  );
  // 中のどの段も見えないときがあるなら、外側も場面として残す。
  assert.deepEqual(await extracted("not(equals('step','three'))"), [
    ["Lists", true],
    ["Log", false],
    ["Files", false],
    ["Detail", true],
  ]);
});
test("二つの段と、その間で替わる帯を、置いた順によらず見分け、複合の条件で替わる中身も示す", async () => {
  const one = area_("One", "equals('step','one')"),
    two = area_("Two", "equals('step','two')"),
    bar = area_("Bar", "not(equals('step','one'))");
  for (const list of [
    [bar, one, two],
    [one, bar, two],
    [two, one, bar],
  ]) {
    const f = await extract({
      properties:
        "step:{type:'text',state:true,default:'one'},kind:{type:'text',state:true,default:'a'},ready:{type:'boolean',default:false},isA:{type:'boolean',get:({kind,ready}:Methods)=>kind==='a'&&ready},isB:{type:'boolean',get:({kind,ready}:Methods)=>kind==='b'&&ready}",
      methods: [setter("go", "Step"), setter("pick", "Kind")].join(","),
      composition: [
        ...list,
        "{part:'ForA',of:'@Region',when:bind('isA'),children:[{value:'甲'}]}",
        "{part:'ForB',of:'@Region',when:bind('isB'),children:[{value:'乙'}]}",
        "{part:'Early',of:'@Region',when:any(equals('kind','a'),equals('kind','c')),children:[{value:'前'}]}",
        "{part:'Late',of:'@Region',when:any(equals('kind','b'),equals('kind','d')),children:[{value:'後'}]}",
        button("ToTwo", "event('go','two')"),
        button("PickB", "event('pick','b')"),
      ],
    });
    assert.deepEqual(
      f.scenes
        .filter((x) => x.kind === "stage")
        .map((x) => short(x.id))
        .sort(),
      ["One", "Two"],
    );
    assert.deepEqual(rows(f), [`ToTwo onPress ${harbor}→Two go certain`]);
    const swapped = f.swaps.map((x) => x.parts);
    for (const pair of [
      ["Bar", "One"],
      ["ForA", "ForB"],
      ["Early", "Late"],
    ])
      assert.ok(
        swapped.some((parts) => pair.every((x) => parts.includes(x))),
        pair.join("・"),
      );
  }
});
test("注記や帯が隣にあっても、値ごとに見える領域を段とし、置いた順によらない", async () => {
  const list = area_("List", "equals('step','one')"),
    rest = area_("Rest", "not(equals('step','two'))"),
    detail = area_("Detail", "equals('step','two')"),
    more = area_("More", "equals('step','three')"),
    hint = area_("Hint", "all(equals('step','one'),'busy')"),
    band = area_("Band", "any(equals('step','two'),equals('step','three'))");
  for (const [parts, staged] of [
    [
      [hint, list, detail],
      ["Detail", "List"],
    ],
    [
      [hint, rest, detail],
      ["Detail", "Rest"],
    ],
    [
      [band, list, detail, more],
      ["Detail", "List", "More"],
    ],
  ] as const)
    for (const all of [parts, parts.toReversed()]) {
      const f = await extract({
        properties:
          "step:{type:'text',state:true,default:'one'},busy:{type:'boolean',default:false}",
        before: "import {all} from '@crdd/design'",
        methods: setter("go", "Step"),
        composition: [...all, button("ToTwo", "event('go','two')")],
      });
      assert.deepEqual(
        f.scenes
          .filter((x) => x.kind === "stage")
          .map((x) => short(x.id))
          .sort(),
        staged,
      );
      assert.deepEqual(rows(f), [`ToTwo onPress ${harbor}→Detail go certain`]);
    }
});
test("どれが段かを決められない領域は、置いた順によらず段にせず、替わることを示す", async () => {
  const shownOf = (all: readonly string[]) =>
    Promise.all(
      [all, all.toReversed(), [...all.slice(1), ...all.slice(0, 1)]].map(
        async (list) => {
          const f = await extract({
            before: "import {all} from '@crdd/design'",
            properties: `${["p", "q", "r"]
              .map((k) => `${k}:{type:'text',state:true,default:'1'}`)
              .join(",")},s:{type:'boolean',default:false}`,
            methods: ["P", "Q", "R"].map((k) => setter(`go${k}`, k)).join(","),
            composition: [
              ...list,
              ...["P", "Q", "R"].map((k) =>
                button(`Go${k}`, `event('go${k}','2')`),
              ),
            ],
          });
          return JSON.stringify([
            f.scenes
              .filter((x) => x.kind === "stage")
              .map((x) => short(x.id))
              .toSorted(),
            f.swaps.map((x) => [x.on, ...x.parts.toSorted()]).toSorted(),
          ]);
        },
      ),
    );
  // 隣どうしだけが入れ替わる、同じ強さの領域のつながり。
  const chain = await shownOf([
    area_("A", "all(equals('p','1'),'s')"),
    area_("B", "all(equals('p','2'),equals('q','1'))"),
    area_("C", "all(equals('q','2'),equals('r','1'))"),
    area_("D", "all(equals('r','2'),'s')"),
  ]);
  assert.deepEqual(
    chain,
    chain.map(() =>
      JSON.stringify([
        [],
        [
          ["p", "A", "B"],
          ["q", "B", "C"],
          ["r", "C", "D"],
        ],
      ]),
    ),
  );
  // 本文と同じときに見える帯。
  const band = await shownOf([
    area_("Back", "equals('p','2')"),
    area_("List", "equals('p','1')"),
    area_("Detail", "equals('p','2')"),
  ]);
  assert.deepEqual(
    band,
    band.map(() => JSON.stringify([[], [["p", "Back", "Detail", "List"]]])),
  );
});
test("条件で替わる中身は、選んだものではなく、両立しない元になった値で示す", async () => {
  const f = await extract({
    before: "import {all} from '@crdd/design'",
    properties:
      "tasks:{type:'Look[]',default:[]},chosen:{type:'text',state:true,default:''},kind:{type:'text',state:true,default:'a'},flag:{type:'boolean',default:false},task:{type:'Look?',get:({tasks,chosen}:Methods)=>tasks.find(x=>x.v===chosen)}",
    methods: [setter("choose", "Chosen"), setter("pick", "Kind")].join(","),
    composition: [
      "{part:'Start',of:'@Region',when:any(equals('task.v','Ready'),equals('task.v','Paused')),children:[{value:'始める'}]}",
      "{part:'Stop',of:'@Region',when:any(equals('task.v','Running'),equals('task.v','Waiting')),children:[{value:'止める'}]}",
      "{part:'On',of:'@Region',when:all(equals('kind','a'),'flag'),children:[{value:'入'}]}",
      "{part:'Off',of:'@Region',when:all(equals('kind','a'),not('flag')),children:[{value:'切'}]}",
      button("Choose", "event('choose','x')"),
      button("Pick", "event('pick','b')"),
    ],
  });
  assert.deepEqual(
    f.swaps.map((x) => [x.on, ...x.parts.toSorted()]).toSorted(),
    [
      ["flag", "Off", "On"],
      ["task.v", "Start", "Stop"],
    ],
  );
});
test("替わる元に、どちらにも共通の条件を示さず、算出値の中で分かれるときは、読む状態の名前で示す", async () => {
  const f = await extract({
    before: "import {all} from '@crdd/design'",
    properties:
      "shown:{type:'boolean',state:true,default:false},kind:{type:'text',state:true,default:'a'},first:{type:'boolean',note:'初めの種類か',get:({kind}:Methods)=>kind==='a'},other:{type:'boolean',get:({kind}:Methods)=>kind==='b'}",
    methods: `${setter("pick", "Kind")},open:{run({setShown}:Methods){setShown(true)}}`,
    composition: [
      "{part:'One',of:'@Region',when:all('shown','first'),children:[{value:'一'}]}",
      "{part:'Two',of:'@Region',when:all('shown','other'),children:[{value:'二'}]}",
      button("Pick", "event('pick','b')"),
      button("Open", "event('open')"),
    ],
  });
  assert.deepEqual(
    f.swaps.map((x) => x.on),
    ["kind から決まる条件"],
  );
});
test("書き換えは、処理と名前の組ごとに一度だけ示し、直に書き換えるものと、つながりから求めたものを分ける", async () => {
  const f = await extract({
    before:
      "const conf:Record<string,string>={x:'on'},kept:string[]=[],seen=new Set<string>(),mark=(q:{a:string})=>{q.a='x'}",
    properties:
      "names:{type:'text[]',default:[]},sheet:{type:'text',state:true,default:''}",
    methods: [
      "add:{run(){seen.add('x')}}",
      "push:{run(){kept.push('x')}}",
      "drop:{run(){delete conf.x}}",
      "put:{run(){Object.assign(conf,{y:'1'})}}",
      "sort:{run({names}:Methods){names.sort()}}",
      "part:{run({names}:Methods){[names[0]]=['x']}}",
      "link:{run({setSheet}:Methods){const r={a:''};r.a=conf.x as string;[r].forEach(mark);setSheet(r.a)}}",
    ].join(","),
    composition: ["add", "push", "drop", "put", "sort", "part", "link"].map(
      (k) => button(big(k), `event('${k}')`),
    ),
  });
  assert.deepEqual(
    f.unresolved
      .map((x) => x.reason.replace(/。.*/, ""))
      .filter((x) => x.includes("書き換え"))
      .sort(),
    [
      "add が、定義の外側の seen を書き換える",
      "drop が、定義の外側の conf を書き換える",
      "link が、定義の外側の conf を書き換え得る",
      "part が、受け取った names の中を書き換える",
      "push が、定義の外側の kept を書き換える",
      "put が、定義の外側の conf を書き換える",
      "sort が、受け取った names の中を書き換える",
    ],
  );
});
test("替わる元が、外から渡る値だけで決まるときも、名前を空にしない", async () => {
  const f = await extract({
    before: "import {all} from '@crdd/design'",
    properties:
      "shown:{type:'boolean',state:true,default:false},mode:{type:'text',default:'a'},first:{type:'boolean',get:({mode}:Methods)=>mode==='a'}",
    methods: "open:{run({setShown}:Methods){setShown(true)}}",
    composition: [
      "{part:'One',of:'@Region',when:all('shown','first'),children:[{value:'一'}]}",
      "{part:'Two',of:'@Region',when:all('shown',equals('mode','b')),children:[{value:'二'}]}",
      button("Open", "event('open')"),
    ],
  });
  assert.deepEqual(
    f.swaps.map((x) => x.on),
    ["first・mode"],
  );
});
test("引数を書き換える補助を渡しても、宣言の部品へ渡しただけの最上位の値は、決まったままにする", async () => {
  const f = await extract({
    before:
      "import {present} from '@crdd/design'\nconst conf={x:'on'},mark=(q:string[])=>{q.push('x')},known=present(conf.x)\nvoid known",
    properties: "sheet:{type:'text',state:true,default:''}",
    methods: `${setter("show", "Sheet")},go({show}:Methods){const l:string[][]=[[]];l.forEach(mark);show(conf.x)}`,
    composition: [
      area_("List", "equals('sheet','')"),
      area_("Detail", "equals('sheet','on')"),
      button("Run", "event('go')"),
    ],
  });
  assert.deepEqual(f.unresolved, []);
  assert.deepEqual(
    f.moves
      .filter((m) => m.by.at.includes("/Run"))
      .map((m) => [short(m.to), m.grade]),
    [["Detail", "certain"]],
  );
});
test("要求の行き先は、直に頼む操作の名前で示し、名前が分かれるときは要求と値で示す", async () => {
  const names = async (more: readonly string[]) => {
    const f = await extract({
      properties: "",
      methods:
        "press:{args:['text'],returns:'boolean',run({onMove}:Methods,k:string){if(k==='ArrowRight')onMove('log');return false}}",
      events: "onMove:{args:['text'],optional:true}",
      composition: [
        button(
          "Map",
          "event('onMove','map')",
          ",onKey:event('press',raised(0))",
        ),
        button("Log", "event('onMove','log')"),
        ...more,
      ],
    });
    return f.scenes
      .filter((x) => x.kind === "entry")
      .map((x) => x.label)
      .sort();
  };
  assert.deepEqual(await names([]), ["Log", "Map"]);
  // 違う行き先へ頼む操作の名前が同じなら、どちらも要求と値で示す。
  assert.deepEqual(
    await names([
      button("Log", "event('onMove','sea')").replace(
        "part:'Log'",
        "part:'Log2'",
      ),
    ]),
    ["Map", 'onMove("log")', 'onMove("sea")'],
  );
  assert.deepEqual(await names([button("Also", "event('onMove','log')")]), [
    "Map",
    'onMove("log")',
  ]);
});
test("渡す値が同じでも、違う要求の行き先を一つにまとめない", async () => {
  const f = await extract({
    properties: "",
    methods: "",
    events:
      "sail:{args:['text'],optional:true},cut:{args:['text'],optional:true}",
    composition: [
      button("Sail", "event('sail','options')"),
      button("Cut", "event('cut','options')"),
    ],
  });
  assert.equal(new Set(f.moves.map((m) => m.to)).size, 2);
  assert.deepEqual(
    f.scenes
      .filter((x) => x.kind === "entry")
      .map((x) => x.label)
      .sort(),
    ["Cut", "Sail"],
  );
});
test("ほかの処理が失敗するときは、呼んだ側の続きを確定にしない", async () => {
  const f = await extract({
    properties:
      "sheet:{type:'text',state:true,default:''},ready:{type:'boolean',default:false}",
    methods: `${setter("show", "Sheet")},boom({ready}:Methods){if(ready)throw Error('x')},go({boom,show}:Methods){boom();show('on')}`,
    composition: [
      button("Run", "event('go')"),
      "{part:'Sheet',of:'@Region',when:equals('sheet','on'),props:{role:'Dialog',label:'対話',open:true},children:[{value:'対話の説明'}]}",
    ],
  });
  assert.deepEqual(rows(f), [`Run onPress ${harbor}→Sheet open conditional`]);
});
test("キーごとに選ぶ処理の、どの行き先も落とさない", async () => {
  const f = await extract({
    properties: "sheet:{type:'text',state:true,default:''}",
    methods:
      "keyed:{args:['text'],returns:'boolean',run({setSheet}:Methods,k:string){const acts:Record<string,()=>void>={Enter:()=>setSheet('a'),Escape(){setSheet('b')}};acts[k]?.();return false}}",
    composition: [
      button("K", "event('keyed','')", ",onKey:event('keyed',raised(0))"),
      ...["a", "b"].map(
        (k) =>
          `{part:'Sheet${big(k)}',of:'@Region',when:equals('sheet','${k}'),props:{role:'Dialog',label:'${k}',open:true},children:[{value:'${k} の説明'}]}`,
      ),
    ],
  });
  assert.deepEqual(
    [...new Set(f.moves.map((m) => `${short(m.to)} ${m.grade}`))].sort(),
    ["SheetA candidate", "SheetB candidate"],
  );
});
test("外から閉じる操作も、焦点とほかの書込みが違えば分け、対話の中の一覧から対話を閉じることも示す", async () => {
  const f = await extract({
    properties:
      "open:{type:'text',state:true,default:''},sheet:{type:'text',state:true,default:''},log:{type:'text',state:true,default:''}",
    methods: [
      setter("menu", "Open"),
      setter("show", "Sheet"),
      "leave:{args:['text'],returns:'boolean',run({menu,setLog,children}:Methods,key:string){if(key==='Escape'){menu('');setLog('x');children.Other?.focus()};return false}}",
      "drop({menu,show}:Methods){menu('');show('')}",
    ].join(","),
    composition: [
      "{part:'Menu',of:'@Region',when:equals('open','menu'),props:{role:'Popup',label:'一覧',anchor:'Anchor'},children:[{value:'一覧の説明'}]}",
      button("Anchor", "event('menu','menu')"),
      button("Other", "event('menu','menu')"),
      button("Away", "event('menu','')", ",onKey:event('leave',raised(0))"),
      `{part:'Sheet',of:'@Region',when:equals('sheet','on'),props:{role:'Dialog',label:'対話',open:true},children:[{value:'対話の説明'},${button("More", "event('menu','inner')")},{part:'Inner',of:'@Region',when:equals('open','inner'),props:{role:'Popup',label:'中の一覧',anchor:'More'},children:[{value:'中の説明'},${button("Discard", "event('drop')")}]}]}`,
      button("Begin", "event('show','on')"),
    ],
  });
  const of = (id: string) =>
    f.moves
      .filter((m) => m.by.at.endsWith(`/${id}`) && m.kind === "close")
      .map((m) =>
        [
          `${m.by.event} ${m.by.value ?? ""}`.trim(),
          m.from.split("/").at(-1),
          (m.also ?? []).length,
          m.focus.length,
        ].join(" "),
      )
      .sort();
  assert.deepEqual(of("Away"), ["onKey Escape Menu 0 1", "onPress Menu 0 0"]);
  assert.deepEqual(of("Discard"), ["onPress Inner 0 0", "onPress Sheet 0 0"]);
});
/** 引数だけが違う、同じ文の並び。 */
const many = (line: string): string =>
  Array.from({ length: 80 }, (_, i) => line.replace("#", String(i))).join("");
/** 道の数が倍ずつ増える、返さない枝の重なり。 */
const chain = (end: string): string =>
  Array.from(
    { length: 40 },
    (_, i) => `if(note!=='${i}'){if(note==='${i}a')${end} 'off${i}'}`,
  ).join("");
/** 上限の数を超える定義。どれも終わり、超えた所を未解決に示す。 */
const large: readonly (readonly [
  string,
  Partial<Screen>,
  /** 示す理由。undefined は、上限に当たらない。ends は、終わることだけを確かめる。 */
  RegExp | "ends" | undefined,
])[] = [
  [
    "二度ずつ呼ぶ処理の鎖",
    {
      methods: `${setter("show", "Sheet")},c0({show}:Methods){show('on')},${Array.from(
        { length: 24 },
        (_, i) => `c${i + 1}({c${i}}:Methods){c${i}();c${i}()}`,
      ).join(",")}`,
      composition: [button("Run", "event('c24')")],
    },
    /の中の呼出しが .* を超え/,
  ],
  [
    "二度ずつ呼ぶ、値を求める関数の鎖",
    {
      before: `const v0=(x:string):string=>x\n${Array.from(
        { length: 22 },
        (_, i) => `const v${i + 1}=(x:string):string=>v${i}(x)+v${i}(x)`,
      ).join("\n")}`,
      methods: `${setter("show", "Sheet")},go({show,sheet}:Methods){show(v22(sheet))}`,
      composition: [button("Run", "event('go')")],
    },
    /値を求める関数の呼出しが 2000 を超え/,
  ],
  [
    "失敗し得る処理を二度ずつ呼ぶ鎖",
    {
      methods: `${setter("show", "Sheet")},go({show,note}:Methods){const f0=()=>{if(note)throw Error('x')};${Array.from(
        { length: 14 },
        (_, i) => `const f${i + 1}=()=>{f${i}();f${i}()};`,
      ).join("")}f14();show('on')}`,
      composition: [button("Run", "event('go')")],
    },
    /の中の呼出しが .* を超え/,
  ],
  [
    "関数を返す関数の重なり",
    {
      methods: `${setter("show", "Sheet")},go({show,note}:Methods){const f=${"()=>{return ".repeat(26)}note${"}".repeat(26)};show(f?'on':'')}`,
      composition: [button("Run", "event('go')")],
    },
    "ends",
  ],
  [
    "選び直しの鎖を通した呼出し",
    {
      methods: `${setter("show", "Sheet")},go({show,note}:Methods){const o={x:'on'};const a0=show;${Array.from({ length: 28 }, (_, i) => `const a${i + 1}=note?a${i}:a${i};`).join("")}a28(o.x);show(o.x)}`,
      composition: [button("Run", "event('go')")],
    },
    "ends",
  ],
  [
    "通知のたびに多くを書く処理",
    {
      methods: `${setter("show", "Sheet")},many({children}:Methods){${many("children.Second?.find(#);")}},go({children}:Methods){${many("children.First?.find(#);")}}`,
      composition: [
        "{part:'First',of:'Finder.Primary',props:{onFound:event('many')}}",
        "{part:'Second',of:'Finder.Primary',props:{onFound:event('show',raised(0))}}",
        button("Run", "event('go')"),
      ],
    },
    /起きることが 4000 を超え/,
  ],
  [
    "長くつないだ文字で分かれる処理",
    {
      methods: `${setter("show", "Sheet")},go({show,sheet}:Methods){let x=sheet;${"x=x+sheet;".repeat(900)}if(x==='a')show('on')}`,
      composition: [button("Run", "event('go')")],
    },
    /式の深さが 400 を超え/,
  ],
  [
    "返さない枝を重ねる、値を求める関数",
    {
      before: `const pick=(x:string):string=>{${Array.from({ length: 40 }, (_, i) => `if(x!=='${i}'){if(x==='${i}a')return 'off'}`).join("")}return 'on'}`,
      methods: `${setter("show", "Sheet")},go({show,note}:Methods){show(pick(note??''))}`,
      composition: [button("Run", "event('go')")],
    },
    /両立しないかを確かめきれない/,
  ],
  [
    "分かれ道ごとに倍になる値",
    {
      methods: `${setter("show", "Sheet")},go({show,note}:Methods){let x=0;${Array.from({ length: 40 }, (_, i) => `x=note==='${i}'?x+${2 ** (i % 30)}:x;`).join("")}if(x===3)show('on')}`,
      composition: [button("Run", "event('go')")],
    },
    /1000 通りを超え/,
  ],
  [
    "分かれ道ごとに広げる組",
    {
      methods: `${setter("show", "Sheet")},go({show,note}:Methods){let x:{k?:number;to:string}={to:'on'};${Array.from({ length: 40 }, (_, i) => `x=note==='${i}'?{...x,k:${i}}:{...x};`).join("")}show(x.to)}`,
      composition: [button("Run", "event('go')")],
    },
    undefined,
  ],
  ...(
    [
      [
        "分かれ道を重ねて選ぶ中身",
        `picked:{type:'text',get:({note}:Methods)=>{${chain("return")}return 'on'}}`,
        "{part:'Body',of:'@Region',children:[{value:bind('picked')}]}",
        "",
      ],
      [
        "分かれ道を重ねて選ぶ、置いた部品",
        "",
        "{part:'Finder',of:'Finder.Primary',props:{onFound:event('show','on')}},{part:'Other',of:'Finder.Primary',props:{onFound:event('show','on')}}",
        `,pick({note,children}:Methods){let x=children.Finder;${Array.from({ length: 40 }, (_, i) => `if(note==='${i}')x=x??children.Other;`).join("")}x?.find()}`,
      ],
    ] as const
  ).map(
    ([name, more, part, method]) =>
      [
        name,
        {
          properties: `sheet:{type:'text',state:true,default:''},note:'text?'${more && `,${more}`}`,
          methods: `${setter("show", "Sheet")}${method}`,
          composition: [
            part,
            button("Run", method ? "event('pick')" : "event('show','on')"),
          ],
        },
        method ? /選び方が 1000 通りを超え/ : undefined,
      ] as const,
  ),
  ...(
    [
      [
        "条件と値を兼ねる論理の重なり",
        "",
        [],
        `,pick({note,show}:Methods){let v:unknown='on';${Array.from({ length: 30 }, (_, i) => `v=(note==='${i}'&&v)||(note==='${i}b'&&v)||v;`).join("")}show(String(v))}`,
      ],
      [
        "分かれ道を重ねて求める、並びと名前と見え方",
        `rows:{type:'text[]',get:({note}:Methods)=>{${chain("return").replace(/return '(\w+)'/g, "return ['$1']")}return ['on']}},named:{type:'text',get:({note}:Methods)=>{${chain("return")}return 'on'}},look:{type:'Look',get:({note}:Methods)=>{${chain("return").replace(/return '(\w+)'/g, "return {v:'Collapsed'}")}return {v:'Visible'}}}`,
        [
          "{part:'Each',of:'@Region',each:{of:bind('rows'),as:'row',key:bind('row')},props:{role:'Button',onPress:event('show',bind('row'))},children:[{value:bind('row')}]}",
          "{part:'Named',of:'@Region',props:{role:'Button',label:bind('named'),onPress:event('show','on')}}",
          "{part:'Seen',of:'@Region',appearance:{Visibility:bind('look.v')},children:[{value:'見え方'}]}",
        ],
        "",
      ],
    ] as const
  ).map(
    ([name, more, parts, method]) =>
      [
        name,
        {
          properties: `sheet:{type:'text',state:true,default:''},note:'text?'${more && `,${more}`}`,
          methods: `${setter("show", "Sheet")}${method}`,
          composition: [
            ...parts,
            button("Run", method ? "event('pick')" : "event('show','on')"),
          ],
        },
        "ends",
      ] as const,
  ),
  [
    "長い並びから条件で選ぶ",
    {
      before: `const all=${JSON.stringify(Array.from({ length: 3_000 }, (_, i) => `x${i}`))}`,
      methods: `${setter("show", "Sheet")},go({show,note}:Methods){if(!!note&&all.includes(note)||all.some(x=>x===note))show('on')}`,
      composition: [button("Run", "event('go')")],
    },
    // 上限に当たらず、移動を示す。
    undefined,
  ],
];
/** 広い幅では起点に重ね、狭い幅では対話にする、選ぶ部品。中に、開閉する部品を置ける。 */
const widePart = (
  id: string,
  key: string,
  narrowAct: string,
  inner = "",
): Record<string, string> => {
  const inside = (at: string, act: string) =>
    `[{value:'候補の説明'},{part:'Take${at}',of:'@Region',props:{role:'Button',onPress:${act}},children:[{value:'選ぶ'}]}${inner ? `,{part:'Inner${at}',of:'${inner}.Primary',props:{onTake:${act},onOther:${act}}}` : ""}]`;
  return partFiles({
    ui: quay,
    namespace: "Quay",
    id,
    key,
    before: `import {all,attr,bind,event,not,solid,type Definition} from '@crdd/design'\nimport type {${key}Methods as Methods} from '@ui/Quay/${key}'\n`,
    definition: `{kind:'Components',owner:'${key}',properties:{narrow:{type:'boolean',condition:'Narrow'},opened:{type:'boolean',state:true,default:false},half:{type:'boolean',state:true,default:false},rest:{type:'boolean',state:true,default:false}},events:{onTake:{},onOther:{}},methods:{show:{run({setOpened}:Methods){setOpened(true)}},take:{run({setHalf,onTake}:Methods){setHalf(true);onTake()}},takeNarrow:{run({setRest,onTake}:Methods){setRest(true);onTake()}},other:{run({onOther}:Methods){onOther()}}},composition:{part:'Container',of:'@Region',children:[{part:'Anchor',of:'@Region',props:{role:'Button',onPress:event('show')},children:[{value:'開く'}]},{part:'Wide',of:'@Region',when:all('opened',not('narrow')),props:{role:'Popup',label:'選ぶ',anchor:'Anchor'},children:${inside("Wide", "event('take')")}},{part:'Slim',of:'@Region',when:all('opened','narrow'),props:{role:'Dialog',label:'選ぶ',open:true},children:${inside("Slim", narrowAct)}}]},styles:{Primary:{tokens:[attr('Background','Fill',solid('Base.Ground.Sheet.Color'))]}}}`,
    sample: {},
  });
};
const choosing = (narrowAct: string, inner?: string) =>
  extract({
    properties:
      "value:{type:'text',state:true,default:''},note:{type:'text',state:true,default:''}",
    methods: [setter("set", "Value"), setter("mark", "Note")].join(","),
    composition: [
      "{part:'Chooser',of:'Chooser.Primary',props:{onTake:event('set','a'),onOther:event('mark','b')}}",
      "{value:bind('value')}",
      "{value:bind('note')}",
    ],
    parts: {
      ...widePart("UDC-000932", "Chooser", narrowAct, inner),
      ...(inner ? widePart("UDC-000933", inner, "event('takeNarrow')") : {}),
    },
  });
test("幅ごとに出し方の違う表示は、外の同じ値を書けば、部品の中の状態が違っても一つの場面にし、違う値を書けばまとめない", async () => {
  const one = await choosing("event('takeNarrow')"),
    over = (f: Shown) =>
      f.scenes.filter((x) => x.kind === "overlay").map((x) => short(x.id));
  assert.deepEqual(one.unresolved, []);
  assert.deepEqual(over(one), ["Chooser"]);
  assert.match(one.merged.map((x) => x.reason).join(), /外の同じ状態.*を書く/);
  const two = await choosing("event('other')");
  assert.equal(over(two).length, 2);
  assert.match(
    two.unresolved.map((x) => x.reason).join(),
    /書く外の状態が違う/,
  );
});
test("同じ幅で開く別々の表示を二つ持つ部品は、二つの場面とし、根拠が足りないとは示さない", async () => {
  const f = await extract({
    properties: "value:{type:'text',state:true,default:''}",
    methods: setter("set", "Value"),
    composition: [
      "{part:'Tools',of:'Tools.Primary',props:{onTake:event('set','a')}}",
      "{value:bind('value')}",
    ],
    parts: partFiles({
      ui: quay,
      namespace: "Quay",
      id: "UDC-000934",
      key: "Tools",
      before:
        "import {attr,equals,event,solid,type Definition} from '@crdd/design'\nimport type {ToolsMethods as Methods} from '@ui/Quay/Tools'\n",
      definition: `{kind:'Components',owner:'Tools',properties:{now:{type:'text',state:true,default:''}},events:{onTake:{}},methods:{show:{args:['text'],run({setNow}:Methods,x:string){setNow(x)}},take:{run({setNow,onTake}:Methods){setNow('');onTake()}}},composition:{part:'Container',of:'@Region',children:[${[
        "Help",
        "Settings",
      ]
        .map(
          (x) =>
            `{part:'To${x}',of:'@Region',props:{role:'Button',onPress:event('show','${x}')},children:[{value:'${x}'}]},{part:'${x}',of:'@Region',when:equals('now','${x}'),props:{role:'Dialog',label:'${x}',open:true},children:[{value:'読む説明'},{part:'Take${x}',of:'@Region',props:{role:'Button',onPress:event('take')},children:[{value:'選ぶ'}]}]}`,
        )
        .join(
          ",",
        )}]},styles:{Primary:{tokens:[attr('Background','Fill',solid('Base.Ground.Sheet.Color'))]}}}`,
      sample: {},
    }),
  });
  assert.deepEqual(f.unresolved, []);
  assert.deepEqual(
    f.scenes
      .filter((x) => x.kind === "overlay")
      .map((x) => short(x.id))
      .sort(),
    ["Tools/Help", "Tools/Settings"],
  );
});
test("開いた表示の中の部品は、初めの状態から始まり、前に開いていた中の表示まで一緒に開くとしない", async () => {
  const f = await choosing("event('takeNarrow')", "Nested"),
    opens = f.moves.filter((m) => short(m.by.at) === "Chooser/Anchor");
  assert.deepEqual(f.unresolved, []);
  assert.deepEqual(
    opens.map((m) => [short(m.to), m.grade]),
    [["Chooser", "certain"]],
  );
  // 中の表示は、中の操作からだけ開く。
  assert.ok(f.scenes.some((x) => /Inner/.test(x.id)));
});
test("量の多い定義でも終わり、上限に当たった所を、理由とともに未解決に示す", async () => {
  const wrong: string[] = [];
  for (const [name, s, reason] of large) {
    const f = await extract({
      properties: "sheet:{type:'text',state:true,default:''},note:'text?'",
      methods: "",
      ...s,
      composition: [
        ...(s.composition ?? []),
        "{part:'Sheet',of:'@Region',when:equals('sheet','on'),props:{role:'Dialog',label:'対話',open:true},children:[{value:'対話の説明'}]}",
      ],
    });
    const why = f.unresolved.map((x) => x.reason);
    if (
      reason === "ends"
        ? !f.moves.length
        : reason
          ? !why.some((x) => reason.test(x))
          : f.moves.length !== 1 || why.length
    )
      wrong.push(`${name}：${why.join(" / ")}／${rows(f).join(" / ")}`);
  }
  assert.deepEqual(wrong, []);
});
