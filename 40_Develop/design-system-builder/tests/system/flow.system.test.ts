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
import { area, builder, clean, generate, run } from "../support/area.ts";
import { harbor, options, quay, tools, withFlow } from "../support/flow.ts";
import { writeDefinitions } from "../support/minimal.ts";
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
  const by = (to: string, ...way: readonly string[]) =>
      run([
        join(import.meta.dirname, "../support/flow-of.ts"),
        join(root, "04_UI/Definitions"),
        quay,
        to,
        ...way,
      ]),
    each = area(`flow-${made}-each`),
    // 使い回しが結果を変えないことを、どの事例でも確かめる。
    [r, fresh] = await Promise.all([by(at), by(each, "fresh")]);
  assert.equal(r.code, fresh.code, fresh.error);
  if (r.code) return { error: r.error };
  assert.equal(
    readFileSync(join(at, "flow.json"), "utf8"),
    readFileSync(join(each, "flow.json"), "utf8"),
    "使い回しで結果が変わった",
  );
  return {
    ...(JSON.parse(readFileSync(join(at, "flow.json"), "utf8")) as {
      book: FlowBook;
      read: string[];
      states: Record<string, number>;
    }),
    omitted: Number(readFileSync(join(at, "omitted.json"), "utf8")),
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
  return book.flows.flatMap((f) => {
    const name = (id: string) => f.scenes.find((s) => s.id === id)?.label ?? id;
    return f.moves.map((m) =>
      [
        m.kind,
        `${name(m.from)}→${name(m.to)}`,
        m.by.label,
        ...(m.answer ? [m.answer] : []),
        ...(m.need.length ? [`要 ${m.need.join("・")}`] : []),
        ...(m.when.length ? [m.when.join("・")] : []),
        ...(m.grade === "confirmed" ? [] : [`［${m.grade}］`]),
      ].join(" "),
    );
  });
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
    "go 日誌→地図 地図で見る",
    `back ${far}→${near} 戻る`,
    `go ${far}→${near} 手前へ`,
    `issue ${far}→捨てますか 捨てる`,
    "cancel 捨てますか→origin 捨てますか no",
    `answer 捨てますか→${near} 捨てる yes`,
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
    lost: [`answer 捨てますか→${near} 捨てる yes`],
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
test("算出値が、ほかの算出値の並びを書き換えても、状態ごとに初めから求めたときと同じ結果になる", async () => {
  // 使い回した並びをもう一度書き換えると、step を替えた姿で順が入れ替わり、行き先が変わる。
  const got = await edited([
    [
      screen,
      `import type {HarborMethods as Methods,`,
      `import type {HarborMethods as Methods,HarborScope as Scope,`,
    ],
    [
      screen,
      "text:{type:'text',state:true,default:''}",
      "text:{type:'text',state:true,default:''},pages:{type:'text[]',get:()=>['log','map']},first:{type:'text',get:({pages,step}:Scope)=>step?(pages as string[]).reverse()[0]:''}",
    ],
    [screen, "when:equals('page','map')", "when:equals('page',bind('first'))"],
  ]);
  assert.deepEqual(against(got), { lost: [], added: [] });
});
/** 見せる段を、並びから求めた値で決める。結果の比較は extract が行う。 */
const twin = "UDC-000914/definition.ts",
  staged = (properties: string, given: string, top = ""): Edits => [
    [twin, "export default ", `${top}\nexport default `],
    [twin, "at:'text'}", `at:'text',${properties}}`],
    [twin, "equals('at','near')", "equals('shown','near')"],
    [twin, "equals('at','far')", "equals('shown','far')"],
    ...(given
      ? ([
          [
            screen,
            "props:{at:bind('step'),",
            `props:{at:bind('step'),${given}`,
          ],
        ] as Edits)
      : []),
  ];
test("並びの同じ項目かを比べる算出値でも、状態ごとに初めから求めたときと同じ結果になる", async () => {
  const got = await edited([
    [twin, "properties:{near", "types:{Mark:{id:'text'}},properties:{near"],
    ...staged(
      "order:{type:'Mark[]',default:[]},current:{type:'Mark?',get:({order}:any)=>order.find((x:any)=>x.id==='a')},shown:{type:'text',get:({order,current,at}:any)=>order.indexOf(current)===0?at:'near'}",
      "order:[{id:'a'},{id:'b'}],",
    ),
  ]);
  assert.deepEqual(against(got), { lost: [], added: [] });
});
test("渡した並びを、覚える前に書き換える算出値でも、同じ結果になる", async () => {
  const got = await edited([
    [screen, "import {bind,equals,", "import {bind,choose,equals,"],
    ...staged(
      "order:{type:'text[]',default:[]},shown:{type:'text',get:({order}:any)=>order.reverse()[0]}",
      "order:choose(equals('step','near'),['far','near'],['near','far']),",
    ),
  ]);
  assert.deepEqual(against(got), { lost: [], added: [] });
});
test("本文の最上位の集まりを、処理や算出値が書き換えても、同じ結果になる", async () => {
  const held = (top: string, place: string, more: Edits = []): Edits => [
    [screen, "let made=0", `let made=0\n${top}`],
    [
      screen,
      "text:{type:'text',state:true,default:''}",
      `text:{type:'text',state:true,default:''},place:{type:'text',get:({step}:any)=>${place}}`,
    ],
    [screen, "props:{at:bind('step'),", "props:{at:bind('place'),"],
    // 書いた後を、別の状態として調べる。
    [
      screen,
      "children:[{value:'捨てる'}]",
      "children:[{value:'捨てる'}],when:bind('text')",
    ],
    ...more,
  ];
  const [kept, turned] = await Promise.all([
    edited(
      held("const done=new Set<string>()", "done.has('x')?'near':step", [
        [
          screen,
          "write({setText}:Methods){",
          "write({setText}:Methods){done.add('x');",
        ],
      ]),
    ),
    edited(held("const turn=['near','far']", "step&&turn.reverse()[0]")),
  ]);
  // 書換えが、図へ届いている事例であること。
  for (const got of [kept, turned])
    assert.notDeepEqual(against(got), { lost: [], added: [] });
});
test("関数の中に閉じた値や、取り出した処理が持つ値を書き換えても、同じ結果になる", async () => {
  for (const [top, place, write] of [
    [
      "const memo=(()=>{const s=new Set<string>();return {add:(x:string)=>{s.add(x)},has:(x:string)=>s.has(x)}})()",
      "memo.has('x')?'near':step",
      "memo.add('x');",
    ],
    [
      "const flag=(()=>{let on=false;return {turn:()=>{on=true},is:()=>on}})()",
      "flag.is()?'near':step",
      "flag.turn();",
    ],
    [
      "const first=(()=>{const s=new Set<string>();return (x:string)=>{const is=s.has(x);s.add(x);return is}})()",
      "first(step)?'near':step",
    ],
    [
      "const mark=(()=>{const seen:string[]=[];return (x:string)=>{seen.push(x);return seen.length}})()",
      "mark(step)>2?'near':step",
    ],
    [
      "const hit=(()=>{const re=/a/g;return (x:string)=>re.test(x)})()",
      "hit(step)?step:'near'",
    ],
    ["const next=(()=>{let n=0;return ()=>++n})()", "next()>2?'near':step"],
    [
      "const next=(()=>{let n=0;return (_:string)=>++n})().bind(null,'x')",
      "next()>2?'near':step",
    ],
    [
      "const turn=(['near','far'] as any).reverse.bind(['near','far'])",
      "step&&turn()[0]",
    ],
  ] as const)
    await edited([
      [screen, "let made=0", `let made=0\n${top}`],
      [
        screen,
        "text:{type:'text',state:true,default:''}",
        `text:{type:'text',state:true,default:''},place:{type:'text',get:({step}:any)=>${place}}`,
      ],
      [screen, "props:{at:bind('step'),", "props:{at:bind('place'),"],
      [
        screen,
        "children:[{value:'捨てる'}]",
        "children:[{value:'捨てる'}],when:bind('text')",
      ],
      ...(write
        ? ([
            [
              screen,
              "write({setText}:Methods){",
              `write({setText}:Methods){${write}`,
            ],
          ] as Edits)
        : []),
    ]);
});
test("書き方の違う「同じ物か」の比較でも、同じ結果になる", async () => {
  for (const same of [
    "Object.is(order[0],current)",
    "new Set(order).delete(current)",
    "new Set(order).difference(new Set([current])).size<2",
    "new Map(order.map((x:any)=>[x,1])).set(current,2).size===2",
    "new Map([[order[0],1],[current,2]]).size===1",
    "(()=>{let is=false;try{try{is=order[0]===current}finally{throw Error('x')}}catch{}return is})()",
    "(()=>{let is=false;try{try{throw Error('y')}catch{is=order[0]===current}finally{throw Error('x')}}catch{}return is})()",
  ]) {
    const got = await edited([
      [twin, "properties:{near", "types:{Mark:{id:'text'}},properties:{near"],
      ...staged(
        `order:{type:'Mark[]',default:[]},current:{type:'Mark?',get:({order}:any)=>order.find((x:any)=>x.id==='a')},shown:{type:'text',get:({order,current,at}:any)=>${same}?at:'near'}`,
        "order:[{id:'a'},{id:'b'}],",
      ),
    ]);
    assert.deepEqual(against(got), { lost: [], added: [] }, same);
  }
});
test("決まらない値を集まりに入れても、同じ結果になる", async () => {
  for (const same of [
    "new Set([order[0],current.v]).size===1",
    "new Map([[order[0],1],[current.v,2]]).size===1",
    "new Set(order).add(current.v).size===1",
    "new Set(order).delete(current.v)",
    "new Set(order).union(new Set([current.v])).size===1",
    "new Set(order).has(current.v)",
    "order.indexOf(current.v)===0",
    "order[0]===current.v",
  ])
    await edited([
      [twin, "properties:{near", "types:{Mark:{v:'text'}},properties:{near"],
      ...staged(
        `order:{type:'text[]',default:[]},current:{type:'Mark',get:({order}:any)=>({v:order[0]})},shown:{type:'text',get:({order,current,at}:any)=>${same}?at:'near'}`,
        "order:[bind('text')],",
      ),
    ]);
});
test("公開入力の既定の並びを書き換える算出値でも、定義を変えず、姿ごとに同じ値から求める", async () => {
  const got = await edited(
    staged(
      "order:{type:'text[]',default:['near','far','far']},shown:{type:'text',get:({order,at}:any)=>{order.push(order.shift());return at&&order[0]}}",
      "",
    ),
  );
  // どの姿でも一つだけ回り、奥の段が見えたままになる。
  assert.deepEqual(against(got), {
    lost: [
      `advance ${near}→${far} 奥へ`,
      `back ${far}→${near} 戻る`,
      `go ${far}→${near} 手前へ`,
      `issue ${far}→捨てますか 捨てる`,
      `answer 捨てますか→${near} 捨てる yes`,
    ],
    added: [
      "issue 地図→捨てますか 捨てる",
      "answer 捨てますか→origin 捨てる yes",
    ],
  });
});
test("途中で読めなかった値を、決まった後の状態へ持ち越さない", async () => {
  const got = await edited([
    [
      twin,
      "at:'text'}",
      "at:'text',list:{type:'unknown',state:true,default:['a']},rows:{type:'unknown',get:({list}:any)=>list.map((x:any)=>x)},one:{type:'unknown',get:bind('rows.0')},some:{type:'boolean',get:({list}:any)=>list.length>0},shown:{type:'text',get:({one}:any)=>one==='a'?'ok':'none'}}",
    ],
    [
      twin,
      "equals('at','near')",
      "all(equals('at','near'),equals('shown','ok'),bind('some'))",
    ],
    [
      twin,
      "equals('at','far')",
      "all(equals('at','far'),equals('shown','ok'),bind('some'))",
    ],
  ]);
  assert.deepEqual(against(got), { lost: [], added: [] });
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
    doubts: book.flows.flatMap((f) => f.unresolved.map((u) => u.reason)),
  };
}
test("答えを返すだけの計算は、分かれ方が多くても行き先を追い、外の値を書き換える計算は打ち切りを残す", async () => {
  const asks = Array.from({ length: 9 }, (_, i) => `ask('${i}')`).join(),
    counted = (top: string) =>
      written([
        ...writing(`if(weigh([${asks}])>2)setPage('log')`),
        [screen, "let made=0", `let made=0\n${top}`],
      ]),
    [pure, writes] = await Promise.all([
      counted(
        "const weigh=(l:readonly unknown[])=>l.reduce((n:number,x)=>x?n+1:n,0)",
      ),
      counted(
        "let last=0\nconst weigh=(l:readonly unknown[])=>l.reduce((n:number,x)=>{last=n;return x?n+1:n},0)+last*0",
      ),
    ]);
  assert.equal(pure.moves.length, 1, JSON.stringify([pure, writes]));
  assert.match(pure.moves[0] ?? "", /→日誌 書く .*の答え > 2 ［conditional］$/);
  assert.ok(!pure.doubts.some((x) => /枝が/.test(x)), pure.doubts.join("\n"));
  assert.ok(
    writes.doubts.some((x) => /枝が/.test(x)),
    writes.doubts.join("\n"),
  );
});
test("処理の書き方によって、行ける先を落とさず、行けるかが分からない先を確定にせず、起きない組み合わせを示さない", async () => {
  const to = `go ${far}→日誌 書く`,
    cases: readonly [
      string,
      string,
      string[],
      (RegExp | undefined)?,
      string?,
    ][] = [
      ["定義の外の判定", "if(Number.isFinite(1))setPage('log')", [to]],
      ["後判定の繰り返し", "let i=0;do{setPage('log');i++}while(i<1)", [to]],
      ["名前付きの文", "a:{setPage('log')}", [to]],
      ["項目の名前の繰り返し", "for(const k in {a:1})setPage('log')", [to]],
      ["投げる前の変更", "ask('x');setPage('log');throw Error('x')", [to]],
      [
        "集まりに含むか",
        "const a=ask('x');if(new Set(['a']).has(a))setPage('log')",
        [`${to} ask の答え が "a" ［conditional］`],
        undefined,
        "text",
      ],
      [
        "決めた値での行き先",
        "const a=ask('x');if(a==='log')setPage(a)",
        [`${to} ask の答え が "log" ［conditional］`],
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
        [],
        /setTimeout.*いつ呼ばれるか/,
      ],
      [
        "外の答えの後で呼ぶ処理",
        "(ask('x') as unknown as Promise<void>).then(()=>setPage('log'))",
        [],
        /then へ渡した処理/,
      ],
      [
        "後で書き換わる変数",
        "let done=false;setTimeout(()=>{done=true},0);if(!done)setPage('log')",
        [`${to} 「done（渡した処理が書き換え得る値）」でない ［conditional］`],
      ],
      ["渡した関数の呼び方", "const f=()=>setPage('log');f.call(null)", [to]],
      [
        "決まらない文字の照合",
        "const a=ask('x');if(/o/.test(a)&&!/z/.test(a))setPage('log')",
        [
          `${to} /o/.test(ask の答え),「/z/.test(ask の答え)」でない ［conditional］`,
        ],
        undefined,
        "text",
      ],
      [
        "約束の中の処理",
        "new Promise<void>(()=>setPage('log'))",
        [],
        /Promise へ渡した処理/,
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
        /待った後の続き/,
      ],
      [
        "待った後の誤りの枝",
        "const later=async()=>{try{await ask('x')}catch{setPage('log')}finally{setPage('log')}};later()",
        [],
        /待った後の続き/,
      ],
      [
        "渡した処理の誤り",
        "try{(ask('x') as unknown as string[]).some(()=>{throw Error('x')})}catch{setPage('log')}",
        [],
        /渡した処理が誤りを投げた/,
      ],
      ["計算の定数", "if(Math.PI>3)setPage('log')", [to]],
      ["外の誤りの枝", "try{ask('x')}catch{setPage('log')}", [], /catch/],
    ];
  const all = await Promise.all(
    cases.map(([, body, , , returns]) => written(writing(body, returns))),
  );
  for (const [i, [name, , want, doubt]] of cases.entries()) {
    const got = all[i];
    assert.deepEqual(got?.moves, want, name);
    const extra = got.doubts.filter((x) => !x.startsWith("入口だけ"));
    if (doubt)
      assert.ok(
        extra.some((x) => doubt.test(x)),
        name,
      );
    else assert.deepEqual(extra, [], name);
  }
  // 件数の分からない並びの繰り返しは、0 件なら起きない。
  const names: Edits[number] = [
    screen,
    " properties:{",
    " properties:{names:{type:'text[]',default:[]},",
  ];
  for (const body of [
    "for(const _ of names)setPage('log')",
    "names.forEach(()=>setPage('log'))",
    "const [r]=names.map(()=>'log');if(r)setPage(r)",
  ]) {
    const got = await written([
      names,
      [
        screen,
        "write({setText}:Methods){setText('書いた')}",
        `write({setPage,names}:Methods){${body}}`,
      ],
    ]);
    assert.deepEqual(got.moves, [`${to} names が一件以上ある ［conditional］`]);
  }
  // 渡した処理が変数だけを書き換えるときも、書き換わったと決めつけない。
  for (const body of [
    "let hit=false;names.some(x=>{if(x==='a')hit=true;return false});if(hit)setPage('log')",
    "let hit=false;names.map(x=>{if(x==='a')hit=true;return x});if(hit)setPage('log')",
    "const mark=()=>{hit=true};let hit=false;names.some(()=>{const m=mark;m();return false});if(hit)setPage('log')",
    "const [a,b]=names.map(()=>'log');if(a&&!b)setPage('log')",
  ]) {
    const got = await written([
      names,
      [
        screen,
        "write({setText}:Methods){setText('書いた')}",
        `write({setPage,names}:Methods){${body}}`,
      ],
    ]);
    assert.equal(got.moves.length, 1, body);
    assert.match(got.moves[0] ?? "", /［conditional］$/, body);
  }
  // 外の並びや組を書き換えるときは、中身を推し量らず、理由を残して打ち切る。
  for (const body of [
    "const out:string[]=[];names.filter(x=>{out.push(x);return true});if(out.length)setPage('log')",
    "const o:{hit?:boolean}={};names.some(()=>{o.hit=true;return false});if(o.hit)setPage('log')",
    "const q=['a'];names.some(()=>{q.pop();return false});if(!q.length)setPage('log')",
    "const q=new Set(['a']);names.some(()=>{q.delete('a');return false});if(!q.has('a'))setPage('log')",
    "const out:string[]=[];setPage('log');names.some(x=>{out.push(x);return false});setPage('map')",
    "const o={hit:false};names.some(()=>{Object.assign(o,{hit:true});return false});if(o.hit)setPage('log')",
  ]) {
    const got = await written([
      names,
      [
        screen,
        "write({setText}:Methods){setText('書いた')}",
        `write({setPage,names}:Methods){${body}}`,
      ],
    ]);
    assert.deepEqual(got.moves, [], body);
    assert.ok(
      got.doubts.some((x) => x.includes("外の並びや組を書き換える")),
      body,
    );
  }
  // 済んだものを覚える条件は、「まだ済ませていない」だけを操作できる条件とする。
  for (const [body, want] of [
    [
      "if(done.has(names))return;done.add(names);setPage('log')",
      [`${to} 要 まだ済ませていない`],
    ],
    [
      "if(!done.has(names))return;setPage('log')",
      [`${to} 既に済ませている ［conditional］`],
    ],
    [
      "if(memo.get(names))setPage('log')",
      [`${to} memo.get(names) ［conditional］`],
    ],
    [
      "if(done.has(names))return;if(!seen.has(names))return;setPage('log')",
      [`${to} 要 まだ済ませていない 既に済ませている ［conditional］`],
    ],
  ] as const) {
    const got = await written([
      names,
      [
        screen,
        "export default",
        "const done=new WeakSet<object>(),seen=new WeakSet<object>(),memo=new WeakMap<object,string>();\nexport default",
      ],
      [
        screen,
        "write({setText}:Methods){setText('書いた')}",
        `write({setPage,names}:Methods){${body}}`,
      ],
    ]);
    assert.deepEqual(got.moves, want, body);
  }
});
test("置く側が断れる切替は確定にせず、時間で起きる切替と追いきれない所は、未解決として残す", async () => {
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
        moves: lines(book),
        doubts: book.flows.flatMap((f) => f.unresolved.map((u) => u.reason)),
      };
    }),
  );
  assert.ok(refused && elapsed && large);
  const cost = await measured,
    row = (id: string) =>
      cost.out.split("\n").find((x) => x.startsWith(`| ${id} |`)) ?? "";
  assert.equal(cost.code, 0, cost.error);
  assert.match(row(quay), /\| なし \| なし \|$/);
  assert.match(
    row(harbor),
    /\| 1500 \|.*\| 画面全体：表示の組み合わせが 1500 を超える \|$/,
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
  assert.ok(
    elapsed.doubts.some((x) => /操作でない通知 onElapsed/.test(x)),
    elapsed.doubts.join("\n"),
  );
  assert.ok(!elapsed.moves.some((x) => x.includes("日誌→捨てますか")));
  assert.ok(large.doubts.some((x) => /追いきれない.*1500/.test(x)));
  assert.ok(large.moves.length > 1, "分かった所までは示す");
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
      ["ask Quay→屋根裏 屋根裏 ［outside］"],
      ["ask Quay→地下 地下 要 extra ［outside］"],
      ["ask Quay→呼び鈴 呼び鈴 ［outside］"],
    ],
  );
  assert.ok(!got.some((x) => x.includes("の一件")), "項目を一つにまとめない");
  // 画面を置かない段階があっても、画面どうしの移動は変わらない。
  assert.deepEqual(
    got.filter((x) => x.startsWith("go Quay→")),
    ["港", "設定"].map(
      (x) => `go Quay→${x} ${x} 要 door が Open ［conditional］`,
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
      "issue 箱→捨てますか 聞く 要 place が harbor ［conditional］",
      // 箱の下で段が替わっても、見えるのは箱なので、行き先は箱へ戻ること。
      "answer 捨てますか→origin 捨てる yes",
    ],
  );
});
test("最初の値を決めるだけの入力は、最初の姿を分けるのに使い、その後の状態を増やさない", async () => {
  const from = (r: Awaited<ReturnType<typeof extract>>) => {
      assert.equal(r.error, undefined);
      const { book, states } = r as {
        book: FlowBook;
        states: Record<string, number>;
      };
      return { got: lines(book), count: states[quay] };
    },
    [plain, chosen] = (
      await Promise.all([
        extract(withFlow()),
        extract(
          change(withFlow(), [
            [
              shell,
              " properties:{place:{type:'text',state:true,default:'harbor'}},",
              " types:{Page:['harbor','options']},\n properties:{first:{type:'Page',default:'harbor'},place:{type:'text',state:true,initial:({first}:{first:string})=>first}},",
            ],
          ]),
        ),
      ])
    ).map(from);
  assert.deepEqual(against(chosen?.got ?? []), { lost: [], added: [] });
  assert.equal(chosen?.count, plain?.count);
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
test("入口の行き先は、その値のための画面をほかの条件で置いているときだけ、未解決に数えない", async () => {
  const at = `${quay}→"options"`,
    here = "equals('place','harbor')",
    there = "equals('place','options')";
  for (const [name, files, entry, open] of [
    ["いつも置く", outside(here, there), false, false],
    ["どこにも置かない", outside(here), true, true],
    [
      "ほかの条件で置く",
      outside(here, `all(equals('stage','Work'),${there})`),
      true,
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
    const [ui] = (r as { book: FlowBook }).book.flows;
    assert.deepEqual(
      [
        ui?.scenes.some((s) => s.kind === "entry" && s.id === at),
        ui?.unresolved.some((x) => x.at === at),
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
test("置いた画面の中で図に出ない配置は組み立てを省き、重ねる表示・処理が呼ぶ配置・差し込んだ中身は、省かずに同じ結果を得る", async () => {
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
    const { book, omitted } = r as { book: FlowBook; omitted: number };
    return { lines: lines(book), omitted };
  };
  const [plain, called, laid, slotted, passed] = await Promise.all([
    of([[at, row, idle + row]]),
    // 書き方のために先に見分けられず、一度は省いた配置を、処理が呼ぶ。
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
  assert.deepEqual(against(plain.lines), { lost: [], added: [] });
  assert.ok(plain.omitted > 0, "省いた配置がない");
  assert.deepEqual(against(called.lines), { lost: [], added: [] });
  assert.ok(called.omitted > 0, "省いてから、組み立て直していない");
  // 重ねる表示の出し方が、直接・枠の中・値のどれでも、図は同じになる。
  assert.ok(
    laid.lines.some((x) => x.includes("細かい設定")),
    laid.lines.join("\n"),
  );
  assert.deepEqual(slotted.lines, laid.lines);
  assert.deepEqual(
    passed.lines.filter((x) => x.includes("細かい設定")),
    laid.lines.filter((x) => x.includes("細かい設定")),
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
        x.endsWith("［conditional］"),
      );
      return ["一つ目", "二つ目"].every((to) =>
        got.some((x) => x.startsWith(`open Quay→${to} 開く`)),
      )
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
