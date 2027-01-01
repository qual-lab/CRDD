/**
 * @packageDocumentation
 * @responsibility 名前も入力も違う架空の質感（Material）を、UI の定義と Shader だけで足し、面に描かれること、テーマの切替・寸法の変化・描けない環境で正しい姿になること、描画の資源が増え続けないことを、実際のブラウザーで確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope 質感の登録・解決・描画・基本面・資源の共有と解放
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { must } from "../../src/contracts/must.ts";
import { area, clean, generate } from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";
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
const at = "UI-000901/",
  tile = "CMP-000903/definition.ts",
  plate = "CMP-000905",
  base = `${at}Tokens/base.tokens.json`,
  theme = (id: string) => `${at}Brands/nova/Themes/${id}.tokens.json`,
  rgb = (r: number, g: number, b: number, alpha = 1) => ({
    colorSpace: "srgb",
    components: [r, g, b],
    alpha,
  }),
  /** 受け取った値を、そのまま色で返す。左下の画素だけを、向きの確認のために変える。 */
  frost = `precision highp float;
uniform vec2 uRaster, uSize;
uniform float uRadius, uDepth;
void main() {
  gl_FragColor = vec4(uDepth, uRadius / 51.0, uSize.y / uRaster.y / 2.0, 1.0);
  if (gl_FragCoord.x < 1.0 && gl_FragCoord.y < 1.0) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
}
`,
  grain = `precision mediump float;
uniform float uCoarse, uEven;
void main() { gl_FragColor = vec4(uCoarse / 10.0, uEven, 0.0, 0.5); }
`,
  registration = `materials:{
Frost:{parameters:{depth:{type:'number',required:true,min:0,max:1}},shaders:{haze:{target:'webgl',profile:'glsl-es-100',stage:'fragment',source:'Shaders/Frost.frag.glsl',uniforms:{uRaster:'geometry.rasterSize',uSize:'geometry.logicalSize',uRadius:'geometry.radius',uDepth:'parameters.depth'}}},techniques:[{requires:['backdropBlur'],passes:[{shader:'haze',output:'Overlay'}]}],fallback:{output:'BaseSurface',tokens:[attr('Background','Fill',solid('Base.Ground.Page.Color')),attr('Border','Fill',solid('Base.Ground.Ink.Color'))]}},
Grain:{parameters:{coarse:{type:'number',required:true},even:{type:'number',default:1}},shaders:{dots:{target:'webgl',profile:'glsl-es-100',stage:'fragment',source:'Shaders/rough/Grain.frag.glsl',uniforms:{uCoarse:'parameters.coarse',uEven:'parameters.even'}}},techniques:[{passes:[{shader:'dots',output:'Overlay'}]}],fallback:{output:'BaseSurface',tokens:[attr('Background','Fill',solid('Base.Ground.Page.Color'))]}}
}`;
// biome-ignore lint/suspicious/noExplicitAny: 試験用の JSON を書き換えるだけ
type Doc = Record<string, any>;
function edit(
  files: Record<string, string>,
  path: string,
  change: (doc: Doc) => void,
) {
  const doc = JSON.parse(must(files[path])) as Doc;
  change(doc);
  files[path] = JSON.stringify(doc);
}
function swap(
  files: Record<string, string>,
  path: string,
  a: string,
  b: string,
) {
  assert.equal(must(files[path]).split(a).length, 2, `${path} ${a}`);
  files[path] = must(files[path]).replace(a, b);
}
const value = (kind: string, parameters?: object) => ({
  $type: "material",
  $value: { kind, ...(parameters ? { parameters } : {}) },
});
/** 共通の役割は質感なし。eve は Frost、noon は Grain。どちらも、透ける塗りを使う。 */
function clad(): Record<string, string> {
  const files = minimal();
  files[`${at}definition.ts`] =
    `import {attr,solid,type UIDefinition} from '@crdd/design'\nexport default {id:'UI-000901',namespace:'${names.ui}',defaultBrand:'nova',conditions:{narrow:{basis:'viewport',maxWidth:500},coarse:{pointer:'coarse'}},${registration}} satisfies UIDefinition\n`;
  files[`${at}Shaders/Frost.frag.glsl`] = frost;
  files[`${at}Shaders/rough/Grain.frag.glsl`] = grain;
  edit(files, base, (d) => {
    d.Semantic.Base.Ground.Sheet.Material = {
      ...value("none"),
      $description: "札の面の質感",
      $extensions: { design: { change: "面の質感" } },
    };
  });
  edit(files, `${at}Brands/nova/brand.json`, (d) => {
    d.themes.eve = { name: "Eve" };
    d.themes.noon = { name: "Noon" };
  });
  edit(files, theme("dusk"), (d) => {
    d.Semantic.Components = {
      Board: {
        Primary: {
          Motion: {
            Target: { $type: "movement", $value: ["Opacity"] },
            Duration: { $type: "duration", $value: { value: 400, unit: "ms" } },
          },
        },
      },
    };
  });
  for (const [id, m] of [
    ["eve", value("Frost", { depth: 0.4 })],
    ["noon", value("Grain", { coarse: 5 })],
  ] as const) {
    files[theme(id)] = must(files[theme("dusk")]);
    edit(files, theme(id), (d) => {
      d.Semantic.Base.Ground.Sheet = {
        Color: { $type: "color", $value: rgb(0.1, 0.1, 0.3, 0.5) },
        Material: m,
      };
    });
  }
  // 札を受け継ぎ、動きを持ち、大きさを利用側が決める部品。塗りは、eve で層を持つ。
  Object.assign(
    files,
    partFiles({
      id: "CMP-000904",
      ui: "UI-000901",
      namespace: names.ui,
      key: "Board",
      definition: `{kind:'Components',owner:'Board',properties:{children:'slot?'},styles:{Primary:{extends:{from:'${names.tile}.Primary',parts:['Container','Background','Plane'],reason:'同じ面'},tokens:[attr('Motion','Target','Value.None'),attr('Motion','Duration','Value.0'),attr('Motion','Delay','Value.0'),attr('Motion','Easing','Value.Linear')]}},composition:{part:'Container',of:'@Region',children:[{value:bind('children')}]}}`,
      sample: { properties: { children: "板" } },
    }),
  );
  // 塗りの属性を持たず、配置の指定を選び分ける操作の面。
  Object.assign(
    files,
    partFiles({
      id: plate,
      ui: "UI-000901",
      namespace: names.ui,
      key: "Plate",
      before:
        "import {attr,bind,choose,event,type Definition} from '@crdd/design'\n",
      definition: `{kind:'Components',owner:'Plate',properties:{children:'slot?',wide:'boolean?'},events:{onPress:{optional:true}},styles:{Primary:{tokens:[attr('Plane','Material','Base.Ground.Sheet.Material')]}},composition:{part:'Container',of:'@Region',props:{role:'Button',onPress:event('onPress')},appearance:choose('wide',{Direction:'Horizontal'},{Direction:'Vertical'}),children:[{value:bind('children')}]}}`,
      sample: { properties: { children: "操作" } },
    }),
  );
  edit(files, theme("eve"), (d) => {
    d.Semantic.Components.Board.Primary.Background = {
      Fill: {
        $type: "fill",
        $value: [
          { kind: "solid", color: rgb(0, 0, 1, 0.5) },
          {
            kind: "linear",
            angle: 90,
            stops: [{ color: rgb(1, 0, 0) }, { color: rgb(0, 1, 0) }],
            size: {
              width: { value: 20, unit: "px" },
              height: { value: 30, unit: "px" },
            },
          },
        ],
      },
    };
  });
  swap(
    files,
    tile,
    "attr('Container','PaddingInline','Value.9px')",
    "attr('Plane','Material','Base.Ground.Sheet.Material'),attr('Container','PaddingInline','Value.9px')",
  );
  return files;
}
const key = names.tile,
  turning = `import {useState} from 'react'
import {${key}} from '@ui/${names.ui}/${key}'
import {Board} from '@ui/${names.ui}/Board'
import {Plate} from '@ui/${names.ui}/Plate'
function Turn(){const [n,set]=useState(0);return <><button id="turn" onClick={()=>set(n+1)}>{n}</button>{n!==3&&<div id="turned" style={{...box,width:n===1?260:n>3?300:200}}><${key}>順に変える</${key}></div>}</>}
const box={display:'grid',width:200,height:40}
export const Page=()=><>
<div id="one" style={box}><${key}>一</${key}></div>
<div id="two" style={box}><${key}>二</${key}></div>
<div id="none" style={box}><${key} appearance={{Plane:{Material:'None'}}}>なし</${key}></div>
<div id="board" style={box}><Board>板</Board></div>
<div id="plate" style={box}><Plate>操作</Plate></div>
<Turn/></>
`,
  /** 描画の回数と、作った WebGL の数を数える。 */
  counting = `window.seen={made:0,draws:0,gl:undefined,live:new Set()};
{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...a){const gl=get.apply(this,a);if(a[0]==='webgl'&&gl&&window.seen.gl!==gl){window.seen.made++;window.seen.gl=gl}return gl};
const draw=WebGLRenderingContext.prototype.drawArrays;WebGLRenderingContext.prototype.drawArrays=function(...a){window.seen.draws++;return draw.apply(this,a)};
const make=URL.createObjectURL,drop=URL.revokeObjectURL;URL.createObjectURL=x=>{const u=make.call(URL,x);window.seen.live.add(u);return u};URL.revokeObjectURL=u=>{window.seen.live.delete(u);drop.call(URL,u)}}`;
/** 層の並びのうち、描かないものを除く式。 */
const painted = (value: string) =>
  `(${value}.replace(/(^|, )none(?=,|$)/g,'').replace(/^, /,'')||'none')`;
type Seen = {
  route: string;
  kind: string | null;
  reason: string | null;
  image: string;
  color: string;
  origin: string;
};
describe("架空の定義の質感", { skip, concurrency: 2 }, () => {
  const browser = shareBrowser("material-profile");
  let placed: string;
  before(async () => {
    const root = area("material-view");
    writeDefinitions(root, clad());
    placed = await placedPage(root, "UI-000901", turning, "material-page");
  });
  after(async () => {
    await browser.close();
    clean();
  });
  const where = (id: string) => `#gallery #${id} .tile`,
    seen = (t: Tab, id: string) =>
      t.run<Seen>(
        `(()=>{const e=document.querySelector('${where(id)}'),s=getComputedStyle(e);return {route:e.dataset.material,kind:e.dataset.materialKind??null,reason:e.dataset.materialReason??null,image:${painted("s.backgroundImage")},color:s.backgroundColor,origin:s.backgroundOrigin}})()`,
      ),
    counts = (t: Tab) =>
      t.run<{ made: number; draws: number; live: number }>(
        "({made:window.seen.made,draws:window.seen.draws,live:window.seen.live.size})",
      ),
    route = (t: Tab, id: string, to: string, more = "true") =>
      t.until(
        `(e=>e.dataset.material==='${to}'&&${more})(document.querySelector('${where(id)}'))`,
      ),
    pick = async (t: Tab, id: string) => {
      await t.run(`window.pickTheme('${id}')`);
      await t.until(
        `document.querySelector('#gallery .system')?.dataset.mode==='${id}'`,
      );
    },
    opened = async (first: string, before = "") => {
      const t = await browser.tab();
      await t.inject(counting + before);
      await t.open(placed);
      await t.until("document.querySelector('#gallery #turn')");
      if (first !== "dusk") await pick(t, first);
      return t;
    },
    /** 敷いた画像の、中央と左下の画素。 */
    pixels = (t: Tab, id: string) =>
      t.run<number[][]>(
        `(async()=>{const u=getComputedStyle(document.querySelector('${where(id)}')).backgroundImage.match(/(?:blob|data):[^"]+/)[0],i=new Image();i.src=u;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);return [[i.width,i.height],[...g.getImageData(i.width>>1,i.height>>1,1,1).data],[...g.getImageData(0,i.height-1,1,1).data]]})()`,
      ),
    near = (a: readonly number[] | undefined, b: readonly number[]) =>
      assert.ok(
        a?.length === b.length &&
          a.every((x, i) => Math.abs(x - must(b[i])) <= 2),
        `${a} ≠ ${b}`,
      ),
    quiet = (t: Tab) => assert.deepEqual([t.errors, t.requests], [[], []]);
  test("質感なしのテーマでは、層も WebGL も作らない", async () => {
    const t = await opened("dusk"),
      s = await seen(t, "one");
    assert.deepEqual(
      [s.route, s.kind, s.reason, s.image, s.color],
      ["None", null, null, "none", "color(srgb 0.1 0.1 0.3)"],
    );
    assert.deepEqual(await counts(t), { made: 0, draws: 0, live: 0 });
    quiet(t);
    await t.close();
  });
  test("登録した値と形を Shader へ渡し、塗りの上へ敷き、同じ面は一枚を分け合う", async () => {
    const t = await opened("eve");
    for (const id of ["one", "two", "turned"]) await route(t, id, "Overlay");
    const s = await seen(t, "one");
    assert.match(s.image, /^url\("(?:blob|data):/);
    assert.equal(s.kind, "Frost");
    assert.equal(s.color, "color(srgb 0.1 0.1 0.3 / 0.5)");
    assert.equal(s.image, (await seen(t, "two")).image);
    const [size, middle, corner] = await pixels(t, "one");
    assert.deepEqual(size, [200, 40]);
    near(middle, [102, 0, 128, 255]);
    // 座標の原点は左下。
    near(corner, [0, 0, 0, 255]);
    // その場で描いた画像は URL の中に持ち、後で手放す資源を作らない。
    assert.deepEqual(await counts(t), { made: 1, draws: 1, live: 0 });
    // 使う場所の解除は、その面だけに効く。
    const none = await seen(t, "none");
    assert.deepEqual([none.route, none.image], ["None", "none"]);
    quiet(t);
    await t.close();
  });
  test("新しく現れた面は、質感のない姿を一度も見せない", async () => {
    const t = await opened("eve");
    const turn = (n: number) =>
      t.run(
        `(async()=>{document.querySelector('#gallery #turn').click();while(document.querySelector('#gallery #turn').textContent!=='${n}')await 0})()`,
      );
    for (const n of [1, 2, 3]) await turn(n);
    // 描く前に呼ばれる処理で、一つ前の描画に出ていた面を見る。
    await t.run(
      "(()=>{window.bare=[];let was;const look=()=>{if(was?.isConnected)window.bare.push(was.dataset.material);was=document.querySelector('#gallery #turned .tile');requestAnimationFrame(look)};requestAnimationFrame(look)})()",
    );
    await turn(4);
    await t.until("window.bare.length>5");
    assert.deepEqual(
      [...new Set(await t.run<string[]>("window.bare"))],
      ["Overlay"],
    );
    quiet(t);
    await t.close();
  });
  test("名前も入力も違う、もう一つの質感を、同じ仕組みで描く", async () => {
    const t = await opened("noon");
    await route(t, "one", "Overlay", "e.dataset.materialKind==='Grain'");
    near((await pixels(t, "one"))[1], [128, 255, 0, 128]);
    quiet(t);
    await t.close();
  });
  test("塗りの属性を持たない面にも、層を敷く", async () => {
    const t = await opened("eve"),
      at = "document.querySelector('#gallery #plate button')";
    await t.until(`${at}.dataset.material==='Overlay'`);
    assert.match(
      await t.run<string>(painted(`getComputedStyle(${at}).backgroundImage`)),
      /^url\("(?:blob|data):/,
    );
    await pick(t, "dusk");
    await t.until(`${at}.dataset.material==='None'`);
    assert.equal(
      await t.run(painted(`getComputedStyle(${at}).backgroundImage`)),
      "none",
    );
    quiet(t);
    await t.close();
  });
  test("質感を使わないテーマの塗りは、基本面に選ばれていても透けてよい", async () => {
    const files = clad(),
      root = area("material-unused");
    edit(files, theme("dusk"), (d) => {
      d.Semantic.Base.Ground.Page = {
        Color: { $type: "color", $value: rgb(0, 0, 0, 0.9) },
      };
    });
    writeDefinitions(root, files);
    const made = await generate(root);
    assert.equal(made.code, 0, made.error);
  });
  test("テーマを続けて切り替えても、最後のテーマの姿になり、層と WebGL が増えない", async () => {
    const t = await opened("dusk");
    for (let i = 0; i < 12; i++)
      await pick(t, must(["eve", "noon", "dusk"][i % 3]));
    await route(t, "one", "None");
    assert.equal((await seen(t, "one")).image, "none");
    await pick(t, "eve");
    await route(t, "one", "Overlay", "e.dataset.materialKind==='Frost'");
    near((await pixels(t, "one"))[1], [102, 0, 128, 255]);
    const n = await counts(t);
    assert.equal(n.made, 1);
    assert.ok(n.live <= 2 && n.draws <= 3, JSON.stringify(n));
    quiet(t);
    await t.close();
  });
  test("大きさが変わったときだけ描き直し、スクロールと静止では描かず、手が空いた WebGL を手放す", async () => {
    const t = await opened("eve");
    await route(t, "turned", "Overlay");
    const first = await counts(t);
    await t.run("document.querySelector('#gallery #turn').click()");
    await t.until(
      `getComputedStyle(document.querySelector('${where("turned")}')).backgroundImage!==getComputedStyle(document.querySelector('${where("one")}')).backgroundImage`,
    );
    assert.deepEqual((await pixels(t, "turned"))[0], [260, 40]);
    const second = await counts(t);
    assert.equal(second.draws, first.draws + 1);
    await t.run(
      "(async()=>{document.body.style.height='4000px';for(let i=0;i<10;i++){scrollTo(0,i*50);await new Promise(requestAnimationFrame)}})()",
    );
    assert.deepEqual(await counts(t), second);
    await t.until("window.seen.gl.isContextLost()");
    // 手放した後も、敷いた層は残る。
    assert.equal((await seen(t, "one")).route, "Overlay");
    near((await pixels(t, "one"))[1], [102, 0, 128, 255]);
    quiet(t);
    await t.close();
  });
  for (const [name, code, reason] of [
    [
      "WebGL を使えない",
      "{window.asked=0;const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl'?(window.asked++,null):get.call(this,k,...a)}}",
      "webgl",
    ],
    [
      "背後のぼかしを使えない",
      "{const has=CSS.supports;CSS.supports=(...a)=>!String(a[0]).includes('backdrop')&&has.apply(CSS,a)}",
      "ability",
    ],
    [
      "透けない表示を選んでいる",
      "{const ask=window.matchMedia;window.matchMedia=q=>q.includes('reduced-transparency')?ask.call(window,'all'):ask.call(window,q)}",
      "plain",
    ],
  ] as const)
    test(`描けないとき（${name}）は、不透明な基本面にし、選んだテーマは変えない`, async () => {
      const t = await opened("eve", code);
      await route(t, "one", "Base");
      const s = await seen(t, "one");
      assert.deepEqual(
        [s.reason, s.kind, s.color],
        [reason, "Frost", "rgb(0, 0, 0)"],
      );
      // 部品自身の塗りは、不透明な色の上に残る。
      assert.match(
        s.image,
        /^linear-gradient\(color\(srgb 0\.1 0\.1 0\.3 \/ 0\.5\)/,
      );
      await t.run("document.querySelector('#gallery #turn').click()");
      await route(t, "turned", "Base");
      // 作れない環境では、面が増えても試し直さない。
      if (reason === "webgl") assert.equal(await t.run("window.asked"), 1);
      assert.equal(
        await t.run("document.querySelector('#gallery .system').dataset.mode"),
        "eve",
      );
      await pick(t, "dusk");
      await route(t, "one", "None");
      assert.equal((await seen(t, "one")).color, "color(srgb 0.1 0.1 0.3)");
      quiet(t);
      await t.close();
    });
  test("隠れた面は層を手放し、現れたときに、いまのテーマで敷き直す", async () => {
    const t = await opened("eve");
    await route(t, "two", "Overlay");
    await t.run("document.querySelector('#gallery #two').style.display='none'");
    await route(t, "two", "None");
    // 質感を替えずに、層を手放し、敷き直すことを見る。面の大きさで、敷く場所は二通りある。
    const layer = () =>
      t.run<string>(
        `(s=>s.getPropertyValue('--material-layer')+s.borderImageSource)(document.querySelector('${where("two")}').style)`,
      );
    assert.equal(await layer(), "");
    await t.run("document.querySelector('#gallery #two').style.display=''");
    await route(t, "two", "Overlay");
    assert.notEqual(await layer(), "");
    await t.run("document.querySelector('#gallery #two').style.display='none'");
    await route(t, "two", "None");
    await pick(t, "dusk");
    await t.run("document.querySelector('#gallery #two').style.display=''");
    assert.equal(await layer(), "");
    await route(t, "two", "None");
    await pick(t, "eve");
    await route(t, "two", "Overlay");
    quiet(t);
    await t.close();
  });
  test("大きすぎる面は基本面にし、ほかの面は描く", async () => {
    const t = await opened("eve");
    await t.run("document.querySelector('#gallery #two').style.width='9000px'");
    await route(t, "two", "Base", "e.dataset.materialReason==='limit'");
    assert.equal((await seen(t, "one")).route, "Overlay");
    quiet(t);
    await t.close();
  });
  test("組み立てられない Shader は基本面にし、登録の場所を一度だけ示す", async () => {
    const t = await opened(
      "eve",
      "{const put=WebGLRenderingContext.prototype.shaderSource;WebGLRenderingContext.prototype.shaderSource=function(s,x){put.call(this,s,x.includes('uDepth')?x+'!':x)}}",
    );
    await route(t, "one", "Base", "e.dataset.materialReason==='shader'");
    await t.run("document.querySelector('#gallery #turn').click()");
    await route(t, "turned", "Base");
    await t.until("window.seen.gl.isContextLost()");
    await t.run("document.querySelector('#gallery #turn').click()");
    await route(t, "turned", "Base");
    assert.equal(t.errors.length, 1);
    assert.match(must(t.errors[0]), /Frost\.haze.*Frost\.frag\.glsl/);
    await t.close();
  });
  test("描いている途中で WebGL を失うと基本面にし、戻ると描き直す", async () => {
    const t = await opened("eve");
    await route(t, "one", "Overlay");
    await t.run(
      "window.ext=window.seen.gl.getExtension('WEBGL_lose_context');window.ext.loseContext()",
    );
    // 描き終えた層は残り、新しく要る層だけが基本面になる。
    await t.run("document.querySelector('#gallery #turn').click()");
    await route(t, "turned", "Base", "e.dataset.materialReason==='lost'");
    assert.equal((await seen(t, "one")).route, "Overlay");
    await t.run("window.ext.restoreContext()");
    await route(t, "turned", "Overlay");
    quiet(t);
    await t.close();
  });
  test("面がなくなると、使う所のない層だけを、上限まで取り置く", async () => {
    const t = await opened("eve");
    await route(t, "turned", "Overlay");
    for (let i = 0; i < 3; i++)
      await t.run("document.querySelector('#gallery #turn').click()");
    await t.until("!document.querySelector('#gallery #turned')");
    const n = await counts(t);
    assert.ok(n.live <= 2, JSON.stringify(n));
    await route(t, "one", "Overlay");
    quiet(t);
    await t.close();
  });
  test("閲覧画面が、質感の値・登録元・経路・理由・描いた回数を示し、背後の模様で見比べられる", async () => {
    const root = area("material-viewer");
    writeDefinitions(root, clad());
    const made = await generate(root);
    assert.equal(made.code, 0, made.error);
    const t = await browser.tab();
    await t.open(
      join(
        root,
        `04_UI/Design_System/Products/${names.ui}/Components/${names.tile}/index.html`,
      ),
    );
    const note = (text: string) =>
      t.until(
        `(e=>e&&${JSON.stringify(text.split("|"))}.every(x=>e.innerText.includes(x)))(document.querySelector('.material-note'))`,
      );
    await note("質感なし・1 面");
    await t.run(
      `(s=>{s.value='eve';s.dispatchEvent(new Event('change',{bubbles:true}))})(document.querySelector('[aria-label="テーマ"]'))`,
    );
    await note(
      "Frost depth 0.4|反射層を重ねる|UI-000901 Shaders/Frost.frag.glsl|描いた回数",
    );
    // 値を決める役割は、Tokens の章が示す。
    await t.run(
      "document.querySelector('#tokens [aria-label=全展開]').click()",
    );
    await t.until(
      "(b=>b&&(b.click(),true))(document.querySelector('#tokens [aria-label$=\"Plane/Material eve の参照経路\"]'))",
    );
    await t.until(
      "document.querySelector('#tokens').textContent.includes('Semantic/Base/Ground/Sheet/Material')",
    );
    // 置き方が決まるまでの描き直しがあるため、回数は、落ち着いた後の増え方だけを見る。
    const drawn = () =>
      t.run<number>(
        "Number(/描いた回数 (\\d+)/.exec(document.querySelector('.material-note').innerText)?.[1])",
      );
    await t.run(
      `new Promise((done)=>{let last='';const look=()=>{const now=document.querySelector('.material-note').innerText;if(now===last)done(true);else{last=now;setTimeout(look,500)}};look()})`,
    );
    const count = await drawn();
    assert.ok(count >= 1);
    const behind = () =>
        t.run<string>(
          "getComputedStyle(document.querySelector('#preview .plinth')).backgroundImage",
        ),
      layer =
        "getComputedStyle(document.querySelector('#preview [data-material]')).backgroundImage",
      before = await t.run(layer);
    assert.equal(await behind(), "none");
    await t.run("document.querySelector('.material-note input').click()");
    await t.until("document.querySelector('[data-behind]')");
    assert.match(await behind(), /^repeating-linear-gradient/);
    // 背後が替わっても、質感は描き直さない。
    assert.equal(await t.run(layer), before);
    assert.equal(await drawn(), count);
    quiet(t);
    await t.close();
  });
  for (const calm of [false, true])
    test(`受け継いだ面は、動き${calm ? "を減らす設定" : ""}があっても切り替わり、層のある塗りの上へ敷く`, async () => {
      const t = await browser.tab();
      await t.inject(counting);
      if (calm) await t.calm(true);
      await t.open(placed);
      await t.until("document.querySelector('#gallery #turn')");
      const board = (to: string, more = "true") =>
          t.until(
            `(e=>e.dataset.material==='${to}'&&${more})(document.querySelector('#gallery #board .board'))`,
          ),
        look = () =>
          t.run<string[]>(
            "(s=>[s.backgroundImage,s.backgroundSize,s.backgroundPosition,s.backgroundRepeat,s.backgroundOrigin,s.transitionProperty])(getComputedStyle(document.querySelector('#gallery #board .board')))",
          );
      await board("None");
      await pick(t, "eve");
      await board("Overlay");
      const [image, size, position, repeat, origin, moving] = await look();
      assert.match(
        must(image),
        /^url\("(?:blob|data):[^"]+"\), linear-gradient\(90deg/,
      );
      assert.deepEqual(
        [size, position, repeat, origin],
        [
          "100% 100%, 20px 30px, auto",
          "0% 0%, 0% 0%, 0% 0%",
          "no-repeat, repeat, repeat",
          "border-box, padding-box, padding-box",
        ],
      );
      // 質感の値と線の色の変化を知らせる分が、部品自身の動きの前に並ぶ。
      assert.equal(
        moving,
        calm ? "--material, border-color" : "--material, border-color, opacity",
      );
      // 途中で何度切り替えても、最後のテーマの姿で落ち着く。
      for (const id of ["noon", "dusk", "noon"]) await pick(t, id);
      await board("Overlay", "e.dataset.materialKind==='Grain'");
      await pick(t, "dusk");
      await board("None");
      assert.match(must((await look())[0]), /^none(, none)*$/);
      quiet(t);
      await t.close();
    });
  test("四隅の角丸が揃わない面は、登録の前提と違うため基本面にする", async () => {
    const t = await opened("eve");
    await route(t, "one", "Overlay");
    await t.run(
      `document.querySelector('${where("one")}').style.borderTopLeftRadius='9px';dispatchEvent(new Event('resize'))`,
    );
    await route(t, "one", "Base", "e.dataset.materialReason==='shape'");
    assert.equal((await seen(t, "two")).route, "Overlay");
    quiet(t);
    await t.close();
  });
});
describe("九つに分けて伸ばす質感", { skip }, () => {
  const browser = shareBrowser("material-sliced");
  let placed: string;
  before(async () => {
    const root = area("material-sliced"),
      files = clad();
    swap(
      files,
      `${at}definition.ts`,
      "{shader:'haze',output:'Overlay'}",
      "{shader:'haze',output:'Overlay',resize:{mode:'NineSlice',referenceSize:{width:120,height:80},inset:{from:'geometry.radius',offset:3},minimumSize:{width:150,height:30}}}",
    );
    writeDefinitions(root, files);
    placed = await placedPage(root, "UI-000901", turning, "sliced-page");
  });
  after(async () => {
    await browser.close();
    clean();
  });
  type Look = {
    route: string;
    layer: string;
    image: string;
    slice: string;
    width: string;
    radius: number;
  };
  const face = (id: string) =>
      `document.querySelector('#gallery #${id} .tile')`,
    look = (t: Tab, id: string) =>
      t.run<Look>(
        `(s=>({route:${face(id)}.dataset.material,layer:${painted("s.backgroundImage")},image:s.borderImageSource,slice:s.borderImageSlice,width:s.borderImageWidth,radius:parseFloat(s.borderTopLeftRadius)}))(getComputedStyle(${face(id)}))`,
      ),
    draws = (t: Tab) => t.run<number>("window.seen.draws"),
    /** 伸ばして敷いている間は border-image、面の大きさのまま敷いている間は背景だけを使う。 */
    until = (t: Tab, id: string, way: "伸ばす" | "そのまま") =>
      t.until(
        `(s=>s.borderImageSource.startsWith('url')===${way === "伸ばす"}&&/(blob|data):/.test(s.backgroundImage)===${way === "そのまま"})(getComputedStyle(${face(id)}))`,
      ),
    sized = (t: Tab, source: string) =>
      t.run<number[]>(
        `(async()=>{const i=new Image();i.src=${JSON.stringify(source)}.match(/(?:blob|data):[^"]+/)[0];await i.decode();return [i.width,i.height]})()`,
      ),
    opened = async (before = "") => {
      const t = await browser.tab();
      await t.inject(counting + before);
      await t.open(placed);
      await t.until("document.querySelector('#gallery #turn')");
      await t.run("window.pickTheme('eve')");
      return t;
    },
    quiet = (t: Tab) => assert.deepEqual([t.errors, t.requests], [[], []]);
  test("基準の大きさの一枚を、四隅を保って伸ばし、大きさが変わっても描き直さない", async () => {
    const t = await opened();
    for (const id of ["one", "two", "turned"]) await until(t, id, "伸ばす");
    const one = await look(t, "one"),
      corner = one.radius + 3;
    assert.equal(one.route, "Overlay");
    assert.deepEqual(await sized(t, one.image), [120, 80]);
    assert.match(one.slice, / fill$/);
    const cut = one.slice.match(/[\d.]+(?=%)/g)?.map(Number);
    assert.ok(
      Math.abs(must(cut?.[0]) - (corner / 80) * 100) < 0.01 &&
        Math.abs(must(cut?.[1]) - (corner / 120) * 100) < 0.01,
      one.slice,
    );
    assert.equal(one.width, `${corner}px`);
    const turned = await look(t, "turned"),
      n = await draws(t);
    assert.equal(turned.image, one.image);
    await t.run("document.querySelector('#gallery #turn').click()");
    await t.until(`${face("turned")}.offsetWidth===260`);
    for (let w = 200; w < 260; w += 3)
      await t.run(
        `(async()=>{document.querySelector('#gallery #one').style.width='${w}px';await new Promise(requestAnimationFrame)})()`,
      );
    assert.equal((await look(t, "turned")).image, one.image);
    assert.equal((await look(t, "one")).image, one.image);
    assert.equal(await draws(t), n);
    quiet(t);
    await t.close();
  });
  test("最小の大きさを下回る面は、面の大きさで描き、戻ると伸ばす", async () => {
    const t = await opened();
    await until(t, "one", "伸ばす");
    await t.run("document.querySelector('#gallery #one').style.width='140px'");
    await until(t, "one", "そのまま");
    assert.deepEqual(await sized(t, (await look(t, "one")).layer), [140, 40]);
    await t.run("document.querySelector('#gallery #one').style.width='200px'");
    await until(t, "one", "伸ばす");
    quiet(t);
    await t.close();
  });
  test("線を描く面は、線を残して面の大きさで描き、線が消えると伸ばす", async () => {
    const t = await opened();
    await until(t, "one", "伸ばす");
    // 大きさも質感の値も変わらず、線の色だけが変わる。
    await t.run(
      `(s=>{s.borderStyle='solid';s.borderWidth='2px';s.borderColor='transparent'})(${face("one")}.style)`,
    );
    await until(t, "one", "伸ばす");
    await t.run(`${face("one")}.style.borderColor='rgb(255, 0, 0)'`);
    await until(t, "one", "そのまま");
    await t.run(`${face("one")}.style.borderColor='transparent'`);
    await until(t, "one", "伸ばす");
    quiet(t);
    await t.close();
  });
  test("テーマを替えると外し、戻すと敷き直す", async () => {
    const t = await opened();
    await until(t, "one", "伸ばす");
    await t.run("window.pickTheme('dusk')");
    await t.until(`${face("one")}.dataset.material==='None'`);
    const off = await look(t, "one");
    assert.deepEqual([off.image, off.layer], ["none", "none"]);
    // 伸ばさない質感へ替えると、前の画像を残さない。
    await t.run("window.pickTheme('noon')");
    await until(t, "one", "そのまま");
    await t.run("window.pickTheme('eve')");
    await until(t, "one", "伸ばす");
    quiet(t);
    await t.close();
  });
  test("同時に現れた面は、大きいものから描く", async () => {
    const t = await opened(
      ";window.order=[];{const draw=WebGLRenderingContext.prototype.drawArrays;WebGLRenderingContext.prototype.drawArrays=function(...a){window.order.push(this.canvas.width);return draw.apply(this,a)}}",
    );
    await until(t, "one", "伸ばす");
    await t.run(
      "(()=>{window.order.length=0;const at=id=>document.querySelector('#gallery #'+id).style;at('two').width='90px';at('one').width='140px';at('turned').width='110px'})()",
    );
    for (const id of ["one", "two", "turned"]) await until(t, id, "そのまま");
    assert.deepEqual(await t.run("window.order"), [140, 110, 90]);
    quiet(t);
    await t.close();
  });
  test("画像ができる前に大きさが変わり続けても、途中の大きさは描かない", async () => {
    // 伸ばさない質感（noon）で、画像にする処理だけを遅らせる。
    const t = await opened(
      ";{const make=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(f,...a){make.call(this,b=>setTimeout(f,window.slow??0,b),...a)};if(window.OffscreenCanvas){const to=OffscreenCanvas.prototype.convertToBlob;OffscreenCanvas.prototype.convertToBlob=async function(...a){const b=await to.apply(this,a);await new Promise(r=>setTimeout(r,window.slow??0));return b}}}",
    );
    await t.run("window.pickTheme('noon')");
    await until(t, "one", "そのまま");
    const n = await draws(t);
    await t.run(
      "(async()=>{window.slow=400;const s=document.querySelector('#gallery #one').style;for(let w=201;w<=220;w++){s.width=w+'px';await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)}})()",
    );
    await t.until(
      `(async()=>{const u=getComputedStyle(${face("one")}).backgroundImage.match(/(?:blob|data):[^"]+/);if(!u)return false;const i=new Image();i.src=u[0];await i.decode();return i.width===220})()`,
    );
    const more = (await draws(t)) - n;
    assert.ok(more >= 1 && more <= 6, `${more}`);
    quiet(t);
    await t.close();
  });
});
describe("質感の誤り", { concurrency: 3 }, () => {
  after(clean);
  const builderNames = /Frost|Grain/;
  test("足した質感の名前を、本体のどこにも書いていない", () => {
    const src = join(dirname(import.meta.dirname), "../src");
    for (const f of [
      "contracts/materials.ts",
      "registry/materials.ts",
      "renderers/web/material/index.tsx",
      "renderers/web/material/layers.ts",
      "renderers/web/stylesheet.ts",
      "renderers/web/bindings.ts",
    ])
      assert.doesNotMatch(readFileSync(join(src, f), "utf8"), builderNames, f);
  });
  for (const [name, change, reason] of [
    [
      "unknown",
      (f) =>
        edit(f, theme("eve"), (d) => {
          d.Semantic.Base.Ground.Sheet.Material = value("Fog");
        }),
      /登録のない質感 Fog.*eve/,
    ],
    [
      "range",
      (f) =>
        edit(f, theme("eve"), (d) => {
          d.Semantic.Base.Ground.Sheet.Material = value("Frost", { depth: 2 });
        }),
      /Frost の depth が範囲外 2.*eve/,
    ],
    [
      "lacking",
      (f) =>
        edit(f, theme("eve"), (d) => {
          d.Semantic.Base.Ground.Sheet.Material = value("Frost");
        }),
      /Frost の depth がない.*eve/,
    ],
    [
      "clear-base",
      (f) =>
        edit(f, theme("eve"), (d) => {
          d.Semantic.Base.Ground.Page = {
            Color: { $type: "color", $value: rgb(0, 0, 0, 0.9) },
          };
        }),
      /基本面の塗りが透ける UI-000901 Frost.*eve/,
    ],
    [
      "file",
      (f) => {
        delete f[`${at}Shaders/Frost.frag.glsl`];
      },
      /Frost\.haze ファイルがない Shaders\/Frost/,
    ],
    [
      "outside",
      (f) =>
        swap(
          f,
          `${at}definition.ts`,
          "'Shaders/Frost.frag.glsl'",
          "'Shaders/../../CMP-000903/definition.ts'",
        ),
      /Shaders\/ の外を指す/,
    ],
    [
      "spare",
      (f) => {
        f[`${at}Shaders/Old.frag.glsl`] = grain;
      },
      /登録のない Shader UI-000901 Shaders\/Old/,
    ],
    [
      "uniform",
      (f) => {
        f[`${at}Shaders/Frost.frag.glsl`] = frost.replace(
          "uniform float uRadius",
          "uniform float uTime,uRadius",
        );
      },
      /値を渡していない uniform uTime/,
    ],
    [
      "part",
      (f) =>
        swap(f, tile, "attr('Plane','Material'", "attr('Container','Material'"),
      /面（Plane）だけが持てる Tile:Container/,
    ],
    [
      "branch",
      (f) =>
        swap(
          f,
          `${plate}/definition.ts`,
          "{Direction:'Vertical'}",
          "{Direction:'Vertical',Fill:'Current'}",
        ),
      /塗りか模様を直に書いている Plate/,
    ],
    [
      "same-name",
      (f) => {
        f["UI-000902/definition.ts"] = must(f[`${at}definition.ts`])
          .replace("id:'UI-000901'", "id:'UI-000902'")
          .replace(
            `namespace:'${names.ui}'`,
            "namespace:'Next',inherits:'UI-000901'",
          )
          .replace(/defaultBrand:'nova',conditions:\{.*?\}\},?/, "");
        f["UI-000902/ui_definition.md"] = "# UI-000902 Next\n";
        for (const x of ["Frost.frag.glsl", "rough/Grain.frag.glsl"])
          f[`UI-000902/Shaders/${x}`] = must(f[`${at}Shaders/${x}`]);
      },
      /質感の登録の重複 Frost：UI-000901・UI-000902/,
    ],
  ] as [string, (f: Record<string, string>) => void, RegExp][])
    test(`質感の誤り ${name} を止める`, async () => {
      const files = clad(),
        root = area(`material-${name}`);
      change(files);
      writeDefinitions(root, files);
      const r = await generate(root);
      assert.equal(r.code, 1, name);
      assert.match(r.error, reason);
    });
});
