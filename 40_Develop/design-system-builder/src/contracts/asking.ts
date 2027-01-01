/**
 * 確認と、離れる前の確認の宣言。
 *
 * @responsibility 「どの確認に同意したら何をするか」「どんなときに離れる前の確認が要るか」だけを書いた定義へ、待つ確認・答えの受け口・画面と枠の約束を加える。番号・照合・二度目の答えの扱いは、実行時の共通の処理（renderers/web/asking.ts）が一か所で持つ。
 * @trace ARCH-000003
 */
import type {
  Concepts,
  Messages,
  Method,
  Notice,
  Placed,
  State,
} from "./authoring.ts";
import { event, raised } from "./composition.ts";
import { isRecord, must } from "./must.ts";
import type { Pact, TypeName, Types } from "./shape.ts";

type Rule = (scope: never, ...args: never[]) => unknown;
/** 確認に同意した後の処理。どれも、一つ目に画面の値と処理、二つ目に確認を出したときの引数を受け取る。 */
export type Agreement = {
  /** 同意（応答 confirm）の後に行う処理。取消では何も行わない。 */
  confirm?: Rule;
  /** いま答えを受けられるか。受けられない間の同意は使わず、確認を残す。 */
  can?: Rule;
  /** 確認を出したときの対象のままか。変わっていれば、同意しても行わない。構成では lapsed で読む。 */
  still?: Rule;
};
/** 画面が、離れる前の確認に対応する条件。when は、未保存の入力があるかの値の名前か関数。ask は確かめる Message の名前。args は、その Message の、目的（purpose）を除いた引数を求める関数。 */
export type Guard = { when: string | Rule; ask: string; args?: Rule };
/** 確かめてから行う処理。guard の契約に対応する配置のうち、未保存の入力があるものへ順に確かめ、すべての同意を得てから行う。
 *  purpose は、処理の引数から、確認に示す目的を求める関数。resets の値が替わったら、待っている確認をやめる。 */
export type Through = {
  guard: string;
  purpose: Rule;
  resets?: readonly string[];
};
export type Declared = {
  guards?: Readonly<Record<string, Guard>>;
  asking?: { resets?: readonly string[] };
};
export type AgreementKey = keyof Agreement;
/** 実行時の処理へ渡す、宣言の一覧。関数の本体は、定義の本文から写す。 */
export type Asking = {
  /** Message の名前 → 書いた関数。 */
  answers: Readonly<Record<string, readonly AgreementKey[]>>;
  /** 離れる前の確認。when が文字なら、値の名前。 */
  guard?: { ask: string; when?: string; args: boolean };
  /** 確かめてから行う処理と、その契約。 */
  through?: { method: string; pact: string };
  /** 答えを待つ確認を持つか。持たないものは、確かめてから行う処理だけを書いた UI。 */
  waits: boolean;
  /** 書いた関数の一覧。文言の利用箇所を調べるときに読む。 */
  rules: readonly (readonly [name: string, rule: Rule])[];
  /** 種類の名前空間。Message を展開するときに決まる。 */
  space?: string;
};
export const agreementKeys = ["confirm", "can", "still"] as const;
/** 宣言から加わる名前。 */
export const askingNames = {
  request: "request",
  lapsed: "lapsed",
  settle: "settle",
  unsaved: "unsaved",
  confirmLeave: "confirmLeave",
  decideLeave: "decideLeave",
  leaving: "leaving",
} as const;
/** 答えを待つ確認を持つ定義へ、生成する型の名前。 */
const askedTypes = ["Asked", "AskedArgs"] as const;
type View = Concepts & Declared & { messages?: Messages };
/** 本体は実行時の共通の処理が持つ。ここでは、型と名前だけを決める。 */
const shared: Rule = () => {
  throw Error("確認の処理は、生成した描画の中でだけ動く");
};
/** 契約に書いた guard を、画面が公開する処理と、答えの通知へ直す。 */
function pactOf(name: string, p: Pact, at: string): Pact {
  if (!isRecord(p) || !("guard" in p)) return p;
  const { guard, ...rest } = p as Pact & { guard?: { purpose?: unknown } };
  if (
    !isRecord(guard) ||
    Object.keys(guard).join() !== "purpose" ||
    typeof guard.purpose !== "string"
  )
    throw Error(
      `離れる前の確認の契約は guard:{purpose:'目的の型'} と書く ${at} の interfaces.${name}`,
    );
  if (rest.methods || rest.events)
    throw Error(
      `guard の契約に、別の処理・通知は書けない ${at} の interfaces.${name}`,
    );
  return {
    ...rest,
    methods: {
      unsaved: { returns: "boolean" },
      confirmLeave: { args: ["text", guard.purpose] },
    },
    events: { decideLeave: { args: ["text", "boolean"] } },
  };
}
/** 契約に対応する配置へ、答えの行き先を加える。 */
function wired(
  v: unknown,
  pact: string,
  no: (why: string) => never,
  found: () => void,
): unknown {
  if (Array.isArray(v)) return v.map((x) => wired(x, pact, no, found));
  if (!isRecord(v)) return v;
  const made = Object.fromEntries(
    Object.entries(v).map(([k, x]) => [k, wired(x, pact, no, found)]),
  );
  if (!(Array.isArray(v.supports) && v.supports.includes(pact) && "of" in v))
    return made;
  found();
  const props = made.props as object | undefined;
  if (props && Object.hasOwn(props, askingNames.decideLeave))
    no(
      `配置 ${String(v.part ?? v.of)} の decideLeave は、共通の処理がつなぐため書けない`,
    );
  return {
    ...made,
    props: { ...props, decideLeave: event(askingNames.decideLeave) },
  };
}
/** 宣言を、通常の値・処理・通知へ直す。宣言がなければ、そのまま返す。 */
export function askingOf<T extends View>(
  d: T,
  at: string,
): { d: T; asking?: Asking } {
  const list = Object.entries(d.messages ?? {}),
    answers = Object.fromEntries(
      list.flatMap(([k, m]) => {
        const keys = agreementKeys.filter((x) => m[x] !== undefined);
        return keys.length ? [[k, keys] as const] : [];
      }),
    ),
    guards = Object.entries(d.guards ?? {}),
    pacts = Object.keys(d.interfaces ?? {}).filter(
      (k) => "guard" in must(d.interfaces?.[k]),
    ),
    passing = Object.entries<Method>(d.methods ?? {}).filter(
      ([, m]) => typeof m === "object" && "through" in m,
    );
  const no = (why: string): never => {
    throw Error(`確認の宣言が不正 ${at} ${why}`);
  };
  if (!Object.keys(answers).length && !guards.length && !passing.length) {
    if (d.asking) no("asking を使う確認がない");
    if (!pacts.length) return { d };
  }
  if (d.asking) {
    if (
      !isRecord(d.asking) ||
      Object.keys(d.asking).some((k) => k !== "resets")
    )
      no("asking は resets だけで書く");
    if (!Object.keys(answers).length && !guards.length)
      no("asking を使う確認がない。through の resets は、その中に書く");
  }
  /** 値が替わったら確認をやめる、その値の名前。 */
  const watched = (where: string, names: readonly string[] | undefined) => {
    for (const k of names ?? [])
      if (!Object.hasOwn(d.properties ?? {}, k.split(".")[0] ?? k))
        no(`${where} の resets が指す値がない ${k}`);
  };
  watched("asking", d.asking?.resets);
  for (const [k, keys] of Object.entries(answers)) {
    const m = must(d.messages?.[k]);
    for (const x of keys)
      if (typeof m[x] !== "function") no(`messages.${k} の ${x} は関数で書く`);
    if (!keys.includes("confirm"))
      no(`messages.${k} に、同意の後の処理（confirm）がない`);
    if (!Object.hasOwn(m.events ?? {}, "confirm"))
      no(`messages.${k} の応答（events）に confirm がない`);
    if (m.common)
      no(`messages.${k} は共通の位置へ出すため、confirm を書けない`);
  }
  const properties: Record<string, unknown> = {},
    events: Record<string, Notice> = {},
    methods: Record<string, unknown> = {},
    types: Record<string, Types[string]> = {};
  let messages = d.messages,
    guard: Asking["guard"],
    through: Asking["through"];
  if (guards.length > 1) no("離れる前の確認（guards）は一つだけ書く");
  for (const [name, g] of guards) {
    const where = `guards.${name}`;
    if (!isRecord(g)) no(where);
    const extra = Object.keys(g).filter(
      (k) => !["when", "ask", "args"].includes(k),
    );
    if (extra.length) no(`${where} に書けない項目 ${extra.join("・")}`);
    if (g.args !== undefined && typeof g.args !== "function")
      no(`${where} の args は関数で書く`);
    if (typeof g.when !== "string" && typeof g.when !== "function")
      no(`${where} の when は、値の名前か関数で書く`);
    if (
      typeof g.when === "string" &&
      !Object.hasOwn(d.properties ?? {}, g.when)
    )
      no(`${where} の when が指す値がない ${g.when}`);
    const m = d.messages?.[g.ask],
      purpose = m?.args?.purpose;
    if (!m) return no(`${where} の ask が指す Message がない ${g.ask}`);
    if (!purpose)
      return no(`messages.${g.ask} の args に、目的（purpose）がない`);
    if (answers[g.ask])
      no(`messages.${g.ask} の答えは、頼んだ側が受ける（confirm は書かない）`);
    if (m.args && "turn" in m.args)
      no(`messages.${g.ask} の turn は、共通の処理が加える`);
    if (!Object.hasOwn(m.events ?? {}, "confirm"))
      no(`messages.${g.ask} の応答（events）に confirm がない`);
    messages = {
      ...messages,
      [g.ask]: { ...m, args: { turn: "text", ...m.args } },
    };
    guard = {
      ask: g.ask,
      ...(typeof g.when === "string" ? { when: g.when } : {}),
      args: g.args !== undefined,
    };
    methods.unsaved = {
      public: true,
      returns: "boolean",
      note: "離れると失う入力があるか",
      run: shared,
    };
    methods.confirmLeave = {
      public: true,
      args: ["text", purpose],
      note: "失う内容と目的を示して利用者に確かめ、受け取った番号を添えて decideLeave で答える",
      run: shared,
    };
    events.decideLeave = {
      args: ["text", "boolean"],
      note: "confirmLeave への答え。頼まれたときの番号を添える。true なら入力を破棄して離れてよく、false ならとどまる。答えた時点では入力を消さない",
    };
  }
  const waits = Object.keys(answers).length > 0 || !!guard;
  if (waits) {
    properties.request = {
      type: "Message?",
      state: true,
      ...(d.asking?.resets ? { resets: d.asking.resets } : {}),
      note: "答えを待つ確認。一度に一件だけを持つ",
    } satisfies State;
    if (Object.values(answers).some((x) => x.includes("still")))
      properties.lapsed = {
        type: "boolean",
        note: "確認を出した後に、その対象が変わったか",
        get: shared,
      };
    methods.settle = {
      args: ["MessageAnswer"],
      note: "確認への答え。待っている確認と違う答えと、二度目の答えは使わない",
      run: shared,
    };
  }
  let composition: Placed | undefined = d.composition;
  if (passing.length > 1) no("確かめてから行う処理（through）は一つだけ書く");
  for (const [name, m] of passing) {
    const { through: t, ...rest } = m as Exclude<Method, Rule> & {
        through: Through;
      },
      where = `methods.${name} の through`,
      what = rest.args?.[0];
    if (
      !isRecord(t) ||
      Object.keys(t).some((k) => !["guard", "purpose", "resets"].includes(k)) ||
      typeof t.purpose !== "function"
    )
      no(`${where} は guard・purpose・resets で書く`);
    if (!pacts.includes(t.guard))
      no(`${where} の guard が指す、離れる前の確認の契約がない ${t.guard}`);
    if (!what || rest.args?.length !== 1 || rest.returns || rest.public)
      return no(`${where} の処理は、引数を一つだけ受け、値を返さない`);
    watched(where, t.resets);
    methods[name] = rest;
    methods.decideLeave = {
      args: ["text", "boolean"],
      note: "画面の答え。待っている確認の番号と違う答えと、二度目の答えは使わない。同意なら残りの画面を確かめ、取消なら全体をやめる",
      run: shared,
    };
    types.Leaving = {
      what: what as TypeName,
      turn: "text",
      place: "text",
      agreed: "text[]",
    };
    properties.leaving = {
      type: "Leaving?",
      state: true,
      ...(t.resets ? { resets: t.resets } : {}),
      note: "画面の確認を待っている処理",
    } satisfies State;
    through = { method: name, pact: t.guard };
    let places = 0;
    composition = wired(composition, t.guard, no, () => {
      places += 1;
    }) as Placed;
    if (!places) no(`${where} の契約に対応する配置がない ${t.guard}`);
  }
  const known = {
    ...d.properties,
    ...d.events,
    ...Object.fromEntries(
      Object.entries(d.methods ?? {}).filter(([k]) => k !== through?.method),
    ),
  };
  for (const k of [
    "ask",
    ...Object.keys({ ...properties, ...events, ...methods }),
  ])
    if (Object.hasOwn(known, k)) no(`確認の宣言が使う名前は付けられない ${k}`);
  // 生成する型の名前。
  for (const k of [...Object.keys(types), ...(waits ? askedTypes : [])])
    if (Object.hasOwn(d.types ?? {}, k))
      no(`確認の宣言が使う型の名前は付けられない ${k}`);
  const { guards: _guards, asking: _asking, ...rest } = d;
  return {
    d: {
      ...rest,
      types: { ...d.types, ...types },
      ...(d.interfaces
        ? {
            interfaces: Object.fromEntries(
              Object.entries(d.interfaces).map(([k, p]) => [
                k,
                pactOf(k, p, at),
              ]),
            ),
          }
        : {}),
      properties: { ...d.properties, ...properties } as NonNullable<
        Concepts["properties"]
      >,
      events: { ...d.events, ...events },
      methods: { ...d.methods, ...methods } as NonNullable<Concepts["methods"]>,
      ...(messages ? { messages } : {}),
      ...(composition ? { composition } : {}),
    } as unknown as T,
    asking: {
      answers,
      waits,
      rules: [
        ...list.flatMap(([k, m]) =>
          agreementKeys.flatMap((x) => {
            const f = m[x];
            return f ? [[`${k} の ${x}`, f] as const] : [];
          }),
        ),
        ...guards.flatMap(([k, g]) =>
          [g.when, g.args].flatMap((f) =>
            typeof f === "function" ? [[k, f] as const] : [],
          ),
        ),
      ],
      ...(guard ? { guard } : {}),
      ...(through ? { through } : {}),
    },
  };
}
/** 引数を書かない messages() の、確認の置き場所と答えの行き先。 */
export const waiting = {
  of: askingNames.request,
  answer: event(askingNames.settle, raised(0)),
} as const;
