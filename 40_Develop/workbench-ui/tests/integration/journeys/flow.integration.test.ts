/**
 * @packageDocumentation
 * @responsibility 正式な定義から求めた画面遷移と Message の一覧が、人が定義書と実画面で確かめた行き先・段・確認と一致し、行けない表示・場面の中の変化へ線を引かないことを確かめる。件数は、この製品の期待として試験だけに置く。
 * @trace ERB-IT-051
 * @level IT
 * @scope 画面遷移・Message の一覧
 * @boundary メモリ内。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { flowBook } from "../../../../design-system-builder/src/build/flow.ts";
import { usageOf } from "../../../../design-system-builder/src/registry/usage.ts";
import {
  definitionsRoot,
  load,
  product,
} from "../../../../design-system-builder/tests/support/official.ts";
import {
  childScreens,
  innerScreens,
  placedScreens,
  recoveryScreens,
} from "../../ui/support/usage.ts";

const { logical } = await load("generator/design"),
  { strings } = await load("@product/strings"),
  book = flowBook({
    product,
    definitions: logical.definitions,
    usage: usageOf(product, logical.definitions),
    strings,
  }),
  flow = (id: string) => {
    const f = book.flows.find((x) => x.id === id);
    assert.ok(f, id);
    return f;
  },
  ui = flow("UI-000021"),
  screen = flow("SCR-000021"),
  git = "Workbench.SourceControl",
  sceneOf = (id: string) =>
    book.flows.flatMap((f) => f.scenes).find((s) => s.id === id),
  labelOf = (id: string) => sceneOf(id)?.label ?? id,
  at = (width: "wide" | "narrow") =>
    screen.moves.filter((m) => m.widths.includes(width)),
  route = (m: (typeof screen.moves)[number]) =>
    `${labelOf(m.from)}→${labelOf(m.to)}`,
  /** 画面の中の操作から、共通枠での続きとして着く画面。 */
  relays = book.flows.flatMap((f) =>
    f.moves.flatMap((m) =>
      (m.relay ?? []).map((r) => ({
        view: f.id,
        event: m.to.slice(f.id.length + 1),
        grade: r.grade,
        to: /^(?:SCR|UI)-\d+/.exec(r.to)?.[0] ?? r.to,
      })),
    ),
  );
/** 長い条件や値に付けた「〔式N〕」を、元の文へ戻す。 */
const whole = (text: string): string =>
  text.replace(/〔式(\d+)〕/g, (_, n: string) =>
    whole(book.parts[n] ?? "〔不明〕"),
  );
/** 場面が属する主表示。 */
const mainOf = (id: string): string => {
  for (let s = sceneOf(id); s; s = s.up ? sceneOf(s.up) : undefined)
    if (s.kind === "main") return s.label;
  return "";
};
const mains = [
  "作業ツリー",
  "変更レビュー",
  "コミット履歴",
  "サブモジュール",
  "除外パターン",
];

test("機能と管理の入口は、広い幅と狭い幅で同じ行き先を頼み、画面を置いた機能だけを遷移として示す", () => {
  const byName = new Map(placedScreens),
    direct = [...byName].filter(([, name]) => !innerScreens[name]),
    // 内容のない行き先から戻る所は、組み込む側が渡す番号で決まる。
    entry = (width: "wide" | "narrow") =>
      ui.moves.filter(
        (m) =>
          m.widths.includes(width) &&
          m.args?.some((x) => /^moveTo\("\w+"\)$/.test(x)),
      );
  for (const w of ["wide", "narrow"] as const) {
    const list = entry(w);
    assert.deepEqual(
      [...new Set(list.map((m) => m.to))].sort(),
      direct
        // 本人のデータは、プロフィールの中から開く。
        .filter(([, name]) => name !== "personal")
        .map(([id]) => id)
        .sort(),
      w,
    );
    // 移すかどうかは置いた側が決めるので、確定にしない。未保存の入力は、どの移動でも先に確かめる。
    for (const m of list) {
      assert.deepEqual(m.args, [`moveTo("${byName.get(m.to)}")`]);
      assert.deepEqual([m.grade, m.guarded], ["outside", true], m.to);
      assert.ok(
        m.when.every((x) =>
          x.includes(`要求 moveTo("${byName.get(m.to)}") が受け入れられる`),
        ),
        JSON.stringify(m.when),
      );
    }
  }
  assert.ok(
    relays.some((r) => r.view === "SCR-000034" && r.to === "SCR-000049"),
    "本人のデータ",
  );
  // 画面の中の操作から移る画面は、その画面が渡す通知の行き先として示す。
  for (const [name, [view, event]] of Object.entries(innerScreens))
    assert.ok(
      relays.some(
        (r) =>
          r.view === view &&
          (r.event === event || r.event === `${event} "${name}"`) &&
          byName.get(r.to) === name,
      ),
      name,
    );
});
test("どの画面も、UI の中のどこかの操作から着くことができ、行き先の種類ごとに線が分かれる", () => {
  const reached = new Set([
    ...ui.moves.map((m) => m.to),
    ...relays.map((r) => r.to),
  ]);
  const kept = ["SCR-000034", ...childScreens.map(([id]) => id)];
  // ログインと再確立の段は、組み込む側が本人を確かめて替える。重ねて開く画面は、開く表示の中に置く。
  assert.deepEqual(
    ui.scenes
      .filter((s) => s.kind === "view" && s.id !== ui.id && !reached.has(s.id))
      .map((s) => s.id)
      .sort(),
    ["SCR-000022", "SCR-000023", ...kept, ...recoveryScreens].sort(),
  );
  for (const id of kept)
    assert.equal(sceneOf(sceneOf(id)?.up ?? "")?.kind, "overlay", id);
  // 画面の中の一つの操作は、渡す値の種類が合う続きだけへつながる。
  const compare = flow("SCR-000024").moves.filter((m) =>
    m.by.at.includes("/Compare/"),
  );
  assert.ok(compare.length);
  for (const m of compare)
    assert.deepEqual([...new Set(m.relay?.map((r) => r.to))], ["SCR-000042"]);
  // 行き先が実行時の値で決まる操作は、どれかの画面に決めず、何を頼むかを示す。
  const waiting = flow("SCR-000024").moves.find((m) =>
    m.by.at.includes("/WaitingItem"),
  );
  const ask = waiting?.relay?.find((r) => r.to === "UI-000021⇢moveTo");
  assert.equal(ask?.grade, "outside");
  assert.match(ask?.args?.join() ?? "", /pages\[/);
});
test("共通枠の移動は一つの規則を通り、未保存の入力を確かめる画面を、その規則に一度だけ示す", () => {
  const rule = ui.rules.find((r) => r.guard);
  assert.ok(rule);
  const views = rule.guard?.asks.map((x) => x.view) ?? [];
  assert.equal(new Set(views).size, views.length);
  for (const x of rule.guard?.asks ?? []) {
    const { owner } = book.messages.find((m) => m.kind === x.message) ?? {};
    assert.equal(owner, x.view);
    assert.ok(x.when.length, `${x.view} は入力がある間だけ確かめる`);
  }
  // 画面を替える・離れる要求は、どれも確かめてから出す。
  const leaving = /⇢(?:moveTo|signOut|changeTarget|openTarget|resume)$/,
    out = ui.moves.filter(
      (m) => leaving.test(m.to) || placedScreens.some(([id]) => id === m.to),
    );
  assert.ok(out.length);
  for (const m of out) assert.ok(m.guarded, `${m.by.label} → ${m.to}`);
  assert.ok(relays.filter((r) => /^SCR/.test(r.to)).length > 0);
  // 重ねて開くだけの操作と、閉じる操作は、確かめない。
  for (const m of ui.moves.filter((x) => /^(?:open|cancel)$/.test(x.kind)))
    assert.ok(!m.guarded, `${m.by.label} → ${m.to}`);
  // 続きは、移動の種類ごとに分かれる。
  assert.deepEqual(
    [
      ...new Set(
        rule.outcomes
          .filter((x) => x.kind === "ask")
          .map((x) => x.to.split("⇢")[1]),
      ),
    ].sort(),
    [
      "changeTarget",
      "moveTo",
      "openTarget",
      // 参照先のファイルをまだ取得していなければ、着く前に頼む。
      "readFile",
      // 手続きの画面へ対象を指して移るときは、その対象の内容を先に頼む。
      "readProcedure",
      "resume",
      "signOut",
    ],
  );
});
test("読めなかった所は、定義の外側に覚える二つの値だけで、場所と理由を示す", () => {
  assert.deepEqual(
    book.flows.flatMap((f) =>
      f.unresolved.map((x) => `${x.at} ${x.reason.split("。")[0]}`),
    ),
    [
      "UI-000021 refuse が、定義の外側の told を書き換える",
      "UI-000021 settle が、定義の外側の settled を書き換える",
    ],
  );
  assert.ok(
    book.flows.every((f) => f.moves.every((m) => m.grade !== "unresolved")),
  );
});
test("5 つの主表示はどちらの幅でも切り替えられ、キーでの切替も同じ移動の別の操作として示す", () => {
  for (const w of ["wide", "narrow"] as const) {
    const list = at(w).filter((m) => m.kind === "switch");
    assert.deepEqual(
      list.map((m) => labelOf(m.to)),
      mains,
      w,
    );
    for (const [i, m] of list.entries()) {
      assert.equal(m.grade, "certain");
      // 矢印は隣へ、端の先は反対の端へ移る。Home と End は、それぞれ端へ移る。
      const keys = new Set(m.also?.map((x) => x.value));
      assert.ok(m.also?.every((x) => x.cause === "Key"));
      assert.deepEqual(
        [...keys].sort(),
        [
          "ArrowLeft",
          "ArrowRight",
          ...(i === 0 ? ["Home"] : []),
          ...(i === mains.length - 1 ? ["End"] : []),
        ].sort(),
        `${w} ${labelOf(m.to)}`,
      );
    }
  }
  // 広い幅の段は、一つの場面の中の並べ方。
  assert.deepEqual(
    screen.scenes.filter(
      (s) => s.kind === "stage" && s.widths.includes("wide"),
    ),
    [],
  );
});
test("狭い幅の段と、一段ずつ戻る操作は、直接移る操作と分ける", () => {
  const stages = screen.scenes.filter((s) => s.kind === "stage"),
    count = (main: string) =>
      stages.filter((s) => mainOf(s.id) === main).length;
  assert.deepEqual(mains.map(count), [2, 2, 3, 2, 2]);
  const backs = at("narrow").filter((m) => m.kind === "back");
  assert.ok(backs.every((m) => m.grade === "certain"));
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
  assert.deepEqual(
    added.map((m) => m.grade),
    ["outside"],
  );
});
test("狭い幅で段を持つ画面は、どれも、詳細の段から一覧の段へ一段だけ戻る", () => {
  const sides = book.flows.flatMap((f) =>
    f.moves.filter((m) => m.kind === "back").map((m) => ({ id: f.id, m })),
  );
  assert.ok(new Set(sides.map((x) => x.id)).size > 5);
  for (const { id, m } of sides) {
    const up = sceneOf(m.from)?.up,
      order = (x: string) =>
        book.flows
          .flatMap((f) => f.scenes)
          .filter((s) => s.kind === "stage" && s.up === up)
          .findIndex((s) => s.id === x);
    assert.ok(order(m.to) >= 0, `${id} ${m.to}`);
    assert.equal(order(m.to), order(m.from) - 1, `${id} ${m.from}→${m.to}`);
  }
});
test("移動の両端は一覧にある場面で、主表示へは最初に見える段へ着く", () => {
  const known = new Set([
    ...book.flows.flatMap((f) => f.scenes.map((s) => s.id)),
    "origin",
  ]);
  for (const f of book.flows)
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
  const [refused, ...all] = book.messages,
    unlink = all.find((m) => m.owner === "SCR-000034"),
    rest = all.filter((m) => m.owner === "SCR-000021");
  // 共通枠の移動を断られた通知は、画面に依存せず、共通枠が持つ。
  assert.deepEqual(
    [refused?.kind, refused?.owner, refused?.modal, refused?.places.length],
    ["Workbench.MoveRefused", "UI-000021", false, 1],
  );
  assert.deepEqual(
    [unlink?.kind, unlink?.owner, unlink?.modal],
    ["Workbench.Profile.Unlink", "SCR-000034", true],
  );
  assert.deepEqual(
    rest.map((m) => m.kind.slice(git.length + 1)),
    [
      "DiscardDraft",
      "LeaveWithUnsavedChanges",
      "DeleteRule",
      "DiscardChanges",
      "UnstageWithLoss",
      "ReplaceStagedChanges",
      "RecheckCommit",
      "RemoveChild",
      "PushCompleted",
    ],
  );
  const issued = new Set([
      ...book.flows.flatMap((f) => [
        ...f.moves.map((m) => m.to),
        ...f.rules.flatMap((r) => [
          ...r.outcomes.map((x) => x.to),
          ...(r.guard?.asks.map((x) => x.message) ?? []),
        ]),
      ]),
    ]),
    answers = book.flows.flatMap((f) => f.moves);
  for (const m of book.messages) {
    assert.match(m.key, /^K\d{3}$/);
    // 移れなかった理由は、断った側が文として渡す。
    if (m === refused)
      assert.deepEqual(
        m.args.map((x) => x.name),
        ["scope", "text"],
      );
    else assert.ok(m.strings.length, m.kind);
    if (!m.modal) {
      assert.ok(!issued.has(m.kind), "通知へは移らない");
      continue;
    }
    assert.ok(issued.has(m.kind), `${m.kind} を出す操作`);
    const own = answers.filter((x) => x.from === m.kind);
    assert.deepEqual(
      [...new Set(own.flatMap((x) => x.answer ?? []))].sort(),
      ["cancel", "confirm"],
      m.kind,
    );
    // 取消は、元の場面へ戻るだけで、外へ何も頼まない。離れる前の確認だけは、離れないことを置いた側へ答える。
    for (const x of own.filter((y) => y.answer === "cancel"))
      if (x.to !== "origin")
        assert.match(x.to, /⇢decideLeave$/, `${m.kind} ${x.to}`);
      else assert.equal(x.grade, "certain", `${m.kind} ${x.by.label}`);
  }
  assert.deepEqual(
    rest.at(-1)?.places.map((p) => [p.view, p.common]),
    [["UI-000021", true]],
    "画面を離れた後も届く位置",
  );
});
test("確認に同意した後は、確認を出したときの内容で、対象が変わっていないときだけ頼む", () => {
  for (const [kind, request] of [
    ["DiscardChanges", '{action:"discard"'],
    ["UnstageWithLoss", '{action:"unstage"'],
    ["ReplaceStagedChanges", '{action:"stage"'],
    ["RecheckCommit", '{action:"commit"'],
  ] as const) {
    const list = screen.moves.filter(
      (m) => m.from === `${git}.${kind}` && m.to === "SCR-000021⇢execute",
    );
    assert.ok(list.length, kind);
    for (const m of list) {
      assert.equal(m.answer, "confirm");
      assert.ok(m.args?.[0]?.startsWith(request), `${kind} ${m.args}`);
      assert.ok(
        whole(m.args?.[0] ?? "").includes("（頼んだとき）"),
        "確認を出したときの内容",
      );
      assert.ok(
        m.need.includes("request.args.revision が model.revision"),
        `${kind} ${m.need}`,
      );
    }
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
test("トピックと宿題の切替は、もう一方を選んだときだけ頼み、見せている側の押し直しでは何も頼まない", async () => {
  for (const [id, own, other] of [
    ["SCR-000026", "topics", "homework"],
    ["SCR-000027", "homework", "topics"],
  ] as const) {
    const { default: screen } = await import(
        pathToFileURL(join(definitionsRoot, id, "definition.ts")).href
      ),
      sent: string[] = [],
      change = (to: string) =>
        screen.methods.changeView.run(
          { switchTo: (x: string) => sent.push(x) },
          to,
        );
    change(own);
    assert.deepEqual(sent, [], id);
    change(other);
    assert.deepEqual(sent, [other], id);
    const asks = flow(id).moves.filter((m) =>
      m.by.at.startsWith(`${id}/Views/`),
    );
    assert.deepEqual(
      asks.map((m) => [m.by.at, m.to]),
      [[`${id}/Views/Item#"${other}"`, `${id}→switchTo "${other}"`]],
    );
    // 行き先は、先に読むキーの操作ではなく、押すタブの名前で示す。
    const [ask] = asks;
    assert.equal(
      flow(id).scenes.find((x) => x.id === ask?.to)?.label,
      ask?.by.label,
      id,
    );
  }
});
test("実行モニターの 2 つの見せ方は一つの場面にまとめ、名前だけの一覧は入口として畳む", () => {
  const over = ui.scenes.filter((s) => s.kind === "overlay");
  assert.deepEqual(
    over.map((s) => s.label).sort(),
    [
      ...childScreens.map(([, label]) => label),
      // 作業領域の記録を取得するまでの、同じ題の表示。
      "作業領域をマージ",
      "プロフィール",
      "実行モニター",
    ].sort(),
  );
  assert.equal(ui.merged.length, 1);
  assert.match(ui.merged[0]?.reason ?? "", /同じ配置/);
  // 狭い幅の機能の一覧は、行き先を残したまま入口にする。
  assert.ok(
    ui.moves.some((m) => m.through?.label === "機能" && m.to === "SCR-000021"),
  );
});
test("入口・利用開始・通常の画面は別々の場面で、外が決める本人と作業先の変更へ、画面どうしの線を引かない", () => {
  const within = new Map(
    ui.scenes.filter((s) => s.kind === "view").map((s) => [s.id, s.up]),
  );
  for (const id of [
    "SCR-000022",
    "SCR-000023",
    ...placedScreens.map(([x]) => x),
    ...recoveryScreens,
  ])
    assert.equal(within.get(id), "UI-000021", id);
  assert.equal(
    within.size,
    // UI 自身・ログイン・利用開始・プロフィールを加える。
    4 + placedScreens.length + recoveryScreens.length + childScreens.length,
  );
  // ログイン・使用先の決定・ログアウトの後にどの画面になるかは、外が決める。
  const into = (id: string) => ui.moves.filter((m) => m.to === id);
  assert.deepEqual(into("SCR-000022"), []);
  assert.deepEqual(into("SCR-000023"), []);
  // プロフィールは、元の画面の上に重ねるだけで、閉じると元へ戻る。
  const profile = ui.scenes.find((s) => s.label === "プロフィール")?.id;
  assert.ok(profile);
  assert.ok(into(profile).length);
  assert.ok(into(profile).every((m) => m.kind === "open"));
  const out = ui.moves.filter(
    (m) => m.from === profile && /^(?:close|cancel)$/.test(m.kind),
  );
  assert.ok(out.length);
  assert.ok(out.every((m) => m.to === "origin" && m.grade === "certain"));
});
