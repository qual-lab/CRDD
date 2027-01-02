/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：Web の描画との接続と、生成した CSSを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fill,
  flat,
  patch,
  read,
  rolesWith,
  theme,
  withProbe,
} from "../../support/theme.ts";
import { load, entriesOf, type Free } from "../../support/official.ts";
import { definitions as home, walk } from "../../support/area.ts";
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const { input } = await load("@product/runtime");
const { compile } = await load("renderers/web/compiler");
const { connect } = await load("renderers/web/connect");
const { complete } = await load("renderers/web/compose");
const { drawing } = await load("renderers/web/table");
const { generate } = await load("generator/appearance");
const { logical } = await load("registry/logical");
const connections = complete(logical);
const { idOf } = await load("contracts/attributes");
const { routeOf, valueAt } = await load("generator/design");
const { blurCSS, valueCSS, cssColor } = await load("renderers/web/bindings");

// Web の接続：描き方だけを変えても共通は変わらず、描けない属性・誤った接続は場所を示して知らせる。
const edit = (owner, change) =>
  connections.map((c) => {
    if (c.owner !== owner) return c;
    const x = structuredClone(c);
    change(x);
    return x;
  });
const failed = (owner, change) => {
  try {
    connect(logical, edit(owner, change));
  } catch (e) {
    return (e as Error).message;
  }
  return "";
};
test("Button の class・描き方だけを変えると画面の CSS だけが変わり、値・公開契約・参照の記録は変わらない", () => {
  const swap = (v) =>
    typeof v === "string"
      ? v.replaceAll(".button", ".press")
      : Object.fromEntries(entriesOf(v).map(([k, x]) => [k, swap(x)]));
  const links = edit("Button", (c) => {
      c.roots = swap(c.roots);
      c.parts = swap(c.parts);
      c.states = swap(c.states);
      c.css = { ...c.css, "Container.Height": "minHeight" };
    }),
    next = compile(undefined, links);
  assert(
    next.css.includes(".press[data-variant=") &&
      !/\.button[[{,:]/.test(next.css),
  );
  assert.match(next.css, /min-height:var\(--bind-Button-Container-Height\)/);
  // 変わるのは Button の描画の行だけ。
  const before = input.css.split("\n"),
    after = next.css.split("\n");
  assert.equal(after.length, before.length);
  for (const [i, line] of before.entries())
    if (line !== after[i])
      assert.match(line, /--bind-Button-/, line.slice(0, 120));
  assert.deepEqual(next.semantic, input.semantic);
  assert.deepEqual(next.conditions, input.conditions);
  const plain = ({
    target: _,
    cssProperty: _c,
    local: _l,
    mark: _m,
    size: _s,
    ...e
  }) => e;
  assert.deepEqual(next.entries.map(plain), input.entries.map(plain));
  assert.equal(generate(logical, next).text, generate().text);
  assert.equal(
    drawing(connect(logical, links)),
    drawing(),
    "局所変数の名前は部位の ID だけで決まる",
  );
});
test("接続を一つ外すと、描けない部品・Variant・部位・属性・状態を示す", () => {
  const message = failed("Button", (c) => {
    delete c.parts["Background.Fill"];
  });
  assert.match(
    message,
    /描画の接続がない Button \/ Primary \/ Background\.Fill（Default・Hover/,
  );
  assert.match(message, /Button \/ Danger \/ Background\.Fill/);
  assert.match(
    (() => {
      try {
        connect(
          logical,
          connections.filter((c) => c.owner !== "Divider"),
        );
      } catch (e) {
        return (e as Error).message;
      }
    })(),
    /Divider \/ Horizontal \/ Line/,
  );
});
test("誤った接続（二重・列挙値・根・重複）を拒む", () => {
  for (const [name, owner, change, expected] of [
    [
      "二重の描画",
      "Button",
      (c) => {
        c.css = { "Container.Height": "borderRadius" };
        c.css["Container.Radius"] = "borderRadius";
        c.parts["Container.Height"] = c.parts["Container.Radius"];
      },
      /二重 Button/,
    ],
    [
      "CSS の値へ変えられない列挙値",
      "Frame",
      (c) => {
        delete c.marks["Container.Scroll"];
        c.parts["Container.Scroll"] = c.parts["Container.Align"];
        c.css["Container.Scroll"] = "overflow";
      },
      /CSS の値へ変えられない列挙値.* Frame \/ Primary \/ Container\.Scroll/,
    ],
    [
      "不正な変数の名前",
      "Button",
      (c) => {
        c.css["Container.Radius"] = "--";
      },
      /CSS の変数の名前が不正 Button \/ Primary \/ Container\.Radius .* --/,
    ],
    [
      "根がない",
      "Button",
      (c) => {
        delete c.roots.Danger;
      },
      /根の接続がない Button \/ Danger/,
    ],
  ] as [string, string, (c: Free) => void, RegExp][])
    assert.match(failed(owner, change), expected, name);
  assert.throws(
    () => connect(logical, [...connections, connections[0]]),
    /接続の重複/,
  );
  assert.throws(
    () =>
      connect(
        logical,
        connections.filter((c) => c.owner !== "Image"),
      ),
    /描画の接続がない Image/,
  );
  assert.equal(
    failed("Button", () => {}),
    "",
  );
});

/** 画面の CSS で、ある環境・条件の根（.system）に効く変数を解く。詳細度と記述順だけを扱う。 */
function screen(css, theme, { narrow = false, coarse = false }) {
  const found = new Map(),
    split = (text, mark) => {
      const out = [];
      let depth = 0,
        quote = false,
        now = "";
      for (const ch of text) {
        if (ch === '"') quote = !quote;
        if (!quote && ch === "(") depth++;
        if (!quote && ch === ")") depth--;
        if (ch === mark && !depth && !quote) {
          out.push(now);
          now = "";
        } else now += ch;
      }
      return [...out, now];
    };
  const rule = (selector, body) => {
    let strength = -1;
    for (const one of split(selector, ",")) {
      const group = /^:is\((.*)\)$/.exec(one.trim()),
        list = group ? group[1].split(",") : [one.trim()],
        weight = (x) => (x.match(/\.system|\[/g) ?? []).length;
      if (
        list.some(
          (x) =>
            /^(\.system)+(\[data-brand="crdd"\])?(\[data-mode="[^"]+"\])?$/.test(
              x,
            ) &&
            [undefined, theme].includes(/data-mode="([^"]+)"/.exec(x)?.[1]),
        )
      )
        strength = Math.max(
          strength,
          ...(group ? list.map(weight) : [weight(one)]),
        );
    }
    if (strength < 0) return;
    for (const line of split(body, ";")) {
      const k = line.indexOf(":"),
        name = line.slice(0, k).trim();
      if (k > 0 && strength >= (found.get(name)?.strength ?? -1))
        found.set(name, { strength, value: line.slice(k + 1) });
    }
  };
  for (let i = 0; ; ) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    if (head.startsWith("@media")) {
      const inner = css.indexOf("{", open + 1),
        end = css.indexOf("}", inner);
      if (
        (narrow || !head.includes("max-width")) &&
        (coarse || !head.includes("pointer"))
      )
        rule(css.slice(open + 1, inner), css.slice(inner + 1, end));
      i = css.indexOf("}", end + 1) + 1;
    } else {
      const end = css.indexOf("}", open);
      rule(head, css.slice(open + 1, end));
      i = end + 1;
    }
  }
  return (name) => {
    for (;;) {
      const v = found.get(name)?.value,
        to = /^var\((--[\w-]+)\)$/.exec(v ?? "");
      if (!to) return v;
      name = to[1];
    }
  };
}
/** 画面の CSS に書いた色（式を含む）を、仕様の計算でたどった成分と不透明度。at は変数の値。 */
function painted(at, text) {
  const s = text.trim(),
    name = /^var\((--[\w-]+)\)$/.exec(s)?.[1];
  if (name) return painted(at, at(name) ?? `未定義 ${name}`);
  if (s === "transparent") return [0, 0, 0, 0];
  const code = /^#(..)(..)(..)$/.exec(s);
  if (code) return [...code.slice(1).map((x) => parseInt(x, 16) / 255), 1];
  const old = /^rgba\(([^()]+)\)$/.exec(s);
  if (old) {
    const v = old[1].split(",").map(Number);
    return [v[0] / 255, v[1] / 255, v[2] / 255, v[3]];
  }
  const plain = /^color\(srgb ([^()/]+)(?:\/ ([\d.e-]+))?\)$/.exec(s);
  if (plain)
    return [...plain[1].trim().split(/\s+/).map(Number), +(plain[2] ?? 1)];
  const solid = /^rgb\(from (.*) r g b(?: \/ 1)?\)$/.exec(s);
  if (solid) return [...painted(at, solid[1]).slice(0, 3), 1];
  const mix = /^color-mix\(in srgb,(.*)\)$/.exec(s);
  if (!mix) throw Error(`読めない色 ${s}`);
  let depth = 0,
    cut = -1;
  for (const [i, ch] of [...mix[1]].entries()) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && !depth && cut < 0) cut = i;
  }
  const front = /^(.*) ([\d.]+)%$/.exec(mix[1].slice(0, cut).trim()),
    a = painted(at, front[1]),
    b = painted(at, mix[1].slice(cut + 1).replace(/ [\d.]+%$/, "")),
    u = (a[3] * Number(front[2])) / 100,
    v = b[3] * (1 - Number(front[2]) / 100);
  return u + v
    ? [0, 1, 2].map((i) => (a[i] * u + b[i] * v) / (u + v)).concat(u + v)
    : [0, 0, 0, 0];
}
test("ぼかしも幅と入力方式の条件で変えられ、参照する部品の効果まで追従する", () => {
  // 以前は、条件つきのぼかしを一律に拒んでいた。
  const role = "Structural.Backdrop.Blur",
    px = (value) => ({ value, unit: "px" }),
    own = "Semantic.Components.Popover.Primary.Plane.Blur",
    ids = [
      `Semantic.Base.${role}`,
      "Semantic.Components.Dialog.Primary.Plane.Blur",
      own,
    ],
    conditions = [
      {},
      { narrow: true },
      { coarse: true },
      { narrow: true, coarse: true },
    ],
    // 標準のテーマは役割の値をそのまま使い、sky は Popover だけを自分の値にする。
    files = patch({
      [theme("default")]: { [`Semantic.Base.${role}`]: undefined },
      [theme("sky")]: { [own]: { $type: "dimension", $value: px(7) } },
    }),
    made = compile(
      files,
      undefined,
      rolesWith({
        [role]: px(12),
        [`${role}@narrow`]: px(4),
        [`${role}@coarse`]: px(0),
      }),
    ),
    effects = (id, mode) =>
      conditions.map((on) =>
        screen(
          made.css,
          mode,
          on,
        )(`--${made.near(id).replaceAll(".", "-")}-filter`),
      );
  // 重なったときは、ほかの条件と同じく、入力方式が後から効く。0 は値で、「なし」になる。
  for (const id of ids)
    assert.deepEqual(
      effects(id, "default"),
      ["blur(12px)", "blur(4px)", "none", "none"],
      id,
    );
  assert.deepEqual(effects(own, "sky"), Array(4).fill("blur(7px)"));
  for (const mode of Object.keys(made.semantic.crdd))
    for (const id of ids)
      assert.deepEqual(
        effects(id, mode),
        conditions.map((on) =>
          blurCSS(valueAt(made, id, { brand: "crdd", theme: mode }, on).$value),
        ),
        `${mode} ${id}`,
      );
  assert.throws(
    () =>
      compile(undefined, undefined, rolesWith({ [`${role}@narrow`]: px(-4) })),
    /-4|負|範囲/,
  );
});
test("テーマの差（値・参照・途中の部位）と4つの条件で、定義の入口の値が画面の CSS の解決結果と一致する", () => {
  const C = "Semantic.Components.",
    px = (value) => ({ $type: "dimension", $value: { value, unit: "px" } }),
    ref = (id) => ({ $type: "dimension", $value: `{${id}}` });
  // 差には、色の式・小数の成分・共通の色を材料にする式も入れる。
  const paint = (value) => ({ $type: "color", $value: value }),
    B = "Semantic.Base.",
    odd = {
      colorSpace: "srgb",
      components: [0.1234, 0.2345, 0.3456],
      alpha: 0.4,
    };
  // 幅・粗い入力の条件が値を変える場所にも差を書き、テーマの差が条件に優先することを通す。
  const height = `${C}Button.Primary.Container.Height`,
    changed = {
      [height]: px(51),
      [`${C}Container.Panel.Header.Container.PaddingInline`]: ref(
        `${C}Container.Card.Content.Container.PaddingBlock`,
      ),
      [`${C}Container.Card.Content.Container.PaddingBlock`]: px(9),
      [`${C}Container.Base.Header.Container.Gap`]: px(3),
      [`${C}Container.Card.Header.Container.PaddingInline`]: px(41),
      [`${C}Container.Panel.Content.Container.PaddingInline`]: px(43),
      [`${C}MenuItem.Primary.Container.MinHeight`]: px(47),
      [`${C}Frame.Base.Container.MinWidth`]: px(8),
      [`${C}IconButton.Primary.Container.PaddingInline`]: ref(height),
      [`${C}Badge.Filled.Text.Fill.Success`]: fill(
        paint({
          mix: [`{${B}Change.Added.Color}`, 33.3, odd],
          opaque: true,
        }),
      ),
      [`${B}Interactive.ActionHover.Color`]: paint({
        opacity: [`{${B}Structural.Strong.Color}`, 12.5],
      }),
      [`${C}Container.Panel.Header.Background.Fill`]: fill(
        paint({ opacity: [`{${B}Functional.Error.Color}`, 70] }),
      ),
      [`${C}Badge.Filled.Text.Fill.Warning`]: fill(paint(odd)),
      [`${C}Badge.Filled.Text.Fill.Error`]: fill(
        paint({
          mix: [
            `{${B}Structural.Strong.Color}`,
            20,
            `{${B}Structural.Canvas.Color}`,
          ],
          against: { on: [`{${B}Structural.Canvas.Color}`], least: 3 },
        }),
      ),
      [`${C}Badge.Filled.Background.Fill.Success`]: fill(
        paint({
          mix: ["{brand.mark}", 20, `{${B}Structural.Canvas.Color}`],
          against: { on: [`{${B}Structural.Canvas.Color}`], least: 3 },
        }),
      ),
      [`${B}Interactive.Link.Color`]: paint("{brand.mark}"),
    };
  const made = withProbe(() =>
    compile((file) => {
      if (file === "Standard/Brands/crdd/Themes/probe.tokens.json") {
        const t = read("Standard/Brands/crdd/Themes/default.tokens.json");
        for (const [id, v] of entriesOf(changed)) {
          let at = t;
          const p = id.split(".");
          for (const k of p.slice(0, -1)) at = at[k] ??= {};
          at[p.at(-1)] = v;
        }
        return t;
      }
      const d = read(file);
      return d;
    }),
  );
  const slots = [...logical.nodes.values()].flatMap((n) =>
    [...n.slots.values()].flatMap((s) =>
      Object.keys(s.cells).map((state) => ({
        id: idOf(n, s.path, state),
        type: s.type,
        property: s.property,
      })),
    ),
  );
  const heights = new Set<string>();
  let seen = 0,
    mixed = 0;
  for (const theme of ["probe", "default"])
    for (const narrow of [false, true])
      for (const coarse of [false, true]) {
        const at = screen(made.css, theme, { narrow, coarse }),
          here = { brand: "crdd", theme };
        for (const { id, type, property } of slots) {
          const want = at(`--${made.near(id).replaceAll(".", "-")}`),
            got = valueAt(made, id, here, { narrow, coarse });
          // 影は層の並びなので、ここでは比べない。
          if (type === "shadow") continue;
          seen++;
          if (type === "color" || type === "fill") {
            const a = flat(got.$value),
              b = painted(at, want ?? `未定義 ${id}`);
            if (/color-mix/.test(want)) mixed++;
            if (
              !(a.alpha === 0 && b[3] === 0) &&
              [...a.components, a.alpha].some(
                (n, i) => Math.abs(n - b[i]) > 1e-6,
              )
            )
              assert.fail(
                [theme, narrow, coarse, id, JSON.stringify(a), want].join(" "),
              );
            continue;
          }
          if (valueCSS(type, got.$value, property) !== want)
            assert.fail(
              [
                theme,
                narrow,
                coarse,
                id,
                valueCSS(type, got.$value, property),
                want,
              ].join(" "),
            );
          const end = routeOf(made, id, here).at(-1);
          if (end.startsWith("Semantic."))
            assert.deepEqual(
              valueAt(made, end, here, { narrow, coarse }).$value,
              got.$value,
              `経路の終点 ${id}`,
            );
        }
        heights.add(
          theme + valueAt(made, height, here, { narrow, coarse }).$value.value,
        );
      }
  assert(seen > 60000 && mixed > 100, `${seen} ${mixed}`);
  assert(
    heights.has("probe51") &&
      [...heights].filter((x) => x.startsWith("probe")).length === 1 &&
      [...heights].filter((x) => x.startsWith("default")).length > 1,
    [...heights].join(" "),
  );
  // 幅・粗い入力の条件が値を変える場所でも、テーマの差が残る。
  for (const [id, value, condition] of [
    ["Container.Panel.Content.Container.PaddingInline", 43, { narrow: true }],
    ["MenuItem.Primary.Container.MinHeight", 47, { coarse: true }],
  ]) {
    const of = (theme, c) =>
      valueAt(made, C + id, { brand: "crdd", theme }, c).$value.value;
    assert.equal(of("probe", condition), value);
    assert.notEqual(of("default", condition), of("default", {}));
  }
  assert.deepEqual(
    routeOf(made, `${C}Container.Panel.Header.Container.PaddingInline`, {
      brand: "crdd",
      theme: "probe",
    }),
    [
      `${C}Container.Panel.Header.Container.PaddingInline`,
      `${C}Container.Card.Content.Container.PaddingBlock`,
    ],
  );
});
test("8ビットで表せない成分の色は、丸めずに CSS へ渡す", () => {
  const c = {
    colorSpace: "srgb",
    components: [0.1234, 0.2345, 0.3456],
    alpha: 1,
  };
  assert.equal(cssColor(c), "color(srgb 0.1234 0.2345 0.3456)");
  assert.equal(
    cssColor({ ...c, alpha: 0.4 }),
    "color(srgb 0.1234 0.2345 0.3456 / 0.4)",
  );
  assert.equal(cssColor({ ...c, components: [1, 0, 0] }), "#FF0000");
  assert.equal(
    cssColor({ ...c, components: [1, 0, 0], alpha: 0.5 }),
    "rgba(255,0,0,0.5)",
  );
});
test("定義と見本は Token の変数を直接読まず、Viewer が読む変数は、生成した CSS がすべて出力する", () => {
  // 継承で同じ値になる属性は出力を省く。省いた名前を直接読むと、値のないまま描かれる。末尾が - の名前は、組み立てる途中のもの。
  const out = new Set(
      [...input.css.matchAll(/(--(?:Semantic|bind)-[\w-]+):/g)].map(
        ([, n]) => n,
      ),
    ),
    missing = [];
  let read = 0;
  const code = (root: string) =>
    walk(root).filter((f) => /\.(?:css|tsx?|html|json)$/.test(f));
  for (const file of code(home))
    assert.doesNotMatch(
      readFileSync(file, "utf8"),
      /var\(--(?:Semantic|bind)-/,
      file,
    );
  for (const file of code(resolve(import.meta.dirname, "../../../src/viewer")))
    for (const [, name] of readFileSync(file, "utf8").matchAll(
      /var\((--(?:Semantic|bind)-[\w-]*\w)[,)]/g,
    )) {
      read++;
      if (!out.has(name)) missing.push(`${relative(home, file)} ${name}`);
    }
  assert.ok(read > 0);
  assert.deepEqual(missing, []);
});
