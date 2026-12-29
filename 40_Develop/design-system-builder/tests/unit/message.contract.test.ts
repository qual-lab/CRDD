/**
 * @packageDocumentation
 * @responsibility Message の契約：書き方の異常、型と構成への展開、種類を決めた枝だけで読める引数、共通の位置から画面の値を読まないことを、架空の画面で確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope Message の検査と展開
 * @boundary メモリ内。ファイル・描画は使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  all,
  any,
  bind,
  equals,
  event,
  not,
  present,
  type Placed,
  raised,
  type Test,
} from "../../src/contracts/composition.ts";
import {
  abroad,
  hasDialog,
  type Message,
  messageKinds,
  messages,
  messagesOf,
  type MessageSpec,
  withMessages,
} from "../../src/contracts/messages.ts";
import { spread } from "../../src/registry/messages.ts";
import {
  plan,
  type Subject,
  type Target,
} from "../../src/contracts/placement.ts";

const card: Target = {
    owner: "Card",
    variants: ["Plain"],
    variant: "Plain",
    types: {},
    methods: {},
    hidden: [],
    inputs: {
      label: "text",
      list: "unknown?",
      onDone: { type: "event?", args: [] },
    },
  },
  entry = (of: string) => (of.split(".")[0] === "Card" ? card : undefined),
  own = { id: "SCR-000911", name: "Pier", types: {} },
  note = (label: ReturnType<typeof bind>) =>
    ({
      part: "Note",
      of: "Card.Plain",
      props: { label, onDone: event("ok") },
    }) as Placed;
type Spec = MessageSpec & { composition: Placed };
const spec = (more: Partial<Spec> = {}): Spec =>
    ({
      key: "K009",
      args: { name: "text" },
      events: { ok: { note: "済み" } },
      priority: "Normal",
      composition: note(bind("args.name")),
      ...more,
    }) as Spec,
  made = (list: Record<string, Spec>, modal = false) =>
    messagesOf(own, list, "Quay", () => modal);

test("書き方の誤りは、所有者と項目を示して止める", () => {
  const cases: readonly [string, Record<string, Spec>, RegExp, boolean?][] = [
    ["名前", { drop: spec() }, /messages\.drop 名前/],
    ["K 番号なし", { Drop: spec({ key: "9" }) }, /K 番号（key）がない/],
    ["同じ K 番号", { A: spec(), B: spec() }, /同じ K 番号.*K009（A）/],
    ["順位", { A: spec({ priority: "Top" as never }) }, /priority/],
    ["段", { A: spec({ level: Number.NaN }) }, /level は数/],
    ["時間", { A: spec({ duration: 0 }) }, /duration/],
    [
      "知らない項目",
      { A: spec({ when: "x" } as never) },
      /定義にない項目 when/,
    ],
    ["終わらない", { A: spec({ events: {} }) }, /閉じる応答/],
    ["触れない割り込み", { A: spec({ priority: "Critical" }) }, /Critical/],
    ["対話の自動終了", { A: spec({ duration: 10 }) }, /自動で消せない/, true],
    [
      "応答の項目",
      { A: spec({ events: { ok: { to: "x" } as never } }) },
      /note）だけ/,
    ],
  ];
  for (const [name, list, want, modal] of cases)
    assert.throws(() => made(list, modal), want, name);
  assert.throws(
    () =>
      messagesOf(
        { ...own, name: "" },
        { A: spec({ common: true }) },
        "Quay",
        () => false,
      ),
    /common は画面/,
  );
});
test("選べない応答と、同じ名前になる二つの種類は止める", () => {
  const shown = (list: Record<string, Spec>, more: readonly Message[] = []) =>
    withMessages(
      {
        types: {},
        composition: { group: [messages("request", event("onAnswer"))] },
      } as unknown as Parameters<typeof withMessages>[0],
      own.id,
      [...made(list), ...more],
    );
  assert.throws(
    () => shown({ Drop: spec({ events: { ok: {}, stop: {} } }) }),
    /Drop：構成のどこからも伝えない応答がある stop/,
  );
  // 画面 Pier の Done は PierDone になる。UI が書いた PierDone と重なる。
  assert.throws(
    () =>
      shown(
        { PierDone: spec() },
        abroad(made({ Done: spec({ key: "K010", common: true }) }), {
          ...own,
        }),
      ),
    /名前が重なる PierDone/,
  );
});
test("操作を止めるかは、構成の中の最前面の対話だけで決める", () => {
  const parts: Record<string, unknown> = {
    Card: { of: "@Region", props: { role: "Dialog" } },
    Slip: { of: "@Region", props: { role: "Status" } },
    Wrap: { of: "Card.Plain" },
  };
  const stops = (of: string) => hasDialog({ of }, (x) => parts[x]);
  assert.deepEqual(
    [stops("Card.Plain"), stops("Wrap.Plain"), stops("Slip.Plain")],
    [true, true, false],
  );
});
const subject = (composition: Placed, list: Record<string, Spec>): Subject => {
    const { types, composition: laid } = withMessages(
      {
        types: {},
        composition,
      } as unknown as Parameters<typeof withMessages>[0],
      own.id,
      made(list),
    );
    return {
      where: "Pier",
      name: "Pier",
      types: types ?? {},
      inputs: {
        request: "Message?",
        onAnswer: { type: "event", args: ["MessageAnswer"] },
      },
      computed: {},
      composition: laid,
    };
  },
  two = {
    Drop: spec(),
    Full: spec({
      key: "K010",
      args: { size: "text" },
      composition: note(bind("args.size")),
    }),
  };
const bare = {
  key: "K011",
  events: { ok: {} },
  priority: "Normal",
  composition: note("済み" as never),
} as Spec;
test("種類ごとの通常の条件付きの構成と、判別できる型へ展開する", () => {
  const s = subject(
      { group: [messages("request", event("onAnswer", raised(0)))] },
      two,
    ),
    p = plan(s, entry);
  assert.deepEqual(
    p.placements.map((x) => [x.id, x.of, !!x.when]),
    [
      ["DropNote", "Card.Plain", true],
      ["FullNote", "Card.Plain", true],
    ],
  );
  assert.deepEqual(
    ((s.types?.Message ?? []) as { kind: string[]; args: string }[]).map(
      (x) => [x.kind, x.args],
    ),
    [
      [["Quay.Pier.Drop"], "DropArgs"],
      [["Quay.Pier.Full"], "FullArgs"],
    ],
  );
});
test("種類を決めた枝では、その種類の引数だけを読める", () => {
  const shown = (when: Test, path: string) => {
      const s = subject(
        {
          group: [
            messages("request", event("onAnswer", raised(0))),
            {
              part: "Extra",
              of: "Card.Plain",
              when,
              props: { label: bind(path) },
            },
          ],
        },
        { ...two, Bare: bare },
      );
      try {
        plan(s, entry);
        return "";
      } catch (e) {
        return (e as Error).message;
      }
    },
    drop = equals("request.kind", "Quay.Pier.Drop"),
    full = equals("request.kind", "Quay.Pier.Full");
  assert.equal(shown(drop, "request.args.name"), "");
  assert.equal(shown(all(present("request"), drop), "request.args.name"), "");
  // 引数の名前が違う種類の枝と、引数を持たない種類の枝では読めない。
  assert.match(
    shown(full, "request.args.name"),
    /型にない項目 request\.args\.name/,
  );
  assert.match(
    shown(equals("request.kind", "Quay.Pier.Bare"), "request.args.name"),
    /この種類にない項目/,
  );
  for (const [name, when] of [
    ["どちらか", any(drop, full)],
    ["否定", not(full)],
    ["種類を決めない枝", present("request")],
  ] as const)
    assert.match(
      shown(when, "request.args.name"),
      /一部の種類だけが持つ項目|型にない項目 request\.args\.name|種類にない項目/,
      name,
    );
});
test("共通の位置に出す構成は、画面の値・処理を使えず、応答は値を持てない", () => {
  const laid = (composition: Placed) =>
    withMessages(
      {
        types: {},
        composition: { group: [messages("shown", event("answer"))] },
      } as unknown as Parameters<typeof withMessages>[0],
      "UI-000911",
      abroad(made({ Done: spec({ composition, common: true }) }), own),
    );
  assert.throws(() => laid(note(bind("draft"))), /画面の値.*draft/);
  assert.throws(
    () =>
      laid({
        part: "Note",
        of: "Card.Plain",
        props: { label: "x", onDone: event("save") },
      }),
    /画面の値.*save/,
  );
  assert.throws(
    () =>
      laid({
        part: "Note",
        of: "Card.Plain",
        props: { label: "x", onDone: event("ok", "値") },
      }),
    /応答は値を持たない ok/,
  );
  const { types } = laid(note(bind("args.name")));
  assert.ok(Object.hasOwn(types ?? {}, "PierDoneArgs"));
});
test("繰り返しと差し込みが付ける名前は、その中だけで読める", () => {
  const row = (label: ReturnType<typeof bind>) =>
      ({
        part: "Row",
        of: "Card.Plain",
        each: { of: bind("args.names"), as: "x", key: bind("x") },
        props: { label },
      }) as Placed,
    within = (children: readonly Placed[], label = bind("args.names")) => ({
      Done: spec({
        args: { names: "text[]" },
        common: true,
        composition: {
          part: "Note",
          of: "Card.Plain",
          props: { label, onDone: event("ok") },
          children,
        } as Placed,
      }),
    }),
    far = (list: Record<string, Spec>, given: readonly string[] = []) =>
      withMessages(
        {
          types: {},
          composition: { group: [messages("shown", event("answer"))] },
        } as unknown as Parameters<typeof withMessages>[0],
        "UI-000911",
        abroad(made(list), own),
        () => given,
      );
  // 並びの元は args から読み、項目の名前は中で読める。画面の中の Message も同じに書ける。
  assert.match(
    JSON.stringify(far(within([row(bind("x"))])).composition),
    /"of":\{"\$":"bind","path":"shown\.args\.names"\}/,
  );
  assert.ok(
    subject(
      { group: [messages("request", event("onAnswer", raised(0)))] },
      within([row(bind("x"))]),
    ),
  );
  assert.throws(() => far(within([], bind("x"))), /画面の値.* x/);
  // 部品が中身へ渡す値は、部品が宣言した名前だけを読める。
  assert.ok(far(within([{ value: bind("toggle") }]), ["toggle"]));
  assert.throws(() => far(within([{ value: bind("toggle") }])), /toggle/);
});
test("見せる場所がない Message は止め、種類の一覧は宣言だけから作る", () => {
  const whole = {
    types: {},
    composition: { group: [] },
  } as unknown as Parameters<typeof withMessages>[0];
  assert.throws(
    () => withMessages(whole, own.id, made(two)),
    /見せる場所がない Quay\.Pier\.Drop/,
  );
  // 構成のない UI に属する画面の、共通の位置に出す Message も、黙って消さない。
  assert.throws(
    () =>
      spread({
        uis: [{ id: "UI-000911", namespace: "Quay", definition: {} }],
        parts: [],
        screens: [
          {
            id: own.id,
            ui: "UI-000911",
            definition: {
              name: "Pier",
              messages: { Done: spec({ common: true }) },
            },
          },
        ],
      } as unknown as Parameters<typeof spread>[0]),
    /Quay\.Pier\.Done（所属する UI-000911 に構成がない）/,
  );
  const s = subject(
    {
      group: [
        {
          part: "Area",
          of: "Card.Plain",
          props: { label: "x", list: messageKinds() },
        },
        messages("request", event("onAnswer", raised(0))),
      ],
    },
    { Drop: spec({ level: 3, duration: 500, priority: "Low" }) },
  );
  assert.match(
    JSON.stringify(s.composition),
    /\[\{"kind":"Quay\.Pier\.Drop","priority":"Low","level":3,"modal":false,"duration":500\}\]/,
  );
});
