/**
 * @packageDocumentation
 * @responsibility 架空の土台の部品が持つ置き方・変形・重なり順・透明度・動きが、受け継いだ部品の根で効き、解除と退場の後に何も残らないことを、実際のブラウザーで測る。
 * @trace ERB-ST-050
 * @level ST
 * @scope 部品の枠の共通の属性と、状態の間・表示の出入りの動き
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { must } from "../../src/contracts/must.ts";
import { area, builder, clean, run as runNode, walk } from "../support/area.ts";
import {
  browserPath,
  launch,
  type Browser,
  type Tab,
} from "../support/browser.ts";
import {
  minimal,
  names,
  partFiles,
  writeDefinitions,
} from "../support/minimal.ts";
import { placedPage } from "../support/page.ts";
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
const { ui, sizer, core, tile, note, letter } = names;
/** 土台へ足す、枠の共通の属性。 */
const shared = [
  ["Container", "MinWidth", "'Value.None'"],
  ["Container", "MaxWidth", "'Value.None'"],
  ["Container", "Position", "'Value.Auto'"],
  ["Container", "Anchor", "'Value.TopLeft'"],
  ...["X", "Y"].map((k) => ["Container", k, "'Value.0'"]),
  ...["Left", "Right", "Top", "Bottom"].map((k) => [
    "Container",
    k,
    "'Value.None'",
  ]),
  ["Container", "ZIndex", "'Value.Auto'"],
  ["Container", "TranslateX", "'Value.0'"],
  ["Container", "TranslateY", "'Value.0'"],
  ["Container", "Rotate", "'Value.0'"],
  ["Container", "ScaleX", "'Value.1'"],
  ["Container", "ScaleY", "'Value.1'"],
  ["Container", "TransformOrigin", "'Value.Center'"],
  ["Plane", "Opacity", "'Value.1'"],
  ["Motion", "Target", "'Value.None'"],
  ["Motion", "Duration", "'Value.0'"],
  ["Motion", "Delay", "'Value.0'"],
  ["Motion", "Easing", "'Value.Linear'"],
  ["Presence", "Opacity", "{Enter:'Value.1',Exit:'@Enter'}"],
  ["Presence", "TranslateY", "{Enter:'Value.0',Exit:'@Enter'}"],
  ["Presence", "ScaleX", "{Enter:'Value.1',Exit:'@Enter'}"],
]
  .map(([part, name, value]) => `attr('${part}','${name}',${value})`)
  .join(",");
const scenes = `import {useState,type ReactNode} from 'react'
import {DesignRoot,Presence} from '@crdd/design/web'
import {${tile}} from '@ui/${ui}/${tile}'
import {${sizer}} from '@ui/${ui}/${sizer}'
import {Notice} from '@ui/${ui}/Notice'
import {Lit} from '@ui/${ui}/Lit'
import {Wrap} from '@ui/${ui}/Wrap'
import {Meter} from '@ui/${ui}/Meter'
import {Gauge} from '@ui/${ui}/Gauge'
const px=(value:number)=>({value,unit:'px' as const}),ms=(value:number)=>({value,unit:'ms' as const})
const box={WidthMode:'Fixed',Width:px(40),HeightMode:'Fixed',Height:px(40)} as const
const abs=(more:object)=>({Container:{...box,Position:'Absolute' as const,...more}})
const Host=({id,w=320,children}:{id:string;w?:number;children:ReactNode})=><div id={id} style={{inlineSize:w}}><${sizer} appearance={{Container:{WidthMode:'Fixed',Width:px(w),HeightMode:'Fixed',Height:px(200)}}}>{children}</${sizer}></div>
const anchors=['TopLeft','Top','TopRight','Left','Center','Right','BottomLeft','Bottom','BottomRight'] as const
function Wide(){const [w,set]=useState(320);return <><button id="wide" onClick={()=>set(480)}>広げる</button>
 <Host id="right16" w={w}><${tile} appearance={abs({Right:px(16)})}/></Host>
 <Host id="both16" w={w}><${tile} appearance={{Container:{Position:'Absolute',Left:px(16),Right:px(16)}}}/></Host></>}
function Clear(){const [on,set]=useState(false);return <><button id="set" onClick={()=>set(!on)}>指定</button><Host id="clear"><${tile} appearance={on?{...abs({X:px(9),ScaleX:{Default:1.5}}),Plane:{Opacity:{Default:.5}}}:{Container:box}}/><${tile} appearance={{Container:box}}/></Host></>}
const slow={Target:['ScaleX','Opacity'] as const,Duration:ms(200),Easing:'EaseOut' as const}
const come={Motion:{Target:['Opacity','TranslateY'] as const,Duration:ms(200)},Presence:{Opacity:{Enter:0},TranslateY:{Enter:px(16)}}}
let lost=0
/** 配置で決めた値と、置いた部品の初期値の例。渡す外部値を、ボタンで順に替える。 */
const outer=[undefined,{MinWidth:{value:50,unit:'%'}},{MinWidth:0},{MinWidth:undefined},{MinWidth:'broken'}]
function Meters(){const [n,set]=useState(0),side=outer[n] as never;return <><button id="next-outer" onClick={()=>set(n+1)}>次の外部値</button>
 <div id="outer" data-n={n}><Meter appearance={{Side:{Container:side}}}/><Gauge appearance={{Meter:{Side:{Container:side}}}}/></div>
 <div id="meters">{([[.25],[0],[1],[undefined],[.5,true]] as [number|undefined,boolean?][]).map(([v,moved],i)=><Meter key={i} value={v} moved={moved}/>)}</div>
 <div id="closed"><Meter value={.5} appearance={{Bar:{Container:{ScaleX:{Pressed:3}},Plane:{Opacity:{Default:.5}}}}}/><Meter value={.5}/></div></>}
/** 出入りの例。描いた回数・押した回数・外れた回数を数える。 */
function Turn({id,motion={},start=false}:{id:string;motion?:object;start?:boolean}){
 const [open,set]=useState(start),[there,keep]=useState(true),[n,count]=useState(0),[pressed,press]=useState(0)
 const look={...come,Plane:{Opacity:{Default:.5}},Motion:{...come.Motion,...motion}}
 return <div id={id}><button className="turn" onClick={()=>set(!open)}>開閉</button><button className="again" onClick={()=>count(n+1)}>描き直す</button><button className="drop" onClick={()=>keep(false)}>親を外す</button><output>{pressed}</output>
 {there&&<div className="host"><Presence>{open&&<${tile} appearance={look}><button className="inner" onClick={()=>press(pressed+1)}>中 {n}</button></${tile}>}</Presence></div>}</div>}
function Themed(){const [t,set]=useState('dawn');return <><button id="theme" onClick={()=>set(t==='dawn'?'dusk':'dawn')}>テーマ</button><div id="themed"><DesignRoot brand="nova" theme={t}><${tile} appearance={{Motion:{Target:['Opacity'],Duration:ms(200)}}}/></DesignRoot></div></>}
function Made(){const [on,set]=useState(false);return <><button id="make" onClick={()=>set(!on)}>構成</button><div id="made"><Notice label={on?'知らせ':undefined}/></div></>}
function Lights(){const [on,set]=useState(true);return <><button id="lit-turn" onClick={()=>set(!on)}>知らせ</button>{['dawn','dusk'].map(t=><div key={t} id={'lit-'+t}><DesignRoot brand="nova" theme={t}><Lit label={on?'知らせ':undefined}/></DesignRoot></div>)}</>}
function Pair(){const [on,set]=useState(true),[n,count]=useState(0);return <><button id="pair-turn" onClick={()=>set(!on)}>組</button><div id="pair"><output>{n}</output><Presence>{on&&<><${tile} appearance={come}/><button className="still" onClick={()=>count(n+1)}>動かない</button></>}</Presence></div></>}
export const Page=()=><>
<div id="wrap"><Wrap/></div><div id="wrap-set"><Wrap appearance={{Container:{MaxWidth:{value:50,unit:'%'}}}}/></div><div id="wrap-body"><Wrap appearance={{Container:{MaxWidth:{value:50,unit:'%'}},Body:{Container:{MaxWidth:{value:25,unit:'%'}}}}}/></div><Lights/><Pair/><Meters/>
{anchors.map(a=><Host key={a} id={'a-'+a}><${tile} appearance={abs({Anchor:a,X:px(16),Y:px(16)})}/></Host>)}
<Host id="zero"><${tile} appearance={abs({Left:0,Top:0,Anchor:'BottomRight'})}/></Host>
<Host id="min"><${tile} appearance={{Container:{Position:'Absolute',Left:px(16),Right:px(16),MinWidth:{value:97,unit:'%'}}}}/></Host>
<Host id="space"><${tile} appearance={abs({})}/><${tile} appearance={{Container:box}}/></Host>
<Host id="moved"><${tile} appearance={{Container:{...box,TranslateY:px(-30),ScaleX:{Default:1.5},ScaleY:1.5}}}><${tile} appearance={{Container:{...box,ScaleX:{Default:.5}}}}/></${tile}><${tile} appearance={{Container:box}}/></Host>
<Host id="origin"><${tile} appearance={{Container:{...box,ScaleX:{Default:.5}}}}/><${tile} appearance={{Container:{...box,ScaleX:{Default:.5},TransformOrigin:'TopLeft'}}}/></Host>
<div id="bare"><${sizer} variant="Core"><i>一</i><i>二</i></${sizer}></div>
<div id="bare-set"><${sizer} variant="Core" appearance={{Container:{WidthMode:'Fixed',Width:px(80),ScaleX:1.5},Plane:{Opacity:.5}}}><${sizer} variant="Core" appearance={{Container:{ScaleX:.5},Plane:{Opacity:.5}}}><i>内</i></${sizer}></${sizer}></div>
<div id="bare-initial"><${sizer} variant="Core" appearance={{Container:{X:0,ScaleX:1}}}/></div>
<Host id="order"><${tile} appearance={{Container:{...box,ScaleX:{Default:2},Rotate:90,TranslateX:px(30)}}}/></Host>
<Host id="z"><${tile} appearance={abs({ZIndex:2})}/><${tile} appearance={abs({ZIndex:1,X:px(20)})}/></Host>
<div id="state"><${tile} appearance={{Container:{ScaleX:{Hover:1.05,Pressed:.95}},Plane:{Opacity:{Pressed:.8}},Motion:slow}}/><${tile}/></div>
<div id="delayed"><${tile} appearance={{Container:{ScaleX:{Hover:2}},Motion:{...slow,Delay:ms(300)}}}/></div>
<div id="instant"><${tile} appearance={{Container:{ScaleX:{Hover:2}},Motion:{...slow,Duration:0,Delay:ms(300)}}}/></div>
<Wide/><Clear/><Turn id="turn"/><Turn id="first" start/><Turn id="zero-time" motion={{Duration:0,Delay:ms(300)}}/><Turn id="calm"/><Turn id="gone"/><Turn id="late"/><Themed/><Made/></>
`;
const meterHead =
  "import {attr,bind,choose,present,type Definition} from '@crdd/design'\nimport type {MeterScope as Scope} from '@ui/Acme/Meter'\n";
const meter = (
  bar = "{Container:{WidthMode:choose(present('value'),'Fixed','Fill'),Width:bind('share'),TranslateX:choose(bind('moved'),{value:5,unit:'px'},undefined),ScaleX:{Hover:2}}}",
) =>
  `types:{Percent:['%'],Share:{value:'number',unit:'Percent'}},properties:{value:'number?',moved:'boolean?',share:{type:'Share?',get:({value}:Scope)=>value===undefined?undefined:{value:value*100,unit:'%' as const}}},styles:{Primary:{tokens:[attr('Side.Container','MinWidth','Value.82px')]}},composition:{part:'Container',of:'@Region',children:[{part:'Bar',of:'${tile}.Primary',appearance:${bar}},{part:'Side',of:'${tile}.Primary'}]}`;
/** 配置で決める値だけを替えた Meter。 */
const meterWith = (bar: string): Record<string, string> => {
  const path = "CMP-000908/definition.ts",
    old = must(files()[path]);
  return { [path]: old.replace(meter(), () => meter(bar)) };
};
function files(): Record<string, string> {
  const list = minimal(),
    edit = (path: string, from: string, to: string) => {
      const old = must(list[path]);
      assert(old.includes(from), `${path} ${from}`);
      list[path] = old.replace(from, to);
    };
  edit(
    "CMP-000901/definition.ts",
    "attr('Container','Height','Value.100%')",
    `attr('Container','Height','Value.100%'),${shared}`,
  );
  // 状態は、変形を持つ部品が宣言する。
  edit(
    "CMP-000903/definition.ts",
    "tokens:[",
    "tokens:[attr('Container','ScaleX',{Default:'Value.1',Hover:'@Default',Pressed:'@Hover'}),attr('Plane','Opacity',{Default:'Value.1',Pressed:'@Default'}),",
  );
  edit(
    "CMP-000903/definition.ts",
    "part:'Container',of:'@Region',",
    "part:'Container',of:'@Region',props:{role:'Hit',onPress:event('onPress')},appearance:{Overflow:'Clip'},",
  );
  edit(
    "CMP-000903/definition.ts",
    "properties:{children:'slot?'},",
    "properties:{children:'slot?'},events:{onPress:{optional:true}},",
  );
  edit("CMP-000903/definition.ts", "import {attr", "import {event,attr");
  // 動きを、テーマ dusk だけが決める知らせ。
  const dusk = "UI-000901/Brands/nova/Themes/dusk.tokens.json",
    theme = JSON.parse(must(list[dusk])) as {
      Semantic: { Components?: object };
    };
  theme.Semantic.Components = {
    Lit: {
      Primary: {
        Body: {
          Motion: {
            Target: { $type: "movement", $value: ["Opacity"] },
            Duration: { $type: "duration", $value: { value: 200, unit: "ms" } },
          },
          Presence: { Opacity: { Enter: { $type: "number", $value: 0 } } },
        },
      },
    },
  };
  list[dusk] = JSON.stringify(theme);
  const simple = (
    id: string,
    key: string,
    definition: string,
    before?: string,
  ) =>
    partFiles({
      id,
      ui: "UI-000901",
      namespace: ui,
      key,
      before:
        before ??
        "import {attr,bind,present,solid,type Definition} from '@crdd/design'\n",
      definition: `{kind:'Components',owner:'${key}',${definition}}`,
      sample: {},
    });
  return {
    ...list,
    ...simple(
      "CMP-000905",
      "Lit",
      `properties:{label:'text?'},styles:{Primary:{extends:{from:'${sizer}.${core}',reason:'共通の属性'},tokens:[attr('Container','MaxWidth','Value.None')]}},composition:{part:'Container',of:'@Region',children:[{part:'Body',of:'${letter}.${note}',when:present('label'),children:[{value:bind('label')}]}]}`,
    ),
    // 根に置く部品とは別の部品から、共通の属性を受け継ぐ。
    ...simple(
      "CMP-000906",
      "Other",
      "styles:{Primary:{tokens:[attr('Container','ZIndex','Value.2'),attr('Container','MaxWidth','Value.200px')]}},composition:{part:'Container',of:'@Region',children:[{value:'x'}]}",
    ),
    ...simple(
      "CMP-000907",
      "Wrap",
      `styles:{Primary:{extends:{from:'Other.Primary',reason:'別の基底'},tokens:[attr('Inner','Fill',solid('Base.Ground.Ink.Color'))]}},composition:{part:'Body',of:'${tile}.Primary',root:true,children:[{part:'Inner',of:'@Text',children:[{value:'x'}]}]}`,
    ),
    // 配置の appearance で値を決めるもの（Bar）と、styles で初期値だけを変えるもの（Side）を、同じ部品で並べる。
    ...simple("CMP-000908", "Meter", meter(), meterHead),
    ...simple(
      "CMP-000909",
      "Gauge",
      "styles:{Primary:{tokens:[attr('Meter.Side.Container','MinWidth','Value.84px')]}},composition:{part:'Container',of:'@Region',children:[{part:'Meter',of:'Meter.Primary',props:{value:0.5}}]}",
    ),
    ...partFiles({
      id: "CMP-000904",
      ui: "UI-000901",
      namespace: ui,
      key: "Notice",
      before:
        "import {attr,bind,present,type Definition} from '@crdd/design'\n",
      definition: `{kind:'Components',owner:'Notice',properties:{label:'text?'},styles:{Primary:{extends:{from:'${sizer}.${core}',reason:'共通の属性'},tokens:[attr('Container','MaxWidth','Value.None'),attr('Body.Motion','Target','Value.Opacity'),attr('Body.Motion','Duration','Value.200ms'),attr('Body.Presence','Opacity',{Enter:'Value.0',Exit:'@Enter'})]}},composition:{part:'Container',of:'@Region',children:[{part:'Body',of:'${letter}.${note}',when:present('label'),children:[{value:bind('label')}]}]}}`,
      sample: { properties: { label: "知らせ" } },
    }),
  };
}
type Box = [x: number, y: number, w: number, h: number];
describe("架空の部品の枠", { skip }, () => {
  let browser: Browser, root: string, t: Tab, placed: string;
  before(async () => {
    root = area("frame-view");
    writeDefinitions(root, files());
    const done = await Promise.allSettled([
      launch(join(area("frame-profile"), "p")).then((b) => {
        browser = b;
      }),
      placedPage(root, "UI-000901", scenes, "frame-page").then((x) => {
        placed = x;
      }),
    ]);
    for (const d of done) if (d.status === "rejected") throw d.reason;
    t = await browser.tab();
    await t.open(placed);
    await t.until("document.querySelector('#gallery #made')");
  });
  after(async () => {
    await browser?.close();
    clean();
  });
  const run = <T>(code: string) =>
      t.run<T>(
        `(async()=>{const q=(s)=>{const [at,...more]=s.split(' '),one=document.querySelector('#gallery '+at);return more.length?one.querySelector(more.join(' ')):one},all=(s,of='.tile')=>[...q(s).children].filter(x=>x.matches(of));${code}})()`,
      ),
    until = (code: string) =>
      t.until(
        `(()=>{const q=(s)=>{const [at,...more]=s.split(' '),one=document.querySelector('#gallery '+at);return more.length?one.querySelector(more.join(' ')):one};return ${code}})()`,
      ),
    click = (at: string) => run(`q('${at}').click()`),
    /** 置き場所の左上から測った、部品の根の位置と大きさ。 */
    boxes = (id: string) =>
      run<Box[]>(
        `const o=q('#${id}>.slab').getBoundingClientRect();return all('#${id}>.slab').map(x=>{const r=x.getBoundingClientRect();return [r.x-o.x,r.y-o.y,r.width,r.height].map(n=>Math.round(n*100)/100)})`,
      );
  test("9つの基準点は、ずれを内側へ数えて置く", async () => {
    const at = { Left: 16, Center: 156, Right: 264 },
      down = { Top: 16, Center: 96, Bottom: 144 };
    for (const [name, x, y] of [
      ["TopLeft", at.Left, down.Top],
      ["Top", at.Center, down.Top],
      ["TopRight", at.Right, down.Top],
      ["Left", at.Left, down.Center],
      ["Center", at.Center, down.Center],
      ["Right", at.Right, down.Center],
      ["BottomLeft", at.Left, down.Bottom],
      ["Bottom", at.Center, down.Bottom],
      ["BottomRight", at.Right, down.Bottom],
    ] as const)
      assert.deepEqual(await boxes(`a-${name}`), [[x, y, 40, 40]], name);
  });
  test("辺の指定は基準点に優先し、両端では伸縮して、下限と両立しないときは始点を守る", async () => {
    assert.deepEqual(await boxes("zero"), [[0, 0, 40, 40]]);
    const [min] = await boxes("min");
    assert.deepEqual(min?.slice(0, 1), [16]);
    assert.equal(min?.[2], 310.39);
    assert.equal((await boxes("right16"))[0]?.[0], 264);
    assert.equal((await boxes("both16"))[0]?.[2], 288);
    await click("#wide");
    await until("q('#both16').offsetWidth===480");
    assert.equal((await boxes("right16"))[0]?.[0], 424);
    assert.equal((await boxes("both16"))[0]?.[2], 448);
  });
  test("並びから外すと隣が空いた場所を使い、変形では隣が動かない", async () => {
    assert.deepEqual(await boxes("space"), [
      [0, 0, 40, 40],
      [0, 0, 40, 40],
    ]);
    assert.deepEqual(await boxes("moved"), [
      [-10, -40, 60, 60],
      [0, 40, 40, 40],
    ]);
    // 入れ子は、親と自身の倍率をそれぞれ一度だけ掛ける。
    assert.equal(
      await run(
        "return Math.round(q('#moved .tile .tile').getBoundingClientRect().width)",
      ),
      30,
    );
  });
  test("継承元の軽い枠を単独で置くと、指定した属性だけを出し、一度だけ描く", async () => {
    // 何も指定しなければ、要素と子だけになる。
    assert.equal(
      await run("return q('#bare').innerHTML"),
      '<div class="ui-region slab" data-variant="Core"><i>一</i><i>二</i></div>',
    );
    assert.deepEqual(
      await run(
        "const a=q('#bare-set>.slab'),b=q('#bare-set .slab .slab');return [a,b].map(x=>[getComputedStyle(x).scale.split(' ')[0],getComputedStyle(x).opacity]).concat([[a.offsetWidth,Math.round(a.getBoundingClientRect().width),Math.round(b.getBoundingClientRect().width)]])",
      ),
      [
        ["1.5", "0.5"],
        ["0.5", "0.5"],
        [80, 120, 60],
      ],
    );
    // 書いた 0・1 は、省略と区別して渡す。
    assert.match(await run("return q('#bare-initial').innerHTML"), /--/);
    assert.equal(
      await run(
        "return q('#bare-initial>.slab').getBoundingClientRect().x-q('#bare-initial').getBoundingClientRect().x",
      ),
      0,
    );
  });
  test("原点・合成の順・重なり順が効く", async () => {
    assert.deepEqual(await boxes("origin"), [
      [10, 0, 20, 40],
      [0, 40, 20, 40],
    ]);
    // 拡縮、回転、親の軸の移動の順。
    assert.deepEqual(await boxes("order"), [[30, -20, 40, 80]]);
    assert.deepEqual(
      await run(
        "q('#z').scrollIntoView({block:'center'});const [a,b]=all('#z>.slab'),r=a.getBoundingClientRect();const top=()=>a.contains(document.elementFromPoint(r.x+30,r.y+20));const one=top();a.style.zIndex=0;const two=top();a.style.zIndex=2;return [one,two]",
      ),
      [true, false],
    );
  });
  test("指定をやめると、指定する前の HTML に戻る", async () => {
    const html = () => run<string>("return q('#clear').innerHTML"),
      old = await html();
    await click("#set");
    await until("getComputedStyle(q('#clear .tile')).opacity==='0.5'");
    assert.deepEqual((await boxes("clear"))[1], [0, 0, 40, 40]);
    await click("#set");
    await until("getComputedStyle(q('#clear .tile')).opacity==='1'");
    assert.equal(await html(), old);
    assert(!/data-(transform|motion)/.test(old));
  });
  /** 動きを止めて時刻を決め、途中の見た目を読む。固定の時間を待たない。 */
  const sampled = `const at=(el,ms)=>{for(const a of el.getAnimations()){a.pause();a.currentTime=ms}const s=getComputedStyle(el);const [x,y='0px']=s.translate==='none'?['0px']:s.translate.split(/ (?=calc|0%)/);return [s.scale,s.opacity,y==='0%'?'0px':(y.match(/[\\d.]+px/)||[y])[0]].join('|')},names=(el)=>el.getAnimations().map(a=>a.transitionProperty).sort().join();`;
  test("状態の間は、挙げた属性だけが、時間と進み方のとおりに補われる", async () => {
    const [start, middle, end, used, other] = await run<string[]>(
      `${sampled}const [el,near]=all('#state');getComputedStyle(el).scale;el.dataset.state='press';const n=names(el);const r=[at(el,0),at(el,100),at(el,200),n,names(near)+getComputedStyle(near).scale+near.outerHTML.includes('data-motion')];el.getAnimations().forEach(a=>a.finish());return r`,
    );
    assert.equal(used, "--scale-x,opacity");
    assert.equal(other, "nonefalse");
    assert.match(must(start), /^1( 1)?\|1\|/);
    assert.match(must(end), /^0\.95 1\|0\.8\|/);
    const [scale] = must(middle).split(" ").map(Number);
    // EaseOut は、半分の時間で半分より先へ進む。
    assert(must(scale) < 0.975 && must(scale) > 0.95, middle);
  });
  test("連続した状態の変化は、見えている途中の姿から最後の指定へ向かう", async () => {
    const [middle, turned, last] = await run<number[]>(
      `const el=q('#state .tile'),s=()=>parseFloat(getComputedStyle(el).scale),stop=(ms)=>el.getAnimations().forEach(a=>{a.pause();a.currentTime=ms});delete el.dataset.state;s();el.getAnimations().forEach(a=>a.finish());el.dataset.state='hover';s();stop(100);const m=s();delete el.dataset.state;const t=s();el.dataset.state='press';s();el.getAnimations().forEach(a=>a.finish());return [m,t,s()]`,
    );
    assert(must(middle) > 1 && must(middle) < 1.05);
    assert(Math.abs(must(turned) - must(middle)) < 0.01);
    assert.equal(last, 0.95);
  });
  test("Delay の間は動かず、Duration が 0 なら Delay も待たない", async () => {
    const [held, later, instant, count] = await run<string[]>(
      `${sampled}const el=q('#delayed .tile'),now=q('#instant .tile');getComputedStyle(el).scale;getComputedStyle(now).scale;el.dataset.state=now.dataset.state='hover';return [at(el,299),at(el,500),getComputedStyle(now).scale,String(now.getAnimations().length)]`,
    );
    assert.match(must(held), /^1( 1)?\|/);
    assert.match(must(later), /^2 1\|/);
    assert.deepEqual([instant, count], ["2 1", "0"]);
  });
  test("現れる・消えるは、表示中の姿との差から動き、消え終わると要素が残らない", async () => {
    const [start, middle, end] = await run<string[]>(
      `${sampled}q('#turn .turn').click();await 0;const el=q('#turn .tile');const r=[at(el,0),at(el,100),at(el,200)];el.getAnimations().forEach(a=>a.finish());return r`,
    );
    // 表示中の透明度 0.5 に、差の 0 から 1 を掛ける。
    assert.deepEqual(
      [start, middle, end],
      ["1|0|16px", "1|0.25|8px", "1|0.5|0px"],
    );
    const leaving = await run<unknown[]>(
      `${sampled}q('#turn .inner').focus();const had=document.activeElement.className;q('#turn .turn').click();await 0;const el=q('#turn .tile');const r=[had,el.inert,at(el,100)];for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);r.push(el.contains(document.activeElement));el.getAnimations().forEach(a=>a.finish());return r`,
    );
    assert.deepEqual(leaving, ["inner", true, "1|0.25|8px", false]);
    await until("!q('#turn .tile')");
  });
  test("最初の表示・描き直し・テーマの切替では動かない", async () => {
    assert.equal(
      await run(
        "const el=q('#first .tile');q('#first .again').click();await 0;return el===q('#first .tile')&&q('#first .inner').textContent==='中 1'&&!el.getAnimations().length&&!el.dataset.presence",
      ),
      true,
    );
    assert.deepEqual(
      await run(
        "const el=q('#themed .tile'),c=()=>getComputedStyle(el).backgroundColor,a=c();el.style.setProperty('opacity','.4');const moving=el.getAnimations().length;q('#theme').click();await new Promise(r=>setTimeout(r));const r=[moving,el.getAnimations().length,getComputedStyle(el).opacity,a!==c()];el.style.removeProperty('opacity');return r",
      ),
      [1, 0, "0.4", true],
    );
  });
  test("退場の途中で再表示すると、同じ要素が今の姿から戻り、古い完了で消えない", async () => {
    const r = await run<unknown[]>(
      `const b=q('#late .turn'),done=()=>q('#late .tile').getAnimations().forEach(a=>a.finish()),o=()=>Number(getComputedStyle(q('#late .tile')).opacity);
b.click();await 0;const el=q('#late .tile');done();
b.click();await 0;const old=el.getAnimations();old.forEach(a=>{a.pause();a.currentTime=100});const m=o();
b.click();await 0;const back=o();const same=q('#late .tile')===el;done();await Promise.allSettled(old.map(a=>a.finished));await new Promise(r=>setTimeout(r,450));
q('#late .inner').click();await 0;
return [m,Math.abs(back-m)<.02,same,q('#late .tile')===el,el.inert,el.dataset.presence??null,o(),q('#late output').textContent]`,
    );
    assert.deepEqual(r, [0.25, true, true, true, false, null, 0.5, "1"]);
    // 連打しても、最後の指定（閉じる）で終わる。
    await run(
      "for(let i=0;i<5;i++){q('#late .turn').click();await new Promise(r=>setTimeout(r,20))}",
    );
    await until("!q('#late .tile')");
  });
  test("時間が 0 と、動きを減らす設定では、その場で消える", async () => {
    const toggle = (id: string) =>
      run<unknown[]>(
        `const b=q('#${id} .turn');b.click();await 0;const el=q('#${id} .tile'),r=[getComputedStyle(el).opacity,el.getAnimations().length];b.click();await 0;return [...r,!!q('#${id} .tile')]`,
      );
    assert.deepEqual(await toggle("zero-time"), ["0.5", 0, false]);
    await t.calm(true);
    assert.deepEqual(await toggle("calm"), ["0.5", 0, false]);
    await t.calm(false);
    assert.deepEqual((await toggle("calm")).slice(0, 2), ["0", 2]);
  });
  test("退場の途中で親が外れても、完了の知らせが届かなくても、要素が残らない", async () => {
    await run(
      "q('#gone .turn').click();await 0;q('#gone .tile').getAnimations().forEach(a=>a.finish());q('#gone .turn').click();await 0;q('#gone .drop').click();await 0",
    );
    await until("!q('#gone .host')");
    assert.equal(await run("return !!q('#gone .tile')"), false);
    // 完了を知らせない動き（止めたまま）でも、予定の時刻を過ぎれば外す。
    await run(
      "q('#first .turn').click();await 0;q('#first .tile').getAnimations().forEach(a=>a.pause())",
    );
    await until("!q('#first .tile')");
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
  test("構成の定義が動きを持つ条件付きの配置は、生成した描画で出入りする", async () => {
    assert.deepEqual(
      await run(
        `${sampled}q('#make').click();await 0;const el=q('#made .script'),r=[at(el,0),at(el,100)];el.getAnimations().forEach(a=>a.finish());q('#make').click();await 0;r.push(at(el,100),el.textContent);el.getAnimations().forEach(a=>a.finish());return r`,
      ),
      ["1|0|0px", "1|0.5|0px", "1|0.5|0px", "知らせ"],
    );
    await until("!q('#made .script')");
  });
  test("テーマだけが決めた動きも、そのテーマで出入りする", async () => {
    assert.deepEqual(
      await run(
        "q('#lit-turn').click();await 0;return ['dawn','dusk'].map(t=>{const el=q('#lit-'+t+' .script');return el&&el.getAnimations().length})",
      ),
      [null, 1],
    );
    await until("!q('#lit-dusk .script')");
  });
  test("根に置いた部品と別の部品から受け継いだ共通の属性も、根へ届く", async () => {
    assert.deepEqual(
      await run(
        "return ['wrap','wrap-set','wrap-body'].map(id=>{const c=getComputedStyle(q('#'+id+' .tile'));return [c.maxWidth,c.zIndex]})",
      ),
      [
        ["200px", "2"],
        ["50%", "2"],
        ["25%", "2"],
      ],
    );
  });
  test("退場の間は、動かない兄弟も操作を受けず、一緒に消える", async () => {
    assert.deepEqual(
      await run(
        "q('#pair-turn').click();await 0;const el=q('#pair .still');return [el.inert,q('#pair .tile').inert]",
      ),
      [true, true],
    );
    // 途中で再表示すると、操作を受ける状態へ戻る。
    assert.deepEqual(
      await run(
        "q('#pair-turn').click();await 0;return [q('#pair .still').inert,q('#pair .tile').inert]",
      ),
      [false, false],
    );
    await click("#pair-turn");
    await until("!q('#pair .still')");
  });
  /** 指定した幅・横にずれたか・標準とホバーと押したときの倍率。 */
  const bars = (id: string) =>
    run<unknown[]>(
      `return [...q('#${id}').querySelectorAll('.meter')].map(m=>{const el=m.querySelector('.tile'),s=()=>getComputedStyle(el),r=[el.style.inlineSize,s().translate.includes('5px'),s().scale.split(' ')[0]];el.dataset.state='hover';r.push(s().scale.split(' ')[0]);el.dataset.state='press';r.push(s().scale.split(' ')[0]);delete el.dataset.state;return r})`,
    );
  test("配置で決めた値は、定数・計算・条件・0 とも子へ届き、値がなければ子の標準へ戻る", async () => {
    assert.deepEqual(await bars("meters"), [
      ["25%", false, "1", "2", "2"],
      ["0%", false, "1", "2", "2"],
      ["100%", false, "1", "2", "2"],
      // 値がなければ、方式も子の標準（置き場所いっぱい）へ戻る。
      ["", false, "1", "2", "2"],
      ["50%", true, "1", "2", "2"],
    ]);
  });
  test("配置で決めた状態だけを閉じ、同じ配置の別の状態・別の属性は外から変えられる", async () => {
    assert.deepEqual(await bars("closed"), [
      ["50%", false, "1", "2", "3"],
      ["50%", false, "1", "2", "2"],
    ]);
    assert.deepEqual(
      await run(
        "return [...q('#closed').querySelectorAll('.meter')].map(m=>[...m.querySelectorAll('.tile')].map(x=>getComputedStyle(x).opacity))",
      ),
      [
        ["0.5", "1"],
        ["1", "1"],
      ],
    );
  });
  test("置いた部品の初期値は、外部値・0・解除・不正な値のどれでも、親が決めた値を保つ", async () => {
    const read = () =>
      run<string[]>(
        "return [...q('#outer').querySelectorAll('.meter')].map(m=>getComputedStyle(m.querySelectorAll('.tile')[1]).minWidth)",
      );
    const got = [await read()];
    for (const n of [1, 2, 3, 4]) {
      await click("#next-outer");
      await until(`q('#outer').dataset.n==='${n}'`);
      got.push(await read());
    }
    assert.deepEqual(got, [
      ["82px", "84px"],
      ["50%", "50%"],
      ["0px", "0px"],
      ["82px", "84px"],
      // 不正な値は使わず、子の標準（0）へは戻さない。
      ["82px", "84px"],
    ]);
    assert(t.errors.length > 0);
    for (const e of t.errors)
      assert.match(e, /Side\.Container\.MinWidth：対応しない値 "broken"/);
  });
  test("配置で決めた経路だけが、親と祖先の公開契約・型・Token から外れる", async () => {
    const at = join(root, "typed");
    const compose = async (
      name: string,
      edits: Record<string, string>,
      probes = "",
    ) => {
      const dir = join(at, name),
        work = join(dir, "work");
      writeDefinitions(dir, { ...files(), ...edits });
      mkdirSync(work, { recursive: true });
      const made = await runNode([
        join(builder, "src/build/child.ts"),
        "compose",
        join(dir, "04_UI/Definitions"),
        "UI-000901",
        work,
      ]);
      if (made.code) return { error: made.error, out: "", work };
      // 利用者の側の型の候補。生成した描画と同じ設定で検査する。
      if (probes)
        writeFileSync(
          join(
            dirname(must(walk(work).find((f) => f.endsWith("tsconfig.json")))),
            "generated/probe.tsx",
          ),
          probes,
        );
      const r = await runNode([
        join(builder, "node_modules/typescript/bin/tsc"),
        "-p",
        must(walk(work).find((f) => f.endsWith("tsconfig.json"))),
      ]);
      return { error: "", out: r.out, work };
    };
    const probe = (type: string, value: string) =>
        `// @ts-expect-error 配置が決めた経路は公開しない\nexport const n${probed++}:Appearance<'${type}'>=${value}\n`,
      open = (type: string, value: string) =>
        `export const n${probed++}:Appearance<'${type}'>=${value}\n`;
    let probed = 0;
    const list: readonly [
      string,
      Record<string, string>,
      RegExp | "",
      string?,
    ][] = [
      [
        "types",
        {},
        "",
        "import type {Appearance} from '@crdd/design/web'\n" +
          probe("Meter", "{Bar:{Container:{Width:0}}}") +
          probe("Meter", "{Bar:{Container:{ScaleX:{Hover:1}}}}") +
          probe("Gauge", "{Meter:{Bar:{Container:{TranslateX:0}}}}") +
          open("Meter", "{Bar:{Container:{ScaleX:{Pressed:1}}}}") +
          open("Gauge", "{Meter:{Bar:{Container:{MinWidth:0}}}}") +
          open("Gauge", "{Meter:{Side:{Container:{Width:0}}}}") +
          open(tile, "{Container:{Width:0,ScaleX:{Hover:1}}}"),
      ],
      // 渡す値の型は、置いた部品の公開入力で確かめる。
      [
        "value",
        meterWith(
          "{Container:{Width:'wide',WidthMode:choose(present('value'),'Fixed','Fill'),TranslateX:choose(bind('moved'),0,undefined)},Plane:{Opacity:{Pressed:choose(present('share'),1,0)}}}",
        ),
        /'wide'|"wide"/,
      ],
      [
        "unknown",
        meterWith("{Container:{Widht:0}}"),
        /公開属性がない[\s\S]*Container\.Widht/,
      ],
      ["loose", meterWith("bind('share')"), /代入する属性まで書く/],
      ["group", meterWith("{Container:bind('share')}"), /代入する属性まで書く/],
    ];
    const results = await Promise.all(
      list.map(([name, edits, , probes]) => compose(name, edits, probes)),
    );
    list.forEach(([name, , expected], i) => {
      const { error, out } = must(results[i]);
      if (expected) assert.match(error + out, expected, name);
      else assert.equal(error + out, "", name);
    });
    const published = readFileSync(
        must(
          walk(must(results[0]).work).find((f) =>
            /[\\/]appearance\.ts$/.test(f),
          ),
        ),
        "utf8",
      ),
      ids = [
        "Meter.Primary.Bar.Container.Width'",
        "Meter.Primary.Bar.Container.ScaleX.Hover'",
        "Gauge.Primary.Meter.Bar.Container.Width'",
        "Meter.Primary.Bar.Container.ScaleX.Pressed'",
        "Meter.Primary.Side.Container.Width'",
        "Gauge.Primary.Meter.Side.Container.Width'",
        `${tile}.Primary.Container.Width'`,
      ].map((x) => published.includes(`'Semantic.Components.${x}`));
    assert.deepEqual(ids, [false, false, false, true, true, true, true]);
  });
});
