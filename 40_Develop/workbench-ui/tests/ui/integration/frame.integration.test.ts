/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：Frame を土台とする継承と、構成部位の Token の展開・テーマの差分を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  read,
  withProbe,
} from "../../../../design-system-builder/tests/support/theme.ts";
import {
  copy,
  load,
  madeFiles,
  structure,
  filesOf,
  product,
  entriesOf,
  treeOf,
} from "../../../../design-system-builder/tests/support/official.ts";

const { attr, idOf, project } = await load("contracts/attributes");
const { apply } = await load("renderers/web/appearance");
const { definitions } = await load("@product/definitions");
const { catalog } = await load("@product/catalog");
const { compile, logical } = await load("renderers/web/compiler");
const { input } = await load("@product/runtime");
const { describe } = await load("generator/design");

// Frame を土台とする継承、構成部位の Token の自動展開、テーマの差分、画面の CSS の不在。
const kinds = new Map(catalog.map((x) => [x.key, "Components"])),
  custom = new Set(catalog.filter((x) => x.custom).map((x) => x.key));
const build = (list) => structure(list, kinds, custom);
const C = "Semantic.Components.",
  px = (value) => ({ $type: "dimension", $value: { value, unit: "px" } }),
  red = () => ({
    $type: "fill",
    $value: [
      {
        kind: "solid",
        color: { colorSpace: "srgb", components: [0.9, 0.2, 0.1], alpha: 1 },
      },
    ],
  });
/** 差分だけを書いた新しいテーマを足して組み立てる。 */
function themed(diff, brand = {}) {
  return withProbe(() =>
    compile((file) => {
      if (file === "Standard/Brands/crdd/Themes/probe.tokens.json") {
        const t = read("Standard/Brands/crdd/Themes/default.tokens.json");
        for (const [id, v] of entriesOf(diff)) {
          let at = t;
          const p = id.split(".");
          for (const k of p.slice(0, -1)) at = at[k] ??= {};
          at[p.at(-1)] = v;
        }
        return t;
      }
      const d = read(file);
      if (file === "Standard/Brands/crdd/identity.tokens.json")
        for (const [id, v] of entriesOf(brand)) {
          let at = d;
          const p = id.split(".");
          for (const k of p.slice(0, -1)) at = at[k] ??= {};
          at[p.at(-1)] = v;
        }
      return d;
    }),
  );
}
/** テーマの差で、標準のテーマと値が変わる論理 ID。 */
function moved(result) {
  const { default: a, probe: b } = result.semantic.crdd,
    out = [];
  for (const n of logical.nodes.values())
    for (const s of n.slots.values())
      for (const state in s.cells) {
        const id = idOf(n, s.path, state),
          at = result.near(id);
        const value = (t) =>
          JSON.stringify((t.usage[at] ?? t.tokens[at]).$value);
        if (value(a) !== value(b)) out.push(id);
      }
  return out;
}

/** 枠の属性の一部だけを受け継ぐ Variant。残りは、指定しても効かないため公開しない。 */
const partial = [
  "Divider.Horizontal",
  "Divider.Vertical",
  // 次の2つは、枠の属性を、根に置いた部品の部位として持つ。
  "MainContent.Base",
  "MultiSelectionControl.Primary",
  "Popover.Primary",
  "ScrollBar.Horizontal",
  "ScrollBar.Vertical",
  "SplitSwitcher.Primary",
  "Splitter.Horizontal",
  "Splitter.Vertical",
  "TimelineBar.Primary",
  "TimelineMarker.Milestone",
  "TimelineMarker.Primary",
  "Tooltip.Primary",
];
test("Standard と製品のすべての Variant が、extends か根に置いた部品を通して Frame.Base に届き、決めた例外のほかは枠の属性をすべて持つ", () => {
  /** 構成の根に、名前を付けて置いた部品。 */
  const placed = (n) =>
    n.uses.get(definitions.find((d) => d.owner === n.owner).composition.part);
  const reach = (ref, seen = []) =>
    ref === "Frame.Base" ||
    (!seen.includes(ref) &&
      [
        ...logical.nodes.get(ref).bases.map((b) => b.of),
        logical.nodes.get(ref).whole,
        placed(logical.nodes.get(ref)),
      ].some((of) => of && reach(of, [...seen, ref])));
  const common = [...logical.nodes.get("Frame.Base").slots.keys()],
    lacking = [];
  for (const [ref, n] of logical.nodes) {
    assert(reach(ref), `${ref} が Frame に届かない`);
    if (common.some((p) => !n.slots.has(p))) lacking.push(ref);
    // Base は同じ部品の他の Variant を参照しない。
    if (n.variant === "Base")
      for (const s of n.slots.values())
        assert(
          !s.from.startsWith(`${C + n.owner}.`) &&
            !s.from.startsWith(`Semantic.Components.${n.owner}.`),
          `${ref} ${s.path}`,
        );
  }
  assert.deepEqual(lacking.sort(), partial);
  for (const d of definitions)
    for (const i of d.inherits ?? [])
      if (partial.includes(`${d.owner}.${i.variant}`) && i.parts)
        assert(i.reason, `${d.owner}.${i.variant} の範囲の理由`);
});
test("置いて使う Frame の並び・余白は、枠の属性だけを受け継いだ部品へ届かない", () => {
  const changed = themed({
    [`${C}Frame.Primary.Container.Gap`]: {
      $type: "dimension",
      $value: { value: 7, unit: "px" },
    },
  });
  const ids = moved(changed);
  assert(!ids.some((id) => id.startsWith(`${C}Button.`)));
  assert(ids.includes(`${C}Container.Base.Header.Container.RowGap`));
});
test("構成部位は、利用先が公開する属性を入れ子と状態を含めてすべて、部位ごとの ID で持つ（理由を書いて省いた経路だけを除く）", () => {
  let uses = 0;
  for (const [ref, n] of logical.nodes)
    for (const [part, of] of n.uses) {
      uses++;
      for (const [path, s] of logical.nodes.get(of).slots) {
        const mine = n.slots.get(`${part}.${path}`);
        if (
          n.omits.get(part)?.some((k) => path === k || path.startsWith(`${k}.`))
        ) {
          assert(!mine, `省いた経路が残る ${ref} ${part}.${path}`);
          continue;
        }
        assert(mine, `${ref} ${part}.${path}`);
        assert.equal(mine.type, s.type);
        assert.deepEqual(Object.keys(mine.cells), Object.keys(s.cells));
      }
    }
  assert(uses > 300, `部位の数 ${uses}`);
  // 参照は一段ずつ進み、間の部位を飛ばさない。
  const from = (id) => {
    const [, , o, v, ...rest] = id.split(".");
    const s = logical.nodes.get(`${o}.${v}`).slots.get(rest.join("."));
    assert(s, id);
    return s.from;
  };
  const chain = [`${C}Container.Panel.Footer.Background.Fill`];
  while (from(chain.at(-1))) chain.push(from(chain.at(-1)));
  assert.deepEqual(
    chain,
    [
      "Container.Panel.Footer.Background.Fill",
      "Container.Base.Footer.Background.Fill",
      "Frame.Primary.Background.Fill",
    ].map((x) => C + x),
  );
  assert.equal(
    from(`${C}DiffViewer.Primary.File.Region.Header.Background.Fill`),
    `${C}AccordionItem.Primary.Region.Header.Background.Fill`,
  );
  assert.equal(
    from(`${C}AccordionItem.Primary.Region.Header.Background.Fill`),
    `${C}Container.Base.Header.Background.Fill`,
  );
  assert.equal(
    from(`${C}ChangedFileItem.Primary.Container.WidthMode`),
    `${C}ListItem.Primary.Container.WidthMode`,
  );
});
test("利用先へ属性を一つ足すと、親の定義を変えずに、使うすべての部位へ ID・型・参照が加わる", () => {
  const next = definitions.map((d) =>
    d.owner !== "Divider"
      ? d
      : {
          ...d,
          attributes: [
            ...d.attributes,
            { ...attr("Line", "Opacity", "Value.0.4"), variant: d.variants },
          ],
        },
  );
  const shape = build(next),
    added = [];
  for (const [ref, n] of shape.nodes)
    for (const [path, s] of n.slots)
      if (!logical.nodes.get(ref).slots.has(path)) {
        added.push(`${ref}.${path}`);
        assert.equal(s.type, "number");
        assert(ref.startsWith("Divider.") || s.from, `${ref}.${path}`);
      }
  const expected = [...logical.nodes].flatMap(([ref, n]) =>
    [...n.slots.keys()]
      .filter(
        (p) =>
          p.endsWith("Line.Fill") &&
          (ref.startsWith("Divider.") ||
            p.includes("Divider.") ||
            [...n.uses].some(
              ([part, of]) =>
                of.startsWith("Divider.") && p.startsWith(`${part}.`),
            )),
      )
      .map((p) => `${ref}.${p.replace(/Fill$/, "Opacity")}`),
  );
  assert(expected.length > 20);
  assert.deepEqual(
    expected.filter((x) => !added.includes(x)),
    [],
  );
  assert.equal(
    project(shape).entries.length - project(logical).entries.length,
    1,
    "値を持つ Token は、値を書いた一か所の分だけ増える",
  );
});
test("新しいテーマの差分だけで、一つの部位を変える。上流の差は届き、自身の値を持つ枝で止まる", () => {
  const panel = themed({
    [`${C}Container.Panel.Header.Background.Fill`]: red(),
    [`${C}Container.Panel.Header.Container.PaddingInline`]: px(40),
  });
  const hit = moved(panel);
  assert(
    hit.includes(`${C}Container.Panel.Header.Background.Fill`) &&
      hit.includes(`${C}Container.Panel.Header.Container.PaddingInline`),
  );
  // Panel の見出しと、それを使う部位の見出しだけが変わる。Frame・Base・Card・本文・下部は変わらない。
  for (const id of hit)
    assert(
      /\.Header\.(?:Background\.Fill|Container\.PaddingInline(?:Start|End)?)$/.test(
        id,
      ) && !/Container\.(?:Base|Card)\.|Frame\.Base|AccordionItem\./.test(id),
      id,
    );
  // 既存のテーマは変わらない。
  for (const [mode, { usage }] of entriesOf(input.semantic.crdd))
    for (const k of Object.keys(usage))
      assert.deepEqual(
        panel.semantic.crdd[mode].usage[k].$value,
        usage[k].$value,
        `${mode} ${k}`,
      );
  const base = moved(
    themed({ [`${C}Container.Base.Header.Container.PaddingInline`]: px(40) }),
  );
  for (const side of ["", "Start", "End"])
    assert(
      base.includes(`${C}Container.Card.Header.Container.PaddingInline${side}`),
      `派生先へ、辺も届く ${side}`,
    );
  assert(
    !base.includes(`${C}Container.Panel.Header.Container.PaddingInline`),
    "自身の値を持つ枝で止まる",
  );
  assert.deepEqual(
    moved(
      themed({
        [`${C}DiffViewer.Primary.File.Region.Header.Background.Fill`]: red(),
      }),
    ),
    ["Primary", "Split"].map(
      (v) => `${C}DiffViewer.${v}.File.Region.Header.Background.Fill`,
    ),
  );
  // 列挙値・真偽値・0 も差にできる。
  const words = themed({
    [`${C}Container.Panel.Header.Container.Direction`]: {
      $type: "keyword",
      $value: "Vertical",
    },
    [`${C}Container.Panel.Header.Container.Wrap`]: {
      $type: "boolean",
      $value: false,
    },
    [`${C}Container.Panel.Content.Container.PaddingBlock`]: px(0),
  }).semantic.crdd.probe.usage;
  assert.deepEqual(
    [
      "Header.Container.Direction",
      "Header.Container.Wrap",
      "Content.Container.PaddingBlock",
    ].map((k) => words[`${C}Container.Panel.${k}`].$value),
    ["Vertical", false, { value: 0, unit: "px" }],
  );
});
test("テーマで軸・追従先の状態だけを変えると、同じ場所の辺・行・列・状態が追従し、直接の差と自身の値は残る", () => {
  const slots = [...logical.nodes.values()].flatMap((n) =>
    [...n.slots.values()].flatMap((s) =>
      entriesOf(s.cells).map(([state, cell]) => ({
        n,
        s,
        state,
        cell,
        id: idOf(n, s.path, state),
      })),
    ),
  );
  const axisOf = ({ n, s, state, cell }) =>
    cell.follow?.property &&
    idOf(
      n,
      s.path.slice(0, s.path.lastIndexOf(".") + 1) + cell.follow.property,
      state,
    );
  const value = (result, id, theme = "probe") =>
    result.semantic.crdd[theme].usage[result.near(id)].$value.value;
  const sides = slots.filter(axisOf),
    axes = [...new Set(sides.map(axisOf))];
  assert(axes.length >= 90);
  // すべての軸へ一度に、場所ごとに違う値を書く。
  const all = themed(
    Object.fromEntries(axes.map((id, i) => [id, px(1000 + i)])),
  );
  for (const x of sides)
    assert.equal(value(all, x.id), 1000 + axes.indexOf(axisOf(x)), x.id);
  // 自身の値を持つ辺・追従しない属性と、既存のテーマは変わらない。
  const fixed = slots.filter(
    (x) =>
      /(?:Start|End|RowGap|ColumnGap)$/.test(x.s.property) && !x.cell.follow,
  );
  assert(fixed.some((x) => x.cell.source !== undefined));
  for (const x of fixed)
    if (!axes.some((a) => x.cell.alias === a))
      assert(
        value(all, x.id) === value(all, x.id, "default") ||
          (value(all, x.id) >= 1000 && x.cell.alias),
        x.id,
      );
  for (const [mode, { usage }] of entriesOf(input.semantic.crdd))
    for (const k of Object.keys(usage))
      assert.deepEqual(
        all.semantic.crdd[mode].usage[k].$value,
        usage[k].$value,
        `${mode} ${k}`,
      );
  // 一つだけ：Card の見出しだけが変わり、その辺に書いた差、受け継ぎ元の辺に書いた差は軸より優先する。
  const card = `${C}Container.Card.Header.Container.PaddingInline`,
    up = `${C}Container.Base.Header.Container.PaddingInline`;
  const one = themed({ [card]: px(41) });
  assert.deepEqual(
    ["", "Start", "End"].map((x) => value(one, card + x)),
    [41, 41, 41],
  );
  assert.equal(value(one, `${up}Start`), value(one, `${up}Start`, "default"));
  const mixed = themed({
    [card]: px(41),
    [`${card}End`]: px(5),
    [`${up}Start`]: px(7),
  });
  assert.deepEqual(
    ["", "Start", "End"].map((x) => value(mixed, card + x)),
    [41, 7, 5],
  );
  // 直接書いた ID と、追従で足した参照を区別する。CSS では軸の変数を参照する。
  assert.deepEqual(
    one.written.crdd.probe.filter((k) => !one.written.crdd.default.includes(k)),
    [card],
  );
  assert.equal(one.differences.crdd.probe[`${card}Start`].$value, `{${card}}`);
  assert(
    one.css.includes(
      "--" +
        `${card}Start`.replaceAll(".", "-") +
        ":var(--" +
        card.replaceAll(".", "-") +
        ")",
    ),
  );
  // 使う場所で軸を指定すると、テーマの差に代わって辺も従う。直接の差だけに印が付く。
  const here = (given?) =>
      Object.fromEntries(
        describe(
          one,
          "Container",
          "Card",
          { brand: "crdd", theme: "probe" },
          {},
          given,
        ).attributes.map((a) => [a.path, a]),
      ),
    H = "Header.Container.PaddingInline";
  assert.deepEqual(
    ["", "Start", "End"].map(
      (x) =>
        here({ Header: { Container: { PaddingInline: 0 } } })[H + x].value
          .value,
    ),
    [0, 0, 0],
  );
  assert.deepEqual(
    ["", "Start", "End"].map((x) => !!here()[H + x].changed),
    [true, false, false],
  );
  // 参照の記録も、このテーマで参照する所を示す。
  const links = one.semantic.crdd.probe.links;
  assert.deepEqual(links[`${card}Start`], [card]);
  assert.equal(links[card]?.length ?? 0, 0);
  // ブランドが辺に書いた差は、テーマが軸に書いた差より優先する。
  const split = themed({ [card]: px(41) }, { [`${card}End`]: px(6) });
  assert.deepEqual(
    ["", "Start", "End"].map((x) => value(split, card + x)),
    [41, 41, 6],
  );
  // 状態：標準に追従する状態は、その場所の標準だけを変えても追従する。
  const states = slots.filter(
    (x) =>
      x.cell.follow?.state &&
      x.s.type === "fill" &&
      x.cell.source === undefined &&
      slots.some(
        (y) =>
          y.id === idOf(x.n, x.s.path, x.cell.follow.state) &&
          y.cell.source === undefined,
      ),
  );
  assert(states.length > 0);
  for (const x of states.slice(0, 3)) {
    const from = idOf(x.n, x.s.path, x.cell.follow.state),
      r = themed({ [from]: red() }).semantic.crdd.probe.usage;
    assert.deepEqual(r[x.id].$value, r[from].$value, x.id);
  }
  // 追従の連なり（選択 → 選択中のホバー → 選択中の押下）も、最初の状態だけの差で最後まで届く。
  const item =
      "Semantic.Components.Application.Workbench.FunctionBar.Item.Background.Fill.",
    chain = themed({ [`${item}Selected`]: red() }).semantic.crdd.probe.usage;
  for (const state of ["SelectedHover", "SelectedPressed"])
    assert.deepEqual(
      chain[item + state].$value,
      chain[`${item}Selected`].$value,
      state,
    );
});
test("テーマの差分の誤りを、箇所と経路を示して拒む", () => {
  const H = `${C}Container.Panel.Header.`;
  for (const [diff, message] of [
    [{ [`${C}Container.Panel.Heading.Background.Fill`]: red() }, /Heading/],
    [{ [`${H}Background.Fill`]: px(1) }, /型/],
    [
      { [`${H}Container.Direction`]: { $type: "keyword", $value: "Diagonal" } },
      /Direction/,
    ],
    [{ [`${C}Button.Primary.Background.Fill`]: red() }, /状態|Background/],
    [
      {
        [`${H}Background.Fill`]: {
          $type: "fill",
          $value: `{${H}Background.Fill}`,
        },
      },
      /循環|参照/,
    ],
    [
      {
        [`${C}Container.Card.Header.Container.PaddingInline`]: {
          $type: "dimension",
          $value: `{${C}Container.Card.Header.Container.PaddingInlineStart}`,
        },
      },
      /循環|参照/,
    ],
    [
      {
        [`${C}Frame.Primary.Background.Fill`]: {
          $type: "fill",
          $value: `{${H}Background.Fill}`,
        },
      },
      /循環|参照/,
    ],
    [
      {
        [`${H}Background.Fill`]: {
          $type: "fill",
          $value: `{${C}WorkCard.Primary.Card.Background.Fill.Default}`,
        },
      },
      /Custom/,
    ],
  ] as [Record<string, unknown>, RegExp][])
    assert.throws(
      () => themed(diff),
      (e: Error) => {
        assert.match(e.message, message, JSON.stringify(diff));
        assert(e.message.includes("probe"), e.message);
        return true;
      },
    );
});
test("構成部位の宣言の誤りを、意図した理由で拒む", () => {
  const edit = (owner, change) => {
    const l = copy(definitions);
    change(
      l.find((d) => d.owner === owner),
      l,
    );
    return () => build(l);
  };
  /** 部品に、置く部品を一つ足す。 */
  const more = (d, u) =>
    (d.uses = [...(d.uses ?? []), { variant: d.variants, ...u }]);
  /** 置いた部品の初期値を、styles の tokens に書いた状態にする。 */
  const initial = (d, part, property, source = "Value.1px") =>
    d.attributes.push({
      ...attr(part, property, source),
      variant: d.variants,
    });
  const ok = "宣言";
  for (const [name, run, message] of [
    [
      "存在しない利用先",
      edit("Dialog", (d) => more(d, { part: "Extra", of: "Missing.Primary" })),
      /利用の向きが不正/,
    ],
    [
      "存在しない Variant",
      edit("Dialog", (d) => more(d, { part: "Extra", of: "Text.Missing" })),
      /利用先なし/,
    ],
    [
      "汎用から Custom",
      edit("Dialog", (d) => more(d, { part: "Extra", of: "WorkCard.Primary" })),
      /利用の向きが不正/,
    ],
    [
      "同じ部位の重複",
      edit("Dialog", (d) => more(d, d.uses[0])),
      /重複する経路/,
    ],
    [
      "自身の利用",
      edit("Dialog", (d) => more(d, { part: "Extra", of: "Dialog.Primary" })),
      /利用の向きが不正/,
    ],
    [
      "利用の循環",
      edit(
        "Text",
        (d) =>
          (d.uses = [
            { part: "Extra", of: "Dialog.Primary", variant: d.variants },
          ]),
      ),
      /循環/,
    ],
    [
      "Frame からの循環",
      edit(
        "Frame",
        (d) =>
          (d.uses = [
            { part: "Extra", of: "Divider.Horizontal", variant: "Base" },
          ]),
      ),
      /循環/,
    ],
    [
      "利用先にない属性",
      edit("Dialog", (d) =>
        initial(d, `${d.uses.find((u) => u.part).part}.Nowhere`, "Gap"),
      ),
      /置いた部品の公開属性がない/,
    ],
    [
      "状態をまとめた指定",
      edit("SplitButton", (d) => {
        more(d, { part: "Extra", of: "Button.Primary", variant: d.variants });
        initial(d, "Extra.Background", "Fill", "None");
      }),
      /状態ごと/,
    ],
    [
      "利用先にない部位の省略",
      edit(
        "WorkCard",
        (d) =>
          (d.uses.find((u) => u.part === "Card").omit[0].parts = ["Missing"]),
      ),
      /省く部位が利用先にない/,
    ],
    [
      "大きさを引き受ける部位の重複",
      edit("AttentionItem", (d) => {
        d.uses.find((u) => u.part && !u.root).root = true;
      }),
      /引き受ける部位が複数/,
    ],
    [
      "型に合わない値",
      edit(
        "Container",
        (d) =>
          (d.attributes.find(
            (a) => a.part === "Header.Container" && a.property === "Direction",
          ).source = "Value.0"),
      ),
      /直接値/,
    ],
  ])
    assert.throws(run as () => unknown, message as RegExp, `${ok} ${name}`);
});
test("同じ属性を画面の一箇所だけで指定し、外すと現在の値へ戻る", () => {
  const at = (o, v, a, theme = "crdd/default") => apply(o, v, a, theme);
  const plain = at("Container", "Panel", undefined),
    one = at("Container", "Panel", {
      Header: {
        Background: { Fill: "None" },
        Container: { PaddingInline: 0, Wrap: false },
      },
    });
  const head = (look) => at("Frame", "Primary", look.part("Header"));
  const style = head(one).style;
  assert.equal(style["--bind-Frame-Background-Fill"], "transparent");
  assert.equal(
    style["--bind-Frame-Container-PaddingInlineStart"],
    "0px",
    "軸の指定に辺が追従する",
  );
  assert.equal(head(one).value("Container", "Wrap"), false);
  // 指定していない部位と、指定を外した側は変わらない。
  for (const part of ["Content", "Footer"])
    assert.deepEqual(one.part(part), plain.part(part));
  assert.deepEqual(
    head(
      at("Container", "Panel", {
        Header: {
          Background: { Fill: undefined },
          Container: { PaddingInline: undefined },
        },
      }),
    ).root(),
    head(plain).root(),
  );
  // 指定がなくても根の style を必ず決め、利用側が転送した style を残さない。
  assert(Object.hasOwn(at("Button", "Primary", undefined).root(), "style"));
  // 辺を直接指定した値は、軸の値に優先する。
  const edge = at("Frame", "Primary", {
    Container: { PaddingInline: "L5", PaddingInlineEnd: 0 },
  }).style;
  assert.match(edge["--bind-Frame-Container-PaddingInlineStart"], /L5/);
  assert.equal(edge["--bind-Frame-Container-PaddingInlineEnd"], "0px");
});
test("画面（UI・SCR）は CSS・style・class を持たず、部品の公開入力だけで見た目と配置を決める", () => {
  // 画面と共通枠は、固有のコードを持たずに定義から生成している。
  const files = [...product.chain.slice(1), ...product.screens].flatMap((x) =>
    madeFiles(x.id),
  );
  assert(files.length >= 2, String(files.length));
  /** 構文木から、属性・展開した値・関数の引数・DOM の直接操作に現れる意匠の指定を拾う。 */
  const direct = (source, name = "a.tsx") => {
    const { program, errors } = treeOf(name, source),
      out = [];
    assert.deepEqual(errors, [], name);
    const banned = new Set([
      "style",
      "className",
      "class",
      "cssText",
      "classList",
      "setProperty",
      "insertRule",
      "adoptedStyleSheets",
      "innerHTML",
      "outerHTML",
      "dangerouslySetInnerHTML",
    ]);
    (function visit(n) {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(visit);
      const names =
        n.type === "JSXAttribute"
          ? [n.name.name]
          : n.type === "Property" || n.type === "MemberExpression"
            ? [(n.key ?? n.property)?.name ?? (n.key ?? n.property)?.value]
            : [];
      for (const x of names) if (banned.has(x)) out.push(x);
      if (n.type === "ImportDeclaration" && /\.css$/.test(n.source.value))
        out.push(n.source.value);
      if (n.type === "JSXIdentifier" && n.name === "style") out.push("<style>");
      if (
        n.type === "Literal" &&
        typeof n.value === "string" &&
        (/^(class|style)$/.test(n.value) ||
          /--(?:Semantic|bind)-/.test(n.value))
      )
        out.push(n.value);
      for (const k in n) if (k !== "start" && k !== "end") visit(n[k]);
    })(program);
    return out;
  };
  for (const f of files)
    assert.deepEqual(direct(readFileSync(f, "utf8"), f), [], f);
  for (const bad of [
    "<div style={{gap:1}}/>",
    '<div className={x?"tools":undefined}/>',
    'const p={className:"grow"};<div {...p}/>',
    'e.classList.add("x")',
    'e.style.height="1px"',
    'e.setAttribute("class","x")',
    'import "./a.css"',
    "<div {...(a&&{style:{}})}/>",
    'e["style"].gap="0"',
  ])
    assert(direct(bad).length, bad);
  // 画面の定義も、画面専用の書式を持たない。
  for (const s of product.screens)
    for (const f of filesOf(s.dir).filter((f) =>
      f.endsWith("screen_definition.md"),
    ))
      assert.doesNotMatch(
        readFileSync(f, "utf8"),
        /<style|<link[^>]*stylesheet/,
        f,
      );
});
