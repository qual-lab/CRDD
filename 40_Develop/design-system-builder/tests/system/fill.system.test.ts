/**
 * @packageDocumentation
 * @responsibility 架空の定義と JSON のテーマだけで、一色・線状・放射状・複数の層の塗りが描かれ、上書き・解除・テーマの切替の後に前の層が残らないことを、実際のブラウザーで確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope 塗り（Fill）の参照・上書き・テーマの切替と、描けない場所の知らせ
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { join } from "node:path";
import { must } from "../../src/contracts/must.ts";
import { area, clean, generate } from "../support/area.ts";
import {
  browserPath,
  launch,
  type Browser,
  type Tab,
} from "../support/browser.ts";
import { minimal, names, writeDefinitions } from "../support/minimal.ts";
import { placedPage } from "../support/page.ts";
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
const at = "UI-000901/",
  tile = "CMP-000903/",
  px = (value: number) => ({ value, unit: "px" }),
  pc = (value: number) => ({ value, unit: "%" }),
  rgb = (r: number, g: number, b: number, alpha = 1) => ({
    colorSpace: "srgb",
    components: [r, g, b],
    alpha,
  }),
  veil = "{Semantic.Base.Ground.Veil.Color}",
  sheet = "{Semantic.Base.Ground.Sheet.Color}",
  /** 下から、一色・線状・放射状。 */
  layers: unknown[] = [
    { kind: "solid", color: sheet },
    {
      kind: "linear",
      angle: 90,
      stops: [
        { color: { opacity: [veil, 50] }, position: px(1) },
        { color: rgb(0, 0, 0, 0), position: px(1) },
      ],
      size: { width: px(20), height: px(30) },
    },
    {
      kind: "radial",
      shape: "circle",
      center: { x: pc(50), y: pc(0) },
      radius: "auto",
      stops: [{ color: veil }, { color: rgb(0, 0, 0, 0), position: pc(60) }],
      repeat: "none",
    },
  ];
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
/** 役割に塗りを2つ足し、層を持つテーマ eve を JSON だけで足す。veiled は、eve の Veil の塗り。 */
function filled(veiled: unknown = layers): Record<string, string> {
  const files = minimal(),
    theme = (id: string) => `${at}Brands/nova/Themes/${id}.tokens.json`,
    role = (type: string, value: unknown) => ({
      $type: type,
      $value: value,
      $description: "試験の幕",
      $extensions: { design: { change: "試験の下地" } },
    });
  edit(files, `${at}Tokens/base.tokens.json`, (d) => {
    d.Semantic.Base.Ground.Veil = {
      Color: role("color", rgb(0, 1, 0)),
      Fill: role("fill", [{ kind: "solid", color: veil }]),
    };
  });
  edit(files, `${at}Brands/nova/brand.json`, (d) => {
    d.themes.eve = { name: "Eve" };
  });
  files[theme("eve")] = must(files[theme("dusk")]);
  edit(files, theme("eve"), (d) => {
    d.Semantic.Base.Ground.Veil = { Fill: { $value: veiled, $type: "fill" } };
  });
  return files;
}
/** 札の塗りの上書きの例を並べるページ。 */
const key = names.tile,
  turning = `import {solid} from '@crdd/design/web'
import {useState} from 'react'
import {${key}} from '@ui/${names.ui}/${key}'
const steps=[undefined,'Semantic.Base.Ground.Veil.Fill',solid('Semantic.Base.Ground.Ink.Color'),'None',undefined] as const
function Turn(){const [n,set]=useState(0);return <><button id="turn" onClick={()=>set(n+1)}>{n}</button><div id="turned"><${key} appearance={{Background:{Fill:steps[n]}}}>順に変える</${key}></div></>}
export const Page=()=><>
<div id="plain"><${key}>既定</${key}></div>
<div id="one"><${key} appearance={{Background:{Fill:solid('Semantic.Base.Ground.Ink.Color')}}}>一色<${key}>内側の既定</${key}></${key}></div>
<div id="none"><${key} appearance={{Background:{Fill:'None'}}}>なし</${key}></div>
<div id="word"><${key} appearance={{Caption:{Fill:'Semantic.Base.Ground.Veil.Fill'}}}>文字</${key}></div>
<Turn/></>
`;
/** 札の既定の塗りを幕の役割にする。 */
function shown(): Record<string, string> {
  const files = filled(),
    definition = `${tile}definition.ts`;
  files[definition] = must(files[definition]).replace(
    "attr('Background','Fill',solid('Base.Ground.Sheet.Color'))",
    "attr('Background','Fill','Base.Ground.Veil.Fill')",
  );
  assert.match(must(files[definition]), /Base\.Ground\.Veil\.Fill/);
  return files;
}
type Seen = {
  color: string;
  image: string;
  size: string;
  position: string;
  repeat: string;
};
const flat = {
    image: "none",
    size: "auto",
    position: "0% 0%",
    repeat: "repeat",
  },
  green = "rgb(0, 255, 0)";
describe("架空の定義の塗り", { skip, concurrency: 2 }, () => {
  let browser: Browser, placed: string;
  before(async () => {
    const root = area("fill-view");
    writeDefinitions(root, shown());
    const done = await Promise.allSettled([
      launch(join(area("fill-profile"), "p")).then((b) => {
        browser = b;
      }),
      placedPage(root, "UI-000901", turning, "fill-page").then((x) => {
        placed = x;
      }),
    ]);
    for (const d of done) if (d.status === "rejected") throw d.reason;
  });
  after(async () => {
    await browser?.close();
    clean();
  });
  const seen = (t: Tab, where: string) =>
      t.run<Seen>(
        `(()=>{const s=getComputedStyle(document.querySelector('#gallery ${where}'));return {color:s.backgroundColor,image:s.backgroundImage,size:s.backgroundSize,position:s.backgroundPosition,repeat:s.backgroundRepeat}})()`,
      ),
    pick = async (t: Tab, theme: string) => {
      await t.run(`window.pickTheme('${theme}')`);
      await t.until(
        `document.querySelector('#gallery .system')?.dataset.mode==='${theme}'`,
      );
    },
    opened = async (theme: string) => {
      const t = await browser.tab();
      await t.open(placed);
      await t.until("document.querySelector('#gallery #turn')");
      await pick(t, theme);
      return t;
    },
    /** 層を持つ見た目か。手前から、放射状・線状の順。 */
    layered = (s: Seen) => {
      assert.match(s.image, /^radial-gradient\(.*, linear-gradient\(90deg/);
      assert.equal(s.size, "cover, 20px 30px");
      assert.equal(s.repeat, "no-repeat, repeat");
      assert.equal(s.color, "color(srgb 0.1 0.1 0.3)");
    };
  test("層のあるテーマへ切り替えると層を描き、戻すと画像も大きさも残らない", async () => {
    const t = await opened("dusk");
    for (const theme of ["dusk", "eve", "dawn", "eve", "dusk"]) {
      await pick(t, theme);
      const s = await seen(t, "#plain .tile");
      if (theme === "eve") layered(s);
      else {
        assert.equal(s.image, "none", theme);
        assert.equal(s.color, green, theme);
      }
    }
    // 文字へ層を渡した例（#word）の知らせだけが出る。
    assert.deepEqual(
      [t.errors.filter((e) => !e.includes("Caption.Fill")), t.requests],
      [[], []],
    );
    await t.close();
  });
  test("一色・塗りなしの上書きは層を消し、入れ子の内側と隣の部品は既定のまま描く", async () => {
    const t = await opened("eve"),
      one = await seen(t, "#one>.tile"),
      none = await seen(t, "#none .tile");
    assert.deepEqual(
      [one.image, one.color],
      [flat.image, "color(srgb 0.95 0.95 0.95)"],
    );
    assert.deepEqual([none.image, none.color], ["none", "rgba(0, 0, 0, 0)"]);
    layered(await seen(t, "#one .tile .tile"));
    layered(await seen(t, "#plain .tile"));
    await t.close();
  });
  test("層のある塗り・一色・塗りなし・解除の順に変えても、前の値が残らない", async () => {
    const t = await opened("eve"),
      now = () => seen(t, "#turned .tile"),
      next = async (n: number) => {
        await t.run("document.querySelector('#gallery #turn').click()");
        await t.until(
          `document.querySelector('#gallery #turn').textContent==='${n}'`,
        );
      };
    layered(await now());
    await next(1);
    layered(await now());
    await next(2);
    const one = await now();
    assert.deepEqual(
      [one.image, one.color],
      ["none", "color(srgb 0.95 0.95 0.95)"],
    );
    await next(3);
    const none = await now();
    assert.deepEqual([none.image, none.color], ["none", "rgba(0, 0, 0, 0)"]);
    await next(4);
    layered(await now());
    await t.close();
  });
  test("文字へ渡した塗りは、一色のテーマでは描き、層を持つテーマへ切り替えたときだけ標準の色へ戻して知らせる", async () => {
    const t = await opened("dusk"),
      ink = () =>
        t.run<string>(
          "getComputedStyle(document.querySelector('#gallery #word .tile>*')).color",
        ),
      before = t.errors.length,
      said = () =>
        t.errors.slice(before).filter((e) => e.includes("Caption.Fill"));
    assert.equal(await ink(), green);
    assert.deepEqual(said(), []);
    await pick(t, "eve");
    assert.equal(await ink(), "color(srgb 0.95 0.95 0.95)");
    assert.ok(said().length > 0);
    assert.match(must(said()[0]), /一色の塗りだけを描ける.*eve/);
    await pick(t, "dusk");
    assert.equal(await ink(), green);
    await t.close();
  });
});
describe("塗りの誤り", { concurrency: 3 }, () => {
  after(clean);
  const fails = async (name: string, files: Record<string, string>) => {
    const root = area(`fill-${name}`);
    writeDefinitions(root, files);
    const r = await generate(root);
    assert.equal(r.code, 1, name);
    return r.error;
  };
  test("層を描けない場所の既定が、あるテーマで層を持つとき、場所とテーマを示して止める", async () => {
    const files = filled(),
      definition = `${tile}definition.ts`;
    files[definition] = must(files[definition]).replace(
      "attr('Caption','Fill',solid('Base.Ground.Ink.Color'))",
      "attr('Caption','Fill','Base.Ground.Veil.Fill')",
    );
    assert.match(
      await fails("place", files),
      new RegExp(`${names.tile}\\.Primary Caption\\.Fill → color：.*eve`),
    );
  });
  for (const [name, value, reason] of [
    [
      "unknown",
      [{ kind: "solid", color: "{Semantic.Base.Ground.Nowhere.Color}" }],
      /Ground\.Nowhere/,
    ],
    [
      "type",
      [{ kind: "solid", color: "{Semantic.Base.Lettering.Note.FontSize}" }],
      /型/,
    ],
    ["whole", "{Semantic.Base.Ground.Sheet.Color}", /型/],
    ["self", "{Semantic.Base.Ground.Veil.Fill}", /自分自身の参照/],
    ["css", "linear-gradient(red,blue)", /塗り|並び/],
    [
      "stops",
      [{ kind: "linear", angle: 0, stops: [{ color: veil }] }],
      /2つ以上/,
    ],
    [
      "direction",
      [
        {
          kind: "solid",
          color: "{Semantic.Components.Tile.Primary.Caption.Fill}",
        },
      ],
      /Semantic\.Components|Base/,
    ],
  ] as [string, unknown, RegExp][])
    test(`テーマの塗りの誤り ${name} を止める`, async () => {
      assert.match(await fails(name, filled(value)), reason);
    });
  test("塗りと色の間の循環を止める", async () => {
    const files = filled();
    edit(files, `${at}Brands/nova/Themes/eve.tokens.json`, (d) => {
      d.Semantic.Base.Ground.Veil = {
        Color: { $type: "color", $value: sheet },
      };
      d.Semantic.Base.Ground.Sheet.Color = { $type: "color", $value: veil };
    });
    assert.match(await fails("loop", files), /循環/);
  });
});
