/**
 * 評価の組と見本台の形。
 *
 * @responsibility 部品・役割の名前を持たない。評価の組は共通の Token の定義が、見本台の配色は UI の Samples/sample.json の guide.stage が持つ。
 * @trace ARCH-000003
 */
/** 評価の基準。text は文字、graphic は図柄・線。 */
export const measures = ["text", "graphic"] as const;
export type Measure = (typeof measures)[number];
/** 共通の役割どうしの組。front・back は役割の名前（Semantic.Base. を除く）で、すべての掛け合わせを評価する。 */
export type RolePair = {
  name: string;
  kind: Measure;
  front: readonly string[];
  back: readonly string[];
};
/** 閲覧画面の見本台に使う色。省いた面は canvas、省いた文字・線は text で描く。 */
export const stageColors = [
  "canvas",
  "text",
  "panel",
  "raised",
  "subtle",
  "muted",
  "divider",
  "outline",
  "accent",
  "selected",
] as const;
/** 見本台の配色と、配色の評価で代表として見せる組。corner は角丸（省くと閲覧画面の標準の角丸）。値の評価はこれを読まない。
 *  featured は、共通の Token の定義が持つ評価の組から選ぶ。 */
export type Stage = {
  corner?: string;
  featured?: readonly { back: string; front: string }[];
} & Partial<Record<(typeof stageColors)[number], string>>;
type Names = Readonly<Record<string, { type: string }>>;
/** 見本台の指定が、共通の役割と評価の組にあることを確かめる。 */
export function checkStage(
  stage: Stage,
  roles: Names,
  contrasts: readonly RolePair[],
  where: string,
): Stage {
  for (const [k, v] of Object.entries(stage)) {
    if (k === "featured") continue;
    const type = k === "corner" ? "dimension" : "color";
    if (k !== "corner" && !(stageColors as readonly string[]).includes(k))
      throw Error(`見本台の色の区分が不正 ${where} ${k}`);
    if (roles[v as string]?.type !== type)
      throw Error(`見本台の参照先がない ${where} ${k} → ${String(v)}`);
  }
  for (const { back, front } of stage.featured ?? [])
    if (
      !contrasts.some((c) => c.front.includes(front) && c.back.includes(back))
    )
      throw Error(`代表の組が共通の評価の組にない ${where} ${front} / ${back}`);
  return stage;
}
/** 見本台の色 → 共通の役割の名前。文字も下地も書いていないときの下地は、画面の下地。 */
export function stageOf(
  stage: Stage,
  canvas: string,
): Partial<Record<(typeof stageColors)[number], string>> {
  const faces: ReadonlySet<string> = new Set([
      "canvas",
      "panel",
      "raised",
      "subtle",
      "selected",
    ]),
    ground = stage.canvas ?? canvas;
  return Object.fromEntries(
    stageColors.flatMap((k) => {
      const to = stage[k] ?? (faces.has(k) ? ground : stage.text);
      return to ? [[k, to]] : [];
    }),
  );
}
