/**
 * 画面を、置く側の UI から表示するための開始の条件。
 *
 * @responsibility 構成に書いた表示条件から、起点の UI へ渡す公開入力の値を求める。決められない条件は推測せず、見本が開始値を持つ必要があることを示す。
 * @trace ARCH-000003
 */
import {
  conditionText,
  type Test,
  type Value,
} from "../contracts/composition.ts";
import { must } from "../contracts/must.ts";
import type { Subject } from "../contracts/placement.ts";
import { specOf } from "../contracts/shape.ts";
import type { Upward } from "../registry/usage.ts";

type Values = Readonly<Record<string, unknown>>;
/** 画面を表示する一つの経路。 */
export type Launch = {
  /** 起点の UI と、配置の名前の並び。見本の選択と URL に使う。 */
  key: string;
  from: string;
  /** 起点の中での配置の名前の並び。見本の開始値（starts）のキーになる。 */
  at: string;
  /** 表示する条件。 */
  when?: string;
  /** 条件から決まった公開入力の値。決められなければ持たない。 */
  start?: Values;
};
type Held = { tests: readonly Test[]; each: boolean };
/** 配置の名前までに書いた条件と、繰り返しの有無。 */
function heldAt(node: unknown, name: string, above: Held): Held | undefined {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const x of node) {
      const found = heldAt(x, name, above);
      if (found) return found;
    }
    return;
  }
  const n = node as {
      part?: unknown;
      id?: unknown;
      when?: Test;
      each?: unknown;
    },
    here: Held = {
      tests: n.when === undefined ? above.tests : [...above.tests, n.when],
      each: above.each || n.each !== undefined,
    };
  if ((n.id ?? n.part) === name && "of" in node && !("again" in node))
    return here;
  for (const x of Object.values(node)) {
    const found = heldAt(x, name, here);
    if (found) return found;
  }
  return;
}
/** 条件を満たす公開入力の値。公開入力と決まった値の比較だけから求める。 */
function solve(
  test: Test,
  inputs: Subject["inputs"],
  want = true,
): Values | undefined {
  const own = (v: Value | Test): string | undefined => {
    const path =
      v && typeof v === "object" && "$" in v && v.$ === "bind"
        ? String(v.path)
        : "";
    return Object.hasOwn(inputs ?? {}, path) ? path : undefined;
  };
  switch (test.$) {
    case "bind": {
      const name = own(test);
      // 真偽でない値の「あるか」は、どの値を渡せばよいかを決められない。
      return name !== undefined &&
        /^boolean\??$/.test(specOf(must(inputs?.[name])).type)
        ? { [name]: want }
        : undefined;
    }
    case "not":
      return solve(test.of, inputs, !want);
    case "equals": {
      const name = own(test.of);
      return want &&
        name !== undefined &&
        ["string", "number", "boolean"].includes(typeof test.to)
        ? { [name]: test.to }
        : undefined;
    }
    case "all": {
      if (!want) return;
      const all = test.of.map((t) => solve(t, inputs)),
        made: Record<string, unknown> = {};
      for (const x of all) {
        if (!x) return;
        for (const [k, v] of Object.entries(x)) {
          if (Object.hasOwn(made, k) && made[k] !== v) return;
          made[k] = v;
        }
      }
      return made;
    }
    default:
      return;
  }
}
/** 構成の逆引きから、画面を表示する経路と開始の値を求める。 */
export function launchesOf(
  placed: readonly Upward[],
  subjects: ReadonlyMap<string, Subject>,
  /** この製品の UI。置いただけの別の製品の UI は、その製品のページで開く。 */
  origins: readonly string[],
): readonly Launch[] {
  return (
    placed
      // 画面が置く画面は、その画面を置く UI から表示する。
      .filter((u) => origins.includes(u.from))
      .map((u) => {
        const at = u.places.map((p) => p.at).join("."),
          found = u.places.map((p) => {
            const s = subjects.get(p.in);
            return s && heldAt(s.composition, p.at, { tests: [], each: false });
          }),
          [first, ...rest] = found,
          own = subjects.get(u.from),
          // 途中の配置に条件・繰り返しがあると、起点の値だけでは決まらない。
          plain =
            first &&
            !first.each &&
            rest.every((x) => x && !x.each && !x.tests.length),
          start = plain
            ? solve({ $: "all", of: first.tests }, own?.inputs)
            : undefined,
          // 途中の群れに書いた条件も含めて示す。
          when = found
            .flatMap((x) => x?.tests ?? [])
            .map(conditionText)
            .join("・");
        return {
          key: `${u.from}.${at}`,
          from: u.from,
          at,
          ...(when ? { when } : {}),
          ...(start ? { start } : {}),
        };
      })
  );
}
/** 見本の開始値の名前は、どれかの画面の配置と同じでなければならない。違えば使われず、その画面は開けないままになる。 */
export function checkStarts(
  ui: string,
  names: readonly string[],
  launches: readonly Launch[],
): void {
  const known = launches.filter((l) => l.from === ui).map((l) => l.at),
    unknown = names.filter((n) => !known.includes(n));
  if (unknown.length)
    throw Error(
      `${ui}/Samples starts：画面の配置にない名前 ${unknown.join("・")}（使える名前：${known.join("・") || "なし"}）`,
    );
}
