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
import { change } from "../support/strings.ts";

after(clean);
/** 本文が使える名前。 */
const given = "setPage,ask,names,note,ready,afterUpdate";
/** 本文と、実際に動かしても読み切れないと認める理由。 */
type Body = readonly [name: string, body: string, unread?: RegExp];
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
  ["外側の並び", "if(kept.includes('a'))setPage('log')", /定義の外側の kept/],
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
];
const head = `const kept=['a'],held={x:''}
const fill=(o)=>{o.x='log'},keep=(x)=>{held.x=x}
const must_=(x)=>{if(x)throw Error('x')}
const conf_={x:'sea'},getConf=()=>conf_
const mendNote=(note)=>{note.x='log'},mendNames=({names})=>{names.x='log'},via=(ask,q)=>ask(q)
let lazy=(q)=>{};lazy=fill
`;
const files = (): Record<string, string> =>
  change(withFlow(), [
    [`${harbor}/definition.ts`, "let made=0\n", `let made=0\n${head}`],
    [
      `${harbor}/definition.ts`,
      " properties:{",
      " properties:{names:{type:'text[]',default:[]},note:{type:'text',default:''},ready:{type:'boolean',default:false},",
    ],
    [
      `${harbor}/definition.ts`,
      " methods:{",
      ` events:{ask:{args:['text'],returns:'text?'}},\n methods:{\n${bodies.map(([, body], i) => `  body${i}({${given}}:Methods){${body}},\n`).join("")}`,
    ],
    [
      `${harbor}/definition.ts`,
      "{id:'log',label:'日誌'}",
      "{id:'log',label:'日誌'},{id:'sea',label:'海'}",
    ],
    [
      `${harbor}/definition.ts`,
      " composition:{group:[",
      ` composition:{group:[\n${bodies.map((_, i) => `  {part:'Body${i}',of:'Knob.Primary',when:equals('page','map'),props:{onTap:event('body${i}')},children:[{value:'${i}'}]},\n`).join("")}`,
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
async function observed(body: string): Promise<readonly string[]> {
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
            };
          // 試験の中に書いた本文だけを動かす。
          try {
            new Function("args", `${head}const {${given}}=args;${body}`)(args);
          } catch {
            // 受けない失敗は、そこまでの書込みを残して終わる。
          }
          for (const f of later) f();
          await new Promise((ok) => setImmediate(ok));
          found.push(page);
        }
  return found;
}
test("実際に起きる切替を落とさず、いつも起きるとは限らない切替を確定にしない", async () => {
  const root = area("bodies"),
    at = area("bodies-out");
  writeDefinitions(root, files());
  const r = await run([
    join(import.meta.dirname, "../support/flow-of.ts"),
    join(root, "04_UI/Definitions"),
    quay,
    at,
  ]);
  assert.equal(r.code, 0, r.error);
  const flow = (
    JSON.parse(readFileSync(join(at, "flow.json"), "utf8")) as {
      book: FlowBook;
    }
  ).book.flows.find((x) => x.id === harbor) as Flow;
  const wrong: string[] = [];
  for (const [i, [name, body, unread]] of bodies.entries()) {
    const seen = await observed(body),
      moves = flow.moves.filter(
        (m) => m.kind !== "ask" && m.by.at.endsWith(`/Body${i}/Container`),
      ),
      pageOf = (to: string) => /="(\w+)"/.exec(to)?.[1] ?? to,
      doubts = flow.unresolved.filter((x) =>
        new RegExp(`\\b(?:body${i}|fill|keep) `).test(x.reason),
      );
    for (const to of new Set(seen))
      if (/^(?:log|sea)$/.test(to) && !moves.some((m) => pageOf(m.to) === to))
        if (!unread || !doubts.some((x) => unread.test(x.reason)))
          wrong.push(`${name}：${to} へ移るのに、示していない`);
    for (const m of moves) {
      const to = pageOf(m.to);
      if (m.grade === "certain" && !seen.every((x) => x === to))
        wrong.push(`${name}：いつも ${to} へ移るとは限らないのに、確定`);
      // 候補は、値を求めきれないことを示すので、起きない先を含んでよい。
      if (m.grade === "candidate" || unread) continue;
      if (m.grade !== "certain" && seen.every((x) => x === to))
        wrong.push(`${name}：いつも ${to} へ移るのに ${m.grade} ${m.when}`);
      if (!seen.includes(to))
        wrong.push(`${name}：${to} へは移らないのに ${m.grade} ${m.when}`);
    }
    if (!unread && doubts.length)
      wrong.push(`${name}：${doubts.map((x) => x.reason)}`);
  }
  assert.deepEqual(wrong, []);
});
