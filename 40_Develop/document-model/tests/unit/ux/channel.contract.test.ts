/**
 * 利用チャネルの提供条件と未決を検証する。
 * @packageDocumentation
 * @responsibility 異なる入口と状態を混同する変更を検出する。
 * @trace RCM-UT-002
 * @level UT
 * @scope artifact、ux-channel
 * @boundary RCM-UT-002=N/A: メモリ上の本文だけを使用する。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { inspectChannelLinks } from "../../../src/ux/channel.ts";

/**
 * 方式ごとの必須性と未決の変質を検出する。
 * @responsibility 固有の製品・番号・件数に依存しない正常例と欠落例を比較する。
 * @trace RCM-UT-002
 * @precondition 同じ経路の二方式と別操作の未決がある。
 * @stimulus 単独の誤記と、要求別分析・UCを同時に変更した誤記を試す。
 * @observation 診断の有無。
 * @oracle 改変だけに診断が生じる。
 * @cleanup N/A: 外部資源なし。
 * @boundary 読取り済みの文書のみ。
 */
test("利用チャネルの番号・組・必須方式・未決・分析を照合する", () => {
  const ch = "CH-008100",
    index = "02_UX/01_User_Experience.md",
    file = "02_UX/Definitions/" + ch + "/channel_definition.md",
    uc = "02_UX/Definitions/UC-009000/uc_definition.md",
    req = "02_UX/Analysis/REQ-009000/ux_analysis.md";
  const line =
    "| 登録 | 提供義務 | A | すべて | [CH-008100](../CH-008100/channel_definition.md) | 人 | 甲 | REQ-009000/K001 |";
  const ledger =
    "| CH-008100 | 受付 | 提出する | 候補 | [定義](Definitions/CH-008100/channel_definition.md) |";
  const docs = new Map([
    [index, "## CH台帳\n" + ledger],
    [file, "# CH-008100 受付\n- CH ID: CH-008100\n- 状態: 候補\n"],
    [
      uc,
      [
        "## どう進み、何ができれば成立か",
        line,
        line.replace("甲", "乙"),
        "経路判断：未決（回復）。",
      ].join("\n"),
    ],
    [
      req,
      "| REQ-009000/K001 | 人 | 登録 | 指定：甲・乙 | 不可 | 必須 | UC-009000 |\n| REQ-009000/K002 | 人 | 回復 | 未決 | 条件不足 | 未決 | UC-009000 |",
    ],
  ]);
  assert.deepEqual(inspectChannelLinks(docs), []);
  for (const [path, from, to] of [
    [index, ledger, ledger + "\n" + ledger],
    [file, "CH ID: CH-008100", "CH ID: CH-000003"],
    [file, "- 状態: 候補", "- 状態: 候補\n- 状態: 採用"],
    [req, "甲・乙", "甲"],
    [req, "未決", "限定なし"],
    [uc, "乙", "丙"],
    [uc, "すべて", "いずれか"],
    [uc, "未決", "限定なし"],
    [uc, "CH-008100", "CH-000000"],
  ] as const) {
    const altered = new Map(docs).set(
      path,
      (docs.get(path) ?? "").replace(from, to),
    );
    assert.ok(inspectChannelLinks(altered).length > 0, from);
  }
  // 同一経路の二方式。表示名だけが正しい別キーも拒否する。
  const qualified = new Map(docs);
  qualified.set(
    file,
    docs.get(file) +
      '\n## 利用区分\n| <a id="ch-008100-k001"></a>K001 | 第一 | 提出 | 本人 | 外部 | 甲 |\n| <a id="ch-008100-k002"></a>K002 | 第二 | 受付 | 係員 | 内部 | 乙 |',
  );
  qualified.set(
    index,
    docs.get(index) +
      "\n## 利用区分の索引\n| [CH-008100/K001](Definitions/CH-008100/channel_definition.md#ch-008100-k001) | 第一 |\n| [CH-008100/K002](Definitions/CH-008100/channel_definition.md#ch-008100-k002) | 第二 |",
  );
  const routes = (docs.get(uc) ?? "")
    .split("\n")
    .map((l) => {
      const k = l.includes("甲") ? "001" : "002";
      return l
        .replace(ch + "]", ch + "/K" + k + "]")
        .replace(".md)", ".md#ch-008100-k" + k + ")");
    })
    .join("\n");
  qualified.set(uc, routes);
  assert.deepEqual(inspectChannelLinks(qualified), []);
  for (const [path, from, to] of [
    [file, "K002", "K001"],
    [index, "第一", "未登録"],
    [uc, "/K001", "/K009"],
    [uc, "#ch-008100-k001", "#ch-008100-k002"],
    [uc, "甲", "乙"],
  ] as const) {
    const bad = new Map(qualified).set(
      path,
      (qualified.get(path) ?? "").replace(from, to),
    );
    assert.ok(inspectChannelLinks(bad).length, from);
  }
  const adopted = new Map(
    [...docs].map(([p, s]) => [p, s.replace("候補", "採用")]),
  );
  assert.deepEqual(inspectChannelLinks(adopted), []);
  adopted.set(index, adopted.get(index) + "\nIA移行承認: CH-008100 版A 全件");
  assert.equal(inspectChannelLinks(adopted).length, 1);
  adopted.set(
    "03_IA/Analysis/" + ch + "/ia_analysis.md",
    "# CH-008100 情報設計\n- 分析対象: [CH-008100](../../../" + file + ")",
  );
  assert.deepEqual(inspectChannelLinks(adopted), []);
  for (const id of [ch, "CH-008101"]) {
    const duplicate = new Map(adopted).set(
      index,
      adopted.get(index) + "\nIA移行承認: " + id + " 版A 全件",
    );
    assert.ok(inspectChannelLinks(duplicate).length > 0);
  }
  const journey = "02_UX/Definitions/UX-009010/ux_definition.md",
    map = "02_UX/03_Journey_Map.md";
  const ref = "[CH-008100](../CH-008100/channel_definition.md)";
  docs.set(
    journey,
    [
      "主な利用チャネル：" + ref,
      '| <a id="k001"></a>K001 | [UC-009000](../UC-009000/uc_definition.md) |',
      '| <a id="k002"></a>K002 | [UC-009000](../UC-009000/uc_definition.md) |',
      "| [K001](#k001) | [UC-009000](../UC-009000/uc_definition.md) 登録 | 人 未決 | 対象 | 元へ |",
      "| [K002](#k002) | [UC-009000](../UC-009000/uc_definition.md) 回復 | 人 未決 | 対象 | 元へ |",
    ]
      .join("\n")
      .replace("人 未決", "人 " + ref + " 甲・乙"),
  );
  docs.set(
    map,
    "| CH-008100 | K001 必須：甲・乙 | UX-009010 | UC-009000 |\n- [UX-009010](ux_definition.md)：未決",
  );
  assert.deepEqual(inspectChannelLinks(docs), []);
  for (const [p, word] of [
    [journey, "未決"],
    [journey, "乙"],
    [map, "乙"],
    [map, "未決"],
  ] as const) {
    assert.ok(
      inspectChannelLinks(
        new Map(docs).set(p, (docs.get(p) ?? "").replace(word, "なし")),
      ).length > 0,
    );
  }
  // 同一の操作でも、提供対象の方式を一つ落としたら不一致。
  const ia = new Map(docs);
  for (const [p, s] of adopted) if (p === index || p === file) ia.set(p, s);
  const ap = "03_IA/Analysis/" + ch + "/ia_analysis.md";
  const backlink = "[CH-008100](../CH-008100/ia_analysis.md)";
  ia.set("03_IA/Analysis/UC-009000/ia_analysis.md", backlink);
  ia.set("03_IA/Analysis/UX-009010/ia_analysis.md", backlink);
  const row =
    "| [UC-009000](../UC-009000/ia_analysis.md) 登録 | [UX-009010](../UX-009010/ia_analysis.md) [K001](#k001) | 人／甲 | 対象。提供義務（A・すべて） | 根拠 |";
  const both = adopted.get(ap) + "\n" + row + "\n" + row.replace("甲", "乙");
  ia.set(ap, both);
  assert.deepEqual(inspectChannelLinks(ia), []);
  const choice = new Map(ia);
  choice.set(
    uc,
    ia.get(uc) +
      "\n" +
      line.replace("提供義務 | A | すべて", "利用者の選択 | B | いずれか"),
  );
  assert.ok(inspectChannelLinks(choice).length > 0);
  choice.set(
    ap,
    both.replace("すべて）", "すべて）、利用者の選択（B・いずれか）"),
  );
  assert.deepEqual(inspectChannelLinks(choice), []);
  for (const bad of [
    both.replace(row, ""),
    both.replace("人／甲", "AI／甲"),
    both.replace("K001", "K002"),
    both.replace("登録", "削除"),
  ])
    assert.ok(inspectChannelLinks(new Map(ia).set(ap, bad)).length > 0);
  assert.ok(
    inspectChannelLinks(
      new Map(ia).set("03_IA/Analysis/UC-009000/ia_analysis.md", ""),
    ).length > 0,
  );
  // 同じ経路で異なる操作を扱う。提供案は要求の指定や利用者の義務ではない。
  const offers = new Map(docs);
  offers.set(
    req,
    docs.get(req) +
      "\n| REQ-009000/K003 | 人 | 比較 | 要求指定：限定なし<br>UX提供案：CH-008100 差を調べる | 代替 | 理由 | UC-009000 |",
  );
  offers.set(
    uc,
    docs.get(uc) +
      "\n要求上の経路判断：限定なし（比較）。\n| 差を調べる | UX提供案 | B | すべて | " +
      ref +
      " | 人 | 指定なし | REQ-009000/K003 |",
  );
  offers.set(
    journey,
    docs
      .get(journey)
      ?.replace(/^(主な利用チャネル：.*)$/mu, "$1（UX提供案を含む）") +
      "\n| [K001](#k001) | [UC-009000](../UC-009000/uc_definition.md) 差を調べる | UX提供案：人・" +
      ref +
      " | 対象 | 元へ |",
  );
  offers.set(
    map,
    docs.get(map) +
      "\n| CH-008100 | K001 UX提供案：差を調べる | UX-009010 | UC-009000 |",
  );
  assert.deepEqual(inspectChannelLinks(offers), []);
  const separate = new Map(ia);
  for (const path of [req, uc, journey, map]) {
    const lines = (offers.get(path) ?? "").split("\n");
    const last = lines.pop() ?? "";
    separate.set(path, [...lines, last.replaceAll("K001", "K002")].join("\n"));
  }
  const second = row
    .replace("登録", "差を調べる")
    .replace("人／甲", "人／方式指定なし")
    .replace("提供義務（A", "UXで採用（B")
    .replace("K001", "K002");
  separate.set(ap, both + "\n" + second);
  assert.deepEqual(inspectChannelLinks(separate), []);
  separate.set(ap, both + "\n" + second.replace("K002", "K001"));
  assert.ok(inspectChannelLinks(separate).length > 0);
  const extra = new Map(offers);
  extra.set(
    req,
    (offers.get(req) ?? "").replace(
      "K003 | 人 | 比較 | 要求指定：限定なし",
      "K001 | 人 | 登録 | 要求指定：既存指定への追加",
    ),
  );
  extra.set(
    uc,
    (offers.get(uc) ?? "")
      .replace("要求上の経路判断：限定なし（比較）。", "")
      .replace("K003", "K001"),
  );
  assert.deepEqual(inspectChannelLinks(extra), []);
  const original = extra.get(req) ?? "";
  const mandatory = original
    .split("\n")
    .find((s) => s.includes("指定：甲・乙"));
  assert.ok(mandatory);
  for (const other of [
    "",
    mandatory.replace("K001", "K004"),
    mandatory.replace("登録", "照会"),
    mandatory.replace("UC-009000", "UC-009001"),
  ]) {
    const changed = new Map(extra).set(req, original.replace(mandatory, other));
    assert.ok(
      inspectChannelLinks(changed).some((i) =>
        i.message.includes("要求指定とUX提供案"),
      ),
    );
  }
  for (const replacement of ["必須", ""]) {
    const changed = new Map(offers);
    for (const path of [req, uc])
      changed.set(
        path,
        (offers.get(path) ?? "").replace("限定なし", replacement),
      );
    assert.ok(inspectChannelLinks(changed).length > 0);
  }
  const reversed = (offers.get(map) ?? "").split("\n").reverse().join("\n");
  assert.deepEqual(inspectChannelLinks(new Map(offers).set(map, reversed)), []);
  for (const [target, from, to] of [
    [uc, "UX提供案", "提供義務"],
    [uc, "要求上の経路判断：限定なし", "経路判断：未決"],
    [req, "UX提供案：", "比較候補："],
    [req, "要求指定：限定なし", "要求指定：必須"],
    [req, "要求指定：限定なし", "要求指定：既存指定への追加"],
    [uc, "限定なし（比較）", "限定なし（照会）"],
    [journey, "（UX提供案を含む）", ""],
    [journey, "UX提供案：人・", "UX提供案："],
    [journey, "UX提供案：人・", "UX提供案：AI・"],
    [journey, "差を調べる", "登録"],
    [journey, "UX提供案：", ""],
    [map, "差を調べる", "登録"],
    [map, "K001 UX提供案", "K002 UX提供案"],
    [map, "UX提供案：", ""],
  ] as const) {
    const changed = new Map(offers).set(
      target,
      (offers.get(target) ?? "").replace(from, to),
    );
    assert.ok(inspectChannelLinks(changed).length > 0, target + " " + from);
  }
  const pair = new Map(qualified);
  const first =
    "[CH-008100/K001](../CH-008100/channel_definition.md#ch-008100-k001)";
  const next = first.replace("K001", "K002").replace("k001", "k002");
  pair.set(uc, routes.replace("人 | 乙", "連携元 | 乙"));
  const stage = (docs.get(journey) ?? "").replace(
    "人 " + ref + " 甲・乙",
    "人：" + first + "（甲）<br>連携元：" + next + "（乙）",
  );
  pair.set(journey, stage);
  pair.set(
    map,
    (docs.get(map) ?? "").replace(ch, ch + "/K001・" + ch + "/K002"),
  );
  assert.deepEqual(inspectChannelLinks(pair), []);
  for (const broken of [
    stage.replace("（甲）", "（乙）").replace("（乙） |", "（甲） |"),
    stage.replace("人：", "連携元："),
    stage.replace("K002](", "K001]("),
  ]) {
    assert.ok(inspectChannelLinks(new Map(pair).set(journey, broken)).length);
  }
  const single = new Map(
    [...docs].map(([p, s]) => [
      p,
      s.replaceAll("甲・乙", "甲").replace(line.replace("甲", "乙"), ""),
    ]),
  );
  assert.deepEqual(inspectChannelLinks(single), []);
  single.set(map, single.get(map)?.replace("甲", "丙") ?? "");
  assert.ok(inspectChannelLinks(single).length > 0);
});
