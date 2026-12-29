/**
 * 部品の属性と、選んだ環境での値、構成と利用関係の問い合わせ。
 *
 * @responsibility 定義だけから構造・値・参照の経路を返す。画面の描画は読まない。
 * @trace ARCH-000003
 */
import { interfaceOf, promisesOf } from "../contracts/interface.ts";
import { must } from "../contracts/must.ts";
import { structureOf } from "../contracts/portable.ts";
import { compositionsOf } from "../registry/compositions.ts";
import { prepare } from "../registry/context.ts";
import { bodyOf, partDocument } from "../registry/document.ts";
import { register } from "../registry/hooks.ts";
import { reaching } from "../registry/usage.ts";
import { read } from "./relations.ts";

/** 一つの定義の公開入力・構成・利用関係。計算は実行せず、識別子だけを返す。 */
async function describeStructure(
  root: string,
  ui: string,
  area: string,
  id: string,
): Promise<unknown> {
  const { product, definitions, usage } = await read(root, ui, area),
    made = compositionsOf(product, definitions).find((c) => c.id === id),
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
/** target は「部品.Variant」か、定義の ID（公開入力・構成・利用関係を返す）。where は「ブランド/テーマ」。target を省くと、使える部品・環境・条件の一覧を返す。 */
export async function describeDesign(
  root: string,
  id: string,
  area: string,
  [target, where, ...conditions]: readonly string[],
): Promise<unknown> {
  if (target && /^[A-Z]{2,3}-\d{6}$/.test(target)) {
    if (where) throw Error(`ID の問い合わせは、環境と条件を受けない ${where}`);
    return describeStructure(root, id, area, target);
  }
  const { product, modules } = prepare(root, id, area);
  register(modules);
  const { describe, logical, meanings, resolve } = (await import(
      "../generator/design.ts"
    )) as typeof import("../generator/design.ts"),
    r = resolve();
  if (!target)
    return {
      parts: [...logical.nodes.keys()],
      environments: Object.entries(r.semantic).flatMap(([b, m]) =>
        Object.keys(m).map((t) => `${b}/${t}`),
      ),
      meanings,
    };
  const unknown = conditions.filter((x) => x !== "narrow" && x !== "coarse");
  if (unknown.length)
    throw Error(`条件は narrow・coarse だけを受ける ${unknown.join(" ")}`);
  const [owner, variant = "Primary"] = target.split("."),
    [brand, theme] = (where ?? `${r.defaultBrand}/${r.defaultMode}`).split("/"),
    part = product.parts.find((p) => p.key === owner);
  return Object.assign(
    describe(
      r,
      must(owner),
      variant,
      { brand: must(brand), theme: theme ?? "" },
      {
        narrow: conditions.includes("narrow"),
        coarse: conditions.includes("coarse"),
      },
    ),
    part ? { document: bodyOf(partDocument(part.dir)) } : {},
  );
}
