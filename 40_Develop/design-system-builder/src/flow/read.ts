/**
 * 処理の読み取り。
 *
 * @responsibility 定義の処理の本文を、上から一度だけ読み、「どの条件で、何が、どの値で起きるか」の並びへ直す。状態をたどらず、定義を実行しない。読めない書き方は、場所を付けて残す。
 * @trace ARCH-000003
 */
import { askingNames } from "../contracts/asking.ts";
import { setterOf } from "../contracts/composition.ts";
import { must } from "../contracts/must.ts";
import type { Subject } from "../contracts/placement.ts";
import {
  isEventType,
  shapeOf,
  specOf,
  type TypeName,
} from "../contracts/shape.ts";
import {
  and,
  prior,
  priorIn,
  confirmed,
  updated,
  choose,
  depends,
  fieldOf,
  hole,
  Known,
  keysOf,
  list,
  lit,
  make,
  member,
  not,
  others,
  nothing,
  object,
  or,
  placedHandle,
  placedIn,
  reduce,
  same,
  type Term,
  valued,
  forkOf,
  someIn,
  readsOf,
} from "./term.ts";
import { boundBy, isNode, type Node, type Source, topsOf } from "./source.ts";

/** 処理の中で起きる一つのこと。 */
export type Step = {
  /** 起きる条件。すべて成り立つとき。 */
  when: readonly Term[];
  kind: /** 外へ伝える通知。 */
    | "notice"
    /** 確認・知らせを出す。 */
    | "ask"
    /** 確かめてから行う処理を頼む。 */
    | "guarded"
    /** 状態を書く。 */
    | "write"
    /** 置いた部品の公開の処理を呼ぶ。 */
    | "call"
    /** 受け取った値の中にある処理を呼ぶ。 */
    | "invoke";
  /** 通知・確認・処理・状態の名前。 */
  name: string;
  args: readonly Term[];
  /** 呼ぶ処理を指す式。call と invoke だけが持つ。 */
  callee?: Term;
  /** 表示が替わった後に行うか。 */
  later: boolean;
  /** 通った処理の名前。 */
  through: readonly string[];
};
/** 一つの定義から読んだもの。 */
export type Reading = {
  /** 算出値の式。求められなければ undefined。 */
  getter: (name: string) => Term;
  /** 算出値の説明。 */
  noteOf: (name: string) => string | undefined;
  /** 状態の初めの値。 */
  initial: (name: string) => Term;
  /** 状態が取る値の全部。決まった値だけを書く状態のほかは undefined。 */
  range: (name: string) => readonly unknown[] | undefined;
  /** 処理で起きること。引数は arg で、宣言の順の名前を持つ。 */
  method: (name: string) => Method | undefined;
  /** 確認に同意した後に起きること。確認の引数は arg「確認」。宣言がなければ undefined。 */
  confirm: (
    name: string,
  ) => { must: readonly Term[]; steps: readonly Step[] } | undefined;
  /** 離れる前の確認を出す条件。 */
  unsaved: () => Term;
  /** 読めなかった所。 */
  unread: () => readonly string[];
};
type Method = { params: readonly string[]; steps: readonly Step[] };

type Binding = {
  term: Term;
  /** 本文の中で作った関数。 */
  local?: Node;
  /** 後で中が替わり得る。読むたびに、別の値とする。 */
  loose?: true;
};
type Names = Map<string, Binding>;
/** 途中で終わる道と、その条件。 */
type Exit = { by: "return" | "break" | "continue" | "throw"; when: Term[] };
/** いま読んでいる所。 */
type At = {
  through: readonly string[];
  later: boolean;
  /** 起きたことを足す先。同じ流れで動く処理が分け合い、待った後は、後で動く側へ替わる。 */
  line: Line;
};
type Line = {
  into: Step[];
  /** 待たずに呼んだ処理の、本文へ入ったときの条件の数。 */
  free?: number;
};

const node = (n: Node, k: string): Node => n[k] as Node,
  nodes = (n: Node, k: string): readonly Node[] =>
    (n[k] ?? []) as readonly Node[],
  named = (n: Node): string => n.name as string;
const wrapped =
  /^(?:TS(?:Satisfies|As|NonNull)|Parenthesized|Await|Chain)Expression$|^TSNonNull/;
/** 型だけの包みと、待つ・省ける呼出しの包みを外した式。source.ts の bare は、型と括弧だけを外す。 */
const bare = (n: Node | undefined): Node | undefined => {
  let at = n;
  while (at && wrapped.test(at.type))
    at = (at.argument ?? at.expression) as Node;
  return at;
};
type Function_ = Node & { body: Node };
const isFunction = (n: Node | undefined): n is Function_ =>
  !!n && /Function/.test(n.type);
/** 節が関数か。型を絞らず、関数でないときも節として読み続ける。 */
const opens = (n: Node): boolean => isFunction(n);
/** 名前だけの節か。 */
const isName = (n: Node | undefined): n is Node & { name: string } =>
  n?.type === "Identifier";
/** 項目の名前。宣言を引く source.ts の keyOf と違い、数の名前も文字で返す。 */
const keyOf = (p: Node): string | undefined =>
  p.computed
    ? undefined
    : String(node(p, "key").name ?? node(p, "key").value ?? "");
const insides = new WeakMap<object, readonly Node[]>();
/** 中の節。型は読まない。並びは、要素ごとに覚えた答えをつなぐ。呼ぶたびに作る並びでも、中を歩き直さない。 */
function inside(n: unknown): readonly Node[] {
  if (Array.isArray(n)) return n.flatMap(inside);
  if (!n || typeof n !== "object") return [];
  const known = insides.get(n);
  if (known) return known;
  const all: Node[] = [],
    into = (x: unknown): void => {
      if (Array.isArray(x)) {
        for (const y of x) into(y);
        return;
      }
      if (!isNode(x) || (/^TS/.test(x.type) && !wrapped.test(x.type))) return;
      all.push(x);
      for (const [k, v] of Object.entries(x))
        if (v && typeof v === "object" && k !== "typeAnnotation") into(v);
    };
  into(n);
  insides.set(n, all);
  return all;
}
/** 代入の先。宣言しない「for (a of …)」の a も含む。 */
function targetOf(x: Node): Node | undefined {
  if (/^(?:Assignment|Update)Expression$/.test(x.type))
    return bare((x.left ?? x.argument) as Node);
  const left = /^For(?:Of|In)Statement$/.test(x.type)
    ? (x.left as Node)
    : undefined;
  return left?.type === "VariableDeclaration" ? undefined : left;
}
/** 節が直に宣言する名前。var は、囲む関数のものなので数えない。 */
const declaredIn = (list: readonly Node[]): readonly string[] =>
  list.flatMap((s) =>
    s.type === "VariableDeclaration" && s.kind !== "var"
      ? nodes(s, "declarations").flatMap((d) => boundBy(node(d, "id")))
      : /^(?:Function|Class)Declaration$/.test(s.type)
        ? boundBy(node(s, "id"))
        : [],
  );
/**
 * 一つの関数の中で、同じ名前を別の所で宣言していれば、名前を分ける。
 * 読む側は、名前だけで値を引ける。outer は、本文の最上位の名前。
 */
function apart(top: readonly Node[], outer: ReadonlySet<string>): void {
  type Now = ReadonlyMap<string, string>;
  let used: Set<string> | undefined,
    count = 1;
  const within = (own: readonly string[], now: Now): Now => {
      const next = new Map(now);
      for (const k of own) {
        const taken = used?.has(k);
        if (taken) count += 1;
        next.set(k, taken ? `${k}（${count}）` : k);
        used?.add(k);
      }
      return next;
    },
    all = (list: unknown, now: Now): void => {
      for (const x of Array.isArray(list) ? list : [list]) walk(x, now);
    };
  function walk(n: unknown, now: Now): void {
    if (!isNode(n) || (/^TS/.test(n.type) && !wrapped.test(n.type))) return;
    if (n.type === "Identifier") {
      (n as unknown as { name: string }).name = now.get(named(n)) ?? named(n);
      return;
    }
    let inner = now;
    const first = opens(n) && !used;
    if (opens(n)) {
      const own = nodes(n, "params").flatMap(boundBy);
      // 関数の式に付けた名前は、その中だけで使え、外の同じ名前を隠す。
      const self = n.type === "FunctionExpression" && (n.id as Node | null);
      if (first) {
        // 外側の関数が受ける名前は、画面に示す名前でもあるので変えない。
        used = new Set(own);
        inner = new Map(own.map((k) => [k, k]));
        for (const k of outer) used.add(k);
      } else {
        if (self) {
          inner = within(boundBy(self), now);
          walk(self, inner);
        }
        inner = within(own, inner);
      }
      if (n.type === "FunctionDeclaration") walk(n.id, now);
      all(n.params, inner);
      walk(n.body, inner);
      if (first) used = undefined;
      return;
    }
    if (n.type === "BlockStatement")
      inner = within(declaredIn(nodes(n, "body")), now);
    else if (n.type === "SwitchStatement")
      inner = within(
        declaredIn(nodes(n, "cases").flatMap((c) => nodes(c, "consequent"))),
        now,
      );
    else if (n.type === "CatchClause")
      inner = within(boundBy(n.param as Node | undefined), now);
    else if (/^For/.test(n.type)) {
      const head = (n.init ?? n.left) as Node | undefined;
      if (head) inner = within(declaredIn([head]), now);
    }
    for (const [k, v] of Object.entries(n)) {
      if (!v || typeof v !== "object" || k === "label") continue;
      if (!n.computed && (k === "property" || k === "key")) continue;
      all(v, inner);
    }
  }
  all(top, new Map());
}
/** 節の中で読む・書く、外の名前。 */
type Mention = { name: string; at: Node; short: boolean };
function mentions(n: unknown, hidden: ReadonlySet<string>): Mention[] {
  if (Array.isArray(n)) return n.flatMap((x) => mentions(x, hidden));
  if (!isNode(n) || (/^TS/.test(n.type) && !wrapped.test(n.type))) return [];
  if (n.type === "Identifier")
    return hidden.has(named(n))
      ? []
      : [{ name: named(n), at: n, short: false }];
  const own = [
      ...(isFunction(n) ? nodes(n, "params").flatMap(boundBy) : []),
      ...(n.type === "BlockStatement"
        ? nodes(n, "body").flatMap((s) =>
            s.type === "VariableDeclaration"
              ? nodes(s, "declarations").flatMap((d) => boundBy(node(d, "id")))
              : s.type === "FunctionDeclaration"
                ? boundBy(node(s, "id"))
                : [],
          )
        : []),
      ...(n.type === "CatchClause" ? boundBy(n.param as Node | undefined) : []),
      ...(/^For/.test(n.type) && isNode(n.init ?? n.left)
        ? nodes((n.init ?? n.left) as Node, "declarations").flatMap((d) =>
            boundBy(node(d, "id")),
          )
        : []),
    ],
    inner = own.length ? new Set([...hidden, ...own]) : hidden;
  return Object.entries(n).flatMap(([k, v]) => {
    if (k === "typeAnnotation" || !v || typeof v !== "object") return [];
    if (n.type === "MemberExpression" && k === "property" && !n.computed)
      return [];
    if (n.type === "Property" && k === "key" && !n.computed) return [];
    return mentions(v, inner).map((x) =>
      n.type === "Property" && n.shorthand && k === "value"
        ? { ...x, short: true }
        : x,
    );
  });
}
const nowhere: ReadonlySet<string> = new Set();
/** 外の名前のうち、test に当たるものを使うか。all は n の中の節。当たる名前の節が一つもなければ、どこで隠れるかまでは調べない。 */
const refers = (
  n: unknown,
  all: readonly Node[],
  test: (x: Node & { name: string }) => boolean,
): boolean =>
  all.some((x) => isName(x) && test(x)) &&
  mentions(n, nowhere).some((x) => isName(x.at) && test(x.at));
/** 値の中を書き換える呼出し。 */
const changing =
  /^(?:add|append|clear|copyWithin|delete|fill|pop|push|reverse|set|shift|sort|splice|unshift|assign|defineProperty|defineProperties|deleteProperty|setPrototypeOf|set[A-Z]\w*)$/;
/** 同じ書き方でも、呼ぶたびに違う値を返す標準の処理。 */
const fresh = /^\??(?:exec|next|now|random|randomUUID|test)$/;
/** 一件ずつ関数へ渡す、並びの呼出し。 */
const rowwise =
  /^(?:map|filter|flatMap|find|findLast|findIndex|findLastIndex|some|every|forEach|sort|toSorted|reduce|reduceRight|then)$/;
/** 並び・文字などの値が、もともと持つ処理の名前か。定義が同じ名前の処理を作るかは、読む側が確かめる。 */
const builtIn = (name: string): boolean =>
  rowwise.test(name) ||
  [Array, String, Number, Set, Map, RegExp, Date].some(
    (x) => name in (x.prototype as object),
  );
/** 状態か、外から受けた値の中を読む式か。 */
const received = (t: Term): boolean => {
  let x: Term | undefined = t;
  while (x && /^(?:member|index|call|fallback)$/.test(x.op)) x = x.of[0];
  return !!x && /^(?:prop|state|get|item|arg)$/.test(x.op);
};
/** 渡した関数を、その場で呼ぶ、並びと文字の処理。 */
const atOnce =
  /^(?:map|filter|flatMap|find|findLast|findIndex|findLastIndex|some|every|forEach|sort|toSorted|reduce|reduceRight|from|replace|replaceAll)$/;
/** 渡した関数を呼ぶ、外の決まった処理。 */
const calling =
  /^(?:apply|construct|from|fromAsync|groupBy|parse|queueMicrotask|requestAnimationFrame|requestIdleCallback|setImmediate|setInterval|setTimeout|stringify)$/;
/** 渡した関数を、いまの処理を終えた後で必ず呼ぶもの。 */
const soon =
  /(?:^|\.)(?:finally|queueMicrotask|requestAnimationFrame|setImmediate|setTimeout|then)$/;
/** そのうち、渡した関数を二つ目の引数で受けるもの。 */
const calledSecond = /^(?:from|fromAsync|groupBy|parse|stringify)$/;
/** その場で呼ぶ処理のうち、渡した関数を二つ目の引数で受けるもの。 */
const actSecond = /^(?:from|replace|replaceAll)$/;
/** 標準の書き換えのうち、渡した一つ目の値を書き換えるもの。 */
const changingFirst =
  /^(?:assign|defineProperty|defineProperties|deleteProperty|set|setPrototypeOf)$/;
/** 決まった文字。式を挟んだ文字列は、決まらない。 */
const textIn = (raw: Node | undefined): string | undefined => {
  const x = bare(raw),
    one = x?.type === "TemplateLiteral" ? nodes(x, "quasis") : [],
    value =
      one.length === 1
        ? ((one[0] as Node).value as { cooked?: unknown }).cooked
        : x?.value;
  return typeof value === "string" ? value : undefined;
};
/** 読む項目の名前。a.b と a["b"] なら b。式で選ぶなら undefined。 */
const calledFrom = (n: Node | undefined): string | undefined => {
  if (n?.type !== "MemberExpression") return undefined;
  const key = bare(node(n, "property")) as Node;
  return n.computed ? textIn(key) : named(key);
};
/** 関数か、どちらを選んでも値になり得る式に関数を含むもの。 */
const chosenAct = (raw: Node | undefined): boolean => {
  const x = bare(raw);
  return x?.type === "ConditionalExpression"
    ? chosenAct(node(x, "consequent")) || chosenAct(node(x, "alternate"))
    : x?.type === "LogicalExpression"
      ? chosenAct(node(x, "left")) || chosenAct(node(x, "right"))
      : isFunction(x);
};
/** 標準と同じ名前で、定義が自分で作る処理の名前。 */
function namesakes(all: readonly Node[]): ReadonlySet<string> {
  const acts = new Map<string, Node | undefined>(
      all.flatMap((x) => {
        const f =
          x.type === "VariableDeclarator"
            ? bare(x.init as Node | undefined)
            : x;
        return x.type === "FunctionDeclaration" ||
          (x.type === "VariableDeclarator" && chosenAct(f))
          ? boundBy(node(x, "id")).map((k) => [k, f] as const)
          : [];
      }),
    ),
    // 補助の引数は、処理を渡す所があるときだけ、処理を指す。
    made = new Set([
      ...acts.keys(),
      ...all.flatMap((x) => {
        const to =
            x.type === "CallExpression" ? bare(node(x, "callee")) : undefined,
          f = isName(to) ? acts.get(named(to)) : undefined;
        return isFunction(f)
          ? nodes(x, "arguments").flatMap((y, i) =>
              chosenAct(y) || acts.has(named(bare(y) as Node))
                ? boundBy(nodes(f, "params")[i])
                : [],
            )
          : [];
      }),
    ]),
    act = (x: Node | undefined) =>
      chosenAct(x) || (isName(x) && made.has(named(x)));
  return new Set(
    all.flatMap((x) => {
      const to = targetOf(x),
        name = /^(?:Property|MethodDefinition|PropertyDefinition)$/.test(x.type)
          ? act(bare(x.value as Node | undefined))
            ? (keyOf(x) ?? textIn(node(x, "key")))
            : undefined
          : to
            ? act(bare(x.right as Node | undefined))
              ? calledFrom(to)
              : undefined
            : x.type === "CallExpression" &&
                calledFrom(bare(node(x, "callee"))) === "defineProperty"
              ? textIn(nodes(x, "arguments")[1])
              : undefined;
      return name !== undefined && builtIn(name) ? [name] : [];
    }),
  );
}
/** 関数でないと、書き方だけで分かる値。 */
const notAct = (raw: Node | undefined): boolean => {
  const x = bare(raw);
  return x?.type === "ConditionalExpression"
    ? notAct(node(x, "consequent")) && notAct(node(x, "alternate"))
    : x?.type === "LogicalExpression"
      ? notAct(node(x, "left")) && notAct(node(x, "right"))
      : /^(?:\w*Literal|(?:Array|Object|Binary|Unary|Update)Expression)$/.test(
          x?.type ?? "",
        );
};
/** 標準と同じ名前で、定義が自分で作る処理かもしれない名前。作り方を問わないため、namesakes より広い。 */
const perhapsOwn = (all: readonly Node[]): ReadonlySet<string> =>
  new Set(
    all.flatMap((x) => {
      const to = targetOf(x),
        name = /^(?:Property|MethodDefinition|PropertyDefinition)$/.test(x.type)
          ? notAct(x.value as Node | undefined)
            ? undefined
            : (keyOf(x) ?? textIn(node(x, "key")))
          : to && !notAct(x.right as Node | undefined)
            ? calledFrom(to)
            : undefined;
      return name !== undefined && builtIn(name) ? [name] : [];
    }),
  );
/** 標準の処理を、定義が別のものへ差し替える所。 */
const replacing = (x: Node): boolean => {
  const to = targetOf(x),
    callee = x.type === "CallExpression" ? bare(node(x, "callee")) : undefined,
    at =
      to?.type === "MemberExpression"
        ? to
        : changingFirst.test(calledFrom(callee) ?? "") &&
            writer.test(rootOf(callee) ?? "")
          ? nodes(x, "arguments")[0]
          : undefined;
  return (rootOf(at) ?? "") in globalThis;
};
/** 名前を書かなくても、読む・文字にする・くり返すだけで動く処理を決める式か。 */
const lively = (x: Node): boolean => {
  const quiet = /^(?:toString|toLocaleString|toJSON|valueOf)$/;
  if (/^(?:get|set)$/.test((x.kind as string | undefined) ?? "")) return true;
  if (/^(?:Property|MethodDefinition)$/.test(x.type))
    return quiet.test(keyOf(x) ?? "") && holdsAct(bare(x.value as Node));
  const to = targetOf(x);
  if (to?.type === "MemberExpression" && quiet.test(calledFrom(to) ?? ""))
    return true;
  if (x.type !== "CallExpression") return false;
  const callee = bare(node(x, "callee")),
    name = calledFrom(callee) ?? "",
    args = nodes(x, "arguments");
  if (/^__define[GS]etter__$/.test(name)) return true;
  // 項目の決め方に get か set があるか、決め方が書かれていない。
  const how = args[name === "defineProperty" ? 2 : 1];
  return (
    args.some((y) =>
      inside(y).some(
        (z) =>
          z.type === "Property" &&
          /^(?:get|set)$/.test(keyOf(z) ?? "") &&
          isFunction(bare(z.value as Node)),
      ),
    ) ||
    (!!how &&
      (/^define(?:Property|Properties)$/.test(name) ||
        (name === "create" && writer.test(rootOf(callee) ?? ""))) &&
      !/^(?:Object|Literal|Template)/.test(bare(how)?.type ?? ""))
  );
};
/** 読み方や、くり返し方を差し替える、外の決まった名前。 */
const strange = /^(?:Proxy|Symbol)$/;
/** 標準の書き換える処理を持つ、外の決まった名前。 */
const writer = /^(?:Object|Reflect|globalThis)$/;
/** 標準の書き換える処理を、呼ばずに値として使うか。 */
function lends(top: readonly Node[], all: readonly Node[]): boolean {
  const direct = new Set<Node | undefined>(),
    /** 項目を読む元としてだけ使う名前。 */
    read = new Set<Node | undefined>();
  for (const x of all) {
    if (x.type === "CallExpression") direct.add(bare(node(x, "callee")));
    if (x.type === "MemberExpression") read.add(bare(node(x, "object")));
  }
  return (
    all.some((x) => {
      if (x.type === "ObjectPattern")
        return nodes(x, "properties").some(
          (y) =>
            y.type === "Property" &&
            // 状態を書く処理（setX）は、標準の処理ではない。
            (y.computed || /^(?!set[A-Z])/.test(keyOf(y) ?? "")) &&
            (y.computed || changing.test(keyOf(y) ?? "")),
        );
      if (x.type !== "MemberExpression" || direct.has(x)) return false;
      const name = calledFrom(x);
      return name === undefined
        ? (rootOf(x) ?? "") in globalThis
        : changing.test(name);
    }) ||
    // Object そのものを、別の名前や値として渡す。
    refers(top, all, (x) => writer.test(x.name) && !read.has(x))
  );
}
/** 式の根の名前。a.b.c なら a。 */
const rootOf = (n: Node | undefined): string | undefined => {
  let at = bare(n);
  while (at?.type === "MemberExpression") at = bare(node(at, "object"));
  return at?.type === "Identifier" ? named(at) : undefined;
};
/** 処理を入れた組か。 */
const packs = (x: Node | undefined): boolean =>
  x?.type === "ObjectExpression" &&
  nodes(x, "properties").some(
    (y) => y.type !== "Property" || holdsAct(bare(y.value as Node)),
  );
/** 項目の値が、処理か、処理を指し得る名前か。 */
const holdsAct = (x: Node | undefined): boolean =>
  isFunction(x) ||
  (!!x && !/^(?:Literal|TemplateLiteral|ArrayExpression)$/.test(x.type));
/** 渡した値を、文字・数・真偽として読むだけの、外の決まった名前。文字にするときに動く処理は、別に見分ける。 */
const converting =
  /^(?:BigInt|Boolean|Intl|Math|Number|String|decodeURI(?:Component)?|encodeURI(?:Component)?|isFinite|isNaN|parseFloat|parseInt)$/;
/** 名前で呼ぶ処理の本文と、呼ぶ側が渡す最初の引数の位置。 */
type Called = (name: string) => { f: Node; from: number } | undefined;
/** 本文の外側について、書き換えを調べるのに要ること。 */
type Around = {
  called: Called;
  /** 定義が受け取る名前か。通知や置いた部品は、渡した値を書き換えない。 */
  given: (name: string) => boolean;
  /** 一つ目の引数で、定義の値を受ける関数か。補助と、中で作る関数の引数は、名前が同じでも別のもの。 */
  mine: (f: Node) => boolean;
  /** 渡した値を書き換えないと決まっている、宣言の部品の名前か。 */
  plain: (name: string) => boolean;
  /** 値として渡され、どこで呼ぶかが分からない処理。 */
  handed: () => readonly Node[];
  /** 標準の書き換える処理を、値として使う所があるか。 */
  lent: () => boolean;
  /** 標準の処理の名前か。 */
  standard: (name: string) => boolean;
  /** 最上位の、中に処理を入れた組か。 */
  boxed: (name: string | undefined) => boolean;
  /** 最上位で、その名前に、処理を入れた組を宣言しているか。 */
  topPack: (name: string) => boolean;
  /** 最上位の名前のつながり。 */
  links: readonly Link[];
};
/** 本文で直に書き換える名前。代入・消去・中を書き換える標準の処理の、対象の根の名前。 */
function rewritten(n: unknown): ReadonlySet<string> {
  const roots = (x: Node | undefined): readonly string[] => {
    const root = x && rootOf(x);
    return root ? [root] : [];
  };
  return new Set(
    inside(n).flatMap((x) => {
      const to = targetOf(x);
      if (to)
        return [
          ...boundBy(to),
          ...roots(to),
          ...inside(to).flatMap((y) =>
            y.type === "MemberExpression" ? roots(y) : [],
          ),
        ];
      if (x.type === "UnaryExpression" && x.operator === "delete")
        return roots(node(x, "argument"));
      const callee =
        x.type === "CallExpression" ? bare(node(x, "callee")) : undefined;
      if (
        callee?.type !== "MemberExpression" ||
        callee.computed ||
        !changing.test(named(node(callee, "property")))
      )
        return [];
      return roots(
        /^(?:Object|Reflect)$/.test(rootOf(callee) ?? "")
          ? nodes(x, "arguments")[0]
          : callee,
      );
    }),
  );
}
/** 引数の名前によらず、this か arguments で値を受ける関数か。 */
const takesHidden = (f: Node): boolean =>
  inside(f).some(
    (x) =>
      x.type === "ThisExpression" ||
      (x.type === "Identifier" && named(x) === "arguments"),
  );
/** 処理ごとの答えを覚える。互いに呼び合う処理は、増えなくなるまで求め直す。 */
function changesBy(around: Around): (f: Node) => ReadonlySet<string> {
  const found = new Map<Node, ReadonlySet<string>>(),
    sure = new Set<Node>();
  let round: Set<Node> | undefined,
    grew = false;
  const go = (f: Node): ReadonlySet<string> => {
    if (!sure.has(f) && !round?.has(f)) {
      round?.add(f);
      const made = changedIn(f, around, go);
      if (made.size > (found.get(f)?.size ?? 0)) {
        found.set(f, made);
        grew = true;
      }
    }
    return found.get(f) ?? nowhere;
  };
  return (f) => {
    if (!sure.has(f)) {
      do {
        round = new Set();
        grew = false;
        go(f);
      } while (grew);
      for (const x of round) sure.add(x);
      round = undefined;
    }
    return found.get(f) ?? nowhere;
  };
}
/** 値として渡される処理。名前で直に呼ぶだけのものと、標準の処理がその場で一件ずつ渡すものは含めない。 */
function handedIn(
  all: readonly Node[],
  standard: (name: string) => boolean,
): readonly Node[] {
  const direct = new Set<Node | undefined>(),
    owners = new Map<Node, readonly string[]>();
  for (const x of all) {
    if (x.type === "VariableDeclarator")
      owners.set(
        bare(x.init as Node | undefined) as Node,
        boundBy(node(x, "id")),
      );
    if (x.type === "FunctionDeclaration") owners.set(x, boundBy(node(x, "id")));
    // 宣言の名前と、項目の名前は、値として使ったものではない。
    if (/^(?:VariableDeclarator|FunctionDeclaration)$/.test(x.type))
      direct.add(node(x, "id"));
    if (x.type === "MemberExpression" && !x.computed)
      direct.add(node(x, "property"));
    if (x.type === "Property" && !x.computed && !x.shorthand)
      direct.add(node(x, "key"));
    if (x.type !== "CallExpression") continue;
    const callee = bare(node(x, "callee"));
    direct.add(callee);
    if (
      callee?.type === "MemberExpression" &&
      rowwise.test(named(node(callee, "property"))) &&
      standard(named(node(callee, "property")))
    )
      for (const y of nodes(x, "arguments"))
        if (isFunction(bare(y))) direct.add(bare(y));
  }
  const used = new Set(
    all.flatMap((x) =>
      x.type === "Identifier" && !direct.has(x) ? [named(x)] : [],
    ),
  );
  return all.filter(
    (x) =>
      isFunction(x) &&
      !direct.has(x) &&
      (owners.get(x)?.some((k) => used.has(k)) ?? true),
  );
}
/** 節の中で、値の中を書き換えられる名前。同じ値を指す別の名前と、書き換える処理へ渡した名前も含む。 */
function changedIn(
  n: unknown,
  {
    called,
    given,
    mine,
    plain,
    handed,
    lent,
    standard,
    boxed,
    topPack,
    links: outer,
  }: Around,
  /** 呼ぶ処理の、同じ答え。 */
  changedOf: (f: Node) => ReadonlySet<string>,
): ReadonlySet<string> {
  const found = new Set<string>(),
    /** 中に入れたものまで書き換えられる名前。 */
    deep = new Set<string>(),
    /** whole は、中のどこまで書き換えるかが分からないとき。 */
    add = (x: Node | undefined, whole = false) => {
      const name = rootOf(x),
        inner = whole || bare(x)?.type === "MemberExpression";
      // 呼出しの結果の中を書き換えたら、結果が指し得る値の中が替わる。
      const { from, holds } =
        name || !x ? { from: name ? [name] : [], holds: [] } : aliasIn(x);
      for (const k of from) {
        found.add(k);
        if (inner || !name) deep.add(k);
      }
      // 作り直した並びを並べ替えても、中の一件は替わらない。
      if (inner)
        for (const k of holds) {
          found.add(k);
          deep.add(k);
        }
    },
    all = inside(n),
    /** 節の中で作る処理。 */
    own = new Map<string, Node>(),
    /** 宣言した名前 → 初めの値。 */
    values = new Map<string, Node>(),
    /** 定義が受け取るものに、別の名前を付けたもの。 */
    renamed = new Set<string>(),
    params = new Set<string>(),
    /** 後から別の値になり得る名前。 */
    replaced = new Set<string>(),
    /** ここで宣言した名前 → 処理を入れた組を指すか。 */
    packed = new Map<string, boolean>(),
    /** 処理を入れた組と決まっている名前か。別の処理が作る、同じ名前の組とは取り違えない。 */
    surely = (k: string | undefined) =>
      k !== undefined &&
      !params.has(k) &&
      !replaced.has(k) &&
      (packed.get(k) ?? topPack(k)),
    /** 定義が受け取ったものだけを指す式か。条件で選んだものや、それを返す処理の結果も含む。 */
    trusted = (raw: Node | undefined): boolean => {
      const x = bare(raw);
      if (!x) return false;
      // たどる途中で戻って来たものは、受け取ったものとしない。
      if (!sure.has(x)) {
        sure.set(x, false);
        sure.set(x, only(x));
      }
      return !!sure.get(x);
    },
    sure = new Map<Node, boolean>(),
    only = (x: Node): boolean => {
      const on = trusted;
      switch (x.type) {
        case "Identifier": {
          const k = named(x);
          if (params.has(k) || replaced.has(k)) return false;
          return values.has(k) ? on(values.get(k)) : given(k) || renamed.has(k);
        }
        case "MemberExpression":
          return on(node(x, "object"));
        case "ConditionalExpression":
          return on(node(x, "consequent")) && on(node(x, "alternate"));
        case "LogicalExpression":
          return on(node(x, "left")) && on(node(x, "right"));
        case "CallExpression": {
          const to = bare(node(x, "callee")),
            f = isFunction(to)
              ? to
              : to?.type === "Identifier"
                ? own.get(named(to))
                : undefined;
          if (!f) return on(to);
          const body = f.body as Node,
            all = body.type === "BlockStatement" ? returned(body) : [body];
          return all.length > 0 && all.every(on);
        }
        default:
          return false;
      }
    },
    spoils = (f: Node): boolean => {
      const changed = changedOf(f);
      return (
        takesHidden(f) ||
        nodes(f, "params")
          .flatMap(boundBy)
          .some((k) => changed.has(k))
      );
    },
    resolved = (f: Node | undefined): ReturnType<Called> => {
      if (isFunction(f)) return { f, from: 0 };
      if (f?.type !== "Identifier") return undefined;
      // 引数と、後から替わる名前は、どの処理かが決まらない。
      if (params.has(named(f)) || replaced.has(named(f))) return undefined;
      const inner = own.get(named(f));
      return inner ? { f: inner, from: 0 } : called(named(f));
    },
    global = (name: string) =>
      !params.has(name) &&
      !values.has(name) &&
      !called(name) &&
      name in globalThis,
    taint = (list: readonly Node[]) => {
      for (const y of list)
        add(y.type === "SpreadElement" ? node(y, "argument") : y, true);
    },
    /** 引数を書き換える処理を、渡しているか。 */
    acting = (raw: Node): boolean => {
      const x = bare(raw),
        act = resolved(x);
      if (act) return spoils(act.f);
      return (
        x?.type === "Identifier" &&
        (params.has(named(x)) || replaced.has(named(x))) &&
        risky()
      );
    },
    passed: Link[] = [];
  for (const x of all) {
    if (isFunction(x))
      for (const [i, p] of nodes(x, "params").entries()) {
        for (const k of boundBy(p)) params.add(k);
        if (p.type !== "ObjectPattern" || i || !mine(x)) continue;
        for (const y of nodes(p, "properties")) {
          const key = y.type === "Property" ? keyOf(y) : undefined;
          if (key !== undefined && given(key))
            for (const k of boundBy(node(y, "value"))) renamed.add(k);
        }
      }
    if (x.type === "VariableDeclarator" || x.type === "FunctionDeclaration") {
      const f = x.init ? bare(x.init as Node) : x;
      for (const k of boundBy(node(x, "id"))) {
        packed.set(k, isName(node(x, "id")) && packs(f));
        if (isFunction(f)) own.set(k, f);
        if (x.init) values.set(k, x.init as Node);
      }
    }
    if (x.type === "AssignmentExpression")
      for (const k of boundBy(targetOf(x))) replaced.add(k);
    if (x.type === "AssignmentPattern")
      for (const k of boundBy(node(x, "left"))) replaced.add(k);
  }
  for (const k of renamed) params.delete(k);
  let spoiled: boolean | undefined;
  /** 受けた値を書き換える処理が、渡されているか。なければ、相手の分からない呼出しも値を書き換えない。 */
  const risky = (): boolean => {
    spoiled ??= lent() || handed().some(spoils);
    return spoiled;
  };
  for (const x of all) {
    const to = targetOf(x);
    // 受ける形の中の項目も、書き換える先になる。
    for (const y of to ? inside(to) : [])
      if (y.type === "MemberExpression") add(y);
    if (x.type === "UnaryExpression" && x.operator === "delete")
      add(node(x, "argument"));
    if (!/^(?:Call|New)Expression$/.test(x.type)) continue;
    const callee = bare(node(x, "callee")),
      args = nodes(x, "arguments"),
      known = resolved(callee);
    if (known) {
      if (takesHidden(known.f)) taint(args);
      const changed = changedOf(known.f),
        spread = args.some((y) => y.type === "SpreadElement");
      for (const [i, p] of nodes(known.f, "params")
        .slice(known.from)
        .entries()) {
        const names = boundBy(p),
          given_ =
            spread || p.type === "RestElement"
              ? args.slice(spread ? 0 : i)
              : args.slice(i, i + 1);
        if (names.some((k) => changed.has(k))) taint(given_);
        if (known.from) continue;
        for (const y of given_) {
          const { from, holds } = aliasIn(
            y.type === "SpreadElement" ? node(y, "argument") : y,
          );
          passed.push({ names, from, holds });
        }
      }
      continue;
    }
    // 相手の分からない呼出しは、書き換えないと分かるもののほかは、渡した値を書き換え得るとする。
    const root = rootOf(callee),
      name = calledFrom(callee);
    if (name !== undefined && changing.test(name)) {
      // Object.assign(x, …) は、渡した一つ目を書き換える。Object に別の名前を付けても同じである。
      if (changingFirst.test(name)) add(args[0]);
      if (!/^(?:Object|Reflect)$/.test(root ?? ""))
        add(node(callee as Node, "object"));
      if (!boxed(root) && name !== "sort") continue;
    }
    // 名前を式で選ぶ呼出しは、どの処理かが決まらない。処理を入れた組から直に選ぶなら、標準の処理ではない。
    if (
      callee?.type === "MemberExpression" &&
      name === undefined &&
      !trusted(callee) &&
      (!surely(root) ||
        bare(node(callee, "object"))?.type === "MemberExpression")
    ) {
      add(node(callee, "object"), true);
      taint(args);
      continue;
    }
    if (name !== undefined && /^(?:call|apply|bind)$/.test(name)) {
      taint(args);
      continue;
    }
    if (
      root !== undefined &&
      (global(root) || (plain(root) && !params.has(root) && !values.has(root)))
    ) {
      // 文字と数へ替えるだけの処理は、渡した値を呼ばず、書き換えない。
      if (converting.test(root)) continue;
      // 渡した処理が、ほかに渡した値を受けて書き換えることがある。別名や条件で選んだ処理は、どれかが分からない。
      const by = name ?? root,
        act = calling.test(by)
          ? bare(args[calledSecond.test(by) ? 1 : 0])
          : undefined;
      if (
        args.some(acting) ||
        // 広げて渡すと、どれが処理かが分からない。
        (calling.test(by) &&
          args.some((x) => x.type === "SpreadElement") &&
          risky()) ||
        (act &&
          !resolved(act) &&
          (isName(act) ||
            /^(?:Member|Conditional|Logical|Call)Expression$/.test(act.type)) &&
          !trusted(act) &&
          !(isName(act) && global(named(act))) &&
          risky())
      )
        taint(args);
      continue;
    }
    if (name !== undefined && standard(name) && !boxed(root)) {
      // 一件ずつ渡す先が、名前や式で書いた処理のとき。
      if (!rowwise.test(name)) continue;
      const [to] = args.map(bare),
        act = resolved(to);
      if (
        act
          ? isFunction(to)
            ? takesHidden(to)
            : spoils(act.f)
          : to &&
            !trusted(to) &&
            !(to.type === "Identifier" && global(named(to))) &&
            risky()
      ) {
        add(node(callee as Node, "object"), true);
        taint(args.slice(1));
      }
      continue;
    }
    if (trusted(callee)) continue;
    if (!risky()) continue;
    taint(args);
    // 組から呼ぶ処理は、this で組そのものを受ける。
    if (callee?.type === "MemberExpression" && boxed(root))
      add(node(callee, "object"), true);
  }
  if (!found.size) return found;
  /** 同じ値を指す名前と、並び・組に入れたもの。 */
  const links = [...all.flatMap(linksOf), ...passed, ...outer];
  for (let more = true; more; ) {
    const size = found.size + deep.size;
    for (const { names, from, holds } of links) {
      // 一件の中を書き換えたら、どこまでが同じ値かを細かく追わず、つながる名前の全部を書き換わり得るとする。
      if ([...names, ...from, ...holds].some((x) => deep.has(x)))
        for (const x of [...names, ...from, ...holds]) {
          found.add(x);
          deep.add(x);
        }
      if (names.some((x) => found.has(x))) for (const x of from) found.add(x);
      if ([...from, ...holds].some((x) => found.has(x)))
        for (const x of names) {
          found.add(x);
          // 中に入れたものが替わったら、同じものを別の名前で入れていることもある。
          if (from.some((y) => deep.has(y)) || holds.some((y) => found.has(y)))
            deep.add(x);
        }
    }
    more = found.size + deep.size > size;
  }
  return found;
}
type Link = {
  names: readonly string[];
  /** 同じ値を指し得る名前。 */
  from: readonly string[];
  /** 中に入れた値の名前。 */
  holds: readonly string[];
};
/** 宣言・代入・並びへの追加で、同じ値を指すようになる名前。 */
function linksOf(x: Node): readonly Link[] {
  const link = (to: Node | undefined, value: Node | undefined): Link[] => {
    if (!to || !value) return [];
    const root = to.type === "MemberExpression" ? rootOf(to) : undefined,
      names = root ? [root] : boundBy(to),
      { from, holds } = aliasIn(value);
    return names.length && from.length + holds.length
      ? [
          root
            ? { names, from: [], holds: [...from, ...holds] }
            : { names, from, holds },
        ]
      : [];
  };
  // 値を渡さなければ、既定値を受ける。
  if (x.type === "AssignmentPattern")
    return link(node(x, "left"), node(x, "right"));
  if (x.type === "FunctionDeclaration") return link(node(x, "id"), x);
  if (x.type === "VariableDeclarator")
    return link(node(x, "id"), x.init as Node | undefined);
  if (x.type === "AssignmentExpression")
    return link(targetOf(x), node(x, "right"));
  if (/^For(?:Of|In)Statement$/.test(x.type)) {
    const left = node(x, "left"),
      to =
        left.type === "VariableDeclaration"
          ? node(nodes(left, "declarations")[0] as Node, "id")
          : left;
    return itemsOf(node(x, "right"), boundBy(to));
  }
  const callee =
    x.type === "CallExpression" ? bare(node(x, "callee")) : undefined;
  if (callee?.type !== "MemberExpression") return [];
  const root = rootOf(callee);
  return nodes(x, "arguments").flatMap((y): readonly Link[] => {
    // 並びの処理へ渡した関数は、並びの一件を受ける。
    if (isFunction(y)) {
      const [first, ...rest] = nodes(y, "params"),
        list = node(callee, "object");
      // まとめる処理の一つ目の引数は、初めの値か、前の回に返した値を受ける。
      if (
        first &&
        !callee.computed &&
        /^reduce(?:Right)?$/.test(named(node(callee, "property")))
      ) {
        const start = nodes(x, "arguments")[1],
          names = boundBy(first),
          back = aliasIn(y).holds;
        return [
          ...itemsOf(list, (start ? rest : [first, ...rest]).flatMap(boundBy)),
          ...(start ? [{ names, ...aliasIn(start) }] : []),
          ...(back.length ? [{ names, from: back, holds: back }] : []),
        ];
      }
      return itemsOf(list, [first, ...rest].flatMap(boundBy));
    }
    const { from, holds } = aliasIn(y);
    return root &&
      !callee.computed &&
      /^(?:push|unshift|add|set|splice|fill)$/.test(
        named(node(callee, "property")),
      )
      ? [{ names: [root], from: [], holds: [...from, ...holds] }]
      : [];
  });
}
/** 並びの一件を受けた名前。一件を書き換えると、並びの中も、並べた元の値も変わる。 */
function itemsOf(list: Node, names: readonly string[]): readonly Link[] {
  const { from, holds } = aliasIn(list);
  return names.length
    ? [
        ...from.map((x) => ({ names: [x], from: [], holds: names })),
        ...(holds.length ? [{ names, from: holds, holds: [] }] : []),
      ]
    : [];
}
/** 文字・数・真偽だけを返す、標準の処理。 */
const plainly =
  /^(?:charAt|endsWith|every|findIndex|findLastIndex|has|includes|indexOf|join|lastIndexOf|localeCompare|normalize|padEnd|padStart|repeat|replace|replaceAll|some|split|startsWith|stringify|test|to(?:Fixed|LowerCase|String|UpperCase)|trim|trimEnd|trimStart)$/;
/** 並び・組を作り直して返す、標準の処理。 */
const copying =
  /^(?:concat|entries|filter|flat|flatMap|from|fromEntries|map|of|slice|toReversed|toSorted|toSpliced|values|with)$/;
/** 関数が自分で返す値。中で作る関数の返す値は、含めない。 */
function returned(n: unknown): readonly (Node | undefined)[] {
  if (Array.isArray(n)) return n.flatMap(returned);
  if (!isNode(n) || /Function|^TS/.test(n.type)) return [];
  return n.type === "ReturnStatement"
    ? [node(n, "argument")]
    : Object.values(n).flatMap((x) =>
        x && typeof x === "object" ? returned(x) : [],
      );
}
/** 値が指す名前と、値の中に入る名前。 */
function aliasIn(raw: Node): Omit<Link, "names"> {
  const n = bare(raw),
    many = (list: readonly (Node | undefined)[]): Omit<Link, "names"> => {
      const all = list.flatMap((x) => (x ? [aliasIn(x)] : []));
      return {
        from: all.flatMap((x) => x.from),
        holds: all.flatMap((x) => x.holds),
      };
    };
  // 関数は、返す値を持つものとして扱う。呼んだ結果は、そのどれでもあり得る。
  if (n && /Function/.test(n.type)) {
    const { from, holds } = many(
      n.body && (n.body as Node).type !== "BlockStatement"
        ? [n.body as Node]
        : returned(n.body as Node),
    );
    return { from: [], holds: [...from, ...holds] };
  }
  switch (n?.type) {
    case "ConditionalExpression":
      return many([node(n, "consequent"), node(n, "alternate")]);
    case "LogicalExpression":
      return many([node(n, "left"), node(n, "right")]);
    case "ArrayExpression":
    case "ObjectExpression": {
      const { from, holds } = many(
        nodes(n, n.type === "ArrayExpression" ? "elements" : "properties").map(
          (x) => x && ((x.argument ?? x.value ?? x) as Node),
        ),
      );
      return { from: [], holds: [...from, ...holds] };
    }
    case "AwaitExpression":
      return aliasIn(node(n, "argument"));
    case "AssignmentExpression":
      return aliasIn(node(n, "right"));
    case "SequenceExpression":
      return many(nodes(n, "expressions").slice(-1));
    case "MemberExpression":
      if (!rootOf(n)) return aliasIn(node(n, "object"));
      break;
    case "CallExpression":
    case "NewExpression": {
      const callee = bare(node(n, "callee"));
      if (
        /^(?:String|Number|Boolean|structuredClone)$/.test(rootOf(callee) ?? "")
      )
        break;
      if (
        callee?.type === "MemberExpression" &&
        !callee.computed &&
        plainly.test(named(node(callee, "property")))
      )
        break;
      // 何を返すかは、呼ぶ処理による。受けたもののどれでも指し得て、中にも入り得る。
      const { from, holds } = many([
          callee?.type === "MemberExpression" ? node(callee, "object") : callee,
          ...nodes(n, "arguments").map((x) =>
            x.type === "SpreadElement" ? node(x, "argument") : x,
          ),
        ]),
        all = [...from, ...holds];
      // 作り直した並びは、元の並びとは別の値で、同じ一件を持つ。
      return {
        from:
          callee?.type === "MemberExpression" &&
          !callee.computed &&
          copying.test(named(node(callee, "property")))
            ? []
            : all,
        holds: all,
      };
    }
  }
  const root = n && rootOf(n);
  return { from: root ? [root] : [], holds: [] };
}
/** 値を一つに決めない、本文の変数。中を書き換えるもの（changed）と、内側の関数が後で読むのに書き直すもの（written）。 */
type Loose = ReadonlyMap<string, "changed" | "written">;
function looseIn(f: Node, changed: ReadonlySet<string>): Loose {
  const loose = new Map<string, "changed" | "written">(
      [...changed].map((k) => [k, "changed"]),
    ),
    all = inside(f.body),
    written = new Set(all.flatMap((x) => boundBy(targetOf(x))));
  if (written.size)
    for (const x of all)
      if (isFunction(x))
        for (const m of mentions(x, nowhere))
          if (written.has(m.name)) loose.set(m.name, "written");
  return loose;
}

/** 一つの処理を読む間に中へ入る呼出しの数と、一つの値を求める間に開く関数の数の上限。二度ずつ呼ぶ処理の鎖で止まらないようにする。 */
const most = 2_000;
const firm: Loose = new Map();
let readings = 0;
/** 定義を一つ読む。 */
export function readingOf(source: Source, subject: Subject): Reading {
  const { text } = source,
    unread = new Set<string>(),
    inputs = subject.inputs ?? {},
    states = subject.states ?? {},
    computed = subject.computed ?? {},
    methods = subject.methods ?? {},
    notices = new Set(
      Object.entries(inputs).flatMap(([k, x]) =>
        isEventType(specOf(x).type) ? [k] : [],
      ),
    ),
    /** 置く側が渡さなくてもよい通知。 */
    optional = new Set(
      [...notices].filter((k) => specOf(must(inputs[k])).type === "event?"),
    ),
    setters = new Map(Object.keys(states).map((k) => [setterOf(k), k])),
    /** 確認を出す処理を受け取るか。確認の宣言がなければ、ask は定義が付けた名前になる。 */
    asks = !!subject.asking?.waits,
    /** 処理だけが受け取る名前。 */
    isMethod = (k: string) =>
      Object.hasOwn(methods, k) ||
      notices.has(k) ||
      setters.has(k) ||
      k === "afterUpdate" ||
      (k === "ask" && asks);
  readings += 1;
  const own = `v${readings}`;
  /** いま読む処理に、追わない書き方があった。何が起きるかを、確定と示さない。 */
  let doubted = false;
  const doubt = (why: string): void => {
    unread.add(why);
    doubted = true;
  };
  const said = (n: Node) =>
    text.slice(n.start, n.end).replace(/\s+/g, " ").slice(0, 60);

  // 本文の最上位の宣言
  const tops = new Map<string, Node>();
  for (const [k, v] of topsOf(source.top)) tops.set(k, bare(v) as Node);
  /** 定義の中のすべての節。名前を分けた（apart）後も節は同じなので、どの検査も使う。名前から求めた答えは、求めた時のもので、使い回さない。 */
  const flat = inside(source.top);
  /** 後から別の値になり得る、最上位の名前。 */
  const swapped = new Set(
    flat.flatMap((x) => boundBy(targetOf(x))).filter((k) => tops.has(k)),
  );
  /** 読むだけで動く処理を、中に持つか使う最上位の名前。 */
  const alive = new Set<string>(),
    // ほとんどの定義は一つも持たない。文ごとに探さない。
    some =
      flat.some(lively) ||
      refers(source.top, flat, (x) => strange.test(x.name)),
    isAlive = (n: unknown): boolean => {
      if (!some) return false;
      const all = inside(n);
      return (
        all.some(lively) ||
        refers(n, all, (x) => strange.test(x.name) || alive.has(x.name))
      );
    };
  const classes = source.top.flatMap((s) => {
    const d = (s.type === "ExportNamedDeclaration" ? s.declaration : s) as
      | Node
      | undefined;
    return d?.type === "ClassDeclaration" ? [[named(node(d, "id")), d]] : [];
  }) as readonly (readonly [string, Node])[];
  for (let before = -1; before < alive.size; ) {
    before = alive.size;
    for (const [k, x] of [...tops, ...classes]) if (isAlive(x)) alive.add(k);
  }
  const called: Called = (name) => {
    if (swapped.has(name)) return undefined;
    const f = tops.get(name);
    if (isFunction(f)) return { f, from: 0 };
    const m = Object.hasOwn(methods, name) ? runOf(name) : undefined;
    return m && { f: m, from: 1 };
  };
  let handed_: readonly Node[] | undefined, lent_: boolean | undefined;
  /** 処理を入れた組は、標準の処理と同じ名前で呼ぶことがある。 */
  const boxes = new Set(
      flat.flatMap((d) => {
        const x =
          d.type === "VariableDeclarator"
            ? bare(d.init as Node | undefined)
            : undefined;
        return packs(x) ? boundBy(node(d, "id")) : [];
      }),
    ),
    boxed = (k: string | undefined) =>
      k !== undefined && boxes.has(k.replace(/（\d+）$/, ""));
  const own_names = namesakes(flat),
    standard = (name: string) => builtIn(name) && !own_names.has(name),
    // 失敗し得るかは、自分で作ったかもしれないものまで疑う。
    homemade = new Set([...own_names, ...perhapsOwn(flat)]),
    trusty = (name: string) => builtIn(name) && !homemade.has(name),
    /** 渡した関数を、その場で呼ぶ標準の処理か。 */
    rows_ = (name: string) => atOnce.test(name) && !homemade.has(name),
    /** 標準の処理の中身が、書いてあるとおりとは限らない。 */
    patched = flat.some(replacing);
  const handed = (): readonly Node[] => {
    handed_ ??= handedIn(flat, standard);
    return handed_;
  };
  /** 定義が直に持つ関数。名前で渡した、最上位の関数も含む。 */
  const owned = new Set<Node>(),
    own_ = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(own_);
      if (!isNode(x)) return;
      if (isFunction(x)) owned.add(x);
      else {
        const f =
          x.type === "Property" && isName(bare(node(x, "value")))
            ? source.functionOf(node(x, "value"))
            : undefined;
        if (isFunction(f)) owned.add(f);
        for (const y of Object.values(x))
          if (y && typeof y === "object") own_(y);
      }
    };
  own_(source.functionOf(source.main?.declaration as Node | undefined));
  /** 宣言に使う部品。どれも、渡した値を読むだけである。 */
  const pure = new Set(
    source.top.flatMap((s) =>
      s.type === "ImportDeclaration" &&
      (s.source as Node).value === "@crdd/design"
        ? nodes(s, "specifiers").map((x) => named(node(x, "local")))
        : [],
    ),
  );
  const changedOf = changesBy({
    called,
    given: (k) =>
      isMethod(k) ||
      [inputs, states, computed].some((x) => Object.hasOwn(x, k)) ||
      /^(?:children|supporters)$/.test(k),
    mine: (f) => owned.has(f),
    plain: (k) => pure.has(k),
    handed,
    lent: () => {
      lent_ ??= lends(source.top, flat);
      return lent_;
    },
    standard,
    boxed,
    topPack: (k) => packs(tops.get(k)),
    links: flat.flatMap((x) => {
      const names = /^(?:VariableDeclarator|FunctionDeclaration)$/.test(x.type)
        ? boundBy(node(x, "id")).filter((k) => tops.get(k))
        : [];
      if (!names.length) return [];
      // 中だけの名前は、処理の中の同じ名前と混ざらないよう、指している最上位の名前に替える。
      const near = inside(x).flatMap(linksOf),
        met = new Set(names);
      for (const k of met)
        for (const y of near)
          if (y.names.includes(k))
            for (const z of [...y.from, ...y.holds]) met.add(z);
      const holds = [...met].filter((k) => tops.has(k) && !names.includes(k));
      return holds.length ? [{ names, from: [], holds }] : [];
    }),
  });
  const runs = new Map<string, Node | undefined>();
  // 書き換わる最上位の値は、いつの値かが決まらない。
  const changing_ = new Set<string>();
  apart(source.top, new Set(tops.keys()));
  for (const s of source.top) {
    // 関数そのものは書き換わらない。返す値の側だけを見る。
    for (const x of changedOf(s))
      if (tops.has(x) && !isFunction(tops.get(x))) changing_.add(x);
    for (const x of inside(s))
      for (const k of boundBy(targetOf(x))) if (tops.has(k)) changing_.add(k);
  }
  const topOf = (name: string, at: Node): Term => {
    const n = tops.get(name);
    if (!n) return make("text", name);
    if (changing_.has(name)) return make("top", name, [], { site: siteOf(at) });
    return isFunction(n)
      ? functionOf(n, new Map(), name)
      : make("top", name, [], { site: own, body: () => termOf(n, new Map()) });
  };

  /** いま読んでいる呼出しの経路。同じ式でも、通り道ごとに別の値とする。 */
  let trail = "";
  const siteOf = (n: Node) => `${own}${trail}:${n.start}`;
  /** 名前の、いまの値。後で替わり得るものは、読む所ごとに別の値とする。 */
  const currentOf = (
    name: string,
    names: Names,
    at: Node,
  ): Term | undefined => {
    const b = names.get(name);
    if (!b?.loose) return b?.term;
    const of =
      b.term.op === "depends" && b.term.name === name ? b.term.of : [b.term];
    return make("depends", name, of, { site: siteOf(at) });
  };
  /** 定義が受け取る値。 */
  const inputOf = (k: string): Term => {
    if (Object.hasOwn(states, k)) return make("state", k);
    if (Object.hasOwn(computed, k))
      return make("get", k, readBy(k), {
        site: own,
        body: () => getterOf(k),
      });
    return isMethod(k) ? make("method", k) : make("prop", k);
  };
  /** 一つ目の引数で受け取る名前を結ぶ。 */
  const scopeOf = (p: Node | undefined, where: string): Names => {
    const names: Names = new Map();
    if (!p) return names;
    if (p.type !== "ObjectPattern") {
      unread.add(`${where} が、受け取る値の全体を一つの名前で受ける`);
      return names;
    }
    for (const x of nodes(p, "properties")) {
      const k = x.type === "Property" ? keyOf(x) : undefined;
      if (k === undefined) unread.add(`${where} の受け取り方 ${said(x)}`);
      else
        bind(
          node(x, "value"),
          where && /^(?:children|supporters)$/.test(k)
            ? make("prop", placedHandle(k))
            : inputOf(k),
          names,
        );
    }
    return names;
  };
  /** 値を返すだけの関数の答え。読むだけで動く処理を使えば、値を決めずに示す。 */
  const answerOf = (
    f: Node | undefined,
    args: readonly Term[],
    of: string,
  ): Term | undefined => {
    if (!isFunction(f)) return undefined;
    if (!patched && !isAlive([f.params, f.body])) return resultOf(f, args);
    unread.add(
      patched
        ? `${of} が使い得る、差し替えた標準の処理`
        : `${of} の、読むか文字にするだけで動く処理`,
    );
    return undefined;
  };
  const getters = new Map<string, Term | undefined>();
  const getterOf = (k: string): Term | undefined => {
    if (!getters.has(k)) {
      getters.set(k, undefined);
      const f = source.functionOf(source.getter(k)?.value as Node | undefined);
      getters.set(k, answerOf(f, [], `算出値 ${k}`));
    }
    return getters.get(k);
  };
  const reads = new Map<string, readonly Term[]>();
  /** 算出値が受け取る値。式を求められないときに、何に依るかを示す。 */
  const readBy = (k: string): readonly Term[] => {
    const known = reads.get(k);
    if (known) return known;
    reads.set(k, []);
    const f = source.functionOf(source.getter(k)?.value as Node | undefined),
      p = isFunction(f) ? nodes(f, "params")[0] : undefined,
      found =
        p?.type === "ObjectPattern"
          ? nodes(p, "properties").flatMap((x) => {
              const name = x.type === "Property" ? keyOf(x) : undefined;
              return name === undefined
                ? []
                : Object.hasOwn(computed, name)
                  ? readBy(name)
                  : [inputOf(name)];
            })
          : [],
      list = [...new Set(found)];
    reads.set(k, list);
    return list;
  };

  let opening = 0,
    /** 一つの値を求める間に開いた関数の数。 */
    openings = 0;
  /** 値を返すだけの関数の、結果の式。書込みや繰り返しを含むなら undefined。 */
  function resultOf(
    f: Node,
    args: readonly Term[],
    outer?: Names,
  ): Term | undefined {
    if (f.async || f.generator) return undefined;
    if (!opening) openings = 0;
    openings += 1;
    if (opening > 24 || openings > most) {
      unread.add(
        openings > most
          ? `値を求める関数の呼出しが ${most} を超え、値を決めない`
          : `値を求める関数 ${said(f)} の呼出しが深く、値を決めない`,
      );
      return undefined;
    }
    opening += 1;
    try {
      const params = nodes(f, "params"),
        names: Names = new Map(outer ?? scopeOf(params[0], "")),
        // 中で書き換える並びと組は、読む所ごとに別の値とする。
        loose: Loose = new Map([...changedOf(f)].map((k) => [k, "changed"]));
      for (const k of loose.keys()) {
        const b = names.get(k);
        if (b && !placedIn(b.term)) names.set(k, { ...b, loose: true });
      }
      params.slice(outer ? 0 : 1).forEach((p, i) => {
        if (p.type === "RestElement")
          bind(p, list(args.slice(i)), names, loose);
        else bind(p, args[i] ?? nothing(), names, loose);
      });
      const body = bare(f.body as Node) as Node;
      for (const x of inside(body))
        if (/^(?:Assignment|Update|Yield)Expression$/.test(x.type))
          return undefined;
      return body.type === "BlockStatement"
        ? sequence(nodes(body, "body"), names, loose)
        : termOf(body, names);
    } finally {
      opening -= 1;
    }
  }
  /** 並んだ文の結果。then は、並びの後の続き。枝が分かれても、続きは一度だけ読む。 */
  function sequence(
    rest: readonly Node[],
    outer: Names,
    loose: Loose,
    then: () => Term | undefined = nothing,
  ): Term | undefined {
    const names = new Map(outer);
    for (const [i, n] of rest.entries()) {
      if (n.type === "ReturnStatement")
        return n.argument ? termOf(n.argument as Node, names) : nothing();
      if (n.type === "BlockStatement")
        return sequence(nodes(n, "body"), names, loose, () =>
          sequence(rest.slice(i + 1), names, loose, then),
        );
      if (n.type === "IfStatement") {
        let more: { is: Term | undefined } | undefined;
        const next = () => {
            more ??= { is: sequence(rest.slice(i + 1), names, loose, then) };
            return more.is;
          },
          a = sequence([node(n, "consequent")], names, loose, next),
          b = n.alternate
            ? sequence([node(n, "alternate")], names, loose, next)
            : next();
        return a && b && choose(termOf(node(n, "test"), names), a, b);
      }
      if (n.type === "VariableDeclaration" && n.kind === "const")
        for (const d of nodes(n, "declarations"))
          bind(node(d, "id"), termOf(node(d, "init"), names), names, loose);
      else if (!/^(?:Empty|TS)/.test(n.type)) return undefined;
    }
    return then();
  }

  /** 決まった形で読まない式。文を残し、使う値だけを結ぶ。 */
  function textual(n: Node, names: Names, op: "text" | "function"): Term {
    const parts: string[] = [],
      of: Term[] = [],
      used: string[] = [];
    let from = n.start;
    for (const { name, at, short } of mentions(n, nowhere).sort(
      (a, b) => a.at.start - b.at.start,
    )) {
      const known =
        currentOf(name, names, at) ??
        (tops.has(name) ? topOf(name, at) : undefined);
      if (!known || at.start < from) continue;
      parts.push(
        text.slice(from, at.start).replace(/\s+/g, " ") +
          (short ? `${name.replace(/（\d+）$/, "")}:` : ""),
      );
      of.push(known);
      used.push(name);
      from = at.end;
    }
    parts.push(text.slice(from, n.end).replace(/\s+/g, " "));
    const name = parts.join(hole);
    if (op === "text") return make("text", name, of, { site: siteOf(n) });
    const again = (now: readonly Term[]): Term =>
      make("function", name, now, {
        site: own,
        again,
        apply: (args) =>
          resultOf(
            n,
            args,
            new Map(used.map((k, i) => [k, { term: now[i] as Term }])),
          ),
      });
    return again(of);
  }
  /** 最上位の補助関数。 */
  const functionOf = (f: Node, names: Names, name: string): Term =>
    make("function", name, [], {
      site: own,
      apply: (args) => resultOf(f, args, names),
    });

  /** 値として読むとき、省ける通知は、置く側が渡したかで決まる。 */
  const givenOf = (t: Term | undefined): Term | undefined =>
    t?.op === "method" && optional.has(t.name) ? make("prop", t.name) : t;
  /** 同じ書き方でも、自身と等しいとは限らない値か。作り直した並びと、数でない数。 */
  const remade = (t: Term): boolean => {
    const x = valued(t),
      [f] = x.of;
    return (
      (x.op === "binary" &&
        (x.name === "+"
          ? x.of.some(remade)
          : /^(?:-|\*|\/|%|\*\*)$/.test(x.name))) ||
      (x.op === "call" &&
        !!f &&
        ((f.op === "member" && f.of[0]?.name === "Math") ||
          (f.op === "member"
            ? copying
            : /^(?:Number|parseFloat|parseInt)$/
          ).test(f.name.replace("?", ""))))
    );
  };
  /** 呼ぶ相手。 */
  const calleeOf = (n: Node, names: Names): Term => {
    const f = bare(node(n, "callee")) as Node,
      own = f.type === "Identifier" ? names.get(named(f))?.term : undefined;
    return own ?? termOf(f, names);
  };
  function termOf(raw: Node | undefined, names: Names): Term {
    const n = bare(raw);
    if (!n) return nothing();
    const go = (x: unknown) => termOf(x as Node, names),
      plain = () => textual(n, names, isFunction(n) ? "function" : "text");
    switch (n.type) {
      case "Literal":
        return n.regex || typeof n.value === "bigint" ? plain() : lit(n.value);
      case "Identifier":
        if (named(n) === "undefined") return nothing();
        return givenOf(currentOf(named(n), names, n)) ?? topOf(named(n), n);
      case "MemberExpression":
        return n.computed
          ? make("index", "", [go(n.object), go(n.property)])
          : member(go(n.object), named(node(n, "property")), !!n.optional);
      case "LogicalExpression":
        return make(
          n.operator === "&&" ? "and" : n.operator === "||" ? "or" : "fallback",
          "",
          [go(n.left), go(n.right)],
        );
      case "UnaryExpression": {
        if (n.operator === "!") return not(go(n.argument));
        const x = go(n.argument);
        return n.operator === "-" && typeof x.value === "number"
          ? lit(-x.value)
          : plain();
      }
      case "BinaryExpression": {
        const [a, b] = [go(n.left), go(n.right)];
        const equal = () =>
          a === b && remade(a)
            ? make("depends", "作り直した値の比較", [a], { site: siteOf(n) })
            : same(a, b);
        return n.operator === "==="
          ? equal()
          : n.operator === "!=="
            ? not(equal())
            : make("binary", n.operator as string, [a, b]);
      }
      case "ConditionalExpression":
        return choose(go(n.test), go(n.consequent), go(n.alternate));
      case "ObjectExpression": {
        const fields = nodes(n, "properties");
        return fields.some(
          (p) =>
            p.type === "Property" &&
            (p.computed || p.kind !== "init" || p.method),
        )
          ? plain()
          : object(
              fields.map((p) =>
                p.type === "Property"
                  ? [keyOf(p) as string, go(p.value)]
                  : ["...", go(p.argument)],
              ),
            );
      }
      case "ArrayExpression": {
        const items = nodes(n, "elements");
        return items.some((x) => !x)
          ? plain()
          : list(
              items.map((x) => go(x.type === "SpreadElement" ? x.argument : x)),
              new Set(
                items.flatMap((x, i) =>
                  x.type === "SpreadElement" ? [i] : [],
                ),
              ),
            );
      }
      case "TemplateLiteral": {
        const texts = nodes(n, "quasis").map(
            (q) => (q.value as { cooked: string }).cooked,
          ),
          values = nodes(n, "expressions").map(go);
        return (
          texts
            .flatMap((x, i) => [lit(x), ...(values[i] ? [values[i]] : [])])
            .filter((x) => x.value !== "")
            .reduce(
              (a: Term | undefined, b) => (a ? make("binary", "+", [a, b]) : b),
              undefined,
            ) ?? lit("")
        );
      }
      case "CallExpression":
        return calledOf(n, names);
      default:
        return plain();
    }
  }
  const argsOf = (n: Node, names: Names): readonly Term[] =>
    nodes(n, "arguments").map((x) =>
      x.type === "SpreadElement"
        ? depends("広げた引数", [termOf(node(x, "argument"), names)])
        : termOf(x, names),
    );
  function calledOf(n: Node, names: Names): Term {
    const f = calleeOf(n, names),
      args = argsOf(n, names);
    if (f.op === "method") {
      const { name } = f;
      if (
        setters.has(name) ||
        name === "afterUpdate" ||
        (name === "ask" && asks)
      )
        return nothing();
      if (notices.has(name))
        return make("result", name, [], { site: siteOf(n) });
      const run = runOf(name);
      return (
        (run && resultOf(run, args)) ??
        depends(`${name} の結果`, [...args, ...(run ? receivedBy(run) : [])])
      );
    }
    if (f.op === "function") {
      const result = f.apply?.(args);
      if (result) {
        // 名前のある補助関数は、名前のまま示し、計算するときに開く。
        const again = (of: readonly Term[]): Term =>
          make("call", "", of, {
            site: own,
            again,
            body: () => of[0]?.apply?.(of.slice(1)),
          });
        return /^[\w$]+$/.test(f.name) ? again([f, ...args]) : result;
      }
    }
    const again = (of: readonly Term[]): Term =>
      make("call", "", of, {
        // 並びを読むだけの呼出しは、どこで評価しても同じ値になる。
        site:
          f.op === "member" &&
          !changing.test(f.name.replace("?", "")) &&
          !fresh.test(f.name)
            ? own
            : siteOf(n),
        again,
      });
    return again([f, ...args]);
  }
  const receivedBy = (f: Node): readonly Term[] => {
    const [p] = nodes(f, "params");
    return p?.type === "ObjectPattern"
      ? nodes(p, "properties").flatMap((x) => {
          const k = x.type === "Property" ? keyOf(x) : undefined;
          return k === undefined || isMethod(k) ? [] : [inputOf(k)];
        })
      : [];
  };
  /** 受ける形へ値を結ぶ。loose の名前は、何に依るかだけを残す。 */
  function bind(
    p: Node | undefined,
    value: Term,
    names: Names,
    loose: Loose = firm,
    /** 受けるときに求める式（既定値と、式で書いた項目の名前）と、求める条件を受ける。 */
    missing?: (right: Node, when: readonly Term[]) => void,
  ): void {
    if (!p) return;
    const go = (x: Node, v: Term) => bind(x, v, names, loose, missing);
    switch (p.type) {
      case "AssignmentPattern": {
        const x = reduce(value),
          absent = same(value, nothing()),
          other = (...when: readonly Term[]) => {
            const right = node(p, "right"),
              term = termOf(right, names);
            missing?.(right, when);
            return term;
          };
        go(
          node(p, "left"),
          x.op === "lit"
            ? x.value === undefined
              ? other()
              : value
            : /^(?:object|list|function|method)$/.test(x.op)
              ? value
              : choose(absent, other(absent), value),
        );
        return;
      }
      case "Identifier":
        // 置いたものは、中を書き換える値ではない。
        names.set(
          named(p),
          loose.has(named(p)) &&
            !(loose.get(named(p)) === "changed" && placedIn(value))
            ? { term: depends(named(p), [value]), loose: true }
            : { term: value },
        );
        return;
      case "RestElement":
        go(
          node(p, "argument"),
          value.op === "list" ? value : depends("残り", [value]),
        );
        return;
      case "ObjectPattern": {
        const taken = nodes(p, "properties")
          .filter((x) => x.type !== "RestElement")
          .map(keyOf);
        for (const x of nodes(p, "properties"))
          if (x.type === "RestElement")
            go(
              node(x, "argument"),
              taken.includes(undefined)
                ? depends("残り", [value])
                : others(
                    value,
                    taken as readonly string[],
                    value.op === "arg" ? declared.get(value.name) : undefined,
                  ),
            );
          else {
            const k = keyOf(x);
            if (k === undefined) missing?.(node(x, "key"), []);
            go(
              node(x, "value"),
              k === undefined
                ? make("index", "", [value, termOf(node(x, "key"), names)])
                : member(value, k),
            );
          }
        return;
      }
      case "ArrayPattern":
        nodes(p, "elements").forEach((x, i) => {
          if (!x) return;
          const all = reduce(value);
          go(
            x,
            x.type !== "RestElement"
              ? make("index", "", [value, lit(i)])
              : all.op === "list" && !all.name.includes("1")
                ? list(all.of.slice(i))
                : value,
          );
        });
        return;
      default:
        unread.add(`受ける形 ${said(p)}`);
    }
  }

  // 処理の本文。条件を積みながら、上から読む。
  let loose: Loose = firm;
  /** いま読む処理の引数 → 型で宣言した項目の全部。 */
  let declared: ReadonlyMap<string, readonly string[]> = new Map();
  const looses = new WeakMap<Node, Loose>();
  const met = new Set<number>();
  /** 呼べる処理か、処理を呼ぶ関数を使うか。 */
  const acts = (n: Node, names: Names): boolean =>
    mentions(n, nowhere).some((x) => {
      const b = names.get(x.name);
      return b && (b.term.op === "method" || !!b.local);
    });
  const writes = (n: Node): ReadonlySet<string> =>
    new Set(inside(n).flatMap((x) => boundBy(targetOf(x))));
  /** 繰り返しの中で書き直す変数は、何に依るかだけを残す。 */
  const blur = (n: Node, names: Names): void => {
    for (const k of writes(n)) {
      const b = names.get(k);
      if (b) names.set(k, { ...b, term: depends(k, [b.term]) });
    }
  };
  /** 分かれた道の後で、変数の値を合わせる。 */
  const merge = (when: Term, a: Names, b: Names, into: Names): void => {
    for (const k of [...into.keys()]) {
      const [x, y] = [a.get(k), b.get(k)];
      if (x && y && x !== y)
        into.set(
          k,
          x.term === y.term
            ? x
            : {
                term: choose(when, x.term, y.term),
                ...(x.loose || y.loose ? { loose: true } : {}),
              },
        );
    }
  };
  /** この関数の中で待つもの。中で作る関数の待ちは数えない。 */
  const awaited = (n: Node): readonly Node[] =>
      opens(n)
        ? []
        : [
            ...(n.type === "AwaitExpression" ? [node(n, "argument")] : []),
            ...(n.type === "ForOfStatement" && n.await
              ? [node(n, "right")]
              : []),
            ...Object.values(n).flatMap((v) =>
              (Array.isArray(v) ? v : [v]).flatMap((x) =>
                isNode(x) ? awaited(x) : [],
              ),
            ),
          ],
    asking = (t: Term): boolean => someIn(t, (x) => x.op === "result"),
    /** 待った後である条件。処理や要求の答えを待つときだけ、外が決めるものとする。 */
    waited = (n: Node, names: Names): readonly Term[] => {
      const list = awaited(n),
        on = list.map((x) => termOf(x, names));
      return !list.length
        ? []
        : on.some(asking) || list.some((x) => acts(x, names))
          ? [make("result", "待っていた処理", [])]
          : [depends("待った後", on)];
    };
  const declare = (n: Node, names: Names): void => {
    names.set(named(node(n, "id")), {
      term: textual(n, names, "function"),
      local: n,
    });
  };
  const ends = (list: readonly Exit[]) => list.some((e) => !e.when.length),
    under = (when: Term, list: readonly Exit[]): Exit[] =>
      list.map((e) => ({ ...e, when: [when, ...e.when] }));
  /** 呼んだ処理の中で投げられ、まだ受けていない失敗。 */
  let raised_: Exit[] = [];
  const raise = (list: readonly Exit[], when: readonly Term[]): void => {
    for (const e of list) {
      const all = [...when, ...e.when],
        same_ = and(all);
      // 同じ条件の失敗は、一度だけ数える。既に失敗していれば起きないものは、数えない。
      if (!raised_.some((x) => and(x.when) === same_) && !new Known(all).dead)
        raised_.push({ ...e, when: all });
    }
  };
  /** 中を順に読まないものが失敗し得るなら、続きを止める道を加える。 */
  const broken = (
    n: Node,
    when: readonly Term[],
    names: Names,
    of: unknown = n,
  ): void => {
    if (failsIn(of, names))
      raise(
        [
          {
            by: "throw",
            when: [
              make("text", `${said(n)} が途中で失敗したとき`, [], {
                site: siteOf(n),
              }),
            ],
          },
        ],
        when,
      );
  };
  /** 読むだけで動く処理を使う所は、読まずに残し、失敗し得るものとして続きを確定にしない。 */
  const heed = (n: Node, when: readonly Term[], at: At): void => {
    if (!isAlive(n)) return;
    unread.add(
      `${at.through.join(" → ")} の、読むか文字にするだけで動く処理 ${said(n)}`,
    );
    raise(
      [
        {
          by: "throw",
          when: [
            make("text", `${said(n)} の中の処理が、続きを変えたとき`, [], {
              site: siteOf(n),
            }),
          ],
        },
      ],
      when,
    );
  };
  /** 受ける形へ結び、渡されないときに使う既定値の式も読む。 */
  const take = (
    p: Node | undefined,
    value: Term,
    when: readonly Term[],
    names: Names,
    at: At,
    how: Loose = firm,
  ): void =>
    bind(p, value, names, how, (n, more) => {
      heed(n, [...when, ...more], at);
      expression(n, [...when, ...more], names, at);
    });
  /** クラスを作るときに、その場で動く所。 */
  const statics = (n: Node): readonly unknown[] => [
    n.superClass,
    ...nodes(node(n, "body"), "body").flatMap((x) => [
      ...(x.computed ? [x.key] : []),
      ...(x.type === "StaticBlock"
        ? [x]
        : x.type === "PropertyDefinition" && x.static
          ? [x.value]
          : []),
    ]),
  ];
  const raised = (): readonly Exit[] => {
    const all = raised_;
    raised_ = [];
    return all;
  };
  function block(
    list: readonly Node[],
    outer: readonly Term[],
    names: Names,
    at: At,
  ): Exit[] {
    const exits = blockIn(list, outer, names, at);
    return [...exits, ...raised()];
  }
  function blockIn(
    list: readonly Node[],
    outer: readonly Term[],
    names: Names,
    at: At,
  ): Exit[] {
    const exits: Exit[] = [];
    let when = [...outer],
      before: Node | undefined;
    const since = () => when.slice(outer.length),
      /** 途中で終わる道を引く。必ず終わるなら true。 */
      leave = (got: readonly Exit[]): boolean => {
        for (const e of got) {
          exits.push({ ...e, when: [...since(), ...e.when] });
          if (!e.when.length) return true;
          const no = not(and(e.when));
          if (!when.includes(no)) when = [...when, no];
        }
        return false;
      },
      go = (n: unknown) => {
        if (n) expression(n as Node, when, names, at);
      },
      part = (n: Node, more: readonly Term[], own_: Names) =>
        block(
          n.type === "BlockStatement" ? nodes(n, "body") : [n],
          [...when, ...more],
          own_,
          at,
        ),
      /** 内側の名前を捨て、外の変数の値だけを戻す。 */
      back = (from: Names) => {
        for (const k of names.keys()) {
          const b = from.get(k);
          if (b) names.set(k, b);
        }
      };
    // 関数の宣言は、書いた場所より前からも呼べる。
    for (const n of list)
      if (n.type === "FunctionDeclaration") declare(n, names);
    for (const n of list) {
      if (leave(raised())) return exits;
      // 待った後の続きは、外の応答が来てから行う。
      if (before) when = [...when, ...waited(before, names)];
      before = n;
      heed(n, when, at);
      if (leave(raised())) return exits;
      switch (n.type) {
        case "LabeledStatement": {
          const inner = new Map(names),
            got = block([node(n, "body")], when, inner, at);
          back(inner);
          if (leave(got)) return exits;
          break;
        }
        case "ReturnStatement":
        case "ThrowStatement":
          go(n.argument);
          if (leave(raised())) return exits;
          exits.push({
            by: n.type === "ReturnStatement" ? "return" : "throw",
            when: since(),
          });
          return exits;
        case "BreakStatement":
        case "ContinueStatement":
          if (n.label) doubt(`${at.through.join(" → ")} の書き方 ${said(n)}`);
          exits.push({
            by: n.type === "BreakStatement" ? "break" : "continue",
            when: since(),
          });
          return exits;
        case "ExpressionStatement":
          go(n.expression);
          break;
        case "FunctionDeclaration":
          declare(n, names);
          break;
        case "VariableDeclaration":
          for (const d of nodes(n, "declarations")) {
            const init = bare(d.init as Node | undefined),
              id = node(d, "id");
            if (isFunction(init) && id.type === "Identifier") {
              for (const x of mentions(init, nowhere)) met.add(x.at.start);
              names.set(named(id), {
                term: textual(init, names, "function"),
                local: init,
              });
              continue;
            }
            go(init);
            take(
              id,
              termOf(init, halfway([init], names)),
              when,
              names,
              at,
              loose,
            );
          }
          break;
        case "IfStatement": {
          tested(node(n, "test"), when, names, at);
          if (leave(raised())) return exits;
          const test = termOf(node(n, "test"), names),
            [a, b] = [new Map(names), new Map(names)],
            yes = part(node(n, "consequent"), [test], a),
            no = n.alternate ? part(node(n, "alternate"), [not(test)], b) : [];
          if (ends(yes)) back(b);
          else if (ends(no)) back(a);
          else merge(test, a, b, names);
          if (ends(yes) && ends(no)) {
            exits.push(
              ...[...under(test, yes), ...under(not(test), no)].map((e) => ({
                ...e,
                when: [...since(), ...e.when],
              })),
            );
            return exits;
          }
          if (leave([...under(test, yes), ...under(not(test), no)]))
            return exits;
          break;
        }
        case "SwitchStatement": {
          go(n.discriminant);
          if (leave(raised())) return exits;
          const on = termOf(node(n, "discriminant"), names),
            cases = nodes(n, "cases"),
            past: Term[] = [],
            // 上から順に比べ、当たった所で止まる。
            tests = cases.map((c) => {
              if (!c.test) return undefined;
              const to = c.test as Node;
              expression(to, [...when, ...past.map(not)], names, at);
              const is = same(on, termOf(to, names));
              past.push(is);
              return is;
            }),
            other = not(or(tests.filter((x) => !!x) as Term[])),
            left: Exit[] = [];
          // 上の枝から落ちてくる道。
          let fall: { when: Term; names: Names } | undefined;
          if (leave(raised())) return exits;
          const before = new Map(names);
          for (const [i, c] of cases.entries()) {
            const enter = (tests[i] as Term | undefined) ?? other,
              test: Term = fall ? or([fall.when, enter]) : enter,
              inner = new Map(before);
            // 落ちてきた道では、上の枝が替えた値を使う。
            if (fall) merge(fall.when, fall.names, before, inner);
            const got = block(
              nodes(c, "consequent").flatMap((x) =>
                x.type === "BlockStatement" ? nodes(x, "body") : [x],
              ),
              [...when, test],
              inner,
              at,
            );
            merge(test, inner, new Map(names), names);
            for (const e of got)
              if (e.by !== "break")
                left.push({ ...e, when: [test, ...e.when] });
            fall = ends(got)
              ? undefined
              : {
                  when: and([test, ...got.map((e) => not(and(e.when)))]),
                  names: inner,
                };
          }
          if (leave(left)) return exits;
          // どの枝でも終わるなら、続きはない。
          if (cases.some((c) => !c.test) && new Known(when).dead) return exits;
          break;
        }
        case "BlockStatement": {
          const inner = new Map(names),
            got = block(nodes(n, "body"), when, inner, at);
          back(inner);
          if (leave(got)) return exits;
          break;
        }
        case "TryStatement": {
          const failed = make("text", "途中で失敗したとき", [], {
              site: siteOf(n),
            }),
            body = new Map(names),
            got = block(nodes(node(n, "block"), "body"), when, body, at),
            handler = n.handler as Node | null,
            late = waited(node(n, "block"), names);
          let rest = got.filter((e) => e.by !== "throw" || !handler);
          if (handler) {
            const inner = new Map(names);
            blur(node(n, "block"), inner);
            const then = [...when, failed, ...late];
            take(
              handler.param as Node | undefined,
              depends("失敗の理由", []),
              then,
              inner,
              at,
            );
            const more = block(
              nodes(node(handler, "body"), "body"),
              then,
              inner,
              at,
            );
            merge(failed, inner, body, names);
            rest = [...under(not(failed), rest), ...under(failed, more)];
          } else back(body);
          if (n.finalizer) {
            const last = block(
              nodes(n.finalizer as Node, "body"),
              [...when, ...late],
              names,
              at,
            );
            if (leave(last)) return exits;
          }
          if (leave(rest)) return exits;
          break;
        }
        case "ForOfStatement":
        case "ForInStatement":
        case "ForStatement":
        case "WhileStatement":
        case "DoWhileStatement": {
          const inner = new Map(names);
          if (n.init) {
            const init = n.init as Node;
            if (init.type === "VariableDeclaration") {
              if (leave(block([init], when, inner, at))) return exits;
            } else expression(init, when, inner, at);
          }
          blur(n, inner);
          const of = n.right ? termOf(n.right as Node, inner) : undefined,
            each = depends("くり返しの一件", of ? [of] : []);
          const once = n.type === "DoWhileStatement",
            test = n.test as Node | undefined;
          for (const x of [n.right, once ? undefined : test])
            if (x) expression(x as Node, when, inner, at);
          if (leave(raised())) return exits;
          if (n.left) {
            const l = n.left as Node,
              item = make("item", `${of ? "" : "値"}一件`, of ? [of] : [], {
                site: siteOf(n),
              });
            if (l.type === "VariableDeclaration")
              take(
                node(nodes(l, "declarations")[0] as Node, "id"),
                item,
                [...when, each],
                inner,
                at,
              );
            else assign(l, item, [...when, each], inner, at);
            if (leave(raised())) return exits;
          }
          const enters = once
              ? []
              : [each, ...(test ? [termOf(test, inner)] : [])],
            all = block(
              [node(n, "body")].flatMap((x) =>
                x.type === "BlockStatement" ? nodes(x, "body") : [x],
              ),
              [...when, ...enters],
              inner,
              at,
            ),
            got = all.filter((e) => e.by === "return" || e.by === "throw"),
            on = [
              ...when,
              ...enters,
              // 途中で抜けた回の後は、次の回を始めない。
              ...all
                .filter((e) => e.by !== "continue")
                .map((e) => not(and(e.when))),
            ];
          if (!all.some((e) => e.by !== "continue" && !e.when.length)) {
            if (n.update) expression(n.update as Node, on, inner, at);
            // 次の回に入るかを、本文の後でまた確かめる。
            if (test) expression(test, on, inner, at);
          }
          const next = raised();
          blur(n, names);
          if (leave(once ? got : under(each, got))) return exits;
          if (leave(next)) return exits;
          break;
        }
        default:
          if (n.type === "ClassDeclaration") broken(n, when, names, statics(n));
          if (
            n.type === "ClassDeclaration"
              ? mentions(n, nowhere).some((x) => {
                  const b = names.get(x.name);
                  return (
                    b?.term.op === "method" ||
                    (!!b?.local && acts(b.local, names))
                  );
                })
              : !/^(?:Empty|TS)/.test(n.type) && acts(n, names)
          )
            doubt(`${at.through.join(" → ")} の書き方 ${said(n)}`);
      }
    }
    return exits;
  }
  /** 条件の式。名前だけなら、あるかどうかを見るだけで、値を渡さない。 */
  function tested(
    raw: Node,
    when: readonly Term[],
    names: Names,
    at: At,
  ): void {
    const n = bare(raw) as Node;
    if (n.type === "Identifier") met.add(n.start);
    else expression(raw, when, names, at);
  }
  /** いまの処理を終えた後で、ほかの操作を待たずに動く続き。始まる順に並べる。 */
  let tails: { steps: Step[] /** 必ず動くか。 */; sure: boolean }[] = [];
  const tail = (sure: boolean): Step[] => {
    const steps: Step[] = [];
    tails.push({ steps, sure });
    return steps;
  };
  /** いま読む呼出しを、直に待つ。 */
  let waits_ = false;
  /** 包みの中に、待つ所があるか。 */
  const waiting = (raw: Node): boolean => {
    for (
      let x: Node | undefined = raw;
      x && wrapped.test(x.type);
      x = (x.argument ?? x.expression) as Node
    )
      if (x.type === "AwaitExpression") return true;
    return false;
  };
  /** 待った後は、呼んだ側の続きより後に動く。 */
  const resume = (
    n: Node,
    when: readonly Term[],
    { line, through }: At,
    before: number,
  ): void => {
    if (line.free !== undefined && when.length > line.free)
      doubt(`${through.join(" → ")} が、条件によって待つ所 ${said(n)}`);
    if (tails.length > before) line.into = must(tails.at(-1)).steps;
    else if (!tails.some((x) => x.steps === line.into)) line.into = tail(true);
  };
  /** 式の中の呼出しを、起きる順に読む。 */
  function expression(
    raw: Node,
    when: readonly Term[],
    names: Names,
    at: At,
  ): void {
    if (!waiting(raw)) {
      parts(raw, when, names, at);
      return;
    }
    const before = tails.length;
    waits_ = true;
    parts(raw, when, names, at);
    waits_ = false;
    resume(raw, when, at, before);
  }
  function parts(raw: Node, when: readonly Term[], names: Names, at: At): void {
    const n = bare(raw),
      where = at.through.join(" → ");
    if (!n) return;
    const { type, computed } = n,
      go = (x: unknown, more: readonly Term[] = when) => {
        if (isNode(x)) expression(x, more, names, at);
      };
    switch (n.type) {
      case "UnaryExpression":
        if (n.operator === "!") tested(node(n, "argument"), when, names, at);
        else go(n.argument);
        return;
      case "Identifier": {
        met.add(n.start);
        const b = names.get(named(n));
        if (b?.term.op === "method" || (b?.local && acts(b.local, names)))
          doubt(`${where} が ${named(n)} を、呼ばずに渡す`);
        return;
      }
      case "LogicalExpression": {
        if (n.operator === "??") go(n.left);
        else tested(node(n, "left"), when, names, at);
        const l = termOf(node(n, "left"), names),
          then =
            n.operator === "&&" ? l : n.operator === "||" ? not(l) : absent(l);
        go(n.right, [...when, then]);
        blur(node(n, "right"), names);
        return;
      }
      case "ConditionalExpression": {
        tested(node(n, "test"), when, names, at);
        const test = termOf(node(n, "test"), names);
        go(n.consequent, [...when, test]);
        go(n.alternate, [...when, not(test)]);
        blur(node(n, "consequent"), names);
        blur(node(n, "alternate"), names);
        return;
      }
      case "AssignmentExpression":
      case "UpdateExpression":
        assignment(n, when, names, at);
        return;
      case "CallExpression":
        call(n, when, names, at);
        return;
      case "MemberExpression":
        go(n.object);
        if (computed) go(n.property, [...when, ...perhaps(n, names)]);
        return;
      default:
        if (isFunction(n)) {
          within(n, [], when, names, at);
          return;
        }
        if (type === "NewExpression") broken(n, when, names);
        if (type === "ClassExpression") broken(n, when, names, statics(n));
        for (const [k, v] of Object.entries(n)) {
          if (!v || typeof v !== "object" || k === "typeAnnotation") continue;
          if (type === "Property" && k === "key" && !computed) continue;
          for (const x of Array.isArray(v) ? v : [v])
            if (isNode(x) && !(/^TS/.test(x.type) && !wrapped.test(x.type)))
              go(x);
        }
    }
  }
  function assignment(
    n: Node,
    when: readonly Term[],
    names: Names,
    at: At,
  ): void {
    const to = bare((n.left ?? n.argument) as Node) as Node,
      right = () => termOf(n.right as Node, halfway([n.right as Node], names)),
      where = at.through.join(" → ");
    // 代入の先は、値より前に決まる。受ける形の中の先は、受けるときに決まる。
    if (to.type === "MemberExpression") expression(to, when, names, at);
    if (n.right) {
      const old = termOf(to, names),
        then =
          n.operator === "&&="
            ? [old]
            : n.operator === "||="
              ? [not(old)]
              : n.operator === "??="
                ? [absent(old)]
                : [];
      expression(n.right as Node, [...when, ...then], names, at);
    }
    if (/Pattern$/.test(to.type)) {
      for (const x of inside(to))
        if (x.type === "MemberExpression") expression(x, when, names, at);
      assign(to, right(), when, names, at);
      return;
    }
    if (to.type !== "Identifier") {
      const root = rootOf(to),
        b = root === undefined ? undefined : names.get(root)?.term;
      if (root !== undefined && !b) beyond(root, at);
      else if (b && /^(?:state|prop|get)$/.test(b.op))
        unread.add(`${where} が、受け取った ${b.name} の中を書き換える`);
      return;
    }
    const name = named(to),
      old = names.get(name)?.term;
    if (old)
      names.set(name, {
        term:
          n.operator === "=" && !loose.has(name)
            ? right()
            : depends(name, [old, ...(n.right ? [right()] : [])]),
        ...(loose.has(name) ? { loose: true } : {}),
      });
    else beyond(name, at);
  }
  /** 値を求める途中で書き直す名前を、読むたびに決まらない値にした表。先に求めた所では、まだ元の値である。 */
  const halfway = (
    given: readonly (Node | undefined)[],
    names: Names,
  ): Names => {
    const all = given.flatMap(inside),
      changed = new Map(names);
    for (const x of given)
      for (const k of x ? writes(x) : []) {
        const b = names.get(k);
        if (
          b &&
          all.filter((y) => isName(y) && named(y) === k).length >
            all.filter((y) => boundBy(targetOf(y)).includes(k)).length
        )
          changed.set(k, { ...b, term: depends(k, [b.term]), loose: true });
      }
    return changed;
  };
  /** 処理と、そこから呼ぶ補助が、直に代入する名前。 */
  const assignedIn = (f: Node, met = new Set<Node>()): readonly string[] => {
    if (met.has(f)) return [];
    met.add(f);
    return inside(f).flatMap((x) => {
      const to =
          x.type === "CallExpression" ? bare(node(x, "callee")) : undefined,
        act = isName(to) ? called(to.name)?.f : undefined;
      return [...boundBy(targetOf(x)), ...(act ? assignedIn(act, met) : [])];
    });
  };
  /** 定義の外側の名前への代入。may は、直に書き換えず、名前のつながりから求めたとき。 */
  function beyond(name: string, at: At, may = false): void {
    if (tops.has(name))
      unread.add(
        `${at.through.at(-1)} が、定義の外側の ${name} を${may ? "書き換え得る" : "書き換える"}。後の操作への影響は追わない`,
      );
  }
  /** 受ける形への代入。 */
  function assign(
    to: Node,
    value: Term,
    when: readonly Term[],
    names: Names,
    at: At,
  ): void {
    const old = new Map(names);
    take(to, value, when, names, at, loose);
    for (const k of boundBy(to)) {
      const before = old.get(k);
      if (!before) {
        names.delete(k);
        beyond(k, at);
      } else if (loose.has(k))
        names.set(k, {
          term: depends(k, [before.term, value]),
          loose: true,
        });
    }
  }
  /** 渡した関数の中。何回呼ばれるかは分からない。 */
  function within(
    f: Node,
    from: readonly Term[],
    when: readonly Term[],
    names: Names,
    at: At,
    /** 渡した先の名前。 */
    by = "受け取った側",
    every = false,
    /** 並びの処理は、どの一件にも行う。ほかへ渡した処理は、一つずつ別の時に呼ばれ得る。 */
    each = every
      ? depends("くり返しの一件", from)
      : make("depends", `${by} が、渡した処理〔${said(f)}〕を呼ぶ`, from, {
          site: siteOf(f),
        }),
  ): void {
    for (const x of mentions(f, nowhere)) met.add(x.at.start);
    if (!acts(f, names) && !(every && failsInside(f, names))) return;
    const inner = new Map(names),
      then = [...when, each],
      kept = [...raised_];
    for (const [i, p] of nodes(f, "params").entries())
      take(
        p,
        make("item", i ? "番号" : "一件", from, { site: `${siteOf(f)}.${i}` }),
        then,
        inner,
        at,
      );
    blur(f, inner);
    // すぐに呼ぶと決まっていない処理は、いまの処理の続きより後に動き得る。
    const failed = run(
      f,
      then,
      inner,
      every && !soon.test(by)
        ? at
        : { ...at, line: { into: tail(soon.test(by)) } },
    );
    if (every && !f.async) raise(failed, then);
    else raised_ = kept;
  }
  /** 何を指すかが分からない名前として隠した表。外側に同じ名前があっても、別のものとして読む。 */
  const hidden = (by: readonly string[], names: Names): Names => {
    if (!by.length) return names;
    const inner = new Map(names);
    for (const k of by) inner.set(k, { term: depends(k, []) });
    return inner;
  };
  /** 関数を呼ぶと、途中で失敗し得るか。 */
  function failsInside(
    f: Node,
    names: Names,
    own: ReadonlyMap<string, Node> = new Map(),
    met?: Set<Node>,
  ): boolean {
    const params = nodes(f, "params").flatMap(boundBy);
    return failsIn([f.body, f.params], hidden(params, names), own, met);
  }
  /** 呼ぶ先の名前を読み、途中で失敗し得るか。受け止める失敗と、中で作るだけの処理は数えない。 */
  function failsIn(
    n: unknown,
    outer: Names,
    own: ReadonlyMap<string, Node> = new Map(),
    /** 読んだ処理。失敗し得るものが見つかれば、そこで終わるため、二度は読まない。 */
    met: Set<Node> = new Set(),
  ): boolean {
    const inner = new Map(own),
      others: string[] = [];
    for (const d of inside(n)) {
      const f =
        d.type === "VariableDeclarator"
          ? bare(d.init as Node | undefined)
          : d.type === "FunctionDeclaration"
            ? d
            : undefined;
      if (isFunction(f))
        for (const k of boundBy(node(d, "id"))) inner.set(k, f);
      else if (d.type === "VariableDeclarator")
        others.push(...boundBy(node(d, "id")));
      else if (d.type === "CatchClause" && d.param)
        others.push(...boundBy(node(d, "param")));
    }
    // 後から替わる名前は、初めの処理を指すとは限らない。
    for (const d of inside(n))
      for (const k of boundBy(targetOf(d))) {
        inner.delete(k);
        others.push(k);
      }
    const names = hidden(
      others.filter((k) => !inner.has(k)),
      outer,
    );
    const enters = (f: Node | undefined): boolean => {
        if (!isFunction(f) || f.async || met.has(f)) return false;
        met.add(f);
        return failsInside(f, names, inner, met);
      },
      /** 呼ぶ相手か、渡した処理が、失敗し得るか。 */
      reaches = (raw: Node | undefined): boolean => {
        const x = bare(raw);
        if (!x || /Literal$/.test(x.type)) return false;
        if (isFunction(x)) return enters(x);
        if (x.type === "ConditionalExpression")
          return (
            reaches(node(x, "consequent")) || reaches(node(x, "alternate"))
          );
        if (x.type === "LogicalExpression")
          return reaches(node(x, "left")) || reaches(node(x, "right"));
        if (!isName(x)) return unsafe();
        const act = actOf(named(x), names, inner);
        return act ? enters(act) : unsure(named(x), names) && unsafe();
      },
      walk = (x: unknown): boolean => {
        if (Array.isArray(x)) return x.some(walk);
        if (!isNode(x)) return false;
        if (x.type === "ThrowStatement") return true;
        if (x.type === "TryStatement" && x.handler)
          return walk((x.handler as Node).body) || walk(x.finalizer);
        if (x.type === "FunctionDeclaration") return false;
        if (x.type === "VariableDeclarator" && isFunction(bare(x.init as Node)))
          return false;
        if (isFunction(x)) return enters(x);
        if (/^(?:Call|New)Expression$/.test(x.type)) {
          const to = bare(node(x, "callee")),
            args = nodes(x, "arguments"),
            by = to?.type === "MemberExpression" ? calledFrom(to) : undefined,
            root = rootOf(to);
          if (to?.type !== "MemberExpression") {
            if (reaches(to)) return true;
          } else if (
            boxed(root) ||
            (!(by !== undefined && trusty(by)) &&
              (root === undefined || unsure(root, names)))
          ) {
            if (unsafe()) return true;
          } else if (by !== undefined && rows_(by)) {
            if (reaches(args[actSecond.test(by) ? 1 : 0])) return true;
          }
          const name = by ?? (isName(to) ? named(to) : "");
          // 渡した関数を呼ぶ、外の決まった処理。広げた引数は、どの位置に関数があるかが分からない。
          if (calling.test(name) && !rows_(name)) {
            if (
              reaches(args[calledSecond.test(name) ? 1 : 0]) ||
              args.some((y) => y.type === "SpreadElement" && reaches(y))
            )
              return true;
          }
        }
        return Object.entries(x).some(
          ([k, y]) =>
            !!y &&
            typeof y === "object" &&
            (x.computed || (k !== "property" && k !== "key")) &&
            walk(y),
        );
      };
    return walk(n);
  }
  /** 定義が受け取ったものでも、外の決まった名前でもなく、何を指すかが分からない名前か。 */
  const unsure = (k: string, names: Names): boolean => {
    const own = names.get(k);
    return own
      ? !/^(?:prop|state|get|method)$/.test(own.term.op)
      : (!(k in globalThis) || tops.has(k)) && !pure.has(k) && !isMethod(k);
  };
  /** 外の決まった処理を、名前を書いて直に呼び、渡した関数を呼ばないものか。 */
  const settledCall = (callee: Node, name: string, names: Names): boolean => {
    const root = rootOf(callee);
    return (
      root !== undefined &&
      root in globalThis &&
      !unsure(root, names) &&
      callee.type === "MemberExpression" &&
      !callee.computed &&
      !calling.test(name) &&
      !/^(?:call|bind)$/.test(name)
    );
  };
  /** 名前で呼ぶ処理の本文。 */
  const actOf = (
    k: string,
    names: Names,
    own?: ReadonlyMap<string, Node>,
  ): Node | undefined => {
    const inner = own?.get(k) ?? names.get(k)?.local;
    if (inner) return inner;
    if (names.has(k) && names.get(k)?.term.op !== "method") return undefined;
    return called(k)?.f;
  };
  /** 値として渡された処理のどれかが、失敗し得るか。 */
  let handedFails: boolean | undefined;
  const unsafe = (): boolean => {
    if (handedFails === undefined) {
      // 求める途中で同じことを問われたら、ほかの処理の答えで決まる。
      handedFails = false;
      handedFails = handed().some(
        (f) => isFunction(f) && !f.async && failsInside(f, new Map()),
      );
    }
    return handedFails;
  };
  /** 渡していない引数の既定値が、失敗し得るか。 */
  const defaultsFail = (
    params: readonly Node[],
    args: readonly Term[],
    names: Names,
  ): boolean => {
    const inner = hidden(params.flatMap(boundBy), names);
    return params.some(
      (p, i) =>
        failsIn(p, inner) && !(p.type === "AssignmentPattern" && args[i]),
    );
  };
  /** いま読む処理の中で、本文へ入った数。 */
  let runs_ = 0;
  /** 関数の本文を読む。途中で終わる道は、その関数の中だけのもの。 */
  function run(
    f: Node,
    when: readonly Term[],
    names: Names,
    at: At,
  ): readonly Exit[] {
    const held = waits_;
    waits_ = false;
    runs_ += 1;
    if (runs_ > most) {
      unread.add(
        `${at.through[0]} の中の呼出しが ${most} を超え、続きを読まない`,
      );
      return [];
    }
    const body = bare(f.body as Node) as Node,
      // 呼ぶ前に起きた失敗（渡す値を求める処理など）は、この関数の失敗ではない。
      mine = raised(),
      // 一つずつ返す関数は、呼んだだけでは動かない。
      later = f.generator
        ? [
            make("text", `${said(f)} の返す値を読んだとき`, [], {
              site: siteOf(f),
            }),
          ]
        : [],
      here = [...when, ...mine.map((e) => not(and(e.when))), ...later];
    if (f.generator)
      unread.add(`${at.through.join(" → ")} の、一つずつ返す関数 ${said(f)}`);
    // 待つ処理は、待った所から先だけが後で動く。呼んだ側の続きは、そのまま進む。
    if (f.async)
      at = {
        ...at,
        line: {
          into: at.line.into,
          ...(held || at.through.length < 2 ? {} : { free: here.length }),
        },
      };
    let failed: readonly Exit[];
    if (body.type === "BlockStatement")
      failed = block(nodes(body, "body"), here, names, at).filter(
        (e) => e.by === "throw",
      );
    else {
      heed(body, here, at);
      expression(body, here, names, at);
      failed = raised();
    }
    raised_ = [...mine];
    return later.reduce<readonly Exit[]>((all, x) => under(x, all), failed);
  }
  /** 値がないか。 */
  const absent = (t: Term): Term =>
    or([same(t, nothing()), same(t, lit(null))]);
  /** 「?.」のつながりが、そこまで続く条件。内側から順に並べる。 */
  const perhaps = (n: Node, names: Names): Term[] => {
    const found: Term[] = [];
    for (let x = n; /^(?:Call|Member)Expression$/.test(x.type); ) {
      const to = bare(
        node(x, x.type === "CallExpression" ? "callee" : "object"),
      );
      if (!to) break;
      if (x.optional) {
        const t = termOf(to, names);
        // 置いた部品と受け取った処理は、あるときだけ呼ぶものとして示す。
        if (!/^(?:object|list|function|method)$/.test(reduce(t).op))
          found.unshift(placed(t) || received(t) ? t : not(absent(t)));
      }
      x = to;
    }
    return found;
  };
  /** 置いた部品を指す式か。 */
  const placed = (t: Term): boolean =>
    someIn(
      t,
      (x) => x.op === "prop" && !!placedIn(x),
      (x) => !/^(?:prop|function)$/.test(x.op),
    );
  /** 置いたものの一覧か、そのうちの一つか。どちらでもなければ undefined。 */
  const placedKinds = new Map<Term, "one" | "many" | undefined>(),
    placedAs = (t: Term): "one" | "many" | undefined => {
      if (!placedKinds.has(t)) placedKinds.set(t, placedKind(t));
      return placedKinds.get(t);
    };
  function placedKind(t: Term): "one" | "many" | undefined {
    const from = must(t.of[0] ?? t);
    if (t.op === "member" && from.op === "prop") {
      const by = placedIn(t);
      return by && (by.from === "supporters" ? "many" : "one");
    }
    if (/^(?:choose|and|or|fallback)$/.test(t.op)) {
      const all = t.of.map(placedAs);
      return all.includes("one")
        ? "one"
        : all.includes("many")
          ? "many"
          : undefined;
    }
    if (t.op === "index" || t.op === "item")
      return placedAs(from) === "many" ? "one" : undefined;
    if (t.op !== "call") return undefined;
    // 並びの処理は、一つを取り出すか、絞った一覧を返す。項目ごとに置いたものは、キーで一つになる。
    const of = from.op === "member" && from.of[0] && placedAs(from.of[0]);
    return of === "many"
      ? /^\??(?:at|find|findLast)$/.test(from.name)
        ? "one"
        : "many"
      : placedAs(from);
  }
  function call(n: Node, when: readonly Term[], names: Names, at: At): void {
    const held = waits_;
    waits_ = false;
    const callee = bare(node(n, "callee")) as Node,
      given = nodes(n, "arguments"),
      bound =
        callee.type === "Identifier" ? names.get(named(callee)) : undefined,
      f = calleeOf(n, names),
      where = at.through.join(" → "),
      step = (x: Pick<Step, "kind" | "name"> & Partial<Step>) =>
        at.line.into.push({
          args: argsOf(n, names),
          later: at.later,
          through: at.through,
          ...x,
          // 同じ文の中で先に呼んだ処理が失敗すれば、ここへは来ない。
          when: [...(x.when ?? when), ...raised_.map((e) => not(and(e.when)))],
        });
    /** 中を順に読めない処理が、失敗し得るとき。 */
    const fails = (by: string): void => {
      raised_.push({
        by: "throw",
        when: [
          ...when,
          make("text", `${by} が途中で失敗したとき`, [], { site: siteOf(n) }),
        ],
      });
    };
    met.add(callee.start);
    if (f.op === "method" && f.name === "afterUpdate") {
      const to = bare(given[0]),
        after = isName(to) ? actOf(to.name, names) : to;
      if (!isFunction(after)) {
        doubt(`${where} の afterUpdate`);
        return;
      }
      for (const x of mentions([to, after], nowhere)) met.add(x.at.start);
      const inner = new Map(names);
      // 表示が替わった後に置かれている部品は、替わる前と違い得る。
      for (const [k, b] of inner)
        if (b.term.op === "prop" && placedIn(b.term))
          inner.set(k, { term: updated(b.term) });
      run(after, when, inner, { ...at, later: true });
      return;
    }
    const rows = callee.type === "MemberExpression" ? [f.of[0] as Term] : [],
      // 「?.」で止まれば、引数も求めない。
      sure = [...when, ...perhaps(n, names)];
    if (f.op !== "method" && callee.type === "MemberExpression")
      expression(callee, when, names, at);
    for (const x of given) {
      const g = bare(x);
      if (!isFunction(g)) expression(x, sure, names, at);
      else if (f.op === "method" && setters.has(f.name)) {
        for (const y of mentions(g, nowhere)) met.add(y.at.start);
        if (acts(g, names))
          doubt(`${where} が、${f.name} へ渡す関数の中で処理を呼ぶ`);
      } else
        within(
          g,
          rows,
          sure,
          names,
          at,
          said(callee),
          rows_(f.name.replace("?", "")),
        );
    }
    const seen = halfway(given, names);
    const local = isFunction(callee) ? callee : bound?.local;
    if (local) {
      const name = isFunction(callee) ? "その場の処理" : named(callee);
      if (at.through.includes(`${name}()`)) {
        unread.add(`${where} が ${name} をくり返し呼ぶ`);
        return;
      }
      const inner = new Map(names),
        args = argsOf(n, seen),
        through = [...at.through, `${name}()`],
        kept = trail,
        failures = [...raised_];
      // 名前の付いた関数の式は、その名前で自分を呼べる。
      if (local.type === "FunctionExpression" && local.id)
        declare(local, inner);
      trail += `/${n.start}`;
      for (const [i, p] of nodes(local, "params").entries())
        take(
          p,
          p.type === "RestElement"
            ? list(args.slice(i))
            : (args[i] ?? nothing()),
          when,
          inner,
          { ...at, through },
          loose,
        );
      waits_ = held;
      const failed = run(local, when, inner, { ...at, through });
      // 待たない処理の失敗は、呼んだ側の続きを止めない。
      if (local.async) raised_ = failures;
      else raise(failed, when);
      trail = kept;
      return;
    }
    if (f.op !== "method") {
      if (!/^(?:MemberExpression|Identifier)$/.test(callee.type))
        expression(callee, when, names, at);
      const name = f.name.replace("?", "");
      // 置いた部品の一覧を絞るだけの呼出しは、部品の処理ではない。
      const one = f.op === "member" && placedAs(must(f.of[0])) === "one",
        act =
          f.op !== "member" || (standard(name) && !one)
            ? undefined
            : placed(f)
              ? "call"
              : received(f)
                ? "invoke"
                : undefined;
      // 渡した処理や、値から選んだ処理の失敗も、続きを止める。
      const to = bare(given[actSecond.test(name) ? 1 : 0]),
        known =
          callee.type === "Identifier"
            ? actOf(named(callee), names)
            : undefined,
        mine =
          callee.type === "Identifier" &&
          !names.has(named(callee)) &&
          !tops.has(named(callee));
      if (isFunction(known)) {
        // 呼んだ補助が、さらに呼ぶ補助の中までは見ない。
        for (const k of new Set([...changedOf(known), ...assignedIn(known)]))
          if (!isFunction(tops.get(k))) beyond(k, at);
        if (
          !known.async &&
          (failsIn(
            known.body,
            hidden(nodes(known, "params").flatMap(boundBy), names),
          ) ||
            defaultsFail(nodes(known, "params"), argsOf(n, seen), names))
        )
          fails(named(callee));
      } else if (rows_(name) && !boxed(rootOf(callee))) {
        const row =
          to?.type === "Identifier" ? actOf(named(to), names) : undefined;
        if (
          to &&
          !isFunction(to) &&
          !/Literal$/.test(to.type) &&
          (isFunction(row)
            ? !row.async && failsInside(row, names)
            : !(to.type === "Identifier" && !unsure(named(to), names)) &&
              unsafe())
        )
          fails(said(to));
      } else if (
        (!act || homemade.has(name)) &&
        !mine &&
        (!trusty(name) || boxed(rootOf(callee))) &&
        !settledCall(callee, name, names) &&
        unsafe()
      )
        fails(said(callee));
      if (
        !act &&
        !standard(name) &&
        given.some((x) => termOf(x, seen).op === "method")
      )
        doubt(`${where} が、${said(callee)} へ処理を渡す`);
      if (act)
        step({
          kind: act,
          name,
          callee: f,
          when: sure,
        });
      const root = rootOf(callee);
      if (
        callee.type === "MemberExpression" &&
        root !== undefined &&
        !names.has(root) &&
        tops.has(root) &&
        changing.test(name)
      )
        unread.add(
          `${at.through.at(-1)} が、定義の外側の ${root} を書き換える。後の操作への影響は追わない`,
        );
      return;
    }
    const { name } = f;
    if (given.some((x) => x.type === "SpreadElement"))
      unread.add(`${where} が ${name} へ、広げた引数を渡す`);
    if (name === "ask" && asks) {
      const [kind = nothing(), ...rest] = argsOf(n, seen);
      for (const { when: more, value } of choices(kind))
        step({
          kind: "ask",
          name: value.op === "lit" ? String(value.value) : "",
          args: rest,
          when: [...when, ...more],
        });
      if (choices(kind).some((x) => x.value.op !== "lit"))
        unread.add(`${where} が出す確認の名前 ${said(given[0] as Node)}`);
      return;
    }
    const state = setters.get(name);
    if (state !== undefined) {
      const g = bare(given[0]),
        old = prior(state),
        value = isFunction(g)
          ? (termOf(g, seen).apply?.([old]) ??
            depends(`${state} の新しい値`, [old, termOf(g, seen)]))
          : given[0]
            ? termOf(given[0], seen)
            : nothing();
      step({ kind: "write", name: state, args: [value] });
      return;
    }
    if (notices.has(name)) {
      step({ kind: "notice", name });
      return;
    }
    if (guarded.has(name) && at.through.length) {
      step({ kind: "guarded", name });
      return;
    }
    if (at.through.includes(name)) {
      unread.add(`${where} が ${name} をくり返し呼ぶ`);
      return;
    }
    const g = runOf(name);
    if (!g) {
      unread.add(`処理 ${name} の本文`);
      return;
    }
    const kept = trail,
      failures = [...raised_];
    trail += `/${n.start}`;
    waits_ = held;
    const { failed } = enter(g, argsOf(n, seen), name, when, {
      ...at,
      through: [...at.through, name],
    });
    if (g.async) raised_ = failures;
    else raise(failed, when);
    trail = kept;
  }
  /** 条件で分かれる値を、条件ごとに分ける。表から選ぶ値は、表にあるものに分ける。 */
  const choices = (
    t: Term,
  ): readonly { when: readonly Term[]; value: Term }[] => {
    const x = valued(t),
      fork = forkOf(x);
    if (fork) {
      const { test, yes, no } = fork;
      return [
        ...choices(yes).map((r) => ({ ...r, when: [test, ...r.when] })),
        ...choices(no).map((r) => ({ ...r, when: [not(test), ...r.when] })),
      ];
    }
    const table = x.op === "index" ? reduce(x.of[0] as Term) : undefined;
    return table?.op === "object" && !keysOf(table).includes("...")
      ? keysOf(table).map((k) => ({
          when: [same(x.of[1] as Term, lit(k))],
          value: fieldOf(table, k) as Term,
        }))
      : [{ when: [], value: x }];
  };

  /** 確かめてから行う処理。 */
  const guarded = new Set(
    subject.asking?.through ? [subject.asking.through.method] : [],
  );
  function runOf(k: string): Node | undefined {
    if (!runs.has(k)) {
      const f = source.functionOf(source.method(k)?.value as Node | undefined);
      runs.set(k, isFunction(f) ? f : undefined);
    }
    return runs.get(k);
  }
  /** 処理の本文へ入る。 */
  function enter(
    f: Node,
    args: readonly Term[],
    name: string,
    when: readonly Term[],
    at: At,
    /** 渡していない引数の値。 */
    rest: (i: number) => Term = nothing,
  ): { scope: Names; failed: readonly Exit[] } {
    const kept = loose;
    loose = looses.get(f) ?? looseIn(f, changedOf(f));
    looses.set(f, loose);
    const [p, ...params] = nodes(f, "params"),
      scope = scopeOf(p, name),
      names = new Map(scope);
    if (at.later)
      for (const [k, b] of names)
        if (b.term.op === "prop" && placedIn(b.term))
          names.set(k, { term: updated(b.term) });
    // ほかは、名前のつながりから、書き換え得るとしたもの。
    const plain = rewritten(f.body);
    for (const [k, b] of names)
      if (
        loose.has(k) &&
        /^(?:state|prop|get)$/.test(b.term.op) &&
        !placedIn(b.term)
      )
        unread.add(
          `${name} が、受け取った ${k} の中を${plain.has(k) ? "書き換える" : "書き換え得る"}`,
        );
    // 別の名前や、返す関数を通して書き換えるもの。
    for (const k of changedOf(f))
      if (!names.has(k) && !isFunction(tops.get(k)))
        beyond(k, at, !plain.has(k));
    for (const [i, x] of params.entries())
      take(x, args[i] ?? rest(i), when, names, at, loose);
    const failed = run(f, when, names, at);
    loose = kept;
    return { scope, failed };
  }
  /** 引数の名前。受ける形で書いた引数は、順番で呼ぶ。 */
  const paramsOf = (f: Node): readonly string[] =>
    nodes(f, "params")
      .slice(1)
      .map((p, i) => {
        const x = p.type === "AssignmentPattern" ? node(p, "left") : p;
        return x.type === "Identifier" ? named(x) : `引数${i + 1}`;
      });
  /** 型で宣言した、組の項目の全部。 */
  const fieldsIn = (type: TypeName): readonly string[] | undefined => {
    const [one, ...more] = shapeOf(type).any,
      spec = one && !one.list && !more.length && subject.types?.[one.name];
    if (!spec || typeof spec !== "object") return undefined;
    const list = (Array.isArray(spec) ? spec : [spec]) as readonly unknown[];
    return list.every((x) => typeof x === "object")
      ? [...new Set(list.flatMap((x) => Object.keys(x as object)))]
      : undefined;
  };
  const read = (f: Node, name: string, params: readonly string[]): Method => {
    declared = new Map(
      params.flatMap((k, i) => {
        const type = methods[name]?.args?.[i],
          fields = type && fieldsIn(type);
        return fields ? [[k, fields] as const] : [];
      }),
    );
    runs_ = 0;
    raised_ = [];
    tails = [];
    waits_ = false;
    doubted = false;
    if (patched) doubt(`${name} が使い得る、差し替えた標準の処理`);
    const into: Step[] = [],
      { scope } = enter(
        f,
        params.map((k) => make("arg", k)),
        name,
        [],
        { through: [name], later: false, line: { into } },
      );
    // 本文に書いた処理の名前は、必ずどこかで読むはず。読んでいなければ、読み漏らしとして示す。
    for (const x of mentions(f.body, nowhere))
      if (scope.get(x.name)?.term.op === "method" && !met.has(x.at.start))
        doubt(`${name} の中で読めない ${x.name}`);
    // 後で動く処理どうしの順は決まらない。最後に書くものを、確定と示さない。
    const order = new Map<string, number>();
    for (const { steps, sure } of tails)
      for (const k of new Set(
        steps.flatMap((x) => (sure && x.kind === "write" ? [x.name] : [])),
      ))
        order.set(k, (order.get(k) ?? 0) + 1);
    for (const [k, n] of order)
      if (n > 1) doubt(`${name} の、後で動く処理どうしが ${k} を書く順`);
    const all = [into, ...tails.map((x) => x.steps)].flat(),
      unless = make("text", "追わない書き方が、結果を変えないとき", [], {
        site: own,
      });
    return {
      params,
      steps: settled(
        doubted ? all.map((x) => ({ ...x, when: [...x.when, unless] })) : all,
      ),
    };
  };
  /** 共通の処理が本体を持つもの。読めなかった所には数えない。 */
  const shared = new Set<string>(
    subject.asking ? Object.values(askingNames) : [],
  );
  /** 確認の宣言の中の条件。 */
  const test = (k: string, key: "still" | "can", args: Term): Term[] => {
    const f = source.functionOf(
      source.agreement(k, key)?.value as Node | undefined,
    );
    return isFunction(f)
      ? [answerOf(f, [args], `${k} の再確認`) ?? depends("再確認", [args])]
      : [];
  };
  /** 確認を出した後に、その対象が変わったか。 */
  const lapsed = (): Term => {
    const request = make("state", askingNames.request),
      { answers = {}, space = "" } = subject.asking ?? {};
    return or(
      Object.keys(answers).flatMap((k) =>
        test(k, "still", member(request, "args")).map((still) =>
          and([
            same(member(request, "kind"), lit(`${space}.${k}`)),
            not(still),
          ]),
        ),
      ),
    );
  };
  const known = new Map<string, Method | undefined>();
  /** 値の全部。決まった値だけに分かれなければ undefined。 */
  const valuesOf = (t: Term, own: Term): readonly unknown[] | undefined => {
    const found = new Set<unknown>(),
      seen = new Set<Term>(),
      walk = (y: Term): boolean => {
        const x = valued(y);
        if (x === own || seen.has(x)) return true;
        seen.add(x);
        if (x.op === "lit") found.add(x.value);
        return (
          x.op === "lit" || (x.op === "choose" && x.of.slice(1).every(walk))
        );
      };
    return walk(t) ? [...found] : undefined;
  };
  /** 構成と宣言が、名前で指すもの。処理の本文は含まない。 */
  const pointed = new Set<string>(),
    note = (v: unknown): void => {
      if (typeof v === "string") pointed.add(v);
      else if (v && typeof v === "object") Object.values(v).forEach(note);
    };
  let written: Map<string, Term[]> | undefined;
  const reading: Reading = {
    noteOf: source.noteOf,
    getter: (k) => (k === askingNames.lapsed ? lapsed() : inputOf(k)),
    initial: (k) => {
      const f = source.functionOf(source.initial(k)?.value as Node | undefined);
      return isFunction(f)
        ? (answerOf(f, [], `${k} の初めの値`) ?? depends(k, []))
        : literal(states[k]?.default);
    },
    range: (k) => {
      if (!written) {
        written = new Map();
        note(subject);
        for (const x of [
          ...Object.keys(methods).flatMap((m) => {
            const read = reading.method(m);
            // ほかの処理だけが呼ぶものは、呼ぶ側で渡す値とともに読む。
            return methods[m]?.public || pointed.has(m) ? [read] : [];
          }),
          ...Object.keys(subject.asking?.answers ?? {}).map(reading.confirm),
        ])
          for (const { kind, name, args } of x?.steps ?? [])
            if (kind === "write")
              written.set(name, [...(written.get(name) ?? []), ...args]);
      }
      // 読めなかった所があれば、そこで何を書くかは分からない。
      if (unread.size) return undefined;
      const own = make("state", k),
        all = (written.get(k) ?? []).map((t) => valuesOf(t, own)),
        first = all.every((x) => x !== undefined)
          ? valuesOf(reading.initial(k), own)
          : undefined;
      return first && [...new Set([...first, ...all.flat()])];
    },
    method: (k) => {
      if (!known.has(k)) {
        known.set(k, undefined);
        const f = runOf(k);
        if (f) known.set(k, read(f, k, paramsOf(f)));
        else if (Object.hasOwn(methods, k) && !shared.has(k))
          unread.add(`処理 ${k} の本文`);
      }
      return known.get(k);
    },
    confirm: (k) => {
      const args = confirmed(),
        f = source.functionOf(
          source.agreement(k, "confirm")?.value as Node | undefined,
        );
      return isFunction(f)
        ? {
            must: [...test(k, "still", args), ...test(k, "can", args)],
            steps: read(f, `${k} に同意`, ["確認"]).steps,
          }
        : undefined;
    },
    unsaved: () => {
      const guard = subject.asking?.guard;
      if (guard?.when) return inputOf(guard.when);
      const f = source.functionOf(
        source.guard("when")?.value as Node | undefined,
      );
      return answerOf(f, [], "未保存の条件") ?? depends("未保存の入力", []);
    },
    unread: () => [...unread],
  };
  return reading;
}
/** 定義に書いた値。 */
export const literal = (v: unknown): Term =>
  Array.isArray(v)
    ? list(v.map(literal))
    : v && typeof v === "object"
      ? object(Object.entries(v).map(([k, x]) => [k, literal(x)]))
      : lit(v);
/** 成り立たない道を外し、分かり切った条件を消し、同じものを一つにする。 */
function settled(steps: readonly Step[]): readonly Step[] {
  const seen = new Set<string>(),
    /** 同じ相手への、直前の処理。間に別の値を挟めば、同じ書込みでも後のものが残る。 */
    last = new Map<string, string>();
  return steps.flatMap((s) => {
    const known = new Known([]);
    for (const x of s.when) known.add(x);
    if (known.dead) return [];
    const simple = (t: Term) => reduce(known.under(reduce(t))),
      made: Step = {
        ...s,
        when: known.list,
        args: s.args.map(simple),
        ...(s.callee ? { callee: s.callee } : {}),
      },
      key = [
        made.kind,
        made.name,
        made.later,
        made.callee?.id,
        made.when.map((x) => x.id),
        made.args.map((x) => x.id),
      ].join("|");
    const to = made.kind === "ask" ? "ask" : `${made.kind} ${made.name}`;
    // 前の値から求める更新は、続けて行うたびに値が変わる。
    const again = made.args.some((x) =>
      [...readsOf(x)].some((y) => priorIn(y) !== undefined),
    );
    if (!again && seen.has(key) && last.get(to) === key) return [];
    seen.add(key);
    last.set(to, key);
    return [made];
  });
}
