/**
 * 集めた UI と画面の Message を、見せる場所の構成へ加える。
 *
 * @responsibility 画面の中の Message は画面へ、共通の位置の Message は所属する UI へ展開する。所属と名前空間は集めた一覧だけから決め、製品・部品の名前を持たない。
 * @trace ARCH-000003
 */
import { join } from "node:path";
import {
  abroad,
  type Given,
  hasDialog,
  type Message,
  messagesOf,
  withMessages,
} from "../contracts/messages.ts";
import { type Collection, chainOf, definitionOf } from "./collect.ts";
export function spread(c: Collection): Collection {
  /** 差し込む中身へ渡す値の名前。部品の公開入力（slot の properties）が宣言する。 */
  const given =
    (ui: string): Given =>
    (of) => {
      const scope = new Set(chainOf(c.uis, ui).map((u) => u.id)),
        owner = of.split(".")[0],
        p = c.parts.find((x) => x.key === owner && scope.has(x.ui)),
        d = p && definitionOf(join(p.dir, "definition.ts"));
      return Object.values(
        (d as { properties?: Record<string, unknown> } | undefined)
          ?.properties ?? {},
      ).flatMap((x) =>
        x && typeof x === "object" && "properties" in x
          ? Object.keys(x.properties as object)
          : [],
      );
    };
  /** 所属の範囲で名前を引いて、構成が操作を止めるかを調べる。 */
  const stopping = (ui: string) => {
    const scope = new Set(chainOf(c.uis, ui).map((u) => u.id)),
      inside = (of: string): unknown => {
        const p = c.parts.find((x) => x.key === of && scope.has(x.ui));
        return p
          ? (
              definitionOf(join(p.dir, "definition.ts")) as {
                composition?: unknown;
              }
            ).composition
          : (c.uis.find((u) => u.id === of)?.definition.view?.composition ??
              c.screens.find((s) => s.id === of)?.definition.composition);
      };
    return (composition: unknown) => hasDialog(composition, inside);
  };
  const of = new Map<string, readonly Message[]>(
    [
      ...c.uis.flatMap((u) =>
        u.definition.view
          ? [{ id: u.id, ui: u, d: u.definition.view, name: "" }]
          : [],
      ),
      ...c.screens.map((s) => ({
        id: s.id,
        ui: c.uis.find((u) => u.id === s.ui),
        d: s.definition,
        name: s.definition.name,
      })),
    ].map(({ id, ui, d, name }) => [
      id,
      ui && d.messages
        ? messagesOf({ id, name }, d.messages, ui.namespace, stopping(ui.id))
        : [],
    ]),
  );
  const own = (id: string) => of.get(id) ?? [];
  for (const s of c.screens) {
    const lost = own(s.id).filter((m) => m.spec.common);
    if (lost.length && !c.uis.find((u) => u.id === s.ui)?.definition.view)
      throw Error(
        `構成が不正\n${s.id}：共通の位置に出す Message を見せる場所がない ${lost.map((m) => m.kind).join("・")}（所属する ${s.ui} に構成がない）`,
      );
  }
  return {
    ...c,
    messages: [...of.values()].flat(),
    screens: c.screens.map((s) => ({
      ...s,
      definition: withMessages(
        s.definition,
        s.id,
        own(s.id).filter((m) => !m.spec.common),
        given(s.ui),
      ),
    })),
    uis: c.uis.map((u) => {
      const { view } = u.definition;
      return view
        ? {
            ...u,
            definition: {
              ...u.definition,
              view: withMessages(
                view,
                u.id,
                [
                  ...own(u.id),
                  ...c.screens
                    .filter((s) => s.ui === u.id)
                    .flatMap((s) =>
                      abroad(
                        own(s.id).filter((m) => m.spec.common),
                        s.definition,
                      ),
                    ),
                ],
                given(u.id),
              ),
            },
          }
        : u;
    }),
  };
}
