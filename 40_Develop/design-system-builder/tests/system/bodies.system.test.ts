/**
 * @packageDocumentation
 * @responsibility 処理の本文を実際に動かしたときの切替と、画面遷移の抽出が示す切替を突き合わせ、起きる切替の欠落・起きない切替の確定を見つける。
 * @trace ERB-ST-049
 * @level ST
 * @scope 画面遷移の抽出の、処理の読み方
 * @boundary 子プロセスとリポジトリ内の一時領域。ブラウザー・通信は使わない
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import type { FlowBook } from "../../src/build/flow.ts";
import type { Flow } from "../../src/flow/model.ts";
import { area, clean, run } from "../support/area.ts";
import { harbor, quay, withFlow } from "../support/flow.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { scaled, withScreens } from "../support/scale.ts";
import { change } from "../support/strings.ts";

after(clean);
/** 本文が使える名前。 */
const given = "setPage,ask,names,note,ready,afterUpdate";
/** 本文と、実際に動かしても読み切れないと認める理由。"certain" は、候補にも落とさず、確定と示すべき例。 */
type Body = readonly [
  name: string,
  body: string,
  expected?: RegExp | "certain",
];
const bodies: readonly Body[] = [
  // 変数と代入
  ["後から代入する変数", "let x;if(ready)x='log';if(x)setPage(x)"],
  ["初期値のある再代入", "let x='log';if(ready)x='sea';setPage(x)"],
  ["文字の追加", "let x='l';x+='og';setPage(x)"],
  ["名前を替えて受ける値", "const {a:b='sea'}={a:ask('x')};if(b)setPage(b)"],
  ["並びの分解", "const [x]=['log'];setPage(x)"],
  ["残りの項目", "const [,...rest]=['sea','log'];setPage(rest[0])"],
  [
    "組の残り",
    "const {a,...rest}={a:'sea',b:'log'};setPage(rest.a?'sea':rest.b)",
  ],
  [
    "残りを加えた組",
    "const {a,...rest}={a:ask('x'),to:'log'};const b={to:'sea',...rest};setPage(b.to)",
  ],
  ["展開した組", "const a={to:'sea'};const b={...a,to:'log'};setPage(b.to)"],
  [
    "あるときだけ読む項目",
    "const a={x:ask('x')};if(a?.x===a.x)setPage('log');else setPage('sea')",
  ],
  // 中を書き換える並びと組
  [
    "並びへ足す",
    "const l=[];l.push('log');if(l.includes('log'))setPage('log')",
  ],
  ["足した一件", "const l=[];l.push('log');if(l[0])setPage(l[0])"],
  ["組へ足す", "const o={x:''};Object.assign(o,{x:'log'});if(o.x)setPage(o.x)"],
  ["別名で書き換える", "const o={x:''},p=o;p.x='log';if(o.x)setPage(o.x)"],
  ["項目を消す", "const o={x:'P'};delete o.x;if(!o.x)setPage('log')"],
  ["並べ替える", "const l=['sea','log'];l.sort();setPage(l[0])"],
  [
    "中の処理が書き換える組",
    "const o={x:''};const f=()=>{o.x='log'};f();if(o.x)setPage(o.x)",
  ],
  [
    "中の処理が書き換える変数",
    "let x='';const f=()=>{x='log'};f();if(x)setPage(x)",
  ],
  ["補助の処理が書き換える引数", "const o={x:''};fill(o);if(o.x)setPage(o.x)"],
  [
    "並びの処理が書き換える変数",
    "let x;names.forEach(y=>{x=y});if(x)setPage('log')",
  ],
  [
    "並びの処理が数える組",
    "const o={n:0};names.forEach(()=>{o.n++});if(o.n)setPage('log')",
  ],
  // 分かれ道
  ["早く終える条件の組", "if(ready){if(note==='slow')return}setPage('log')"],
  [
    "否定した組",
    "if(!(ready&&note==='slow'))setPage('log');else setPage('sea')",
  ],
  ["空を補う比較", "if((ask('x')||'none')==='none')setPage('log')"],
  [
    "決まらない側の比較",
    "const a=ask('x');if((a&&a.length)===1)setPage('log')",
  ],
  ["三項の途中", "setPage(ready?'log':note==='slow'?'sea':'map')"],
  [
    "次へ続く選び分け",
    "switch(ask('x')){case 'a':setPage('log');case 'b':setPage('sea')}",
  ],
  [
    "既定を先に書く選び分け",
    "switch(ask('x')){default:setPage('log');break;case 'a':setPage('sea')}",
  ],
  ["ないことの比較", "const n=Number('x');if(n!==n)setPage('log')"],
  // 繰り返し
  ["一度目の後判定", "do{setPage('log')}while(false)"],
  ["数えた後の値", "let i=0;while(i<names.length)i++;if(i>0)setPage('log')"],
  [
    "選び分けの中の続き",
    "for(const x of names){switch(x){case 'a':continue}setPage('log')}",
  ],
  ["途中で抜ける", "for(const x of names){if(x==='a')break;setPage('log')}"],
  [
    "外側へ抜ける",
    "out:for(const x of names){for(const y of ['1']){if(x==='a')break out;setPage(y?'log':'sea')}}",
    /ラベル|out/,
  ],
  // 誤りと後始末
  [
    "誤りの後の続き",
    "try{if(ready)throw 1;setPage('log')}catch{}setPage('sea')",
  ],
  ["誤りの枝", "try{if(ready)throw 1}catch{setPage('log')}"],
  ["途中までの代入", "let x='log';try{ask('throw');x='sea'}catch{}setPage(x)"],
  ["後始末", "try{ask('throw')}catch{}finally{setPage('log')}"],
  ["後始末で終える", "try{}finally{return}setPage('log')", /読めない setPage/],
  ["後始末の代入", "let x='sea';try{}finally{x='log'}setPage(x)"],
  ["終えた後の後始末", "try{return}finally{setPage('log')}"],
  // 処理の値
  ["中の処理の宣言", "f();function f(){setPage('log')}"],
  ["後で読む変数", "let x='sea';afterUpdate(()=>setPage(x));x='log'"],
  ["表示が替わる前の書込み", "afterUpdate(()=>setPage('log'));setPage('sea')"],
  ["処理の並び", "[()=>setPage('sea'),()=>setPage('log')][1]()"],
  ["処理を返す処理", "const f=x=>()=>setPage(x);f('log')()"],
  ["既定の引数", "const f=(x='log')=>setPage(x);f()"],
  ["残りの引数", "const f=(...r)=>setPage(r[1]);f('sea','log')"],
  ["待った後", "(async()=>{const a=await ask('x');if(a)setPage('log')})()"],
  ["替えた値での入替え", "setPage(old=>old==='map'?'log':'sea')"],
  ["二度の書込み", "setPage('log');setPage('sea')"],
  ["元へ戻す書込み", "setPage('log');setPage('map')"],
  // 同じ名前の、別の変数
  ["内側の節の同じ名前", "const x='log';{const x='sea'}setPage(x)"],
  ["内側の節から書く外の名前", "let x='sea';{x='log'}setPage(x)"],
  [
    "分かれ道の中の同じ名前",
    "const x='log';if(ready){const x='sea';setPage(x)}else setPage(x)",
  ],
  [
    "繰り返しの中の同じ名前",
    "const x='log';for(const x of names){ask(x)}setPage(x)",
  ],
  [
    "誤りを受ける同じ名前",
    "const x='log';try{ask('throw')}catch(x){ask('x')}setPage(x)",
  ],
  [
    "選び分けの中の同じ名前",
    "const x='log';switch(note){case 'slow':{const x='sea';ask(x)}}setPage(x)",
  ],
  [
    "中の処理が受ける同じ名前",
    "const x='log';const f=x=>{x='sea';return x};f('map');setPage(x)",
  ],
  [
    "後で動く処理が読む外の名前",
    "const x='log';afterUpdate(()=>setPage(x));{const x='sea';ask(x)}",
  ],
  [
    "節の中の処理の宣言",
    "const f=()=>'log';{function f(){return 'sea'}}setPage(f())",
  ],
  // 受ける形への代入
  ["並びで受ける代入", "let x='sea';[x]=['log'];setPage(x)"],
  ["組で受ける代入", "let x='sea';({x}={x:'log'});setPage(x)"],
  ["名前を替えて受ける代入", "let x='sea';({a:x}={a:'log'});setPage(x)"],
  ["入れ替える代入", "let x='sea',y='log';[x,y]=[y,x];setPage(x)"],
  ["分かれ道の中の受ける代入", "let x='sea';if(ready)[x]=['log'];setPage(x)"],
  [
    "答えで決まる受ける代入",
    "let x='sea';[x]=[ask('x')];if(x==='log')setPage(x)",
  ],
  [
    "宣言しない繰り返しの名前",
    "let x='sea';for(x of ['map','log']){}setPage(x)",
  ],
  [
    "数の決まらない、宣言しない繰り返し",
    "let x='sea';for(x of names){}if(x==='a')setPage('log')",
  ],
  // 同じ値を指す別の名前
  ["並びに入れた組", "const o={x:'sea'};const q=[o];q[0].x='log';setPage(o.x)"],
  ["別の名前の組", "const o={x:'sea'};const q=o;q.x='log';setPage(o.x)"],
  [
    "後から入れた組",
    "const o={x:'sea'};const q=[];q.push(o);q[0].x='log';setPage(o.x)",
  ],
  [
    "繰り返しで受けた組",
    "const o={x:'sea'};for(const q of [o])q.x='log';setPage(o.x)",
  ],
  [
    "並びの処理で受けた組",
    "const o={x:'sea'};[o].forEach(q=>{q.x='log'});setPage(o.x)",
  ],
  [
    "名前のある並びの一件",
    "const o={x:'sea'},l=[o];for(const q of l)q.x='log';setPage(o.x)",
  ],
  // 条件で消える項目の後の番号
  [
    "条件で消える項目の後の番号",
    "const l=[...(ready?['a']:[]),'b'];l.forEach((x,i)=>{if(x==='b'&&i===1)setPage('log')})",
  ],
  [
    "条件で消える項目を除いた後の番号",
    "const l=['a','b'].filter(x=>x!=='a'||ready).map((x,i)=>x+i);setPage(l.includes('b0')?'log':'sea')",
  ],
  [
    "分かれる項目が多いときの番号",
    "const l=[...(ready?['1']:[]),...(note==='slow'?['2']:[]),...(names.includes('a')?['3']:[]),...(names.includes('b')?['4']:[]),...(names.length>1?['5']:[]),'z'].map((x,i)=>x+i);if(l.includes('z5'))setPage('log')",
  ],
  // 条件と値を兼ねる論理
  ["条件の付いた値", "const to=note==='slow'&&'log';if(to)setPage(to)"],
  ["条件の付いた組", "const o=note==='slow'&&{to:'log'};if(o)setPage(o.to)"],
  ["否定の付いた値", "const to=!ready&&'log';if(to)setPage(to)"],
  [
    "条件の付いた値を除いた並び",
    "setPage([note==='slow'&&'log','sea'].filter(x=>x)[0])",
  ],
  ["真偽か値", "const x=note==='slow'||'log';if(x!==true)setPage(x)"],
  ["条件の付いた値の補い", "setPage((ready&&note==='slow'&&'log')||'sea')"],
  ["値を返す補助の条件", "const f=()=>ready&&'log';if(f())setPage(f())"],
  // 組・並びに入れた処理
  [
    "名前で選ぶ処理",
    "const h={a:()=>setPage('log'),b:()=>setPage('sea')};h.a()",
  ],
  [
    "答えで選ぶ処理",
    "const h={a:()=>setPage('log'),b(){setPage('sea')}};h[ask('x')]?.()",
  ],
  ["取り出した処理", "[()=>setPage('log'),()=>setPage('sea')].at(0)()"],
  // 呼出しを通した、同じ値の別の名前
  ...[
    "const q=l.find(y=>y.x==='sea');q.x='log'",
    "const q=l.at(0);q.x='log'",
    "l.at(0).x='log'",
    "l.filter(y=>y.x).forEach(y=>{y.x='log'})",
    "const m=[o].map(y=>y);m[0].x='log'",
    "Object.values({o}).forEach(y=>{y.x='log'})",
    "for(const [,y] of Object.entries({o}))y.x='log'",
    "const id=y=>y;const q=id(o);q.x='log'",
    "const m=new Map([['a',o]]);m.get('a').x='log'",
    "[o.x]=['log']",
    "({a:o.x}={a:'log'})",
    "const m=l.filter(y=>y.x);m[0].x='log'",
    "const m=l.slice();m[0].x='log'",
    "const m=[...l];m[0].x='log'",
    "const m=l.filter(y=>y.x),q=m.find(y=>y.x);q.x='log'",
    "const [q]=l.toSorted();q.x='log'",
    "const w=[l];w[0][0].x='log'",
    "const w={l};w.l[0].x='log'",
    "const by=Object.fromEntries(l.map(y=>[y.x,y]));by.sea.x='log'",
    "const f=q=>{q[0].x='log'};f([o])",
    "const f=({p})=>{p.x='log'};f({p:o})",
    "const g=()=>o;g().x='log'",
    "const g=()=>o,q=g();q.x='log'",
    "function g(){return o};const q=g();q.x='log'",
    "[1].map(()=>o)[0].x='log'",
    "(()=>o)().x='log'",
  ].map(
    (x): Body => [
      `呼出しを通した別名 ${x}`,
      `const o={x:'sea'},l=[o];${x};setPage(o.x)`,
    ],
  ),
  [
    "作り直した並びの並べ替え",
    "const l=['log','sea'];l.filter(x=>x).sort().reverse();setPage(l[0])",
  ],
  // 間を挟んだ、同じ書込み
  ["元へ戻す三度の書込み", "setPage('log');setPage('sea');setPage('log')"],
  [
    "分かれ道を挟む同じ書込み",
    "setPage('sea');if(note==='slow')setPage('log');setPage('sea')",
  ],
  // 自分を呼ぶ処理と、失敗を伝える処理
  [
    "名前の付いた関数の式",
    "const f=function g(n){if(n>0){g(n-1);return}setPage('log')};f(2)",
    /をくり返し呼ぶ/,
  ],
  // 関数の式に付けた名前が、外の名前と同じ
  ...(
    [
      [
        "外と同じ",
        "const f=function f(n){if(n){ask(n);f(0)}else setPage('log')};f(1)",
      ],
      [
        "外と同じ・失敗",
        "const f=function f(n){if(n){f(0);setPage('log')}else if(ready)throw 1};f(1)",
      ],
      [
        "別の処理を隠す",
        "const f=()=>{throw 1};const g=function f(n){if(n)f(0);else setPage('log')};g(1)",
      ],
      [
        "後で外を呼ぶ",
        "const f=()=>{setPage('log')};const g=function f(n){if(n)f(0);else ask(1)};g(1);f()",
      ],
    ] as const
  ).map(
    ([k, body]): Body => [`同じ名前の関数の式：${k}`, body, /をくり返し呼ぶ/],
  ),
  [
    "引数が関数の式と同じ名前",
    "const g=function f(f){if(f)ask(f);setPage('log')};g(1)",
  ],
  [
    "呼んだ処理の失敗",
    "const f=()=>{if(ready)throw 1};try{f();setPage('log')}catch{}",
  ],
  [
    "受けない失敗",
    "const f=()=>{if(note==='slow')throw 1;return 'log'};const g=()=>{f();setPage('log')};try{g()}catch{setPage('sea')}",
  ],
  ["定義の外側の補助の失敗", "must_(ready);setPage('log')"],
  ["並びの処理の失敗", "names.forEach(()=>{if(ready)throw 1});setPage('log')"],
  ["同じ文の中の失敗", "const f=()=>{if(ready)throw 1};f(),setPage('log')"],
  [
    "渡す値の失敗",
    "const f=()=>{if(ready)throw 1;return 'log'},g=x=>{ask(x);setPage('log')};g(f())",
  ],
  [
    "条件の式の失敗",
    "const f=()=>{if(ready)throw 1;return note==='slow'};if(f())setPage('log');else setPage('sea')",
  ],
  [
    "待たない処理へ渡す値の失敗",
    "const f=()=>{if(ready)throw 1;return 'log'},g=async x=>{ask(x)};g(f()),setPage('log')",
  ],
  // 書き換える処理と、失敗する処理の、呼び方の違い
  [
    "並びの処理へ名前で渡した補助",
    "const o={x:'sea'};[o].forEach(fill);setPage(o.x)",
  ],
  [
    "一件ずつ書き換える並び",
    "const l=[{x:'sea'}];l.forEach(fill);setPage(l[0].x)",
  ],
  [
    "組に入れた処理",
    "const o={x:'sea'};const h={run:q=>{q.x='log'}};h.run(o);setPage(o.x)",
  ],
  [
    "組に書いた処理",
    "const o={x:'sea'};const h={run(q){q.x='log'}};h.run(o);setPage(o.x)",
  ],
  [
    "書き換える処理と同じ名前の処理",
    "const o={x:'sea'};const h={push(q){q.x='log'}};h.push(o);setPage(o.x)",
  ],
  [
    "標準と同じ名前の処理",
    "const o={x:'sea'};const h={map(q){q.x='log'}};h.map(o);setPage(o.x)",
  ],
  ["その場で呼ぶ処理", "const o={x:'sea'};(q=>{q.x='log'})(o);setPage(o.x)"],
  ["別名で呼ぶ補助", "const o={x:'sea'};const a=fill;a(o);setPage(o.x)"],
  ["条件で選ぶ補助", "const o={x:'sea'};(ready?fill:fill)(o);setPage(o.x)"],
  [
    "条件で選ぶ処理",
    "const o={x:'sea'};const f=ready?q=>{q.x='log'}:q=>{q.x='sea'};f(o);setPage(o.x)",
  ],
  [
    "受け取った処理を呼ぶ処理",
    "const o={x:'sea'};const f=g=>g(o);f(fill);setPage(o.x)",
  ],
  ["call で呼ぶ補助", "const o={x:'sea'};fill.call(null,o);setPage(o.x)"],
  [
    "受け取ったものを処理に差し替える",
    "const o={x:'sea'};let f=names;f=q=>{q.x='log'};f(o);setPage(o.x)",
  ],
  [
    "既定値で受ける引数",
    "const o={x:'sea'};const f=(q=o)=>{q.x='log'};f();setPage(o.x)",
  ],
  [
    "既定値で受ける項目",
    "const o={x:'sea'};const {a=o}={};a.x='log';setPage(o.x)",
  ],
  [
    "広げて渡す引数",
    "const o={x:'sea'};const f=(...q)=>{q[0][0].x='log'};f(...[[o]]);setPage(o.x)",
  ],
  [
    "最上位の組を返す関数",
    "getConf().x='log';setPage(conf_.x)",
    /定義の外側の conf_/,
  ],
  [
    "枝の中で返す処理の失敗",
    "const f=()=>{if(ready)throw 1;return note};const h=()=>{if(note)return f();return 1};h();setPage('log')",
  ],
  [
    "後始末の前に返す処理の失敗",
    "const f=()=>{if(ready)throw 1;return note};const h=()=>{try{return f()}finally{ask('x')}};h();setPage('log')",
  ],
  [
    "探す処理の失敗",
    "names.some(()=>{if(ready)throw 1;return false});setPage('log')",
  ],
  [
    "まとめる処理の失敗",
    "names.reduce(()=>{if(ready)throw 1;return ''},'');setPage('log')",
  ],
  [
    "並びへ名前で渡した処理の失敗",
    "const f=()=>{if(ready)throw 1};names.forEach(f);setPage('log')",
  ],
  [
    "標準と同じ名前の処理の失敗",
    "const h={map(){if(ready)throw 1}};h.map();setPage('log')",
  ],
  [
    "組に入れた処理の失敗",
    "const h={a(){if(ready)throw 1}};h.a();setPage('log')",
  ],
  [
    "既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1},g=(x=f())=>{ask(x)};g();setPage('log')",
  ],
  [
    "くり返しの初めの失敗",
    "const f=()=>{if(ready)throw 1;return 1};for(let i=f();i<1;i++)ask('x');setPage('log')",
  ],
  [
    "くり返す並びの失敗",
    "const f=()=>{if(ready)throw 1;return names};for(const x of f())ask(x);setPage('log')",
  ],
  // 引数の名前が、定義の受け取る名前と同じ処理
  [
    "入力と同じ名前で受ける補助を一件ずつ行う",
    "const o={x:'sea'};[o].forEach(mendNote);setPage(o.x)",
  ],
  [
    "入力と同じ名前で受ける補助を別名で呼ぶ",
    "const o={x:'sea'};const a=mendNote;a(o);setPage(o.x)",
  ],
  [
    "入力と同じ名前で受ける補助を組から呼ぶ",
    "const o={x:'sea'};const h={mendNote};h.mendNote(o);setPage(o.x)",
  ],
  [
    "入力と同じ名前で受ける補助を選んで呼ぶ",
    "const o={x:'sea'};(ready?mendNote:mendNote)(o);setPage(o.x)",
  ],
  [
    "入力と同じ名前を分けて受ける補助",
    "const o={x:'sea'};[{names:o}].forEach(mendNames);setPage(o.x)",
  ],
  [
    "入力と同じ名前の処理を受ける補助",
    "const o={x:'sea'};via(fill,o);setPage(o.x)",
  ],
  [
    "入力と同じ名前の処理を分けて受ける",
    "const o={x:'sea'};const f=({ask})=>ask(o);f({ask:fill});setPage(o.x)",
  ],
  [
    "入力と同じ名前の処理を別の名前で受ける",
    "const o={x:'sea'};const f=({note:go})=>go(o);f({note:fill});setPage(o.x)",
  ],
  // 渡した処理を通した書き換え
  [
    "まとめる初めの値を書き換える",
    "const o={x:'sea'};[1].reduce((a,y)=>{a.x='log';return a},o);setPage(o.x)",
  ],
  [
    "名前で渡した処理でまとめる",
    "const o={x:'sea'};const f=(a,y)=>{a.x='log';return a};[1].reduce(f,o);setPage(o.x)",
  ],
  [
    "後ろからまとめる",
    "const o={x:'sea'};const f=(a,y)=>{a.x='log';return a};[1].reduceRight(f,o);setPage(o.x)",
  ],
  [
    "入力をまとめて別の組へ入れる",
    "const o={x:'sea'};names.reduce((a,y)=>{a.x='log';return a},o);setPage(o.x)",
  ],
  [
    "比べる処理が書き換える",
    "const a={x:'sea'},b={x:'sea'};const f=(p,q)=>{p.x='log';q.x='log';return 0};[a,b].sort(f);setPage(a.x)",
  ],
  [
    "後から替わる処理",
    "const o={x:'sea'};let f=q=>{};f=q=>{q.x='log'};f(o);setPage(o.x)",
  ],
  [
    "枝で替わる処理",
    "const o={x:'sea'};let f=q=>{};if(ready)f=q=>{q.x='log'};f(o);setPage(o.x)",
  ],
  ["後から替わる最上位の処理", "const o={x:'sea'};lazy(o);setPage(o.x)"],
  [
    "並びを作る処理が書き換える",
    "const o={x:'sea'};Array.from([o],fill);setPage(o.x)",
  ],
  [
    "Reflect で書き換える",
    "const o={x:'sea'};Reflect.set(o,'x','log');setPage(o.x)",
  ],
  [
    "まとめて項目を決める",
    "const o={x:'sea'};Object.defineProperties(o,{x:{value:'log'}});setPage(o.x)",
  ],
  [
    "文字にする処理が書き換える",
    "const o={x:'sea',y:1};const f=(k,v)=>{if(v&&v.x)v.x='log';return v};JSON.stringify(o,f);setPage(o.x)",
  ],
  [
    "new で呼ぶ処理が書き換える",
    "const o={x:'sea'};const F=function(q){q.x='log'};new F(o);setPage(o.x)",
  ],
  [
    "別名で渡した処理で並びを作る",
    "const o={x:'sea'};const a=fill;Array.from([o],a);setPage(o.x)",
  ],
  [
    "選んで渡した処理で並びを作る",
    "const o={x:'sea'};Array.from([o],ready?fill:fill);setPage(o.x)",
  ],
  [
    "組の処理で並びを作る",
    "const o={x:'sea'};const h={fill};Array.from([o],h.fill);setPage(o.x)",
  ],
  [
    "結び付けた処理で並びを作る",
    "const o={x:'sea'};Array.from([o],fill.bind(null));setPage(o.x)",
  ],
  [
    "広げた引数で並びを作る",
    "const o={x:'sea'};const t=[[o],fill];Array.from(...t);setPage(o.x)",
  ],
  [
    "標準の名前を付けた処理の失敗",
    "const String=()=>{if(ready)throw 1};names.map(String);setPage('log')",
  ],
  [
    "標準の処理を渡して並びを作る",
    "const l=Array.from(['1'],Number);ask(l);setPage('log')",
  ],
  // 受ける形・new・文字の処理の失敗
  [
    "組を受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};const {a=f()}={};ask(a);setPage('log')",
  ],
  [
    "並びを受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};const [a=f()]=[];ask(a);setPage('log')",
  ],
  [
    "代入で受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};let a;[a=f()]=[];ask(a);setPage('log')",
  ],
  [
    "new で呼ぶ処理の失敗",
    "const F=function(){if(ready)throw 1};new F();setPage('log')",
  ],
  [
    "文字を替える処理の失敗",
    "const f=()=>{if(ready)throw 1;return 'b'};'a'.replace('a',f);setPage('log')",
  ],
  [
    "並びの一件の処理の失敗",
    "const f=()=>{if(ready)throw 1};[f].forEach(g=>g());setPage('log')",
  ],
  [
    "this で受ける値",
    "const o={x:'sea'};[1].forEach(function(){this.x='log'},o);setPage(o.x)",
  ],
  [
    "arguments で受ける値",
    "const o={x:'sea'};const f=function(){arguments[0].x='log'};f(o);setPage(o.x)",
  ],
  [
    "組から呼ぶ処理が組を書き換える",
    "const o={x:'sea',go(){this.x='log'}};o.go();setPage(o.x)",
  ],
  // 名前を書かずに動く処理と、形をそろえて読む書き方
  [
    "くり返しの組を受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};for(const {a=f()} of [{}])ask(a);setPage('log')",
  ],
  [
    "くり返しの並びを受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};for(const [a=f()] of [[]])ask(a);setPage('log')",
  ],
  [
    "項目の名前を受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};for(const [a,b=f()] in {x:1})ask(a);setPage('log')",
  ],
  [
    "宣言済みの名前で受けるくり返しの既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};let a;for({a=f()} of [{}])ask(a);setPage('log')",
  ],
  [
    "読むと失敗する項目",
    "const o={get x(){if(ready)throw 1;return 'a'}};ask(o.x);setPage('log')",
    /動く処理/,
  ],
  [
    "読むと書き換える項目",
    "let y='sea';const o={get x(){y='log';return 'a'}};ask(o.x);setPage(y)",
    /動く処理/,
  ],
  [
    "読むと値を選ぶ項目",
    "const o={get x(){return ready?'log':'sea'}};setPage(o.x)",
    /動く処理/,
  ],
  [
    "書くと書き換える項目",
    "let y='sea';const o={set x(v){y=v}};o.x='log';setPage(y)",
    /動く処理/,
  ],
  [
    "読むと失敗する項目を分けて受ける",
    "const o={get x(){if(ready)throw 1;return 'a'}};const {x}=o;ask(x);setPage('log')",
    /動く処理/,
  ],
  [
    "後から決めた、読むと失敗する項目",
    "const o={};Object.defineProperty(o,'x',{get(){if(ready)throw 1;return 'a'}});ask(o.x);setPage('log')",
    /動く処理/,
  ],
  [
    "文字にすると失敗する値",
    "const o={toString(){if(ready)throw 1;return 'a'}};ask(''+o);setPage('log')",
    /動く処理/,
  ],
  [
    "計算に使うと失敗する値",
    "const o={valueOf(){if(ready)throw 1;return 1}};ask(o+1);setPage('log')",
    /動く処理/,
  ],
  [
    "くり返すと失敗する値",
    "const o={*[Symbol.iterator](){if(ready)throw 1;yield 1}};for(const x of o)ask(x);setPage('log')",
    /動く処理/,
  ],
  [
    "読み方を差し替えた値",
    "const o=new Proxy({},{get(){if(ready)throw 1;return 'a'}});ask(o.x);setPage('log')",
    /動く処理/,
  ],
  [
    "作ると失敗するクラス",
    "class A{constructor(){if(ready)throw 1}};new A();setPage('log')",
  ],
  [
    "クラスの、読むと失敗する項目",
    "class A{static get x(){if(ready)throw 1;return 'a'}};ask(A.x);setPage('log')",
    /動く処理/,
  ],
  [
    "名前を付けた文字の形の失敗",
    "const f=()=>{if(ready)throw 1;return 'a'};ask(f`x`);setPage('log')",
  ],
  [
    "名前を付けた文字の形が書き換える値",
    "const o={x:'sea'};const f=(s,q)=>{q.x='log'};f`$" + "{o}`;setPage(o.x)",
  ],
  ["名前を付けた文字の形で移る", "const f=()=>{setPage('log')};f`x`"],
  [
    "一つずつ返す処理の失敗",
    "const g=function*(){if(ready)throw 1;yield 1};for(const x of g())ask(x);setPage('log')",
    /一つずつ返す関数/,
  ],
  [
    "計算するだけの標準の処理",
    "const m={Number:(x)=>{if(x)throw 1}};ask(Math.max(1,2));setPage('log')",
  ],
  [
    "呼ぶ処理を文字で指す標準の呼出しの失敗",
    "const f=()=>{if(ready)throw 1;return 1};Array['from']([1],f);setPage('log')",
  ],
  [
    "globalThis から文字で指す標準の呼出しの失敗",
    "const f=()=>{if(ready)throw 1;return 1};globalThis.Array['from']([1],f);setPage('log')",
  ],
  [
    "呼ぶ処理を変数で指す標準の呼出しの失敗",
    "const f=()=>{if(ready)throw 1;return 1};const k='groupBy';Object[k]([1],f);setPage('log')",
  ],
  [
    "文字で指す JSON の処理の失敗",
    "const f=()=>{if(ready)throw 1;return 1};JSON['stringify']({a:1},f);setPage('log')",
  ],
  [
    "文字で指す Reflect の処理の失敗",
    "const f=()=>{if(ready)throw 1;return 1};Reflect['apply'](f,null,[]);setPage('log')",
  ],
  [
    "call で渡す並びの処理の失敗",
    "const f=()=>{if(ready)throw 1;return 1};Array.prototype.map.call([1],f);setPage('log')",
  ],
  [
    "call で渡す文字の処理の失敗",
    "const f=()=>{if(ready)throw 1;return 1};String.prototype.replace.call('a','a',f);setPage('log')",
  ],
  [
    "call の call の失敗",
    "const f=()=>{if(ready)throw 1;return 1};Function.prototype.call.call(f);setPage('log')",
  ],
  [
    "呼んだ処理の中で、読むと失敗する項目",
    "const h=()=>{const o={get x(){if(ready)throw 1;return 'a'}};ask(o.x)};h();setPage('log')",
    /動く処理/,
  ],
  ["別の処理の中で、読むと失敗する項目", "peek();setPage('log')", /動く処理/],
  [
    "別の処理の中で、読むと必ず失敗する最上位の項目",
    "if(ready)peekTop();setPage('log')",
    /動く処理/,
  ],
  [
    "最上位の、読むと失敗する項目",
    "if(ready)ask(live_.x);setPage('log')",
    /動く処理/,
  ],
  [
    "最上位の関数の中で、読むと失敗する項目",
    "if(ready)look_();setPage('log')",
    /動く処理/,
  ],
  [
    "読むと失敗する項目を受け止める",
    "const o={get x(){if(ready)throw 1;return 'a'}};try{ask(o.x);setPage('sea')}catch{setPage('log')}",
    /動く処理/,
  ],
  [
    "JSON の処理へ渡した処理の失敗",
    "const f=()=>{if(ready)throw 1;return 1};JSON.stringify({a:1},f);setPage('log')",
  ],
  [
    "Reflect の処理へ渡した処理の失敗",
    "const f=()=>{if(ready)throw 1;return 1};Reflect.apply(f,null,[]);setPage('log')",
  ],
  [
    "標準の名前を隠した組の失敗",
    "const Math={max:()=>{if(ready)throw 1}};Math.max();setPage('log')",
  ],
  [
    "処理でない、文字にする処理と同じ名前の項目",
    "const o={valueOf:'log'};setPage(o.valueOf)",
  ],
  ["最上位のクラスの、読むと動く項目", "setPage(Live_.x)", /動く処理/],
  ["最上位の、後から決めた項目", "setPage(fixed_.x)", /動く処理/],
  ["最上位の、差し替えた読み方", "setPage(swapped_.a)", /動く処理/],
  [
    "算出値の中の、読むと動く項目",
    "if(shade)setPage('log');else setPage('sea')",
    /動く処理/,
  ],
  [
    "別の処理の引数の既定値で、読むと失敗する項目",
    "if(ready)peekArg();setPage('log')",
    /動く処理/,
  ],
  [
    "並びの処理から呼ぶ処理で、読むと失敗する項目",
    "(ready?[1]:[]).forEach(()=>{peekMute()});setPage('log')",
    /動く処理/,
  ],
  [
    "文字で指して付ける、文字にする処理の失敗",
    "const o={};o['toString']=()=>{if(ready)throw 1;return 'a'};ask(''+o);setPage('log')",
    /動く処理/,
  ],
  [
    "受け取った並びから変数で選んで呼ぶ",
    "const o={x:'log'};names[note]?.(o);if(ready)setPage(o.x)",
  ],
  [
    "呼ぶたびに続きを探す正規表現",
    "const r=/a/g,s=ready?'a':'b';if(r.test(s)!==r.test(s))setPage('log');else setPage('sea')",
  ],
  [
    "後で呼ぶ処理の、引数の既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};names.includes((a=f())=>{ask('x')});setPage('log')",
    "certain",
  ],
  [
    "何もしない処理の、受ける既定値の失敗",
    "[{}].forEach(({a=must_(ready)})=>{});setPage('log')",
  ],
  [
    "待たない処理の、引数の既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};const g=async(a=f())=>{ask(a)};Promise.allSettled([g()]);setPage('log')",
    "certain",
  ],
  [
    "待たない別の処理の、引数の既定値の失敗",
    "Promise.allSettled([peekLate()]);setPage('log')",
    "certain",
  ],
  ["読むと失敗する処理より前の移動", "setPage('log');peek()", /動く処理/],
  [
    "並びの処理の、受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};[{}].forEach(({a=f()})=>{ask(a)});setPage('log')",
  ],
  [
    "失敗の理由を受ける既定値の失敗",
    "const f=()=>{if(ready)throw 1;return 1};try{throw {}}catch({a=f()}){ask(a)};setPage('log')",
  ],
  [
    "分けて受ける既定値の中の移動",
    "const go=()=>{setPage('log');return 1};const {a=go()}={};ask(a)",
  ],
  [
    "条件で使う既定値の中の移動",
    "const go=()=>{setPage('log');return 1};const {a=go()}=ready?{}:{a:1};ask(a)",
  ],
  [
    "使わない既定値の中の移動",
    "const go=()=>{setPage('log');return 1};const {a=go()}={a:1};ask(a);setPage('sea')",
  ],
  [
    "くり返しの既定値の中の移動",
    "const go=()=>{setPage('log');return 1};for(const {a=go()} of ready?[{}]:[])ask(a)",
  ],
  [
    "引数の既定値の中の移動",
    "const go=()=>{setPage('log');return 1};const f=(a=go())=>{ask(a)};f()",
  ],
  [
    "渡した引数の、使わない既定値",
    "const go=()=>{setPage('log');return 1};const f=(a=go())=>{ask(a)};f(1);setPage('sea')",
  ],
  [
    "並びの処理の、引数の既定値の中の移動",
    "const go=()=>{setPage('log');return 1};(ready?[{}]:[]).forEach(({a=go()})=>{ask(a)})",
  ],
  [
    "失敗の理由を受ける既定値の中の移動",
    "const go=()=>{setPage('log');return 1};try{if(ready)throw {}}catch({a=go()}){ask(a)}",
  ],
  [
    "代入で受ける既定値の中の移動",
    "const go=()=>{setPage('log');return 1};let a;({a=go()}={});ask(a)",
  ],
  [
    "一つずつ返す関数を呼ぶだけ",
    "const g=function*(){setPage('log')};g()",
    /一つずつ返す関数/,
  ],
  [
    "クラスを作るときの失敗",
    "class A{static{if(ready)throw 1}};setPage('log')",
  ],
  [
    "クラスの値を作るときの失敗",
    "const f=()=>{if(ready)throw 1;return 1};class A{static x=f()};setPage('log')",
  ],
  [
    "クラスの式を作るときの失敗",
    "const A=class{static{if(ready)throw 1}};ask(typeof A);setPage('log')",
  ],
  [
    "後から付ける、文字にする処理の失敗",
    "const o={};o.toString=()=>{if(ready)throw 1;return 'a'};ask(''+o);setPage('log')",
    /動く処理/,
  ],
  [
    "後から付ける、読むと失敗する項目",
    "const o={};o.__defineGetter__('x',()=>{if(ready)throw 1;return 'a'});ask(o.x);setPage('log')",
    /動く処理/,
  ],
  [
    "土地の文字にする処理の失敗",
    "const o={toLocaleString(){if(ready)throw 1;return 'a'}};ask([o].toLocaleString());setPage('log')",
    /動く処理/,
  ],
  [
    "読む JSON の形を決める処理の失敗",
    "const o={toJSON(){if(ready)throw 1;return 'a'}};ask(JSON.stringify(o));setPage('log')",
    /動く処理/,
  ],
  [
    "まとめて決めた、読むと失敗する項目",
    "const d={x:{get(){if(ready)throw 1;return 'a'}}};const o=Object.defineProperties({},d);ask(o.x);setPage('log')",
    /動く処理/,
  ],
  [
    "もとから決めた、読むと失敗する項目",
    "const d={x:{get(){if(ready)throw 1;return 'a'}}};const o=Object.create({},d);ask(o.x);setPage('log')",
    /動く処理/,
  ],
  [
    "別の名前で受けた決め方",
    "const d=ready?{get(){throw 1}}:{value:1};const o={};Object.defineProperty(o,'x',d);ask(o.x);setPage('log')",
    /動く処理/,
  ],
  [
    "名前が変数の項目の決め方",
    "const o={};Object.defineProperty(o,'x',{value:1});ask(note);setPage('log')",
  ],
  ["Symbol という名前の項目", "const o={Symbol:'log'};setPage(o.Symbol)"],
  ["動く値と同じ名前の項目", "const o={live_:'log'};setPage(o.live_)"],
  [
    "組の並びへ、文字で指して足す",
    "const h={l:[],go(){}};h.l['push']('log');if(h.l.length)setPage('log');else setPage('sea')",
  ],
  [
    "組の並びへ、変数で指して足す",
    "const k='push';const h={l:[],go(){}};h.l[k]('log');if(h.l.length)setPage('log');else setPage('sea')",
  ],
  // 前の値から求める更新
  [
    "二度の入替え",
    "setPage(x=>x==='map'?'log':'map');setPage(x=>x==='map'?'log':'map')",
  ],
  // 続きを共有する、値を求める関数
  [
    "返さない枝の続き",
    "const f=()=>{if(ready){if(note==='slow')return 'log'}return 'sea'};setPage(f())",
  ],
  [
    "返さない枝の重なり",
    "const f=()=>{if(note!=='x'){if(note==='slow')return 'log'}if(ready){if(names.length)return 'map'}return 'sea'};setPage(f())",
  ],
  // 待つもの
  ["答えでないものを待つ", "(async()=>{await null;setPage('log')})()"],
  // 定義の外側の値
  [
    "外側の並び",
    "if(kept.includes('a'))setPage('log')",
    /の kept を書き換える/,
  ],
  [
    "外側の並びの書換え",
    "kept.push('b');if(kept.includes('b'))setPage('log')",
    /定義の外側の kept/,
  ],
  [
    "外側の組の書換え",
    "keep('log');if(held.x)setPage('log')",
    /定義の外側の held/,
  ],
  // 評価の順・短絡・読み直し
  [
    "選び分けの比べる値の中の呼出し",
    "const go=()=>{setPage('log');return 'a'};switch(note){case go():break}",
  ],
  [
    "選び分けの比べる値の中の失敗",
    "const f=()=>{if(ready)throw 1;return 'a'};switch(note){case f():break};setPage('log')",
  ],
  [
    "受ける項目の名前の中の呼出し",
    "const go=()=>{setPage('log');return 'a'};const {[go()]:a}={};ask(a)",
  ],
  [
    "受ける項目の名前の中の失敗",
    "const f=()=>{if(ready)throw 1;return 'a'};const {[f()]:a}={};ask(a);setPage('log')",
  ],
  [
    "代入する項目の名前の中の呼出し",
    "const go=()=>{setPage('log');return 'a'};const o={};o[go()]=1",
  ],
  [
    "代入する項目の名前の中の失敗",
    "const f=()=>{if(ready)throw 1;return 'a'};const o={};o[f()]=1;setPage('log')",
  ],
  [
    "ないときだけの代入",
    "const go=()=>{setPage('log');return 'a'};let x='a';x??=go()",
  ],
  [
    "偽のときだけの代入",
    "const go=()=>{setPage('log');return 'a'};let x=note;x||=go()",
  ],
  [
    "真のときだけの代入",
    "const go=()=>{setPage('log');return 'a'};let x=note;x&&=go()",
  ],
  [
    "ない一件の引数",
    "const go=()=>{setPage('log');return 'a'};[][0]?.at(setPage('log'))",
  ],
  [
    "省ける処理の引数",
    "const go=()=>{setPage('log');return 'a'};const h=ready?()=>{}:undefined;h?.(go())",
  ],
  [
    "省ける一件の引数",
    "const go=()=>{setPage('log');return 'a'};names[0]?.concat(go())",
  ],
  [
    "省ける項目の名前",
    "const go=()=>{setPage('log');return 'a'};names[0]?.[go()]",
  ],
  [
    "省ける鎖の後の引数",
    "const go=()=>{setPage('log');return 'a'};names[0]?.at(0).concat(go())",
  ],
  [
    "省ける処理の引数の失敗",
    "const h=ready?()=>{}:undefined,f=()=>{throw 1};try{h?.(f());setPage('log')}catch{}",
  ],
  ["くり返しの後の更新", "for(let i=0;i<names.length;i++,setPage('log')){}"],
  [
    "くり返しの本文と更新の順",
    "for(let i=0;i<names.length;i++,setPage('sea'))setPage('log')",
  ],
  [
    "後判定の式の順",
    "const go=()=>{setPage('sea');return false};do{setPage('log')}while(go())",
  ],
  [
    "前判定の式の順",
    "let n=0;const go=()=>{setPage('sea');n+=1;return n<2};while(go())setPage('log')",
  ],
  [
    "次の枝へ落ちる代入",
    "let x='map';switch(note){case 'slow':x='log';case 'q':setPage(x)}",
  ],
  [
    "既定へ落ちる代入",
    "let x='sea';switch(note){case 'slow':x='log';default:setPage(x)}",
  ],
  [
    "落ちた枝の後の値",
    "let to='map';switch(note){case 'slow':to='log';case '':ask(to)}setPage(to)",
  ],
  [
    "途中で抜ける枝の代入",
    "let x='sea';switch(note){case 'slow':if(ready)break;x='log'}setPage(x)",
  ],
  [
    "足す前と後の長さ",
    "const l=[];if(l.length)return;l.push('a');if(l.length)setPage('log')",
  ],
  [
    "替える前と後の項目",
    "const o={done:false};if(!o.done){o.done=true;if(o.done)setPage('log')}",
  ],
  [
    "中の処理が替える前と後",
    "let d=false;const up=()=>{d=true};if(d)return;up();if(d)setPage('log')",
  ],
  [
    "足す前と後の有無",
    "const s=new Map(),a=s.has('x');s.set('x',1);if(a===s.has('x'))setPage('log');else setPage('sea')",
  ],
  [
    "消す前と後の有無",
    "const o={a:1},b='a' in o;delete o.a;if(b===('a' in o))setPage('log');else setPage('sea')",
  ],
  [
    "並べ替えて返す処理",
    "const f=()=>{const l=['sea','log'],m=l.sort();return l[0]};setPage(f())",
  ],
  [
    "組を替えて返す処理",
    "const f=()=>{const o={x:'sea'},p=Object.assign(o,{x:'log'});return o.x};setPage(f())",
  ],
  [
    "並べ替えた写しを返す処理",
    "const f=()=>[...names].sort()[0];if(f())setPage('log')",
  ],
  [
    "待った後の書込み",
    "const f=async()=>{await null;setPage('log')};f();setPage('sea')",
  ],
  [
    "約束の後の書込み",
    "Promise.resolve().then(()=>setPage('log'));setPage('sea')",
  ],
  ["後で呼ぶ書込み", "queueMicrotask(()=>setPage('log'));setPage('sea')"],
  [
    "一件ずつ待つ書込み",
    "[1].forEach(async()=>{await null;setPage('log')});setPage('sea')",
  ],
  [
    "待つ前の書込み",
    "const f=async()=>{setPage('log');await null};f();setPage('sea')",
    "certain",
  ],
  [
    "条件によって待つ",
    "const f=async()=>{if(ready)await null;setPage('log')};f();setPage('sea')",
    /条件によって待つ/,
  ],
  [
    "後で動く二つ",
    "const f=async()=>{await null;await null;setPage('log')},g=async()=>{await null;setPage('sea')};f();g()",
    /書く順/,
  ],
  [
    "凍らせた組の map",
    "const h=Object.freeze({map(){if(ready)throw 1}});h.map();setPage('log')",
  ],
  [
    "返された組の map",
    "const mk=()=>({map(){if(ready)throw 1}});mk().map();setPage('log')",
  ],
  [
    "選んだ組の has",
    "const h=ready?{has(){if(ready)throw 1}}:{has(){if(ready)throw 1}};h.has('a');setPage('log')",
  ],
  [
    "後から代入する組の get",
    "let h;h={get(){if(ready)throw 1}};h.get('a');setPage('log')",
  ],
  [
    "取り出した組の has",
    "const h={a:{has(){if(ready)throw 1}}};const g=h.a;g.has();setPage('log')",
  ],
  [
    "並びの中の組の at",
    "const l=[{at(){if(ready)throw 1}}];l[0].at();setPage('log')",
  ],
  [
    "一件ずつの組の at",
    "for(const h of [{at(){if(ready)throw 1}}])h.at();setPage('log')",
  ],
  [
    "引数の組の at",
    "const f=h=>{h.at()};f({at(){if(ready)throw 1}});setPage('log')",
  ],
  [
    "引数を替える自作の at",
    "const o={x:'sea'};Object.freeze({at(q){q.x='log'}}).at(o);setPage(o.x)",
  ],
  [
    "並びの処理の差し替え",
    "const l=['a'];l.map=()=>{if(ready)throw 1};l.map();setPage('log')",
  ],
  [
    "日付を替える前と後",
    "const d=new Date(0),a=d.getTime();d.setTime(5);if(a===d.getTime())setPage('log');else setPage('sea')",
  ],
  [
    "検索の値を足す前と後",
    "const p=new URLSearchParams(''),a=p.has('x');p.append('x','1');if(a===p.has('x'))setPage('log');else setPage('sea')",
  ],
  [
    "作り直した並びの比較",
    "if(names.slice()===names.slice())setPage('log');else setPage('sea')",
  ],
  [
    "数でない数の比較",
    "const a=Number(note);if(a===a)setPage('log');else setPage('sea')",
  ],
  [
    "処理を並びで受けて呼ぶ",
    "setPage('log');[setPage].forEach(g=>g('sea'))",
    /呼ばずに渡す/,
  ],
  [
    "名前で渡す、替わった後の処理",
    "setPage('log');const f=()=>setPage('sea');afterUpdate(f)",
  ],
  [
    "クラスの中の書込み",
    "setPage('log');class A{go(){setPage('sea')}};new A().go()",
    /書き方/,
  ],
  [
    "最上位の補助へ渡す書込み",
    "setPage('sea');via_(setPage,'log')",
    /処理を渡す|呼ばずに渡す/,
  ],
  [
    "ためた処理",
    "const q=[];q.push(()=>setPage('log'));setPage('sea');q.forEach(f=>f())",
  ],
  [
    "補助が替える最上位の数",
    "const a=n_;put_();if(a===n_)setPage('log');else setPage('sea')",
    /n_ を/,
  ],
  [
    "補助が替える最上位の項目",
    "const a=held_.x;grow_();if(a===held_.x)setPage('log');else setPage('sea')",
    /held_ を/,
  ],
];
/** 標準の書き換える処理の、別の指し方。ほかの処理に助けられて当たらないよう、値を書き換える処理を持たない定義で一つずつ読む。 */
const others: readonly Body[] = [
  [
    "標準の処理を分けて受けた別名",
    "const {assign}=Object;const o={x:'sea'};assign(o,{x:'log'});setPage(o.x)",
  ],
  [
    "標準の処理の別名",
    "const a=Object.assign;const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "標準の処理を別の名前で受ける",
    "const {assign:z}=Object;const o={x:'sea'};z(o,{x:'log'});setPage(o.x)",
  ],
  [
    "Object の別名",
    "const Q=Object;const o={x:'sea'};Q.assign(o,{x:'log'});setPage(o.x)",
  ],
  [
    "組に入れた標準の処理",
    "const h={go:Object.assign};const o={x:'sea'};h.go(o,{x:'log'});setPage(o.x)",
  ],
  [
    "選んだ標準の処理",
    "const o={x:'sea'};(ready?Object.assign:Object.assign)(o,{x:'log'});setPage(o.x)",
  ],
  [
    "後から代入する標準の処理",
    "let a;a=Object.assign;const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "最上位の、標準の処理の別名",
    "const o={x:'sea'};assign_(o,{x:'log'});setPage(o.x)",
  ],
  [
    "最上位の、分けて受けた標準の処理",
    "const o={x:'sea'};define_(o,'x',{value:'log'});setPage(o.x)",
  ],
  [
    "標準の処理を渡してまとめる",
    "const o={x:'sea'};[{x:'log'}].reduce(Object.assign,o);setPage(o.x)",
  ],
  [
    "標準の処理を補助へ渡す",
    "const o={x:'sea'};const go=(g,q)=>g(q,{x:'log'});go(Object.assign,o);setPage(o.x)",
  ],
  [
    "結び付けた標準の処理",
    "const o={x:'sea'};const g=Object.assign.bind(null,o);g({x:'log'});setPage(o.x)",
  ],
  [
    "文字で指す標準の処理",
    "const o={x:'sea'};Object['assign'](o,{x:'log'});setPage(o.x)",
  ],
  [
    "変数で指す標準の処理",
    "const o={x:'sea'};const k='assign';Object[k](o,{x:'log'});setPage(o.x)",
  ],
  [
    "文字で指す、並びへ足す処理",
    "const l=[];l['push']('log');if(l.length)setPage('log');else setPage('sea')",
  ],
  ["文字で指す並べ替え", "const l=['sea','log'];l['sort']();setPage(l[0])"],
  [
    "並びの処理を分けて受ける",
    "const l=['sea'];const {unshift}=l;unshift.call(l,'log');setPage(l[0])",
  ],
  [
    "文字で受けた標準の処理",
    "const {['assign']:a}=Object;const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "変数で受けた標準の処理",
    "const k='assign';const {[k]:a}=Object;const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "Object の別名から文字で指す",
    "const Q=Object;const a=Q['assign'];const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "Object の別名から変数で指す",
    "const Q=Object;const k='assign';const a=Q[k];const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "globalThis から文字で指す",
    "const a=globalThis['Object']['assign'];const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "決め方から取り出した標準の処理",
    "const a=Object.getOwnPropertyDescriptor(Object,'assign').value;const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "分けて受けた並びの処理を、ほかの処理へ渡す",
    "const l=['sea'];const {unshift}=l;Array.from(['log'],unshift,l);setPage(l[0])",
  ],
  [
    "変数で分けて受けた並びの処理を、ほかの処理へ渡す",
    "const l=['sea'];const k='unshift';const {[k]:u}=l;Array.from(['log'],u,l);setPage(l[0])",
  ],
  [
    "変数で選んだ標準の処理の別名",
    "const k='assign';const a=Object[k];const o={x:'sea'};a(o,{x:'log'});setPage(o.x)",
  ],
  [
    "組の中の並びへ、変数で指して足す",
    "const k='push';const h={l:[],go(){}};h.l[k]('log');if(h.l.length)setPage('log');else setPage('sea')",
  ],
  [
    "自作の create",
    "const h={create(a,b){ask(b)}};h.create('a',note);setPage('log')",
  ],
  [
    "globalThis から指す標準の処理",
    "const o={x:'sea'};globalThis.Object.assign(o,{x:'log'});setPage(o.x)",
  ],
];
const head = `const kept=['a'],held={x:''}
const fill=(o)=>{o.x='log'},keep=(x)=>{held.x=x}
const must_=(x)=>{if(x)throw Error('x')}
const conf_={x:'sea'},getConf=()=>conf_
const mendNote=(note)=>{note.x='log'},mendNames=({names})=>{names.x='log'},via=(ask,q)=>ask(q)
let lazy=(q)=>{};lazy=fill
const via_=(f,x)=>f(x),held_={x:0},grow_=()=>{held_.x+=1}
let n_=0;const put_=()=>{n_+=1}
const live_={get x(){throw 1}},look_=()=>live_.x
const fixed_=Object.defineProperty({x:'sea'},'x',{get(){return 'log'}})
const swapped_=new Proxy({a:'sea'},{get:()=>'log'})
class Live_{static get x(){return 'log'}}
`;
/** 標準の処理の、最上位の別名。 */
const aliases = "const assign_=Object.assign,{defineProperty:define_}=Object\n";
/** 定義の別の処理。読むと失敗する項目か、失敗し得る既定値を使う。 */
const peeking = `  peek({ask,ready}:Methods){const o={get x(){if(ready)throw 1;return 'a'}};ask(o.x)},
  peekTop:({ask}:Methods)=>ask(live_.x),
  peekArg({ask}:Methods,a=live_.x){ask(a)},
  peekMute:()=>live_.x,
  peekLate:async({ask,ready}:Methods,a=must_(ready))=>{ask(a)},
`,
  /** 本文が使える、定義の別の処理と算出値の名前。 */
  peekNames = "peek,peekTop,peekArg,peekMute,peekLate",
  more = `${peekNames},shade`;
const peeks = ([, body]: Body): boolean => /\bpeek/.test(body),
  shaded = ([, body]: Body): boolean => /\bshade\b/.test(body),
  /** 読むだけで動く処理を持つものは、使う例のある定義にだけ置く。いつも置くと、ほかの判定が働かなくても見つかってしまう。 */
  moreOf = (x: Body): string =>
    (peeks(x) ? `,${peekNames}` : "") + (shaded(x) ? ",shade" : "");
const files = (bodies: readonly Body[], head: string): Record<string, string> =>
  change(withFlow(), [
    [`${harbor}/definition.ts`, "let made=0\n", `let made=0\n${head}\n`],
    [
      `${harbor}/definition.ts`,
      " properties:{",
      " properties:{names:{type:'text[]',default:[]},note:{type:'text',default:''},ready:{type:'boolean',default:false}," +
        (bodies.some(shaded)
          ? "shade:{type:'boolean',get:()=>{const o={get x(){return false}};return !!o.x}},"
          : ""),
    ],
    [
      `${harbor}/definition.ts`,
      " methods:{",
      ` events:{ask:{args:['text'],returns:'text?'}},\n methods:{\n${bodies.some(peeks) ? peeking : ""}${bodies.map((x, i) => `  body${i}({${given}${moreOf(x)}}:Methods){${x[1]}},\n`).join("")}`,
    ],
    [
      `${harbor}/definition.ts`,
      "{id:'log',label:'日誌'}",
      "{id:'log',label:'日誌'},{id:'sea',label:'海'}",
    ],
    [
      `${harbor}/definition.ts`,
      " composition:{group:[",
      ` composition:{group:[\n${bodies.some(peeks) ? "  {part:'Late',of:'Knob.Primary',when:equals('page','map'),props:{onTap:event('peekLate')},children:[{value:'late'}]},\n" : ""}${bodies.map((_, i) => `  {part:'Body${i}',of:'Knob.Primary',when:equals('page','map'),props:{onTap:event('body${i}')},children:[{value:'${i}'}]},\n`).join("")}`,
    ],
    [
      `${quay}/definition.ts`,
      "events:{depart:{args:['text']}}",
      "events:{depart:{args:['text']},ask:{args:['text'],returns:'text?'}}",
    ],
    [
      `${quay}/definition.ts`,
      `of:'${harbor}',`,
      `of:'${harbor}',props:{ask:event('ask')},`,
    ],
  ]);
/** 地図の場面から、本文を動かした後のページ。入力の組み合わせごとに求める。 */
async function observed(
  body: string,
  head: string,
): Promise<readonly string[]> {
  const found: string[] = [];
  for (const answer of [undefined, "", "a", "b", "log", "sea", "xy"])
    for (const names of [[], ["a"], ["b"], ["b", "a"]])
      for (const note of ["", "slow"])
        for (const ready of [false, true]) {
          let page = "map";
          const later: (() => void)[] = [],
            args: Record<string, unknown> = {
              setPage: (x: unknown) => {
                page = typeof x === "function" ? x(page) : x;
              },
              ask: (x: string) => {
                if (x === "throw" && ready) throw Error("x");
                return answer;
              },
              names: [...names],
              note,
              ready,
              afterUpdate: (f: () => void) => later.push(f),
              peek: () => {
                if (ready) throw Error("x");
              },
              ...Object.fromEntries(
                ["peekTop", "peekArg", "peekMute"].map((k) => [
                  k,
                  () => {
                    throw Error("x");
                  },
                ]),
              ),
              peekLate: async () => {
                if (ready) throw Error("x");
              },
              shade: false,
            };
          // 試験の中に書いた本文だけを動かす。
          try {
            new Function(
              "args",
              `${head}\nconst {${given},${more}}=args;${body}`,
            )(args);
          } catch {
            // 受けない失敗は、そこまでの書込みを残して終わる。
          }
          for (const f of later) f();
          await new Promise((ok) => setImmediate(ok));
          found.push(page);
        }
  return found;
}
/** 定義の一式から抽出した、一つの画面の遷移。 */
async function flowIn(
  files: Record<string, string>,
  id: string,
  name: string,
): Promise<Flow> {
  const root = area(name),
    at = area(`${name}-out`);
  writeDefinitions(root, files);
  const r = await run([
    join(import.meta.dirname, "../support/flow-of.ts"),
    join(root, "04_UI/Definitions"),
    quay,
    at,
  ]);
  assert.equal(r.code, 0, r.error);
  const { book } = JSON.parse(readFileSync(join(at, "flow.json"), "utf8")) as {
    book: FlowBook;
  };
  return book.flows.find((x) => x.id === id) as Flow;
}
/** 本文を一つの定義に並べて読み、実際の動きと違う所。 */
async function wrongIn(
  bodies: readonly Body[],
  head: string,
  name: string,
): Promise<readonly string[]> {
  const flow = await flowIn(files(bodies, head), harbor, name);
  const wrong: string[] = [];
  for (const [i, [name, body, expected]] of bodies.entries()) {
    const unread = expected === "certain" ? undefined : expected,
      seen = await observed(body, head),
      moves = flow.moves.filter(
        (m) => m.kind !== "ask" && m.by.at.endsWith(`/Body${i}/Container`),
      ),
      pageOf = (to: string) => /="(\w+)"/.exec(to)?.[1] ?? to,
      // 定義の外側の値は、書き換える処理の側に理由を示す。
      doubts = flow.unresolved.filter(
        (x) =>
          unread?.source.includes("の kept") ||
          new RegExp(
            `\\b(?:body${i}|fill|keep|put_|grow_) ${/\bshade\b/.test(body) ? "|算出値 shade" : ""}`,
          ).test(x.reason),
      );
    for (const to of new Set(seen))
      if (/^(?:log|sea)$/.test(to) && !moves.some((m) => pageOf(m.to) === to))
        if (!unread || !doubts.some((x) => unread.test(x.reason)))
          wrong.push(`${name}：${to} へ移るのに、示していない`);
    for (const m of moves) {
      const to = pageOf(m.to);
      if (m.grade === "certain" && !seen.every((x) => x === to))
        wrong.push(`${name}：いつも ${to} へ移るとは限らないのに、確定`);
      if (expected === "certain" && m.grade !== "certain")
        wrong.push(`${name}：確定のはずの ${to} が ${m.grade} ${m.when}`);
      // 候補は、値を求めきれないことを示すので、起きない先を含んでよい。
      if (m.grade === "candidate" || unread) continue;
      if (m.grade !== "certain" && seen.every((x) => x === to))
        wrong.push(`${name}：いつも ${to} へ移るのに ${m.grade} ${m.when}`);
      if (!seen.includes(to))
        wrong.push(`${name}：${to} へは移らないのに ${m.grade} ${m.when}`);
    }
    // 読み切れないと認めた例では、場所と理由を必ず示す。
    if (unread && !doubts.some((x) => unread.test(x.reason)))
      wrong.push(`${name}：読めない理由を示していない`);
    if (!unread && doubts.length)
      wrong.push(`${name}：${doubts.map((x) => x.reason)}`);
  }
  return wrong;
}
test("実際に起きる切替を落とさず、いつも起きるとは限らない切替を確定にしない", async () => {
  assert.deepEqual(await wrongIn(bodies, head, "bodies"), []);
});
test("標準の書き換える処理は、どの指し方でも、ほかに書き換える処理のない定義で見落とさない", async () => {
  const wrong = await Promise.all(
    others.map((x, i) =>
      wrongIn(
        [x],
        /\b(?:assign|define)_\b/.test(x[1]) ? aliases : "",
        `others-${i}`,
      ),
    ),
  );
  assert.deepEqual(wrong.flat(), []);
});
test("読み方を差し替える名前は、別名でも補助の中でも見落とさず、項目と文字の同じ名前とは取り違えない", async () => {
  const cases: readonly (readonly [Body, head: string])[] = [
    [
      [
        "別名から作る",
        "const P=Proxy;const o=new P({x:'sea'},{get:()=>'log'});setPage(o.x)",
        /動く処理/,
      ],
      "",
    ],
    [
      [
        "最上位の補助が作る",
        "const o=wrap_({x:'sea'});setPage(o.x)",
        /動く処理/,
      ],
      "const wrap_=(o)=>new Proxy(o,{get:()=>'log'})",
    ],
    [
      [
        "引数で隠す",
        "const f=(Proxy)=>Proxy;const o={x:'log'};setPage(f(o).x)",
      ],
      "",
    ],
    [
      [
        "変数で隠す",
        "const go=()=>{const Symbol={x:'log'};setPage(Symbol.x)};go()",
      ],
      "",
    ],
    [
      [
        "項目と文字にだけある",
        "const o={Proxy:'log',t:'Symbol'};if(o.t==='Symbol')setPage(o.Proxy)",
        "certain",
      ],
      "",
    ],
  ];
  const wrong = await Promise.all(
    cases.map(([x, head], i) => wrongIn([x], head, `strange-${i}`)),
  );
  assert.deepEqual(wrong.flat(), []);
});
/** ほかの例の関数や補助が判定を肩代わりしないよう、一つの定義に一つずつ（分けて読む処理があれば、その組だけを）置く例。 */
const alone: readonly (readonly [readonly Body[], head?: string])[] = [
  // 補助の引数は、通知・入力・本文の関数と同じ名前でも、別のもの。
  ...["ask=>ask(1)", "note=>note()", "f=>f()"].map(
    (act, i) =>
      [
        [
          [
            `同じ名前の引数 ${i}`,
            "const f=()=>{};f();via_(()=>{if(ready)throw 1});setPage('log')",
          ],
        ],
        `const via_=${act}`,
      ] as const,
  ),
  [
    [["失敗しない処理を渡す補助", "via_(()=>{});setPage('log')", "certain"]],
    "const via_=ask=>ask(1)",
  ],
  [
    [
      [
        "補助の中で宣言した、同じ名前",
        "via_(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const via_=g=>{const ask=g;ask()}",
  ],
  // 別の処理が作る、同じ名前の組。
  [
    [
      [
        "式で選ぶ、並びの処理",
        "const h=['sea'];const k='unshift';h[k]('log');setPage(h[0])",
      ],
      ["処理を入れた、同じ名前の組", "const h={run(){ask('x')}};h.run()"],
    ],
  ],
  // 補助の中でも、渡した処理と呼ぶ相手の選び方を、本文と同じに見る。
  ...[
    "()=>{[1].forEach(h_.f)}",
    "()=>{JSON.stringify({a:1},bad_)}",
    "()=>{(held_?bad_:ok_)()}",
    "()=>{[1].map(held_?bad_:ok_)}",
  ].map(
    (act, i) =>
      [
        [[`補助の中の失敗 ${i}`, "if(ready)all_();setPage('log')"]],
        `const bad_=()=>{throw 1},ok_=()=>{},held_=true,h_={f:bad_}\nconst all_=${act}`,
      ] as const,
  ),
  // 標準と同じ名前の処理を、さまざまな書き方で作る。
  ...[
    "const l={};Object.defineProperty(l,'map',{value:()=>{if(ready)throw 1}});l.map()",
    "const mk=()=>({['map'](){if(ready)throw 1}});mk().map()",
    "const f=ready?()=>{throw 1}:()=>{};const mk=()=>({map:f});mk().map()",
    "const mk=f=>({map:f});mk(()=>{if(ready)throw 1}).map()",
    "const l={};l.map=()=>{if(ready)throw 1};l.map()",
  ].map(
    (body, i) =>
      [[[`標準と同じ名前を作る ${i}`, `${body};setPage('log')`]]] as const,
  ),
  [
    [
      [
        "自作の map へ渡した処理",
        "const o={x:'sea'};const h={map(g){g(o)}};h.map(q=>{q.x='log'});setPage(o.x)",
      ],
    ],
  ],
  [
    [
      [
        "標準の map へ渡した処理",
        "const o={x:'sea'};['a'].map(q=>q);setPage(o.x)",
        "certain",
      ],
    ],
  ],
  // 渡す値の途中で書き直す。
  [
    [
      [
        "後ろの引数での代入",
        "let x='sea';const go=y=>setPage(y);go(x,x='log')",
      ],
    ],
  ],
  [[["並びの中での代入", "let x='sea';setPage([x,x='log'][0])"]]],
  // 最上位の名前。
  [
    [["分けて受けた最上位の補助", "bad_(ready);setPage('log')"]],
    "const {bad_}={bad_:r=>{if(r)throw 1}}",
  ],
  [
    [["初めの値のない最上位の名前", "x_='log';setPage(x_)", /定義の外側の x_/]],
    "let x_",
  ],
  [
    [["補助が替える最上位の値", "put_();setPage(x_)", /書き換える/]],
    "let x_='sea'\nconst put_=()=>{x_='log'}",
  ],
  // 数でない数。
  [
    [
      [
        "足した数でない数",
        "const n=()=>Number(note)+1;if(n()===n())setPage('log');else setPage('sea')",
      ],
    ],
  ],
  [
    [
      [
        "標準の計算の数でない数",
        "const n=()=>Math.max(Number(note),1);if(n()===n())setPage('log');else setPage('sea')",
      ],
    ],
  ],
  // 最上位の名前は、最上位の宣言だけで決まる。
  [
    [
      [
        "最上位の並びと、別の処理の同じ名前の組",
        "const k='unshift';h_[k]('log');setPage(h_[0])",
        /h_ を書き換え得る/,
      ],
      ["同じ名前の組を作る処理", "const h_={run(){ask('x')}};h_.run()"],
    ],
    "const h_=['sea']",
  ],
  // 既定値・受け止めた失敗・後からの代入・中の引数も、外の同じ名前を隠す。
  [
    [["先の引数を呼ぶ既定値", "via_(()=>{if(ready)throw 1});setPage('log')"]],
    "const via_=(ask,b=ask())=>{}",
  ],
  [
    [
      [
        "渡した引数では、既定値を求めない",
        "via_(()=>{},1);setPage('log')",
        "certain",
      ],
    ],
    "const via_=(ask,b=ask())=>{}",
  ],
  [
    [
      [
        "受け止めた失敗を呼ぶ補助",
        "via_(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const via_=g=>{try{throw g}catch(ask){ask()}}",
  ],
  [
    [["中で替わる処理を呼ぶ補助", "if(ready)all_();setPage('log')"]],
    "const bad_=()=>{throw 1};const all_=()=>{let g=()=>{};g=bad_;g()}",
  ],
  [
    [["中の処理の引数が、外と同じ名前", "if(ready)all_();setPage('log')"]],
    "const bad_=()=>{throw 1};const all_=()=>{const k=ask=>{ask()};k(bad_)}",
  ],
  // 標準と同じ名前の処理は、どう作っても、標準とはみなさない。
  [
    [["自作の map 既定値", "mk().map(()=>{if(ready)throw 1});setPage('log')"]],
    "const mk=(f=g=>g())=>({map:f})",
  ],
  [
    [
      [
        "自作の map 分けて受けた引数",
        "mk().map(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const mk0=({f})=>({map:f}),mk=()=>mk0({f:g=>g()})",
  ],
  [
    [
      [
        "自作の map 残りの引数",
        "mk().map(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const mk0=(...f)=>({map:f[0]}),mk=()=>mk0(g=>g())",
  ],
  [
    [
      [
        "自作の map 別名の別名",
        "mk().map(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const f=g=>g(),h=f,mk=()=>({map:h})",
  ],
  [
    [
      [
        "自作の map 組の項目",
        "mk().map(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const h={f:g=>g()},mk=()=>({map:h.f})",
  ],
  [
    [
      [
        "自作の map 呼出しの結果",
        "mk().map(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const go=()=>g=>g(),mk=()=>({map:go()})",
  ],
  [
    [
      [
        "自作の map 文字の形の項目名",
        "mk().map(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const mk=()=>({[`map`](g){g()}})",
  ],
  [
    [
      [
        "自作の map 文字の形の代入",
        "mk().map(()=>{if(ready)throw 1});setPage('log')",
      ],
    ],
    "const mk=()=>{const l={};l[`map`]=g=>g();return l}",
  ],
  [
    [
      [
        "別の処理の、同じ名前の補助",
        "const mk=f=>({map:f});mk(g=>g()).map(()=>{if(ready)throw 1});setPage('log')",
      ],
      ["同じ名前の別の補助", "const mk=()=>1;ask(mk())"],
    ],
  ],
  // 標準の処理へ渡した組は、関数ではない。
  [
    [["組を渡す標準の処理", "via_();setPage('log')", "certain"]],
    "const bad_=()=>{throw 1};const other_=[bad_];const via_=()=>JSON.stringify({a:1})",
  ],
  // 値を求める途中の書直しは、先に求めた所へさかのぼらない。
  [[["宣言の途中の書直し", "let x='sea';const p=[x,x='log'];setPage(p[0])"]]],
  [
    [
      [
        "組の途中の書直し",
        "let x='sea';const p={a:x,b:(x='log')};setPage(p.a)",
      ],
    ],
  ],
  [[["代入の途中の書直し", "let x='sea';let p;p=[x,x='log'];setPage(p[0])"]]],
  [
    [
      [
        "選ぶ途中の書直し",
        "let x='sea';const p=x==='sea'&&(x='log')?x:'sea';setPage(p)",
      ],
    ],
  ],
  [
    [
      [
        "値を求めた後の書直し",
        "let x='sea';const p=[x];x='log';setPage(p[0])",
        "certain",
      ],
    ],
  ],
];
test("一つの判定だけが働く定義でも、見落とさず、確定にしない", async () => {
  const wrong = await Promise.all(
    alone.map(([bodies, head = ""], i) => wrongIn(bodies, head, `alone-${i}`)),
  );
  assert.deepEqual(wrong.flat(), []);
});
test("標準の処理を差し替える定義では、それを使い得る処理の理由を示し、確定にしない", async () => {
  // 定義は生成のときに動くので、生成が使わない処理だけを差し替える。本文は動かさない。
  for (const [i, head] of [
    "Array.prototype.other_=()=>true",
    "Object.assign(Array.prototype,{other_:()=>true})",
  ].entries()) {
    const flow = await flowIn(
        files([["含むか", "if(['sea'].includes('log'))setPage('log')"]], head),
        harbor,
        `patched-${i}`,
      ),
      moves = flow.moves.filter((m) => m.by.at.endsWith("/Body0/Container"));
    assert.ok(
      flow.unresolved.some((x) =>
        /body0 が使い得る、差し替えた標準の処理/.test(x.reason),
      ),
    );
    assert.ok(moves.every((m) => m.grade !== "certain"));
  }
});
test("値を返すだけの関数が、読むだけで動く処理を使えば、どこに書いても、場所を示して確定にしない", async () => {
  const id = scaled(0),
    lively = (x: string) => `{const o={get x(){return ${x}}};return o.x}`,
    /** 一か所ずつ書く。初めの値は、決まった値だけを書く状態で使う。 */
    places = {
      "text の初めの値": [
        "text:{type:'text',state:true,default:''}",
        `text:{type:'text',state:true,initial:()=>${lively("''")}}`,
      ],
      未保存の条件: [
        "when:({text}:Methods)=>!!text",
        `when:()=>${lively("true")}`,
      ],
      "Drop の再確認": [
        "{key:'K002',",
        `{key:'K002',still:()=>${lively("true")},`,
      ],
    } as const;
  for (const [i, [place, [from, to]]] of Object.entries(places).entries()) {
    const flow = await flowIn(
        change(withScreens(1), [[`${id}/definition.ts`, from, to]]),
        id,
        `answers-${i}`,
      ),
      dropped = flow.moves.filter(
        (m) => m.kind === "answer" && /Drop/.test(m.from),
      );
    assert.deepEqual(
      flow.unresolved.map((x) => x.reason),
      [`${place} の、読むか文字にするだけで動く処理`],
    );
    assert.ok(dropped.length);
    // 再確認が決まらなければ、同意した後に起きるかも決まらない。
    if (place === "Drop の再確認")
      assert.ok(
        dropped.every((m) => m.answer !== "confirm" || m.grade !== "certain"),
      );
  }
});
