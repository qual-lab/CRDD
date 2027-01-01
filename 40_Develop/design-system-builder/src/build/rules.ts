/**
 * 定義の関数の取り出し。
 *
 * @responsibility 算出値・初期値・処理の関数と、それが使う最上位の宣言だけを、定義の本文から一つのモジュールへ写す。配置と見た目の定義を、描画へ配らない。関数の式は変えない。
 * @trace ARCH-000003
 */
import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { parseSync } from "vite";
import { slash } from "../contracts/must.ts";
import {
  type Asking,
  agreementKeys,
  askingNames,
  type AgreementKey,
} from "../contracts/asking.ts";

export type Node = { type: string; start: number; end: number } & Record<
  string,
  unknown
>;
const isNode = (x: unknown): x is Node =>
  !!x && typeof x === "object" && typeof (x as Node).type === "string";
/** 受ける形（{ a, b: [c] } など）が作る名前。 */
function boundBy(x: unknown): string[] {
  if (Array.isArray(x)) return x.flatMap(boundBy);
  if (!isNode(x)) return [];
  if (x.type === "Identifier") return [x.name as string];
  if (x.type === "ObjectPattern") return boundBy(x.properties);
  if (x.type === "ArrayPattern") return boundBy(x.elements);
  if (x.type === "Property") return boundBy(x.value);
  if (x.type === "AssignmentPattern") return boundBy(x.left);
  if (x.type === "RestElement") return boundBy(x.argument);
  if (x.type === "VariableDeclaration") return boundBy(x.declarations);
  if (x.type === "VariableDeclarator" || x.type === "FunctionDeclaration")
    return boundBy(x.id);
  return [];
}
/** その範囲の中だけで使える名前。同じ名前の最上位の宣言は指さない。 */
function localsOf(x: Node): string[] {
  if (/Function/.test(x.type) && "params" in x)
    return [
      ...boundBy(x.params),
      ...(x.type === "FunctionExpression" ? boundBy(x.id) : []),
    ];
  if (x.type === "BlockStatement") return boundBy(x.body);
  if (x.type === "ForStatement") return boundBy(x.init);
  if (/^For(?:Of|In)Statement$/.test(x.type)) return boundBy(x.left);
  if (x.type === "CatchClause") return boundBy(x.param);
  return [];
}
/** 参照と宣言に現れる名前。項目の名前（a.b の b、{b:…} の b）と、関数の中で受けた・作った名前は数えない。 */
function namesOf(
  x: unknown,
  found: Set<string> = new Set(),
  local: ReadonlySet<string> = new Set(),
): Set<string> {
  if (Array.isArray(x)) for (const y of x) namesOf(y, found, local);
  else if (isNode(x)) {
    if (x.type === "Identifier" && !local.has(x.name as string))
      found.add(x.name as string);
    const more = localsOf(x),
      inner = more.length ? new Set([...local, ...more]) : local;
    for (const [k, v] of Object.entries(x)) {
      if (k === "property" && x.type === "MemberExpression" && !x.computed)
        continue;
      if (k === "key" && !x.computed && !x.shorthand) continue;
      namesOf(v, found, inner);
    }
  }
  return found;
}
/** as・satisfies を外した式。 */
const bare = (x: unknown): Node | undefined => {
  let at = x;
  while (
    isNode(at) &&
    /^TS(?:Satisfies|As)Expression$|^ParenthesizedExpression$/.test(at.type)
  )
    at = at.expression;
  return isNode(at) ? at : undefined;
};
const keyOf = (p: Node): string | undefined => {
  const k = p.key as Node;
  return p.computed ? undefined : ((k.name ?? k.value) as string | undefined);
};
const itemsOf = (x: Node | undefined): readonly Node[] =>
  x?.type === "ObjectExpression" ? (x.properties as readonly Node[]) : [];
const itemOf = (x: Node | undefined, name: string): Node | undefined =>
  itemsOf(x).find((p) => p.type === "Property" && keyOf(p) === name);
export type Read = {
  names: ReadonlySet<string>;
  whole: boolean;
  /** 置いた部品（children）から呼ぶ、配置と処理の名前。whole は、名前で書いていない読み方がある。 */
  places: Places;
  /** 契約に対応する配置の一覧（supporters）から読む、契約の名前。 */
  pacts: Pick<Places, "names" | "whole">;
};
type Places = {
  names: Set<string>;
  calls: [place: string, method: string][];
  whole: boolean;
};
/** 関数の中の、children.<配置>.<処理> の読み方。from は、項目を読む引数の名前。 */
function placesOf(f: Node, from = "children"): Places {
  const found: Places = { names: new Set(), calls: [], whole: false };
  const fromPattern = (p: unknown): void => {
    if (!isNode(p) || p.type !== "ObjectPattern") {
      found.whole = true;
      return;
    }
    for (const q of p.properties as readonly Node[]) {
      const k = q.type === "Property" ? keyOf(q) : undefined;
      if (k === undefined) found.whole = true;
      else found.names.add(k);
    }
  };
  /** <from>.X か <from>.X(…) の、X。 */
  const placeOf = (x: unknown): string | undefined => {
    let at = bare(x);
    if (at?.type === "ChainExpression") at = bare(at.expression);
    if (at?.type === "TSNonNullExpression") at = bare(at.expression);
    if (at?.type === "CallExpression") at = bare(at.callee);
    return at?.type === "MemberExpression" &&
      !at.computed &&
      isNode(at.object) &&
      at.object.type === "Identifier" &&
      at.object.name === from
      ? ((at.property as Node).name as string)
      : undefined;
  };
  const look = (x: unknown): void => {
    if (Array.isArray(x)) {
      for (const y of x) look(y);
      return;
    }
    if (!isNode(x)) return;
    if (x.type === "Identifier") {
      if (x.name === from) found.whole = true;
      return;
    }
    if (x.type === "MemberExpression" && !x.computed) {
      const place = placeOf(x.object);
      if (place !== undefined)
        found.calls.push([place, (x.property as Node).name as string]);
      const own = placeOf(x);
      if (own !== undefined) found.names.add(own);
      else look(x.object);
      return;
    }
    if (
      x.type === "VariableDeclarator" &&
      isNode(x.init) &&
      x.init.type === "Identifier" &&
      x.init.name === from
    ) {
      fromPattern(x.id);
      return;
    }
    if (x.type === "Property" && !x.computed) {
      if (x.shorthand && !isNode(x.value)) return;
      look(x.value);
      return;
    }
    for (const [k, v] of Object.entries(x)) if (k !== "type") look(v);
  };
  const [first, ...rest] = f.params as readonly Node[];
  if (isNode(first) && first.type === "ObjectPattern")
    for (const q of first.properties as readonly Node[])
      if (q.type === "Property" && keyOf(q) === from && isNode(q.value)) {
        if (q.value.type !== "Identifier") fromPattern(q.value);
        // 別の名前で受けたときは、どの配置を呼ぶかを追わず、すべてに入口を付ける。
        else if (q.value.name !== from) found.whole = true;
      }
  look(rest);
  look(f.body);
  return found;
}
const noPlaces = (): Places => ({ names: new Set(), calls: [], whole: false });
/** 一つ目の引数から受け取る項目。{ a, b } の形で受けるときだけ分かる。 */
function readsOf(f: Node | undefined): Read {
  const all = (): Read => ({
    names: new Set(),
    whole: true,
    places: { ...noPlaces(), whole: true },
    pacts: { ...noPlaces(), whole: true },
  });
  if (!f || !/Function/.test(f.type)) return all();
  const [first] = f.params as readonly Node[];
  if (!first)
    return {
      names: new Set(),
      whole: false,
      places: noPlaces(),
      pacts: noPlaces(),
    };
  const pattern = first.type === "AssignmentPattern" ? first.left : first;
  if (!isNode(pattern) || pattern.type !== "ObjectPattern") return all();
  const names = (pattern.properties as readonly Node[]).map((q) =>
    q.type === "Property" ? keyOf(q) : undefined,
  );
  const whole = names.includes(undefined),
    read = (from: string) =>
      names.includes(from) ? placesOf(f, from) : { ...noPlaces(), whole };
  return {
    names: new Set(names.filter((n) => n !== undefined)),
    whole,
    places: read("children"),
    pacts: read("supporters"),
  };
}
/** 関数を外へ書いた定義（名前で渡したもの）は、同じファイルの宣言をたどる。 */
function functionOf(
  x: Node | undefined,
  top: readonly Node[],
): Node | undefined {
  const f = bare(x);
  if (f?.type !== "Identifier") return f;
  for (const s of top) {
    const d = (s.type === "ExportNamedDeclaration" ? s.declaration : s) as Node;
    if (!d) continue;
    if (d.type === "FunctionDeclaration" && (d.id as Node).name === f.name)
      return d;
    if (d.type === "VariableDeclaration")
      for (const v of d.declarations as readonly Node[])
        if ((v.id as Node).name === f.name) return bare(v.init);
  }
  return undefined;
}
/** 定義の本文と、その中の関数の場所。 */
export type Source = {
  text: string;
  top: readonly Node[];
  /** properties の get・initial、methods の run。書いた項目と、その中の関数。 */
  getter: (name: string) => Node | undefined;
  initial: (name: string) => Node | undefined;
  /** properties の note。 */
  noteOf: (name: string) => string | undefined;
  method: (name: string) => Node | undefined;
  /** 確認の宣言の中の関数。 */
  agreement: (message: string, key: AgreementKey) => Node | undefined;
  guard: (key: "when" | "args") => Node | undefined;
  purpose: (method: string) => Node | undefined;
  /** 名前で渡した関数の宣言。 */
  functionOf: (x: Node | undefined) => Node | undefined;
  main: Node | undefined;
};
export function sourceOf(file: string): Source {
  const text = readFileSync(file, "utf8"),
    { program } = parseSync(file, text),
    top = program.body as unknown as readonly Node[],
    main = top.find((s) => s.type === "ExportDefaultDeclaration"),
    d = functionOf(main?.declaration as Node | undefined, top),
    values = bare(itemOf(d, "properties")?.value),
    acts = bare(itemOf(d, "methods")?.value),
    asks = bare(itemOf(d, "messages")?.value),
    [guarding] = itemsOf(bare(itemOf(d, "guards")?.value));
  return {
    text,
    top,
    main,
    functionOf: (x) => functionOf(x, top),
    getter: (k) => itemOf(bare(itemOf(values, k)?.value), "get"),
    initial: (k) => itemOf(bare(itemOf(values, k)?.value), "initial"),
    noteOf: (k) => {
      const x = bare(itemOf(bare(itemOf(values, k)?.value), "note")?.value);
      return typeof x?.value === "string" ? x.value : undefined;
    },
    agreement: (k, key) => itemOf(bare(itemOf(asks, k)?.value), key),
    guard: (key) => itemOf(bare(guarding?.value), key),
    purpose: (k) =>
      itemOf(
        bare(itemOf(bare(itemOf(acts, k)?.value), "through")?.value),
        "purpose",
      ),
    method: (k) => {
      const p = itemOf(acts, k),
        inside = p?.method ? undefined : bare(p?.value);
      return inside?.type === "ObjectExpression" ? itemOf(inside, "run") : p;
    },
  };
}
export type Rules = {
  /** 関数の名前 → 読む項目。初期値の関数は、状態の名前で持つ。 */
  reads: ReadonlyMap<string, Read>;
  /** 書き出すモジュールの本文。関数も公開する名前もなければ undefined。 */
  code: string | undefined;
};
type Wanted = {
  getters: readonly string[];
  initials: readonly string[];
  methods: readonly string[];
  exposes: readonly string[];
  asking?: Asking | undefined;
};
/** 読み方を合わせる。more は、共通の処理が読む項目。 */
const together = (
  list: readonly (Read | undefined)[],
  more: readonly string[],
  pacts: readonly string[] = [],
): Read => {
  const all = list.filter((x) => x !== undefined),
    of = (key: "places" | "pacts"): Places => ({
      names: new Set(all.flatMap((x) => [...x[key].names])),
      calls: key === "places" ? all.flatMap((x) => x.places.calls) : [],
      whole: all.some((x) => x[key].whole),
    }),
    supporters = of("pacts");
  for (const x of pacts) supporters.names.add(x);
  return {
    names: new Set([...all.flatMap((x) => [...x.names]), ...more]),
    whole: all.some((x) => x.whole),
    places: of("places"),
    pacts: supporters,
  };
};
export function rulesOf(file: string, out: string, wanted: Wanted): Rules {
  const source = sourceOf(file),
    { text, top, main, getter, initial, method } = source,
    reads = new Map<string, Read>(),
    used = new Set<string>(wanted.exposes);
  const wrong = (what: string): never => {
    throw Error(
      `関数の書き場所が分からない ${what}（definition.ts の properties・methods に直接書くか、名前で渡す）`,
    );
  };
  /** 関数の本文。{ get(…){…} } の短い書き方は、関数の式へ直す。 */
  const take = (name: string, p: Node | undefined): string => {
    if (!p) return wrong(name);
    const f = p.value as Node;
    reads.set(name, readsOf(functionOf(f, top)));
    for (const n of namesOf(f)) used.add(n);
    const body = text.slice(f.start, f.end);
    return p.method
      ? `${JSON.stringify(name)}:${f.async ? "async " : ""}function${body}`
      : `${JSON.stringify(name)}:${body}`;
  };
  const { asking } = wanted,
    /** 宣言から加わり、本文を持たないもの。 */
    made = new Set<string>(
      asking
        ? Object.values(askingNames).filter((k) => !getter(k) && !method(k))
        : [],
    ),
    part = (name: string, key: string, p: Node | undefined) => {
      const code = take(`${name} の ${key}`, p),
        at = code.indexOf(":");
      return `${JSON.stringify(key)}${code.slice(at)}`;
    },
    /** 確認の宣言の中の関数。まとまりごとに一つの組にして書き出す。 */
    agreements = Object.entries(asking?.answers ?? {}).map(
      ([k, keys]) =>
        `${JSON.stringify(k)}:{${keys.map((x) => part(k, x, source.agreement(k, x))).join(",")}}`,
    ),
    guard = (["when", "args"] as const).flatMap((k) =>
      asking?.guard && (k === "args" ? asking.guard.args : !asking.guard.when)
        ? [part("guards", k, source.guard(k))]
        : [],
    ),
    purpose = asking?.through
      ? [
          part(
            asking.through.method,
            "purpose",
            source.purpose(asking.through.method),
          ),
        ]
      : [];
  const getters = wanted.getters.flatMap((k) =>
      made.has(k) ? [] : [take(k, getter(k))],
    ),
    initials = wanted.initials.map((k) => take(k, initial(k))),
    methods = wanted.methods.flatMap((k) =>
      made.has(k) ? [] : [take(k, method(k))],
    );
  if (asking) {
    const read = (key: AgreementKey) =>
      Object.keys(asking.answers).map((k) => reads.get(`${k} の ${key}`));
    if (asking.waits) {
      reads.set("lapsed", together(read("still"), ["request"]));
      reads.set(
        "settle",
        together(agreementKeys.flatMap(read), [
          "request",
          "setRequest",
          ...(asking.guard ? ["decideLeave"] : []),
          ...(read("still").some(Boolean) ? ["lapsed"] : []),
        ]),
      );
    }
    if (asking.guard) {
      const when = asking.guard.when;
      reads.set(
        "unsaved",
        together([reads.get("guards の when")], when ? [when] : []),
      );
      reads.set(
        "confirmLeave",
        together([reads.get("guards の args")], ["setRequest"]),
      );
    }
    if (asking.through) {
      const { method: name, pact } = asking.through,
        all = together(
          [reads.get(name)],
          ["leaving", "setLeaving", "supporters", "afterUpdate"],
          [pact],
        );
      reads.set(name, all);
      reads.set("decideLeave", all);
    }
  }
  if (
    ![
      getters,
      initials,
      methods,
      wanted.exposes,
      agreements,
      guard,
      purpose,
    ].some((x) => x.length)
  )
    return { reads, code: undefined };
  // 使う名前から、最上位の宣言をたどる。
  const keep = new Set<Node>();
  for (let more = true; more; ) {
    more = false;
    for (const s of top) {
      if (keep.has(s) || s === main || s.type === "ImportDeclaration") continue;
      const it = (s.type === "ExportNamedDeclaration" ? s.declaration : s) as
        | Node
        | undefined;
      const made =
        it?.type === "VariableDeclaration"
          ? (it.declarations as readonly Node[]).flatMap((x) => [
              ...namesOf(x.id),
            ])
          : it?.id
            ? [(it.id as Node).name as string]
            : [];
      if (!made.some((n) => used.has(n))) continue;
      keep.add(s);
      more = true;
      for (const n of namesOf(it)) used.add(n);
    }
  }
  const from = (source: string) => {
    if (!source.startsWith(".")) return source;
    const to = slash(relative(dirname(out), resolve(dirname(file), source)));
    return to.startsWith(".") ? to : `./${to}`;
  };
  const imports = top.flatMap((s) => {
    if (s.type !== "ImportDeclaration") return [];
    const names = (s.specifiers as readonly Node[]).filter((x) =>
      used.has((x.local as Node).name as string),
    );
    if (!names.length) return [];
    const whole = names.filter((x) => x.type !== "ImportSpecifier"),
      some = names.filter((x) => x.type === "ImportSpecifier"),
      source = JSON.stringify(from((s.source as Node).value as string)),
      kind = s.importKind === "type" ? "type " : "";
    return [
      ...whole.map(
        (x) => `import ${kind}${text.slice(x.start, x.end)} from ${source}`,
      ),
      ...(some.length
        ? [
            `import ${kind}{${some.map((x) => text.slice(x.start, x.end)).join(",")}} from ${source}`,
          ]
        : []),
    ];
  });
  return {
    reads,
    code:
      "// 生成物。design-system-builder が定義の関数を写す。手で変更しない。\n" +
      [
        ...imports,
        ...top
          .filter((s) => keep.has(s))
          .map((s) => text.slice(s.start, s.end)),
        ...(
          [
            ["getters", getters],
            ["initials", initials],
            ["methods", methods],
            ...(asking
              ? ([
                  ["agreements", agreements],
                  ["guard", guard],
                  ["through", purpose],
                ] as const)
              : []),
          ] as const
        ).map(([k, list]) => `export const ${k}={\n${list.join(",\n")}\n}`),
      ].join("\n") +
      "\n",
  };
}
