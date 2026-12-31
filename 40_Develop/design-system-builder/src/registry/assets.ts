/**
 * 素材の実体（ロゴ・画像・フォント）。
 *
 * @responsibility UI の Assets/assets.json に、出典と権利表記を添えて登録したものだけを出力する。
 * @trace ARCH-000003
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { json, type UI } from "./collect.ts";
export type AssetKind = "Logos" | "Images" | "Fonts";
export type Asset = {
  ui: string;
  namespace: string;
  kind: AssetKind;
  file: string;
  name: string;
  source: string;
  license: string;
  notice?: string;
  family?: string;
  weight?: string;
};
const kinds: readonly string[] = ["Logos", "Images", "Fonts"],
  fields = [
    "kind",
    "file",
    "name",
    "source",
    "license",
    "notice",
    "family",
    "weight",
  ];
const walk = (dir: string, at = ""): string[] =>
  readdirSync(join(dir, at), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(dir, `${at + e.name}/`) : [at + e.name],
  );
export function assetsOf(ui: UI): Asset[] {
  const dir = join(ui.dir, "Assets"),
    file = join(dir, "assets.json");
  if (!existsSync(dir)) return [];
  const list = existsSync(file)
      ? json<Omit<Asset, "ui" | "namespace">[]>(file)
      : [],
    known = new Set<string>();
  for (const a of list) {
    const at = `${a.kind}/${a.file}`;
    if (
      !kinds.includes(a.kind) ||
      Object.keys(a).some((k) => !fields.includes(k)) ||
      !a.name ||
      !a.source ||
      !a.license ||
      (a.kind === "Fonts" && (!a.family || !a.weight))
    )
      throw Error(`素材の登録が不正 ${file} ${at}`);
    if (known.has(at)) throw Error(`素材の登録の重複 ${file} ${at}`);
    known.add(at);
    if (a.notice) known.add(`${a.kind}/${a.notice}`);
    for (const f of [a.file, ...(a.notice ? [a.notice] : [])])
      if (!existsSync(join(dir, a.kind, f)))
        throw Error(`素材の実体がない ${join(dir, a.kind, f)}`);
  }
  for (const f of walk(dir))
    if (f !== "assets.json" && !f.startsWith("Icons/") && !known.has(f))
      throw Error(
        "登録のない素材 " +
          join(dir, f) +
          "（Assets/assets.json に出典と権利表記を書く）",
      );
  return list.map((a) => ({ ui: ui.id, namespace: ui.namespace, ...a }));
}
/** 登録した書体を読み込む CSS。at は、CSS から見た素材の置き場所。 */
export const fontFaces = (assets: readonly Asset[], at: string): string =>
  assets
    .filter((a) => a.kind === "Fonts")
    .map(
      (a) =>
        `@font-face{font-family:'${a.family}';font-weight:${a.weight};font-display:swap;src:url(${at}${a.namespace}/Fonts/${a.file})}\n`,
    )
    .join("");
