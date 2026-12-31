/**
 * 見本（各 ID の Samples/sample.json）の形と、公開 Interface との照合。
 *
 * @responsibility 見本の値・応答例・比較の書き方だけを決め、値の型は公開 Interface から取る。部品・製品・操作の名前は持たない。
 * @trace ARCH-000003
 */
import type { Placed } from "./composition.ts";
import type { GuideFile } from "./guide.ts";
import {
  type InputSpec,
  inputShape,
  isBasic,
  isEventType,
  type Look,
  shapeOf,
  specOf,
} from "./shape.ts";

/** 見本のデータ。undefined は、値を渡さないこと。 */
export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json };
/** 見本の値の名前 → 値。ほかの値は変えない。 */
export type Patch = Readonly<Record<string, Json>>;
/** 名前（data の名前）で指すか、その場に書く。 */
export type Given = string | Patch;
/** 通知への応答の例。args は起きた通知の引数（省くと、どの引数でも同じ）、returns は戻り値、set は次に渡す公開入力。
 *  args の any は、どの値でもよい所。入力した文のように、例を書き尽くせない引数に使う。
 *  set の値には、起きた通知の引数（raised）と、今の値の一部だけを替える書き方（change）を使える。
 *  change の中では、変える前の値の項目（now）も使える。plus を添えると、その数だけ進める。
 *  前提（from）の中の none は、値がないこと。
 *  from は、この例が前提とする今の値。書いた項目がすべて今の値と同じときだけ使う。書いていない項目は問わない。
 *  答えと一緒に値を入れ替える例は、別の前提で作った値に戻さないよう必ず書く。どの値でもよければ {} とする。 */
export type Response = {
  args?: readonly Json[];
  from?: Given;
  returns?: Json;
  set?: Given;
  /** 同じ見本を、別に開くときに足す条件（key・value の組）。起きた通知の引数を使える。 */
  again?: readonly Json[];
};
export type Responses = Readonly<Record<string, readonly Response[]>>;
/** 見本の一場面。composition を省くと、対象そのものを置き、properties の名前の公開入力へ値を渡す。 */
export type SceneFile = {
  properties?: Patch;
  /** 公開入力へ直に渡さず、値からも型が決まらない見本の値の型。「値.項目」は、値の中の記録の項目。 */
  types?: Readonly<Record<string, string | InputSpec>>;
  composition?: Placed;
  events?: Responses;
};
/** 選択肢。文字は、候補が公開 Interface で決まっている見本の値の名前。 */
export type OptionFile = string | Readonly<Record<string, Given>>;
export type Choices = Readonly<Record<string, string>>;
/** 比べる軸。文字は選択肢の名前。 */
export type AxisFile =
  | string
  | { label: string; choices: Readonly<Record<string, Given>> };
export type Meta = { paths: readonly string[]; separator: string };
export type Usual = { value: string; by: string };
export type ComparisonFile = SceneFile & {
  rows?: AxisFile;
  columns?: AxisFile;
  layout?: "matrix" | "stacked";
  /** 成り立たない組。 */
  except?: readonly Choices[];
  /** 行の Variant ごとに添える、今の値。paths は 部位.属性。 */
  meta?: Meta;
  /** 標準の組の印。Variant の value と、列の名前で選ぶ by が、同じ値を指す組に付ける。 */
  standard?: Usual;
  /** 比べる間だけ変える値。 */
  set?: Given;
  note?: string;
};
/** 状態を付ける、または焦点を重ねる相手。読み上げの役割と名前で指す。 */
export type Find = { role: string; name?: string };
export type TargetFile = {
  id: string;
  label: string;
  at?: Find;
  /** 状態の名前 → その状態を実物で示す値。 */
  set?: Readonly<Record<string, Given>>;
  states?: readonly string[];
};
/** 定義の Variant と状態から作る比較。set の状態は実物の公開入力で示し、ほかの状態は見た目を固定する。 */
export type StatesFile = SceneFile & {
  variants?: Readonly<Record<string, Given>>;
  set?: Readonly<Record<string, Given>>;
  only?: readonly string[];
  at?: Find;
  targets?:
    | readonly TargetFile[]
    | Readonly<Record<string, readonly TargetFile[]>>;
  targetLabel?: string;
  focusDisabled?: boolean;
  openDisabled?: boolean;
  note?: string;
};
export type ViewFile = {
  width?: number;
  wide?: boolean;
  stacked?: boolean;
  interactive?: boolean;
  previewOnly?: boolean;
  inline?: readonly ("preview" | "card")[];
  hint?: string;
  /** 画面の見本で、選択肢を URL に示す名前。 */
  address?: Readonly<Record<string, string>>;
  /** 選択肢の候補の、表示する名前。{"$":"str","id":…} は、画面と同じ文言。 */
  names?: Readonly<Record<string, Readonly<Record<string, Json>>>>;
  /** 最初にだけ読まれる値の選択肢。選び直すと、見本を始めから開く。 */
  begin?: readonly string[];
  /** 未保存の入力があるかを答える、公開の処理の名前。 */
  unsaved?: string;
};
/** 一覧と個別ページへの掲載。名前と概要は定義書が持つ。 */
export type PageFile = {
  category: string;
  path: string;
  /** 見本で確かめる観点。 */
  viewpoint: string;
  /** 一覧での見せ方。 */
  format: string;
};
export type SampleFile = SceneFile & {
  /** 部品の掲載情報。 */
  page?: PageFile;
  /** UI の案内へ差し込む実物。 */
  guide?: GuideFile;
  /** 置く画面の見本を合わせて使う。値と通知の名前は、構成の接続から決まる。 */
  with?: readonly string[];
  /** 置く画面を開いた状態にする値。キーは、配置の名前の並び。 */
  starts?: Readonly<Record<string, Given>>;
  /** 名前を付けて使い回す、値の組。 */
  data?: Readonly<Record<string, Patch>>;
  /** 応答条件。選んだ条件の応答を、events より先に使う。 */
  cases?: Readonly<Record<string, Responses>>;
  options?: Readonly<Record<string, OptionFile>>;
  /** 選択肢を示す条件。ほかの選択肢の名前 → 選ばれている値。 */
  when?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  /** 先頭ではない、最初に選ばれている値。 */
  start?: Choices;
  /** 選び直したときに、ほかの選択肢を戻す値。 */
  resets?: Readonly<Record<string, Choices>>;
  card?: SceneFile & { set?: Given; start?: Choices };
  comparison?: ComparisonFile;
  states?: StatesFile;
  view?: ViewFile;
};
export const caseOption = "応答条件";
/** 閲覧画面が決める値。見本には {"$":"viewing","path":名前} と書く。右は、型の照合に使う例。 */
export const viewing = {
  brand: "brand",
  theme: "theme",
  themes: [{ id: "theme", name: "theme" }],
  locale: "ja-JP",
  narrow: false,
  logo: "logo",
  image: "image",
  brandName: "brand",
} as const satisfies Readonly<Record<string, Json>>;
export type Viewing = { readonly [K in keyof typeof viewing]: Json };
/** 画面の見本を囲む側が決める値。ブランドの名前と画像は、描く場所のブランドから取る。 */
export type Around = Omit<Viewing, "logo" | "image" | "brandName">;
/** 閲覧画面が決める値を埋める。 */
export function seenAs(v: unknown, given: Partial<Viewing> = viewing): unknown {
  if (Array.isArray(v)) return v.map((x) => seenAs(x, given));
  if (!v || typeof v !== "object") return v;
  const { $, path } = v as { $?: unknown; path?: string };
  if ($ === "viewing") {
    if (!Object.hasOwn(given, path ?? ""))
      throw Error(`見本の閲覧条件がない ${path}`);
    return given[path as keyof Viewing];
  }
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [k, seenAs(x, given)]),
  );
}

const said = (v: unknown): string => {
  const s = JSON.stringify(v) ?? "指定なし";
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};
const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** 値が、公開する型に合わない理由。合えば undefined。指定なし・null・false・0・空文字を区別する。 */
export function misfit(
  v: unknown,
  spec: InputSpec,
  look: Look,
  at = "",
): string | undefined {
  // 通知の引数は、起きるまで値が決まらない。
  if (mark(v) === "raised" || isAny(v)) return;
  const where = at ? `${at}：` : "";
  if (isEventType(spec.type)) return `${where}通知に値は渡せない`;
  const s = inputShape(spec, {});
  if (v === undefined)
    return s.optional || spec.default !== undefined
      ? undefined
      : `${where}値がない`;
  if (spec.of && !(spec.of as readonly unknown[]).includes(v))
    return `${where}受けられない値 ${said(v)}（${spec.of.join("・")}）`;
  const reasons = s.any.map((x) => {
    if (!x.list) return one(v, x.name, look, at);
    if (!Array.isArray(v)) return `${where}並びではない ${said(v)}`;
    for (const [i, item] of v.entries()) {
      const why = one(item, x.name, look, `${at}[${i}]`);
      if (why) return why;
    }
    return undefined;
  });
  return reasons.some((r) => r === undefined) ? undefined : reasons[0];
}
function one(
  v: unknown,
  name: string,
  look: Look,
  at: string,
): string | undefined {
  if (mark(v) === "raised" || isAny(v)) return;
  const where = at ? `${at}：` : "",
    no = (wanted: string) => `${where}${wanted}ではない値 ${said(v)}`,
    is = (ok: boolean, wanted: string) => (ok ? undefined : no(wanted));
  switch (name) {
    case "unknown":
    case "Color":
    case "BrandAsset":
      return;
    case "text":
    case "str":
    case "IconKey":
      return is(typeof v === "string", "文字");
    case "number":
      return is(typeof v === "number", "数");
    case "boolean":
      return is(typeof v === "boolean", "真偽");
    case "empty":
      return is(v === null, "null");
    case "slot":
      return is(
        typeof v === "string" || typeof v === "number",
        "文字だけの中身",
      );
    case "Amounts":
      return is(
        isRecord(v) &&
          Object.values(v).every((x) => x === null || typeof x === "number"),
        "ID ごとの数",
      );
  }
  if (isBasic(name)) return;
  const t = look(name) as unknown;
  if (t === undefined) return `${where}型がない ${name}`;
  const list = Array.isArray(t) ? (t as readonly unknown[]) : [t];
  if (list.every((x) => typeof x !== "object"))
    return list.includes(v)
      ? undefined
      : `${where}受けられない値 ${said(v)}（${list.join("・")}）`;
  if (!isRecord(v)) return no("項目を持つ値");
  const reasons = list.map((r) =>
    record(v, r as Record<string, unknown>, look, at),
  );
  return reasons.some((r) => r === undefined) ? undefined : reasons[0];
}
function record(
  v: Record<string, unknown>,
  to: Record<string, unknown>,
  look: Look,
  at: string,
): string | undefined {
  const path = (k: string) => (at ? `${at}.${k}` : k);
  for (const k of Object.keys(v))
    if (!Object.hasOwn(to, k)) return `${path(k)}：項目がない`;
  for (const [k, x] of Object.entries(to)) {
    if (Array.isArray(x)) {
      if (!(x as unknown[]).includes(v[k]))
        return `${path(k)}：受けられない値 ${said(v[k])}（${x.join("・")}）`;
      continue;
    }
    const spec = specOf(x as string | InputSpec);
    if (v[k] === undefined && isEventType(spec.type)) {
      if (spec.type.endsWith("?")) continue;
      return `${path(k)}：通知がない（構成で接続する）`;
    }
    const why = misfit(v[k], spec, look, path(k));
    if (why) return why;
  }
  return;
}
const mark = (v: unknown): string | undefined => {
  const at = isRecord(v) ? v.$ : undefined;
  return typeof at === "string" ? at : undefined;
};
/** 応答例の引数の、どの値でもよい所。 */
export const isAny = (v: unknown): boolean => mark(v) === "any";
/** 応答例の引数のほかに書かれた any の場所。引数でなければ、照らす相手がなく、印のまま画面へ渡ってしまう。 */
export function strayAny(v: unknown, at = ""): string | undefined {
  if (isAny(v)) return at || "値";
  if (!v || typeof v !== "object") return;
  for (const [k, x] of Object.entries(v)) {
    const found = strayAny(x, at ? `${at}.${k}` : k);
    if (found) return found;
  }
  return;
}
/** 並びの中の要素を、番号の項目（key）で指す書き方。前提（from）では has・lacks、変更（change）の中では change・add・remove を使う。 */
type Items = {
  key: string;
  has?: Readonly<Record<string, unknown>>;
  /** 並びにない番号。加える応答を、一件目・二件目と分けるときに使う。 */
  lacks?: readonly string[];
  change?: Readonly<Record<string, unknown>>;
  /** 先頭へ加えるときは first。 */
  add?: readonly unknown[];
  first?: boolean;
  remove?: readonly unknown[];
};
const itemsOf = (v: unknown): Items | undefined =>
  mark(v) === "items" ? (v as Items) : undefined;
const itemKeys = [
  "$",
  "key",
  "has",
  "lacks",
  "change",
  "add",
  "first",
  "remove",
];
/** 起きた通知の引数。path は、引数の記録の中の項目。args を渡さなければ、印のまま残す。 */
const raisedIn = (v: unknown, args?: readonly unknown[]): unknown => {
  if (!args) return v;
  const { at, path } = v as { at: number; path?: string };
  let x: unknown = args[at];
  for (const k of path?.split(".") ?? []) x = isRecord(x) ? x[k] : undefined;
  return x;
};
/** 記録の項目か、並びの中の要素を引く。要素は「番号の項目=番号」で指す。 */
const stepInto = (x: unknown, k: string): unknown => {
  if (!Array.isArray(x)) return isRecord(x) ? x[k] : undefined;
  const at = k.indexOf("=");
  return x.find(
    (o) => isRecord(o) && at > 0 && o[k.slice(0, at)] === k.slice(at + 1),
  );
};
/** 変える前の値の中の項目。path は、変える値から見た項目の並び。並びの中は「番号の項目=番号」で指す。plus は、数の項目を進める量。of は、別の公開Propertyの名前。 */
const nowIn = (
  v: unknown,
  now: unknown,
  wrong: (why: string) => void,
  other: (name: string) => unknown,
): unknown => {
  const { path, plus, of } = v as { path: string; plus?: number; of?: string };
  let x: unknown = of === undefined ? now : other(of);
  for (const k of path.split(".")) x = stepInto(x, k);
  if (plus === undefined) return x;
  if (typeof x === "number") return x + plus;
  wrong(`${path}：進める値が数ではない`);
  return x;
};
/** 並びの要素の変更を含むか。含めば、今の値がないと次の値を作れない。 */
const partial = (x: unknown): boolean =>
  isRecord(x) && (!!itemsOf(x) || Object.values(x).some(partial));
/** 次の値を作る。change でない値は、そのまま次の値になる。change は、書いた項目だけを今の値へ重ねる。
 *  args を渡さないときは、引数の印を残す。型の照合に使う。wrong は、今の値に当てはまらない書き方を受ける。other は、別の公開Propertyの、変える前の値を返す。 */
export function nextOf(
  now: unknown,
  v: unknown,
  args?: readonly unknown[],
  wrong: (why: string) => void = () => {},
  other: (name: string) => unknown = () => undefined,
): unknown {
  const fill = (x: unknown): unknown =>
      mark(x) === "raised"
        ? raisedIn(x, args)
        : mark(x) === "now"
          ? nowIn(x, now, wrong, other)
          : Array.isArray(x)
            ? x.map(fill)
            : isRecord(x)
              ? Object.fromEntries(
                  Object.entries(x).map(([k, y]) => [k, fill(y)]),
                )
              : x,
    merge = (old: unknown, x: unknown, at: string): unknown => {
      if (mark(x) === "none") return undefined;
      const items = itemsOf(x);
      if (items) {
        if (!Array.isArray(old)) {
          wrong(`${at}：今の値が並びではない`);
          return old;
        }
        const { key, change = {}, add = [], remove = [], first } = items,
          off = new Set(remove.map(fill)),
          idOf = (o: unknown) => (isRecord(o) ? o[key] : undefined);
        for (const k of Object.keys(x as object))
          if (!itemKeys.includes(k) || k === "has" || k === "lacks")
            wrong(`${at}：並びの変更に書けない項目 ${k}`);
        for (const id of Object.keys(change))
          if (!old.some((o) => idOf(o) === id))
            wrong(`${at}：今の並びにない ${key} ${id}`);
        const kept = old
            .filter((o) => !off.has(idOf(o)))
            .map((o) => {
              const id = String(idOf(o));
              return Object.hasOwn(change, id)
                ? merge(o, change[id], `${at}[${id}]`)
                : o;
            }),
          more = add.map(fill);
        return first ? [...more, ...kept] : [...kept, ...more];
      }
      if (!isRecord(old) && !mark(x) && partial(x)) {
        wrong(`${at}：一部を替える、今の値がない`);
        return old;
      }
      if (mark(x) || !isRecord(x) || !isRecord(old)) return fill(x);
      return {
        ...old,
        ...Object.fromEntries(
          Object.entries(x).map(([k, y]) => [
            k,
            merge(old[k], y, at ? `${at}.${k}` : k),
          ]),
        ),
      };
    };
  return mark(v) === "change"
    ? merge(now, (v as { to: unknown }).to, "")
    : fill(v);
}
/** 並びの順と、記録の項目の順の違いを区別する。記録は順を問わない。 */
export function alike(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((x, i) => alike(x, b[i]))
    );
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = (x: Record<string, unknown>) =>
      Object.keys(x).filter((k) => x[k] !== undefined),
    [mine, other] = [keys(a), keys(b)];
  return (
    mine.length === other.length &&
    mine.every((k) => Object.hasOwn(b, k) && alike(a[k], b[k]))
  );
}
/** 前提に書いた項目が、すべて今の値にあるか。記録は書いた項目だけを、並びは全体を比べる。none は、値がないこと。 */
export const holds = (part: unknown, whole: unknown): boolean => {
  if (mark(part) === "none") return whole === undefined;
  const items = itemsOf(part);
  if (items)
    return (
      Array.isArray(whole) &&
      Object.entries(items.has ?? {}).every(([id, x]) =>
        whole.some((o) => isRecord(o) && o[items.key] === id && holds(x, o)),
      ) &&
      !items.lacks?.some((id) =>
        whole.some((o) => isRecord(o) && o[items.key] === id),
      )
    );
  return isRecord(part)
    ? isRecord(whole) &&
        Object.entries(part).every(([k, x]) => holds(x, whole[k]))
    : alike(part, whole);
};
/** 片方がないとする番号を、もう片方があるとしているか。 */
const without = (x: Items, y: Items): boolean =>
  !!x.lacks?.some((id) => Object.hasOwn(y.has ?? {}, id));
/** 二つの前提が、同時に成り立たないか。 */
const apart = (a: unknown, b: unknown): boolean => {
  if (mark(a) === "none" || mark(b) === "none") return mark(a) !== mark(b);
  const [x, y] = [itemsOf(a), itemsOf(b)];
  if (x || y)
    return (
      !!x &&
      !!y &&
      x.key === y.key &&
      (apart(x.has ?? {}, y.has ?? {}) || without(x, y) || without(y, x))
    );
  return isRecord(a) && isRecord(b)
    ? Object.keys(a).some((k) => Object.hasOwn(b, k) && apart(a[k], b[k]))
    : !alike(a, b);
};
/** 同じ通知に、どちらの応答も当てはまるか。末尾の指定なしは、引数がないことと同じ。 */
export const overlaps = (
  a: { args?: readonly Json[]; from?: Patch },
  b: { args?: readonly Json[]; from?: Patch },
): boolean =>
  (!a.args || !b.args || sameArgs(a.args, b.args)) &&
  !(a.from && b.from && apart(a.from, b.from));
/** 引数が合うか。どちらかが any なら、どの値とも合う。 */
const suits = (a: unknown, b: unknown): boolean => {
  if (isAny(a) || isAny(b)) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => suits(x, b[i]));
  if (!isRecord(a) || !isRecord(b)) return alike(a, b);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) =>
    suits(a[k], b[k]),
  );
};
export function sameArgs(
  a: readonly unknown[],
  b: readonly unknown[],
): boolean {
  const cut = (x: readonly unknown[]) => {
    let n = x.length;
    while (n && x[n - 1] === undefined) n--;
    return x.slice(0, n);
  };
  const [x, y] = [cut(a), cut(b)];
  return Array.from(
    { length: Math.max(x.length, y.length) },
    (_, i) => i,
  ).every((i) => suits(x[i], y[i]));
}
/** 値だけから型を決める。並びの要素と記録の項目は、全部の例に共通する形にする。 */
export function inferred(
  name: string,
  examples: readonly unknown[],
): {
  type: string;
  types: Record<string, Record<string, string | InputSpec>>;
} {
  const types: Record<string, Record<string, string | InputSpec>> = {};
  const of = (list: readonly unknown[], at: string): string => {
    const some = list.filter((x) => x !== undefined),
      optional = some.length < list.length ? "?" : "",
      nulls = some.some((x) => x === null),
      real = some.filter((x) => x !== null),
      kinds = new Set(real.map((x) => (Array.isArray(x) ? "list" : typeof x)));
    if (kinds.size > 1)
      throw Error(`見本の値 ${name} の型が一つに決まらない（types に書く）`);
    const [kind] = kinds;
    let base: string;
    if (!kind) base = nulls ? "" : "text";
    else if (kind === "list") base = `${of(real.flat(), `${at}Item`)}[]`;
    else if (kind === "object") {
      const keys = [...new Set(real.flatMap((x) => Object.keys(x as object)))];
      types[at] = Object.fromEntries(
        keys.map((k) => [
          k,
          of(
            real.map((x) => (x as Record<string, unknown>)[k]),
            `${at}${must0(k)}`,
          ),
        ]),
      );
      base = at;
    } else
      base =
        kind === "string" ? "text" : kind === "number" ? "number" : "boolean";
    return `${[base, ...(nulls ? ["empty"] : [])].filter(Boolean).join("|")}${optional}`;
  };
  return { type: of(examples, must0(name)), types };
}
const must0 = (k: string) =>
  k.charAt(0).toUpperCase() + k.slice(1).replace(/[^A-Za-z0-9]/g, "");
/** 型から、選べる候補。決まっていなければ undefined。 */
export function choicesOf(
  spec: InputSpec,
  look: Look,
): readonly (string | number | boolean)[] | undefined {
  if (spec.of) return spec.of;
  const { any } = shapeOf(spec.type),
    [x] = any;
  if (any.length !== 1 || !x || x.list) return;
  if (x.name === "boolean") return [false, true];
  const t = look(x.name) as unknown;
  return Array.isArray(t) && t.every((v) => typeof v !== "object")
    ? (t as readonly string[])
    : undefined;
}
