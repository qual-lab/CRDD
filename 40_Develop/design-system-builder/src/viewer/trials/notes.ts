/**
 * 案の設計意図・共通の考え方・変更履歴の表示。
 *
 * @responsibility 登録された説明を単体表示の末尾へ出す。内容は持たない。
 * @trace ARCH-000003
 */
import { create } from "../common/dom.ts";
import type { Plan, Shared, Trials } from "./catalog.ts";
export function describe(
  grid: Element,
  u: Trials,
  plan: Plan,
  base: string,
): void {
  const notes = create("div", grid, { className: "trialNotes" });
  function column(title: string, lead: string | undefined) {
    const col = create("section", notes);
    create("h3", col, {}, title);
    create("p", col, { className: "lead" }, lead || "未登録");
    return col;
  }
  function topic(col: Element, title: string, body: string | undefined) {
    if (!body) return;
    create("h4", col, {}, title);
    create("p", col, {}, body);
  }
  function reference(col: Element, key: Shared | "spacing", label: string) {
    const file = u.references?.[key];
    if (file)
      create(
        "a",
        col,
        { href: base + file, target: "_blank", rel: "noopener" },
        `${label} ↗`,
      );
  }
  const intent = column("設計意図", plan.intent);
  topic(intent, "仕事の起点", plan.flow);
  topic(intent, "根拠のたどり方と復帰", plan.returnPath);
  topic(intent, "この案で確かめたいこと", plan.tradeoff);
  const design = column("デザインシステム案", plan.design);
  topic(design, "画面の構成", plan.layout);
  topic(design, "視線の導き方", plan.hierarchy);
  topic(design, "幅が変わったとき", plan.adaptation);
  topic(
    design,
    "配色・部品の参照",
    plan.follows === "fixed"
      ? "選定時の素材と配色に固定しています。現行のブランドやテーマを変えても、この試行の見た目は変わりません。"
      : "現行のブランドとテーマに追従します。",
  );
  const common = create("section", notes, { className: "commonNotes" });
  create("h4", common, {}, "各案に共通する設計の考え方");
  create("p", common, {}, u.principles || "未登録");
  reference(common, "principles", "設計原則と実例");
  const rules = create("div", common, { className: "sharedRules" });
  for (const [key, title, label] of [
    ["typography", "文字と余白", "文字の実寸見本"],
    ["states", "状態と次の操作", "状態別の文例"],
    ["appearance", "配色と識別", "ブランド素材の扱い"],
  ] as const) {
    if (!u[key]) continue;
    const item = create("div", rules);
    topic(item, title, u[key]);
    reference(item, key, label);
    if (key === "typography") reference(item, "spacing", "余白の基準");
  }
  if (plan.history?.length) {
    const history = create("section", notes, { className: "commonNotes" });
    create("h3", history, {}, "変更履歴");
    for (const [change, reason] of plan.history) topic(history, change, reason);
  }
}
