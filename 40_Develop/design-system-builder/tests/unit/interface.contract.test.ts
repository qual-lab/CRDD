/**
 * @packageDocumentation
 * @responsibility 公開 Interface と差し込み先の要求：定義からの抽出、中身の適合、名前の付いた契約、数、移した書き方の案内を、架空の部品で確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 公開 Interface の抽出と適合の検査
 * @boundary メモリ内。ファイル・描画は使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Definition as Authored } from "../../src/contracts/authoring.ts";
import {
  bind,
  event,
  nodes,
  valueText,
  type Placed,
} from "../../src/contracts/composition.ts";
import { promisesOf } from "../../src/contracts/interface.ts";
import { must } from "../../src/contracts/must.ts";
import { moved } from "../../src/contracts/moved.ts";
import { normalize } from "../../src/contracts/normalize.ts";
import {
  entriesOf,
  plan,
  subjectOf,
  type Plan,
} from "../../src/contracts/placement.ts";
import { contractGroups } from "../../src/viewer/common/contract.ts";
type Part = Partial<Authored> & { owner: string };
const run = () => undefined;
const part = (d: Part): Authored =>
  ({
    kind: "Components",
    styles: { Primary: {} },
    composition: { value: "x" },
    ...d,
  }) as Authored;
/** 起点を一つ受け、開閉と確認を中身に求める面。 */
const sheet = part({
    owner: "Sheet",
    interfaces: {
      Guard: {
        methods: { unsaved: { returns: "boolean" }, ask: {} },
        events: { decide: { args: ["boolean"] } },
      },
    },
    types: {
      Reason: { text: "text" },
      Tab: {
        id: "text",
        body: { type: "slot", events: { shut: {} } },
      },
    },
    properties: {
      trigger: {
        type: "slot",
        count: 1,
        properties: { open: "boolean" },
        events: { toggle: {} },
      },
      body: {
        type: "slot?",
        events: { close: { optional: true } },
        supports: ["Guard"],
      },
      list: {
        type: "slot?",
        methods: { focus: { args: ["number"], returns: "boolean" } },
      },
      tabs: { type: "Tab[]", default: [] },
    },
  }),
  knob = part({
    owner: "Knob",
    properties: { label: "text", on: "boolean?" },
    events: {
      onPress: { optional: true },
      onDecide: { optional: true, args: ["boolean"] },
    },
  }),
  /** 公開の処理を持つ中身。more で処理の表を入れ替える。 */
  page = (methods: Authored["methods"]) =>
    part({
      owner: "Page",
      properties: { note: "text?" },
      events: {
        onDecide: { optional: true, args: ["boolean"] },
        onRefresh: { optional: true },
      },
      ...(methods ? { methods } : {}),
    }),
  guard = {
    unsaved: { public: true, returns: "boolean", run },
    ask: { public: true, run },
  } as const,
  spare = { refresh: { public: true, run } } as const;
const planned = (
  composition: Placed,
  parts: readonly Authored[] = [],
  more: Partial<Authored> = {},
): Plan => {
  const own = normalize(part({ owner: "Rack", ...more, composition } as Part)),
    all = [sheet, knob, ...parts].map((d) => normalize(d));
  return plan(must(subjectOf(own)), entriesOf([...all, own]));
};
const said = (...a: Parameters<typeof planned>): string => {
  try {
    planned(...a);
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};
const put = (slots: Record<string, readonly Placed[]>): Placed => ({
    part: "Face",
    of: "Sheet",
    slots: { trigger: [opener], ...slots },
  }),
  opener: Placed = {
    part: "Opener",
    of: "Knob",
    props: { label: "開く", on: bind("open"), onPress: event("toggle") },
  },
  inside = (props: object = {}): Placed =>
    put({ body: [{ part: "Main", of: "Page", props } as Placed] });
test("公開 Interface は、公開した処理だけを持ち、状態・算出値・処理の本体を含めない", () => {
  const d = normalize(
      part({
        owner: "Rack",
        properties: {
          label: "text",
          open: { type: "boolean", state: true, default: false },
          upper: { type: "text", get: () => "" },
        },
        events: { onPick: { args: ["text"], note: "選んだ" } },
        methods: {
          focus: {
            public: true,
            args: ["number?"],
            returns: "boolean",
            run: () => true,
          },
          secret: { run: () => undefined },
        },
        composition: {
          part: "Head",
          of: "Knob",
          props: { label: bind("upper"), on: bind("open") },
        },
      }),
    ),
    own = promisesOf(d);
  assert.deepEqual(Object.keys(own.properties), ["label"]);
  assert.deepEqual(Object.keys(own.events), ["onPick"]);
  assert.deepEqual(own.methods, {
    focus: { args: ["number?"], returns: "boolean" },
  });
  // 閲覧画面が示す行も、同じ結果から作る。
  const shown = JSON.stringify(contractGroups(own));
  for (const name of ["label", "onPick", "focus"])
    assert.ok(shown.includes(`"${name}"`), name);
  assert.doesNotMatch(shown, /secret|upper|"open"/);
});
test("差し込んだ部品も直接置いた部品と同じ書き方で使え、書く順番を変えても結果が変わらない", () => {
  assert.equal(said(put({ trigger: [opener] })), "");
  const direct: Placed = {
      part: "Direct",
      of: "Knob",
      props: { label: "開く", on: bind("shown"), onPress: event("flip") },
    },
    more = {
      properties: { shown: "boolean" },
      events: { flip: { optional: true } },
    } as Partial<Authored>;
  assert.equal(said(direct, [], more), "");
  const back = (o: object) => Object.fromEntries(Object.entries(o).reverse());
  assert.equal(
    said(
      put(back({ trigger: [opener], body: [direct] }) as never),
      [],
      back(more),
    ),
    "",
  );
});
for (const [name, given, expected] of [
  [
    "求める通知を接続しない起点",
    [
      put({
        trigger: [{ part: "Opener", of: "Knob", props: { label: "開く" } }],
      }),
    ],
    /中身が接続していない通知 toggle/,
  ],
  [
    "渡す値の型の違い",
    [
      put({
        trigger: [
          {
            part: "Opener",
            of: "Knob",
            props: { label: bind("open"), onPress: event("toggle") },
          },
        ],
      }),
    ],
    /Knob\.label/,
  ],
  [
    "二つの起点",
    [put({ trigger: [opener, { ...opener, part: "Other" } as Placed] })],
    /Sheet\.trigger に必要な数は 1（配置は 2）/,
  ],
  [
    "文字だけの起点",
    [put({ trigger: [{ value: "開く" }] })],
    /Sheet\.trigger に必要な数は 1/,
  ],
  [
    "繰り返す起点",
    [
      put({
        trigger: [
          {
            ...opener,
            each: { of: bind("names"), as: "n", key: bind("n") },
          } as Placed,
        ],
      }),
      [],
      { properties: { names: "text[]" } },
    ],
    /繰り返しでは、数が決まらない/,
  ],
  [
    "同じ差し込み先への二重の指定",
    [
      {
        part: "Face",
        of: "Sheet",
        props: { trigger: nodes(opener) },
        slots: { trigger: [{ ...opener, part: "Other" } as Placed] },
      } as Placed,
    ],
    /差し込み先が二重 trigger/,
  ],
  [
    "求める公開の処理がない中身",
    [put({ list: [{ part: "Rows", of: "Page" }] }), [page(undefined)]],
    /差し込み先が求める公開の処理がない focus/,
  ],
  [
    "求める処理を公開していない中身",
    [
      put({ list: [{ part: "Rows", of: "Page" }] }),
      [
        part({
          owner: "Page",
          methods: {
            focus: { args: ["number"], returns: "boolean", run: () => true },
          },
          composition: {
            part: "Inner",
            of: "Knob",
            props: { label: "x", onPress: event("focus", 1) },
          },
        }),
      ],
    ],
    /差し込み先が求める公開の処理がない focus/,
  ],
  [
    "求める処理の引数の違い",
    [
      put({ list: [{ part: "Rows", of: "Page" }] }),
      [
        page({
          focus: { public: true, args: ["text"], returns: "boolean", run },
        }),
      ],
    ],
    /差し込み先が求める公開の処理の型が違う focus：引数が合わない/,
  ],
  [
    "求める処理の戻り値の違い",
    [
      put({ list: [{ part: "Rows", of: "Page" }] }),
      [
        page({
          focus: { public: true, args: ["number"], returns: "text", run },
        }),
      ],
    ],
    /focus：戻り値が合わない/,
  ],
  [
    "契約の処理の一部だけの中身",
    [
      inside({ onDecide: event("decide", true) }),
      [page({ unsaved: guard.unsaved })],
    ],
    /Guard の処理がない ask/,
  ],
  [
    "契約の通知を接続しない中身",
    [inside(), [page(guard)]],
    /Guard の通知を接続していない decide/,
  ],
  [
    "契約の処理の型の違い",
    [
      inside({ onDecide: event("decide", true) }),
      [page({ ...guard, unsaved: { public: true, returns: "text", run } })],
    ],
    /Guard の処理の型が違う unsaved：戻り値が合わない/,
  ],
  [
    "公開入力にない任意の入力",
    [{ part: "Head", of: "Knob", props: { label: "x", hint: "y" } } as Placed],
    /公開入力にない Knob\.hint/,
  ],
] as const)
  test(`${name}は、理由を示して止まる`, () => {
    const found = said(...(given as unknown as Parameters<typeof planned>));
    assert.match(found, /^構成が不正[\s\S]*Rack/);
    assert.match(found, expected);
  });
test("名前の付いた契約は、対応しない中身・ほかの公開の処理だけの中身・全部をそろえた中身を通す", () => {
  const answer = { onDecide: event("decide", true) };
  assert.equal(said(inside(), [page(undefined)]), "");
  assert.equal(said(inside(), [page(spare)]), "");
  assert.equal(said(inside(answer), [page(guard)]), "");
  assert.equal(said(inside(answer), [page({ ...guard, ...spare })]), "");
  // 契約への適合は型の検査で、利用する部品には数えない。
  assert.deepEqual(
    planned(inside(answer), [page(guard)]).placements.map((p) => p.owner),
    ["Sheet", "Knob", "Page"],
  );
});
test("記録に書いた差し込み先も、同じ要求で調べる", () => {
  const tabs = (props: object): Placed =>
    ({
      part: "Face",
      of: "Sheet",
      props: {
        trigger: nodes(opener),
        tabs: [
          {
            id: "a",
            body: nodes({
              part: "Shut",
              of: "Knob",
              props: { label: "閉じる", ...props },
            } as Placed),
          },
        ],
      },
    }) as Placed;
  assert.equal(said(tabs({ onPress: event("shut") })), "");
  assert.match(said(tabs({})), /中身が接続していない通知 shut/);
});
test("差し込み先の要求に書いた型が定義になければ、所有者と場所を示して止まる", () => {
  const wrong = normalize(
    part({
      owner: "Loose",
      properties: { body: { type: "slot", properties: { row: "Missing" } } },
    }),
  );
  assert.throws(
    () => entriesOf([wrong]),
    /Loose の Loose\.body\.row に、型がない Missing/,
  );
});
test("描画どうしが使う名前は、公開入力に付けられない", () => {
  for (const name of ["appearance", "ref", "key", "derived"])
    assert.throws(
      () => normalize(part({ owner: "Loose", properties: { [name]: "text" } })),
      new RegExp(`描画が使う決まった名前は付けられない Loose.* ${name}`),
    );
});
test("以前の書き方は、所有者・場所・移した先を示して止まる", () => {
  for (const [key, make] of [
    [
      "by",
      () =>
        part({
          owner: "Old",
          properties: { a: { type: "text", by: "Host" } } as never,
        }),
    ],
    [
      "gives",
      () =>
        part({
          owner: "Old",
          properties: { a: { type: "slot", gives: { x: "text" } } } as never,
        }),
    ],
    [
      "offers",
      () =>
        part({
          owner: "Old",
          properties: { a: { type: "slot", offers: {} } } as never,
        }),
    ],
    ["passes", () => part({ owner: "Old", passes: ["title"] } as never)],
  ] as const)
    assert.throws(
      () => normalize(make()),
      (e: Error) =>
        e.message.includes("Old") &&
        e.message.includes(`${key}（→ ${must(moved[key])}）`),
      key,
    );
  for (const key of ["attach", "gives"] as const)
    assert.match(
      said({
        part: "Head",
        of: "Knob",
        props: { label: "x" },
        [key]: {},
      } as Placed),
      new RegExp(`Rack[\\s\\S]*Head[\\s\\S]*配置にない項目 ${key}（→ `),
    );
});
test("配置でどう接続したかを、渡した値と通知の行き先で示す", () => {
  const p = planned(put({ trigger: [opener] })).placements;
  assert.deepEqual(p.find((x) => x.id === "Opener")?.connects, {
    label: '"開く"',
    on: "open",
    onPress: "toggle",
  });
  assert.equal(
    valueText(event("pick", bind("row.id"), true)),
    "pick(row.id、true)",
  );
});
test("組で渡す公開入力は、省ける値と、ほかの省ける公開入力・通知だけに書ける", () => {
  const held = (more: object) =>
    normalize(
      part({
        owner: "Held",
        composition: { box: "Container" } as never,
        properties: {
          open: { type: "text[]?", requires: ["onOpen"], excludes: ["first"] },
          first: "text[]?",
          label: "text",
          kept: { type: "text?", get: () => undefined },
          ...more,
        } as never,
        events: { onOpen: { optional: true, args: ["text[]"] } },
      }),
    );
  assert.ok(held({}));
  for (const [more, expected] of [
    [{ open: { type: "text[]", requires: ["onOpen"] } }, /省ける値だけ/],
    [
      { open: { type: "text[]?", requires: ["onShut"] } },
      /ほかの省ける公開入力/,
    ],
    [
      { open: { type: "text[]?", requires: ["label"] } },
      /ほかの省ける公開入力/,
    ],
    [{ open: { type: "text[]?", excludes: ["kept"] } }, /ほかの省ける公開入力/],
    [{ open: { type: "text[]?", excludes: ["open"] } }, /ほかの省ける公開入力/],
  ] as const)
    assert.throws(() => held(more), expected);
});
