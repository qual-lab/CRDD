/**
 * 利用チャネルの台帳・提供条件・引き継ぎを照合する。
 * @responsibility 経路の意味や承認を推定せず、明記された対応の欠落を返す。
 * @trace ARCH-000001
 */
/** 表示された経路参照を取り出す。リンク先の親IDは別の経路に数えない。
 * @responsibility 親だけの指定と区分付き指定を区別する。
 * @trace ARCH-000001
 * @param text 経路欄。
 * @returns 経路または区分の集合。
 * @precondition 表の一セル。
 * @postcondition 親への展開なし。
 * @effect なし。
 * @failure 記載がなければ空。
 * @invariant 段階キーとは結合しない。
 * @boundary 表示文字列のみ。
 * @security 入力を実行しない。
 * @concurrency 同期。
 */
export function channelKeys(text: string) {
  const visible = text.replace(/\]\([^)]+\)/gu, "]");
  return new Set(visible.match(/\bCH-\d{6}\b(?:\/K\d{3}\b)?/gu) ?? []);
}

/**
 * 段階で指定した経路・観点に対応する操作を選ぶ。
 * @responsibility 操作名が一致する段階に、別操作の主体や方式を混ぜない。
 * @trace ARCH-000001
 * @param rows UCの経路条件。
 * @param ch 利用経路。
 * @param proposal UX提供案か。
 * @param operation 接点の操作名。
 * @returns 一致する行。接点が総称なら同じ経路・観点の行。
 * @precondition 読取り済みのUC別の行。
 * @postcondition 入力順を維持する。
 * @effect なし。
 * @failure 該当しなければ空。
 * @invariant 提供義務とUX提供案を混在させない。
 * @boundary 文書内の表のみ。
 * @security 文字列の照合のみ。
 * @concurrency 同期、共有状態なし。
 */
export function applicableRoutes(
  rows: readonly string[][],
  ch: string,
  proposal: boolean,
  operation: string,
) {
  const routes = rows.filter(
    (r) =>
      channelKeys(r[4] ?? "").has(ch) && (r[1] === "UX提供案") === proposal,
  );
  const exact = routes.filter((r) => r[0] === operation);
  return exact.length ? exact : routes;
}

type Issue = { path: string; message: string };

/**
 * 同じ版で読んだ文書の対応を検査する。
 * @responsibility 製品固有の番号、方式、件数に依存しない。
 * @trace ARCH-000001
 * @param docs リポジトリ相対パスと本文。
 * @returns 不整合。旧形式だけの入力は対象外。
 * @precondition 読取りと経路境界の検査は呼出元が所有する。
 * @postcondition 入力を変更しない。
 * @effect 外部作用なし。
 * @failure 欠落は診断として返す。
 * @invariant 候補から採用・移行を推定しない。
 * @boundary 読取り済みMarkdownのみ。
 * @security 本文をコードとして評価しない。
 * @concurrency 同期、共有状態なし。
 */
export function inspectChannelLinks(
  docs: ReadonlyMap<string, string>,
): Issue[] {
  const index = "02_UX/01_User_Experience.md",
    map = "02_UX/03_Journey_Map.md";
  const clean = (p: string) =>
    (docs.get(p) ?? "")
      .replaceAll("\r", "")
      .replace(/<!--[\s\S]*?-->|^```[^\n]*\n[\s\S]*?^```/gmu, "");
  const body = clean(index);
  if (
    !body.includes("## CH台帳") &&
    ![...docs.keys()].some((p) => p.includes("/CH-"))
  )
    return [];
  const issues: Issue[] = [];
  const fail = (path: string, message: string) =>
    issues.push({ path, message });
  const table = (s: string) =>
    s
      .split("\n")
      .filter((l) => l.startsWith("| ") && l.trimEnd().endsWith("|"))
      .map((l) =>
        l
          .trim()
          .slice(1, -1)
          .split("|")
          .map((v) => v.trim()),
      );
  const refs = (s: string) => new Set(s.match(/CH-\d{6}\b/gu) ?? []);
  const root = "02_UX/Definitions/";
  const ledger = table(
    body.split("## CH台帳\n")[1]?.split("\n## ")[0] ?? "",
  ).filter((r) => r[0]?.startsWith("CH-"));
  const ids = new Set(ledger.map((r) => r[0]));
  const approved = new Set(
    [...body.matchAll(/^IA移行承認: (CH-\d{6}) .+$/gmu)].map((m) => m[1]),
  );
  const decisions = body.split("\n").filter((l) => l.startsWith("IA移行承認:"));
  if (
    approved.size !== decisions.length ||
    [...approved].some((k) => !k || !ids.has(k))
  )
    fail(index, "移行承認の重複・未登録・記載不足");
  if (!body.includes("## CH台帳") || ids.size !== ledger.length)
    fail(index, "CH台帳の欠落またはID重複");
  const variants = new Map<string, string>();
  const projection = new Set<string>();
  for (const [id = "", name = "", desc, state, link] of ledger) {
    const file = root + id + "/channel_definition.md",
      s = clean(file);
    if (
      !/^CH-\d{6}$/u.test(id) ||
      !name ||
      !desc ||
      !state ||
      !["採用", "候補", "保留", "棄却"].includes(state) ||
      s.match(/^- 状態: .+$/gmu)?.length !== 1 ||
      !link?.endsWith("(Definitions/" + id + "/channel_definition.md)") ||
      !s.startsWith("# " + id + " " + name + "\n") ||
      s.match(/^- CH ID: .+$/gmu)?.join() !== "- CH ID: " + id ||
      !s.includes("\n- 状態: " + state + "\n")
    )
      fail(file, "台帳のID・名称・状態・定義先と個別定義を照合してください");
    if (approved.has(id) && state !== "採用")
      fail(index, "採用されていないCHの移行です");
    const parts = s.split("\n## 利用区分\n");
    if (parts.length > 2) fail(file, "利用区分の章が重複しています");
    for (const row of table(parts[1]?.split("\n## ")[0] ?? "")) {
      const [cell, title, , , , method] = row;
      if (cell === "K-ID") continue;
      const k = cell?.match(/K\d{3}$/u)?.[0];
      const ref = id + "/" + k;
      const anchor = ref.replace("/", "-").toLowerCase();
      if (
        !k ||
        k === "K000" ||
        cell !== '<a id="' + anchor + '"></a>' + k ||
        variants.has(ref) ||
        row.length !== 6 ||
        row.some((v) => !v)
      )
        fail(file, "利用区分のキー・境界・方式を確認してください：" + ref);
      variants.set(ref, method ?? "");
      projection.add(
        "| [" +
          ref +
          "](Definitions/" +
          id +
          "/channel_definition.md#" +
          anchor +
          ") | " +
          title +
          " |",
      );
    }
    const ap = "03_IA/Analysis/" + id + "/ia_analysis.md";
    if (
      (docs.has(ap) || approved.has(id)) &&
      (!clean(ap).startsWith("# " + id + " ") ||
        !clean(ap).includes("[" + id + "](../../../" + file + ")"))
    )
      fail(ap, "CH別分析または対象定義への参照がありません");
  }
  for (const line of (
    body.split("\n## 利用区分の索引\n")[1]?.split("\n## ")[0] ?? ""
  ).split("\n"))
    if (line.startsWith("| [") && !projection.delete(line))
      fail(index, "定義に一致しない利用区分の索引です");
  if (projection.size) fail(index, "利用区分の索引が不足しています");
  const groups = new Map<string, string[][]>();
  const traced = new Set<string>(),
    stepKeys = new Set<string>();
  const operations = new Map<string, Set<string>>();
  const reverse = table(clean(map));
  const proposed = new Set<string>();
  const analyzed = new Set<string>();
  const viaStep = new Set<string>();
  const mappedSteps = new Set<string>();
  const proposalLabel = "UX提供案：";
  for (const [path] of docs) {
    const s = clean(path),
      id = path.split("/")[2] ?? "";
    for (const [key] of s
      .replace(/\]\([^)]+\)/gu, "]")
      .matchAll(/\bCH-\d{6}\/[\w-]*/gu))
      if (!variants.has(key)) fail(path, "定義のない利用区分：" + key);
    if (path.startsWith("03_IA/Analysis/")) {
      if (id.startsWith("CH-") && !ids.has(id))
        fail(path, "未登録のCH別分析です");
      for (const [, key, href] of s.matchAll(
        /\[(CH-\d{6})[^\]]*\]\(([^)]+)\)/gu,
      ))
        if (
          !ids.has(key) ||
          (href !== `../${key}/ia_analysis.md` &&
            href !== `../../../02_UX/Definitions/${key}/channel_definition.md`)
        )
          fail(path, "利用経路の分析先を照合してください");
      continue;
    }
    if (id.startsWith("CH-") && !ids.has(id)) fail(path, "台帳にない経路です");
    for (const c of refs(s))
      if (!ids.has(c)) fail(path, c + " が台帳にありません");
    for (const m of s.matchAll(/\[(CH-\d{6})(\/K\d{3})?[^\]]*\]\(([^)]+)\)/gu))
      if (
        m[3] !==
        (path.startsWith(root)
          ? "../"
          : path.startsWith("03_IA/")
            ? "../../../02_UX/Definitions/"
            : path.startsWith("02_UX/Analysis/")
              ? "../../Definitions/"
              : "Definitions/") +
          m[1] +
          "/channel_definition.md" +
          (m[2] ? "#" + (m[1] + m[2]).replace("/", "-").toLowerCase() : "")
      )
        fail(path, "CH-IDと定義先が一致しません");
    if (!path.startsWith(root + "UC-")) continue;
    const g = new Map<string, string>(),
      seen = new Set<string>();
    const rows = table(
      s.split("## どう進み、何ができれば成立か")[1]?.split("\n## ")[0] ?? "",
    ).filter((r) => r.length === 8 && r[0] !== "場面・対象操作");
    groups.set(id, rows);
    if (!rows.length && !/経路判断：(限定なし|未決|適用対象外)/u.test(s))
      fail(path, "経路の組または指定しない理由が必要です");
    for (const row of rows) {
      const [op, kind, key = "", mode = "", route = "", , , basis] = row,
        signature = [op, kind, mode].join("/");
      const routeKey = [...channelKeys(route)][0] ?? "";
      const specified = variants.get(routeKey);
      if (specified && specified !== "—" && specified !== row[6])
        fail(path, "指定方式が利用区分と一致しません：" + routeKey);
      if (
        row.some((v) => !v) ||
        !["提供義務", "UX提供案", "利用者の選択"].includes(kind ?? "") ||
        !["すべて", "いずれか"].includes(mode) ||
        refs(route).size !== 1 ||
        !/^\[CH-\d{6}(?:\/K\d{3})?(?: [^\]]+)?\]\([^)]+\/channel_definition\.md(?:#[^)]+)?\)$/u.test(
          route,
        ) ||
        !basis?.includes("REQ-") ||
        (g.has(key) && g.get(key) !== signature) ||
        seen.has(row.join("|"))
      )
        fail(path, "経路条件の重複・欠落または組の不一致：" + key);
      if (kind === "UX提供案") {
        const sources = basis?.match(/REQ-\d{6}\b/gu) ?? [];
        if (!sources.length)
          fail(path, "UX提供案の要求別分析がありません：" + op);
        for (const channel of channelKeys(route)) {
          for (const source of sources)
            proposed.add([source, id, channel, op].join("/"));
        }
      }
      g.set(key, signature);
      seen.add(row.join("|"));
    }
  }
  for (const [path] of docs) {
    const s = clean(path);
    if (path.startsWith("02_UX/Analysis/REQ-")) {
      const analysis = table(s);
      for (const r of analysis) {
        const [basis = "", , op, mode = "", , , dest = ""] = r;
        if (!basis.startsWith("REQ-")) continue;
        const uc = dest.match(/UC-\d{6}/u)?.[0] ?? "";
        const rows = groups.get(uc) ?? [];
        if (mode.includes(proposalLabel)) {
          const source = basis.split("/")[0];
          const declaration = mode.split(/<br\s*\/?>/u)[0];
          const target = clean(root + uc + "/uc_definition.md");
          const free =
            declaration === "要求指定：限定なし" &&
            target.includes("要求上の経路判断：限定なし（" + op + "）");
          const extra =
            declaration === "要求指定：既存指定への追加" &&
            analysis.some(
              (v) =>
                v[0] === basis &&
                v[2] === op &&
                v[6]?.match(/UC-\d{6}/u)?.[0] === uc &&
                v[3]?.startsWith("指定：") &&
                !v[3].includes(proposalLabel),
            ) &&
            rows.some(
              (v) => v[0] === op && v[1] === "提供義務" && v[7] === basis,
            ) &&
            !target.includes("要求上の経路判断：限定なし（" + op + "）");
          if (!free && !extra)
            fail(
              path,
              uc + " の要求指定とUX提供案を操作別に確認してください：" + op,
            );
          const entries = mode.slice(
            mode.indexOf(proposalLabel) + proposalLabel.length,
          );
          for (const entry of entries.split(/<br\s*\/?>/u)) {
            const parts = entry
              .trim()
              .match(/^(CH-\d{6}(?:\/K\d{3})?)\s+(.+)$/u);
            if (
              !parts ||
              path !== "02_UX/Analysis/" + source + "/ux_analysis.md"
            ) {
              fail(path, "UX提供案の分析元・経路・操作が不明です：" + entry);
              continue;
            }
            const [, channel, action] = parts;
            const identity = [source, uc, channel, action].join("/");
            analyzed.add(identity);
            if (!proposed.has(identity))
              fail(path, "UCのUX提供案と一致しません：" + identity);
          }
        }
        if (mode.startsWith("指定：")) {
          const methods = mode.slice(3).split("・");
          const mandates = rows.filter(
            (v) =>
              v[0] === op &&
              v[1] === "提供義務" &&
              v[3] === "すべて" &&
              v[7] === basis,
          );
          if (
            mandates.some((v) => !methods.includes(v[6] ?? "")) ||
            methods.some(
              (m) =>
                !rows.some(
                  (v) =>
                    v[0] === op &&
                    v[1] === "提供義務" &&
                    v[3] === "すべて" &&
                    v[6] === m &&
                    v[7] === basis,
                ),
            )
          )
            fail(
              path,
              basis + " の必須方式・操作・組が " + uc + " と一致しません",
            );
        }
        if (
          (mode !== "未決" &&
            clean(root + uc + "/uc_definition.md").includes(
              "経路判断：未決（" + op + "）",
            )) ||
          (mode === "未決" &&
            (rows.some((v) => v[0] === op) ||
              !clean(root + uc + "/uc_definition.md").includes(
                "経路判断：未決（" + op + "）",
              )))
        )
          fail(path, uc + " の未決範囲が変わっています");
      }
    }
    if (!path.startsWith(root + "UX-")) continue;
    const x = path.split("/")[2] ?? "",
      main = s.match(/^主な利用チャネル：(.+)$/mu)?.[1] ?? "";
    const listed = refs(main),
      found = new Set<string>();
    let hasProposal = false;
    for (const [steps = "", contact = "", how = ""] of table(s)) {
      if (!steps.startsWith("[K") || !contact.startsWith("[UC-")) continue;
      const uc = contact.slice(1, 10);
      const operation = contact.replace(/^\[[^\]]+\]\([^)]+\)\s*/u, "");
      const unresolved = clean(root + uc + "/uc_definition.md").includes(
        "経路判断：未決（" + operation + "）",
      );
      if (
        unresolved &&
        !clean(map)
          .split("\n")
          .some(
            (l) => l.startsWith("- [") && l.includes(x) && l.includes("：未決"),
          )
      )
        fail(map, x + " の未決の逆引きがありません");
      if (unresolved !== how.includes("未決") || (unresolved && refs(how).size))
        fail(path, uc + " の未決条件を確認してください");
      for (const step of steps.match(/K\d{3}/gu) ?? []) {
        if (
          !s
            .split("\n")
            .some((l) => l.includes(">" + step + " |") && l.includes(uc))
        )
          fail(path, step + " のUC対応が一致しません");
        for (const c of channelKeys(how)) {
          const parent = c.slice(0, 9);
          found.add(parent);
          const proposal =
            groups
              .get(uc)
              ?.some(
                (r) =>
                  r[1] === "UX提供案" &&
                  r[0] === operation &&
                  channelKeys(r[4] ?? "").has(c),
              ) ?? false;
          if (proposal !== how.startsWith(proposalLabel))
            fail(path, step + " のUX提供案と操作が一致しません：" + operation);
          if (proposal) {
            hasProposal = true;
            const actor = how
              .match(/^UX提供案：(.+?)・\[CH-\d{6}/u)?.[1]
              ?.trim();
            if (
              !actor ||
              !groups
                .get(uc)
                ?.some(
                  (r) =>
                    r[1] === "UX提供案" &&
                    r[0] === operation &&
                    channelKeys(r[4] ?? "").has(c) &&
                    r[5] === actor,
                )
            )
              fail(
                path,
                step + " のUX提供案の操作主体を確認してください：" + operation,
              );
            viaStep.add([uc, c, operation].join("/"));
            mappedSteps.add([x, step, uc, c, operation].join("/"));
            if (
              !reverse.some(
                ([ch, label, journey, target]) =>
                  channelKeys(ch ?? "").has(c) &&
                  label?.split(proposalLabel)[1] === operation &&
                  label
                    .split(proposalLabel)[0]
                    ?.match(/K\d{3}/gu)
                    ?.includes(step) &&
                  journey?.includes(x) &&
                  target?.includes(uc),
              )
            )
              fail(
                map,
                "UX提供案の逆引きがありません：" +
                  x +
                  "/" +
                  step +
                  " " +
                  operation,
              );
          }
          traced.add(uc + c);
          const trace = x + step + uc + c;
          stepKeys.add(trace);
          const applicable = applicableRoutes(
            groups.get(uc) ?? [],
            c,
            proposal,
            operation,
          );
          if (c.includes("/") && !proposal) {
            const entries = how
              .split(/<br\s*\/?>/u)
              .filter((part) => channelKeys(part).has(c));
            const matches = (part: string, row: string[]) => {
              const actor = part.split("：[")[0]?.split("。").at(-1);
              const via =
                part
                  .split("/channel_definition.md#")[1]
                  ?.split(")（")[1]
                  ?.split("）")[0] ?? "指定なし";
              return actor === row[5] && via === row[6];
            };
            if (
              applicable.some(
                (row) => !entries.some((part) => matches(part, row)),
              ) ||
              entries.some(
                (part) => !applicable.some((row) => matches(part, row)),
              )
            )
              fail(path, step + " の区分・主体・方式が一致しません：" + c);
          }
          const ops = operations.get(trace) ?? new Set<string>();
          for (const row of applicable) ops.add(row[0] ?? "");
          operations.set(trace, ops);
          const expected = applicable
            .filter(
              (r) =>
                !proposal &&
                r[4]?.includes(c) &&
                r[1] === "提供義務" &&
                r[3] === "すべて",
            )
            .map((r) => r[6])
            .filter((m) => m && m !== "指定なし");
          for (const m of expected) {
            if (!m) continue;
            const mapped = reverse.find(
              (r) =>
                !r[1]?.includes(proposalLabel) &&
                channelKeys(r[0] ?? "").has(c) &&
                r[1]?.includes(step) &&
                r[2]?.includes(x) &&
                r[3]?.includes(uc),
            );
            if (!how.includes(m) || !mapped?.[1]?.includes(m))
              fail(path, step + " の指定方式が一致しません：" + m);
          }
          if (
            !listed.has(parent) ||
            !applicable.length ||
            !reverse.some(
              (r) =>
                r[1]?.includes(proposalLabel) === proposal &&
                channelKeys(r[0] ?? "").has(c) &&
                r[1]?.includes(step) &&
                r[2]?.includes(x) &&
                r[3]?.includes(uc),
            )
          )
            fail(
              path,
              step +
                " の " +
                c +
                " とUC・主経路・逆引きの対応を確認してください",
            );
        }
      }
    }
    if (hasProposal !== main.includes("（UX提供案を含む）"))
      fail(path, "主な利用チャネルの提供案表示が段階と一致しません");
    for (const c of listed)
      if (!found.has(c)) fail(path, c + " の段階がありません");
  }
  for (const identity of proposed) {
    const [source, ...route] = identity.split("/");
    if (!analyzed.has(identity))
      fail(
        root + route[0] + "/uc_definition.md",
        "要求別分析にないUX提供案：" + identity,
      );
    if (docs.has(map) && !viaStep.has(route.join("/")))
      fail(
        map,
        source + " のUX提供案を使う段階がありません：" + route.join("/"),
      );
  }
  for (const [ch = "", label = "", x = "", u = ""] of reverse) {
    if (!label.includes(proposalLabel)) continue;
    const [keys = "", operation] = label.split(proposalLabel);
    for (const c of channelKeys(ch))
      for (const step of keys.match(/K\d{3}/gu) ?? [])
        if (
          !mappedSteps.has(
            [
              x.match(/UX-\d{6}/u)?.[0],
              step,
              u.match(/UC-\d{6}/u)?.[0],
              c,
              operation,
            ].join("/"),
          )
        )
          fail(map, "利用段階にないUX提供案：" + label);
  }
  for (const [uc, rows] of groups)
    for (const c of channelKeys(rows.map((r) => r[4]).join(" ")))
      if (!traced.has(uc + c) && docs.has(map))
        fail(map, uc + " の経路が利用段階にありません：" + c);
  for (const [ch = "", label = "", x = "", u = ""] of reverse)
    for (const c of channelKeys(ch))
      for (const step of label.match(/K\d{3}/gu) ?? [])
        if (
          !stepKeys.has(
            [
              x.match(/UX-\d{6}/u)?.[0],
              step,
              u.match(/UC-\d{6}/u)?.[0],
              c,
            ].join(""),
          )
        )
          fail(map, "段階に対応しない逆引き：" + c + step);
  // 承認だけでなく、実際の段階・主体・方式と双方向の分析先を照合する。
  for (const ch of approved) {
    if (!ch || !docs.has(map)) continue;
    const path = "03_IA/Analysis/" + ch + "/ia_analysis.md";
    const actual = new Set<string>();
    const key = (...v: string[]) => JSON.stringify(v);
    for (const [
      contact = "",
      journey = "",
      actor = "",
      condition = "",
    ] of table(clean(path))) {
      if (!contact.startsWith("[UC-")) continue;
      const uc = contact.slice(1, 10),
        ux = journey.slice(1, 10);
      const op = contact.replace(/^\[[^\]]+\]\([^)]+\)\s*/u, "");
      for (const step of journey.match(/K\d{3}/gu) ?? []) {
        const ref: string = actor.match(/^(CH-\d{6}\/K\d{3})：/u)?.[1] ?? ch;
        if (!ref.startsWith(ch) || !stepKeys.has(ux + step + uc + ref))
          fail(path, "UC・UX段階と異なる利用経路：" + step);
        const labels = condition.match(
          /(?:提供義務|UXで採用|利用者の選択)（[^（）]+・(?:すべて|いずれか)）/gu,
        );
        if (!labels) fail(path, "比較元の条件の観点・組がありません：" + uc);
        for (const label of labels ?? []) {
          const item = key(uc, ux, step, op, actor, label);
          if (actual.has(item))
            fail(path, "比較元の条件が重複しています：" + uc);
          actual.add(item);
        }
      }
    }
    for (const trace of stepKeys) {
      const ref = trace.slice(22);
      if (ref.slice(0, 9) !== ch) continue;
      const ux = trace.slice(0, 9),
        step = trace.slice(9, 13),
        uc = trace.slice(13, 22);
      for (const target of [uc, ux]) {
        const file = "03_IA/Analysis/" + target + "/ia_analysis.md";
        if (!clean(file).includes(`[${ch}](../${ch}/ia_analysis.md)`))
          fail(file, "CH別分析への参照がありません：" + ch);
      }
      for (const [
        op = "",
        kind,
        group,
        mode,
        route = "",
        who = "",
        method = "",
      ] of groups.get(uc) ?? []) {
        if (!channelKeys(route).has(ref) || !operations.get(trace)?.has(op))
          continue;
        const actor =
          (ref === ch ? "" : ref + "：") +
          who +
          "／" +
          (method === "指定なし" ? "方式指定なし" : method);
        const label = kind === "UX提供案" ? "UXで採用" : kind;
        const condition = `${label}（${group}・${mode}）`;
        if (!actual.delete(key(uc, ux, step, op, actor, condition)))
          fail(
            path,
            "比較元の操作・主体・方式の不足：" +
              uc +
              " " +
              ux +
              "/" +
              step +
              " " +
              actor,
          );
      }
    }
    if (actual.size) fail(path, "UCの操作・主体・方式と異なる比較があります");
  }
  return issues;
}
