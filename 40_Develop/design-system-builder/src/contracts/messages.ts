/**
 * 確認と通知（Message）の定義と、通常の構成への展開。
 *
 * @responsibility UI と画面が名前を付けて書いた Message を、型・種類ごとの条件付きの配置・種類の一覧へ直す。展開の後は通常の構成と同じ検査と生成を通る。待つ順の判断と、部品・製品・種類の名前による分岐は持たない。
 * @trace ARCH-000003
 */
import { type Agreement, agreementKeys, waiting } from "./asking.ts";
import { isBuiltIn, isReference } from "./built-in.ts";
import {
  all,
  bind,
  type Composed,
  type Event,
  equals,
  isMarker,
  type PartNode,
  type Placed,
  type Test,
  type Value,
} from "./composition.ts";
import { isRecord, must } from "./must.ts";
import { ownedType, type TypeName, type Types } from "./shape.ts";

/** 競合したときの順。先に書いたものを優先する。 */
const priorities = ["Critical", "High", "Normal", "Low"] as const;
export type Priority = (typeof priorities)[number];
/** 一つの Message。発行のときに変えられるのは args だけで、優先順位と表示の仕方は、ここで一度だけ決める。 */
export type MessageSpec = Agreement & {
  /** 所有者の定義書の K 番号。 */
  key: string;
  /** 出す場面。 */
  note?: string;
  /** 発行のときに決まる値。構成では args.<名前> で読む。 */
  args?: Readonly<Record<string, TypeName>>;
  /** 選べる応答。構成では event(<名前>) で伝える。 */
  events: Readonly<Record<string, { note?: string }>>;
  priority: Priority;
  /** 同じ優先順位の中の順。大きいほど先。省くと 0。 */
  level?: number;
  /** 自動で消えるまでに見せておく時間（ミリ秒）。省くと消えない。 */
  duration?: number;
  /** 画面を離れても残る、UI の共通の位置へ出す。省くと、書いた画面の中で見せる。UI が書いた Message は、いつも共通の位置へ出す。 */
  common?: true;
};
/** 書いた場所から決まることを加えた Message。 */
export type Message = {
  /** 種類。名前空間から始まる技術名。 */
  kind: string;
  /** 書いた UI・画面の ID。 */
  owner: string;
  spec: MessageSpec & { composition: Placed };
  /** 応答するまで、ほかの操作を止めるか。 */
  modal: boolean;
  /** 種類ごとの配置と型の名前の先頭。 */
  prefix: string;
  /** 引数の型。所有者の外から読む名前にしてある。 */
  args: Readonly<Record<string, TypeName>>;
};
/** 種類ごとの配置を置く場所。of は、種類（kind）を持つ値への接続。answer は応答の行き先で、raised(0) に応答（MessageAnswer）が入る。どちらも省くと、確認の宣言（confirm・guards）が待つ確認を置く。 */
export type MessagesNode = { messages: { of: string; answer: Event } };
export const messages = (
  of: string = waiting.of,
  answer: Event = waiting.answer,
): MessagesNode & { value: null } =>
  // 展開の前に、文字の配置として読まれても何も描かない。
  ({ messages: { of, answer }, value: null });
/** 種類ごとに決まる、優先順位と見せ方の一覧。 */
export const messageKinds = (): Value =>
  ({ $: "messageKinds" }) as unknown as Value;
const fields = [
  "key",
  "note",
  "args",
  "events",
  "priority",
  "level",
  "duration",
  "common",
  "composition",
  ...agreementKeys,
];
/** 書いた Message を検査し、名前と見せ方を決める。stops は、構成が操作を止めるかを調べる。 */
export function messagesOf(
  own: { id: string; name: string; types?: Types | undefined },
  list: Readonly<Record<string, MessageSpec & { composition: Placed }>>,
  space: string,
  stops: (composition: Placed) => boolean,
): readonly Message[] {
  const keys = new Map<string, string>();
  return Object.entries(list).map(([item, spec]) => {
    const at = `${own.id} の messages.${item}`,
      no = (why: string): never => {
        throw Error(`Message の定義が不正 ${at} ${why}`);
      };
    if (!/^[A-Z][A-Za-z0-9]*$/.test(item)) no("名前の書き方");
    if (!isRecord(spec)) no("書き方");
    const extra = Object.keys(spec).filter((k) => !fields.includes(k));
    if (extra.length) no(`定義にない項目 ${extra.join("・")}`);
    if (!/^K\d{3}$/.test(spec.key))
      no(`定義書の K 番号（key）がない ${String(spec.key)}`);
    const twin = keys.get(spec.key);
    if (twin) no(`同じ K 番号が二つある ${spec.key}（${twin}）`);
    keys.set(spec.key, item);
    if (!priorities.includes(spec.priority))
      no(`priority は ${priorities.join("・")} のどれか`);
    if (spec.level !== undefined && !Number.isFinite(spec.level))
      no("level は数");
    if (
      spec.duration !== undefined &&
      !(Number.isInteger(spec.duration) && spec.duration > 0)
    )
      no("duration は正の整数（ミリ秒）");
    if (!isRecord(spec.composition) || !("of" in spec.composition))
      no("構成（composition）は、部品を一つ置いて始める");
    if (!isRecord(spec.events)) no("応答（events）がない");
    for (const [k, e] of Object.entries(spec.events)) {
      if (!/^[a-z][A-Za-z0-9]*$/.test(k) || k === "args")
        no(`応答の名前の書き方 ${k}`);
      if (!isRecord(e) || Object.keys(e).some((x) => x !== "note"))
        no(`応答に書けるのは意味（note）だけ ${k}`);
    }
    const modal = stops(spec.composition),
      answers = Object.keys(spec.events).length;
    if (modal && spec.duration !== undefined)
      no("操作を止める Message は、自動で消せない");
    if (own.name === "" && spec.common !== undefined)
      no(
        "UI の Message は、いつも共通の位置へ出す（common は画面の Message に書く）",
      );
    if (!answers && (modal || spec.duration === undefined))
      no("閉じる応答も、消えるまでの時間もない");
    // ほかの対話が操作を止めている間も見せるため、触れない通知にはできない。
    if (spec.priority === "Critical" && !modal)
      no("Critical は、操作を止める構成（最前面の対話）にする");
    return {
      kind: `${[space, ...(own.name ? [own.name] : [])].join(".")}.${item}`,
      owner: own.id,
      spec,
      modal,
      prefix: item,
      args: spec.args ?? {},
    };
  });
}
/** 構成の先頭に置いた部品と、置いた場所の名前。 */
export function headOf(m: Message, prefix = m.prefix) {
  const { id, part, of } = m.spec.composition as {
    id?: string;
    part?: string;
    of?: unknown;
  };
  return { id: prefix + (id ?? part ?? ""), of: String(of) };
}
/** ほかの所有者が、共通の位置へ出すために読む形。 */
export const abroad = (
  list: readonly Message[],
  own: { name: string; types?: Types | undefined },
): readonly Message[] =>
  list.map((m) => ({
    ...m,
    prefix: own.name + m.prefix,
    args: Object.fromEntries(
      Object.entries(m.args).map(([k, t]) => [
        k,
        ownedType(t, own.name, own.types ?? {}),
      ]),
    ),
  }));
/** 発行する要求（Message）と、受ける応答（MessageAnswer）の型。 */
function typesOf(id: string, list: readonly Message[]): Types {
  // 型の名前は、書いた場所と種類をつなげて作る。別の二つが同じ名前になることがある。
  for (const m of list) {
    const twin = list.find((x) => x !== m && x.prefix === m.prefix);
    if (twin)
      throw Error(
        `構成が不正\n${id}：二つの Message から作る名前が重なる ${m.prefix}（${m.kind}・${twin.kind}）`,
      );
  }
  return {
    ...Object.fromEntries(
      list.flatMap((m) =>
        Object.keys(m.args).length ? [[`${m.prefix}Args`, m.args]] : [],
      ),
    ),
    Message: list.map((m) => ({
      id: "text",
      kind: [m.kind],
      ...(Object.keys(m.args).length ? { args: `${m.prefix}Args` } : {}),
    })),
    MessageAnswer: list.map((m) => ({
      id: "text",
      kind: [m.kind],
      answer: Object.keys(m.spec.events),
    })),
  };
}
/** 構成の中の配置の名前。 */
function idsIn(v: unknown, found = new Set<string>()): ReadonlySet<string> {
  if (Array.isArray(v)) for (const x of v) idsIn(x, found);
  else if (isRecord(v)) {
    const id = v.id ?? v.part;
    if (typeof id === "string" && ("of" in v || "slot" in v)) found.add(id);
    for (const x of Object.values(v)) idsIn(x, found);
  }
  return found;
}
/** 繰り返しが、その中だけに付ける名前。 */
const itemsOf = (v: unknown): readonly string[] =>
  isRecord(v) && "as" in v && "key" in v
    ? [v.as, v.index].filter((n) => typeof n === "string")
    : [];
/** 応答の行き先に、応答そのものを入れる。 */
function answering(to: Event, answer: Value): Event {
  const put = (v: Value): Value =>
    isMarker(v)
      ? v.$ === "raised"
        ? answer
        : v
      : Array.isArray(v)
        ? (v as readonly Value[]).map(put)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)]))
          : v;
  return { ...to, args: (to.args ?? [answer]).map(put) };
}
/** 置いた部品が、差し込む中身へ渡す値の名前を引く。 */
export type Given = (of: string) => readonly string[];
/** 一つの種類の構成を、置く場所の名前で書き直す。 */
function placedAs(
  m: Message,
  of: string,
  answer: Event,
  far: boolean,
  given: Given,
): Placed {
  const ids = idsIn(m.spec.composition),
    answered = new Set<string>(),
    at = `${m.owner} の Message ${m.kind}`,
    renamed = (id: string) => (ids.has(id) ? m.prefix + id : id),
    /** 共通の位置では、書いた画面の値と処理は読めない。 */
    outside = (path: string): never => {
      throw Error(
        `構成が不正\n${at}：共通の位置に出す Message が、画面の値・処理を使っている ${path}（args で渡す）`,
      );
    };
  const walk = (v: unknown, items: ReadonlySet<string>): unknown => {
    if (Array.isArray(v)) return v.map((x) => walk(x, items));
    if (!isRecord(v)) return v;
    if (isMarker(v)) {
      if (v.$ === "bind") {
        const [head = "", ...rest] = v.path.split(".");
        if (head === "args")
          return { ...v, path: [of, "args", ...rest].join(".") };
        if (far && !items.has(head)) outside(v.path);
        return { ...v };
      }
      if (v.$ === "event") {
        if (Object.hasOwn(m.spec.events, v.path)) {
          if (v.args)
            throw Error(`構成が不正\n${at}：応答は値を持たない ${v.path}`);
          answered.add(v.path);
          return answering(answer, {
            id: bind([of, "id"].join(".")),
            kind: m.kind,
            answer: v.path,
          });
        }
        if (far) outside(v.path);
      }
      if (v.$ === "call") {
        const [head = "", ...rest] = v.path.split(".");
        return {
          ...(Object.fromEntries(
            Object.entries(v).map(([k, x]) => [k, walk(x, items)]),
          ) as object),
          path: [renamed(head), ...rest].join("."),
        };
      }
    }
    const node = v as Record<string, unknown>,
      // 並びの元（of）だけは、繰り返しの外の値として読む。
      each = new Set([...items, ...itemsOf(node), ...itemsOf(node.each)]),
      inside =
        typeof node.of === "string" && !isBuiltIn(node.of)
          ? new Set([...each, ...given(node.of)])
          : each,
      made = Object.fromEntries(
        Object.entries(node).map(([k, x]) => [
          k,
          walk(
            x,
            k === "of" || k === "each"
              ? items
              : /^(?:children|slots|props)$/.test(k)
                ? inside
                : each,
          ),
        ]),
      ) as Record<string, unknown>;
    if (!isMarker(v) && ("of" in v || "slot" in v)) {
      const id = v.id ?? v.part;
      if (typeof id === "string") made.id = renamed(id);
      // 繰り返しの of は、名前ではなく値への接続。
      if (typeof v.of === "string" && isBuiltIn(v.of) && isRecord(made.props))
        made.props = Object.fromEntries(
          Object.entries(made.props).map(([k, x]) => [
            k,
            isReference(k) ? pointed(x) : x,
          ]),
        );
    }
    return made;
  };
  /** 配置を名前で指す値。 */
  const pointed = (v: unknown): unknown =>
    typeof v === "string"
      ? renamed(v)
      : Array.isArray(v)
        ? v.map(pointed)
        : isMarker(v) && v.$ === "choose"
          ? { ...v, to: pointed(v.to), other: pointed(v.other) }
          : v;
  const root = walk(m.spec.composition, new Set()) as PartNode,
    unused = Object.keys(m.spec.events).filter((k) => !answered.has(k)),
    kind: Test = equals([of, "kind"].join("."), m.kind);
  if (unused.length)
    throw Error(
      `構成が不正\n${at}：構成のどこからも伝えない応答がある ${unused.join("・")}`,
    );
  return { ...root, when: root.when ? all(kind, root.when) : kind };
}
/** 所有者が見せる Message を、型と構成に加える。 */
export function withMessages<T extends Composed>(
  own: T,
  id: string,
  list: readonly Message[],
  given: Given = () => [],
): T {
  let placed = false;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!isRecord(v)) return v;
    if (isRecord(v.messages)) {
      const {
        messages: to,
        value: _,
        ...rest
      } = v as MessagesNode & Record<string, unknown>;
      if (!list.length) throw Error(`構成が不正\n${id}：見せる Message がない`);
      placed = true;
      return {
        ...rest,
        group: list.map((m) =>
          placedAs(m, to.of, to.answer, m.owner !== id, given),
        ),
      };
    }
    if (v.$ === "messageKinds")
      return list.map((m) => ({
        kind: m.kind,
        priority: m.spec.priority,
        level: m.spec.level ?? 0,
        modal: m.modal,
        ...(m.spec.duration === undefined ? {} : { duration: m.spec.duration }),
      }));
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  const composition = walk(own.composition) as Placed;
  if (!list.length) return { ...own, composition };
  if (!placed)
    throw Error(
      `構成が不正\n${id}：Message を見せる場所がない ${list.map((m) => m.kind).join("・")}（composition に messages を置く）`,
    );
  const types = typesOf(id, list),
    twice = Object.keys(types).filter((k) => Object.hasOwn(own.types ?? {}, k));
  if (twice.length)
    throw Error(
      `構成が不正\n${id}：Message から作る型と同じ名前がある ${twice.join("・")}`,
    );
  const mine = list.find((m) => m.owner === id);
  return {
    ...own,
    types: { ...own.types, ...types },
    ...(own.asking && mine
      ? {
          asking: {
            ...own.asking,
            space: mine.kind.slice(0, -mine.prefix.length - 1),
          },
        }
      : {}),
    composition,
  };
}
/** 構成が、最前面の対話を含むか。inside は、置いた部品の構成を引く。 */
export function hasDialog(
  v: unknown,
  inside: (of: string) => unknown,
  seen: readonly string[] = [],
): boolean {
  if (Array.isArray(v)) return v.some((x) => hasDialog(x, inside, seen));
  if (!isRecord(v)) return false;
  const { of } = v;
  if (typeof of === "string" && !("$" in v)) {
    const owner = must(of.split(".")[0]);
    if (
      isBuiltIn(of)
        ? saysDialog((v.props as { role?: unknown } | undefined)?.role)
        : !seen.includes(owner) &&
          hasDialog(inside(owner), inside, [...seen, owner])
    )
      return true;
  }
  return Object.values(v).some((x) => hasDialog(x, inside, seen));
}
/** 役割が対話か。条件で選ぶときは、どちらかが対話であること。 */
const saysDialog = (role: unknown): boolean =>
  role === "Dialog" ||
  (isMarker(role) &&
    role.$ === "choose" &&
    (saysDialog(role.to) || saysDialog(role.other)));
