/**
 * @packageDocumentation
 * @responsibility 正式な定義から求めた画面遷移と Message の一覧が、人が定義書と実画面で確かめた行き先・段・確認と一致し、行けない表示・場面の中の変化へ線を引かないことを確かめる。件数は、この製品の期待として試験だけに置く。
 * @trace ERB-IT-051
 * @level IT
 * @scope 画面遷移・Message の一覧
 * @boundary メモリ内。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { flowBook } from "../../../src/build/flow.ts";
import { usageOf } from "../../../src/registry/usage.ts";
import { load, product } from "../../support/official.ts";

const { logical } = await load("generator/design"),
  { strings } = await load("@product/strings"),
  book = flowBook(
    product,
    logical.definitions,
    usageOf(product, logical.definitions),
    strings,
  ),
  flow = (id: string) => {
    const f = book.flows.find((x) => x.id === id);
    assert.ok(f, id);
    return f;
  },
  ui = flow("UI-000021"),
  screen = flow("SCR-000021"),
  git = "Workbench.SourceControl",
  sceneOf = (id: string) =>
    [ui, screen].flatMap((f) => f.scenes).find((s) => s.id === id),
  labelOf = (id: string) => sceneOf(id)?.label ?? id,
  at = (width: string) => screen.moves.filter((m) => m.widths.includes(width)),
  route = (m: (typeof screen.moves)[number]) =>
    `${labelOf(m.from)}→${labelOf(m.to)}`;
/** 場面が属する主表示。 */
const mainOf = (id: string): string => {
  for (let s = sceneOf(id); s; s = s.up ? sceneOf(s.up) : undefined)
    if (s.kind === "main") return s.label;
  return "";
};

test("機能と管理の入口は、広い幅と狭い幅で同じ行き先を頼み、画面を置いた機能だけを遷移として示す", () => {
  const keys = (width: string) =>
      new Set(
        ui.moves
          .filter((m) => m.widths.includes(width))
          .flatMap((m) => m.args ?? [])
          .flatMap((x) => /^moveTo\("(\w+)"\)$/.exec(x)?.[1] ?? []),
      ),
    functions = "summary road topics meet files git users settings"
      .split(" ")
      .sort(),
    // 使用先の欄から開く管理と、画面のない行き先から戻る所。
    managed = ["repositories", "workspaces", "start"];
  for (const w of ["wide", "narrow"])
    assert.deepEqual([...keys(w)].sort(), [...functions, ...managed].sort(), w);
  const placed = ui.moves.filter((m) => sceneOf(m.to)?.kind === "view");
  assert.deepEqual(
    [...new Set(placed.map((m) => m.to))],
    ["SCR-000021"],
    "画面を置いているのはソース管理だけ",
  );
  // 移すかどうかは置いた側が決めるので、確定にしない。
  assert.ok(
    placed.every(
      (m) =>
        m.grade === "outside" && /moveTo\("git"\)/.test(m.when.join() ?? ""),
    ),
  );
  // 置いていない機能は、入口だけがある理由とともに残す。
  const entries = ui.scenes.filter((s) => s.kind === "entry");
  assert.equal(
    entries.length,
    functions.length - 1 + managed.length,
    entries.map((s) => s.id).join(),
  );
  for (const s of entries) {
    assert.ok(
      ui.unresolved.some((x) => x.at === s.id && /入口だけ/.test(x.reason)),
      s.id,
    );
    assert.ok(
      ui.moves.filter((m) => m.to === s.id).every((m) => m.grade === "outside"),
      s.id,
    );
  }
});
test("5 つの主表示はどちらの幅でも切り替えられ、広い幅の並べ方は場面を増やさない", () => {
  const mains = [
    "作業ツリー",
    "変更レビュー",
    "コミット履歴",
    "サブモジュール",
    "除外パターン",
  ];
  for (const w of ["wide", "narrow"]) {
    const list = at(w).filter((m) => m.kind === "switch");
    assert.deepEqual(
      list.map((m) => labelOf(m.to)),
      mains,
      w,
    );
    assert.ok(list.every((m) => m.grade === "confirmed"));
  }
  // 広い幅の段は、一つの場面の中の並べ方。
  assert.deepEqual(
    screen.scenes.filter(
      (s) => s.kind === "stage" && s.widths.includes("wide"),
    ),
    [],
  );
  assert.ok(
    screen.arrangements.some((a) => a.widths.includes("wide") && a.count > 1),
  );
});
test("狭い幅の段と、一段ずつ戻る操作は、直接移る操作と分ける", () => {
  const stages = screen.scenes.filter((s) => s.kind === "stage"),
    count = (main: string) =>
      stages.filter((s) => mainOf(s.id) === main).length;
  assert.deepEqual(
    [
      "作業ツリー",
      "変更レビュー",
      "コミット履歴",
      "サブモジュール",
      "除外パターン",
    ].map(count),
    [2, 2, 3, 2, 2],
  );
  const backs = at("narrow").filter((m) => m.kind === "back");
  assert.deepEqual(
    backs.map((m) => `${mainOf(m.from)}：${route(m)}`).sort(),
    [
      "作業ツリー：詳細→一覧",
      "変更レビュー：詳細→一覧",
      "コミット履歴：変更ファイル→履歴",
      "コミット履歴：差分→変更ファイル",
      "サブモジュール：詳細→一覧",
      "除外パターン：詳細→一覧",
    ].sort(),
  );
  // 名前の似た操作でも、直接移るものは戻る操作にしない。
  const direct = at("narrow").filter((m) => m.kind === "go");
  for (const word of ["作業ツリーへ", "一覧で表示"])
    assert.ok(
      direct.some((m) => m.by.label.includes(word)),
      word,
    );
  // 追加は、呼び出し側が反映を認めたときだけ一覧へ進む。
  const added = direct.filter((m) => m.by.label === "追加");
  assert.equal(added.length, 1);
  assert.match(added[0]?.when.join() ?? "", /execute/);
});
test("移動の両端は一覧にある場面で、主表示へは最初に見える段へ着く", () => {
  const known = new Set([
    ...ui.scenes.map((s) => s.id),
    ...screen.scenes.map((s) => s.id),
    "origin",
  ]);
  for (const f of [ui, screen])
    for (const m of f.moves) {
      assert.ok(known.has(m.from), m.from);
      assert.ok(known.has(m.to), m.to);
      assert.notEqual(m.from, m.to, route(m));
    }
  // 段を持つ主表示へは、最初に見える段へ着く。
  for (const m of at("narrow").filter((x) => x.kind === "switch"))
    assert.match(labelOf(m.lands[0] ?? ""), /^(?:一覧|履歴)$/, route(m));
});
test("確認と通知は、発行・表示場所・応答・続きまでつながる", () => {
  const [refused, ...rest] = book.messages,
    unlink = rest.at(-1),
    kinds = rest.slice(0, -1).map((m) => m.kind.slice(git.length + 1));
  // 共通枠の移動を断られた通知は、画面に依存せず、共通枠が持つ。
  assert.deepEqual(
    [refused?.kind, refused?.owner, refused?.modal, refused?.places.length],
    ["Workbench.MoveRefused", "UI-000021", false, 1],
  );
  assert.deepEqual(
    [unlink?.kind, unlink?.owner, unlink?.modal],
    ["Workbench.Profile.Unlink", "SCR-000034", true],
  );
  assert.deepEqual(kinds, [
    "DiscardDraft",
    "LeaveWithUnsavedChanges",
    "DeleteRule",
    "DiscardChanges",
    "UnstageWithLoss",
    "ReplaceStagedChanges",
    "RecheckCommit",
    "PushCompleted",
  ]);
  for (const m of rest) {
    const done = m.kind.endsWith("PushCompleted"),
      shown = [ui, screen]
        .flatMap((f) => f.moves)
        .filter((x) => x.to === m.kind);
    if (m !== unlink) assert.equal(m.owner, "SCR-000021");
    assert.match(m.key, /^K\d{3}$/);
    assert.ok(m.strings.length, m.kind);
    if (done) {
      assert.deepEqual(
        m.places.map((p) => [p.view, p.common]),
        [["UI-000021", true]],
        "画面を離れた後も届く位置",
      );
      assert.equal(m.modal, false);
      assert.equal(shown.length, 0, "通知へは移らない");
      continue;
    }
    assert.equal(m.modal, true);
    assert.ok(shown.length, m.kind);
    const answers = [ui, screen]
      .flatMap((f) => f.moves)
      .filter((x) => x.from === m.kind);
    assert.deepEqual(
      [...new Set(answers.flatMap((x) => x.answer ?? []))].sort(),
      ["cancel", "confirm"],
      m.kind,
    );
    // 二度押しを防ぐ条件は、行き先を分けない。閉じることは確定で、内部の判定は操作できる条件に置く。
    // 離れることへの同意だけは、ほかにも未保存の画面があれば次の確認へ進むため、条件付きになる。
    const onward = (y: (typeof answers)[number]) =>
      m.kind.endsWith(".LeaveWithUnsavedChanges") && y.answer === "confirm";
    for (const x of answers.filter((y) => y.to === "origin"))
      assert.equal(
        x.grade,
        onward(x) ? "conditional" : "confirmed",
        `${m.kind} ${x.by.label}`,
      );
    // 取消は、元の場面へ戻るだけで、外へ何も頼まない。
    for (const x of answers.filter((y) => y.answer === "cancel"))
      assert.equal(x.to, "origin", m.kind);
  }
});
test("失う内容のないステージ・解除は、確認を通らず、そのまま頼む", () => {
  for (const [name, kind] of [
    ["＋ ステージ", "ReplaceStagedChanges"],
    ["− ステージ解除", "UnstageWithLoss"],
  ] as const) {
    const list = screen.moves.filter(
        (m) => m.by.label.trim() === name && m.widths.includes("wide"),
      ),
      [ask] = list.filter((m) => m.kind === "ask"),
      [issue] = list.filter((m) => m.kind === "issue");
    assert.equal(list.length, 2, name);
    assert.ok(ask && issue, name);
    assert.equal(issue.to, `${git}.${kind}`);
    // 二つは、最後の条件（ステージだけの編集があるか）の成り立つ側と、成り立たない側。
    const [yes = [], no = []] = [issue.when[0], ask.when[0]];
    assert.deepEqual(
      no,
      [...yes.slice(0, -1), `「${yes.at(-1)}」でない`],
      name,
    );
  }
});
test("未保存の確認は、離れる操作のすべてから、続きの行き先まで示す", () => {
  const leave = `${git}.LeaveWithUnsavedChanges`,
    into = ui.moves.filter((m) => m.to === leave),
    after = ui.moves.filter((m) => m.from === leave);
  // 機能・管理の移動、使用先の変更、実行を開く操作、ログアウト。
  for (const from of [
    "サマリー",
    "計画と作業",
    "ユーザー管理",
    "リポジトリを管理",
    "repositories の一件",
    "workspaces の一件",
    "ログアウト",
  ])
    assert.ok(
      into.some((m) => m.by.label.includes(from)),
      from,
    );
  // 重ねて開くだけの操作は、確かめない。
  assert.ok(!into.some((m) => /profile|閉じる/.test(m.by.label)));
  assert.ok(
    into.some((m) => labelOf(m.from) === "実行モニター"),
    "実行モニター",
  );
  assert.ok(
    into.every((m) => m.when.length),
    "入力がある間だけ",
  );
  const next = after.filter((m) => m.kind === "ask").map((m) => m.to);
  assert.deepEqual([...new Set(next)].map((x) => x.split("⇢")[1]).sort(), [
    "changeTarget",
    "moveTo",
    "openSource",
    "openTarget",
    "resume",
    "signOut",
  ]);
});
test("実行モニターの 2 つの見せ方は一つの場面にまとめ、名前だけの一覧は入口として畳む", () => {
  const over = ui.scenes.filter((s) => s.kind === "overlay");
  assert.deepEqual(
    over.map((s) => s.label),
    ["プロフィール", "実行モニター"],
  );
  assert.equal(ui.merged.length, 1);
  assert.match(ui.merged[0]?.reason ?? "", /同じ配置/);
  // 狭い幅の機能の一覧は、行き先を残したまま入口にする。
  assert.ok(
    ui.moves.some((m) => m.through?.label === "機能" && m.to === "SCR-000021"),
  );
});
test("入口・利用開始・通常の画面は別々の場面で、外が決める本人と作業先の変更へ、画面どうしの線を引かない", () => {
  assert.deepEqual(
    ui.scenes.filter((s) => s.kind === "view").map((s) => [s.id, s.up]),
    [
      ["UI-000021", undefined],
      ["SCR-000022", "UI-000021"],
      ["SCR-000023", "UI-000021"],
      ["SCR-000021", "UI-000021"],
    ],
  );
  // ログイン・使用先の決定・ログアウトの後にどの画面になるかは、外が決める。
  const into = (id: string) => ui.moves.filter((m) => m.to === id);
  assert.deepEqual([into("SCR-000022"), into("SCR-000023")], [[], []]);
  assert.ok(into("SCR-000021").every((m) => m.grade === "outside"));
  // プロフィールは、元の画面の上に重ねるだけで、閉じると元へ戻る。
  const profile = ui.scenes.find((s) => s.label === "プロフィール")?.id;
  assert.ok(profile);
  assert.ok(into(profile).every((m) => m.kind === "open"));
  const out = ui.moves.filter(
    (m) => m.from === profile && /^(?:close|cancel)$/.test(m.kind),
  );
  assert.ok(out.length);
  assert.ok(out.every((m) => m.to === "origin" && m.grade === "confirmed"));
});
