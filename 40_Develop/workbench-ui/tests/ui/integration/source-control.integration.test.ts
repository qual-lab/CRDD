/**
 * @packageDocumentation
 * @responsibility 正式なソース管理の画面の処理を、見本（sample.json）の応答例と組み合わせて動かし、対象の版の照合・要求の失敗・隠れた選択で、利用者の入力と選択を失わず、確認した対象だけを要求することを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope SCR-000021 の算出値・処理と、応答例
 * @boundary 純粋計算。ブラウザー・Git・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import {
  holds,
  nextOf,
  sameArgs,
} from "../../../../design-system-builder/src/contracts/sample.ts";
import {
  context,
  entriesOf,
  load,
  product,
  said,
  text,
  type Free,
  wiredOf,
} from "../../../../design-system-builder/tests/support/official.ts";

const { behave } = await load("renderers/web/behave"),
  { dir } = product.screens.find((x) => x.id === "SCR-000021"),
  read = (file: string): Promise<Free> => import(pathToFileURL(file).href),
  { default: screen } = await read(join(dir, "definition.ts")),
  { made } = await read(join(context.work, "samples/SCR-000021.ts")),
  accepted = made.preview.cases.受け付ける,
  sample = (data: string): Free => made.options.表示データ[data].model;
/** 見本に書いた応答例から、今の値に当てはまるものを引く。例がなければ、試験の不足として止める。 */
const replied = (event: string, model: Free, args: Free[]): Free => {
  const found = [
    ...(accepted[event] ?? []),
    ...(made.preview.responses[event] ?? []),
  ].find(
    (x: Free) =>
      (!x.args || sameArgs(x.args, args)) &&
      (!x.from || holds(x.from, { model })),
  );
  if (!found) throw Error(`応答例がない ${event} ${JSON.stringify(args)}`);
  return found;
};
const wired = await wiredOf(screen, "Workbench.SourceControl"),
  { methods } = wired,
  /** 関数で書いた算出値。宣言式で書いた値を処理が読んだら、試験の不足として止める。 */
  getters = Object.fromEntries(
    entriesOf(wired.getters).map(([k, get]) => [
      k,
      typeof get === "function"
        ? get
        : () => {
            throw Error(`宣言式の値 ${k}`);
          },
    ]),
  );
/** 画面を一つ開く。state は内部の状態、sent は外へ出した要求、focus は焦点の依頼。 */
function opened(data = "standard", more: Free = {}) {
  const world: Free = {
      model: sample(data),
      narrow: false,
      workspace: { id: "wsp", name: "ui-perf" },
      notice: { n: 0, text: "" },
      initialView: "tree",
      ...more,
    },
    sent: Free[] = [],
    decided: [string, boolean][] = [],
    focus: Free[] = [],
    state: Free = { request: undefined };
  for (const [k, p] of entriesOf(screen.properties))
    if (p.state) state[k] = p.initial ? p.initial(world) : p.default;
  /** 見本に例のない応答を、試験が決める。渡した関数は次の表示データを返し、返さなければ失敗の答えになる。 */
  let owner: ((model: Free) => Free) | undefined;
  const place = (name: string) => ({
    focus: (at?: number) => {
      focus.push([name, at]);
      return true;
    },
  });
  /** 応答例の変更を、今の値へ加える。 */
  const advance = (set: Free, arg: Free) => {
    if (set?.model) world.model = nextOf(world.model, set.model, [arg]);
  };
  const shown = (later: (() => void)[] = []) =>
    behave(
      { getters, methods },
      { ...world, ...state },
      {
        ...Object.fromEntries(
          Object.keys(state).map((k) => [
            `set${k[0]?.toUpperCase()}${k.slice(1)}`,
            (v: Free) => {
              state[k] = typeof v === "function" ? v(state[k]) : v;
            },
          ]),
        ),
        ask: wired.ask((next) => {
          state.request = next;
        }),
        execute: (command: Free) => {
          sent.push(command);
          if (owner) {
            const next = owner(world.model);
            if (next) world.model = next;
            return !!next;
          }
          const { returns, set } = replied("execute", world.model, [command]);
          advance(set, command);
          return returns;
        },
        operate: (to: Free) => {
          sent.push(to);
          const { returns, set } = replied("operate", world.model, [to]);
          advance(set, to);
          return returns;
        },
        open: () => undefined,
        inquire: (about: Free) =>
          owner ? undefined : replied("inquire", world.model, [about]).returns,
        decideLeave: (turn: string, go: boolean) => decided.push([turn, go]),
        children: {
          UnstagedList: place("UnstagedList"),
          StagedList: place("StagedList"),
          RuleList: place("RuleList"),
          StatusArea: place("StatusArea"),
        },
        afterUpdate: (run: () => void) => later.push(run),
      },
    );
  return {
    world,
    state,
    sent,
    decided,
    focus,
    get: (name: string) => shown()[name],
    act: (name: string, ...args: Free[]) => {
      const later: (() => void)[] = [];
      shown(later)[name](...args);
      for (const run of later) run();
    },
    answer: (by?: (model: Free) => Free) => {
      owner = by;
    },
  };
}
/** 画面が出している確認へ答える。確認は、答えた後も同じものを渡せるように返す。 */
const replying = (s: Free, answer: "confirm" | "cancel", to?: Free) => {
  const { request } = s.state;
  s.act("settle", { ...(to ?? request), answer });
  return to ?? request;
};
const plain = { ctrlKey: false, metaKey: false, shiftKey: false },
  paths = (files: Free[]) => files.map((f) => f.path);
/** 下書きを書き、確認済みの状態から確定を求める。 */
const drafted = (s: Free, text = "見出し") => {
  s.act("openCommit", true);
  s.act("writeMessage", text);
};
test("検索で隠れた選択は、残したまま操作の対象から外し、検索を外すと戻る", () => {
  const s = opened(),
    [a, b] = paths(s.world.model.changes);
  s.act("chooseFile", "changes", a, plain);
  s.act("chooseFile", "changes", b, { ...plain, ctrlKey: true });
  s.act("search", "tree", b);
  assert.deepEqual(paths(s.get("selectedFiles")), [b]);
  assert.deepEqual([...s.get("picked").ids].sort(), [a, b].sort());
  s.act("handleFiles", "changes", "stage");
  // 一部だけステージ済みのファイルは、失う内容があるため確認する。対象は見えているものだけ。
  assert.deepEqual(s.state.request.args.paths, [b]);
  assert.deepEqual(s.sent, []);
  replying(s, "cancel");
  s.act("search", "tree", "");
  assert.deepEqual(paths(s.get("selectedFiles")).sort(), [a, b].sort());
  // すべて隠れているときは、何も要求しない。
  s.act("search", "tree", "一致しない語");
  s.act("handleFiles", "changes", "stage");
  assert.deepEqual([s.sent, s.state.request], [[], undefined]);
});
test("改行を含むパスを選んでも、同じ文字を含む別のファイルを対象にしない", () => {
  const s = opened(),
    { model } = s.world,
    named = ["a", "b", "a\nb"].map((path) => ({ ...model.changes[0], path }));
  s.world.model = { ...model, index: [], changes: named, review: named };
  s.act("chooseFile", "changes", "a\nb", plain);
  assert.deepEqual(paths(s.get("selectedFiles")), ["a\nb"]);
  s.act("handleFiles", "changes", "discard");
  assert.deepEqual(s.state.request.args.paths, ["a\nb"]);
  s.state.chosenReviews = { group: "review", ids: ["a\nb"] };
  assert.deepEqual(paths(s.get("reviewFiles")), ["a\nb"]);
});
test("コミットの対象は、選択ではなくステージ済みの全体になる", () => {
  const s = opened(),
    whole = paths(s.world.model.index);
  s.act("chooseFile", "index", whole[0], plain);
  assert.ok(whole.length > 1);
  assert.deepEqual(s.get("stagedPaths"), whole);
  drafted(s);
  s.act("requestCommit");
  assert.deepEqual(s.sent, [
    { action: "commit", message: "見出し", revision: 1 },
  ]);
  assert.deepEqual(paths(s.world.model.history[0].files), whole);
  assert.deepEqual(
    [s.state.draft, s.state.composing, said(s.state.result)],
    ["", false, "コミットしました"],
  );
});
test("下書きの後に対象が変わると再確認し、その間にさらに変わると確定できない", () => {
  const s = opened();
  drafted(s);
  /** 別の操作で、ステージ済みが一つ外れ、版が進む。 */
  const advance = () => {
    const { model } = s.world;
    s.world.model = {
      ...model,
      revision: model.revision + 1,
      index: model.index.slice(1),
    };
  };
  advance();
  s.act("requestCommit");
  assert.deepEqual(
    [s.sent, s.state.request.kind],
    [[], "Workbench.SourceControl.RecheckCommit"],
  );
  advance();
  assert.equal(s.get("lapsed"), true);
  replying(s, "confirm");
  assert.deepEqual([s.sent, s.state.draft], [[], "見出し"]);
  replying(s, "cancel");
  assert.deepEqual([s.state.request, s.state.draft], [undefined, "見出し"]);
  s.act("requestCommit");
  s.answer((model) => model);
  replying(s, "confirm");
  assert.deepEqual(
    s.sent.map((x: Free) => x.revision),
    [3],
  );
  // 取得中・取得不能の間は、確認した版が同じでも確定しない。
  const t = opened();
  drafted(t);
  t.world.model = { ...t.world.model, revision: 2 };
  t.act("requestCommit");
  t.world.model = { ...t.world.model, status: "loading" };
  replying(t, "confirm");
  assert.deepEqual(t.sent, []);
});
test("確定の要求が版の違いで拒まれると、成功とせず、下書き・選択・対象を残す", () => {
  const s = opened();
  drafted(s);
  const before = structuredClone(s.state),
    model = s.world.model;
  // 画面が確かめた後、要求が届くまでの間に対象が変わった場合。受ける側が版を照合できるよう、確かめた版を渡す。
  s.answer(() => undefined);
  s.act("requestCommit");
  assert.deepEqual(said(s.state), {
    ...before,
    result:
      "反映を確認できませんでした。入力は残しています。更新して確かめてください。",
  });
  assert.equal(s.world.model, model);
  assert.equal(s.sent[0].revision, model.revision);
  // 同じ下書きで、もう一度求められる。
  s.answer();
  s.act("requestCommit");
  assert.deepEqual([s.sent.length, s.state.draft], [2, ""]);
});
test("失う内容のある操作は確認し、取り消すと要求せず、続けると一度だけ要求する", () => {
  const s = opened(),
    path = s.world.model.changes[0].path;
  s.act("chooseFile", "changes", path, plain);
  s.act("handleFiles", "changes", "discard");
  replying(s, "cancel");
  assert.deepEqual([s.sent, s.get("picked").ids], [[], [path]]);
  s.act("handleFiles", "changes", "discard");
  const asked = replying(s, "confirm");
  // 状態が替わる前に同じ答えが二度届いても、二度は動かさない。
  s.state.request = asked;
  replying(s, "confirm", asked);
  s.state.request = undefined;
  replying(s, "confirm", asked);
  // 受ける側が版を照合できるよう、確認した対象の版を渡す。
  assert.deepEqual(s.sent, [{ action: "discard", paths: [path], revision: 1 }]);
});
test("除外の追加は、追加できない理由・重複・要求の失敗で入力を残し、成功すると一覧へ移る", () => {
  const s = opened("standard", { initialView: "ignore" });
  s.act("openRule", true);
  for (const [text, reason] of [
    ["# メモ", /コメント/],
    ["!.git/", /再包含/],
    [s.world.model.ignore[0], /同じパターン/],
  ] as const) {
    // 重複は、画面が一覧から見つける。外からの断りがなくても止まる。
    s.answer(text === s.world.model.ignore[0] ? () => undefined : undefined);
    s.act("writeRule", text);
    assert.match(said(s.get("adding").error), reason);
    s.act("addRule");
  }
  assert.deepEqual(s.sent, []);
  s.answer();
  s.act("writeRule", "*.log");
  s.answer(() => undefined);
  s.act("addRule");
  assert.deepEqual(
    [s.state.pattern, s.state.writing, s.focus],
    ["*.log", true, []],
  );
  s.answer();
  s.act("addRule");
  assert.deepEqual([s.state.pattern, s.state.writing], ["", false]);
  assert.equal(s.world.model.ignore.at(-1), "*.log");
  assert.deepEqual(s.focus, [["RuleList", undefined]]);
  // 足した規則の分だけ、後に並ぶ標準の規則の行が下がる。
  s.act("writePath", ".env");
  s.act("judgePath");
  assert.match(said(s.state.judged), /\/\.env · CRDD標準 12 行目/);
});
test("サブモジュールは、取得しても現在の版を変えず、親の記録へ合わせると版だけが替わり、失うもののある子は外せない", () => {
  const s = opened("standard", { initialView: "subs" }),
    child = (name: string) =>
      s.world.model.subs.find((c: Free) => c.name === name);
  s.act("chooseChild", "markdown-renderer");
  const { head } = child("markdown-renderer");
  s.act("fetchChild");
  assert.deepEqual(
    [child("markdown-renderer").missing, child("markdown-renderer").head],
    [false, head],
  );
  s.act("chooseChild", "design-tokens");
  const { record } = child("design-tokens");
  assert.notEqual(child("design-tokens").head, record);
  s.act("alignChild");
  assert.equal(child("design-tokens").head, record);
  // 変更中の子は、理由を示し、確認も出さない。
  const dirty = s.world.model.subs.find((c: Free) => c.dirty);
  s.act("chooseChild", dirty.name);
  assert.match(said(s.get("removal")), /./);
  s.act("askRemoveChild");
  assert.equal(s.state.request, undefined);
});
test("送受信は、確かめた版を添えて一度だけ頼み、結果を待つ間は同じ相手へ頼まない", () => {
  const s = opened(),
    { head } = s.world.model.source;
  s.act("openExchange", "push");
  assert.deepEqual(s.sent, [], "開いただけでは頼まない");
  assert.equal(s.get("barrier"), undefined);
  s.act("runExchange");
  assert.deepEqual(s.sent, [{ do: "push", head }]);
  assert.equal(s.state.exchanging, undefined);
  s.act("openExchange", "push");
  assert.match(said(s.get("barrier")), /./);
  s.act("runExchange");
  assert.equal(s.sent.length, 1);
});
test("競合の取り込みは、印を直してステージし終えるまで完了できず、完了すると履歴へ加わる", () => {
  const s = opened("conflicted"),
    done = () => s.sent.filter((x: Free) => x.do === "completeMerge").length,
    { message } = s.world.model.merging,
    { history } = s.world.model;
  assert.ok(s.get("conflicts") > 1);
  const list = s.world.model.changes.filter((x: Free) => x.kind === "!");
  s.act("chooseFile", "changes", list[0].path, plain);
  assert.equal(s.get("unready"), true);
  s.act("handleFiles", "changes", "stage");
  s.act("handleFiles", "changes", "discard");
  s.act("completeMerge");
  assert.deepEqual([s.sent, s.state.request], [[], undefined]);
  // 外のエディターで直し、読み直す。
  s.act("refresh");
  assert.equal(s.get("marked"), 0);
  for (const { path } of list) {
    assert.equal(done(), 0);
    s.act("chooseFile", "changes", path, plain);
    s.act("handleFiles", "changes", "stage");
    s.act("completeMerge");
  }
  assert.deepEqual([done(), s.world.model.merging], [1, undefined]);
  // 取り込んだコミットも、前からあったコミットの上に並ぶ。
  assert.equal(s.world.model.history[0].title, message);
  assert.deepEqual(s.world.model.history.slice(-history.length), history);
});
test("離脱の確認は、消える入力を示して置いた側へ一度だけ答え、答えた時点では入力も判定も消さない", () => {
  const s = opened();
  assert.equal(s.get("unsaved")(), false);
  drafted(s);
  s.act("writeRule", "*.log");
  s.act("writePath", "node_modules/react/index.js");
  s.act("judgePath");
  assert.equal(s.get("unsaved")(), true);
  const kept = () => {
      const { request: _, ...rest } = s.state;
      return structuredClone(rest);
    },
    before = kept();
  s.act("confirmLeave", "1", "SignOut");
  assert.deepEqual(s.state.request.args, {
    turn: "1",
    purpose: "SignOut",
    draft: true,
    pattern: true,
  });
  replying(s, "cancel");
  assert.deepEqual(
    [s.decided, s.state.draft, s.state.pattern],
    [[["1", false]], "見出し", "*.log"],
  );
  s.act("confirmLeave", "2", "Move");
  const asked = replying(s, "confirm");
  replying(s, "confirm", asked);
  // 移れたかどうかは置いた側だけが知る。移れなかったときに失わないよう、画面は答えるだけで何も消さない。
  assert.deepEqual(
    [s.decided, kept()],
    [
      [
        ["1", false],
        ["2", true],
      ],
      before,
    ],
  );
  // 下書きだけの破棄は、その場で消し、置いた側へ答えない。追加中のパターンは残す。
  s.act("discardDraft");
  replying(s, "confirm");
  assert.deepEqual(
    [s.decided.length, s.state.draft, s.state.pattern],
    [2, "", "*.log"],
  );
});
test("選択・条件は本人と使用先ごとに覚え、入力・確認・検証の結果は作業領域が替わると初期値へ戻る", () => {
  // 覚える名前は、置く側が本人・使用先ごとに替える。前の対象の選択を持ち越さない。
  for (const name of [
    "chosen",
    "left",
    "multi",
    "terms",
    "arranged",
    "column",
    "origins",
    "chosenCommit",
    "chosenReviews",
    "batch",
    "chosenRule",
    "chosenChild",
    "childState",
  ])
    assert.equal(
      screen.properties[name].remember,
      "memoryId",
      `${name} を覚えない`,
    );
  // 入力と確認は覚えない。覚えると、破棄した入力が戻ってくる。
  for (const name of [
    "anchor",
    "draft",
    "base",
    "composing",
    "pattern",
    "refusal",
    "writing",
    "path",
    "judged",
    "exchanging",
    "result",
  ]) {
    assert.equal(screen.properties[name].remember, undefined, name);
    assert(
      screen.properties[name].resets?.includes("workspace.id"),
      `${name} が前の作業領域から残る`,
    );
  }
  // 待っている確認は、共通の処理が持つ。やめる条件だけを宣言する。
  assert.deepEqual(screen.asking.resets, ["workspace.id"]);
});
test("更新しても、選ぶ前に見ていた規則・子と、選んだ規則を替えない", () => {
  const s = opened("standard", { initialView: "ignore" }),
    first = s.world.model.ignore[0],
    /** 更新で、先頭に規則が加わる。 */
    grown = (model: Free) => ({
      ...model,
      ignore: ["新しい/", ...model.ignore],
    });
  s.answer(grown);
  s.act("refresh");
  assert.equal(s.get("rule").raw, first);
  // 同じ本文が二つあっても、別々の規則として選べる。
  s.world.model = { ...s.world.model, ignore: ["同じ", "同じ"] };
  const keys = s.get("ownRules").rules.map((r: Free) => r.key);
  assert.equal(new Set(keys).size, 2);
  s.act("chooseRule", keys[1]);
  assert.equal(s.get("rule").line, 3);
  const t = opened("standard", { initialView: "subs" }),
    { name } = t.get("child");
  t.answer((model) => ({ ...model, subs: [...model.subs].reverse() }));
  t.act("refresh");
  assert.equal(t.get("child").name, name);
});
test("版の違いで断られた操作は、確認の有無によらず、選択を残す", () => {
  const s = opened(),
    list = paths(s.world.model.changes),
    staged = paths(s.world.model.index),
    whole = list.findIndex((x) => !staged.includes(x));
  s.answer(() => undefined);
  // 一部だけステージ済みでないファイルは、確認せずに頼む。
  if (whole >= 0) {
    s.act("chooseFile", "changes", list[whole], plain);
    s.act("handleFiles", "changes", "stage");
    assert.equal(s.sent.at(-1).revision, s.world.model.revision);
    assert.deepEqual(s.get("picked").ids, [list[whole]]);
  }
  s.act("chooseFile", "index", paths(s.world.model.index)[0], plain);
  s.act("handleFiles", "index", "unstage");
  if (s.state.request) replying(s, "confirm");
  assert.equal(s.sent.at(-1).revision, s.world.model.revision);
  assert.match(said(s.state.result), /反映を確認できません/);
  assert.equal(s.get("picked").ids.length, 1);
});
test("狭い幅では、選び直し・押せない操作へ、前の戻り先を持ち越さない", () => {
  const s = opened("standard", { initialView: "log", narrow: true }),
    [first, second] = s.world.model.history;
  s.act("chooseCommit", first.id);
  assert.deepEqual([s.get("step"), s.state.origins.length], [1, 1]);
  // 広げて別のコミットを選んだら、狭めたときに前の段から始めない。
  s.world.narrow = false;
  s.act("chooseCommit", second.id);
  s.world.narrow = true;
  assert.deepEqual([s.get("step"), s.state.origins], [0, []]);
  // 変更のないコミットでも、説明へ進める。
  s.world.model = {
    ...s.world.model,
    history: [{ ...first, id: "空", files: [] }, ...s.world.model.history],
  };
  s.act("chooseCommit", "空");
  s.act("advance", { from: "onward" });
  assert.deepEqual([s.get("step"), s.get("current").id], [2, "空"]);
});
test("表示を移って戻ると、その表示の選択と見せ方に戻り、範囲選択の起点は引き継がない", () => {
  const s = opened(),
    list = paths(s.world.model.changes);
  s.act("chooseFile", "changes", list[1], plain);
  s.act("arrange", "Second");
  s.act("switchView", "log");
  assert.equal(s.get("display"), "Both");
  s.act("switchView", "tree");
  assert.deepEqual(
    [s.get("display"), s.get("picked").ids, s.state.anchor],
    ["Second", [list[1]], undefined],
  );
});
test("上下に並べた一覧は、両方を閉じず、タブごとと左右の見せ方から独立して開閉を覚える", () => {
  const s = opened(),
    folded = () =>
      entriesOf(s.state.folded)
        .filter(([, v]) => v)
        .map(([k]) => k);
  s.act("foldList", "index", false);
  assert.deepEqual(folded(), ["index"]);
  // 残りも閉じると、先に閉じたほうが開く。
  s.act("foldList", "changes", false);
  assert.deepEqual(folded(), ["changes"]);
  s.act("switchView", "log");
  s.act("foldList", "commits", false);
  assert.deepEqual(folded(), ["changes", "commits"]);
  s.act("arrange", "Second");
  s.act("arrange", "Both");
  s.act("switchView", "tree");
  assert.deepEqual(folded(), ["changes", "commits"]);
  s.act("foldList", "changes", true);
  assert.deepEqual(folded(), ["commits"]);
});
test("行は、一覧の実際の幅だけで一段と二段を替え、隠れている間と境界の同じ側では替えない", () => {
  const s = opened(),
    at = (width: number) => {
      s.act("fitLists", width);
      return [s.state.dense.files, s.state.dense.commits];
    };
  assert.deepEqual(at(520), [true, true]);
  assert.deepEqual(at(519), [true, false]);
  assert.deepEqual(at(420), [true, false]);
  assert.deepEqual(at(419), [false, false]);
  const was = s.state.dense;
  assert.deepEqual(at(300), [false, false]);
  assert.deepEqual(at(0), [false, false]);
  assert.equal(s.state.dense, was);
  at(700);
  assert.deepEqual(at(0), [true, true]);
});
test("隠した側に入力や結果が現れるときだけ、並べた表示へ戻す", () => {
  const s = opened("standard", { initialView: "ignore" });
  s.act("arrange", "First");
  s.act("uncover", "First");
  assert.equal(s.get("view"), "First");
  s.act("startRule");
  assert.deepEqual([s.get("view"), s.state.writing], ["Both", true]);
  s.act("arrange", "Second");
  s.act("uncover", "First");
  assert.equal(s.get("view"), "Both");
});
test("外の操作・参照を頼むとき、この画面は自分から確認を出さず、入力も消さない", () => {
  const s = opened();
  drafted(s);
  s.act("leaveFor", { to: "push" });
  assert.deepEqual([s.state.request, s.state.draft], [undefined, "見出し"]);
});
test("一括の選択は、隠れた分を残し、別の一覧の選択を引き継がない", async () => {
  const at = join(context.work, "SCR-000021.internals.ts");
  writeFileSync(
    at,
    `${text(join(dir, "definition.ts"))}\nexport { scope, pick, bulk };\n`,
  );
  const { scope, pick, bulk } = await read(at),
    s = { group: "a", ids: ["1", "4"] };
  assert.deepEqual(scope(s, "a", ["1", "2"]), { active: ["1"], hidden: 1 });
  assert.deepEqual(pick(s, "b", "3", true), { group: "b", ids: ["3"] });
  assert.deepEqual(bulk(s, "a", ["1", "2"], true).ids, ["4", "1", "2"]);
  assert.deepEqual(bulk(s, "a", ["1", "2"], false).ids, ["4"]);
});
test("別に開いた表示の最初の選択は、作業領域が同じときだけ使う", () => {
  const at = { group: "unstaged", path: "src/a.ts", commit: "c1" },
    begin = (workspace: string) => {
      const { chosen, chosenCommit } = opened("standard", {
        initialPosition: { ...at, workspace },
      }).state;
      return [chosen, chosenCommit];
    };
  assert.deepEqual(begin("wsp"), [
    { group: "unstaged", ids: ["src/a.ts"] },
    "c1",
  ]);
  assert.deepEqual(begin("other"), [undefined, undefined]);
});

test("内容へ焦点を移すとき、まだ示せない間は、内容に替わっても残る状態の行へ移す", () => {
  for (const [more, to] of [
    [{}, "UnstagedList"],
    [{ status: "loading" }, "StatusArea"],
    [{ status: "failure" }, "StatusArea"],
  ] as const) {
    const s = opened();
    s.world.model = { ...s.world.model, ...more };
    s.act("focus");
    assert.deepEqual(
      s.focus.map((x) => x[0]),
      [to],
    );
  }
  const s = opened("standard", { initialView: "review" });
  s.world.model = { ...s.world.model, base: undefined };
  s.act("focus");
  assert.deepEqual(
    s.focus.map((x) => x[0]),
    ["StatusArea"],
  );
});
