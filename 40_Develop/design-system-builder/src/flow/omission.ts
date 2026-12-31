/**
 * 置いた画面の中で、組み立てを省ける所。
 *
 * @responsibility 置く側の表示にも操作にも関わらない配置を、構成の定義だけから見分ける。後で必要と分かった配置は、名前で控えて、二度と省かない。
 * @trace ARCH-000003
 */
import type { Node } from "../build/rules.ts";
import type { PartNode, Value } from "../contracts/composition.ts";
import { must } from "../contracts/must.ts";
import type { Resolved } from "../contracts/placement.ts";
import type { Unit, Units } from "./tree.ts";

/** 配置の名前。定義の ID と、その中の配置の ID。 */
const siteOf = (unit: Unit, id: string): string => `${unit.id}/${id}`;
/** 値の中の、名前の参照の頭。 */
function heads(v: unknown, found: Set<string>): Set<string> {
  if (Array.isArray(v)) for (const x of v) heads(x, found);
  else if (v && typeof v === "object") {
    const { path } = v as { path?: unknown };
    if (typeof path === "string") found.add(must(path.split(".")[0]));
    for (const x of Object.values(v)) heads(x, found);
  }
  return found;
}
/** 外から呼べる処理と、そこから呼ぶ処理が、自分の配置として読む名前。呼ばれてから探し直さずに済むよう、先に省かないと決める。 */
function reaches({
  source,
  subject: { methods = {} },
}: Unit): ReadonlySet<string> {
  const names = new Set<string>(),
    // 画面の focus は、その画面を行き先とするだけで、中を読まない。
    left = Object.keys(methods).filter(
      (k) => methods[k]?.public && k !== "focus",
    ),
    seen = new Set(left),
    read = (n: unknown): void => {
      if (Array.isArray(n)) for (const x of n) read(x);
      if (!n || typeof n !== "object" || Array.isArray(n)) return;
      const { type, name, object, property, computed } = n as Node;
      if (type === "Identifier" && typeof name === "string") {
        if (Object.hasOwn(methods, name) && !seen.has(name)) {
          seen.add(name);
          left.push(name);
        }
      } else if (
        type === "MemberExpression" &&
        !computed &&
        /^(?:children|supporters)$/.test(String((object as Node).name))
      )
        names.add(String((property as Node).name));
      for (const x of Object.values(n)) read(x);
    };
  for (let k = left.pop(); k !== undefined; k = left.pop())
    read(source.method(k));
  return names;
}
/** 差し込む中身を持つ値の名前。 */
function carriers({ plan, subject }: Unit): ReadonlySet<string> {
  const holds = (v: unknown): boolean =>
      !!v &&
      typeof v === "object" &&
      ((v as { $?: unknown }).$ === "nodes" || Object.values(v).some(holds)),
    values = Object.entries(plan.values),
    found = new Set(values.flatMap(([k, v]) => (holds(v) ? [k] : [])));
  for (let before = -1; before !== found.size; ) {
    before = found.size;
    for (const [k, v] of values)
      if ([...heads(v, new Set())].some((x) => found.has(x))) found.add(k);
  }
  // 算出値は、どの値を読むかをここでは調べない。中身を持つ値があれば、どれも受け渡し得るとみなす。
  if (found.size)
    for (const k of Object.keys(subject.computed ?? {})) found.add(k);
  return found;
}
/** 領域の役割が、重ねる表示になり得るか。渡される役割は、入力の契約が並べた候補で決める。候補がなければ、なり得るとみなす。 */
function lays(owner: Unit, role: Value | undefined): boolean {
  if (role === undefined || role === null) return false;
  if (typeof role === "string") return role === "Dialog";
  if (typeof role !== "object" || !("$" in role)) return true;
  if (role.$ === "choose")
    return [role.to, role.other].some((x) => lays(owner, x));
  const spec =
    role.$ === "bind" && typeof role.path === "string"
      ? owner.subject.inputs?.[role.path]
      : undefined;
  return !(typeof spec === "object" && spec.of && !spec.of.includes("Dialog"));
}
/** 一回の探索の間に、省ける配置と、省けないと分かった配置を持つ。 */
export class Omission {
  /** 省いてはならない配置。処理が呼ぶと分かったもの。 */
  readonly needs: ReadonlySet<string>;
  /** この組み立ての間に、新しく必要と分かった配置。 */
  readonly missed = new Set<string>();
  readonly #units: Units;
  readonly #nodes = new WeakMap<Resolved, boolean>();
  readonly #inside = new Map<Unit, boolean>();
  readonly #reaches = new Map<Unit, ReadonlySet<string>>();
  readonly #carriers = new Map<Unit, ReadonlySet<string>>();
  constructor(units: Units, needs: ReadonlySet<string>) {
    this.#units = units;
    this.needs = needs;
  }
  /** 配置を省いた所を、処理が読んだ。省いていない配置は、置かれていないだけなので数えない。 */
  need(owner: Unit, id: string): void {
    if (!this.#called(owner, id)) this.missed.add(siteOf(owner, id));
  }
  /** 定義の中のどこにも、残すものがないか。差し込む中身は、渡す側で調べる。 */
  #plain(unit: Unit): boolean {
    const known = this.#inside.get(unit);
    if (known !== undefined) return known;
    // 自分の中に自分を置く定義は、たどり終えるまで決まらない。省かない側に倒す。
    this.#inside.set(unit, false);
    const { plan } = unit,
      is =
        this.quiet(unit, plan.root) &&
        [...plan.inner.values()].every((r) => this.quiet(unit, r)) &&
        [...plan.fills.values()].every((s) =>
          s.nodes.every((r) => this.quiet(unit, r)),
        );
    this.#inside.set(unit, is);
    return is;
  }
  /** 中に、重ねる表示も、処理が呼ぶものも、外から差し込む所もないか。 */
  quiet(owner: Unit, r: Resolved): boolean {
    const known = this.#nodes.get(r);
    if (known !== undefined) return known;
    this.#nodes.set(r, false);
    const is = this.#judge(owner, r);
    this.#nodes.set(r, is);
    return is;
  }
  #judge(owner: Unit, r: Resolved): boolean {
    if (r.id !== undefined && this.#called(owner, r.id)) return false;
    // 画面へ差し込む中身は、置く側のもの。部品へ差し込む中身は、その部品を置く所で調べている。
    if (r.kind === "slot") return owner.kind === "part";
    if (r.kind === "text") return true;
    const n = r.node as PartNode;
    if (
      n.of === "@Dialog" ||
      (n.of === "@Region" && lays(owner, n.props?.role))
    )
      return false;
    if (owner.kind !== "part" && this.#carried(owner, n.props)) return false;
    return (
      r.inner.every((x) => this.quiet(owner, x)) &&
      [...r.slots.values()].every((s) =>
        s.nodes.every((x) => this.quiet(owner, x)),
      ) &&
      (r.kind === "group" ||
        n.of?.startsWith("@") ||
        this.#plain(this.#units(must(r.target))))
    );
  }
  #called(owner: Unit, id: string): boolean {
    if (this.needs.has(siteOf(owner, id))) return true;
    if (owner.kind === "part") return false;
    const known = this.#reaches.get(owner) ?? reaches(owner);
    this.#reaches.set(owner, known);
    return known.has(id);
  }
  /** 中身を持つ値を、名前で渡しているか。中身がどこに置かれるかを、配置だけでは追えない。 */
  #carried(owner: Unit, props: Readonly<Record<string, Value>> = {}): boolean {
    const known = this.#carriers.get(owner) ?? carriers(owner);
    this.#carriers.set(owner, known);
    return (
      known.size > 0 && [...heads(props, new Set())].some((k) => known.has(k))
    );
  }
}
