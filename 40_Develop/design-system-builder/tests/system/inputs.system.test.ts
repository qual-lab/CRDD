/**
 * @packageDocumentation
 * @responsibility 画面遷移の抽出が、クリックのほかに、キー・焦点・描画・時間・応答で起きる切替を落とさず、同じ結果の操作だけを一つにまとめ、場面を変えないものを移動にしないことを、架空の画面で確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 画面遷移の抽出の、操作の起点
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import type { FlowBook } from "../../src/build/flow.ts";
import { limited } from "../../src/build/limited.ts";
import type { Move } from "../../src/flow/model.ts";
import { area, clean, run } from "../support/area.ts";
import { harbor, quay, withFlow } from "../support/flow.ts";
import { partFiles, writeDefinitions } from "../support/minimal.ts";

after(clean);
/** 操作の起点ごとの置き方。名前は、開く表示の題にも使う。 */
const spots: Readonly<Record<string, string>> = {
  // キーだけで開ける表示。
  KeyOnly:
    "{part:'KeyOnly',of:'@Region',props:{role:'Group',label:'鍵',tabStop:true,onKey:event('byKey',raised(0))},children:[{value:'鍵'}]}",
  // 矢印キーだけで替わる段。
  Pair: "{part:'Stage',of:'@Region',props:{role:'Group',label:'段',tabStop:true,onKey:event('arrow',raised(0))},children:[{part:'Pair',of:'Twin.Primary',props:{at:bind('step'),near:'手前の段',far:'奥の段',onReturn:event('show','')}}]}",
  // クリックとキーが、同じ結果になる。
  Same: "{part:'Same',of:'@Region',props:{role:'Button',onPress:event('show','same'),onKey:event('sameKey',raised(0))},children:[{value:'同じ'}]}",
  // クリックとキーで、行き先が違う。
  Apart:
    "{part:'Apart',of:'@Region',props:{role:'Button',onPress:event('show','left'),onKey:event('apartKey',raised(0))},children:[{value:'違う'}]}",
  // 行き先は同じでも、クリックだけが条件を持つ。
  Checked:
    "{part:'Checked',of:'@Region',props:{role:'Button',onPress:event('checked'),onKey:event('unchecked',raised(0))},children:[{value:'条件'}]}",
  // 行き先は同じでも、渡す値が違う。
  Valued:
    "{part:'Valued',of:'@Region',props:{role:'Button',onPress:event('leave','a'),onKey:event('leaveKey',raised(0))},children:[{value:'値'}]}",
  // 行き先は同じでも、ほかに書くものが違う。
  Noted:
    "{part:'Noted',of:'@Region',props:{role:'Button',onPress:event('noted'),onKey:event('notedKey',raised(0))},children:[{value:'副作用'}]}",
  // 行き先も書く状態も同じで、残す値だけが違う。
  Kept: "{part:'Kept',of:'@Region',props:{role:'Button',onPress:event('kept','押した'),onKey:event('keptKey',raised(0))},children:[{value:'残す値'}]}",
  // 焦点が移るだけで、場面は変わらない。
  Focus:
    "{part:'Focus',of:'@Region',props:{role:'Button',onPress:event('aim'),onKey:event('aimKey',raised(0))},children:[{value:'焦点'}]}",
  // 焦点が入ると開く。
  Follow:
    "{part:'Follow',of:'@Region',props:{role:'Group',label:'追う',tabStop:true,onFocus:event('show','follow')},children:[{value:'追う'}]}",
  // 大きさで替わる。
  Drawing:
    "{part:'Drawing',of:'@Region',props:{onMeasure:event('fit',raised(0))},children:[{value:'測る'}]}",
  // 時間で替わる。
  Time: "{part:'Time',of:'@Region',props:{role:'Status',duration:900,onElapsed:event('show','time')},children:[{value:'待つ'}]}",
  // 外の応答で替わる。
  Response:
    "{part:'Response',of:'@Image',props:{source:'x.png',alt:'絵',onFail:event('show','response')}}",
  // 書き方を読めない処理。
  Unread:
    "{part:'Unread',of:'@Region',props:{role:'Group',label:'読めない',tabStop:true,onKey:event('unread')},children:[{value:'読めない'}]}",
};
const titles = [
  "key",
  "same",
  "left",
  "right",
  "checked",
  "noted",
  "kept",
  "follow",
  "tight",
  "time",
  "response",
  "unread",
];
/** 表示の部位の名前。 */
const sheetOf = (name: string) =>
  `Sheet${name.charAt(0).toUpperCase()}${name.slice(1)}`;
/** Esc だけで閉じられる表示。閉じる操作は、中に置かない。 */
const sheet = (name: string) =>
  `{part:'${sheetOf(name)}',of:'@Region',when:equals('sheet','${name}'),props:{role:'Dialog',label:'${name}',open:true,onDismiss:event('show','')},children:[{value:'${name}'}]}`;
const files = (
  without: readonly string[] = [],
  swap: Readonly<Record<string, string>> = {},
): Record<string, string> => ({
  ...withFlow(),
  [`${quay}/definition.ts`]: `import {event,raised,type UIDefinition} from '@crdd/design'
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',
 events:{depart:{args:['text']}},
 composition:{part:'Harbor',of:'${harbor}',props:{depart:event('depart',raised(0))}}
} satisfies UIDefinition
`,
  [`${harbor}/definition.ts`]: `import {bind,equals,event,raised,type ScreenDefinition} from '@crdd/design'
import type {HarborMethods as Methods} from '@ui/Quay/screens/${harbor}'
export default {id:'${harbor}',name:'Harbor',
 properties:{sheet:{type:'text',state:true,default:''},step:{type:'text',state:true,default:'near'},ready:{type:'boolean',state:true,default:false},note:{type:'text',state:true,default:''}},
 events:{depart:{args:['text']}},
 methods:{
  show:{args:['text'],run({setSheet}:Methods,to:string){setSheet(to)}},
  byKey:{args:['text'],returns:'boolean',run({setSheet}:Methods,key:string){if(key!=='F2')return false;setSheet('key');return true}},
  arrow:{args:['text'],returns:'boolean',run({setStep}:Methods,key:string){if(key==='ArrowRight')setStep('far');else if(key==='ArrowLeft')setStep('near');return false}},
  sameKey:{args:['text'],returns:'boolean',run({show}:Methods,key:string){if(key==='Enter')show('same');return false}},
  apartKey:{args:['text'],returns:'boolean',run({show}:Methods,key:string){if(key==='Delete')show('right');return false}},
  checked({ready,show}:Methods){if(ready)show('checked')},
  unchecked:{args:['text'],returns:'boolean',run({show}:Methods,key:string){if(key==='Enter')show('checked');return false}},
  leave:{args:['text'],run({depart}:Methods,to:string){depart(to)}},
  leaveKey:{args:['text'],returns:'boolean',run({leave}:Methods,key:string){if(key==='Enter')leave('b');return false}},
  noted({show}:Methods){show('noted')},
  notedKey:{args:['text'],returns:'boolean',run({show,setNote}:Methods,key:string){if(key==='Enter'){setNote('鍵で開いた');show('noted')};return false}},
  kept:{args:['text'],run({show,setNote}:Methods,text:string){setNote(text);show('kept')}},
  keptKey:{args:['text'],returns:'boolean',run({kept}:Methods,key:string){if(key==='Enter')kept('鍵');return false}},
  aim({children}:Methods){children.Same?.focus()},
  aimKey:{args:['text'],returns:'boolean',run({children}:Methods,key:string){if(key==='ArrowDown')children.Same?.focus();return false}},
  fit:{args:['number'],run({show}:Methods,width:number){if(width<10)show('tight')}},
  unread:{returns:'boolean',run({setSheet}:Methods){const open=()=>setSheet('unread');open.call(null);return false}}
 },
 composition:{group:[
  ${Object.entries({ ...spots, ...swap })
    .filter(([k]) => !without.includes(k))
    .map(([, x]) => x)
    .join(",\n  ")},
  ${titles.map(sheet).join(",\n  ")},
  {value:bind('note')}
 ]}
} satisfies ScreenDefinition
`,
});
let made = 0;
async function extract(definitions: Readonly<Record<string, string>>) {
  const root = area(`inputs-${++made}`),
    at = area(`inputs-${made}-out`);
  writeDefinitions(root, definitions);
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
const flow = (
  without: readonly string[] = [],
  swap: Readonly<Record<string, string>> = {},
) => extract(files(without, swap));
const placeOf = (at: string) =>
    at.replace(`${harbor}/`, "").replace(/\/Container$/, ""),
  /** 移動と、その操作の仕方のすべて。 */
  line = (m: Move) =>
    [
      `${m.by.event}${m.by.value ? ` ${m.by.value}` : ""}${m.by.cause ? `〈${m.by.cause}〉` : ""}`,
      m.kind,
      m.to
        .replace(
          /^.*\/Sheet(\w)(\w*)$/,
          (_, a: string, b: string) => a.toLowerCase() + b,
        )
        .replace(`${harbor}/`, ""),
      ...m.when.map((x) => x.join("・")),
      ...(m.args ?? []),
      m.grade,
      ...(m.also ?? []).map((x) => `ほか ${x.event} ${x.value}〈${x.cause}〉`),
    ].join(" "),
  /** 置いたものごとの移動。 */
  table = (moves: readonly Move[]) => {
    const found: Record<string, string[]> = {};
    for (const m of moves) {
      const [k = ""] = placeOf(m.by.at).split("/");
      found[k] = [...(found[k] ?? []), line(m)].sort();
    }
    return found;
  };
const wanted: Readonly<Record<string, readonly string[]>> = {
  KeyOnly: ["onKey F2〈Key〉 open key certain"],
  Stage: [
    "onKey ArrowLeft〈Key〉 go Pair/Near certain",
    "onKey ArrowRight〈Key〉 go Pair/Far certain",
  ],
  Same: ["onPress open same certain ほか onKey Enter〈Key〉"],
  Apart: [
    "onKey Delete〈Key〉 open right certain",
    "onPress open left certain",
  ],
  Checked: [
    "onKey Enter〈Key〉 open checked certain",
    "onPress open checked ready conditional",
  ],
  Valued: [
    'onKey Enter〈Key〉 ask SCR-000911→depart "b" depart("b") outside',
    'onPress ask SCR-000911→depart "a" depart("a") outside',
  ],
  Noted: [
    "onKey Enter〈Key〉 open noted certain",
    "onPress open noted certain",
  ],
  Kept: ["onKey Enter〈Key〉 open kept certain", "onPress open kept certain"],
  Follow: ["onFocus〈Follow〉 open follow certain"],
  Drawing: ["onMeasure〈Drawing〉 open tight 起きた値1 < 10 conditional"],
  Time: ["onElapsed〈Time〉 open time certain"],
  Response: ["onFail〈Response〉 open response certain"],
  // どの表示も、Esc か外側を押すことだけで閉じる。
  ...Object.fromEntries(
    titles.map((x) => [sheetOf(x), ["onDismiss cancel origin certain"]]),
  ),
};
test("操作の起点によらず場面の切替を示し、同じ結果のものだけを一つにまとめる", async () => {
  const f = await flow();
  assert.deepEqual(table(f.moves), wanted);
  // 焦点を移すだけの操作は移動にせず、読めない処理は未解決として残す。
  assert.ok(!f.moves.some((m) => m.by.at.includes("/Focus")));
  assert.deepEqual(
    f.unresolved.map((x) => x.reason),
    ["unread が open を、呼ばずに渡す"],
  );
});
test("置いた操作を一つ欠くと、その操作の移動だけがなくなる", async () => {
  const all = Object.keys(spots).filter(
    (k) => !/^(?:Same|Focus|Pair)$/.test(k),
  );
  await limited(
    3,
    all.map((k) => async () => {
      const f = await flow([k]),
        { [k]: _, ...rest } = wanted;
      assert.deepEqual(table(f.moves), rest, k);
    }),
  );
});
test("同じ操作のキーだけを外すと、まとめた操作の仕方からも消える", async () => {
  const f = await flow([], {
    Same: (spots.Same ?? "").replace(",onKey:event('sameKey',raised(0))", ""),
  });
  assert.deepEqual(table(f.moves), {
    ...wanted,
    Same: ["onPress open same certain"],
  });
});
/** 中身の見せ方だけを決める部品。どれも、閉じている・空・後ろの列などの場合を持つ。 */
const holders: readonly (readonly [string, string, string, object])[] = [
  // 閉じたときの見せ方だけを書く。開いているときは書かない。
  [
    "UDC-000921",
    "Fold",
    "properties:{open:'boolean',children:'slot'},composition:{part:'Container',of:'@Region',children:[{part:'Body',of:'@Region',appearance:choose(not('open'),{Visibility:'Collapsed'}),children:[{value:bind('children')}]}]}",
    { open: true, children: "中" },
  ],
  // 項目がないときだけ、別の中身を見せる。
  [
    "UDC-000922",
    "Pile",
    "properties:{children:'slot?',empty:'slot?'},composition:{part:'Container',of:'@Region',children:[{value:choose(present('children'),bind('children'),bind('empty'))}]}",
    { children: "中", empty: "空" },
  ],
  // 列ごとに、数の決まらない中身を並べる。
  [
    "UDC-000923",
    "Lanes",
    "types:{Lane:{id:'text',items:'slot[]'}},properties:{lanes:'Lane[]'},composition:{part:'Container',of:'@Region',children:[{part:'Lane',of:'@Region',each:{of:bind('lanes'),as:'lane',key:bind('lane.id')},children:[{value:bind('lane.items')}]}]}",
    { lanes: [{ id: "a", items: ["中"] }] },
  ],
  // 幅で減る列の、先頭より後ろを並べる。
  [
    "UDC-000924",
    "Columns",
    "types:{Column:{id:'text',below:'number?',body:'slot'}},properties:{columns:'Column[]',width:{type:'number',state:true,default:0},rest:{type:'Column[]',get:({columns,width}:ColumnsScope)=>columns.filter((c,i)=>!i||!(c.below&&width<c.below)).slice(1)}},composition:{part:'Container',of:'@Region',props:{onMeasure:event('measure',raised(0))},children:[{part:'Cell',of:'@Region',each:{of:bind('rest'),as:'c',key:bind('c.id')},children:[{value:bind('c.body')}]}]},methods:{measure:{args:['number'],run:({setWidth}:ColumnsMethods,n:number)=>setWidth(n)}}",
    { columns: [{ id: "a", body: "中" }] },
  ],
  // 中身を、番号で引き直して並べる。どの項目かは、読む側には決められない。
  [
    "UDC-000925",
    "Looked",
    "types:{Entry:{id:'text',body:'slot'}},properties:{entries:'Entry[]',shown:{type:'Entry[]',get:({entries}:LookedScope)=>Object.values(Object.fromEntries(entries.map(e=>[e.id,e])))}},composition:{part:'Container',of:'@Region',children:[{part:'Cell',of:'@Region',each:{of:bind('shown'),as:'c',key:bind('c.id')},children:[{value:bind('c.body')}]}]}",
    { entries: [{ id: "a", body: "中" }] },
  ],
];
const press = (id: string) =>
  `{part:'${id}',of:'@Region',props:{role:'Button',onPress:event('depart','${id}')},children:[{value:'${id}'}]}`;
const held = (): Record<string, string> => ({
  ...files(),
  ...Object.assign(
    {},
    ...holders.map(([id, key, body, sample]) =>
      partFiles({
        ui: quay,
        namespace: "Quay",
        id,
        key,
        before: `import {attr,bind,choose,event,not,present,raised,solid,type Definition} from '@crdd/design'\nimport type {${key}Methods,${key}Scope} from '@ui/Quay/${key}'\n`,
        definition: `{kind:'Components',owner:'${key}',${body},styles:{Primary:{tokens:[attr('Background','Fill',solid('Base.Ground.Sheet.Color'))]}}}`,
        sample: { properties: sample },
      }),
    ),
  ),
  [`${quay}/definition.ts`]: `import {bind,event,raised,type UIDefinition} from '@crdd/design'
export default {id:'${quay}',name:'QuayView',namespace:'Quay',inherits:'UI-000901',defaultLocale:'ja-JP',
 types:{Entry:{id:'text',lane:'text'}},
 properties:{entries:'Entry[]'},
 events:{depart:{args:['text']}},
 composition:{part:'Harbor',of:'${harbor}',props:{entries:bind('entries'),depart:event('depart',raised(0))}}
} satisfies UIDefinition
`,
  [`${harbor}/definition.ts`]: `import {all,bind,event,nodes,not,repeat,type ScreenDefinition} from '@crdd/design'
export default {id:'${harbor}',name:'Harbor',
 types:{Entry:{id:'text',lane:'text'}},
 properties:{entries:'Entry[]',open:{type:'boolean',state:true,default:true},side:{type:'text',state:true,default:''}},
 events:{depart:{args:['text']}},
 composition:{group:[
  {part:'Fold',of:'Fold.Primary',props:{open:bind('open')},children:[${press("InFold")}]},
  {part:'Pile',of:'Pile.Primary',slots:{empty:[${press("InEmpty")}]},children:[{...${press("InPile")},each:{of:bind('entries'),as:'e',key:bind('e.id')}}]},
  {part:'Lanes',of:'Lanes.Primary',props:{lanes:repeat({of:bind('entries'),as:'l',key:bind('l.id')},{id:bind('l.id'),items:repeat({of:bind('entries'),as:'e',key:bind('e.id')},nodes(${press("InLane")}))})}},
  {part:'Columns',of:'Columns.Primary',props:{columns:[{id:'a',body:nodes(${press("InFirst")})},{id:'b',body:nodes(${press("InSecond")})},{id:'c',below:400,body:nodes(${press("InThird")})}]}},
  {part:'Looked',of:'Looked.Primary',props:{entries:repeat({of:bind('entries'),as:'e',key:bind('e.id')},{id:bind('e.id'),body:nodes(${press("InLooked")})})}},
  {...${press("Never")},when:all('open',not('open'))}
 ]}
} satisfies ScreenDefinition
`,
});
test("部品がどう見せるかによらず、差し込んだ中身の操作を落とさず、組み立てられないものは未解決に示す", async () => {
  const f = await extract(held());
  assert.deepEqual(
    [...new Set(f.moves.map((m) => placeOf(m.by.at).split("#")[0]))].sort(),
    ["InEmpty", "InFold", "InLane", "InPile", "InSecond", "InThird"],
  );
  const needs = (id: string) =>
    f.moves.find((m) => placeOf(m.by.at).startsWith(id))?.need ?? [];
  // 項目があるときの操作に、項目があるという条件は添えない。
  assert.deepEqual(needs("InPile"), []);
  assert.deepEqual(needs("InEmpty"), ["entries.length が 0"]);
  assert.equal(needs("InThird").length, 1);
  assert.deepEqual(
    f.unresolved.map((x) => x.at).sort(),
    ["InFirst", "InLooked", "Never"].map((x) => `${harbor}/${x}`),
  );
});
