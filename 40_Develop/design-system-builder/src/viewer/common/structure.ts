/**
 * 構成と利用関係の表示。
 *
 * @responsibility 定義から求めた配置と、使う場所の条件を、部品の詳細と画面の利用関係の両方で同じ言葉にする。
 * @trace ARCH-000003
 */
import type { Placement } from "../../contracts/placement.ts";
import type { Place, RelationKind } from "../../contracts/relations.ts";
export const kindNames: Readonly<Record<RelationKind, string>> = {
  compose: "構成部品",
  inherit: "継承元",
};
/** 配置の一行。部位の名前と、使う部品、差し込み先・条件・繰り返し。 */
export function placementText(p: Placement): string {
  const { of } = p,
    others = p.variants?.length ? `（${p.variants.join("・")}）` : "";
  return [
    `${p.id}${of ? `　${others ? of.split(".")[0] : of}${others}` : "　領域"}`,
    ...(p.slot && p.slot !== "children" ? [`差し込み先 ${p.slot}`] : []),
    ...(p.when ? [`条件 ${p.when}`] : []),
    ...(p.each ? [`繰り返し ${p.each}`] : []),
  ].join(" ／ ");
}
/** 配置でどう接続したか。左が置いた側の名前、右が渡した値か、通知の行き先。 */
export const connectionTexts = (p: Placement): readonly string[] =>
  Object.entries(p.connects ?? {}).map(([k, v]) => `${k} ← ${v}`);
/** 使う場所の要約。同じ部位の繰り返しは一度だけ示す。 */
export const placesText = (places: readonly Place[]): string =>
  [
    ...new Set(
      places.map(
        (p) =>
          (p.id ?? p.part) +
          (p.variants?.length && p.part !== p.variants[0]
            ? `（${p.variants.join("・")}）`
            : ""),
      ),
    ),
  ].join("、");
