/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：色の割り当てが、値・参照・式だけで決まり、意図した範囲だけ変わることを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { must } from "../../../src/contracts/must.ts";
import {
  withProbe,
  patch,
  theme,
  identity,
  color,
  fill,
  fillRef,
  flat,
  ref,
  read,
} from "../../support/theme.ts";
import { copy, load, structure, entriesOf } from "../../support/official.ts";
const { resolve } = await load("resolver/resolve");
const { parse } = await load("contracts/json");
const { definitions } = await load("@product/definitions");
const { logical } = await load("registry/logical");
const { idOf } = await load("contracts/attributes");
const { valueAt, routeOf, derivedOf } = await load("generator/design");
const { evaluate, none } = await load("contracts/color");
const { references, solid } = await load("contracts/token-types");
const { roles, prefix } = await load("@product/roles");
const { catalog } = await load("@product/catalog");
const { trail, palette, states, contrasts } = await load("resolver/palette");
// 色の割り当て：値・参照・式の三つだけで決め、役割ごとに独立して、または意図した範囲だけ一緒に変わる。
const base = resolve(),
  themes = Object.keys(base.semantic.crdd),
  B = "Semantic.Base.",
  C = "Semantic.Components.",
  red = color(1, 0, 0);
const run = (files, mutate?) => resolve(patch(files, mutate));
const env = (t) => ({ brand: "crdd", theme: t }),
  conditions = [
    {},
    { narrow: true },
    { coarse: true },
    { narrow: true, coarse: true },
  ];
const ids = [...logical.nodes.values()].flatMap((n) =>
  [...n.slots.values()].flatMap((s) =>
    Object.keys(s.cells).map((state) => idOf(n, s.path, state)),
  ),
);
const value = (r, id, t, c = {}) =>
  JSON.stringify(
    flat(
      id.startsWith(B)
        ? r.semantic.crdd[t].tokens[id].$value
        : valueAt(r, id, env(t), c).$value,
    ),
  );
const types = new Map(
    [...logical.nodes.values()].flatMap((n) =>
      [...n.slots.values()].flatMap((s) =>
        Object.keys(s.cells).map((state) => [idOf(n, s.path, state), s.type]),
      ),
    ),
  ),
  logicalType = (id) => types.get(id);
/** 標準から変わった論理 ID。 */
const first = new Map(),
  was = (t, c) => {
    const k = t + JSON.stringify(c);
    if (!first.has(k))
      first.set(k, new Map(ids.map((id) => [id, value(base, id, t, c)])));
    return first.get(k);
  };
const moved = (r, t, c = {}) =>
  ids.filter((id) => value(r, id, t, c) !== was(t, c).get(id));
const every = (name, token, check) => {
  for (const t of themes)
    check(run({ [theme(t)]: { [`${B + name}.Color`]: token } }), t);
};
/** 式の材料の ID。 */
const made = (r, x, t) => {
  const f = derivedOf(r, x, env(t));
  return f
    ? references(Array.isArray(f) ? "fill" : "color", f).map((x) => x.id)
    : [];
};
/** 経路と式の材料に、その役割を含むか。 */
const reaches = (r, id, to, t) => {
  const seen = new Set();
  const go = (x) => {
    if (seen.has(x)) return false;
    seen.add(x);
    return (
      x === to ||
      routeOf(r, x, env(t)).some((y) => y === to) ||
      made(r, x, t).some(go) ||
      routeOf(r, x, env(t)).slice(1).some(go)
    );
  };
  return go(id);
};

test("成功だけを変えると、成功の文字と淡い面が追従し、差分の追加は変わらない。異常と削除、逆方向も同じ", () => {
  const find = (re) => ids.filter((id) => re.test(id));
  for (const [name, own, other] of [
    [
      "Functional.Success",
      /Badge\.Filled\.(Text|Background)\.Fill\.Success$/,
      /^Semantic\.Components\.(DiffViewer|ChangedFileItem)\.\w+\.(Increase\.Fill|Line\.Fill\.Added|Mark\.Fill\.Added)$/,
    ],
    [
      "Functional.Error",
      /Badge\.Filled\.(Text|Background)\.Fill\.Error$/,
      /^Semantic\.Components\.(DiffViewer|ChangedFileItem)\.\w+\.(Decrease\.Fill|Line\.Fill\.Removed|Mark\.Fill\.Removed)$/,
    ],
  ] as [string, RegExp, RegExp][]) {
    const mine = find(own),
      theirs = find(other);
    assert.equal(mine.length, 2, name);
    assert(theirs.length >= 4, `${name} ${theirs}`);
    every(name, red, (r, t) => {
      const m = moved(r, t);
      for (const id of mine) assert(m.includes(id), `${t} ${id}`);
      for (const id of theirs) assert(!m.includes(id), `${t} ${id}`);
    });
    every(
      name === "Functional.Success" ? "Change.Added" : "Change.Removed",
      color(0, 0, 1),
      (r, t) => {
        const m = moved(r, t);
        for (const id of theirs) assert(m.includes(id), `${t} ${id}`);
        for (const id of mine) assert(!m.includes(id), `${t} ${id}`);
      },
    );
  }
});
test("項目ホバーは常設の面を変えず、画面下地は強調面の文字を変えない", () => {
  const still = [
    "MarkdownViewer.Primary.QuoteBackground.Fill",
    "MarkdownViewer.Primary.CodeBlock.Fill",
    "AccordionItem.Primary.Region.Header.Background.Fill",
    "DiffViewer.Split.Placeholder.Fill",
  ].map((x) => C + x);
  for (const id of still) assert(ids.includes(id), id);
  const letters = [
    "Button.Primary.Text.Fill.Default",
    "SegmentedControl.Primary.Text.Fill.Selected",
    "SegmentedControl.Compact.Text.Fill.Selected",
    "Timeline.Primary.TodayText.Fill",
  ].map((x) => C + x);
  for (const id of letters) assert(ids.includes(id), id);
  every("Interactive.ItemHover", red, (r, t) => {
    assert.equal(
      value(r, `${B}Structural.SubtleSurface.Color`, t),
      value(base, `${B}Structural.SubtleSurface.Color`, t),
    );
    const m = moved(r, t);
    assert(
      m.length > 0 &&
        m.every((id) =>
          reaches(base, id, `${B}Interactive.ItemHover.Color`, t),
        ),
      t,
    );
    for (const id of still) assert(!m.includes(id), `${t} ${id}`);
  });
  every("Structural.Canvas", red, (r, t) => {
    const m = moved(r, t);
    for (const id of letters) assert(!m.includes(id), `${t} ${id}`);
  });
  // 逆に、常設の面だけ・強調面の文字だけを変えると、つながる場所は変わり、離した側は変わらない。
  every("Structural.SubtleSurface", red, (r, t) => {
    const m = moved(r, t);
    for (const id of still) assert(m.includes(id), `${t} ${id}`);
    assert.equal(
      value(r, `${B}Interactive.ItemHover.Color`, t),
      value(base, `${B}Interactive.ItemHover.Color`, t),
    );
  });
  every("Accent.OnAccent", red, (r, t) => {
    const m = moved(r, t);
    for (const id of letters) assert(m.includes(id), `${t} ${id}`);
    assert.equal(
      value(r, `${B}Structural.Canvas.Color`, t),
      value(base, `${B}Structural.Canvas.Color`, t),
    );
  });
});
const paths = new Map(),
  routes = (t) => {
    if (!paths.has(t))
      paths.set(t, new Map(ids.map((x) => [x, routeOf(base, x, env(t))])));
    return paths.get(t);
  };
test("共通の役割を一つ変えると、参照でつながる属性はすべて新しい色になり、つながらない属性とほかのテーマは変わらない", () => {
  const token = color(0.123, 0.456, 0.789),
    want = JSON.stringify(token.$value);
  // 一つおきのテーマをまとめて変え、残りのテーマが変わらないことを同時に確かめる。
  for (const name of Object.keys(roles)
    .filter((k) => roles[k]?.type === "color")
    .map((k) => k.slice(0, -6)))
    for (const turn of [0, 1]) {
      const id = `${B + name}.Color`,
        on = themes.filter((_, i) => i % 2 === turn),
        r = run(Object.fromEntries(on.map((t) => [theme(t), { [id]: token }])));
      for (const t of themes.filter((t) => !on.includes(t)))
        assert.deepEqual(
          r.semantic.crdd[t],
          base.semantic.crdd[t],
          `${name} ${t}`,
        );
      for (const t of on)
        for (const c of name === "Accent.Default" ? conditions : [{}])
          for (const x of ids) {
            const v = value(r, x, t, c);
            if (routes(t).get(x).includes(id))
              assert.equal(v, want, [name, t, x].join(" "));
            else if (logicalType(x) !== "shadow" && v !== was(t, c).get(x))
              assert(reaches(base, x, id, t), [name, t, x].join(" "));
          }
    }
});
test("ブランドの識別色は、テーマと部品の色・式の材料から参照できる", () => {
  const mark = base.marks.crdd.$value,
    part = `${C}Badge.Filled.Text.Fill.Success`,
    accent = `${B}Accent.Default.Color`,
    danger = `${C}Badge.Filled.Text.Fill.Error`;
  const r = run({
    [theme("sky")]: {
      [part]: fill(ref("brand.mark")),
      [accent]: ref("brand.mark"),
      [danger]: fill({ $value: { opacity: ["{brand.mark}", 50] } }),
    },
  });
  for (const id of [part, accent])
    assert.deepEqual(JSON.parse(value(r, id, "sky")), mark, id);
  assert.deepEqual(JSON.parse(value(r, danger, "sky")), {
    ...mark,
    alpha: mark.alpha / 2,
  });
  const p = palette(r, "crdd", "sky");
  assert.equal(trail(p, part).next[0].id, "brand.mark");
  assert.equal(trail(p, danger).next[0].id, "brand.mark");
  assert(states(p).length && contrasts(p).pairs.length);
  assert.throws(() =>
    run({
      [theme("sky")]: {
        [`${C}Badge.Filled.Container.Height`]: {
          $type: "dimension",
          $value: "{brand.mark}",
        },
      },
    }),
  );
});
test("テーマの差は、参照・値・式のどれでも書け、外すと元の参照へ戻る", () => {
  const id = `${C}Badge.Filled.Text.Fill.Success`,
    file = theme("sky"),
    alias = run({ [file]: { [id]: fill(ref(`${B}Change.Added.Color`)) } });
  assert.deepEqual(routeOf(alias, id, env("sky")).slice(0, 2), [
    id,
    `${B}Change.Added.Color`,
  ]);
  assert.equal(
    value(alias, id, "sky"),
    value(base, `${B}Change.Added.Color`, "sky"),
  );
  const mixed = run({
    [file]: {
      [id]: fill({
        $value: {
          mix: [
            `{${B}Functional.Success.Color}`,
            40,
            { colorSpace: "srgb", components: [0, 0, 0], alpha: 1 },
          ],
        },
      }),
    },
  });
  const from =
    base.semantic.crdd.sky.tokens[`${B}Functional.Success.Color`].$value
      .components;
  for (const [i, v] of flat(
    valueAt(mixed, id, env("sky")).$value,
  ).components.entries())
    assert(Math.abs(v - from[i] * 0.4) < 1e-12);
  assert.equal(made(mixed, id, "sky")[0], `${B}Functional.Success.Color`);
  const faded = run({
    [file]: {
      [id]: fill({
        $value: { opacity: [`{${B}Functional.Success.Color}`, 25] },
      }),
    },
  });
  assert.equal(flat(valueAt(faded, id, env("sky")).$value).alpha, 0.25);
  // 外した（書かない）状態は、標準と同じ。ほかのテーマも変わらない。
  assert.deepEqual(
    run({ [file]: { [id]: undefined } }).semantic,
    base.semantic,
  );
  for (const r of [alias, mixed, faded])
    for (const t of themes.filter((t) => t !== "sky"))
      for (const x of ids)
        assert.equal(value(r, x, t), value(base, x, t), `${t} ${x}`);
});
test("ブランドの差よりテーマの差が優先し、テーマの差を外すとブランドの差へ戻る", () => {
  const id = ids.find((x) =>
      /^Semantic\.Components\.Badge\.Filled\.Text\.Fill\./.test(x),
    ),
    blue = fill(color(0, 0, 1));
  const both = run({
      [identity]: { [id]: blue },
      [theme("sky")]: { [id]: fill(red) },
    }),
    brand = run({ [identity]: { [id]: blue } });
  assert.deepEqual(flat(valueAt(both, id, env("sky")).$value), red.$value);
  assert.deepEqual(valueAt(both, id, env("snow")).$value, blue.$value);
  assert.deepEqual(valueAt(brand, id, env("sky")).$value, blue.$value);
});
test("入れ子の部品：一つのテーマで部品の色を変えると、その部品を使う場所へ届き、共通の役割・ほかの部品・ほかのテーマは変わらない", () => {
  const id = `${C}Container.Panel.Header.Background.Fill`,
    r = run({ [theme("snow")]: { [id]: fill(red) } }),
    m = moved(r, "snow");
  assert(m.includes(id) && m.length > 1);
  assert(
    m.every((x) => reaches(r, x, id, "snow")),
    m.filter((x) => !reaches(r, x, id, "snow")).join(),
  );
  assert.deepEqual(r.semantic.crdd.snow.tokens, base.semantic.crdd.snow.tokens);
  for (const t of themes.filter((t) => t !== "snow"))
    assert.deepEqual(moved(r, t), []);
  // Workbench の画面枠だけの差は、標準の部品へ届かない。
  const bar = ids.find(
      (x) =>
        x.startsWith(`${C}Application.Workbench.`) &&
        /FunctionBar\.Background\.Fill$/.test(x),
    ),
    w = run({ [theme("snow")]: { [bar]: fill(red) } });
  assert.deepEqual(
    moved(w, "snow").filter((x) => !x.startsWith(`${C}Application.Workbench.`)),
    [],
  );
});
test("共通の役割だけを参照する製品固有の部品は、テーマへ書き足さずに全テーマで解決できる", () => {
  // 今ある製品固有の部品のうち、どのテーマにも差を持たないものは、本番の解決だけで全テーマの色が決まる。
  const own = catalog
    .filter((x) => x.custom)
    .map((x) => x.key)
    .filter(
      (k) =>
        !themes.some((t) =>
          Object.keys(base.differences.crdd[t]).some((id) =>
            id.startsWith(`${C + k}.`),
          ),
        ),
    );
  const colors = ids.filter(
    (id) =>
      logicalType(id) === "fill" && own.some((k) => id.startsWith(`${C + k}.`)),
  );
  assert(own.length >= 5 && colors.length > 50);
  for (const t of themes)
    for (const id of colors) {
      const v = JSON.parse(value(base, id, t));
      assert(v.components.length === 3 && v.alpha >= 0, `${t} ${id}`);
    }
  // 新しく足す場合：定義の組み立てと、式の計算を確かめる。
  const probe = {
    kind: "Components",
    owner: "ProbeNotice",
    variants: ["Primary"],
    attributes: ["Background", "Text"].map((part, i) => ({
      part,
      property: "Fill",
      source: solid(
        i
          ? "Base.Functional.Warning.Color"
          : "Opacity(Base.Functional.Warning.Color,12%)",
      ),
      variant: ["Primary"],
    })),
  };
  const kinds = new Map([
      ...catalog.map((x) => [x.key, "Components"]),
      ["ProbeNotice", "Components"],
    ]),
    customs = new Set([
      ...catalog.filter((x) => x.custom).map((x) => x.key),
      "ProbeNotice",
    ]);
  const made = structure([...definitions, probe], kinds, customs),
    node = made.nodes.get("ProbeNotice.Primary");
  for (const [path, source] of [
    ["Background.Fill", "Opacity(Base.Functional.Warning.Color,12%)"],
    ["Text.Fill", "Base.Functional.Warning.Color"],
  ])
    assert.deepEqual(node.slots.get(path).cells[""].source, solid(source));
  for (const t of themes) {
    const at = (id) => base.semantic.crdd[t].tokens[id].$value,
      w = at(`${B}Functional.Warning.Color`);
    const made = evaluate(
      { mix: [{ ref: `${B}Functional.Warning.Color` }, 12, null] },
      at,
    );
    assert(
      made.components.every((v, i) => Math.abs(v - w.components[i]) < 1e-12) &&
        Math.abs(made.alpha - w.alpha * 0.12) < 1e-12,
    );
  }
  // 標準の部品から製品固有の部品は参照できない。
  const bad = copy(definitions);
  bad.find((d) => d.owner === "Badge").uses = [
    {
      part: "Extra",
      of: "ProbeNotice.Primary",
      variant: bad.find((d) => d.owner === "Badge").variants,
    },
  ];
  assert.throws(() => structure([...bad, probe], kinds, customs), /向き/);
  assert(!JSON.stringify(definitions).includes("ProbeNotice"));
});
test("誤った指定を、ID と経路を示して拒む", () => {
  const focus = `${B}Interactive.Focus.Color`,
    accent = `${B}Accent.Default.Color`,
    f = theme("sky"),
    set = (id, v?) => () =>
      run({
        [f]: {
          [id]: v === undefined ? undefined : { $type: "color", $value: v },
        },
      });
  const white = { colorSpace: "srgb", components: [1, 1, 1], alpha: 1 };
  for (const [name, go, reason] of [
    [
      "循環",
      set(accent, `{${focus}}`),
      /参照の循環 .*Accent\.Default\.Color → .*Focus\.Color → .*Accent\.Default/,
    ],
    [
      "式を通る循環",
      set(accent, {
        mix: [`{${B}Interactive.ActionHover.Color}`, 50, white],
      }),
      /参照の循環/,
    ],
    [
      "自己参照",
      set(accent, `{${accent}}`),
      /sky .*Accent\.Default\.Color：自分自身の参照/,
    ],
    [
      "参照切れ",
      set(accent, `{${B}Accent.Missing.Color}`),
      /参照先がない .*Accent\.Missing/,
    ],
    ["定義にない ID", set(`${B}Accent.Missing.Color`, white), /定義にない/],
    ["型の違う参照", set(accent, `{${B}Spacing.L4.Size}`), /参照先の型/],
    [
      "型の違う値",
      () => run({ [f]: { [accent]: { $type: "number", $value: 1 } } }),
      /型が違う/,
    ],
    [
      "共通から部品",
      set(accent, `{${C}Badge.Filled.Text.Fill.Success}`),
      /共通の役割から部品への参照/,
    ],
    [
      "標準から Custom",
      () =>
        run({
          [f]: {
            [`${C}Badge.Filled.Text.Fill.Success`]: fillRef(
              must(
                ids.find(
                  (x) => x.startsWith(`${C}WorkCard.`) && /\.Fill/.test(x),
                ),
              ),
            ),
          },
        }),
      /標準から Custom/,
    ],
    [
      "旧い基本色",
      set(accent, "{Primitive.Color.White.Pure.Solid}"),
      /参照は Semantic の ID/,
    ],
    [
      "範囲外の成分",
      set(accent, { ...white, components: [2, 0, 0] }),
      /sRGB の範囲外/,
    ],
    [
      "範囲外の不透明度",
      set(accent, { ...white, alpha: 1.1 }),
      /sRGB の範囲外/,
    ],
    [
      "別の色空間",
      set(accent, { ...white, colorSpace: "oklch" }),
      /sRGB の範囲外/,
    ],
    ["CSS の文字列", set(accent, "#ffffff"), /参照は Semantic の ID/],
    ["比率", set(accent, { mix: [white, 100, white] }), /混色の比率/],
    ["材料の不足", set(accent, { mix: [white, 50] }), /式の形/],
    [
      "不透明化だけ",
      set(accent, { opacity: [white, 50], opaque: true }),
      /式の形/,
    ],
    [
      "必要な色の欠落",
      set(accent),
      /crdd\/sky 必須の値がない .*Accent\.Default\.Color/,
    ],
    [
      "共通の役割の寸法の単位",
      () =>
        run({
          [f]: {
            [`${B}Spacing.L4.Size`]: {
              $type: "dimension",
              $value: { value: 1, unit: "%" },
            },
          },
        }),
      /共通の役割の寸法は px だけ/,
    ],
  ] as [string, () => unknown, RegExp][])
    assert.throws(go, reason, name);
  // 定義側の式。
  const recipe = (source) => () => {
    const l = copy(definitions);
    l
      .find((d) => d.owner === "Badge")
      .attributes.find((a) => a.property === "Fill").source = solid(source);
    structure(
      l,
      new Map(catalog.map((x) => [x.key, "Components"])),
      new Set(catalog.filter((x) => x.custom).map((x) => x.key)),
    );
  };
  for (const [source, reason] of [
    ["color.good", /値の書き方が不正.*color\.good/],
    ["#fff", /値の書き方が不正.*#fff/],
    ["Mix(Base.Accent.Default.Color,82%)", /色の式が不正/],
    ["Opacity(Base.Accent.Default.Color,0%)", /混色の比率/],
    [
      "Opacity(Base.Accent.Missing.Color,10%)",
      /共通の役割なし.*Accent\.Missing/,
    ],
    ["Opacity(Base.Spacing.L4.Size,10%)", /共通の役割の型が違う.*Spacing\.L4/],
  ] as [string, RegExp][])
    assert.throws(recipe(source), reason, source);
  // 値と同じ階層に書いた別の ID。
  assert.throws(
    () =>
      run(
        {},
        {
          [f]: (d) => {
            d.Semantic.Base.Accent.Default.Color.Extra = {
              $type: "color",
              $value: white,
            };
          },
        },
      ),
    /対応外の定義 .*Accent\.Default\.Color\.Extra/,
  );
  // 同じ階層の同じキー。
  assert.throws(
    () => parse('{"a":{"b":1,"b":2}}', "x.json"),
    /定義の重複 x\.json a\.b/,
  );
  assert.doesNotThrow(() =>
    parse('{"a":{"b":1},"c":{"b":"\\"b\\":"},"d":[{"b":1},{"b":2}]}', "x.json"),
  );
});
test("混色・透過・不透明化は、sRGB の成分を不透明度で重み付けし、途中で丸めない", () => {
  const a = { colorSpace: "srgb", components: [1, 0, 0], alpha: 0.5 },
    b = { colorSpace: "srgb", components: [0, 0, 1], alpha: 1 },
    at = () => none;
  const m = evaluate({ mix: [{ color: a }, 40, { color: b }] }, at);
  assert(
    Math.abs(m.alpha - 0.8) < 1e-12 &&
      Math.abs(m.components[0] - 0.25) < 1e-12 &&
      Math.abs(m.components[2] - 0.75) < 1e-12,
  );
  assert.deepEqual(
    evaluate({ mix: [{ color: a }, 40, { color: b }], opaque: true }, at),
    { ...m, alpha: 1 },
  );
  const o = evaluate({ mix: [{ color: a }, 10, null] }, at);
  assert.deepEqual(o.components, a.components);
  assert(Math.abs(o.alpha - 0.05) < 1e-12);
});
test("テーマの追加：必要な色を持つファイルを一つ足せば解決し、足りなければ別のテーマで補わずに止まる", () => {
  const load = (drop) => (file) => {
    if (file === "Standard/Brands/crdd/Themes/probe.tokens.json")
      return patch({ [theme("snow")]: drop ? { [drop]: undefined } : {} })(
        theme("snow"),
      );
    const d = read(file);
    return d;
  };
  const probe = (drop?) => withProbe(() => resolve(load(drop)), "snow"),
    r = probe();
  assert.deepEqual(r.semantic.crdd.probe, r.semantic.crdd.snow);
  const required = entriesOf(roles)
    .filter(([k, x]) => x.value === null && !k.endsWith(".FontFamily"))
    .map(([k]) => prefix + k);
  assert(required.length > 0);
  for (const id of required)
    assert.throws(
      () => probe(id),
      (e: Error) => e.message.includes("crdd/probe") && e.message.includes(id),
      id,
    );
});
