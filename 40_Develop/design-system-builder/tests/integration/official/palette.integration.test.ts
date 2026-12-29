/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：テーマごとの Color Palette と、色の組の評価を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  withProbe,
  fill,
  flat,
  patch,
  theme,
  color,
  read,
  write,
} from "../../support/theme.ts";
import { load, product, valuesOf, entriesOf } from "../../support/official.ts";
const { resolve } = await load("resolver/resolve");
const { roles } = await load("@product/roles");
const {
  palette,
  similar,
  states,
  contrasts,
  colorKey,
  show,
  over,
  contrast,
  distance,
  trail,
  followersOf,
  groupOf,
  lch,
  kinship,
  reachOf,
  methodOf,
  definitionOf,
} = await load("resolver/palette");
const { input: runtime } = await load("@product/runtime");
// Color Palette の集計。画面と同じ関数の結果を、別の数え方と突き合わせる。
const input = resolve(),
  themes = Object.keys(input.semantic.crdd),
  of = (t, r = input) => palette(r, "crdd", t),
  B = "Semantic.Base.";
test("使用色は、解決した全部品の色を RGBA で数えた結果と一致し、利用箇所を漏れなく一度ずつ持つ", () => {
  for (const t of themes) {
    const p = of(t),
      m = input.semantic.crdd[t],
      seen = new Map();
    for (const c of p.cells) {
      const v = flat(m.usage[input.near(c.id)].$value),
        k =
          v.alpha === 0
            ? "none"
            : [...v.components, v.alpha].map((x) => x.toFixed(9)).join();
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    assert.deepEqual(
      p.colors.map((c) => c.cells.length).sort((a, b) => a - b),
      [...seen.values()].sort((a, b) => a - b),
      t,
    );
    assert.equal(new Set(p.colors.map((c) => c.key)).size, p.colors.length);
    assert.equal(p.colors.flatMap((c) => c.cells).length, p.cells.length);
  }
});
test("不透明度だけが違う色は別の色として並び、塗りなしは一つにまとまる", () => {
  const p = of("default"),
    shown = p.colors.map((c) => show(c.color));
  assert.equal(p.colors.filter((c) => c.color.alpha === 0).length, 1);
  assert(shown.filter((x) => x.startsWith("#46D2FF")).length > 3);
  const same = { colorSpace: "srgb", components: [1, 0, 0], alpha: 1 };
  assert.notEqual(colorKey(same), colorKey({ ...same, alpha: 0.5 }));
  assert.equal(
    colorKey({ ...same, alpha: 0 }),
    colorKey({ colorSpace: "srgb", components: [0, 0, 1], alpha: 0 }),
  );
});
test("色を一つ足すと、その色と利用箇所・評価だけが変わり、集計は元のテーマに残らない", () => {
  const id = "Semantic.Components.Badge.Filled.Text.Fill.Success",
    next = resolve(
      patch({ [theme("sky")]: { [id]: fill(color(0.11, 0.22, 0.33)) } }),
    ),
    before = of("sky"),
    after = of("sky", next);
  const added = after.colors.filter(
    (c) => !before.colors.some((x) => x.key === c.key),
  );
  assert.equal(added.length, 1);
  assert(added[0].cells.some((u) => u.id === id));
  assert.equal(added[0].sources.length, 1);
  for (const t of themes.filter((t) => t !== "sky"))
    assert.deepEqual(
      of(t, next).colors.map((c) => [c.key, c.cells.length]),
      of(t).colors.map((c) => [c.key, c.cells.length]),
    );
});
test("評価の候補は、確定できない組を未評価として理由を残し、比は下地へ重ねてから計算する", () => {
  const p = of("default"),
    all = contrasts(p).pairs,
    rated = all.filter((x) => x.ratio !== null),
    open = all.filter((x) => x.ratio === null);
  assert(rated.length > 0 && open.length > 0);
  assert(open.every((x) => x.reason));
  assert(similar(p).every((x) => x.distance <= 0.02));
  assert(states(p).length > 0);
  const w = { colorSpace: "srgb", components: [1, 1, 1], alpha: 1 },
    k = { colorSpace: "srgb", components: [0, 0, 0], alpha: 1 };
  assert(Math.abs(contrast(w, k) - 21) < 1e-9);
  assert.deepEqual(
    over({ ...k, alpha: 0.5 }, w).components.map((x) => +x.toFixed(9)),
    [0.5, 0.5, 0.5],
  );
});
test("資料に載せた記述例は、そのまま解決でき、書いた ID だけを変える", () => {
  const html = readFileSync(
      join(product.chain[0].dir, "Guidelines/tokens.html"),
      "utf8",
    ),
    codes = [...html.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)].map(
      (x) => JSON.parse(x[1]),
    );
  assert.equal(codes.length, 2);
  const leaves = (o, at = []) =>
    "$value" in o
      ? [[at.join("."), o]]
      : entriesOf(o).flatMap(([k, v]) => leaves(v, [...at, k]));
  for (const [i, code] of codes.entries()) {
    const [[id, token]] = leaves(code),
      r = resolve(patch({ [theme("lagoon")]: { [id]: token } })),
      a = r.semantic.crdd,
      b = input.semantic.crdd;
    assert.notDeepEqual(
      (a.lagoon.tokens[id] ?? a.lagoon.usage[id]).$value,
      (b.lagoon.tokens[id] ?? b.lagoon.usage[input.near(id)]).$value,
      id,
    );
    if (i) assert.deepEqual(a.lagoon.tokens, b.lagoon.tokens);
    for (const t of themes.filter((t) => t !== "lagoon"))
      assert.deepEqual(a[t].tokens, b[t].tokens);
  }
  for (const name of [...html.matchAll(/\{(Semantic\.[\w.]+)\}/g)].map(
    (x) => x[1],
  ))
    assert(input.semantic.crdd.default.tokens[name], name);
});
/** 手で答えを出せる小さな配色。役割の色は白黒と、確かめたい色だけ。 */
const C = "Semantic.Components.",
  rgb = (r, g, b, alpha = 1) => ({
    colorSpace: "srgb",
    components: [r, g, b],
    alpha,
  }),
  white = rgb(1, 1, 1),
  black = rgb(0, 0, 0),
  none = rgb(0, 0, 0, 0);
const small = (cells, extra = []) => {
  const roleColors = Object.fromEntries(
      [
        "Structural.Canvas",
        "Structural.Surface",
        "Structural.PanelSurface",
        "Structural.SubtleSurface",
        "Interactive.Selected",
        "Accent.Default",
      ].map((x) => [x, white]),
    ),
    names = [
      "Structural.Foreground",
      "Structural.Strong",
      "Structural.Muted",
      "Structural.OnBand",
      "Interactive.Link",
      "Interactive.Focus",
      "Interactive.FocusOnBand",
      "Interactive.OnSelected",
      "Accent.OnAccent",
      "Functional.Success",
      "Functional.Warning",
      "Functional.Error",
      "Change.Added",
      "Change.Removed",
    ];
  const def = (id, color, more = {}) => ({
    id,
    kind: color.alpha ? "value" : "none",
    color,
    key: colorKey(color),
    alias: "",
    from: "theme",
    ...more,
  });
  const definitions = [
    ...entriesOf(roleColors).map(([n, c]) => def(`${B + n}.Color`, c)),
    ...names.map((n) => def(`${B + n}.Color`, black)),
    ...["TitleBar", "FunctionBar"].map((n) =>
      def(`${C + n}.Primary.Background.Fill`, white),
    ),
    ...cells.map(([id, c]) => def(id, c)),
    ...extra.map(([id, c, more]) => def(id, c, more)),
  ];
  return {
    brand: "x",
    theme: "y",
    mark: def("brand.mark", rgb(0, 0, 1)),
    layered: [],
    decor: [],
    backdrop: undefined,
    definitions,
    cells: cells.map(
      ([id, c, role = "", origin = "own", route = [id], graphic = false]) => {
        const p = id.split(".").slice(2),
          at = p.indexOf("Fill");
        return {
          id,
          owner: p[0],
          variant: p[1],
          part: p.slice(2, at).join("."),
          property: "Fill",
          state: p.slice(at + 1).join("."),
          role,
          origin,
          route,
          graphic,
          key: colorKey(c),
        };
      },
    ),
  };
};
const cellPairs = (p) =>
  Object.fromEntries(
    contrasts(p)
      .pairs.filter((x) => x.cell)
      .map((x) => [x.place, x]),
  );
test("コントラスト：面だけ・文字だけの状態も組み、同じ部位の面・見出しの面・透けた面を取り違えない", () => {
  const gray = rgb(0.5, 0.5, 0.5),
    known = contrast(black, gray);
  const p = cellPairs(
    small([
      [`${C}Button.Toggle.Text.Fill.Default`, black, "Text"],
      [`${C}Button.Toggle.Text.Fill.Selected`, white, "Text"],
      [`${C}Button.Toggle.Background.Fill.Default`, white, "Surface"],
      [`${C}Button.Toggle.Background.Fill.Hover`, gray, "Surface"],
      [`${C}Button.Toggle.Background.Fill.Selected`, black, "Surface"],
      [`${C}Button.Toggle.Background.Fill.SelectedHover`, gray, "Surface"],
      [`${C}Button.Toggle.Background.Fill.Disabled`, gray, "Surface"],
      [`${C}AccordionItem.Primary.HeaderText.Fill`, black, "Text"],
      [`${C}AccordionItem.Primary.TriggerBackground.Fill`, gray, "Surface"],
      [`${C}AccordionItem.Primary.Background.Fill`, white, "Surface"],
      [`${C}DateField.Date.Message.Fill`, black, "Text"],
      [`${C}DateField.Date.Background.Fill`, white, "Surface"],
      [`${C}Tabs.Primary.Text.Fill`, black, "Text"],
      [`${C}Tabs.Primary.Background.Fill`, { ...gray, alpha: 0.5 }, "Surface"],
      [
        `${C}IconButton.Toggle.Icon.Fill`,
        black,
        "Text",
        "own",
        undefined,
        true,
      ],
      [`${C}IconButton.Toggle.Background.Fill`, white, "Surface"],
      [`${C}Avatar.Small.Border.Fill`, black, "Line"],
      [`${C}Select.Plain.Text.Fill`, black, "Text"],
      [`${C}Select.Plain.Popover.Text.Fill`, black, "Text", "use"],
      [`${C}Select.Plain.Popover.Background.Fill`, gray, "Surface", "use"],
      [`${C}Select.Plain.Background.Fill`, white, "Surface"],
    ]),
  );
  const ratio = (k) => p[k].ratio && +p[k].ratio.toFixed(6),
    at = (n) => +n.toFixed(6);
  assert.equal(ratio("Button / Toggle / Text / Default"), 21);
  assert.equal(ratio("Button / Toggle / Text / Hover"), at(known));
  assert.equal(ratio("Button / Toggle / Text / Selected"), 21);
  assert.equal(
    ratio("Button / Toggle / Text / SelectedHover"),
    at(contrast(white, gray)),
  );
  assert.match(p["Button / Toggle / Text / Disabled"].reason, /無効/);
  assert.equal(
    ratio("AccordionItem / Primary / HeaderText"),
    at(known),
    "見出しの面",
  );
  assert.match(p["DateField / Date / Message"].reason, /外に出る/);
  assert.match(p["Tabs / Primary / Text"].reason, /透けている/);
  assert.equal(p["IconButton / Toggle / Icon"].need, 3);
  assert.match(p["Avatar / Small / Border"].reason, /枠・線/);
  assert.equal(
    ratio("Select / Plain / Popover.Text"),
    at(known),
    "構成部位の文字は、その部位の面に載る",
  );
  assert.equal(ratio("Select / Plain / Text"), 21);
});
test("コントラスト：使う部品と同じ指定の組は一度だけ数え、指定を差し替えた構成部位は別に評価する", () => {
  const a = `${C}Tooltip.Primary.`,
    b = `${C}IconButton.Toggle.Tooltip.`,
    c = `${C}Select.Plain.Tooltip.`;
  const { pairs, shared } = contrasts(
    small([
      [`${a}Text.Fill`, black, "Text"],
      [`${a}Background.Fill`, white, "Surface"],
      [
        `${b}Text.Fill`,
        black,
        "Text",
        "use",
        [`${b}Text.Fill`, `${a}Text.Fill`],
      ],
      [
        `${b}Background.Fill`,
        white,
        "Surface",
        "use",
        [`${b}Background.Fill`, `${a}Background.Fill`],
      ],
      [
        `${c}Text.Fill`,
        black,
        "Text",
        "use",
        [`${c}Text.Fill`, `${a}Text.Fill`],
      ],
      [`${c}Background.Fill`, rgb(0.5, 0.5, 0.5), "Surface", "use"],
    ]),
  );
  assert.equal(shared, 1);
  assert.deepEqual(
    pairs
      .filter((x) => x.cell && x.ratio)
      .map((x) => x.place)
      .sort(),
    ["Select / Plain / Tooltip.Text", "Tooltip / Primary / Text"],
  );
});
test("今の配色では、評価できる文字がすべて基準に届く", () => {
  for (const t of themes)
    assert.deepEqual(
      contrasts(of(t))
        .pairs.filter((x) => x.ratio !== null && x.ratio < x.need)
        .map((x) => `${x.place} ${x.ratio.toFixed(2)}`),
      [],
      t,
    );
});
test("選択中のホバーは、選択中とも、選択していないホバーとも見分けられる", () => {
  // 見分けの目安は、OKLab の距離 0.02。
  for (const t of themes) {
    const k = (n) => input.semantic.crdd[t].tokens[`${B + n}.Color`].$value,
      c = k("Structural.Canvas"),
      [s, h, a] = ["Selected", "SelectedHover", "ActionHover"].map((n) =>
        over(k(`Interactive.${n}`), c),
      );
    assert(
      distance(s, h) >= 0.02 && distance(a, h) >= 0.02,
      `${t} ${distance(s, h)} ${distance(a, h)}`,
    );
  }
});
test("強調文字を変えても、文字色として参照する場所のほかは変わらない", () => {
  const id = `${B}Structural.Strong.Color`;
  for (const t of themes) {
    const m = input.semantic.crdd[t],
      next = resolve(patch({ [theme(t)]: { [id]: color(0.5, 0.2, 0.8) } }))
        .semantic.crdd[t];
    for (const k of Object.keys(m.tokens))
      if (JSON.stringify(m.tokens[k]) !== JSON.stringify(next.tokens[k])) {
        let at = k;
        while (
          typeof m.links[at] !== "undefined" &&
          m.links[at].length === 1 &&
          at !== id
        )
          at = m.links[at][0];
        assert(at === id && (k === id || !k.startsWith(B)), `${t} ${k}`);
      }
    assert.notDeepEqual(next.tokens[id], m.tokens[id]);
  }
});
test("文字が載る面は、部品の組み立てどおりに選ぶ", () => {
  const p = of("sky"),
    back = new Map(
      contrasts(p)
        .pairs.filter((x) => x.cell)
        .map((x) => [
          x.place,
          x.back
            .split(".")
            .slice(4, x.back.split(".").indexOf("Fill"))
            .join("."),
        ]),
    ),
    why = new Map<string, string>(
      contrasts(p).pairs.map((x) => [x.place, x.reason]),
    );
  for (const [place, face] of [
    ["List / Section / Count / Default", "HeaderBackground"],
    ["TreeGrid / Primary / HeaderText", "Header"],
    ["MarkdownViewer / Primary / Notice", "NoticeBackground"],
    ["Timeline / Primary / TodayText", "Today"],
    ["BoardColumn / Primary / Count", "Container"],
    ["ProgressBar / Primary / UnavailableText", "Track"],
    ["DiffViewer / Primary / Mark / Added", "Line"],
    ["DiffViewer / Split / LineNumber / Added", "Line"],
    ["DiffViewer / Primary / Written.Comment / Removed", "Line"],
    ["DiffViewer / Primary / FileName / Hover", "File.TriggerBackground"],
    ["WorkCard / Primary / Meta / SelectedHover", "Card.Background"],
    ["AttentionItem / Primary / Reference.Text / Selected", "Row.Background"],
    ["ExecutionMonitor / Primary / RunState / Hover", "NarrowRow.Background"],
    ["SegmentedControl / Primary / Text / Default", "Track"],
    ["SegmentedControl / Primary / Text / Selected", "Background"],
    ["AccordionItem / Primary / HeaderText / Hover", "TriggerBackground"],
  ])
    assert.equal(back.get(place), face, place);
  for (const [k, v] of why)
    if (
      /^(DateField .*(Message|Region)|Checkbox .*Message|Link .*Reason|TimelineBar .*OutsideText|Breadcrumb .*(Separator|Current))/.test(
        k,
      )
    )
      assert(/外に出る|無効/.test(v), `${k} ${v}`);
  assert(
    !/無効/.test(why.get("Link / Primary / Reason") ?? "") &&
      [
        "Checkbox / Primary / Message",
        "TimelineBar / Primary / OutsideText",
        "Breadcrumb / Primary / Separator",
      ].every((k) => /外に出る/.test(why.get(k) ?? "")),
    "外に出る文字がある",
  );
  assert(
    ![...back.keys()].some((k) =>
      /^DependencyNode \/ Primary \/ Meta \/ Selected/.test(k),
    ),
    "選択していないときだけの色",
  );
});
test("種別だけで決まる文字は、面にある操作の状態のすべてと組む", () => {
  const k = `${C}ChangedFileItem.Primary.`,
    gray = rgb(0.5, 0.5, 0.5),
    p = cellPairs(
      small([
        [`${k}Status.Fill.Added`, black, "Text"],
        [`${k}Status.Fill.Removed`, white, "Text"],
        [`${k}Background.Fill.Default`, white, "Surface"],
        [`${k}Background.Fill.SelectedHover`, gray, "Surface"],
      ]),
    );
  assert.deepEqual(
    Object.keys(p)
      .filter((x) => x.includes("Status"))
      .sort(),
    [
      "Added",
      "Added × SelectedHover",
      "Removed",
      "Removed × SelectedHover",
    ].map((x) => `ChangedFileItem / Primary / Status / ${x}`),
  );
  assert.equal(
    p["ChangedFileItem / Primary / Status / Added × SelectedHover"].ratio,
    contrast(black, gray),
  );
});
test("自身の属性と、組み込んだ部品の属性を分けて数える", () => {
  const by = new Map(of("default").cells.map((c) => [c.id, c.origin]));
  for (const [id, origin] of [
    ["IconButton.Toggle.Icon.Fill", "own"],
    ["IconButton.Toggle.Tooltip.Text.Fill", "use"],
    ["WorkCard.Primary.Meta.Fill", "own"],
    ["WorkCard.Primary.Identifier.Text.Fill", "use"],
  ])
    assert.equal(by.get(C + id), origin, id);
});
test("操作状態：標準との差が小さい指定だけを候補にし、同じ参照元は候補にしない", () => {
  const k = `${C}Tabs.Primary.Background.Fill.`,
    near = rgb(0.99, 0.99, 0.99),
    [g] = states(
      small([
        [`${k}Default`, white, "Surface"],
        [`${k}Hover`, near, "Surface"],
        [
          `${k}Pressed`,
          white,
          "Surface",
          "own",
          [`${k}Pressed`, `${k}Default`],
        ],
        [`${k}Selected`, rgb(1, 0, 0), "Surface"],
        [`${k}SelectedHover`, rgb(0.99, 0, 0), "Surface"],
      ]),
    );
  assert.deepEqual(
    g.cells.map((c) => [c.cell.state, c.weak, c.shared]),
    [
      ["Default", false, false],
      ["Hover", true, false],
      ["Pressed", false, true],
      ["Selected", false, false],
      ["SelectedHover", true, false],
    ],
  );
});
test("重複・類似と、同じ色どうしの関係（独立・共通の材料・一方が他方の材料）を見分ける", () => {
  const id = (n) => `${C}Badge.Filled.${n}.Fill`,
    mix = (of, n = 50) => ({
      kind: "formula",
      formula: { mix: [{ ref: of }, n, null] },
    }),
    strong = `${B}Structural.Strong.Color`;
  const p = small(
    [],
    [
      [id("A"), rgb(1, 0, 0)],
      [id("B"), rgb(1, 0, 0)],
      [id("C"), rgb(0.995, 0, 0)],
      [id("D"), rgb(0, 1, 0)],
      [id("E"), rgb(0, 0, 0, 0.5), mix(strong)],
      [id("F"), rgb(0, 0, 0, 0.5), mix(strong)],
      [id("G"), rgb(1, 0, 0), mix(id("A"))],
    ],
  );
  const found = similar(p)
    .filter((x) => x.a.id.startsWith(`${C}Badge`))
    .map((x) => [x.a.id.split(".")[4], x.b.id.split(".")[4], x.same]);
  assert.deepEqual(found, [
    ["A", "B", true],
    ["A", "C", false],
    ["B", "C", false],
  ]);
  assert.deepEqual(kinship(p, [id("A"), id("B")]), {
    inside: [],
    materials: [],
  });
  assert.deepEqual(kinship(p, [id("E"), id("F")]), {
    inside: [],
    materials: [strong],
  });
  assert.deepEqual(kinship(p, [id("A"), id("G")]), {
    inside: [[id("A"), id("G")]],
    materials: [],
  });
  assert.deepEqual(followersOf(p, strong).sort(), [id("E"), id("F")]);
  assert.equal(trail(p, id("G")).next[0].id, id("A"));
  assert.notEqual(
    methodOf(definitionOf(p, id("E"))),
    methodOf({
      ...definitionOf(p, id("E")),
      formula: { mix: [{ ref: strong }, 40, null] },
    }),
  );
  assert.equal(groupOf({ color: none, lch: lch(none) }), "塗りなし");
  assert.equal(groupOf({ color: black, lch: lch(black) }), "無彩色");
  assert.equal(groupOf({ color: rgb(1, 0, 0), lch: lch(rgb(1, 0, 0)) }), "赤");
});
test("変更が届く場所は、参照で同じ色になる所と、式を通して変わる所に分かれる", () => {
  const p = of("default");
  for (const name of [
    "Structural.Strong",
    "Functional.Success",
    "Accent.Default",
  ]) {
    const id = `${B + name}.Color`,
      { same, made } = reachOf(p, id),
      next = of(
        "default",
        resolve(
          patch({ [theme("default")]: { [id]: color(0.123, 0.456, 0.789) } }),
        ),
      ),
      now = new Map(next.cells.map((c) => [c.id, c.key]));
    assert.deepEqual(
      p.cells
        .filter((c) => c.key !== now.get(c.id))
        .map((c) => c.id)
        .sort(),
      [...same, ...made].map((c) => c.id).sort(),
      name,
    );
    assert(
      same.every(
        (c) => now.get(c.id) === colorKey(color(0.123, 0.456, 0.789).$value),
      ),
    );
  }
});
test("影・式の材料・未参照の件数は、別の数え方と一致し、部品を通さない読取りを区別する", () => {
  for (const t of themes) {
    const p = of(t),
      m = input.semantic.crdd[t],
      shadow = new Set(
        valuesOf(m.usage)
          .filter((x) => x.$type === "shadow")
          .flatMap((x) => x.$value.map((l) => colorKey(l.color))),
      );
    assert.equal(p.shadows.length, shadow.size, t);
    assert.equal(
      p.materials.length,
      valuesOf(m.formulas)
        .flatMap((f) => [f.mix[0], f.mix[2]])
        .filter((x) => x && "color" in x).length,
      t,
    );
    for (const d of p.unused)
      assert(!p.cells.some((c) => c.route.includes(d.id)), d.id);
  }
  const code = runtime.outside;
  assert(Object.keys(code).length > 0);
  for (const [id, kinds] of entriesOf(code)) {
    assert(input.semantic.crdd.default.tokens[id], id);
    for (const [k, files] of entriesOf(kinds)) {
      assert(["product", "screen", "viewer"].includes(k));
      assert(files.length);
    }
  }
});
test("資料に書いた、テーマを足すときに必ず書く項目は、実際に必要な項目と一致する", () => {
  const html = readFileSync(
    join(product.chain[0].dir, "Guidelines/tokens.html"),
    "utf8",
  );
  const load = (drop) => (file) => {
    if (file === "Standard/Brands/crdd/Themes/probe.tokens.json") {
      const d = structuredClone(read(theme("snow")));
      if (drop) write(d, `Semantic.Base.${drop}`, undefined);
      return d;
    }
    const d = read(file);
    return d;
  };
  const probe = (drop?) => withProbe(() => resolve(load(drop)), "snow");
  assert.doesNotThrow(() => probe());
  // テーマが必ず決める役割は、共通の Token の定義の required が決める。資料はその場所を案内する。
  assert(html.includes("<code>required</code>"));
  const base = JSON.parse(
      readFileSync(
        join(product.chain[0].dir, "Tokens/semantic-base.tokens.json"),
        "utf8",
      ),
    ),
    needed = Object.keys(roles).filter(
      (id) =>
        id.split(".").reduce((at, k) => at[k], base.Semantic.Base).$extensions
          .design.required === "theme",
    );
  assert(needed.length > 20);
  for (const id of needed)
    assert.throws(
      () => probe(id),
      (e) => /必須の値がない/.test(e.message),
      id,
    );
});
