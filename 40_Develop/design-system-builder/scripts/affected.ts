/**
 * 定義の変更が及ぶ試験の選択。
 *
 * @responsibility 変えた定義の ID から、それを使う部品・画面・UI を利用関係で求め、どれかを名指す試験、全部の定義を順に調べる試験、定義を名指さない試験を返す。是正の途中の確認のためのもので、全体の試験の代わりにはしない。
 * @trace ARCH-000003
 */
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { repository } from "../tests/support/area.ts";

const cli = resolve(import.meta.dirname, "../bin/design-system-builder.ts");
/** 部品の定義が持つ名前。画面と UI は、ID だけで名指す。 */
function nameIn(dir: string): string | undefined {
  const file = join(dir, "definition.ts");
  return existsSync(file)
    ? /\bowner:\s*['"](\w+)['"]/.exec(readFileSync(file, "utf8"))?.[1]
    : undefined;
}
/** 一つの製品の中で、定義が届く先を問い合わせる。その製品にない定義なら undefined。 */
async function reachesIn(
  ui: string,
  id: string,
): Promise<readonly string[] | undefined> {
  try {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [cli, "describe", "--ui", ui, "--root", repository, id],
      { maxBuffer: 64 * 1024 * 1024, windowsHide: true },
    );
    return (JSON.parse(stdout) as { reaches: readonly string[] }).reaches;
  } catch (e) {
    const { stderr = "" } = e as { stderr?: string };
    if (stderr.includes("構成を持つ定義がない")) return undefined;
    throw e;
  }
}
/** 全部の定義を順に調べる試験。例の名前を書いていても、どの定義の変更でも動かす。よく使う書き方だけを見つけるため、完了の前には全体を動かす。 */
const sweeps =
  /\b\w+\.(?:parts|screens)\b|readdirSync\(definitions|\bof (?:parts|screens|definitions|all)\b|\b(?:parts|screens|definitions)\.(?:map|filter|flatMap|find|every|some)\b/;
export async function affected(
  ids: readonly string[],
  home: string,
  files: readonly string[],
): Promise<{ touched: string[]; why: string }> {
  const definitions = join(repository, "04_UI/Definitions"),
    folders = readdirSync(definitions).filter((x) => /^[A-Z]+-\d{6}$/.test(x)),
    uis = folders.filter(
      (x) =>
        x.startsWith("UI-") &&
        existsSync(join(definitions, x, "definition.ts")),
    ),
    reached = new Set<string>(ids);
  for (const id of ids) {
    // 継承元と製品の両方で見える定義は、届く先が違うため、すべての製品に問い合わせて合わせる。
    const found = (
      await Promise.all(uis.map((ui) => reachesIn(ui, id)))
    ).filter((x) => x !== undefined);
    if (!found.length) throw Error(`どの製品にもない定義 ${id}`);
    for (const x of found) for (const r of x) reached.add(r);
  }
  // 試験は、定義を ID か、部品の名前（引用符付きの文字列か、値の経路の一部）で名指す。
  const namesOf = new Map(
      folders.map((id) => [id, nameIn(join(definitions, id))] as const),
    ),
    mentions = (text: string, id: string): boolean => {
      const name = namesOf.get(id);
      return (
        text.includes(id) ||
        (!!name && new RegExp(`["'\`./ ]${name}["'\`./ ]`).test(text))
      );
    },
    touched = files.filter((f) => {
      const text = readFileSync(join(home, f), "utf8");
      return (
        sweeps.test(text) ||
        [...reached].some((id) => mentions(text, id)) ||
        !folders.some((id) => mentions(text, id))
      );
    });
  return {
    touched,
    why: `${ids.join("・")} の変更が届く定義 ${reached.size} 件。それを名指す試験、全部の定義を調べる試験、定義を名指さない試験の ${touched.length}/${files.length} ファイルを動かす（途中の確認用。完了の前には全体を動かす）`,
  };
}
