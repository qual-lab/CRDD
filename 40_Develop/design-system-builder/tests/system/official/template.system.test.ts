/**
 * @packageDocumentation
 * @responsibility ひな型だけから、部品・製品固有の部品・画面・UI を仮の ID で作り、記入欄を埋めずに ID と見本へのリンクだけを直した状態で、型検査と生成が通ることを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 定義のひな型
 * @boundary 子プロセスとリポジトリ内の一時領域。ひな型と正式な定義は写しだけを変える
 */
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import {
  area,
  builder,
  built,
  clean,
  copyDefinitions,
  repository,
  run,
  walk,
} from "../../support/area.ts";
import { writeDefinitions } from "../../support/minimal.ts";
/** 採用前のひな型。正式側へ移したときは、この場所だけを替える。 */
const templates = join(
    repository,
    "99_Roadmap/Changes/CHG-000083/ui-review/template/04_UI/Definitions",
  ),
  number = "000901",
  shared = "UI-000024";
/** ひな型の一種類を写し、ID と見本へのリンクを直す。 */
function fill(root: string, kind: string, link?: string, owner?: string) {
  const id = `${kind}-${number}`,
    to = join(root, "04_UI/Definitions", id);
  cpSync(join(templates, `${kind}-XXXXXX`), to, { recursive: true });
  for (const f of walk(to)) {
    const was = readFileSync(f, "utf8");
    let now = was
      .replaceAll("UI-XXXXXX", owner ?? `UI-${number}`)
      .replaceAll("XXXXXX", number);
    if (link && f.endsWith("_definition.md"))
      now = now.replace(
        /- 操作見本: [\s\S]*?\n(?=\n)/,
        () => `- 操作見本: [見本](../../Design_System/${link}/index.html)\n`,
      );
    writeFileSync(f, now);
  }
  return id;
}
/** 共通の UI と、その部品だけを写した作業領域。 */
function common(name: string): string {
  const root = area(name);
  copyDefinitions(root, (id) => id === shared || !/^(?:UI|UDC|SCR)-/.test(id));
  return root;
}
/** scripts/typecheck.ts と同じ設定で、製品の型を確かめる。 */
async function typed(root: string, ui: string) {
  const work = join(root, "types"),
    made = await run([
      join(builder, "src/build/child.ts"),
      "compose",
      join(root, "04_UI/Definitions"),
      ui,
      work,
    ]);
  assert.equal(made.code, 0, made.error);
  const [folder = ""] = readdirSync(work);
  const r = await run([
    join(builder, "node_modules/typescript/bin/tsc"),
    "-p",
    join(work, folder, "tsconfig.json"),
  ]);
  assert.equal(r.code, 0, r.out + r.error);
}
after(() => clean());
describe("ひな型", { concurrency: 3 }, () => {
  test("画面を置く UI・製品固有の部品・画面を作れる", async () => {
    const root = common("template-app"),
      ui = fill(root, "UI");
    fill(root, "UDC", "Products/Product/Components/RecordRow");
    const screen = fill(root, "SCR", `Screens/SCR-${number}`);
    await typed(root, ui);
    const out = await built(root, ["--ui", ui]);
    for (const p of [
      "Products/Product/Components/RecordRow/index.html",
      `Screens/${screen}/index.html`,
    ])
      assert.ok(statSync(join(out, p)).size > 0, p);
  });
  test("共通の部品は、ほかの UI を継承しない共通の UI に足せる", async () => {
    const root = common("template-part");
    fill(root, "CMP", "Products/Standard/Components/Caption", shared);
    await typed(root, shared);
    const out = await built(root, ["--ui", shared]);
    assert.ok(
      existsSync(join(out, "Products/Standard/Components/Caption/index.html")),
    );
  });
  test("共通の UI を受け継ぐ、画面を持たない UI を作れる", async () => {
    const root = common("template-bare"),
      ui = fill(root, "UI"),
      file = `${ui}/definition.ts`,
      at = join(root, "04_UI/Definitions", file),
      text = readFileSync(at, "utf8");
    // ひな型の案内どおり、name より下と見本を消す。
    rmSync(join(root, "04_UI/Definitions", ui, "Samples"), { recursive: true });
    writeDefinitions(root, {
      [file]:
        text.slice(0, text.indexOf(" // 描画の名前")).replace("bind,str,", "") +
        "} satisfies UIDefinition\n",
    });
    const out = await built(root, ["--ui", ui]);
    assert.ok(existsSync(join(out, "Products/Product")));
  });
});
