/**
 * 個別定義の明示行から利用索引を投影する。
 * @responsibility 経路、操作主体、方式、段階を一組として照合する。
 * @trace ARCH-000008
 */
import {
  omitMarkdownCommentsAndFencedCode,
  parseMarkdownTableRow,
} from "../artifact/markdown.ts";

import { applicableRoutes, channelKeys } from "../ux/channel.ts";

const base = "CH-ID | UC-ID | 組 | UX-ID・段階 | 操作主体 | 方式 | 対象操作";
const usage = "| " + base + " | 項目 | 用途 | 操作種別 | 利用条件 |";
const related = "| " + base + " | 適用条件 |";
const ledger = "01_Information_Architecture.md";
const table = (text: string) =>
  text.split("\n").flatMap((l) => {
    const row = parseMarkdownTableRow(l);
    return row ? [row] : [];
  });
const list = (s: string, re: RegExp) => Array.from(new Set(s.match(re) ?? []));
const section = (text: string, title: string) => {
  const parts = text.split("\n## " + title + "\n");
  return parts.length === 2
    ? (parts[1]?.split(/\n(?:---|## )/u)[0]?.trim() ?? "")
    : "";
};
const label = (key: string) => "[" + key + " ↗](#" + key.toLowerCase() + ")";
const refs = (s: string) => list(s, /\b(?:IA|LIF|REL)-\d{6}\b/gu);
const add = (map: Map<string, string[]>, key: string, value: string) => {
  const items = map.get(key) ?? [];
  if (!items.includes(value)) items.push(value);
  map.set(key, items);
};

/**
 * @responsibility 抽出結果と01の表示の一致、各行の根拠・重複・網羅を照合する。
 * @trace ARCH-000008
 * @input files: IA相対パスの本文と、照合用に取得したUX定義。
 * @returns 定義のみから再生成した索引本文。
 * @precondition 呼び出し側が対象版と読取り範囲を確定する。
 * @postcondition 暗黙の継承、経路の直積、権限の補完をしない。
 * @effect 不整合はfailへ返す。文書を保存しない。
 * @failure 不明な組を診断し、自動承認しない。
 * @invariant 同じ経路でも方式・操作主体を混ぜない。
 * @boundary 正本の採否と利用の妥当性は独立レビューで扱う。
 * @security 表示義務・許可を付与しない。
 * @concurrency 呼出し間で状態を共有しない。
 */
export function projectUsage(
  files: ReadonlyMap<string, string>,
  template: boolean,
  fail: (file: string, reason: string) => void,
): string {
  const inputs = new Map<string, string>();
  const scenes = new Set<string>();
  const mapped = new Map<string, string[]>();
  const uses = new Map<string, string[]>();
  const scope = new Map<string, Set<string>>();
  const relations = new Map<string, string[]>();
  const active = new Set<string>();
  const pending: string[] = [];
  const source = (path: string) =>
    omitMarkdownCommentsAndFencedCode(files.get(path) ?? "").replaceAll(
      "\r",
      "",
    );
  const definitions = [...files.keys()]
    .filter((p) => p.startsWith("Definitions/"))
    .sort();
  for (const file of definitions) {
    const id = file.split("/")[1] ?? "";
    if (!template && id.startsWith("MAP-")) {
      const body = source(file);
      for (const key of refs(body)) add(mapped, key, id);
    }
  }
  if (!template) {
    for (const path of files.keys()) {
      const id = path.match(
        /^\.\.\/02_UX\/Definitions\/((?:CH|UC|UX)-\d{6})\//u,
      )?.[1];
      if (id && /^- 状態: 採用$/mu.test(source(path)))
        inputs.set(id, source(path));
    }
    for (const [ux, body] of inputs) {
      if (!ux.startsWith("UX-")) continue;
      for (const r of table(body)) {
        if (r.length !== 5) continue;
        const uc = r[1]?.match(/\bUC-\d{6}\b/u)?.[0];
        if (!uc) continue;
        for (const step of list(r[0] ?? "", /K\d{3}/gu)) {
          for (const ch of channelKeys(r[2] ?? "")) {
            if (
              !inputs.has(ch.slice(0, 9)) ||
              (ch.includes("/") &&
                !inputs
                  .get(ch.slice(0, 9))
                  ?.includes(
                    'id="' + ch.toLowerCase().replace("/", "-") + '"',
                  )) ||
              !body.includes('id="' + step.toLowerCase() + '"')
            )
              continue;
            const groups = new Map<string, string[]>();
            const keys = new Set<string>();
            const operation = (r[1] ?? "").replace(
              /^(?:\[[^\]]+\]\([^)]+\)|UC-\d{6})\s*/u,
              "",
            );
            const routes = table(inputs.get(uc) ?? "").filter(
              (row) => row.length === 8,
            );
            for (const row of applicableRoutes(
              routes,
              ch,
              r[2]?.startsWith("UX提供案：") ?? false,
              operation,
            )) {
              const [op, , g, , , actor, method] = row;
              const key = [g, method, actor].join("|");
              if (keys.has(key))
                fail(
                  ledger,
                  "UCの組・方式・主体で操作が一意でない: " + uc + " " + key,
                );
              keys.add(key);
              add(groups, [actor, method, op].join("|"), g ?? "");
            }
            for (const [suffix, g] of groups) {
              const key = [ch, uc, g.join("・"), ux + "/" + step, suffix].join(
                "|",
              );
              scenes.add(key);
            }
          }
        }
      }
    }
  }

  for (const path of definitions) {
    const id = path.split("/")[1] ?? "";
    const rel = id.startsWith("REL-");
    if (!rel && !id.startsWith("IA-")) continue;
    const body = source(path);
    const block = section(body, rel ? "適用する利用経路" : "利用範囲");
    const header = rel ? related : usage;
    const reason = block
      .split("\n")
      .filter((l) => /^(未決|未分析|対象外)：\S.+/u.test(l));
    if (
      !block.includes(header) &&
      (!reason.length || template || block.includes("|"))
    )
      fail(path, "利用範囲の表または判定理由がありません");
    if (template) continue;
    if (rel) {
      const context = body.split("\n## ")[0] ?? "";
      for (const line of context.split("\n").flatMap((l) => l.split(" ／ "))) {
        const step = line.match(/UX-\d{6}\/K\d{3}/u)?.[0];
        if (!step) continue;
        for (const uc of list(line, /UC-\d{6}/gu)) {
          if (
            !table(block).some((r) => r[1] === uc && r[3] === step) &&
            !reason.some((l) => l.includes(step + "・" + uc))
          )
            fail(path, "適用経路の判定漏れ: " + step + " " + uc);
        }
      }
    }
    for (const line of reason) pending.push(label(id) + " " + line);
    const fields = new Map<string, string[]>();
    if (!rel)
      for (const row of table(body)) {
        const field = row[0]?.match(/(?<!\/)K\d{3}$/u)?.[0];
        if (field) fields.set(field, list(row[2] ?? "", /LIF-\d{6}\/K\d{3}/gu));
      }
    const seen = new Set<string>();
    let count = 0;
    for (const row of table(block)) {
      if (row[0] === "CH-ID" || /^:?-+:?$/u.test(row[0] ?? "")) continue;
      const key = row.slice(0, 7).join("|");
      if (
        row.length !== (rel ? 8 : 11) ||
        row.some((v) => !v || v === "—") ||
        !scenes.has(key)
      ) {
        fail(path, "未登録の利用場面・列数・条件: " + key);
        continue;
      }
      count++;
      const target = row[7] ?? "";
      const purpose = row[8] ?? "";
      const verbs = (row[9] ?? "").split("・");
      const note = (row.at(-1) ?? "").replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1");
      const fieldKeys =
        target === "型" ? [...fields.keys()] : target.split("・");
      const uniq = rel
        ? [key]
        : verbs.flatMap((v) =>
            fieldKeys.map((k) => [key, k, purpose, v].join("|")),
          );
      for (const k of uniq) {
        if (seen.has(k)) fail(path, "利用関係の重複: " + key);
        seen.add(k);
      }
      if (rel) {
        const context = body.split("\n## ")[0] ?? "";
        const step = row[3] ?? "";
        if (
          !context
            .split(" ／ ")
            .some(
              (s) =>
                s.includes(step) &&
                s.includes(row[1] ?? "") &&
                s
                  .split("\n")
                  .some((l) => l.includes(step) && l.includes(row[1] ?? "")),
            )
        )
          fail(path, "関連性の段階またはUCが一致しません: " + key);
        for (const target of refs(context).filter((x) => x.startsWith("IA-"))) {
          if (!scope.get(key)?.has(target))
            fail(path, "関連先の利用範囲がありません: " + key + " " + target);
        }
        add(relations, key, label(id) + " " + note);
        continue;
      }
      if (
        !fieldKeys.length ||
        fieldKeys.some((k) => !fields.has(k)) ||
        !["直接利用", "適用", "内部利用"].includes(purpose) ||
        verbs.some((v) => !["参照", "作成", "更新", "削除"].includes(v))
      )
        fail(path, "利用項目・用途・操作種別: " + key);
      const axes = [...new Set(fieldKeys.flatMap((k) => fields.get(k) ?? []))];
      for (const axis of axes) {
        const [life] = axis.split("/");
        if (
          !source("Definitions/" + life + "/lif_definition.md").includes(
            'id="' + axis.replace("/", "-").toLowerCase() + '"',
          )
        )
          fail(path, "状態軸: " + axis);
      }
      const name = body.split("\n")[0]?.split("：").slice(1).join("：") ?? "";
      add(
        uses,
        key,
        [
          label(id) + " " + name,
          target,
          purpose,
          row[9],
          axes.join("、") || "—",
          note,
        ].join(" | "),
      );
      active.add(key);
      if (!scope.has(key)) scope.set(key, new Set());
      scope.get(key)?.add(id);
    }
    if (!count && !reason.length) fail(path, "利用範囲が空です");
    if (!count && !rel && !reason.some((l) => l.startsWith("対象外")))
      fail(path, "未確定の利用範囲");
  }
  const index = section(source(ledger), "情報利用索引");
  if (template) {
    if (!index.includes("CH-ID"))
      fail(ledger, "情報利用索引の投影指示がありません");
    return "";
  }
  for (const key of scenes)
    if (!active.has(key)) fail(ledger, "情報型未対応: " + key);
  const lines: string[] = [];
  const channels = [
    ...new Set([...uses.keys()].map((k) => k.slice(0, 9))),
  ].sort();
  for (const ch of channels) {
    const group = [...uses.keys()].filter((k) => k.slice(0, 9) === ch).sort();
    lines.push(
      "<details>",
      "<summary>" +
        ch +
        " " +
        (inputs.get(ch)?.split("\n")[0]?.slice(12) ?? "") +
        "（" +
        group.length +
        "場面）</summary>",
      "",
    );
    for (const key of group) {
      const [channel, uc, g, stage, actor, method, op] = key.split("|");
      lines.push(
        "**" +
          [channel, uc, "組" + g, stage, actor, method].join(" ／ ") +
          "**　" +
          op,
        "",
        "| 情報型 | 項目 | 用途 | 操作種別 | 状態軸 | 利用条件 |",
        "|---|---|---|---|---|---|",
      );
      for (const use of uses.get(key) ?? []) lines.push("| " + use + " |");
      lines.push("");
      if (relations.has(key))
        lines.push("関連性：" + relations.get(key)?.join(" ／ "), "");
    }
    lines.push("</details>", "");
  }
  lines.push(
    "<details>",
    "<summary>情報型・状態定義・関連性から情報マップを探す</summary>",
    "",
    "| 参照元 | 掲載先（図の確認範囲は各定義を参照） |",
    "|---|---|",
  );
  for (const key of [...mapped.keys()].sort())
    lines.push(
      "| " + label(key) + " | " + mapped.get(key)?.map(label).join("、") + " |",
    );
  lines.push(
    "",
    "</details>",
    "",
    "<details>",
    "<summary>経路未決・未分析・対象外</summary>",
    "",
    ...pending.map((l) => "- " + l),
    "",
    "</details>",
  );
  const result = lines.join("\n");
  if (index !== result) fail(ledger, "情報利用索引が個別定義と一致しません");
  return result;
}
