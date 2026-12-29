/**
 * 構成をデータだけで表す形。
 *
 * @responsibility 部品の配置・属性・差し込み・条件・繰り返し・操作の接続と、参照する関数の識別子を JSON で表せる値にし、元の構成へ戻す。関数の本文は含めず、表せない値は黙って捨てずに止める。
 * @trace ARCH-000003
 */
import type {
  Composed,
  Computed,
  MethodSpec,
  Placed,
  Run,
  StateSpec,
  Value,
} from "./composition.ts";
import type { Subject } from "./placement.ts";
import type { Inputs, TypeName, Types } from "./shape.ts";
export type Structure = {
  /** 所有する CMP・UDC・UI・SCR の ID。 */
  id: string;
  where: string;
  name: string;
  types: Types;
  inputs: Inputs;
  /** 選べる種類。構成の中で variant として読める。 */
  variants?: readonly string[];
  /** 種類 → それを選ぶ入力の値。 */
  selects?: NonNullable<Subject["selects"]>;
  /** 内部の状態。initial は、初期値を求める関数の識別子。 */
  states: Readonly<
    Record<string, Omit<StateSpec, "initial"> & { initial?: string }>
  >;
  /** 値の名前 → 表示条件。 */
  conditions: NonNullable<Composed["conditions"]>;
  /** 算出値の名前 → 識別子（所有者の ID＋名前）。実体は、定義の get が持つ関数。 */
  computed: Readonly<Record<string, string>>;
  typed: Readonly<Record<string, TypeName>>;
  /** 処理。run は関数の識別子。public のものは、置いた側から呼べる。 */
  methods: Readonly<Record<string, Omit<MethodSpec, "run"> & { run: string }>>;
  values: Readonly<Record<string, Value>>;
  also: Readonly<Record<string, Value>>;
  parts?: readonly (readonly [part: string, of: string])[];
  /** 配置の名前 → 置いた部品。 */
  places?: readonly (readonly [id: string, of: string])[];
  composition: Placed;
};
/** 関数の識別子。 */
const computedId = (id: string, name: string): string => `${id}#${name}`;
/** JSON で表せない値を、場所を示して止める。書いていないことと同じ undefined の項目だけは省く。 */
function plain<T>(value: T, at: string): T {
  const no = (what: string): never => {
    throw Error(`JSON で表せない値（${what}） ${at}`);
  };
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return value;
  if (typeof value === "number")
    return Number.isFinite(value) && !Object.is(value, -0)
      ? value
      : no(String(value));
  if (typeof value !== "object") return no(typeof value);
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    // 抜けのある並びも undefined として見つける。
    for (let i = 0; i < value.length; i++)
      out.push(plain(value[i] as unknown, `${at}[${i}]`));
    return out as T;
  }
  const kind = Object.getPrototypeOf(value) as unknown;
  if (kind !== Object.prototype && kind !== null)
    return no(value.constructor?.name ?? "独自の型");
  if (Object.getOwnPropertySymbols(value).length) return no("symbol のキー");
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, plain(v as unknown, `${at}.${k}`)]),
  ) as T;
}
/** 構成をデータにする。関数は実行せず、識別子だけを残す。 */
export function structureOf(id: string, s: Subject): Structure {
  return plain(
    {
      id,
      where: s.where,
      name: s.name,
      types: s.types ?? {},
      inputs: s.inputs ?? {},
      ...(s.variants ? { variants: [...s.variants] } : {}),
      ...(s.selects ? { selects: s.selects } : {}),
      states: Object.fromEntries(
        Object.entries(s.states ?? {}).map(([k, { initial, ...rest }]) => [
          k,
          { ...rest, ...(initial ? { initial: computedId(id, k) } : {}) },
        ]),
      ),
      conditions: s.conditions ?? {},
      computed: Object.fromEntries(
        Object.keys(s.computed ?? {}).map((k) => [k, computedId(id, k)]),
      ),
      typed: s.typed ?? {},
      methods: Object.fromEntries(
        Object.entries(s.methods ?? {}).map(([k, m]) => [
          k,
          { ...m, run: computedId(id, k) },
        ]),
      ),
      values: s.values ?? {},
      also: s.also ?? {},
      ...(s.parts ? { parts: [...s.parts] } : {}),
      ...(s.places ? { places: [...s.places] } : {}),
      composition: s.composition,
    },
    id,
  );
}
/** データから構成へ戻す。functions は、識別子から関数の実体を引く表。ないものは、使われたときに識別子を示して止まる。 */
export function subjectFrom(
  s: Structure,
  functions: Readonly<Record<string, Computed[string]>> = {},
): Subject {
  const { computed, states, methods, parts, places, id: _, ...rest } = s,
    found = (key: string): Computed[string] =>
      functions[key] ??
      (() => {
        throw Error(`関数の実体がない ${key}`);
      });
  return {
    ...rest,
    ...(parts ? { parts: new Map(parts) } : {}),
    ...(places ? { places: new Map(places) } : {}),
    states: Object.fromEntries(
      Object.entries(states).map(([k, { initial, ...x }]) => [
        k,
        { ...x, ...(initial ? { initial: found(initial) } : {}) },
      ]),
    ),
    computed: Object.fromEntries(
      Object.entries(computed).map(([k, key]) => [k, found(key)]),
    ),
    methods: Object.fromEntries(
      Object.entries(methods).map(([k, { run, ...m }]) => [
        k,
        { ...m, run: found(run) as Run },
      ]),
    ),
  } satisfies Composed & Subject;
}
