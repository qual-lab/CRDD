/**
 * @packageDocumentation
 * @responsibility 画面遷移の抽出が、製品・部品・番号の名前と描画の技術によらず、定義の条件・行き先・応答の変更へ追従し、場面の中の変化を移動にしないことを、架空の製品で確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 画面遷移・Message の一覧
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import type { FlowBook } from "../../src/build/flow.ts";
import { limited } from "../../src/build/limited.ts";
import { must } from "../../src/contracts/must.ts";
import { area, builder, clean, generate, run } from "../support/area.ts";
import { harbor, options, quay, tools, withFlow } from "../support/flow.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { declared } from "../support/scale.ts";
import { change } from "../support/strings.ts";

after(clean);
const screen = `${harbor}/definition.ts`,
  shell = `${quay}/definition.ts`;
const output = (root: string) => join(root, "04_UI/Design_System");
type Edits = Parameters<typeof change>[1];
let made = 0;
async function extract(files: Record<string, string>) {
  const root = area(`flow-${++made}`),
    at = area(`flow-${made}-out`);
  writeDefinitions(root, files);
  const r = await run([
    join(import.meta.dirname, "../support/flow-of.ts"),
    join(root, "04_UI/Definitions"),
    quay,
    at,
  ]);
  if (r.code) return { error: r.error };
  return {
    ...(JSON.parse(readFileSync(join(at, "flow.json"), "utf8")) as {
      book: FlowBook;
      read: string[];
    }),
    error: undefined,
  };
}
const edited = async (edits: Edits): Promise<string[]> => {
  const r = await extract(change(withFlow(), edits));
  assert.equal(r.error, undefined);
  return lines((r as { book: FlowBook }).book);
};
/** 移動を、名前だけの一行にする。確定でない移動は、その区分も書く。 */
function lines(book: FlowBook): string[] {
  const names = new Map(
      book.flows.flatMap((f) => f.scenes.map((s) => [s.id, s.label] as const)),
    ),
    name = (id: string) => names.get(id) ?? id;
  return book.flows.flatMap((f) =>
    f.moves.map((m) =>
      [
        m.kind,
        `${name(m.from)}→${name(m.to)}`,
        m.by.label,
        ...(m.answer ? [m.answer] : []),
        ...(m.need.length ? [`要 ${m.need.join("・")}`] : []),
        ...(m.when.length
          ? [m.when.map((t) => t.join("・")).join(" または ")]
          : []),
        ...(m.grade === "certain" ? [] : [`［${m.grade}］`]),
      ].join(" "),
    ),
  );
}
const near = "一覧の場所 奥へ",
  far = "詳しい場所 戻る 手前へ 書く 捨てる",
  base = [
    "go Quay→港 港",
    "go Quay→設定 設定",
    "section Quay→sound 音",
    "ask Quay→外へ 外へ ［outside］",
    "switch 港→地図 地図",
    "switch 港→日誌 日誌",
    `advance ${near}→${far} 奥へ`,
    `back ${far}→${near} 戻る`,
    `go ${far}→${near} 手前へ`,
    `issue ${far}→捨てますか 捨てる`,
    "go 日誌→地図 地図で見る",
    "cancel 捨てますか→origin 捨てますか no",
    // 確認の間に本文が替わらないことは、定義だけでは決まらない。
    `answer 捨てますか→${near} 捨てる yes page が "map" ［conditional］`,
    `answer 捨てますか→origin 捨てる yes page が "map" でない ［conditional］`,
    "answer 捨てますか→origin 残す no",
  ];
/** 期待と違う行だけを、減った行と増えた行に分ける。 */
const against = (got: readonly string[]) => ({
  lost: base.filter((x) => !got.includes(x)),
  added: got.filter((x) => !base.includes(x)),
});

test("名前を知らない製品でも、描画を読み込まずに、切替・段・直接の移動・節・確認を分けて求める", async () => {
  const r = await extract(withFlow());
  assert.equal(r.error, undefined);
  const { book, read } = r as { book: FlowBook; read: string[] };
  assert.deepEqual(read, [], "描画の技術を読み込まない");
  assert.deepEqual(lines(book), base);
  // 「書く」は値を変えるだけで、行き先がない。
  assert.ok(!lines(book).some((x) => x.endsWith(" 書く")));
  // 組み込む側が決める行き先は、確定にしない。
  const out = book.flows[0]?.moves.find((m) => m.by.label === "外へ");
  assert.equal(out?.grade, "outside");
  const [ask] = book.messages;
  assert.deepEqual(
    [ask?.kind, ask?.key, ask?.modal, ask?.of],
    ["Quay.Harbor.Drop", "K002", true, "Hatch.Primary"],
  );
});
test("番号と答えを手で扱う確認を、宣言へ替えても、同じ移動になる", async () => {
  const files = withFlow(),
    r = await extract({ ...files, [screen]: declared(files[screen] ?? "") });
  assert.equal(r.error, undefined);
  const { book } = r as { book: FlowBook };
  assert.deepEqual(
    lines(book),
    base.map((x) => x.replace(" yes", " confirm")),
  );
  // 手で数える番号がなくなり、追えない書換えも残らない。
  assert.deepEqual(
    book.flows.flatMap((f) => f.unresolved),
    [],
  );
});
test("部品の名前を替えても、同じ結果になる", async () => {
  const renamed = Object.fromEntries(
      Object.keys(tools).map((k, i) => [k, `Zed${"ABCDEF"[i]}`]),
    ) as typeof tools,
    r = await extract(withFlow(renamed));
  assert.equal(r.error, undefined);
  assert.deepEqual(lines((r as { book: FlowBook }).book), base);
});
test("行き先・条件・応答・節を一つだけ変えると、その線だけが変わる", async () => {
  const [moved, limited, answered, section, plain] = await Promise.all([
    edited([
      [screen, "onTap:event('turn','map')", "onTap:event('turn','log')"],
    ]),
    edited([
      [
        screen,
        "drop({setRequest}:Methods){setRequest(",
        "drop({setRequest,text}:Methods){if(text)setRequest(",
      ],
    ]),
    edited([[screen, "setText('');setStep('near')", "setText('')"]]),
    edited([[shell, "visit('sound')", "visit('look')"]]),
    edited([[shell, ";afterUpdate(()=>children.Options?.visit('sound'))", ""]]),
  ]);
  assert.deepEqual(against(moved), {
    lost: ["go 日誌→地図 地図で見る"],
    added: [],
  });
  const limit = against(limited);
  assert.deepEqual(limit.lost, [`issue ${far}→捨てますか 捨てる`]);
  assert.equal(limit.added.length, 1);
  assert.match(
    limit.added[0] ?? "",
    /^issue .* 捨てる .*text.* ［conditional］$/,
  );
  assert.deepEqual(against(answered), {
    lost: base.filter((x) => x.includes("捨てる yes")),
    added: ["answer 捨てますか→origin 捨てる yes"],
  });
  assert.deepEqual(against(section), {
    lost: ["section Quay→sound 音"],
    added: ["section Quay→look 音"],
  });
  assert.deepEqual(against(plain), {
    lost: ["section Quay→sound 音"],
    added: ["go Quay→設定 音"],
  });
});
/** 「書く」の処理を差し替える。答えを返す要求 ask も使えるようにする。 */
const writing = (body: string, returns = "text?"): Edits => [
  [
    shell,
    "events:{depart:{args:['text']}}",
    `events:{depart:{args:['text']},ask:{args:['text'],returns:'${returns}'}}`,
  ],
  [shell, `of:'${harbor}',`, `of:'${harbor}',props:{ask:event('ask')},`],
  [
    screen,
    " methods:{",
    ` events:{ask:{args:['text'],returns:'${returns}'}},\n methods:{`,
  ],
  [
    screen,
    "write({setText}:Methods){setText('書いた')}",
    `write({setPage,ask}:Methods){${body}}`,
  ],
];
/** 「書く」の、画面の中の移動と、残した未解決。 */
async function written(edits: Edits) {
  const r = await extract(change(withFlow(), edits));
  assert.equal(r.error, undefined);
  const { book } = r as { book: FlowBook };
  return {
    moves: lines(book).filter((x) => /^go .*→[^→]* 書く(?: |$)/.test(x)),
    // 架空の画面が番号を数える変数は、どの事例にもある。
    doubts: book.flows
      .flatMap((f) => f.unresolved.map((u) => u.reason))
      .filter((x) => !x.startsWith("drop が、定義の外側の made")),
  };
}
test("処理の書き方によって、行ける先を落とさず、行けるかが分からない先を確定にせず、起きない組み合わせを示さない", async () => {
  const to = `go ${far}→日誌 書く`,
    asked = "［outside］",
    maybe = "［candidate］",
    /** 名前・本文・期待する移動・未解決の理由・要求が答える型。 */
    cases: readonly [
      string,
      string,
      string[],
      (RegExp | undefined)?,
      string?,
    ][] = [
      [
        "定義の外の判定",
        "if(Number.isFinite(1))setPage('log')",
        [`${to} (Number).isFinite(1) ［conditional］`],
      ],
      [
        "計算の定数",
        "if(Math.PI>3)setPage('log')",
        [`${to} (Math).PI > 3 ［conditional］`],
      ],
      ["後判定の繰り返し", "let i=0;do{setPage('log');i++}while(i<1)", [to]],
      ["名前付きの文", "a:{setPage('log')}", [to]],
      [
        "項目の名前の繰り返し",
        "for(const k in {a:1})setPage('log')",
        [`${to} くり返しの一件〔{a:1} に依る〕 ${maybe}`],
      ],
      ["投げる前の変更", "ask('x');setPage('log');throw Error('x')", [to]],
      [
        "集まりに含むか",
        "const a=ask('x');if(new Set(['a']).has(a))setPage('log')",
        [`${to} (new Set(['a'])).has(ask の答え) ${asked}`],
        undefined,
        "text",
      ],
      [
        "決めた値での行き先",
        "const a=ask('x');if(a==='log')setPage(a)",
        [`${to} ask の答え が "log" ${asked}`],
      ],
      [
        "両立しない条件",
        "const a=ask('x');if(a==='z'){if(!a)setPage('log')}",
        [],
      ],
      [
        "ないと分かった後の比較",
        "const a=ask('x');if(!a)return;if(a===undefined)setPage('log')",
        [],
      ],
      [
        "後で呼ぶ処理",
        "setTimeout(()=>setPage('log'),10)",
        [
          `${to} setTimeout が、渡した処理〔()=>setPage('log')〕を呼ぶ ${maybe}`,
        ],
      ],
      [
        "外の答えの後で呼ぶ処理",
        "(ask('x') as unknown as Promise<void>).then(()=>setPage('log'))",
        [
          `${to} (ask('x') as unknown as Promise<void>).then が、渡した処理〔()=>setPage('log')〕を呼ぶ〔ask の答え に依る〕 ${asked}`,
        ],
      ],
      [
        "待った後の続き",
        "const later=async()=>{await ask('x');setPage('log')};later()",
        [`${to} 待っていた処理 の答え ${asked}`],
      ],
      [
        "後で書き換わる変数",
        "let done=false;setTimeout(()=>{done=true},0);if(!done)setPage('log')",
        [`${to} 「done〔false に依る〕」でない ${maybe}`],
      ],
      [
        "渡した関数の呼び方",
        "const f=()=>setPage('log');f.call(null)",
        [],
        /write が f を、呼ばずに渡す/,
      ],
      [
        "計算した名前での呼出し",
        "const m={setPage} as any;m['set'+'Page']('log')",
        [],
        /write が setPage を、呼ばずに渡す/,
      ],
      [
        "決まらない文字の照合",
        "const a=ask('x');if(/o/.test(a)&&!/z/.test(a))setPage('log')",
        [
          `${to} (/o/).test(ask の答え)・「(/z/).test(ask の答え)」でない ${asked}`,
        ],
        undefined,
        "text",
      ],
      [
        "約束の中の処理",
        "new Promise<void>(()=>setPage('log'))",
        [
          `${to} 受け取った側 が、渡した処理〔()=>setPage('log')〕を呼ぶ ${maybe}`,
        ],
      ],
      [
        "後で答える処理の誤り",
        "const later=async()=>{throw Error('x')};later().catch(()=>{});setPage('log')",
        [to],
      ],
      [
        "後で答える処理の中の待ち",
        "const later=async()=>{await ask('x')};later();setPage('log')",
        [to],
      ],
      [
        "渡した処理の誤り",
        "try{(ask('x') as unknown as string[]).some(()=>{throw Error('x')})}catch{setPage('log')}",
        [`${to} 途中で失敗したとき ［conditional］`],
      ],
      [
        "外の誤りの枝",
        "try{ask('x')}catch{setPage('log')}",
        [`${to} 途中で失敗したとき ［conditional］`],
      ],
    ];
  const all = await limited(
    3,
    cases.map(
      ([, body, , , returns]) =>
        () =>
          written(writing(body, returns)),
    ),
  );
  for (const [i, [name, , want, doubt]] of cases.entries()) {
    const got = all[i];
    assert.deepEqual(got?.moves, want, name);
    if (doubt)
      assert.ok(
        got.doubts.some((x) => doubt.test(x)),
        `${name}\n${got.doubts.join("\n")}`,
      );
    else assert.deepEqual(got.doubts, [], name);
  }
  // 件数や中身が分からない並びと、渡した処理が書き換える値は、行けると決めつけない。
  const names: Edits[number] = [
      screen,
      " properties:{",
      " properties:{names:{type:'text[]',default:[]},",
    ],
    memory: Edits[number] = [
      screen,
      "export default",
      "const done=new WeakSet<object>(),memo=new WeakMap<object,string>();\nexport default",
    ],
    loops: readonly [string, string][] = [
      ["for(const _ of names)setPage('log')", maybe],
      ["names.forEach(()=>setPage('log'))", maybe],
      ["const [r]=names.map(()=>'log');if(r)setPage(r)", "names[0] がある"],
      [
        "const [a,b]=names.map(()=>'log');if(a&&!b)setPage('log')",
        "names[0] がある・names[1] がない",
      ],
      [
        "let hit=false;names.some(x=>{if(x==='a')hit=true;return false});if(hit)setPage('log')",
        maybe,
      ],
      [
        "const mark=()=>{hit=true};let hit=false;names.some(()=>{const m=mark;m();return false});if(hit)setPage('log')",
        maybe,
      ],
      [
        "const out:string[]=[];names.filter(x=>{out.push(x);return true});if(out.length)setPage('log')",
        maybe,
      ],
      [
        "const o:{hit?:boolean}={};names.some(()=>{o.hit=true;return false});if(o.hit)setPage('log')",
        maybe,
      ],
      [
        "const q=['a'];names.some(()=>{q.pop();return false});if(!q.length)setPage('log')",
        maybe,
      ],
      [
        "const q=new Set(['a']);names.some(()=>{q.delete('a');return false});if(!q.has('a'))setPage('log')",
        maybe,
      ],
      [
        "const o={hit:false};names.some(()=>{Object.assign(o,{hit:true});return false});if(o.hit)setPage('log')",
        maybe,
      ],
      ["if(done.has(names))return;setPage('log')", "「done.has(names)」でない"],
      ["if(!done.has(names))return;setPage('log')", "done.has(names)"],
      ["if(memo.get(names))setPage('log')", "memo.get(names)"],
    ];
  await limited(
    3,
    loops.map(([body, want]) => async () => {
      const got = await written([
        names,
        ...(/done|memo/.test(body) ? [memory] : []),
        [
          screen,
          "write({setText}:Methods){setText('書いた')}",
          `write({setPage,names}:Methods){${body}}`,
        ],
      ]);
      assert.equal(got.moves.length, 1, `${body}\n${got.moves.join("\n")}`);
      assert.ok(got.moves[0]?.includes(want), `${body}\n${got.moves[0]}`);
      assert.ok(!got.moves[0]?.endsWith("書く"), body);
      assert.deepEqual(got.doubts, [], body);
    }),
  );
});
test("置く側が断れる切替は確定にせず、時間で起きる切替は起点とともに示し、状態の組み合わせが多くても打ち切らない", async () => {
  const wanted: Edits = [
      [
        shell,
        "properties:{place:{type:'text',state:true,default:'harbor'}}",
        "properties:{place:'text'}",
      ],
      [
        shell,
        "events:{depart:{args:['text']}}",
        "events:{depart:{args:['text']},want:{args:['text']}}",
      ],
      [
        shell,
        "run({setPlace}:Methods,to:string){setPlace(to)}",
        "run({want}:Methods,to:string){want(to)}",
      ],
      [
        shell,
        "{setPlace('options');afterUpdate(()=>children.Options?.visit('sound'))}",
        "{}",
      ],
      [shell, "tune({setPlace,afterUpdate,children}:Methods)", "tune()"],
    ],
    timed: Edits = [
      [
        screen,
        "{part:'Short',",
        "{part:'Wait',of:'@Region',when:equals('page','log'),props:{role:'Status',duration:900,onElapsed:event('drop')},children:[{value:'待つ'}]},{part:'Short',",
      ],
    ],
    flags = Array.from({ length: 11 }, (_, i) => i),
    many: Edits = [
      [screen, "import {bind,", "import {all,bind,"],
      [
        screen,
        " properties:{",
        ` properties:{${flags.map((i) => `v${i}:{type:'boolean',state:true,default:false},`).join("")}`,
      ],
      [
        screen,
        " methods:{",
        ` methods:{${flags.map((i) => `t${i}({setV${i}}:Methods){setV${i}((old:boolean)=>!old)},`).join("")}`,
      ],
      [
        screen,
        "composition:{group:[",
        `composition:{group:[${flags.map((i) => `{part:'K${i}',of:'Knob.Primary',props:{onTap:event('t${i}')},children:[{value:'k${i}'}]},{part:'H${i}',of:'Hatch.Primary',when:all('v${i}',equals('page','zz${i}')),props:{title:'h',onShut:event('t${i}')}},`).join("")}`,
      ],
    ];
  // 計測の入口も、生成と同じ抽出から、画面ごとの量と打ち切りの理由を示す。
  const root = area("flow-cost");
  writeDefinitions(root, change(withFlow(), many));
  const measured = run([
    join(builder, "scripts/flow.ts"),
    quay,
    "--root",
    root,
  ]);
  const [refused, elapsed, large] = await Promise.all(
    [wanted, timed, many].map(async (edits) => {
      const r = await extract(change(withFlow(), edits));
      assert.equal(r.error, undefined);
      const { book } = r as { book: FlowBook };
      return {
        book,
        moves: lines(book),
        doubts: book.flows
          .flatMap((f) => f.unresolved.map((u) => u.reason))
          .filter((x) => !x.startsWith("drop が、定義の外側の made")),
      };
    }),
  );
  assert.ok(refused && elapsed && large);
  const cost = await measured,
    row = (id: string) =>
      cost.out.split("\n").find((x) => x.startsWith(`| ${id} |`)) ?? "";
  assert.equal(cost.code, 0, cost.error);
  assert.match(row(quay), /\| なし \|$/);
  assert.match(
    row(harbor),
    /\| SCR-000911：drop が、定義の外側の made を[^、]*。[^|]* \|$/,
  );
  assert.deepEqual(
    readdirSync(join(root, ".crdd-tmp/tmp/design-system-builder")),
    [],
  );
  const shift = refused.moves.filter((x) => /港$|設定$|港 |設定 /.test(x));
  assert.ok(shift?.length);
  assert.ok(
    shift.every((x) => x.endsWith("［outside］")),
    shift.join("\n"),
  );
  // 時間で起きる切替は、利用者の操作と分けられるように、起点を持つ。
  const waited = elapsed.moves.filter((x) =>
    x.startsWith("issue 日誌→捨てますか"),
  );
  assert.equal(waited.length, 1, elapsed.moves.join("\n"));
  assert.deepEqual(
    elapsed.book.flows
      .flatMap((f) => f.moves)
      .filter((m) => m.by.cause)
      .map((m) => [m.by.event, m.by.cause, m.kind]),
    [["onElapsed", "Time", "issue"]],
  );
  // 2 の 11 乗の組み合わせがあっても、ほかの移動は変わらない。
  assert.deepEqual(large.doubts, []);
  assert.deepEqual(against(large.moves).lost, []);
});
/** 段階によって形の違う入力と、条件によって入る項目の違う並びを持つ外枠。 */
const doors: Edits = [
  [shell, "import {bind,", "import {all,bind,"],
  [
    shell,
    "import type {QuayViewMethods as Methods}",
    "import type {QuayViewMethods as Methods,QuayViewScope as Scope}",
  ],
  [
    shell,
    " properties:{place:",
    ` types:{
  Door:[{stage:['Shut'],why:'text'},{stage:['Open'],who:'text'}],
  Way:{id:'text',label:'text'}
 },
 properties:{door:'Door',extra:'boolean',
  ways:{type:'Way[]',get:({door,extra}:Scope)=>[...door.stage==='Open'?[{id:'attic',label:'屋根裏'}]:[],...extra?[{id:'cellar',label:'地下'}]:[]]},
  signs:{type:'Way[]',get:({ways}:Scope)=>ways.map(x=>({id:x.id,label:x.label}))},
  place:`,
  ],
  [
    shell,
    "when:equals('place','harbor')}",
    "when:all(equals('door.stage','Open'),equals('place','harbor'))}",
  ],
  [
    shell,
    "when:equals('place','options')}",
    "when:all(equals('door.stage','Open'),equals('place','options'))},{part:'Way',of:'Knob.Primary',each:{of:bind('signs'),as:'way',key:bind('way.id')},props:{onTap:event('depart',bind('way.id'))},children:[{value:bind('way.label')}]},{part:'Why',of:'Knob.Primary',when:equals('door.stage','Shut'),props:{onTap:event('depart','bell')},children:[{value:'呼び鈴'}]}",
  ],
];
test("段階によって形の違う入力は段階ごとに分け、条件で入る項目は、項目ごとに名前と条件を示す", async () => {
  const r = await extract(change(withFlow(), doors));
  assert.equal(r.error, undefined);
  const { book } = r as { book: FlowBook },
    got = lines(book),
    [ui] = book.flows,
    /** 同じ操作から出る、一つずつの行き先。 */
    of = (label: string) => got.filter((x) => x.includes(` ${label}`));
  assert.deepEqual(
    [of("屋根裏"), of("地下"), of("呼び鈴")],
    [
      ['ask Quay→屋根裏 屋根裏 要 door.stage が "Open" ［outside］'],
      ["ask Quay→地下 地下 要 extra ［outside］"],
      ['ask Quay→呼び鈴 呼び鈴 要 door.stage が "Shut" ［outside］'],
    ],
  );
  assert.ok(!got.some((x) => x.includes("の一件")), "項目を一つにまとめない");
  // 画面を置かない段階があっても、画面どうしの移動は変わらない。
  assert.deepEqual(
    got.filter((x) => x.startsWith("go Quay→")),
    ["港", "設定"].map(
      (x) => `go Quay→${x} ${x} door.stage が "Open" ［conditional］`,
    ),
  );
  assert.deepEqual(
    ui?.scenes.filter((s) => s.kind === "view").map((s) => [s.id, s.up]),
    [
      [quay, undefined],
      [harbor, quay],
      [options, quay],
    ],
    "同時に見えない画面を、互いの中に置かない",
  );
});
test("重ねた表示は開いた順に扱い、上の確認に答えると、下の表示へ戻る", async () => {
  const got = await edited([
    [shell, "import {bind,", "import {bind,call,"],
    [
      shell,
      "place:{type:'text',state:true,default:'harbor'}",
      "place:{type:'text',state:true,default:'harbor'},box:{type:'boolean',state:true,default:false}",
    ],
    [
      shell,
      " methods:{\n",
      " methods:{\n  lid:{args:['boolean'],run({setBox}:Methods,on:boolean){setBox(on)}},\n",
    ],
    [
      shell,
      "when:equals('place','options')}",
      "when:equals('place','options')},{part:'Open',of:'Knob.Primary',props:{onTap:event('lid',true)},children:[{value:'箱を開く'}]},{part:'Box',of:'Hatch.Primary',when:bind('box'),props:{title:'箱',onShut:event('lid',false)},children:[{part:'Ask',of:'Knob.Primary',props:{onTap:call('Harbor.drop')},children:[{value:'聞く'}]}]}",
    ],
    [
      screen,
      "drop({setRequest}:Methods){setRequest({id:'n'+(++made),kind:'Quay.Harbor.Drop'})}",
      "drop:{public:true,run({setRequest}:Methods){setRequest({id:'n'+(++made),kind:'Quay.Harbor.Drop'})}}",
    ],
  ]);
  // 箱は確認より後に置くが、箱の中から開いた確認が上になる。
  const { lost, added } = against(got);
  assert.deepEqual(lost, []);
  assert.deepEqual(
    [...new Set(added)],
    [
      "open Quay→箱 箱を開く",
      "cancel 箱→origin 箱",
      'issue 箱→捨てますか 聞く place が "harbor" ［conditional］',
    ],
  );
});
/** 枠の操作から、置いた画面の公開の処理を呼ぶ。約束に対応する画面へも、約束だけを頼りに頼む。 */
const reaching = (supports = "supports:['Door'],"): Edits => [
  [
    shell,
    "namespace:'Quay',",
    "namespace:'Quay',interfaces:{Door:{methods:{drop:{}}}},",
  ],
  [
    shell,
    " methods:{\n",
    ` methods:{
  peek({children}:Methods){children.Harbor?.show('log')},
  mark({children}:Methods){children.Harbor?.mark()},
  come({setPlace,afterUpdate,children}:Methods){setPlace('harbor');afterUpdate(()=>children.Harbor?.show('log'))},
  shut({supporters,setPlace}:Methods){const [x]=supporters.Door;if(x)x.methods.drop();else setPlace('options')},
`,
  ],
  [
    shell,
    " composition:{group:[\n",
    ` composition:{group:[\n${["peek", "mark", "come", "shut"].map((x) => `  {part:'Do_${x}',of:'Knob.Primary',props:{onTap:event('${x}')},children:[{value:'${x}'}]},\n`.replace("_", "")).join("")}`,
  ],
  ...(supports
    ? ([
        [shell, `of:'${harbor}',when:`, `of:'${harbor}',${supports}when:`],
      ] as const)
    : []),
  [
    screen,
    " methods:{\n",
    " methods:{\n  show:{public:true,args:['text'],run({setPage}:Methods,to:string){setPage(to)}},\n  mark:{public:true,run({setText}:Methods){setText('印')}},\n",
  ],
  [
    screen,
    "drop({setRequest}:Methods){setRequest({id:'n'+(++made),kind:'Quay.Harbor.Drop'})}",
    "drop:{public:true,run({setRequest}:Methods){setRequest({id:'n'+(++made),kind:'Quay.Harbor.Drop'})}}",
  ],
];
test("枠の操作が、置いた画面の公開の処理を通して開く場面と確認も、枠の移動として示す", async () => {
  const added = async (edits: Edits) => {
      const { lost, added } = against(await edited(edits));
      assert.deepEqual(lost, []);
      return [...new Set(added)].sort();
    },
    here = 'place が "harbor"';
  assert.deepEqual(
    await added(reaching()),
    [
      `go Quay→日誌 peek ${here} ［conditional］`,
      "go Quay→日誌 come",
      `issue Quay→捨てますか shut ${here} ［conditional］`,
      `go Quay→設定 shut ${here} でない ［conditional］`,
    ].sort(),
  );
  // 約束への対応を書かなければ、確認は出ず、いつも移る。
  assert.deepEqual(
    await added(reaching("")),
    [
      `go Quay→日誌 peek ${here} ［conditional］`,
      "go Quay→日誌 come",
      "go Quay→設定 shut",
    ].sort(),
  );
  // 画面の側の書込みを一つ変えると、枠の移動も変わる。
  assert.ok(
    !(
      await added([
        ...reaching(),
        [
          screen,
          "run({setPage}:Methods,to:string){setPage(to)}},\n  mark",
          "run({setText}:Methods,to:string){setText(to)}},\n  mark",
        ],
      ])
    ).some((x) => x.includes("日誌")),
  );
});
test("最初の値を決めるだけの入力があっても、その後の移動は変わらない", async () => {
  const got = await edited([
    [
      shell,
      " properties:{place:{type:'text',state:true,default:'harbor'}},",
      " types:{Page:['harbor','options']},\n properties:{first:{type:'Page',default:'harbor'},place:{type:'text',state:true,initial:({first}:{first:string})=>first}},",
    ],
  ]);
  assert.deepEqual(against(got), { lost: [], added: [] });
});
/** 現在地と段階を外から受け、現在地の印を付けた入口で移る UI。画面の置き方だけを替えられる。 */
const outside = (harborWhen: string, optionsWhen?: string) => ({
  ...change(withFlow(), [
    [
      "UDC-000911/definition.ts",
      "properties:{children:'slot?'}",
      "properties:{children:'slot?',here:'boolean?'}",
    ],
    [
      "UDC-000911/definition.ts",
      "role:'Button',",
      "role:'Button',current:bind('here'),",
    ],
  ]),
  [shell]: `import {all,any,equals,event,type UIDefinition} from '@crdd/design'
import type {QuayViewMethods as Methods} from '@ui/Quay/ui'
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',
 types:{Page:['harbor','options'],Stage:['Start','Work']},
 properties:{place:{type:'Page',default:'harbor'},stage:{type:'Stage',default:'Work'}},
 events:{depart:{args:['text']}},
 methods:{go:{args:['text'],run({place,depart}:Methods,to:string){if(to!==place)depart(to)}}},
 composition:{group:[
  {part:'ToHarbor',of:'Knob.Primary',props:{here:equals('place','harbor'),onTap:event('go','harbor')},children:[{value:'港'}]},
  {part:'ToOptions',of:'Knob.Primary',props:{here:equals('place','options'),onTap:event('go','options')},children:[{value:'設定'}]},
  {value:'準備中',when:equals('stage','Start')},
  {part:'Harbor',of:'${harbor}',when:${harborWhen}}${optionsWhen ? `,\n  {part:'Options',of:'${options}',when:${optionsWhen}}` : ""}
 ]}
} satisfies UIDefinition
`,
});
test("要求した値のための画面を、この条件で置かないときは、続きを外が決めるものとし、ほかの条件で置くのか、どこにも置かないのかを分けて示す", async () => {
  const at = `${quay}→depart "options"`,
    here = "equals('place','harbor')",
    there = "equals('place','options')";
  for (const [name, files, entry, open] of [
    ["いつも置く", outside(here, there), false, false],
    ["どこにも置かない", outside(here), true, true],
    [
      "ほかの条件で置く",
      outside(here, `all(equals('stage','Work'),${there})`),
      false,
      false,
    ],
    [
      "値によらない画面だけがある",
      outside(`any(equals('stage','Start'),${here})`),
      true,
      true,
    ],
  ] as const) {
    const r = await extract(files);
    assert.equal(r.error, undefined, name);
    const [ui] = (r as { book: FlowBook }).book.flows,
      to = ui?.moves.filter((m) => m.to === options) ?? [];
    // 画面を置く条件が分かるときは、その条件とともに画面への移動を示す。
    assert.equal(to.length, entry ? 0 : 1, name);
    assert.ok(
      to.every((m) => m.grade === "outside"),
      name,
    );
    if (name === "ほかの条件で置く")
      assert.match(JSON.stringify(to[0]?.when), /stage が .*Work/);
    assert.deepEqual(
      [
        ui?.scenes.some((s) => s.kind === "entry" && s.id === at),
        ui?.scenes.some(
          (s) => s.id === at && s.basis.includes("置く画面は、この定義にない"),
        ),
      ],
      [entry, open],
      name,
    );
  }
});
test("表示に関わらない状態の作り方と、置いた画面の中の焦点の移し先は、分かれ方が多くても行き先を落とさない", async () => {
  const names = [..."abcdefghij"],
    branch = (then: (k: string) => string) =>
      names.map((k) => `if(flags.${k})${then(k)}`).join(";"),
    types = ` types:{Flags:{${names.map((k) => `${k}:'boolean'`).join()}}},\n properties:{`,
    flags = `flags:{type:'Flags',default:{${names.map((k) => `${k}:false`).join()}}}`,
    got = await edited([
      [
        shell,
        " properties:{place:{type:'text',state:true,default:'harbor'}",
        `${types}place:{type:'text',state:true,default:'harbor'},trail:{type:'text',state:true,default:''},${flags}`,
      ],
      [
        shell,
        "run({setPlace}:Methods,to:string){setPlace(to)}",
        `run({flags,setTrail,setPlace,afterUpdate,children}:Methods,to:string){setTrail(old=>{let s=old;${branch((k) => `s+='${k}'`)};return s});setPlace(to);afterUpdate(()=>children.Harbor?.focus())}`,
      ],
      [
        shell,
        `{part:'Harbor',of:'${harbor}',`,
        `{part:'Harbor',of:'${harbor}',props:{flags:bind('flags')},`,
      ],
      [
        screen,
        " properties:{\n  page:{type:'text',state:true,default:'map'},",
        `${types}${flags},page:{type:'text',state:true,default:'map'},`,
      ],
      [
        screen,
        "  write({setText}:Methods)",
        `  focus:{public:true,run({flags,setText}:Methods){${branch((k) => `setText('${k}')`)}}},\n  write({setText}:Methods)`,
      ],
    ]);
  assert.deepEqual(against(got), { lost: [], added: [] });
});
test("重ねる表示の出し方が、直接・枠の中・値のどれでも、図は同じになる", async () => {
  const at = `${options}/definition.ts`,
    row = "{part:'Rows',of:'Shelf.Primary'",
    idle = `{part:'Idle',of:'Shelf.Primary',props:{rows:[{id:'x',name:'控え'}]}},`,
    head: Edits = [
      [at, "import {type", "import {bind,event,nodes,present,type"],
      [
        at,
        "name:'Options',",
        "name:'Options',properties:{open:{type:'boolean',state:true,default:false}},",
      ],
      [
        at,
        "methods:{visit",
        "methods:{show({setOpen}:Methods){setOpen(true)},hide({setOpen}:Methods){setOpen(false)},visit",
      ],
    ],
    knob =
      "{part:'Show',of:'Knob.Primary',props:{onTap:event('show')},children:[{value:'開く'}]},",
    hatch =
      "{part:'Ask',of:'Hatch.Primary',when:present('open'),props:{title:'細かい設定',onShut:event('hide')},children:[{value:'本文'}]}";
  const of = async (edits: Edits) => {
    const r = await extract(change(withFlow(), edits));
    assert.equal(r.error, undefined);
    return lines((r as { book: FlowBook }).book);
  };
  const [plain, called, laid, slotted, passed] = await Promise.all([
    of([[at, row, idle + row]]),
    // 置いたものへの入口を、別の名前で受けて呼ぶ。
    of([
      [at, "children.Rows.visit(id)", "const all=children;all.Rows.visit(id)"],
    ]),
    of([...head, [at, row, `${idle}${knob}${hatch},${row}`]]),
    // 部品の枠へ差し込んだ中の、重ねる表示。
    of([
      ...head,
      [
        at,
        row,
        `${idle}${knob}{part:'Wrap',of:'Deck.Primary',props:{name:'D',value:'a'},children:[${hatch}]},${row}`,
      ],
    ]),
    // 値で渡した中の、重ねる表示。
    of([
      ...head,
      [
        at,
        row,
        `${idle}${knob}{part:'Pair',of:'Twin.Primary',props:{at:'near',near:nodes(${hatch}),far:'奥',onReturn:event('hide')}},${row}`,
      ],
    ]),
  ]);
  assert.deepEqual(against(plain), { lost: [], added: [] });
  assert.deepEqual(against(called), { lost: [], added: [] });
  assert.ok(
    laid.some((x) => x.includes("細かい設定")),
    laid.join("\n"),
  );
  assert.deepEqual(slotted, laid);
  assert.deepEqual(
    passed.filter((x) => x.includes("細かい設定")),
    laid.filter((x) => x.includes("細かい設定")),
  );
});
test("今は見えない所で使う状態を操作で替えても、替えた後に開く表示を落とさない", async () => {
  const tap = (id: string, label: string, to: string) =>
      `{part:'${id}',of:'Knob.Primary',props:{onTap:event('${to}')},children:[{value:'${label}'}]}`,
    rows = (name: string) =>
      `{part:'Rows',of:'Shelf.Primary',props:{rows:[{id:'look',name:${name}}]}}`,
    inside = (body: string) =>
      `{part:'Body',of:'Deck.Primary',props:{name:'M',value:'v'},children:[${body}]}`,
    hatch = (id: string, when: string, title: string) =>
      `{part:'${id}',of:'Hatch.Primary',when:${when},props:{title:'${title}',onShut:event('shut')},children:[{value:'y'}]}`,
    two = hatch("Two", "equals('mode','b')", "二つ目"),
    plain = {
      states: "mode:{type:'text',state:true,default:'a'}",
      arm: "{public:true,run({setMode}:Methods){setMode('b')}}",
      later: two,
      events: "",
      call: "arm({children}:Methods){children.Options.arm()}",
    },
    // ほかの隠れた状態から決まる、初めの値がある。
    derived = {
      ...plain,
      states: `${plain.states},kind:{type:'text',state:true,initial:({mode}:{mode:string})=>mode==='zz'?'c':'k'}`,
      later: `${hatch("Three", "equals('kind','c')", "三つ目")},${two}`,
    },
    // 外の答えで決まる真偽を入れる。
    asked = {
      states: "mode:{type:'boolean',state:true,default:false}",
      arm: "{public:true,args:['boolean'],run({setMode}:Methods,to:boolean){setMode(to)}}",
      later: hatch("Two", "bind('mode')", "二つ目"),
      events: "events:{query:{returns:'boolean'}},",
      call: "arm({children,query}:Methods){children.Options.arm(query())}",
    };
  // 替えた値を読む配置が、どこにもない・省かれない・省かれる、のどれでも同じになる。
  const cases = [
    [plain, rows("'x'")],
    [plain, rows("bind('mode')")],
    [plain, inside(rows("'x'"))],
    [plain, inside(rows("bind('mode')"))],
    [derived, inside(rows("'x'"))],
    [derived, inside(rows("bind('mode')"))],
    [asked, inside(rows("'x'"))],
    [asked, inside(rows("choose('mode','p','q')"))],
  ] as const;
  const wrong = await limited(
    3,
    cases.map(([kind, body]) => async () => {
      const files = withFlow();
      files[shell] = `import {event,type UIDefinition} from '@crdd/design'
import type {QuayViewMethods as Methods} from '@ui/Quay/ui'
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',${kind.events}
 methods:{${kind.call},ask({children}:Methods){children.Options.ask()}},
 composition:{group:[${tap("Arm", "備える", "arm")},${tap("Ask", "開く", "ask")},{part:'Options',of:'${options}'}]}
} satisfies UIDefinition
`;
      files[`${options}/definition.ts`] =
        `import {bind,choose,equals,event,type ScreenDefinition} from '@crdd/design'
import type {OptionsMethods as Methods} from '@ui/Quay/screens/${options}'
export default {id:'${options}',name:'Options',
 properties:{${kind.states},open:{type:'boolean',state:true,default:false}},
 methods:{arm:${kind.arm},ask:{public:true,run({setOpen}:Methods){setOpen(true)}},shut({setOpen}:Methods){setOpen(false)}},
 composition:{group:[${body},{part:'One',of:'Hatch.Primary',when:bind('open'),props:{title:'一つ目',onShut:event('shut')},children:[{value:'z'},${kind.later}]}]}
} satisfies ScreenDefinition
`;
      const r = await extract(files);
      assert.equal(r.error, undefined);
      const got = lines((r as { book: FlowBook }).book).filter((x) =>
        x.startsWith("open Quay→"),
      );
      // 一つ目は必ず開く。二つ目は、先に備えたかで決まる。
      return got.includes("open Quay→一つ目 開く") &&
        got.some((x) => /^open Quay→二つ目 開く .+［candidate］$/.test(x))
        ? []
        : [`${kind.states} ${body}\n${got.join("\n")}`];
    }),
  );
  assert.deepEqual(wrong.flat(), []);
});
test("成否だけを答える通知へ渡す値は、行き先とみなさない", async () => {
  const got = await edited([
    [
      shell,
      "events:{depart:{args:['text']}}",
      "events:{depart:{args:['text'],returns:'boolean'}}",
    ],
  ]);
  assert.deepEqual(against(got), {
    lost: ["ask Quay→外へ 外へ ［outside］"],
    added: ["ask Quay→depart 外へ ［outside］"],
  });
});
test("ほかの状態へ写した後の元の値は、見え方に関わらなくても、ないものとして読まない", async () => {
  const got = await edited([
    [
      shell,
      " properties:{place:{type:'text',state:true,default:'harbor'}},",
      " types:{Note:{id:'text'}},\n properties:{place:{type:'text',state:true,default:'harbor'},sign:'text',note:{type:'Note?',state:true}},",
    ],
    [
      shell,
      "run({setPlace}:Methods,to:string){setPlace(to)}}",
      "run({setPlace}:Methods,to:string){setPlace(to)}},keep:{run({sign,setNote}:Methods){setNote({id:sign})}},use:{run({note,setPlace,depart}:Methods){if(!note)return;setPlace(note.id);depart(note.id)}}",
    ],
    [
      shell,
      "{part:'Leave',",
      "{part:'Keep',of:'Knob.Primary',props:{onTap:event('keep')},children:[{value:'覚える'}]},{part:'Use',of:'Knob.Primary',props:{onTap:event('use')},children:[{value:'使う'}]},{part:'Leave',",
    ],
  ]);
  assert.deepEqual(against(got).lost, []);
  assert.ok(
    against(got).added.some((x) => /^ask Quay→\S+ 使う /.test(x)),
    got.join("\n"),
  );
});
test("段の名前は、領域を作った並びだけから取る", async () => {
  // 件数が同じでも、関係のない一覧の名前を使わない。
  const got = await edited([
    [
      screen,
      "props:{at:bind('step'),",
      "props:{hints:[{name:'無関係'},{name:'別の無関係'}],at:bind('step'),",
    ],
    ["UDC-000914/definition.ts", "at:'text'}", "at:'text',hints:'unknown?'}"],
    [
      "UDC-000914/definition.ts",
      "children:[{value:bind('near')}]",
      "children:[{value:bind('near')},{value:choose(present('hints'),'','')}]",
    ],
    ["UDC-000914/definition.ts", "{all,", "{present,all,"],
  ]);
  assert.deepEqual(against(got), { lost: [], added: [] });
});
test("決まった値だけを書く状態は、ほかの値にならないものとして、段を一つずつ戻る。外から値を書けるときは、そうみなさない。段の名前は、段を作るときに読んだ並びから取る", async () => {
  const at = `${options}/definition.ts`,
    shelf = "UDC-000916/definition.ts",
    button = (id: string, when: string, run: string) =>
      `{part:'${id}',of:'@Region',${when}props:{role:'Button',onPress:event('${run}')},children:[{value:'${id}'}]}`,
    ups = async (open: boolean) => {
      const r = await extract(
        change(withFlow(), [
          // 名前のない並びを、名前を持つ rows から作る。hints は、同じ数でも段を作るのに使わない。
          [
            shelf,
            "properties:{rows:'Row[]'}",
            "properties:{hints:'Row[]?',rows:'Row[]',at:'number?',panes:{type:'unknown',get:({rows}:{rows:readonly unknown[]})=>rows.map((_,at)=>({at}))}}",
          ],
          [
            shelf,
            "children:[{part:'Line'",
            "children:[{value:choose(present('hints'),'','')},{part:'Pane',of:'@Region',each:{of:bind('panes'),as:'pane',key:bind('pane.at')},appearance:{Visibility:choose(equals('at',bind('pane.at')),'Visible','Collapsed')},children:[{value:'本文'}]},{part:'Line'",
          ],
          [shelf, "import {all,", "import {present,all,"],
          [
            at,
            "props:{rows:[{id:'look',name:'見た目'},",
            "props:{at:bind('depth'),hints:[{id:'a',name:'無関係'},{id:'b',name:'無関係'},{id:'c',name:'無関係'}],rows:[{id:'top',name:'概要'},{id:'look',name:'見た目'},",
          ],
          [at, "import {type", "import {bind,equals,event,type"],
          [
            at,
            " methods:{",
            ` properties:{depth:{type:'number',state:true,default:0},deep:{type:'boolean',get:({depth}:Methods)=>!!['一','二','三'][depth-1]}},
 methods:{
  back({depth,setDepth}:Methods){setDepth(depth>1?1:0)},
  dig({depth,put}:Methods){put(depth>0?2:1)},
  put:{${open ? "public:true," : ""}args:['number'],run({setDepth}:Methods,to:number){setDepth(to)}},`,
          ],
          [
            at,
            "{group:[",
            `{group:[${button("Up", "when:equals('deep',true),", "back")},${button("Dig", "", "dig")},`,
          ],
        ]),
      );
      assert.equal(r.error, undefined);
      const { scenes, moves } = must(
          (r as { book: FlowBook }).book.flows.find((f) => f.id === options),
        ),
        name = (id: string) => scenes.find((x) => x.id === id)?.label;
      return moves
        .filter((m) => m.by.label === "Up")
        .map((m) => `${name(m.from)}→${name(m.to)} ${m.grade}`)
        .sort();
    },
    [closed, open] = await Promise.all([ups(false), ups(true)]);
  assert.deepEqual(closed, ["見た目→概要 certain", "音→見た目 certain"]);
  assert.ok(
    open.some((x) => !x.endsWith(" certain")),
    String(open),
  );
});
test("公開していない処理・足りない引数・ない参照・ない応答は、生成を止めて場所を示す", async () => {
  const wrong: readonly [string, Edits, RegExp][] = [
    [
      "公開していない処理",
      [
        [
          `${options}/definition.ts`,
          "methods:{visit:{public:true,",
          "methods:{visit:{",
        ],
      ],
      /tune → children\.Options/,
    ],
    [
      "ない処理",
      [[screen, "onReturn:event('move','near')", "onReturn:event('gone')"]],
      /gone/,
    ],
    [
      "ない応答",
      [
        [
          screen,
          "event('no')},children:[{value:'残す'}",
          "event('maybe')},children:[{value:'残す'}",
        ],
      ],
      /maybe/,
    ],
    ["ない画面", [[shell, `of:'${options}'`, "of:'SCR-000999'"]], /SCR-000999/],
    [
      "同じ K 番号",
      [
        [
          screen,
          "messages:{Drop:{key:'K002'",
          "messages:{Again:{key:'K002',events:{ok:{}},priority:'Low',composition:{part:'Again',of:'Knob.Primary',props:{onTap:event('ok')},children:[{value:'再び'}]}},Drop:{key:'K002'",
        ],
      ],
      /K002/,
    ],
  ];
  const all = await Promise.all(
    wrong.map(async ([name, edits, want], i) => {
      const root = area(`flow-wrong-${i}`);
      writeDefinitions(root, change(withFlow(), edits));
      const r = await generate(root);
      return { name, want, ...r, made: existsSync(output(root)) };
    }),
  );
  for (const x of all) {
    assert.notEqual(x.code, 0, x.name);
    assert.match(x.error, x.want, x.name);
    assert.equal(x.made, false, `${x.name}：途中の出力を残さない`);
  }
});
test("生成した図の頁は、すべての場面・移動・Message を持ち、画面から行き来できる", async () => {
  const root = area("flow-page");
  writeDefinitions(root, withFlow());
  const r = await generate(root);
  assert.equal(r.code, 0, r.error);
  const page = readFileSync(
      join(output(root), "Screens", quay, "flow.html"),
      "utf8",
    ),
    data = /<script[^>]*class="?flowData[^>]*>([\s\S]*?)<\/script>/.exec(page);
  assert.ok(data, "図の材料");
  assert.deepEqual(
    lines(JSON.parse((data[1] ?? "").replaceAll("\\u003c", "<")) as FlowBook),
    base,
  );
  const view = readFileSync(
    join(output(root), "Screens", harbor, "index.html"),
    "utf8",
  );
  assert.match(view, new RegExp(`${quay}/flow\\.html\\?scene=${harbor}`));
});
