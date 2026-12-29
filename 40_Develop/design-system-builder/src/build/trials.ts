/**
 * 試行の出力。
 *
 * @responsibility 登録（trials.json）と記録（records.html）を検査して一つのページにし、試行のファイルと固定した素材を写す。
 * @trace ARCH-000003
 */
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { Product, UI } from "../registry/collect.ts";
import { checkTrials, type Trials } from "../viewer/trials/catalog.ts";
import { data, escapeHtml, page } from "./html.ts";
import { locate, referenceCheck } from "./links.ts";

/** 試行が使う共通の素材。選定時の内容から変わったことを、ハッシュで検出する。 */
type Material = { as: string; from: string; files: Record<string, string> };
const own = ["trials.json", "records.html"];
export function readTrials(
  ui: UI,
): { unit: Trials; materials: readonly Material[] } | undefined {
  const file = join(ui.dir, "Trials/trials.json");
  if (!existsSync(file)) return;
  try {
    const { materials = [], ...rest } = JSON.parse(
        readFileSync(file, "utf8"),
      ) as Record<string, unknown> & { materials?: Material[] },
      unit = checkTrials(rest);
    if (unit.id !== ui.id)
      throw Error(`対象の ID がフォルダーと違う ${unit.id}`);
    return { unit, materials };
  } catch (e) {
    throw Error(`${file}：${(e as Error).message}`, { cause: e });
  }
}
export function writeTrials(
  product: Product,
  out: string,
  themes: Readonly<Record<string, readonly string[]>>,
): Trials | undefined {
  const { ui } = product,
    found = readTrials(ui);
  if (!found) return;
  const { unit, materials } = found,
    dir = `Trials/${ui.id}`,
    to = join(out, dir),
    from = join(ui.dir, "Trials");
  for (const plan of unit.plans) {
    if (!existsSync(join(from, plan.entry)))
      throw Error(`案の入口がない ${ui.id} ${plan.id} ${plan.entry}`);
    for (const b of plan.brands ?? [])
      if (!Object.hasOwn(themes, b))
        throw Error(`案のブランドがない ${ui.id} ${plan.id} ${b}`);
  }
  // 共通設計への参照は、閲覧のときに組み立てるため、出力した HTML の検査では見つからない。
  const check = referenceCheck(out);
  for (const href of Object.values(unit.references ?? {})) {
    const wrong = check(
      join(out, "Products", ui.namespace, "index.html"),
      href,
    );
    if (wrong) throw Error(`試行の共通設計の参照が不正 ${ui.id} ${wrong}`);
  }
  mkdirSync(to, { recursive: true });
  const copy = (at: string): void => {
    for (const e of readdirSync(join(from, at), { withFileTypes: true })) {
      const path = at + e.name;
      if (e.isDirectory()) {
        copy(`${path}/`);
        continue;
      }
      // 記録の文章（.md）は定義の側で読む。閲覧の出力には、動かすものと権利表記だけを置く。
      if (own.includes(path) || e.name.endsWith(".md")) continue;
      mkdirSync(dirname(join(to, path)), { recursive: true });
      if (e.name.endsWith(".html"))
        writeFileSync(
          join(to, path),
          locate(
            readFileSync(join(from, path), "utf8"),
            "../".repeat(dir.split("/").length + path.split("/").length - 1),
            ui.namespace,
          ),
        );
      else cpSync(join(from, path), join(to, path));
    }
  };
  copy("");
  for (const { as, from: name, files } of materials) {
    const [namespace, ...rest] = name.split("/"),
      owner = product.chain.find((u) => u.namespace === namespace);
    if (!owner) throw Error(`試行の素材の所属がない ${ui.id} ${name}`);
    for (const [file, hash] of Object.entries(files)) {
      const source = join(owner.dir, "Assets", ...rest, file);
      if (
        !existsSync(source) ||
        createHash("sha256").update(readFileSync(source)).digest("hex") !== hash
      )
        throw Error(`試行が固定した素材が変わった ${ui.id} ${source}`);
      mkdirSync(join(to, as), { recursive: true });
      cpSync(source, join(to, as, file));
    }
  }
  const records = existsSync(join(from, "records.html"))
      ? readFileSync(join(from, "records.html"), "utf8")
      : "",
    at = `${dir}/index.html`;
  writeFileSync(
    join(out, at),
    page(
      at,
      `${unit.name}｜Trials`,
      {},
      {},
      '<div class="doc">\n<main class="trialPanel" id="trials">\n<h1>' +
        escapeHtml(`${unit.id} ${unit.name}`) +
        ' の試行</h1>\n<div class="controls trialTools"></div>\n<p class="trialNote" role="status"></p>\n<div class="trialGrid"></div>\n' +
        locate(records, "../../", ui.namespace) +
        data("trialSources", unit) +
        "\n</main></div>",
    ),
  );
  return unit;
}
