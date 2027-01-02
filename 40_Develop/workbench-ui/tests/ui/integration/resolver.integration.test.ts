/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：参照の解決の順序と、不正な参照の拒否を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  registered,
  patch,
  theme,
  color,
  ref,
  read,
  px,
  fill,
  flat,
  rolesWith,
} from "../../../../design-system-builder/tests/support/theme.ts";
import {
  taken,
  warningText,
} from "../../../../design-system-builder/src/contracts/notice.ts";
import {
  load,
  output as folder,
  entriesOf,
} from "../../../../design-system-builder/tests/support/official.ts";
const { compile, resolveTokens } = await load("renderers/web/compiler");
const { valueAt } = await load("generator/design");
const { chooseFrom } = await load("viewer/common/choice");
const variant = (target, mutate) =>
  compile((file) => {
    const obj = read(file);
    if (file === target) mutate(obj);
    return obj;
  });
const base = compile(),
  B = "Semantic.Base.",
  C = "Semantic.Components.",
  tokens = (r, t) => r.semantic.crdd[t].tokens,
  of = (r, t, id) =>
    flat(
      (r.semantic.crdd[t].tokens[id] ?? r.semantic.crdd[t].usage[r.near(id)])
        .$value,
    );
const hexOf = (r, t, id) =>
  "#" +
  of(r, t, id)
    .components.map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase();
test("値の変更はそのテーマの参照と式だけへ届き、循環・欠損・色以外からの色の上書きは止まる", () => {
  const alt = compile(
    patch({
      [theme("default")]: { [`${B}Accent.Vivid.Color`]: color(0, 0.5, 0.5) },
    }),
  );
  // 鮮やかな強調色から式で作る面が変わり、別に決めた役割と、ほかのテーマは変わらない。
  assert.notDeepEqual(
    of(alt, "default", `${C}Avatar.Small.Background.Fill`),
    of(base, "default", `${C}Avatar.Small.Background.Fill`),
  );
  assert.deepEqual(
    of(alt, "default", `${B}Functional.Success.Color`),
    of(base, "default", `${B}Functional.Success.Color`),
  );
  assert.deepEqual(alt.semantic.crdd.lagoon, base.semantic.crdd.lagoon);
  assert.throws(
    () =>
      variant(
        "Standard/Brands/crdd/identity.tokens.json",
        (x) =>
          (x.color = { primary: { $type: "color", $value: "{brand.mark}" } }),
      ),
    /ここでは変えられない値/,
  );
  assert.throws(
    () => resolveTokens({ a: { $type: "color", $value: "{a}" } }),
    /参照の循環 a → a/,
  );
  assert.throws(
    () => resolveTokens({ a: { $type: "color", $value: "{b}" } }),
    /参照不足 a → b/,
  );
});
test("識別色との連動はテーマが明示したときだけ。条件の値は別に伝わる", () => {
  const alt = compile(
    patch({
      [theme("lagoon")]: { [`${B}Accent.Default.Color`]: ref("brand.mark") },
    }),
  );
  assert.deepEqual(
    of(alt, "lagoon", `${B}Accent.Default.Color`),
    base.marks.crdd.$value,
  );
  assert(
    alt.css.includes("--Semantic-Base-Accent-Default-Color:var(--brand-mark)"),
  );
  for (const id of [
    "Button.Primary.Background.Fill.Default",
    "FunctionBar.Primary.Background.Fill",
  ])
    assert.equal(hexOf(base, "lagoon", C + id), "#005862");
  const mobile = compile(
    undefined,
    undefined,
    rolesWith({ "Structural.Frame.PaddingInline@narrow": px(9) }),
  );
  assert(
    mobile.css.includes("--Semantic-Base-Structural-Frame-PaddingInline:9px"),
  );
  assert.deepEqual(mobile.semantic, base.semantic);
});
test("幅の条件の値には、解決した色で書く式を使えない", () => {
  const canvas = `{${B}Structural.Canvas.Color}`;
  for (const more of [
    { opaque: true },
    { against: { on: [canvas], least: 3 } },
  ])
    assert.throws(
      () =>
        compile(
          undefined,
          undefined,
          rolesWith({
            "Interactive.ActionHover.Color@narrow": {
              mix: [canvas, 50, canvas],
              ...more,
            },
          }),
        ),
      /opaque と against を書けない/,
    );
});
test("表示可否・固定・比較・無指定と復帰", () => {
  const f = (list, ...rest) => chooseFrom(list, ...rest),
    p = { one: "1", two: "2" };
  assert(f({}).reason);
  assert.equal(f({ one: "1" }, "bad", "", "全件").value, "one");
  assert.equal(f(p, "two", "one", "全件").value, "two");
  assert(f(p, "two", "one", "全件").disabled);
  assert.equal(f(p, "bad", "one").value, "one");
  assert.equal(f(p, "bad").value, "");
});
test("操作帯・作業面、ブランド・寸法・半径を相互に固定しない", () => {
  const W =
    "Semantic.Components.Application.Workbench.FunctionBar.Item.Background.Fill.";
  for (const [id, want] of entriesOf({
    [`${W}Selected`]: "#003239",
    [`${W}Hover`]: "#006571",
    [`${B}Interactive.Selected.Color`]: "#ECF8F6",
    [`${B}Interactive.ItemHover.Color`]: "#F2FAF9",
  }))
    assert.equal(hexOf(base, "lagoon", id), want, id);
  const mark = variant(
    "Standard/Brands/crdd/identity.tokens.json",
    (x) => (x.brand.mark = color(1, 1, 1)),
  );
  assert.notDeepEqual(mark.marks.crdd, base.marks.crdd);
  // 識別色と同じ値でも、連動を書いていないテーマは変わらない。変わるのは、連動を書いた ID とその利用側だけ。
  for (const [t, m] of entriesOf(base.semantic.crdd)) {
    const linked = (id) =>
        (m.links[id] ?? []).some((x) => x === "brand.mark" || linked(x)),
      all = (x) => ({ ...x.tokens, ...x.usage });
    for (const [id, v] of entriesOf(all(m)))
      if (!linked(id))
        assert.deepEqual(all(mark.semantic.crdd[t])[id], v, `${t} ${id}`);
  }
  assert(
    variant(
      "Standard/Brands/crdd/identity.tokens.json",
      (x) => (x.Semantic.Base.Typography.Sans.FontFamily.$value = ["Sample"]),
    ).css.includes('--Semantic-Base-Typography-Sans-FontFamily:"Sample"'),
  );
  for (const key of ["PaddingInline", "PaddingBlock"]) {
    const id = `Structural.Cell.${key}`,
      alt = compile(undefined, undefined, rolesWith({ [id]: px(11) }));
    for (const [t, m] of entriesOf(base.semantic.crdd))
      assert.deepEqual(
        Object.keys(m.tokens).filter(
          (k) =>
            JSON.stringify(m.tokens[k]) !==
            JSON.stringify(alt.semantic.crdd[t].tokens[k]),
        ),
        [B + id],
      );
  }
  const radius = `${B}Interactive.Control.Radius`,
    round = compile(
      patch({
        [theme("sky")]: { [radius]: { $type: "dimension", $value: px(9) } },
      }),
    );
  for (const t of Object.keys(base.semantic.crdd))
    assert.deepEqual(
      tokens(round, t),
      t === "sky"
        ? {
            ...tokens(base, t),
            [radius]: { $type: "dimension", $value: px(9) },
          }
        : tokens(base, t),
    );
});
test("不足・二重出力・書体の不正な重みを配布前に検出する", () => {
  assert.throws(
    () =>
      variant(
        "Standard/Brands/crdd/Themes/default.tokens.json",
        (x) => delete x.Semantic.Base.Structural.Canvas.Color,
      ),
    /必須の値がない/,
  );
  assert.throws(
    () =>
      registered(
        (s) =>
          s.brands.crdd.themeFiles.snow.push(s.brands.crdd.themeFiles.snow[0]),
        () => compile(),
      ),
    /重複/,
  );
  assert.throws(
    () =>
      compile(
        undefined,
        undefined,
        rolesWith({ "Typography.Semibold.FontWeight": 2000 }),
      ),
    /fontWeight|FontWeight/,
  );
  assert.throws(
    () =>
      variant(
        "Standard/Brands/crdd/Themes/sky.tokens.json",
        (x) => (x.color = { focus: color(1, 1, 1) }),
      ),
    /ここでは変えられない値/,
  );
  // style の中身を条件にすると、並びの親の style が一つ変わるだけで、中の全要素の計算がやり直しになる。
  assert.doesNotMatch(base.css, /\[style\b/);
  assert.match(base.css, /\[data-layers~="--/);
  for (const line of base.css.split("\n")) {
    const names = Array.from(line.matchAll(/--([\w-]+):/g), (m) => m[1]);
    assert.equal(names.length, new Set(names).size);
  }
});
test("今の方式では効かない値は保って知らせ、解けない Fixed は止める", () => {
  // 以前は、効かない値も止めていた。方式を変えたときに効く値なので、消さずに知らせる。
  const size = `${C}Container.Base.Container.Width`,
    mode = `${C}Container.Base.Container.WidthMode`,
    wide = { $type: "dimension", $value: px(240) },
    fixed = { $type: "keyword", $value: "Fixed" },
    made = (values) => {
      taken();
      const r = compile(patch({ [theme("sky")]: values }));
      return [
        r.semantic.crdd.sky.usage[r.near(size)].$value,
        taken().filter((w) => w.kind === "idle"),
      ];
    };
  const [kept, said] = made({ [size]: wide });
  assert.deepEqual(kept, px(240));
  assert.equal(said.length, 1);
  assert.match(
    warningText(said[0]),
    /Container\.Base .*Container\.Width.*Fixed.*sky/,
  );
  assert.deepEqual(made({ [size]: wide, [mode]: fixed }), [px(240), []]);
  assert.throws(() => made({ [mode]: fixed }), /寸法/);
  assert.throws(
    () => made({ [size]: { $type: "dimension", $value: px(-1) } }),
    /-1|負|範囲/,
  );
});
test("幅だけで決めず、入力方式を重ねた後に参照を解決する", () => {
  // 狭い幅のときだけ、粗い入力で変わる高さを参照する。
  const id = `${B}Structural.Frame.PaddingInline`,
    alt = compile(
      undefined,
      undefined,
      rolesWith({
        "Structural.Frame.PaddingInline@narrow": `{${B}Interactive.Control.Height}`,
      }),
    );
  const height = `${B}Interactive.Control.Height`,
    here = { brand: "crdd", theme: "default" },
    at = (on) => valueAt(alt, id, here, on).$value.value;
  assert.deepEqual(
    [
      at({}),
      at({ coarse: true }),
      at({ narrow: true }),
      at({ narrow: true, coarse: true }),
    ],
    [20, 20, 36, 44],
  );
  // 画面へは参照のまま渡すので、入力方式の条件はどの幅でも後から効く。
  assert.equal(alt.conditions.narrow[id].$value, `{${height}}`);
  assert.match(
    alt.css,
    /@media\(max-width:880px\)\{[^@]*--Semantic-Base-Structural-Frame-PaddingInline:var\(--Semantic-Base-Interactive-Control-Height\)/,
  );
  // 線の太さを変えても、余白の値は変わらない。
  const stroke = compile(
    undefined,
    undefined,
    rolesWith({ "Interactive.Focus.Width": px(6) }),
  );
  for (const id of ["Structural.Cell.PaddingInline", "Spacing.L4.Size"])
    assert.deepEqual(
      tokens(stroke, "default")[B + id],
      tokens(base, "default")[B + id],
    );
});
test("操作帯の背景とつまみを、本文や境界の役割と取り違えない", () => {
  const top = `${C}TitleBar.Primary.Background.Fill`,
    bar = `${C}FunctionBar.Primary.Background.Fill`,
    thumb = `${C}ScrollBar.Vertical.Thumb.Fill.`;
  assert.equal(hexOf(base, "default", top), "#091422");
  assert.equal(hexOf(base, "default", bar), "#080F1E");
  assert.equal(hexOf(base, "default", `${thumb}Hover`), "#46D2FF");
  assert.equal(of(base, "default", `${thumb}Hover`).alpha, 0.36);
  for (const id of [bar, top, `${B}Structural.BandDivider.Color`])
    assert.equal(hexOf(base, "lagoon", id), "#005862");
  for (const name of ["sky", "snow", "lagoon"]) {
    // 明るいテーマのつまみは、補足文字の色へ追従する不透明な色。
    const alt = compile(
      patch({
        [theme(name)]: {
          [`${B}Structural.Secondary.Color`]: color(0.1, 0.2, 0.3),
        },
      }),
    );
    assert.notDeepEqual(
      of(alt, name, `${thumb}Default`),
      of(base, name, `${thumb}Default`),
    );
    assert.equal(of(alt, name, `${thumb}Default`).alpha, 1);
  }
  // 注意の淡い面は、注意の文字と同じ色の透過で、別の黄色を持たない。
  assert.equal(
    hexOf(base, "lagoon", `${C}Badge.Filled.Background.Fill.Warning`),
    hexOf(base, "lagoon", `${B}Functional.Warning.Color`),
  );
});
test("旧い基本色の台帳と色の中間キーを、どのファイルからも受けない", () => {
  const old = { Color: { White: { Pure: { Solid: color(1, 1, 1) } } } };
  for (const file of [
    "Standard/Brands/crdd/identity.tokens.json",
    "Standard/Brands/crdd/Themes/snow.tokens.json",
  ])
    for (const add of [
      (x) => (x.Primitive = old),
      (x) => (x.color = { focus: color(1, 1, 1) }),
    ])
      assert.throws(() => variant(file, add), /ここでは変えられない値/, file);
  const made = JSON.stringify([base.semantic, base.entries]) + base.css;
  assert.doesNotMatch(made, /Primitive|["{]color\.[a-z]/);
});
test("配布する値は、共通の値と全テーマの色を ID で引ける", () => {
  const output = JSON.parse(
      readFileSync(
        join(folder, "Products/Workbench/semantic.tokens.json"),
        "utf8",
      ),
    ),
    text = JSON.stringify(output);
  assert(!text.includes("Primitive"));
  for (const [t, m] of entriesOf(base.semantic.crdd))
    for (const id of Object.keys(m.tokens))
      assert(text.includes(id), `${t} ${id}`);
  for (const id of Object.keys(tokens(base, "default")))
    assert(base.css.includes(`--${id.replaceAll(".", "-")}:`), id);
});
test("不透明化した式は、混合元が変わっても不透明なまま、色だけが追従する", () => {
  for (const [name, from] of [
    ["Accent.Default", 0.95],
    ["Functional.Success", 0.95],
    ["Functional.Warning", 0.95],
    ["Functional.Error", 0.95],
  ]) {
    const id = `${B + name}.Color`,
      f = base.semantic.crdd.default.formulas[id];
    assert(f?.opaque, id);
    const change = (x) => {
      const v = structuredClone(
        x.Semantic.Base[String(name).split(".")[0]][String(name).split(".")[1]]
          .Color.$value,
      );
      v.mix[2] = { colorSpace: "srgb", components: [0, 0, 0], alpha: from };
      x.Semantic.Base[String(name).split(".")[0]][
        String(name).split(".")[1]
      ].Color.$value = v;
    };
    const after = variant(
      "Standard/Brands/crdd/Themes/default.tokens.json",
      change,
    );
    assert.equal(of(base, "default", id).alpha, 1);
    assert.equal(of(after, "default", id).alpha, 1);
    assert.notDeepEqual(
      of(after, "default", id).components,
      of(base, "default", id).components,
    );
  }
});
test("同じ値でも、カード枠とつまみは独立して割り当てられる", () => {
  for (const [t, id, other] of [
    [
      "default",
      `${C}Container.Card.Border.Fill.Default`,
      `${B}Structural.Divider.Color`,
    ],
    [
      "holographic",
      `${C}ScrollBar.Vertical.Thumb.Fill.Default`,
      `${B}Structural.Outline.Color`,
    ],
  ]) {
    assert.deepEqual(of(base, t, id), of(base, t, other), id);
    const alternate = compile(
      patch({ [theme(t)]: { [id]: fill(color(0.1, 0.2, 0.3, 0.4)) } }),
    );
    assert.notDeepEqual(of(alternate, t, id), of(base, t, id));
    assert.deepEqual(of(alternate, t, other), of(base, t, other));
  }
});
