/**
 * @packageDocumentation
 * @responsibility 正式なソース管理の画面の処理を、見本（sample.json）の応答例と組み合わせて動かし、対象の版の照合・要求の失敗・隠れた選択で、利用者の入力と選択を失わず、確認した対象だけを要求することを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope SCR-000021 の算出値・処理と、応答例。UI-000021 の離脱の確認
 * @boundary 純粋計算。ブラウザー・Git・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import { holds, sameArgs } from "../../../src/contracts/sample.ts";
import {
  context,
  entriesOf,
  load,
  product,
  said,
  text,
  type Free,
} from "../../support/official.ts";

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
/** 関数で書いた算出値。宣言式で書いた値を処理が読んだら、試験の不足として止める。 */
const getters = Object.fromEntries(
    entriesOf(screen.properties).flatMap(([k, p]) =>
      p.get
        ? [
            [
              k,
              typeof p.get === "function"
                ? p.get
                : () => {
                    throw Error(`宣言式の値 ${k}`);
                  },
            ],
          ]
        : [],
    ),
  ),
  methods = Object.fromEntries(
    entriesOf(screen.methods).map(([k, m]) => [
      k,
      typeof m === "function" ? m : m.run,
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
    decided: boolean[] = [],
    focus: Free[] = [],
    state: Free = {};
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
        execute: (command: Free) => {
          sent.push(command);
          if (owner) {
            const next = owner(world.model);
            if (next) world.model = next;
            return !!next;
          }
          const { returns, set } = replied("execute", world.model, [command]);
          if (set) world.model = set.model;
          return returns;
        },
        open: () => undefined,
        inquire: (about: Free) =>
          owner ? undefined : replied("inquire", world.model, [about]).returns,
        decideLeave: (go: boolean) => decided.push(go),
        children: {
          UnstagedList: place("UnstagedList"),
          StagedList: place("StagedList"),
          RuleList: place("RuleList"),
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
  s.act("answer", { ...(to ?? request), answer });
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
test("サブモジュールは、変更中・未取得の子の版を切り替えず、取得しても現在の版を変えない", () => {
  const s = opened("standard", { initialView: "subs" }),
    child = (name: string) =>
      s.world.model.subs.find((c: Free) => c.name === name);
  // 変更中・未取得の子の切替えは、受ける側が断る。
  s.answer(() => undefined);
  for (const name of ["shared-model", "markdown-renderer"]) {
    const old = structuredClone(child(name));
    s.act("chooseChild", name);
    s.act("openVersions", true);
    s.act("chooseVersion", "v2.4.1");
    s.act("switchChild");
    assert.deepEqual(child(name), old, name);
    // 拒まれたときは、選んだ版と選択の表示を残す。
    assert.deepEqual([s.state.tag, s.state.choosing], ["v2.4.1", true]);
    assert.match(said(s.state.result), /反映を確認できません/);
  }
  const head = child("markdown-renderer").head;
  s.answer();
  s.act("fetchChild");
  assert.deepEqual(
    [child("markdown-renderer").missing, child("markdown-renderer").head],
    [false, head],
  );
  const t = opened("standard", { initialView: "subs" }),
    clean = () =>
      t.world.model.subs.find((c: Free) => c.name === "design-tokens");
  t.act("chooseChild", "design-tokens");
  t.act("openVersions", true);
  t.act("chooseVersion", "v2.3.1");
  t.act("switchChild");
  assert.deepEqual([clean().head, t.state.choosing], ["c42a91e", false]);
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
  s.act("confirmLeave");
  assert.deepEqual(s.state.request.args, { draft: true, pattern: true });
  replying(s, "cancel");
  assert.deepEqual(
    [s.decided, s.state.draft, s.state.pattern],
    [[false], "見出し", "*.log"],
  );
  s.act("confirmLeave");
  const asked = replying(s, "confirm");
  replying(s, "confirm", asked);
  // 移れたかどうかは置いた側だけが知る。移れなかったときに失わないよう、画面は答えるだけで何も消さない。
  assert.deepEqual([s.decided, kept()], [[false, true], before]);
  // 下書きだけの破棄は、その場で消し、置いた側へ答えない。追加中のパターンは残す。
  s.act("discardDraft");
  replying(s, "confirm");
  assert.deepEqual(
    [s.decided.length, s.state.draft, s.state.pattern],
    [2, "", "*.log"],
  );
});
test("入力・確認・検証の結果は、作業領域が替わると初期値へ戻る", () => {
  // 作業領域の変更では同じ画面を使い続けるため、前の対象の入力や確認を持ち越さない。
  for (const name of [
    "chosen",
    "left",
    "anchor",
    "multi",
    "terms",
    "display",
    "column",
    "origins",
    "chosenCommit",
    "chosenReviews",
    "batch",
    "chosenRule",
    "chosenChild",
    "childState",
    "draft",
    "base",
    "composing",
    "pattern",
    "refusal",
    "writing",
    "path",
    "judged",
    "choosing",
    "tag",
    "request",
  ])
    assert(
      screen.properties[name].resets?.includes("workspace.id"),
      `${name} が前の作業領域から残る`,
    );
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
    whole = s.world.model.changes.findIndex((f: Free) => !f.partial);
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
  s.state.display = "both";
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
  s.act("switchPane", "detail");
  s.act("switchView", "log");
  assert.equal(s.state.display, "both");
  s.act("switchView", "tree");
  assert.deepEqual(
    [s.state.display, s.get("picked").ids, s.state.anchor],
    ["detail", [list[1]], undefined],
  );
});
test("UI は、待っている変更を一つだけ持ち、続行で一度だけ移り、古い移動先と遅れた答えを実行しない", async () => {
  const { default: ui } = await import(
      pathToFileURL(join(dir, "../UI-000021/definition.ts")).href
    ),
    run = Object.fromEntries(
      entriesOf(ui.methods).map(([k, m]) => [
        k,
        typeof m === "function" ? m : m.run,
      ]),
    ),
    moved: Free[] = [],
    opened: Free[] = [],
    state: Free = { chosenSpace: undefined, pending: undefined, notices: [] };
  let content: Free,
    broken = false,
    asks = 0;
  // 表示へ反映した後の処理は、呼んだ処理が終わってから実行する。
  const later: (() => void)[] = [];
  const act = (name: string, ...args: Free[]) => {
    behave(
      { getters: {}, methods: run },
      {
        current: "source-control",
        workspace: { id: "ui-perf" },
        pending: state.pending,
      },
      {
        setPending: (v: Free) => {
          state.pending = v;
        },
        setChosenSpace: (v: Free) => {
          state.chosenSpace = v;
        },
        setNotice: (v: Free) => state.notices.push(v({ text: "", n: 0 }).text),
        moveTo: (id: Free) => {
          moved.push(id);
          if (broken) throw Error("行き先の故障");
          return "未接続";
        },
        openTarget: (target: Free) => {
          opened.push(target);
          return undefined;
        },
        children: { SourceControl: content },
        afterUpdate: (run: () => void) => void later.push(run),
      },
    )[name](...args);
    for (const run of later.splice(0)) run();
  };
  // 画面を置いていない機能と、未保存のない画面では、そのまま移る。
  act("navigate", "files");
  content = { unsaved: () => false, confirmLeave: () => asks++ };
  act("navigate", "summary");
  assert.deepEqual([moved, asks], [["files", "summary"], 0]);
  assert.deepEqual(state.notices, ["未接続", "未接続"]);
  content = { unsaved: () => true, confirmLeave: () => asks++ };
  act("navigate", "files");
  act("changeSpace", "main");
  assert.deepEqual([moved.length, asks], [2, 2]);
  // 二つ目の要求が、待っていた一つ目を置き換える。置き換わった確認への答えは使わない。
  const latest = state.pending;
  act("decideLeave", { to: "function", id: "files" }, true);
  assert.deepEqual([state.pending, state.chosenSpace], [latest, undefined]);
  act("decideLeave", latest, true);
  act("decideLeave", latest, true);
  assert.deepEqual([moved.length, state.chosenSpace], [2, "main"]);
  // 状態が替わる前に同じ答えが二度届いても、二度は動かない。
  state.chosenSpace = undefined;
  state.pending = latest;
  act("decideLeave", latest, true);
  assert.equal(state.chosenSpace, undefined);
  state.pending = undefined;
  // 取り消した後の答えも、画面が替わった後の答えも、動かさない。
  act("navigate", "files");
  const dropped = state.pending;
  act("decideLeave", dropped, false);
  act("decideLeave", dropped, true);
  assert.deepEqual([moved.length, state.pending], [2, undefined]);
  // 確認を求められてすぐ答える画面の答えも、待っている変更に届く。
  content = {
    unsaved: () => true,
    confirmLeave: () => act("decideLeave", state.pending, true),
  };
  act("navigate", "files");
  assert.deepEqual([moved.length, state.pending], [3, undefined]);
  // 確認の途中で未保存がなくなり、別の移動をしたら、残っていた確認への答えは使わない。
  content = { unsaved: () => true, confirmLeave: () => {} };
  act("navigate", "summary");
  const stale = state.pending;
  content = { unsaved: () => false, confirmLeave: () => {} };
  act("navigate", "files");
  act("decideLeave", stale, true);
  assert.deepEqual([moved.length, state.pending], [4, undefined]);
  content = { unsaved: () => true, confirmLeave: () => asks++ };
  // 実行モニターからの遷移も、いまの画面を離れるため、同じ確認を通す。
  const target = { workspace: "main", task: "t", attempt: "a" };
  act("openRun", target);
  assert.deepEqual([opened.length, asks], [0, 4]);
  act("decideLeave", state.pending, true);
  assert.deepEqual(opened, [target]);
  // 行き先の故障でも、待っている変更は残さない。同じ行き先へもう一度移れば、改めて確認する。
  broken = true;
  act("navigate", "files");
  assert.throws(() => act("decideLeave", state.pending, true), /行き先の故障/);
  assert.equal(state.pending, undefined);
  broken = false;
  act("navigate", "files");
  assert.equal(asks, 6);
  act("decideLeave", state.pending, false);
  content = undefined;
  act("openRun", target);
  assert.deepEqual([opened.length, asks], [2, 6]);
});
test("外の操作を開くとき、元の画面が残るなら確かめず、外して移るなら、組み込む側が事前に一度だけ確かめる", async () => {
  const { default: ui } = await import(
      pathToFileURL(join(dir, "../UI-000021/definition.ts")).href
    ),
    unsaved = (open: boolean) =>
      ui.methods.unsaved.run({
        children: open ? { SourceControl: { unsaved: () => true } } : {},
      });
  let asks = 0,
    shown = true,
    agree = false;
  /** 組み込む側の、二つの開き方。どちらも openSource の答えとして、開かなかった理由を返す。 */
  const separate = () => undefined,
    instead = () => {
      if (unsaved(shown)) {
        asks++;
        if (!agree) return "取り止めた";
      }
      shown = false;
      return undefined;
    };
  assert.deepEqual([separate(), asks, shown], [undefined, 0, true]);
  assert.deepEqual([instead(), asks, shown], ["取り止めた", 1, true]);
  agree = true;
  assert.deepEqual([instead(), asks, shown], [undefined, 2, false]);
  // 未保存の入力がなければ、外して移るときも確かめない。
  assert.deepEqual([instead(), asks], [undefined, 2]);
  // この画面は、どちらの開き方でも、自分からは確認を出さない。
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
