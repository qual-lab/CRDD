/**
 * 式の木。
 *
 * @responsibility 定義の本文と構成の値を、文字ではなく木で持つ。値を差し込み、決まる所まで計算し、分かっている条件から真偽を求める。分からない値は、何に依るかだけを残す。
 * @trace ARCH-000003
 */

import { createHash } from "node:crypto";

/** 木の一つの節の種類。 */
type Op =
  /** 決まった値。 */
  | "lit"
  /** 状態・引数・外から受ける値・算出値・要求の答え・繰り返しの一件。 */
  | "state"
  | "arg"
  | "prop"
  | "get"
  | "result"
  | "item"
  /** 本文の最上位の名前。 */
  | "top"
  /** 組と並び。名前は項目の名前、または広げる印の並び。 */
  | "object"
  /** 組から、名前で取り出した項目を除いた残り。名前は「除いた項目／宣言した項目」。 */
  | "rest"
  | "list"
  /** 項目を読む。 */
  | "member"
  | "index"
  /** 論理と比較。 */
  | "not"
  | "and"
  | "or"
  | "fallback"
  | "choose"
  | "binary"
  /** 呼出しと関数。 */
  | "call"
  | "function"
  /** 決まった形で読まない式。文を残し、使う値だけを結ぶ。 */
  | "text"
  /** 値は決まらず、何に依るかだけが分かる。 */
  | "depends"
  /** 文言。 */
  | "string"
  /** 構成の「値がある」。空の文字と空の並びは、ないとみなす。 */
  | "present"
  /** 差し込む中身。 */
  | "content"
  /** 操作で行うこと。先頭が行き先、残りが渡す値。 */
  | "act"
  /** 定義の処理。 */
  | "method";
export type Term = {
  readonly id: number;
  /** 種類・名前・場所の組の番号。 */
  readonly head: number;
  readonly op: Op;
  readonly name: string;
  readonly of: readonly Term[];
  readonly value?: unknown;
  /** 値の元の式。必要になるまで求めない。 */
  readonly body?: (() => Term | undefined) | undefined;
  /** 関数の値。 */
  readonly apply?: ((args: readonly Term[]) => Term | undefined) | undefined;
  /** 中の値が替わったときの、作り直し方。 */
  readonly again?: ((of: readonly Term[]) => Term) | undefined;
  /** 計算した形と、条件としての真偽。一度求めたら覚える。真偽の null は、決まらないこと。 */
  settled: Term | undefined;
  truth: boolean | null | undefined;
  /** いつも真偽の値になるか。 */
  logic: boolean | undefined;
  /** 条件として使うときの形。 */
  asked: Term | undefined;
  /** 読む値と、値の出どころ。 */
  reads: ReadonlySet<string> | undefined;
  roots: ReadonlySet<string> | undefined;
  /** 値が分かれば計算が進む所。 */
  keys: ReadonlySet<Term> | undefined;
};
type More = Partial<Pick<Term, "value" | "body" | "apply" | "again">> & {
  /** 評価した場所。同じ式でも、場所ごとに違う値になり得るときに書く。 */
  site?: string | undefined;
};
/** 項目の名前の区切り。 */
const comma = "\u0002";
/** 読めない式の、値を差し込む所。 */
export const hole = "\u0003";

let count = 0;
const opened = new Map<Term, Term | undefined>(),
  unfoldeds = new Map<Term, Term>(),
  possibles = new Map<Term, boolean>(),
  flatted = new Map<Term, Known>(),
  forks = new Map<Term, boolean>(),
  flats = new Map<Term, Term>(),
  wides = new Map<Term, boolean>(),
  rows_ = new Map<Term, readonly Row[] | undefined>(),
  fields = new Map<string, Term | undefined>(),
  sames = new Map<string, boolean | Term | undefined>(),
  facts = new Map<string, Known>(),
  heads = new Map<string, Map<string, number>>(),
  table = new Map<number, Term[]>(),
  literals = new Map<unknown, Term>();
/** 覚えた木を捨てる。一つの抽出を終えるたびに呼ぶ。 */
export function forget(): void {
  for (const x of [
    opened,
    unfoldeds,
    possibles,
    flatted,
    forks,
    flats,
    wides,
    rows_,
    fields,
    sames,
    facts,
    tags,
    sides,
    valueds,
    heads,
    table,
    literals,
  ])
    x.clear();
}
const usual: More = {};
/** 同じ形の木には、同じ物を返す。 */
export function make(
  op: Op,
  name = "",
  of: readonly Term[] = [],
  more: More = usual,
): Term {
  const kind = more.site ? `${op}\u0001${more.site}` : op;
  let names = heads.get(kind);
  if (!names) {
    names = new Map();
    heads.set(kind, names);
  }
  let head = names.get(name);
  if (head === undefined) {
    head = count;
    count += 1;
    names.set(name, head);
  }
  let key = head;
  for (const x of of) key = Math.imul(key ^ x.id, 0x9e3779b1);
  const row = table.get(key),
    known = row?.find(
      (x) =>
        x.head === head &&
        x.of.length === of.length &&
        x.of.every((y, i) => y === of[i]),
    );
  if (known) return known;
  count += 1;
  // 項目をいつも同じ並びにそろえると、読む側が速い。
  const made: Term = {
    id: count,
    head,
    op,
    name,
    of,
    value: more.value,
    body: more.body,
    apply: more.apply,
    again: more.again,
    settled: undefined,
    truth: undefined,
    logic: undefined,
    asked: undefined,
    reads: undefined,
    roots: undefined,
    keys: undefined,
  };
  if (row) row.push(made);
  else table.set(key, [made]);
  return made;
}
export function lit(value: unknown): Term {
  let known = literals.get(value);
  if (!known) {
    known = make("lit", `${typeof value} ${String(value)}`, [], { value });
    literals.set(value, known);
  }
  return known;
}
/** 処理が受け取る、置いたものへの入口の名前。同じ名前の入力（差し込む中身）と分ける。 */
export const placedHandle = (name: string): string => `（置いたもの）${name}`;
const handled = /^（置いたもの）/;
/** 更新した後に読む、同じ公開入力。 */
const after = "（更新後）";
export const updated = (t: Term): Term => make("prop", `${t.name}${after}`);
/** 置いたものを指す式の根。later は、表示が替わった後の置いたものか。 */
export function placedIn(
  t: Term,
): { name: string; from: string; later: boolean } | undefined {
  let at = t,
    name = "";
  while (/^(?:member|call|index)$/.test(at.op)) {
    if (at.op === "member") name = at.name.replace("?", "");
    at = first(at);
  }
  return at.op === "prop" && handled.test(at.name)
    ? {
        name,
        from: at.name.replace(handled, "").replace(after, ""),
        later: at.name.endsWith(after),
      }
    : undefined;
}
/** 読み手が、名前で見分ける値。作る所と見分ける所を、ここだけに置く。 */
const raising = "起きた値",
  earlier = "前の ";
/** 操作で起きた値（押したキーなど）。 */
export const raisedAt = (i: number): Term => make("arg", `${raising}${i + 1}`);
/** 読むものの名前（readsOf）が、起きた値か。 */
export const isRaised = (read: string): boolean =>
  read.startsWith(`arg ${raising}`);
/** 書き換える前の状態の値。 */
export const prior = (state: string): Term => make("arg", `${earlier}${state}`);
/** 読むものの名前が前の値なら、その状態。 */
export const priorIn = (read: string): string | undefined =>
  read.startsWith(`arg ${earlier}`)
    ? read.slice(`arg ${earlier}`.length)
    : undefined;
/** 確認を出したときに渡した値。 */
export const confirmed = (): Term => make("arg", "確認");
/** 値を差し込む相手の名前（readsOf と同じ形）。 */
export const referredAs = (t: Term): string => `${t.op} ${t.name}`;
/** 決まった値。木を捨てても、比べられるように毎回引く。 */
export const nothing = (): Term => lit(undefined),
  yes = (): Term => lit(true),
  no = (): Term => lit(false);
const isBoolean = (t: Term): boolean => {
  t.logic ??=
    t.op === "not" ||
    t.op === "present" ||
    (t.op === "binary" && /^(?:[=!]==?|[<>]=?|in|instanceof)$/.test(t.name)) ||
    (t.op === "lit" && typeof t.value === "boolean") ||
    ((t.op === "and" || t.op === "or") && t.of.every(isBoolean));
  return t.logic;
};
const first = (t: Term): Term => t.of[0] as Term,
  second = (t: Term): Term => t.of[1] as Term,
  third = (t: Term): Term => t.of[2] as Term;
export const not = (t: Term): Term =>
  t.op === "not" && isBoolean(first(t)) ? first(t) : make("not", "", [t]);
/** 並びを、二つずつの論理でつなぐ。長い並びは半分ずつつなぎ、木を深くしない。 */
const joined = (op: "and" | "or", list: readonly Term[]): Term => {
  const half = list.length >> 1;
  return list.length > 32
    ? make(op, "", [
        joined(op, list.slice(0, half)),
        joined(op, list.slice(half)),
      ])
    : list.reduce((a, b) => make(op, "", [a, b]));
};
export const and = (list: readonly Term[]): Term =>
  list.length ? joined("and", list) : yes();
export const or = (list: readonly Term[]): Term =>
  list.length ? joined("or", list) : no();
export const choose = (when: Term, to: Term, other: Term): Term =>
  to === other ? to : make("choose", "", [when, to, other]);
export const same = (a: Term, b: Term): Term => make("binary", "===", [a, b]);
export const member = (of: Term, name: string, maybe = false): Term =>
  make("member", (maybe ? "?" : "") + name, [of]);
export const object = (fields: Iterable<readonly [string, Term]>): Term => {
  const list = [...fields];
  return make(
    "object",
    list.map(([k]) => k).join(comma),
    list.map(([, v]) => v),
  );
};
/** spread は、広げる項目の番号。 */
export const list = (
  of: readonly Term[],
  spread: ReadonlySet<number> = new Set(),
): Term =>
  make("list", of.map((_, i) => (spread.has(i) ? "1" : "0")).join(""), of);
/** 中の値は分からないが、何に依るかは分かる値。 */
export const depends = (name: string, on: readonly Term[]): Term =>
  make("depends", name, [...new Set(on)]);
export const keysOf = (t: Term): readonly string[] =>
  t.name ? t.name.split(comma) : [];
const spreads = (t: Term, i: number) => t.name[i] === "1";

/** 組の残り。keys は、型で宣言した項目の全部。分からなければ省く。 */
export const others = (
  of: Term,
  taken: readonly string[],
  keys?: readonly string[],
): Term =>
  make(
    "rest",
    [taken, ...(keys ? [keys] : [])].map((x) => x.join(comma)).join("/"),
    [of],
  );
/** 残りに入り得ない項目か。 */
const outOf = (t: Term, name: string): boolean => {
  const [taken = "", keys] = t.name.split("/");
  return (
    taken.split(comma).includes(name) ||
    (keys !== undefined && !keys.split(comma).includes(name))
  );
};
/** 差し込める値。 */
const source = /^(?:state|arg|prop)$/;
const none: ReadonlySet<string> = new Set();
/** 木が読む、状態・引数・外からの値。「種類 名前」で持つ。 */
export function readsOf(t: Term): ReadonlySet<string> {
  return gathered(t, "reads", (x) =>
    source.test(x.op) ? `${x.op} ${x.name}` : undefined,
  );
}
/** 木が使う、値の出どころ。要求の答えと繰り返しの一件も含む。同じ出どころを使わない条件は、互いに関わらない。 */
export function rootsOf(t: Term): ReadonlySet<string> {
  return gathered(t, "roots", (x) =>
    source.test(x.op)
      ? `${x.op} ${x.name}`
      : /^(?:result|item)$/.test(x.op)
        ? String(x.id)
        : undefined,
  );
}
function gathered(
  t: Term,
  kept: "reads" | "roots",
  own: (t: Term) => string | undefined,
): ReadonlySet<string> {
  const known = t[kept];
  if (known) return known;
  const name = own(t),
    inner = t.of.map((x) => gathered(x, kept, own)).filter((x) => x.size),
    found =
      name !== undefined
        ? new Set([name, ...inner.flatMap((x) => [...x])])
        : inner.every((x) => x === inner[0])
          ? (inner[0] ?? none)
          : new Set(inner.flatMap((x) => [...x]));
  t[kept] = found;
  return found;
}
/** 中の値を替えた、同じ種類の木。 */
export const remade = (t: Term, of: readonly Term[]): Term =>
  of.every((x, i) => x === t.of[i])
    ? t
    : t.again
      ? t.again(of)
      : make(t.op, t.name, of, {
          value: t.value,
          body: t.body,
          apply: t.apply,
        });
/** 値の元の式。求められなければ undefined。 */
export function open(t: Term): Term | undefined {
  if (!t.body) return undefined;
  if (!opened.has(t)) {
    // 自分を読む式は、求められないものとして終える。
    opened.set(t, undefined);
    opened.set(t, t.body());
  }
  return opened.get(t);
}
/** 状態・引数・外からの値を、書いた値へ替える。算出値は、替わった値で開き直す。 */
export function put(
  t: Term,
  to: ReadonlyMap<string, Term>,
  seen: Map<Term, Term> = new Map(),
): Term {
  const known = seen.get(t);
  if (known) return known;
  let hit = false;
  for (const x of readsOf(t))
    if (to.has(x)) {
      hit = true;
      break;
    }
  if (!hit) return t;
  let made: Term;
  if (source.test(t.op)) made = to.get(`${t.op} ${t.name}`) as Term;
  else if (t.op === "get") {
    const body = open(t);
    made = body
      ? put(body, to, seen)
      : depends(
          t.name,
          t.of.map((x) => put(x, to, seen)),
        );
  } else
    made = remade(
      t,
      t.of.map((x) => put(x, to, seen)),
    );
  seen.set(t, made);
  return made;
}

/** 読む値の名前に印を付け、別の時点・別の場所の値と分ける。 */
export function marked(
  t: Term,
  mark: string,
  seen: Map<Term, Term> = new Map(),
): Term {
  const known = seen.get(t);
  if (known) return known;
  const of = t.of.map((x) => marked(x, mark, seen));
  let made: Term;
  if (source.test(t.op)) made = make(t.op, t.name + mark);
  else if (t.op === "get")
    made = make("get", t.name + mark, of, {
      body: () => {
        const body = open(t);
        return body && marked(body, mark);
      },
    });
  else if (t.op === "result" || t.op === "item")
    made = make(t.op, t.name + mark, of, { site: String(t.id) });
  else made = remade(t, of);
  seen.set(t, made);
  return made;
}
/** 算出値を、元の式へ開いた木。 */
function unfolded(t: Term): Term {
  const known = unfoldeds.get(t);
  if (known) return known;
  // 自分を読む式は、そのまま残す。
  unfoldeds.set(t, t);
  const body = t.op === "get" ? open(t) : undefined,
    made = body ? unfolded(body) : remade(t, t.of.map(unfolded));
  unfoldeds.set(t, made);
  return made;
}

/** 計算の深さの上限。循環した式で止まらないようにする。 */
const deepest = 400;
/** 枝ごとに計算する分かれ道と、場合に分ける並びの行の数の上限。 */
export const widest = 1_000;
const tooMany = `条件で分かれる値が ${widest} 通りを超え、場合ごとに計算しない所がある`;
let depth = 0;
/** 上限に当たって、途中でやめた計算。 */
const cut = new Set<string>();
/** 前に受け取った後に、途中でやめた計算。 */
export function cutOff(): readonly string[] {
  const all = [...cut];
  cut.clear();
  return all;
}
/** 決まる所まで計算する。決まらなければ、元の形のまま返す。 */
export function reduce(t: Term): Term {
  if (t.settled) return t.settled;
  if (depth > deepest) {
    cut.add(`式の深さが ${deepest} を超え、値と条件を決めない所がある`);
    return t;
  }
  depth += 1;
  let made: Term;
  try {
    made = step(t);
  } finally {
    depth -= 1;
  }
  t.settled = made;
  return made;
}
/** 関数が覚えた値の中まで計算した木。値が同じかを比べるときに使う。 */
export function whole(t: Term, seen: Map<Term, Term> = new Map()): Term {
  const known = seen.get(t);
  if (known) return known;
  const x = reduce(t),
    of = x.of.map((y) => whole(y, seen)),
    made = of.every((y, i) => y === x.of[i]) ? x : reduce(remade(x, of));
  seen.set(t, made);
  return made;
}
const solid = /^(?:object|rest|list|function|content|act|method|string)$/;
const isNothing = (t: Term): boolean | undefined =>
  t.op === "lit"
    ? t.value === undefined || t.value === null
    : solid.test(t.op)
      ? false
      : undefined;
/** 組の項目。広げた組は左から順に重ね、決まらなければ undefined。 */
export function fieldOf(
  t: Term,
  name: string,
  before: Term = nothing(),
): Term | undefined {
  let now: Term | undefined = before;
  keysOf(t).forEach((k, i) => {
    const v = t.of[i] as Term;
    if (k === name) now = v;
    else if (k === "...") now = spreadField(v, name, now);
  });
  return now && reduce(now);
}
function spreadField(
  t: Term,
  name: string,
  before: Term | undefined,
): Term | undefined {
  const key = `${t.id}\u0001${before?.id ?? ""}\u0001${name}`;
  if (!fields.has(key)) fields.set(key, spreadFieldOf(t, name, before));
  return fields.get(key);
}
function spreadFieldOf(
  t: Term,
  name: string,
  before: Term | undefined,
): Term | undefined {
  const x = valued(t);
  if (x.op === "lit") return before;
  if (x.op === "choose") {
    const a = spreadField(second(x), name, before),
      b = spreadField(third(x), name, before);
    return a && b ? choose(first(x), a, b) : undefined;
  }
  if (x.op === "rest") {
    if (outOf(x, name)) return before;
    // 前の項目があれば、残りの側にあるかどうかで決まる。
    return before && isNothing(reduce(before))
      ? member(first(x), name)
      : undefined;
  }
  if (x.op !== "object") return undefined;
  if (before === undefined && !keysOf(x).includes(name)) return undefined;
  return fieldOf(x, name, before);
}
/** 並びの一件と、それがある条件。 */
export type Row = { when: readonly Term[]; value: Term };
/** 並びの項目の全部。どんな項目があり得るかが決まらなければ undefined。 */
export function rowsOf(t: Term): readonly Row[] | undefined {
  if (!rows_.has(t)) {
    const found = rowsIn(t),
      // 長いだけの並びは、場合に分けないので数えない。
      over =
        !!found &&
        found.length > widest &&
        found.filter((r) => r.when.length).length > widest;
    if (over) cut.add(tooMany);
    rows_.set(t, over ? undefined : found);
  }
  return rows_.get(t);
}
function rowsIn(t: Term): readonly Row[] | undefined {
  const x = valued(t);
  if (x.op === "lit" && !x.value) return [];
  if (x.op === "choose") {
    const a = rowsOf(second(x)),
      b = rowsOf(third(x));
    return a && b
      ? [
          ...a.map((r) => ({ ...r, when: [first(x), ...r.when] })),
          ...b.map((r) => ({ ...r, when: [not(first(x)), ...r.when] })),
        ]
      : undefined;
  }
  if (x.op !== "list") return undefined;
  const all = x.of.map((v, i) =>
    spreads(x, i) ? rowsOf(v) : [{ when: [], value: v }],
  );
  return all.includes(undefined)
    ? undefined
    : (all as readonly (readonly Row[])[]).flat();
}
/** 条件の付いた項目から、並びを作る。 */
const listed = (rows: readonly Row[]): Term =>
  list(
    rows.map(({ when, value }) =>
      when.length ? choose(and(when), list([value]), list([])) : value,
    ),
    new Set(rows.flatMap(({ when }, i) => (when.length ? [i] : []))),
  );
/** ある・ないが条件で分かれる項目を場合に分け、どの場合も決まった並びにして計算する。 */
function sorted(
  rows: readonly Row[],
  act: (values: readonly Term[]) => Term | undefined,
  /** 場合に分ける項目の上限。 */
  left = 4,
): Term | undefined {
  const i = rows.findIndex((r) => r.when.length);
  if (i < 0) return act(rows.map((r) => r.value));
  if (!left) return undefined;
  const { when, value } = rows[i] as Row,
    set = (now: readonly Row[]) =>
      sorted(
        [...rows.slice(0, i), ...now, ...rows.slice(i + 1)],
        act,
        left - 1,
      ),
    a = set([{ when: [], value }]),
    b = set([]);
  return a && b && choose(and(when), a, b);
}
/** 並びの i 番目の行が、実際に何番目になるか。前の行が条件で消えれば、番号も条件で変わる。 */
export function numberOf(rows: readonly Row[], i: number): Term {
  const ahead = rows.slice(0, i);
  return (
    sorted(ahead, (x) => lit(x.length)) ??
    depends(
      "番号",
      ahead.flatMap((r) => r.when),
    )
  );
}
/** 一件ずつ場合を分ける並びの長さの上限。 */
const longest = 200;
const plain: Readonly<Record<string, (x: unknown) => unknown>> = {
  String,
  Number,
  Boolean,
};
/** 引数がすべて決まった、文字と数の計算。 */
function plainCall(t: Term): Term | undefined {
  const callee = first(t),
    args = t.of.slice(1).map(reduce);
  if (!args.every((x) => x.op === "lit")) return undefined;
  const values = args.map((x) => x.value);
  if (callee.op === "text" && !callee.of.length) {
    const act = Object.hasOwn(plain, callee.name) && plain[callee.name];
    return act && values.length === 1 ? lit(act(values[0])) : undefined;
  }
  const of = callee.op === "member" ? reduce(first(callee)) : undefined;
  if (of?.op !== "lit" || typeof of.value !== "string") return undefined;
  const act = (of.value as unknown as Record<string, unknown>)[
    callee.name.replace("?", "")
  ];
  if (typeof act !== "function") return undefined;
  const made: unknown = act.apply(of.value, values);
  return /^(?:string|number|boolean|undefined)$/.test(typeof made)
    ? lit(made)
    : undefined;
}
function looked(t: Term): Term | undefined {
  const callee = first(t),
    sure = plainCall(t);
  if (sure) return sure;
  if (callee.op !== "member") return undefined;
  const rows = rowsOf(first(callee)),
    args = t.of.slice(1),
    [arg] = args;
  if (!rows) return undefined;
  const at = (i: number): Term | undefined =>
      arg && reduce(arg).apply?.([(rows[i] as Row).value, numberOf(rows, i)]),
    each = (): readonly Term[] | undefined => {
      const made = rows.map((_, i) => at(i));
      return made.includes(undefined) ? undefined : (made as readonly Term[]);
    };
  switch (callee.name.replace("?", "")) {
    case "map": {
      const made = each();
      return (
        made && listed(rows.map((r, i) => ({ ...r, value: made[i] as Term })))
      );
    }
    case "filter": {
      const made = each();
      return (
        made &&
        listed(
          rows.flatMap((r, i) => {
            const is = truthOf(made[i] as Term);
            return is === false
              ? []
              : [{ ...r, when: is ? r.when : [...r.when, made[i] as Term] }];
          }),
        )
      );
    }
    case "flatMap": {
      const made = each()?.map(rowsOf);
      return made && !made.includes(undefined)
        ? listed(
            (made as readonly (readonly Row[])[]).flatMap((x, i) =>
              x.map((r) => ({
                ...r,
                when: [...(rows[i] as Row).when, ...r.when],
              })),
            ),
          )
        : undefined;
    }
    case "find": {
      if (rows.length > longest) return undefined;
      const made = each();
      return made?.reduceRight(
        (rest, is, i) =>
          choose(
            and([...(rows[i] as Row).when, is]),
            (rows[i] as Row).value,
            rest,
          ),
        nothing(),
      );
    }
    case "some":
    case "every": {
      const all = /every/.test(callee.name),
        made = each()?.map((x, i) =>
          and([...(rows[i] as Row).when, all ? not(x) : x]),
        );
      return made && (all ? not(or(made)) : or(made));
    }
    case "indexOf":
    case "findIndex": {
      const seek = callee.name.includes("find");
      return sorted(rows, (values) => {
        for (const [i, v] of values.entries()) {
          const is = seek
              ? arg && reduce(arg).apply?.([v, lit(i)])
              : arg && same(v, arg),
            sure = is && truthOf(is);
          if (sure === undefined) return undefined;
          if (sure) return lit(i);
        }
        return lit(-1);
      });
    }
    case "at": {
      const i = arg && reduce(arg);
      return i?.op === "lit" && typeof i.value === "number"
        ? sorted(rows, (values) => values.at(i.value as number) ?? nothing())
        : undefined;
    }
    case "includes":
      return arg && or(rows.map((r) => and([...r.when, same(r.value, arg)])));
    case "slice": {
      const ends = args.map(reduce);
      if (!ends.every((x) => x.op === "lit")) return undefined;
      const [from = 0, to] = ends.map((x) => x.value as number | undefined);
      // 必ずある項目だけを前から除くときは、残りの条件をそのまま使える。
      return rows.every((r) => !r.when.length) ||
        (from >= 0 &&
          to === undefined &&
          rows.length >= from &&
          rows.slice(0, from).every((r) => !r.when.length))
        ? listed(rows.slice(from, to))
        : undefined;
    }
    default:
      return undefined;
  }
}
const valueds = new Map<Term, Term>();
/** 値として読むときの形。「a && b」は、a なら b、でなければ a になる。条件としては、論理のまま扱う。 */
export function valued(t: Term): Term {
  const x = reduce(t);
  if ((x.op !== "and" && x.op !== "or") || isBoolean(x)) return x;
  const known = valueds.get(x);
  if (known) return known;
  const a = reduce(first(x)),
    b = valued(second(x)),
    is = isBoolean(a),
    made =
      x.op === "and"
        ? choose(a, b, is ? no() : valued(a))
        : choose(a, is ? yes() : valued(a), b);
  valueds.set(x, made);
  return made;
}
/** 条件で分かれる値の、それぞれに同じことをする。 */
const spreadOver = (t: Term, make_: (x: Term) => Term): Term | undefined =>
  t.op === "choose" && !tooWide(t)
    ? reduce(choose(first(t), make_(second(t)), make_(third(t))))
    : undefined;
/** 分かれ道が多すぎて、枝ごとに計算しない値か。計算のたびに枝が倍になる定義でも、止まらないようにする。 */
function tooWide(t: Term): boolean {
  let is = wides.get(t);
  if (is !== undefined) return is;
  const all = new Set([t]);
  for (const x of all) {
    if (all.size > widest) break;
    if (x.op === "choose") all.add(second(x)).add(third(x));
  }
  is = all.size > widest;
  wides.set(t, is);
  if (is) cut.add(tooMany);
  return is;
}
function step(t: Term): Term {
  switch (t.op) {
    case "top": {
      const body = open(t),
        x = body && reduce(body);
      return x && (x.op === "lit" || solid.test(x.op)) ? x : t;
    }
    case "member": {
      const o = valued(first(t)),
        name = t.name.replace(/^\?/, "");
      if (o.op === "object") return fieldOf(o, name) ?? member(o, name);
      if (o.op === "rest")
        return outOf(o, name) ? nothing() : reduce(member(first(o), name));
      if (isNothing(o)) return nothing();
      if (o.op === "list" && name === "length") {
        const rows = rowsOf(o),
          many = rows && sorted(rows, (x) => lit(x.length));
        if (many) return reduce(many);
      }
      // 「a?.b」は、a があれば「a.b」と同じ値で、なければ空になる。
      return spreadOver(o, (x) => member(x, name)) ?? member(o, name);
    }
    case "rest": {
      const o = valued(first(t)),
        keys = keysOf(o);
      if (o.op === "lit") return object([]);
      if (o.op === "object" && !keys.includes("..."))
        return object(
          keys.flatMap((k, i) =>
            outOf(t, k) ? [] : [[k, o.of[i] as Term] as const],
          ),
        );
      return spreadOver(o, (x) => make("rest", t.name, [x])) ?? remade(t, [o]);
    }
    case "index": {
      const o = valued(first(t)),
        i = valued(second(t)),
        from = o.op === "call" ? first(o) : undefined;
      // 数の決まらない並びは、どの番号でも、一件から作った値になる。
      if (from?.op === "member" && /^\??map$/.test(from.name)) {
        const made = reduce(second(o)).apply?.([
          make("index", "", [first(from), i]),
          i,
        ]);
        // 並びが短ければ、その番号には何もない。
        if (made)
          return reduce(
            choose(
              not(same(make("index", "", [first(from), i]), nothing())),
              made,
              nothing(),
            ),
          );
      }
      if (i.op === "lit") {
        if (o.op === "object") return fieldOf(o, String(i.value)) ?? t;
        const n = i.value as number;
        if (
          o.op === "list" &&
          typeof n === "number" &&
          !o.name.slice(0, n + 1).includes("1")
        )
          return o.of[n] ? reduce(o.of[n]) : nothing();
        if (isNothing(o)) return nothing();
        const rows = o.op === "list" ? rowsOf(o) : undefined,
          apart =
            (rows &&
              typeof n === "number" &&
              sorted(rows, (x) => x[n] ?? nothing())) ??
            spreadOver(o, (x) => make("index", "", [x, i]));
        if (apart) return reduce(apart);
        // 「a['b']」と「a.b」は同じ値。
        if (typeof i.value === "string" && /^[A-Za-z_$][\w$]*$/.test(i.value))
          return reduce(member(o, i.value));
      }
      if (i.op === "choose")
        return (
          spreadOver(i, (x) => make("index", "", [o, x])) ?? remade(t, [o, i])
        );
      return remade(t, [first(t), i]);
    }
    case "not": {
      const is = truthOf(first(t));
      return is === undefined ? not(reduce(first(t))) : lit(!is);
    }
    case "and":
    case "or": {
      const a = reduce(first(t)),
        is = truthOf(a);
      if (is !== undefined)
        return (t.op === "and") === is ? reduce(second(t)) : a;
      const b = reduce(second(t));
      // 右が真偽の値そのものなら、左の真偽がそのまま値になる。
      if (isBoolean(a) && b.op === "lit" && b.value === (t.op === "and"))
        return a;
      return remade(t, [a, b]);
    }
    case "fallback": {
      const a = valued(first(t)),
        is = isNothing(a);
      return is === undefined
        ? (spreadOver(a, (x) => make("fallback", "", [x, second(t)])) ??
            remade(t, [a, reduce(second(t))]))
        : is
          ? reduce(second(t))
          : a;
    }
    case "choose": {
      const when = reduce(first(t)),
        is = truthOf(when);
      return is === undefined
        ? choose(when, reduce(second(t)), reduce(third(t)))
        : reduce(is ? second(t) : third(t));
    }
    case "binary": {
      const a = valued(first(t)),
        b = valued(second(t));
      if (t.name === "===") {
        const is = sameness(a, b);
        // 決まった値を右に置き、書く順の違いを、別の条件にしない。
        return is === undefined
          ? remade(t, a.op === "lit" ? [b, a] : [a, b])
          : typeof is === "boolean"
            ? lit(is)
            : reduce(is);
      }
      if (a.op === "lit" && b.op === "lit") {
        const [x, y] = [a.value as number, b.value as number];
        if (t.name === "+") return lit(x + y);
        if (t.name === "-") return lit(x - y);
        if (t.name === "*") return lit(x * y);
        if (t.name === "/") return lit(x / y);
        if (t.name === "%") return lit(x % y);
        if (t.name === "<") return lit(x < y);
        if (t.name === ">") return lit(x > y);
        if (t.name === "<=") return lit(x <= y);
        if (t.name === ">=") return lit(x >= y);
      }
      if (a.op === "choose" && b.op === "lit")
        return (
          spreadOver(a, (x) => make("binary", t.name, [x, b])) ??
          remade(t, [a, b])
        );
      if (b.op === "choose" && a.op === "lit")
        return (
          spreadOver(b, (x) => make("binary", t.name, [a, x])) ??
          remade(t, [a, b])
        );
      return remade(t, [a, b]);
    }
    case "present": {
      const x = valued(first(t));
      if (x.op === "lit")
        return lit(x.value !== undefined && x.value !== null && x.value !== "");
      if (x.op === "list") {
        const rows = rowsOf(x);
        if (rows) return reduce(or(rows.map((r) => and(r.when))));
        // 広げた並びが空のこともあるため、必ずある項目がなければ決めない。
        if (x.of.every((_, i) => spreads(x, i))) return remade(t, [x]);
      }
      if (solid.test(x.op)) return yes();
      if (isBoolean(x)) return yes();
      return spreadOver(x, (y) => make("present", "", [y])) ?? remade(t, [x]);
    }
    case "call": {
      const body = open(t) ?? looked(t);
      if (!body) return t;
      const x = reduce(body);
      return x.op === "lit" ||
        x.op === "choose" ||
        solid.test(x.op) ||
        isBoolean(x) ||
        !open(t)
        ? x
        : t;
    }
    case "get": {
      const body = open(t),
        x = body && reduce(body);
      return x && (x.op === "lit" || solid.test(x.op)) ? x : t;
    }
    default:
      return t;
  }
}
/** 同じ値か。条件で分かれるなら、その条件へ戻す。 */
function sameness(a: Term, b: Term): boolean | Term | undefined {
  const key = `${a.id}\u0001${b.id}`;
  if (!sames.has(key)) sames.set(key, samenessOf(a, b));
  return sames.get(key);
}
function samenessOf(one: Term, two: Term): boolean | Term | undefined {
  const [a, b] = [valued(one), valued(two)];
  if (a.op === "lit" && b.op === "lit") return a.value === b.value;
  if (a === b && !/^(?:object|list|function|text|depends)$/.test(a.op))
    return true;
  // 同じ条件で分かれる値どうしは、枝ごとに比べる。
  if (a.op === "choose" && b.op === "choose" && first(a) === first(b))
    return choose(
      first(a),
      same(second(a), second(b)),
      same(third(a), third(b)),
    );
  for (const [x, y] of [
    [a, b],
    [b, a],
  ] as const)
    if (x.op !== "lit" && isBoolean(x) && y.op === "lit")
      return typeof y.value === "boolean" ? (y.value ? x : not(x)) : false;
  if (
    (solid.test(a.op) && b.op === "lit") ||
    (solid.test(b.op) && a.op === "lit")
  )
    return false;
  for (const [x, y] of [
    [a, b],
    [b, a],
  ] as const) {
    if (x.op !== "choose") continue;
    const l = sameness(second(x), y),
      r = sameness(third(x), y),
      asTerm = (s: boolean | Term | undefined, side: Term): Term =>
        s === undefined ? same(side, y) : typeof s === "boolean" ? lit(s) : s;
    if (l === undefined && r === undefined) return undefined;
    if (l === r) return l;
    if (l === true && r === false) return first(x);
    if (l === false && r === true) return not(first(x));
    if (l === false) return and([not(first(x)), asTerm(r, third(x))]);
    if (r === false) return and([first(x), asTerm(l, second(x))]);
    return choose(first(x), asTerm(l, second(x)), asTerm(r, third(x)));
  }
  return undefined;
}
/** 条件としての真偽。決まらなければ undefined。 */
export function truthOf(t: Term): boolean | undefined {
  const x = reduce(t);
  if (x.truth === undefined) {
    if (depth > deepest) return undefined;
    depth += 1;
    try {
      x.truth = plainTruth(x) ?? null;
    } finally {
      depth -= 1;
    }
  }
  return x.truth ?? undefined;
}
function plainTruth(x: Term): boolean | undefined {
  if (x.op === "lit") return !!x.value;
  if (solid.test(x.op)) return true;
  if (x.op === "and" || x.op === "or") {
    const [a, b] = [truthOf(first(x)), truthOf(second(x))],
      stop = x.op === "or";
    return a === stop || b === stop ? stop : a === b ? a : undefined;
  }
  if (x.op === "not") {
    const is = truthOf(first(x));
    return is === undefined ? undefined : !is;
  }
  if (x.op === "choose") {
    const [a, b] = [truthOf(second(x)), truthOf(third(x))];
    return a === b ? a : undefined;
  }
  return undefined;
}
/** 同じ論理でつながる条件の並び。 */
function partsOf(op: Op, of: readonly Term[]): ReadonlySet<Term> {
  const found = new Set<Term>(),
    seen = new Set<Term>(),
    walk = (list: readonly Term[]): void => {
      for (const y of list)
        if (y.op !== op) found.add(y);
        else if (!seen.has(y)) {
          seen.add(y);
          walk(y.of);
        }
    };
  walk(of);
  return found;
}
/** 条件として使うときの形。条件で分かれる値は、論理の組み合わせへ直す。 */
function condition(t: Term): Term {
  t.asked ??= conditionOf(reduce(t));
  return t.asked;
}
function conditionOf(x: Term): Term {
  if (x.op === "not") {
    const inner = condition(first(x));
    if (inner.op === "not") return condition(first(inner));
    return inner === first(x) ? x : reduce(not(inner));
  }
  if (x.op === "and" || x.op === "or") {
    const of = x.of.map(condition),
      // 条件としては、必ず成り立つ側は「かつ」に、決して成り立たない側は「または」に要らない。
      left = of.filter((y) => truthOf(y) !== (x.op === "and"));
    if (left.length < 2) return left[0] ?? lit(x.op === "and");
    // 「A または A でない」は必ず成り立ち、「A かつ A でない」は成り立たない。
    const parts = partsOf(x.op, left);
    for (const y of parts)
      if (y.op === "not" && parts.has(first(y))) return lit(x.op === "or");
    // 「（A または B）かつ A」は A、「（A かつ B）または A」は A と同じ。
    const other = x.op === "and" ? "or" : "and",
      [one, two] = left as [Term, Term];
    if (one.op === other && partsOf(other, [one]).has(two)) return two;
    if (two.op === other && partsOf(other, [two]).has(one)) return one;
    return left[0] === left[1]
      ? (left[0] as Term)
      : of.every((y, i) => y === x.of[i])
        ? x
        : reduce(make(x.op, "", of));
  }
  if (x.op !== "choose") return x;
  const [when, to, other] = x.of as readonly [Term, Term, Term],
    a = truthOf(to),
    b = truthOf(other);
  if (a === undefined && b === undefined) return x;
  return condition(
    a === false
      ? and([not(when), other])
      : b === false
        ? and([when, to])
        : a
          ? or([when, other])
          : or([not(when), to]),
  );
}
/** 条件で分かれる値を含むか。 */
function forked(t: Term): boolean {
  let is = forks.get(t);
  if (is === undefined) {
    is = t.op === "choose" || (t.op !== "get" && t.of.some(forked));
    forks.set(t, is);
  }
  return is;
}
/** 値が分かれば計算が進む所。表と並びを引く値と、足し引き・大小の両辺。 */
const keyed = (t: Term): readonly Term[] =>
  t.op === "index"
    ? [second(t)]
    : t.op === "binary" && t.name !== "==="
      ? t.of
      : [];
function keysIn(t: Term): ReadonlySet<Term> {
  let found = t.keys;
  if (!found) {
    const inner = t.of.map(keysIn).filter((x) => x.size);
    found =
      inner.length || keyed(t).length
        ? new Set([...keyed(t).map(reduce), ...inner.flatMap((x) => [...x])])
        : unkeyed;
    t.keys = found;
  }
  return found;
}
const unkeyed: ReadonlySet<Term> = new Set();
/** 分かっている条件の集まり。足すときは fork してから足す。 */
export function factsOf(list: readonly Term[]): Known {
  const key = list.map((t) => t.id).join();
  let known = facts.get(key);
  if (!known) {
    known = new Known(list);
    facts.set(key, known);
  }
  return known;
}
/** 分かっている条件の集まり。 */
export class Known {
  readonly #is = new Map<Term, boolean>();
  readonly #value = new Map<Term, unknown>();
  /** 求めた真偽。条件を足すたびに捨てる。 */
  readonly #found = new Map<Term, boolean | undefined>();
  /** 足した順の、既に分かっていたものを除いた条件。 */
  readonly list: Term[] = [];
  /** 両立しない条件を足した。 */
  dead = false;
  constructor(from: Iterable<Term> = []) {
    for (const t of from) this.add(t);
  }
  /** 同じ条件から始める、別の集まり。 */
  fork(): Known {
    const made = new Known();
    for (const [k, v] of this.#is) made.#is.set(k, v);
    for (const [k, v] of this.#value) made.#value.set(k, v);
    made.list.push(...this.list);
    made.dead = this.dead;
    return made;
  }
  truthOf(t: Term): boolean | undefined {
    const x = reduce(t),
      sure = truthOf(x);
    if (sure !== undefined) return sure;
    if (!this.#found.has(x)) this.#found.set(x, this.#truthOf(x));
    return this.#found.get(x);
  }
  #truthOf(x: Term): boolean | undefined {
    const known = this.#is.get(x);
    if (known !== undefined) return known;
    if (this.#value.has(x)) return !!this.#value.get(x);
    if (x.op === "not") {
      const is = this.truthOf(first(x));
      return is === undefined ? undefined : !is;
    }
    if (x.op === "and" || x.op === "or") {
      const [a, b] = [this.truthOf(first(x)), this.truthOf(second(x))],
        stop = x.op === "or";
      return a === stop || b === stop ? stop : a === b ? a : undefined;
    }
    if (x.op === "choose") {
      const when = this.truthOf(first(x));
      if (when !== undefined) return this.truthOf(when ? second(x) : third(x));
      const [a, b] = [this.truthOf(second(x)), this.truthOf(third(x))];
      return a === b ? a : undefined;
    }
    if (x.op === "present" && this.#value.has(first(x))) {
      const v = this.#value.get(first(x));
      return v !== undefined && v !== null && v !== "";
    }
    // 計算した比較は、決まった値を右に置いている。
    if (x.op === "binary" && x.name === "===" && second(x).op === "lit") {
      const [a, { value }] = x.of as readonly [Term, Term];
      if (this.#value.has(a)) return this.#value.get(a) === value;
      // 成り立つ値は空の値と、成り立たない値は中身のある値と、同じにならない。
      if (this.#is.get(a) === !value) return false;
    }
    return undefined;
  }
  /** 分かっている条件で決まる分かれ道を、値から取り除く。 */
  under(t: Term, seen: Map<Term, Term> = new Map()): Term {
    const known = seen.get(t);
    if (known) return known;
    let made = t;
    if (this.#is.size && forked(t)) {
      const when = t.op === "choose" ? this.truthOf(first(t)) : undefined;
      made =
        when === undefined
          ? remade(
              t,
              t.of.map((x) => this.under(x, seen)),
            )
          : this.under(when ? second(t) : third(t), seen);
      made = this.#chosen(made);
    }
    seen.set(t, made);
    return made;
  }
  /** 分かれる値との比較で、一方の枝が起きないと分かれば、残りの枝の条件にする。 */
  #chosen(t: Term): Term {
    if (t.op !== "binary" || t.name !== "===") return t;
    const [a, b] = t.of as readonly [Term, Term],
      [from, to] = a.op === "choose" ? [a, b] : [b, a];
    if (from.op !== "choose" || to.op !== "lit") return t;
    const [yes, no] = [same(second(from), to), same(third(from), to)];
    return this.truthOf(no) === false
      ? and([first(from), yes])
      : this.truthOf(yes) === false
        ? and([not(first(from)), no])
        : t;
  }
  /** 「または」の一方が起きないと分かったときの、残りの条件。 */
  #left(x: Term): Term | undefined {
    const inner = x.op === "not" ? first(x) : x,
      gone = x.op === "or";
    if (inner !== x ? inner.op !== "and" : !gone) return undefined;
    const [a, b] = inner.of as readonly [Term, Term],
      rest =
        this.truthOf(a) === !gone
          ? b
          : this.truthOf(b) === !gone
            ? a
            : undefined;
    return rest && (gone ? rest : not(rest));
  }
  /** 表を引く値と足し引きに、分かっている値を当てた形。 */
  #looked(t: Term, seen: Map<Term, Term> = new Map()): Term {
    const known = seen.get(t);
    if (known) return known;
    let hit = false;
    for (const k of keysIn(t)) hit ||= this.#value.has(k);
    if (!hit) return t;
    const at = keyed(t),
      made = reduce(
        remade(
          t,
          t.of.map((x) => {
            const v = reduce(x);
            return at.includes(x) && this.#value.has(v)
              ? lit(this.#value.get(v))
              : this.#looked(x, seen);
          }),
        ),
      );
    seen.set(t, made);
    return made;
  }
  /** 後から足した条件で決まる「または」の残りを、増えなくなるまで足す。 */
  settle(): void {
    for (let n = -1; n < this.list.length && !this.dead; ) {
      n = this.list.length;
      for (const t of this.list.slice()) {
        const left = this.#left(t),
          found = this.#looked(t);
        if (left) this.add(left);
        if (found !== t) this.add(found);
      }
    }
  }
  add(t: Term): void {
    const x = condition(t),
      is = this.truthOf(x);
    if (is === false) this.dead = true;
    if (is !== undefined) return;
    const inner = x.op === "not" ? first(x) : x;
    if (x.op === "and") {
      for (const y of x.of) this.add(y);
      return;
    }
    if (x.op === "not" && inner.op === "or") {
      for (const y of inner.of) this.add(not(y));
      return;
    }
    const left = this.#left(x);
    if (left) {
      this.add(left);
      return;
    }
    this.list.push(x);
    this.#found.clear();
    this.#is.set(inner, inner === x);
    if (x.op === "binary" && x.name === "===" && second(x).op === "lit")
      this.#value.set(first(x), second(x).value);
  }
}

/** 値の中の分かれ道を、「かつ」と「または」だけの条件へ直す。 */
function flat(t: Term): Term {
  const x = reduce(t),
    known = flats.get(x);
  if (known) return known;
  const by = (c: Term, to: (y: Term) => Term): Term => {
      const when = flat(first(c));
      return or([
        and([when, flat(to(second(c)))]),
        and([not(when), flat(to(third(c)))]),
      ]);
    },
    at = /^(?:binary|present|call|member)$/.test(x.op)
      ? x.of.findIndex((y) => reduce(y).op === "choose")
      : -1,
    made =
      x.op === "choose"
        ? by(x, (y) => y)
        : at >= 0
          ? by(reduce(x.of[at] as Term), (y) =>
              remade(
                x,
                x.of.map((z, i) => (i === at ? y : z)),
              ),
            )
          : /^(?:and|or|not)$/.test(x.op)
            ? remade(x, x.of.map(flat))
            : x;
  flats.set(x, made);
  return made;
}
/** まだ決まらない分かれ道の、一方の条件を探す。 */
function forkIn(k: Known, t: Term): Term | undefined {
  if (t.op === "not") return forkIn(k, first(t));
  if (t.op !== "or" && t.op !== "and") return undefined;
  const is = t.of.map((x) => k.truthOf(x));
  // 一方で決まっていれば、残りは試さなくてよい。
  if (is.includes(t.op === "or")) return undefined;
  const at = t.of[is.indexOf(undefined)];
  return at && (forkIn(k, at) ?? at);
}
/** 分かれ道を「かつ」と「または」へ直した、条件の集まり。同じ並びからは一度だけ作る。 */
function flatly(list: readonly Term[]): Known {
  const all = and(list);
  let known = flatted.get(all);
  if (!known) {
    known = new Known(list.map((t) => flat(unfolded(t))));
    known.settle();
    flatted.set(all, known);
  }
  return known;
}
/** 条件が両立し得るか。分かれ道を一つずつ試す。試しきれなければ、両立し得るとする。given は、続けて何度も使う前提。 */
export function possible(
  list: readonly Term[],
  given: readonly Term[] = [],
): boolean {
  const all = and([...given, ...list]),
    known = possibles.get(all);
  if (known !== undefined) return known;
  let left = 48;
  const go = (k: Known): boolean => {
    k.settle();
    if (k.dead) return false;
    left -= 1;
    if (left < 0) {
      cut.add(
        "条件の組み合わせが多く、両立しないかを確かめきれない所がある。起きない組み合わせを示すことがある",
      );
      return true;
    }
    for (const t of k.list) {
      const fork = forkIn(k, t);
      if (!fork) continue;
      return [fork, not(fork)].some((x) => {
        const next = k.fork();
        next.add(x);
        return go(next);
      });
    }
    return true;
  };
  const from = flatly(given).fork();
  for (const t of list) from.add(flat(unfolded(t)));
  const is = go(from);
  possibles.set(all, is);
  return is;
}

/** 読む人のために、条件の並びから、ほかの条件で分かるものを除く。 */
export function tidy(list: readonly Term[]): readonly Term[] {
  let now = [...new Set(new Known(list).list)];
  for (let i = 0; i < now.length; ) {
    const x = now[i] as Term,
      others = new Known(now.filter((_, j) => j !== i)),
      is = others.truthOf(x),
      from = others.list.length;
    if (is) {
      now = now.filter((_, j) => j !== i);
      continue;
    }
    // 「x がある」は、x が成り立つことから分かる。
    if (x.op === "present" && others.truthOf(first(x))) {
      now = now.filter((_, j) => j !== i);
      continue;
    }
    if (x.op === "or" || x.op === "not") {
      others.add(others.under(x));
      const made = others.list.slice(from);
      if (!others.dead && made.length === 1 && made[0] !== x)
        now[i] = made[0] as Term;
    }
    i += 1;
  }
  return now;
}

const quoted = (v: unknown): string =>
  typeof v === "string" ? JSON.stringify(v) : String(v);
const wide = /^(?:and|or|fallback|choose|binary|text|function|not|depends)$/;
/** 木のどこかに、test に合う節があるか。同じ節は一度だけ調べる。into が成り立たない節の中は見ない。 */
export function someIn(
  t: Term,
  test: (t: Term) => boolean,
  into: (t: Term) => boolean = () => true,
  seen: Set<Term> = new Set(),
): boolean {
  if (seen.has(t)) return false;
  seen.add(t);
  return test(t) || (into(t) && t.of.some((x) => someIn(x, test, into, seen)));
}
const sides = new Map<Term, number>();
/** 条件で分かれる値の、終わりまでの道の数。 */
function sidesOf(t: Term): number {
  const x = valued(t);
  if (x.op !== "choose") return 1;
  let n = sides.get(x);
  if (n === undefined) {
    n = sidesOf(second(x)) + sidesOf(third(x));
    sides.set(x, n);
  }
  return n;
}
/** 条件で分かれる値の二つの側。道が多すぎて場合に分けないなら undefined。 */
export function forkOf(
  t: Term,
): { test: Term; yes: Term; no: Term } | undefined {
  const x = valued(t);
  if (x.op !== "choose") return undefined;
  if (sidesOf(x) > widest) {
    cut.add(tooMany);
    return undefined;
  }
  return { test: first(x), yes: second(x), no: third(x) };
}
/** 番号に使う文。同じ部分を何度も含む式が膨らまないよう、長い部分は、始めと要約値で見分ける。 */
const tags = new Map<Term, string>();
export function tagOf(t: Term, longest = 2_000): string {
  let text = tags.get(t);
  if (text === undefined) {
    text = textOf(t, (x) => (x === t ? undefined : tagOf(x)));
    tags.set(t, text);
  }
  return text.length > longest
    ? `${text.slice(0, 60)}…${createHash("sha256").update(text).digest("hex").slice(0, 12)}`
    : text;
}
/** 人が読む形。names は、文言や値の見せ方を替えるときに渡す。 */
export function textOf(
  t: Term,
  named: (t: Term) => string | undefined = () => undefined,
): string {
  const own = named(t);
  if (own !== undefined) return own;
  const go = (x: Term): string => textOf(x, named),
    tight = (x: Term): string => (wide.test(x.op) ? `(${go(x)})` : go(x)),
    /** 比べる値。分かれる値と論理の組み合わせだけを囲む。 */
    each = (x: Term): string =>
      /^(?:and|or|fallback|choose)$/.test(x.op) ? `（${go(x)}）` : go(x);
  switch (t.op) {
    case "lit":
      return t.value === undefined ? "なし" : quoted(t.value);
    case "object":
      return `{${keysOf(t)
        .map((k, i) =>
          k === "..."
            ? `...${tight(t.of[i] as Term)}`
            : `${k}:${go(t.of[i] as Term)}`,
        )
        .join(",")}}`;
    case "list":
      return `[${t.of.map((x, i) => (spreads(t, i) ? "..." : "") + go(x)).join(",")}]`;
    case "member":
      return `${tight(first(t))}.${t.name.replace(/^\?/, "")}`;
    case "index":
      return `${tight(first(t))}[${go(second(t))}]`;
    case "not":
      // 有無だけを取り出す二重の打ち消しは、値の名前だけで示す。
      if (first(t).op === "not") return go(first(first(t)));
      return first(t).op === "present"
        ? `${go(first(first(t)))} がない`
        : first(t).op === "binary" && first(t).name === "==="
          ? isNothing(second(first(t)))
            ? `${go(first(first(t)))} がある`
            : `${each(first(first(t)))} が ${each(second(first(t)))} でない`
          : `「${go(first(t))}」でない`;
    case "present":
      return `${go(first(t))} がある`;
    case "and":
      return [
        ...new Set(t.of.map((x) => (x.op === "or" ? `（${go(x)}）` : go(x)))),
      ].join(" かつ ");
    case "or":
      return [
        ...new Set(t.of.map((x) => (x.op === "and" ? `（${go(x)}）` : go(x)))),
      ].join(" または ");
    case "fallback":
      return `${tight(first(t))} か、なければ ${tight(second(t))}`;
    case "binary":
      return t.name === "==="
        ? isNothing(second(t))
          ? `${go(first(t))} がない`
          : `${each(first(t))} が ${each(second(t))}`
        : `${tight(first(t))} ${t.name} ${tight(second(t))}`;
    case "choose":
      return `${go(first(t))} なら ${go(second(t))}、ほかは ${go(third(t))}`;
    case "call":
      return `${tight(first(t))}(${t.of
        .slice(1)
        .map((x) => (x.op === "function" ? "…" : go(x)))
        .join(",")})`;
    case "depends":
      return t.of.length
        ? `${t.name}〔${t.of.map(go).join("・")} に依る〕`
        : t.name;
    case "string":
      return `文言 ${t.name}`;
    case "text":
    case "function":
      return t.name
        .split(hole)
        .map((x, i) => x + (t.of[i] ? tight(t.of[i]) : ""))
        .join("");
    case "result":
      return `${t.name} の答え`;
    case "item":
      return `${t.of.map(go).join("・")} の${t.name}`;
    case "content":
      return "中身";
    case "rest":
      return `${tight(first(t))} の残り`;
    default:
      return t.name;
  }
}
