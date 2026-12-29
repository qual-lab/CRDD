/**
 * 試行の登録の形と検査。
 *
 * @responsibility 試行は選択肢と相対参照のみを持ち、操作体系は登録内容から生成しない。
 * @trace ARCH-000003
 */
import type { Choices } from "../common/dom.ts";
export type Plan = {
  id: string;
  name: string;
  entry: string;
  follows: "fixed" | "current";
  brands?: string[];
  revision?: string;
  history?: [string, string][];
  previews: Record<string, string | Record<string, string | null>>;
} & Partial<Record<Note, string>>;
type Note =
  | "intent"
  | "flow"
  | "returnPath"
  | "tradeoff"
  | "design"
  | "layout"
  | "hierarchy"
  | "adaptation";
export type Shared = "principles" | "typography" | "states" | "appearance";
export type Trials = {
  id: string;
  name: string;
  themes: Choices;
  screens: Choices;
  datasets: Choices;
  plans: Plan[];
  references?: Partial<Record<Shared | "spacing", string>>;
} & Partial<Record<Shared, string>>;
const notes: readonly Note[] = [
    "intent",
    "flow",
    "returnPath",
    "tradeoff",
    "design",
    "layout",
    "hierarchy",
    "adaptation",
  ],
  shared: readonly Shared[] = [
    "principles",
    "typography",
    "states",
    "appearance",
  ];
const fail = (label: string): never => {
  throw Error(`登録を確認してください：${label}`);
};
const object = (o: unknown, label: string): Record<string, unknown> =>
  typeof o === "object" && o !== null && !Array.isArray(o)
    ? (o as Record<string, unknown>)
    : fail(label);
const text = (s: unknown): s is string =>
  typeof s === "string" && !!s.trim() && !/[<>]/.test(s);
const key = (s: unknown): s is string =>
  text(s) && /^[a-zA-Z][\w-]*$/.test(s) && !Object.hasOwn(Object.prototype, s);
function shape(o: unknown, fields: readonly string[], label = "登録形式") {
  const x = object(o, label);
  for (const k of Object.keys(x))
    if (!fields.includes(k)) fail(`未定義の項目 ${k}`);
  return x;
}
function choices(o: unknown, label: string) {
  const x = object(o, label);
  for (const [id, name] of Object.entries(x))
    if (!key(id) || !text(name)) fail(`${label} ${id}`);
  return x;
}
const page = /^(?:[\w-]+\/)*[\w-]+\.html$/;
export function checkTrials(input: unknown): Trials {
  const unit = shape(input, [
    "id",
    "name",
    "themes",
    "screens",
    "datasets",
    "plans",
    "references",
    ...shared,
  ]);
  if (
    typeof unit.id !== "string" ||
    !/^UI-(?:\d{6}|XXXXXX)$/.test(unit.id) ||
    !text(unit.name)
  )
    fail("対象");
  for (const k of shared) if (k in unit && !text(unit[k])) fail(k);
  for (const href of Object.values(
    unit.references === undefined
      ? {}
      : shape(unit.references, [...shared, "spacing"]),
  ))
    if (typeof href !== "string" || !page.test(href.replace(/#[\w-]+$/, "")))
      fail("共通設計の参照先");
  choices(unit.themes, "テーマ");
  const screens = choices(unit.screens, "画面"),
    datasets = choices(unit.datasets, "検証データセット");
  // 最初に選ぶデータセット。表示名は決めない。
  if (Object.keys(datasets).length && !Object.hasOwn(datasets, "standard"))
    fail("検証データセット（datasets）に、最初に選ぶ standard がない");
  const plans = unit.plans;
  if (
    !Array.isArray(plans) ||
    new Set(plans.map((p) => object(p, "案").id)).size !== plans.length
  )
    fail("案 の重複または書式");
  for (const item of plans as unknown[]) {
    const plan = shape(
        item,
        [
          "id",
          "name",
          "brands",
          "entry",
          "follows",
          "revision",
          "history",
          "previews",
          ...notes,
        ],
        "案",
      ),
      { brands, history } = plan;
    if (!key(plan.id) || !text(plan.name)) fail("案");
    if (typeof plan.entry !== "string" || !page.test(plan.entry))
      fail(`案の入口 ${plan.id}`);
    if (plan.follows !== "fixed" && plan.follows !== "current")
      fail(`参照の方針 follows ${plan.id}`);
    if (
      brands !== undefined &&
      (!Array.isArray(brands) ||
        !brands.every(key) ||
        new Set(brands).size !== brands.length)
    )
      fail("ブランド指定");
    if ("revision" in plan && !text(plan.revision)) fail("試行版");
    if (
      history !== undefined &&
      (!Array.isArray(history) ||
        !history.every(
          (x) => Array.isArray(x) && x.length === 2 && x.every(text),
        ))
    )
      fail("変更履歴");
    for (const k of notes) if (k in plan && !text(plan[k])) fail(k);
    for (const entries of Object.values(
      shape(plan.previews, Object.keys(screens)),
    )) {
      if (typeof entries === "string") {
        if (!key(entries)) fail("画面の開始条件");
        continue;
      }
      for (const scene of Object.values(shape(entries, Object.keys(datasets))))
        if (scene !== null && !key(scene)) fail("試作の開始条件");
    }
  }
  return unit as unknown as Trials;
}
