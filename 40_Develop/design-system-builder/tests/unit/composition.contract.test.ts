/**
 * @packageDocumentation
 * @responsibility 構成の契約：表示用の計算の参照と異常、条件・繰り返し・差し込み・操作の接続、JSON との往復を、架空の部品で確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 構成の検査とデータへの変換
 * @boundary メモリ内。ファイル・描画は使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSync } from "vite";
import {
  bind,
  all,
  choose,
  concat,
  equals,
  event,
  nodes,
  not,
  present,
  raised,
  repeat,
  sequence,
  type Placed,
} from "../../src/contracts/composition.ts";
import type { Definition } from "../../src/contracts/attributes.ts";
import type { Definition as Authored } from "../../src/contracts/authoring.ts";
import { must } from "../../src/contracts/must.ts";
import { normalize } from "../../src/contracts/normalize.ts";
import { relationsOf } from "../../src/contracts/relations.ts";
import {
  plan,
  subjectOf,
  type Subject,
  type Target,
} from "../../src/contracts/placement.ts";
import { structureOf, subjectFrom } from "../../src/contracts/portable.ts";
import { draw } from "../../src/renderers/web/compose.ts";
import { behave, filled } from "../../src/renderers/web/behave.ts";
const chip: Target = {
    owner: "Chip",
    variants: ["Plain", "Loud"],
    variant: "Plain",
    types: {},
    methods: {},
    hidden: [],
    inputs: {
      label: "text",
      tags: "text[]?",
      tip: { type: "slot?", properties: { hint: "text" } },
      children: "slot?",
      onPress: { type: "event?", args: ["text"] },
    },
  },
  entry = (of: string): Target | undefined => {
    const [name, variant = "Plain"] = of.split(".");
    if (name === "Letter") return { ...chip, owner: name, variant, inputs: {} };
    return name === "Chip" && chip.variants.includes(variant)
      ? { ...chip, variant }
      : undefined;
  };
/** 計算を呼ぶと止まる。検査と変換が、関数を実行しないことを示す。 */
const never = () => {
  throw Error("計算を実行した");
};
const subject = (
  composition: Placed,
  more: Partial<Subject> = {},
): Subject => ({
  where: "Rack",
  name: "Rack",
  types: { Row: { id: "text", text: "text" } },
  inputs: {
    path: "text",
    rows: "Row[]",
    open: "boolean?",
    onPick: { type: "event", args: ["text"] },
  },
  computed: { short: never, count: never },
  composition,
  ...more,
});
const row = {
    part: "Row",
    of: "Chip.Plain",
    each: { of: bind("rows"), as: "row", key: bind("row.id") },
    props: {
      label: bind("row.text"),
      onPress: event("onPick", bind("row.id")),
    },
  } satisfies Placed,
  whole: Placed = {
    group: [
      {
        part: "Head",
        of: "Chip.Loud",
        props: { label: concat(bind("short"), "：", bind("count")) },
        when: present("path"),
      },
      row,
      {
        part: "Tail",
        of: "Chip.Plain",
        when: not("open"),
        props: { label: choose("open", "開", "閉") },
        children: [{ value: bind("short") }],
      },
    ],
  };
const said = (s: Subject): string => {
  try {
    plan(s, entry);
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};
test("構成の検査は、計算を実行せずに、配置・条件・繰り返し・参照する計算を返す", () => {
  const p = plan(subject(whole), entry);
  assert.deepEqual(
    p.placements.map((x) => [x.id, `${x.of}`, !!x.when, !!x.each]),
    [
      ["Head", "Chip.Loud", true, false],
      ["Row", "Chip.Plain", false, true],
      ["Tail", "Chip.Plain", true, false],
    ],
  );
  assert.deepEqual([...p.called].sort(), ["count", "short"]);
});
test("構成を JSON にして戻しても、検査の結果が変わらない", () => {
  const a = subject(whole),
    s = structureOf("UDC-000901", a),
    b = subjectFrom(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  assert.deepEqual(plan(b, entry).placements, plan(a, entry).placements);
  assert.deepEqual(plan(b, entry).called, plan(a, entry).called);
  assert.deepEqual(structureOf("UDC-000901", b), s);
  assert.equal(s.computed.short, "UDC-000901#short");
});
test("同じ名前の計算でも、所有者ごとに識別子が分かれ、実体がなければ名前を示して止まる", () => {
  const s = structureOf("UDC-000901", subject(whole)),
    t = structureOf("UDC-000902", subject(whole)),
    made = subjectFrom(s, { "UDC-000901#short": () => "実体" }),
    shown = made.computed as Record<string, () => unknown>;
  assert.notEqual(s.computed.short, t.computed.short);
  assert.equal(shown.short?.(), "実体");
  assert.throws(() => shown.count?.(), /関数の実体がない UDC-000901#count/);
});
test("JSON で表せない値は、黙って捨てずに、場所を示して止まる", () => {
  for (const [value, expected] of [
    [() => 1, /function.*UDC-000901\.composition\.group\[0\]\.props\.label/],
    [new Date(0), /Date/],
    [Number.NaN, /NaN/],
    [Symbol("x"), /symbol/],
    [10n, /bigint/],
    [[undefined], /undefined.*label\[0\]/],
  ] as const)
    assert.throws(
      () =>
        structureOf(
          "UDC-000901",
          subject({
            group: [
              { part: "Head", of: "Chip", props: { label: value as never } },
            ],
          }),
        ),
      expected,
    );
});
test("条件のどちらの枝の部品も、利用として数える", () => {
  const p = plan(
    subject(
      {
        part: "Head",
        of: "Chip.Plain",
        props: { label: bind("path") },
        slots: {
          tip: [
            {
              part: "Yes",
              of: "Chip.Loud",
              when: bind("open"),
              props: { label: "開" },
            },
            {
              part: "No",
              of: "Chip.Plain",
              when: not("open"),
              props: { label: "閉" },
            },
          ],
        },
      },
      { computed: {}, inputs: { path: "text", open: "boolean?" } },
    ),
    entry,
  );
  // 差し込みの中の計算と利用も、開いているかに関わらず集める。
  assert.deepEqual(
    p.placements.map((x) => x.id),
    ["Head", "Yes", "No"],
  );
});
test("繰り返しの行ごとの値と、値として渡す中身の計算も、参照として集める", () => {
  const p = plan(
    subject(
      {
        part: "Head",
        of: "Chip.Plain",
        props: { label: bind("path") },
        children: [
          {
            part: "Inner",
            of: "Chip.Plain",
            each: { of: bind("list"), as: "x", key: bind("x.id") },
            props: { label: bind("x.name") },
          },
        ],
      },
      { computed: { list: never } },
    ),
    entry,
  );
  assert.deepEqual([...p.called], ["list"]);
  assert.ok(p.placements.some((x) => x.id === "Inner" && x.each));
  // 値として渡す並び（repeat）の中の参照も集める。中身（nodes）は、文字の入力へ渡せない。
  assert.deepEqual(
    [
      ...plan(
        subject({
          part: "Head",
          of: "Chip.Plain",
          props: {
            label: "名前",
            tags: repeat(
              { of: bind("rows"), as: "r", key: bind("r.id") },
              bind("short"),
            ),
          },
        }),
        entry,
      ).called,
    ],
    ["short"],
  );
  assert.match(
    said(subject({ part: "Head", of: "Chip", props: { label: nodes() } })),
    /構成が不正[\s\S]*型違い/,
  );
});
for (const [name, given, expected] of [
  [
    "未定義の参照",
    subject({ part: "Head", of: "Chip", props: { label: bind("shrt") } }),
    /shrt/,
  ],
  [
    "入力と計算の名前の衝突",
    subject(whole, { computed: { path: never, short: never, count: never } }),
    /算出値：同じ名前が二つある path/,
  ],
  [
    "計算と組み合わせた値の名前の衝突",
    subject(whole, { values: { short: "x" } }),
    /short/,
  ],
  [
    "計算と繰り返しの項目の名前の衝突",
    subject({
      ...row,
      each: { of: bind("rows"), as: "short", key: bind("short.id") },
      props: { label: bind("short.text") },
    }),
    /short/,
  ],
  [
    "型の違う入力の接続",
    subject({
      group: [{ part: "Head", of: "Chip", props: { label: bind("rows") } }],
    }),
    /label/,
  ],
  [
    "操作の外で使う、起きた操作の値",
    subject({ part: "Head", of: "Chip", props: { label: raised() } }),
    /構成が不正/,
  ],
  [
    "知らない Variant",
    subject({ part: "Head", of: "Chip.Quiet", props: { label: "x" } }),
    /Chip\.Quiet/,
  ],
  [
    "差し込み先が渡す値と同じ名前の計算",
    subject(
      {
        part: "Head",
        of: "Chip",
        props: { label: "x" },
        slots: { tip: [{ value: bind("hint") }] },
      },
      { computed: { hint: never } },
    ),
    /差し込み先が渡す値と同じ名前がある Chip\.tip hint/,
  ],
  [
    "差し込み先が渡す値と同じ名前の繰り返しの項目",
    subject({
      part: "Head",
      of: "Chip",
      each: { of: bind("rows"), as: "hint", key: bind("hint.id") },
      props: { label: "x" },
      slots: { tip: [{ value: "説明" }] },
    }),
    /差し込み先が渡す値と同じ名前がある/,
  ],
  [
    "値のない必須の入力",
    subject({ part: "Head", of: "Chip", props: { label: undefined } }),
    /必須の入力がない Chip\.label/,
  ],
  [
    "省略できる並びの、確かめない繰り返し",
    subject(row, { inputs: { rows: "Row[]?" } }),
    /省略できる並びの繰り返し/,
  ],
  [
    "項目を読む条件だけでは確かめられない、省略できる並び",
    subject(
      { ...row, when: all(present("rows"), present("row.text")) },
      { inputs: { rows: "Row[]?" } },
    ),
    /省略できる並びの繰り返し/,
  ],
  [
    "まとまりへ書いた役割",
    subject({ group: [{ value: "x" }], role: "status" } as Placed),
    /配置にない項目 role/,
  ],
  [
    "比べる相手の未定義の参照",
    subject({
      part: "Head",
      of: "Chip",
      when: equals("nowhere", 1),
      props: { label: "x" },
    }),
    /nowhere/,
  ],
] as const)
  test(`${name}は、所有者と名前を示して止まる`, () => {
    const found = said(given);
    assert.match(found, /^構成が不正/);
    assert.match(found, /Rack/);
    assert.match(found, expected);
  });
test("構成が使わない算出値は、関数だけが読むことがあるため、名前を返して生成の側で確かめる", () => {
  const { idle } = plan(
    subject({
      group: [
        { part: "Head", of: "Chip", props: { label: bind("short") } },
        row,
      ],
    }),
    entry,
  );
  assert.ok(idle.includes("count") && !idle.includes("short"));
});
test("計算は参照されたときに一度だけ行い、使わない枝の計算は行わない", () => {
  let count = 0;
  const shown = behave(
    {
      getters: {
        a: ({ n }: { n: number }) => {
          count++;
          return n + 1;
        },
        b: () => never(),
      },
      methods: {},
    },
    { n: 1 },
  );
  assert.equal(count, 0);
  assert.deepEqual([shown.a, shown.a, count], [2, 2, 1]);
  assert.throws(() => shown.b, /計算を実行した/);
});
test("0 と false は値として扱い、未指定・null・空の文字・空の並びだけをないものとする", () => {
  assert.deepEqual(
    [0, false, " ", {}, [0], undefined, null, "", []].map(filled),
    [true, true, true, true, true, false, false, false, false],
  );
});
/** 架空の画面として描画のコードを作る。 */
const drawn = (s: Subject): string => {
  const code = draw({
    name: s.name,
    subject: s,
    plan: plan(s, entry),
    module: (t) => `@ui/Acme/${t.owner}`,
    owner: (o) => `@ui/Acme/${o}`,
    bars: () => false,
    moves: () => false,
    clad: () => [],
    rules: "./Rack.rules.ts",
    exposes: [],
    selects: () => undefined,
    reached: new Set(),
    gathers: new Map(),
    defers: false,
    typesOf: () => undefined,
  });
  assert.deepEqual(parseSync("Rack.tsx", code).errors, [], code);
  return code;
};
const bare = { types: {}, computed: {} };
test("起きた操作の値は、同じ名前の入力を隠さず、引数を書かない操作のすべてへ渡る", () => {
  assert.match(
    drawn(
      subject(
        {
          part: "Head",
          of: "Chip",
          props: {
            label: "x",
            onPress: event("onPick", bind("value"), raised()),
          },
        },
        {
          ...bare,
          inputs: {
            value: "text",
            onPick: { type: "event", args: ["text", "text"] },
          },
        },
      ),
    ),
    /\(\((\w+)\)=>onPick\(value,(?!value\b)\1\)\)/,
  );
  assert.match(
    drawn(
      subject(
        {
          part: "Head",
          of: "Chip",
          props: { label: "x", onPress: sequence(event("onA"), event("onB")) },
        },
        {
          ...bare,
          inputs: {
            onA: { type: "event", args: ["text"] },
            onB: { type: "event", args: ["text"] },
          },
        },
      ),
    ),
    /\((\w+)\)=>\{onA\(\1\);onB\(\1\)\}/,
  );
});
test("条件が成り立たない場所の並びと組み合わせた値は、読まない", () => {
  const code = drawn(
    subject(
      {
        group: [
          { ...row, when: present("rows"), props: { label: bind("row.text") } },
          {
            part: "First",
            of: "Chip",
            when: present("rows"),
            props: { label: bind("first") },
          },
        ],
      },
      {
        inputs: { rows: "Row[]?" },
        computed: { head: never },
        values: { first: concat("先頭 ", bind("head")) },
      },
    ),
  );
  // 並びを読む前に条件を確かめ、計算は条件の内側だけで読む。
  assert.match(code, /rows\.length>0\)\?rows!?\.map\(/);
  assert.match(code, /\?<Chip[^?]*_shown\.head/);
  assert.doesNotMatch(code, /const first/);
});
test("つなげた文字に、値がないことを表す語を混ぜない", () => {
  assert.match(
    drawn(
      subject(
        {
          part: "Head",
          of: "Chip",
          props: { label: concat("対象 ", bind("name")) },
        },
        { ...bare, inputs: { name: "text?" } },
      ),
    ),
    /"対象 "\+\(name\?\?""\)/,
  );
});
test("生成するコードが使う名前と JavaScript の予約語は、所有者を示して止まる", () => {
  for (const [name, type] of [
    ["class", "text"],
    ["present", "text"],
    ["key", "text"],
  ] as const)
    assert.throws(
      () =>
        drawn(
          subject(
            {
              part: "Head",
              of: "Chip",
              when: present("icon"),
              props: { label: bind(name) },
            },
            { ...bare, inputs: { [name]: type, icon: "slot?" } },
          ),
        ),
      new RegExp(`Rack：生成するコードが使う名前は付けられない ${name}`),
    );
  assert.throws(
    () =>
      drawn(
        subject(
          {
            part: "Head",
            of: "Chip",
            props: { label: "x" },
            children: [{ value: bind("icon") }],
          },
          {
            computed: {},
            types: { ReactNode: ["a"] },
            inputs: { icon: "slot?" },
          },
        ),
      ),
    /付けられない ReactNode/,
  );
  // 別の部品の同じ名前の型は、所有者の名前を付けて分ける。
  assert.match(
    drawn(
      subject(
        {
          part: "Head",
          of: "Chip",
          props: { label: "x" },
          children: [{ value: concat(bind("a.id"), bind("b.id")) }],
        },
        { ...bare, inputs: { a: "Tile.Option", b: "Chip.Option" } },
      ),
    ),
    /Option as Tile_Option[\s\S]*Option as Chip_Option/,
  );
});
/** 一つの部品を置く構成。 */
const head = (more: object): Placed =>
  ({ part: "Head", of: "Chip", props: { label: "x" }, ...more }) as Placed;
test("値があることを確かめた場所でも、同じ値を比べ、確かめられる", () => {
  for (const [when, inputs] of [
    [all(present("name"), equals("name", "a")), { name: "text?" }],
    [all(present("name"), present("name")), { name: "text?" }],
    [all(present("n"), not(equals("n", 0))), { n: "number?" }],
  ] as const)
    drawn(
      subject(head({ when }), {
        ...bare,
        inputs,
      }),
    );
  assert.match(
    drawn(
      subject(
        head({
          when: present("name"),
          props: { label: choose(equals("name", "a"), "A", bind("name")) },
        }),
        { ...bare, inputs: { name: "text?" } },
      ),
    ),
    /\(name==="a"\?"A":name!\)/,
  );
});
test("組み合わせた値は、つなげる文字にも、条件で確かめた場所の必須の入力にも使える", () => {
  const code = drawn(
    subject(
      {
        group: [
          head({ props: { label: concat("対象 ", bind("v"), bind("w")) } }),
          head({ id: "Next", when: present("u"), props: { label: bind("u") } }),
        ],
      },
      {
        ...bare,
        inputs: { open: "boolean", name: "text?", alt: "text?" },
        values: {
          v: concat("a", bind("name")),
          w: choose("open", "開", "閉"),
          u: choose("open", bind("name"), bind("alt")),
        },
      },
    ),
  );
  assert.doesNotMatch(code, /\)\)\?\?""/);
  assert.match(code, /label=\{\(\(!!open\?name:alt\)\)!\}/);
});
test("同じ接続を変数で共有しても、置いた場所ごとに値の有無を調べる", () => {
  const n = bind("name"),
    s = subject(
      {
        group: [
          head({ props: { label: "x" }, children: [{ value: n }] }),
          head({ id: "Next", when: present("name"), props: { label: n } }),
        ],
      },
      { ...bare, inputs: { name: "text?" } },
    ),
    code = drawn(s);
  assert.match(code, />\{name\}</);
  assert.match(code, /label=\{name!\}/);
  assert.equal(
    drawn(subjectFrom(JSON.parse(JSON.stringify(structureOf("X", s))))),
    code,
  );
});
test("条件で選ぶ操作も、起きた操作の値を受け取り、省略できる操作は、ないときに呼ばない", () => {
  const more = {
    ...bare,
    inputs: {
      open: "boolean",
      onC: "event?",
      onA: { type: "event", args: ["text"] },
      onB: { type: "event", args: ["text"] },
    },
  } as const;
  const pick = (other: ReturnType<typeof event>) =>
    subject(
      head({
        props: {
          label: "x",
          onPress: choose("open", event("onA", raised()), other),
        },
      }),
      more,
    );
  assert.match(said(pick(event("onB", bind("open")))), /型違い/);
  assert.match(
    drawn(
      subject(
        {
          group: [
            pick(event("onB", raised())).composition as Placed,
            head({
              id: "Next",
              props: {
                label: "x",
                onPress: sequence(event("onC"), event("onA")),
              },
            }),
          ],
        },
        more,
      ),
    ),
    /\((?:!!)?open\?\(\((\w+)\)=>onA\(\1\)\):\(\((\w+)\)=>onB\(\2\)\)\)[\s\S]*onC\?\.\(\)/,
  );
});
test("置いた部品と同じ名前を描画に付ける構成は止まり、変数にならない計算の名前は自由に付けられる", () => {
  assert.throws(
    () =>
      drawn(
        subject(head({ props: { label: "x" } }), {
          ...bare,
          name: "Chip",
          inputs: {},
        }),
      ),
    /付けられない Chip/,
  );
  assert.match(
    drawn(
      subject(head({ props: { label: bind("default") } }), {
        inputs: {},
        types: {},
        computed: { default: never },
      }),
    ),
    /_shown\.default/,
  );
});
test("同じ名前で二つの部品を置く書き方は止まり、文字の書式は条件ごとの配置で選べる", () => {
  const made = (composition: Authored["composition"]) =>
    must(
      subjectOf(
        normalize({
          kind: "Components",
          owner: "Rack",
          properties: { small: "boolean" },
          styles: { Primary: {} },
          composition,
        }),
      ),
    );
  assert.throws(
    () =>
      made({
        group: [
          { part: "Item", of: "Chip.Plain", props: { label: "x" } },
          { part: "Item", of: "Chip.Loud", props: { label: "x" } },
        ],
      }),
    /配置の名前が二つある Rack Item/,
  );
  assert.equal(
    said(
      made({
        group: [
          { part: "Small", of: "Letter.Small", when: bind("small") },
          { part: "Large", of: "Letter.Large", when: not("small") },
        ],
      }),
    ),
    "",
  );
});
test("同じ部位を二か所に置くと、場所を分けて、条件を付けて利用関係に出る", () => {
  const d: Definition = {
      kind: "Components",
      owner: "Rack",
      attributes: [],
      inputs: { open: "boolean?" },
      uses: [{ part: "Item", of: "Chip.Plain" }],
      composition: {
        group: [
          { part: "Item", props: { label: "x" } },
          {
            part: "Item",
            id: "Dial",
            props: { label: "y" },
            when: bind("open"),
          },
        ],
      },
    },
    [found] = relationsOf(d, entry, plan(must(subjectOf(d)), entry).placements);
  assert.deepEqual(
    must(found).places.map((p) => [p.id, !!p.when]),
    [
      [undefined, false],
      ["Dial", true],
    ],
  );
});
