/**
 * @packageDocumentation
 * @responsibility 正式な定義の表示用の計算が、境界の入力でも決めた表示になり、入力を変えず、同じ入力に同じ結果を返すことを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope UDC-000001・000002・000004・000007 と画面の算出値（properties の get）と、その描画
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { must } from "../../../../design-system-builder/src/contracts/must.ts";
import {
  load,
  product,
  said,
  type Free,
} from "../../../../design-system-builder/tests/support/official.ts";

const { renderToStaticMarkup: html } = await import("react-dom/server"),
  { createElement: h } = await import("react"),
  { logical } = await load("generator/design"),
  gettersOf = async (id: string) => {
    const { default: screen } = await import(
      pathToFileURL(
        join(product.screens.find((x) => x.id === id).dir, "definition.ts"),
      ).href
    );
    return Object.fromEntries(
      Object.entries<Free>(screen.properties).flatMap(([k, p]) =>
        typeof p.get === "function" ? [[k, p.get]] : [],
      ),
    );
  },
  source = await gettersOf("SCR-000021");
/** 部品・画面の計算。入力は深く凍らせて渡し、書き換えたら止まるようにする。 */
const frozen = (v: Free): Free => {
  if (v && typeof v === "object") {
    for (const x of Object.values(v)) frozen(x);
    Object.freeze(v);
  }
  return v;
};
const of = (key: string) => {
  const { computed } =
    key === "SCR-000021"
      ? { computed: source }
      : logical.definitions.find((d: Free) => d.owner === key);
  return (name: string, scope: Free) => {
    const once = computed[name](frozen(scope));
    assert.deepEqual(computed[name](scope), once, `${key}.${name}`);
    return said(once);
  };
};
/** 描いた内容の文字。読み上げだけの文字も含む。 */
const words = (x: string) =>
    x
      .replace(/<svg.*?<\/svg>/gs, "")
      .replace(/<[^>]+>/g, "")
      .replaceAll("&amp;", "&"),
  draw = async (key: string, props: Free) =>
    html(h((await load(`@ui/Workbench/${key}`))[key], props)),
  f = () => {};
test("変更ファイルの行：競合だけ文字を添え、知らない種別は —、フォルダーは境界を超えたときだけ短くする", async () => {
  const c = of("ChangedFileItem"),
    folder = (path: string) => c("folder", { path });
  assert.deepEqual(
    ["Added", "Conflicted", "Submodule", "Unknown", "Moved"].map((kind) => [
      c("changeMark", { kind }),
      c("changeName", { kind }),
    ]),
    [
      ["A", "追加"],
      ["!", "競合"],
      ["S", "サブモジュール"],
      ["—", "種別不明"],
      ["—", "種別不明"],
    ],
  );
  assert.equal(folder("README.md"), "./");
  assert.equal(c("fileName", { path: "README.md" }), "README.md");
  assert.equal(c("fileName", { path: "a/b/c.ts" }), "c.ts");
  const at = (parts: number, length: number) => {
    const head = "a/".repeat(parts - 1);
    return `${head}${"b".repeat(length - head.length - 1)}/`;
  };
  // 4階層・31文字で初めて短くする。3階層は長くても、30文字ちょうどは4階層でも、そのまま。
  for (const [parts, length, short] of [
    [3, 31, false],
    [3, 60, false],
    [4, 30, false],
    [4, 31, true],
  ] as const) {
    const dir = at(parts, length);
    assert.equal(dir.length, length);
    assert.equal(
      folder(`${dir}x.ts`),
      short ? `a/…/${dir.split("/").at(-2)}/` : dir,
      `${parts}階層 ${length}文字`,
    );
  }
  const row = await draw("ChangedFileItem", {
    kind: "Conflicted",
    path: "README.md",
    selected: false,
    onSelect: f,
  });
  assert.match(words(row), /! 競合.*README\.md.*\.\//);
});
test("判断待ちの行：期限の段階を文字でも示し、依頼元・補足・参照がないときは区切りも描かない", async () => {
  const c = of("AttentionItem");
  assert.deepEqual(
    ["Overdue", "Today", "Later"].map((due) => c("dueName", { due })),
    ["期限切れ", "今日が期限", "期限"],
  );
  const base = { due: "Overdue", deadline: "12/20", title: "確認する" },
    bare = words(await draw("AttentionItem", base)),
    full = words(
      await draw("AttentionItem", {
        ...base,
        references: ["T-1", "T-2"],
        requester: "担当",
        supporting: "補足",
      }),
    );
  assert.match(bare, /期限切れ　12\/20/);
  assert.doesNotMatch(bare, /依頼元| · |←/);
  assert.match(full, /12\/20 · T-1 ← 元 T-2.*確認する.*依頼元　担当　補足/);
  assert.doesNotMatch(
    words(await draw("AttentionItem", { ...base, supporting: "補足" })),
    /依頼元|　補足/,
  );
});
test("作業の行：進み具合を算出できるときだけ割合を示し、できないときは件数を示す", async () => {
  const c = of("WorkDependencyItem"),
    p = (done: number | null, total: number, more = {}) => ({
      progress: { title: "進み具合", done, total, unit: "タスク", ...more },
    });
  for (const [scope, known, text] of [
    [p(2, 6), true, "2 / 6 タスク"],
    [p(0, 6), true, "0 / 6 タスク"],
    [p(0, 0), false, undefined],
    [p(null, 6), false, undefined],
    [p(Number.NaN, 6), false, undefined],
    [p(2, 6, { unit: undefined }), true, undefined],
    [p(2, 6, { value: "約3割" }), true, "約3割"],
    [{ progress: undefined }, false, undefined],
  ] as const)
    assert.deepEqual(
      [c("known", scope), c("progressText", scope)],
      [known, text],
      JSON.stringify(scope),
    );
  const row = (progress?: object) =>
    draw("WorkDependencyItem", {
      identifier: "O-1",
      name: "目標",
      count: "6 タスク",
      ...(progress ? { progress } : {}),
    }).then(words);
  const [normal, zero, unknown, none] = await Promise.all([
    row(p(2, 6).progress),
    row(p(0, 6).progress),
    row(p(null, 6, { unavailable: "算出できない" }).progress),
    row(),
  ]);
  assert.equal(normal?.match(/6 タスク/g)?.length, 1, normal);
  assert.match(must(normal), /2 \/ 6 タスク/);
  assert.match(must(zero), /0 \/ 6 タスク/);
  assert.match(must(unknown), /算出できない.*6 タスク|6 タスク.*算出できない/);
  assert.match(must(none), /6 タスク/);
});
test("実行モニター：現在の作業領域を先頭に置き、取得できないときは 0 件と書かない", () => {
  const c = of("ExecutionMonitor"),
    run = (key: string, workspace: string, state: string) => ({
      key,
      workspace,
      state,
    }),
    workspaces = ["a", "b", "c"].map((key) => ({
      key,
      name: key.toUpperCase(),
    })),
    scope = (source: Free, current = "b") => ({
      source,
      workspaces,
      current,
      repository: "R",
    }),
    ready = scope({
      status: "Ready",
      runs: [
        run("1", "a", "Running"),
        run("2", "a", "Waiting"),
        run("3", "c", "Running"),
      ],
    });
  assert.deepEqual(c("total", ready), { running: 2, waiting: 1 });
  assert.deepEqual(
    c("places", ready).map((p: Free) => [p.key, p.current, p.count.total]),
    [
      ["b", true, 0],
      ["a", false, 2],
      ["c", false, 1],
    ],
  );
  assert.equal(
    c("summary", ready),
    "B：実行・判断待ちなし\nR：実行中 2、判断待ち 1",
  );
  assert.equal(
    c("entranceName", ready),
    "実行モニター · B：実行・判断待ちなし ／ R：実行中 2、判断待ち 1",
  );
  assert.equal(c("status", ready), undefined);
  for (const [status, text] of [
    ["Loading", "取得中"],
    ["Failure", "取得不能"],
    ["Denied", "閲覧範囲外"],
  ]) {
    const s = scope({ status });
    assert.equal(c("status", s), text);
    assert.equal(c("summary", s), `B：${text}\nR：${text}`);
    assert.deepEqual(
      c("places", s).map((p: Free) => p.key),
      ["b"],
    );
  }
});
test("ソース管理：行ごとの選択と行数、除外パターンの働きを決める", () => {
  const c = of("SCR-000021"),
    file = (path: string, kind: string, ...lines: Free[]) => ({
      path,
      kind,
      lines,
    }),
    add = { before: null, after: "x" },
    del = { before: "x", after: null },
    a = file("a", "M", add, add, del),
    b = file("b", "!", del),
    list = (active: string[], ...files: Free[]) => ({ files, active });
  // 隠れた行（files にない path）が選択中でも、見えている行の選択だけを示す。
  assert.deepEqual(c("changesRows", { changes: list(["b", "hidden"], a, b) }), [
    {
      path: "a",
      kind: "Modified",
      lines: { added: 2, removed: 1 },
      selected: false,
    },
    {
      path: "b",
      kind: "Conflicted",
      lines: { added: 0, removed: 1 },
      selected: true,
    },
  ]);
  assert.deepEqual(c("reviewRows", { review: list([], a, b) }), [
    {
      path: "a",
      kind: "Modified",
      lines: { added: 2, removed: 1 },
      selected: false,
    },
    {
      path: "b",
      kind: "Conflicted",
      lines: { added: 0, removed: 1 },
      selected: false,
    },
  ]);
  assert.deepEqual(c("indexRows", { index: list([]) }), []);
  assert.deepEqual(c("stagedLines", { model: { index: [a, b] } }), {
    added: 2,
    removed: 2,
  });
  assert.deepEqual(c("commitLines", { current: undefined }), {
    added: 0,
    removed: 0,
  });
  assert.deepEqual(c("stagedPaths", { model: { index: [a, b] } }), ["a", "b"]);
  for (const [raw, text] of [
    ["dist/", "除外 · フォルダ"],
    ["*.log", "除外 · パターンに一致する項目"],
    ["!keep/", "再包含 · フォルダ"],
    ["!a.log", "再包含 · パターンに一致する項目"],
  ])
    assert.equal(c("ruleMeaning", { rule: { raw } }), text);
  assert.equal(c("ruleMeaning", { rule: undefined }), undefined);
});
test("確認の一覧が渡っていないときも、確かめられない一件があるときも、すべて確認済みとはみなさない", async () => {
  const cases: readonly [string, string, (checks: Free[]) => Free][] = [
    [
      "SCR-000046",
      "able",
      (checks) => ({ open: false, model: { application: undefined, checks } }),
    ],
    ["SCR-000047", "seated", (seat) => ({ model: { seat } })],
    ["SCR-000047", "grantable", (facts) => ({ model: { facts } })],
    [
      "SCR-000048",
      "able",
      (checks) => ({
        model: { stage: "Before", application: { state: "Approved" }, checks },
      }),
    ],
    ["SCR-000050", "sendable", (conditions) => ({ conditions })],
    [
      "SCR-000053",
      "able",
      (checks) => ({
        left: 0,
        model: { stage: "Open", handed: { id: "h" }, checks },
      }),
    ],
  ];
  for (const [id, name, scope] of cases) {
    const get = must((await gettersOf(id))[name]),
      each = (...states: string[]) =>
        get(frozen(scope(states.map((state) => ({ state })))));
    assert.deepEqual(
      [each(), each("Done", "Unknown"), each("Done", "Done")],
      [false, false, true],
      `${id}.${name}`,
    );
  }
});
/** 画面の処理を、状態を持つ組の上で動かす。setX は状態を替え、ほかの要求は名前だけを残す。 */
const acting = async (id: string, given: Free) => {
  const { dir } = product.screens.find((x) => x.id === id),
    { default: screen } = await import(
      pathToFileURL(join(dir, "definition.ts")).href
    ),
    model = JSON.parse(readFileSync(join(dir, "Samples/sample.json"), "utf8"))
      .properties.model,
    state: Free = {
      model,
      ...Object.fromEntries(
        Object.entries<Free>(screen.properties)
          .filter(([, x]) => x.state)
          .map(([k, x]) => [k, x.initial ? x.initial(given) : x.default]),
      ),
      ...given,
    },
    asked: string[] = [],
    scope: Free = new Proxy(state, {
      get(_, k: string) {
        const own = screen.properties[k],
          run = screen.methods[k]?.run;
        if (own?.get) return own.get(scope);
        if (run) return (...a: Free[]) => run(scope, ...a);
        if (k in state || own) return state[k];
        const key = `${k.charAt(3).toLowerCase()}${k.slice(4)}`;
        if (/^set[A-Z]/.test(k) && screen.properties[key]?.state)
          return (v: Free) => {
            state[key] = typeof v === "function" ? v(state[key]) : v;
          };
        if (k === "children") return {};
        return (..._a: Free[]) => void asked.push(k);
      },
    });
  return { scope, state, asked, messages: screen.messages as Free };
};
test("設定の JSON：開いている間に別の保存が届いたら、書き換えた項目だけを載せ直し、重なった項目は選ばせる", async () => {
  const { scope, state } = await acting("SCR-000033", {}),
    old = state.model.ai.config,
    named = (label: string, at: number) => ({
      ...old,
      works: old.works.map((x: Free, i: number) =>
        i === at ? { ...x, label } : x,
      ),
    }),
    arrived = (config: Free, revision: string) => {
      state.model = {
        ...state.model,
        ai: { ...state.model.ai, config, revision },
      };
    };
  assert.ok(old.works.length > 1);
  scope.begin("json");
  arrived(named("ほかの人の名前", 0), "ai-later");
  scope.writeJson(state.json.replace(old.works[1].label, "自分の名前"));
  scope.apply();
  assert.deepEqual(
    state.draft.works.slice(0, 2).map((x: Free) => x.label),
    ["ほかの人の名前", "自分の名前"],
  );
  assert.deepEqual([state.clashes, state.basis], [[], "ai-later"]);
  // 同じ項目を両方が変えたら、自分の値を黙って選ばない。
  state.draft = undefined;
  arrived(old, "ai-first");
  scope.begin("json");
  arrived(named("ほかの人の名前", 1), "ai-later");
  scope.writeJson(state.json.replace(old.works[1].label, "自分の名前"));
  scope.apply();
  assert.equal(state.clashes.length, 1);
});
test("設定の分類名：開いている間に名前が変わっても、入力していなければ書きかけにせず、最新の名前を戻さない", async () => {
  const { scope, state } = await acting("SCR-000033", {}),
    old = state.model.ai.config,
    { id } = old.works[0];
  state.chosenWork = id;
  scope.begin("rename");
  state.model = {
    ...state.model,
    ai: {
      ...state.model.ai,
      revision: "ai-later",
      config: {
        ...old,
        works: old.works.map((x: Free) =>
          x.id === id ? { ...x, label: "ほかの人の名前" } : x,
        ),
      },
    },
  };
  assert.equal(scope.written, false);
  scope.apply();
  assert.equal(scope.config.works[0].label, "ほかの人の名前");
  assert.deepEqual(state.clashes, []);
  // 開いている間に変わった名前を、自分も違う名前へ変えたら、選ばせる。
  scope.begin("rename");
  state.model = { ...state.model, ai: { ...state.model.ai, config: old } };
  scope.fill("label", "自分の名前");
  scope.apply();
  assert.deepEqual(state.clashes, [`${id}/name`]);
});
test("離れると失う入力：資格が外れた後の理由と引受人の選択を数え、空白だけの依頼は送らない", async () => {
  for (const id of ["SCR-000046", "SCR-000047"]) {
    const { scope, state } = await acting(id, {});
    assert.equal(scope.written, false);
    state.reason = "書きかけ";
    state.model = { ...state.model, stage: "Ended", application: undefined };
    assert.equal(scope.written, true, id);
  }
  const off = await acting("SCR-000045", {}),
    work = off.scope.rows.find((x: Free) => x.takers.length && !x.taker);
  assert.equal(off.scope.written, false);
  off.scope.pick(work.id, work.takers[1].id);
  assert.equal(off.scope.written, true);
  const own = await acting("SCR-000049", {});
  own.scope.begin();
  own.scope.write("  ");
  own.scope.send();
  assert.equal(own.scope.lacks, true);
  assert.ok(!own.asked.includes("execute"));
});
test("承認者の指定：外れた人の分だけ必要な人数が多く残ったら、人数を減らさず、保存しない", async () => {
  const { scope, state, asked } = await acting("SCR-000032", {}),
    [first, second] = scope.people;
  state.model = {
    ...state.model,
    approval: {
      ...state.model.approval,
      needed: 2,
      approvers: [first, second].map((x: Free, i: number) => ({
        id: x.id,
        name: x.id,
        valid: i === 0,
      })),
    },
  };
  scope.beginApprovers();
  assert.deepEqual(
    [state.named, state.needed, scope.over],
    [[first.id], "2", true],
  );
  scope.submit();
  assert.ok(!asked.includes("execute"));
  scope.chooseNeeded("1");
  assert.equal(scope.over, false);
});
test("受入の判断：書いている間に計画が更新されたら、一度は読み直しを求め、次の確定で送る", async () => {
  const { scope, state, asked } = await acting("SCR-000025", {}),
    goal = state.model.objectives.find((x: Free) => x.acceptance);
  scope.keep(goal.id, 1);
  assert.equal(scope.selectedId, goal.id);
  scope.answer("Hold");
  state.model = { ...state.model, revision: "later" };
  scope.saveAnswer();
  assert.ok(!asked.includes("execute"));
  assert.match(said(state.result.text), /計画が更新されました/);
  assert.equal(scope.draft.revision, "later");
  const sent: Free[] = [];
  state.execute = (command: Free) => {
    sent.push(command);
    return { status: "Done", text: "" };
  };
  scope.saveAnswer();
  assert.deepEqual(
    sent.map((x) => [x.do, x.revision]),
    [["accept", "later"]],
  );
});
/** 出した確認と、外へ頼んだ内容を残す。 */
const confirming = async (id: string, given: Free = {}) => {
  const made = await acting(id, given),
    asks: [string, Free][] = [],
    sent: Free[] = [];
  Object.assign(made.state, {
    ask: (kind: string, args: Free) => void asks.push([kind, args]),
    execute: (command: Free) => {
      sent.push(command);
      return { status: "Done", text: "" };
    },
  });
  return {
    ...made,
    sent,
    /** 最後に出した確認へ、同意する。 */
    agree: () => {
      const [kind, args] = asks.at(-1) ?? assert.fail("確認を出していない");
      made.messages[kind].confirm(made.scope, args);
    },
    asks,
  };
};
test("確認の間に対象が変わったら、古い内容のまま頼まず、理由を示して入力を残す", async () => {
  // 取り消そうとした人が、確認の間に初回ログインを済ませた。
  const off = await confirming("SCR-000032");
  off.scope.choose("aki");
  off.scope.askWithdraw();
  assert.deepEqual(
    off.asks.map(([k, a]) => [k, a.act, a.user]),
    [["ConfirmRegistration", "Withdraw", "aki"]],
  );
  const { model } = off.state;
  off.state.model = {
    ...model,
    users: model.users.map((x: Free) =>
      x.id === "aki" ? { ...x, state: "Active" } : x,
    ),
  };
  off.agree();
  assert.deepEqual(off.sent, []);
  assert.equal(off.state.result.target, "aki");
  // 登録しようとした側の権限が、確認の間に下がった。
  const on = await confirming("SCR-000032");
  on.scope.beginRegister();
  const form = {
    ...on.state.form,
    name: "新しい人",
    address: "new@example.com",
    role: "Administrator",
  };
  on.state.form = form;
  on.scope.submit();
  assert.equal(on.asks.at(-1)?.[1].act, "Register");
  on.state.model = { ...on.state.model, role: "Manager" };
  on.agree();
  assert.deepEqual(on.sent, []);
  assert.ok(on.state.failure);
  assert.deepEqual([on.state.mode, on.state.form], ["register", form]);
});
test("外部への送信は、確認で示した範囲と版で頼み、結果が分からない依頼がある間は頼まない", async () => {
  const t = await confirming("SCR-000050");
  t.scope.askSend();
  const [kind, args] = t.asks.at(-1) ?? [];
  assert.equal(kind, "ConfirmSend");
  // 確認の間に内容が更新されても、示した版のまま頼み、受ける側が古いと分かる。
  t.state.model = { ...t.state.model, revision: "later" };
  t.agree();
  assert.deepEqual(t.sent, [
    {
      do: "send",
      transfer: args.transfer,
      items: args.items,
      revision: args.revision,
    },
  ]);
  assert.notEqual(args.revision, "later");
  const waiting = await confirming("SCR-000050");
  waiting.scope.askSend();
  waiting.state.model = {
    ...waiting.state.model,
    requests: [
      {
        id: "r1",
        command: { do: "send", transfer: waiting.scope.selectedId },
      },
    ],
  };
  waiting.agree();
  assert.deepEqual(waiting.sent, []);
});
test("ステージの解除と置換は、確認の間に版が替わったら成り立たない", async () => {
  const { dir } = product.screens.find((x) => x.id === "SCR-000021"),
    { messages } = (
      await import(pathToFileURL(join(dir, "definition.ts")).href)
    ).default as Free;
  for (const kind of ["UnstageWithLoss", "ReplaceStagedChanges"]) {
    const args = { paths: ["a"], partial: ["a"], revision: 7 };
    for (const revision of [7, 8])
      assert.equal(
        messages[kind].still({ model: { revision } }, args),
        revision === args.revision,
        kind,
      );
  }
});
