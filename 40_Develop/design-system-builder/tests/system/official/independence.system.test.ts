/**
 * @packageDocumentation
 * @responsibility I01〜I10：Builder が、読んだ定義だけに従って生成することを、公開入口から確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 公開入口からの生成と I01〜I05・I07〜I10
 * @boundary 子プロセスとリポジトリ内の一時領域。Provider・通信は使わない
 */
import { must } from "../../../src/contracts/must.ts";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import {
  area,
  builder,
  built,
  clean,
  cli,
  copyDefinitions,
  definitions,
  digest,
  evaluate,
  generate,
  repository,
  run,
  walk,
  type Evaluated,
} from "../../support/area.ts";
import {
  child,
  minimal,
  names,
  partFiles,
  writeDefinitions,
  type Names,
} from "../../support/minimal.ts";
import { placedPage } from "../../support/page.ts";
import { rename } from "../../support/rename.ts";
import { definitionOf } from "../../../src/registry/collect.ts";
const standard = "UI-000024",
  product = "UI-000021",
  common = (id: string) => id === standard || /^(?:CMP|PAT)-/.test(id);
const read = (file: string) => readFileSync(file, "utf8"),
  // biome-ignore lint/suspicious/noExplicitAny: 外部の JSON の形は、読んだ後の検査で確かめる
  data = (file: string) => JSON.parse(read(file)) as Record<string, any>;
/** 正式な UI の名前空間。 */
const namespaceOf = (id: string) =>
  (
    definitionOf(join(definitions, id, "definition.ts")) as {
      namespace: string;
    }
  ).namespace;
const text = (dir: string) =>
  walk(dir)
    .filter((f) => /\.(?:html|js|css|json)$/.test(f))
    .map((f) => [f, read(f)] as const);
const source = () => ({
  ...digest(join(builder, "src")),
  ...digest(join(repository, "template/tools")),
});
const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map((x) => JSON.stringify(sorted(x))).sort()
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, x]) => [k, sorted(x)]),
        )
      : v;
const same = (a: unknown, b: unknown, label: string) =>
  assert.equal(
    JSON.stringify(sorted(a)) === JSON.stringify(sorted(b)),
    true,
    label,
  );
const bazaar = {
    id: "UI-000902",
    namespace: "Bazaar",
    udc: "UDC-000901",
    key: "Placard",
    scr: "SCR-000901",
  },
  depot = {
    id: "UI-000903",
    namespace: "Depot",
    udc: "UDC-000902",
    key: "Placard",
  };
/** 上位のフォルダーの設定の有無だけは、束の道具（Vite）が確かめる。定義・生成物の読取りは許さない。 */
function sealed(root: string): Record<string, string> {
  const probes = new Set<string>();
  for (const start of [builder, root])
    for (let at = dirname(start); ; at = dirname(at)) {
      for (const f of [
        "pnpm-workspace.yaml",
        "lerna.json",
        "package.json",
        "deno.json",
        "deno.jsonc",
        "tsconfig.json",
        ".git",
        "node_modules",
      ])
        probes.add(join(at, f));
      if (at === dirname(at)) break;
    }
  const allow = (kind: string, p: string) =>
    `"--allow-fs-${kind}=${p.replaceAll("\\", "/")}"`;
  return {
    NODE_NO_WARNINGS: "1",
    NODE_OPTIONS: [
      "--permission",
      ...[builder, root, ...probes].map((p) => allow("read", p)),
      allow("write", root),
      "--allow-child-process",
      "--allow-addons",
      "--allow-worker",
    ].join(" "),
  };
}
let originals: Record<string, string>, sources: Record<string, string>;
const real = {} as { alone: string; both: string },
  fake = {} as { one: string };
before(async () => {
  originals = digest(definitions);
  sources = source();
  real.alone = area("standard");
  copyDefinitions(real.alone, common);
  real.both = area("standard-product");
  copyDefinitions(real.both, () => true);
  fake.one = area("minimal");
  writeDefinitions(fake.one, minimal());
  const done = await Promise.allSettled([
    built(real.alone),
    built(real.both),
    built(fake.one, [], sealed(fake.one)),
  ]);
  for (const d of done) if (d.status === "rejected") throw d.reason;
});
after(() => clean());
const design = (root: string) => join(root, "04_UI/Design_System");
const partsOf = (root: string, ui: string) =>
  readdirSync(join(root, "04_UI/Definitions"))
    .filter((id) => /^(?:CMP|UDC)-/.test(id))
    .filter((id) =>
      read(
        join(root, "04_UI/Definitions", id, "component_definition.md"),
      ).includes(`- 所属: [${ui}`),
    )
    .map((id) => ({
      id,
      key:
        /`Components\/(\w+)`/.exec(
          read(join(root, "04_UI/Definitions", id, "component_definition.md")),
        )?.[1] ?? "",
    }));
describe("Builder の独立性", { concurrency: 3 }, () => {
  test("I01 共通の標準だけで生成でき、製品の情報が混ざらない", () => {
    const out = design(real.alone),
      own = partsOf(real.both, product),
      namespace = namespaceOf(product);
    assert.ok(own.length > 0);
    assert.deepEqual(readdirSync(join(out, "Products")), [
      namespaceOf(standard),
    ]);
    for (const at of ["Trials", "Screens"])
      assert.equal(existsSync(join(out, at)), false, at);
    const found = text(out).flatMap(([f, body]) =>
      [
        product,
        ...readdirSync(definitions).filter((id) => /^(?:UDC|SCR)-/.test(id)),
        ...own.flatMap((p) => [
          `"${p.key}"`,
          `Semantic.Custom.${p.key}`,
          `Semantic.Components.${p.key}.`,
          `/${p.key}/`,
        ]),
        `Products/${namespace}`,
      ]
        .filter((x) => body.includes(x))
        .map((x) => `${f.slice(out.length)} ${x}`),
    );
    assert.deepEqual(found, []);
  });
  test("I02 製品を足しても、共通の標準の出力は変わらず、製品は宣言した差だけを持つ", () => {
    const a = design(real.alone),
      b = design(real.both),
      name = namespaceOf(standard),
      mine = namespaceOf(product);
    for (const at of [`Products/${name}`, `Assets/${name}`, "Viewer"])
      assert.deepEqual(digest(join(a, at)), digest(join(b, at)), at);
    const [base, next] = [
      join(a, "Products", name),
      join(b, "Products", mine),
    ].map(
      (d) =>
        new Map(
          Object.entries(data(join(d, "logical.tokens.json"))).map(
            ([id, v]) => [id, JSON.stringify(v)],
          ),
        ),
    ) as [Map<string, string>, Map<string, string>];
    assert.ok(base.size > 0);
    assert.deepEqual(
      [...base].filter(([id, v]) => next.get(id) !== v),
      [],
    );
    const own = new Set(partsOf(real.both, product).map((p) => p.key));
    assert.deepEqual(
      [...next.keys()].filter(
        (id) => !base.has(id) && !own.has(must(id.split(".")[2])),
      ),
      [],
    );
  });
  test("I03 部品を足すと、所有・値・公開入力・見本・利用関係・評価に反映される", async () => {
    const root = area("added");
    copyDefinitions(root, () => true);
    const face =
      "attr('Background','Fill',solid('Base.Structural.Canvas.Color')),attr('Caption','Fill',solid('Base.Structural.Foreground.Color')),attr('Container','Gap','Base.Spacing.L2.Size')";
    const files = (
      id: string,
      ui: string,
      namespace: string,
      key: string,
      use: string,
    ) =>
      partFiles({
        id,
        ui,
        namespace,
        key,
        definition:
          "{kind:'Components',owner:'" +
          key +
          "',styles:{Primary:{tokens:[" +
          face +
          "]}},composition:{part:'Container',of:'@Region',children:[{part:'Caption',of:'@Text',children:[{value:'" +
          key +
          "'}]}" +
          use +
          "]},contrast:[{front:'Caption',back:'Background'}]}",
        sample: {},
      });
    const [a, b] = [standard, product].map((id) => namespaceOf(id)) as [
      string,
      string,
    ];
    writeDefinitions(root, {
      ...files("CMP-000990", standard, a, "Quoin", ""),
      ...files(
        "UDC-000990",
        product,
        b,
        "Gusset",
        ",{part:'Corner',of:'Quoin.Primary'}",
      ),
    });
    const [out, found, plain] = await Promise.all([
        built(root),
        evaluate(root, product),
        evaluate(root, standard),
      ]),
      list = (ns: string) =>
        data(join(out, "Products", ns, "product.json")).pages as {
          owner: string;
          name: string;
          path: string;
          relations?: { id: string; kind: string }[];
          custom?: boolean;
        }[];
    assert.ok(list(a).some((p) => p.owner === "CMP-000990"));
    assert.ok(!list(a).some((p) => p.owner === "UDC-000990"));
    const page = list(b).find((p) => p.owner === "UDC-000990");
    assert.deepEqual(
      [page?.relations?.map((r) => [r.id, r.kind]), page?.custom],
      [[["Quoin", "compose"]], true],
    );
    assert.ok(existsSync(join(out, "Products", b, must(page).path)));
    assert.ok(found.slots["Gusset.Primary.Corner.Caption.Fill"]);
    assert.ok(plain.slots["Quoin.Primary.Container.Gap"]);
    assert.equal(plain.slots["Gusset.Primary.Caption.Fill"], undefined);
    for (const [theme, pairs] of Object.entries(found.pairs))
      for (const key of ["Quoin", "Gusset"]) {
        const p = pairs.filter((x) => x.place === `${key} / Primary / Caption`);
        assert.equal(p.length, 1, `${theme} ${key}`);
        assert.equal(
          must(p[0]).back,
          `Semantic.Components.${key}.Primary.Background.Fill`,
        );
        assert.equal(typeof must(p[0]).ratio, "number", `${theme} ${key}`);
      }
  });
  test("I04 部品の技術名を変えても、値・評価・描画の指定・参照の記録が変わらない", async () => {
    const names = { Text: "Zletter", Frame: "Zplinth", Avatar: "Zavatar" },
      low = (s: string) => must(s[0]).toLowerCase() + s.slice(1),
      root = area("renamed");
    copyDefinitions(root, () => true);
    assert.ok(rename(root, names) > 0);
    const back = (s: string) =>
      Object.entries(names).reduce(
        (t, [from, to]) =>
          t.replaceAll(to, from).replaceAll(low(to), low(from)),
        s,
      );
    const [, a, b] = await Promise.all([
        built(root),
        evaluate(real.both, product),
        evaluate(root, product),
      ]),
      c = JSON.parse(back(JSON.stringify(b))) as Evaluated;
    assert.ok(JSON.stringify(b.slots).includes("Zplinth"));
    for (const k of [
      "slots",
      "semantic",
      "pairs",
      "entries",
      "groups",
    ] as const)
      same(a[k], c[k], k);
    same(a.css.split(/[\n}]/), c.css.split(/[\n}]/), "css");
  });
  test("I05 足した色の役割と、幅で変わる文字の値は、定義の許可と分類に従う", async () => {
    const at = "UI-000901/",
      px = (value: number) => ({ value, unit: "px" });
    const add = (files: Record<string, string>) => {
      const out = { ...files },
        tokens = `${at}Tokens/base.tokens.json`,
        doc = JSON.parse(must(files[tokens])),
        { design } = doc.$extensions;
      doc.Semantic.Base.Ember = {
        $extensions: { design: { group: "知らせ" } },
        Glow: {
          Color: {
            $type: "color",
            $description: "残り火",
            $extensions: {
              design: { change: "知らせる色", required: "theme" },
            },
          },
        },
      };
      doc.Semantic.Base.Lettering.Whisper = {
        FontSize: {
          $type: "dimension",
          $value: px(11),
          $description: "小書き",
          $extensions: {
            design: { change: "添え書き", conditions: { narrow: px(10) } },
          },
        },
      };
      design.groups = [{ name: "知らせ" }];
      design.contrasts.unshift({
        name: "残り火の文字",
        kind: "graphic",
        front: ["Ember.Glow.Color"],
        back: ["Ground.Page.Color"],
      });
      out[tokens] = JSON.stringify(doc);
      for (const [t, c] of [
        ["dawn", 0.3],
        ["dusk", 0.8],
      ] as const) {
        const f = `${at}Brands/nova/Themes/${t}.tokens.json`,
          v = JSON.parse(must(files[f]));
        v.Semantic.Base.Ember = {
          Glow: {
            Color: {
              $type: "color",
              $value: { colorSpace: "srgb", components: [c, c, c], alpha: 1 },
            },
          },
        };
        out[f] = JSON.stringify(v);
      }
      return out;
    };
    // 製品は、定義元が条件を書いた役割の値だけを置き換えられる。
    const own = (choice: string) => ({
      ...add(minimal()),
      ...child(bazaar),
      [`${bazaar.id}/Tokens/own.tokens.json`]: JSON.stringify({
        Semantic: {
          Base: {
            Lettering: {
              Whisper: {
                FontSize: {
                  $type: "dimension",
                  $extensions: { design: { conditions: { [choice]: px(9) } } },
                },
              },
            },
          },
        },
      }),
    });
    const yes = area("role"),
      no = area("role-refused");
    writeDefinitions(yes, own("narrow"));
    writeDefinitions(no, own("coarse"));
    const [out, refused, e] = await Promise.all([
      built(yes),
      generate(no),
      evaluate(yes, "UI-000901"),
    ]);
    assert.equal(refused.code, 1);
    assert.match(
      refused.error,
      /own\.tokens\.json Lettering\.Whisper\.FontSize：この条件では変えられない coarse（許すのは定義元 UI-000901 Acme）/,
    );
    assert.deepEqual(
      [e.groups["Ember.Glow.Color"], e.groups["Ground.Ink.Color"]],
      ["知らせ", "未分類"],
    );
    for (const pairs of Object.values(e.pairs))
      assert.equal(
        pairs.filter(
          (p) => p.place === "残り火の文字" && p.need === 3 && p.ratio !== null,
        ).length,
        1,
      );
    const css = read(join(out, "Products/Acme/themes.css"));
    const narrow = (body: string) =>
      /@media\(max-width:500px\)\{[^}]*--Semantic-Base-Lettering-Whisper-FontSize:(\w+)/.exec(
        body,
      )?.[1];
    assert.equal(narrow(css), "10px");
    assert.equal(
      narrow(read(join(out, "Products", bazaar.namespace, "themes.css"))),
      "9px",
    );
  });
  test("I07 同じ名前の部品を持つ兄弟の製品どうしは混ざらず、一つの継承範囲の重複は止まる", async () => {
    const root = area("siblings"),
      clash = area("clash");
    writeDefinitions(root, { ...minimal(), ...child(bazaar), ...child(depot) });
    writeDefinitions(clash, {
      ...minimal(),
      ...child({ ...depot, key: names.tile }),
    });
    const [out, refused, e, f] = await Promise.all([
      built(root),
      generate(clash),
      evaluate(root, bazaar.id),
      evaluate(root, depot.id),
    ]);
    for (const [mine, other] of [
      [bazaar, depot],
      [depot, bazaar],
    ] as const) {
      const dir = join(out, "Products", mine.namespace),
        owners = (
          data(join(dir, "product.json")).pages as { owner: string }[]
        ).map((p) => p.owner);
      assert.ok(owners.includes(mine.udc) && !owners.includes(other.udc));
      assert.deepEqual(
        text(dir)
          .filter(
            ([, b]) => b.includes(other.udc) || b.includes(other.namespace),
          )
          .map(([x]) => x),
        [],
      );
    }
    assert.ok(
      e.slots["Placard.Primary.Caption.Fill"] &&
        f.slots["Placard.Primary.Caption.Fill"],
    );
    assert.equal(refused.code, 1);
    assert.match(
      refused.error,
      /技術キーの重複 Tile：CMP-000903 と UDC-000902/,
    );
    // 実物の製品と同じ名前の部品を持つ兄弟でも、実物の側の出力は変わらない。
    const twin = area("twin"),
      key = must(partsOf(real.both, product)[0]).key,
      ns = namespaceOf(standard);
    copyDefinitions(twin, () => true);
    writeDefinitions(twin, {
      "UI-000990/definition.ts": `export default {id:'UI-000990',namespace:'Twin',inherits:'${standard}'}\n`,
      "UI-000990/ui_definition.md": "# UI-000990 Twin\n",
      ...partFiles({
        id: "UDC-000991",
        ui: "UI-000990",
        namespace: "Twin",
        key,
        definition:
          "{kind:'Components',owner:'" +
          key +
          "',styles:{Primary:{tokens:[attr('Said','Fill',solid('Base.Structural.Foreground.Color'))]}},composition:{part:'Said',of:'@Text',children:[{value:'別の部品'}]}}",
        sample: {},
      }),
    });
    const next = await built(twin),
      mine = namespaceOf(product);
    for (const at of [`Products/${mine}`, `Products/${ns}`])
      assert.deepEqual(
        digest(join(next, at)),
        digest(join(design(real.both), at)),
        at,
      );
  });
  test("I08 CRDD の名前も実物も使わない最小の定義で、値・公開入力・評価・参照の記録が決まる", async () => {
    const out = design(fake.one),
      e = await evaluate(fake.one, "UI-000901");
    assert.equal(existsSync(join(out, "Trials")), false);
    assert.equal(existsSync(join(out, "Screens")), false);
    assert.deepEqual(
      text(out)
        .filter(([, b]) => /crdd|Workbench|CMP-0000|UDC-0000|UI-0000/i.test(b))
        .map(([f]) => f),
      [],
    );
    assert.ok(
      must(e.pairs["nova/dusk"]).some(
        (p) => p.place === "Tile / Primary / Caption" && p.ratio !== null,
      ),
    );
    const f = (id: string) => e.entries.find((x) => x.key === id);
    assert.deepEqual(
      f("Semantic.Components.Tile.Primary.Container.PaddingInline")?.property,
      "PaddingInline",
    );
    assert.match(
      JSON.stringify(
        f("Semantic.Components.Tile.Primary.Background.Fill")?.recipe,
      ),
      /Base\.Ground\.Sheet\.Color/,
    );
    assert.ok(f("Semantic.Components.Script.Note.Glyphs.FontSize"));
    // 読取りを絞った状態で、範囲の外の定義を指すと止まる（この試験の絞り込みが効いていること）。
    const blocked = await run(
      [
        join(builder, "bin/design-system-builder.ts"),
        "build",
        "--root",
        repository,
        "--out",
        join(fake.one, "x"),
      ],
      { cwd: fake.one, env: sealed(fake.one) },
    );
    assert.notEqual(blocked.code, 0);
    assert.match(blocked.error, /restricted|定義のフォルダーがない/);
  });
  test("I08 部品の名前だけを変えた最小の定義も、同じ結果になる", async () => {
    const other: Names = {
        ui: "Acme",
        sizer: "Joist",
        bare: "Naked",
        core: "Kernel",
        letter: "Rune",
        note: "Jot",
        tile: "Plaque",
      },
      root = area("minimal-renamed");
    writeDefinitions(root, minimal(other));
    const [, a, b] = await Promise.all([
      built(root),
      evaluate(fake.one, "UI-000901"),
      evaluate(root, "UI-000901"),
    ]);
    const back = JSON.parse(
      (Object.keys(names) as (keyof Names)[]).reduce(
        (t, k) =>
          t
            .replaceAll(new RegExp(`\\b${other[k]}\\b`, "g"), names[k])
            // 生成した CSS のクラス名は、部品名から作る。
            .replaceAll(
              new RegExp(`(?<=[.-])${other[k].toLowerCase()}\\b`, "g"),
              names[k].toLowerCase(),
            ),
        JSON.stringify(b),
      ),
    ) as Evaluated;
    for (const k of ["slots", "semantic", "pairs", "entries"] as const)
      same(a[k], back[k], k);
  });
  const base = () => ({ ...minimal(), ...child(bazaar) }),
    edit = (
      f: Record<string, string>,
      file: string,
      from: string | RegExp,
      to: string,
    ) => {
      const next = must(f[file]).replace(from, to);
      assert.notEqual(next, f[file], file);
      return { ...f, [file]: next };
    };
  const faults: (readonly [string, () => Record<string, string>, RegExp])[] = [
    [
      "寸法の提供元の欠落",
      () =>
        edit(
          base(),
          "CMP-000903/definition.ts",
          "from:'Slab.Core'",
          "from:'Slub.Core'",
        ),
      /Slub/,
    ],
    [
      "文字の提供元の欠落",
      () =>
        edit(base(), "CMP-000903/definition.ts", "Script.Note", "Script.Nope"),
      /CMP-000903\/definition\.ts：.*Script\.Nope.*Tile\.Primary/,
    ],
    [
      "評価の対象の綴り違い",
      () =>
        edit(base(), "UDC-000901/definition.ts", "back:'Band'", "back:'Bend'"),
      /Placard[\s\S]*Bend/,
    ],
    [
      "評価の前景の綴り違い",
      () =>
        edit(
          base(),
          "UDC-000901/definition.ts",
          "front:'Stray'",
          "front:'Strey'",
        ),
      /Placard[\s\S]*Strey/,
    ],
    [
      "構成の循環",
      () =>
        edit(
          base(),
          "CMP-000902/definition.ts",
          "children:[{value:bind('children')}]",
          "children:[{part:'Loop',of:'Tile.Primary'}]",
        ),
      /循環 Tile\.Primary → Script\.Note → Tile\.Primary|循環 Script\.Note → Tile\.Primary → Script\.Note|循環 CMP-00090/,
    ],
    [
      "共通の部品から製品の部品への参照",
      () =>
        edit(
          base(),
          "CMP-000903/definition.ts",
          "children:[{part:'Caption'",
          "children:[{part:'Back',of:'Placard.Primary'},{part:'Caption'",
        ),
      /CMP-000903\/definition\.ts：利用の向きが不正 Tile\.Primary:Back → Placard\.Primary/,
    ],
    [
      "取り込みによる逆向きの参照",
      () =>
        edit(
          base(),
          "CMP-000903/definition.ts",
          /^/,
          "import type {PlacardProps} from '@ui/Bazaar/Placard'\n",
        ),
      /共通の部品から製品の部品への参照 CMP-000903 → UDC-000901/,
    ],
    [
      "未提供の既定テーマ",
      () =>
        edit(
          base(),
          "UI-000901/Brands/nova/brand.json",
          '"defaultTheme": "dusk"',
          '"defaultTheme": "noon"',
        ),
      /UI-000901.*Brands\/nova\/brand\.json → noon/,
    ],
    [
      "部品の属性の知らない条件",
      () =>
        edit(
          base(),
          "CMP-000903/definition.ts",
          "'Value.9px'",
          "{value:'Value.9px',medium:'Value.3px'}",
        ),
      /条件の指定が不正 .*Tile[\s\S]*medium/,
    ],
    [
      "共通の役割の知らない条件",
      () =>
        edit(
          base(),
          "UI-000901/Tokens/base.tokens.json",
          '"narrow"',
          '"narow"',
        ),
      /UI-000901\/Tokens\/base\.tokens\.json Lettering\.Note\.FontSize：conditions/,
    ],
    [
      "定義にない名前の参照",
      () =>
        edit(
          base(),
          "CMP-000903/definition.ts",
          "Base.Ground.Sheet.Color",
          "Base.Ground.Shoot.Color",
        ),
      /CMP-000903\/definition\.ts：.*Shoot/,
    ],
    [
      "画面の定義書の概要の欠落",
      () =>
        edit(
          { ...minimal(), ...child({ ...bazaar, scr: "SCR-000901" }) },
          "SCR-000901/screen_definition.md",
          "## 概要と責務",
          "## 目的",
        ),
      /章がない SCR-000901\/screen_definition\.md 概要と責務/,
    ],
    [
      "手で書いた画面の HTML",
      () => ({
        ...minimal(),
        ...child({ ...bazaar, scr: "SCR-000901" }),
        "SCR-000901/screen_definition.html": "<!doctype html>\n",
      }),
      /閲覧の HTML は生成する.*SCR-000901/,
    ],
    [
      "定義書の読めない書式",
      () =>
        edit(
          base(),
          "CMP-000903/component_definition.md",
          "### 使い方",
          "<div>使い方</div>",
        ),
      /読めない書式 CMP-000903\/component_definition\.md の「概要と責務」「<div>使い方<\/div>」/,
    ],
    [
      "定義書の同じ ID",
      () =>
        edit(
          base(),
          "CMP-000903/component_definition.md",
          "### 使い方",
          '<a id="k001"></a>\n### 使い方\n\n<a id="k001"></a>\n### 選び方',
        ),
      /ID の重複 CMP-000903\/component_definition\.md/,
    ],
    [
      "定義に残した説明",
      () =>
        edit(
          base(),
          "CMP-000903/definition.ts",
          "owner:'Tile',",
          "owner:'Tile',contract:'説明',",
        ),
      /定義にない項目 .*contract（→ 定義書/,
    ],
    [
      "手で書いた図柄の一覧",
      () =>
        edit(
          base(),
          "CMP-000903/component_definition.md",
          "\n## 概要と責務",
          "- 素材キー: plus\n\n## 概要と責務",
        ),
      /図柄の一覧は実際の参照から作る.*CMP-000903/,
    ],
    [
      "所属先のない部品",
      () =>
        edit(
          base(),
          "UDC-000901/component_definition.md",
          "[UI-000902]",
          "[UI-000999]",
        ),
      /UDC-000901 → UI-000999/,
    ],
    [
      "継承の循環",
      () =>
        edit(
          base(),
          "UI-000901/definition.ts",
          '"namespace":"Acme"',
          '"namespace":"Acme","inherits":"UI-000902"',
        ),
      /継承の循環[\s\S]*UI-00090/,
    ],
    [
      "狭い幅の境目の書き間違い",
      () =>
        edit(
          base(),
          "UI-000901/definition.ts",
          '"maxWidth":500',
          '"maxWidth":"500"',
        ),
      /UI の定義が不正 .*UI-000901[\\/]definition\.ts conditions\.narrow\.maxWidth/,
    ],
    [
      "狭い幅の境目が0",
      () =>
        edit(
          base(),
          "UI-000901/definition.ts",
          '"maxWidth":500',
          '"maxWidth":0',
        ),
      /UI の定義が不正 .*UI-000901[\\/]definition\.ts conditions\.narrow\.maxWidth/,
    ],
    [
      "知らない条件",
      () => edit(base(), "UI-000901/definition.ts", '"coarse":{', '"course":{'),
      /UI-000901[\\/]definition\.ts conditions\.course/,
    ],
    [
      "壊れたテーマのファイル",
      () =>
        edit(
          base(),
          "UI-000901/Brands/nova/Themes/dusk.tokens.json",
          '"Semantic"',
          '"Semantic',
        ),
      /JSON を読めない Acme\/Brands\/nova\/Themes\/dusk\.tokens\.json/,
    ],
    [
      "見本のページの項目の欠落",
      () =>
        edit(
          base(),
          "CMP-000903/Samples/sample.json",
          '"category"',
          '"kategory"',
        ),
      /見本の page の項目が不正 CMP-000903\/Samples\/sample\.json kategory・category/,
    ],
    [
      "評価の宣言の項目の綴り違い",
      () => edit(base(), "UDC-000901/definition.ts", "outside:", "outsid:"),
      /評価の宣言の書き方が不正 Placard[\s\S]*outsid/,
    ],
    [
      "評価の宣言の循環",
      () =>
        edit(
          base(),
          "UDC-000901/definition.ts",
          "front:'Stray',outside:'置く場所で決まる'",
          "face:'Band',under:'Background'},{face:'Background',under:'Band'",
        ),
      /評価の宣言の循環 Placard\.Primary/,
    ],
    [
      "根が決まる構成に書いた、大きさを受ける領域",
      () =>
        edit(
          base(),
          "UDC-000901/definition.ts",
          "part:'Container',of:'@Region'",
          "part:'Container',of:'@Region',root:true",
        ),
      /大きさを受ける領域は、根の要素が決まる構成では書かない Placard Container/,
    ],
    [
      "根が決まらない構成で、大きさを受ける領域の書き忘れ",
      () =>
        edit(
          base(),
          "UDC-000901/definition.ts",
          "composition:{part:'Container',of:'@Region',children:[",
          "composition:{group:[{part:'Container',of:'@Region'},",
        ),
      /大きさを受ける領域（root）がない Placard：/,
    ],
    [
      "最も外側の要素ではない、大きさを受ける領域",
      () =>
        edit(
          base(),
          "UDC-000901/definition.ts",
          "part:'Row',",
          "part:'Row',root:true,",
        ),
      /大きさを受ける領域が、最も外側の組み込みの要素ではない Placard Row/,
    ],
  ];
  // 設計の定義は、各 ID の definition.ts だけに書く。
  for (const [name, file, body] of [
    ["手書きの描画", "Web/Tile.tsx", "export function Tile(){return null}\n"],
    ["手書きの CSS", "Web/part.css", ".tile{color:red}\n"],
    ["別のファイルに分けた計算", "uses.ts", "export const more=1\n"],
    ["別の場所に置いた描画", "Parts/Tile.tsx", "export const more=1\n"],
  ] as const)
    faults.push([
      name,
      () => ({ ...base(), [`CMP-000903/${file}`]: body }),
      new RegExp(
        `設計の定義は definition\\.ts だけに書く[\\s\\S]*CMP-000903/${file.replaceAll(".", "\\.")}`,
      ),
    ]);
  // ほかの定義や計算は、値として取り込まない。
  for (const [name, line, from] of [
    [
      "ほかの定義の取り込み",
      "import other from '../CMP-000902/definition.ts'",
      "../CMP-000902/definition.ts",
    ],
    [
      "型と値を並べた取り込み",
      "import {type Placed,placed} from '../UI-000901/uses.ts'",
      "../UI-000901/uses.ts",
    ],
    [
      "ほかの定義の計算の書き出し",
      "export {placed} from '../CMP-000902/definition.ts'",
      "../CMP-000902/definition.ts",
    ],
  ] as const)
    faults.push([
      name,
      () => edit(base(), "CMP-000903/definition.ts", /^/, `${line}\n`),
      new RegExp(
        `ほかの定義や計算を値として取り込めない CMP-000903/definition\\.ts → ${from.replaceAll(".", "\\.")}`,
      ),
    ]);
  faults.push(
    [
      "条件が値でないもの",
      () =>
        edit(
          base(),
          "UI-000901/definition.ts",
          /"narrow":\{[^}]*\}/,
          '"narrow":null',
        ),
      /UI-000901[\\/]definition\.ts conditions\.narrow/,
    ],
    [
      "UI の定義の知らない項目",
      () =>
        edit(
          base(),
          "UI-000901/definition.ts",
          '"namespace"',
          '"palette":{},"namespace"',
        ),
      /UI-000901[\\/]definition\.ts 定義にない項目 palette/,
    ],
    [
      "画面の所有者の書き間違い",
      () =>
        edit(
          { ...minimal(), ...child({ ...bazaar, scr: "SCR-000901" }) },
          "SCR-000901/screen_definition.md",
          "- 所属: [UI-000902]",
          "- 所属: [UI-90]",
        ),
      /所属がない .*SCR-000901.*screen_definition\.md/,
    ],
    [
      "桁の足りない ID のフォルダー",
      () => ({ ...base(), "CMP-99/component_definition.md": "# CMP-99\n" }),
      /ID の書き方が不正 .*CMP-99/,
    ],
    [
      "定義書に手で書いた構成の一覧",
      () =>
        edit(
          base(),
          "CMP-000903/component_definition.md",
          "## 適用条件・保証",
          "- [CMP-000902](../CMP-000902/component_definition.md) 第1版\n\n## 適用条件・保証",
        ),
      /構成部品の一覧は定義から作る.*CMP-000903\/component_definition\.md/,
    ],
    [
      "構成の書き忘れ",
      () =>
        edit(
          base(),
          "CMP-000903/definition.ts",
          /,composition:\{[\s\S]*(?=\} satisfies)/,
          "",
        ),
      /構成（composition）がない Tile/,
    ],
    [
      "現れない状態の書き間違い",
      () =>
        edit(
          base(),
          "UDC-000901/definition.ts",
          "back:'Band'",
          "back:'Band',without:'Selected'",
        ),
      /評価の宣言の状態が面にない Placard[\s\S]*Band\.Selected/,
    ],
    [
      "外に出る前景の宣言の矛盾",
      () =>
        edit(
          base(),
          "UDC-000901/definition.ts",
          "front:'Stray',outside:",
          "front:'Stray',without:'Selected',outside:",
        ),
      /評価の宣言が矛盾 Placard[\s\S]*without と outside/,
    ],
  );
  for (const [name, make, expected] of faults)
    test(`I09 ${name}は、所有者を示して止まり、前回の出力を残す`, async () => {
      const root = area(`fault-${faults.findIndex((f) => f[0] === name)}`),
        keep = join(design(root), "index.js");
      writeDefinitions(root, make());
      cpSync(design(fake.one), design(root), { recursive: true });
      const old = digest(design(root));
      const r = await generate(root);
      assert.equal(r.code, 1, r.out);
      assert.match(r.error, expected);
      assert.ok(existsSync(keep));
      assert.deepEqual(digest(design(root)), old);
    });
  test("ブラウザーの束へ Node.js の処理が入ると、取り込んだファイルを示して止まる", async () => {
    const root = area("node-code");
    writeDefinitions(root, base());
    await assert.rejects(
      placedPage(
        root,
        "UI-000901",
        "import 'fs'\nexport const Page=()=>null\n",
        "node-page",
      ),
      /Node\.js の処理が入る fs ← .*page\.tsx/,
    );
  });
  test("出力先が定義や、生成物ではない内容を含むときは、何も変えずに止まる", async () => {
    const root = area("out"),
      own = join(root, "04_UI/Definitions"),
      notes = join(root, "docs");
    writeDefinitions(root, minimal());
    mkdirSync(notes);
    writeFileSync(join(notes, "note.md"), "控え\n");
    const old = digest(root);
    for (const [out, expected] of [
      [root, /定義のフォルダーと重なる/],
      [join(root, "04_UI"), /定義のフォルダーと重なる/],
      [own, /定義のフォルダーと重なる/],
      [join(own, "UI-000901/made"), /定義のフォルダーと重なる/],
      [notes, /生成物ではない内容がある .*note\.md/],
    ] as const) {
      const r = await generate(root, ["--out", out]);
      assert.equal(r.code, 1, out);
      assert.match(r.error, expected);
      assert.deepEqual(digest(root), old, out);
    }
    // 空のフォルダーと、前回の生成物は、作り直せる。
    rmSync(join(notes, "note.md"));
    await built(root, ["--out", notes]);
    writeFileSync(join(notes, "Thumbs.db"), "");
    await built(root, ["--out", notes]);
    assert.ok(existsSync(join(notes, "Viewer/viewer.js")));
    // 名前だけが似たフォルダーは、生成物とみなさない。
    const alike = join(root, "site");
    mkdirSync(join(alike, "Assets"), { recursive: true });
    writeFileSync(join(alike, "index.js"), "1\n");
    const kept = digest(alike),
      r = await generate(root, ["--out", alike]);
    assert.equal(r.code, 1);
    assert.match(r.error, /前回の生成物ではない/);
    assert.deepEqual(digest(alike), kept);
    // 別の経路から定義の中を指しても、重なりを見つける。
    symlinkSync(own, join(root, "link"), "junction");
    const via = await generate(root, ["--out", join(root, "link/New")]);
    assert.equal(via.code, 1);
    assert.match(via.error, /定義のフォルダーと重なる/);
    assert.ok(!existsSync(join(own, "New")));
    rmSync(join(root, "link"));
    // 対象の 04_UI が別の場所へのリンクでも、その実体の中を見つける。
    const base = join(root, "base");
    mkdirSync(base);
    symlinkSync(join(root, "04_UI"), join(base, "04_UI"), "junction");
    const inner = await generate(base, ["--out", join(own, "New")]);
    assert.equal(inner.code, 1);
    assert.match(inner.error, /定義のフォルダーと重なる/);
    assert.ok(!existsSync(join(own, "New")));
    rmSync(join(base, "04_UI"));
  });
  test("対象の書き方の大文字小文字が違っても、同じ結果になる", {
    skip: process.platform !== "win32" && "大文字小文字を区別しない OS だけ",
  }, async () => {
    const root = area("letters"),
      drive = root.charAt(0);
    writeDefinitions(root, minimal());
    await built(root);
    const first = digest(design(root));
    for (const other of [
      drive.toLowerCase() + root.slice(1),
      drive.toUpperCase() + root.slice(1),
      root.replace(/letters$/, "LETTERS"),
    ]) {
      await built(other);
      assert.deepEqual(digest(design(root)), first, other);
    }
  });
  test("取り込んだ CRDD の共通の UI を継承元にでき、同じ ID が両方にあれば止まる", async () => {
    const [inside, adopted, twice] = ["inside", "adopted", "twice"].map((n) =>
      area(`baseline-${n}`),
    ) as [string, string, string];
    writeDefinitions(inside, { ...minimal(), ...child(bazaar) });
    writeDefinitions(adopted, child(bazaar));
    writeDefinitions(join(adopted, "00_CRDD"), minimal());
    await Promise.all([
      built(inside, ["--ui", bazaar.id]),
      built(adopted, ["--ui", bazaar.id]),
    ]);
    // 違うのは、ページに示す定義の所在だけ。
    const body = (root: string) =>
      Object.fromEntries(
        text(design(root)).map(([f, b]) => [
          relative(design(root), f),
          b.replaceAll("00_CRDD/04_UI/Definitions", "04_UI/Definitions"),
        ]),
      );
    assert.deepEqual(body(adopted), body(inside));
    writeDefinitions(twice, {
      ...child(bazaar),
      "CMP-000901/component_definition.md":
        "# CMP-000901 旧い部品\n\n- 状態: 廃止・移行済み\n- 後継: なし\n",
    });
    writeDefinitions(join(twice, "00_CRDD"), minimal());
    const r = await generate(twice, ["--ui", bazaar.id]);
    assert.equal(r.code, 1);
    assert.match(r.error, /両方にある CMP-000901/);
  });
  test("部品の属性と値を、画面を生成せずに問い合わせられる", async () => {
    const ask = (...args: string[]) =>
      run([cli, "describe", "--ui", "UI-000901", "--root", fake.one, ...args]);
    const list = await ask();
    assert.equal(list.code, 0, list.error);
    const all = JSON.parse(list.out) as {
        parts: string[];
        environments: string[];
      },
      one = await ask(must(all.parts[0]), must(all.environments[0]), "narrow");
    assert.equal(one.code, 0, one.error);
    assert.ok(
      (JSON.parse(one.out) as { attributes: unknown[] }).attributes.length,
    );
    const wrong = await ask(
      must(all.parts[0]),
      must(all.environments[0]),
      "narow",
    );
    assert.equal(wrong.code, 1);
    assert.match(wrong.error, /条件は narrow・coarse だけを受ける narow/);
    const theme = await ask(must(all.parts[0]), "nowhere/none");
    assert.equal(theme.code, 1);
    assert.match(theme.error, /ブランド・テーマがない/);
  });
  test("利用先の版が進んでも、生成は現在の定義だけで続き、確認の記録を求めず作らない", async () => {
    const root = area("revised"),
      at = (f: string) => join(root, "04_UI/Definitions", f),
      md = at("CMP-000902/component_definition.md");
    writeDefinitions(root, { ...minimal(), ...child(bazaar) });
    const names = () => Object.keys(digest(join(root, "04_UI/Definitions"))),
      first = names();
    await built(root, ["--ui", bazaar.id]);
    writeFileSync(
      md,
      readFileSync(md, "utf8").replace("- 定義版: 1", "- 定義版: 2"),
    );
    const made = await generate(root, ["--ui", bazaar.id]);
    assert.equal(made.code, 0, made.error);
    assert.deepEqual(names(), first);
    // 利用関係の記録を更新する操作は、引数の誤りとして何もせずに終わる。
    for (const task of ["relations", "adopt"]) {
      const r = await run([cli, task, "--ui", bazaar.id, "--root", root]);
      assert.equal(r.code, 2, task);
      assert.deepEqual(names(), first);
    }
  });
  test("構成の並べ替え・追加・削除・条件・操作を一か所で変えると、描画・型・構造の表示・利用関係が揃って変わる", async () => {
    const at = `${bazaar.udc}/definition.ts`,
      stray =
        "{part:'Mark',of:'@Text',children:[{value:'*'}]},{part:'Stray',of:'@Text',children:[{value:'外'}]}",
      extra = "{part:'Extra',of:'@Text',children:[{value:'付記'}]},",
      start = edit(
        { ...minimal(), ...child(bazaar) },
        at,
        "{part:'Open'",
        `${extra}{part:'Open'`,
      ),
      cases = {
        same: start,
        swapped: edit(
          start,
          at,
          stray,
          "{part:'Stray',of:'@Text',children:[{value:'外'}]},{part:'Mark',of:'@Text',children:[{value:'*'}]}",
        ),
        added: edit(
          start,
          at,
          stray,
          `${stray},{part:'Tag',of:'Tile.Primary',children:[{value:'札'}]}`,
        ),
        dropped: edit(start, at, extra, ""),
        condition: edit(
          start,
          at,
          "of:'Script.Note',when:present('shown')",
          "of:'Script.Note',when:not(present('shown'))",
        ),
        event: edit(
          start,
          at,
          "event('onOpen',bind('shown'))",
          "event('onOpen','固定')",
        ),
      };
    const read = Object.fromEntries(
      await Promise.all(
        Object.entries(cases).map(async ([name, files]) => {
          const root = area(`flow-${name}`);
          writeDefinitions(root, files);
          await built(root, ["--ui", bazaar.id]);
          const page = must(
            (
              data(
                join(
                  design(root),
                  "Products",
                  bazaar.namespace,
                  "product.json",
                ),
              ).pages as {
                owner: string;
                structure: { id: string }[];
                relations: { id: string }[];
              }[]
            ).find((p) => p.owner === bazaar.udc),
          );
          return [
            name,
            {
              // 配布する描画の処理。
              code: walk(join(design(root), "Products", bazaar.namespace))
                .filter((f) => f.endsWith(".js"))
                .map((f) => readFileSync(f, "utf8"))
                .join("\n"),
              order: page.structure.map((x) => x.id),
              tree: JSON.stringify(page.structure),
              relations: page.relations.map((r) => r.id),
            },
          ] as const;
        }),
      ),
    ) as Record<
      keyof typeof cases,
      { code: string; order: string[]; tree: string; relations: string[] }
    >;
    const { same } = read,
      place = (x: { order: string[] }, id: string) => x.order.indexOf(id);
    for (const [name, x] of Object.entries(read))
      if (name !== "same") assert.notEqual(x.code, same.code, name);
    assert.ok(place(same, "Mark") < place(same, "Stray"));
    assert.ok(place(read.swapped, "Mark") > place(read.swapped, "Stray"));
    assert.deepEqual(same.relations, ["Slab", "Script"]);
    assert.deepEqual([...read.added.relations].sort(), [
      "Script",
      "Slab",
      "Tile",
    ]);
    assert.ok(read.added.order.includes("Tag"));
    assert.ok(
      same.order.includes("Extra") && !read.dropped.order.includes("Extra"),
    );
    assert.notEqual(read.condition.tree, same.tree);
    assert.match(read.event.code, /固定/);
  });
  test("I10 生成の順番・前回の出力・作り直しに左右されない", async () => {
    const [a, b] = ["order-a", "order-b"].map((n) => {
        const root = area(n);
        writeDefinitions(root, {
          ...minimal(),
          ...child(bazaar),
          ...child(depot),
        });
        return root;
      }) as [string, string],
      ids = ["UI-000901", bazaar.id, depot.id];
    for (const id of ids) await built(a, ["--ui", id]);
    for (const id of [...ids].reverse()) await built(b, ["--ui", id]);
    const [x, y] = [digest(design(a)), digest(design(b))];
    assert.deepEqual(x, y);
    await built(a);
    assert.deepEqual(digest(design(a)), x);
    rmSync(design(a), { recursive: true });
    await built(a);
    assert.deepEqual(digest(design(a)), x);
  });
});
test("生成の間、Builder・配布の入口・元の定義を変えない", () => {
  assert.deepEqual(source(), sources);
  assert.deepEqual(digest(definitions), originals);
  assert.deepEqual(
    digest(join(design(real.both), "Viewer")),
    digest(join(design(fake.one), "Viewer")),
  );
});
