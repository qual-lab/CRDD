/**
 * 継承の範囲の、質感の登録。
 *
 * @responsibility 継承元から順に登録を合わせ、登録した UI の Shaders/ から本文を読む。同じ名前の登録し直し、登録のないファイル、Shaders/ の外を指す登録を止める。
 * @trace ARCH-000003
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  type Material,
  type Materials,
  wrongShader,
} from "../contracts/materials.ts";
import { slash } from "../contracts/must.ts";
import type { UI } from "./collect.ts";

const folder = "Shaders",
  extension = ".frag.glsl";
export function materialsIn(chain: readonly UI[]): Materials {
  const found: Record<string, Material> = {};
  for (const ui of chain) {
    const home = join(ui.dir, folder),
      used = new Set<string>();
    for (const [name, m] of Object.entries(ui.definition.materials ?? {})) {
      if (Object.hasOwn(found, name))
        throw Error(
          `質感の登録の重複 ${name}：${found[name]?.owner}・${ui.id}（継承元の登録は置き換えられない）`,
        );
      const shaders = Object.entries(m.shaders).map(([key, s]) => {
        const wrong = (why: string) =>
            Error(`Shader の登録が不正 ${ui.id} ${name}.${key} ${why}`),
          file = resolve(ui.dir, s.source),
          at = slash(relative(home, file));
        if (/^\.\.(\/|$)/.test(at) || /^([A-Za-z]:|\/)/.test(at))
          throw wrong(`${folder}/ の外を指す ${s.source}`);
        if (s.source !== `${folder}/${at}`)
          throw wrong(`${folder}/ から書く ${s.source}`);
        if (!at.endsWith(extension))
          throw wrong(`拡張子は ${extension} ${s.source}`);
        if (!existsSync(file)) throw wrong(`ファイルがない ${s.source}`);
        // 途中のリンクで、フォルダーの外の実体を読まない。大文字と小文字の違いも、ほかの環境で読めないため止める。
        if (
          slash(
            relative(realpathSync.native(home), realpathSync.native(file)),
          ) !== at
        )
          throw wrong(`書いたとおりのファイルではない ${s.source}`);
        used.add(at);
        const text = readFileSync(file, "utf8").replaceAll("\r\n", "\n"),
          why = wrongShader(text, s);
        if (why) throw wrong(`${s.source}：${why}`);
        return [key, { ...s, text }] as const;
      });
      found[name] = {
        ...m,
        owner: ui.id,
        shaders: Object.fromEntries(shaders),
      };
    }
    if (existsSync(home))
      for (const e of readdirSync(home, {
        recursive: true,
        withFileTypes: true,
      }))
        if (!e.isDirectory()) {
          const at = slash(relative(home, join(e.parentPath, e.name)));
          if (!used.has(at))
            throw Error(`登録のない Shader ${ui.id} ${folder}/${at}`);
        }
  }
  return found;
}
