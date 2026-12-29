/**
 * 部品の属性と、選んだ環境での値、構成と利用関係の問い合わせ。
 *
 * @responsibility 定義だけから構造・値・参照の経路を返す。画面の描画は読まない。定義の収集・利用関係の計算・参照の登録は、開いたときの一度だけ行い、続く問い合わせで共有する。
 * @trace ARCH-000003
 */
import type { Definition } from "../contracts/attributes.ts";
import { interfaceOf, promisesOf } from "../contracts/interface.ts";
import { must } from "../contracts/must.ts";
import { structureOf } from "../contracts/portable.ts";
import { compositionsOf } from "../registry/compositions.ts";
import { type Context, prepare } from "../registry/context.ts";
import { bodyOf, partDocument } from "../registry/document.ts";
import { register } from "../registry/hooks.ts";
import { reaching, type Usage, usageOf } from "../registry/usage.ts";

type Relations = {
  usage: Usage;
  definitions: readonly Definition[];
  compositions: ReadonlyMap<string, ReturnType<typeof compositionsOf>[number]>;
};
/** 一つの定義の公開入力・構成・利用関係。計算は実行せず、識別子だけを返す。 */
function structureFor(
  { usage, definitions, compositions }: Relations,
  id: string,
): unknown {
  const made = compositions.get(id),
    structure = made && structureOf(made.id, made.subject),
    part = usage.parts.find((p) => p.part.id === id),
    view = usage.views.find((v) => v.id === id),
    written = (part ?? usage.screens.find((s) => s.id === id))?.document;
  if (!part && !view) throw Error(`構成を持つ定義がない ${id}`);
  const name = part?.part.key,
    defined = definitions.find((d) => d.owner === name),
    inputs = structure?.inputs ?? defined?.inputs ?? {};
  return {
    id,
    name: name ?? view?.name,
    // 目的・使い分け・保証。定義書が持ち、定義には写さない。
    ...(written ? { document: bodyOf(written) } : {}),
    inputs,
    // 外へ約束するもの。
    interface: defined
      ? { [defined.owner]: promisesOf(defined) }
      : { [structure?.name ?? id]: interfaceOf(inputs, made?.subject.methods) },
    ...(structure ? { structure } : {}),
    relations: part?.relations ?? view?.relations ?? [],
    // 変えたときに影響する、直接と間接の利用先。
    reaches: reaching(usage, id),
    // 画面・UI では、置く側（構成からの逆引き）と、使う部品への経路を分ける。
    ...(view ? { placedBy: view.placed, routes: view.routes } : {}),
    ...(name
      ? {
          usedBy: usage.parts
            .filter((p) => p.relations.some((r) => r.id === id))
            .map((p) => p.part.id),
          views: usage.views.flatMap((v) => {
            const route = v.routes[id];
            return route ? [{ id: v.id, ...route }] : [];
          }),
        }
      : {}),
  };
}
type Conditions = { narrow: boolean; coarse: boolean };
/** 開いた一つの製品の定義。開いた後の定義の変更は読まない。 */
export type Design = {
  product: Context["product"];
  /** 構成を持つ定義の ID。 */
  ids: () => Promise<readonly string[]>;
  /** 使える部品・環境・条件の一覧。 */
  list: () => unknown;
  /** 一つの定義の公開入力・構成・利用関係。 */
  structure: (id: string) => Promise<unknown>;
  /** 部品・環境・条件の全部の組。ref は「部品.Variant」、at は「ブランド/テーマ」。 */
  cases: () => Generator<{ ref: string; at: string } & Conditions>;
  /** 選んだ環境と条件での、解決した値と参照の経路。 */
  values: (ref: string, at: string, on: Conditions) => unknown;
  /** 引数のとおりに答える。先頭は「部品.Variant」か定義の ID、続きは「ブランド/テーマ」と条件。省くと一覧を返す。 */
  describe: (args: readonly string[]) => Promise<unknown>;
  /** 環境ごとに解決した、共通の Token。 */
  tokens: () => Readonly<Record<string, unknown>>;
};
let opened = false;
/** 定義は、読み込んだモジュールとしてプロセスに残る。別の製品・編集した定義を同じプロセスで開くと古い内容を返すため、二度目は開かない。 */
export async function openDesign(
  root: string,
  id: string,
  area: string,
): Promise<Design> {
  if (opened)
    throw Error(
      "一つのプロセスで開ける定義は一つ（別の製品・編集した後の定義は、新しいプロセスで開く）",
    );
  opened = true;
  const { product, modules } = prepare(root, id, area);
  register(modules);
  const { describe, logical, meanings, resolve } = (await import(
      "../generator/design.ts"
    )) as typeof import("../generator/design.ts"),
    r = resolve(),
    environments = Object.entries(r.semantic).flatMap(([b, m]) =>
      Object.keys(m).map((t) => `${b}/${t}`),
    );
  let held: Relations | undefined;
  const relations = (): Relations => {
    if (held) return held;
    const { definitions } = logical;
    held = {
      definitions,
      usage: usageOf(product, definitions),
      compositions: new Map(
        compositionsOf(product, definitions).map((c) => [c.id, c]),
      ),
    };
    return held;
  };
  const list = () => ({
      parts: [...logical.nodes.keys()],
      environments,
      meanings,
    }),
    structure = async (of: string) => structureFor(relations(), of),
    values = (ref: string, at: string, on: Conditions) => {
      const [owner, variant = "Primary"] = ref.split("."),
        [brand, theme] = at.split("/");
      return describe(
        r,
        must(owner),
        variant,
        { brand: must(brand), theme: theme ?? "" },
        on,
      );
    };
  return {
    product,
    list,
    structure,
    values,
    async ids() {
      const { usage } = relations();
      return [
        ...usage.parts.map((p) => p.part.id),
        ...usage.views.map((v) => v.id),
      ];
    },
    *cases() {
      for (const d of logical.definitions)
        for (const variant of d.variants ?? [])
          for (const at of environments)
            for (const narrow of [false, true])
              for (const coarse of [false, true])
                yield { ref: `${d.owner}.${variant}`, at, narrow, coarse };
    },
    tokens: () =>
      Object.fromEntries(
        Object.entries(r.semantic).flatMap(([b, m]) =>
          Object.entries(m).map(([t, x]) => [`${b}/${t}`, x.tokens]),
        ),
      ),
    async describe([target, where, ...conditions]) {
      if (!target) return list();
      if (/^[A-Z]{2,3}-\d{6}$/.test(target)) {
        if (where)
          throw Error(`ID の問い合わせは、環境と条件を受けない ${where}`);
        return structure(target);
      }
      const unknown = conditions.filter(
        (x) => x !== "narrow" && x !== "coarse",
      );
      if (unknown.length)
        throw Error(`条件は narrow・coarse だけを受ける ${unknown.join(" ")}`);
      const part = product.parts.find((p) => p.key === target.split(".")[0]);
      return Object.assign(
        values(target, where ?? `${r.defaultBrand}/${r.defaultMode}`, {
          narrow: conditions.includes("narrow"),
          coarse: conditions.includes("coarse"),
        }) as object,
        part ? { document: bodyOf(partDocument(part.dir)) } : {},
      );
    },
  };
}
