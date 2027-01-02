/**
 * @packageDocumentation
 * @responsibility Workbench の共通枠が、ソース管理のデータがなくても段階ごとの表示を決め、どの移動でも、使えるかの確認・未保存の確認・成立を一度ずつの順に行い、断られたときに元の対象と入力を保つことを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope UI-000021 の算出値・処理
 * @boundary 純粋計算。ブラウザー・Git・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
  definitionsRoot,
  entriesOf,
  type Free,
  load,
  said,
  wiredOf,
} from "../../../../design-system-builder/tests/support/official.ts";

const { behave } = await load("renderers/web/behave"),
  { default: ui } = await import(
    pathToFileURL(join(definitionsRoot, "UI-000021/definition.ts")).href
  ),
  getters = Object.fromEntries(
    entriesOf(ui.properties).flatMap(([k, p]) =>
      typeof p.get === "function" ? [[k, p.get]] : [],
    ),
  ),
  { methods } = await wiredOf(ui),
  none = {
    repositories: false,
    workspaces: false,
    users: false,
    procedures: false,
    settings: false,
  },
  work = {
    stage: "Work",
    session: "1",
    scope: "1",
    repository: { id: "atlas", name: "Atlas" },
    workspace: { id: "main", name: "main", kind: "Direct" },
  };
/** 共通枠を一つ動かす。sent は外へ頼んだこと、says は外の答え、content は置いた画面。 */
function opened(more: Free = {}) {
  const world: Free = {
      access: work,
      permitted: none,
      current: "git",
      repositories: [],
      workspaces: [],
      requests: [],
      sourceModel: {},
      arrivals: [],
      brand: { id: "b", themes: [{ id: "t", name: "T" }] },
      initialTheme: "t",
      ...more,
    },
    state: Free = {
      leaving: undefined,
      refused: undefined,
      previous: undefined,
      arrivals: [],
      trail: undefined,
      profileOpen: false,
      signOutFailure: undefined,
      risk: false,
      firstScope: "1",
      startScope: "1",
      entering: false,
      settledIn: false,
      profileInside: false,
      ended: [],
      visit: 0,
      child: undefined,
      childItem: undefined,
      childScope: "1",
    },
    sent: string[] = [],
    says: Free = {},
    screen: { content: Free; beside: Free } = {
      content: undefined,
      beside: undefined,
    },
    /** いま置いている画面が持つ公開の処理。 */
    placed: Free = {},
    later: (() => void)[] = [],
    events = Object.fromEntries(
      Object.keys(ui.events).map((k) => [
        k,
        (...args: Free[]) => {
          sent.push([k, ...args.map((x) => JSON.stringify(x))].join(" "));
          const answer = says[k];
          return typeof answer === "function" ? answer(...args) : answer;
        },
      ]),
    ),
    setters = Object.fromEntries(
      Object.keys(state).map((k) => [
        `set${k[0]?.toUpperCase()}${k.slice(1)}`,
        (v: Free) => {
          state[k] = typeof v === "function" ? v(state[k]) : v;
        },
      ]),
    ),
    now = (): Free =>
      behave(
        { getters, methods },
        { ...world, ...state },
        {
          ...setters,
          ...events,
          supporters: {
            get LeaveGuard() {
              return Object.entries(screen).flatMap(([place, methods]) =>
                methods ? [{ place, methods }] : [],
              );
            },
          },
          children: {
            ...(world.access.stage === "Start"
              ? {
                  GettingStarted: {
                    resume: () => void sent.push("焦点：利用開始"),
                  },
                }
              : { VacancyBody: { focus: () => void sent.push("焦点：内容") } }),
            ...placed,
          },
          afterUpdate: (run: () => void) => void later.push(run),
        },
      );
  return {
    world,
    state,
    sent,
    says,
    screen,
    placed,
    get: (name: string) => now()[name],
    act: (name: string, ...args: Free[]) => {
      const made = now()[name](...args);
      for (let run = later.shift(); run; run = later.shift()) run();
      return made;
    },
    /** 頼んだことを取り出して、空にする。 */
    took: () => sent.splice(0),
  };
}
/** 未保存の入力を持つ画面。asks は、確認を求められた回数。 */
const editor = () => {
  const made = {
    asks: 0,
    draft: "書きかけ",
    unsaved: () => !!made.draft,
    turns: [] as string[],
    purpose: "",
    confirmLeave: (turn: string, purpose: string) => {
      made.purpose = purpose;
      made.asks++;
      made.turns.push(turn);
    },
    /** 最後に頼まれた確認の番号。 */
    turn: () => made.turns.at(-1),
  };
  return made;
};
const target = { repository: "beacon" },
  run = { workspace: "main", task: "t", attempt: "a" },
  /** すべての移動。名前・操作・成立で頼むこと。 */
  moves: readonly [string, (s: ReturnType<typeof opened>) => void, string][] = [
    ["機能", (s) => s.act("navigate", "files"), 'moveTo "files"'],
    ["管理", (s) => s.act("navigate", "users"), 'moveTo "users"'],
    [
      "リポジトリ",
      (s) => s.act("changeRepository", "beacon"),
      `changeTarget ${JSON.stringify(target)}`,
    ],
    [
      "作業領域",
      (s) => s.act("changeWorkspace", "perf"),
      'changeTarget {"repository":"atlas","workspace":"perf"}',
    ],
    ["実行", (s) => s.act("openRun", run), `openTarget ${JSON.stringify(run)}`],
    ["履歴", (s) => s.act("travel", "h1"), 'resume "h1"'],
    ["ログアウト", (s) => s.act("requestSignOut"), "signOut"],
    [
      "変更からの参照",
      (s) => s.act("openFromSource", { to: "reference", reference: "TSK" }),
      'moveTo "road"',
    ],
  ],
  moved = (s: ReturnType<typeof opened>) =>
    s.took().filter((x) => !x.startsWith("checkTarget"));

test("本人の確認の前と作業先が決まる前は、案件・作業領域・Git の情報がなくても、表示を決められる", () => {
  const only = {
      current: undefined,
      sourceModel: undefined,
      repositories: undefined,
      workspaces: [],
      source: undefined,
    },
    entrance = opened({
      ...only,
      access: { stage: "SignIn", session: "0", scope: "0", signIn: {} },
    }),
    start = opened({
      ...only,
      current: "start",
      access: { stage: "Start", session: "1", scope: "1", start: {} },
    });
  for (const s of [entrance, start]) {
    assert.equal(s.get("vacancy"), undefined);
    assert.deepEqual(
      [s.get("told"), s.get("monitored"), s.get("managing")],
      [[], [], []],
    );
  }
  // 管理だけを許された本人には、その入口だけを出す。業務の移動先は作らない。
  start.world.permitted = { ...none, users: true };
  assert.deepEqual(
    start.get("managing").map((x: Free) => x.id),
    ["users"],
  );
  start.act("changeRepository", "atlas");
  start.act("changeWorkspace", "main");
  assert.deepEqual(start.took(), []);
});
test("どの移動も、未保存の入力がなければ確かめずに一度だけ成立させる", () => {
  for (const [name, go, want] of moves)
    for (const content of [undefined, { ...editor(), unsaved: () => false }]) {
      const s = opened();
      s.screen.content = content;
      go(s);
      assert.deepEqual(moved(s), [want], name);
      assert.equal(s.state.leaving, undefined, name);
    }
});
test("どの移動も、未保存の入力があれば確認を一度だけ出し、続けたときだけ、一度だけ成立させる", () => {
  for (const [name, go, want] of moves) {
    const s = opened(),
      page = editor();
    s.screen.content = page;
    assert.equal(s.act("unsaved"), true, "外からの照会と同じ判定");
    go(s);
    assert.deepEqual([moved(s), page.asks], [[], 1], name);
    const asked = page.turn();
    s.act("decideLeave", asked, false);
    s.act("decideLeave", asked, true);
    assert.deepEqual([moved(s), s.state.leaving], [[], undefined], name);
    go(s);
    const again = page.turn(),
      waiting = s.state.leaving;
    s.act("decideLeave", again, true);
    // 表示へ反映する前に、同じ答えがもう一度届いても動かさない。
    s.state.leaving = waiting;
    s.act("decideLeave", again, true);
    assert.deepEqual([moved(s), page.asks], [[want], 2], name);
    // 同意しただけでは、共通枠は入力を消さない。
    assert.equal(page.draft, "書きかけ", name);
  }
});
test("待っている移動は一つだけで、置き換わった確認と古い答えは使わない", () => {
  const s = opened(),
    page = editor();
  s.screen.content = page;
  s.act("navigate", "files");
  const first = page.turn();
  s.act("navigate", "topics");
  s.act("decideLeave", first, true);
  assert.deepEqual(moved(s), []);
  s.act("decideLeave", page.turn(), true);
  assert.deepEqual(moved(s), ['moveTo "topics"']);
  // 確認の途中で未保存がなくなり、別の移動をしたら、残っていた確認への答えは使わない。
  s.act("navigate", "files");
  const stale = page.turn();
  page.draft = "";
  s.act("navigate", "meet");
  s.act("decideLeave", stale, true);
  assert.deepEqual(moved(s), ['moveTo "meet"']);
  // 確認を求められてすぐ答える画面の答えも、待っている移動に届く。
  page.draft = "書きかけ";
  page.confirmLeave = (turn: string) => s.act("decideLeave", turn, true);
  s.act("navigate", "files");
  assert.deepEqual(
    [moved(s), s.state.leaving],
    [['moveTo "files"'], undefined],
  );
});
test("同時に置いた編集画面は、置いた順に一つずつ確かめ、すべての同意がそろったときだけ移る", () => {
  const s = opened(),
    [a, b] = [editor(), editor()];
  Object.assign(s.screen, { content: a, beside: b });
  s.act("navigate", "files");
  assert.deepEqual([a.asks, b.asks], [1, 0], "確認を重ねない");
  const first = a.turn();
  s.act("decideLeave", first, true);
  assert.deepEqual([moved(s), a.asks, b.asks], [[], 1, 1]);
  // 前の画面の遅れた答えを、次の画面への答えに使わない。
  s.act("decideLeave", first, true);
  assert.deepEqual(moved(s), []);
  // 確認の途中で別の移動を求めると、開いている確認と同じ画面から確かめ直す。
  s.act("navigate", "topics");
  assert.deepEqual([a.asks, b.asks], [1, 2]);
  s.act("decideLeave", b.turn(), true);
  assert.deepEqual([moved(s), a.asks], [[], 2]);
  s.act("decideLeave", a.turn(), true);
  assert.deepEqual(moved(s), ['moveTo "topics"']);
  // 一つでも取り消せば、移動の全体をやめる。同意した画面にも、次の移動では改めて確かめる。
  s.act("navigate", "files");
  s.act("decideLeave", a.turn(), true);
  s.act("decideLeave", b.turn(), false);
  assert.deepEqual([moved(s), s.state.leaving], [[], undefined]);
  s.act("navigate", "files");
  assert.equal(a.asks, 4);
  // 未保存の入力がある画面だけを確かめる。外からの照会は、どれか一つにあれば true を返す。
  a.draft = "";
  s.act("navigate", "meet");
  assert.deepEqual([a.asks, s.act("unsaved")], [4, true]);
  s.act("decideLeave", b.turn(), true);
  assert.deepEqual(moved(s), ['moveTo "meet"']);
});
test("使えない作業先は、確認の前に断り、確認の後に断られたときも、理由を示して元の対象を保つ", () => {
  const s = opened(),
    page = editor();
  s.screen.content = page;
  s.says.checkTarget = "権限がない";
  s.act("changeRepository", "beacon");
  assert.deepEqual([moved(s), page.asks], [[], 0]);
  assert.deepEqual(
    [s.state.refused.args, s.get("told").length],
    [{ scope: "1", text: "権限がない" }, 1],
  );
  // 次の移動を始めたら、前の理由は残さない。
  s.says.checkTarget = undefined;
  s.act("changeRepository", "beacon");
  assert.equal(s.state.refused, undefined);
  s.says.changeTarget = "確認の間に消えた";
  s.act("decideLeave", page.turn(), true);
  assert.equal(s.state.refused.args.text, "確認の間に消えた");
  assert.equal(page.draft, "書きかけ");
  // 使用先が替わった後は、前の理由を見せない。
  s.world.access = { ...work, scope: "2" };
  assert.deepEqual(s.get("told"), []);
  // いまと同じ対象と現在地では、確かめも頼みもしない。
  s.took();
  s.act("changeRepository", "atlas");
  s.act("changeWorkspace", "main");
  s.act("navigate", "git");
  assert.deepEqual([s.took(), page.asks], [[], 1]);
});
test("別の作業領域の実行も、確認の前に使えるかを確かめ、同じ作業領域の実行では確かめない", () => {
  const s = opened(),
    page = editor(),
    away = { ...run, workspace: "perf" };
  s.screen.content = page;
  s.says.checkTarget = ({ workspace }: Free) =>
    workspace === "perf" ? "破棄された" : undefined;
  s.act("openRun", away);
  assert.deepEqual(
    [s.took(), page.asks, s.state.refused.args.text],
    [
      ['checkTarget {"repository":"atlas","workspace":"perf"}'],
      0,
      "破棄された",
    ],
  );
  s.act("openRun", run);
  assert.deepEqual([s.took(), page.asks], [[], 1]);
});
test("確かめる画面が答える前に消えたら、移動をやめる", () => {
  const s = opened(),
    page = editor();
  // 確認を頼むまでの間に、画面が外れる。
  let reads = 0;
  Object.defineProperty(s.screen, "content", {
    enumerable: true,
    get: () => (reads++ ? undefined : page),
  });
  s.act("navigate", "files");
  assert.deepEqual([page.asks, s.state.leaving, moved(s)], [0, undefined, []]);
});
test("開いた直後は焦点を動かさず、段階が外から替わって現れた画面と、操作して移った画面には移す", () => {
  const s = opened();
  assert.equal(s.get("landing"), false);
  s.world.access = { stage: "SignIn", session: "2", scope: "2", signIn: {} };
  assert.equal(s.get("landing"), true);
  // 作業先が一つに決まり、自動で作業へ進んだときも同じ。
  s.world.access = { ...work, scope: "3" };
  assert.equal(s.get("landing"), true);
  // その段階で利用者が帯から移った後は、使用先が替わっても、焦点を帯に残す。
  s.act("navigate", "files");
  s.world.access = { ...work, scope: "4" };
  assert.equal(s.get("landing"), false);
  s.act("enter", "git");
  assert.equal(s.get("landing"), true);
});
test("プロフィールを開いている間に作業へ進み、内容の中の操作から開いていれば、閉じたときの焦点を、いま示している画面に任せる", () => {
  const start = { stage: "Start", session: "1", scope: "0", start: {} };
  for (const [inside, next, want] of [
    [true, work, ["焦点：内容"]],
    [true, start, ["焦点：利用開始"]],
    [false, work, []],
  ] as const) {
    const s = opened({ access: start, current: "start" });
    s.act("openProfile", inside);
    s.world.access = next;
    s.act("closeProfile");
    assert.deepEqual([s.state.profileOpen, s.took()], [false, want]);
  }
});
test("行き先の処理が失敗しても、待っている移動は残さず、もう一度移れば改めて確かめる", () => {
  const s = opened(),
    page = editor();
  s.screen.content = page;
  s.says.moveTo = () => {
    throw Error("行き先の故障");
  };
  s.act("navigate", "files");
  assert.throws(() => s.act("decideLeave", page.turn(), true), /行き先の故障/);
  assert.equal(s.state.leaving, undefined);
  s.act("navigate", "files");
  assert.equal(page.asks, 2);
});
test("変更からの操作は、取り込みと子の操作なら変更を残して重ね、参照なら確かめてから移る", () => {
  const s = opened(),
    page = editor();
  s.screen.content = page;
  for (const [to, child, item] of [
    [{ to: "merge" }, "MergeWorkspaces"],
    [{ to: "addChild" }, "AddSubmodule"],
    [
      { to: "switchChild", name: "tokens" },
      "SwitchSubmoduleRevision",
      "tokens",
    ],
  ] as const) {
    s.act("openFromSource", to);
    assert.deepEqual([s.state.child, s.state.childItem], [child, item]);
    s.act("closeChild");
  }
  assert.deepEqual([moved(s), page.asks], [[], 0]);
  s.act("openFromSource", { to: "reference", reference: "TSK / #02" });
  assert.deepEqual([moved(s), page.asks], [[], 1]);
  s.act("decideLeave", page.turn(), true);
  assert.deepEqual(moved(s), ['moveTo "road"']);
  s.world.current = "road";
  assert.deepEqual(
    [s.get("arrived").item, s.get("arrived").part],
    ["TSK", "attempt:#02"],
  );
});
test("重ねた画面は、移ると外れ、戻っても開き直さず、断られた移動では残す", () => {
  const s = opened();
  s.act("openChild", "AddSubmodule");
  s.says.moveTo = () => "開けない";
  s.act("navigate", "files");
  assert.equal(s.state.child, "AddSubmodule");
  s.says.moveTo = (to: string) => {
    s.world.current = to;
  };
  s.act("navigate", "files");
  // 着いた画面から次に移るときに、離れた画面のものを外す。
  s.act("navigate", "git");
  assert.deepEqual([s.world.current, s.state.child], ["git", undefined]);
});
test("取り込みの後は、使用中の作業領域ならその作業ツリーを示し、違えば使用先を替えることを頼む", () => {
  const s = opened();
  s.placed.SourceControl = {
    showTree: () => void s.sent.push("作業ツリー"),
    focus: () => void s.sent.push("焦点：ソース管理"),
  };
  s.act("openChild", "MergeWorkspaces");
  s.act("openMerged", "main");
  assert.deepEqual(
    [s.took(), s.state.child],
    [["作業ツリー", "焦点：ソース管理"], undefined],
  );
  s.act("openMerged", "perf");
  assert.deepEqual(moved(s), [
    'changeTarget {"repository":"atlas","workspace":"perf"}',
  ]);
});
test("確認には、続けると行う操作を伝える。ログアウトだけを、ほかの移動と分ける", () => {
  for (const [name, go] of moves) {
    const s = opened(),
      page = editor();
    s.screen.content = page;
    go(s);
    assert.equal(
      page.purpose,
      name === "ログアウト" ? "SignOut" : "Move",
      name,
    );
  }
});
test("プロフィールは現在地を変えずに開き、ログアウトの失敗は、その中に理由を示す", () => {
  const s = opened(),
    page = editor();
  s.screen.content = page;
  s.act("navigate", "profile");
  assert.deepEqual(
    [s.took(), page.asks, s.state.profileOpen, s.state.risk],
    [[], 0, true, true],
  );
  s.says.signOut = "通信できない";
  s.act("requestSignOut");
  s.act("decideLeave", page.turn(), true);
  assert.deepEqual(
    [s.state.signOutFailure, s.state.refused, s.state.profileOpen],
    ["通信できない", undefined, true],
  );
  s.act("closeProfile");
  // 受け付けた後に届いた失敗も、同じ所に示す。結果を待つ間は、二度頼まない。
  s.state.signOutFailure = undefined;
  s.world.signOutProblem = "期限切れ";
  assert.equal(s.get("signOutReason"), "期限切れ");
  s.world.signOutProblem = undefined;
  s.took();
  s.world.signingOut = true;
  s.world.signOutProblem = "前の失敗";
  assert.equal(s.get("signOutReason"), undefined, "待つ間は出さない");
  s.act("requestSignOut");
  assert.deepEqual(s.took(), []);
  s.world.signingOut = false;
  s.world.signOutProblem = undefined;
  s.state.signOutFailure = "通信できない";
  s.act("openProfile");
  assert.equal(s.state.signOutFailure, undefined, "前の失敗を残さない");
});
test("内容の届いていない行き先は、待つことと戻る所を示し、許可を失った管理は内容の代わりに理由を示す", () => {
  const s = opened({ current: "comparison" }),
    of = (k: string) => said(s.get("vacancy")?.[k]);
  assert.match(of("message"), /案件.*まだ受け取っていません/);
  // 前にいた所が分からなければ、作業の最初の画面へ戻す。
  assert.equal(s.get("back").id, "summary");
  s.state.previous = "git";
  assert.equal(s.get("back").id, "git");
  s.world.current = "git";
  assert.equal(s.get("vacancy"), undefined);
  s.world.sourceModel = undefined;
  assert.equal(s.get("vacancy").kind, "Loading");
  s.world.current = "users";
  assert.equal(s.get("vacancy").kind, "Denied");
  s.world.permitted = { ...none, users: true };
  assert.equal(s.get("vacancy").kind, "Loading");
  // 許可を失った管理へは戻らず、作業の最初の画面へ戻す。
  s.state.previous = "settings";
  assert.equal(s.get("back").id, "summary");
  // 作業先がないときの戻り先は、利用開始だけ。
  s.world.access = { stage: "Start", session: "1", scope: "1", start: {} };
  assert.equal(s.get("back").id, "start");
  // 設定はリポジトリごとに決まるので、作業先を選ぶと使えることを示す。
  s.world.current = "settings";
  s.world.permitted = { ...none, settings: true };
  assert.equal(s.get("vacancy").kind, "Unselected");
  assert.match(of("message"), /作業先を選ぶと使えます/);
  s.world.current = "users";
  // 作業先がないうちに許可を失った管理も、理由を示す。使用中の作業先があるようには書かない。
  s.world.permitted = none;
  assert.equal(s.get("vacancy").kind, "Denied");
  assert.doesNotMatch(of("advice"), /使用中の作業先/);
  // いまいる所へは戻さず、作業の最初の画面へ戻す。その画面にいるときは、戻る先を出さない。
  s.world.access = work;
  s.world.current = "git";
  s.state.previous = "git";
  assert.equal(s.get("back").id, "summary");
  s.world.current = "summary";
  s.state.previous = undefined;
  assert.equal(s.get("back"), undefined);
});
test("最初に選ぶ対象は、作業領域の番号が同じでも、リポジトリが違えば渡さない", () => {
  const position = { workspace: "main", path: "src/a.ts" },
    s = opened({ sourcePosition: { repository: "atlas", position } });
  assert.deepEqual(s.get("startPosition"), position);
  s.world.access = {
    ...work,
    scope: "2",
    repository: { id: "beacon", name: "Beacon" },
  };
  assert.equal(s.get("startPosition"), undefined);
});
test("参照をたどると、着いた対象に新しい番号を付けて渡し、戻る操作は離れた順と逆に、対象を渡さずに戻る", () => {
  const s = opened({ current: "summary", summaryModel: {}, workModel: {} });
  s.says.moveTo = (to: string) => {
    s.world.current = to;
  };
  assert.equal(s.get("origin"), undefined, "参照から着いていなければ出さない");
  s.act("follow", { to: "work", item: "TSK-000184", part: "decision" });
  const first = s.get("arrived");
  assert.deepEqual(
    [s.world.current, first.item, first.part],
    ["road", "TSK-000184", "decision"],
  );
  assert.match(said(s.get("origin")), /サマリーへ戻る/);
  s.act("follow", { to: "file", item: "docs/a.md" });
  // 同じ対象をもう一度指しても、画面が選び直せるよう、番号は必ず増える。
  s.act("follow", { to: "work", item: "TSK-000184", part: "decision" });
  assert.ok(s.get("arrived").turn > first.turn);
  assert.deepEqual(s.get("origins"), ["summary", "road", "files"]);
  // 同じ画面の別の対象へ移ると、画面を作り直す。破棄に同意した入力を、新しい対象の画面へ残さない。
  assert.equal(s.state.visit, 0);
  s.act("follow", { to: "work", item: "TSK-000185" });
  assert.deepEqual(
    [s.state.visit, s.get("origins")],
    [1, ["summary", "road", "files"]],
  );
  // 一覧の切替では、戻り先を変えない。
  s.act("switchTo", "homework");
  assert.deepEqual(s.get("origins"), ["summary", "road", "files"]);
  s.act("switchTo", "road");
  s.act("goBack");
  s.act("goBack");
  s.act("goBack");
  assert.deepEqual([s.world.current, s.get("origins")], ["summary", []]);
  // 帯から移ったら、参照の続きではない。
  s.act("follow", { to: "work", item: "TSK-000184" });
  s.act("navigate", "files");
  assert.equal(s.get("origin"), undefined);
});
test("参照を断られたら、着いた対象も戻り先も変えない", () => {
  const s = opened({ current: "summary", summaryModel: {} });
  s.says.moveTo = () => "開けない";
  s.act("follow", { to: "work", item: "TSK-000184" });
  assert.deepEqual([s.state.arrivals, s.get("origins")], [[], []]);
  assert.equal(s.state.refused.args.text, "開けない");
});
test("受け付けられた後に断られて元の画面に残ったときは、移る前の戻る先を使う", () => {
  const s = opened({ current: "summary", summaryModel: {}, workModel: {} });
  s.says.moveTo = (to: string) => {
    s.world.current = to;
  };
  s.act("follow", { to: "work", item: "TSK-000184" });
  assert.deepEqual(s.get("origins"), ["summary"]);
  // 頼みは受け付けられたが、組み込む側は画面を替えなかった。
  s.says.moveTo = undefined;
  s.act("follow", { to: "file", item: "docs/a.md" });
  assert.deepEqual([s.world.current, s.get("origins")], ["road", ["summary"]]);
  // 遅れて着いたら、離れた画面が戻る先に加わる。
  s.world.current = "files";
  assert.deepEqual(s.get("origins"), ["summary", "road"]);
});
test("受け付けられた後に断られた移動では、重ねた画面と入力中の画面を残し、着いてから外す", () => {
  const s = opened({ workModel: {}, summaryModel: {} });
  s.act("openChild", "MergeWorkspaces");
  s.act("navigate", "summary");
  assert.deepEqual(
    [s.get("opened"), s.state.visit],
    ["MergeWorkspaces", 0],
    "画面を替えなかったので残る",
  );
  // 遅れて着いた後に元の画面へ戻っても、前に重ねた画面を開き直さない。
  s.world.current = "summary";
  s.says.moveTo = (to: string) => {
    s.world.current = to;
  };
  s.act("navigate", "git");
  assert.equal(s.get("opened"), undefined);
});
test("手続きは管理者にだけ開き、着いた対象と届いた内容の対象が違う間は、取得中とする", () => {
  const s = opened({
    current: "users",
    usersModel: {},
    permitted: { ...none, users: true, procedures: false },
  });
  s.says.moveTo = (to: string) => {
    s.world.current = to;
  };
  s.act("follow", { to: "revocation", item: "kai" });
  assert.equal(s.get("vacancy")?.kind, "Denied");
  s.world.permitted = { ...none, users: true, procedures: true };
  s.world.revocationModel = { requested: "ren" };
  assert.equal(s.get("vacancy")?.kind, "Loading");
  s.world.revocationModel = { requested: "kai" };
  assert.equal(s.get("vacancy"), undefined);
});
test("履歴で戻ると、項目に残した対象の内容が届くまで、後から開いた対象の内容を示さない", () => {
  const s = opened({
    current: "users",
    usersModel: {},
    permitted: { ...none, users: true, procedures: true },
  });
  s.says.moveTo = (to: string) => {
    s.world.current = to;
  };
  s.act("follow", { to: "revocation", item: "ren" });
  s.world.revocationModel = { requested: "ren" };
  s.act("follow", { to: "revocation", item: "kai" });
  s.world.revocationModel = { requested: "kai" };
  assert.equal(s.get("vacancy"), undefined);
  s.took();
  const { visit } = s.state;
  s.act("travel", "h1", { page: "revocation", item: "ren" });
  assert.deepEqual(moved(s), ['resume "h1"']);
  assert.equal(s.get("vacancy")?.kind, "Loading");
  assert.equal(s.state.visit, visit + 1, "前の人の入力を残さない");
  s.world.revocationModel = { requested: "ren" };
  assert.deepEqual(
    [s.get("vacancy"), s.get("arrived").item],
    [undefined, "ren"],
  );
  // 対象のない項目へ戻るときは、後から着いた対象を使わない。
  s.act("travel", "h0", { page: "revocation" });
  assert.equal(s.get("arrived"), undefined);
});
test("使用先が替わると、前の使用先で着いた対象と、重ねた画面は使わず、同じ使用先へ戻っても復元しない", () => {
  const s = opened({ current: "summary", summaryModel: {}, workModel: {} });
  s.says.moveTo = (to: string) => {
    s.world.current = to;
  };
  s.act("follow", { to: "work", item: "TSK-000184" });
  s.act("openChild", "MergeWorkspaces");
  assert.deepEqual(
    [s.get("arrived").item, s.get("opened")],
    ["TSK-000184", "MergeWorkspaces"],
  );
  s.world.access = {
    ...work,
    scope: "2",
    workspace: { id: "perf", name: "perf", kind: "Isolation" },
  };
  assert.deepEqual([s.get("arrived"), s.get("opened")], [undefined, undefined]);
  // 同じ作業領域へ戻っても、使用先の番号は新しい。
  s.world.access = { ...work, scope: "3" };
  assert.deepEqual([s.get("arrived"), s.get("opened")], [undefined, undefined]);
});
test("別に開いた最初の表示は、指された画面と最初の使用先でだけ使い、使用先の番号が替わったら使わない", () => {
  const s = opened({
    current: "road",
    workModel: {},
    startPlace: { page: "road", view: "schedule" },
  });
  assert.equal(s.get("placeView"), "schedule");
  s.world.current = "users";
  assert.equal(s.get("placeView"), undefined);
  s.world.current = "road";
  s.world.access = { ...work, scope: "3" };
  assert.equal(s.get("placeView"), undefined);
});
test("設定を別に開くときは、保存していない分類も、分類のない区分の選択も渡さない", async () => {
  const { default: settings } = await import(
      pathToFileURL(join(definitionsRoot, "SCR-000033/definition.ts")).href
    ),
    { methods: wired } = await wiredOf(settings),
    given = (view: string, workId: string) => {
      let sent: Free;
      behave(
        { getters: {}, methods: wired },
        { view, workId, model: { ai: { config: { works: [{ id: "a" }] } } } },
        {
          detach: (x: Free) => {
            sent = x;
          },
        },
      ).detachView();
      return sent;
    };
  assert.deepEqual(given("ai", "a"), [
    { key: "state", value: "ai" },
    { key: "item", value: "a" },
  ]);
  assert.deepEqual(given("ai", "draft"), [{ key: "state", value: "ai" }]);
  assert.deepEqual(given("tools", "a"), [{ key: "state", value: "tools" }]);
});
test("変更への参照は、ファイルなら作業ツリー、コミットなら履歴から始め、別のコミットを指すたびに選び直す", () => {
  const begin = (link: Free) => {
    const s = opened();
    s.act("follow", { to: "change", ...link });
    return [s.get("startView"), s.get("startPosition")];
  };
  const [view, position] = begin({ item: "src/a.ts", part: "file:changes" });
  assert.equal(view, "tree");
  assert.deepEqual(position, {
    workspace: "main",
    group: "changes",
    path: "src/a.ts",
  });
  assert.deepEqual(begin({ item: "e71bc28" }), [
    "log",
    { workspace: "main", commit: "e71bc28" },
  ]);
  const s = opened();
  s.act("follow", { to: "change", item: "e71bc28" });
  const before = s.get("sourceMemoryId");
  s.act("follow", { to: "change", item: "8fd230c" });
  assert.notEqual(s.get("sourceMemoryId"), before);
});
test("別に開く表示へは、条件・外観・使用先だけを渡し、入力は渡さない", () => {
  const s = opened();
  s.screen.content = editor();
  s.act("detachScreen", [{ key: "state", value: "log" }]);
  assert.deepEqual(s.took(), [
    'detach "git" [{"key":"state","value":"log"}] "t" {"repository":"atlas","workspace":"main"}',
  ]);
});
