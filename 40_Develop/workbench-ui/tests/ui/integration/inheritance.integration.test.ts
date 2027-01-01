/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：部品の間の継承と利用が、定義の経路どおりに届くことを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import {
  taken,
  warningText,
} from "../../../../design-system-builder/src/contracts/notice.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import {
  read,
  theme,
} from "../../../../design-system-builder/tests/support/theme.ts";
import {
  copy,
  load,
  madeFiles,
  structure,
  folder,
  product,
  text,
  uiFiles,
  entriesOf,
  type Free,
  output,
} from "../../../../design-system-builder/tests/support/official.ts";

const { input } = await load("@product/runtime");
const { solid } = await load("contracts/token-types");
const { resolveTokens, logical } = await load("renderers/web/compiler");
const { complete } = await load("renderers/web/compose");
const connections = complete(logical);
const { definitions } = await load("@product/definitions");
const { project } = await load("contracts/attributes");
const { catalog } = await load("@product/catalog");
const { apply } = await load("renderers/web/appearance");

// CMP 間の Token 継承と、各 Variant が自身の Token で描くこと（UI 工程の追加指示「CMP間のToken継承と描画・利用関係の是正」）。
const registered = new Map(catalog.map((x) => [x.key, "Components"]));
const custom = new Set(catalog.filter((x) => x.custom).map((x) => x.key));
const themes = input.semantic.crdd;
const tokens = JSON.parse(
  text(join(output, "Products/Workbench/logical.tokens.json")),
);
const entry = (key) => input.entries.find((e) => e.key === key);
const L = "Semantic.Components.ListItem.",
  C = "Semantic.Components.ChangedFileItem.Primary.";
const resolved = (mode, key) =>
  JSON.stringify(themes[mode].usage[input.near(key)].$value);

test("Changed File Item / Primary は List Item / Primary を根に置き、余白・状態の印・行数だけを自身で持つ", () => {
  const d = definitions.find((x) => x.owner === "ChangedFileItem");
  assert.equal(d.inherits, undefined);
  // 根そのものに置いた部品は、部位の名前を足さずに、すべての属性を自身の公開属性として持つ。
  assert.deepEqual(
    d.uses.filter((u) => u.part === "").map((u) => u.of),
    ["ListItem.Primary"],
  );
  // 背景（全状態）・焦点・印・寸法は、根に置いた List Item の Token をそのまま使う。
  for (const k of [
    ...[
      "Default",
      "Hover",
      "Pressed",
      "Disabled",
      "Selected",
      "SelectedHover",
      "SelectedPressed",
      "SelectedDisabled",
    ].map((s) => `Background.Fill.${s}`),
    "FocusRing.Fill",
    "FocusRing.Width",
    "Indicator.Width",
    "Indicator.Fill",
    "Container.MinHeight",
    "Container.Gap",
  ]) {
    assert.equal(tokens[C + k][2], "use", k);
    assert.equal(input.near(C + k), input.near(`${L}Primary.${k}`), k);
  }
  // 余白は自身の値（作業ツリーの密度）。使う場所で変えた値だけが、自身の Token になる。
  assert.equal(
    entry(`${C}Container.PaddingBlock`).recipe,
    "Base.Structural.Cell.PaddingBlock",
  );
  assert.equal(entry(`${C}Container.PaddingInline`).recipe, "Value.10px");
  assert.deepEqual(
    input.entries
      .filter(
        (e) =>
          e.key.startsWith(C) &&
          !e.key.slice(C.length).match(/^(Status|Increase|Decrease|Tooltip)\./),
      )
      .map((e) => e.key.slice(C.length))
      .sort(),
    ["Container.PaddingBlock", "Container.PaddingInline"],
  );
  // 状態の印・増減の行数は自身の属性。
  for (const k of ["Status.Fill.Added", "Increase.Fill", "Decrease.Fill"])
    assert.equal(entry(C + k).origin, "own", k);
  // 経路：描画 → ListItem/Primary → ListItem/Base → Semantic Base。
  assert.equal(
    input.near(`${L}Primary.Background.Fill.Hover`),
    `${L}Base.Background.Fill.Hover`,
  );
  assert.match(
    JSON.stringify(entry(`${L}Base.Background.Fill.Hover`).recipe),
    /Base\.Interactive\./,
  );
  // 余白は、全テーマで List Item と別の値になる。
  for (const mode of Object.keys(themes))
    assert.notEqual(
      resolved(mode, `${C}Container.PaddingInline`),
      resolved(mode, `${L}Primary.Container.PaddingInline`),
    );
  // 行の間隔（lineSpacing="Tight"）は公開入力のまま。
  assert.match(
    madeFiles("ChangedFileItem")
      .filter((f) => f.endsWith(".tsx"))
      .map(text)
      .join("\n"),
    /lineSpacing=\{"Tight"\}/,
  );
});

test("継承元の変更は派生先へ伝わり、派生先の変更は継承元と兄弟の Variant を変えない", () => {
  for (const mode of Object.keys(themes)) {
    // Semantic 間の別名だけを残し、それ以外（式・固定値）は解決済みの値に置き換えて、別名の経路だけを解き直す。
    const m = themes[mode];
    const base = Object.fromEntries(
      entriesOf(m.declarations).map(([k, v]) =>
        typeof v.$value === "string" && v.$value.startsWith("{Semantic.")
          ? [k, v]
          : [k, m.usage[k] ?? m.tokens[k]],
      ),
    );
    const fixed = { $type: "dimension", $value: { value: 41, unit: "px" } };
    // 同じ値を持つだけの場所は出力されない。論理の参照を戻してから、経路を解き直す。
    const links = Object.fromEntries(
        [...logical.nodes].flatMap(([ref, n]) =>
          [...n.slots].flatMap(([path, s]) =>
            entriesOf(s.cells).flatMap(([state, c]) => {
              const key = `Semantic.Components.${ref}.${path}${state ? `.${state}` : ""}`;
              return c.alias && !base[key]
                ? [[key, { $type: s.type, $value: `{${c.alias}}` }]]
                : [];
            }),
          ),
        ),
      ),
      run = (patch) => resolveTokens({ ...links, ...base, ...patch });
    const from = "Semantic.Components.Text.BodyMedium.Text.FontSize",
      to = "Semantic.Components.Badge.Dot.Text.FontSize",
      before = run({}),
      up = run({ [from]: fixed }),
      down = run({ [to]: fixed });
    assert.deepEqual(up[to].$value, fixed.$value, mode);
    for (const k of [
      from,
      "Semantic.Components.Badge.Plain.Text.FontSize",
      "Semantic.Components.Text.BodySmall.Text.FontSize",
    ])
      assert.deepEqual(down[k].$value, before[k].$value, `${mode} ${k}`);
  }
});

test("Split Button の左の操作は、背景の5つの状態だけを決め、残りの状態は Button / Toggle に従う", () => {
  const place = logical.nodes.get("SplitButton.Primary").slots,
    fill = place.get("MainButton.Background.Fill"),
    from = "Semantic.Components.Button.Toggle.Background.Fill";
  assert.equal(Object.keys(fill.cells).length, 8);
  const own = [
    "Hover",
    "Selected",
    "SelectedDisabled",
    "SelectedHover",
    "SelectedPressed",
  ];
  // 継承元の全状態の値を変えても、ここで決めた状態は変わらず、残りだけが従う。
  assert.deepEqual(
    entriesOf(fill.cells)
      .filter(([, c]) => !c.alias?.startsWith(`${from}.`))
      .map(([k]) => k)
      .sort(),
    // 押したときは、継承元と同じく、ここで決めたホバーの値に従う。
    ["Hover", "Pressed", ...own.slice(1)],
  );
  for (const [k, c] of entriesOf(fill.cells))
    if (c.alias && !["Default", "Disabled"].includes(k))
      assert.match(
        c.alias,
        /SplitButton\.Primary\.MainButton\.Background\.Fill\./,
        k,
      );
});
test("同じ部品の別々の配置は、一方だけを変えても、もう一方と別の表示へ及ばない。共通元の変更は両方へ伝わり、明示した値を保つ", () => {
  const at = (owner, part) =>
      `Semantic.Components.${owner}.${part}Container.Radius`,
    common = at("IconButton.Primary", ""),
    shrink = at("ZoomControl.Primary", "Shrink."),
    enlarge = at("ZoomControl.Primary", "Enlarge."),
    nested = at("Dependency.Primary", "Zoom.Shrink.");
  // 変えていない配置は、共通元の Token をそのまま参照する。共通元を変えると、すべてに伝わる。
  for (const k of [shrink, enlarge, nested])
    assert.deepEqual(tokens[k], ["dimension", common, "use"], k);
  const next = copy(definitions),
    zoom = next.find((d) => d.owner === "ZoomControl");
  zoom.attributes.push({
    part: "Shrink.Container",
    property: "Radius",
    source: "Value.0",
    variant: ["Primary"],
  });
  const made = project(structure(next, registered, custom)).entries.filter(
    (e) => !input.entries.some((x) => x.key === e.key),
  );
  assert.deepEqual(
    made.map((e) => [e.key, e.recipe, e.alias]),
    [[shrink, "Value.0", ""]],
  );
  // 画面の一つの表示だけで指定した値は、その表示のその配置だけに効く。
  const radius = (given, part) =>
      apply(
        "IconButton",
        "Primary",
        apply("ZoomControl", "Primary", given, "crdd/default").part(part),
        "crdd/default",
      ).style?.["--bind-IconButton-Container-Radius"],
    given = { Shrink: { Container: { Radius: 0 } } };
  assert.equal(radius(given, "Shrink"), "0px");
  assert.equal(radius(given, "Enlarge"), radius(undefined, "Enlarge"));
  assert.notEqual(radius(undefined, "Shrink"), "0px");
});

test("描画：継承した属性は List Item の描画面へ届き、子孫・兄弟へ漏れない", () => {
  const css = input.css;
  // List Item の描画は局所変数を読み、各 Variant の根が自身の Token を渡す。
  assert.match(
    css,
    /\.system\.system :is\(\.list-item-body,\.list-item-body-plain\)\{gap:var\(--bind-ListItem-Container-Gap\)\}/,
  );
  for (const v of ["Base", "Primary", "Compact", "Detailed"])
    assert(
      css.includes(`.list-item-container[data-variant=${v}]`) &&
        css.includes(
          // どの Variant も間隔を変えていないため、Base の一つの値を読む。
          "--bind-ListItem-Container-Gap:var(--Semantic-Components-ListItem-Base-Container-Gap)",
        ),
      v,
    );
  // Changed File Item は、変えた値だけを根の List Item の公開入力で渡し、List Item の描画を写さない。
  assert.doesNotMatch(
    css,
    /--bind-ListItem-[\w-]+:var\(--Semantic-Components-ChangedFileItem-/,
  );
  const look = apply("ChangedFileItem", "Primary", undefined, "crdd/default"),
    row = apply("ListItem", "Primary", look.whole(), "crdd/default").style,
    plain = apply("ListItem", "Primary", undefined, "crdd/default").style ?? {};
  assert.deepEqual(
    Object.entries(row).filter(([k, v]) => plain[k] !== v),
    [
      [
        "--bind-ListItem-Container-PaddingInline",
        "var(--Semantic-Components-ChangedFileItem-Primary-Container-PaddingInline)",
      ],
      [
        "--bind-ListItem-Container-PaddingBlock",
        "var(--Semantic-Components-ChangedFileItem-Primary-Container-PaddingBlock)",
      ],
    ],
  );
  // 局所変数は要素の根で決めるため、子の List Item（入れ子）は自身の根で値を選び直す（外側の値を受け継がない）。
  for (const line of css
    .split("\n")
    .filter((l) => l.includes("--bind-ListItem-") && l.includes("){--bind-")))
    assert.match(
      line,
      /^\.system\.system (?:\[style\*="--bind-ListItem-[\w-]+-image:"\] )?:is\((?:\.list-item|\.list-item-(?:choice|container))[[,:)]/,
      line,
    );
  // 利用側が List Item の内部の変数・要素を指定しない。
  const own =
    madeFiles("ChangedFileItem").map(text).join("\n") +
    text(join(folder("ChangedFileItem"), "definition.ts"));
  assert.doesNotMatch(
    own,
    /--item-[xy]|\.list-item-(content|leading|trailing)\b[^"]*\{[^}]*padding/,
  );
});

test("各 Variant は論理 ID と同じ値を持つ Token で描き、共通の値は Base が持つ", () => {
  const css = input.css;
  for (const d of definitions) {
    const { roots } = connections.find((c) => c.owner === d.owner),
      variants = d.variants ?? [];
    for (const a of logical.definitions.find((x) => x.owner === d.owner)
      .attributes) {
      // 根の大きさの方式は、変数ではなく、枠の共通の印で描く。
      if (a.variant === undefined || a.property.endsWith("Mode")) continue;
      const list = [a.variant].flat();
      if (list.length < 2) continue;
      const states =
        a.source && typeof a.source === "object" && !("value" in a.source)
          ? Object.keys(a.source)
          : [""];
      for (const v of list)
        for (const s of states) {
          const key = [
            "Semantic",
            d.kind,
            d.owner,
            v,
            a.part,
            a.property,
            ...((s && s !== "Default") || states.length > 1 ? [s] : []),
          ].join(".");
          const at = input.near(key),
            drawn = input.entries.find((e) => e.key === at);
          // 枠に共通の寸法と、構成が読んで渡す属性は、部品ごとの CSS の規則を持たない。
          if (drawn?.common || drawn?.target === "") continue;
          assert(css.includes(`var(--${at.replaceAll(".", "-")})`), key);
        }
      // 一覧の先頭（Base があれば Base）が値を持ち、他の Variant が別名で受け継ぐ。
      const head = list.includes("Base") ? "Base" : list[0];
      for (const e of input.entries.filter(
        (e) =>
          e.owner === d.owner &&
          e.part === a.part &&
          e.property === a.property &&
          e.variant === head,
      ))
        assert(
          !e.alias.startsWith(`Semantic.${d.kind}.${d.owner}.`) ||
            e.alias.startsWith(`Semantic.${d.kind}.${d.owner}.${head}.`),
          e.key,
        );
    }
    // 継承元に使う Variant も、単独で置ける根を持つ。自身の属性がなく、名前のない根にほかの部品を置くものは、置いた部品の根で描く。
    if (logical.definitions.find((x) => x.owner === d.owner).attributes.length)
      for (const v of variants) assert(roots[v], `${d.owner}.${v}`);
  }
  // List Item・Tree Item の共通属性は Base → 他の Variant の向き（逆向きの別名はない）。
  for (const owner of ["ListItem", "TreeItem"])
    assert(
      !input.entries.some(
        (e) =>
          e.owner === owner &&
          e.variant === "Base" &&
          e.alias.startsWith(`Semantic.Components.${owner}.`) &&
          !e.alias.startsWith(`Semantic.Components.${owner}.Base.`),
      ),
      owner,
    );
});

test("幅・入力方式の条件は別名を固定値へ置き換えない", () => {
  const css = input.css;
  const blocks = css
    .split("\n")
    .filter(
      (l) =>
        l.startsWith("@media") ||
        l.startsWith(".system.system.system[data-narrow=true]"),
    );
  const aliases = input.entries
    .filter((e) => e.alias)
    .map((e) => `--${e.key.replaceAll(".", "-")}:`);
  for (const b of blocks) for (const a of aliases) assert(!b.includes(a), a);
});

test("継承の不正を拒否する（欠落・循環・向き・重複・自己・未使用・状態）", () => {
  const base = () => copy(definitions);
  const badge = (list) => list.find((d) => d.owner === "Badge"),
    of = (list) => badge(list).inherits.find((i) => i.variant === "Filled"),
    cfi = (list) => list.find((d) => d.owner === "ChangedFileItem"),
    initial = (list, part, property, source, more = {}) =>
      cfi(list).attributes.push({
        part,
        property,
        source,
        variant: ["Primary"],
        ...more,
      });
  const run = (list) => structure(list, registered, custom);
  assert.doesNotThrow(() => run(base()));
  const cases = {
    継承元なし: (l) => {
      of(l).from = "Missing";
    },
    自己: (l) => {
      of(l).from = "Badge";
      of(l).fromVariant = "Filled";
    },
    汎用からCustom: (l) => {
      const t = l.find((d) => d.owner === "TreeItem");
      t.inherits = [
        {
          variant: "Primary",
          from: "WorkCard",
          fromVariant: "Primary",
          parts: ["Background"],
          reason: "x",
        },
      ];
    },
    循環: (l) => {
      l.find((d) => d.owner === "Text").inherits.push({
        variant: "BodySmall",
        from: "Badge",
        fromVariant: "Filled",
        parts: ["Text"],
        reason: "x",
      });
    },
    重複: (l) => {
      const d = cfi(l);
      d.attributes.push(d.attributes.find((a) => a.part === "Status"));
    },
    同じ属性の二重定義: (l) => {
      badge(l).attributes.push({
        part: "Text",
        property: "FontWeight",
        source: "Base.Typography.Bold.FontWeight",
        variant: ["Filled"],
      });
    },
    根の配置が二つ: (l) => {
      cfi(l).uses.push({
        part: "",
        of: "Container.Panel",
        variant: ["Primary"],
      });
    },
    根に置いた部品と違う用途: (l) => {
      initial(l, "Text", "Fill", solid("Base.Accent.Default.Color"), {
        role: "Surface",
      });
    },
    置いた部品にない属性: (l) => {
      initial(l, "Tooltip.Nonexistent", "Fill", "None");
    },
    未使用の部位: (l) => {
      of(l).parts.push("Nonexistent");
    },
    置いた部品にない状態: (l) => {
      initial(l, "Tooltip.Text", "Fill", {
        Hover: solid("Base.Accent.Default.Color"),
      });
    },
    状態をまとめて上書き: (l) => {
      initial(l, "Background", "Fill", solid("Base.Accent.Default.Color"));
    },
    根なし: (l) => {
      delete badge(l).variants;
    },
    継承元のVariantなし: (l) => {
      of(l).fromVariant = "Missing";
    },
  };
  const expected = {
    継承元なし: "継承元なし",
    自己: "継承の向きが不正",
    汎用からCustom: "継承の向きが不正",
    循環: "継承の循環",
    重複: "重複する経路",
    同じ属性の二重定義: "重複する経路",
    根の配置が二つ: "名前のない根の配置は一つ",
    根に置いた部品と違う用途: "用途は、属性を持つ部品が決める",
    置いた部品にない属性: "置いた部品の公開属性がない",
    未使用の部位: "継承する属性がない",
    置いた部品にない状態: "属性にない状態",
    状態をまとめて上書き: "状態ごと",
    根なし: "定義にない Variant",
    継承元のVariantなし: "継承元の Variant がない",
  };
  for (const [name, mutate] of entriesOf(cases)) {
    const l = base();
    mutate(l);
    assert.throws(
      () => run(l),
      (e: Error) => e.message.includes(expected[name]),
      name,
    );
  }
});

test("名前のない根の配置と見た目の継承は、値の出所が一つに決まれば一緒に使える", () => {
  // 以前は、一緒に書くだけで止めていた。同じ属性が重なるときだけ、出所が決まらないため止める。
  const run = (parts, ref = "Badge.Filled") => {
    const list = copy(definitions),
      [from, fromVariant] = ref.split(".");
    list.find((d) => d.owner === "ChangedFileItem").inherits = [
      {
        variant: "Primary",
        from,
        fromVariant,
        parts,
        reason: "試験",
      },
    ];
    return structure(list, registered, custom);
  };
  const own = structure(copy(definitions), registered, custom).nodes.get(
    "ChangedFileItem.Primary",
  );
  // 重ならない部位を一つ持つ、別の汎用の部品を探す。名前は固定しない。
  const partOf = (path) => path.split(".")[0],
    taken = new Set([...own.slots.keys()].map(partOf)),
    [from, free] = [...structure(copy(definitions), registered, custom).nodes]
      .filter(([, n]) => n.owner === "Badge" || n.owner === "Tabs")
      .flatMap(([ref, n]) =>
        [...n.slots.values()]
          .filter((x) => x.origin === "own" && !taken.has(partOf(x.path)))
          .map((x) => [ref, partOf(x.path)]),
      )[0];
  const node = run([free], from).nodes.get("ChangedFileItem.Primary");
  assert.ok([...node.slots.keys()].some((k) => k.startsWith(`${free}.`)));
  for (const [k, x] of own.slots)
    assert.deepEqual(node.slots.get(k).recipe, x.recipe, k);
  assert.throws(
    () => run(["Background"]),
    /根に置いた部品と属性が重なる[\s\S]*Badge\.Filled/,
  );
});
test("理由の記載がないだけなら、Token の解決を続けて知らせる", () => {
  // 以前は止めていた。理由の有無で解決の結果は変わらず、記載は Checker・UI のレビューが確かめる。
  const run = (list) => structure(list, registered, custom),
    before = run(copy(definitions)),
    list = copy(definitions),
    at = list
      .find((d) => d.owner === "Badge")
      .inherits.find((i) => i.variant === "Filled"),
    use = list
      .find((d) => d.owner === "WorkCard")
      .uses.find((u) => u.part === "Card");
  at.reason = "";
  use.omit[0].reason = "";
  taken();
  const after = run(list),
    said = taken().filter((w) => w.kind === "reason");
  assert.deepEqual(said.map((w) => w.owner).sort(), ["Badge", "WorkCard"]);
  for (const w of said) assert.ok(w.at && w.name && w.why, warningText(w));
  for (const ref of ["Badge.Filled", "WorkCard.Primary"])
    assert.deepEqual(
      [...after.nodes.get(ref).slots].map(([k, s]) => [k, s.recipe]),
      [...before.nodes.get(ref).slots].map(([k, s]) => [k, s.recipe]),
    );
});
test("構成部位へ渡す値は公開入力（appearance）だけを通り、内部の CSS を上書きしない", () => {
  // Accordion Item → Container、Diff Viewer → Accordion Item は公開入力で渡す（内部の --ch-* や見出しの要素を指定しない）。
  for (const file of [
    join(folder("AccordionItem"), "definition.ts"),
    join(folder("DiffViewer"), "definition.ts"),
    ...madeFiles("AccordionItem"),
    ...madeFiles("DiffViewer"),
  ])
    assert.doesNotMatch(
      text(file),
      /--ch-|data-region|\.accordion-item>\.container/,
      file,
    );
});

test("仮置きの値（trial.*）を残さず、影・ぼかし・スクロールバーは全テーマの型付きの定義から解決する", () => {
  for (const f of [
    ...uiFiles("Tokens"),
    ...uiFiles("Brands"),
    ...product.parts.flatMap((p) => [
      join(p.dir, "definition.ts"),
      ...madeFiles(p.key),
    ]),
  ].filter((f) => /\.(ts|json|css|tsx)$/.test(f)))
    assert.doesNotMatch(
      text(f),
      /\btrial\.(scroll-size|glass|surface-shadow|card-over-shadow|menu-shadow)\b/,
      f,
    );
  for (const [mode, m] of entriesOf(themes)) {
    const { Base } = read(theme(mode)).Semantic;
    for (const [g, k, property, type] of [
      ["Structural", "Backdrop", "Blur", "dimension"],
      ["Structural", "Surface", "Shadow", "shadow"],
      ["Structural", "Floating", "Shadow", "shadow"],
    ]) {
      const token = Base[g][k][property];
      assert.equal(token.$type, type, `${mode} ${g}.${k}`);
      // 有効な 0・影なし（空の配列）と欠落を区別する（欠落は定義にない）。
      assert.notEqual(token.$value, undefined, `${mode} ${g}.${k}`);
    }
    assert.equal(
      m.usage["Semantic.Components.ScrollBar.Vertical.Container.Width"].$value
        .value,
      mode === "holographic" ? 4 : mode === "cosmos" || mode === "onyx" ? 6 : 8,
      mode,
    );
    assert.equal(
      m.tokens["Semantic.Base.Structural.Floating.Shadow"].$value.length,
      ["default", "cosmos", "holographic"].includes(mode) ? 1 : 0,
      mode,
    );
  }
});

test("意匠を決める直書きの長さを Token に置き換えた（構造の 0・割合・座標の計算は残す）", () => {
  /** 構成へ直に書いた、0 でない px の長さ。 */
  const written = (d: { composition: object }) => {
    const out = new Set<string>();
    (function visit(n, name) {
      if (!n || typeof n !== "object") return;
      if (n.unit === "px" && typeof n.value === "number" && n.value)
        out.add(`${name}=${n.value}`);
      // 属性の名前（Border.Width など）だけを残し、配置の道筋は省く。
      for (const [k, v] of entriesOf(n))
        visit(v, /^[A-Z]/.test(k) ? (name ? `${name}.${k}` : k) : "");
    })(d.composition as Free, "");
    return [...out].sort();
  };
  const left = Object.fromEntries(
    definitions
      .map((d) => [d.owner, written(d)] as const)
      .filter(([, x]) => x.length),
  );
  // 残すのは、枠へ重ねるための位置の合わせ、焦点の線の位置、図の線と見える大きさ。増えたときは、Token にしない理由を確かめる。
  assert.deepEqual(left, {
    Calendar: ["Bottom=4"],
    Checkbox: ["FocusRing.Offset=-2"],
    Container: ["Bottom=-1", "Left=-1", "Right=-1", "Top=-1"],
    ExecutionMonitor: ["Bottom=-1", "Left=-1", "Right=-1", "Top=-1"],
    FormGroup: ["ItemWidth=200"],
    Icon: ["Border.Width=1.7"],
    Identifier: ["Border.Width=1"],
    ImageViewer: ["MaxHeight=288"],
    LineChart: ["Border.Width=1", "Border.Width=2", "Height=16"],
    Link: ["FocusRing.Offset=2", "PaddingInlineStart=4"],
    RadioButton: ["FocusRing.Offset=-2"],
    Select: ["FocusRing.Offset=-3", "Gap=8"],
    Table: ["BlockEnd.Width=1"],
    Timeline: ["TranslateX=0.5"],
  });
});
